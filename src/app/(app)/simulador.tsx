import React, { useMemo, useState } from "react";
import { View } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import {
  Btn,
  Card,
  Divider,
  Field,
  Label,
  PageHeader,
  Row,
  Screen,
  Stat,
  T,
} from "@/components/ui";
import { Money } from "@/components/SafeMode";
import { useStore } from "@/lib/store";
import { useTheme } from "@/lib/theme";
import { monthStats } from "@/lib/stats";
import { buildReport } from "@/lib/report";
import { money, parseAmount, round2 } from "@/lib/format";

const toInput = (n: number) => (n > 0 ? n.toFixed(2).replace(".", ",") : "");

export default function Simulador() {
  const { state } = useStore();
  const { c } = useTheme();
  const router = useRouter();

  const month = monthStats(state);
  const report = buildReport(state, "month");
  const daysElapsed = Math.max(1, new Date().getDate());
  const baseDaily = month.net / daysElapsed;
  // Com poucas corridas a média fica distorcida; aí usamos um valor de mercado.
  const realTicket =
    report.current.deliveries >= 5
      ? report.current.gross / report.current.deliveries
      : 8;
  const avgTicket = round2(Math.min(80, Math.max(4, realTicket)));

  const [rides, setRides] = useState("2");
  const [ticket, setTicket] = useState(toInput(avgTicket));
  const [cost, setCost] = useState("");
  const [days, setDays] = useState(String(state.settings.workDays || 6));

  const extraRides = Math.max(0, parseAmount(rides) || 0);
  const avg = Math.max(0, parseAmount(ticket) || 0);
  const extraCost = Math.max(0, parseAmount(cost) || 0);
  const workDays = Math.min(7, Math.max(1, Math.round(parseAmount(days) || 0)));
  const workDaysMonth = Math.max(1, Math.round((30 * workDays) / 7));

  const extraPerDay = round2(extraRides * avg - extraCost);
  const runRate = round2(baseDaily * 30);
  const projected = round2(runRate + extraPerDay * workDaysMonth);
  const year = round2(projected * 12);
  const positive = extraPerDay >= 0;

  const scenarios = useMemo(
    () => [
      { label: "+1 corrida/dia", value: round2((1 * avg - extraCost) * workDaysMonth) },
      { label: "+1 dia/semana", value: round2(baseDaily * (30 / 7)) },
      { label: "R$ 1 mais por corrida", value: round2(1 * extraRides * workDaysMonth) },
    ],
    [avg, extraCost, workDaysMonth, baseDaily, extraRides]
  );

  return (
    <Screen>
      <PageHeader
        title="E se...?"
        subtitle="Simule antes de mudar a rotina"
        right={
          <Btn title="Fechar" small variant="ghost" onPress={() => router.back()} />
        }
      />

      <Card tone="accent" style={{ padding: 18 }}>
        <Label>Projeção de sobra no mês</Label>
        <Money
          value={projected}
          size={38}
          weight="displayHeavy"
          color={projected < 0 ? c.red : c.text}
          style={{ letterSpacing: -1.4, marginTop: 4 }}
        />
        <T size={11} color={c.muted} style={{ marginTop: 3 }}>
          No ritmo atual: {money(runRate)} por mês
        </T>
        <Row style={{ marginTop: 12 }}>
          <T size={11.5} color={c.muted}>
            Diferença
          </T>
          <T size={13} weight="bold" color={positive ? c.accent : c.red}>
            {positive ? "+" : "−"}
            {money(Math.abs(projected - runRate))}
          </T>
        </Row>
        <Row style={{ marginTop: 6 }}>
          <T size={11.5} color={c.muted}>
            Em 1 ano
          </T>
          <T size={12} weight="semi">
            {money(year)}
          </T>
        </Row>
      </Card>

      <Card style={{ marginTop: 12 }}>
        <Label>O que muda</Label>
        <Row style={{ gap: 10, marginTop: 10 }}>
          <View style={{ flex: 1 }}>
            <Field
              label="Corridas extras por dia"
              value={rides}
              onChangeText={setRides}
              keyboardType="number-pad"
              placeholder="2"
            />
          </View>
          <View style={{ flex: 1 }}>
            <Field
              label="Ganho por corrida"
              value={ticket}
              onChangeText={setTicket}
              keyboardType="decimal-pad"
              placeholder="8,00"
            />
          </View>
        </Row>
        <Row style={{ gap: 10, marginTop: 10 }}>
          <View style={{ flex: 1 }}>
            <Field
              label="Gasto extra por dia"
              value={cost}
              onChangeText={setCost}
              keyboardType="decimal-pad"
              placeholder="0,00"
            />
          </View>
          <View style={{ flex: 1 }}>
            <Field
              label="Dias por semana"
              value={days}
              onChangeText={setDays}
              keyboardType="number-pad"
              placeholder="6"
            />
          </View>
        </Row>
        <T size={10.5} color={c.muted} style={{ marginTop: 8, lineHeight: 15 }}>
          A conta usa sua média real do mês ({money(baseDaily)} de sobra por dia) e{" "}
          {workDaysMonth} dias de trabalho no mês.
        </T>
      </Card>

      <Row style={{ gap: 9, marginTop: 12 }}>
        <Stat
          k="Extra por dia"
          v={`${positive ? "+" : "−"}${money(Math.abs(extraPerDay))}`}
          tone={positive ? "green" : "red"}
        />
        <Stat k="Extra no mês" v={money(extraPerDay * workDaysMonth)} tone={positive ? "green" : "red"} />
      </Row>

      <Card style={{ marginTop: 12 }}>
        <Label>Outros cenários</Label>
        {scenarios.map((s) => (
          <View key={s.label}>
            <Row style={{ paddingVertical: 10 }}>
              <T size={12} weight="semi">
                {s.label}
              </T>
              <T size={12} weight="bold" color={s.value >= 0 ? c.accent : c.red}>
                {s.value >= 0 ? "+" : "−"}
                {money(Math.abs(s.value))}/mês
              </T>
            </Row>
            <Divider />
          </View>
        ))}
        <T size={10.5} color={c.muted} style={{ marginTop: 10, lineHeight: 15 }}>
          Simulação é estimativa. Ela não altera seus lançamentos nem sua meta.
        </T>
      </Card>

      <View
        style={{
          marginTop: 12,
          borderRadius: 16,
          borderWidth: 1,
          borderColor: c.line,
          padding: 12,
          flexDirection: "row",
          gap: 10,
        }}
      >
        <Ionicons name="bulb-outline" size={18} color={c.amber} />
        <T size={10.5} color={c.muted} style={{ flex: 1, lineHeight: 15 }}>
          Se o cenário positivo depender de rodar mais, comece por um dia extra na semana. Cansa
          menos e é mais fácil de manter.
        </T>
      </View>
    </Screen>
  );
}
