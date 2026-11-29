import { useCallback, useEffect, useId, useRef, useState } from "react";
import { pickBestTranscript } from "./speechFix";

declare const require: (id: string) => any;

let cached: any = null;
let tried = false;

export function speechModule(): any {
  if (!tried) {
    tried = true;
    try {
      const mod = require("expo-speech-recognition");
      cached = mod && mod.ExpoSpeechRecognitionModule ? mod : null;
    } catch {
      cached = null;
    }
  }
  return cached;
}

/**
 * Um microfone por vez. Cada tela que grava segura o microfone e solta quando
 * termina; a escuta de mãos livres (“fala aí, chefe”) pausa enquanto isso.
 */
const micHolders = new Set<string>();
let micBusy = false;
const micSubs = new Set<(busy: boolean) => void>();

function emitMic() {
  const next = micHolders.size > 0;
  if (next === micBusy) return;
  micBusy = next;
  micSubs.forEach((fn) => fn(next));
}

export function holdMic(id: string) {
  micHolders.add(id);
  emitMic();
}

export function releaseMic(id: string) {
  micHolders.delete(id);
  emitMic();
}

export function isMicBusy() {
  return micBusy;
}

export function onMicBusy(fn: (busy: boolean) => void) {
  micSubs.add(fn);
  return () => {
    micSubs.delete(fn);
  };
}

const messageFor = (code?: string) => {
  switch (code) {
    case "not-allowed":
    case "service-not-allowed":
      return "Libere o microfone para usar a voz.";
    case "no-speech":
    case "speech-timeout":
      return "Não ouvi nada. Tente de novo.";
    case "network":
      return "A voz precisa de internet neste aparelho.";
    case "language-not-supported":
      return "Seu aparelho não tem reconhecimento em português.";
    default:
      return "Não consegui ouvir. Você pode digitar abaixo.";
  }
};

const CONTEXT = [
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
  "reserva",
  "meta",
  "turno",
  "conta",
  "documento",
  "manutenção",
];

export function useSpeech() {
  const [available] = useState(() => !!speechModule()?.ExpoSpeechRecognitionModule);
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [error, setError] = useState<string | null>(null);
  const finalRef = useRef("");
  const activeRef = useRef(false);
  const id = useId();

  useEffect(() => {
    const M = speechModule()?.ExpoSpeechRecognitionModule;
    if (!M) return;

    const subs = [
      M.addListener("start", () => {
        setListening(true);
        if (activeRef.current) holdMic(id);
      }),
      M.addListener("end", () => {
        setListening(false);
        activeRef.current = false;
        releaseMic(id);
      }),
      M.addListener("result", (e: any) => {
        const alts = (e?.results ?? [])
          .map((r: any) => String(r?.transcript ?? ""))
          .filter(Boolean);
        const t = e.isFinal ? pickBestTranscript(alts) : (alts[0] ?? "");
        if (!t) return;
        if (e.isFinal) {
          finalRef.current = (finalRef.current ? finalRef.current + " " : "") + t;
          setTranscript(finalRef.current);
        } else {
          setTranscript((finalRef.current ? finalRef.current + " " : "") + t);
        }
      }),
      M.addListener("error", (e: any) => {
        if (e?.error === "aborted") return;
        setError(messageFor(e?.error));
        setListening(false);
        activeRef.current = false;
        releaseMic(id);
      }),
    ];

    return () => {
      subs.forEach((s: any) => s?.remove?.());
      activeRef.current = false;
      releaseMic(id);
    };
  }, [id]);

  const start = useCallback(async () => {
    const M = speechModule()?.ExpoSpeechRecognitionModule;
    if (!M) {
      setError("Reconhecimento de voz indisponível aqui. Digite abaixo.");
      return;
    }
    try {
      const perm = await M.requestPermissionsAsync?.();
      if (perm && perm.granted === false) {
        setError("Libere o microfone para usar a voz.");
        return;
      }
      finalRef.current = "";
      setTranscript("");
      setError(null);
      activeRef.current = true;
      holdMic(id);
      M.start({
        lang: "pt-BR",
        interimResults: true,
        continuous: true,
        maxAlternatives: 5,
        contextualStrings: CONTEXT,
        iosTaskHint: "dictation",
        androidIntentOptions: {
          EXTRA_LANGUAGE_MODEL: "free_form",
        },
      });
      setListening(true);
    } catch {
      activeRef.current = false;
      releaseMic(id);
      setError("Não consegui abrir o microfone.");
    }
  }, [id]);

  const stop = useCallback(() => {
    const M = speechModule()?.ExpoSpeechRecognitionModule;
    try {
      M?.stop?.();
    } catch {
      // ignore
    }
    activeRef.current = false;
    releaseMic(id);
    setListening(false);
  }, [id]);

  const reset = useCallback(() => {
    finalRef.current = "";
    setTranscript("");
    setError(null);
    setListening(false);
  }, []);

  return { available, listening, transcript, error, start, stop, reset };
}
