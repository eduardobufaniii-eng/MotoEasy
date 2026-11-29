import React, { useState } from "react";
import { Pressable, View } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { AuthShell } from "@/components/AuthShell";
import { SocialAuth } from "@/components/SocialAuth";
import { Badge, Btn, Card, Field, Row, T } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { useTheme } from "@/lib/theme";

export default function Entrar() {
  const { c } = useTheme();
  const { signIn, enterLocal, configured } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [pass, setPass] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setError(null);
    if (!email.trim() || !pass) {
      setError("Preencha o email e a senha.");
      return;
    }
    setBusy(true);
    const err = await signIn(email, pass);
    setBusy(false);
    if (err) setError(err);
  };

  return (
    <AuthShell
      title="Bem-vindo de volta"
      subtitle="Entre para ver quanto sobrou no seu dia."
      footer={
        <View style={{ gap: 14 }}>
          <Row>
            <Pressable onPress={() => router.push("/recuperar")} hitSlop={8}>
              <T size={12} weight="semi" color={c.muted}>
                Esqueci minha senha
              </T>
            </Pressable>
            <Pressable onPress={() => router.push("/criar")} hitSlop={8}>
              <T size={12} weight="semi" color={c.accent}>
                Criar conta
              </T>
            </Pressable>
          </Row>

          {!configured ? (
            <Card>
              <Row>
                <T size={12.5} weight="semi">
                  Ainda sem conta na nuvem
                </T>
                <Badge text="Modo local" color={c.amber} />
              </Row>
              <T size={11.5} color={c.muted} style={{ marginTop: 6, lineHeight: 17 }}>
                Esta instalação está sem a nuvem configurada. Você pode usar só neste celular para
                testar — os dados não vão para lugar nenhum.
              </T>
              <Btn
                title="Usar só neste celular"
                icon="phone-portrait-outline"
                variant="soft"
                onPress={() => void enterLocal()}
                style={{ marginTop: 12 }}
              />
            </Card>
          ) : null}
        </View>
      }
    >
      <SocialAuth onError={setError} />
      <Field
        label="Email"
        value={email}
        onChangeText={setEmail}
        placeholder="seu@email.com"
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
      />
      <Field
        label="Senha"
        value={pass}
        onChangeText={setPass}
        placeholder="Sua senha"
        secureTextEntry
        autoCapitalize="none"
        autoComplete="password"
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

      <Btn title="Entrar" icon="log-in-outline" onPress={submit} loading={busy} />
    </AuthShell>
  );
}
