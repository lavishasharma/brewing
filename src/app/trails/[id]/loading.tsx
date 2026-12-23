export default function Loading() {
  return (
    <div aria-hidden className="mx-auto max-w-6xl px-4 pt-10 sm:px-6">
      <div className="h-12 w-2/3 rounded bg-rule" />
      <div className="mt-4 h-5 w-1/3 rounded bg-rule" />
      <div className="mt-12 grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1fr)_26rem]">
        <div className="space-y-8">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="flex gap-4">
              <div className="size-10 rounded-full bg-rule" />
              <div className="flex-1 space-y-2">
                <div className="h-5 w-1/2 rounded bg-rule" />
                <div className="h-4 w-3/4 rounded bg-rule" />
              </div>
            </div>
          ))}
        </div>
        <div className="h-80 rounded-xl bg-rule" />
      </div>
    </div>
  );
}
