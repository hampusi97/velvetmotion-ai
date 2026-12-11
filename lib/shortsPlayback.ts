export const KEN_BURNS_MOTIONS = [
  "zoom-in-left",
  "zoom-out-right",
  "pan-up",
  "pan-down",
  "drift-diagonal",
  "push-in-rise",
] as const;

export type KenBurnsMotion = (typeof KEN_BURNS_MOTIONS)[number];

const UNRELATED_STOCK =
  /gtv-videos-bucket|ElephantsDream|ForBiggerBlazes|ForBiggerMeltdowns|ForBiggerEscapes|ForBiggerFun|ForBiggerJoyrides|BigBuckBunny|Sintel|TearsOfSteel/i;

export function kenBurnsMotion(index: number): KenBurnsMotion {
  const n = KEN_BURNS_MOTIONS.length;
  return KEN_BURNS_MOTIONS[((index % n) + n) % n];
}

export function usableShortVideo(url?: string | null): string | null {
  const trimmed = (url || "").trim();
  if (!trimmed || UNRELATED_STOCK.test(trimmed)) return null;
  if (
    /^https?:\/\//i.test(trimmed) ||
    trimmed.startsWith("/") ||
    trimmed.startsWith("blob:") ||
    trimmed.startsWith("data:video/")
  ) {
    return trimmed;
  }
  return null;
}

export function isTypingTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== "object") return false;
  const el = target as { tagName?: string; isContentEditable?: boolean };
  const tag = (el.tagName || "").toUpperCase();
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  return Boolean(el.isContentEditable);
}

export function stepFromKey(key: string): -1 | 0 | 1 {
  if (key === "ArrowDown" || key === "PageDown" || key === "j" || key === "J") return 1;
  if (key === "ArrowUp" || key === "PageUp" || key === "k" || key === "K") return -1;
  return 0;
}

export function stepFromSwipe(deltaY: number, threshold = 48): -1 | 0 | 1 {
  if (deltaY > threshold) return 1;
  if (deltaY < -threshold) return -1;
  return 0;
}

export type WheelGate = { accum: number; lockedUntil: number };

export function stepFromWheel(
  gate: WheelGate,
  deltaY: number,
  now: number,
  opts?: { threshold?: number; lockMs?: number },
): { gate: WheelGate; step: -1 | 0 | 1 } {
  const threshold = opts?.threshold ?? 40;
  const lockMs = opts?.lockMs ?? 680;
  if (!Number.isFinite(deltaY) || deltaY === 0) return { gate, step: 0 };
  if (now < gate.lockedUntil) return { gate: { accum: 0, lockedUntil: gate.lockedUntil }, step: 0 };
  const accum = gate.accum + deltaY;
  if (Math.abs(accum) < threshold) return { gate: { accum, lockedUntil: 0 }, step: 0 };
  return { gate: { accum: 0, lockedUntil: now + lockMs }, step: accum > 0 ? 1 : -1 };
}
