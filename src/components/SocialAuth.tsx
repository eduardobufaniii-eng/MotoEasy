import React, { useState } from "react";
import { ActivityIndicator, Pressable, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useAuth, type SocialProvider } from "@/lib/auth";
import { useTheme } from "@/lib/theme";
import { Row, T } from "./ui";

type Def = {
  id: SocialProvider;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  bg: string;
  fg: string;
  border: string;
  iconColor: string;
};

const DEFS: Def[] = [
  {
    id: "google",
    label: "Continuar com Google",
    icon: "logo-google",
    bg: "#FFFFFF",
    fg: "#1B1B1B",
    border: "#FFFFFF",
    iconColor: "#4285F4",
  },
  {
    id: "facebook",
    label: "Continuar com Facebook",
    icon: "logo-facebook",
    bg: "#1877F2",
    fg: "#FFFFFF",
    border: "#1877F2",
    iconColor: "#FFFFFF",
  },
];

export function SocialAuth({ onError }: { onError?: (msg: string | null) => void }) {
  const { configured, signInWithProvider } = useAuth();
  const { c } = useTheme();
  const [busy, setBusy] = useState<SocialProvider | null>(null);

  if (!configured) return null;

  const press = async (id: SocialProvider) => {
    if (busy) return;
    onError?.(null);
    setBusy(id);
    const err = await signInWithProvider(id);
    setBusy(null);
    if (err) onError?.(err);
  };

  return (
    <View style={{ gap: 9 }}>
      {DEFS.map((d) => (
        <Pressable
          key={d.id}
          onPress={() => void press(d.id)}
          disabled={!!busy}
          style={({ pressed }) => ({
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            gap: 9,
            height: 50,
            borderRadius: 14,
            backgroundColor: d.bg,
            borderWidth: 1,
            borderColor: d.border,
            opacity: busy && busy !== d.id ? 0.45 : pressed ? 0.85 : 1,
          })}
        >
          {busy === d.id ? (
            <ActivityIndicator color={d.fg} size="small" />
          ) : (
            <Ionicons name={d.icon} size={19} color={d.iconColor} />
          )}
          <T size={13.5} weight="bold" color={d.fg}>
            {busy === d.id ? "Abrindo..." : d.label}
          </T>
        </Pressable>
      ))}
      <Row style={{ gap: 10, marginTop: 7, marginBottom: 1 }}>
        <View style={{ flex: 1, height: 1, backgroundColor: c.line }} />
        <T size={10} color={c.muted2}>
          Ou com email
        </T>
        <View style={{ flex: 1, height: 1, backgroundColor: c.line }} />
      </Row>
    </View>
  );
}
