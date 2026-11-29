import React, { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Linking, Platform, Pressable, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import * as Location from "expo-location";
import {
  Badge,
  Btn,
  Card,
  Chip,
  Divider,
  Field,
  Label,
  PageHeader,
  Row,
  Screen,
  T,
  Toggle,
} from "@/components/ui";
import { useStore } from "@/lib/store";
import { useTheme } from "@/lib/theme";
import { useToast } from "@/components/Toast";
import { useConfirm } from "@/components/Confirm";
import { num, parseAmount } from "@/lib/format";
import { nearbyFuelStations, type FuelStation } from "@/lib/geo";
import { isTripWatchEnabled, startTripWatch, stopTripWatch } from "@/lib/tripWatch";

type Place = {
  key: string;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  query: string;
  hint: string;
};

const PLACES: Place[] = [
  {
    key: "borracharia",
    label: "Borracharia",
    icon: "ellipse-outline",
    query: "borracharia de moto",
    hint: "Conserto de pneu e câmara",
  },
  {
    key: "oficina",
    label: "Oficina",
    icon: "construct-outline",
    query: "oficina de moto",
    hint: "Mecânica geral e revisão",
  },
  {
    key: "posto",
    label: "Posto",
    icon: "water-outline",
    query: "posto de combustível",
    hint: "Gasolina, álcool e calibragem",
  },
  {
    key: "pecas",
    label: "Autopeças",
    icon: "pricetags-outline",
    query: "loja de peças para moto",
    hint: "Peças, óleo e acessórios",
  },
];

const EXTRAS: Place[] = [
  {
    key: "farmacia",
    label: "Farmácia",
    icon: "medkit-outline",
    query: "farmácia",
    hint: "Para qualquer imprevisto",
  },
  {
    key: "mercado",
    label: "Mercado",
    icon: "cart-outline",
    query: "supermercado",
    hint: "Compras do dia",
  },
];

const mapsUrl = (query: string, coords?: { lat: number; lon: number } | null) => {
  const q = encodeURIComponent(query);
  if (Platform.OS === "ios") {
    return `http://maps.apple.com/?q=${q}${coords ? `&ll=${coords.lat},${coords.lon}` : ""}`;
  }
  return `https://www.google.com/maps/search/?api=1&query=${q}${
    coords ? `&center=${coords.lat},${coords.lon}` : ""
  }`;
};

const wazeUrl = (query: string, coords?: { lat: number; lon: number } | null) => {
  const q = encodeURIComponent(query);
  return `https://waze.com/ul?q=${q}${coords ? `&ll=${coords.lat},${coords.lon}` : ""}&navigate=yes`;
};

export default function Perto() {
  const { c } = useTheme();
  const router = useRouter();
  const { vehicle, updateVehicle } = useStore();
  const { show } = useToast();
  const { notify } = useConfirm();

  const [coords, setCoords] = useState<{ lat: number; lon: number } | null>(null);
  const [status, setStatus] = useState<"idle" | "loading" | "ok" | "denied" | "error">("idle");
  const [stations, setStations] = useState<FuelStation[]>([]);
  const [distance, setDistance] = useState("");
  const [bike, setBike] = useState(true);
  const [tripOn, setTripOn] = useState(false);
  const [tripBusy, setTripBusy] = useState(false);

  useEffect(() => {
    void isTripWatchEnabled().then(setTripOn);
  }, []);

  const toggleTrip = async (v: boolean) => {
    if (Platform.OS === "web") {
      show("O GPS automático roda só no celular.", "phone-portrait-outline");
      return;
    }
    setTripBusy(true);
    if (v) {
      const r = await startTripWatch();
      setTripBusy(false);
      if (!r.ok) {
        void notify({
          title: "Não deu para ligar",
          message: r.error ?? "Tente de novo.",
          tone: "warning",
          icon: "location-outline",
        });
        return;
      }
      setTripOn(true);
      show("Rastreamento de km ligado.");
    } else {
      await stopTripWatch();
      setTripBusy(false);
      setTripOn(false);
      show("Rastreamento desligado.");
    }
  };

  const locate = useCallback(async () => {
    setStatus("loading");
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (!perm.granted) {
        setStatus("denied");
        return;
      }
      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      const here = { lat: pos.coords.latitude, lon: pos.coords.longitude };
      setCoords(here);
      setStatus("ok");
      const list = await nearbyFuelStations(here.lat, here.lon, 1200);
      setStations(list);
    } catch {
      setStatus("error");
    }
  }, []);

  useEffect(() => {
    // localizar já na abertura é intencional; o status muda junto com o GPS
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void locate();
  }, [locate]);

  const open = async (url: string) => {
    try {
      const ok = await Linking.canOpenURL(url);
      if (!ok) {
        show("Não achei o app de mapas aqui.", "map-outline");
        return;
      }
      await Linking.openURL(url);
    } catch {
      show("Não consegui abrir o mapa.", "map-outline");
    }
  };

  const applyDistance = () => {
    const km = parseAmount(distance);
    if (!Number.isFinite(km) || km <= 0) {
      show("Diga quantos km você rodou.", "alert-circle");
      return;
    }
    if (!bike) {
      show("Então não mexo no odômetro da moto.", "information-circle-outline");
      setDistance("");
      return;
    }
    updateVehicle({ km: Math.round(vehicle.km + km) });
    show(`Odômetro atualizado: ${num(Math.round(vehicle.km + km))} km.`);
    setDistance("");
  };

  const confirmOtherVehicle = () => {
    if (bike) return;
    void notify({
      title: "Rodou com outro veículo?",
      message:
        "Aí eu não somo esses km no odômetro da moto, para não estragar sua média de combustível.",
      icon: "car-outline",
    });
  };

  return (
    <Screen>
      <PageHeader title="Perto de mim" subtitle="Borracharia, oficina, posto e peças" />

      <Card tone="accent">
        <Row>
          <View style={{ flex: 1, paddingRight: 10 }}>
            <Label>Sua localização</Label>
            <T size={13} weight="semi" style={{ marginTop: 5 }}>
              {status === "ok"
                ? "Localizado — os mapas abrem já perto de você"
                : status === "loading"
                ? "Procurando seu GPS..."
                : status === "denied"
                ? "Libere a localização para ficar mais preciso"
                : status === "error"
                ? "Não consegui pegar o GPS"
                : "Toque para localizar"}
            </T>
            {coords ? (
              <T size={10} color={c.muted} style={{ marginTop: 3 }}>
                {coords.lat.toFixed(4)}, {coords.lon.toFixed(4)}
              </T>
            ) : null}
          </View>
          {status === "loading" ? (
            <ActivityIndicator color={c.accent} />
          ) : (
            <Btn title="Atualizar" icon="locate-outline" small variant="soft" onPress={() => void locate()} />
          )}
        </Row>
        <T size={10} color={c.muted} style={{ marginTop: 9, lineHeight: 15 }}>
          Os mapas mostram as opções mais próximas. O app não cobra nada e não fica rastreando você.
        </T>
      </Card>

      <Card style={{ marginTop: 12 }}>
        <Row>
          <Label>Km automático</Label>
          <Badge text={tripOn ? "Ligado" : "Desligado"} color={tripOn ? c.accent : c.muted} />
        </Row>
        <Toggle
          label="Contar viagens sozinho"
          desc="O GPS do celular detecta quando você anda e para"
          value={tripOn}
          onChange={(v) => void toggleTrip(v)}
          disabled={tripBusy}
        />
        <T size={10} color={c.muted} style={{ lineHeight: 15 }}>
          Nada de Waze ou Maps: o app usa o GPS do próprio celular. Quando você para, ele pergunta
          se a viagem foi de moto antes de somar no odômetro.
        </T>
        <Btn
          title="Ver viagens detectadas"
          icon="navigate-outline"
          small
          variant="soft"
          onPress={() => router.push("/viagens")}
          style={{ marginTop: 10 }}
        />
      </Card>

      <View style={{ marginTop: 16 }}>
        <Label>O que você precisa?</Label>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 10 }}>
          {PLACES.map((p) => (
            <Pressable
              key={p.key}
              onPress={() => void open(mapsUrl(p.query, coords))}
              style={({ pressed }) => ({
                width: "48%",
                flexGrow: 1,
                backgroundColor: c.panel,
                borderWidth: 1,
                borderColor: c.line,
                borderRadius: 18,
                padding: 14,
                opacity: pressed ? 0.8 : 1,
              })}
            >
              <View
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 13,
                  backgroundColor: c.accent + "16",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Ionicons name={p.icon} size={19} color={c.accent} />
              </View>
              <T size={13.5} weight="semi" style={{ marginTop: 9 }}>
                {p.label}
              </T>
              <T size={10} color={c.muted} style={{ marginTop: 2 }}>
                {p.hint}
              </T>
              <Row style={{ marginTop: 8, justifyContent: "flex-start", gap: 5 }}>
                <Ionicons name="navigate-outline" size={12} color={c.accent} />
                <T size={10} weight="semi" color={c.accent}>
                  Abrir mapa
                </T>
              </Row>
            </Pressable>
          ))}
        </View>
      </View>

      {stations.length > 0 ? (
        <View style={{ marginTop: 18 }}>
          <Row>
            <Label>Postos mais perto</Label>
            <Badge text={`${stations.length}`} color={c.blue} />
          </Row>
          <Card style={{ marginTop: 10 }}>
            {stations.map((s, i) => (
              <View key={s.id}>
                <Row style={{ paddingVertical: 9 }}>
                  <View style={{ flex: 1, paddingRight: 10 }}>
                    <T size={12.5} weight="semi" numberOfLines={1}>
                      {s.name}
                    </T>
                    <T size={10} color={c.muted} style={{ marginTop: 2 }}>
                      {s.distance} m de você
                    </T>
                  </View>
                  <Row style={{ gap: 6, justifyContent: "flex-end" }}>
                    <Btn
                      title="Waze"
                      small
                      variant="ghost"
                      onPress={() => void open(wazeUrl(s.name, { lat: s.lat, lon: s.lon }))}
                    />
                    <Btn
                      title="Mapa"
                      small
                      variant="soft"
                      onPress={() =>
                        void open(mapsUrl(`${s.name} posto`, { lat: s.lat, lon: s.lon }))
                      }
                    />
                  </Row>
                </Row>
                {i < stations.length - 1 ? <Divider /> : null}
              </View>
            ))}
          </Card>
        </View>
      ) : null}

      <Card style={{ marginTop: 18 }}>
        <Row>
          <Label>Odômetro com ajuda do GPS</Label>
          <Badge text="Moto" color={c.accent} />
        </Row>
        <T size={11} color={c.muted} style={{ marginTop: 8, lineHeight: 17 }}>
          Waze e Google Maps não emprestam o histórico de km para outros apps. Com o km automático
          ligado, nem precisa colar nada: o app conta sozinho. Se quiser somar um trecho na mão,
          coloque aqui.
        </T>
        <Row style={{ gap: 8, marginTop: 12 }}>
          <Chip label="Foi de moto" active={bike} onPress={() => setBike(true)} small />
          <Chip label="Outro veículo" active={!bike} onPress={() => { setBike(false); confirmOtherVehicle(); }} small />
        </Row>
        <Row style={{ gap: 8, marginTop: 12, alignItems: "flex-end" }}>
          <View style={{ flex: 1 }}>
            <Field
              label="Rodei (km)"
              value={distance}
              onChangeText={setDistance}
              keyboardType="number-pad"
              placeholder="Ex.: 200"
            />
          </View>
          <Btn title="Somar" icon="add" small onPress={applyDistance} />
        </Row>
        <T size={10} color={c.muted2} style={{ marginTop: 8 }}>
          Odômetro atual: {num(vehicle.km)} km
        </T>
      </Card>

      <View style={{ marginTop: 18 }}>
        <Label>Também por perto</Label>
        <Row style={{ gap: 8, marginTop: 10, justifyContent: "flex-start", flexWrap: "wrap" }}>
          {EXTRAS.map((p) => (
            <Btn
              key={p.key}
              title={p.label}
              icon={p.icon}
              small
              variant="ghost"
              onPress={() => void open(mapsUrl(p.query, coords))}
            />
          ))}
        </Row>
      </View>
    </Screen>
  );
}
