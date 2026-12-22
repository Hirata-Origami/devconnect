import { contentScreen } from "./content-screen";
import { dailyDigest, dailyUpkeep } from "./daily";
import { githubAnalyze } from "./github-analyze";

export const functions = [githubAnalyze, contentScreen, dailyUpkeep, dailyDigest];
