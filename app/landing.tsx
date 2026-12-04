import { SignInButton } from "@clerk/nextjs";
import { primaryButtonClass } from "@/components/ui/panel";
import { stageStatuses } from "@/lib/pipeline";
import { PipelineGraph } from "./pipeline-graph";

/** Signed-out view: what the loop does, and the empty diagram it fills in. */
export function Landing() {
  return (
    <div className="mx-auto flex w-full max-w-[1000px] flex-col gap-6 px-4 py-10 sm:py-14">
      <div className="flex max-w-2xl flex-col gap-4">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
          Closed-loop evals for a multimodal agent
        </h1>
        <p className="text-[14px] leading-7 text-muted">
          A merchant sends a food photo. Agent 1 decides whether it is good
          enough to publish and holds back the calls it is unsure about. The
          rest go to Agent 2 for an edit plan and Agent 3 for a candidate,
          which an LLM judge scores against the original. A failed verdict
          feeds back into the plan until a candidate passes or the attempts run
          out. Every hop is logged, so the loop is scored with pass@k and a
          confusion matrix against human labels instead of being trusted.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <SignInButton mode="modal">
            <button type="button" className={primaryButtonClass}>
              Sign in to run a photo
            </button>
          </SignInButton>
          <span className="text-[12px] text-faint">Runs are scoped to your account.</span>
        </div>
      </div>

      <PipelineGraph statuses={stageStatuses([], "idle")} hops={[]} result={null} />
    </div>
  );
}
