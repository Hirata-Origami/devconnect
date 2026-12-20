/**
 * Which dependencies count as a skill worth showing. Unknown dependencies are
 * ignored: thousands of small packages say little about what someone can build.
 * Several packages can point at one skill (e.g. "react" and "react-dom").
 */

export type CatalogKind = "LANGUAGE" | "FRAMEWORK" | "TOOL";

export interface CatalogEntry {
  name: string;
  kind: CatalogKind;
}

const F = (name: string): CatalogEntry => ({ name, kind: "FRAMEWORK" });
const T = (name: string): CatalogEntry => ({ name, kind: "TOOL" });

const DEPENDENCIES: Record<string, CatalogEntry> = {
  // JavaScript / TypeScript
  "npm:react": F("React"),
  "npm:next": F("Next.js"),
  "npm:vue": F("Vue"),
  "npm:nuxt": F("Nuxt"),
  "npm:svelte": F("Svelte"),
  "npm:@sveltejs/kit": F("SvelteKit"),
  "npm:@angular/core": F("Angular"),
  "npm:solid-js": F("Solid"),
  "npm:astro": F("Astro"),
  "npm:@remix-run/react": F("Remix"),
  "npm:react-router": F("React Router"),
  "npm:express": F("Express"),
  "npm:fastify": F("Fastify"),
  "npm:@nestjs/core": F("NestJS"),
  "npm:hono": F("Hono"),
  "npm:koa": F("Koa"),
  "npm:react-native": F("React Native"),
  "npm:expo": F("Expo"),
  "npm:electron": F("Electron"),
  "npm:@tauri-apps/api": F("Tauri"),
  "npm:three": F("Three.js"),
  "npm:d3": F("D3"),
  "npm:graphql": T("GraphQL"),
  "npm:@trpc/server": T("tRPC"),
  "npm:tailwindcss": T("Tailwind CSS"),
  "npm:prisma": T("Prisma"),
  "npm:@prisma/client": T("Prisma"),
  "npm:drizzle-orm": T("Drizzle"),
  "npm:mongoose": T("MongoDB"),
  "npm:mongodb": T("MongoDB"),
  "npm:pg": T("PostgreSQL"),
  "npm:redis": T("Redis"),
  "npm:ioredis": T("Redis"),
  "npm:@supabase/supabase-js": T("Supabase"),
  "npm:firebase": T("Firebase"),
  "npm:socket.io": T("WebSockets"),
  "npm:ws": T("WebSockets"),
  "npm:jest": T("Jest"),
  "npm:vitest": T("Vitest"),
  "npm:@playwright/test": T("Playwright"),
  "npm:cypress": T("Cypress"),
  "npm:webpack": T("webpack"),
  "npm:vite": T("Vite"),
  "npm:storybook": T("Storybook"),
  "npm:ai": T("Vercel AI SDK"),
  "npm:openai": T("LLM APIs"),
  "npm:@anthropic-ai/sdk": T("LLM APIs"),
  "npm:@google/genai": T("LLM APIs"),
  "npm:langchain": T("LangChain"),
  "npm:@langchain/core": T("LangChain"),
  "npm:stripe": T("Stripe"),
  // Python
  "pypi:django": F("Django"),
  "pypi:flask": F("Flask"),
  "pypi:fastapi": F("FastAPI"),
  "pypi:streamlit": F("Streamlit"),
  "pypi:numpy": T("NumPy"),
  "pypi:pandas": T("pandas"),
  "pypi:scikit-learn": T("scikit-learn"),
  "pypi:torch": F("PyTorch"),
  "pypi:tensorflow": F("TensorFlow"),
  "pypi:jax": F("JAX"),
  "pypi:transformers": T("Hugging Face Transformers"),
  "pypi:langchain": T("LangChain"),
  "pypi:openai": T("LLM APIs"),
  "pypi:anthropic": T("LLM APIs"),
  "pypi:sqlalchemy": T("SQLAlchemy"),
  "pypi:celery": T("Celery"),
  "pypi:pytest": T("pytest"),
  "pypi:pydantic": T("Pydantic"),
  "pypi:playwright": T("Playwright"),
  "pypi:opencv-python": T("OpenCV"),
  // Go
  "go:github.com/gin-gonic/gin": F("Gin"),
  "go:github.com/labstack/echo/v4": F("Echo"),
  "go:github.com/gofiber/fiber/v2": F("Fiber"),
  "go:google.golang.org/grpc": T("gRPC"),
  "go:gorm.io/gorm": T("GORM"),
  // Rust
  "cargo:tokio": F("Tokio"),
  "cargo:axum": F("Axum"),
  "cargo:actix-web": F("Actix"),
  "cargo:bevy": F("Bevy"),
  "cargo:tauri": F("Tauri"),
  "cargo:serde": T("Serde"),
  "cargo:wasm-bindgen": T("WebAssembly"),
  // Ruby, PHP, Dart, JVM
  "gem:rails": F("Ruby on Rails"),
  "gem:sinatra": F("Sinatra"),
  "gem:rspec": T("RSpec"),
  "composer:laravel/framework": F("Laravel"),
  "composer:symfony/framework-bundle": F("Symfony"),
  "pub:flutter": F("Flutter"),
  "maven:spring-boot-starter-web": F("Spring Boot"),
  "maven:spring-boot-starter": F("Spring Boot"),
  "maven:spring-boot-starter-webflux": F("Spring Boot"),
  "maven:ktor-server-core": F("Ktor"),
  "maven:junit-jupiter": T("JUnit"),
};

/** GitHub languages that read better as tools than as programming languages. */
const LANGUAGE_AS_TOOL: Record<string, string> = {
  Dockerfile: "Docker",
  HCL: "Terraform",
  Nix: "Nix",
  CMake: "CMake",
};

/** Languages GitHub reports that say nothing about skill. */
const IGNORED_LANGUAGES = new Set(["Makefile", "Batchfile", "Procfile", "Roff", "Text"]);

export function catalogDependency(dep: string): CatalogEntry | undefined {
  return DEPENDENCIES[dep];
}

export function catalogLanguage(language: string): CatalogEntry | undefined {
  if (IGNORED_LANGUAGES.has(language)) return undefined;
  const tool = LANGUAGE_AS_TOOL[language];
  return tool ? T(tool) : { name: language, kind: "LANGUAGE" };
}
