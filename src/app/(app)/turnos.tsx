import React, { useState } from "react";
import { Pressable, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import {
  Badge,
  Bar,
  Btn,
  Card,
  Chip,
  Divider,
  Field,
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
import { clamp, hm, hoursText, money, num, parseAmount, signedMoney } from "@/lib/format";
import { WATCH_APPS, platformColor } from "@/lib/types";
import { useToast } from "@/components/Toast";
import { useConfirm } from "@/components/Confirm";
import { agoText, askUsageAccess, useForegroundApp } from "@/lib/appUsage";

const pad2 = (n: number) => String(n).padStart(2, "0");

export default function Turnos() {
  const { state, updateSettings, updateShift, removeShift } = useStore();
  const { c } = useTheme();
  const { show } = useToast();
  const { confirm } = useConfirm();
  const [summary, setSummary] = useState(false);
  const [automation, setAutomation] = useState(false);

  const [editId, setEditId] = useState<string | null>(null);
  const [editDate, setEditDate] = useState("");
  const [editStart, setEditStart] = useState("");
  const [editEnd, setEditEnd] = useState("");
  const [editKmStart, setEditKmStart] = useState("");
  const [editKmEnd, setEditKmEnd] = useState("");

  const day = dayStats(state);
  const s = state.settings;
  const goal = s.dailyGoal;
  const pct = goal > 0 ? day.net / goal : 0;
  const history = state.shifts.slice(0, 12);
  const { app: lastApp, access, supported, recent } = useForegroundApp(s.autoApp);
  const automationOn = [s.autoApp, s.autoClose, s.autoShift].filter(Boolean).length;

  const openEdit = (id: string) => {
    const sh = state.shifts.find((x) => x.id === id);
    if (!sh) return;
    const d = new Date(sh.start);
    setEditId(id);
    setEditDate(`${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()}`);
    setEditStart(hm(sh.start));
    setEditEnd(hm(sh.end));
    setEditKmStart(String(Math.round(sh.kmStart)));
    setEditKmEnd(String(Math.round(sh.kmEnd)));
  };

  const closeEdit = () => setEditId(null);

  const saveEdit = () => {
    if (!editId) return;
    const dm = editDate.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    const st = editStart.match(/^(\d{1,2}):(\d{2})$/);
    const en = editEnd.match(/^(\d{1,2}):(\d{2})$/);
    if (!dm || !st || !en) {
      show("Data ou horário inválido.", "alert-circle");
      return;
    }
    const [, dd, mm, yy] = dm.map(Number);
    const [, sh, sm] = st.map(Number);
    const [, eh, em] = en.map(Number);
    const start = new Date(yy, mm - 1, dd, sh, sm);
    const end = new Date(yy, mm - 1, dd, eh, em);
    if (
      Number.isNaN(start.getTime()) ||
      start.getDate() !== dd ||
      start.getMonth() !== mm - 1 ||
      sh > 23 ||
      sm > 59 ||
      eh > 23 ||
      em > 59
    ) {
      show("Data ou horário inválido.", "alert-circle");
      return;
    }
    // Turno que atravessa a meia-noite termina no dia seguinte.
    if (end.getTime() <= start.getTime()) end.setDate(end.getDate() + 1);
    const kmStart = Math.round(parseAmount(editKmStart));
    const kmEnd = Math.round(parseAmount(editKmEnd));
    if (!Number.isFinite(kmStart) || !Number.isFinite(kmEnd) || kmEnd < kmStart) {
      show("Confira os km: o final precisa ser maior que o inicial.", "alert-circle");
      return;
    }
    updateShift(editId, {
      start: start.toISOString(),
      end: end.toISOString(),
      kmStart,
      kmEnd,
      estimated: false,
    });
    setEditId(null);
    show("Turno atualizado.");
  };

  const askRemove = async () => {
    if (!editId) return;
    const id = editId;
    // fecha a folha primeiro: a confirmação precisa abrir por cima, não atrás
    setEditId(null);
    const ok = await confirm({
      title: "Apagar turno?",
      message: "Esse turno sai do histórico e deixa de contar nas horas e nos km.",
      confirmLabel: "Apagar",
      tone: "danger",
      icon: "trash-outline",
    });
    if (!ok) return;
    removeShift(id);
    show("Turno apagado.");
  };


  const toggleWatch = (app: string) => {
    const list = s.watchApps.includes(app)
      ? s.watchApps.filter((x) => x !== app)
      : [...s.watchApps, app];
    updateSettings({ watchApps: list });
  };

  return (
    <Screen>
      <PageHeader title="Turnos" subtitle="Seu dia do início ao fim" />

      <ShiftCard />

      <Row style={{ gap: 9, marginTop: 12 }}>
        <Stat k="Horas hoje" v={hoursText(day.hours)} />
        <Stat k="Km hoje" v={num(day.km)} />
      </Row>
      <Row style={{ gap: 9, marginTop: 9 }}>
        <Stat k="Ganhos hoje" v={money(day.gross)} tone="green" />
        <Stat k="Sobra/hora" v={day.hours >= 0.25 ? signedMoney(day.net / day.hours) : "—"} tone={day.net < 0 ? "red" : undefined} />
      </Row>

      <Pressable
        onPress={() => setAutomation(true)}
        style={({ pressed }) => ({
          marginTop: 12,
          backgroundColor: c.panel,
          borderWidth: 1,
          borderColor: c.line,
          borderRadius: 18,
          padding: 13,
          opacity: pressed ? 0.8 : 1,
        })}
      >
        <Row>
          <View
            style={{
              width: 38,
              height: 38,
              borderRadius: 12,
              backgroundColor: c.violet + "18",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Ionicons name="flash-outline" size={18} color={c.violet} />
          </View>
          <View style={{ flex: 1, marginLeft: 10 }}>
            <Row style={{ gap: 7, justifyContent: "flex-start" }}>
              <T size={13} weight="semi">
                Automação
              </T>
              <Badge text="Beta" color={c.violet} />
              {s.autoApp && supported && !access ? (
                <Badge text="Permissão pendente" color={c.amber} />
              ) : null}
            </Row>
            <T size={10.5} color={c.muted} style={{ marginTop: 2 }}>
              {automationOn === 0
                ? "Tudo desligado. Toque para ativar."
                : `${automationOn} de 3 ligadas`}
              {s.autoApp
                ? supported
                  ? access
                    ? " · acesso liberado"
                    : " · falta liberar o acesso"
                  : " · detecção só no Android"
                : ""}
            </T>
          </View>
          <Ionicons name="chevron-forward" size={14} color={c.muted2} />
        </Row>
      </Pressable>

      <Card style={{ marginTop: 12 }}>
        <Row>
          <View style={{ flex: 1 }}>
            <Label>Fechamento do dia</Label>
            <T size={13} weight="semi" style={{ marginTop: 3 }}>
              {day.net < 0 ? `${money(day.net)} no vermelho` : `${money(day.net)} de sobra`}
            </T>
          </View>
          <Btn title="Ver resumo" icon="receipt-outline" small variant="soft" onPress={() => setSummary(true)} />
        </Row>
      </Card>

      <Card style={{ marginTop: 12 }}>
        <Row style={{ marginBottom: 2 }}>
          <Label>Histórico de turnos</Label>
          <T size={10.5} color={c.muted}>
            {state.shifts.length} {state.shifts.length === 1 ? "turno" : "turnos"}
          </T>
        </Row>
        {history.length === 0 ? (
          <T size={12} color={c.muted} style={{ marginTop: 10, lineHeight: 18 }}>
            Nenhum turno fechado ainda. Inicie um turno acima e ele aparece aqui.
          </T>
        ) : null}
        {history.map((sh, i) => (
          <Pressable
            key={sh.id}
            onPress={() => openEdit(sh.id)}
            style={({ pressed }) => ({
              paddingVertical: 11,
              borderTopWidth: i === 0 ? 0 : 1,
              borderColor: c.line,
              opacity: pressed ? 0.65 : 1,
            })}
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
                  {hoursText(shiftHours(sh))} · {num(shiftKm(sh))} km ·{" "}
                  {money(shiftIncome(state, sh))}
                </T>
              </View>
              {sh.estimated ? <Badge text="Km estimado" color={c.amber} /> : null}
              <Ionicons name="chevron-forward" size={14} color={c.muted2} />
            </Row>
          </Pressable>
        ))}
      </Card>

      <Sheet
        visible={automation}
        onClose={() => setAutomation(false)}
        title="Automação do turno"
        subtitle="Deixe o turno começar e fechar sozinho"
      >
        <View style={{ gap: 4 }}>
          {!supported ? (
            <View
              style={{
                flexDirection: "row",
                gap: 8,
                backgroundColor: c.panel2,
                borderRadius: 12,
                padding: 10,
                marginBottom: 8,
              }}
            >
              <Ionicons name="information-circle-outline" size={14} color={c.muted} />
              <T size={10} color={c.muted} style={{ flex: 1, lineHeight: 15 }}>
                A detecção de apps está disponível só no Android. O resto da automação funciona
                igual.
              </T>
            </View>
          ) : access ? (
            <Row style={{ justifyContent: "flex-start", gap: 8, marginBottom: 8 }}>
              <Ionicons name="checkmark-circle" size={15} color={c.accent} />
              <T size={10.5} color={c.muted} style={{ flex: 1, lineHeight: 15 }}>
                {lastApp
                  ? `Acesso ao uso liberado. Último app: ${lastApp.platform}, ${agoText(lastApp.minutesAgo)}.`
                  : `Acesso ao uso liberado. Nenhum app de entrega detectado ainda.${
                      recent.length > 0
                        ? ` Últimos apps: ${recent
                            .slice(0, 4)
                            .map((r) => `${r.label} ${agoText(r.minutesAgo)}`)
                            .join(", ")}.`
                        : ""
                    }`}
              </T>
            </Row>
          ) : (
            <View
              style={{
                borderRadius: 14,
                borderWidth: 1,
                borderColor: c.amber + "55",
                backgroundColor: c.amber + "10",
                padding: 11,
                marginBottom: 8,
              }}
            >
              <Row style={{ justifyContent: "flex-start", gap: 8 }}>
                <Ionicons name="alert-circle" size={15} color={c.amber} />
                <T size={10.5} color={c.muted} style={{ flex: 1, lineHeight: 15 }}>
                  Falta liberar o Acesso ao uso para o app saber qual entrega está aberta.
                </T>
              </Row>
              <Btn
                title="Liberar acesso"
                icon="open-outline"
                small
                variant="soft"
                onPress={() => askUsageAccess()}
                style={{ marginTop: 8, alignSelf: "flex-start" }}
              />
            </View>
          )}

          <Toggle
            label="Iniciar ao abrir app de entrega"
            desc="Quando você volta ao No Corre depois de usar um app vigiado, o turno começa sozinho"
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
            desc="No horário que você escolher, com resumo do dia"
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
            desc="Lançou um ganho, o turno abre sozinho"
            value={s.autoShift}
            onChange={(v) => updateSettings({ autoShift: v })}
          />

          {supported ? (
            <View
              style={{
                flexDirection: "row",
                gap: 8,
                backgroundColor: c.panel2,
                borderRadius: 12,
                padding: 10,
                marginTop: 10,
              }}
            >
              <Ionicons name="information-circle-outline" size={14} color={c.muted} />
              <T size={10} color={c.muted} style={{ flex: 1, lineHeight: 15 }}>
                A detecção de app na frente funciona no Android, com a permissão “Acesso ao uso”. No
                navegador ela não roda — o resto da automação funciona igual.
              </T>
            </View>
          ) : null}
        </View>
      </Sheet>

      <Sheet
        visible={editId !== null}
        onClose={closeEdit}
        title="Editar turno"
        subtitle="Corrija data, horários ou km"
      >
        <View style={{ gap: 14 }}>
          <Field
            label="Data"
            value={editDate}
            onChangeText={(raw) => {
              const d = raw.replace(/\D/g, "").slice(0, 8);
              setEditDate(
                d.length > 4
                  ? `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}`
                  : d.length > 2
                    ? `${d.slice(0, 2)}/${d.slice(2)}`
                    : d
              );
            }}
            keyboardType="number-pad"
            maxLength={10}
            placeholder="31/12/2026"
            hint="Use o formato dia/mês/ano."
          />
          <Row style={{ gap: 10 }}>
            <View style={{ flex: 1 }}>
              <TimeField label="Início" value={editStart} onChange={setEditStart} />
            </View>
            <View style={{ flex: 1 }}>
              <TimeField label="Fim" value={editEnd} onChange={setEditEnd} />
            </View>
          </Row>
          <Row style={{ gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Field
                label="Km inicial"
                value={editKmStart}
                onChangeText={setEditKmStart}
                keyboardType="number-pad"
              />
            </View>
            <View style={{ flex: 1 }}>
              <Field
                label="Km final"
                value={editKmEnd}
                onChangeText={setEditKmEnd}
                keyboardType="number-pad"
              />
            </View>
          </Row>
          <T size={10.5} color={c.muted} style={{ lineHeight: 16 }}>
            Se o turno virou a meia-noite, o fim fica no dia seguinte sozinho.
          </T>
          <Btn title="Salvar alterações" icon="checkmark" onPress={saveEdit} />
          <Btn
            title="Apagar turno"
            icon="trash-outline"
            variant="danger"
            onPress={() => void askRemove()}
          />
        </View>
      </Sheet>

      <Sheet
        visible={summary}
        onClose={() => setSummary(false)}
        title="Fechamento do dia"
        subtitle={
          new Date().toLocaleDateString("pt-BR", {
            weekday: "long",
            day: "2-digit",
            month: "long",
          }).replace(/^./, (ch) => ch.toUpperCase())
        }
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
            <Stat k="Horas" v={hoursText(day.hours)} />
            <Stat k="Km" v={num(day.km)} />
            <Stat k="Sobra/hora" v={day.hours >= 0.25 ? signedMoney(day.net / day.hours) : "—"} tone={day.net < 0 ? "red" : undefined} />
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
                Meta de {money(goal)}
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
