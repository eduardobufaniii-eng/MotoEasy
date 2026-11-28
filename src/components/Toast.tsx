import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { Animated, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { T } from "./ui";
import { useTheme } from "@/lib/theme";

const ToastCtx = createContext<{ show: (msg: string, icon?: string) => void } | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const [msg, setMsg] = useState<string | null>(null);
  const [icon, setIcon] = useState<string>("checkmark-circle");
  const [opacity] = useState(() => new Animated.Value(0));
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const show = useCallback(
    (message: string, ic?: string) => {
      if (timer.current) clearTimeout(timer.current);
      setMsg(message);
      setIcon(ic ?? "checkmark-circle");
      opacity.setValue(0);
      Animated.timing(opacity, { toValue: 1, duration: 180, useNativeDriver: true }).start();
      timer.current = setTimeout(() => {
        Animated.timing(opacity, { toValue: 0, duration: 220, useNativeDriver: true }).start(() =>
          setMsg(null)
        );
      }, 2500);
    },
    [opacity]
  );

  useEffect(() => {
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  return (
    <ToastCtx.Provider value={{ show }}>
      {children}
      {msg ? (
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            bottom: Math.max(insets.bottom, 12) + 74,
            alignItems: "center",
          }}
        >
          <Animated.View
            style={{
              opacity,
              flexDirection: "row",
              alignItems: "center",
              gap: 8,
              backgroundColor: c.panel2,
              borderWidth: 1,
              borderColor: c.line2,
              paddingVertical: 10,
              paddingHorizontal: 14,
              borderRadius: 99,
              maxWidth: "88%",
            }}
          >
            <Ionicons name={icon as any} size={16} color={c.accent} />
            <T size={12.5} weight="semi" numberOfLines={2}>
              {msg}
            </T>
          </Animated.View>
        </View>
      ) : null}
    </ToastCtx.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastCtx);
  if (!ctx) throw new Error("useToast fora do ToastProvider");
  return ctx;
}
