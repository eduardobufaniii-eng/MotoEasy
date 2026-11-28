import { Platform } from "react-native";
import * as TaskManager from "expo-task-manager";
import * as Location from "expo-location";
import * as Notifications from "expo-notifications";
import { AndroidImportance } from "expo-notifications";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { haversine, nearbyFuelStations } from "./geo";

export const FUEL_TASK = "corre-fuel-watch";
const ENABLED_KEY = "corre.fuelwatch.enabled";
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

async function handleLocation(loc: Location.LocationObject) {
  const enabled = await AsyncStorage.getItem(ENABLED_KEY);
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

if (Platform.OS !== "web") {
  TaskManager.defineTask(FUEL_TASK, async ({ data, error }: any) => {
    if (error) return;
    const locations: Location.LocationObject[] = data?.locations ?? [];
    const last = locations[locations.length - 1];
    if (!last) return;
    try {
      await handleLocation(last);
    } catch {
      // sem rede ou sem permissão: tenta na próxima atualização
    }
  });
}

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
}

export async function isFuelWatchEnabled() {
  return (await AsyncStorage.getItem(ENABLED_KEY)) === "1";
}

export async function startFuelWatch(): Promise<{ ok: boolean; error?: string }> {
  if (Platform.OS === "web") return { ok: false, error: "esse recurso roda só no celular" };
  initFuelWatch();

  const fg = await Location.requestForegroundPermissionsAsync();
  if (fg.status !== "granted") {
    return { ok: false, error: "preciso da sua localização pra saber que você parou no posto" };
  }

  const bg = await Location.requestBackgroundPermissionsAsync();
  if (bg.status !== "granted") {
    return {
      ok: false,
      error: "liberei em “permitir o tempo todo” nas permissões de localização do app",
    };
  }

  const notif = await Notifications.requestPermissionsAsync();
  if (!notif.granted) {
    return { ok: false, error: "preciso das notificações pra te avisar do abastecimento" };
  }

  await AsyncStorage.setItem(ENABLED_KEY, "1");
  const running = await Location.hasStartedLocationUpdatesAsync(FUEL_TASK);
  if (!running) {
    await Location.startLocationUpdatesAsync(FUEL_TASK, {
      accuracy: Location.Accuracy.Balanced,
      timeInterval: 60_000,
      distanceInterval: 40,
      pausesUpdatesAutomatically: false,
      foregroundService: {
        notificationTitle: "No Corre! de olho no posto",
        notificationBody: "detectando quando você para perto de um posto",
        notificationColor: "#3DFF8B",
      },
    });
  }
  return { ok: true };
}

export async function stopFuelWatch() {
  await AsyncStorage.setItem(ENABLED_KEY, "0");
  await AsyncStorage.removeItem(STATE_KEY);
  if (Platform.OS === "web") return;
  try {
    const running = await Location.hasStartedLocationUpdatesAsync(FUEL_TASK);
    if (running) await Location.stopLocationUpdatesAsync(FUEL_TASK);
  } catch {
    // task ainda não registrada
  }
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
