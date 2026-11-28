import React, { useState } from "react";
import { Pressable, View } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { AuthShell } from "@/components/AuthShell";
import { SocialAuth } from "@/components/SocialAuth";
import { Btn, Card, Field, Row, T } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { useTheme } from "@/lib/theme";

export default function Criar() {
  const { c } = useTheme();
  const { signUp } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [pass, setPass] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const submit = async () => {
    setError(null);
    if (!email.trim()) return setError("coloca seu email");
    if (pass.length < 6) return setError("a senha precisa de pelo menos 6 caracteres");
    if (pass !== confirm) return setError("as senhas não batem");
    setBusy(true);
    const res = await signUp(email, pass);
    setBusy(false);
    if (res.error) setError(res.error);
    else if (res.needsConfirm) setSent(true);
  };

  if (sent) {
    return (
      <AuthShell
        title="confere seu email"
        subtitle="mandamos um link pra confirmar a conta. depois é só entrar."
      >
        <Card style={{ alignItems: "center", paddingVertical: 26 }}>
          <View
            style={{
              width: 52,
              height: 52,
              borderRadius: 26,
              backgroundColor: c.accent + "1A",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Ionicons name="mail-unread-outline" size={24} color={c.accent} />
          </View>
          <T size={14} weight="semi" style={{ marginTop: 14 }}>
            {email.trim().toLowerCase()}
          </T>
          <T size={11.5} color={c.muted} style={{ marginTop: 4, textAlign: "center" }}>
            se não chegou em alguns minutos, olha o spam.
          </T>
        </Card>
        <Btn title="Voltar pro login" icon="arrow-back" onPress={() => router.replace("/entrar")} />
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="cria sua conta"
      subtitle="seus turnos, ganhos e peças ficam salvos e sincronizados."
      footer={
        <Row style={{ justifyContent: "center", gap: 6 }}>
          <T size={12} color={c.muted}>
            já tem conta?
          </T>
          <Pressable onPress={() => router.replace("/entrar")} hitSlop={8}>
            <T size={12} weight="semi" color={c.accent}>
              entrar
            </T>
          </Pressable>
        </Row>
      }
    >
      <SocialAuth onError={setError} />
      <Field
        label="Email"
        value={email}
        onChangeText={setEmail}
        placeholder="voce@email.com"
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
      />
      <Field
        label="Senha"
        value={pass}
        onChangeText={setPass}
        placeholder="mínimo 6 caracteres"
        secureTextEntry
        autoCapitalize="none"
        autoComplete="new-password"
      />
      <Field
        label="Repetir senha"
        value={confirm}
        onChangeText={setConfirm}
        placeholder="digita de novo"
        secureTextEntry
        autoCapitalize="none"
        onSubmitEditing={submit}
      />

      {error ? (
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 8,
            backgroundColor: c.red + "12",
            borderWidth: 1,
            borderColor: c.red + "44",
            padding: 11,
            borderRadius: 12,
          }}
        >
          <Ionicons name="alert-circle" size={15} color={c.red} />
          <T size={11.5} color={c.red} style={{ flex: 1 }}>
            {error}
          </T>
        </View>
      ) : null}

      <Btn title="Criar conta" icon="person-add-outline" onPress={submit} loading={busy} />
      <T size={10} color={c.muted2} style={{ textAlign: "center", lineHeight: 15 }}>
        ao criar a conta você aceita que os dados de ganhos e gastos sejam guardados pra montar seus
        relatórios. dá pra exportar ou apagar tudo quando quiser.
      </T>
    </AuthShell>
  );
}
