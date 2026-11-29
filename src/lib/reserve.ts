import type { Tx } from "./types";

export const RESERVE_TAG = "Reserva";

/** Total guardado: o que entrou na reserva menos o que já foi usado. */
export function reserveTotal(tx: Tx[]): number {
  return tx.reduce((sum, t) => {
    if (t.tag !== RESERVE_TAG) return sum;
    return sum + (t.type === "out" ? t.amount : -t.amount);
  }, 0);
}

/** Sugestão do dia: percentual do lucro de hoje, arredondado para baixo. */
export function reserveSuggestion(profitToday: number, pct: number): number {
  if (profitToday <= 0 || pct <= 0) return 0;
  return Math.floor((profitToday * pct) / 100);
}
