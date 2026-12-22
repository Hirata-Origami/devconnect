import { chainsFromEnv, createAiRouter, type AiRouter, type AiTask } from "@devconnect/ai";
import { allowedProvider, isAdultsOnly } from "./platform";

let router: AiRouter | undefined;

/** The LLM router, minus providers whose terms don't allow this platform's audience. */
export function getAi(): AiRouter {
  if (router) return router;
  const adultsOnly = isAdultsOnly();
  const chains = chainsFromEnv(process.env);
  for (const task of Object.keys(chains) as AiTask[]) {
    chains[task] = chains[task].filter((link) => allowedProvider(link.provider, adultsOnly));
  }
  router = createAiRouter({
    env: process.env,
    chains,
    onAttempt: (task, a) =>
      console.warn("LLM fallback", { task, model: a.model, outcome: a.outcome }),
  });
  return router;
}
