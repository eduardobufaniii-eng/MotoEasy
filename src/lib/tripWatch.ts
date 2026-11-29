import { Platform } from "react-native";
import * as Location from "expo-location";
import * as Notifications from "expo-notifications";
import { AndroidImportance } from "expo-notifications";
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { Trip } from "./types";
import { haversine } from "./geo";
import {
  TRIP_ENABLED_KEY,
  ensureLocationTask,
  registerLocationHandler,
  stopLocationTaskIfIdle,
} from "./locationTask";
/**
 * Rastreamento de km pelo GPS do próprio celular. Não usa Waze nem Maps:
 * os dois não liberam histórico de distância pra outros apps.
 *
 * A lógica é conservadora de propósito:
 *  - só começa a contar quando a velocidade passa de ~9 km/h;
 *  - descarta pontos com precisão ruim e saltos impossíveis;
 *  - fecha a viagem depois de 5 min parado;
 *  - viagens com menos de 700 m ou 2 min são ignoradas (ir na padaria não conta);
 *  - nunca soma no odômetro sem você confirmar (ou 24h depois, pra não perder o km).
 */

const STATE_KEY = "corre.tripwatch.state";
const PENDING_KEY = "corre.tripwatch.pending";

const MOVE_SPEED = 2.5; // m/s ≈ 9 km/h
const STOP_SPEED = 1.2; // m/s ≈ 4,3 km/h
const STOP_MS = 5 * 60_000;
const MIN_TRIP_M = 700;
const MIN_TRIP_MS = 2 * 60_000;
const MAX_ACCURACY = 55; // metros
const MAX_SPEED = 45; // m/s ≈ 162 km/h
const MAX_SEGMENT_M = 2_500;

export const AUTO_CONFIRM_MS = 24 * 60 * 60_000;

type TripState = {
  lat: number;
  lon: number;
  ts: number;
  startedAt: number | null;
  distance: number;
  stillSince: number | null;
  lastMoveAt: number | null;
};

const blankState = (lat: number, lon: number, ts: number): TripState => ({
  lat,
  lon,
  ts,
  startedAt: null,
  distance: 0,
  stillSince: ts,
  lastMoveAt: null,
});

async function readState(): Promise<TripState | null> {
  try {
    const raw = await AsyncStorage.getItem(STATE_KEY);
    return raw ? (JSON.parse(raw) as TripState) : null;
  } catch {
    return null;
  }
}

async function writeState(state: TripState) {
  await AsyncStorage.setItem(STATE_KEY, JSON.stringify(state));
}

export async function readPendingTrips(): Promise<Trip[]> {
  try {
    const raw = await AsyncStorage.getItem(PENDING_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return (parsed as Trip[])
      .filter((t) => t && typeof t.id === "string" && t.km > 0)
      .sort((a, b) => new Date(b.start).getTime() - new Date(a.start).getTime());
  } catch {
    return [];
  }
}

async function writePendingTrips(trips: Trip[]) {
  await AsyncStorage.setItem(PENDING_KEY, JSON.stringify(trips.slice(0, 120)));
}

export async function upsertPendingTrip(trip: Trip) {
  const list = await readPendingTrips();
  if (list.some((t) => t.id === trip.id)) return;
  await writePendingTrips([trip, ...list]);
}

export async function removePendingTrip(id: string) {
  const list = await readPendingTrips();
  await writePendingTrips(list.filter((t) => t.id !== id));
}

export async function removePendingTrips(ids: string[]) {
  if (ids.length === 0) return;
  const drop = new Set(ids);
  const list = await readPendingTrips();
  await writePendingTrips(list.filter((t) => !drop.has(t.id)));
}

export async function clearPendingTrips() {
  await AsyncStorage.removeItem(PENDING_KEY);
}

export function buildTrip(km: number, minutes: number, source: Trip["source"] = "gps"): Trip {
  const now = Date.now();
  const safeKm = Math.max(0.1, Math.round(km * 10) / 10);
  const safeMin = Math.max(1, Math.round(minutes));
  return {
    id: `${source}-${now}-${Math.random().toString(36).slice(2, 7)}`,
    start: new Date(now - safeMin * 60_000).toISOString(),
    end: new Date(now).toISOString(),
    km: safeKm,
    minutes: safeMin,
    status: "pending",
    source,
    updatedAt: new Date().toISOString(),
  };
}

async function notifyTrip(trip: Trip) {
  if (Platform.OS === "web") return;
  try {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: `Rodou ${trip.km.toFixed(1).replace(".", ",")} km?`,
        body: "Foi de moto? Confirme para somar no odômetro — ou marque como outro veículo.",
        data: { kind: "trip", id: trip.id, km: trip.km },
        categoryIdentifier: "trip",
        ...(Platform.OS === "android" ? { channelId: "trips" } : {}),
      },
      trigger: null,
    });
  } catch {
    // sem permissão de notificação: a viagem continua salva e aparece no app
  }
}

async function closeTrip(state: TripState, endTs: number) {
  if (!state.startedAt) return;
  const duration = Math.max(0, (state.lastMoveAt ?? endTs) - state.startedAt);
  if (state.distance < MIN_TRIP_M || duration < MIN_TRIP_MS) return;

  const trip = buildTrip(state.distance / 1000, duration / 60_000, "gps");
  trip.start = new Date(state.startedAt).toISOString();
  trip.end = new Date(state.lastMoveAt ?? endTs).toISOString();
  trip.updatedAt = new Date().toISOString();

  await upsertPendingTrip(trip);
  await notifyTrip(trip);
}

export async function handleTripLocation(loc: Location.LocationObject) {
  const enabled = await AsyncStorage.getItem(TRIP_ENABLED_KEY);
  if (enabled !== "1") return;

  const accuracy = loc.coords.accuracy;
  if (accuracy != null && accuracy > MAX_ACCURACY) return;

  const lat = loc.coords.latitude;
  const lon = loc.coords.longitude;
  const now = loc.timestamp && loc.timestamp > 0 ? loc.timestamp : Date.now();
  const rawSpeed = loc.coords.speed;
  const speed = rawSpeed != null && rawSpeed >= 0 ? rawSpeed : null;

  const prev = await readState();
  if (!prev) {
    await writeState(blankState(lat, lon, now));
    return;
  }

  const dt = Math.max(1, (now - prev.ts) / 1000);
  const dist = haversine(prev.lat, prev.lon, lat, lon);
  const computed = dist / dt;

  // sem atualização por mais de 10 min (celular desligado, túnel, app fechado):
  // recomeça do zero pra não inventar km de um trecho que ninguém viu
  if (now - prev.ts > 10 * 60_000) {
    await writeState(blankState(lat, lon, now));
    return;
  }

  // salto de GPS (túnel, prédio, troca de antena): não soma, só reposiciona
  if (dist > MAX_SEGMENT_M || computed > MAX_SPEED) {
    await writeState({ ...prev, lat, lon, ts: now });
    return;
  }

  const effective = speed ?? computed;
  const moving = effective >= MOVE_SPEED || computed >= MOVE_SPEED;

  if (moving) {
    const startedAt = prev.startedAt ?? now;
    await writeState({
      lat,
      lon,
      ts: now,
      startedAt,
      distance: prev.distance + dist,
      stillSince: null,
      lastMoveAt: now,
    });
    return;
  }

  // parado: conta o tempo de silêncio e fecha a viagem quando passa de 5 min
  if (prev.startedAt != null) {
    const stillSince = prev.stillSince ?? now;
    if (now - stillSince >= STOP_MS && effective < STOP_SPEED) {
      await closeTrip(prev, stillSince);
      await writeState(blankState(lat, lon, now));
      return;
    }
    await writeState({ ...prev, lat, lon, ts: now, stillSince });
    return;
  }

  await writeState(blankState(lat, lon, now));
}

registerLocationHandler(handleTripLocation);

let inited = false;

export function initTripWatch() {
  if (inited || Platform.OS === "web") return;
  inited = true;

  void Notifications.setNotificationCategoryAsync("trip", [
    {
      identifier: "trip-yes",
      buttonTitle: "Foi de moto",
      options: { opensAppToForeground: true },
    },
    {
      identifier: "trip-no",
      buttonTitle: "Outro veículo",
      options: { opensAppToForeground: true },
    },
  ]);

  if (Platform.OS === "android") {
    void Notifications.setNotificationChannelAsync("trips", {
      name: "Viagens detectadas",
      importance: AndroidImportance.DEFAULT,
    });
  }

  // se o app foi fechado pelo sistema, religa o GPS quando o rastreamento estava ligado
  void AsyncStorage.getItem(TRIP_ENABLED_KEY)
    .then((v) => (v === "1" ? ensureLocationTask() : null))
    .catch(() => {});
}

export async function isTripWatchEnabled() {
  return (await AsyncStorage.getItem(TRIP_ENABLED_KEY)) === "1";
}

export async function startTripWatch(): Promise<{ ok: boolean; error?: string }> {
  if (Platform.OS === "web") {
    return { ok: false, error: "O rastreamento de km roda só no celular." };
  }
  initTripWatch();

  const fg = await Location.requestForegroundPermissionsAsync();
  if (fg.status !== "granted") {
    return { ok: false, error: "Preciso da localização para contar seus km." };
  }

  const bg = await Location.requestBackgroundPermissionsAsync();
  if (bg.status !== "granted") {
    return {
      ok: false,
      error: "Nas permissões de localização, escolha “Permitir o tempo todo”.",
    };
  }

  const notif = await Notifications.requestPermissionsAsync();
  if (!notif.granted) {
    return { ok: false, error: "Preciso das notificações para avisar das viagens." };
  }

  await AsyncStorage.setItem(TRIP_ENABLED_KEY, "1");
  await ensureLocationTask();
  return { ok: true };
}

export async function stopTripWatch() {
  await AsyncStorage.setItem(TRIP_ENABLED_KEY, "0");
  await AsyncStorage.removeItem(STATE_KEY);
  if (Platform.OS === "web") return;
  await stopLocationTaskIfIdle();
}

/** cria uma viagem de teste e manda a notificação (pra ver o fluxo no celular) */
export async function simulateTrip(km = 7.4, minutes = 22): Promise<Trip> {
  initTripWatch();
  const trip = buildTrip(km, minutes, "gps");
  await upsertPendingTrip(trip);
  await notifyTrip(trip);
  return trip;
}
