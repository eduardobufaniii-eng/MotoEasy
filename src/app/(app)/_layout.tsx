import React from "react";
import { Tabs } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/lib/auth";
import { useTheme } from "@/lib/theme";
import { useStore } from "@/lib/store";
import { F } from "@/components/ui";
import { WakeWord } from "@/components/WakeWord";
import { AppWatch } from "@/components/AppWatch";
import { SafeModeProvider } from "@/components/SafeMode";

export default function AppLayout() {
  const { session } = useAuth();
  // O store só existe depois da sessão. Sem esta separação, o layout das abas
  // é montado antes do provider durante o carregamento inicial.
  if (!session) return null;
  return <AppTabs />;
}

function AppTabs() {
  const { state } = useStore();
  const { c, large } = useTheme();
  const insets = useSafeAreaInsets();
  const personal = state.settings.mode === "pessoal";

  const tab = (
    name: string,
    title: string,
    icon: keyof typeof Ionicons.glyphMap,
    active: keyof typeof Ionicons.glyphMap
  ) => (
    <Tabs.Screen
      name={name}
      options={{
        title,
        tabBarIcon: ({ color, focused }) => (
          <Ionicons
            name={focused ? active : icon}
            size={20}
            color={(color as string) ?? c.muted2}
          />
        ),
      }}
    />
  );

  // rota acessível por router.push, mas sem botão na barra de abas
  const hidden = (name: string) => (
    <Tabs.Screen
      name={name}
      options={{
        tabBarButton: () => null,
        tabBarItemStyle: { display: "none" },
      }}
    />
  );

  return (
    <SafeModeProvider>
      <AppWatch />
      <WakeWord />
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarHideOnKeyboard: true,
          tabBarStyle: {
            backgroundColor: c.panel,
            borderTopColor: c.line,
            borderTopWidth: 1,
            height: 66 + insets.bottom,
            paddingTop: 8,
            paddingBottom: insets.bottom + 8,
          },
          tabBarActiveTintColor: c.accent,
          tabBarInactiveTintColor: c.muted2,
          tabBarLabelStyle: {
            fontFamily: F.semi,
            fontSize: large ? 10.5 : 9.5,
            lineHeight: 13,
            letterSpacing: 0.1,
          },
          tabBarItemStyle: { paddingVertical: 0 },
        }}
      >
        {tab("index", "Painel", "home-outline", "home")}
        {personal ? hidden("turnos") : tab("turnos", "Turnos", "time-outline", "time")}
        {tab("grana", personal ? "Finanças" : "Grana", "wallet-outline", "wallet")}
        {tab("moto", "Moto", "construct-outline", "construct")}
        {tab("mais", "Mais", "grid-outline", "grid")}
        {/*
          No SDK 58, `href: null` esconde a aba mas também redireciona a rota
          pra primeira aba. Por isso escondemos o botão sem desligar a rota.
        */}
        {hidden("contas")}
        {hidden("combustivel")}
        {hidden("perto")}
        {hidden("viagens")}
        {hidden("config")}
        {hidden("documentos")}
        {hidden("servicos")}
        {hidden("relatorio")}
        {hidden("simulador")}
      </Tabs>
    </SafeModeProvider>
  );
}
