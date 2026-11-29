import React, { useState } from "react";
import { View } from "react-native";
import { useStore } from "@/lib/store";
import { useTheme } from "@/lib/theme";
import { parseAmount } from "@/lib/format";
import { Btn, Field, Row, Sheet, T } from "./ui";
import { useToast } from "./Toast";

const toInput = (n: number) => (n > 0 ? n.toFixed(2).replace(".", ",") : "");

/**
 * Meta de lucro do dia e meta da reserva de emergência.
 * Lucro = ganhos menos gastos, então a meta não soma os gastos por cima.
 */
export function GoalSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { state, updateSettings } = useStore();
  const { c } = useTheme();
  const { show } = useToast();
  const personal = state.settings.mode === "pessoal";
  const [seed, setSeed] = useState(false);
  const [goal, setGoal] = useState("");
  const [reserve, setReserve] = useState("");
  const [pct, setPct] = useState("");

  if (visible && !seed) {
    setSeed(true);
    setGoal(toInput(state.settings.dailyGoal));
    setReserve(toInput(state.settings.reserveGoal));
    setPct(String(state.settings.reservePct ?? 0));
  }
  if (!visible && seed) setSeed(false);

  const save = () => {
    updateSettings({
      dailyGoal: personal ? state.settings.dailyGoal : Math.max(0, parseAmount(goal)),
      reserveGoal: Math.max(0, parseAmount(reserve)),
      reservePct: Math.min(100, Math.max(0, parseAmount(pct))),
    });
    onClose();
    show("Meta atualizada.");
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={personal ? "Reserva de emergência" : "Sua meta"}
      subtitle={
        personal
          ? "Um valor guardado para imprevistos"
          : "Lucro é o que sobra depois dos gastos"
      }
    >
      {personal ? null : (
        <>
          <Field
            label="Meta de lucro do dia (R$)"
            value={goal}
            onChangeText={setGoal}
            keyboardType="decimal-pad"
            placeholder="Ex.: 150,00"
          />
          <T size={10.5} color={c.muted} style={{ marginTop: -4, marginBottom: 10, lineHeight: 15 }}>
            Se o dia rendeu R$ 100 e gastou R$ 30, o lucro é R$ 70. Deixe em branco para desligar a
            meta.
          </T>
        </>
      )}

      <Row style={{ gap: 10, alignItems: "flex-start" }}>
        <View style={{ flex: 1 }}>
          <Field
            label="Reserva (R$)"
            value={reserve}
            onChangeText={setReserve}
            keyboardType="decimal-pad"
            placeholder="Ex.: 1.000,00"
          />
        </View>
        <View style={{ width: 120 }}>
          <Field
            label="% do lucro"
            value={pct}
            onChangeText={setPct}
            keyboardType="number-pad"
            placeholder="10"
          />
        </View>
      </Row>
      <T size={10.5} color={c.muted} style={{ marginTop: -4, marginBottom: 12, lineHeight: 15 }}>
        {personal
          ? "A reserva aparece em Finanças. Todo valor guardado entra como gasto da categoria Reserva, então não conta como sobra."
          : "A reserva de emergência aparece em Grana. Todo valor guardado entra como gasto da categoria Reserva, então não conta como lucro."}
      </T>

      <Btn title="Salvar meta" icon="checkmark" onPress={save} />
    </Sheet>
  );
}
