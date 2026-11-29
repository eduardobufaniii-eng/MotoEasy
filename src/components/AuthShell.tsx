import React from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTheme } from "@/lib/theme";
import { T } from "./ui";
import { AppIcon } from "./AppIcon";

export function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  const { c } = useTheme();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={{ flexGrow: 1, padding: 22, justifyContent: "center" }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={{ width: "100%", maxWidth: 420, alignSelf: "center" }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 30 }}>
              <AppIcon
                size={42}
                radius={13}
                style={{
                  shadowColor: c.accent,
                  shadowOpacity: 0.45,
                  shadowRadius: 14,
                  shadowOffset: { width: 0, height: 4 },
                  elevation: 6,
                }}
              />
              <T size={26} weight="displayHeavy" style={{ letterSpacing: -1 }}>
                No Corre!
              </T>
            </View>

            <T size={30} weight="displayHeavy" style={{ letterSpacing: -1 }}>
              {title}
            </T>
            <T size={13} color={c.muted} style={{ marginTop: 6, lineHeight: 20 }}>
              {subtitle}
            </T>

            <View style={{ marginTop: 26, gap: 14 }}>{children}</View>
            {footer ? <View style={{ marginTop: 22 }}>{footer}</View> : null}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
