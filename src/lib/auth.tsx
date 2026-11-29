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
  if (m.includes("invalid login")) return "Email ou senha incorretos.";
  if (m.includes("email not confirmed")) return "Confirme seu email antes de entrar.";
  if (m.includes("already registered") || m.includes("already been registered"))
    return "Esse email já tem conta.";
  if (m.includes("password should be")) return "A senha precisa ter pelo menos 6 caracteres.";
  if (m.includes("rate limit") || m.includes("too many"))
    return "Muitas tentativas. Espere um pouco e tente de novo.";
  if (m.includes("invalid email")) return "Email inválido.";
  if (m.includes("token has expired") || m.includes("invalid token"))
    return "Código inválido ou expirado.";
  if (m.includes("network")) return "Sem conexão. Verifique a internet.";
  if (m.includes("provider is not enabled") || m.includes("unsupported provider"))
    return "Esse login ainda não está ativado. Use email e senha por enquanto.";
  if (m.includes("redirect_uri_mismatch") || m.includes("redirect url"))
    return "O endereço de retorno do login não está liberado.";
  if (m.includes("access_denied")) return "Login cancelado.";
  return message || "Algo deu errado. Tente de novo.";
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
    if (!supabase) return "Conta na nuvem não configurada. Use o modo local.";
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });
    return error ? ptError(error.message) : null;
  }, []);

  /** troca o código que voltou do provedor pela sessão (PKCE). */
  const completeOAuth = useCallback(async (url: string): Promise<string | null> => {
    if (!supabase) return "Conta na nuvem não configurada. Use o modo local.";
    // o mesmo código pode chegar duas vezes (aba do navegador + deep link)
    const { data: current } = await supabase.auth.getSession();
    if (current.session) return null;
    let code: string | null = null;
    let description: string | null = null;
    try {
      const back = new URL(url);
      code = back.searchParams.get("code");
      description = back.searchParams.get("error_description");
    } catch {
      return "Não consegui ler a resposta do login.";
    }
    if (description) return ptError(decodeURIComponent(description.replace(/\+/g, " ")));
    if (!code) return "O login não voltou com o código. Tente de novo.";
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    return error ? ptError(error.message) : null;
  }, []);

  // se o Android fechar o app enquanto a pessoa escolhe a conta, o login volta
  // por deep link: sem este ouvinte a sessão se perderia
  useEffect(() => {
    if (!supabase || Platform.OS === "web") return;
    const handle = (url: string | null) => {
      if (url && url.includes("auth-callback")) void completeOAuth(url);
    };
    void Linking.getInitialURL().then(handle);
    const sub = Linking.addEventListener("url", (e) => handle(e.url));
    return () => sub.remove();
  }, [completeOAuth]);

  const signInWithProvider = useCallback(
    async (provider: SocialProvider) => {
      if (!supabase) return "Conta na nuvem não configurada. Use o modo local.";

      // no navegador a página inteira vai pro provedor e volta com ?code=,
      // que o supabase troca sozinho (detectSessionInUrl)
      if (Platform.OS === "web") {
        const { error } = await supabase.auth.signInWithOAuth({
          provider,
          options: { redirectTo: Linking.createURL("/") },
        });
        return error ? ptError(error.message) : null;
      }

      const redirectTo = Linking.createURL("auth-callback");
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider,
        options: { redirectTo, skipBrowserRedirect: true },
      });
      if (error) return ptError(error.message);
      if (!data?.url) return "Não consegui abrir o login.";

      const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
      if (result.type === "cancel" || result.type === "dismiss") return "Login cancelado.";
      if (result.type !== "success") return "Não consegui concluir o login. Tente de novo.";
      return completeOAuth(result.url);
    },
    [completeOAuth]
  );

  const signUp = useCallback(async (email: string, password: string) => {
    if (!supabase) return { error: "Conta na nuvem não configurada. Use o modo local." };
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
    if (!supabase) return "Conta na nuvem não configurada.";
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
      redirectTo: "nocorre://recuperar",
    });
    return error ? ptError(error.message) : null;
  }, []);

  const confirmRecovery = useCallback(
    async (email: string, token: string, password: string) => {
      if (!supabase) return "Conta na nuvem não configurada.";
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
