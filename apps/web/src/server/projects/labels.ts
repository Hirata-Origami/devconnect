/** Words for the project enums, shared by forms, filters and cards. */
export const STAGE = {
  IDEA: "Idea",
  PROTOTYPE: "Prototype",
  BUILDING: "Building",
  LAUNCHED: "Launched",
} as const;
export const COMPENSATION = {
  UNPAID: "Unpaid",
  PAID: "Paid",
  REVENUE_SHARE: "Revenue share",
  EQUITY: "Equity",
} as const;
export const WORK_MODE = { REMOTE: "Remote", HYBRID: "Hybrid", LOCAL: "In person" } as const;
export const TASK_STATUS = { TODO: "To do", DOING: "Doing", DONE: "Done" } as const;

export const keysOf = <T extends object>(o: T) => Object.keys(o) as [keyof T, ...(keyof T)[]];
