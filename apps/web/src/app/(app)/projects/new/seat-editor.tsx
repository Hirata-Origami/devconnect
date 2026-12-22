"use client";

import { useState } from "react";
import { SeatRing } from "@/components/seats";
import { button, field } from "@/components/ui";

interface Row {
  key: number;
  role: string;
  skills: string;
  detail: string;
}

let nextKey = 1;
const empty = (): Row => ({ key: nextKey++, role: "", skills: "", detail: "" });

/** Open seats for a new project, sent to the server as one JSON field. */
export function SeatEditor() {
  const [rows, setRows] = useState<Row[]>([{ key: 0, role: "", skills: "", detail: "" }]);
  const set = (key: number, change: Partial<Row>) =>
    setRows((all) => all.map((r) => (r.key === key ? { ...r, ...change } : r)));
  const filled = rows.filter((r) => r.role.trim() !== "");

  return (
    <fieldset className="flex flex-col gap-4">
      <legend className="text-heading mb-1 font-semibold">Open seats</legend>
      <p className={field.hint}>Who is missing? One seat per person you want to find.</p>
      <input
        type="hidden"
        name="seats"
        value={JSON.stringify(filled.map(({ role, skills, detail }) => ({ role, skills, detail })))}
      />
      <ul className="flex flex-col gap-5">
        {rows.map((r, i) => (
          <li key={r.key} className="flex gap-4">
            <span className="hidden pt-6 sm:block">
              <SeatRing size="md" />
            </span>
            <div className="grid flex-1 gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1.5">
                <span className={field.label}>Role {i + 1}</span>
                <input
                  value={r.role}
                  onChange={(e) => set(r.key, { role: e.target.value })}
                  placeholder="product designer"
                  maxLength={40}
                  className={field.input}
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className={field.label}>Skills (commas)</span>
                <input
                  value={r.skills}
                  onChange={(e) => set(r.key, { skills: e.target.value })}
                  placeholder="figma, user research"
                  className={field.input}
                />
              </label>
              <label className="flex flex-col gap-1.5 sm:col-span-2">
                <span className={field.label}>What they&apos;d do (optional)</span>
                <input
                  value={r.detail}
                  onChange={(e) => set(r.key, { detail: e.target.value })}
                  maxLength={140}
                  className={field.input}
                />
              </label>
              {rows.length > 1 && (
                <button
                  type="button"
                  onClick={() => setRows((all) => all.filter((x) => x.key !== r.key))}
                  className={`${button.quiet} justify-self-start`}
                >
                  Remove seat {i + 1}
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
      {rows.length < 12 && (
        <button
          type="button"
          onClick={() => setRows((all) => [...all, empty()])}
          className={`${button.smallSecondary} self-start`}
        >
          Add another seat
        </button>
      )}
    </fieldset>
  );
}
