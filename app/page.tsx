import { auth } from "@clerk/nextjs/server";
import { SignInButton } from "@clerk/nextjs";
import {
  getEvalSummary,
  listAssessments,
  type AssessmentRow,
  type EvalSummary,
} from "@/lib/api";
import { stageStatuses } from "@/lib/pipeline";
import { Console } from "./console";
import { PipelineGraph } from "./pipeline-graph";

export default async function Home() {
  const { userId, getToken } = await auth();

  return (
    <main className="surface-grid flex-1">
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

function Landing() {
  return (
    <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-8 px-5 py-14 sm:px-8">
      <div className="flex max-w-2xl flex-col gap-4">
        <span className="w-fit rounded-full border border-line px-2.5 py-1 text-[11px] text-muted">
          Agent design &amp; eval
        </span>
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
          Closed-loop evals for a multimodal agent
        </h1>
        <p className="text-[15px] leading-7 text-muted">
          A merchant uploads a food photo. An agent decides whether it is good
          enough to publish and holds back the calls it is unsure about. The
          rest are enhanced, judged against the original, and retried on a
          failed verdict until a candidate clears QA or the attempts run out.
          Every hop is logged, so the loop is scored — pass@k and a confusion
          matrix against human labels — rather than trusted.
        </p>
        <div className="flex items-center gap-3">
          <SignInButton mode="modal">
            <button className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-ink transition-opacity hover:opacity-90">
              Sign in to run it
            </button>
          </SignInButton>
          <span className="text-xs text-faint">
            Runs are scoped to your account.
          </span>
        </div>
      </div>

      <PipelineGraph
        statuses={stageStatuses([], "idle")}
        hops={[]}
        result={null}
      />
    </div>
  );
}
