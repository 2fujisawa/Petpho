"use client";

import type { ReactNode } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { creditStateOf, type CreditState } from "@/lib/credits";
import { CreditNotice } from "./Credits";
import { errorBox } from "./ui";

// Shared by every tab that has one. `credits` is set once the AI is refused for
// lack of credit.
export type PanelState = { open: boolean; toggle: () => void; credits: CreditState | null };

// The settings docked to the right of a stage (below it on small screens), with
// a tab on its edge that tucks it away and brings it back.
export function SidePanel({ name, panel, error, footer, roomy, children }: {
  name: string;
  panel: PanelState;
  error: string | null | undefined;
  footer: ReactNode;
  roomy?: boolean;
  children: ReactNode;
}) {
  const { open, toggle, credits } = panel;
  return (
    <div className={`side-panel relative z-10 flex-shrink-0 ${open ? "lg:w-[340px]" : "lg:w-0"}`}>
      <button type="button" onClick={toggle} aria-expanded={open}
        aria-label={open ? "Hide settings" : "Show settings"} title={open ? "Hide settings" : "Show settings"}
        className="absolute bottom-full left-1/2 flex h-7 w-16 -translate-x-1/2 items-center justify-center rounded-t-2xl border border-b-0 border-brand/25 bg-white text-zinc-700 transition-colors hover:bg-brand hover:text-black lg:bottom-auto lg:left-auto lg:right-full lg:top-1/2 lg:h-16 lg:w-6 lg:-translate-y-1/2 lg:translate-x-0 lg:rounded-l-2xl lg:rounded-tr-none lg:border-b lg:border-r-0">
        <ChevronRight size={18} aria-hidden className={`hidden transition-transform duration-300 lg:block ${open ? "" : "rotate-180"}`} />
        <ChevronDown size={18} aria-hidden className={`transition-transform duration-300 lg:hidden ${open ? "" : "rotate-180"}`} />
      </button>
      <aside aria-label={name} inert={!open}
        className={`flex flex-col border-t border-brand/25 bg-white shadow-[-12px_0_32px_rgba(160,80,10,0.07)] lg:h-full lg:w-[340px] lg:border-l lg:border-t-0 ${
          open ? "" : "max-lg:hidden"
        }`}>
        <div className={`flex min-h-0 flex-1 flex-col px-5 lg:overflow-y-auto ${roomy ? "gap-6 py-5" : "gap-3.5 py-4"}`}>{children}</div>
        <div className="flex flex-col gap-3 border-t border-brand/15 p-4">
          {credits && <CreditNotice state={credits} />}
          {error && !creditStateOf(error) && <p role="alert" className={errorBox}>{error}</p>}
          {footer}
        </div>
      </aside>
    </div>
  );
}
