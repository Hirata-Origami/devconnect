"use client";

import { useActionState } from "react";
import { button, field } from "@/components/ui";
import { signInWithEmail, type EmailState } from "../auth/actions";

const initial: EmailState = { status: "idle" };

export function EmailForm() {
  const [state, action, pending] = useActionState(signInWithEmail, initial);

  if (state.status === "sent") {
    return (
      <p role="status" className="bg-joined-soft text-on-joined-soft rounded-control p-4">
        {state.message} The link works once and expires in an hour.
      </p>
    );
  }

  return (
    <form action={action} className="flex flex-col gap-3" noValidate>
      <label htmlFor="email" className={field.label}>
        Email
      </label>
      <input
        id="email"
        name="email"
        type="email"
        autoComplete="email"
        required
        aria-invalid={state.status === "error"}
        aria-describedby={state.status === "error" ? "email-error" : undefined}
        className={field.input}
      />
      {state.status === "error" && (
        <p id="email-error" className={field.error}>
          {state.message}
        </p>
      )}
      <button type="submit" disabled={pending} className={button.primary}>
        {pending ? "Sending link..." : "Email me a sign-in link"}
      </button>
    </form>
  );
}
