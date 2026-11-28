import React, { useState } from "react";
import { TextInput, View } from "react-native";
import { useStore } from "@/lib/store";
import { useTheme } from "@/lib/theme";
import { parseAmount } from "@/lib/format";
import { EXPENSES, PLATFORMS, type TxType } from "@/lib/types";
import { Btn, Chip, F, Field, Label, Sheet, T } from "./ui";
import { useToast } from "./Toast";

export function TxSheet({
  visible,
  type,
  onClose,
}: {
  visible: boolean;
  type: TxType;
  onClose: () => void;
}) {
  const { c } = useTheme();
  const { state, addTx } = useStore();
  const { show } = useToast();
  const [kind, setKind] = useState<TxType>(type);
  const [amount, setAmount] = useState("");
  const [tag, setTag] = useState(PLATFORMS[0].name);
  const [note, setNote] = useState("");

  const options = kind === "in" ? PLATFORMS : EXPENSES;
  const activeTag = options.some((o) => o.name === tag) ? tag : options[0].name;
  const autoHint = kind === "in" && state.settings.autoShift && !state.activeShift;

  const save = () => {
    const value = parseAmount(amount);
    if (!Number.isFinite(value) || value <= 0) {
      show("coloca um valor válido", "alert-circle");
      return;
    }
    const res = addTx({ type: kind, amount: value, tag: activeTag, note });
    onClose();
    show(res.autoStarted ? "lançado · turno iniciado" : "lançado");
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={kind === "in" ? "Quanto você ganhou?" : "Quanto você gastou?"}
      subtitle={kind === "in" ? "soma no seu dia na hora" : "entra no seu custo"}
    >
      <View style={{ gap: 16 }}>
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
              { k: "in" as TxType, label: "Ganhei", icon: "arrow-down" },
              { k: "out" as TxType, label: "Gastei", icon: "arrow-up" },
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
                style={{ flex: 1, borderColor: on ? c.accent + "55" : "transparent", backgroundColor: on ? c.accent + "1A" : "transparent" }}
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
            borderRadius: 18,
            paddingHorizontal: 16,
            paddingVertical: 8,
          }}
        >
          <T size={22} weight="displayBold" color={c.muted}>
            R$
          </T>
          <TextInput
            value={amount}
            onChangeText={setAmount}
            placeholder="0,00"
            placeholderTextColor={c.muted2}
            keyboardType="decimal-pad"
            autoFocus
            selectionColor={c.accent}
            style={{
              flex: 1,
              fontFamily: F.displayHeavy,
              fontSize: 38,
              color: c.text,
              letterSpacing: -1,
              paddingVertical: 6,
            }}
          />
        </View>

        <View style={{ gap: 9 }}>
          <Label>{kind === "in" ? "De onde veio" : "Tipo de gasto"}</Label>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {options.map((p) => (
              <Chip
                key={p.name}
                label={p.name}
                color={p.color}
                active={activeTag === p.name}
                onPress={() => setTag(p.name)}
              />
            ))}
          </View>
        </View>

        <Field
          label="Observação (opcional)"
          value={note}
          onChangeText={setNote}
          placeholder={kind === "in" ? "ex: corrida longa" : "ex: posto shell"}
          maxLength={80}
        />

        {autoHint ? (
          <T size={11} color={c.muted} style={{ textAlign: "center" }}>
            esse ganho inicia o turno automaticamente
          </T>
        ) : null}

        <Btn title={kind === "in" ? "Lançar ganho" : "Lançar gasto"} icon="checkmark" onPress={save} />
      </View>
    </Sheet>
  );
}
