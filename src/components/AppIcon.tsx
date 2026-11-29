import React from "react";
import { Image, StyleProp, View, ViewStyle } from "react-native";

/**
 * Marca do No Corre! — sempre o mesmo ícone do app (capacete), nunca um
 * desenho genérico. Use em boas-vindas, login e áreas "sobre o app".
 */
export function AppIcon({
  size = 62,
  radius,
  style,
}: {
  size?: number;
  radius?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const r = radius ?? Math.round(size * 0.3);
  return (
    <View
      style={[
        {
          width: size,
          height: size,
          borderRadius: r,
          overflow: "hidden",
          backgroundColor: "#000",
        },
        style,
      ]}
    >
      <Image
        source={require("../../assets/icon.png")}
        style={{ width: size, height: size }}
        resizeMode="cover"
        accessibilityLabel="Ícone do No Corre!"
      />
    </View>
  );
}
