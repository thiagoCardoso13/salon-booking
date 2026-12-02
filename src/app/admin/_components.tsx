"use client";

import { startTransition, useActionState, useEffect, useRef, type ReactNode } from "react";
import type { AdminState } from "./(panel)/actions";

export const inputClass =
  "w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 outline-none focus:border-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:border-zinc-300";
export const primaryButton =
  "rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300";

type Action = (prev: AdminState | null, formData: FormData) => Promise<AdminState>;

/**
 * Form wired to a server action. It submits through a transition instead of the
 * form action prop so fields keep what the owner typed when validation fails.
 */
export function AdminForm({
  action,
  submit,
  children,
  resetOnSuccess = false,
  className = "space-y-4",
}: {
  action: Action;
  submit: string;
  children: ReactNode;
  resetOnSuccess?: boolean;
  className?: string;
}) {
  const [state, formAction, pending] = useActionState(action, null);
  const ref = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state?.saved && resetOnSuccess) ref.current?.reset();
  }, [state, resetOnSuccess]);

  return (
    <form
      ref={ref}
      className={className}
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startTransition(() => formAction(data));
      }}
    >
      {children}
      {state?.errors && state.errors.length > 0 && (
        <ul role="alert" className="space-y-1 rounded-lg bg-red-50 p-3 text-sm text-red-800 dark:bg-red-950 dark:text-red-200">
          {state.errors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}
      <div className="flex items-center gap-3">
        <button type="submit" disabled={pending} className={primaryButton}>
          {pending ? "Saving…" : submit}
        </button>
        {state?.saved && !pending && <span role="status" className="text-sm text-green-700 dark:text-green-300">Saved</span>}
      </div>
    </form>
  );
}

/** Submit button that asks for confirmation first. */
export function ConfirmButton({ children, message, className }: { children: ReactNode; message: string; className?: string }) {
  return (
    <button
      type="submit"
      className={className}
      onClick={(e) => {
        if (!window.confirm(message)) e.preventDefault();
      }}
    >
      {children}
    </button>
  );
}
