/** Lobby-shaped placeholder while the interview loads. */
export default function Loading() {
  return (
    <div role="status" aria-label="Loading your interview" className="frame-glow min-h-dvh">
      <div className="mx-auto grid w-full max-w-5xl gap-4 px-4 py-16 md:grid-cols-[1fr_1.25fr] md:px-8">
        <div className="flex flex-col gap-4 rounded-card border border-rule bg-paper p-6">
          <div className="flex items-center gap-4">
            <span className="relative inline-flex size-16 text-lilac">
              <span className="orbit" />
              <span className="skeleton size-16 rounded-full" />
            </span>
            <div className="flex flex-1 flex-col gap-2">
              <span className="skeleton h-4 w-24" />
              <span className="skeleton h-3 w-40" />
            </div>
          </div>
          <span className="skeleton mt-4 h-8 w-3/4" />
          {[0, 1, 2].map((i) => <span key={i} className="skeleton h-4" />)}
        </div>
        <div className="flex flex-col gap-4 rounded-card border border-rule bg-paper p-6">
          {[0, 1, 2].map((i) => <span key={i} className="skeleton h-16" />)}
          <span className="skeleton h-11 rounded-full" />
        </div>
      </div>
    </div>
  );
}
