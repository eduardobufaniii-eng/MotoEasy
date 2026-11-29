import { Platform } from "react-native";
import { requireNativeModule } from "expo-modules-core";

export type ForegroundAppInfo = {
  packageName: string;
  label: string;
  /** timestamp em ms de quando o app veio para a frente */
  since: number;
};

type ForegroundAppNativeModule = {
  hasUsageAccess(): boolean;
  openUsageAccessSettings(): boolean;
  getForegroundApp(): ForegroundAppInfo | null;
  getRecentApps?(): ForegroundAppInfo[];
};

let native: ForegroundAppNativeModule | null = null;
try {
  native = requireNativeModule<ForegroundAppNativeModule>("ForegroundApp");
} catch {
  native = null;
}

/** Só o Android expõe o histórico de apps usados. */
export const isForegroundAppSupported = Platform.OS === "android" && native !== null;

export function hasUsageAccess(): boolean {
  if (!isForegroundAppSupported) return false;
  try {
    return native!.hasUsageAccess();
  } catch {
    return false;
  }
}

export function openUsageAccessSettings(): boolean {
  if (!isForegroundAppSupported) return false;
  try {
    return native!.openUsageAccessSettings();
  } catch {
    return false;
  }
}

export function getForegroundApp(): ForegroundAppInfo | null {
  if (!isForegroundAppSupported) return null;
  try {
    const info = native!.getForegroundApp();
    if (!info || !info.packageName) return null;
    return info;
  } catch {
    return null;
  }
}

/** Vários apps recentes, do mais novo para o mais antigo. */
export function getRecentApps(): ForegroundAppInfo[] {
  if (!isForegroundAppSupported) return [];
  try {
    const list = native!.getRecentApps?.();
    if (!Array.isArray(list)) return [];
    return list.filter((x) => x && x.packageName);
  } catch {
    return [];
  }
}
