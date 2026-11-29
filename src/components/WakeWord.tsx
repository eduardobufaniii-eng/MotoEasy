import { useCallback, useEffect, useRef } from "react";
import { AppState, Platform } from "react-native";
import { usePathname, useRouter } from "expo-router";
import { useStore } from "@/lib/store";
import { speechModule } from "@/lib/useSpeech";
import { useToast } from "@/components/Toast";
import type { WakePhrase } from "@/lib/types";

/** depois de chamar pelo nome, 5s de silêncio executam o comando */
const SILENCE_MS = 5000;

const clean = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** variações que o reconhecimento costuma devolver */
const PHRASES: Record<WakePhrase, string[]> = {
  chefe: [
    "fala ai chefe",
    "fala ai xefe",
    "fala chefe",
    "oi chefe",
    "e ai chefe",
    "ei chefe",
    "fala a chefe",
  ],
  corre: ["oi corre", "ei corre", "fala corre", "oi corr", "e ai corre"],
  patrao: ["e ai patrao", "oi patrao", "fala patrao", "ei patrao"],
};

/** devolve o fim da frase-chave dentro do texto normalizado, ou -1 */
function wakeEnd(text: string, phrase: WakePhrase) {
  let end = -1;
  for (const p of PHRASES[phrase] ?? PHRASES.chefe) {
    const i = text.lastIndexOf(p);
    if (i >= 0 && i + p.length > end) end = i + p.length;
  }
  return end;
}

/**
 * Escuta contínua de mãos livres: chama “fala aí, chefe”, espera o comando e
 * executa depois de 5 segundos de silêncio. Fica desligada por padrão e pausa
 * sozinha quando o microfone já está sendo usado (bot/abastecer).
 */
export function WakeWord() {
  const { state } = useStore();
  const router = useRouter();
  const pathname = usePathname();
  const { show } = useToast();

  const enabled = state.settings.wakeWord;
  const phrase = state.settings.wakePhrase;
  const paused = pathname.startsWith("/bot") || pathname.startsWith("/abastecer");

  const enabledRef = useRef(enabled);
  const pausedRef = useRef(paused);
  const phraseRef = useRef<WakePhrase>(phrase);
  const runningRef = useRef(false);
  const blockedRef = useRef(false);
  const askingRef = useRef(false);
  const armedRef = useRef(false);
  const commandRef = useRef("");
  const baseRef = useRef("");
  const finalRef = useRef("");
  const interimRef = useRef("");
  const silenceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const restartRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const aliveRef = useRef(true);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);

  useEffect(() => {
    phraseRef.current = phrase;
  }, [phrase]);

  const stop = useCallback(() => {
    runningRef.current = false;
    try {
      speechModule()?.ExpoSpeechRecognitionModule?.stop?.();
    } catch {
      // módulo pode não existir no preview web
    }
  }, []);

  const clearSilence = useCallback(() => {
    if (silenceRef.current) {
      clearTimeout(silenceRef.current);
      silenceRef.current = null;
    }
  }, []);

  const clearRestart = useCallback(() => {
    if (restartRef.current) {
      clearTimeout(restartRef.current);
      restartRef.current = null;
    }
  }, []);

  const resetArmed = useCallback(() => {
    armedRef.current = false;
    commandRef.current = "";
    baseRef.current = "";
    clearSilence();
  }, [clearSilence]);

  const execute = useCallback(() => {
    clearSilence();
    if (!armedRef.current) return;
    const cmd = commandRef.current.trim();
    resetArmed();
    if (!cmd) return;
    // para o microfone antes de abrir o chat, pra não disputar o áudio
    stop();
    show("Anotado", "flash");
    router.push({ pathname: "/bot", params: { q: cmd } });
  }, [clearSilence, resetArmed, router, show, stop]);

  const scheduleSilence = useCallback(() => {
    clearSilence();
    silenceRef.current = setTimeout(() => execute(), SILENCE_MS);
  }, [clearSilence, execute]);

  const handleText = useCallback(
    (text: string) => {
      const t = clean(text);
      if (!t) return;

      if (!armedRef.current) {
        const end = wakeEnd(t, phraseRef.current);
        if (end < 0) return;
        armedRef.current = true;
        baseRef.current = "";
        commandRef.current = t.slice(end).trim();
        show("Estou ouvindo…", "mic-outline");
      } else {
        const end = wakeEnd(t, phraseRef.current);
        const current = end >= 0 ? t.slice(end).trim() : t;
        commandRef.current = [baseRef.current, current].filter(Boolean).join(" ").trim();
      }
      scheduleSilence();
    },
    [scheduleSilence, show]
  );

  const start = useCallback(async () => {
    const M = speechModule()?.ExpoSpeechRecognitionModule;
    if (
      !M ||
      Platform.OS === "web" ||
      !enabledRef.current ||
      pausedRef.current ||
      runningRef.current ||
      askingRef.current ||
      blockedRef.current
    ) {
      return;
    }
    askingRef.current = true;
    try {
      const perm = await M.requestPermissionsAsync?.();
      askingRef.current = false;
      if (perm && perm.granted === false) {
        blockedRef.current = true;
        return;
      }
      if (!enabledRef.current || pausedRef.current) return;
      finalRef.current = "";
      interimRef.current = "";
      runningRef.current = true;
      M.start({
        lang: "pt-BR",
        interimResults: true,
        continuous: true,
        maxAlternatives: 1,
        contextualStrings: [
          "fala aí chefe",
          "fala aí patrão",
          "oi corre",
          "iFood",
          "99Food",
          "Keeta",
          "Uber",
          "gasolina",
          "álcool",
          "abasteci",
          "reais",
          "litros",
          "odômetro",
          "rodei",
        ],
      });
    } catch {
      askingRef.current = false;
      runningRef.current = false;
    }
  }, []);

  const scheduleRestart = useCallback(() => {
    clearRestart();
    restartRef.current = setTimeout(() => {
      if (!aliveRef.current || !enabledRef.current || pausedRef.current || blockedRef.current) return;
      finalRef.current = "";
      interimRef.current = "";
      if (armedRef.current) baseRef.current = commandRef.current;
      void start();
    }, 400);
  }, [clearRestart, start]);

  // liga/desliga conforme a configuração, a tela atual e a permissão
  useEffect(() => {
    enabledRef.current = enabled;
    pausedRef.current = paused;

    if (!enabled || paused) {
      clearRestart();
      resetArmed();
      stop();
      return;
    }

    blockedRef.current = false;
    void start();

    return () => {
      clearRestart();
      clearSilence();
      stop();
    };
  }, [enabled, paused, start, stop, clearRestart, clearSilence, resetArmed]);

  // microfone não pode rodar com o app em segundo plano
  useEffect(() => {
    const sub = AppState.addEventListener("change", (next) => {
      if (next === "active") {
        if (enabledRef.current && !pausedRef.current) void start();
      } else {
        stop();
        clearRestart();
      }
    });
    return () => sub.remove();
  }, [start, stop, clearRestart]);

  useEffect(() => {
    const M = speechModule()?.ExpoSpeechRecognitionModule;
    if (!M || Platform.OS === "web") return;

    const subs = [
      M.addListener("result", (e: any) => {
        const t = e?.results?.[0]?.transcript ?? "";
        if (!t) return;
        if (e.isFinal) {
          finalRef.current = [finalRef.current, t].filter(Boolean).join(" ");
          interimRef.current = "";
        } else {
          interimRef.current = t;
        }
        handleText([finalRef.current, interimRef.current].filter(Boolean).join(" "));
      }),
      M.addListener("end", () => {
        runningRef.current = false;
        if (enabledRef.current && !pausedRef.current && !blockedRef.current) scheduleRestart();
      }),
      M.addListener("error", (e: any) => {
        runningRef.current = false;
        const code = e?.error;
        if (code === "not-allowed" || code === "service-not-allowed") {
          blockedRef.current = true;
          return;
        }
        if (enabledRef.current && !pausedRef.current) scheduleRestart();
      }),
    ];

    return () => {
      subs.forEach((s: any) => s?.remove?.());
    };
  }, [handleText, scheduleRestart]);

  useEffect(() => {
    return () => {
      clearSilence();
      clearRestart();
    };
  }, [clearSilence, clearRestart]);

  return null;
}
