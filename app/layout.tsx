import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import {
  ClerkProvider,
  SignInButton,
  SignUpButton,
  Show,
  UserButton,
} from "@clerk/nextjs";
import { ServerStatus } from "./server-status";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Closed-loop evals",
  description:
    "Closed-loop evaluation for a multimodal food-photo agent: assess, route, enhance, judge, retry, publish — and score every hop.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-ink text-text flex flex-col">
        <ClerkProvider>
          <header className="sticky top-0 z-20 border-b border-line bg-ink/80 backdrop-blur">
            <div className="mx-auto flex w-full max-w-[1400px] items-center gap-4 px-5 py-3 sm:px-8">
              <div className="flex min-w-0 items-center gap-3">
                <span
                  aria-hidden
                  className="grid size-8 shrink-0 place-items-center rounded-lg border border-line bg-raised text-brand"
                >
                  <svg
                    viewBox="0 0 24 24"
                    className="size-4"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                  >
                    <path d="M20 12a8 8 0 1 1-2.6-5.9" />
                    <path d="M20 4v4.5h-4.5" />
                  </svg>
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold tracking-tight">
                    Closed-loop evals
                  </p>
                  <p className="truncate text-xs text-faint">
                    Multimodal food-photo agent
                  </p>
                </div>
              </div>

              <div className="ml-auto flex items-center gap-3">
                <ServerStatus />
                <Show when="signed-out">
                  <div className="flex items-center gap-2 text-sm">
                    <SignInButton mode="modal">
                      <button className="rounded-lg border border-line px-3 py-1.5 font-medium transition-colors hover:bg-raised">
                        Sign in
                      </button>
                    </SignInButton>
                    <SignUpButton mode="modal">
                      <button className="rounded-lg bg-text px-3 py-1.5 font-medium text-ink transition-opacity hover:opacity-90">
                        Sign up
                      </button>
                    </SignUpButton>
                  </div>
                </Show>
                <Show when="signed-in">
                  <UserButton />
                </Show>
              </div>
            </div>
          </header>
          {children}
        </ClerkProvider>
      </body>
    </html>
  );
}
