import React, { useEffect, useState } from "react";
import { Animated, Pressable, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useStore } from "@/lib/store";
import { useTheme } from "@/lib/theme";
import { parseAmount } from "@/lib/format";
import { EXPENSES, PERSONAL_INCOME, PLATFORMS, type TxType } from "@/lib/types";
import { parseSpoken } from "@/lib/voice";
import { holdMic, releaseMic, useSpeech } from "@/lib/useSpeech";
import { Btn, Card, Chip, F, Label, Sheet, T } from "./ui";
import { useToast } from "./Toast";

const EXAMPLES = ["Ganhei 50 no iFood", "Gastei 30 de gasolina", "Recebi 120 na 99"];

const EXAMPLES_PERSONAL = ["Gastei 80 de luz", "Recebi 300 de aluguel", "Gastei 50 de gasolina"];

export function VoiceSheet({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const { c } = useTheme();
  const { state, addTx, updateVehicle } = useStore();
  const { show } = useToast();
  const speech = useSpeech();
  const personal = state.settings.mode === "pessoal";

  const [text, setText] = useState("");
  const [manual, setManual] = useState("");
  const [kind, setKind] = useState<TxType>("in");
  const [amount, setAmount] = useState("");
  const [tag, setTag] = useState(personal ? PERSONAL_INCOME[0].name : PLATFORMS[0].name);
  const [odometer, setOdometer] = useState<number | undefined>();

  const [pulse] = useState(() => new Animated.Value(1));

  useEffect(() => {
    // enquanto a folha de voz está aberta, a escuta de mãos livres fica quieta
    holdMic("voice-sheet");
    return () => {
      releaseMic("voice-sheet");
      speech.stop();
      speech.reset();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (speech.transcript) setText(speech.transcript);
  }, [speech.transcript]);

  useEffect(() => {
    if (!speech.listening) {
      pulse.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1.08, duration: 650, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: 650, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [speech.listening, pulse]);

  useEffect(() => {
    if (!text.trim()) return;
    const p = parseSpoken(text);
    if (!p) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setKind(p.type);
    setAmount(String(p.amount).replace(".", ","));
    setTag(p.tag);
    setOdometer(p.odometer);
  }, [text]);

  useEffect(() => {
    const opts = kind === "in" ? (personal ? PERSONAL_INCOME : PLATFORMS) : EXPENSES;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!opts.some((o) => o.name === tag)) setTag(opts[0].name);
  }, [kind, tag, personal]);

  const options = kind === "in" ? (personal ? PERSONAL_INCOME : PLATFORMS) : EXPENSES;

  const save = () => {
    const value = parseAmount(amount);
    if (!Number.isFinite(value) || value <= 0) {
      show("Fale ou digite um valor.", "alert-circle");
      return;
    }
    const res = addTx({
      type: kind,
      amount: value,
      tag,
      note: text.trim() ? `Voz: ${text.trim()}`.slice(0, 80) : undefined,
    });
    if (odometer && odometer > 0) updateVehicle({ km: Math.round(odometer) });
    onClose();
    show(res.autoStarted ? "Lançado · turno iniciado" : "Lançado");
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title="Falar um lançamento"
      subtitle={
        personal
          ? "Fale naturalmente: “Gastei 80 de luz”"
          : "Fale naturalmente: “Ganhei 50 no iFood”"
      }
    >
      <View style={{ gap: 16 }}>
        <View style={{ alignItems: "center", gap: 10 }}>
          <Pressable onPress={() => (speech.listening ? speech.stop() : speech.start())}>
            <Animated.View
              style={{
                transform: [{ scale: pulse }],
                width: 92,
                height: 92,
                borderRadius: 46,
                backgroundColor: speech.listening ? c.accent : c.panel2,
                borderWidth: 1,
                borderColor: speech.listening ? c.accent : c.line2,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Ionicons
                name={speech.listening ? "stop" : "mic"}
                size={36}
                color={speech.listening ? "#06130B" : c.accent}
              />
            </Animated.View>
          </Pressable>
          <T size={11.5} weight="semi" color={speech.listening ? c.accent : c.muted}>
            {speech.listening ? "Ouvindo… Toque para parar." : "Toque para falar"}
          </T>
          {speech.error ? (
            <T size={10.5} color={c.amber} style={{ textAlign: "center", maxWidth: 260 }}>
              {speech.error}
            </T>
          ) : null}
          {!speech.available ? (
            <T size={10} color={c.muted2} style={{ textAlign: "center", maxWidth: 280 }}>
              A voz precisa do app instalado. Aqui você pode digitar do mesmo jeito.
            </T>
          ) : null}
        </View>

        {text ? (
          <Card style={{ backgroundColor: c.panel2 }}>
            <Label>Você falou</Label>
            <T size={13} style={{ marginTop: 5, lineHeight: 20 }}>
              “{text}”
            </T>
          </Card>
        ) : null}

        <View style={{ gap: 9 }}>
          <Label>{kind === "in" ? (personal ? "Entrada" : "Ganho") : "Gasto"}</Label>
          <View
            style={{
              flexDirection: "row",
              backgroundColor: c.panel2,
              borderRadius: 14,
              padding: 4,
              borderWidth: 1,
              borderColor: c.line,
            }}
          >
            {(
              [
                { k: "in" as TxType, label: personal ? "Entrada" : "Ganhei", icon: "arrow-down" },
                { k: "out" as TxType, label: personal ? "Gasto" : "Gastei", icon: "arrow-up" },
              ] as const
            ).map((opt) => {
              const on = kind === opt.k;
              return (
                <Btn
                  key={opt.k}
                  title={opt.label}
                  icon={opt.icon as any}
                  small
                  variant={on ? "soft" : "ghost"}
                  onPress={() => setKind(opt.k)}
                  style={{
                    flex: 1,
                    borderColor: on ? c.accent + "55" : "transparent",
                    backgroundColor: on ? c.accent + "1A" : "transparent",
                  }}
                />
              );
            })}
          </View>

          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 8,
              backgroundColor: c.input,
              borderWidth: 1,
              borderColor: c.line,
              borderRadius: 16,
              paddingHorizontal: 14,
              paddingVertical: 4,
            }}
          >
            <T size={18} weight="displayBold" color={c.muted}>
              R$
            </T>
            <TextInput
              value={amount}
              onChangeText={setAmount}
              placeholder="0,00"
              placeholderTextColor={c.muted2}
              keyboardType="decimal-pad"
              selectionColor={c.accent}
              style={{
                flex: 1,
                fontFamily: F.displayHeavy,
                fontSize: 32,
                color: c.text,
                letterSpacing: -1,
                paddingVertical: 6,
              }}
            />
          </View>

          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 7 }}>
            {options.map((p) => (
              <Chip
                key={p.name}
                small
                label={p.name}
                color={p.color}
                active={tag === p.name}
                onPress={() => setTag(p.name)}
              />
            ))}
          </View>
        </View>

        <Btn title="Lançar" icon="checkmark" onPress={save} />

        <View style={{ gap: 8 }}>
          <Label>Ou digite do seu jeito</Label>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <View
              style={{
                flex: 1,
                backgroundColor: c.input,
                borderWidth: 1,
                borderColor: c.line,
                borderRadius: 12,
                paddingHorizontal: 12,
              }}
            >
              <TextInput
                value={manual}
                onChangeText={setManual}
                placeholder={personal ? "Gastei 80 de luz" : "Ganhei 50 no iFood"}
                placeholderTextColor={c.muted2}
                selectionColor={c.accent}
                onSubmitEditing={() => {
                  if (manual.trim()) setText(manual);
                }}
                style={{
                  paddingVertical: 11,
                  fontFamily: F.medium,
                  fontSize: 13,
                  color: c.text,
                }}
              />
            </View>
            <Btn
              title="Usar"
              small
              variant="ghost"
              onPress={() => {
                if (manual.trim()) setText(manual);
              }}
            />
          </View>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {(personal ? EXAMPLES_PERSONAL : EXAMPLES).map((ex) => (
              <Pressable
                key={ex}
                onPress={() => {
                  setManual(ex);
                  setText(ex);
                }}
                style={{
                  paddingHorizontal: 9,
                  paddingVertical: 5,
                  borderRadius: 99,
                  borderWidth: 1,
                  borderColor: c.line,
                }}
              >
                <T size={9.5} color={c.muted}>
                  {ex}
                </T>
              </Pressable>
            ))}
          </View>
        </View>
      </View>
    </Sheet>
  );
}
