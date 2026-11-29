import React, { useMemo, useState } from "react";
import { Pressable, Share, View } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import {
  Bar,
  Btn,
  Card,
  Chip,
  Divider,
  Label,
  PageHeader,
  Row,
  Screen,
  Stat,
  T,
} from "@/components/ui";
import { Money, SafeToggle, useMoneyText } from "@/components/SafeMode";
import { useStore } from "@/lib/store";
import { useTheme } from "@/lib/theme";
import { buildReport, reportText, type ReportKind } from "@/lib/report";
import { costBreakdown } from "@/lib/cost";
import { hoursText, num } from "@/lib/format";
import { useToast } from "@/components/Toast";

export default function Relatorio() {
  const { state } = useStore();
  const { c } = useTheme();
  const router = useRouter();
  const { show } = useToast();
  const [kind, setKind] = useState<ReportKind>("week");
  const m = useMoneyText();

  const report = useMemo(() => buildReport(state, kind), [state, kind]);
  const cost = useMemo(() => costBreakdown(state), [state]);
  const cur = report.current;
  const prev = report.previous;

  const maxDay = Math.max(1, ...report.days.map((d) => Math.abs(d.net)));
  const bars = report.days.slice(-14);
  const maxPlatform = Math.max(1, ...cur.platforms.map((p) => p.value));
  const maxExpense = Math.max(1, ...cur.expenses.map((p) => p.value));

  const share = async () => {
    try {
      await Share.share({ message: reportText(report) });
    } catch {
      show("Não consegui abrir o compartilhamento neste aparelho.", "alert-circle");
    }
  };

  return (
    <Screen>
      <PageHeader
        title="Relatório"
        subtitle="Seu período em números"
        right={
          <Row style={{ gap: 8 }}>
            <SafeToggle />
            <Pressable
              onPress={() => router.back()}
              hitSlop={8}
              style={({ pressed }) => ({
                width: 38,
                height: 38,
                borderRadius: 19,
                backgroundColor: c.panel,
                borderWidth: 1,
                borderColor: c.line,
                alignItems: "center",
                justifyContent: "center",
                opacity: pressed ? 0.7 : 1,
              })}
            >
              <Ionicons name="close" size={19} color={c.muted} />
            </Pressable>
          </Row>
        }
      />

      <Row style={{ gap: 8, justifyContent: "flex-start", marginBottom: 12 }}>
        <Chip label="Semana" active={kind === "week"} onPress={() => setKind("week")} />
        <Chip label="Mês" active={kind === "month"} onPress={() => setKind("month")} />
        <T size={10.5} color={c.muted2} style={{ marginLeft: "auto" }}>
          {report.label}
        </T>
      </Row>

      <Card tone="accent" style={{ padding: 18 }}>
        <Label>Sobrou no período</Label>
        <Money
          value={cur.net}
          size={40}
          weight="displayHeavy"
          color={cur.net < 0 ? c.red : c.text}
          style={{ letterSpacing: -1.6, marginTop: 4 }}
        />
        <Row style={{ marginTop: 8 }}>
          <T size={11} color={c.muted}>
            {m(cur.gross)} de ganhos · {m(cur.exp)} de gastos
          </T>
          {report.deltaPct !== null ? (
            <T
              size={11}
              weight="bold"
              color={report.deltaPct >= 0 ? c.accent : c.red}
            >
              {report.deltaPct >= 0 ? "+" : ""}
              {report.deltaPct}% vs. anterior
            </T>
          ) : null}
        </Row>
        {report.bestDay ? (
          <T size={10.5} color={c.muted} style={{ marginTop: 8 }}>
            Melhor dia: {report.bestDay.label} · {m(report.bestDay.net)} de sobra
          </T>
        ) : null}
      </Card>

      <Row style={{ gap: 9, marginTop: 12 }}>
        <Stat k="Ganhos" v={m(cur.gross)} />
        <Stat k="Gastos" v={m(cur.exp)} tone="red" />
      </Row>
      <Row style={{ gap: 9, marginTop: 9 }}>
        <Stat k="Horas" v={cur.hours >= 0.1 ? hoursText(cur.hours) : "—"} />
        <Stat k="Km" v={cur.km > 0 ? num(cur.km) : "—"} />
      </Row>
      <Row style={{ gap: 9, marginTop: 9 }}>
        <Stat
          k="Sobra/hora"
          v={cur.hours >= 0.1 ? m(cur.perHour) : "—"}
          tone={cur.perHour < 0 ? "red" : "green"}
        />
        <Stat k="Corridas" v={`${cur.deliveries}`} />
      </Row>

      <Card style={{ marginTop: 12 }}>
        <Label>Comparado ao período anterior</Label>
        <Row style={{ marginTop: 10 }}>
          <T size={11.5} color={c.muted}>
            Antes
          </T>
          <T size={12} weight="semi">
            {m(prev.net)}
          </T>
        </Row>
        <Row style={{ marginTop: 6 }}>
          <T size={11.5} color={c.muted}>
            Agora
          </T>
          <T size={12} weight="semi" color={cur.net >= prev.net ? c.accent : c.red}>
            {m(cur.net)}
          </T>
        </Row>
        <T size={10.5} color={c.muted} style={{ marginTop: 10, lineHeight: 15 }}>
          {cur.net >= prev.net
            ? "Você está melhor que no período anterior. Continue no ritmo."
            : "O período veio abaixo do anterior. Veja se foi menos dia rodado ou mais gasto."}
        </T>
      </Card>

      <Card style={{ marginTop: 12 }}>
        <Row>
          <Label>Custo real</Label>
          <T size={10} color={c.muted2}>
            últimos {cost.days} dias
          </T>
        </Row>
        <Row style={{ gap: 9, marginTop: 10 }}>
          <Stat k="Por km" v={cost.totalPerKm > 0 ? m(cost.totalPerKm) : "—"} tone="amber" />
          <Stat
            k="Por corrida"
            v={cost.costPerDelivery > 0 ? m(cost.costPerDelivery) : "—"}
            tone="amber"
          />
        </Row>
        <Divider style={{ marginVertical: 12 }} />
        <Row>
          <T size={11.5} color={c.muted}>
            Combustível
          </T>
          <T size={12} weight="semi">
            {m(cost.fuel)}
          </T>
        </Row>
        <Row style={{ marginTop: 6 }}>
          <T size={11.5} color={c.muted}>
            Manutenção
          </T>
          <T size={12} weight="semi">
            {m(cost.maintenance)}
          </T>
        </Row>
        <Row style={{ marginTop: 6 }}>
          <T size={11.5} color={c.muted}>
            Contas fixas e parcela
          </T>
          <T size={12} weight="semi">
            {m(cost.fixed)}
          </T>
        </Row>
        <T size={10} color={c.muted2} style={{ marginTop: 8, lineHeight: 14 }}>
          {cost.source === "logs"
            ? "Combustível calculado pelos seus abastecimentos."
            : "Combustível estimado pelo consumo cadastrado da moto."}
        </T>
      </Card>

      <Card style={{ marginTop: 12 }}>
        <Label>Sobra por dia</Label>
        <Row style={{ gap: 4, alignItems: "flex-end", height: 92, marginTop: 12 }}>
          {bars.map((d) => {
            const h = Math.max(3, Math.round((Math.abs(d.net) / maxDay) * 78));
            return (
              <View key={d.key} style={{ flex: 1, alignItems: "center", gap: 4 }}>
                <View
                  style={{
                    width: "70%",
                    height: h,
                    borderRadius: 4,
                    backgroundColor: d.net < 0 ? c.red : c.accent,
                    opacity: d.net === 0 ? 0.25 : 1,
                  }}
                />
                <T size={7.5} color={c.muted2}>
                  {d.label}
                </T>
              </View>
            );
          })}
        </Row>
      </Card>

      {cur.platforms.length > 0 ? (
        <Card style={{ marginTop: 12 }}>
          <Label>De onde veio o dinheiro</Label>
          {cur.platforms.map((p) => (
            <View key={p.name} style={{ marginTop: 10 }}>
              <Row>
                <T size={11.5} weight="semi">
                  {p.name}
                </T>
                <T size={11.5} color={c.muted}>
                  {m(p.value)}
                </T>
              </Row>
              <View style={{ marginTop: 5 }}>
                <Bar pct={p.value / maxPlatform} height={5} />
              </View>
            </View>
          ))}
        </Card>
      ) : null}

      {cur.expenses.length > 0 ? (
        <Card style={{ marginTop: 12 }}>
          <Label>Para onde foi o dinheiro</Label>
          {cur.expenses.map((p) => (
            <View key={p.name} style={{ marginTop: 10 }}>
              <Row>
                <T size={11.5} weight="semi">
                  {p.name}
                </T>
                <T size={11.5} color={c.muted}>
                  {m(p.value)}
                </T>
              </Row>
              <View style={{ marginTop: 5 }}>
                <Bar pct={p.value / maxExpense} height={5} color={c.red} />
              </View>
            </View>
          ))}
        </Card>
      ) : null}

      <Row style={{ gap: 8, marginTop: 14 }}>
        <Btn title="Compartilhar" icon="share-outline" onPress={() => void share()} style={{ flex: 1 }} />
        <Btn
          title="E se...?"
          icon="flask-outline"
          variant="soft"
          onPress={() => router.push("/simulador")}
          style={{ flex: 1 }}
        />
      </Row>
    </Screen>
  );
}
