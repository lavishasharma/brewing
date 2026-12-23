export function Field({
  label,
  hint,
  className,
  children,
}: {
  label: string;
  hint?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <label className={`block ${className ?? ""}`}>
      <span className="mb-1 block text-sm font-semibold">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-sm text-soft">{hint}</span>}
    </label>
  );
}

export function PageTitle({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <header className="mb-8">
      <h1 className="text-4xl leading-none font-extrabold tracking-tight sm:text-5xl">{title}</h1>
      {children && <div className="mt-3 max-w-prose text-lg text-soft">{children}</div>}
    </header>
  );
}

/** One option of a radio group, drawn as a button. */
export function Choice({ label, ...input }: { label: string } & React.ComponentProps<"input">) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center rounded-lg border border-rule bg-card px-3.5 font-medium has-checked:border-ink has-checked:bg-ink has-checked:text-paper has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-signal">
      <input type="radio" className="sr-only" {...input} />
      {label}
    </label>
  );
}
