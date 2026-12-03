export type TodoStatus = "open" | "done" | "moved";

/** A to-do is `moved` once rolled over, `done` once completed, otherwise `open`. */
export function todoStatus(t: { movedAt: string | null; completedAt: string | null }): TodoStatus {
  if (t.movedAt) return "moved";
  if (t.completedAt) return "done";
  return "open";
}
