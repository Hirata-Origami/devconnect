"use client";

import { useActionState } from "react";
import { button, field } from "@/components/ui";
import { completeOnboarding, type OnboardingState } from "./actions";

interface Props {
  defaults: { handle: string; displayName: string };
}

function Field({
  id,
  label,
  hint,
  error,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className={field.label}>
        {label}
      </label>
      {children}
      {hint && !error && (
        <p id={`${id}-hint`} className={field.hint}>
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className={field.error}>
          {error}
        </p>
      )}
    </div>
  );
}

export function OnboardingForm({ defaults }: Props) {
  const [state, action, pending] = useActionState<OnboardingState, FormData>(
    completeOnboarding,
    {},
  );
  const v = state.values;
  const e = state.errors ?? {};
  const describedBy = (id: string, hint: boolean) =>
    e[id as keyof typeof e] ? `${id}-error` : hint ? `${id}-hint` : undefined;

  return (
    <form action={action} className="flex flex-col gap-6" noValidate>
      <Field id="displayName" label="Name" error={e.displayName}>
        <input
          id="displayName"
          name="displayName"
          autoComplete="name"
          required
          defaultValue={v?.displayName ?? defaults.displayName}
          aria-invalid={!!e.displayName}
          aria-describedby={describedBy("displayName", false)}
          className={field.input}
        />
      </Field>

      <Field
        id="handle"
        label="Handle"
        hint="Your profile lives at devconnect/u/your-handle."
        error={e.handle}
      >
        <input
          id="handle"
          name="handle"
          autoComplete="username"
          required
          spellCheck={false}
          defaultValue={v?.handle ?? defaults.handle}
          aria-invalid={!!e.handle}
          aria-describedby={describedBy("handle", true)}
          className={field.input}
        />
      </Field>

      <Field
        id="roles"
        label="What do you work on?"
        hint="Up to 5, separated by commas. For example: frontend, product design, data."
        error={e.roles}
      >
        <input
          id="roles"
          name="roles"
          required
          defaultValue={v?.roles}
          aria-invalid={!!e.roles}
          aria-describedby={describedBy("roles", true)}
          className={field.input}
        />
      </Field>

      <Field
        id="headline"
        label="Headline (optional)"
        hint="One line about what you build."
        error={e.headline}
      >
        <input
          id="headline"
          name="headline"
          maxLength={120}
          defaultValue={v?.headline}
          aria-invalid={!!e.headline}
          aria-describedby={describedBy("headline", true)}
          className={field.input}
        />
      </Field>

      <Field
        id="birthDate"
        label="Date of birth"
        hint="Kept private. You must be 13 or older; under-18 accounts get extra protections."
        error={e.birthDate}
      >
        <input
          id="birthDate"
          name="birthDate"
          type="date"
          autoComplete="bday"
          required
          defaultValue={v?.birthDate}
          aria-invalid={!!e.birthDate}
          aria-describedby={describedBy("birthDate", true)}
          className={field.input}
        />
      </Field>

      {e.form && (
        <p role="alert" className={field.error}>
          {e.form}
        </p>
      )}
      <button type="submit" disabled={pending} className={button.primary}>
        {pending ? "Creating your profile..." : "Create profile"}
      </button>
    </form>
  );
}
