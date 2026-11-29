const DAY = 86_400_000;

const pad = (n: number) => String(n).padStart(2, "0");

/** Data local no formato AAAA-MM-DD (sem fuso, para não voltar um dia). */
export function isoOfDate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function todayIso(now = new Date()): string {
  return isoOfDate(now);
}

export function parseIsoDate(iso: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0, 0);
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * Aceita "31/12/2026", "31-12-2026" e "2026-12-31".
 * Devolve AAAA-MM-DD ou null se a data não existir.
 */
export function parseDateInput(input: string): string | null {
  const s = input.trim();
  if (!s) return null;

  let year: number;
  let month: number;
  let day: number;

  const br = /^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})$/.exec(s);
  if (br) {
    day = Number(br[1]);
    month = Number(br[2]);
    year = Number(br[3]);
    if (year < 100) year += 2000;
  } else {
    const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
    if (!iso) return null;
    year = Number(iso[1]);
    month = Number(iso[2]);
    day = Number(iso[3]);
  }

  const d = new Date(year, month - 1, day, 12, 0, 0, 0);
  if (d.getFullYear() !== year || d.getMonth() !== month - 1 || d.getDate() !== day) return null;
  return isoOfDate(d);
}

/** DD/MM/AAAA para mostrar na tela. */
export function formatDate(iso: string): string {
  const d = parseIsoDate(iso);
  return d ? `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}` : iso;
}

/** DD/MM para espaços curtos. */
export function formatDateShort(iso: string): string {
  const d = parseIsoDate(iso);
  return d ? `${pad(d.getDate())}/${pad(d.getMonth() + 1)}` : iso;
}

/** Soma meses mantendo o dia quando possível (31/01 + 1 mês = 28/02). */
export function addMonths(iso: string, months: number): string {
  const d = parseIsoDate(iso);
  if (!d) return iso;
  const day = d.getDate();
  const target = new Date(d.getFullYear(), d.getMonth() + months, 1, 12, 0, 0, 0);
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0, 12, 0, 0, 0).getDate();
  target.setDate(Math.min(day, lastDay));
  return isoOfDate(target);
}

export function addDays(iso: string, days: number): string {
  const d = parseIsoDate(iso);
  if (!d) return iso;
  d.setDate(d.getDate() + days);
  return isoOfDate(d);
}

/** Dias entre hoje e a data: negativo quando já passou. */
export function daysUntil(iso: string, now = new Date()): number {
  const d = parseIsoDate(iso);
  if (!d) return NaN;
  const base = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0, 0);
  return Math.round((d.getTime() - base.getTime()) / DAY);
}

export type DueTone = "ok" | "soon" | "late";

export type DueInfo = {
  days: number;
  overdue: boolean;
  today: boolean;
  tone: DueTone;
  label: string;
};

export function dueInfo(iso: string, now = new Date()): DueInfo | null {
  const days = daysUntil(iso, now);
  if (!Number.isFinite(days)) return null;
  const overdue = days < 0;
  const today = days === 0;
  const tone: DueTone = overdue ? "late" : days <= 30 ? "soon" : "ok";
  const label = overdue
    ? `Atrasado há ${Math.abs(days)} dia${Math.abs(days) === 1 ? "" : "s"}`
    : today
      ? "Vence hoje"
      : `Vence em ${days} dia${days === 1 ? "" : "s"}`;
  return { days, overdue, today, tone, label };
}

/** Próximo vencimento e quanto do intervalo já passou. */
export function timeProgress(lastDate: string, intervalMonths: number, now = new Date()) {
  const last = parseIsoDate(lastDate);
  if (!last || intervalMonths <= 0) return null;
  const next = addMonths(lastDate, intervalMonths);
  const end = parseIsoDate(next);
  if (!end) return null;
  const total = Math.max(1, (end.getTime() - last.getTime()) / DAY);
  const used = Math.max(0, (now.getTime() - last.getTime()) / DAY);
  return {
    next,
    pct: Math.min(1, used / total),
    days: daysUntil(next, now),
  };
}
