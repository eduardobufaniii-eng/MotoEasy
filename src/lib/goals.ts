import { clamp, round2 } from "./format";
import { installmentInfo } from "./reminders";
import type { AppState } from "./types";

export type GoalPlan = {
  /** contas fixas do mês (contas + parcela) */
  fixedMonthly: number;
  /** quanto o plano de reserva soma no mês */
  reserveMonthly: number;
  workDays: number;
  workDaysMonth: number;
  /** contas fixas divididas pelos dias que você roda */
  fixedPerDay: number;
  reservePerDay: number;
  /** lucro que você quer por dia */
  netGoal: number;
  /** quanto precisa faturar por dia pra cobrir tudo */
  grossGoal: number;
  smart: boolean;
  parts: { label: string; value: number }[];
};

/**
 * Meta diária inteligente: parte do lucro desejado e soma o que o dia precisa
 * pagar (contas fixas, parcela e reserva) dividido pelos dias de trabalho.
 */
export function goalPlan(state: AppState, now = new Date()): GoalPlan {
  const vehicle =
    state.vehicles.find((v) => v.id === state.activeVehicle) ?? state.vehicles[0];
  const inst = vehicle ? installmentInfo(vehicle, now) : null;

  const bills = state.bills.reduce((a, b) => a + Math.max(0, b.amount), 0);
  const installment = inst && !inst.done ? inst.amount : 0;
  const fixedMonthly = round2(bills + installment);

  const reservePerDay = Math.max(0, state.settings.reserveDaily || 0);
  const reserveMonthly = round2(reservePerDay * 30);

  const workDays = clamp(Math.round(state.settings.workDays || 6), 1, 7);
  const workDaysMonth = Math.max(1, Math.round((30 * workDays) / 7));
  const fixedPerDay = round2(fixedMonthly / workDaysMonth);

  const netGoal = Math.max(0, state.settings.dailyGoal || 0);
  const smart = state.settings.smartGoal !== false;
  const grossGoal = smart
    ? round2(netGoal + fixedPerDay + reservePerDay)
    : netGoal;

  const parts: { label: string; value: number }[] = [
    { label: "Lucro que você quer", value: netGoal },
  ];
  if (smart && fixedPerDay > 0) {
    parts.push({ label: "Contas fixas por dia de trabalho", value: fixedPerDay });
  }
  if (smart && reservePerDay > 0) {
    parts.push({ label: "Reserva por dia", value: reservePerDay });
  }

  return {
    fixedMonthly,
    reserveMonthly,
    workDays,
    workDaysMonth,
    fixedPerDay,
    reservePerDay,
    netGoal,
    grossGoal,
    smart,
    parts,
  };
}
