/** What a server action hands back to its form. */
export interface ActionState {
  ok?: string;
  /** Changes on every success, so a form can react to two in a row. */
  at?: number;
  error?: string;
  fields?: Record<string, string>;
  /** What was typed, so a failed form keeps it. */
  values?: Record<string, string>;
}
