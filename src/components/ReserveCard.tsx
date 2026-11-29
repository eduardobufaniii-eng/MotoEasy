import React, { useState } from "react";
import { View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useStore } from "@/lib/store";
import { useTheme } from "@/lib/theme";
import { money, parseAmount } from "@/lib/format";
import { monthStats } from "@/lib/stats";
import { RESERVE_TAG, reserveSuggestion, reserveTotal } from "@/lib/reserve";
import { Bar, Btn, Card, Chip, Divider, Field, Label, Row, Sheet, Stat, T } from "./ui";
import { useToast } from "./Toast";
import { GoalSheet } from "./GoalSheet";

type Freq = "dia" | "semana" | "mes";

const FREQS: { id: Freq; label: string; factor: number }[] = [
  { id: "dia", label: "dia", factor: 1 },
  { id: "semana", label: "semana", factor: 7 },
  { id: "mes", label: "mês", factor: 30 },
];

const daysInMonth = () =>
  new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).getDate();

const toInput = (n: number) => (n > 0 ? n.toFixed(2).replace(".", ",") : "");

const durationText = (days: number) => {
  if (days <= 1) return "1 dia";
  if (days < 14) return `${days} dias`;
  if (days < 60) return `${Math.ceil(days / 7)} semanas`;
  return `${Math.ceil(days / 30)} meses`;
};

/**
 * Reserva de emergência: dinheiro separado do dia a dia.
 * Guardar entra como gasto da categoria Reserva; usar volta como entrada.
 */
export function ReserveCard() {
  const { state, addTx, updateSettings } = useStore();
  const { c } = useTheme();
  const { show } = useToast();

  const total = reserveTotal(state.tx);
  const goal = state.settings.reserveGoal;
  const pct = goal > 0 ? total / goal : 0;
  const month = monthStats(state);
  const suggestion = reserveSuggestion(month.net, state.settings.reservePct);

  const [sheet, setSheet] = useState<null | "put" | "take">(null);
  const [amount, setAmount] = useState("");
  const [goalSheet, setGoalSheet] = useState(false);

  const [freq, setFreq] = useState<Freq>("dia");
  const [plan, setPlan] = useState(() => toInput(state.settings.reserveDaily));

  const factor = FREQS.find((f) => f.id === freq)?.factor ?? 1;
  const parsedPlan = parseAmount(plan);
  const planValue = Number.isFinite(parsedPlan) ? Math.max(0, parsedPlan) : 0;
  const perDay = planValue / factor;
  const week = perDay * 7;
  const monthValue = perDay * daysInMonth();
  const year = perDay * 365;
  const falta = Math.max(0, goal - total);
  const daysToGoal = perDay > 0 ? Math.ceil(falta / perDay) : 0;
  const today = new Date();
  const goalDate =
    daysToGoal > 0 ? new Date(today.getTime() + daysToGoal * 86_400_000) : null;
  // ritmo diário para bater a meta em 6 meses
  const suggestDaily = goal > 0 ? goal / 180 : 0;

  const open = (kind: "put" | "take") => {
    const base = kind === "put" && perDay > 0 ? perDay : suggestion;
    setAmount(kind === "put" && base > 0 ? base.toFixed(2).replace(".", ",") : "");
    setSheet(kind);
  };

  const save = () => {
    const value = Math.round(parseAmount(amount) * 100) / 100;
    if (!(value > 0)) {
      show("Coloque um valor maior que zero.", "alert-circle");
      return;
    }
    if (sheet === "take" && value > total) {
      show(`Você só tem ${money(total)} na reserva.`, "alert-circle");
      return;
    }
    const putting = sheet === "put";
    addTx({
      type: putting ? "out" : "in",
      amount: value,
      tag: RESERVE_TAG,
      note: putting ? "Guardado na reserva" : "Usado da reserva",
      silent: true,
    });
    setSheet(null);
    show(putting ? `${money(value)} guardado na reserva.` : `${money(value)} retirado da reserva.`);
  };

  const changeFreq = (next: Freq) => {
    if (next === freq) return;
    const value = parseAmount(plan);
    if (value > 0) {
      const nextFactor = FREQS.find((f) => f.id === next)?.factor ?? 1;
      setPlan(toInput((value / factor) * nextFactor));
    }
    setFreq(next);
  };

  const savePlan = () => {
    updateSettings({ reserveDaily: Math.round(perDay * 100) / 100 });
    show(perDay > 0 ? `Plano salvo: ${money(perDay)} por dia.` : "Plano de guardar desligado.");
  };

  return (
    <Card style={{ marginTop: 12 }}>
      <Row>
        <Row style={{ justifyContent: "flex-start", gap: 10 }}>
          <View
            style={{
              width: 36,
              height: 36,
              borderRadius: 12,
              backgroundColor: c.blue + "18",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Ionicons name="shield-checkmark-outline" size={18} color={c.blue} />
          </View>
          <View>
            <Label>Reserva de emergência</Label>
            <T size={22} weight="displayBold" style={{ marginTop: 2 }}>
              {money(total)}
            </T>
          </View>
        </Row>
        <Btn
          title="Editar meta"
          icon="create-outline"
          small
          variant="ghost"
          onPress={() => setGoalSheet(true)}
        />
      </Row>

      {goal > 0 ? (
        <View style={{ marginTop: 12, gap: 6 }}>
          <Row>
            <T size={10.5} color={c.muted}>
              {Math.round(Math.min(1, pct) * 100)}% da meta
            </T>
            <T size={10.5} weight="semi" color={c.muted}>
              de {money(goal)}
            </T>
          </Row>
          <Bar pct={Math.min(1, pct)} color={c.blue} />
        </View>
      ) : (
        <T size={10.5} color={c.muted} style={{ marginTop: 10, lineHeight: 15 }}>
          Defina uma meta para saber quanto falta para ficar tranquilo com qualquer imprevisto.
        </T>
      )}

      {suggestion > 0 ? (
        <T size={10.5} color={c.muted} style={{ marginTop: 10, lineHeight: 15 }}>
          Sugestão deste mês: guardar {money(suggestion)} ({state.settings.reservePct}% do que
          sobrou). Você decide o valor.
        </T>
      ) : null}

      <Row style={{ gap: 8, marginTop: 12 }}>
        <Btn
          title="Guardar"
          icon="arrow-down-circle-outline"
          small
          variant="soft"
          onPress={() => open("put")}
          style={{ flex: 1 }}
        />
        <Btn
          title="Usar"
          icon="arrow-up-circle-outline"
          small
          variant="ghost"
          disabled={total <= 0}
          onPress={() => open("take")}
          style={{ flex: 1 }}
        />
      </Row>

      <Divider style={{ marginVertical: 14 }} />

      <Label>Plano de guardar</Label>
      <T size={10.5} color={c.muted} style={{ marginTop: 6, lineHeight: 15 }}>
        Escolha o valor por dia, semana ou mês e veja quanto junta no fim do período.
      </T>

      <Row style={{ gap: 7, marginTop: 10, justifyContent: "flex-start" }}>
        {FREQS.map((f) => (
          <Chip
            key={f.id}
            small
            label={`Por ${f.label}`}
            active={freq === f.id}
            onPress={() => changeFreq(f.id)}
          />
        ))}
      </Row>

      <Row style={{ gap: 10, marginTop: 10, alignItems: "flex-end" }}>
        <View style={{ flex: 1 }}>
          <Field
            label={`Valor por ${freq}`}
            value={plan}
            onChangeText={setPlan}
            keyboardType="decimal-pad"
            placeholder="Ex.: 5,00"
          />
        </View>
        <Btn title="Salvar plano" small variant="soft" onPress={savePlan} />
      </Row>

      {planValue > 0 ? (
        <>
          <Row style={{ gap: 9, marginTop: 12 }}>
            <Stat k="Por dia" v={money(perDay)} />
            <Stat k="1 semana" v={money(week)} />
          </Row>
          <Row style={{ gap: 9, marginTop: 9 }}>
            <Stat k="1 mês" v={money(monthValue)} />
            <Stat k="1 ano" v={money(year)} />
          </Row>
          {goal > 0 ? (
            <T size={10.5} color={c.muted} style={{ marginTop: 10, lineHeight: 15 }}>
              {falta <= 0
                ? "Meta já batida. Agora é só manter o hábito."
                : `No ritmo de ${money(perDay)} por dia, você chega na meta em ${durationText(
                    daysToGoal
                  )}${goalDate ? ` (${goalDate.toLocaleDateString("pt-BR")})` : ""}.`}
            </T>
          ) : null}
        </>
      ) : null}

      {goal > 0 && falta > 0 && planValue <= 0 ? (
        <Row style={{ gap: 10, marginTop: 12 }}>
          <T size={10.5} color={c.muted} style={{ flex: 1, lineHeight: 15 }}>
            Quer chegar na meta em 6 meses? Guarde {money(suggestDaily)} por dia.
          </T>
          <Btn
            title="Usar"
            small
            variant="ghost"
            onPress={() => {
              setFreq("dia");
              setPlan(toInput(suggestDaily));
            }}
          />
        </Row>
      ) : null}

      <Sheet
        visible={sheet !== null}
        onClose={() => setSheet(null)}
        title={sheet === "take" ? "Usar da reserva" : "Guardar na reserva"}
        subtitle={
          sheet === "take"
            ? "O valor volta para o seu saldo do mês"
            : "O valor sai do saldo e fica separado para imprevistos"
        }
      >
        <Field
          label="Valor (R$)"
          value={amount}
          onChangeText={setAmount}
          keyboardType="decimal-pad"
          placeholder="Ex.: 100,00"
        />
        <T size={10.5} color={c.muted} style={{ marginTop: -4, marginBottom: 12, lineHeight: 15 }}>
          {sheet === "take"
            ? `Disponível na reserva: ${money(total)}.`
            : "Guardar não é gasto perdido: o dinheiro fica separado e você pode usar quando precisar."}
        </T>
        <Btn
          title={sheet === "take" ? "Retirar" : "Guardar"}
          icon="checkmark"
          onPress={save}
        />
      </Sheet>

      <GoalSheet visible={goalSheet} onClose={() => setGoalSheet(false)} />
    </Card>
  );
}
