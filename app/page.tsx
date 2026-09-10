import { auth } from "@clerk/nextjs/server";
import { SignInButton } from "@clerk/nextjs";
import { listAssessments, type AssessmentRow } from "@/lib/api";
import { stageStatuses } from "@/lib/pipeline";
import { Console } from "./console";
import { PipelineGraph } from "./pipeline-graph";

export default async function Home() {
  const { userId, getToken } = await auth();

  return (
    <main className="surface-grid flex-1">
      {userId ? <Console initialRuns={await runsFor(getToken)} /> : <Landing />}
    </main>
  );
}

/**
 * The run list is user-scoped, so it is read on the server with the caller's
 * own token and handed to the console as its starting state.
 */
async function runsFor(
  getToken: () => Promise<string | null>,
): Promise<AssessmentRow[]> {
  try {
    return await listAssessments(await getToken());
  } catch {
    // A cold or unreachable API should still render the console.
    return [];
  }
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
          enough to publish, holds back the calls it is unsure about, and writes
          the instructions for fixing the rest. Every hop is logged, so the
          agent&apos;s decisions can be scored rather than trusted.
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
