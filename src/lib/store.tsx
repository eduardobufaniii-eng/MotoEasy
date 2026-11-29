import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { ActivityIndicator, AppState as RNAppState, Pressable, Text, View } from "react-native";
import type { SQLiteDatabase } from "expo-sqlite";
import * as repo from "./db";
import { avgSpeed, closeHourOn } from "./stats";
import { keyOf, uid } from "./format";
import type {
  AppState,
  Bill,
  DocFields,
  FuelLog,
  Part,
  ProfileMode,
  ServiceLog,
  Settings,
  Shift,
  ShiftSource,
  TimeTask,
  Trip,
  Tx,
  TxType,
  Vehicle,
  VehicleDoc,
} from "./types";
import { makePart, PART_CATALOG, type PartDef } from "./parts";
import { todayIso } from "./dates";
import { syncReminders } from "./reminders";
import { clearRemote, syncNow as runSync } from "./sync";
import { useTheme } from "./theme";
import { AUTO_CONFIRM_MS, clearPendingTrips, readPendingTrips, removePendingTrips } from "./tripWatch";
import { buildBackup, parseBackup } from "./backup";

type NewTx = { type: TxType; amount: number; tag: string; note?: string; silent?: boolean };

/** Acha o gasto criado por um abastecimento antigo, sem vínculo salvo. */
const fuelTxOf = (tx: Tx[], log: FuelLog) =>
  tx.find(
    (t) =>
      t.tag === "Combustível" &&
      Math.abs(t.amount - log.amount) < 0.01 &&
      Math.abs(new Date(t.ts).getTime() - new Date(log.ts).getTime()) < 2 * 60 * 1000
  );

type NewVehicle = {
  alias: string;
  model: string;
  year: number;
  km: number;
  fuelType: Vehicle["fuelType"];
};

type Ctx = {
  state: AppState;
  vehicle: Vehicle;
  vehicles: Vehicle[];
  syncState: "idle" | "syncing" | "error" | "off";
  lastSync: string | null;
  syncWarning: string | null;
  /** false enquanto a primeira sincronização não terminou */
  booted: boolean;
  syncNow: () => Promise<void>;
  addTx: (input: NewTx) => { autoStarted: boolean; txId: string | null };
  removeTx: (id: string) => void;
  updateTx: (id: string, patch: Partial<Tx>) => void;
  beginShift: (source?: ShiftSource, app?: string) => boolean;
  stopShift: (kmEnd?: number) => Promise<Shift | null>;
  updateShift: (id: string, patch: Partial<Shift>) => void;
  removeShift: (id: string) => void;
  replacePart: (id: string) => void;
  addPart: (def: PartDef, extra?: { brand?: string; model?: string; lastKm?: number; intervalKm?: number }) => void;
  updatePart: (id: string, patch: Partial<Part>) => void;
  removePart: (id: string) => void;
  updateSettings: (patch: Partial<Settings>) => void;
  updateVehicle: (patch: Partial<Vehicle>) => void;
  setActiveVehicle: (id: string) => void;
  addVehicle: (input: NewVehicle) => string | null;
  removeVehicle: (id: string) => boolean;
  setMode: (mode: ProfileMode) => void;
  resetInstallment: () => void;
  addBill: (input: { name: string; amount: number; dueDay: number }) => void;
  updateBill: (id: string, patch: Partial<Bill>) => void;
  removeBill: (id: string) => void;
  payBill: (id: string) => void;
  unpayBill: (id: string) => void;
  addDoc: (input: {
    vehicleId: string;
    kind: VehicleDoc["kind"];
    name: string;
    dueDate: string;
    amount?: number;
    note?: string;
    fields?: DocFields | null;
  }) => void;
  updateDoc: (id: string, patch: Partial<VehicleDoc>) => void;
  removeDoc: (id: string) => void;
  addTimeTask: (input: {
    vehicleId: string;
    key?: string | null;
    name: string;
    intervalMonths: number;
    lastDate: string;
  }) => void;
  updateTimeTask: (id: string, patch: Partial<TimeTask>) => void;
  removeTimeTask: (id: string) => void;
  addService: (input: {
    vehicleId: string;
    date: string;
    service: string;
    shop?: string;
    km: number;
    amount: number;
    note?: string;
  }) => void;
  updateService: (id: string, patch: Partial<ServiceLog>) => void;
  removeService: (id: string) => void;
  addFuelLog: (input: {
    amount: number;
    liters: number;
    odometer: number;
    full: boolean;
    fuel: "gas" | "alc";
    note?: string;
    txId?: string | null;
  }) => FuelLog;
  removeFuelLog: (id: string) => void;
  updateFuelLog: (id: string, patch: Partial<FuelLog>) => void;
  addTrip: (trip: Trip) => void;
  confirmTrip: (id: string, status: "bike" | "other") => void;
  updateTrip: (id: string, patch: Partial<Trip>) => void;
  removeTrip: (id: string) => void;
  syncTrips: () => Promise<void>;
  clearTx: (type?: "in" | "out") => Promise<void>;
  clearShifts: () => Promise<void>;
  clearParts: () => Promise<void>;
  wipe: () => Promise<void>;
  exportBackup: () => string | null;
  importBackup: (text: string) => Promise<{ ok: boolean; error?: string }>;
  importLocal: () => Promise<{ ok: boolean; error?: string }>;
};

const StoreCtx = createContext<Ctx | null>(null);

const nowIso = () => new Date().toISOString();

/** Meio-dia local da data: o lançamento não muda de dia por causa de fuso. */
const tsOfDate = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return nowIso();
  return new Date(y, m - 1, d, 12, 0, 0, 0).toISOString();
};

const monthKeyOf = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

export function StoreProvider({ userId, children }: { userId: string; children: React.ReactNode }) {
  const { c } = useTheme();
  const [state, setState] = useState<AppState | null>(null);
  const [syncState, setSyncState] = useState<"idle" | "syncing" | "error" | "off">(
    userId === "local" ? "off" : "idle"
  );
  const [lastSync, setLastSync] = useState<string | null>(null);
  const [syncWarning, setSyncWarning] = useState<string | null>(null);
  const [booted, setBooted] = useState(userId === "local");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const ref = useRef<AppState | null>(null);
  const dbRef = useRef<SQLiteDatabase | null>(null);
  const syncingRef = useRef(false);
  const syncedOnceRef = useRef(false);

  const commit = useCallback((next: AppState) => {
    ref.current = next;
    setState(next);
  }, []);

  /**
   * Puxa do AsyncStorage as viagens que o GPS detectou em segundo plano.
   * Viagens com mais de 24h sem resposta entram como moto pra não perder o km.
   */
  const drainTrips = useCallback(async (base?: AppState) => {
    const s = base ?? ref.current;
    const db = dbRef.current;
    if (!s || !db) return;

    const pending = await readPendingTrips();
    const known = new Set(s.trips.map((t) => t.id));
    const fresh = pending.filter((t) => !known.has(t.id));
    // tira da fila mesmo as repetidas: o banco local já é a fonte da verdade
    if (pending.length > 0) await removePendingTrips(pending.map((t) => t.id));

    let vehicles = s.vehicles;
    const trips = [...s.trips];
    let changed = false;

    // viagens que ficaram 24h sem resposta entram como moto pra não perder o km
    const now = Date.now();
    for (let i = 0; i < trips.length; i++) {
      const t = trips[i];
      if (t.status !== "pending") continue;
      if (now - new Date(t.start).getTime() <= AUTO_CONFIRM_MS) continue;
      trips[i] = { ...t, status: "bike", updatedAt: nowIso() };
      vehicles = vehicles.map((v) =>
        v.id === s.activeVehicle
          ? { ...v, km: Math.round(v.km + t.km), updatedAt: nowIso() }
          : v
      );
      changed = true;
    }

    for (const raw of fresh) {
      const stale = now - new Date(raw.start).getTime() > AUTO_CONFIRM_MS;
      const status: Trip["status"] = stale ? "bike" : raw.status;
      const trip: Trip = { ...raw, status, updatedAt: nowIso() };
      if (status === "bike") {
        vehicles = vehicles.map((v) =>
          v.id === s.activeVehicle
            ? { ...v, km: Math.round(v.km + trip.km), updatedAt: nowIso() }
            : v
        );
      }
      trips.push(trip);
      changed = true;
    }

    if (!changed) return;

    trips.sort((a, b) => new Date(b.start).getTime() - new Date(a.start).getTime());
    commit({ ...s, trips, vehicles });
    await repo.saveTrips(db, trips);
    const touched = vehicles.find((v) => v.id === s.activeVehicle);
    if (touched) await repo.saveVehicle(db, touched);
  }, [commit]);

  const doSync = useCallback(async () => {
    const db = dbRef.current;
    if (!db || userId === "local" || syncingRef.current) return;
    syncingRef.current = true;
    setSyncState("syncing");
    const res = await runSync(db, userId);
    syncingRef.current = false;
    if (!res.ok) {
      setBooted(true);
      setSyncState("error");
      setSyncWarning(null);
      return;
    }
    setSyncState("idle");
    setSyncWarning(res.warning ?? null);
    setLastSync(res.at ?? new Date().toISOString());
    if ((res.pushed ?? 0) + (res.pulled ?? 0) > 0) {
      const fresh = await repo.loadState(db, { demo: false });
      commit(fresh);
    }
    // só libera o app depois que o estado já reflete o que veio da nuvem
    setBooted(true);
  }, [userId, commit]);

  useEffect(() => {
    let alive = true;
    let settled = false;

    // rede de segurança: se o banco travar, mostra erro com "tentar de novo"
    // em vez de deixar a tela preta com spinner pra sempre
    const slow = setTimeout(() => {
      if (!alive || settled) return;
      setLoadError("Está demorando para abrir seus dados. Toque em “Tentar de novo”.");
    }, 15_000);

    (async () => {
      try {
        const handle = await repo.getDb(userId);
        // conta nova começa vazia: o tutorial ensina a cadastrar a moto
        let loaded = await repo.loadState(handle, { demo: false });
        loaded = await healStale(handle, loaded);
        loaded = await migrateOilToPart(handle, loaded);
        if (!alive) return;
        settled = true;
        clearTimeout(slow);
        dbRef.current = handle;
        setLoadError(null);
        commit(loaded);
        void drainTrips(loaded);
      } catch (e) {
        if (!alive) return;
        settled = true;
        clearTimeout(slow);
        setLoadError(e instanceof Error ? e.message : String(e));
      }
    })();
    return () => {
      alive = false;
      clearTimeout(slow);
    };
  }, [userId, commit, attempt, drainTrips]);

  // ao voltar pro app, importa as viagens que o GPS fechou em segundo plano
  useEffect(() => {
    const sub = RNAppState.addEventListener("change", (next) => {
      if (next === "active") void drainTrips();
    });
    return () => sub.remove();
  }, [drainTrips]);

  const finishShift = useCallback(
    async (end: Date, kmEndInput?: number) => {
      const s = ref.current;
      const handle = dbRef.current;
      const active = s?.activeShift;
      if (!s || !handle || !active) return null;

      const start = new Date(active.start);
      // turno esquecido aberto por dias não pode virar 40h de trabalho
      const maxEnd = start.getTime() + 16 * 3_600_000;
      const safeEnd = end.getTime() > maxEnd ? new Date(maxEnd) : end;
      const hours = Math.max(0, (safeEnd.getTime() - start.getTime()) / 3_600_000);
      const extraKm =
        hours >= 0.05 ? Math.max(1, Math.round(hours * avgSpeed(s.shifts))) : 0;
      const kmEnd = kmEndInput ?? active.kmStart + extraKm;

      const shift: Shift = {
        id: uid(),
        vehicleId: active.vehicleId,
        start: active.start,
        end: safeEnd.toISOString(),
        kmStart: active.kmStart,
        kmEnd,
        estimated: kmEndInput === undefined,
        source: active.source,
        app: active.app ?? null,
        updatedAt: nowIso(),
      };

      const vehicles = s.vehicles.map((v) =>
        v.id === shift.vehicleId
          ? { ...v, km: Math.max(v.km, kmEnd), updatedAt: nowIso() }
          : v
      );
      const touched = vehicles.find((v) => v.id === shift.vehicleId);

      commit({ ...s, shifts: [shift, ...s.shifts], vehicles, activeShift: null });

      await repo.saveShift(handle, shift);
      await repo.saveActiveShift(handle, null);
      if (touched) await repo.saveVehicle(handle, touched);
      return shift;
    },
    [commit]
  );

  const autoClose = useCallback(async () => {
    const s = ref.current;
    if (!s?.activeShift || !s.settings.autoClose) return;
    const start = new Date(s.activeShift.start);
    if (keyOf(start) !== keyOf(new Date())) return;
    const limit = closeHourOn(new Date(), s.settings.closeHour);
    if (Date.now() < limit.getTime() || limit <= start) return;
    // começou faltando menos de 10 min pra fechar: não vale registrar turno
    if (limit.getTime() - start.getTime() < 10 * 60_000) {
      const db = dbRef.current;
      commit({ ...s, activeShift: null });
      if (db) void repo.saveActiveShift(db, null);
      return;
    }
    await finishShift(limit);
  }, [finishShift, commit]);

  useEffect(() => {
    if (!state || userId === "local" || syncedOnceRef.current) return;
    syncedOnceRef.current = true;
    void doSync();
  }, [state, userId, doSync]);

  useEffect(() => {
    if (!state || userId === "local") return;
    const id = setTimeout(() => {
      void doSync();
    }, 5000);
    return () => clearTimeout(id);
  }, [state, userId, doSync]);

  useEffect(() => {
    if (!state) return;
    const id = setInterval(() => {
      void autoClose();
    }, 20_000);
    void autoClose();
    return () => clearInterval(id);
  }, [state, autoClose]);

  useEffect(() => {
    if (!state) return;
    const v = state.vehicles.find((x) => x.id === state.activeVehicle) ?? state.vehicles[0];
    if (!v) return;
    const id = setTimeout(() => {
      void syncReminders(state, v);
    }, 2500);
    return () => clearTimeout(id);
  }, [state]);

  const value = useMemo<Ctx | null>(() => {
    if (!state) return null;
    const handle = () => dbRef.current;

    const vehicle =
      state.vehicles.find((v) => v.id === state.activeVehicle) ?? state.vehicles[0];

    return {
      state,
      vehicle,
      vehicles: state.vehicles,
      syncState,
      lastSync,
      syncWarning,
      booted,
      syncNow: doSync,
      addTx: (input) => {
        const s = ref.current;
        const db = handle();
        if (!s || !db) return { autoStarted: false, txId: null };
        const tx: Tx = {
          id: uid(),
          type: input.type,
          amount: Math.round(input.amount * 100) / 100,
          tag: input.tag,
          ts: nowIso(),
          note: input.note?.trim() || null,
          updatedAt: nowIso(),
        };

        let next: AppState = { ...s, tx: [tx, ...s.tx] };
        let autoStarted = false;

        if (
          tx.type === "in" &&
          !input.silent &&
          s.settings.autoShift &&
          !s.activeShift &&
          s.settings.mode !== "pessoal"
        ) {
          const v = s.vehicles.find((x) => x.id === s.activeVehicle) ?? s.vehicles[0];
          next = {
            ...next,
            activeShift: {
              start: tx.ts,
              kmStart: v?.km ?? 0,
              vehicleId: v?.id ?? "",
              source: "income",
              app: null,
            },
          };
          autoStarted = true;
        }

        commit(next);
        void repo.saveTx(db, tx);
        if (next.activeShift) void repo.saveActiveShift(db, next.activeShift);
        return { autoStarted, txId: tx.id };
      },

      removeTx: (id) => {
        const s = ref.current;
        const db = handle();
        if (!s || !db) return;
        commit({ ...s, tx: s.tx.filter((t) => t.id !== id) });
        void repo.deleteTxRow(db, id);
      },

      updateTx: (id, patch) => {
        const s = ref.current;
        const db = handle();
        if (!s || !db) return;
        const tx = s.tx.map((t) => (t.id === id ? { ...t, ...patch, updatedAt: nowIso() } : t));
        commit({ ...s, tx });
        const touched = tx.find((t) => t.id === id);
        if (touched) void repo.saveTx(db, touched);
      },

      beginShift: (source: ShiftSource = "manual", app?: string) => {
        const s = ref.current;
        const db = handle();
        if (!s || !db || s.activeShift) return false;
        const v = s.vehicles.find((x) => x.id === s.activeVehicle) ?? s.vehicles[0];
        const active = {
          start: nowIso(),
          kmStart: v?.km ?? 0,
          vehicleId: v?.id ?? "",
          source,
          app: app ?? null,
        };
        commit({ ...s, activeShift: active });
        void repo.saveActiveShift(db, active);
        return true;
      },

      stopShift: async (kmEnd) => {
        const s = ref.current;
        if (!s?.activeShift) return null;
        const elapsed = Date.now() - new Date(s.activeShift.start).getTime();
        if (elapsed < 60_000 && kmEnd === undefined) {
          const db = handle();
          commit({ ...s, activeShift: null });
          if (db) void repo.saveActiveShift(db, null);
          return null;
        }
        return finishShift(new Date(), kmEnd);
      },

      updateShift: (id, patch) => {
        const s = ref.current;
        const db = handle();
        if (!s || !db) return;
        const shifts = s.shifts.map((sh) =>
          sh.id === id ? { ...sh, ...patch, updatedAt: nowIso() } : sh
        );
        commit({ ...s, shifts });
        const touched = shifts.find((sh) => sh.id === id);
        if (touched) void repo.saveShift(db, touched);
      },

      removeShift: (id) => {
        const s = ref.current;
        const db = handle();
        if (!s || !db) return;
        commit({ ...s, shifts: s.shifts.filter((sh) => sh.id !== id) });
        void repo.deleteShiftRow(db, id);
      },

      replacePart: (id) => {
        const s = ref.current;
        const db = handle();
        if (!s || !db) return;
        const v = s.vehicles.find((x) => x.id === s.activeVehicle) ?? s.vehicles[0];
        const parts = s.parts.map((p) =>
          p.id === id ? { ...p, lastKm: v?.km ?? 0, updatedAt: nowIso() } : p
        );
        const touched = parts.find((p) => p.id === id);
        // Trocar o óleo pelo km também reinicia a manutenção por tempo.
        let timeTasks = s.timeTasks;
        if (
          touched?.key === "oleo" &&
          s.timeTasks.some((t) => t.vehicleId === touched.vehicleId && t.key === "oleo")
        ) {
          timeTasks = s.timeTasks.map((t) =>
            t.vehicleId === touched.vehicleId && t.key === "oleo"
              ? { ...t, lastDate: todayIso(), updatedAt: nowIso() }
              : t
          );
          void repo.saveTimeTasks(db, timeTasks);
        }
        commit({ ...s, parts, timeTasks });
        if (touched) void repo.savePart(db, touched);
      },

      addPart: (def, extra) => {
        const s = ref.current;
        const db = handle();
        if (!s || !db) return;
        const v = s.vehicles.find((x) => x.id === s.activeVehicle) ?? s.vehicles[0];
        if (!v) return;
        const part = { ...makePart(def, v.id, v.km, false, extra), id: uid() };
        commit({ ...s, parts: [...s.parts, part] });
        void repo.savePart(db, part);
      },

      updatePart: (id, patch) => {
        const s = ref.current;
        const db = handle();
        if (!s || !db) return;
        const parts = s.parts.map((p) =>
          p.id === id ? { ...p, ...patch, updatedAt: nowIso() } : p
        );
        commit({ ...s, parts });
        const touched = parts.find((p) => p.id === id);
        if (touched) void repo.savePart(db, touched);
      },

      removePart: (id) => {
        const s = ref.current;
        const db = handle();
        if (!s || !db) return;
        commit({ ...s, parts: s.parts.filter((p) => p.id !== id) });
        void repo.deletePartRow(db, id);
      },

      updateSettings: (patch) => {
        const s = ref.current;
        const db = handle();
        if (!s || !db) return;
        const settings = { ...s.settings, ...patch };
        commit({ ...s, settings });
        void repo.saveSettings(db, settings);
      },

      updateVehicle: (patch) => {
        const s = ref.current;
        const db = handle();
        if (!s || !db) return;
        const vehicles = s.vehicles.map((v) =>
          v.id === s.activeVehicle ? { ...v, ...patch, updatedAt: nowIso() } : v
        );
        commit({ ...s, vehicles });
        const touched = vehicles.find((v) => v.id === s.activeVehicle);
        if (touched) void repo.saveVehicle(db, touched);
      },

      setActiveVehicle: (id) => {
        const s = ref.current;
        const db = handle();
        if (!s || !db || !s.vehicles.some((v) => v.id === id)) return;
        commit({ ...s, activeVehicle: id });
        void repo.setMeta(db, "active_vehicle", id);
      },

      addVehicle: (input) => {
        const s = ref.current;
        const db = handle();
        if (!s || !db) return null;
        const id = uid();
        const v: Vehicle = {
          id,
          alias: input.alias.trim() || "Principal",
          model: input.model.trim() || "Moto",
          year: Math.round(input.year) || new Date().getFullYear(),
          km: Math.max(0, Math.round(input.km)),
          fuelType: input.fuelType,
          gasPrice: 5.89,
          gasKm: 38,
          alcPrice: 4.09,
          alcKm: 26,
          oilLastKm: 0,
          oilInterval: 0,
          installmentAmount: 0,
          installmentTotal: 0,
          installmentPaid: 0,
          installmentDay: 10,
          installmentLastPaid: null,
          updatedAt: nowIso(),
        };
        commit({
          ...s,
          vehicles: [...s.vehicles, v],
          activeVehicle: id,
        });
        void repo.saveVehicle(db, v);
        void repo.setMeta(db, "active_vehicle", id);
        return id;
      },

      removeVehicle: (id) => {
        const s = ref.current;
        const db = handle();
        if (!s || !db) return false;
        // a última moto não pode sair: o app precisa de uma ativa
        if (s.vehicles.length <= 1) return false;
        const gone = s.vehicles.find((v) => v.id === id);
        if (!gone) return false;
        const vehicles = s.vehicles.filter((v) => v.id !== id);
        const activeVehicle = s.activeVehicle === id ? vehicles[0].id : s.activeVehicle;
        const parts = s.parts.filter((p) => p.vehicleId !== id);
        const removedParts = s.parts.filter((p) => p.vehicleId === id);
        const activeShift =
          s.activeShift?.vehicleId === id ? null : s.activeShift;
        commit({ ...s, vehicles, parts, activeVehicle, activeShift });
        void repo.deleteVehicleRow(db, id);
        removedParts.forEach((p) => void repo.deletePartRow(db, p.id));
        void repo.setMeta(db, "active_vehicle", activeVehicle);
        if (s.activeShift?.vehicleId === id) void repo.saveActiveShift(db, null);
        return true;
      },

      setMode: (mode) => {
        const s = ref.current;
        const db = handle();
        if (!s || !db) return;
        // No modo pessoal não existe turno: desliga o início automático para
        // uma entrada não abrir um turno escondido.
        const settings =
          mode === "pessoal"
            ? { ...s.settings, mode, autoShift: false }
            : { ...s.settings, mode };
        commit({ ...s, settings });
        void repo.saveSettings(db, settings);
      },

      resetInstallment: () => {
        const s = ref.current;
        const db = handle();
        if (!s || !db) return;
        const vehicles = s.vehicles.map((v) =>
          v.id === s.activeVehicle
            ? {
                ...v,
                installmentAmount: 0,
                installmentTotal: 0,
                installmentPaid: 0,
                installmentLastPaid: null,
                updatedAt: nowIso(),
              }
            : v
        );
        commit({ ...s, vehicles });
        const touched = vehicles.find((v) => v.id === s.activeVehicle);
        if (touched) void repo.saveVehicle(db, touched);
      },

      addBill: (input) => {
        const s = ref.current;
        const db = handle();
        if (!s || !db) return;
        const bill: Bill = {
          id: uid(),
          name: input.name.trim() || "Conta",
          amount: Math.round(Math.max(0, input.amount) * 100) / 100,
          dueDay: Math.min(28, Math.max(1, Math.round(input.dueDay || 10))),
          paidMonth: null,
          txId: null,
          updatedAt: nowIso(),
        };
        const bills = [...s.bills, bill];
        commit({ ...s, bills });
        void repo.saveBills(db, bills);
      },

      updateBill: (id, patch) => {
        const s = ref.current;
        const db = handle();
        if (!s || !db) return;
        const bill = s.bills.find((b) => b.id === id);
        if (!bill) return;
        const bills = s.bills.map((b) =>
          b.id === id ? { ...b, ...patch, updatedAt: nowIso() } : b
        );
        // Conta já paga: o lançamento que ela gerou acompanha nome e valor.
        let tx = s.tx;
        const linked = bill.txId ? s.tx.find((t) => t.id === bill.txId) : undefined;
        if (linked) {
          const next: Tx = {
            ...linked,
            amount: patch.amount ?? linked.amount,
            note: patch.name ?? linked.note,
            updatedAt: nowIso(),
          };
          tx = s.tx.map((t) => (t.id === linked.id ? next : t));
          void repo.saveTx(db, next);
        }
        commit({ ...s, bills, tx });
        void repo.saveBills(db, bills);
      },

      removeBill: (id) => {
        const s = ref.current;
        const db = handle();
        if (!s || !db) return;
        const bill = s.bills.find((b) => b.id === id);
        const bills = s.bills.filter((b) => b.id !== id);
        // Se a conta já foi paga, o gasto que ela criou sai junto.
        const linked = bill?.txId ? s.tx.find((t) => t.id === bill.txId) : undefined;
        commit({
          ...s,
          bills,
          tx: linked ? s.tx.filter((t) => t.id !== linked.id) : s.tx,
        });
        if (linked) void repo.deleteTxRow(db, linked.id);
        void repo.saveBills(db, bills);
      },

      payBill: (id) => {
        const s = ref.current;
        const db = handle();
        if (!s || !db) return;
        const bill = s.bills.find((b) => b.id === id);
        if (!bill) return;
        const month = monthKeyOf();
        if (bill.paidMonth === month) return;
        const tx: Tx = {
          id: uid(),
          type: "out",
          amount: bill.amount,
          tag: "Contas",
          ts: nowIso(),
          note: bill.name,
          updatedAt: nowIso(),
        };
        const bills = s.bills.map((b) =>
          b.id === id ? { ...b, paidMonth: month, txId: tx.id, updatedAt: nowIso() } : b
        );
        commit({ ...s, tx: [tx, ...s.tx], bills });
        void repo.saveTx(db, tx);
        void repo.saveBills(db, bills);
      },

      unpayBill: (id) => {
        const s = ref.current;
        const db = handle();
        if (!s || !db) return;
        const bill = s.bills.find((b) => b.id === id);
        if (!bill) return;
        const bills = s.bills.map((b) =>
          b.id === id ? { ...b, paidMonth: null, txId: null, updatedAt: nowIso() } : b
        );
        commit({
          ...s,
          bills,
          tx: bill.txId ? s.tx.filter((t) => t.id !== bill.txId) : s.tx,
        });
        if (bill.txId) void repo.deleteTxRow(db, bill.txId);
        void repo.saveBills(db, bills);
      },

      addDoc: (input) => {
        const s = ref.current;
        const db = handle();
        if (!s || !db) return;
        const doc: VehicleDoc = {
          id: uid(),
          vehicleId: input.vehicleId,
          kind: input.kind,
          name: input.name.trim() || "Documento",
          dueDate: input.dueDate,
          amount:
            input.amount && input.amount > 0
              ? Math.round(Math.max(0, input.amount) * 100) / 100
              : undefined,
          note: input.note?.trim() || null,
          fields: input.fields ?? null,
          updatedAt: nowIso(),
        };
        const docs = [...s.docs, doc];
        commit({ ...s, docs });
        void repo.saveDocs(db, docs);
      },

      updateDoc: (id, patch) => {
        const s = ref.current;
        const db = handle();
        if (!s || !db) return;
        const docs = s.docs.map((d) =>
          d.id === id
            ? {
                ...d,
                ...patch,
                name: patch.name !== undefined ? patch.name.trim() || d.name : d.name,
                amount:
                  patch.amount !== undefined
                    ? patch.amount > 0
                      ? Math.round(Math.max(0, patch.amount) * 100) / 100
                      : undefined
                    : d.amount,
                note: patch.note !== undefined ? patch.note?.trim() || null : d.note,
                fields:
                  patch.fields !== undefined
                    ? patch.fields && Object.keys(patch.fields).length > 0
                      ? patch.fields
                      : null
                    : d.fields,
                updatedAt: nowIso(),
              }
            : d
        );
        commit({ ...s, docs });
        void repo.saveDocs(db, docs);
      },

      removeDoc: (id) => {
        const s = ref.current;
        const db = handle();
        if (!s || !db) return;
        const docs = s.docs.filter((d) => d.id !== id);
        commit({ ...s, docs });
        void repo.saveDocs(db, docs);
      },

      addTimeTask: (input) => {
        const s = ref.current;
        const db = handle();
        if (!s || !db) return;
        const task: TimeTask = {
          id: uid(),
          vehicleId: input.vehicleId,
          key: input.key ?? null,
          name: input.name.trim() || "Manutenção",
          intervalMonths: Math.max(1, Math.round(input.intervalMonths)),
          lastDate: input.lastDate,
          updatedAt: nowIso(),
        };
        const timeTasks = [...s.timeTasks, task];
        commit({ ...s, timeTasks });
        void repo.saveTimeTasks(db, timeTasks);
      },

      updateTimeTask: (id, patch) => {
        const s = ref.current;
        const db = handle();
        if (!s || !db) return;
        const timeTasks = s.timeTasks.map((t) =>
          t.id === id
            ? {
                ...t,
                ...patch,
                name: patch.name !== undefined ? patch.name.trim() || t.name : t.name,
                intervalMonths:
                  patch.intervalMonths !== undefined
                    ? Math.max(1, Math.round(patch.intervalMonths))
                    : t.intervalMonths,
                updatedAt: nowIso(),
              }
            : t
        );
        commit({ ...s, timeTasks });
        void repo.saveTimeTasks(db, timeTasks);
      },

      removeTimeTask: (id) => {
        const s = ref.current;
        const db = handle();
        if (!s || !db) return;
        const timeTasks = s.timeTasks.filter((t) => t.id !== id);
        commit({ ...s, timeTasks });
        void repo.saveTimeTasks(db, timeTasks);
      },

      addService: (input) => {
        const s = ref.current;
        const db = handle();
        if (!s || !db) return;
        const amount = Math.round(Math.max(0, input.amount) * 100) / 100;
        const service: ServiceLog = {
          id: uid(),
          vehicleId: input.vehicleId,
          date: input.date,
          service: input.service.trim() || "Serviço",
          shop: input.shop?.trim() || null,
          km: Math.max(0, Math.round(input.km)),
          amount,
          note: input.note?.trim() || null,
          txId: null,
          updatedAt: nowIso(),
        };
        let tx = s.tx;
        if (amount > 0) {
          const entry: Tx = {
            id: uid(),
            type: "out",
            amount,
            tag: "Manutenção",
            ts: tsOfDate(service.date),
            note: service.service,
            updatedAt: nowIso(),
          };
          service.txId = entry.id;
          tx = [entry, ...s.tx];
          void repo.saveTx(db, entry);
        }
        const services = [service, ...s.services];
        commit({ ...s, services, tx });
        void repo.saveServices(db, services);
      },

      updateService: (id, patch) => {
        const s = ref.current;
        const db = handle();
        if (!s || !db) return;
        const current = s.services.find((x) => x.id === id);
        if (!current) return;
        const next: ServiceLog = {
          ...current,
          ...patch,
          service: patch.service !== undefined ? patch.service.trim() || current.service : current.service,
          shop: patch.shop !== undefined ? patch.shop?.trim() || null : current.shop,
          km: patch.km !== undefined ? Math.max(0, Math.round(patch.km)) : current.km,
          amount:
            patch.amount !== undefined
              ? Math.round(Math.max(0, patch.amount) * 100) / 100
              : current.amount,
          note: patch.note !== undefined ? patch.note?.trim() || null : current.note,
          date: patch.date ?? current.date,
          updatedAt: nowIso(),
        };
        let tx = s.tx;
        const linked = current.txId ? s.tx.find((t) => t.id === current.txId) : undefined;
        if (next.amount > 0) {
          if (linked) {
            const entry: Tx = {
              ...linked,
              amount: next.amount,
              note: next.service,
              ts: tsOfDate(next.date),
              updatedAt: nowIso(),
            };
            next.txId = linked.id;
            tx = s.tx.map((t) => (t.id === linked.id ? entry : t));
            void repo.saveTx(db, entry);
          } else {
            const entry: Tx = {
              id: uid(),
              type: "out",
              amount: next.amount,
              tag: "Manutenção",
              ts: tsOfDate(next.date),
              note: next.service,
              updatedAt: nowIso(),
            };
            next.txId = entry.id;
            tx = [entry, ...s.tx];
            void repo.saveTx(db, entry);
          }
        } else {
          next.txId = null;
          if (linked) {
            tx = s.tx.filter((t) => t.id !== linked.id);
            void repo.deleteTxRow(db, linked.id);
          }
        }
        const services = s.services.map((x) => (x.id === id ? next : x));
        commit({ ...s, services, tx });
        void repo.saveServices(db, services);
      },

      removeService: (id) => {
        const s = ref.current;
        const db = handle();
        if (!s || !db) return;
        const gone = s.services.find((x) => x.id === id);
        if (!gone) return;
        const services = s.services.filter((x) => x.id !== id);
        const linked = gone.txId ? s.tx.find((t) => t.id === gone.txId) : undefined;
        commit({ ...s, services, tx: linked ? s.tx.filter((t) => t.id !== linked.id) : s.tx });
        if (linked) void repo.deleteTxRow(db, linked.id);
        void repo.saveServices(db, services);
      },

      addFuelLog: (input) => {
        const log: FuelLog = {
          id: uid(),
          ts: nowIso(),
          amount: Math.round(Math.max(0, input.amount) * 100) / 100,
          liters: Math.max(0, input.liters),
          odometer: Math.round(Math.max(0, input.odometer)),
          full: input.full,
          fuel: input.fuel,
          note: input.note?.trim() || null,
          txId: input.txId ?? null,
          updatedAt: nowIso(),
        };
        const s = ref.current;
        const db = handle();
        if (s && db) {
          const fuelLogs = [...s.fuelLogs, log];
          commit({ ...s, fuelLogs });
          void repo.saveFuelLogs(db, fuelLogs);
        }
        return log;
      },

      removeFuelLog: (id) => {
        const s = ref.current;
        const db = handle();
        if (!s || !db) return;
        const log = s.fuelLogs.find((l) => l.id === id);
        const fuelLogs = s.fuelLogs.filter((l) => l.id !== id);
        // O gasto lançado junto com o abastecimento sai também.
        const linked = log
          ? ((log.txId ? s.tx.find((t) => t.id === log.txId) : undefined) ??
            fuelTxOf(s.tx, log))
          : undefined;
        commit({
          ...s,
          fuelLogs,
          tx: linked ? s.tx.filter((t) => t.id !== linked.id) : s.tx,
        });
        if (linked) void repo.deleteTxRow(db, linked.id);
        void repo.saveFuelLogs(db, fuelLogs);
      },

      updateFuelLog: (id, patch) => {
        const s = ref.current;
        const db = handle();
        if (!s || !db) return;
        const fuelLogs = s.fuelLogs.map((l) =>
          l.id === id
            ? {
                ...l,
                ...patch,
                amount:
                  patch.amount !== undefined
                    ? Math.round(Math.max(0, patch.amount) * 100) / 100
                    : l.amount,
                liters: patch.liters !== undefined ? Math.max(0, patch.liters) : l.liters,
                odometer:
                  patch.odometer !== undefined
                    ? Math.round(Math.max(0, patch.odometer))
                    : l.odometer,
                updatedAt: nowIso(),
              }
            : l
        );
        const updated = fuelLogs.find((l) => l.id === id);
        let tx = s.tx;
        if (updated) {
          const linked =
            (updated.txId ? s.tx.find((t) => t.id === updated.txId) : undefined) ??
            fuelTxOf(s.tx, updated);
          if (linked) {
            const note = [
              updated.liters > 0
                ? `${String(updated.liters).replace(".", ",")} L`
                : null,
              updated.note || null,
            ]
              .filter(Boolean)
              .join(" · ");
            const next: Tx = {
              ...linked,
              amount: updated.amount,
              note: note || null,
              updatedAt: nowIso(),
            };
            tx = s.tx.map((t) => (t.id === linked.id ? next : t));
            void repo.saveTx(db, next);
          }
        }
        commit({ ...s, fuelLogs, tx });
        void repo.saveFuelLogs(db, fuelLogs);
      },

      addTrip: (trip) => {
        const s = ref.current;
        const db = handle();
        if (!s || !db) return;
        if (s.trips.some((t) => t.id === trip.id)) return;
        let vehicles = s.vehicles;
        if (trip.status === "bike") {
          vehicles = vehicles.map((v) =>
            v.id === s.activeVehicle
              ? { ...v, km: Math.round(v.km + trip.km), updatedAt: nowIso() }
              : v
          );
        }
        const trips = [trip, ...s.trips].sort(
          (a, b) => new Date(b.start).getTime() - new Date(a.start).getTime()
        );
        commit({ ...s, trips, vehicles });
        void repo.saveTrips(db, trips);
        const touched = vehicles.find((v) => v.id === s.activeVehicle);
        if (touched) void repo.saveVehicle(db, touched);
      },

      confirmTrip: (id, status) => {
        const s = ref.current;
        const db = handle();
        if (!s || !db) return;
        const current = s.trips.find((t) => t.id === id);
        if (!current || current.status === status) return;
        // já confirmada não muda mais, pra não somar km duas vezes
        if (current.status !== "pending") return;

        const trips = s.trips.map((t) =>
          t.id === id ? { ...t, status, updatedAt: nowIso() } : t
        );
        let vehicles = s.vehicles;
        if (status === "bike") {
          vehicles = vehicles.map((v) =>
            v.id === s.activeVehicle
              ? { ...v, km: Math.round(v.km + current.km), updatedAt: nowIso() }
              : v
          );
        }
        commit({ ...s, trips, vehicles });
        void repo.saveTrips(db, trips);
        const touched = vehicles.find((v) => v.id === s.activeVehicle);
        if (touched) void repo.saveVehicle(db, touched);
      },

      updateTrip: (id, patch) => {
        const s = ref.current;
        const db = handle();
        if (!s || !db) return;
        const current = s.trips.find((t) => t.id === id);
        if (!current) return;
        const trips = s.trips.map((t) =>
          t.id === id
            ? {
                ...t,
                ...patch,
                km: patch.km !== undefined ? Math.max(0, Math.round(patch.km * 10) / 10) : t.km,
                updatedAt: nowIso(),
              }
            : t
        );
        const updated = trips.find((t) => t.id === id)!;
        // viagem de moto já somada: mantém o odômetro coerente com a correção
        let vehicles = s.vehicles;
        if (current.status === "bike" && updated.status === "bike" && updated.km !== current.km) {
          const delta = updated.km - current.km;
          vehicles = vehicles.map((v) =>
            v.id === s.activeVehicle
              ? { ...v, km: Math.max(0, Math.round(v.km + delta)), updatedAt: nowIso() }
              : v
          );
        }
        commit({ ...s, trips, vehicles });
        void repo.saveTrips(db, trips);
        if (vehicles !== s.vehicles) {
          const touched = vehicles.find((v) => v.id === s.activeVehicle);
          if (touched) void repo.saveVehicle(db, touched);
        }
      },

      removeTrip: (id) => {        const s = ref.current;
        const db = handle();
        if (!s || !db) return;
        const gone = s.trips.find((t) => t.id === id);
        if (!gone) return;
        const trips = s.trips.filter((t) => t.id !== id);
        // se a viagem já tinha somado km, tira do odômetro pra não ficar inflado
        let vehicles = s.vehicles;
        if (gone.status === "bike") {
          vehicles = vehicles.map((v) =>
            v.id === s.activeVehicle
              ? { ...v, km: Math.max(0, Math.round(v.km - gone.km)), updatedAt: nowIso() }
              : v
          );
        }
        commit({ ...s, trips, vehicles });
        void repo.saveTrips(db, trips);
        const touched = vehicles.find((v) => v.id === s.activeVehicle);
        if (touched) void repo.saveVehicle(db, touched);
      },

      syncTrips: () => drainTrips(),

      clearTx: async (type) => {
        const s = ref.current;
        const db = handle();
        if (!s || !db) return;
        const tx = type ? s.tx.filter((t) => t.type !== type) : [];
        const bills =
          !type || type === "out"
            ? s.bills.map((b) =>
                b.txId ? { ...b, paidMonth: null, txId: null, updatedAt: nowIso() } : b
              )
            : s.bills;
        commit({ ...s, tx, bills });
        await repo.clearTxRows(db, type);
        if (bills !== s.bills) void repo.saveBills(db, bills);
      },

      clearShifts: async () => {
        const s = ref.current;
        const db = handle();
        if (!s || !db) return;
        commit({ ...s, shifts: [], activeShift: null });
        await repo.clearShiftRows(db);
        await repo.saveActiveShift(db, null);
      },

      clearParts: async () => {
        const s = ref.current;
        const db = handle();
        if (!s || !db) return;
        commit({ ...s, parts: s.parts.filter((p) => p.vehicleId !== s.activeVehicle) });
        await repo.clearPartRows(db, s.activeVehicle);
      },

      wipe: async () => {
        const db = handle();
        if (!db) return;
        await clearRemote(userId);
        await repo.wipeData(db);
        await clearPendingTrips();
        const fresh = await repo.loadState(db, { demo: false });
        commit(fresh);
      },

      exportBackup: () => (ref.current ? buildBackup(ref.current) : null),

      importBackup: async (text) => {
        const db = handle();
        if (!db) return { ok: false, error: "O banco local ainda não abriu." };
        try {
          const next = parseBackup(text);
          // o backup vira a verdade: limpa o remoto pra ele não voltar por cima
          if (userId !== "local") {
            try {
              await clearRemote(userId);
            } catch {
              // sem internet: restaura local e sincroniza quando voltar
            }
          }
          await repo.restoreState(db, next);
          await clearPendingTrips();
          const fresh = await repo.loadState(db, { demo: false });
          commit(fresh);
          return { ok: true };
        } catch (e) {
          return { ok: false, error: e instanceof Error ? e.message : String(e) };
        }
      },

      importLocal: async () => {
        const db = handle();
        if (!db) return { ok: false, error: "O banco local ainda não abriu." };
        try {
          const snapshot = await repo.readLocalSnapshot();
          if (!snapshot) {
            return { ok: false, error: "Nenhum dado antigo encontrado neste aparelho." };
          }
          // a conta vira a dona dos dados: limpa a nuvem pra não misturar
          if (userId !== "local") {
            try {
              await clearRemote(userId);
            } catch {
              // sem internet: sobe na próxima sincronização
            }
          }
          await repo.restoreState(db, snapshot);
          await clearPendingTrips();
          const fresh = await repo.loadState(db, { demo: false });
          commit(fresh);
          return { ok: true };
        } catch (e) {
          return { ok: false, error: e instanceof Error ? e.message : String(e) };
        }
      },
    };
  }, [state, commit, finishShift, syncState, lastSync, syncWarning, booted, doSync, userId, drainTrips]);

  // o memo abaixo devolve funções que só leem refs em eventos, nunca no render
  // eslint-disable-next-line react-hooks/refs
  if (!state || !value) {
    if (loadError) {
      return (
        <View
          style={{
            flex: 1,
            backgroundColor: c.bg,
            alignItems: "center",
            justifyContent: "center",
            padding: 28,
            gap: 12,
          }}
        >
          <Text style={{ color: c.text, fontSize: 15, fontWeight: "700", textAlign: "center" }}>
            Não consegui abrir seus dados
          </Text>
          <Text style={{ color: c.muted, fontSize: 11.5, textAlign: "center", lineHeight: 17 }}>
            {loadError}
          </Text>
          <Pressable
            onPress={() => {
              setLoadError(null);
              setAttempt((n) => n + 1);
            }}
            style={({ pressed }) => ({
              marginTop: 6,
              borderRadius: 999,
              backgroundColor: c.accent,
              paddingHorizontal: 20,
              paddingVertical: 11,
              opacity: pressed ? 0.8 : 1,
            })}
          >
            <Text style={{ color: "#06130B", fontSize: 12.5, fontWeight: "700" }}>
              Tentar de novo
            </Text>
          </Pressable>
        </View>
      );
    }
    return (
      <View style={{ flex: 1, backgroundColor: c.bg, alignItems: "center", justifyContent: "center" }}>
        <ActivityIndicator color={c.accent} />
      </View>
    );
  }

  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>;
}

export function useStore() {
  const ctx = useContext(StoreCtx);
  if (!ctx) throw new Error("useStore fora do StoreProvider");
  return ctx;
}

export function useStoreMaybe() {
  return useContext(StoreCtx);
}

/**
 * Antes o óleo era um campo da moto (oilLastKm/oilInterval) e a moto nova já
 * nascia contando como se o óleo tivesse acabado de ser trocado. Agora o óleo é
 * uma peça normal, cadastrada em "Peças": aqui a gente converte quem já tinha o
 * dado para não perder a contagem.
 */
async function migrateOilToPart(handle: SQLiteDatabase, s: AppState): Promise<AppState> {
  const pending = s.vehicles.filter(
    (v) => v.oilLastKm > 0 && !s.parts.some((p) => p.vehicleId === v.id && p.key === "oleo")
  );
  if (pending.length === 0) return s;

  const def = PART_CATALOG.find((d) => d.key === "oleo");
  if (!def) return s;

  const created: Part[] = pending.map((v) => ({
    ...makePart(def, v.id, v.km, false, {
      lastKm: v.oilLastKm,
      intervalKm: v.oilInterval > 0 ? v.oilInterval : def.intervalKm,
    }),
    id: uid(),
  }));
  const migrated = s.vehicles.map((v) =>
    pending.some((p) => p.id === v.id)
      ? { ...v, oilLastKm: 0, oilInterval: 0, updatedAt: nowIso() }
      : v
  );

  for (const p of created) await repo.savePart(handle, p);
  for (const v of migrated) {
    if (pending.some((p) => p.id === v.id)) await repo.saveVehicle(handle, v);
  }
  return { ...s, vehicles: migrated, parts: [...s.parts, ...created] };
}

async function healStale(handle: SQLiteDatabase, s: AppState): Promise<AppState> {
  const active = s.activeShift;
  if (!active) return s;
  const start = new Date(active.start);
  if (keyOf(start) === keyOf(new Date())) return s;

  const dayStart = new Date(start);
  dayStart.setHours(0, 0, 0, 0);
  const dayEnd = new Date(start);
  dayEnd.setHours(23, 59, 0, 0);
  const limit = closeHourOn(start, s.settings.closeHour);

  const lastIncome = s.tx
    .filter(
      (t) =>
        t.type === "in" &&
        new Date(t.ts).getTime() >= dayStart.getTime() &&
        new Date(t.ts).getTime() <= dayEnd.getTime()
    )
    .sort((a, b) => new Date(b.ts).getTime() - new Date(a.ts).getTime())[0];

  let end = lastIncome ? new Date(lastIncome.ts) : limit;
  if (end < limit) end = limit;
  if (end > dayEnd) end = dayEnd;

  const hours = Math.max(0, (end.getTime() - start.getTime()) / 3_600_000);
  if (hours < 1 / 60) {
    await repo.saveActiveShift(handle, null);
    return { ...s, activeShift: null };
  }
  const kmEnd = active.kmStart + Math.max(1, Math.round(hours * avgSpeed(s.shifts)));

  const shift: Shift = {
    id: uid(),
    vehicleId: active.vehicleId,
    start: active.start,
    end: end.toISOString(),
    kmStart: active.kmStart,
    kmEnd,
    estimated: true,
    source: "close",
    app: active.app ?? null,
    updatedAt: nowIso(),
  };

  const vehicles = s.vehicles.map((v) =>
    v.id === shift.vehicleId ? { ...v, km: Math.max(v.km, kmEnd), updatedAt: nowIso() } : v
  );
  const touched = vehicles.find((v) => v.id === shift.vehicleId);

  await repo.saveShift(handle, shift);
  await repo.saveActiveShift(handle, null);
  if (touched) await repo.saveVehicle(handle, touched);

  return { ...s, shifts: [shift, ...s.shifts], vehicles, activeShift: null };
}
