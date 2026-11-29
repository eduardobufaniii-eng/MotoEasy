import { Platform } from "react-native";
import * as Location from "expo-location";
import * as Notifications from "expo-notifications";
import { AndroidImportance } from "expo-notifications";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { haversine, nearbyFuelStations } from "./geo";
import {
  FUEL_ENABLED_KEY,
  ensureLocationTask,
  registerLocationHandler,
  stopLegacyFuelTask,
  stopLocationTaskIfIdle,
} from "./locationTask";

const STATE_KEY = "corre.fuelwatch.state";

const STILL_MS = 5 * 60 * 1000;
const MOVE_M = 130;
const COOLDOWN_MS = 4 * 60 * 60 * 1000;

type WatchState = {
  lat: number;
  lon: number;
  since: number;
  notifiedAt?: number;
  station?: string;
};

async function readState(): Promise<WatchState | null> {
  try {
    const raw = await AsyncStorage.getItem(STATE_KEY);
    return raw ? (JSON.parse(raw) as WatchState) : null;
  } catch {
    return null;
  }
}

export async function handleFuelLocation(loc: Location.LocationObject) {
  const enabled = await AsyncStorage.getItem(FUEL_ENABLED_KEY);
  if (enabled !== "1") return;

  const lat = loc.coords.latitude;
  const lon = loc.coords.longitude;
  const speed = loc.coords.speed ?? 0;
  const now = Date.now();
  const prev = await readState();

  if (!prev || haversine(prev.lat, prev.lon, lat, lon) > MOVE_M || speed > 3) {
    await AsyncStorage.setItem(STATE_KEY, JSON.stringify({ lat, lon, since: now }));
    return;
  }

  if (now - prev.since < STILL_MS) return;
  if (prev.notifiedAt && now - prev.notifiedAt < COOLDOWN_MS) return;

  const stations = await nearbyFuelStations(lat, lon, 150);
  if (stations.length === 0) return;
  const station = stations[0];

  await AsyncStorage.setItem(
    STATE_KEY,
    JSON.stringify({ ...prev, notifiedAt: now, station: station.name })
  );

  await Notifications.scheduleNotificationAsync({
    content: {
      title: "Abasteceu?",
      body: `Você está parado perto do ${station.name}. Quer lançar o abastecimento falando?`,
      data: {
        kind: "fuel",
        station: station.name,
        lat: station.lat,
        lon: station.lon,
      },
      categoryIdentifier: "fuel",
      ...(Platform.OS === "android" ? { channelId: "fuel" } : {}),
    },
    trigger: null,
  });
}

registerLocationHandler(handleFuelLocation);

let inited = false;

export function initFuelWatch() {
  if (inited || Platform.OS === "web") return;
  inited = true;

  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });

  void Notifications.setNotificationCategoryAsync("fuel", [
    {
      identifier: "fuel-yes",
      buttonTitle: "Abasteci",
      options: { opensAppToForeground: true },
    },
    {
      identifier: "fuel-no",
      buttonTitle: "Agora não",
      options: { opensAppToForeground: false },
    },
  ]);

  if (Platform.OS === "android") {
    void Notifications.setNotificationChannelAsync("fuel", {
      name: "Abastecimento",
      importance: AndroidImportance.DEFAULT,
    });
  }

  // se o app foi fechado pelo sistema, religa o GPS quando o aviso estava ligado
  void AsyncStorage.getItem(FUEL_ENABLED_KEY)
    .then((v) => (v === "1" ? ensureLocationTask() : null))
    .catch(() => {});
}

export async function isFuelWatchEnabled() {
  return (await AsyncStorage.getItem(FUEL_ENABLED_KEY)) === "1";
}

export async function startFuelWatch(): Promise<{ ok: boolean; error?: string }> {
  if (Platform.OS === "web") return { ok: false, error: "Esse recurso roda só no celular." };
  initFuelWatch();

  const fg = await Location.requestForegroundPermissionsAsync();
  if (fg.status !== "granted") {
    return {
      ok: false,
      error: "Preciso da sua localização para saber quando você para no posto.",
    };
  }

  const bg = await Location.requestBackgroundPermissionsAsync();
  if (bg.status !== "granted") {
    return {
      ok: false,
      error: "Escolha “Permitir o tempo todo” nas permissões de localização do app.",
    };
  }

  const notif = await Notifications.requestPermissionsAsync();
  if (!notif.granted) {
    return { ok: false, error: "Preciso das notificações para avisar sobre o abastecimento." };
  }

  await AsyncStorage.setItem(FUEL_ENABLED_KEY, "1");
  await stopLegacyFuelTask();
  await ensureLocationTask();
  return { ok: true };
}

export async function stopFuelWatch() {
  await AsyncStorage.setItem(FUEL_ENABLED_KEY, "0");
  await AsyncStorage.removeItem(STATE_KEY);
  if (Platform.OS === "web") return;
  await stopLocationTaskIfIdle();
}

export async function simulateFuelPrompt(station = "Posto Ipiranga") {
  initFuelWatch();
  await Notifications.scheduleNotificationAsync({
    content: {
      title: "Abasteceu?",
      body: `Você está parado perto do ${station}. Quer lançar o abastecimento falando?`,
      data: { kind: "fuel", station },
      categoryIdentifier: "fuel",
      ...(Platform.OS === "android" ? { channelId: "fuel" } : {}),
    },
    trigger: null,
  });
}
