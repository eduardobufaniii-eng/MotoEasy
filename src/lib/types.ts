export type TxType = "in" | "out";

export type Tx = {
  id: string;
  type: TxType;
  amount: number;
  tag: string;
  ts: string;
  note?: string | null;
  updatedAt?: string;
};

export type ShiftSource = "manual" | "app" | "income" | "close" | "manual_day";

export type Shift = {
  id: string;
  vehicleId: string;
  start: string;
  end: string;
  kmStart: number;
  kmEnd: number;
  estimated?: boolean;
  source?: ShiftSource;
  app?: string | null;
  updatedAt?: string;
};

export type ActiveShift = {
  start: string;
  kmStart: number;
  vehicleId: string;
  source: ShiftSource;
  app?: string | null;
};

export type Vehicle = {
  id: string;
  alias: string;
  model: string;
  year: number;
  km: number;
  fuelType: "flex" | "gas" | "alc";
  gasPrice: number;
  gasKm: number;
  alcPrice: number;
  alcKm: number;
  oilLastKm: number;
  oilInterval: number;
  installmentAmount: number;
  installmentTotal: number;
  installmentPaid: number;
  installmentDay: number;
  installmentLastPaid?: string | null;
  updatedAt?: string;
};

export type ProfileMode = "entregador" | "pessoal";

export type WakePhrase = "chefe" | "corre" | "patrao";

export type Settings = {
  autoApp: boolean;
  watchApps: string[];
  autoClose: boolean;
  closeHour: string;
  autoShift: boolean;
  dailyGoal: number;
  /** quanto o entregador quer ter guardado na reserva de emergência */
  reserveGoal: number;
  /** % do lucro do dia sugerida para a reserva */
  reservePct: number;
  /** quanto pretende guardar por dia (base do plano) */
  reserveDaily: number;
  /** entregador = vive de corrida; pessoal = só cuida da moto no mês */
  mode: ProfileMode;
  /** já passou pelo tutorial de boas-vindas */
  onboarded: boolean;
  /** escuta contínua "fala aí, chefe" */
  wakeWord: boolean;
  wakePhrase: WakePhrase;
  /** letras maiores pra quem tem dificuldade de ler */
  largeText: boolean;
  /** detecta viagens sozinho pelo GPS e pergunta se foi de moto */
  tripTracking: boolean;
  /** quantos dias por semana você costuma rodar (base da meta inteligente) */
  workDays: number;
  /** soma contas fixas, parcela e reserva na meta do dia */
  smartGoal: boolean;
  /** esconde valores na tela inicial e nos relatórios */
  safeMode: boolean;
  /** barra de ações rápidas no painel */
  quickActions: boolean;
  /** dicas do Piloto no painel */
  pilotTips: boolean;
};

export type Bill = {
  id: string;
  name: string;
  amount: number;
  dueDay: number;
  /** mês em que foi paga, formato AAAA-MM */
  paidMonth?: string | null;
  /** lançamento criado quando marcou como paga */
  txId?: string | null;
  updatedAt?: string;
};

export type FuelLog = {
  id: string;
  ts: string;
  amount: number;
  liters: number;
  odometer: number;
  /** tanque cheio? só pares de tanque cheio entram na média */
  full: boolean;
  fuel: "gas" | "alc";
  note?: string | null;
  /** lançamento de gasto criado junto com o abastecimento */
  txId?: string | null;
  updatedAt?: string;
};

/**
 * Viagem detectada pelo GPS do celular. O app nunca soma sozinho no odômetro
 * sem confirmação — exceto depois de 24h, pra não perder o km de quem esqueceu.
 */
export type Trip = {
  id: string;
  start: string;
  end: string;
  /** distância em km, com uma casa decimal */
  km: number;
  /** duração em minutos */
  minutes: number;
  /** pending = esperando você confirmar; bike = somada na moto; other = outro veículo */
  status: "pending" | "bike" | "other";
  /** de onde veio: gps = detectada sozinha; manual = você lançou */
  source: "gps" | "manual";
  updatedAt?: string;
};

export type Part = {
  id: string;
  vehicleId: string;
  key: string;
  name: string;
  category: string;
  intervalKm: number;
  lastKm: number;
  brand?: string | null;
  model?: string | null;
  updatedAt?: string;
};

export type DocKind = "crlv" | "ipva" | "licenciamento" | "seguro" | "outro";

/** Dados que o app lê do documento da moto (CRLV). */
export type DocFields = {
  renavam?: string;
  plate?: string;
  chassis?: string;
  brand?: string;
  model?: string;
  yearFab?: string;
  yearModel?: string;
  category?: string;
  fuel?: string;
  exercise?: string;
  city?: string;
  uf?: string;
};

/** Documento da moto com vencimento (CRLV, IPVA, seguro...). */
export type VehicleDoc = {
  id: string;
  vehicleId: string;
  kind: DocKind;
  name: string;
  /** data de vencimento em AAAA-MM-DD (vazio quando não tem data) */
  dueDate: string;
  amount?: number;
  note?: string | null;
  /** dados lidos do documento, quando houver */
  fields?: DocFields | null;
  updatedAt?: string;
};

/** Manutenção que vence por tempo, para quem roda pouco. */
export type TimeTask = {
  id: string;
  vehicleId: string;
  /** "oleo" liga a tarefa à troca de óleo por km */
  key?: string | null;
  name: string;
  intervalMonths: number;
  /** última troca em AAAA-MM-DD */
  lastDate: string;
  updatedAt?: string;
};

/** Serviço feito na oficina, com valor e km. */
export type ServiceLog = {
  id: string;
  vehicleId: string;
  /** data do serviço em AAAA-MM-DD */
  date: string;
  service: string;
  shop?: string | null;
  km: number;
  amount: number;
  note?: string | null;
  /** lançamento de gasto criado junto com o serviço */
  txId?: string | null;
  updatedAt?: string;
};

export type AppState = {
  vehicles: Vehicle[];
  activeVehicle: string;
  tx: Tx[];
  shifts: Shift[];
  parts: Part[];
  bills: Bill[];
  fuelLogs: FuelLog[];
  trips: Trip[];
  docs: VehicleDoc[];
  timeTasks: TimeTask[];
  services: ServiceLog[];
  activeShift: ActiveShift | null;
  settings: Settings;
};

export const PLATFORMS = [
  { name: "iFood", color: "#EA1D2C" },
  { name: "99Food", color: "#FFC400" },
  { name: "Keeta", color: "#FFD100" },
  { name: "Uber", color: "#E8E8E8" },
  { name: "Rappi", color: "#FF441F" },
  { name: "Loggi", color: "#00B2FF" },
  { name: "Particular", color: "#3DFF8B" },
  { name: "Gorjeta", color: "#B388FF" },
];

/** Entradas de quem usa o app no modo pessoal (sem corridas). */
export const PERSONAL_INCOME = [
  { name: "Entrada", color: "#3DFF8B" },
  { name: "Venda", color: "#B388FF" },
  { name: "Reembolso", color: "#7FB2FF" },
  { name: "Outros", color: "#7E9186" },
];

export const EXPENSES = [
  { name: "Combustível", color: "#FFB020" },
  { name: "Manutenção", color: "#FF6B6B" },
  { name: "Alimentação", color: "#B388FF" },
  { name: "Contas", color: "#7FB2FF" },
  { name: "Reserva", color: "#4DD0E1" },
  { name: "Outros", color: "#7E9186" },
];

export const WATCH_APPS = ["iFood", "99Food", "Keeta", "Uber", "Rappi", "Loggi"];

export const DEFAULT_SETTINGS: Settings = {
  autoApp: true,
  watchApps: [...WATCH_APPS],
  autoClose: true,
  closeHour: "23:00",
  autoShift: true,
  dailyGoal: 200,
  reserveGoal: 0,
  reservePct: 10,
  reserveDaily: 0,
  mode: "entregador",
  onboarded: false,
  wakeWord: false,
  wakePhrase: "chefe",
  largeText: false,
  tripTracking: false,
  workDays: 6,
  smartGoal: true,
  safeMode: false,
  quickActions: true,
  pilotTips: true,
};

export const WAKE_PHRASES: { id: WakePhrase; label: string; spoken: string }[] = [
  { id: "chefe", label: "Fala aí, chefe", spoken: "fala ai chefe" },
  { id: "corre", label: "Oi, corre", spoken: "oi corre" },
  { id: "patrao", label: "E aí, patrão", spoken: "e ai patrao" },
];

export const platformColor = (name: string) =>
  [...PLATFORMS, ...PERSONAL_INCOME, ...EXPENSES].find((p) => p.name === name)?.color ?? "#7E9186";

export const isIncomeTag = (tag: string) =>
  PLATFORMS.some((p) => p.name === tag) || PERSONAL_INCOME.some((p) => p.name === tag);
