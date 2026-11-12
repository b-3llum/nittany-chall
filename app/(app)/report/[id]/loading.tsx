import { AnalyzingCard } from "@/components/interview/parts";

/** The report may still be generated on first open: show the same progress card as the interview room. */
export default function Loading() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center py-10">
      <AnalyzingCard />
    </div>
  );
}
