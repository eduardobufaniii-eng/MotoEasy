import { clamp, keyOf } from "./format";
import type { AppState, Shift, Tx } from "./types";

export const shiftKm = (s: Shift) => Math.max(0, Math.round(s.kmEnd - s.kmStart));

export const shiftHours = (s: Shift) =>
  Math.max(0, (new Date(s.end).getTime() - new Date(s.start).getTime()) / 3_600_000);

/** turnos com menos de 1 minuto são lixo de fechamento automático e não entram na conta */
export const MIN_SHIFT_H = 1 / 60;

const countedShifts = (list: Shift[]) => list.filter((s) => shiftHours(s) >= MIN_SHIFT_H);

export function avgSpeed(shifts: Shift[]) {
  const valid = shifts.filter((s) => shiftHours(s) > 0.2 && shiftKm(s) > 0);
  const km = valid.reduce((a, s) => a + shiftKm(s), 0);
  const h = valid.reduce((a, s) => a + shiftHours(s), 0);
  if (!h) return 24;
  return clamp(km / h, 15, 70);
}

export function closeHourOn(day: Date, hhmm: string) {
  const [h, m] = String(hhmm || "23:00")
    .split(":")
    .map(Number);
  const d = new Date(day);
  d.setHours(Number.isFinite(h) ? h : 23, Number.isFinite(m) ? m : 0, 0, 0);
  return d;
}

const sum = (list: Tx[]) => list.reduce((a, t) => a + t.amount, 0);

export type DayStats = {
  key: string;
  gross: number;
  exp: number;
  net: number;
  hours: number;
  km: number;
  txCount: number;
  shiftCount: number;
  platforms: { name: string; value: number }[];
};

export function dayStats(state: AppState, day: Date = new Date()): DayStats {
  const k = keyOf(day);
  const txs = state.tx.filter((t) => keyOf(t.ts) === k);
  const shifts = countedShifts(state.shifts.filter((s) => keyOf(s.start) === k));
  const gross = sum(txs.filter((t) => t.type === "in"));
  const exp = sum(txs.filter((t) => t.type === "out"));

  const byPlatform = new Map<string, number>();
  txs
    .filter((t) => t.type === "in")
    .forEach((t) => byPlatform.set(t.tag, (byPlatform.get(t.tag) ?? 0) + t.amount));

  return {
    key: k,
    gross,
    exp,
    net: gross - exp,
    hours: shifts.reduce((a, s) => a + shiftHours(s), 0),
    km: shifts.reduce((a, s) => a + shiftKm(s), 0),
    txCount: txs.length,
    shiftCount: shifts.length,
    platforms: [...byPlatform.entries()]
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value),
  };
}

export function lastDays(state: AppState, n: number) {
  const out: { key: string; label: string; net: number; gross: number }[] = [];
  const now = new Date();
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    const st = dayStats(state, d);
    out.push({
      key: st.key,
      label: String(d.getDate()).padStart(2, "0"),
      net: st.net,
      gross: st.gross,
    });
  }
  return out;
}

export function monthStats(state: AppState) {
  const now = new Date();
  const k = keyOf(now).slice(0, 7);
  const txs = state.tx.filter((t) => keyOf(t.ts).slice(0, 7) === k);
  const gross = sum(txs.filter((t) => t.type === "in"));
  const exp = sum(txs.filter((t) => t.type === "out"));
  const shifts = countedShifts(state.shifts.filter((s) => keyOf(s.start).slice(0, 7) === k));
  return {
    gross,
    exp,
    net: gross - exp,
    hours: shifts.reduce((a, s) => a + shiftHours(s), 0),
    km: shifts.reduce((a, s) => a + shiftKm(s), 0),
  };
}

export function shiftIncome(state: AppState, s: Shift) {
  const a = new Date(s.start).getTime();
  const b = new Date(s.end).getTime();
  return state.tx
    .filter((t) => {
      const ts = new Date(t.ts).getTime();
      return t.type === "in" && ts >= a && ts <= b;
    })
    .reduce((acc, t) => acc + t.amount, 0);
}

export const oilProgress = (v: { km: number; oilLastKm: number; oilInterval: number }) => {
  const since = Math.max(0, v.km - v.oilLastKm);
  const pct = v.oilInterval > 0 ? since / v.oilInterval : 0;
  return { since, pct };
};
