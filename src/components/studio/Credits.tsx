import { ArrowUpRight, Coins } from "lucide-react";
import { BILLING_URL, type CreditState } from "@/lib/credits";

const NOTICE: Record<CreditState, { title: string; text: string }> = {
  out: {
    title: "Out of AI credits",
    text: "Nothing new can be made until credit is added. Your saved pictures are safe. After adding it, wait a few minutes and try again.",
  },
  low: {
    title: "AI credits are running low",
    text: "Replicate is limiting how fast pictures can be made. Add credit, or make one at a time.",
  },
};

// Stays up on every tab that uses the AI until something is made again.
export function CreditNotice({ state }: { state: CreditState }) {
  const { title, text } = NOTICE[state];
  return (
    <div role="alert" className={`rounded-2xl border-2 p-3.5 animate-scale-in ${
      state === "out" ? "border-red-500 bg-red-50" : "border-amber-400 bg-amber-50"
    }`}>
      <p className="flex items-center gap-2 text-[15px] font-bold text-zinc-950">
        <Coins size={19} aria-hidden className={state === "out" ? "text-red-600" : "text-amber-600"} /> {title}
      </p>
      <p className="mt-1.5 text-xs leading-relaxed text-zinc-700">{text}</p>
      <a href={BILLING_URL} target="_blank" rel="noreferrer"
        className="mt-3 flex h-10 items-center justify-center gap-1.5 rounded-full bg-zinc-900 text-[13px] font-bold text-white transition-colors hover:bg-black">
        Add credit on Replicate <ArrowUpRight size={15} aria-hidden />
      </a>
    </div>
  );
}
