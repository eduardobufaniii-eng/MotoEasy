import AsyncStorage from "@react-native-async-storage/async-storage";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { Platform } from "react-native";
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import { hasSupabase, supabase } from "./supabase";

export type Session = { userId: string; email: string; local: boolean };
export type SocialProvider = "google" | "facebook";

const LOCAL_KEY = "corre.local.session";

const ptError = (message?: string) => {
  const m = (message ?? "").toLowerCase();
  if (m.includes("invalid login")) return "email ou senha incorretos";
  if (m.includes("email not confirmed")) return "confirme seu email antes de entrar";
  if (m.includes("already registered") || m.includes("already been registered"))
    return "esse email já tem conta";
  if (m.includes("password should be")) return "a senha precisa de pelo menos 6 caracteres";
  if (m.includes("rate limit") || m.includes("too many"))
    return "muitas tentativas — espera um pouco e tenta de novo";
  if (m.includes("invalid email")) return "email inválido";
  if (m.includes("token has expired") || m.includes("invalid token"))
    return "código inválido ou expirado";
  if (m.includes("network")) return "sem conexão — verifica a internet";
  if (m.includes("provider is not enabled") || m.includes("unsupported provider"))
    return "esse login ainda não está ativado. usa email e senha por enquanto.";
  if (m.includes("redirect_uri_mismatch") || m.includes("redirect url"))
    return "o endereço de retorno do login não está liberado.";
  if (m.includes("access_denied")) return "login cancelado";
  return message || "algo deu errado, tenta de novo";
};

type AuthCtx = {
  session: Session | null;
  loading: boolean;
  configured: boolean;
  recovery: boolean;
  setRecovery: (v: boolean) => void;
  signIn: (email: string, password: string) => Promise<string | null>;
  signInWithProvider: (provider: SocialProvider) => Promise<string | null>;
  signUp: (email: string, password: string) => Promise<{ error?: string; needsConfirm?: boolean }>;
  signOut: () => Promise<void>;
  requestRecovery: (email: string) => Promise<string | null>;
  confirmRecovery: (email: string, token: string, password: string) => Promise<string | null>;
  enterLocal: () => Promise<void>;
};

const AuthContext = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [recovery, setRecovery] = useState(false);

  useEffect(() => {
    let alive = true;
    let unsub: (() => void) | undefined;

    (async () => {
      if (supabase) {
        const { data } = await supabase.auth.getSession();
        if (alive && data.session?.user) {
          setSession({
            userId: data.session.user.id,
            email: data.session.user.email ?? "",
            local: false,
          });
        }
        const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
          if (s?.user) {
            setSession({ userId: s.user.id, email: s.user.email ?? "", local: false });
          } else {
            setSession(null);
          }
        });
        unsub = () => sub.subscription.unsubscribe();
      } else {
        const raw = await AsyncStorage.getItem(LOCAL_KEY);
        if (alive && raw) {
          try {
            setSession(JSON.parse(raw));
          } catch {
            await AsyncStorage.removeItem(LOCAL_KEY);
          }
        }
      }
      if (alive) setLoading(false);
    })();

    return () => {
      alive = false;
      unsub?.();
    };
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    if (!supabase) return "conta na nuvem não configurada — use o modo local";
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });
    return error ? ptError(error.message) : null;
  }, []);

  const signInWithProvider = useCallback(async (provider: SocialProvider) => {
    if (!supabase) return "conta na nuvem não configurada — use o modo local";
    if (Platform.OS === "web") return "login social só no app instalado";

    const redirectTo = Linking.createURL("auth-callback");
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider,
      options: { redirectTo, skipBrowserRedirect: true },
    });
    if (error) return ptError(error.message);
    if (!data?.url) return "não consegui abrir o login";

    const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
    if (result.type !== "success") return null;

    let code: string | null = null;
    let description: string | null = null;
    try {
      const back = new URL(result.url);
      code = back.searchParams.get("code");
      description = back.searchParams.get("error_description");
    } catch {
      return "não consegui ler a resposta do login";
    }

    if (description) return ptError(decodeURIComponent(description.replace(/\+/g, " ")));
    if (!code) return "o login não voltou com o código. tenta de novo.";

    const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
    return exchangeError ? ptError(exchangeError.message) : null;
  }, []);

  const signUp = useCallback(async (email: string, password: string) => {
    if (!supabase) return { error: "conta na nuvem não configurada — use o modo local" };
    const { data, error } = await supabase.auth.signUp({
      email: email.trim().toLowerCase(),
      password,
    });
    if (error) return { error: ptError(error.message) };
    if (!data.session) return { needsConfirm: true };
    return {};
  }, []);

  const signOut = useCallback(async () => {
    if (supabase) await supabase.auth.signOut();
    await AsyncStorage.removeItem(LOCAL_KEY);
    setSession(null);
  }, []);

  const requestRecovery = useCallback(async (email: string) => {
    if (!supabase) return "conta na nuvem não configurada";
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
      redirectTo: "nocorre://recuperar",
    });
    return error ? ptError(error.message) : null;
  }, []);

  const confirmRecovery = useCallback(
    async (email: string, token: string, password: string) => {
      if (!supabase) return "conta na nuvem não configurada";
      const { error: vErr } = await supabase.auth.verifyOtp({
        email: email.trim().toLowerCase(),
        token: token.trim(),
        type: "recovery",
      });
      if (vErr) return ptError(vErr.message);
      const { error } = await supabase.auth.updateUser({ password });
      if (error) return ptError(error.message);
      setRecovery(false);
      return null;
    },
    []
  );

  const enterLocal = useCallback(async () => {
    const s: Session = { userId: "local", email: "modo local", local: true };
    await AsyncStorage.setItem(LOCAL_KEY, JSON.stringify(s));
    setSession(s);
  }, []);

  const value = useMemo<AuthCtx>(
    () => ({
      session,
      loading,
      configured: hasSupabase,
      recovery,
      setRecovery,
      signIn,
      signInWithProvider,
      signUp,
      signOut,
      requestRecovery,
      confirmRecovery,
      enterLocal,
    }),
    [session, loading, recovery, signIn, signInWithProvider, signUp, signOut, requestRecovery, confirmRecovery, enterLocal]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth fora do AuthProvider");
  return ctx;
}
