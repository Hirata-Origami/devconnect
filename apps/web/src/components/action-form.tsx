"use client";

import { createContext, use, useActionState, useEffect, useId, useRef } from "react";
import type { ActionState } from "@/lib/action-state";
import { button, field } from "./ui";

export type FormAction = (prev: ActionState, data: FormData) => Promise<ActionState>;

const FormContext = createContext<{ state: ActionState; pending: boolean }>({
  state: {},
  pending: false,
});

/** A form bound to a server action. Fields inside read their errors and kept values from it. */
export function ActionForm({
  action,
  hidden,
  children,
  className = "flex flex-col gap-5",
  resetOnSuccess = false,
  quiet = false,
}: {
  action: FormAction;
  hidden?: Record<string, string>;
  children: React.ReactNode;
  className?: string;
  resetOnSuccess?: boolean;
  /** Don't print the success message, when the change itself is visible. */
  quiet?: boolean;
}) {
  const [state, run, pending] = useActionState(action, {});
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.at && resetOnSuccess) ref.current?.reset();
  }, [state.at, resetOnSuccess]);
  return (
    <FormContext value={{ state, pending }}>
      <form ref={ref} action={run} className={className} noValidate>
        {Object.entries(hidden ?? {}).map(([name, value]) => (
          <input key={name} type="hidden" name={name} value={value} />
        ))}
        {children}
        {state.error && (
          <p role="alert" className="text-danger w-full text-sm font-medium">
            {state.error}
          </p>
        )}
        {state.ok && !quiet && !pending && (
          <p role="status" className="text-on-joined-soft w-full text-sm font-medium">
            {state.ok}
          </p>
        )}
      </form>
    </FormContext>
  );
}

export function Submit({
  children,
  tone = "primary",
  className = "",
  name,
  value,
  confirm,
}: {
  children: React.ReactNode;
  tone?: keyof typeof button;
  className?: string;
  /** Sent with the form, for forms with more than one way to submit. */
  name?: string;
  value?: string;
  /** Asks first, for things that are hard to take back. */
  confirm?: string;
}) {
  const { pending } = use(FormContext);
  return (
    <button
      type="submit"
      name={name}
      value={value}
      disabled={pending}
      onClick={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
      className={`${button[tone]} ${className}`}
    >
      {children}
    </button>
  );
}

interface FieldProps {
  name: string;
  label: string;
  hint?: string;
  defaultValue?: string | number | null;
  hideLabel?: boolean;
}

function useField(name: string, initial: FieldProps["defaultValue"], hint?: string) {
  const { state } = use(FormContext);
  const error = state.fields?.[name];
  const id = `${useId()}-${name}`; // several forms on a page may share field names
  return {
    error,
    props: {
      id,
      name,
      // Remounts with what was typed after a failed submit (React resets forms after an action).
      defaultValue: state.values?.[name] ?? initial ?? "",
      "aria-invalid": !!error,
      "aria-describedby": error ? `${id}-error` : hint ? `${id}-hint` : undefined,
    },
  };
}

function Wrap({
  id,
  label,
  hint,
  error,
  hideLabel,
  children,
}: Omit<FieldProps, "defaultValue"> & { id: string; error?: string; children: React.ReactNode }) {
  return (
    <div className="flex w-full flex-col gap-1.5">
      <label htmlFor={id} className={hideLabel ? "sr-only" : field.label}>
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} className={field.error}>
          {error}
        </p>
      ) : (
        hint && (
          <p id={`${id}-hint`} className={field.hint}>
            {hint}
          </p>
        )
      )}
    </div>
  );
}

/** For fields that aren't one of the inputs below. */
export function FieldError({ name }: { name: string }) {
  const { state } = use(FormContext);
  const error = state.fields?.[name];
  return error ? <p className={field.error}>{error}</p> : null;
}

export function TextField({
  defaultValue,
  type = "text",
  placeholder,
  maxLength,
  ...rest
}: FieldProps & { type?: string; placeholder?: string; maxLength?: number }) {
  const { error, props } = useField(rest.name, defaultValue, rest.hint);
  return (
    <Wrap {...rest} id={props.id} error={error}>
      <input
        {...props}
        type={type}
        placeholder={placeholder}
        maxLength={maxLength}
        className={field.input}
      />
    </Wrap>
  );
}

export function TextArea({
  defaultValue,
  rows = 4,
  placeholder,
  maxLength,
  ...rest
}: FieldProps & { rows?: number; placeholder?: string; maxLength?: number }) {
  const { error, props } = useField(rest.name, defaultValue, rest.hint);
  return (
    <Wrap {...rest} id={props.id} error={error}>
      <textarea
        {...props}
        rows={rows}
        placeholder={placeholder}
        maxLength={maxLength}
        className={`${field.input} py-3 leading-relaxed`}
      />
    </Wrap>
  );
}

export function SelectField({
  defaultValue,
  options,
  ...rest
}: FieldProps & { options: Record<string, string> }) {
  const { error, props } = useField(rest.name, defaultValue, rest.hint);
  return (
    <Wrap {...rest} id={props.id} error={error}>
      <select key={String(props.defaultValue)} {...props} className={field.input}>
        {Object.entries(options).map(([value, text]) => (
          <option key={value} value={value}>
            {text}
          </option>
        ))}
      </select>
    </Wrap>
  );
}

export function CheckField({
  name,
  label,
  hint,
  defaultChecked,
}: {
  name: string;
  label: string;
  hint?: string;
  defaultChecked: boolean;
}) {
  return (
    <label className="flex min-h-11 items-start gap-3">
      <input
        type="checkbox"
        name={name}
        defaultChecked={defaultChecked}
        className="mt-1 size-5 flex-none accent-[var(--primary)]"
      />
      <span>
        <span className="font-semibold">{label}</span>
        {hint && <span className="text-ink-quiet block text-sm leading-relaxed">{hint}</span>}
      </span>
    </label>
  );
}

/** One button that runs an action with fixed values. */
export function ActionButton({
  action,
  hidden,
  children,
  tone = "secondary",
  confirm,
  className,
}: {
  action: FormAction;
  hidden: Record<string, string>;
  children: React.ReactNode;
  tone?: keyof typeof button;
  /** Asks first, for things that are hard to take back. */
  confirm?: string;
  className?: string;
}) {
  const [state, run, pending] = useActionState(action, {});
  return (
    <form
      action={run}
      onSubmit={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
      className="flex flex-col items-start gap-1"
    >
      {Object.entries(hidden).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <button type="submit" disabled={pending} className={`${button[tone]} ${className ?? ""}`}>
        {children}
      </button>
      {state.error && (
        <p role="alert" className="text-danger max-w-xs text-sm font-medium">
          {state.error}
        </p>
      )}
    </form>
  );
}
