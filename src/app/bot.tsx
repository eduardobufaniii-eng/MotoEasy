import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { SafeAreaView } from "react-native-safe-area-context";
import { useStore, useStoreMaybe } from "@/lib/store";
import { useTheme } from "@/lib/theme";
import { useSpeech } from "@/lib/useSpeech";
import { ask } from "@/lib/assistant";
import { T } from "@/components/ui";
import { PilotAvatar } from "@/components/PilotAvatar";

type Tone = "ok" | "info" | "alert";

type Msg = {
  id: string;
  role: "user" | "bot";
  text: string;
  tone?: Tone;
  links?: { label: string; url: string }[];
  route?: string;
};

let seq = 0;
const uid = () => `m${++seq}`;

const SUGGESTIONS = [
  "Quanto ganhei hoje?",
  "Quanto gastei essa semana?",
  "Quanto falta para a meta?",
  "Quero guardar 20 por dia",
  "Adicionar conta de aluguel de 1.000 reais",
  "Paguei o aluguel",
  "Qual minha média de combustível?",
  "Quanto tenho de contas em aberto?",
  "Quantos km rodei hoje?",
  "Procura para mim acessórios da minha moto no Mercado Livre e na Shopee",
  "Rodei 200 km hoje",
  "Abre as contas",
];

const SUGGESTIONS_PERSONAL = [
  "Quanto gastei esse mês?",
  "Quanto tenho de contas em aberto?",
  "Quero guardar 20 por dia",
  "Adicionar conta de aluguel de 1.000 reais",
  "Paguei a conta de água",
  "Qual minha média de combustível?",
  "Quantos km rodei hoje?",
  "Quando vence o documento da moto?",
  "Como estão as peças?",
  "Rodei 120 km hoje",
  "Abre as contas",
];

const WELCOME =
  "Oi! Eu sou o Piloto. Fala ou escreve que eu lanço e respondo sem você precisar procurar no app.\n" +
  "Tenta: “Ganhei 25 no iFood”, “Gastei 50 de gasolina”, “Quanto sobrou hoje?”.\n" +
  "Também guardo no plano (“Quero guardar 20 por dia”), cadastro contas (“Adicionar conta de aluguel de 1.000 reais”) e marco como paga (“Paguei o aluguel”).";

const WELCOME_PERSONAL =
  "Oi! Eu sou o Piloto. Fala ou escreve que eu lanço e respondo sem você precisar procurar no app.\n" +
  "Tenta: “Gastei 80 de luz”, “Quanto tenho de contas?”, “Abre o combustível”.\n" +
  "Também guardo no plano (“Quero guardar 20 por dia”) e cadastro contas fixas (“Adicionar conta de aluguel de 1.000 reais”).";

export default function BotRoute() {
  const store = useStoreMaybe();
  if (!store) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: "#070A08",
          alignItems: "center",
          justifyContent: "center",
          gap: 10,
        }}
      >
        <ActivityIndicator color="#3DFF8B" />
        <Text style={{ color: "#8FA79A", fontSize: 12 }}>Abrindo o Piloto…</Text>
      </View>
    );
  }
  return <Bot />;
}

function Bot() {
  const router = useRouter();
  const params = useLocalSearchParams<{ fala?: string; q?: string }>();
  const { c } = useTheme();
  const {
    state,
    vehicle,
    addTx,
    removeTx,
    beginShift,
    stopShift,
    replacePart,
    updateVehicle,
    updateSettings,
    addBill,
    updateBill,
    removeBill,
    payBill,
    addPart,
    addFuelLog,
    setMode,
  } = useStore();
  const speech = useSpeech();

  const personal = state.settings.mode === "pessoal";
  const [msgs, setMsgs] = useState<Msg[]>([
    { id: uid(), role: "bot", text: personal ? WELCOME_PERSONAL : WELCOME },
  ]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView> | null>(null);

  const close = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/");
  };

  const send = useCallback(
    async (raw: string) => {
      const text = raw.trim();
      if (!text || busy) return;
      setBusy(true);
      setInput("");
      setMsgs((m) => [...m, { id: uid(), role: "user", text }]);
      try {
        const reply = await ask(text, {
          state,
          vehicle,
          addTx,
          removeTx,
          beginShift,
          stopShift,
          replacePart,
          updateVehicle,
          updateSettings,
          addBill,
          updateBill,
          removeBill,
          payBill,
          addPart,
          addFuelLog,
          setMode,
        });
        setMsgs((m) => [
          ...m,
          {
            id: uid(),
            role: "bot",
            text: reply.text,
            tone: reply.tone,
            links: reply.links,
            route: reply.route,
          },
        ]);
      } catch {
        setMsgs((m) => [
          ...m,
          {
            id: uid(),
            role: "bot",
            text: "Deu ruim aqui. Tenta de novo com outra frase.",
            tone: "alert",
          },
        ]);
      } finally {
        setBusy(false);
      }
    },
    [
      busy,
      state,
      vehicle,
      addTx,
      removeTx,
      beginShift,
      stopShift,
      replacePart,
      updateVehicle,
      updateSettings,
      addBill,
      updateBill,
      removeBill,
      payBill,
      addPart,
      addFuelLog,
      setMode,
    ]
  );

  // abrir já escutando (botão do microfone no painel) ou já enviando uma frase (atalhos)
  const booted = useRef(false);
  useEffect(() => {
    if (booted.current) return;
    booted.current = true;
    const q = typeof params.q === "string" ? params.q.trim() : "";
    if (q) {
      // fora do corpo do efeito pra não disparar setState em cascata
      const t = setTimeout(() => void send(q), 0);
      return () => clearTimeout(t);
    }
    if (params.fala === "1" && speech.available) void speech.start();
    // só na primeira montagem: os parâmetros não mudam com a tela aberta
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggleMic = () => {
    if (speech.listening) {
      speech.stop();
      const text = speech.transcript.trim();
      speech.reset();
      if (text) void send(text);
      return;
    }
    speech.reset();
    void speech.start();
  };

  const toneColor = (tone?: Tone) =>
    tone === "ok" ? c.accent : tone === "alert" ? c.red : c.text;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={["top", "bottom"]}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          paddingHorizontal: 16,
          paddingVertical: 12,
          borderBottomWidth: 1,
          borderColor: c.line,
          gap: 11,
        }}
      >
        <PilotAvatar size={38} />
        <View style={{ flex: 1 }}>
          <T size={15} weight="displayBold">
            Piloto
          </T>
          <T size={10} color={c.muted}>
            Lança e responde na hora
          </T>
        </View>
        <Pressable
          onPress={close}
          hitSlop={8}
          style={({ pressed }) => ({
            width: 36,
            height: 36,
            borderRadius: 18,
            backgroundColor: c.panel2,
            alignItems: "center",
            justifyContent: "center",
            opacity: pressed ? 0.7 : 1,
          })}
        >
          <Ionicons name="close" size={18} color={c.text} />
        </Pressable>
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={{ padding: 16, paddingBottom: 24, gap: 10 }}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          onContentSizeChange={() =>
            scrollRef.current?.scrollToEnd({ animated: true })
          }
        >
          {msgs.map((m) => {
            const mine = m.role === "user";
            return (
              <View
                key={m.id}
                style={{ alignItems: mine ? "flex-end" : "flex-start" }}
              >
                <View
                  style={{
                    maxWidth: "88%",
                    borderRadius: 18,
                    borderTopRightRadius: mine ? 5 : 18,
                    borderTopLeftRadius: mine ? 18 : 5,
                    paddingHorizontal: 13,
                    paddingVertical: 10,
                    backgroundColor: mine ? c.accent : c.panel,
                    borderWidth: mine ? 0 : 1,
                    borderColor: c.line,
                  }}
                >
                  <T
                    size={12.5}
                    color={mine ? "#06130B" : toneColor(m.tone)}
                    style={{ lineHeight: 19 }}
                  >
                    {m.text}
                  </T>
                  {m.links?.length ? (
                    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 7, marginTop: 9 }}>
                      {m.links.map((l) => (
                        <Pressable
                          key={l.url}
                          onPress={() => void Linking.openURL(l.url)}
                          style={({ pressed }) => ({
                            flexDirection: "row",
                            alignItems: "center",
                            gap: 5,
                            borderRadius: 999,
                            borderWidth: 1,
                            borderColor: c.accent + "66",
                            backgroundColor: c.accent + "14",
                            paddingHorizontal: 11,
                            paddingVertical: 7,
                            opacity: pressed ? 0.7 : 1,
                          })}
                        >
                          <Ionicons name="open-outline" size={13} color={c.accent} />
                          <T size={10.5} weight="semi" color={c.accent}>
                            {l.label}
                          </T>
                        </Pressable>
                      ))}
                    </View>
                  ) : null}
                  {m.route ? (
                    <Pressable
                      onPress={() => router.push(m.route as never)}
                      style={({ pressed }) => ({
                        alignSelf: "flex-start",
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 5,
                        marginTop: 9,
                        borderRadius: 999,
                        backgroundColor: c.accent,
                        paddingHorizontal: 13,
                        paddingVertical: 8,
                        opacity: pressed ? 0.75 : 1,
                      })}
                    >
                      <Ionicons name="arrow-forward" size={13} color="#06130B" />
                      <T size={10.5} weight="bold" color="#06130B">
                        Abrir tela
                      </T>
                    </Pressable>
                  ) : null}
                </View>
              </View>
            );
          })}

          {busy ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 7 }}>
              <ActivityIndicator size="small" color={c.accent} />
              <T size={10.5} color={c.muted}>
                Pensando...
              </T>
            </View>
          ) : null}

          <View
            style={{
              flexDirection: "row",
              flexWrap: "wrap",
              gap: 7,
              marginTop: 8,
            }}
          >
            {(personal ? SUGGESTIONS_PERSONAL : SUGGESTIONS).map((s) => (
              <Pressable
                key={s}
                onPress={() => void send(s)}
                style={({ pressed }) => ({
                  borderRadius: 999,
                  borderWidth: 1,
                  borderColor: c.line,
                  backgroundColor: c.panel2,
                  paddingHorizontal: 11,
                  paddingVertical: 7,
                  opacity: pressed ? 0.7 : 1,
                })}
              >
                <T size={10.5} color={c.muted}>
                  {s}
                </T>
              </Pressable>
            ))}
          </View>
        </ScrollView>

        {speech.error ? (
          <T size={10} color={c.amber} style={{ paddingHorizontal: 16, paddingBottom: 6 }}>
            {speech.error}
          </T>
        ) : null}

        {speech.listening ? (
          <View style={{ paddingHorizontal: 16, paddingBottom: 8 }}>
            <T size={11.5} color={c.accent} numberOfLines={3}>
              {speech.transcript ? `“${speech.transcript}”` : "Pode falar..."}
            </T>
            <T size={9.5} color={c.muted2} style={{ marginTop: 3 }}>
              Toca no microfone de novo para enviar
            </T>
          </View>
        ) : null}

        <View
          style={{
            flexDirection: "row",
            alignItems: "flex-end",
            gap: 8,
            paddingHorizontal: 12,
            paddingTop: 8,
            paddingBottom: 8,
            borderTopWidth: 1,
            borderColor: c.line,
            backgroundColor: c.bg,
          }}
        >
          <Pressable
            onPress={toggleMic}
            disabled={!speech.available}
            style={({ pressed }) => ({
              width: 42,
              height: 42,
              borderRadius: 21,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: speech.listening ? c.red + "22" : c.panel,
              borderWidth: 1,
              borderColor: speech.listening ? c.red + "66" : c.line,
              opacity: pressed ? 0.7 : speech.available ? 1 : 0.4,
            })}
          >
            <Ionicons
              name={speech.listening ? "stop" : "mic"}
              size={19}
              color={speech.listening ? c.red : c.muted}
            />
          </Pressable>

          <TextInput
            value={input}
            onChangeText={setInput}
            placeholder="Escreve aqui..."
            placeholderTextColor={c.muted2}
            style={{
              flex: 1,
              minHeight: 42,
              maxHeight: 110,
              borderRadius: 21,
              borderWidth: 1,
              borderColor: c.line,
              backgroundColor: c.panel,
              paddingHorizontal: 14,
              paddingTop: 11,
              paddingBottom: 11,
              color: c.text,
              fontSize: 13,
              fontFamily: "Inter_400Regular",
            }}
            multiline
            onSubmitEditing={() => void send(input)}
            returnKeyType="send"
          />

          <Pressable
            onPress={() => void send(input)}
            disabled={!input.trim() || busy}
            style={({ pressed }) => ({
              width: 42,
              height: 42,
              borderRadius: 21,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: input.trim() && !busy ? c.accent : c.panel,
              borderWidth: 1,
              borderColor: input.trim() && !busy ? c.accent : c.line,
              opacity: pressed ? 0.75 : 1,
            })}
          >
            <Ionicons
              name="arrow-up"
              size={19}
              color={input.trim() && !busy ? "#06130B" : c.muted2}
            />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
