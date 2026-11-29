import { keyOf, round2 } from "./format";
import { shiftKm } from "./stats";
import { installmentInfo } from "./reminders";
import type { AppState } from "./types";

const DAY = 86_400_000;

export type CostBreakdown = {
  /** custo de combustível por km */
  fuelPerKm: number;
  /** manutenção (peças e serviços) por km */
  maintenancePerKm: number;
  /** contas fixas e parcela por km */
  fixedPerKm: number;
  totalPerKm: number;
  fuel: number;
  maintenance: number;
  fixed: number;
  financing: number;
  km: number;
  deliveries: number;
  /** custo médio por corrida/entrega no período */
  costPerDelivery: number;
  days: number;
  source: "logs" | "estimate";
};

/**
 * Custo real por km: combustível + manutenção + contas fixas + parcela.
 * Usa os últimos 90 dias pra suavizar meses parados.
 */
export function costBreakdown(state: AppState, now = new Date(), days = 90): CostBreakdown {
  const from = new Date(now.getTime() - days * DAY);
  const inRange = (iso: string) => {
    const t = new Date(iso).getTime();
    return t >= from.getTime() && t <= now.getTime();
  };

  const shifts = state.shifts.filter((s) => inRange(s.start));
  const km = shifts.reduce((a, s) => a + shiftKm(s), 0);

  const tx = state.tx.filter((t) => t.type === "out" && inRange(t.ts));
  const fuel = tx.filter((t) => t.tag === "Combustível").reduce((a, t) => a + t.amount, 0);
  const maintenance = tx
    .filter((t) => t.tag === "Manutenção")
    .reduce((a, t) => a + t.amount, 0);

  const vehicle =
    state.vehicles.find((v) => v.id === state.activeVehicle) ?? state.vehicles[0];
  const inst = vehicle ? installmentInfo(vehicle, now) : null;
  const financingMonthly = inst && !inst.done ? inst.amount : 0;
  const billsMonthly = state.bills.reduce((a, b) => a + Math.max(0, b.amount), 0);
  const fixedMonthly = financingMonthly + billsMonthly;
  const fixed = round2(fixedMonthly * (days / 30));

  // combustível por km: abastecimentos com odômetro; senão, consumo da moto
  let fuelPerKm = 0;
  let source: CostBreakdown["source"] = "estimate";
  const logs = state.fuelLogs
    .filter((l) => l.odometer > 0)
    .sort((a, b) => a.odometer - b.odometer);
  if (logs.length >= 2) {
    let loggedKm = 0;
    for (let i = 1; i < logs.length; i++) {
      const d = logs[i].odometer - logs[i - 1].odometer;
      if (d > 0 && d <= 2000) loggedKm += d;
    }
    const loggedFuel = logs.reduce((a, l) => a + l.amount, 0);
    if (loggedKm > 0 && loggedFuel > 0) {
      fuelPerKm = loggedFuel / loggedKm;
      source = "logs";
    }
  }
  if (!fuelPerKm && vehicle) {
    const price = vehicle.fuelType === "alc" ? vehicle.alcPrice : vehicle.gasPrice;
    const perLiter = vehicle.fuelType === "alc" ? vehicle.alcKm : vehicle.gasKm;
    if (price > 0 && perLiter > 0) fuelPerKm = price / perLiter;
  }

  const safeKm = Math.max(0, km);
  const maintenancePerKm = safeKm > 0 ? maintenance / safeKm : 0;
  const fixedPerKm = safeKm > 0 ? fixed / safeKm : 0;
  const totalPerKm =
    safeKm > 0
      ? (fuelPerKm * safeKm + maintenance + fixed) / safeKm
      : fuelPerKm + maintenancePerKm + fixedPerKm;

  const deliveries = state.tx.filter((t) => t.type === "in" && inRange(t.ts)).length;
  const totalCost = fuelPerKm * safeKm + maintenance + fixed;
  const costPerDelivery = deliveries > 0 ? totalCost / deliveries : 0;

  return {
    fuelPerKm: round2(fuelPerKm),
    maintenancePerKm: round2(maintenancePerKm),
    fixedPerKm: round2(fixedPerKm),
    totalPerKm: round2(totalPerKm),
    fuel: round2(fuel),
    maintenance: round2(maintenance),
    fixed,
    financing: round2(financingMonthly),
    km: safeKm,
    deliveries,
    costPerDelivery: round2(costPerDelivery),
    days,
    source,
  };
}

/** Quanto sobra por km rodado depois de todos os custos. */
export function profitPerKm(gross: number, km: number, costPerKm: number) {
  if (km <= 0) return 0;
  return round2(gross / km - costPerKm);
}

export function costRangeLabel(c: CostBreakdown) {
  const first = new Date(Date.now() - c.days * DAY);
  return `${keyOf(first)} a ${keyOf(new Date())}`;
}
