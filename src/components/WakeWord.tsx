import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Animated, AppState, Platform, View } from "react-native";
import { usePathname, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useStore } from "@/lib/store";
import { isMicBusy, onMicBusy, speechModule } from "@/lib/useSpeech";
import { pickBestTranscript } from "@/lib/speechFix";
import { getListening, setListening, subscribeListening } from "@/lib/listening";
import { useToast } from "@/components/Toast";
import { T } from "@/components/ui";
import { useTheme } from "@/lib/theme";
import type { WakePhrase } from "@/lib/types";

/** depois de chamar pelo nome, 2,5s de silêncio executam o comando */
const SILENCE_MS = 2500;
/** quanto tempo o aviso “te escutando” fica na tela antes de ouvir o nome */
const HINT_MS = 1600;

const tap = (style: Haptics.ImpactFeedbackStyle) => {
  if (Platform.OS === "web") return;
  Haptics.impactAsync(style).catch(() => {});
};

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
    "fala ai chefi",
    "fala ai cheve",
    "falai chefe",
    "fala chefe",
    "oi chefe",
    "e ai chefe",
    "eai chefe",
    "ei chefe",
    "opa chefe",
    "fala a chefe",
  ],
  corre: [
    "oi corre",
    "ei corre",
    "fala corre",
    "oi corr",
    "e ai corre",
    "eai corre",
    "opa corre",
  ],
  patrao: [
    "e ai patrao",
    "eai patrao",
    "oi patrao",
    "fala patrao",
    "ei patrao",
    "opa patrao",
  ],
};

const GREETINGS = ["fala", "falai", "falaa", "oi", "ei", "eai", "opa", "alo", "ola"];

/** o que o reconhecimento costuma escrever no lugar do nome */
const TARGETS: Record<WakePhrase, string[]> = {
  chefe: ["chefe", "chefi", "xefe", "xefi", "cheve", "chef"],
  corre: ["corre", "corr", "core", "kore"],
  patrao: ["patrao", "patra"],
};

/** devolve o fim da frase-chave dentro do texto normalizado, ou -1 */
function wakeEnd(text: string, phrase: WakePhrase) {
  let end = -1;
  for (const p of PHRASES[phrase] ?? PHRASES.chefe) {
    const i = text.lastIndexOf(p);
    if (i >= 0 && i + p.length > end) end = i + p.length;
  }
  if (end >= 0) return end;

  // tolerância para o que o reconhecimento costuma escrever errado
  const words = text.split(" ");
  const targets = TARGETS[phrase] ?? TARGETS.chefe;
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (!targets.some((t) => w === t || w.startsWith(t))) continue;
    const before = words.slice(Math.max(0, i - 3), i);
    const called = before.some((g) => GREETINGS.includes(g)) || (i === 0 && w === targets[0]);
    if (!called) continue;
    end = words.slice(0, i + 1).join(" ").length;
  }
  return end;
}

/** Cartão que mostra, ao vivo, o que o microfone está entendendo. */
function ListeningPill({ text, hint }: { text: string; hint: boolean }) {
  const { c } = useTheme();
  const [pulse] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 520, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 520, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  const scale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.14] });
  const opacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1] });

  return (
    <View
      pointerEvents="none"
      style={{ position: "absolute", left: 12, right: 12, bottom: 92, zIndex: 50 }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
          backgroundColor: c.panel,
          borderWidth: 1,
          borderColor: c.accent + (hint ? "44" : "99"),
          borderRadius: 20,
          paddingVertical: 13,
          paddingHorizontal: 14,
          elevation: 10,
          shadowColor: "#000",
          shadowOpacity: 0.4,
          shadowRadius: 16,
          shadowOffset: { width: 0, height: 7 },
        }}
      >
        <Animated.View
          style={{
            width: 44,
            height: 44,
            borderRadius: 22,
            backgroundColor: hint ? c.panel2 : c.accent,
            borderWidth: hint ? 1 : 0,
            borderColor: c.accent + "66",
            alignItems: "center",
            justifyContent: "center",
            transform: [{ scale }],
            opacity: hint ? 0.9 : opacity,
          }}
        >
          <Ionicons name="mic" size={21} color={hint ? c.accent : "#06130B"} />
        </Animated.View>

        <View style={{ flex: 1 }}>
          <T size={12.5} weight="semi" color={c.accent}>
            {hint ? "Te escutando…" : "Estou ouvindo…"}
          </T>
          <T
            size={12}
            color={text ? c.text : c.muted}
            numberOfLines={2}
            style={{ marginTop: 2, lineHeight: 17 }}
          >
            {text || (hint ? "Chama “Fala aí, chefe”." : "Pode falar o comando.")}
          </T>
          {!hint ? (
            <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 3, marginTop: 7 }}>
              {[7, 12, 9, 15, 8, 13, 6].map((h, i) => (
                <Animated.View
                  key={i}
                  style={{
                    width: 3,
                    height: h,
                    borderRadius: 2,
                    backgroundColor: c.accent,
                    opacity: pulse.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0.35 + (i % 3) * 0.12, 0.95 - (i % 2) * 0.2],
                    }),
                  }}
                />
              ))}
            </View>
          ) : null}
        </View>

        <T
          size={9.5}
          color={c.muted2}
          style={{ maxWidth: 74, textAlign: "right", lineHeight: 13 }}
        >
          {hint ? "Aguardo o nome" : "Pare de falar que eu envio"}
        </T>
      </View>
    </View>
  );
}

/**
 * Escuta contínua de mãos livres: chama “fala aí, chefe”, espera o comando e
 * executa depois de 2,5 segundos de silêncio. Fica desligada por padrão e pausa
 * sozinha quando outra tela está usando o microfone (bot, abastecer, voz).
 */
export function WakeWord() {
  const { state } = useStore();
  const router = useRouter();
  const pathname = usePathname();
  const { show } = useToast();

  const enabled = state.settings.wakeWord;
  const phrase = state.settings.wakePhrase;
  const [micBusy, setMicBusy] = useState(isMicBusy);
  const listening = useSyncExternalStore(subscribeListening, getListening);
  const paused =
    micBusy || pathname.startsWith("/bot") || pathname.startsWith("/abastecer");

  useEffect(() => onMicBusy(setMicBusy), []);

  const enabledRef = useRef(enabled);
  const pausedRef = useRef(paused);
  const phraseRef = useRef<WakePhrase>(phrase);
  const runningRef = useRef(false);
  const blockedRef = useRef(false);
  const warnedRef = useRef(false);
  const permWarnedRef = useRef(false);
  const askingRef = useRef(false);
  const stopIntentRef = useRef(false);
  const failRef = useRef(0);
  const armedRef = useRef(false);
  const hintRef = useRef(false);
  const commandRef = useRef("");
  const baseRef = useRef("");
  const finalRef = useRef("");
  const interimRef = useRef("");
  const lastTextRef = useRef("");
  const silenceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hintTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const restartRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startRef = useRef<() => void>(() => {});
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
    stopIntentRef.current = true;
    runningRef.current = false;
    const M = speechModule()?.ExpoSpeechRecognitionModule;
    try {
      if (M?.abort) M.abort();
      else M?.stop?.();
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

  const clearHint = useCallback(() => {
    if (hintTimerRef.current) {
      clearTimeout(hintTimerRef.current);
      hintTimerRef.current = null;
    }
  }, []);

  const resetArmed = useCallback(() => {
    armedRef.current = false;
    hintRef.current = false;
    commandRef.current = "";
    baseRef.current = "";
    finalRef.current = "";
    interimRef.current = "";
    lastTextRef.current = "";
    setListening(false);
    clearSilence();
    clearHint();
  }, [clearSilence, clearHint]);

  const execute = useCallback(() => {
    clearSilence();
    if (!armedRef.current) return;
    const cmd = commandRef.current.trim();
    resetArmed();
    if (!cmd) return;
    // para o microfone antes de abrir o chat, pra não disputar o áudio
    stop();
    tap(Haptics.ImpactFeedbackStyle.Light);
    show("Anotado", "flash");
    router.push({ pathname: "/bot", params: { q: cmd } });
  }, [clearSilence, resetArmed, router, show, stop]);

  const scheduleSilence = useCallback(() => {
    clearSilence();
    silenceRef.current = setTimeout(() => execute(), SILENCE_MS);
  }, [clearSilence, execute]);

  const handleText = useCallback(
    (text: string, alts?: string[]) => {
      if (!enabledRef.current || pausedRef.current) return;
      let t = clean(text);
      if (!t) return;

      if (!armedRef.current) {
        let end = wakeEnd(t, phraseRef.current);
        // às vezes a frase de chamada só aparece em outra alternativa
        if (end < 0 && alts && alts.length > 1) {
          for (const alt of alts) {
            const a = clean(alt);
            const found = wakeEnd(a, phraseRef.current);
            if (found >= 0) {
              t = a;
              end = found;
              break;
            }
          }
        }
        if (end < 0) {
          // feedback instantâneo: o reconhecedor já entendeu o começo da chamada
          const words = t.split(" ");
          const maybe = hintRef.current
            ? words.length <= 4
            : words.length <= 3 && GREETINGS.includes(words[0]);
          if (maybe) {
            if (!hintRef.current) {
              hintRef.current = true;
              tap(Haptics.ImpactFeedbackStyle.Light);
            }
            setListening(false, t, true);
            clearHint();
            hintTimerRef.current = setTimeout(() => {
              if (hintRef.current && !armedRef.current) {
                hintRef.current = false;
                setListening(false);
              }
            }, HINT_MS);
          } else if (hintRef.current) {
            hintRef.current = false;
            clearHint();
            setListening(false);
          }
          return;
        }
        hintRef.current = false;
        clearHint();
        armedRef.current = true;
        baseRef.current = "";
        commandRef.current = t.slice(end).trim();
        tap(Haptics.ImpactFeedbackStyle.Medium);
        show("Estou ouvindo…", "mic-outline");
      } else {
        const end = wakeEnd(t, phraseRef.current);
        const current = end >= 0 ? t.slice(end).trim() : t;
        commandRef.current = [baseRef.current, current].filter(Boolean).join(" ").trim();
      }

      setListening(true, commandRef.current);

      // só reinicia o relógio do silêncio quando entrou palavra nova
      if (t !== lastTextRef.current || !silenceRef.current) {
        lastTextRef.current = t;
        scheduleSilence();
      }
    },
    [scheduleSilence, show, clearHint]
  );

  const start = useCallback(async () => {
    const M = speechModule()?.ExpoSpeechRecognitionModule;
    if (!M) {
      if (enabledRef.current && !pausedRef.current && !warnedRef.current) {
        warnedRef.current = true;
        show("A escuta só roda no celular com o app instalado.", "phone-portrait-outline");
      }
      return;
    }
    if (typeof M.isRecognitionAvailable === "function" && !M.isRecognitionAvailable()) {
      if (enabledRef.current && !pausedRef.current && !warnedRef.current) {
        warnedRef.current = true;
        show("Este aparelho não tem reconhecimento de voz.", "alert-circle");
      }
      return;
    }
    if (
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
      const before = await M.getPermissionsAsync?.();
      let granted = before?.granted;
      if (!granted && before?.canAskAgain !== false) {
        const asked = await M.requestPermissionsAsync?.();
        granted = asked?.granted;
      }
      askingRef.current = false;

      if (granted === false) {
        blockedRef.current = true;
        if (!permWarnedRef.current) {
          permWarnedRef.current = true;
          show("Libere o microfone e o reconhecimento de voz nos ajustes do celular.", "alert-circle");
        }
        return;
      }
      if (!enabledRef.current || pausedRef.current) return;

      stopIntentRef.current = false;
      finalRef.current = "";
      interimRef.current = "";
      lastTextRef.current = "";
      runningRef.current = true;
      M.start({
        lang: "pt-BR",
        interimResults: true,
        continuous: true,
        maxAlternatives: 5,
        // ajuda a reconhecer a frase curta de chamada
        iosTaskHint: "dictation",
        androidIntentOptions: { EXTRA_LANGUAGE_MODEL: "free_form" },
        contextualStrings: [
          "fala aí chefe",
          "fala aí patrão",
          "oi corre",
          "iFood",
          "99Food",
          "Keeta",
          "Uber",
          "Rappi",
          "Loggi",
          "gasolina",
          "álcool",
          "etanol",
          "abasteci",
          "gastei",
          "ganhei",
          "paguei",
          "recebi",
          "reais",
          "litros",
          "odômetro",
          "quilômetros",
          "rodei",
          "reserva",
          "meta",
          "turno",
          "conta",
          "documento",
          "manutenção",
        ],
      });
    } catch {
      askingRef.current = false;
      runningRef.current = false;
      if (restartRef.current) clearTimeout(restartRef.current);
      restartRef.current = setTimeout(() => {
        if (aliveRef.current && enabledRef.current && !pausedRef.current && !blockedRef.current) {
          void startRef.current();
        }
      }, 1200);
    }
  }, [show]);

  useEffect(() => {
    startRef.current = start;
  }, [start]);

  const scheduleRestart = useCallback(() => {
    clearRestart();
    if (!aliveRef.current || !enabledRef.current || pausedRef.current || blockedRef.current) return;
    if (stopIntentRef.current) return;
    // volta a escutar quase na hora; só espera mais se estiver falhando
    const delay = failRef.current === 0 ? 60 : Math.min(6000, 400 * 2 ** failRef.current);
    restartRef.current = setTimeout(() => {
      if (!aliveRef.current || !enabledRef.current || pausedRef.current || blockedRef.current) return;
      finalRef.current = "";
      interimRef.current = "";
      lastTextRef.current = "";
      if (armedRef.current) baseRef.current = commandRef.current;
      void startRef.current();
    }, delay);
  }, [clearRestart]);

  // liga/desliga conforme a configuração, a tela atual e o microfone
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
    warnedRef.current = false;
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
        // o usuário pode ter liberado o microfone nos ajustes enquanto estava fora
        blockedRef.current = false;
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
    if (!M) return;

    const subs = [
      M.addListener("start", () => {
        runningRef.current = true;
        failRef.current = 0;
      }),
      M.addListener("result", (e: any) => {
        const alts = (e?.results ?? [])
          .map((r: any) => String(r?.transcript ?? ""))
          .filter(Boolean);
        const t = e.isFinal ? pickBestTranscript(alts) : (alts[0] ?? "");
        if (!t) return;
        if (e.isFinal) {
          finalRef.current = [finalRef.current, t].filter(Boolean).join(" ");
          interimRef.current = "";
        } else {
          interimRef.current = t;
        }
        handleText([finalRef.current, interimRef.current].filter(Boolean).join(" "), alts);
      }),
      M.addListener("end", () => {
        runningRef.current = false;
        if (enabledRef.current && !pausedRef.current && !blockedRef.current) scheduleRestart();
      }),
      M.addListener("error", (e: any) => {
        runningRef.current = false;
        const code = e?.error;
        if (code === "aborted") return;
        if (code === "not-allowed" || code === "service-not-allowed") {
          blockedRef.current = true;
          return;
        }
        failRef.current += 1;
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
      clearHint();
      clearRestart();
    };
  }, [clearSilence, clearHint, clearRestart]);

  return listening.armed || listening.hint ? (
    <ListeningPill text={listening.text} hint={!listening.armed} />
  ) : null;
}
