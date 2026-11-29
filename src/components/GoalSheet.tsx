import React, { useState } from "react";
import { View } from "react-native";
import { useStore } from "@/lib/store";
import { useTheme } from "@/lib/theme";
import { parseAmount, money } from "@/lib/format";
import { goalPlan } from "@/lib/goals";
import { Btn, Card, Field, Row, Sheet, T, Toggle } from "./ui";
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
  const [workDays, setWorkDays] = useState("6");
  const [smart, setSmart] = useState(true);

  if (visible && !seed) {
    setSeed(true);
    setGoal(toInput(state.settings.dailyGoal));
    setReserve(toInput(state.settings.reserveGoal));
    setPct(String(state.settings.reservePct ?? 0));
    setWorkDays(String(state.settings.workDays || 6));
    setSmart(state.settings.smartGoal !== false);
  }
  if (!visible && seed) setSeed(false);

  const preview = goalPlan({
    ...state,
    settings: {
      ...state.settings,
      dailyGoal: Math.max(0, parseAmount(goal)),
      workDays: Math.min(7, Math.max(1, Math.round(parseAmount(workDays) || 6))),
      smartGoal: smart,
    },
  });

  const save = () => {
    updateSettings({
      dailyGoal: personal ? state.settings.dailyGoal : Math.max(0, parseAmount(goal)),
      reserveGoal: Math.max(0, parseAmount(reserve)),
      reservePct: Math.min(100, Math.max(0, parseAmount(pct))),
      workDays: Math.min(7, Math.max(1, Math.round(parseAmount(workDays) || 6))),
      smartGoal: smart,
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

      {personal ? null : (
        <>
          <Field
            label="Quantos dias por semana você roda?"
            value={workDays}
            onChangeText={setWorkDays}
            keyboardType="number-pad"
            placeholder="6"
            hint="A meta inteligente divide as contas fixas por esses dias."
          />
          <Toggle
            label="Meta inteligente"
            desc="Soma contas fixas, parcela da moto e reserva no que você precisa faturar."
            value={smart}
            onChange={setSmart}
          />
          {smart ? (
            <Card style={{ marginTop: 4, marginBottom: 10 }}>
              <T size={11.5} color={c.muted} style={{ lineHeight: 17 }}>
                Pra sobrar {money(preview.netGoal)} e ainda cobrir o dia, fature{" "}
                <T size={11.5} weight="bold" color={c.accent}>
                  {money(preview.grossGoal)}
                </T>
                .
              </T>
              {preview.parts.slice(1).map((p) => (
                <Row key={p.label} style={{ marginTop: 7 }}>
                  <T size={10.5} color={c.muted}>
                    {p.label}
                  </T>
                  <T size={10.5} weight="semi">
                    {money(p.value)}
                  </T>
                </Row>
              ))}
              <T size={9.5} color={c.muted2} style={{ marginTop: 8 }}>
                {preview.workDaysMonth} dias de trabalho no mês.
              </T>
            </Card>
          ) : null}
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
