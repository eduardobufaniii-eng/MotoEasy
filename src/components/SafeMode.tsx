import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { Pressable, StyleProp, TextStyle } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { money, signedMoney } from "@/lib/format";
import { useStore } from "@/lib/store";
import { useTheme } from "@/lib/theme";
import { T } from "./ui";

type SafeCtx = {
  /** true quando os valores devem aparecer escondidos */
  hidden: boolean;
  /** mostra por 15 segundos */
  reveal: () => void;
  /** esconde de novo */
  hide: () => void;
  toggle: () => void;
};

const Ctx = createContext<SafeCtx>({
  hidden: false,
  reveal: () => {},
  hide: () => {},
  toggle: () => {},
});

export function SafeModeProvider({ children }: { children: React.ReactNode }) {
  const { state } = useStore();
  const [revealed, setRevealed] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const enabled = state.settings.safeMode === true;

  const clear = () => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
  };

  const hide = useCallback(() => {
    clear();
    setRevealed(false);
  }, []);

  const reveal = useCallback(() => {
    clear();
    setRevealed(true);
    timer.current = setTimeout(() => setRevealed(false), 15_000);
  }, []);

  useEffect(() => {
    clear();
  }, []);

  const hidden = enabled && !revealed;

  return (
    <Ctx.Provider value={{ hidden, reveal, hide, toggle: () => (hidden ? reveal() : hide()) }}>
      {children}
    </Ctx.Provider>
  );
}

export function useSafeMode() {
  return useContext(Ctx);
}

/** Devolve um formatador de dinheiro que respeita o modo segurança. */
export function useMoneyText() {
  const { hidden } = useSafeMode();
  return (value: number, signed = false) =>
    hidden ? "R$ ••••" : signed ? signedMoney(value) : money(value);
}

/** Texto de dinheiro que respeita o modo segurança. */
export function Money({
  value,
  size = 13.5,
  weight = "regular",
  color,
  style,
  signed,
  numberOfLines,
}: {
  value: number;
  size?: number;
  weight?: React.ComponentProps<typeof T>["weight"];
  color?: string;
  style?: StyleProp<TextStyle>;
  signed?: boolean;
  numberOfLines?: number;
}) {
  const { hidden } = useSafeMode();
  return (
    <T size={size} weight={weight} color={color} style={style} numberOfLines={numberOfLines}>
      {hidden ? "R$ ••••" : signed ? signedMoney(value) : money(value)}
    </T>
  );
}

/** Olho pra mostrar/esconder os valores sem sair da tela. */
export function SafeToggle({ size = 38, always = false }: { size?: number; always?: boolean }) {
  const { c } = useTheme();
  const { hidden, toggle, hide } = useSafeMode();
  const { state, updateSettings } = useStore();
  const enabled = state.settings.safeMode === true;
  if (!enabled && !always) return null;

  // com o modo desligado, o primeiro toque já esconde tudo
  const press = () => {
    if (!enabled) {
      updateSettings({ safeMode: true });
      hide();
      return;
    }
    toggle();
  };

  const showing = enabled && !hidden;

  return (
    <Pressable
      onPress={press}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={showing ? "Esconder valores" : "Mostrar valores"}
      style={({ pressed }) => ({
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: showing ? c.panel : c.accent + "18",
        borderWidth: 1,
        borderColor: showing ? c.line : c.accent + "66",
        alignItems: "center",
        justifyContent: "center",
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Ionicons
        name={showing ? "eye-outline" : "eye-off-outline"}
        size={Math.round(size * 0.46)}
        color={showing ? c.muted : c.accent}
      />
    </Pressable>
  );
}
