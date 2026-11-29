import React, { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { AuthShell } from "@/components/AuthShell";
import { Btn, Card, Field, Row, T } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { useTheme } from "@/lib/theme";
import { useToast } from "@/components/Toast";

export default function Recuperar() {
  const { c } = useTheme();
  const { requestRecovery, confirmRecovery, configured, setRecovery } = useAuth();
  const { show } = useToast();
  const router = useRouter();

  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [pass, setPass] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setRecovery(true);
    return () => setRecovery(false);
  }, [setRecovery]);

  const send = async () => {
    setError(null);
    if (!email.trim()) return setError("Coloque seu email.");
    setBusy(true);
    const err = await requestRecovery(email);
    setBusy(false);
    if (err) setError(err);
    else {
      setStep("code");
      show("Código enviado para o seu email.", "mail-outline");
    }
  };

  const confirm = async () => {
    setError(null);
    if (code.trim().length < 6) return setError("O código tem 6 dígitos.");
    if (pass.length < 6) return setError("A nova senha precisa ter pelo menos 6 caracteres.");
    setBusy(true);
    const err = await confirmRecovery(email, code, pass);
    setBusy(false);
    if (err) setError(err);
    else {
      show("Senha atualizada.");
      setRecovery(false);
      router.replace("/");
    }
  };

  return (
    <AuthShell
      title={step === "email" ? "Recuperar acesso" : "Código e nova senha"}
      subtitle={
        step === "email"
          ? "Mande seu email que a gente envia um código de 6 dígitos."
          : "Cole o código que chegou no email e escolha uma senha nova."
      }
      footer={
        <Row style={{ justifyContent: "center" }}>
          <Pressable onPress={() => router.replace("/entrar")} hitSlop={8}>
            <T size={12} weight="semi" color={c.muted}>
              Voltar para o login
            </T>
          </Pressable>
        </Row>
      }
    >
      {!configured ? (
        <Card>
          <Row style={{ alignItems: "flex-start" }}>
            <Ionicons name="cloud-offline-outline" size={18} color={c.amber} />
            <T size={11.5} color={c.muted} style={{ flex: 1, marginLeft: 8, lineHeight: 17 }}>
              A recuperação de senha só funciona com a conta na nuvem. No modo local, os dados
              ficam no aparelho e não existe senha.
            </T>
          </Row>
        </Card>
      ) : null}

      <Field
        label="Email"
        value={email}
        onChangeText={setEmail}
        placeholder="seu@email.com"
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        editable={step === "email"}
      />

      {step === "code" ? (
        <>
          <Field
            label="Código do email"
            value={code}
            onChangeText={(v) => setCode(v.replace(/\D/g, "").slice(0, 6))}
            placeholder="000000"
            keyboardType="number-pad"
            maxLength={6}
            style={{ fontSize: 22, letterSpacing: 6 }}
          />
          <Field
            label="Nova senha"
            value={pass}
            onChangeText={setPass}
            placeholder="Mínimo de 6 caracteres"
            secureTextEntry
            autoCapitalize="none"
            autoComplete="new-password"
          />
        </>
      ) : null}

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

      <Btn
        title={step === "email" ? "Enviar código" : "Salvar nova senha"}
        icon={step === "email" ? "send-outline" : "lock-closed-outline"}
        onPress={step === "email" ? send : confirm}
        loading={busy}
        disabled={!configured}
      />

      {step === "code" ? (
        <Pressable onPress={send} hitSlop={8} style={{ alignSelf: "center" }}>
          <T size={11.5} weight="semi" color={c.muted}>
            Não chegou? Reenviar código
          </T>
        </Pressable>
      ) : null}
    </AuthShell>
  );
}
