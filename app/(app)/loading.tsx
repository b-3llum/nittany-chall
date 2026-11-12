/** Shown inside the app shell while a page loads: the page's shape, softly shimmering. */
export default function Loading() {
  return (
    <div role="status" aria-label="Loading" className="flex flex-col gap-6">
      <div className="flex flex-col gap-2.5">
        <span className="skeleton h-8 w-64 max-w-full" />
        <span className="skeleton h-4 w-96 max-w-full" />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="flex items-center gap-4 rounded-card border border-rule bg-paper p-4">
            <span className="skeleton size-14 shrink-0 rounded-full" />
            <div className="flex flex-1 flex-col gap-2">
              <span className="skeleton h-3 w-2/3" />
              <span className="skeleton h-5 w-1/3" />
            </div>
          </div>
        ))}
      </div>
      <div className="grid gap-3 lg:grid-cols-12">
        <div className="flex h-72 flex-col gap-3 rounded-card border border-rule bg-paper p-5 lg:col-span-8">
          <span className="skeleton h-4 w-40" />
          <span className="skeleton flex-1" />
        </div>
        <div className="flex h-72 flex-col gap-3 rounded-card border border-rule bg-paper p-5 lg:col-span-4">
          <span className="skeleton h-4 w-32" />
          {[0, 1, 2, 3].map((i) => <span key={i} className="skeleton h-10" />)}
        </div>
      </div>
    </div>
  );
}
