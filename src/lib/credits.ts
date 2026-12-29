// Running out of Replicate credit stops everything the AI does, so it gets its
// own notice beside the Generate buttons rather than a passing error. The
// server sends one of these messages and the studio recognises it.
//
// Replicate's API can't report a balance, so a refused job is the only signal.
export const BILLING_URL = "https://replicate.com/account/billing";

export const CREDIT_MESSAGES = {
  out: "Out of AI credits. Add credit on Replicate, wait a few minutes, then try again.",
  low: "AI credits are running low, so Replicate is limiting how fast pictures can be made. Add credit, or make one at a time.",
};

export type CreditState = keyof typeof CREDIT_MESSAGES;

export function creditStateOf(message: string | null | undefined): CreditState | null {
  if (message === CREDIT_MESSAGES.out) return "out";
  if (message === CREDIT_MESSAGES.low) return "low";
  return null;
}
