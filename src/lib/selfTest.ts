import { buildBackup, parseBackup } from "./backup";
import { costBreakdown } from "./cost";
import { dueInfo, parseDateInput } from "./dates";
import { goalPlan } from "./goals";
import { installmentInfo } from "./reminders";
import { pilotTips } from "./pilot";
import { buildReport } from "./report";
import { reserveSuggestion, reserveTotal } from "./reserve";
import { DEFAULT_SETTINGS, type AppState, type Shift, type Tx, type Vehicle } from "./types";

export type TestResult = { name: string; pass: boolean; detail: string };

const vehicle = (): Vehicle => ({
  id: "v1",
  alias: "Moto",
  model: "CG 160",
  year: 2020,
  km: 1000,
  fuelType: "gas",
  gasPrice: 0,
  gasKm: 0,
  alcPrice: 0,
  alcKm: 0,
  oilLastKm: 1000,
  oilInterval: 2000,
  installmentAmount: 0,
  installmentTotal: 0,
  installmentPaid: 0,
  installmentDay: 10,
  installmentLastPaid: null,
});

const state = (patch: Partial<AppState> = {}): AppState => ({
  vehicles: [vehicle()],
  activeVehicle: "v1",
  tx: [],
  shifts: [],
  parts: [],
  bills: [],
  fuelLogs: [],
  trips: [],
  docs: [],
  timeTasks: [],
  services: [],
  activeShift: null,
  settings: {
    ...DEFAULT_SETTINGS,
    dailyGoal: 100,
    workDays: 6,
    reserveDaily: 10,
    smartGoal: true,
  },
  ...patch,
});

const tx = (type: Tx["type"], amount: number, tag: string, ts: string): Tx => ({
  id: `t-${Math.random().toString(36).slice(2, 8)}`,
  type,
  amount,
  tag,
  ts,
});

const shift = (start: string, end: string, kmStart: number, kmEnd: number): Shift => ({
  id: `s-${Math.random().toString(36).slice(2, 8)}`,
  vehicleId: "v1",
  start,
  end,
  kmStart,
  kmEnd,
});

const near = (a: number, b: number) => Math.abs(a - b) < 0.02;

/** Testes dos cálculos que mexem em dinheiro. Roda dentro do app. */
export function runSelfTests(now = new Date()): TestResult[] {
  const out: TestResult[] = [];
  const check = (name: string, pass: boolean, detail: string) =>
    out.push({ name, pass, detail });

  const reserveTx = [
    tx("out", 100, "Reserva", now.toISOString()),
    tx("in", 30, "Reserva", now.toISOString()),
  ];
  check(
    "Reserva: guardado menos usado",
    near(reserveTotal(reserveTx), 70),
    `Esperado 70, veio ${reserveTotal(reserveTx)}`
  );
  check(
    "Reserva: sugestão de 10% do lucro",
    reserveSuggestion(100, 10) === 10,
    `Esperado 10, veio ${reserveSuggestion(100, 10)}`
  );

  const plan = goalPlan(
    state({ bills: [{ id: "b1", name: "Luz", amount: 300, dueDay: 10 }] }),
    now
  );
  check(
    "Meta inteligente: contas por dia",
    near(plan.fixedPerDay, 11.54),
    `Esperado 11,54, veio ${plan.fixedPerDay}`
  );
  check(
    "Meta inteligente: meta de faturamento",
    near(plan.grossGoal, 121.54),
    `Esperado 121,54, veio ${plan.grossGoal}`
  );

  const costState = state({
    vehicles: [{ ...vehicle(), gasPrice: 8, gasKm: 10 }],
    shifts: [shift(new Date(now.getTime() - 3600_000).toISOString(), now.toISOString(), 0, 100)],
    tx: [
      tx("out", 50, "Combustível", now.toISOString()),
      tx("out", 50, "Manutenção", now.toISOString()),
      tx("in", 200, "iFood", now.toISOString()),
    ],
  });
  const cost = costBreakdown(costState, now);
  check(
    "Custo real por km",
    near(cost.totalPerKm, 1.3),
    `Esperado 1,30, veio ${cost.totalPerKm}`
  );
  check(
    "Custo por corrida",
    near(cost.costPerDelivery, 130),
    `Esperado 130,00, veio ${cost.costPerDelivery}`
  );

  const report = buildReport(costState, "week", now);
  check(
    "Relatório: lucro da semana",
    near(report.current.net, 100),
    `Esperado 100,00, veio ${report.current.net}`
  );

  const inst = installmentInfo(
    { ...vehicle(), installmentAmount: 100, installmentTotal: 10, installmentPaid: 2 },
    now
  );
  check(
    "Financiamento: falta pagar",
    !!inst && inst.remaining === 8 && near(inst.remainingValue, 800),
    `Esperado 8 parcelas / R$ 800, veio ${inst?.remaining} / ${inst?.remainingValue}`
  );

  const due = dueInfo("2026-01-01", new Date(2025, 11, 30, 12));
  check("Vencimento: 2 dias", due?.days === 2, `Esperado 2, veio ${due?.days}`);

  const docDay = new Date(now.getTime() + 10 * 86_400_000);
  const docIso = `${docDay.getFullYear()}-${String(docDay.getMonth() + 1).padStart(2, "0")}-${String(
    docDay.getDate()
  ).padStart(2, "0")}`;
  const tips = pilotTips(
    state({
      docs: [
        { id: "d1", vehicleId: "v1", kind: "ipva", name: "IPVA", dueDate: docIso },
      ],
    }),
    vehicle(),
    now
  );
  check(
    "Piloto: avisa documento perto do vencimento",
    tips.some((t) => t.id === "doc"),
    `Veio ${tips.map((t) => t.id).join(", ") || "nenhuma dica"}`
  );

  check(
    "Data: aceita 31/12/2026",
    parseDateInput("31/12/2026") === "2026-12-31",
    `Veio ${parseDateInput("31/12/2026")}`
  );

  const roundtrip = parseBackup(buildBackup(costState));
  check(
    "Backup: ida e volta",
    roundtrip.tx.length === 3 && roundtrip.shifts.length === 1,
    `Veio ${roundtrip.tx.length} lançamentos e ${roundtrip.shifts.length} turnos`
  );

  return out;
}
