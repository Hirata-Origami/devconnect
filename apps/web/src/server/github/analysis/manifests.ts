/**
 * Reads dependency names from root manifest files. Only names are kept, never
 * versions or file contents, and nothing here is sent anywhere.
 */

export const MANIFEST_FILES = [
  "package.json",
  "requirements.txt",
  "pyproject.toml",
  "go.mod",
  "Cargo.toml",
  "Gemfile",
  "composer.json",
  "pubspec.yaml",
  "pom.xml",
  "build.gradle",
  "build.gradle.kts",
] as const;

export type ManifestFile = (typeof MANIFEST_FILES)[number];

const MAX_DEPS_PER_FILE = 200;

function jsonKeys(text: string, fields: string[]): string[] {
  try {
    const data = JSON.parse(text) as Record<string, unknown>;
    return fields.flatMap((f) => {
      const v = data[f];
      return v && typeof v === "object" ? Object.keys(v) : [];
    });
  } catch {
    return [];
  }
}

function lines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((l) => l.replace(/#.*$/, "").trim())
    .filter(Boolean);
}

/** Names from a TOML table like [dependencies] or [tool.poetry.dependencies]. */
function tomlTableKeys(text: string, table: RegExp): string[] {
  const out: string[] = [];
  let inTable = false;
  for (const line of lines(text)) {
    const header = /^\[([^\]]+)\]$/.exec(line);
    if (header) {
      inTable = table.test(header[1]!);
      continue;
    }
    if (inTable) {
      const m = /^([A-Za-z0-9_.-]+)\s*=/.exec(line);
      if (m) out.push(m[1]!);
    }
  }
  return out;
}

/** PEP 621 `dependencies = ["fastapi>=0.1", ...]` arrays (single or multi-line). */
function pep621Deps(text: string): string[] {
  const m = /^\s*dependencies\s*=\s*\[([\s\S]*?)\]/m.exec(text);
  if (!m) return [];
  return [...m[1]!.matchAll(/["']([A-Za-z0-9_.-]+)/g)].map((x) => x[1]!);
}

export function parseManifest(file: ManifestFile, text: string): string[] {
  let names: string[];
  let eco: string;
  switch (file) {
    case "package.json":
      eco = "npm";
      names = jsonKeys(text, ["dependencies", "devDependencies", "peerDependencies"]);
      break;
    case "composer.json":
      eco = "composer";
      names = jsonKeys(text, ["require", "require-dev"]).filter((n) => n.includes("/"));
      break;
    case "requirements.txt":
      eco = "pypi";
      names = lines(text)
        .filter((l) => !l.startsWith("-"))
        .map((l) => /^([A-Za-z0-9_.-]+)/.exec(l)?.[1] ?? "");
      break;
    case "pyproject.toml":
      eco = "pypi";
      names = [
        ...pep621Deps(text),
        ...tomlTableKeys(text, /^tool\.poetry\.(dev-)?dependencies$/).filter((n) => n !== "python"),
      ];
      break;
    case "go.mod":
      eco = "go";
      names = lines(text)
        .map((l) => l.replace(/^require\s+/, ""))
        .map((l) => /^([a-z0-9.-]+\.[a-z]+\/[^\s]+)\s+v/.exec(l)?.[1] ?? "");
      break;
    case "Cargo.toml":
      eco = "cargo";
      names = tomlTableKeys(text, /^(dev-|build-)?dependencies$/);
      break;
    case "Gemfile":
      eco = "gem";
      names = lines(text).map((l) => /^gem\s+["']([^"']+)["']/.exec(l)?.[1] ?? "");
      break;
    case "pubspec.yaml":
      eco = "pub";
      names = [];
      {
        let inDeps = false;
        for (const raw of text.split(/\r?\n/)) {
          if (/^(dev_)?dependencies:\s*$/.test(raw)) inDeps = true;
          else if (/^\S/.test(raw)) inDeps = false;
          else if (inDeps) {
            const m = /^ {2}([a-z0-9_]+):/.exec(raw);
            if (m) names.push(m[1]!);
          }
        }
      }
      break;
    case "pom.xml":
      eco = "maven";
      names = [...text.matchAll(/<artifactId>\s*([^<\s]+)\s*<\/artifactId>/g)].map((m) => m[1]!);
      break;
    case "build.gradle":
    case "build.gradle.kts":
      eco = "maven";
      names = [...text.matchAll(/["']([\w.-]+):([\w.-]+)(?::[^"']*)?["']/g)].map((m) => m[2]!);
      break;
  }
  const clean = names
    .map((n) => n.trim().toLowerCase())
    .filter((n) => n.length > 0 && n.length <= 120);
  return [...new Set(clean)].slice(0, MAX_DEPS_PER_FILE).map((n) => `${eco}:${n}`);
}

const MAX_MANIFESTS = 12;
const MAX_DEPTH = 3;
const SKIPPED_DIRS = new Set([
  "node_modules",
  "vendor",
  "dist",
  "build",
  "out",
  "target",
  "third_party",
  "fixtures",
  "__fixtures__",
  "test",
  "tests",
  "__tests__",
  "examples",
  "example",
  "templates",
]);

/**
 * Manifest files worth reading from a repo's file tree: the root and workspace
 * packages (apps/web/package.json), not vendored or example code. Shallowest first.
 */
export function pickManifests(
  tree: { path: string; type: string; size?: number }[],
  maxBytes: number,
): { path: string; file: ManifestFile }[] {
  const wanted = new Set<string>(MANIFEST_FILES);
  return tree
    .filter((e) => e.type === "blob" && (e.size ?? 0) <= maxBytes)
    .map((e) => ({ path: e.path, parts: e.path.split("/") }))
    .filter(({ parts }) => {
      const name = parts.at(-1)!;
      if (!wanted.has(name) || parts.length - 1 > MAX_DEPTH) return false;
      return parts
        .slice(0, -1)
        .every((d) => !SKIPPED_DIRS.has(d.toLowerCase()) && !d.startsWith("."));
    })
    .sort((a, b) => a.parts.length - b.parts.length || a.path.localeCompare(b.path))
    .slice(0, MAX_MANIFESTS)
    .map(({ path, parts }) => ({ path, file: parts.at(-1) as ManifestFile }));
}
