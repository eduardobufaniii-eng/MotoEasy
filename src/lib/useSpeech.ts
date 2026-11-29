import { useCallback, useEffect, useRef, useState } from "react";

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
  "abasteci",
  "reais",
  "litros",
  "odômetro",
];

export function useSpeech() {
  const [available] = useState(() => !!speechModule()?.ExpoSpeechRecognitionModule);
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [error, setError] = useState<string | null>(null);
  const finalRef = useRef("");

  useEffect(() => {
    const M = speechModule()?.ExpoSpeechRecognitionModule;
    if (!M) return;

    const subs = [
      M.addListener("start", () => setListening(true)),
      M.addListener("end", () => setListening(false)),
      M.addListener("result", (e: any) => {
        const t = e?.results?.[0]?.transcript ?? "";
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
      }),
    ];

    return () => {
      subs.forEach((s: any) => s?.remove?.());
    };
  }, []);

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
      M.start({
        lang: "pt-BR",
        interimResults: true,
        continuous: true,
        maxAlternatives: 1,
        contextualStrings: CONTEXT,
      });
      setListening(true);
    } catch {
      setError("Não consegui abrir o microfone.");
    }
  }, []);

  const stop = useCallback(() => {
    const M = speechModule()?.ExpoSpeechRecognitionModule;
    try {
      M?.stop?.();
    } catch {
      // ignore
    }
    setListening(false);
  }, []);

  const reset = useCallback(() => {
    finalRef.current = "";
    setTranscript("");
    setError(null);
    setListening(false);
  }, []);

  return { available, listening, transcript, error, start, stop, reset };
}
