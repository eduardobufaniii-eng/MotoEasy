import type { SQLiteDatabase } from "expo-sqlite";
import { supabase } from "./supabase";
import * as repo from "./db";
import type { SyncTable } from "./db";

type Row = Record<string, any>;

const REMOTE: Record<SyncTable, string> = {
  vehicles: "vehicles",
  tx: "transactions",
  shifts: "shifts",
  parts: "parts",
};

const TABLES: SyncTable[] = ["vehicles", "tx", "shifts", "parts"];
const PAGE = 500;
const pullKey = (t: SyncTable) => `sync.lastPull.${t}`;

type Cursor = { at: string; id: string };

const normIso = (value: unknown) => {
  const d = new Date(String(value));
  return Number.isNaN(d.getTime()) ? String(value) : d.toISOString();
};

function readCursor(raw: string | null): Cursor | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.at === "string") {
      return { at: normIso(parsed.at), id: String(parsed.id ?? "") };
    }
  } catch {
    // formato antigo: guardava só o timestamp
  }
  return { at: normIso(raw), id: "" };
}

// usa (updated_at, id) como chave: linhas com o mesmo timestamp não se perdem
const after = (row: Row, cursor: Cursor | null) => {
  if (!cursor) return true;
  const at = normIso(row.updated_at);
  if (at > cursor.at) return true;
  return at === cursor.at && String(row.id) > cursor.id;
};

async function pullTable(
  client: NonNullable<typeof supabase>,
  db: SQLiteDatabase,
  table: SyncTable,
  userId: string
) {
  let cursor = readCursor(await repo.getMeta(db, pullKey(table)));
  let pulled = 0;

  for (;;) {
    let query = client
      .from(REMOTE[table])
      .select("*")
      .eq("user_id", userId)
      .order("updated_at", { ascending: true })
      .order("id", { ascending: true })
      .limit(PAGE);
    if (cursor) query = query.gte("updated_at", cursor.at);

    const { data, error } = await query;
    if (error) throw error;

    const page = (data ?? []) as Row[];
    const rows = page.filter((r) => after(r, cursor));
    if (rows.length > 0) {
      await repo.applyRemote(db, table, rows);
      pulled += rows.length;
      const last = rows[rows.length - 1];
      cursor = { at: normIso(last.updated_at), id: String(last.id) };
      await repo.setMeta(db, pullKey(table), JSON.stringify(cursor));
    }

    // terminou a tabela, ou só veio a borda que já tínhamos
    if (page.length < PAGE || rows.length === 0) break;
  }

  return pulled;
}

export type SyncResult = {
  ok: boolean;
  pushed?: number;
  pulled?: number;
  at?: string;
  error?: string;
  /** alguma parte falhou (ex.: script novo do Supabase ainda não rodou) */
  warning?: string;
};

function payloadFor(table: SyncTable, r: Row, userId: string) {
  const base = {
    user_id: userId,
    id: String(r.id),
    deleted: !!r.deleted,
    updated_at: r.updated_at ?? new Date().toISOString(),
  };

  if (table === "tx") {
    return {
      ...base,
      type: r.type,
      amount: r.amount,
      tag: r.tag,
      ts: r.ts,
      note: r.note ?? null,
    };
  }

  if (table === "shifts") {
    return {
      ...base,
      vehicle_id: r.vehicle_id,
      start: r.start,
      end: r.end,
      km_start: r.km_start,
      km_end: r.km_end,
      estimated: !!r.estimated,
      source: r.source ?? "manual",
      app: r.app ?? null,
    };
  }

  if (table === "parts") {
    return {
      ...base,
      vehicle_id: r.vehicle_id,
      key: r.key,
      name: r.name,
      category: r.category,
      interval_km: r.interval_km,
      last_km: r.last_km,
      brand: r.brand ?? null,
      model: r.model ?? null,
    };
  }

  return {
    ...base,
    alias: r.alias,
    model: r.model,
    year: r.year,
    km: r.km,
    fuel_type: r.fuel_type ?? "flex",
    gas_price: r.gas_price,
    gas_km: r.gas_km,
    alc_price: r.alc_price,
    alc_km: r.alc_km,
    oil_last_km: r.oil_last_km,
    oil_interval: r.oil_interval,
    installment_amount: r.installment_amount ?? 0,
    installment_total: r.installment_total ?? 0,
    installment_paid: r.installment_paid ?? 0,
    installment_day: r.installment_day ?? 10,
    installment_last_paid: r.installment_last_paid ?? null,
  };
}

const message = (e: unknown) => {
  if (e && typeof e === "object" && "message" in e) return String((e as { message: unknown }).message);
  return String(e);
};

/** manda o que mudou e traz o que mudou em outro aparelho. */
export async function syncNow(db: SQLiteDatabase, userId: string): Promise<SyncResult> {
  const client = supabase;
  if (!client) return { ok: false, error: "Nuvem não configurada." };
  if (!userId || userId === "local") return { ok: false, error: "Modo local." };

  let pushed = 0;
  let pulled = 0;
  let failures = 0;
  let lastError = "";

  // uma parte com problema (ex.: tabela nova ainda não criada) não pode
  // impedir o resto de sincronizar
  const attempt = async (fn: () => Promise<void>) => {
    try {
      await fn();
    } catch (e) {
      failures++;
      lastError = message(e);
    }
  };

  for (const table of TABLES) {
    await attempt(async () => {
      const dirty = await repo.dirtyRows(db, table);
      if (dirty.length > 0) {
        const payload = dirty.map((r) => payloadFor(table, r, userId));
        const { error } = await client
          .from(REMOTE[table])
          .upsert(payload, { onConflict: "user_id,id" });
        if (error) throw error;
        await repo.markSynced(db, table, dirty.map((r) => String(r.id)));
        pushed += dirty.length;
      }

      pulled += await pullTable(client, db, table, userId);
      if (table === "vehicles") await repo.pruneStarterVehicle(db);
    });
  }

  // contas fixas, abastecimentos, viagens, documentos, serviços e ajustes
  await attempt(async () => {
    const dirty = await repo.dirtyMeta(db);
    if (dirty.length > 0) {
      const payload = dirty.map((r) => ({
        user_id: userId,
        key: r.key,
        value: r.value ?? "",
        updated_at: normIso(r.updated_at ?? new Date().toISOString()),
      }));
      const { error } = await client
        .from("user_data")
        .upsert(payload, { onConflict: "user_id,key" });
      if (error) throw error;
      await repo.markMetaSynced(db, dirty.map((r) => r.key));
      pushed += dirty.length;
    }

    const { data, error } = await client
      .from("user_data")
      .select("key,value,updated_at")
      .eq("user_id", userId);
    if (error) throw error;
    const rows = (data ?? []) as repo.MetaRow[];
    if (rows.length > 0) {
      await repo.applyRemoteMeta(db, rows);
      pulled += rows.length;
    }
  });

  // só é erro de verdade quando nada funcionou (ex.: sem internet).
  // uma tabela nova que ainda não existe vira aviso, não derruba o resto.
  if (failures >= TABLES.length + 1) {
    return { ok: false, error: lastError || "Não consegui sincronizar." };
  }

  const at = new Date().toISOString();
  await repo.setMeta(db, "sync.lastAt", at);
  return {
    ok: true,
    pushed,
    pulled,
    at,
    warning: failures > 0 ? lastError : undefined,
  };
}

/** apaga tudo na nuvem (usado no "apagar tudo"). */
export async function clearRemote(userId: string) {
  if (!supabase || !userId || userId === "local") return;
  for (const table of TABLES) {
    const { error } = await supabase.from(REMOTE[table]).delete().eq("user_id", userId);
    if (error) console.warn("clearRemote", table, error.message);
  }
  const { error } = await supabase.from("user_data").delete().eq("user_id", userId);
  if (error) console.warn("clearRemote", "user_data", error.message);
}
