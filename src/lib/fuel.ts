import type { FuelLog, Vehicle } from "./types";

export type FuelStats = {
  /** quantos trechos completos entraram na média */
  samples: number;
  km: number;
  liters: number;
  cost: number;
  /** km por litro (0 quando ainda não dá pra calcular) */
  avgKmL: number;
  /** R$ por km rodado */
  costPerKm: number;
  /** preço médio do litro */
  pricePerLiter: number;
  lastOdometer: number;
  lastTs: string | null;
};

const byOdometer = (a: FuelLog, b: FuelLog) => {
  const d = a.odometer - b.odometer;
  if (d !== 0) return d;
  return new Date(a.ts).getTime() - new Date(b.ts).getTime();
};

/**
 * Média real de consumo: usa o odômetro entre dois abastecimentos e os litros
 * do abastecimento mais novo (método tanque cheio). Trechos absurdos (> 2.000 km
 * ou odômetro que voltou) são descartados pra não estragar a média.
 */
export function fuelStats(logs: FuelLog[], fuel?: "gas" | "alc"): FuelStats {
  const list = logs
    .filter((l) => l.liters > 0 && l.odometer > 0 && (!fuel || l.fuel === fuel))
    .sort(byOdometer);

  const fullPairs: FuelLog[] = [];
  const anyPairs: FuelLog[] = [];

  for (let i = 1; i < list.length; i++) {
    const prev = list[i - 1];
    const cur = list[i];
    const km = cur.odometer - prev.odometer;
    if (km <= 0 || km > 2000) continue;
    anyPairs.push(cur);
    if (cur.full && prev.full) fullPairs.push(cur);
  }

  // se o usuário nunca marcou tanque cheio, ainda dá uma média honesta com todos
  const used = fullPairs.length > 0 ? fullPairs : anyPairs;

  let km = 0;
  let liters = 0;
  let cost = 0;
  for (const cur of used) {
    const idx = list.indexOf(cur);
    const prev = list[idx - 1];
    if (!prev) continue;
    const d = cur.odometer - prev.odometer;
    if (d <= 0 || d > 2000) continue;
    km += d;
    liters += cur.liters;
    cost += cur.amount;
  }

  const last = list[list.length - 1];
  return {
    samples: used.length,
    km,
    liters,
    cost,
    avgKmL: liters > 0 ? km / liters : 0,
    costPerKm: km > 0 ? cost / km : 0,
    pricePerLiter: liters > 0 ? cost / liters : 0,
    lastOdometer: last?.odometer ?? 0,
    lastTs: last?.ts ?? null,
  };
}

/** média que o app deve usar: histórico real e, se ainda não tem, o valor do cadastro */
export function effectiveKmL(v: Vehicle, stats: FuelStats, fuel: "gas" | "alc") {
  if (stats.avgKmL > 0) return stats.avgKmL;
  return fuel === "alc" ? v.alcKm : v.gasKm;
}

export function effectiveCostPerKm(v: Vehicle, stats: FuelStats, fuel: "gas" | "alc") {
  if (stats.costPerKm > 0) return stats.costPerKm;
  const kml = fuel === "alc" ? v.alcKm : v.gasKm;
  const price = fuel === "alc" ? v.alcPrice : v.gasPrice;
  return kml > 0 ? price / kml : 0;
}

/** próximo odômetro a partir do que o usuário digitou (km absoluto ou "rodei X") */
export function nextOdometer(current: number, input?: { odometer?: number; distance?: number }) {
  const odo = input?.odometer;
  if (odo && Number.isFinite(odo) && odo > 0) return Math.round(odo);
  const dist = input?.distance;
  if (dist && Number.isFinite(dist) && dist > 0) return Math.round(current + dist);
  return Math.round(current);
}
