import { Platform } from "react-native";
import * as TaskManager from "expo-task-manager";
import * as Location from "expo-location";
import AsyncStorage from "@react-native-async-storage/async-storage";

/**
 * Um único serviço de localização em segundo plano atende o aviso de posto e o
 * rastreamento de viagens. Dois serviços separados gastariam o dobro de bateria
 * e mostrariam duas notificações fixas na barra do Android.
 */
export const LOCATION_TASK = "corre-location-watch";
export const FUEL_ENABLED_KEY = "corre.fuelwatch.enabled";
export const TRIP_ENABLED_KEY = "corre.tripwatch.enabled";

type Handler = (loc: Location.LocationObject) => Promise<void>;

const handlers = new Set<Handler>();

/** cada módulo (posto/viagem) registra seu tratador ao ser importado */
export function registerLocationHandler(fn: Handler) {
  handlers.add(fn);
}

if (Platform.OS !== "web") {
  TaskManager.defineTask(LOCATION_TASK, async ({ data, error }: any) => {
    if (error) return;
    const locations: Location.LocationObject[] = data?.locations ?? [];
    for (const loc of locations) {
      for (const fn of handlers) {
        try {
          await fn(loc);
        } catch {
          // um tratador não pode derrubar o outro
        }
      }
    }
  });
}

export async function isLocationTaskRunning() {
  if (Platform.OS === "web") return false;
  try {
    return await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK);
  } catch {
    return false;
  }
}

export async function ensureLocationTask() {
  if (Platform.OS === "web") return;
  if (await isLocationTaskRunning()) return;

  await Location.startLocationUpdatesAsync(LOCATION_TASK, {
    // High dá erro de ~10 m, bom pra somar km sem exagerar na bateria
    accuracy: Location.Accuracy.High,
    timeInterval: 15_000,
    distanceInterval: 25,
    pausesUpdatesAutomatically: false,
    // em segundo plano o sistema agrupa atualizações e economiza bateria
    deferredUpdatesInterval: 30_000,
    deferredUpdatesDistance: 60,
    activityType: Location.ActivityType.AutomotiveNavigation,
    foregroundService: {
      notificationTitle: "No Corre! contando seus km",
      notificationBody: "detectando viagens de moto em segundo plano",
      notificationColor: "#3DFF8B",
    },
  });
}

export async function stopLocationTask() {
  if (Platform.OS === "web") return;
  try {
    if (await isLocationTaskRunning()) {
      await Location.stopLocationUpdatesAsync(LOCATION_TASK);
    }
  } catch {
    // task ainda não registrada
  }
}

/** para o GPS só quando nem o posto nem as viagens estão ligados */
export async function stopLocationTaskIfIdle() {
  const [fuel, trip] = await Promise.all([
    AsyncStorage.getItem(FUEL_ENABLED_KEY),
    AsyncStorage.getItem(TRIP_ENABLED_KEY),
  ]);
  if (fuel !== "1" && trip !== "1") await stopLocationTask();
}

/** encerra o serviço antigo (antes da unificação) pra não ficar rodando dobrado */
export async function stopLegacyFuelTask() {
  if (Platform.OS === "web") return;
  try {
    const legacy = "corre-fuel-watch";
    if (await Location.hasStartedLocationUpdatesAsync(legacy)) {
      await Location.stopLocationUpdatesAsync(legacy);
    }
  } catch {
    // versão nova, nada a limpar
  }
}
