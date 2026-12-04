import { auth } from "@clerk/nextjs/server";
import {
  getEvalSummary,
  listAssessments,
  type AssessmentRow,
  type EvalSummary,
} from "@/lib/api";
import { Console } from "./console";
import { Landing } from "./landing";

export default async function Home() {
  const { userId, getToken } = await auth();

  return (
    <main className="flex flex-1 flex-col">
      {userId ? <Console {...(await initialState(getToken))} /> : <Landing />}
    </main>
  );
}

/**
 * The run list and the eval summary are user-scoped, so both are read on the
 * server with the caller's own token and handed to the console as its
 * starting state.
 */
async function initialState(
  getToken: () => Promise<string | null>,
): Promise<{ initialRuns: AssessmentRow[]; initialSummary: EvalSummary | null }> {
  const token = await getToken();
  // A cold or unreachable API should still render the console.
  const [initialRuns, initialSummary] = await Promise.all([
    listAssessments(token).catch(() => []),
    getEvalSummary(token).catch(() => null),
  ]);
  return { initialRuns, initialSummary };
}
