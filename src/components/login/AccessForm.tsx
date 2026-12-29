"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowUpRight, Eye, EyeOff, LoaderCircle } from "lucide-react";
import { safeNextPath } from "@/lib/safeNextPath";

export function AccessForm() {
  const [code, setCode] = useState("");
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const searchParams = useSearchParams();

  useEffect(() => {
    inputRef.current?.focus({ preventScroll: true });
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (loading) return;
    if (!code.trim()) {
      inputRef.current?.focus();
      return;
    }
    setLoading(true);
    setError("");

    try {
      const res = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: code }),
      });

      if (!res.ok) {
        // Anything but a 401 (not configured, too many attempts) explains
        // itself, and calling it a wrong code would mislead.
        const data = await res.json().catch(() => null);
        setError(
          res.status === 401
            ? "That access code isn't right. Try again."
            : data?.error ?? "Something went wrong. Try again."
        );
        setCode("");
        inputRef.current?.focus();
        return;
      }

      router.replace(safeNextPath(searchParams.get("next")));
      router.refresh();
    } catch {
      setError("Something went wrong. Try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="w-full max-w-[400px]">
      <div className="access-field flex items-center rounded-full border-[1.5px] border-zinc-950 bg-white p-2 pl-7">
        <label htmlFor="access-code" className="sr-only">Access code</label>
        <input
          ref={inputRef}
          id="access-code"
          type={visible ? "text" : "password"}
          value={code}
          onChange={(e) => { setCode(e.target.value); setError(""); }}
          placeholder="Enter access code"
          autoComplete="current-password"
          autoCapitalize="none"
          spellCheck={false}
          aria-invalid={!!error}
          aria-describedby={error ? "access-error" : undefined}
          className="min-w-0 flex-1 bg-transparent text-base text-black outline-none placeholder:text-zinc-500"
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? "Hide access code" : "Show access code"}
          title={visible ? "Hide access code" : "Show access code"}
          className="login-focus mr-1 flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-black"
        >
          {visible ? <EyeOff size={20} aria-hidden /> : <Eye size={20} aria-hidden />}
        </button>
        <button
          type="submit"
          aria-label={loading ? "Entering the studio" : "Enter the studio"}
          className="login-focus flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-full bg-black text-white transition-transform hover:scale-105 active:scale-95"
        >
          {loading
            ? <LoaderCircle size={20} aria-hidden className="animate-spin" />
            : <ArrowUpRight size={20} aria-hidden />}
        </button>
      </div>
      <p id="access-error" role="alert" className="mt-5 min-h-5 text-sm text-red-700">{error}</p>
    </form>
  );
}
