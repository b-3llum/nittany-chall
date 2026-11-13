export function ExerciseCard({ scenario, artifact, task }: { scenario: string; artifact: string[]; task: string }) {
  return (
    <div className="flex flex-col gap-4">
      <p className="t-body"><span className="t-label">Scenario. </span>{scenario}</p>
      <pre className="overflow-x-auto rounded-xl bg-paper-2 p-4 md:p-5 font-mono text-[14px] leading-[1.7] md:text-[15px] whitespace-pre-wrap break-words">
        {artifact.join("\n")}
      </pre>
      <p className="t-body"><span className="t-label">Your task. </span>{task}</p>
    </div>
  );
}

export function GradeView({
  score,
  grade,
}: {
  score: number;
  grade: { verdict: string; gotRight: string[]; missed: string[]; feedback: string };
}) {
  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-baseline gap-3">
        <p className="t-title t-num">{score}<span className="t-section text-ink-2">/10</span></p>
        <p className="t-card">{grade.verdict}</p>
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <p className="t-label text-good">What you got</p>
          <ul className="mt-2 flex list-disc flex-col gap-1.5 pl-5 t-small">
            {(grade.gotRight.length ? grade.gotRight : ["Nothing yet. That's what practice is for."]).map((x, i) => <li key={i}>{x}</li>)}
          </ul>
        </div>
        <div>
          <p className="t-label text-bad">What you missed</p>
          <ul className="mt-2 flex list-disc flex-col gap-1.5 pl-5 t-small">
            {(grade.missed.length ? grade.missed : ["Nothing. Nice work."]).map((x, i) => <li key={i}>{x}</li>)}
          </ul>
        </div>
      </div>
      <p className="t-body rounded-xl bg-accent-soft p-4">{grade.feedback}</p>
    </div>
  );
}
