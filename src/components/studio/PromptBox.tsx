"use client";

import { Mic } from "lucide-react";
import { useDictation } from "@/hooks/useDictation";
import { label } from "./ui";

// A description, typed or spoken. ⌘/Ctrl + Enter submits it.
export function PromptBox({ id, title, value, placeholder, onChange, onSubmit, onError }: {
  id: string;
  title: string;
  value: string;
  placeholder: string;
  onChange: (update: (previous: string) => string) => void;
  onSubmit: () => void;
  onError: (message: string) => void;
}) {
  const { listening, toggle } = useDictation();
  const micName = listening ? "Stop listening" : "Dictate your prompt";
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className={label}>{title}</label>
      <div className="relative">
        <textarea id={id} rows={2} value={value} onChange={(e) => { const text = e.target.value; onChange(() => text); }}
          onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); onSubmit(); } }}
          placeholder={placeholder}
          className="block w-full resize-none rounded-2xl border border-brand/25 bg-white p-3 pr-12 text-sm text-zinc-900 placeholder-zinc-500 transition-shadow focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20" />
        <button type="button" aria-label={micName} title={micName}
          onClick={() => toggle(
            (spoken) => onChange((p) => (p ? `${p} ${spoken}` : spoken)),
            () => onError("Voice input isn't supported in this browser. Try Chrome."),
          )}
          className={`absolute bottom-2 right-2 flex h-9 w-9 items-center justify-center rounded-full transition-colors ${
            listening ? "animate-pulse bg-red-600 text-white" : "bg-brand/15 text-zinc-800 hover:bg-brand hover:text-black"
          }`}>
          <Mic size={16} aria-hidden />
        </button>
      </div>
    </div>
  );
}
