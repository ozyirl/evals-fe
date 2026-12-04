import {
  SignInButton,
  SignUpButton,
  Show,
  UserButton,
} from "@clerk/nextjs";
import { boxButtonClass } from "@/components/ui/panel";
import { ServerStatus } from "./server-status";

/** 44px bar: product name on the left, API health and the account on the right. */
export function SiteHeader() {
  return (
    <header className="sticky top-0 z-20 h-11 shrink-0 border-b border-line bg-ink">
      <div className="mx-auto flex h-full w-full max-w-[1600px] items-center gap-3 px-4">
        <span
          aria-hidden
          className="grid size-6 shrink-0 place-items-center rounded-[4px] border border-line bg-raised text-brand"
        >
          <svg
            viewBox="0 0 24 24"
            className="size-3.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          >
            <path d="M20 12a8 8 0 1 1-2.6-5.9" />
            <path d="M20 4v4.5h-4.5" />
          </svg>
        </span>
        <p className="min-w-0 truncate text-[13px] font-medium tracking-tight">
          Closed-loop evals
          <span className="ml-2 hidden font-normal text-faint sm:inline">
            Multimodal food-photo agent
          </span>
        </p>

        <div className="ml-auto flex items-center gap-2">
          <ServerStatus />
          <Show when="signed-out">
            <SignInButton mode="modal">
              <button type="button" className={boxButtonClass}>
                Sign in
              </button>
            </SignInButton>
            <SignUpButton mode="modal">
              <button type="button" className={boxButtonClass}>
                Create account
              </button>
            </SignUpButton>
          </Show>
          <Show when="signed-in">
            <UserButton />
          </Show>
        </div>
      </div>
    </header>
  );
}
