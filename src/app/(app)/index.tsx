import React, { useState } from "react";
import { Pressable, View } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Screen, PageHeader, Card, Row, Label, T, Bar, Stat, Btn } from "@/components/ui";
import { ShiftCard } from "@/components/ShiftCard";
import { TxSheet } from "@/components/TxSheet";
import { VoiceSheet } from "@/components/VoiceSheet";
import { TxRow } from "@/components/TxRow";
import { PartsCard } from "@/components/PartsCard";
import { PilotAvatar } from "@/components/PilotAvatar";
import { GoalSheet } from "@/components/GoalSheet";
import { Money, SafeToggle, useMoneyText } from "@/components/SafeMode";
import { useStore } from "@/lib/store";
import { useTheme } from "@/lib/theme";
import { dayStats, monthStats } from "@/lib/stats";
import { clamp, keyOf, num } from "@/lib/format";
import { reserveTotal } from "@/lib/reserve";
import { installmentInfo } from "@/lib/reminders";
import { goalPlan } from "@/lib/goals";
import { pilotTips } from "@/lib/pilot";
import { dueInfo, formatDate } from "@/lib/dates";
import type { DueInfo } from "@/lib/dates";
import type { TxType, VehicleDoc } from "@/lib/types";

function Quick({
  icon,
  title,
  hint,
  tint,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  hint: string;
  tint: string;
  onPress: () => void;
}) {
  const { c } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({
        flex: 1,
        backgroundColor: c.panel,
        borderWidth: 1,
        borderColor: c.line,
        borderRadius: 18,
        padding: 13,
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        opacity: pressed ? 0.8 : 1,
      })}
    >
      <View
        style={{
          width: 36,
          height: 36,
          borderRadius: 12,
          backgroundColor: tint + "18",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Ionicons name={icon} size={17} color={tint} />
      </View>
      <View>
        <T size={12.5} weight="semi">
          {title}
        </T>
        <T size={9.5} color={c.muted}>
          {hint}
        </T>
      </View>
    </Pressable>
  );
}

export default function Painel() {
  const { state, vehicle, beginShift, stopShift, syncState, lastSync, syncWarning } = useStore();
  const { c } = useTheme();
  const router = useRouter();
  const [sheet, setSheet] = useState<TxType | null>(null);
  const [voice, setVoice] = useState(false);
  const [goalSheet, setGoalSheet] = useState(false);

  const day = dayStats(state);
  const month = monthStats(state);
  const personal = state.settings.mode === "pessoal";
  const monthKey = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, "0")}`;
  const openBills = state.bills.filter((b) => b.paidMonth !== monthKey);
  const openBillsTotal = openBills.reduce((a, b) => a + b.amount, 0);
  const docAlerts: { doc: VehicleDoc; info: DueInfo }[] = [];
  for (const doc of state.docs) {
    if (doc.vehicleId !== vehicle.id) continue;
    const info = dueInfo(doc.dueDate);
    if (info && info.days <= 30) docAlerts.push({ doc, info });
  }
  docAlerts.sort((a, b) => a.info.days - b.info.days);
  const nextDoc = docAlerts[0] ?? null;
  const pendingTrips = state.trips.filter((t) => t.status === "pending");
  const tripsToday = state.trips
    .filter((t) => t.status === "bike" && keyOf(t.start) === keyOf(new Date()))
    .reduce((a, t) => a + t.km, 0);
  const tripKmMonth = state.trips
    .filter((t) => t.status === "bike" && keyOf(t.start).startsWith(monthKey))
    .reduce((a, t) => a + t.km, 0);
  const plan = goalPlan(state);
  const tips = pilotTips(state, vehicle);
  const m = useMoneyText();
  const pct = plan.netGoal > 0 ? day.net / plan.netGoal : 0;
  const reserve = reserveTotal(state.tx);
  const reserveGoal = state.settings.reserveGoal;
  const reservePct = reserveGoal > 0 ? reserve / reserveGoal : 0;
  const perHour = day.hours >= 0.25 ? day.net / day.hours : 0;
  const perKm = day.km > 0 ? day.gross / day.km : 0;

  // no modo pessoal não tem turno: os km vêm dos abastecimentos do mês
  const fuelKmMonth = (() => {
    const sorted = [...state.fuelLogs]
      .filter((l) => l.odometer > 0)
      .sort((a, b) => a.odometer - b.odometer);
    let total = 0;
    for (let i = 1; i < sorted.length; i++) {
      if (!keyOf(sorted[i].ts).startsWith(monthKey)) continue;
      const d = sorted[i].odometer - sorted[i - 1].odometer;
      if (d > 0 && d <= 2000) total += d;
    }
    return total;
  })();
  const kmForMode = personal ? (tripKmMonth > 0 ? tripKmMonth : fuelKmMonth) : month.km;
  const monthCostKm = kmForMode > 0 ? month.exp / kmForMode : 0;
  const monthFuel = state.tx
    .filter((t) => t.type === "out" && t.tag === "Combustível" && keyOf(t.ts).startsWith(monthKey))
    .reduce((a, t) => a + t.amount, 0);
  const inst = installmentInfo(vehicle);
  const instAlert =
    inst && !inst.done && !inst.paidThisMonth && (inst.overdue || inst.dueToday || inst.days <= 5)
      ? inst
      : null;

  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Bom dia" : hour < 18 ? "Boa tarde" : "Boa noite";
  const dateLong = new Date().toLocaleDateString("pt-BR", {
    weekday: "long",
    day: "2-digit",
    month: "long",
  });

  return (
    <Screen>
      <PageHeader
        title={greeting}
        subtitle={dateLong}
        right={
          <Row style={{ gap: 8 }}>
            <SafeToggle always />
            <Pressable
              onPress={() => setVoice(true)}
              style={({ pressed }) => ({
                width: 42,
                height: 42,
                borderRadius: 21,
                backgroundColor: c.accent,
                alignItems: "center",
                justifyContent: "center",
                opacity: pressed ? 0.8 : 1,
              })}
            >
              <Ionicons name="mic" size={20} color="#06130B" />
            </Pressable>
            <Pressable
              onPress={() => router.push("/bot")}
              style={({ pressed }) => ({
                width: 42,
                height: 42,
                borderRadius: 21,
                backgroundColor: c.panel,
                borderWidth: 1,
                borderColor: c.line,
                alignItems: "center",
                justifyContent: "center",
                opacity: pressed ? 0.8 : 1,
              })}
            >
              <Ionicons name="chatbubble-ellipses" size={18} color={c.accent} />
            </Pressable>
          </Row>
        }
      />

      {personal ? (
        <Card tone="accent" style={{ padding: 18 }}>
          <Label>Gastei no mês</Label>
          <Money
            value={month.exp}
            size={42}
            weight="displayHeavy"
            style={{ letterSpacing: -1.8, marginTop: 4 }}
          />
          <T size={11.5} color={c.muted} style={{ marginTop: 2 }}>
            {month.gross > 0 ? `${m(month.gross)} de entradas` : "Sem entradas lançadas."}
          </T>
          <Row style={{ marginTop: 16 }}>
            <View>
              <Label>Km no mês</Label>
              <T size={18} weight="displayBold" style={{ marginTop: 3 }}>
                {num(kmForMode)}
              </T>
              {tripsToday > 0 ? (
                <T size={9.5} color={c.muted} style={{ marginTop: 2 }}>
                  Hoje: {num(tripsToday)} km
                </T>
              ) : null}
            </View>
            <View style={{ alignItems: "flex-end" }}>
              <Label>Contas em aberto</Label>
              <T size={18} weight="displayBold" color={openBillsTotal > 0 ? c.amber : c.accent} style={{ marginTop: 3 }}>
                {m(openBillsTotal)}
              </T>
            </View>
          </Row>

          <Pressable
            onPress={() => setGoalSheet(true)}
            style={({ pressed }) => ({ marginTop: 14, gap: 7, opacity: pressed ? 0.75 : 1 })}
          >
            <Row>
              <T size={10.5} weight="semi" color={c.muted}>
                Reserva de emergência {m(reserve)}
              </T>
              <Ionicons name="create-outline" size={13} color={c.muted2} />
            </Row>
            {reserveGoal > 0 ? <Bar pct={clamp(reservePct, 0, 1)} color={c.blue} /> : null}
          </Pressable>
        </Card>
      ) : (
        <Card tone="accent" style={{ padding: 18 }}>
          <Label>Sobrou hoje</Label>
          <Money
            value={day.net}
            signed
            size={42}
            weight="displayHeavy"
            color={day.net < 0 ? c.red : c.text}
            style={{ letterSpacing: -1.8, marginTop: 4 }}
          />
          <T size={11.5} color={c.muted} style={{ marginTop: 2 }}>
            {m(day.gross)} de ganhos · {m(day.exp)} de gastos
          </T>

          <Pressable
            onPress={() => setGoalSheet(true)}
            style={({ pressed }) => ({ marginTop: 16, gap: 7, opacity: pressed ? 0.75 : 1 })}
          >
            <Row>
              <T size={10.5} weight="semi" color={c.muted}>
                {plan.netGoal > 0 ? `Meta de lucro ${m(plan.netGoal)}` : "Definir meta de lucro"}
              </T>
              <Row style={{ gap: 6 }}>
                {plan.netGoal > 0 ? (
                  <T size={10.5} weight="bold" color={pct >= 1 ? c.accent : c.muted}>
                    {Math.round(Math.max(0, pct) * 100)}%
                  </T>
                ) : null}
                <Ionicons name="create-outline" size={13} color={c.muted2} />
              </Row>
            </Row>
            {plan.netGoal > 0 ? <Bar pct={clamp(pct, 0, 1)} /> : null}
            {plan.smart && plan.grossGoal > plan.netGoal ? (
              <T size={10} color={c.muted2} style={{ marginTop: 1, lineHeight: 14 }}>
                Meta inteligente: fature {m(plan.grossGoal)} pra cobrir contas e reserva.
              </T>
            ) : null}

            <Row style={{ marginTop: 5 }}>
              <Row style={{ gap: 4 }}>
                <T size={10.5} weight="semi" color={c.muted}>
                  Reserva
                </T>
                <Money value={reserve} size={10.5} weight="semi" color={c.muted} />
              </Row>
              <T size={10} color={c.muted2}>
                {reserveGoal > 0 ? `de ${m(reserveGoal)}` : "toque para definir"}
              </T>
            </Row>
            {reserveGoal > 0 ? <Bar pct={clamp(reservePct, 0, 1)} color={c.blue} /> : null}
          </Pressable>
        </Card>
      )}

      <View
        style={{
          marginTop: 12,
          borderRadius: 18,
          borderWidth: 1,
          borderColor: c.accent + "44",
          backgroundColor: c.accent + "10",
          padding: 13,
          flexDirection: "row",
          alignItems: "center",
          gap: 11,
        }}
      >
        <Pressable
          onPress={() => router.push("/bot")}
          style={({ pressed }) => ({
            flex: 1,
            flexDirection: "row",
            alignItems: "center",
            gap: 11,
            opacity: pressed ? 0.8 : 1,
          })}
        >
          <PilotAvatar size={38} />
          <View style={{ flex: 1, paddingRight: 4 }}>
            <T size={13} weight="semi">
              Piloto
            </T>
            <T size={10.5} color={c.muted} style={{ marginTop: 2 }} numberOfLines={1}>
              {personal
                ? "Fale ou escreva: “Gastei 80 de luz”"
                : "Fale ou escreva: “Ganhei 25 no iFood”"}
            </T>
          </View>
        </Pressable>
        <Pressable
          onPress={() => router.push({ pathname: "/bot", params: { fala: "1" } })}
          hitSlop={6}
          style={({ pressed }) => ({
            width: 38,
            height: 38,
            borderRadius: 19,
            backgroundColor: c.accent,
            alignItems: "center",
            justifyContent: "center",
            opacity: pressed ? 0.8 : 1,
          })}
        >
          <Ionicons name="mic" size={18} color="#06130B" />
        </Pressable>
      </View>

      {state.settings.quickActions ? (
        <Card style={{ marginTop: 12 }}>
          <Row>
            <Label>Atalho rápido</Label>
            <T size={9.5} color={c.muted2}>
              Um toque
            </T>
          </Row>
          <Row style={{ gap: 8, marginTop: 10 }}>
            <Btn
              title={personal ? "Entrada" : "Ganhei"}
              icon="arrow-down"
              small
              variant="soft"
              onPress={() => setSheet("in")}
              style={{ flex: 1 }}
            />
            <Btn
              title="Gastei"
              icon="arrow-up"
              small
              variant="ghost"
              onPress={() => setSheet("out")}
              style={{ flex: 1 }}
            />
            {personal ? (
              <Btn
                title="Relatório"
                icon="stats-chart-outline"
                small
                variant="ghost"
                onPress={() => router.push("/relatorio")}
                style={{ flex: 1 }}
              />
            ) : (
              <Btn
                title={state.activeShift ? "Fechar" : "Turno"}
                icon={state.activeShift ? "stop" : "play"}
                small
                variant="ghost"
                onPress={() => {
                  if (state.activeShift) void stopShift();
                  else beginShift("manual");
                }}
                style={{ flex: 1 }}
              />
            )}
          </Row>
        </Card>
      ) : null}

      {tips.length > 0 ? (
        <Card style={{ marginTop: 12 }}>
          <Row>
            <Row style={{ gap: 8, justifyContent: "flex-start" }}>
              <PilotAvatar size={26} />
              <Label>Piloto de olho</Label>
            </Row>
            <T size={9.5} color={c.muted2}>
              Agora
            </T>
          </Row>
          {tips.map((tip) => {
            const tint = tip.tone === "warn" ? c.amber : tip.tone === "good" ? c.accent : c.blue;
            const icon =
              tip.tone === "warn"
                ? "alert-circle-outline"
                : tip.tone === "good"
                  ? "trending-up-outline"
                  : "bulb-outline";
            return (
              <Pressable
                key={tip.id}
                onPress={() => {
                  if (tip.route) router.push(tip.route as any);
                }}
                style={({ pressed }) => ({
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 10,
                  paddingVertical: 10,
                  opacity: pressed ? 0.75 : 1,
                })}
              >
                <Ionicons name={icon} size={17} color={tint} />
                <View style={{ flex: 1 }}>
                  <T size={12} weight="semi">
                    {tip.title}
                  </T>
                  <T size={10.5} color={c.muted} style={{ marginTop: 2, lineHeight: 15 }}>
                    {tip.body}
                  </T>
                </View>
                {tip.cta ? (
                  <T size={9.5} weight="bold" color={tint}>
                    {tip.cta.toUpperCase()}
                  </T>
                ) : null}
              </Pressable>
            );
          })}
        </Card>
      ) : null}

      {!personal ? (
        <View style={{ marginTop: 12 }}>
          <ShiftCard />
        </View>
      ) : null}

      <Row style={{ gap: 10, marginTop: 12 }}>
        {personal ? (
          <>
            <Quick
              icon="water"
              title="Abastecer"
              hint="Litros e km"
              tint={c.amber}
              onPress={() => router.push("/abastecer")}
            />
            <Quick
              icon="receipt"
              title="Contas"
              hint="Aluguel, água e luz"
              tint={c.blue}
              onPress={() => router.push("/contas")}
            />
          </>
        ) : (
          <>
            <Quick
              icon="arrow-down"
              title="Ganhei"
              hint="Lançar corrida"
              tint={c.accent}
              onPress={() => setSheet("in")}
            />
            <Quick
              icon="arrow-up"
              title="Gastei"
              hint="Lançar gasto"
              tint={c.red}
              onPress={() => setSheet("out")}
            />
          </>
        )}
      </Row>

      {personal ? (
        <Row style={{ gap: 10, marginTop: 10 }}>
          <Quick
            icon="arrow-up"
            title="Gastei"
            hint="Lançar gasto"
            tint={c.red}
            onPress={() => setSheet("out")}
          />
          <Quick
            icon="location"
            title="Perto"
            hint="Oficina e posto"
            tint={c.violet}
            onPress={() => router.push("/perto")}
          />
        </Row>
      ) : null}

      {personal ? (
        <>
          <Row style={{ gap: 9, marginTop: 12 }}>
            <Stat k="Km no mês" v={num(kmForMode)} />
            <Stat k="Gasto/km" v={monthCostKm > 0 ? m(monthCostKm) : "—"} />
          </Row>
          <Row style={{ gap: 9, marginTop: 9 }}>
            <Stat k="Contas abertas" v={`${openBills.length}`} tone={openBills.length > 0 ? "amber" : "green"} />
            <Stat k="Combustível" v={m(monthFuel)} />
          </Row>
        </>
      ) : (
        <>
          <Row style={{ gap: 9, marginTop: 12 }}>
            <Stat k="Horas" v={`${day.hours.toFixed(1)}h`} />
            <Stat k="Km" v={num(day.km)} />
          </Row>
          <Row style={{ gap: 9, marginTop: 9 }}>
            <Stat k="Sobra/hora" v={day.hours >= 0.25 ? m(perHour, true) : "—"} tone={perHour < 0 ? "red" : "green"} />
            <Stat k="Ganho/km" v={day.km > 0 ? m(perKm) : "—"} />
          </Row>
        </>
      )}

      <Card style={{ marginTop: 12 }}>
        <Label>Atalhos rápidos</Label>
        <Row style={{ gap: 8, marginTop: 10, flexWrap: "wrap", justifyContent: "flex-start" }}>
          <Btn title="Contas" icon="receipt-outline" small variant="ghost" onPress={() => router.push("/contas")} />
          {personal ? null : (
            <Btn title="Viagens" icon="navigate-outline" small variant="ghost" onPress={() => router.push("/viagens")} />
          )}
          <Btn title="Combustível" icon="water-outline" small variant="ghost" onPress={() => router.push("/combustivel")} />
          <Btn
            title="Documentos"
            icon="document-text-outline"
            small
            variant="ghost"
            onPress={() => router.push("/documentos")}
          />
          <Btn
            title="Serviços"
            icon="construct-outline"
            small
            variant="ghost"
            onPress={() => router.push("/servicos")}
          />
          <Btn title="Perto de mim" icon="location-outline" small variant="ghost" onPress={() => router.push("/perto")} />
          <Btn title="Relatório" icon="stats-chart-outline" small variant="ghost" onPress={() => router.push("/relatorio")} />
          <Btn title="E se...?" icon="flask-outline" small variant="ghost" onPress={() => router.push("/simulador")} />
          <Btn title="Ajustes" icon="settings-outline" small variant="ghost" onPress={() => router.push("/config")} />
        </Row>
      </Card>

      {syncState !== "off" ? (
        <Pressable
          onPress={() => router.push("/config")}
          style={({ pressed }) => ({
            marginTop: 10,
            flexDirection: "row",
            alignItems: "center",
            gap: 7,
            paddingHorizontal: 4,
            opacity: pressed ? 0.6 : 1,
          })}
        >
          <Ionicons
            name={
              syncState === "error"
                ? "cloud-offline-outline"
                : syncState === "syncing"
                  ? "cloud-upload-outline"
                  : "cloud-done-outline"
            }
            size={14}
            color={syncState === "error" || syncWarning ? c.amber : c.accent}
          />
          <T size={10.5} color={syncState === "error" || syncWarning ? c.amber : c.muted} style={{ flex: 1 }}>
            {syncState === "error"
              ? "Sem conexão com a nuvem. Toque para tentar de novo."
              : syncState === "syncing"
                ? "Salvando na nuvem..."
                : syncWarning
                  ? "Salvo aqui, mas falta ativar a nuvem completa. Toque para ver."
                  : lastSync
                    ? `Salvo na nuvem às ${new Date(lastSync).toLocaleTimeString("pt-BR", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}.`
                    : "Salvando na nuvem..."}
          </T>
          <Ionicons name="chevron-forward" size={12} color={c.muted2} />
        </Pressable>
      ) : null}

      {openBillsTotal > 0 ? (
        <Pressable
          onPress={() => router.push("/contas")}
          style={({ pressed }) => ({
            marginTop: 12,
            borderRadius: 18,
            borderWidth: 1,
            borderColor: c.blue + "55",
            backgroundColor: c.blue + "10",
            padding: 13,
            opacity: pressed ? 0.8 : 1,
          })}
        >
          <Row>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1 }}>
              <View
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 11,
                  backgroundColor: c.blue + "18",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Ionicons name="receipt-outline" size={17} color={c.blue} />
              </View>
              <View style={{ flex: 1, paddingRight: 8 }}>
                <T size={12.5} weight="semi">
                  {openBills.length} conta{openBills.length > 1 ? "s" : ""} em aberto
                </T>
                <T size={10.5} color={c.muted} style={{ marginTop: 2 }}>
                  {m(openBillsTotal)} para pagar neste mês
                </T>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={16} color={c.muted2} />
          </Row>
        </Pressable>
      ) : null}

      {nextDoc ? (
        <Pressable
          onPress={() => router.push("/documentos")}
          style={({ pressed }) => ({
            marginTop: 12,
            borderRadius: 18,
            borderWidth: 1,
            borderColor: (nextDoc.info.overdue ? c.red : c.amber) + "55",
            backgroundColor: (nextDoc.info.overdue ? c.red : c.amber) + "10",
            padding: 13,
            opacity: pressed ? 0.8 : 1,
          })}
        >
          <Row>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1 }}>
              <View
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 11,
                  backgroundColor: (nextDoc.info.overdue ? c.red : c.amber) + "18",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Ionicons name="document-text-outline" size={17} color={nextDoc.info.overdue ? c.red : c.amber} />
              </View>
              <View style={{ flex: 1, paddingRight: 8 }}>
                <T size={12.5} weight="semi">
                  {nextDoc.doc.name} · {nextDoc.info.label}
                </T>
                <T size={10.5} color={c.muted} style={{ marginTop: 2 }}>
                  Vencimento em {formatDate(nextDoc.doc.dueDate)}
                  {docAlerts.length > 1
                    ? ` · e mais ${docAlerts.length - 1} ${
                        docAlerts.length === 2 ? "documento" : "documentos"
                      }`
                    : ""}
                </T>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={16} color={c.muted2} />
          </Row>
        </Pressable>
      ) : null}

      {pendingTrips.length > 0 ? (
        <Pressable
          onPress={() => router.push("/viagens")}
          style={({ pressed }) => ({
            marginTop: 12,
            borderRadius: 18,
            borderWidth: 1,
            borderColor: c.amber + "55",
            backgroundColor: c.amber + "10",
            padding: 13,
            opacity: pressed ? 0.8 : 1,
          })}
        >
          <Row>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1 }}>
              <View
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 11,
                  backgroundColor: c.amber + "18",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Ionicons name="navigate-outline" size={17} color={c.amber} />
              </View>
              <View style={{ flex: 1, paddingRight: 8 }}>
                <T size={12.5} weight="semi">
                  {pendingTrips.length} viagem{pendingTrips.length > 1 ? "s" : ""} detectada
                  {pendingTrips.length > 1 ? "s" : ""}
                </T>
                <T size={10.5} color={c.muted} style={{ marginTop: 2 }}>
                  {num(pendingTrips.reduce((a, t) => a + t.km, 0))} km aguardando sua confirmação
                </T>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={16} color={c.muted2} />
          </Row>
        </Pressable>
      ) : null}

      {instAlert ? (
        <Pressable
          onPress={() => router.push("/moto")}
          style={({ pressed }) => ({
            marginTop: 12,
            borderRadius: 18,
            borderWidth: 1,
            borderColor: (instAlert.overdue ? c.red : c.amber) + "55",
            backgroundColor: (instAlert.overdue ? c.red : c.amber) + "10",
            padding: 13,
            opacity: pressed ? 0.8 : 1,
          })}
        >
          <Row>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1 }}>
              <View
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 11,
                  backgroundColor: (instAlert.overdue ? c.red : c.amber) + "18",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Ionicons
                  name="calendar-outline"
                  size={17}
                  color={instAlert.overdue ? c.red : c.amber}
                />
              </View>
              <View style={{ flex: 1, paddingRight: 8 }}>
                <T size={12.5} weight="semi">
                  {instAlert.overdue
                    ? "Parcela da moto atrasada"
                    : instAlert.dueToday
                    ? "Parcela da moto vence hoje"
                    : `Parcela da moto em ${instAlert.days} dia${instAlert.days > 1 ? "s" : ""}`}
                </T>
                <T size={10.5} color={c.muted} style={{ marginTop: 2 }}>
                  {m(instAlert.amount)} · falta {m(instAlert.remainingValue)} ({instAlert.remaining}{" "}
                  de {instAlert.total})
                </T>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={16} color={c.muted2} />
          </Row>
        </Pressable>
      ) : null}

      <View style={{ marginTop: 12 }}>
        <PartsCard limit={2} onlyUrgent showLinks onSeeAll={() => router.push("/moto")} />
      </View>

      <Card style={{ marginTop: 12 }}>
        <Row style={{ marginBottom: 2 }}>
          <Label>Últimos lançamentos</Label>
          <Pressable onPress={() => router.push("/grana")} hitSlop={8}>
            <T size={10.5} weight="semi" color={c.accent}>
              Ver tudo
            </T>
          </Pressable>
        </Row>
        {state.tx.slice(0, 5).map((t, i, arr) => (
          <TxRow key={t.id} tx={t} last={i === arr.length - 1} />
        ))}
        {state.tx.length === 0 ? (
          <T size={11.5} color={c.muted} style={{ marginTop: 10 }}>
            Nenhum lançamento ainda. Comece pelo botão “{personal ? "Gastei" : "Ganhei"}”.
          </T>
        ) : null}
      </Card>

      {sheet ? (
        <TxSheet visible type={sheet} personal={personal} onClose={() => setSheet(null)} />
      ) : null}
      {voice ? <VoiceSheet visible onClose={() => setVoice(false)} /> : null}
      <GoalSheet visible={goalSheet} onClose={() => setGoalSheet(false)} />
    </Screen>
  );
}
