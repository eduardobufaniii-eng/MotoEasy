import React, { useState } from "react";
import { TextInput, View } from "react-native";
import { useStore } from "@/lib/store";
import { useTheme } from "@/lib/theme";
import { parseAmount } from "@/lib/format";
import { EXPENSES, PERSONAL_INCOME, PLATFORMS, platformColor, type Tx, type TxType } from "@/lib/types";
import { Btn, Chip, F, Field, Label, Sheet, T } from "./ui";
import { useToast } from "./Toast";

export function TxSheet({
  visible,
  type,
  editTx,
  onClose,
  personal = false,
}: {
  visible: boolean;
  type: TxType;
  editTx?: Tx | null;
  onClose: () => void;
  personal?: boolean;
}) {
  const { c } = useTheme();
  const { state, addTx, updateTx } = useStore();
  const { show } = useToast();
  const [kind, setKind] = useState<TxType>(type);
  const [amount, setAmount] = useState("");
  const [tag, setTag] = useState(personal ? PERSONAL_INCOME[0].name : PLATFORMS[0].name);
  const [note, setNote] = useState("");

  // Ajusta os campos na abertura sem efeito: evita render em cascata.
  const openKey = visible ? (editTx?.id ?? `new-${type}`) : null;
  const [seed, setSeed] = useState<string | null>(null);
  if (openKey !== seed) {
    setSeed(openKey);
    if (openKey) {
      if (editTx) {
        setKind(editTx.type);
        setAmount(editTx.amount.toFixed(2).replace(".", ","));
        setTag(editTx.tag);
        setNote(editTx.note ?? "");
      } else {
        setKind(type);
        setAmount("");
        setTag(personal ? PERSONAL_INCOME[0].name : PLATFORMS[0].name);
        setNote("");
      }
    }
  }

  const base = kind === "in" ? (personal ? PERSONAL_INCOME : PLATFORMS) : EXPENSES;
  // Mantém a categoria original ao editar (ex.: retirada da reserva), mas nunca
  // deixa uma categoria de ganho escapar pra um gasto.
  const options =
    base.some((o) => o.name === tag) || !editTx || editTx.type !== kind
      ? base
      : [...base, { name: tag, color: platformColor(tag) }];
  const activeTag = options.some((o) => o.name === tag) ? tag : options[0].name;
  const autoHint = !personal && kind === "in" && state.settings.autoShift && !state.activeShift;

  const save = () => {
    const value = parseAmount(amount);
    if (!Number.isFinite(value) || value <= 0) {
      show("Informe um valor válido.", "alert-circle");
      return;
    }
    if (editTx) {
      updateTx(editTx.id, { type: kind, amount: value, tag: activeTag, note: note.trim() || null });
      onClose();
      show("Lançamento atualizado.");
      return;
    }
    const res = addTx({ type: kind, amount: value, tag: activeTag, note });
    onClose();
    show(res.autoStarted ? "Lançado. Turno iniciado." : "Lançado.");
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={
        editTx
          ? "Editar lançamento"
          : kind === "in"
            ? personal
              ? "Quanto entrou?"
              : "Quanto você ganhou?"
            : "Quanto você gastou?"
      }
      subtitle={
        editTx
          ? "Corrija o valor, o tipo ou a observação"
          : kind === "in"
            ? personal
              ? "Entra no seu mês"
              : "Soma no seu dia na hora"
            : "Entra no seu custo"
      }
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
                onPress={() => {
                  setKind(opt.k);
                  const next = opt.k === "in" ? (personal ? PERSONAL_INCOME : PLATFORMS) : EXPENSES;
                  if (!next.some((o) => o.name === tag)) setTag(next[0].name);
                }}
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
          placeholder={
            kind === "in"
              ? personal
                ? "Ex.: venda da moto antiga"
                : "Ex.: corrida longa"
              : "Ex.: posto Shell"
          }
          maxLength={80}
        />

        {autoHint ? (
          <T size={11} color={c.muted} style={{ textAlign: "center" }}>
            Esse ganho inicia o turno automaticamente.
          </T>
        ) : null}

        <Btn
          title={
            editTx
              ? "Salvar alterações"
              : kind === "in"
                ? personal
                  ? "Lançar entrada"
                  : "Lançar ganho"
                : "Lançar gasto"
          }
          icon="checkmark"
          onPress={save}
        />
      </View>
    </Sheet>
  );
}
