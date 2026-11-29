import React, { useEffect, useMemo, useRef, useState } from "react";
import { Platform, Pressable, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import {
  Badge,
  Btn,
  Card,
  Divider,
  Empty,
  Field,
  Label,
  PageHeader,
  Row,
  Screen,
  Sheet,
  Stat,
  T,
  Toggle,
} from "@/components/ui";
import { useStore } from "@/lib/store";
import { useTheme } from "@/lib/theme";
import { useToast } from "@/components/Toast";
import { useConfirm } from "@/components/Confirm";
import { keyOf, money, num, parseAmount, timeLabel } from "@/lib/format";
import type { Trip } from "@/lib/types";
import {
  isTripWatchEnabled,
  simulateTrip,
  startTripWatch,
  stopTripWatch,
} from "@/lib/tripWatch";

const kmLabel = (km: number) =>
  km.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

const monthKey = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

export default function Viagens() {
  const router = useRouter();
  const { c } = useTheme();
  const { show } = useToast();
  const { confirm, notify } = useConfirm();
  const { state, vehicle, confirmTrip, updateTrip, removeTrip, syncTrips } = useStore();
  const params = useLocalSearchParams<{ id?: string; acao?: string }>();

  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<Trip | null>(null);
  const [editKm, setEditKm] = useState("");
  const [editMinutes, setEditMinutes] = useState("");
  const applied = useRef<string | null>(null);

  useEffect(() => {
    void isTripWatchEnabled().then(setOn);
  }, []);

  // veio de um botão da notificação: "Foi de moto" ou "Outro veículo"
  useEffect(() => {
    const id = typeof params.id === "string" ? params.id : "";
    const acao = typeof params.acao === "string" ? params.acao : "";
    if (!id || !acao) return;
    const stamp = `${id}:${acao}`;
    if (applied.current === stamp) return;
    const trip = state.trips.find((t) => t.id === id);
    if (!trip || trip.status !== "pending") return;
    applied.current = stamp;
    confirmTrip(id, acao === "outro" ? "other" : "bike");
    show(
      acao === "outro"
        ? "Anotado: não somei esses km na moto."
        : `Somei ${kmLabel(trip.km)} km no odômetro.`
    );
  }, [params.id, params.acao, state.trips, confirmTrip, show]);

  const toggle = async (v: boolean) => {
    if (Platform.OS === "web") {
      show("O GPS automático roda só no celular.", "phone-portrait-outline");
      return;
    }
    setBusy(true);
    if (v) {
      const r = await startTripWatch();
      setBusy(false);
      if (!r.ok) {
        void notify({
          title: "Não deu para ligar",
          message: r.error ?? "Tente de novo.",
          tone: "warning",
          icon: "location-outline",
        });
        return;
      }
      setOn(true);
      show("Rastreamento de km ligado.");
    } else {
      await stopTripWatch();
      setBusy(false);
      setOn(false);
      show("Rastreamento desligado.");
    }
  };

  const test = async () => {
    setBusy(true);
    await simulateTrip(7.4, 22);
    await syncTrips();
    setBusy(false);
    show("Viagem de teste criada.", "navigate-outline");
  };

  const trips = useMemo(
    () => [...state.trips].sort((a, b) => new Date(b.start).getTime() - new Date(a.start).getTime()),
    [state.trips]
  );
  const history = useMemo(() => trips.filter((t) => t.status !== "pending"), [trips]);

  const today = keyOf(new Date());
  const month = monthKey();

  const pending = trips.filter((t) => t.status === "pending");
  const bikeToday = trips
    .filter((t) => t.status === "bike" && keyOf(t.start) === today)
    .reduce((a, t) => a + t.km, 0);
  const bikeMonth = trips
    .filter((t) => t.status === "bike" && keyOf(t.start).startsWith(month))
    .reduce((a, t) => a + t.km, 0);
  const otherMonth = trips
    .filter((t) => t.status === "other" && keyOf(t.start).startsWith(month))
    .reduce((a, t) => a + t.km, 0);

  const confirmRemove = async (trip: Trip) => {
    const ok = await confirm({
      title: "Apagar viagem?",
      message: `${kmLabel(trip.km)} km · ${timeLabel(trip.start)}. ${
        trip.status === "bike"
          ? "Esses km já foram somados no odômetro e vão sair junto."
          : "Não mexe no odômetro."
      }`,
      confirmLabel: "Apagar",
      tone: "danger",
      icon: "trash-outline",
    });
    if (ok) removeTrip(trip.id);
  };

  const openEdit = (trip: Trip) => {
    setEditing(trip);
    setEditKm(kmLabel(trip.km).replace(".", ","));
    setEditMinutes(String(Math.round(trip.minutes)));
  };

  const saveEdit = () => {
    if (!editing) return;
    const km = parseAmount(editKm);
    const minutes = parseAmount(editMinutes);
    if (!Number.isFinite(km) || km <= 0) {
      show("Informe a distância em km.", "alert-circle");
      return;
    }
    if (!Number.isFinite(minutes) || minutes <= 0) {
      show("Informe a duração em minutos.", "alert-circle");
      return;
    }
    updateTrip(editing.id, { km, minutes: Math.round(minutes) });
    setEditing(null);
    show("Viagem atualizada.");
  };

  return (
    <Screen>
      <PageHeader
        title="Viagens"
        subtitle="Km detectados pelo GPS do celular"
        right={
          <Pressable
            onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))}
            hitSlop={8}
            style={({ pressed }) => ({
              width: 38,
              height: 38,
              borderRadius: 19,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: c.panel,
              borderWidth: 1,
              borderColor: c.line,
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <Ionicons name="close" size={18} color={c.muted} />
          </Pressable>
        }
      />

      <Card tone="accent">
        <Row>
          <View>
            <Label>Km de moto hoje</Label>
            <T size={38} weight="displayHeavy" style={{ letterSpacing: -1.4, marginTop: 2 }}>
              {kmLabel(bikeToday)}
            </T>
            <T size={10.5} color={c.muted} style={{ marginTop: 2 }}>
              No mês: {kmLabel(bikeMonth)} km
            </T>
          </View>
          <View
            style={{
              width: 54,
              height: 54,
              borderRadius: 18,
              backgroundColor: c.accent + "18",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Ionicons name="navigate" size={26} color={c.accent} />
          </View>
        </Row>
        <Row style={{ marginTop: 14 }}>
          <T size={10.5} color={c.muted}>
            Odômetro da moto
          </T>
          <T size={11} weight="semi">
            {num(vehicle.km)} km
          </T>
        </Row>
      </Card>

      <Card style={{ marginTop: 12 }}>
        <Row>
          <Label>Rastreamento automático</Label>
          <Badge text={on ? "Ligado" : "Desligado"} color={on ? c.accent : c.muted} />
        </Row>
        <Toggle
          label="Detectar viagens sozinho"
          desc="Usa o GPS do celular, sem depender do Waze ou do Maps"
          value={on}
          onChange={(v) => void toggle(v)}
          disabled={busy}
        />
        <T size={10.5} color={c.muted} style={{ lineHeight: 16 }}>
          Quando você anda mais de 700 m e para por 5 min, o app fecha a viagem e pergunta se foi
          de moto. Só entra no odômetro depois que você confirma — ou depois de 24h, para não perder
          o km.
        </T>
        <Row style={{ gap: 8, marginTop: 10, justifyContent: "flex-start" }}>
          <Btn
            title="Testar viagem"
            icon="play-outline"
            small
            variant="soft"
            loading={busy}
            onPress={() => void test()}
          />
          <Btn
            title="Ajustes"
            icon="settings-outline"
            small
            variant="ghost"
            onPress={() => router.push("/config")}
          />
        </Row>
        <T size={10} color={c.muted2} style={{ marginTop: 8, lineHeight: 15 }}>
          Precisão típica do GPS: 3% a 8% em cidade. Túnel, garagem e prédio alto podem falhar. Por
          isso a confirmação existe.
        </T>
      </Card>

      {pending.length > 0 ? (
        <View style={{ marginTop: 18 }}>
          <Row>
            <Label>Esperando você confirmar</Label>
            <Badge text={`${pending.length}`} color={c.amber} />
          </Row>
          <View style={{ gap: 10, marginTop: 10 }}>
            {pending.map((t) => (
              <Card key={t.id} style={{ borderColor: c.amber + "55" }}>
                <Row>
                  <View style={{ flex: 1, paddingRight: 10 }}>
                    <T size={20} weight="displayBold">
                      {kmLabel(t.km)} km
                    </T>
                    <T size={10.5} color={c.muted} style={{ marginTop: 2 }}>
                      {timeLabel(t.start)} · {Math.round(t.minutes)} min
                    </T>
                  </View>
                  <Badge text="Foi de moto?" color={c.amber} />
                </Row>
                <Row style={{ gap: 8, marginTop: 12 }}>
                  <Btn
                    title="Foi de moto"
                    icon="speedometer-outline"
                    small
                    style={{ flex: 1 }}
                    onPress={() => {
                      confirmTrip(t.id, "bike");
                      show(`Somei ${kmLabel(t.km)} km no odômetro.`);
                    }}
                  />
                  <Btn
                    title="Outro veículo"
                    icon="car-outline"
                    small
                    variant="ghost"
                    style={{ flex: 1 }}
                    onPress={() => {
                      confirmTrip(t.id, "other");
                      show("Não mexi no odômetro da moto.");
                    }}
                  />
                </Row>
              </Card>
            ))}
          </View>
        </View>
      ) : (
        <Card style={{ marginTop: 18 }}>
          <Empty
            icon="navigate-outline"
            text={
              on
                ? "Nenhuma viagem esperando confirmação. Quando você rodar, eu aviso."
                : "Ligue o rastreamento automático para eu contar seus km sozinho."
            }
          />
        </Card>
      )}

      {otherMonth > 0 ? (
        <Card style={{ marginTop: 12 }}>
          <Row>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 9 }}>
              <Ionicons name="car-outline" size={17} color={c.violet} />
              <T size={12} weight="semi">
                Km de outro veículo no mês
              </T>
            </View>
            <T size={13} weight="displayBold" color={c.violet}>
              {kmLabel(otherMonth)} km
            </T>
          </Row>
          <T size={10} color={c.muted} style={{ marginTop: 5, lineHeight: 15 }}>
            Esses km ficam fora da média de combustível da moto.
          </T>
        </Card>
      ) : null}

      <View style={{ marginTop: 18 }}>
        <Label>Histórico</Label>
        <Card style={{ marginTop: 10 }}>
          {history.length === 0 ? (
            <Empty icon="time-outline" text="Suas viagens confirmadas aparecem aqui." />
          ) : (
            history.slice(0, 40).map((t, i) => (
              <View key={t.id}>
                <Pressable
                  onPress={() => openEdit(t)}
                  style={({ pressed }) => ({ opacity: pressed ? 0.65 : 1 })}
                >
                  <Row style={{ paddingVertical: 10 }}>
                    <View style={{ flex: 1, paddingRight: 10 }}>
                      <Row style={{ justifyContent: "flex-start", gap: 8 }}>
                        <T size={13} weight="semi">
                          {kmLabel(t.km)} km
                        </T>
                        <Badge
                          text={t.status === "bike" ? "Moto" : t.status === "other" ? "Outro" : "Pendente"}
                          color={t.status === "bike" ? c.accent : t.status === "other" ? c.violet : c.amber}
                        />
                      </Row>
                      <T size={10} color={c.muted} style={{ marginTop: 2 }}>
                        {timeLabel(t.start)} · {Math.round(t.minutes)} min
                        {t.source === "gps" ? " · GPS" : ""}
                      </T>
                    </View>
                    <Pressable
                      onPress={(e) => {
                        e.stopPropagation();
                        void confirmRemove(t);
                      }}
                      hitSlop={8}
                    >
                      <Ionicons name="trash-outline" size={16} color={c.muted2} />
                    </Pressable>
                  </Row>
                </Pressable>
                {i < Math.min(history.length, 40) - 1 ? <Divider /> : null}
              </View>
            ))
          )}
        </Card>
      </View>

      <Card style={{ marginTop: 18 }}>
        <Row>
          <Label>Quanto isso economiza</Label>
          <Badge text="Grátis" color={c.accent} />
        </Row>
        <T size={11} color={c.muted} style={{ marginTop: 8, lineHeight: 17 }}>
          Cada confirmação atualiza o odômetro e a média real de km/l. No fim do mês você vê quanto
          rodou de moto e quanto gastou por km — sem digitar nada.
        </T>
        <Row style={{ gap: 9, marginTop: 12 }}>
          <Stat k="Km no mês" v={kmLabel(bikeMonth)} />
          <Stat
            k="Custo por km"
            v={
              bikeMonth > 0
                ? money(
                    state.tx
                      .filter(
                        (t) =>
                          t.type === "out" &&
                          t.tag === "Combustível" &&
                          keyOf(t.ts).startsWith(month)
                      )
                      .reduce((a, t) => a + t.amount, 0) / bikeMonth
                  )
                : "—"
            }
          />
        </Row>
      </Card>

      <Sheet
        visible={editing !== null}
        onClose={() => setEditing(null)}
        title="Editar viagem"
        subtitle="Corrija a distância ou a duração"
      >
        <View style={{ gap: 14 }}>
          <Row style={{ gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Field
                label="Distância (km)"
                value={editKm}
                onChangeText={setEditKm}
                keyboardType="decimal-pad"
              />
            </View>
            <View style={{ flex: 1 }}>
              <Field
                label="Duração (min)"
                value={editMinutes}
                onChangeText={setEditMinutes}
                keyboardType="number-pad"
              />
            </View>
          </Row>
          <T size={10.5} color={c.muted} style={{ lineHeight: 16 }}>
            Se a viagem foi de moto, a diferença de km é ajustada no odômetro.
          </T>
          <Btn title="Salvar alterações" icon="checkmark" onPress={saveEdit} />
          <Btn
            title="Apagar viagem"
            icon="trash-outline"
            variant="danger"
            onPress={() => {
              if (editing) {
                const trip = editing;
                setEditing(null);
                void confirmRemove(trip);
              }
            }}
          />
        </View>
      </Sheet>
    </Screen>
  );
}
