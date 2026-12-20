import { serve } from "inngest/next";
import { inngest } from "@/inngest/client";
import { functions } from "@/inngest/github-analyze";

// Jobs run in several short requests (one per step), each well under the function limit.
export const maxDuration = 300;

export const { GET, POST, PUT } = serve({ client: inngest, functions });
