import { hoursText, keyOf, money } from "./format";
import { dayStats } from "./stats";
import { installmentInfo } from "./reminders";
import { PART_CATALOG, partState, type PartDef } from "./parts";
import { parseSpoken } from "./voice";
import { fixSpeech } from "./speechFix";
import { reserveTotal } from "./reserve";
import { fuelStats } from "./fuel";
import { dueInfo, formatDate } from "./dates";
import type { AppState, Bill, FuelLog, ProfileMode, Shift, TxType, Vehicle } from "./types";

const DAY = 86_400_000;

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();

const brl = (n: number) => (n < 0 ? "−" : "") + money(n);

const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

const slug = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/** primeiro número da frase, aceitando "45.300" e "200,5" */
function numberIn(t: string): number | null {
  const m = t.match(/(\d{1,3}(?:\.\d{3})+|\d+(?:,\d+)?)/);
  if (!m) return null;
  const v = parseFloat(m[1].replace(/\./g, "").replace(",", "."));
  return Number.isFinite(v) ? v : null;
}

type Period = { from: number; to: number; label: string };

function periodOf(t: string): Period {
  const now = new Date();
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  if (/ontem/.test(t)) {
    return { from: today.getTime() - DAY, to: today.getTime() - 1, label: "ontem" };
  }
  if (/semana|7 dias|sete dias|ultimos dias/.test(t)) {
    return { from: today.getTime() - 6 * DAY, to: Date.now(), label: "nos últimos 7 dias" };
  }
  if (/\bmes\b|30 dias|esse mes|este mes/.test(t)) {
    return {
      from: new Date(now.getFullYear(), now.getMonth(), 1).getTime(),
      to: Date.now(),
      label: "este mês",
    };
  }
  if (/total|tudo|sempre|desde o comeco/.test(t)) {
    return { from: 0, to: Date.now(), label: "no total" };
  }
  return { from: today.getTime(), to: Date.now(), label: "hoje" };
}

function tagIn(t: string): string | null {
  if (/gasolina|combustivel|alcool|etanol|posto|abastec/.test(t)) return "Combustível";
  if (
    /conta|aluguel|luz|energia|condominio|internet|celular|sabesp|concessionaria/.test(t) ||
    (/agua/.test(t) && /(conta|mes|venc)/.test(t))
  )
    return "Contas";
  if (/comida|almoco|lanche|janta|jantar|marmita|padaria|refeicao|agua/.test(t))
    return "Alimentação";
  if (/mecanic|manutencao|peca|pneu|freio|revisao|oleo/.test(t)) return "Manutenção";
  if (/parcela|financiamento|prestacao/.test(t)) return "Parcela";
  return null;
}

/** valor em reais na frase, aceitando “1.200”, “mil” e “vinte” */
function moneyIn(t: string): number | null {
  const n = numberIn(t);
  if (n !== null && n > 0) return n;
  const spoken = parseSpoken(t);
  return spoken && spoken.amount > 0 ? spoken.amount : null;
}

type Every = { days: number; label: string };

/** “por dia”, “toda semana”, “por mês” */
function everyIn(t: string): Every | null {
  if (/por dia|ao dia|todo dia|todos os dias|a cada dia|diariamente/.test(t))
    return { days: 1, label: "por dia" };
  if (/por semana|na semana|toda semana|semanal|a cada semana/.test(t))
    return { days: 7, label: "por semana" };
  if (/por mes|no mes|todo mes|mensal|a cada mes/.test(t))
    return { days: 30, label: "por mês" };
  return null;
}

const BILL_NAMES: { re: RegExp; name: string }[] = [
  { re: /aluguel/, name: "Aluguel" },
  { re: /condominio/, name: "Condomínio" },
  { re: /agua/, name: "Água" },
  { re: /luz|energia/, name: "Luz" },
  { re: /internet|wifi/, name: "Internet" },
  { re: /celular|chip/, name: "Celular" },
  { re: /\bgas\b|botijao/, name: "Gás" },
  { re: /iptu/, name: "IPTU" },
  { re: /ipva/, name: "IPVA" },
  { re: /seguro/, name: "Seguro" },
  { re: /escola|faculdade|curso/, name: "Escola" },
  { re: /academia/, name: "Academia" },
  { re: /netflix|spotify|streaming|assinatura/, name: "Assinatura" },
  { re: /cartao/, name: "Cartão" },
  { re: /financiamento|parcela|prestacao/, name: "Parcela" },
];

/** nome da conta fixa citada na frase */
function billNameIn(t: string): string | null {
  const hit = BILL_NAMES.find((b) => b.re.test(t));
  if (hit) return hit.name;
  const m = t.match(/conta (?:de|do|da) ([a-z0-9]+)/);
  if (m) return cap(m[1]);
  if (/conta/.test(t)) return "Conta";
  return null;
}

const isBillTalk = (t: string) =>
  /conta|aluguel|condominio|agua|luz|energia|internet|wifi|celular|iptu|ipva|seguro|escola|faculdade|academia|netflix|spotify|streaming|assinatura|cartao|botijao|financiamento|prestacao/.test(
    t
  ) || /\bgas\b/.test(t);

/** dia do vencimento: “dia 10”, “vence dia 5”, “muda para 5” */
function dueDayIn(t: string): number | null {
  const m =
    t.match(/\bdia\s+(\d{1,2})\b/) ??
    t.match(/\bpara\s+(\d{1,2})\b/) ??
    t.match(/\bvence\s+(\d{1,2})\b/);
  if (!m) return null;
  const day = Number(m[1]);
  return day >= 1 && day <= 31 ? day : null;
}

/** acha a conta fixa pelo nome falado (dando preferência à que ainda não foi paga) */
function findBill(bills: Bill[], t: string): Bill | null {
  const month = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, "0")}`;
  const ordered = [...bills].sort(
    (a, b) => (a.paidMonth === month ? 1 : 0) - (b.paidMonth === month ? 1 : 0)
  );
  const name = billNameIn(t);
  if (name) {
    const exact = ordered.find((b) => norm(b.name) === norm(name));
    if (exact) return exact;
    const partial = ordered.find(
      (b) => norm(b.name).includes(norm(name)) || norm(name).includes(norm(b.name))
    );
    if (partial) return partial;
  }
  const words = t.split(/\s+/).filter((w) => w.length > 4);
  return ordered.find((b) => words.some((w) => norm(b.name).includes(w))) ?? null;
}

/** peça do catálogo citada na frase */
function partDefIn(t: string): PartDef | null {
  const byKey: [RegExp, string][] = [
    [/filtro de oleo|filtro.*oleo/, "filtro-oleo"],
    [/filtro de ar|filtro.*ar/, "filtro-ar"],
    [/fluido.*freio/, "fluido-freio"],
    [/pastilha.*tras/, "pastilha-tras"],
    [/pastilha/, "pastilha"],
    [/lona/, "lona"],
    [/pneu.*tras/, "pneu-tras"],
    [/pneu.*diant/, "pneu-diant"],
    [/pneu/, "pneu-tras"],
    [/relacao|corrente|coroa|pinhao/, "relacao"],
    [/vela/, "vela"],
    [/bateria/, "bateria"],
    [/\boleo\b/, "oleo"],
  ];
  const hit = byKey.find(([re]) => re.test(t));
  return hit ? PART_CATALOG.find((d) => d.key === hit[1]) ?? null : null;
}

function sumTx(state: AppState, p: Period, type?: TxType, tag?: string | null) {
  return state.tx
    .filter((t) => {
      const ts = new Date(t.ts).getTime();
      if (ts < p.from || ts > p.to) return false;
      if (type && t.type !== type) return false;
      if (tag && t.tag !== tag) return false;
      return true;
    })
    .reduce((a, t) => a + t.amount, 0);
}

function topTags(state: AppState, p: Period) {
  const map = new Map<string, number>();
  state.tx
    .filter((t) => {
      const ts = new Date(t.ts).getTime();
      return t.type === "in" && ts >= p.from && ts <= p.to;
    })
    .forEach((t) => map.set(t.tag, (map.get(t.tag) ?? 0) + t.amount));
  return [...map.entries()].sort((a, b) => b[1] - a[1]);
}

function topExpenseTags(state: AppState, p: Period) {
  const map = new Map<string, number>();
  state.tx
    .filter((t) => {
      const ts = new Date(t.ts).getTime();
      return t.type === "out" && ts >= p.from && ts <= p.to;
    })
    .forEach((t) => map.set(t.tag, (map.get(t.tag) ?? 0) + t.amount));
  return [...map.entries()].sort((a, b) => b[1] - a[1]);
}

export type AssistantCtx = {
  state: AppState;
  vehicle: Vehicle;
  addTx: (input: {
    type: TxType;
    amount: number;
    tag: string;
    note?: string;
    silent?: boolean;
  }) => { autoStarted: boolean };
  removeTx: (id: string) => void;
  beginShift: () => boolean;
  stopShift: () => Promise<Shift | null>;
  replacePart: (id: string) => void;
  updateVehicle: (patch: Partial<Vehicle>) => void;
  updateSettings?: (patch: Partial<AppState["settings"]>) => void;
  addBill?: (input: { name: string; amount: number; dueDay: number }) => void;
  updateBill?: (id: string, patch: Partial<Bill>) => void;
  removeBill?: (id: string) => void;
  payBill?: (id: string) => void;
  addPart?: (def: PartDef) => void;
  addFuelLog?: (input: {
    amount: number;
    liters: number;
    odometer: number;
    full: boolean;
    fuel: "gas" | "alc";
    note?: string;
  }) => FuelLog;
  setMode?: (mode: ProfileMode) => void;
};

export type AssistantReply = {
  text: string;
  tone?: "ok" | "info" | "alert";
  undo?: string;
  /** atalhos pra abrir direto no navegador/app */
  links?: { label: string; url: string }[];
  /** rota interna pra abrir sozinho */
  route?: string;
};

const HELP = [
  "Eu entendo frases curtas e compridas. Exemplos:",
  "• “Ganhei 25 no iFood”",
  "• “Gastei 50 de gasolina”",
  "• “Abasteci 20 litros, 150 reais, odômetro 45200”",
  "• “Rodei 200 km hoje”",
  "• “Quero guardar 20 por dia” / “Guarda 50 na reserva”",
  "• “Adicionar conta de aluguel de 1.000 reais”",
  "• “Paguei o aluguel” / “Apaga a conta de luz”",
  "• “Muda minha meta para 250”",
  "• “Adicionar óleo do motor” / “Troquei o pneu traseiro”",
  "• “Quanto gastei essa semana?” / “Quanto falta para a meta?”",
  "• “Qual minha média de combustível?”",
  "• “Quanto tenho de contas em aberto?”",
  "• “Abre as contas” / “Iniciar turno” / “Encerrar turno”",
].join("\n");

const HELP_PERSONAL = [
  "Eu entendo frases curtas e compridas. Exemplos:",
  "• “Gastei 80 de luz”",
  "• “Recebi 300 de aluguel”",
  "• “Quero guardar 20 por dia”",
  "• “Adicionar conta de aluguel de 1.000 reais”",
  "• “Paguei a conta de água” / “Apaga a conta de internet”",
  "• “Muda minha meta para 150”",
  "• “Adicionar óleo do motor”",
  "• “Abasteci 20 litros, 150 reais, odômetro 45200”",
  "• “Rodei 120 km hoje”",
  "• “Quanto gastei esse mês?” / “Quanto tenho na reserva?”",
  "• “Quando vence o documento da moto?”",
  "• “Abre as contas” / “Abre o combustível”",
].join("\n");

export async function ask(input: string, ctx: AssistantCtx): Promise<AssistantReply> {
  const raw = input.trim();
  const t = fixSpeech(raw);
  const { state, vehicle } = ctx;
  const today = dayStats(state);

  if (!t) return { text: "Fala ou escreve o que você quer." };

  // ---------- desfazer ----------
  if (/^(desfaz|desfazer|apaga o ultimo|apagar o ultimo|remove o ultimo|exclui o ultimo)/.test(t)) {
    const last = state.tx[0];
    if (!last) return { text: "Não tem lançamento para desfazer.", tone: "info" };
    ctx.removeTx(last.id);
    return {
      text: `Apaguei o último: ${last.tag} ${brl(last.amount)}.`,
      tone: "ok",
    };
  }

  // ---------- plano de guardar (por dia/semana/mês) ----------
  const every = everyIn(t);
  const wantsSave =
    /(guarda|guardar|separa|separar|poupa|poupar|economiza|economizar|junta|juntar|reserva)/.test(
      t
    ) &&
    !/(tira|tirar|usa|usar|pega|pegar|retira|retirar|saca|sacar)/.test(t);
  if (wantsSave && every) {
    const value = moneyIn(t);
    if (!value) {
      return {
        text: `Quanto você quer guardar ${every.label}? Ex.: “Quero guardar 20 ${every.label}”.`,
        tone: "info",
      };
    }
    const perDay = Math.round((value / every.days) * 100) / 100;
    if (perDay <= 0) return { text: "Esse valor é baixo demais.", tone: "alert" };
    ctx.updateSettings?.({ reserveDaily: perDay });
    const total = reserveTotal(state.tx);
    return {
      text:
        `Plano salvo: ${money(perDay)} por dia` +
        (every.days > 1 ? ` (${money(value)} ${every.label})` : "") +
        `. Em 30 dias são ${money(perDay * 30)} e em 1 ano ${money(perDay * 365)}.` +
        (total > 0 ? ` Você já tem ${money(total)} na reserva.` : "") +
        `\nQuando quiser, fala “Guardar ${money(perDay)}” que eu separo do saldo de hoje.`,
      tone: "ok",
      route: "/grana",
    };
  }

  // ---------- meta da reserva ----------
  if (/meta/.test(t) && /reserva/.test(t)) {
    const value = moneyIn(t);
    const setting =
      /(muda|mudar|define|definir|coloca|colocar|ajusta|ajustar|quero|nova|bota|botar|para)/.test(
        t
      ) && !/(quanto|qual|falta|faltam|bati|bateu)/.test(t);
    if (setting && value) {
      ctx.updateSettings?.({ reserveGoal: value });
      const total = reserveTotal(state.tx);
      return {
        text: `Meta da reserva agora é ${money(value)}. Você já tem ${money(
          total
        )} (${Math.round(Math.min(1, total / value) * 100)}%).`,
        tone: "ok",
        route: "/grana",
      };
    }
  }

  // ---------- meta diária ----------
  if (
    /meta/.test(t) &&
    !/reserva/.test(t) &&
    !/(quanto|qual|falta|faltam|bati|bateu|sobrou)/.test(t) &&
    /(muda|mudar|define|definir|coloca|colocar|ajusta|ajustar|quero|nova|bota|botar|aumenta|diminui|para|^meta)/.test(
      t
    )
  ) {
    const value = moneyIn(t);
    if (value) {
      ctx.updateSettings?.({ dailyGoal: value });
      return {
        text: `Meta de lucro agora é ${money(value)} por dia. Hoje você está em ${brl(
          today.net
        )}.`,
        tone: "ok",
      };
    }
  }

  // ---------- contas fixas: adicionar, pagar, apagar, mudar o dia ----------
  const billTalk = isBillTalk(t);
  const addVerb = /(adiciona|adicionar|cria|criar|cadastra|cadastrar|inclui|incluir|lanca|lancar|coloca|colocar|bota|botar|nova|novo)/.test(
    t
  );
  const removeVerb = /(apaga|apagar|remove|remover|exclui|excluir|deleta|deletar|tira|tirar)/.test(
    t
  );
  const payVerb = /(paguei|pagar|paga|quita|quitar|marca|marcar|acerta|acertar)/.test(t);
  const changeVerb = /(muda|mudar|troca|trocar|altera|alterar|ajusta|ajustar|corrige|corrigir)/.test(
    t
  );

  if (billTalk && addVerb && !payVerb && !removeVerb) {
    const amount = moneyIn(t);
    const name = billNameIn(t) ?? "Conta";
    if (!amount) {
      return {
        text: `Quanto é a conta de ${name.toLowerCase()}? Ex.: “Adicionar conta de ${name.toLowerCase()} de 1.000 reais”.`,
        tone: "info",
        route: "/contas",
      };
    }
    const dueDay = dueDayIn(t) ?? 10;
    const existing = state.bills.find((b) => norm(b.name) === norm(name));
    if (existing) {
      ctx.updateBill?.(existing.id, { amount, dueDay });
      return {
        text: `Atualizei a conta ${name}: agora é ${money(amount)}, todo dia ${dueDay}.`,
        tone: "ok",
        route: "/contas",
      };
    }
    ctx.addBill?.({ name, amount, dueDay });
    return {
      text:
        `Conta fixa adicionada: ${name} de ${money(amount)}, todo dia ${dueDay}.` +
        `\nEla entra na meta inteligente e eu te aviso quando vencer.` +
        (dueDayIn(t) ? "" : " Se quiser outro dia, fala “Muda o dia do " + name.toLowerCase() + " para 5”."),
      tone: "ok",
      route: "/contas",
    };
  }

  if (billTalk && removeVerb) {
    const bill = findBill(state.bills, t);
    if (!bill) {
      return {
        text: state.bills.length
          ? `Não achei essa conta. Você tem: ${state.bills.map((b) => b.name).join(", ")}.`
          : "Você ainda não tem contas fixas cadastradas.",
        tone: "info",
        route: "/contas",
      };
    }
    ctx.removeBill?.(bill.id);
    return {
      text: `Apaguei a conta ${bill.name} de ${money(bill.amount)}.`,
      tone: "ok",
      route: "/contas",
    };
  }

  if (billTalk && changeVerb && dueDayIn(t) !== null) {
    const bill = findBill(state.bills, t);
    const day = dueDayIn(t) ?? 10;
    if (bill) {
      ctx.updateBill?.(bill.id, { dueDay: day });
      return {
        text: `Pronto: ${bill.name} agora vence todo dia ${day}.`,
        tone: "ok",
        route: "/contas",
      };
    }
  }

  if (billTalk && payVerb) {
    const bill = findBill(state.bills, t);
    const month = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, "0")}`;
    if (bill) {
      if (bill.paidMonth === month) {
        return {
          text: `${bill.name} deste mês já está paga (${money(bill.amount)}).`,
          tone: "info",
          route: "/contas",
        };
      }
      ctx.payBill?.(bill.id);
      return {
        text: `Marquei ${bill.name} como paga: ${money(bill.amount)} saiu do saldo e entrou nos gastos.`,
        tone: "ok",
        route: "/contas",
      };
    }
    const amount = moneyIn(t);
    if (!amount) {
      return {
        text: state.bills.length
          ? `Não achei essa conta. Você tem: ${state.bills.map((b) => b.name).join(", ")}.`
          : "Você ainda não tem contas fixas. Fala “Adicionar conta de aluguel de 1.000 reais” que eu cadastro.",
        tone: "info",
        route: "/contas",
      };
    }
    // não existe a conta cadastrada: registra só o gasto do dia
    ctx.addTx({ type: "out", amount, tag: "Contas", note: t });
    return {
      text: `Anotei ${money(amount)} em Contas. Se essa conta se repete todo mês, fala “Adicionar conta de ${(
        billNameIn(t) ?? "conta"
      ).toLowerCase()} de ${money(amount)}”.`,
      tone: "ok",
      undo: "ok",
      route: "/contas",
    };
  }

  // ---------- peças: adicionar ----------
  if (
    /(adiciona|adicionar|cadastra|cadastrar|inclui|incluir|acompanha|acompanhar)/.test(t) &&
    !billTalk &&
    /(peca|oleo|pneu|freio|corrente|relacao|filtro|bateria|vela|lona|fluido)/.test(t)
  ) {
    const def = partDefIn(t);
    if (!def) {
      return {
        text: "Qual peça você quer acompanhar? Ex.: “Adicionar óleo do motor” ou “Adicionar pneu traseiro”.",
        tone: "info",
        route: "/moto",
      };
    }
    if (state.parts.some((p) => p.vehicleId === vehicle.id && p.key === def.key)) {
      return {
        text: `Você já acompanha ${def.name}. Quer marcar como trocada? Fala “Troquei ${def.name.toLowerCase()}”.`,
        tone: "info",
        route: "/moto",
      };
    }
    ctx.addPart?.(def);
    return {
      text: `Adicionei ${def.name} nas peças, contando a partir de ${vehicle.km.toLocaleString(
        "pt-BR"
      )} km. Troca sugerida a cada ${def.intervalKm.toLocaleString("pt-BR")} km.`,
      tone: "ok",
      route: "/moto",
    };
  }

  // ---------- reserva de emergência ----------
  if (
    /reserva/.test(t) ||
    (!every && /(guarda|guardar|poupa|poupar|junta|juntar)/.test(t))
  ) {
    const total = reserveTotal(state.tx);
    const goal = state.settings.reserveGoal;
    const putting =
      /(guarda|guardar|separa|separar|coloca|colocar|bota|botar|poe|por|junta|juntar|poupa|poupar)/.test(
        t
      );
    const taking = /(usar|usa|tira|tirar|pega|pegar|retira|retirar|saca|sacar)/.test(t);
    // aceita "50" e também "cinquenta"
    const value = numberIn(t) ?? parseSpoken(t)?.amount ?? null;

    if ((putting || taking) && value && value > 0) {
      if (taking && value > total) {
        return { text: `Você só tem ${brl(total)} na reserva.`, tone: "alert" };
      }
      ctx.addTx({
        type: putting ? "out" : "in",
        amount: value,
        tag: "Reserva",
        note: putting ? "Guardado na reserva" : "Usado da reserva",
        silent: true,
      });
      const next = putting ? total + value : total - value;
      return {
        text: putting
          ? `Guardei ${brl(value)} na reserva. Agora você tem ${brl(next)}.`
          : `Tirei ${brl(value)} da reserva. Agora você tem ${brl(next)}.`,
        tone: "ok",
        undo: "ok",
      };
    }

    if (goal <= 0) {
      return {
        text:
          total > 0
            ? `Você tem ${brl(total)} na reserva. Defina uma meta para saber quanto falta.`
            : "Sua reserva está em zero. Em Grana você define a meta e guarda um valor.",
        tone: "info",
        route: "/grana",
      };
    }
    const falta = Math.max(0, goal - total);
    return {
      text:
        falta <= 0
          ? `Reserva completa: ${brl(total)} de ${brl(goal)}.`
          : `Você tem ${brl(total)} na reserva. Faltam ${brl(falta)} para a meta de ${brl(
              goal
            )} (${Math.round((total / goal) * 100)}%).`,
      tone: falta <= 0 ? "ok" : "info",
      route: "/grana",
    };
  }

  // ---------- turno ----------
  if (/(iniciar|comecar|comecei|abrir|abre|bora|inicia)\b.*turno|^turno$|^comecar$/.test(t)) {
    if (state.activeShift) return { text: "Já tem um turno rodando.", tone: "info" };
    const ok = ctx.beginShift();
    return ok
      ? { text: "Turno iniciado. Bom corre.", tone: "ok" }
      : { text: "Não consegui iniciar o turno agora.", tone: "alert" };
  }
  if (/(encerrar|encerra|fechar|fecha|parar|para|parei)\b.*turno|^encerrar$/.test(t)) {
    if (!state.activeShift) return { text: "Nenhum turno em andamento.", tone: "info" };
    const shift = await ctx.stopShift();
    const next = shift
      ? { ...state, shifts: [shift, ...state.shifts], activeShift: null }
      : state;
    const now = dayStats(next);
    return {
      text: shift
        ? `Turno fechado. Hoje: ${brl(now.net)} de sobra em ${hoursText(now.hours)}.`
        : "Turno encerrado. Foi rápido demais para registrar — não conta como turno.",
      tone: "ok",
    };
  }

  // ---------- abrir uma tela ----------
  const wantsNav =
    /^(abre|abrir|vai|vai para|entra|entrar|mostra|mostrar|leva|quero ver)\b/.test(t) &&
    !/(quanto|quantos|qual|quais)/.test(t);
  if (wantsNav) {
    const routes: { re: RegExp; route: string; label: string }[] = [
      { re: /abastec/, route: "/abastecer", label: "o abastecimento" },
      { re: /combustivel|media|consumo/, route: "/combustivel", label: "o histórico de combustível" },
      { re: /contas|aluguel|agua|luz|vencimento/, route: "/contas", label: "as contas fixas" },
      { re: /document|crlv|ipva|licenciamento|seguro/, route: "/documentos", label: "os documentos" },
      { re: /servico|oficina.*histor|histor.*oficina/, route: "/servicos", label: "os serviços" },
      { re: /config|ajuste|tema|letra/, route: "/config", label: "as configurações" },
      { re: /perto|oficina|borracharia|mapa|posto/, route: "/perto", label: "o perto de mim" },
      { re: /viagem|viagens|gps|km.*automatico|automatico.*km/, route: "/viagens", label: "as viagens detectadas" },
      { re: /peca|oleo|parcela|financiamento/, route: "/moto", label: "a moto" },
      {
        re: /grana|gasto|lancamento|extrato|financ/,
        route: "/grana",
        label: state.settings.mode === "pessoal" ? "as finanças" : "a grana",
      },
      { re: /turno/, route: "/turnos", label: "os turnos" },
    ];
    const hit = routes.find((r) => r.re.test(t));
    if (hit) return { text: `Abrindo ${hit.label}.`, tone: "ok", route: hit.route };
  }

  // ---------- procurar peça/acessório ----------
  const wantsShop =
    /(mercado ?livre|mercadolivre|shopee|pesquis|procur|buscar|comprar|achar|encontrar)/.test(t) &&
    /(moto|peca|acessor|capacete|pneu|oleo|relacao|freio|bateria|farol|bau|suporte|celular|pezinho|escapamento)/.test(
      t
    );
  if (wantsShop) {
    const cleaned = t
      .replace(/\b(da|de|para|pra)\s+(minha|a minha)\s+moto\b/g, " ")
      .replace(/\b(minha moto|minha motinha)\b/g, " ")
      .replace(
        /\b(por favor|pra mim|para mim|procura|procurar|pesquisa|pesquisar|busca|buscar|comprar|achar|encontrar|na plataforma|plataforma|no site|mercado livre|mercadolivre|shopee|no|na|em|quero|um|uma|uns|umas)\b/g,
        " "
      )
      .replace(/[^a-z0-9\s]/g, " ")
      .replace(/\s+/g, " ")
      .replace(/\s+\be\b\s*$/i, " ")
      .trim();
    const base = cleaned || "acessorios moto";
    const model = vehicle.model?.trim() ?? "";
    const query =
      model && !base.includes(model.toLowerCase())
        ? `${base} ${model}`.replace(/\s+/g, " ").trim()
        : base;
    const ml = "https://lista.mercadolivre.com.br/" + slug(query);
    const shopee = "https://shopee.com.br/search?keyword=" + encodeURIComponent(query);
    return {
      text: `Achei estes atalhos para “${query}”. Toque em um deles para abrir a busca:`,
      tone: "info",
      links: [
        { label: "Mercado Livre", url: ml },
        { label: "Shopee", url: shopee },
      ],
    };
  }

  // ---------- km detectados pelo GPS ----------
  if (
    /(viagem|viagens|gps)/.test(t) ||
    (/(km|quilometro|quilometros)/.test(t) &&
      /(quanto|quantos|qual|quais)/.test(t) &&
      /(hoje|mes|semana|rodei|andei|percorri)/.test(t) &&
      !/(odometro|painel)/.test(t))
  ) {
    const today = keyOf(new Date());
    const month = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, "0")}`;
    const bikeToday = state.trips
      .filter((trip) => trip.status === "bike" && keyOf(trip.start) === today)
      .reduce((a, trip) => a + trip.km, 0);
    const bikeMonth = state.trips
      .filter((trip) => trip.status === "bike" && keyOf(trip.start).startsWith(month))
      .reduce((a, trip) => a + trip.km, 0);
    const pending = state.trips.filter((trip) => trip.status === "pending");
    const km = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: 1 });

    if (state.trips.length === 0) {
      return {
        text: "Ainda não detectei nenhuma viagem. Ligue o “Km automático” em Viagens e eu conto sozinho, sem Waze nem Maps.",
        tone: "info",
        route: "/viagens",
      };
    }
    return {
      text:
        `De moto: ${km(bikeToday)} km hoje e ${km(bikeMonth)} km neste mês.` +
        (pending.length > 0
          ? `\n${pending.length} viagem${pending.length > 1 ? "s" : ""} aguardando sua confirmação.`
          : ""),
      tone: "ok",
      route: "/viagens",
    };
  }

  // ---------- odômetro / km rodados ----------
  if (
    !/(quanto|quantos|qual|quais)/.test(t) &&
    !/(ganhei|recebi|gastei|paguei|abasteci|comprei)/.test(t) &&
    (/(odometro|painel|marcando)/.test(t) || /(rodei|percorri|andei|trip|tripe)/.test(t))
  ) {
    const n = numberIn(t);
    if (n && n > 0) {
      const isDistance = /(rodei|percorri|andei|trip|tripe)/.test(t) && !/(odometro|painel)/.test(t);
      const km = isDistance ? Math.round(vehicle.km + n) : Math.round(n);
      ctx.updateVehicle({ km });
      return {
        text: isDistance
          ? `Anotei ${Math.round(n)} km rodados. Odômetro agora em ${km.toLocaleString("pt-BR")} km.`
          : `Odômetro atualizado para ${km.toLocaleString("pt-BR")} km.`,
        tone: "ok",
      };
    }
  }

  // ---------- trocar de modo ----------
  if (/(modo|perfil)/.test(t) && /(pessoal|entregador)/.test(t)) {
    const next: ProfileMode = /pessoal|so cuido|nao sou entregador/.test(t)
      ? "pessoal"
      : "entregador";
    ctx.setMode?.(next);
    return {
      text:
        next === "pessoal"
          ? "Pronto, modo pessoal: agora o painel foca em gastos, contas e manutenção."
          : "Pronto, modo entregador: turnos, ganhos e meta voltam para o painel.",
      tone: "ok",
    };
  }

  // ---------- contas fixas ----------
  if (/(contas|aluguel|agua|luz|internet)/.test(t) && /(quanto|qual|quais|falta|aberto|pagar|venc|tem)/.test(t)) {
    const month = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, "0")}`;
    const open = state.bills.filter((b) => b.paidMonth !== month);
    if (state.bills.length === 0) {
      return {
        text: "Você ainda não cadastrou contas fixas. Dá para adicionar aluguel, água e luz em Contas.",
        tone: "info",
        route: "/contas",
      };
    }
    if (open.length === 0) return { text: "Todas as contas do mês já estão pagas. Alívio.", tone: "ok" };
    const total = open.reduce((a, b) => a + b.amount, 0);
    return {
      text:
        `Contas em aberto neste mês: ${money(total)}.\n` +
        open
          .slice(0, 5)
          .map((b) => `• ${b.name}: ${money(b.amount)} (dia ${b.dueDay})`)
          .join("\n"),
      tone: "info",
      route: "/contas",
    };
  }

  // ---------- média de combustível ----------
  if (/(media|consumo|km por litro|km\/l)/.test(t)) {
    const fuel = vehicle.fuelType === "alc" ? "alc" : "gas";
    const st = fuelStats(state.fuelLogs, fuel);
    const any = fuelStats(state.fuelLogs);
    if (any.samples === 0) {
      return {
        text: "Ainda não tenho dois abastecimentos para calcular a média. Lance litros e odômetro no próximo.",
        tone: "info",
        route: "/abastecer",
      };
    }
    const use = st.samples > 0 ? st : any;
    return {
      text: `Sua média é ${use.avgKmL.toFixed(1).replace(".", ",")} km/l, com ${use.samples} abastecimento${
        use.samples > 1 ? "s" : ""
      } e custo de ${money(use.costPerKm)} por km.`,
      tone: "ok",
      route: "/combustivel",
    };
  }

  // ---------- registrar ----------
  const isQuery =
    /^(quanto|qual|quais|me diz|me fala|como|onde|quando|tem|mostra)\b/.test(t) ||
    /\b(quanto|qual|quais)\b/.test(t);
  const isAdd =
    /\b(ganhei|recebi|entrou|gastei|paguei|abasteci|abastecimento|comprei|botei|coloquei|saiu|fiz|adiciona|adicionar|lanca|lancar|anota|anotar)\b/.test(
      t
    ) && !isQuery;

  if (!isQuery && isAdd) {
    const p = parseSpoken(fixSpeech(raw));
    if (!p) {
      return {
        text: "Entendi que você quer lançar, mas não achei o valor. Tente “Gastei 50 de gasolina”.",
        tone: "alert",
      };
    }
    // "Outros" é o padrão quando não reconhece a categoria: tenta pelo texto
    const tag = p.tag === "Outros" ? tagIn(t) ?? p.tag : p.tag;
    const detalhes: string[] = [];
    let note = p.raw;
    if (tag === "Combustível" && p.liters && p.liters > 0) {
      note = `${p.liters} L`;
      detalhes.push(`${p.liters} L`);
    }
    const res = ctx.addTx({ type: p.type, amount: p.amount, tag, note });
    const odo = p.odometer ?? (p.distance ? vehicle.km + p.distance : 0);
    if (tag === "Combustível" && p.liters && p.liters > 0 && odo > 0) {
      const fuel = vehicle.fuelType === "alc" ? "alc" : "gas";
      ctx.addFuelLog?.({
        amount: p.amount,
        liters: p.liters,
        odometer: odo,
        full: true,
        fuel,
        note: p.raw,
      });
      if (odo > vehicle.km) {
        const km = Math.round(odo);
        ctx.updateVehicle({ km });
        detalhes.push(`Km agora ${km.toLocaleString("pt-BR")}`);
      }
    } else if (p.distance && p.distance > 0) {
      const km = Math.round(vehicle.km + p.distance);
      ctx.updateVehicle({ km });
      detalhes.push(`Odômetro agora ${km.toLocaleString("pt-BR")} km`);
    } else if (p.odometer && p.odometer > vehicle.km) {
      const km = Math.round(p.odometer);
      ctx.updateVehicle({ km });
      detalhes.push(`Km agora ${km.toLocaleString("pt-BR")}`);
    }
    const now = dayStats(state);
    const sinal = p.type === "in" ? "+" : "−";
    return {
      text:
        `Anotei: ${tag} ${sinal}${money(p.amount)}` +
        (detalhes.length > 0 ? ` (${detalhes.join(" · ")})` : "") +
        "." +
        (res.autoStarted ? " Turno iniciado junto." : "") +
        ` Hoje você está ${brl(now.net + (p.type === "in" ? p.amount : -p.amount))}.`,
      tone: "ok",
      undo: "ok",
    };
  }

  // ---------- consultas ----------
  const p = periodOf(t);
  const tag = tagIn(t);

  if (/meta/.test(t)) {
    const goal = state.settings.dailyGoal;
    const falta = Math.max(0, goal - today.net);
    if (goal <= 0)
      return {
        text: "Você ainda não definiu uma meta de lucro. Toque na meta do painel para definir.",
        tone: "info",
      };
    return {
      text:
        falta <= 0
          ? `Meta de lucro batida: ${brl(today.net)} de ${brl(goal)}. Sobrou ${brl(today.net - goal)}.`
          : `Faltam ${brl(falta)} de lucro para a meta de ${brl(goal)}. Você está em ${Math.round(
              (today.net / goal) * 100
            )}%.`,
      tone: falta <= 0 ? "ok" : "info",
    };
  }

  if (/(por hora|a hora|hora)/.test(t) && /(ganho|sobra|rend|faz)/.test(t)) {
    if (today.hours < 0.25) return { text: "Ainda não tenho horas suficientes hoje.", tone: "info" };
    return {
      text: `Sua sobra por hora hoje é ${brl(today.net / today.hours)} (${today.hours.toFixed(
        1
      )}h rodadas).`,
      tone: "info",
    };
  }

  if (/(por km|ganho.?km|km rende)/.test(t)) {
    if (today.km <= 0) return { text: "Ainda não tenho km registrados hoje.", tone: "info" };
    return {
      text: `Seu ganho por km hoje é ${brl(today.gross / today.km)} (${today.km} km).`,
      tone: "info",
    };
  }

  if (/(quantos? km|km rodei|rodei|odometro)/.test(t)) {
    return {
      text:
        today.km > 0
          ? `Hoje você rodou ${today.km} km em ${hoursText(today.hours)}.`
          : `Seu odômetro está em ${vehicle.km.toLocaleString("pt-BR")} km. Hoje ainda não tem turno fechado.`,
      tone: "info",
    };
  }

  if (
    /(peca|pecas|revisao|oleo|pneu|freio|corrente|relacao|filtro|bateria|vela|lona|fluido)/.test(
      t
    ) &&
    !/gastei|paguei/.test(t)
  ) {
    const parts = state.parts.filter((x) => x.vehicleId === vehicle.id);
    if (parts.length === 0) {
      return {
        text: "Você ainda não acompanha nenhuma peça. Vá em Moto → Adicionar peça e escolha na lista.",
        tone: "info",
      };
    }
    const alerts = parts
      .map((x) => ({ x, st: partState(x, vehicle.km) }))
      .filter((y) => y.st.status !== "ok")
      .sort((a, b) => b.st.pct - a.st.pct);

    const querTrocar = /troquei|trocar|troquei o|marca/.test(t);
    if (querTrocar) {
      const todas = parts.map((x) => ({ x, st: partState(x, vehicle.km) }));
      const def = partDefIn(t);
      const alvo =
        (def ? todas.find((y) => y.x.key === def.key) : undefined) ??
        todas.find((y) => /oleo/.test(t) && /oleo/.test(norm(y.x.name))) ??
        todas.find((y) =>
          norm(y.x.name)
            .split(" ")
            .some((w) => t.includes(w) && w.length > 3)
        );
      if (alvo) {
        ctx.replacePart(alvo.x.id);
        return {
          text: `Marquei “${alvo.x.name}” como trocada em ${vehicle.km.toLocaleString(
            "pt-BR"
          )} km. Contagem nova a partir de agora.`,
          tone: "ok",
        };
      }
      return {
        text: "Não achei essa peça nas suas. Vá em Moto → Adicionar peça para cadastrar.",
        tone: "info",
        route: "/moto",
      };
    }

    if (alerts.length === 0) {
      return { text: "Tudo em dia nas peças. Nenhuma perto da troca.", tone: "ok" };
    }
    return {
      text:
        "Peças pedindo atenção:\n" +
        alerts
          .slice(0, 4)
          .map(
            (y) =>
              `• ${y.x.name}: ${
                y.st.status === "late"
                  ? `Atrasada há ${Math.abs(y.st.remaining).toLocaleString("pt-BR")} km`
                  : `Faltam ${y.st.remaining.toLocaleString("pt-BR")} km`
              }`
          )
          .join("\n"),
      tone: "alert",
    };
  }

  if (/(renavam|placa|chassi)/.test(t)) {
    const withFields = state.docs.filter(
      (d) => d.vehicleId === vehicle.id && d.fields && Object.keys(d.fields).length > 0
    );
    const f = (withFields.find((d) => d.kind === "crlv") ?? withFields[0])?.fields;
    if (!f) {
      return {
        text: "Ainda não tenho os dados do documento. Abra Documentos e envie o PDF ou a foto do CRLV.",
        tone: "info",
        route: "/documentos",
      };
    }
    const model = [f.brand, f.model].filter(Boolean).join(" ");
    const lines = [
      f.plate ? `• Placa: ${f.plate}` : "",
      f.renavam ? `• RENAVAM: ${f.renavam}` : "",
      f.chassis ? `• Chassi: ${f.chassis}` : "",
      model ? `• ${model}${f.yearModel ? ` (${f.yearModel})` : ""}` : "",
    ]
      .filter(Boolean)
      .join("\n");
    return { text: `Dados da ${vehicle.alias}:\n${lines}`, tone: "ok", route: "/documentos" };
  }

  if (/(document|crlv|ipva|licenciamento|detran|seguro)/.test(t)) {
    const docs = state.docs
      .filter((d) => d.vehicleId === vehicle.id)
      .map((d) => ({ doc: d, info: dueInfo(d.dueDate) }))
      .sort((a, b) => (a.info?.days ?? 99999) - (b.info?.days ?? 99999));
    if (docs.length === 0) {
      return {
        text: "Nenhum documento cadastrado. Cadastre CRLV, IPVA, licenciamento e seguro para eu avisar antes do vencimento.",
        tone: "info",
        route: "/documentos",
      };
    }
    const late = docs.filter((d) => d.info?.overdue);
    const next = docs.find((d) => !d.info?.overdue);
    const lines = docs
      .slice(0, 4)
      .map(
        (d) =>
          `• ${d.doc.name}: ${formatDate(d.doc.dueDate)}${
            d.info ? ` (${d.info.label})` : ""
          }`
      )
      .join("\n");
    return {
      text: `${
        late.length > 0
          ? `${late.length} documento${late.length === 1 ? "" : "s"} atrasado${
              late.length === 1 ? "" : "s"
            }.\n`
          : next
          ? `Próximo vencimento: ${next.doc.name} em ${formatDate(next.doc.dueDate)}.\n`
          : ""
      }${lines}`,
      tone: late.length > 0 ? "alert" : "info",
      route: "/documentos",
    };
  }

  if (/(parcela|financiamento|prestacao|vence|vencimento|paguei|pagas|quitad)/.test(t)) {
    const inst = installmentInfo(vehicle);
    if (!inst) return { text: "Não tem parcela configurada para essa moto.", tone: "info" };
    const resumo = `${inst.paid} de ${inst.total} pagas · já pago ${money(
      inst.paidValue
    )} · falta ${money(inst.remainingValue)}`;
    if (inst.done) {
      return {
        text: `Financiamento quitado: ${money(inst.totalValue)} pagos em ${inst.total} parcelas.`,
        tone: "ok",
      };
    }
    const situacao = inst.paidThisMonth
      ? "A parcela deste mês já está paga."
      : inst.overdue
      ? `A parcela de ${money(inst.amount)} está atrasada (venceu dia ${inst.due.getDate()}).`
      : `A parcela de ${money(inst.amount)} vence dia ${inst.due.getDate()} (${inst.days} dia${
          inst.days === 1 ? "" : "s"
        }).`;
    return {
      text: `${situacao}\n${resumo}`,
      tone: inst.overdue ? "alert" : "info",
    };
  }

  if (/(onde|qual app|quem rendeu|rende mais)/.test(t)) {
    const top = topTags(state, p);
    if (top.length === 0) return { text: `Nenhum ganho ${p.label}.`, tone: "info" };
    return {
      text: `${cap(p.label)} rendeu mais:\n` + top.slice(0, 3).map(([n, v]) => `• ${n}: ${money(v)}`).join("\n"),
      tone: "info",
    };
  }

  if (/(gastei mais|maior gasto|onde.*gast|gasto.*categoria|por categoria|gastos por)/.test(t)) {
    const top = topExpenseTags(state, p);
    if (top.length === 0) return { text: `Nenhum gasto ${p.label}.`, tone: "info" };
    const total = top.reduce((a, [, v]) => a + v, 0);
    return {
      text:
        `${cap(p.label)} você gastou ${money(total)}. Onde foi:\n` +
        top.slice(0, 5).map(([n, v]) => `• ${n}: ${money(v)}`).join("\n"),
      tone: "info",
      route: "/grana",
    };
  }

  if (/(gastei|gasto|gastos|saiu)/.test(t)) {
    const v = sumTx(state, p, "out", tag);
    const alvo = tag ? ` de ${tag.toLowerCase()}` : "";
    return {
      text:
        v > 0
          ? `Você gastou ${money(v)}${alvo} ${p.label}.`
          : `Nenhum gasto${alvo} ${p.label}.`,
      tone: "info",
    };
  }

  if (/(ganhei|ganho|ganhos|entrou|fiz|recebi)/.test(t)) {
    const v = sumTx(state, p, "in", tag);
    const personal = state.settings.mode === "pessoal";
    return {
      text:
        v > 0
          ? personal
            ? `Entrou ${money(v)} ${p.label}.`
            : `Você ganhou ${money(v)} ${p.label}.`
          : personal
            ? `Nenhuma entrada ${p.label}.`
            : `Nenhum ganho ${p.label}.`,
      tone: "info",
    };
  }

  if (/(sobrou|sobra|tenho|ficou|lucro|deu no total|total)/.test(t)) {
    const inc = sumTx(state, p, "in");
    const exp = sumTx(state, p, "out");
    const personal = state.settings.mode === "pessoal";
    return {
      text: `${cap(p.label)}: ${money(inc)} de ${
        personal ? "entradas" : "ganhos"
      } − ${money(exp)} de gastos = ${brl(inc - exp)}.`,
      tone: inc - exp >= 0 ? "ok" : "alert",
    };
  }

  if (/^(oi|ola|opa|eai|e ai|bom dia|boa tarde|boa noite)\b/.test(t)) {
    return {
      text: `Oi! Hoje você está ${brl(today.net)}. Quer lançar algo ou saber de alguma coisa?`,
      tone: "info",
    };
  }

  return { text: state.settings.mode === "pessoal" ? HELP_PERSONAL : HELP, tone: "info" };
}
