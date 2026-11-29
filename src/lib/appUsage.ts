import { useCallback, useEffect, useState } from "react";
import { AppState } from "react-native";
import {
  getForegroundApp,
  getRecentApps,
  hasUsageAccess,
  isForegroundAppSupported,
  openUsageAccessSettings,
} from "../../modules/foreground-app";
import { WATCH_APPS } from "./types";

/** Apps de entrega conhecidos: pacote ou nome do app. */
const DELIVERY_PACKAGES: { match: RegExp; platform: string }[] = [
  { match: /ifood/i, platform: "iFood" },
  { match: /(^|\.)taxis99|99food|99app|didichuxing|didi/i, platform: "99Food" },
  { match: /keeta|meituan/i, platform: "Keeta" },
  { match: /ubercab|ubereats|uber\.eats/i, platform: "Uber" },
  { match: /rappi/i, platform: "Rappi" },
  { match: /loggi/i, platform: "Loggi" },
];

export type DetectedApp = {
  /** nome usado no app: iFood, Uber, 99Food... */
  platform: string;
  /** nome que aparece no celular */
  label: string;
  packageName: string;
  /** quando veio para a frente (ms) */
  since: number;
  /** minutos desde que veio para a frente */
  minutesAgo: number;
};

/** Quanto tempo depois de sair do app ainda vale considerar que ele estava aberto. */
const FRESH_MINUTES = 90;

export function platformForApp(packageName: string, label = ""): string | null {
  const hay = `${packageName} ${label}`;
  const found = DELIVERY_PACKAGES.find((d) => d.match.test(hay));
  if (found) return found.platform;
  return WATCH_APPS.find((app) => label.toLowerCase().includes(app.toLowerCase())) ?? null;
}

/**
 * Lê o último app de entrega que esteve em primeiro plano.
 * Só funciona no Android e com o "Acesso ao uso" liberado.
 *
 * Olha os últimos apps, não só o último: quem volta pra casa (tela inicial)
 * antes de abrir o No Corre continua com o iFood sendo reconhecido.
 */
export function readDeliveryApp(): DetectedApp | null {
  if (!isForegroundAppSupported || !hasUsageAccess()) return null;

  const recent = getRecentApps();
  const candidates = recent.length > 0 ? recent : [getForegroundApp()].filter(Boolean);

  for (const info of candidates) {
    if (!info) continue;
    const platform = platformForApp(info.packageName, info.label);
    if (!platform) continue;

    const minutesAgo = Math.max(0, Math.round((Date.now() - info.since) / 60000));
    if (minutesAgo > FRESH_MINUTES) continue;

    return {
      platform,
      label: info.label,
      packageName: info.packageName,
      since: info.since,
      minutesAgo,
    };
  }
  return null;
}

export type RecentApp = {
  label: string;
  packageName: string;
  minutesAgo: number;
};

/** Apps recentes (para diagnóstico na tela de turnos). */
export function readRecentApps(): RecentApp[] {
  if (!isForegroundAppSupported || !hasUsageAccess()) return [];
  return getRecentApps()
    .slice(0, 8)
    .map((info) => ({
      label: info.label,
      packageName: info.packageName,
      minutesAgo: Math.max(0, Math.round((Date.now() - info.since) / 60000)),
    }));
}

export function usageAccessGranted(): boolean {
  return isForegroundAppSupported && hasUsageAccess();
}

export function askUsageAccess(): boolean {
  return openUsageAccessSettings();
}

export function useForegroundApp(enabled = true) {
  const [app, setApp] = useState<DetectedApp | null>(null);
  const [access, setAccess] = useState(() => usageAccessGranted());
  const [recent, setRecent] = useState<RecentApp[]>([]);

  const refresh = useCallback(() => {
    const ok = usageAccessGranted();
    setAccess(ok);
    setRecent(ok ? readRecentApps() : []);
    setApp(enabled ? readDeliveryApp() : null);
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;
    // lê depois do primeiro render, sem setState sincrono dentro do efeito
    const first = setTimeout(refresh, 0);
    const sub = AppState.addEventListener("change", (next) => {
      if (next === "active") refresh();
    });
    return () => {
      clearTimeout(first);
      sub.remove();
    };
  }, [enabled, refresh]);

  return {
    app: enabled ? app : null,
    access,
    recent,
    refresh,
    supported: isForegroundAppSupported,
  };
}

/** Texto curto para mostrar na tela. */
export function agoText(minutes: number): string {
  if (minutes <= 0) return "agora";
  if (minutes === 1) return "há 1 minuto";
  if (minutes < 60) return `há ${minutes} minutos`;
  const hours = Math.round(minutes / 60);
  return hours === 1 ? "há 1 hora" : `há ${hours} horas`;
}
