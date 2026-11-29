import * as SQLite from "expo-sqlite";
import {
  DEFAULT_SETTINGS,
  type ActiveShift,
  type AppState,
  type Bill,
  type FuelLog,
  type Part,
  type ServiceLog,
  type Settings,
  type Shift,
  type TimeTask,
  type Trip,
  type Tx,
  type Vehicle,
  type VehicleDoc,
} from "./types";
import { keyOf } from "./format";

const cache = new Map<string, Promise<SQLite.SQLiteDatabase>>();

const fileName = (userId: string) =>
  "corre_" + (userId.replace(/[^a-zA-Z0-9]/g, "").slice(0, 28) || "local") + ".db";

export function getDb(userId: string) {
  const file = fileName(userId);
  let p = cache.get(file);
  if (!p) {
    // se a abertura falhar, tira do cache pra o "tentar de novo" abrir de verdade
    p = open(file).catch((e) => {
      cache.delete(file);
      throw e;
    });
    cache.set(file, p);
  }
  return p;
}

async function open(file: string) {
  const db = await SQLite.openDatabaseAsync(file);
  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS vehicles (
      id TEXT PRIMARY KEY NOT NULL,
      alias TEXT NOT NULL,
      model TEXT NOT NULL,
      year INTEGER NOT NULL DEFAULT 0,
      km REAL NOT NULL DEFAULT 0,
      fuel_type TEXT NOT NULL DEFAULT 'flex',
      gas_price REAL NOT NULL DEFAULT 0,
      gas_km REAL NOT NULL DEFAULT 0,
      alc_price REAL NOT NULL DEFAULT 0,
      alc_km REAL NOT NULL DEFAULT 0,
      oil_last_km REAL NOT NULL DEFAULT 0,
      oil_interval REAL NOT NULL DEFAULT 1000,
      installment_amount REAL NOT NULL DEFAULT 0,
      installment_total INTEGER NOT NULL DEFAULT 0,
      installment_paid INTEGER NOT NULL DEFAULT 0,
      installment_day INTEGER NOT NULL DEFAULT 10,
      installment_last_paid TEXT,
      updated_at TEXT NOT NULL,
      synced INTEGER NOT NULL DEFAULT 0,
      deleted INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS tx (
      id TEXT PRIMARY KEY NOT NULL,
      type TEXT NOT NULL,
      amount REAL NOT NULL,
      tag TEXT NOT NULL,
      ts TEXT NOT NULL,
      note TEXT,
      updated_at TEXT NOT NULL,
      synced INTEGER NOT NULL DEFAULT 0,
      deleted INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS shifts (
      id TEXT PRIMARY KEY NOT NULL,
      vehicle_id TEXT NOT NULL,
      start TEXT NOT NULL,
      end TEXT NOT NULL,
      km_start REAL NOT NULL DEFAULT 0,
      km_end REAL NOT NULL DEFAULT 0,
      estimated INTEGER NOT NULL DEFAULT 0,
      source TEXT,
      app TEXT,
      updated_at TEXT NOT NULL,
      synced INTEGER NOT NULL DEFAULT 0,
      deleted INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS meta (
      key TEXT PRIMARY KEY NOT NULL,
      value TEXT,
      updated_at TEXT,
      synced INTEGER NOT NULL DEFAULT 1
    );
    CREATE TABLE IF NOT EXISTS parts (
      id TEXT PRIMARY KEY NOT NULL,
      vehicle_id TEXT NOT NULL,
      key TEXT NOT NULL,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      interval_km REAL NOT NULL DEFAULT 0,
      last_km REAL NOT NULL DEFAULT 0,
      brand TEXT,
      model TEXT,
      updated_at TEXT NOT NULL,
      synced INTEGER NOT NULL DEFAULT 0,
      deleted INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS idx_tx_ts ON tx(ts);
    CREATE INDEX IF NOT EXISTS idx_shifts_start ON shifts(start);
    CREATE INDEX IF NOT EXISTS idx_parts_vehicle ON parts(vehicle_id);
  `);
  await ensureColumn(db, "vehicles", "fuel_type", "fuel_type TEXT NOT NULL DEFAULT 'flex'");
  await ensureColumn(db, "vehicles", "installment_amount", "installment_amount REAL NOT NULL DEFAULT 0");
  await ensureColumn(db, "vehicles", "installment_total", "installment_total INTEGER NOT NULL DEFAULT 0");
  await ensureColumn(db, "vehicles", "installment_paid", "installment_paid INTEGER NOT NULL DEFAULT 0");
  await ensureColumn(db, "vehicles", "installment_day", "installment_day INTEGER NOT NULL DEFAULT 10");
  await ensureColumn(db, "vehicles", "installment_last_paid", "installment_last_paid TEXT");
  await ensureColumn(db, "vehicles", "synced", "synced INTEGER NOT NULL DEFAULT 0");
  await ensureColumn(db, "vehicles", "deleted", "deleted INTEGER NOT NULL DEFAULT 0");
  await ensureColumn(db, "tx", "synced", "synced INTEGER NOT NULL DEFAULT 0");
  await ensureColumn(db, "tx", "deleted", "deleted INTEGER NOT NULL DEFAULT 0");
  await ensureColumn(db, "shifts", "synced", "synced INTEGER NOT NULL DEFAULT 0");
  await ensureColumn(db, "shifts", "deleted", "deleted INTEGER NOT NULL DEFAULT 0");
  await ensureColumn(db, "parts", "brand", "brand TEXT");
  await ensureColumn(db, "parts", "model", "model TEXT");
  await ensureColumn(db, "parts", "synced", "synced INTEGER NOT NULL DEFAULT 0");
  await ensureColumn(db, "parts", "deleted", "deleted INTEGER NOT NULL DEFAULT 0");
  await ensureColumn(db, "meta", "updated_at", "updated_at TEXT");
  await ensureColumn(db, "meta", "synced", "synced INTEGER NOT NULL DEFAULT 1");

  // primeira abertura depois desta versão: o que já estava no aparelho
  // precisa subir para a nuvem uma vez
  const marks = SYNCED_META_KEYS.map(() => "?").join(",");
  await db.runAsync(
    `UPDATE meta SET synced = 0, updated_at = ? WHERE updated_at IS NULL AND key IN (${marks})`,
    new Date().toISOString(),
    ...SYNCED_META_KEYS
  );
  return db;
}

async function ensureColumn(
  db: SQLite.SQLiteDatabase,
  table: string,
  column: string,
  ddl: string
) {
  const cols = await db.getAllAsync<{ name: string }>(`PRAGMA table_info(${table})`);
  if (!cols.some((c) => c.name === column)) {
    await db.execAsync(`ALTER TABLE ${table} ADD COLUMN ${ddl}`);
  }
}

type Row = Record<string, any>;

// deixa qualquer timestamp num formato único (ISO com Z e milissegundos),
// senão "Z" e "+00:00" quebram a comparação de texto usada no upsert
const isoOf = (value: unknown) => {
  const d = new Date(String(value));
  return Number.isNaN(d.getTime()) ? String(value) : d.toISOString();
};

// moto em branco: o tutorial pergunta modelo, ano e km. nada de CG 160 de fábrica.
const starterVehicle = (): Vehicle => ({
  id: "v1",
  alias: "Minha moto",
  model: "",
  year: new Date().getFullYear(),
  km: 0,
  fuelType: "flex",
  gasPrice: 5.89,
  gasKm: 38,
  alcPrice: 4.09,
  alcKm: 26,
  oilLastKm: 0,
  oilInterval: 1000,
  installmentAmount: 0,
  installmentTotal: 0,
  installmentPaid: 0,
  installmentDay: 10,
  installmentLastPaid: null,
  // data bem antiga: se a conta já tiver uma moto na nuvem, ela vence na sincronização
  updatedAt: "1970-01-01T00:00:00.000Z",
});

export async function ensureVehicle(db: SQLite.SQLiteDatabase) {
  const row = await db.getFirstAsync<{ n: number }>(
    "SELECT COUNT(*) AS n FROM vehicles WHERE deleted = 0"
  );
  if (!row || row.n === 0) {
    const v = starterVehicle();
    await saveVehicle(db, v);
    // moto em branco não precisa subir: quando o dono editar, ela entra na fila
    await db.runAsync("UPDATE vehicles SET synced = 1 WHERE id = ?", v.id);
  }
}

/** Tira a moto em branco criada na abertura quando a nuvem trouxe a moto de verdade. */
export async function pruneStarterVehicle(db: SQLite.SQLiteDatabase) {
  const rows = await db.getAllAsync<Row>("SELECT id, updated_at FROM vehicles WHERE deleted = 0");
  if (rows.length < 2) return;
  for (const r of rows) {
    if (String(r.updated_at) !== "1970-01-01T00:00:00.000Z") continue;
    await db.runAsync("DELETE FROM vehicles WHERE id = ?", r.id);
  }
}

export async function seedDemo(db: SQLite.SQLiteDatabase) {
  const seeded = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM meta WHERE key = 'seeded'"
  );
  if (seeded) return;

  // deixa a moto e as peças num estado realista pra demonstração
  const v = await db.getFirstAsync<Row>("SELECT * FROM vehicles ORDER BY rowid ASC LIMIT 1");
  const demoVehicleId = String(v?.id ?? "v1");
  if (v) {
    await db.runAsync(
      "UPDATE vehicles SET km = 45300, oil_last_km = 44800, updated_at = ? WHERE id = ?",
      new Date().toISOString(),
      v.id
    );
  }

  const now = new Date();
  const iso = (daysAgo: number, h: number, m: number) => {
    const d = new Date(now);
    d.setDate(now.getDate() - daysAgo);
    d.setHours(h, m, 0, 0);
    return d.toISOString();
  };

  const platforms = ["iFood", "99Food", "Rappi", "Uber", "Keeta"];
  let n = 0;

  for (let d = 6; d >= 1; d--) {
    const km = 186 + ((d * 23) % 44);
    await saveShift(db, {
      id: "demo-shift-" + d,
      vehicleId: demoVehicleId,
      start: iso(d, 8, 40),
      end: iso(d, 18, 20),
      kmStart: 45000 + (6 - d) * 200,
      kmEnd: 45000 + (6 - d) * 200 + km,
      estimated: false,
      source: "manual",
      updatedAt: new Date().toISOString(),
    });

    const amounts = [86.4, 64.2, 51.7, 43.1, 38.6];
    const count = d % 2 === 0 ? 4 : 5;
    for (let i = 0; i < count; i++) {
      const amount = amounts[(i + d) % amounts.length] + (d % 3) * 4;
      await saveTx(db, {
        id: "demo-in-" + d + "-" + i,
        type: "in",
        amount: Math.round(amount * 100) / 100,
        tag: platforms[(i + d) % platforms.length],
        ts: iso(d, 9 + i * 2, 12 + i * 7),
        updatedAt: new Date().toISOString(),
      });
      n++;
    }

    await saveTx(db, {
      id: "demo-fuel-" + d,
      type: "out",
      amount: 44 + d * 2,
      tag: "Combustível",
      ts: iso(d, 12, 30),
      updatedAt: new Date().toISOString(),
    });
    await saveTx(db, {
      id: "demo-food-" + d,
      type: "out",
      amount: 14 + d,
      tag: "Alimentação",
      ts: iso(d, 13, 10),
      updatedAt: new Date().toISOString(),
    });
    n += 2;
  }

  // hoje: ganhos do dia, sem turno fechado (dá pra testar o "iniciar turno")
  await saveTx(db, {
    id: "demo-today-1",
    type: "in",
    amount: 72.5,
    tag: "iFood",
    ts: iso(0, 9, 25),
    updatedAt: new Date().toISOString(),
  });
  await saveTx(db, {
    id: "demo-today-2",
    type: "in",
    amount: 58.9,
    tag: "99Food",
    ts: iso(0, 11, 40),
    updatedAt: new Date().toISOString(),
  });
  await saveTx(db, {
    id: "demo-today-3",
    type: "out",
    amount: 50,
    tag: "Combustível",
    ts: iso(0, 8, 10),
    updatedAt: new Date().toISOString(),
  });

  await db.runAsync("INSERT OR REPLACE INTO meta (key, value) VALUES ('seeded', ?)", String(n + 3));
}

function readList<T>(meta: Record<string, string>, key: string): T[] {
  const raw = meta[key];
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

export async function loadState(
  db: SQLite.SQLiteDatabase,
  opts: { demo?: boolean } = {}
): Promise<AppState> {
  await ensureVehicle(db);
  if (opts.demo) await seedDemo(db);
  await ensureParts(db);

  const [vehicles, txs, shifts, partRows, metaRows] = await Promise.all([
    db.getAllAsync<Row>("SELECT * FROM vehicles WHERE deleted = 0 ORDER BY rowid ASC"),
    db.getAllAsync<Row>("SELECT * FROM tx WHERE deleted = 0 ORDER BY ts DESC"),
    db.getAllAsync<Row>("SELECT * FROM shifts WHERE deleted = 0 ORDER BY start DESC"),
    db.getAllAsync<Row>("SELECT * FROM parts WHERE deleted = 0 ORDER BY rowid ASC"),
    db.getAllAsync<Row>("SELECT key, value FROM meta"),
  ]);

  const meta: Record<string, string> = {};
  metaRows.forEach((r) => (meta[r.key] = r.value));

  let settings: Settings = { ...DEFAULT_SETTINGS };
  const hasData =
    txs.length > 0 || shifts.length > 0 || partRows.length > 0 || !!meta.seeded;
  if (meta.settings) {
    try {
      const parsed = JSON.parse(meta.settings) as Partial<Settings>;
      settings = { ...settings, ...parsed };
      // contas antigas (antes do tutorial existir) não podem cair no tutorial do nada
      if (typeof parsed.onboarded !== "boolean") {
        settings.onboarded = hasData;
      }
    } catch {
      // settings corrompidas: volta pro padrão
    }
  } else {
    // conta antiga sem settings salvas: se já tem dados, não passa pelo tutorial
    settings.onboarded = hasData;
  }

  let activeShift: ActiveShift | null = null;
  if (meta.active_shift) {
    try {
      activeShift = JSON.parse(meta.active_shift);
    } catch {
      activeShift = null;
    }
  }

  const bills = readList<Bill>(meta, "bills");
  const fuelLogs = readList<FuelLog>(meta, "fuel_logs");
  const trips = readList<Trip>(meta, "trips");
  const docs = readList<VehicleDoc>(meta, "docs");
  const timeTasks = readList<TimeTask>(meta, "time_tasks");
  const services = readList<ServiceLog>(meta, "services");

  const mappedVehicles = vehicles.map((r) => ({
    id: r.id,
    alias: r.alias,
    model: r.model,
    year: r.year,
    km: r.km,
    fuelType: r.fuel_type ?? "flex",
    gasPrice: r.gas_price,
    gasKm: r.gas_km,
    alcPrice: r.alc_price,
    alcKm: r.alc_km,
    oilLastKm: r.oil_last_km,
    oilInterval: r.oil_interval,
    installmentAmount: r.installment_amount ?? 0,
    installmentTotal: r.installment_total ?? 0,
    installmentPaid: r.installment_paid ?? 0,
    installmentDay: r.installment_day ?? 10,
    installmentLastPaid: r.installment_last_paid ?? null,
    updatedAt: r.updated_at,
  }));

  const activeVehicle =
    meta.active_vehicle && mappedVehicles.some((v) => v.id === meta.active_vehicle)
      ? meta.active_vehicle
      : mappedVehicles[0]?.id ?? "v1";

  return {
    vehicles: mappedVehicles,
    activeVehicle,
    tx: txs.map((r) => ({
      id: r.id,
      type: r.type,
      amount: r.amount,
      tag: r.tag,
      ts: r.ts,
      note: r.note,
      updatedAt: r.updated_at,
    })),
    shifts: shifts.map((r) => ({
      id: r.id,
      vehicleId: r.vehicle_id,
      start: r.start,
      end: r.end,
      kmStart: r.km_start,
      kmEnd: r.km_end,
      estimated: !!r.estimated,
      source: r.source ?? "manual",
      app: r.app,
      updatedAt: r.updated_at,
    })),
    parts: partRows.map((r) => ({
      id: r.id,
      vehicleId: r.vehicle_id,
      key: r.key,
      name: r.name,
      category: r.category,
      intervalKm: r.interval_km,
      lastKm: r.last_km,
      brand: r.brand ?? null,
      model: r.model ?? null,
      updatedAt: r.updated_at,
    })),
    bills,
    fuelLogs,
    trips,
    docs,
    timeTasks,
    services,
    activeShift,
    settings,
  };
}

export async function saveBills(db: SQLite.SQLiteDatabase, bills: Bill[]) {
  await setMeta(db, "bills", JSON.stringify(bills));
}

export async function saveFuelLogs(db: SQLite.SQLiteDatabase, logs: FuelLog[]) {
  await setMeta(db, "fuel_logs", JSON.stringify(logs));
}

export async function saveTrips(db: SQLite.SQLiteDatabase, trips: Trip[]) {
  await setMeta(db, "trips", JSON.stringify(trips));
}

export async function saveDocs(db: SQLite.SQLiteDatabase, docs: VehicleDoc[]) {
  await setMeta(db, "docs", JSON.stringify(docs));
}

export async function saveTimeTasks(db: SQLite.SQLiteDatabase, tasks: TimeTask[]) {
  await setMeta(db, "time_tasks", JSON.stringify(tasks));
}

export async function saveServices(db: SQLite.SQLiteDatabase, services: ServiceLog[]) {
  await setMeta(db, "services", JSON.stringify(services));
}

export async function saveTx(db: SQLite.SQLiteDatabase, tx: Tx) {
  await db.runAsync(
    `INSERT OR REPLACE INTO tx (id, type, amount, tag, ts, note, updated_at, synced)
     VALUES (?, ?, ?, ?, ?, ?, ?, 0)`,
    tx.id,
    tx.type,
    tx.amount,
    tx.tag,
    tx.ts,
    tx.note ?? null,
    tx.updatedAt ?? new Date().toISOString()
  );
}

export async function deleteTxRow(db: SQLite.SQLiteDatabase, id: string) {
  await db.runAsync(
    "UPDATE tx SET deleted = 1, synced = 0, updated_at = ? WHERE id = ?",
    new Date().toISOString(),
    id
  );
}

export async function saveShift(db: SQLite.SQLiteDatabase, s: Shift) {
  await db.runAsync(
    `INSERT OR REPLACE INTO shifts
     (id, vehicle_id, start, end, km_start, km_end, estimated, source, app, updated_at, synced)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
    s.id,
    s.vehicleId,
    s.start,
    s.end,
    s.kmStart,
    s.kmEnd,
    s.estimated ? 1 : 0,
    s.source ?? "manual",
    s.app ?? null,
    s.updatedAt ?? new Date().toISOString()
  );
}

export async function deleteShiftRow(db: SQLite.SQLiteDatabase, id: string) {
  await db.runAsync(
    "UPDATE shifts SET deleted = 1, synced = 0, updated_at = ? WHERE id = ?",
    new Date().toISOString(),
    id
  );
}

export async function saveVehicle(db: SQLite.SQLiteDatabase, v: Vehicle) {
  await db.runAsync(
    `INSERT OR REPLACE INTO vehicles
     (id, alias, model, year, km, fuel_type, gas_price, gas_km, alc_price, alc_km,
      oil_last_km, oil_interval, installment_amount, installment_total, installment_paid,
      installment_day, installment_last_paid, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    v.id,
    v.alias,
    v.model,
    v.year,
    v.km,
    v.fuelType ?? "flex",
    v.gasPrice,
    v.gasKm,
    v.alcPrice,
    v.alcKm,
    v.oilLastKm,
    v.oilInterval,
    v.installmentAmount ?? 0,
    v.installmentTotal ?? 0,
    v.installmentPaid ?? 0,
    v.installmentDay ?? 10,
    v.installmentLastPaid ?? null,
    v.updatedAt ?? new Date().toISOString()
  );
}

export async function deleteVehicleRow(db: SQLite.SQLiteDatabase, id: string) {
  await db.runAsync(
    "UPDATE vehicles SET deleted = 1, synced = 0, updated_at = ? WHERE id = ?",
    new Date().toISOString(),
    id
  );
}

export async function saveActiveShift(
  db: SQLite.SQLiteDatabase,
  active: ActiveShift | null
) {
  if (!active) {
    await db.runAsync("DELETE FROM meta WHERE key = 'active_shift'");
    return;
  }
  await db.runAsync(
    "INSERT OR REPLACE INTO meta (key, value) VALUES ('active_shift', ?)",
    JSON.stringify(active)
  );
}

export async function saveSettings(db: SQLite.SQLiteDatabase, settings: Settings) {
  await db.runAsync(
    "INSERT OR REPLACE INTO meta (key, value) VALUES ('settings', ?)",
    JSON.stringify(settings)
  );
}

export async function savePart(db: SQLite.SQLiteDatabase, p: Part) {
  await db.runAsync(
    `INSERT OR REPLACE INTO parts
     (id, vehicle_id, key, name, category, interval_km, last_km, brand, model, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    p.id,
    p.vehicleId,
    p.key,
    p.name,
    p.category,
    p.intervalKm,
    p.lastKm,
    p.brand ?? null,
    p.model ?? null,
    p.updatedAt ?? new Date().toISOString()
  );
}

export async function deletePartRow(db: SQLite.SQLiteDatabase, id: string) {
  await db.runAsync(
    "UPDATE parts SET deleted = 1, synced = 0, updated_at = ? WHERE id = ?",
    new Date().toISOString(),
    id
  );
}

export async function ensureParts(_db: SQLite.SQLiteDatabase) {
  // peças agora são escolhidas uma a uma pelo usuário (menu de peças comuns).
  // não cria nada automático.
}

export async function clearTxRows(db: SQLite.SQLiteDatabase, type?: "in" | "out") {
  const now = new Date().toISOString();
  if (type) {
    await db.runAsync(
      "UPDATE tx SET deleted = 1, synced = 0, updated_at = ? WHERE deleted = 0 AND type = ?",
      now,
      type
    );
    return;
  }
  await db.runAsync(
    "UPDATE tx SET deleted = 1, synced = 0, updated_at = ? WHERE deleted = 0",
    now
  );
}

export async function clearShiftRows(db: SQLite.SQLiteDatabase) {
  const now = new Date().toISOString();
  await db.runAsync(
    "UPDATE shifts SET deleted = 1, synced = 0, updated_at = ? WHERE deleted = 0",
    now
  );
}

export async function clearPartRows(db: SQLite.SQLiteDatabase, vehicleId: string) {
  const now = new Date().toISOString();
  await db.runAsync(
    "UPDATE parts SET deleted = 1, synced = 0, updated_at = ? WHERE deleted = 0 AND vehicle_id = ?",
    now,
    vehicleId
  );
}

export async function wipeData(db: SQLite.SQLiteDatabase) {
  await db.execAsync(`
    DELETE FROM tx;
    DELETE FROM shifts;
    DELETE FROM parts;
    DELETE FROM vehicles;
    DELETE FROM meta;
  `);
  await ensureVehicle(db);
  await saveSettings(db, DEFAULT_SETTINGS);
  // deixa as listas vazias marcadas como "sujas": assim a nuvem também é limpa
  await resetSyncedMeta(db);
}

/**
 * Restaura um backup por cima de tudo. Grava primeiro no banco local e deixa
 * tudo marcado como "não sincronizado" pra subir depois.
 */
export async function restoreState(db: SQLite.SQLiteDatabase, s: AppState) {
  await db.execAsync(`
    DELETE FROM tx;
    DELETE FROM shifts;
    DELETE FROM parts;
    DELETE FROM vehicles;
    DELETE FROM meta;
  `);

  for (const v of s.vehicles) await saveVehicle(db, v);
  for (const t of s.tx) await saveTx(db, t);
  for (const sh of s.shifts) await saveShift(db, sh);
  for (const p of s.parts) await savePart(db, p);

  await saveBills(db, s.bills);
  await saveFuelLogs(db, s.fuelLogs);
  await saveTrips(db, s.trips);
  await saveDocs(db, s.docs);
  await saveTimeTasks(db, s.timeTasks);
  await saveServices(db, s.services);
  await saveSettings(db, s.settings);
  await setMeta(db, "active_vehicle", s.activeVehicle);
  await saveActiveShift(db, s.activeShift);

  if (s.vehicles.length === 0) await ensureVehicle(db);
}

/**
 * Lê o que existe no banco antigo do "modo local" (antes da conta na nuvem).
 * Devolve null quando não há nada que valha a pena migrar.
 */
export async function readLocalSnapshot(): Promise<AppState | null> {
  const db = await getDb("local");
  const s = await loadState(db, { demo: false });
  const records =
    s.tx.length +
    s.shifts.length +
    s.bills.length +
    s.fuelLogs.length +
    s.trips.length +
    s.docs.length +
    s.services.length +
    s.timeTasks.length;
  return records > 0 ? s : null;
}

export async function getMeta(db: SQLite.SQLiteDatabase, key: string) {
  const row = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM meta WHERE key = ?",
    key
  );
  return row?.value ?? null;
}

export async function setMeta(db: SQLite.SQLiteDatabase, key: string, value: string) {
  // chaves que sobem pra nuvem guardam quando mudaram e ficam "sujas" até sincronizar
  if ((SYNCED_META_KEYS as readonly string[]).includes(key)) {
    await db.runAsync(
      `INSERT INTO meta (key, value, updated_at, synced) VALUES (?, ?, ?, 0)
       ON CONFLICT(key) DO UPDATE SET
         value = excluded.value, updated_at = excluded.updated_at, synced = 0`,
      key,
      value,
      new Date().toISOString()
    );
    return;
  }
  await db.runAsync("INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)", key, value);
}

/** Dados que antes ficavam só no aparelho e agora também vão pra nuvem. */
export const SYNCED_META_KEYS = [
  "settings",
  "bills",
  "fuel_logs",
  "trips",
  "docs",
  "time_tasks",
  "services",
  "active_vehicle",
] as const;

export type SyncedMetaKey = (typeof SYNCED_META_KEYS)[number];

export type MetaRow = { key: string; value: string | null; updated_at: string | null };

export async function dirtyMeta(db: SQLite.SQLiteDatabase) {
  const marks = SYNCED_META_KEYS.map(() => "?").join(",");
  return db.getAllAsync<MetaRow>(
    `SELECT key, value, updated_at FROM meta WHERE synced = 0 AND key IN (${marks})`,
    ...SYNCED_META_KEYS
  );
}

export async function markMetaSynced(db: SQLite.SQLiteDatabase, keys: string[]) {
  if (keys.length === 0) return;
  const marks = keys.map(() => "?").join(",");
  await db.runAsync(`UPDATE meta SET synced = 1 WHERE key IN (${marks})`, ...keys);
}

/** Aplica o que veio da nuvem só quando for mais novo que o local. */
export async function applyRemoteMeta(db: SQLite.SQLiteDatabase, rows: MetaRow[]) {
  for (const r of rows) {
    const updatedAt = isoOf(r.updated_at ?? new Date().toISOString());
    await db.runAsync(
      `INSERT INTO meta (key, value, updated_at, synced) VALUES (?, ?, ?, 1)
       ON CONFLICT(key) DO UPDATE SET
         value = excluded.value, updated_at = excluded.updated_at, synced = 1
       WHERE COALESCE(meta.updated_at, '') < excluded.updated_at`,
      r.key,
      r.value ?? null,
      updatedAt
    );
  }
}

/** Zera as chaves sincronizadas com valores vazios, sem apagar o registro. */
export async function resetSyncedMeta(db: SQLite.SQLiteDatabase) {
  await setMeta(db, "bills", "[]");
  await setMeta(db, "fuel_logs", "[]");
  await setMeta(db, "trips", "[]");
  await setMeta(db, "docs", "[]");
  await setMeta(db, "time_tasks", "[]");
  await setMeta(db, "services", "[]");
}

export type SyncTable = "vehicles" | "tx" | "shifts" | "parts";

export async function dirtyRows(db: SQLite.SQLiteDatabase, table: SyncTable) {
  return db.getAllAsync<Row>(`SELECT * FROM ${table} WHERE synced = 0`);
}

export async function markSynced(db: SQLite.SQLiteDatabase, table: SyncTable, ids: string[]) {
  if (ids.length === 0) return;
  const marks = ids.map(() => "?").join(",");
  await db.runAsync(`UPDATE ${table} SET synced = 1 WHERE id IN (${marks})`, ...ids);
}

export async function applyRemote(
  db: SQLite.SQLiteDatabase,
  table: SyncTable,
  rows: Row[]
) {
  for (const r of rows) {
    const updatedAt = isoOf(r.updated_at);
    if (table === "tx") {
      await db.runAsync(
        `INSERT INTO tx (id, type, amount, tag, ts, note, updated_at, synced, deleted)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)
         ON CONFLICT(id) DO UPDATE SET
           type = excluded.type, amount = excluded.amount, tag = excluded.tag,
           ts = excluded.ts, note = excluded.note, updated_at = excluded.updated_at,
           synced = 1, deleted = excluded.deleted
         WHERE excluded.updated_at > tx.updated_at`,
        r.id,
        r.type,
        r.amount,
        r.tag,
        r.ts,
        r.note ?? null,
        updatedAt,
        r.deleted ? 1 : 0
      );
    } else if (table === "shifts") {
      await db.runAsync(
        `INSERT INTO shifts
         (id, vehicle_id, start, end, km_start, km_end, estimated, source, app, updated_at, synced, deleted)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
         ON CONFLICT(id) DO UPDATE SET
           vehicle_id = excluded.vehicle_id, start = excluded.start, end = excluded.end,
           km_start = excluded.km_start, km_end = excluded.km_end, estimated = excluded.estimated,
           source = excluded.source, app = excluded.app, updated_at = excluded.updated_at,
           synced = 1, deleted = excluded.deleted
         WHERE excluded.updated_at > shifts.updated_at`,
        r.id,
        r.vehicle_id,
        r.start,
        r.end,
        r.km_start,
        r.km_end,
        r.estimated ? 1 : 0,
        r.source ?? "manual",
        r.app ?? null,
        updatedAt,
        r.deleted ? 1 : 0
      );
    } else if (table === "parts") {
      await db.runAsync(
        `INSERT INTO parts
         (id, vehicle_id, key, name, category, interval_km, last_km, brand, model, updated_at, synced, deleted)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
         ON CONFLICT(id) DO UPDATE SET
           vehicle_id = excluded.vehicle_id, key = excluded.key, name = excluded.name,
           category = excluded.category, interval_km = excluded.interval_km,
           last_km = excluded.last_km, brand = excluded.brand, model = excluded.model,
           updated_at = excluded.updated_at,
           synced = 1, deleted = excluded.deleted
         WHERE excluded.updated_at > parts.updated_at`,
        r.id,
        r.vehicle_id,
        r.key,
        r.name,
        r.category,
        r.interval_km,
        r.last_km,
        r.brand ?? null,
        r.model ?? null,
        updatedAt,
        r.deleted ? 1 : 0
      );
    } else {
      await db.runAsync(
        `INSERT INTO vehicles
         (id, alias, model, year, km, fuel_type, gas_price, gas_km, alc_price, alc_km,
          oil_last_km, oil_interval, installment_amount, installment_total, installment_paid,
          installment_day, installment_last_paid, updated_at, synced, deleted)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
         ON CONFLICT(id) DO UPDATE SET
           alias = excluded.alias, model = excluded.model, year = excluded.year, km = excluded.km,
           fuel_type = excluded.fuel_type,
           gas_price = excluded.gas_price, gas_km = excluded.gas_km,
           alc_price = excluded.alc_price, alc_km = excluded.alc_km,
           oil_last_km = excluded.oil_last_km, oil_interval = excluded.oil_interval,
           installment_amount = excluded.installment_amount,
           installment_total = excluded.installment_total,
           installment_paid = excluded.installment_paid,
           installment_day = excluded.installment_day,
           installment_last_paid = excluded.installment_last_paid,
           updated_at = excluded.updated_at, synced = 1, deleted = excluded.deleted
         WHERE excluded.updated_at > vehicles.updated_at`,
        r.id,
        r.alias,
        r.model,
        r.year,
        r.km,
        r.fuel_type ?? "flex",
        r.gas_price,
        r.gas_km,
        r.alc_price,
        r.alc_km,
        r.oil_last_km,
        r.oil_interval,
        r.installment_amount ?? 0,
        r.installment_total ?? 0,
        r.installment_paid ?? 0,
        r.installment_day ?? 10,
        r.installment_last_paid ?? null,
        updatedAt,
        r.deleted ? 1 : 0
      );
    }
  }
}

export async function demoKeyOfDay(db: SQLite.SQLiteDatabase) {
  return keyOf(new Date());
}
