import { DEFAULT_SETTINGS, type AppState, type Settings } from "./types";

const APP = "no-corre";
const VERSION = 1;

export type BackupFile = {
  app: typeof APP;
  version: number;
  exportedAt: string;
  state: AppState;
};

export function buildBackup(state: AppState): string {
  const payload: BackupFile = {
    app: APP,
    version: VERSION,
    exportedAt: new Date().toISOString(),
    state,
  };
  return JSON.stringify(payload, null, 2);
}

export function backupFileName(now = new Date()) {
  const p = (n: number) => String(n).padStart(2, "0");
  return `no-corre-backup-${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}.json`;
}

const isArray = (v: unknown): v is unknown[] => Array.isArray(v);

/**
 * Lê um backup do No Corre!. Aceita o envelope novo e também um AppState puro,
 * pra não perder arquivo exportado por versão anterior.
 */
export function parseBackup(text: string): AppState {
  let raw: any;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error("Esse arquivo não é um backup válido do No Corre!.");
  }

  const source = raw?.state ?? raw;
  if (!source || typeof source !== "object") {
    throw new Error("O backup está vazio ou corrompido.");
  }
  if (!isArray(source.vehicles) || !isArray(source.tx)) {
    throw new Error("O backup não tem os dados da moto e dos lançamentos.");
  }
  if (source.vehicles.length === 0) {
    throw new Error("O backup não tem nenhuma moto cadastrada.");
  }

  const settings: Settings = {
    ...DEFAULT_SETTINGS,
    ...(source.settings && typeof source.settings === "object" ? source.settings : {}),
  };

  const list = <T>(v: unknown): T[] => (isArray(v) ? (v as T[]) : []);
  const activeVehicle = source.vehicles.some((v: any) => v?.id === source.activeVehicle)
    ? String(source.activeVehicle)
    : String(source.vehicles[0].id);

  return {
    vehicles: source.vehicles as AppState["vehicles"],
    activeVehicle,
    tx: list<AppState["tx"][number]>(source.tx),
    shifts: list<AppState["shifts"][number]>(source.shifts),
    parts: list<AppState["parts"][number]>(source.parts),
    bills: list<AppState["bills"][number]>(source.bills),
    fuelLogs: list<AppState["fuelLogs"][number]>(source.fuelLogs),
    trips: list<AppState["trips"][number]>(source.trips),
    docs: list<AppState["docs"][number]>(source.docs),
    timeTasks: list<AppState["timeTasks"][number]>(source.timeTasks),
    services: list<AppState["services"][number]>(source.services),
    activeShift: null,
    settings,
  };
}

export function backupSummary(state: AppState) {
  return {
    vehicles: state.vehicles.length,
    tx: state.tx.length,
    shifts: state.shifts.length,
    docs: state.docs.length,
    services: state.services.length,
  };
}
