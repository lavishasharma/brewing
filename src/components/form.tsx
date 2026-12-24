"use client";

import { LoaderCircle } from "lucide-react";
import {
  createContext,
  startTransition,
  use,
  useActionState,
  useEffect,
  useState,
  useTransition,
} from "react";
import type { FormState } from "@/lib/forms";

const FormContext = createContext<{ state: FormState; pending: boolean }>({
  state: {},
  pending: false,
});

export const useFormState = () => use(FormContext);

/** A form bound to a server action. It still submits before JavaScript has loaded. */
export function ActionForm({
  action,
  className,
  children,
}: {
  action: (state: FormState, form: FormData) => Promise<FormState>;
  className?: string;
  children: React.ReactNode;
}) {
  const [state, run, pending] = useActionState(action, {});
  return (
    <form
      action={run}
      className={className}
      onSubmit={(event) => {
        // React empties a form after its action runs, which would throw away
        // what someone typed when there is still an error to fix.
        event.preventDefault();
        const { submitter } = event.nativeEvent as SubmitEvent;
        const data = new FormData(event.currentTarget, submitter);
        startTransition(() => run(data));
      }}
    >
      <FormContext value={{ state, pending }}>{children}</FormContext>
    </form>
  );
}

/** Shows the outcome of the surrounding form. */
export function FormMessage() {
  const { state, pending } = useFormState();
  return (
    <p role="status" className={`text-sm font-medium empty:hidden ${state.error ? "text-bad" : "text-good"}`}>
      {pending ? null : (state.error ?? state.message)}
    </p>
  );
}

export function SubmitButton({
  children,
  className = "btn btn-ribbon",
  name,
  value,
}: {
  children: React.ReactNode;
  className?: string;
  name?: string;
  value?: string;
}) {
  const { pending } = useFormState();
  return (
    <button type="submit" name={name} value={value} disabled={pending} className={className}>
      {pending && <Spinner />}
      {children}
    </button>
  );
}

export function Spinner() {
  return <LoaderCircle aria-hidden size={18} className="animate-spin" />;
}

/** A button that runs one server action. With `confirm`, it asks once more in place. */
export function ActionButton({
  action,
  confirm,
  className = "btn btn-line",
  label,
  children,
}: {
  action: () => Promise<FormState>;
  confirm?: string;
  className?: string;
  /** For screen readers, when the button only shows an icon. */
  label?: string;
  children: React.ReactNode;
}) {
  const [pending, start] = useTransition();
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (!asking) return;
    const timer = setTimeout(() => setAsking(false), 5000);
    return () => clearTimeout(timer);
  }, [asking]);

  return (
    <>
      <button
        type="button"
        className={className}
        disabled={pending}
        aria-label={asking ? undefined : label}
        title={label}
        onClick={() => {
          if (confirm && !asking) return setAsking(true);
          setAsking(false);
          start(async () => {
            const result = await action();
            setError(result?.error);
          });
        }}
      >
        {pending && <Spinner />}
        {asking ? confirm : pending && label ? null : children}
      </button>
      {error && (
        <span role="alert" className="text-sm font-medium text-bad">
          {error}
        </span>
      )}
    </>
  );
}
