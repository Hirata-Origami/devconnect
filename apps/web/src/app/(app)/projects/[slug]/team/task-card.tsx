"use client";

import { startTransition, useActionState } from "react";
import { button } from "@/components/ui";
import { TASK_STATUS } from "@/server/projects/labels";
import { deleteTask, updateTask } from "../../actions";

interface Props {
  task: { id: string; title: string; status: keyof typeof TASK_STATUS; assigneeId: string | null };
  members: { id: string; name: string }[];
}

const select =
  "rounded-chip border-line-strong bg-surface min-h-11 min-w-0 flex-1 border px-2 text-sm";

/** Moves with plain selects: works by touch, keyboard and screen reader alike. */
export function TaskCard({ task, members }: Props) {
  const [state, update, pending] = useActionState(updateTask, {});
  const [removal, remove, removing] = useActionState(deleteTask, {});
  const send = (field: string, value: string) => {
    const data = new FormData();
    data.set("taskId", task.id);
    data.set(field, value);
    startTransition(() => update(data));
  };
  const error = state.error ?? removal.error;
  return (
    <li
      className={`bg-surface rounded-control flex flex-col gap-3 p-4 ${pending || removing ? "opacity-60" : ""}`}
    >
      <p className="leading-snug break-words">{task.title}</p>
      <div className="flex gap-2">
        <select
          aria-label={`Status of ${task.title}`}
          value={task.status}
          onChange={(e) => send("status", e.target.value)}
          className={select}
        >
          {Object.entries(TASK_STATUS).map(([v, t]) => (
            <option key={v} value={v}>
              {t}
            </option>
          ))}
        </select>
        <select
          aria-label={`Who does ${task.title}`}
          value={task.assigneeId ?? ""}
          onChange={(e) => send("assigneeId", e.target.value)}
          className={select}
        >
          <option value="">Nobody</option>
          {members.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
      </div>
      {task.status === "DONE" && (
        <form action={remove}>
          <input type="hidden" name="taskId" value={task.id} />
          <button className={button.quiet}>Delete</button>
        </form>
      )}
      {error && (
        <p role="alert" className="text-danger text-sm font-medium">
          {error}
        </p>
      )}
    </li>
  );
}
