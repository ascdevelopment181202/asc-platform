// Pure scoring for the weekly report. No I/O.

export type Readiness = { key: string; label: string; ok: boolean; weight: number; detail: string };

/** 0 to 100: the share of weighted checks that pass. */
export function readinessScore(items: Readiness[]): number {
  const total = items.reduce((n, r) => n + r.weight, 0);
  if (!total) return 0;
  return Math.round((items.filter((r) => r.ok).reduce((n, r) => n + r.weight, 0) / total) * 100);
}

/**
 * The AI visibility score, 0 to 100. When AI answers have been checked, 60% is how often they name the business
 * and 40% is how ready the site is; before any checks it's readiness alone.
 */
export function aiScore(measured: { named: number; asked: number } | null, readiness: number): number | null {
  if (!measured || !measured.asked) return readiness;
  return Math.round(0.6 * ((measured.named / measured.asked) * 100) + 0.4 * readiness);
}

export function grade(score: number | null): { label: string; tone: "good" | "warn" | "poor" | "bad" } {
  if (score == null) return { label: "Not measured", tone: "warn" };
  if (score >= 75) return { label: "Strong", tone: "good" };
  if (score >= 50) return { label: "Fair", tone: "warn" };
  if (score >= 25) return { label: "Weak", tone: "poor" };
  return { label: "Very weak", tone: "bad" };
}
