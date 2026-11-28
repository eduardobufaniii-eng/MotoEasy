import React, { useState } from "react";
import { View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import {
  Badge,
  Bar,
  Btn,
  Card,
  Chip,
  Divider,
  Label,
  PageHeader,
  Row,
  Screen,
  Sheet,
  Stat,
  T,
  TimeField,
  Toggle,
} from "@/components/ui";
import { ShiftCard } from "@/components/ShiftCard";
import { useStore } from "@/lib/store";
import { useTheme } from "@/lib/theme";
import { dayStats, shiftHours, shiftIncome, shiftKm } from "@/lib/stats";
import { clamp, hm, money, num } from "@/lib/format";
import { WATCH_APPS, platformColor } from "@/lib/types";

export default function Turnos() {
  const { state, updateSettings } = useStore();
  const { c } = useTheme();
  const [summary, setSummary] = useState(false);

  const day = dayStats(state);
  const s = state.settings;
  const goal = s.dailyGoal;
  const pct = goal > 0 ? day.net / goal : 0;
  const history = state.shifts.slice(0, 12);

  const toggleWatch = (app: string) => {
    const list = s.watchApps.includes(app)
      ? s.watchApps.filter((x) => x !== app)
      : [...s.watchApps, app];
    updateSettings({ watchApps: list });
  };

  return (
    <Screen>
      <PageHeader title="Turnos" subtitle="seu dia do início ao fim" />

      <ShiftCard />

      <Row style={{ gap: 9, marginTop: 12 }}>
        <Stat k="Horas hoje" v={`${day.hours.toFixed(1)}h`} />
        <Stat k="Km hoje" v={num(day.km)} />
      </Row>
      <Row style={{ gap: 9, marginTop: 9 }}>
        <Stat k="Ganhos hoje" v={money(day.gross)} tone="green" />
        <Stat k="Sobra/hora" v={day.hours >= 0.25 ? money(day.net / day.hours) : "—"} tone={day.net < 0 ? "red" : undefined} />
      </Row>

      <Card style={{ marginTop: 12 }}>
        <Row>
          <Label>Automação</Label>
          <Badge text="beta" color={c.violet} />
        </Row>

        <Toggle
          label="Iniciar ao abrir app de entrega"
          desc="quando iFood, 99Food ou outro app vigiado fica na frente"
          value={s.autoApp}
          onChange={(v) => updateSettings({ autoApp: v })}
        />
        {s.autoApp ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 7, marginBottom: 6 }}>
            {WATCH_APPS.map((app) => (
              <Chip
                key={app}
                small
                label={app}
                active={s.watchApps.includes(app)}
                onPress={() => toggleWatch(app)}
              />
            ))}
          </View>
        ) : null}

        <Divider style={{ marginVertical: 4 }} />

        <Toggle
          label="Fechar o turno sozinho"
          desc="no horário que você escolher, com resumo do dia"
          value={s.autoClose}
          onChange={(v) => updateSettings({ autoClose: v })}
        />
        {s.autoClose ? (
          <View style={{ maxWidth: 150, marginBottom: 6 }}>
            <TimeField
              label="Horário de fechamento"
              value={s.closeHour}
              onChange={(v) => updateSettings({ closeHour: v })}
            />
          </View>
        ) : null}

        <Divider style={{ marginVertical: 4 }} />

        <Toggle
          label="Começar no primeiro ganho"
          desc="lançou um ganho, o turno abre sozinho"
          value={s.autoShift}
          onChange={(v) => updateSettings({ autoShift: v })}
        />

        <View
          style={{
            flexDirection: "row",
            gap: 8,
            backgroundColor: c.panel2,
            borderRadius: 12,
            padding: 10,
            marginTop: 8,
          }}
        >
          <Ionicons name="information-circle-outline" size={14} color={c.muted} />
          <T size={10} color={c.muted} style={{ flex: 1, lineHeight: 15 }}>
            a detecção de app na frente é real no Android, com a permissão “acesso ao uso”. no
            navegador/preview ela não roda — o resto da automação funciona igual.
          </T>
        </View>
      </Card>

      <Card style={{ marginTop: 12 }}>
        <Row>
          <View style={{ flex: 1 }}>
            <Label>Fechamento do dia</Label>
            <T size={13} weight="semi" style={{ marginTop: 3 }}>
              {money(day.net)} de sobra
            </T>
          </View>
          <Btn title="Ver resumo" icon="receipt-outline" small variant="soft" onPress={() => setSummary(true)} />
        </Row>
      </Card>

      <Card style={{ marginTop: 12 }}>
        <Row style={{ marginBottom: 2 }}>
          <Label>Histórico de turnos</Label>
          <T size={10.5} color={c.muted}>
            {state.shifts.length} turnos
          </T>
        </Row>
        {history.map((sh, i) => (
          <View
            key={sh.id}
            style={{
              paddingVertical: 11,
              borderTopWidth: i === 0 ? 0 : 1,
              borderColor: c.line,
            }}
          >
            <Row>
              <View style={{ flex: 1 }}>
                <T size={12.5} weight="semi">
                  {new Date(sh.start).toLocaleDateString("pt-BR", {
                    day: "2-digit",
                    month: "2-digit",
                  })}{" "}
                  · {hm(sh.start)} → {hm(sh.end)}
                </T>
                <T size={10.5} color={c.muted} style={{ marginTop: 2 }}>
                  {shiftHours(sh).toFixed(1)}h · {num(shiftKm(sh))} km ·{" "}
                  {money(shiftIncome(state, sh))}
                </T>
              </View>
              {sh.estimated ? <Badge text="km estimado" color={c.amber} /> : null}
            </Row>
          </View>
        ))}
      </Card>

      <Sheet
        visible={summary}
        onClose={() => setSummary(false)}
        title="Fechamento do dia"
        subtitle={new Date().toLocaleDateString("pt-BR", {
          weekday: "long",
          day: "2-digit",
          month: "long",
        })}
      >
        <View style={{ gap: 14 }}>
          <View
            style={{
              borderRadius: 18,
              borderWidth: 1,
              borderColor: c.accent + "44",
              backgroundColor: c.accent + "0E",
              padding: 16,
            }}
          >
            <Label>Sobrou no dia</Label>
            <T
              size={36}
              weight="displayHeavy"
              color={day.net < 0 ? c.red : c.text}
              style={{ letterSpacing: -1.4, marginTop: 4 }}
            >
              {day.net < 0 ? "−" : ""}
              {money(day.net)}
            </T>
            <T size={11} color={c.muted} style={{ marginTop: 2 }}>
              {money(day.gross)} de ganhos − {money(day.exp)} de gastos
            </T>
          </View>

          <Row style={{ gap: 9, alignItems: "stretch" }}>
            <Stat k="Horas" v={`${day.hours.toFixed(1)}h`} />
            <Stat k="Km" v={num(day.km)} />
            <Stat k="Sobra/hora" v={day.hours >= 0.25 ? money(day.net / day.hours) : "—"} />
          </Row>

          {day.platforms.length > 0 ? (
            <View>
              <Label>Ganhos por plataforma</Label>
              <View style={{ marginTop: 10, gap: 9 }}>
                {day.platforms.map((p) => {
                  const max = Math.max(...day.platforms.map((x) => x.value), 1);
                  return (
                    <View key={p.name} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                      <View
                        style={{
                          width: 7,
                          height: 7,
                          borderRadius: 4,
                          backgroundColor: platformColor(p.name),
                        }}
                      />
                      <T size={11} style={{ width: 76 }} numberOfLines={1}>
                        {p.name}
                      </T>
                      <View style={{ flex: 1 }}>
                        <Bar pct={p.value / max} color={platformColor(p.name)} height={5} />
                      </View>
                      <T size={10.5} weight="semi" color={c.muted} style={{ width: 62, textAlign: "right" }}>
                        {money(p.value)}
                      </T>
                    </View>
                  );
                })}
              </View>
            </View>
          ) : null}

          <View style={{ gap: 7 }}>
            <Row>
              <T size={10.5} color={c.muted}>
                meta de {money(goal)}
              </T>
              <T size={10.5} weight="bold" color={pct >= 1 ? c.accent : c.muted}>
                {Math.round(clamp(pct, 0, 1) * 100)}%
              </T>
            </Row>
            <Bar pct={clamp(pct, 0, 1)} />
          </View>

          <Btn title="Fechar" onPress={() => setSummary(false)} />
        </View>
      </Sheet>
    </Screen>
  );
}
