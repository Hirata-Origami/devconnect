export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  const { assertCoreEnv, envReport, formatEnvReport } = await import("./env/server");
  const { createAiRouter } = await import("@devconnect/ai");

  assertCoreEnv();
  const ai = createAiRouter({ env: process.env }).availability();
  console.info(
    `${formatEnvReport(envReport)}\n  [${ai.fast ? "on" : "off"}]  llm (fast chain)\n  [${
      ai.smart ? "on" : "off"
    }]  llm (smart chain)`,
  );
}
