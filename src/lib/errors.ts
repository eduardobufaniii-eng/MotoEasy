import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";

const KEY = "corre.errors.v1";
const MAX = 30;

export type ErrorEntry = {
  id: string;
  at: string;
  message: string;
  stack?: string;
  where: string;
  platform: string;
};

const uid = () =>
  Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);

export async function captureError(error: unknown, where = "app") {
  try {
    const message =
      error instanceof Error
        ? error.message
        : typeof error === "string"
          ? error
          : (() => {
              try {
                return JSON.stringify(error);
              } catch {
                return String(error);
              }
            })();
    const entry: ErrorEntry = {
      id: uid(),
      at: new Date().toISOString(),
      message: message.slice(0, 500),
      stack: error instanceof Error ? error.stack?.slice(0, 2000) : undefined,
      where,
      platform: Platform.OS,
    };
    const current = await readErrors();
    const next = [entry, ...current].slice(0, MAX);
    await AsyncStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // se nem o log funcionar, não derruba o app por isso
  }
}

export async function readErrors(): Promise<ErrorEntry[]> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ErrorEntry[]) : [];
  } catch {
    return [];
  }
}

export async function clearErrors() {
  await AsyncStorage.removeItem(KEY);
}

let installed = false;

/** Liga o registro global uma única vez. */
export function installErrorHandlers() {
  if (installed) return;
  installed = true;

  const g = globalThis as any;
  if (g.ErrorUtils?.setGlobalHandler) {
    const previous = g.ErrorUtils.getGlobalHandler?.();
    g.ErrorUtils.setGlobalHandler((error: unknown, isFatal?: boolean) => {
      void captureError(error, isFatal ? "erro fatal" : "erro global");
      previous?.(error, isFatal);
    });
  }

  if (typeof window !== "undefined" && window.addEventListener) {
    window.addEventListener("error", (event) => {
      void captureError(event.error ?? event.message, "erro na tela");
    });
    window.addEventListener("unhandledrejection", (event) => {
      void captureError(event.reason, "promessa rejeitada");
    });
  }
}
