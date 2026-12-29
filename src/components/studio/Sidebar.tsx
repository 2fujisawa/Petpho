"use client";

import Image from "next/image";
import { Brush, Coins, LayoutGrid, LoaderCircle, LogOut, Mountain, PawPrint, Sparkles } from "lucide-react";
import { BILLING_URL, type CreditState } from "@/lib/credits";
import type { StudioTab } from "@/types/studio";

const TABS = [
  { id: "dashboard", name: "Dashboard", Icon: LayoutGrid },
  { id: "generate", name: "Create", Icon: Sparkles },
  { id: "scene", name: "Scene", Icon: Mountain },
  { id: "history", name: "Edit", Icon: Brush },
  { id: "originals", name: "Originals", Icon: PawPrint },
] as const;

const CREDIT_LINK = {
  fine: { name: "AI credits", look: "text-zinc-600 hover:bg-brand/[0.06] hover:text-zinc-900" },
  low: { name: "Low credits", look: "bg-amber-100 text-amber-900 hover:bg-amber-200" },
  out: { name: "No credits", look: "bg-red-600 text-white hover:bg-red-700" },
};

async function signOut() {
  await fetch("/api/auth", { method: "DELETE" }).catch(() => {});
  // A full document load, deliberately — not router.push(). Signing out has to
  // leave nothing behind, and a client-side navigation would keep the gallery,
  // prompts and cutout cache alive in memory.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.href = "/login";
}

export function Sidebar({
  active, counts, busy, credits, onNavigate,
}: {
  active: StudioTab;
  counts: Partial<Record<StudioTab, number>>;
  // Tabs with something still being made, which carries on whichever is open.
  busy: Partial<Record<StudioTab, boolean>>;
  credits: CreditState | null;
  onNavigate: (tab: StudioTab) => void;
}) {
  return (
    <nav aria-label="Studio" className="w-[76px] lg:w-[88px] flex-shrink-0 flex flex-col items-center overflow-y-auto bg-white border-r border-black/[0.07]">
      <div className="w-full flex justify-center border-b border-black/[0.07] py-3">
        <Image src="/logo.png" alt="Petpho" width={52} height={52} className="w-[52px] h-[52px]" />
      </div>

      <div className="w-full px-2 pt-5">
        <div className="relative flex flex-col gap-3">
          <span aria-hidden className="absolute inset-x-0 top-0 h-[68px] rounded-xl bg-brand/15 transition-transform duration-300 ease-[cubic-bezier(0.34,1.4,0.64,1)]"
            style={{ transform: `translateY(${TABS.findIndex((t) => t.id === active) * 80}px)` }} />
          {TABS.map(({ id, name, Icon }) => {
            const current = active === id;
            const count = counts[id] ?? 0;
            return (
              <button
                key={id}
                onClick={() => onNavigate(id)}
                aria-current={current ? "page" : undefined}
                aria-label={name}
                title={name}
                className={`relative flex h-[68px] flex-col items-center justify-center gap-1.5 rounded-xl transition-colors ${
                  current
                    ? "text-zinc-950 [&>svg]:text-brand"
                    : "text-zinc-600 hover:text-zinc-900 hover:bg-brand/[0.06]"
                }`}
              >
                <Icon size={22} strokeWidth={1.75} aria-hidden />
                <span className="text-[11px] font-semibold">{name}</span>
                {busy[id] && (
                  <span role="status" aria-label={`${name} is working`} className="absolute right-1.5 top-1 rounded-full bg-brand p-1 text-black animate-scale-in">
                    <LoaderCircle size={12} strokeWidth={2.5} aria-hidden className="animate-spin" />
                  </span>
                )}
                {count > 0 && (
                  <span className="absolute right-1.5 top-1 min-w-5 rounded-full bg-brand px-1.5 py-0.5 text-center text-[10px] font-semibold leading-none text-black tabular-nums">
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div className="mt-auto w-full border-t border-black/[0.07] p-2">
        <a
          href={BILLING_URL}
          target="_blank"
          rel="noreferrer"
          title="See or add AI credits on Replicate"
          className={`flex flex-col items-center gap-1.5 rounded-xl py-3 transition-colors ${CREDIT_LINK[credits ?? "fine"].look}`}
        >
          <Coins size={20} strokeWidth={1.75} aria-hidden />
          <span className="text-[11px] font-semibold">{CREDIT_LINK[credits ?? "fine"].name}</span>
        </a>
        <button
          onClick={signOut}
          aria-label="Log out"
          title="Log out"
          className="w-full flex flex-col items-center gap-1.5 rounded-xl py-3 text-zinc-600 hover:text-red-700 hover:bg-red-50 transition-colors"
        >
          <LogOut size={20} strokeWidth={1.75} aria-hidden />
          <span className="text-[11px] font-semibold">Log out</span>
        </button>
      </div>
    </nav>
  );
}
