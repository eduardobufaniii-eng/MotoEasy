import React, { useEffect, useMemo, useRef, useState } from "react";
import { Alert, Platform, Pressable, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import {
  Badge,
  Btn,
  Card,
  Divider,
  Empty,
  Label,
  PageHeader,
  Row,
  Screen,
  Stat,
  T,
  Toggle,
} from "@/components/ui";
import { useStore } from "@/lib/store";
import { useTheme } from "@/lib/theme";
import { useToast } from "@/components/Toast";
import { keyOf, money, num, timeLabel } from "@/lib/format";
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
  const { state, vehicle, confirmTrip, removeTrip, syncTrips } = useStore();
  const params = useLocalSearchParams<{ id?: string; acao?: string }>();

  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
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
        ? "anotado: não somei esses km na moto"
        : `somei ${kmLabel(trip.km)} km no odômetro`
    );
  }, [params.id, params.acao, state.trips, confirmTrip, show]);

  const toggle = async (v: boolean) => {
    if (Platform.OS === "web") {
      show("o GPS automático roda só no celular", "phone-portrait-outline");
      return;
    }
    setBusy(true);
    if (v) {
      const r = await startTripWatch();
      setBusy(false);
      if (!r.ok) {
        Alert.alert("Não deu pra ligar", r.error ?? "tenta de novo");
        return;
      }
      setOn(true);
      show("rastreamento de km ligado");
    } else {
      await stopTripWatch();
      setBusy(false);
      setOn(false);
      show("rastreamento desligado");
    }
  };

  const test = async () => {
    setBusy(true);
    await simulateTrip(7.4, 22);
    await syncTrips();
    setBusy(false);
    show("viagem de teste criada", "navigate-outline");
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

  const confirmRemove = (trip: Trip) => {
    Alert.alert(
      "Apagar viagem",
      `${kmLabel(trip.km)} km · ${timeLabel(trip.start)}. ${
        trip.status === "bike" ? "Esses km já foram somados no odômetro." : "Não mexe no odômetro."
      }`,
      [
        { text: "cancelar", style: "cancel" },
        { text: "apagar", style: "destructive", onPress: () => removeTrip(trip.id) },
      ]
    );
  };

  return (
    <Screen>
      <PageHeader
        title="Viagens"
        subtitle="km detectados pelo GPS do celular"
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
              no mês: {kmLabel(bikeMonth)} km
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
            odômetro da moto
          </T>
          <T size={11} weight="semi">
            {num(vehicle.km)} km
          </T>
        </Row>
      </Card>

      <Card style={{ marginTop: 12 }}>
        <Row>
          <Label>Rastreamento automático</Label>
          <Badge text={on ? "ligado" : "desligado"} color={on ? c.accent : c.muted} />
        </Row>
        <Toggle
          label="Detectar viagens sozinho"
          desc="usa o GPS do celular, sem depender do Waze ou do Maps"
          value={on}
          onChange={(v) => void toggle(v)}
          disabled={busy}
        />
        <T size={10.5} color={c.muted} style={{ lineHeight: 16 }}>
          quando você anda mais de 700 m e para por 5 min, o app fecha a viagem e pergunta se foi
          de moto. só entra no odômetro depois que você confirma — ou depois de 24h, pra não perder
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
          precisão típica do GPS: 3% a 8% em cidade. túnel, garagem e prédio alto podem falhar. por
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
                  <Badge text="foi de moto?" color={c.amber} />
                </Row>
                <Row style={{ gap: 8, marginTop: 12 }}>
                  <Btn
                    title="Foi de moto"
                    icon="bicycle"
                    small
                    style={{ flex: 1 }}
                    onPress={() => {
                      confirmTrip(t.id, "bike");
                      show(`somei ${kmLabel(t.km)} km no odômetro`);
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
                      show("não mexi no odômetro da moto");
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
                ? "nenhuma viagem esperando confirmação. quando você rodar, eu aviso."
                : "ligue o rastreamento automático pra eu contar seus km sozinho."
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
            esses km ficam fora da média de combustível da moto.
          </T>
        </Card>
      ) : null}

      <View style={{ marginTop: 18 }}>
        <Label>Histórico</Label>
        <Card style={{ marginTop: 10 }}>
          {history.length === 0 ? (
            <Empty icon="time-outline" text="suas viagens confirmadas aparecem aqui." />
          ) : (
            history.slice(0, 40).map((t, i) => (
              <View key={t.id}>
                <Row style={{ paddingVertical: 10 }}>
                  <View style={{ flex: 1, paddingRight: 10 }}>
                    <Row style={{ justifyContent: "flex-start", gap: 8 }}>
                      <T size={13} weight="semi">
                        {kmLabel(t.km)} km
                      </T>
                      <Badge
                        text={t.status === "bike" ? "moto" : t.status === "other" ? "outro" : "pendente"}
                        color={t.status === "bike" ? c.accent : t.status === "other" ? c.violet : c.amber}
                      />
                    </Row>
                    <T size={10} color={c.muted} style={{ marginTop: 2 }}>
                      {timeLabel(t.start)} · {Math.round(t.minutes)} min
                      {t.source === "gps" ? " · gps" : ""}
                    </T>
                  </View>
                  <Pressable onPress={() => confirmRemove(t)} hitSlop={8}>
                    <Ionicons name="trash-outline" size={16} color={c.muted2} />
                  </Pressable>
                </Row>
                {i < Math.min(history.length, 40) - 1 ? <Divider /> : null}
              </View>
            ))
          )}
        </Card>
      </View>

      <Card style={{ marginTop: 18 }}>
        <Row>
          <Label>Quanto isso economiza</Label>
          <Badge text="grátis" color={c.accent} />
        </Row>
        <T size={11} color={c.muted} style={{ marginTop: 8, lineHeight: 17 }}>
          cada confirmação atualiza o odômetro e a média real de km/l. no fim do mês você vê quanto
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
    </Screen>
  );
}
