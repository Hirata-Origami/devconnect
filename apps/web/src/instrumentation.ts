export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  const { assertCoreEnv, envReport, formatEnvReport } = await import("./env/server");
  const { createAiRouter } = await import("@devconnect/ai");

  assertCoreEnv();
  const ai = createAiRouter({ env: process.env }).availability();
  const llmLines = Object.entries(ai).map(([task, on]) => `  [${on ? "on" : "off"}]  llm:${task}`);
  console.info([formatEnvReport(envReport), ...llmLines].join("\n"));
}
