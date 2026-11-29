import React from "react";
import { Image, View } from "react-native";
import { useTheme } from "@/lib/theme";

/**
 * Avatar do Piloto: o capacete da marca em um círculo escuro.
 * O PNG é transparente e já vem recortado (assets/pilot-helmet.png).
 */
export function PilotAvatar({ size = 38 }: { size?: number }) {
  const { c } = useTheme();
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: "#080D0A",
        borderWidth: 1,
        borderColor: c.accent + "33",
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
      }}
    >
      <Image
        source={require("../../assets/pilot-helmet.png")}
        style={{ width: size * 0.9, height: size * 0.9 }}
        resizeMode="contain"
      />
    </View>
  );
}
