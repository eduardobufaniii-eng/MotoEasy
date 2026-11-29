import { dueInfo } from "./dates";
import { money } from "./format";
import { goalPlan } from "./goals";
import { partState } from "./parts";
import { dayStats } from "./stats";
import type { AppState, Vehicle } from "./types";

export type PilotTip = {
  id: string;
  tone: "info" | "warn" | "good";
  title: string;
  body: string;
  route?: string;
  cta?: string;
};

/**
 * Piloto proativo: olha o dia e fala antes de você perguntar.
 * Nada de cobrança chata — no máximo três recados por vez.
 */
export function pilotTips(state: AppState, vehicle: Vehicle, now = new Date()): PilotTip[] {
  if (state.settings.pilotTips === false) return [];
  const tips: PilotTip[] = [];
  const day = dayStats(state, now);
  const plan = goalPlan(state, now);
  const hour = now.getHours();

  if (state.settings.mode !== "pessoal") {
    if (day.gross <= 0 && hour >= 10 && hour < 22) {
      tips.push({
        id: "sem-ganho",
        tone: "info",
        title: "Bora começar?",
        body: "Ainda não tem ganho lançado hoje. Um lançamento rápido já põe o dia no lugar.",
        route: "/grana",
        cta: "Lançar ganho",
      });
    } else if (plan.grossGoal > 0 && day.gross < plan.grossGoal) {
      const falta = plan.grossGoal - day.gross;
      const pct = day.gross / plan.grossGoal;
      if (pct >= 0.5 && hour >= 15) {
        tips.push({
          id: "quase-meta",
          tone: "good",
          title: "Tá quase lá",
          body: `Faltam ${money(falta)} pra meta inteligente de hoje. Você já fez ${Math.round(
            pct * 100
          )}%.`,
          route: "/",
          cta: "Ver painel",
        });
      } else if (pct < 0.5 && hour >= 18) {
        tips.push({
          id: "meta-atras",
          tone: "warn",
          title: "Meta pedindo atenção",
          body: `Faltam ${money(falta)} pra meta. Se o dia não render, ajuste a meta em vez de se cobrar demais.`,
          route: "/",
          cta: "Ver painel",
        });
      }
    }
  }

  const oil = state.parts.find((p) => p.vehicleId === vehicle.id && p.key === "oleo");
  if (oil) {
    const oilState = partState(oil, vehicle.km);
    if (oilState.status !== "ok") {
      tips.push({
        id: "oleo",
        tone: oilState.status === "late" ? "warn" : "info",
        title: oilState.status === "late" ? "Óleo passou da hora" : "Óleo chegando na troca",
        body:
          oilState.remaining < 0
            ? `Já passou ${Math.abs(oilState.remaining)} km da troca. Melhor não esticar.`
            : `Faltam ${oilState.remaining} km. Já vale separar o dinheiro da troca.`,
        route: "/moto",
        cta: "Ver moto",
      });
    }
  }

  const nextDoc = state.docs
    .filter((d) => d.vehicleId === vehicle.id)
    .map((d) => ({ d, info: dueInfo(d.dueDate, now) }))
    .filter((x) => x.info && x.info.days <= 30)
    .sort((a, b) => (a.info?.days ?? 999) - (b.info?.days ?? 999))[0];
  if (nextDoc?.info) {
    tips.push({
      id: "doc",
      tone: nextDoc.info.overdue ? "warn" : "info",
      title: nextDoc.info.overdue ? "Documento atrasado" : "Documento chegando",
      body: `${nextDoc.d.name}: ${nextDoc.info.label.toLowerCase()}.`,
      route: "/documentos",
      cta: "Ver documento",
    });
  }

  if (state.settings.reserveDaily > 0 && state.settings.mode !== "pessoal") {
    const savedToday = state.tx.some(
      (t) =>
        t.tag === "Reserva" &&
        t.type === "out" &&
        new Date(t.ts).toDateString() === now.toDateString()
    );
    if (!savedToday && hour >= 12) {
      tips.push({
        id: "reserva",
        tone: "info",
        title: "Reserva de hoje",
        body: `Seu plano é guardar ${money(state.settings.reserveDaily)} por dia. Um pouquinho hoje vira folga amanhã.`,
        route: "/grana",
        cta: "Guardar",
      });
    }
  }

  const pending = state.trips.filter((t) => t.status === "pending");
  if (pending.length > 0) {
    tips.push({
      id: "viagens",
      tone: "info",
      title: "Viagem esperando resposta",
      body: `${pending.length} viagem${pending.length > 1 ? "s" : ""} detectada${
        pending.length > 1 ? "s" : ""
      } pelo GPS. Confirme se foi de moto pra somar o km certo.`,
      route: "/viagens",
      cta: "Confirmar",
    });
  }

  const priority = (t: PilotTip) => (t.tone === "warn" ? 0 : t.tone === "good" ? 1 : 2);
  return tips.sort((a, b) => priority(a) - priority(b)).slice(0, 3);
}
