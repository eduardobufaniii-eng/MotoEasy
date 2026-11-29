import React, { useCallback, useEffect, useRef, useState } from "react";
import { Platform, Pressable, Text, View } from "react-native";
import {
  Stack,
  router,
  useRootNavigationState,
  useRouter,
  useSegments,
  type ErrorBoundaryProps,
} from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { useFonts } from "expo-font";
import * as Notifications from "expo-notifications";
import * as SplashScreen from "expo-splash-screen";
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  Inter_800ExtraBold,
} from "@expo-google-fonts/inter";
import { Sora_600SemiBold, Sora_700Bold, Sora_800ExtraBold } from "@expo-google-fonts/sora";
import { ThemeProvider, useTheme } from "@/lib/theme";
import { AuthProvider, useAuth } from "@/lib/auth";
import { ToastProvider } from "@/components/Toast";
import { ConfirmProvider } from "@/components/Confirm";
import { initFuelWatch } from "@/lib/fuelWatch";
import { initTripWatch } from "@/lib/tripWatch";
import { StoreProvider, useStore } from "@/lib/store";
import { captureError, installErrorHandlers } from "@/lib/errors";

// Mantém a splash nativa até o app estar pronto — evita o flash branco na abertura
if (Platform.OS !== "web") {
  void SplashScreen.preventAutoHideAsync().catch(() => {});
  SplashScreen.setOptions({ duration: 220, fade: true });
}

function AuthGate() {
  const { session, loading, recovery } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    const inAuth = segments[0] === "(auth)";
    if (!session && !inAuth) router.replace("/entrar");
    else if (session && inAuth && !recovery) router.replace("/");
  }, [session, loading, segments, recovery, router]);

  return null;
}

function ScreenErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  React.useEffect(() => {
    void captureError(error, "tela");
  }, [error]);

  const voltar = () => {
    try {
      if (router.canGoBack()) router.back();
      else router.replace("/");
    } catch {
      // navegador ainda não montou
    }
  };

  return (
    <View
      style={{
        flex: 1,
        backgroundColor: "#070A08",
        alignItems: "center",
        justifyContent: "center",
        padding: 28,
        gap: 10,
      }}
    >
      <Text style={{ color: "#EAF2EC", fontSize: 17, fontWeight: "700", textAlign: "center" }}>
        Essa tela deu um problema
      </Text>
      <Text style={{ color: "#8FA79A", fontSize: 12, textAlign: "center", lineHeight: 18 }}>
        {error.message}
      </Text>
      <Pressable
        onPress={retry}
        style={({ pressed }) => ({
          marginTop: 8,
          borderRadius: 999,
          backgroundColor: "#3DFF8B",
          paddingHorizontal: 22,
          paddingVertical: 12,
          opacity: pressed ? 0.8 : 1,
        })}
      >
        <Text style={{ color: "#06130B", fontSize: 13, fontWeight: "700" }}>Tentar de novo</Text>
      </Pressable>
      <Pressable onPress={voltar} hitSlop={8} style={{ padding: 8 }}>
        <Text style={{ color: "#8FA79A", fontSize: 12 }}>Voltar ao painel</Text>
      </Pressable>
    </View>
  );
}

export const unstable_settings = {
  screenErrorBoundary: ScreenErrorBoundary,
};

function FuelNotifier() {
  const router = useRouter();
  const navState = useRootNavigationState();
  const { session, loading } = useAuth();
  const [pending, setPending] = useState<null | { key: string; data: any; action: string }>(null);
  const done = useRef<Set<string>>(new Set());

  const queue = useCallback((res: Notifications.NotificationResponse | null) => {
    const req = res?.notification?.request;
    const data = req?.content?.data as any;
    if (!req || !data) return;
    if (done.current.has(req.identifier)) return;
    setPending({ key: req.identifier, data, action: res?.actionIdentifier ?? "" });
  }, []);

  useEffect(() => {
    if (Platform.OS === "web") {
      // No preview web não existe notificação nativa; gatilho só para testar o fluxo
      if (__DEV__) {
        (globalThis as any).__simulateFuelNotification = (station = "Posto Ipiranga") => {
          setPending({ key: `dev-${Date.now()}`, data: { kind: "fuel", station }, action: "" });
        };
      }
      return () => {
        if (__DEV__) delete (globalThis as any).__simulateFuelNotification;
      };
    }

    void Notifications.getLastNotificationResponseAsync()
      .then((res) => queue(res))
      .catch(() => {});

    const sub = Notifications.addNotificationResponseReceivedListener(queue);
    return () => sub.remove();
  }, [queue]);

  // Só navega quando a sessão já carregou e o stack existe (evita tela preta no cold start)
  useEffect(() => {
    if (loading || !pending || !session) return;
    if (!navState?.key) return;
    if (done.current.has(pending.key)) return;

    done.current.add(pending.key);
    const { data } = pending;
    setPending(null);

    try {
      void Notifications.clearLastNotificationResponseAsync().catch(() => {});
    } catch {
      // No preview web esse módulo não existe
    }

    if (data.kind === "fuel") {
      router.push({
        pathname: "/abastecer",
        params: {
          station: String(data.station ?? ""),
          lat: String(data.lat ?? ""),
          lon: String(data.lon ?? ""),
        },
      });
    } else if (data.kind === "trip") {
      router.push({
        pathname: "/viagens",
        params: {
          id: String(data.id ?? ""),
          acao:
            pending.action === "trip-yes"
              ? "moto"
              : pending.action === "trip-no"
              ? "outro"
              : "",
        },
      });
    } else if (data.kind === "doc") {
      router.push("/documentos");
    } else if (data.kind === "time") {
      router.push("/moto");
    } else if (data.kind === "part" || data.kind === "parts" || data.kind === "installment") {
      router.push("/moto");
    }
  }, [pending, session, loading, navState?.key, router]);

  return null;
}

function OnboardingGate() {
  const { state, booted } = useStore();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    // espera a primeira sincronização: quem já fez o tutorial em outro celular
    // não pode cair no tutorial de novo
    if (!booted) return;
    if (!state.settings.onboarded && segments[0] !== "boas-vindas") {
      router.replace("/boas-vindas");
    }
  }, [state.settings.onboarded, booted, segments, router]);

  return null;
}

function Root() {
  const { c, mode } = useTheme();
  const { loading, session } = useAuth();

  useEffect(() => {
    installErrorHandlers();
    initFuelWatch();
    initTripWatch();
  }, []);

  useEffect(() => {
    if (Platform.OS === "web") return;
    if (!loading) void SplashScreen.hideAsync().catch(() => {});
  }, [loading]);

  // Rede de segurança: nunca deixa a splash presa
  useEffect(() => {
    if (Platform.OS === "web") return;
    const t = setTimeout(() => void SplashScreen.hideAsync().catch(() => {}), 7000);
    return () => clearTimeout(t);
  }, []);

  const tree = (
    <>
      <StatusBar style={mode === "dark" ? "light" : "dark"} />
      <AuthGate />
      <FuelNotifier />
      {session ? <OnboardingGate /> : null}
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: c.bg },
          animation: "fade",
        }}
      >
        <Stack.Screen name="(auth)" />
        <Stack.Screen name="(app)" />
        <Stack.Screen name="boas-vindas" options={{ animation: "fade" }} />
        <Stack.Screen
          name="abastecer"
          options={{ presentation: "modal", animation: "slide_from_bottom" }}
        />
        <Stack.Screen
          name="bot"
          options={{ presentation: "modal", animation: "slide_from_bottom" }}
        />
      </Stack>
    </>
  );

  // Enquanto a sessão carrega, nenhuma tela é montada. Sem isso, um link direto
  // para /boas-vindas podia abrir a tela antes do StoreProvider existir.
  if (loading) return <View style={{ flex: 1, backgroundColor: c.bg }} />;

  // O store fica acima do stack inteiro: assim /abastecer (fora das abas) também tem dados
  if (!session) return tree;
  return <StoreProvider userId={session.userId}>{tree}</StoreProvider>;
}

export default function RootLayout() {
  const [loaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    Inter_800ExtraBold,
    Sora_600SemiBold,
    Sora_700Bold,
    Sora_800ExtraBold,
  });

  if (!loaded && !fontError) {
    return <View style={{ flex: 1, backgroundColor: "#070A08" }} />;
  }

  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <AuthProvider>
          <ToastProvider>
            <ConfirmProvider>
              <Root />
            </ConfirmProvider>
          </ToastProvider>
        </AuthProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
