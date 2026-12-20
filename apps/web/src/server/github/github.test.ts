import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { parseManifest, pickManifests } from "./analysis/manifests";
import { bandFor, repoWeight, scoreSkills, type RepoFacts } from "./analysis/score";
import { checkInstallationOwner } from "./ownership";
import { verifyWebhookSignature } from "./signature";
import { planWebhook } from "./webhook-plan";
import { classifyGitHubError } from "./failure";
import { planCollection, type StoredRepo } from "./analysis/plan";
import type { ListedRepo } from "./collect";

const sign = (body: string, secret: string) =>
  `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`;

describe("verifyWebhookSignature", () => {
  const secret = "test-secret";
  const body = JSON.stringify({ action: "created" });

  it("accepts a correct signature", () => {
    expect(verifyWebhookSignature(body, sign(body, secret), secret)).toBe(true);
  });

  it.each([
    ["missing header", null],
    ["wrong secret", sign(body, "other")],
    ["sha1 header", "sha1=abc"],
    ["truncated", sign(body, secret).slice(0, 20)],
  ])("rejects %s", (_label, header) => {
    expect(verifyWebhookSignature(body, header, secret)).toBe(false);
  });

  it("rejects a body changed after signing", () => {
    expect(verifyWebhookSignature(`${body} `, sign(body, secret), secret)).toBe(false);
  });

  it("rejects everything when no secret is configured", () => {
    expect(verifyWebhookSignature(body, sign(body, ""), "")).toBe(false);
  });
});

describe("checkInstallationOwner", () => {
  const mine = { id: 1, account: { id: 42, type: "User" } };

  it("accepts the user's own account", () => {
    expect(checkInstallationOwner(mine, 42n)).toEqual({ ok: true });
  });

  it("rejects someone else's installation (forged installation_id)", () => {
    expect(checkInstallationOwner({ id: 2, account: { id: 7, type: "User" } }, 42n)).toEqual({
      ok: false,
      reason: "other_account",
    });
  });

  it("rejects when the user has no linked GitHub account", () => {
    expect(checkInstallationOwner(mine, null)).toEqual({ ok: false, reason: "not_linked" });
  });

  it("rejects organization installs for now", () => {
    expect(
      checkInstallationOwner({ id: 3, account: { id: 42, type: "Organization" } }, 42n),
    ).toEqual({ ok: false, reason: "organization" });
  });

  it("rejects an installation with no account", () => {
    expect(checkInstallationOwner({ id: 4, account: null }, 42n).ok).toBe(false);
  });
});

describe("parseManifest", () => {
  it("reads npm dependencies and dev dependencies", () => {
    const pkg = JSON.stringify({
      dependencies: { react: "19", Next: "16" },
      devDependencies: { vitest: "5" },
    });
    expect(parseManifest("package.json", pkg)).toEqual(["npm:react", "npm:next", "npm:vitest"]);
  });

  it("survives invalid JSON", () => {
    expect(parseManifest("package.json", "{ nope")).toEqual([]);
  });

  it("reads requirements.txt, skipping comments, options and versions", () => {
    const txt = "# web\nFastAPI>=0.110\n-r base.txt\nuvicorn[standard]==0.30 # server\n";
    expect(parseManifest("requirements.txt", txt)).toEqual(["pypi:fastapi", "pypi:uvicorn"]);
  });

  it("reads PEP 621 and Poetry pyproject files", () => {
    const pep = '[project]\ndependencies = [\n  "django>=5",\n  "celery",\n]\n';
    expect(parseManifest("pyproject.toml", pep)).toEqual(["pypi:django", "pypi:celery"]);
    const poetry =
      '[tool.poetry.dependencies]\npython = "^3.12"\ntorch = "2"\n[tool.other]\nx = 1\n';
    expect(parseManifest("pyproject.toml", poetry)).toEqual(["pypi:torch"]);
  });

  it("reads go.mod require blocks", () => {
    const mod =
      "module x\n\nrequire (\n\tgithub.com/gin-gonic/gin v1.10.0\n\tgorm.io/gorm v1.25.0 // indirect\n)\n";
    expect(parseManifest("go.mod", mod)).toEqual([
      "go:github.com/gin-gonic/gin",
      "go:gorm.io/gorm",
    ]);
  });

  it("reads Cargo.toml dependency tables only", () => {
    const cargo =
      '[package]\nname = "x"\n[dependencies]\ntokio = { version = "1" }\n[dev-dependencies]\ninsta = "1"\n';
    expect(parseManifest("Cargo.toml", cargo)).toEqual(["cargo:tokio", "cargo:insta"]);
  });

  it("reads Gemfile and pubspec.yaml", () => {
    expect(parseManifest("Gemfile", "source 'x'\ngem 'rails', '~> 7'\ngem \"rspec\"\n")).toEqual([
      "gem:rails",
      "gem:rspec",
    ]);
    const pubspec =
      "name: app\ndependencies:\n  flutter:\n    sdk: flutter\n  http: ^1.0\nflutter:\n  uses: true\n";
    expect(parseManifest("pubspec.yaml", pubspec)).toEqual(["pub:flutter", "pub:http"]);
  });
});

const NOW = new Date("2026-12-20T00:00:00Z");

function repo(overrides: Partial<RepoFacts>): RepoFacts {
  return {
    id: overrides.id ?? "1",
    fullName: overrides.fullName ?? "ada/app",
    private: false,
    fork: false,
    languages: { TypeScript: 1000 },
    pushedAt: "2026-12-01T00:00:00Z",
    userCommits: 40,
    totalCommits: 40,
    dependencies: [],
    ...overrides,
  };
}

describe("repoWeight", () => {
  it("is zero when the user made no commits (e.g. an untouched fork)", () => {
    expect(repoWeight(repo({ userCommits: 0, fork: true }), NOW)).toBe(0);
  });

  it("drops with age but never to zero", () => {
    const fresh = repoWeight(repo({}), NOW);
    const old = repoWeight(repo({ pushedAt: "2016-01-01T00:00:00Z" }), NOW);
    expect(old).toBeLessThan(fresh);
    expect(old).toBeGreaterThan(0);
  });

  it("weighs a small share of a big team repo below sole ownership", () => {
    expect(repoWeight(repo({ userCommits: 40, totalCommits: 4000 }), NOW)).toBeLessThan(
      repoWeight(repo({ userCommits: 40, totalCommits: 40 }), NOW),
    );
  });
});

describe("bandFor", () => {
  it("needs breadth for the top bands", () => {
    expect(bandFor(50, 1)).toBe("WORKING");
    expect(bandFor(50, 2)).toBe("STRONG");
    expect(bandFor(50, 3)).toBe("DEEP");
    expect(bandFor(0.5, 5)).toBe("LEARNING");
  });
});

describe("scoreSkills", () => {
  const repos = [
    repo({
      id: "1",
      fullName: "ada/tidewatch",
      languages: { TypeScript: 9000, CSS: 1000, Makefile: 500 },
      dependencies: ["npm:react", "npm:react-dom", "npm:next", "npm:left-pad"],
    }),
    repo({
      id: "2",
      fullName: "ada/secret-sauce",
      private: true,
      languages: { TypeScript: 5000, Python: 5000 },
      dependencies: ["npm:react"],
    }),
    repo({ id: "3", fullName: "ada/notes", languages: { TypeScript: 100 }, userCommits: 3 }),
  ];
  const skills = scoreSkills(repos, NOW);
  const byName = Object.fromEntries(skills.map((s) => [s.name, s]));

  it("finds languages and catalogued frameworks, ignoring unknown packages", () => {
    expect(Object.keys(byName)).toEqual(
      expect.arrayContaining(["TypeScript", "React", "Next.js", "Python"]),
    );
    expect(byName["left-pad"]).toBeUndefined();
    expect(byName.Makefile).toBeUndefined();
  });

  it("orders by score and gives breadth-backed bands", () => {
    expect(skills[0]?.name).toBe("TypeScript");
    expect(byName.TypeScript?.band).toBe("STRONG");
    expect(byName["Next.js"]?.band).toBe("WORKING"); // one repo: never above WORKING
  });

  it("never exposes a private repo's name in evidence", () => {
    const evidence = skills.flatMap((s) => s.evidence);
    const privateItems = evidence.filter((e) => e.repoId === "2");
    expect(privateItems.length).toBeGreaterThan(0);
    for (const item of privateItems) {
      expect(item).toMatchObject({ name: null, private: true });
    }
    expect(JSON.stringify(skills)).not.toContain("secret-sauce");
  });

  it("counts a skill once per repo even when several packages map to it", () => {
    const reactRepos = byName.React?.evidence.map((e) => e.repoId);
    expect(reactRepos).toEqual(expect.arrayContaining(["1", "2"]));
    expect(new Set(reactRepos).size).toBe(reactRepos?.length);
  });
});

describe("planWebhook", () => {
  const installation = { id: 99, account: { id: 42, type: "User" } };

  it("binds on install, unsuspend and accepted permissions", () => {
    for (const action of ["created", "unsuspend", "new_permissions_accepted"]) {
      expect(planWebhook("installation", { action, installation })).toEqual([
        { type: "bind", installation },
      ]);
    }
  });

  it("clears data on uninstall, and on suspend while keeping the installation", () => {
    expect(planWebhook("installation", { action: "deleted", installation })).toEqual([
      { type: "clear", installationId: 99, keepInstallation: false },
    ]);
    expect(planWebhook("installation", { action: "suspend", installation })).toEqual([
      { type: "clear", installationId: 99, keepInstallation: true },
    ]);
  });

  it("removes deselected repos, then re-analyzes", () => {
    expect(
      planWebhook("installation_repositories", {
        action: "removed",
        installation,
        repositories_removed: [{ id: 1 }, { id: 2 }],
      }),
    ).toEqual([
      { type: "remove-repos", installationId: 99, repoIds: [1, 2] },
      { type: "analyze", installationId: 99, reason: "repositories changed" },
    ]);
  });

  it("re-analyzes only on pushes to the default branch", () => {
    const repository = { default_branch: "main" };
    expect(planWebhook("push", { installation, repository, ref: "refs/heads/main" })[0]?.type).toBe(
      "analyze",
    );
    expect(
      planWebhook("push", { installation, repository, ref: "refs/heads/feature" })[0]?.type,
    ).toBe("ignore");
  });

  it("ignores events without an installation and unknown events", () => {
    expect(planWebhook("push", {})[0]?.type).toBe("ignore");
    expect(planWebhook("star", { installation })[0]?.type).toBe("ignore");
  });
});

describe("pickManifests", () => {
  const blob = (path: string, size = 100) => ({ path, type: "blob", size });

  it("keeps root and workspace manifests, shallowest first", () => {
    const picked = pickManifests(
      [
        blob("apps/web/package.json"),
        blob("package.json"),
        blob("services/api/pyproject.toml"),
        blob("README.md"),
        { path: "apps", type: "tree" },
      ],
      1000,
    );
    expect(picked.map((p) => p.path)).toEqual([
      "package.json",
      "apps/web/package.json",
      "services/api/pyproject.toml",
    ]);
    expect(picked[2]?.file).toBe("pyproject.toml");
  });

  it("skips vendored, example, hidden, deep and oversized files", () => {
    const picked = pickManifests(
      [
        blob("node_modules/react/package.json"),
        blob("examples/demo/package.json"),
        blob(".github/actions/x/package.json"),
        blob("a/b/c/d/package.json"),
        blob("big/package.json", 5000),
      ],
      1000,
    );
    expect(picked).toEqual([]);
  });
});

describe("classifyGitHubError", () => {
  const now = new Date("2026-12-20T12:00:00Z");
  const err = (status: number, headers: Record<string, string> = {}) => ({
    status,
    response: { headers },
  });

  it("waits out primary rate limits until the reset time", () => {
    const reset = String(now.getTime() / 1000 + 600);
    expect(
      classifyGitHubError(
        err(403, { "x-ratelimit-remaining": "0", "x-ratelimit-reset": reset }),
        "repo",
        now,
      ),
    ).toEqual({ kind: "rate_limited", retryAt: new Date(now.getTime() + 600_000) });
  });

  it("honours retry-after on secondary rate limits and 429s", () => {
    expect(classifyGitHubError(err(403, { "retry-after": "30" }), "list", now)).toEqual({
      kind: "rate_limited",
      retryAt: new Date(now.getTime() + 30_000),
    });
    expect(classifyGitHubError(err(429), "repo", now).kind).toBe("rate_limited");
  });

  it("skips a single repo that vanished or is blocked, without failing the run", () => {
    for (const status of [403, 404, 409, 451]) {
      expect(classifyGitHubError(err(status), "repo", now)).toEqual({ kind: "skip_repo" });
    }
  });

  it("stops for good when the installation itself is gone", () => {
    expect(classifyGitHubError(err(401), "repo", now).kind).toBe("revoked");
    expect(classifyGitHubError(err(404), "auth", now).kind).toBe("revoked");
    expect(classifyGitHubError(err(403), "list", now).kind).toBe("revoked");
  });

  it("retries server errors and network failures", () => {
    expect(classifyGitHubError(err(502), "repo", now).kind).toBe("retry");
    expect(classifyGitHubError(new Error("socket hang up"), "list", now).kind).toBe("retry");
  });
});

describe("planCollection", () => {
  const listed = (id: string, pushedAt: string, extra: Partial<ListedRepo> = {}): ListedRepo => ({
    id,
    owner: "ada",
    name: `r${id}`,
    fullName: `ada/r${id}`,
    private: false,
    fork: false,
    archived: false,
    description: null,
    topics: [],
    primaryLanguage: "TypeScript",
    stars: 0,
    pushedAt,
    defaultBranch: "main",
    ...extra,
  });
  const stored = (repo: ListedRepo, analyzedAt: string): StoredRepo => ({
    ...repo,
    languages: { TypeScript: 10 },
    userCommits: 5,
    totalCommits: 5,
    dependencies: ["npm:react"],
    analyzedAt,
  });

  const a = listed("1", "2026-12-01T00:00:00Z");
  const b = listed("2", "2026-12-19T00:00:00Z");
  const c = listed("3", "2026-12-10T00:00:00Z");
  const db = [stored(a, "2026-12-15T00:00:00Z"), stored(b, "2026-12-15T00:00:00Z")];

  it("reads only new repos and repos pushed since the last read", () => {
    const plan = planCollection([a, b, c], db, false);
    expect(plan.toCollect.map((r) => r.id)).toEqual(["2", "3"]);
    expect(plan.reused.map((r) => r.id)).toEqual(["1"]);
  });

  it("reuses stored facts but takes fresh metadata from the listing", () => {
    const renamed = { ...a, fullName: "ada/renamed", private: true };
    const plan = planCollection([renamed], db, false);
    expect(plan.reused[0]).toMatchObject({
      fullName: "ada/renamed",
      private: true,
      dependencies: ["npm:react"],
    });
    expect(plan.reused[0]).not.toHaveProperty("analyzedAt");
    expect(plan.reused[0]?.readAt).toBe("2026-12-15T00:00:00Z");
  });

  it("re-reads everything on a full run", () => {
    expect(planCollection([a, b, c], db, true).toCollect).toHaveLength(3);
  });
});
