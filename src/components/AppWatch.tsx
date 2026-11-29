import { useEffect, useRef } from "react";
import { useStore } from "@/lib/store";
import { useToast } from "@/components/Toast";
import { useForegroundApp } from "@/lib/appUsage";

/**
 * Inicia o turno sozinho quando o entregador volta ao No Corre depois de usar
 * um app de entrega vigiado (iFood, 99Food, Uber...).
 */
export function AppWatch() {
  const { state, beginShift } = useStore();
  const { show } = useToast();

  const watching =
    state.settings.autoApp && state.settings.mode !== "pessoal" && !state.activeShift;

  const { app } = useForegroundApp(watching);
  const startedRef = useRef<string | null>(null);

  useEffect(() => {
    if (!watching || !app) return;
    if (!state.settings.watchApps.includes(app.platform)) return;
    // Um turno por app aberto: evita iniciar de novo a cada retorno à tela.
    const key = `${app.packageName}:${app.since}`;
    if (startedRef.current === key) return;

    const ok = beginShift("app", app.platform);
    if (ok) {
      startedRef.current = key;
      show(`Turno iniciado — ${app.platform} estava aberto.`, "play-circle");
    }
  }, [app, watching, state.settings.watchApps, beginShift, show]);

  return null;
}
