import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";

export type AccentId = "green" | "blue" | "purple" | "orange" | "pink" | "cyan";

export const ACCENTS: Record<AccentId, { name: string; accent: string; dim: string; soft: string }> = {
  green: { name: "Verde", accent: "#3DFF8B", dim: "#1FBF63", soft: "#7BFFB5" },
  blue: { name: "Azul", accent: "#4DA3FF", dim: "#1E6FD9", soft: "#8CC4FF" },
  purple: { name: "Roxo", accent: "#A78BFA", dim: "#7C3AED", soft: "#C4B5FD" },
  orange: { name: "Laranja", accent: "#FFA94D", dim: "#F97316", soft: "#FFC98A" },
  pink: { name: "Rosa", accent: "#FF6FB5", dim: "#DB2777", soft: "#FFA6CF" },
  cyan: { name: "Ciano", accent: "#34E0E0", dim: "#0E9F9F", soft: "#7BF0F0" },
};

export type Palette = {
  bg: string;
  panel: string;
  panel2: string;
  input: string;
  track: string;
  line: string;
  line2: string;
  text: string;
  muted: string;
  muted2: string;
  accent: string;
  accentDim: string;
  accentSoft: string;
  red: string;
  amber: string;
  blue: string;
  violet: string;
};

const DARK: Omit<Palette, "accent" | "accentDim" | "accentSoft"> = {
  bg: "#070A08",
  panel: "#0F1511",
  panel2: "#121A14",
  input: "#0A100C",
  track: "#18221B",
  line: "rgba(255,255,255,0.07)",
  line2: "rgba(255,255,255,0.13)",
  text: "#EAF7EE",
  muted: "#84968B",
  muted2: "#5A6A60",
  red: "#FF6B6B",
  amber: "#FFB020",
  blue: "#5AA9FF",
  violet: "#B388FF",
};

const LIGHT: Omit<Palette, "accent" | "accentDim" | "accentSoft"> = {
  bg: "#F2F6F3",
  panel: "#FFFFFF",
  panel2: "#FFFFFF",
  input: "#F2F6F3",
  track: "#E4ECE6",
  line: "rgba(10,25,16,0.07)",
  line2: "rgba(10,25,16,0.13)",
  text: "#0D1511",
  muted: "#5C6B62",
  muted2: "#93A198",
  red: "#D64545",
  amber: "#B7791F",
  blue: "#2563EB",
  violet: "#7C3AED",
};

type Ctx = {
  c: Palette;
  mode: "dark" | "light";
  accent: AccentId;
  /** letras maiores pra facilitar a leitura */
  large: boolean;
  setMode: (m: "dark" | "light") => void;
  setAccent: (a: AccentId) => void;
  setLarge: (v: boolean) => void;
};

const ThemeCtx = createContext<Ctx | null>(null);

const THEME_KEY = "corre.theme.v1";

export function ThemeProvider({
  children,
  initialMode = "dark",
  initialAccent = "green",
}: {
  children: React.ReactNode;
  initialMode?: "dark" | "light";
  initialAccent?: AccentId;
}) {
  const [theme, setTheme] = useState<{ mode: "dark" | "light"; accent: AccentId; large: boolean }>({
    mode: initialMode,
    accent: initialAccent,
    large: false,
  });
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(THEME_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          setTheme({
            mode: parsed.mode === "light" ? "light" : "dark",
            accent: ACCENTS[parsed.accent as AccentId] ? (parsed.accent as AccentId) : "green",
            large: parsed.large === true,
          });
        }
      } catch {
        // mantém o padrão
      }
      setHydrated(true);
    })();
  }, []);

  useEffect(() => {
    if (hydrated) void AsyncStorage.setItem(THEME_KEY, JSON.stringify(theme));
  }, [theme, hydrated]);

  const value = useMemo<Ctx>(() => {
    const base = theme.mode === "dark" ? DARK : LIGHT;
    const a = ACCENTS[theme.accent] ?? ACCENTS.green;
    return {
      c: { ...base, accent: a.accent, accentDim: a.dim, accentSoft: a.soft },
      mode: theme.mode,
      accent: theme.accent,
      large: theme.large,
      setMode: (mode) => setTheme((t) => ({ ...t, mode })),
      setAccent: (accent) => setTheme((t) => ({ ...t, accent })),
      setLarge: (large) => setTheme((t) => ({ ...t, large })),
    };
  }, [theme]);

  return <ThemeCtx.Provider value={value}>{children}</ThemeCtx.Provider>;
}

export function useTheme() {
  const ctx = useContext(ThemeCtx);
  if (!ctx) throw new Error("useTheme fora do ThemeProvider");
  return ctx;
}

export function useAccentOptions() {
  const { setAccent, accent } = useTheme();
  return useMemo(
    () =>
      (Object.keys(ACCENTS) as AccentId[]).map((id) => ({
        id,
        ...ACCENTS[id],
        active: id === accent,
        onPress: () => setAccent(id),
      })),
    [accent, setAccent]
  );
}

export const useStable = (fn: () => void) => fn;
