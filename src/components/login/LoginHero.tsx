import { Suspense } from "react";
import Image from "next/image";
import { ArrowUpRight } from "lucide-react";
import { Artboard } from "@/components/Artboard";
import { AccessForm } from "./AccessForm";

export function LoginHero() {
  return (
    <Artboard className="min-h-dvh text-zinc-950">
      <header className="flex items-center justify-between gap-6 border-b border-black/[0.07] bg-white/60 px-5 py-4 sm:px-10">
        <div className="flex items-center gap-3">
          <Image src="/logo.png" alt="" width={44} height={44} priority className="h-11 w-11" />
          <span className="text-2xl font-bold tracking-tight">petpho</span>
          <span className="ml-2 hidden border-l border-black/20 pl-4 text-xs text-zinc-600 sm:block">
            Team access
          </span>
        </div>
        <a
          href="https://pet.nftlife.jp/"
          target="_blank"
          rel="noreferrer"
          className="login-focus flex items-center gap-2 rounded-full bg-brand px-5 py-3 text-sm font-semibold text-black transition-colors hover:bg-brand/90"
        >
          Visit Petpho <ArrowUpRight size={15} aria-hidden />
        </a>
      </header>

      <section className="flex flex-1 flex-col items-center justify-center px-5 py-14 text-center">
        <p className="mb-6 flex items-center gap-4 text-sm font-semibold text-zinc-800 before:h-px before:w-10 before:bg-brand after:h-px after:w-10 after:bg-brand sm:before:w-16 sm:after:w-16">
          Petpho Studio
        </p>

        <h1 className="text-[clamp(2.1rem,7vw,6.5rem)] font-bold leading-[1.04] tracking-[-0.045em]">
          Turn your pet
          <span className="animate-fade-up block text-brand">
            into Pixar-style art.
          </span>
        </h1>

        <p className="mb-9 mt-7 max-w-md text-balance text-base leading-relaxed text-zinc-600 sm:text-lg">
          Upload a photo, describe the scene and get a 3D character portrait.
        </p>

        <Suspense fallback={<div className="h-16" />}>
          <AccessForm />
        </Suspense>
      </section>
    </Artboard>
  );
}
