import { hoursText, keyOf, money, num, round2 } from "./format";
import { shiftHours, shiftKm } from "./stats";
import type { AppState } from "./types";

const DAY = 86_400_000;

export type ReportKind = "week" | "month";

export type RangeStats = {
  gross: number;
  exp: number;
  net: number;
  hours: number;
  km: number;
  deliveries: number;
  perHour: number;
  perKm: number;
  costPerKm: number;
  platforms: { name: string; value: number }[];
  expenses: { name: string; value: number }[];
};

export type ReportDay = { key: string; label: string; net: number; gross: number };

export type Report = {
  kind: ReportKind;
  label: string;
  from: string;
  to: string;
  current: RangeStats;
  previous: RangeStats;
  deltaPct: number | null;
  bestDay: ReportDay | null;
  days: ReportDay[];
};

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
const endOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);

function rangeStats(state: AppState, from: Date, to: Date): RangeStats {
  const a = from.getTime();
  const b = to.getTime();
  const txs = state.tx.filter((t) => {
    const ts = new Date(t.ts).getTime();
    return ts >= a && ts <= b;
  });
  const shifts = state.shifts.filter((s) => {
    const ts = new Date(s.start).getTime();
    return ts >= a && ts <= b;
  });

  const gross = txs.filter((t) => t.type === "in").reduce((x, t) => x + t.amount, 0);
  const exp = txs.filter((t) => t.type === "out").reduce((x, t) => x + t.amount, 0);
  const km = shifts.reduce((x, s) => x + shiftKm(s), 0);
  const hours = shifts.reduce((x, s) => x + shiftHours(s), 0);
  const deliveries = txs.filter((t) => t.type === "in").length;

  const sumBy = (type: "in" | "out") => {
    const map = new Map<string, number>();
    txs
      .filter((t) => t.type === type)
      .forEach((t) => map.set(t.tag, (map.get(t.tag) ?? 0) + t.amount));
    return [...map.entries()]
      .map(([name, value]) => ({ name, value: round2(value) }))
      .sort((x, y) => y.value - x.value);
  };

  return {
    gross: round2(gross),
    exp: round2(exp),
    net: round2(gross - exp),
    hours: round2(hours),
    km,
    deliveries,
    perHour: hours >= 0.1 ? round2((gross - exp) / hours) : 0,
    perKm: km > 0 ? round2(gross / km) : 0,
    costPerKm: km > 0 ? round2(exp / km) : 0,
    platforms: sumBy("in"),
    expenses: sumBy("out"),
  };
}

function dayList(state: AppState, from: Date, to: Date): ReportDay[] {
  const out: ReportDay[] = [];
  const end = endOfDay(to).getTime();
  for (let t = startOfDay(from).getTime(); t <= end; t += DAY) {
    const d = new Date(t);
    const k = keyOf(d);
    const txs = state.tx.filter((x) => keyOf(x.ts) === k);
    const gross = txs.filter((x) => x.type === "in").reduce((a, x) => a + x.amount, 0);
    const exp = txs.filter((x) => x.type === "out").reduce((a, x) => a + x.amount, 0);
    out.push({
      key: k,
      label: String(d.getDate()).padStart(2, "0"),
      net: round2(gross - exp),
      gross: round2(gross),
    });
  }
  return out;
}

export function buildReport(state: AppState, kind: ReportKind, now = new Date()): Report {
  const today = startOfDay(now);

  let from: Date;
  let to: Date;
  let prevFrom: Date;
  let prevTo: Date;
  let label: string;

  if (kind === "week") {
    from = new Date(today.getTime() - 6 * DAY);
    to = endOfDay(now);
    prevTo = endOfDay(new Date(from.getTime() - DAY));
    prevFrom = new Date(startOfDay(from).getTime() - 7 * DAY);
    label = "Últimos 7 dias";
  } else {
    from = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
    to = endOfDay(now);
    const day = now.getDate();
    prevFrom = new Date(now.getFullYear(), now.getMonth() - 1, 1, 0, 0, 0, 0);
    const lastPrev = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);
    prevTo = new Date(
      now.getFullYear(),
      now.getMonth() - 1,
      Math.min(day, lastPrev.getDate()),
      23,
      59,
      59,
      999
    );
    label = now.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  }

  const current = rangeStats(state, from, to);
  const previous = rangeStats(state, prevFrom, prevTo);
  const deltaPct =
    previous.net !== 0 ? round2(((current.net - previous.net) / Math.abs(previous.net)) * 100) : null;
  const days = dayList(state, from, to);
  const bestDay = days.reduce<ReportDay | null>(
    (best, d) => (!best || d.net > best.net ? d : best),
    null
  );

  return {
    kind,
    label: label.charAt(0).toUpperCase() + label.slice(1),
    from: keyOf(from),
    to: keyOf(to),
    current,
    previous,
    deltaPct,
    bestDay: bestDay && bestDay.net !== 0 ? bestDay : null,
    days,
  };
}

export function reportText(r: Report) {
  const c = r.current;
  const lines = [
    `No Corre! · ${r.label}`,
    "",
    `Ganhos: ${money(c.gross)}`,
    `Gastos: ${money(c.exp)}`,
    `Sobrou: ${money(c.net)}`,
    c.hours > 0 ? `Horas rodadas: ${hoursText(c.hours)}` : null,
    c.km > 0 ? `Km rodados: ${num(c.km)}` : null,
    c.deliveries > 0 ? `Corridas: ${c.deliveries}` : null,
    c.perHour ? `Sobra por hora: ${money(c.perHour)}` : null,
    r.deltaPct !== null
      ? `Comparado ao período anterior: ${r.deltaPct >= 0 ? "+" : ""}${r.deltaPct}%`
      : null,
    "",
    "Feito no No Corre!",
  ].filter(Boolean);
  return lines.join("\n");
}
