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
      {children && <div className="mt-5 max-w-prose text-lg text-soft">{children}</div>}
    </header>
  );
}

/** One option of a radio group, drawn as a bookmark. */
export function Choice({ label, ...input }: { label: string } & React.ComponentProps<"input">) {
  return (
    <label className="btn btn-pick cursor-pointer has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-gilt">
      <input type="radio" className="sr-only" {...input} />
      {label}
    </label>
  );
}
