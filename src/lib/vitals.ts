import "server-only";

export const VITAL_NAMES = ["TTFB", "FCP", "LCP", "CLS", "INP"] as const;
export type VitalName = (typeof VITAL_NAMES)[number];

export interface VitalRecord {
  name: VitalName;
  value: number;
  rating: "good" | "needs-improvement" | "poor" | "unknown";
  path: string;
  at: number;
}

export interface VitalSummary {
  name: VitalName;
  p75: number | null;
  samples: number;
  rating: "good" | "needs-improvement" | "poor" | "unknown";
  unit: "ms" | "score";
}

const holder = globalThis as typeof globalThis & {
  __libgenFaVitals?: VitalRecord[];
};
const MAX_RECORDS = 600;

export function isVitalName(value: unknown): value is VitalName {
  return (
    typeof value === "string" &&
    (VITAL_NAMES as readonly string[]).includes(value)
  );
}

export function ratingFor(name: VitalName, value: number) {
  const thresholds: Record<VitalName, [number, number]> = {
    TTFB: [800, 1800],
    FCP: [1800, 3000],
    LCP: [2500, 4000],
    CLS: [0.1, 0.25],
    INP: [200, 500],
  };
  const [good, poor] = thresholds[name];
  if (value <= good) return "good" as const;
  if (value <= poor) return "needs-improvement" as const;
  return "poor" as const;
}

export function recordVital(record: VitalRecord) {
  if (!holder.__libgenFaVitals) holder.__libgenFaVitals = [];
  holder.__libgenFaVitals.push(record);
  if (holder.__libgenFaVitals.length > MAX_RECORDS) {
    holder.__libgenFaVitals.splice(
      0,
      holder.__libgenFaVitals.length - MAX_RECORDS,
    );
  }
}

export function summarizeVitals(): VitalSummary[] {
  const records = holder.__libgenFaVitals ?? [];
  return VITAL_NAMES.map((name) => {
    const values = records
      .filter((record) => record.name === name)
      .map((record) => record.value)
      .sort((a, b) => a - b);
    if (!values.length) {
      return {
        name,
        p75: null,
        samples: 0,
        rating: "unknown" as const,
        unit: name === "CLS" ? ("score" as const) : ("ms" as const),
      };
    }
    const index = Math.min(values.length - 1, Math.floor(values.length * 0.75));
    const p75 = values[index];
    return {
      name,
      p75,
      samples: values.length,
      rating: ratingFor(name, p75),
      unit: name === "CLS" ? ("score" as const) : ("ms" as const),
    };
  });
}
