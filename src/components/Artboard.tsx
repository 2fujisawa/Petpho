"use client";

import { useRef } from "react";

const MARKS = Array.from({ length: 40 }, (_, i) => (i + 1) * 100);
const number = "absolute font-mono text-[10px] leading-none text-zinc-500";
const marker = "absolute bg-brand opacity-0 transition-opacity";

// The dotted artboard behind every page, with rulers that track the pointer.
export function Artboard({ className = "", children }: { className?: string; children: React.ReactNode }) {
  const topMarker = useRef<HTMLSpanElement>(null);
  const leftMarker = useRef<HTMLSpanElement>(null);

  function moveMarkers(e: React.PointerEvent<HTMLElement>) {
    if (!topMarker.current || !leftMarker.current) return;
    const box = e.currentTarget.getBoundingClientRect();
    topMarker.current.style.transform = `translateX(${e.clientX - box.left - 28}px)`;
    leftMarker.current.style.transform = `translateY(${e.clientY - box.top - 28}px)`;
    topMarker.current.style.opacity = leftMarker.current.style.opacity = "1";
  }

  return (
    <main onPointerMove={moveMarkers} className={`artboard relative min-w-0 flex flex-col overflow-hidden md:pl-7 md:pt-7 ${className}`}>
      <div aria-hidden className="pointer-events-none hidden md:block">
        <div className="ruler ruler-x absolute left-7 right-0 top-0 h-7 overflow-hidden border-b border-black/[0.07]">
          {MARKS.map((n) => <span key={n} className={`${number} top-1.5`} style={{ left: n + 4 }}>{n}</span>)}
          <span ref={topMarker} className={`${marker} left-0 top-0 h-full w-px`} />
        </div>
        <div className="ruler ruler-y absolute bottom-0 left-0 top-7 w-7 overflow-hidden border-r border-black/[0.07]">
          {MARKS.map((n) => <span key={n} className={`${number} left-1.5 rotate-180 [writing-mode:vertical-rl]`} style={{ top: n + 4 }}>{n}</span>)}
          <span ref={leftMarker} className={`${marker} left-0 top-0 h-px w-full`} />
        </div>
        <div className="absolute left-0 top-0 h-7 w-7 border-b border-r border-black/[0.07] bg-white" />
      </div>
      {children}
    </main>
  );
}
