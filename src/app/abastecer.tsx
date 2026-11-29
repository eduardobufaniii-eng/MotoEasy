import React, { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { router, useLocalSearchParams, useRouter, type ErrorBoundaryProps } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Btn, Card, Chip, Field, IconBtn, Label, Row, Screen, T, Toggle } from "@/components/ui";
import { useStore, useStoreMaybe } from "@/lib/store";
import { useTheme } from "@/lib/theme";
import { useToast } from "@/components/Toast";
import { useSpeech } from "@/lib/useSpeech";
import { parseSpoken } from "@/lib/voice";
import { money, num, parseAmount } from "@/lib/format";
import { fuelStats, nextOdometer } from "@/lib/fuel";

export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  const voltar = () => {
    try {
      if (router.canGoBack()) router.back();
      else router.replace("/");
    } catch {
      // navegador ainda não montou
    }
  };

  return (
    <View
      style={{
        flex: 1,
        backgroundColor: "#070A08",
        alignItems: "center",
        justifyContent: "center",
        padding: 28,
        gap: 10,
      }}
    >
      <Text style={{ color: "#EAF2EC", fontSize: 17, fontWeight: "700", textAlign: "center" }}>
        Não consegui abrir o abastecimento.
      </Text>
      <Text style={{ color: "#8FA79A", fontSize: 12, textAlign: "center", lineHeight: 18 }}>
        {error.message}
      </Text>
      <Pressable
        onPress={retry}
        style={({ pressed }) => ({
          marginTop: 8,
          borderRadius: 999,
          backgroundColor: "#3DFF8B",
          paddingHorizontal: 22,
          paddingVertical: 12,
          opacity: pressed ? 0.8 : 1,
        })}
      >
        <Text style={{ color: "#06130B", fontSize: 13, fontWeight: "700" }}>Tentar de novo</Text>
      </Pressable>
      <Pressable onPress={voltar} hitSlop={8} style={{ padding: 8 }}>
        <Text style={{ color: "#8FA79A", fontSize: 12 }}>Fechar</Text>
      </Pressable>
    </View>
  );
}

export default function AbastecerRoute() {
  const store = useStoreMaybe();
  if (!store) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: "#070A08",
          alignItems: "center",
          justifyContent: "center",
          gap: 10,
        }}
      >
        <ActivityIndicator color="#3DFF8B" />
        <Text style={{ color: "#8FA79A", fontSize: 12 }}>Abrindo abastecimento…</Text>
      </View>
    );
  }
  return <Abastecer />;
}

function Abastecer() {
  const router = useRouter();
  const { c } = useTheme();
  const { state, addTx, addFuelLog, updateVehicle, vehicle } = useStore();
  const { show } = useToast();
  const speech = useSpeech();
  const kmAtual = vehicle ? vehicle.km : 0;
  const [fuel, setFuel] = useState<"gas" | "alc">(vehicle?.fuelType === "alc" ? "alc" : "gas");

  const params = useLocalSearchParams<{ station?: string; lat?: string; lon?: string }>();
  const station = typeof params.station === "string" && params.station ? params.station : "";

  const close = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/");
  };

  const [amount, setAmount] = useState("");
  const [liters, setLiters] = useState("");
  const [odo, setOdo] = useState(String(kmAtual));
  const [distance, setDistance] = useState("");
  const [full, setFull] = useState(true);

  useEffect(() => {
    if (!speech.transcript) return;
    const p = parseSpoken(speech.transcript);
    if (!p) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setAmount(String(p.amount).replace(".", ","));
    if (p.liters) setLiters(String(p.liters).replace(".", ","));
    if (p.odometer) setOdo(String(Math.round(p.odometer)));
    if (p.distance) setDistance(String(Math.round(p.distance)));
  }, [speech.transcript]);

  const l = parseAmount(liters);
  const value = parseAmount(amount);
  const dist = parseAmount(distance);
  const odoNum = parseAmount(odo);
  const odoTouched = odo !== String(kmAtual);
  const targetOdo = nextOdometer(kmAtual, {
    odometer: odoTouched ? odoNum : undefined,
    distance: Number.isFinite(dist) ? dist : undefined,
  });
  const previewStats = fuelStats(
    l > 0
      ? [
          ...state.fuelLogs,
          {
            id: "preview",
            ts: new Date().toISOString(),
            amount: Number.isFinite(value) ? value : 0,
            liters: l,
            odometer: targetOdo,
            full,
            fuel,
          },
        ]
      : state.fuelLogs,
    fuel
  );
  const currentStats = fuelStats(state.fuelLogs, fuel);

  const save = () => {
    const valueNow = parseAmount(amount);
    if (!Number.isFinite(valueNow) || valueNow <= 0) {
      show("Informe o valor do abastecimento.", "alert-circle");
      return;
    }
    const lNow = parseAmount(liters);
    const distNow = parseAmount(distance);
    const odoNow = parseAmount(odo);
    const touched = odo !== String(kmAtual);
    if (touched && Number.isFinite(odoNow) && odoNow > 0 && odoNow < kmAtual) {
      show(
        `O odômetro não pode ser menor que ${num(kmAtual)} km. Se você trocou o painel, me avise depois.`,
        "alert-circle"
      );
      return;
    }
    const newOdo = nextOdometer(kmAtual, {
      odometer: touched ? odoNow : undefined,
      distance: Number.isFinite(distNow) ? distNow : undefined,
    });

    const note = [
      lNow > 0 ? `${lNow} L` : null,
      Number.isFinite(distNow) && distNow > 0 ? `Rodei ${Math.round(distNow)} km` : null,
      station || null,
    ]
      .filter(Boolean)
      .join(" · ");

    const created = addTx({
      type: "out",
      amount: valueNow,
      tag: "Combustível",
      note: note || undefined,
    });

    if (newOdo > kmAtual) updateVehicle({ km: newOdo });

    if (lNow > 0) {
      const log = addFuelLog({
        amount: valueNow,
        liters: lNow,
        odometer: newOdo,
        full,
        fuel,
        note: station || undefined,
        txId: created.txId,
      });
      const st = fuelStats([...state.fuelLogs, log], fuel);
      if (st.avgKmL > 0) {
        const kml = Math.round(st.avgKmL * 10) / 10;
        const price = Math.round((valueNow / lNow) * 100) / 100;
        if (fuel === "alc") updateVehicle({ alcKm: kml, alcPrice: price });
        else updateVehicle({ gasKm: kml, gasPrice: price });
      }
    }

    close();
    show(
      lNow > 0
        ? `Abastecimento lançado. Média ${previewStats.avgKmL > 0 ? previewStats.avgKmL.toFixed(1).replace(".", ",") + " km/l" : "calculando"}`
        : "Abastecimento lançado."
    );
  };

  return (
    <Screen>
      <Row style={{ marginBottom: 18 }}>
        <IconBtn icon="close" onPress={close} bg={c.panel2} />
        <T size={14} weight="displayBold">
          Abastecimento
        </T>
        <View style={{ width: 38 }} />
      </Row>

      <Card tone="accent">
        <Row>
          <View style={{ flex: 1 }}>
            <Label>{station ? "Você parou no" : "Lançamento de"}</Label>
            <T size={20} weight="displayBold" style={{ marginTop: 3 }}>
              {station || "Combustível"}
            </T>
            <T size={10.5} color={c.muted} style={{ marginTop: 4 }}>
              5 min parado aqui. O No Corre! perguntou se você abasteceu.
            </T>
          </View>
          <Ionicons name="water" size={26} color={c.accent} />
        </Row>
      </Card>

      <Card style={{ marginTop: 12 }}>
        <Row>
          <View style={{ flex: 1, paddingRight: 10 }}>
            <T size={12.5} weight="semi">
              Fale o abastecimento
            </T>
            <T size={10.5} color={c.muted} style={{ marginTop: 3, lineHeight: 15 }}>
              “abasteci 50 reais, 6 litros, 45 mil e trezentos km”
            </T>
          </View>
          <Btn
            title={speech.listening ? "Parar" : "Falar"}
            icon={speech.listening ? "stop" : "mic"}
            small
            variant={speech.listening ? "soft" : "ghost"}
            onPress={() => (speech.listening ? speech.stop() : speech.start())}
          />
        </Row>
        {speech.transcript ? (
          <T size={11.5} color={c.accent} style={{ marginTop: 10 }}>
            “{speech.transcript}”
          </T>
        ) : null}
        {speech.error ? (
          <T size={10.5} color={c.amber} style={{ marginTop: 8 }}>
            {speech.error}
          </T>
        ) : null}
      </Card>

      <View style={{ gap: 13, marginTop: 12 }}>
        <Field
          label="Valor (R$)"
          value={amount}
          onChangeText={setAmount}
          keyboardType="decimal-pad"
          placeholder="0,00"
        />
        <Row style={{ gap: 6, flexWrap: "wrap", justifyContent: "flex-start" }}>
          {[20, 30, 40, 50, 80, 100].map((v) => (
            <Chip
              key={v}
              label={`R$ ${v}`}
              active={amount === String(v)}
              onPress={() => setAmount(String(v))}
              small
            />
          ))}
        </Row>
        {vehicle.fuelType === "flex" ? (
          <Row style={{ gap: 8, justifyContent: "flex-start" }}>
            <Chip label="Gasolina" active={fuel === "gas"} onPress={() => setFuel("gas")} small />
            <Chip label="Álcool" active={fuel === "alc"} onPress={() => setFuel("alc")} small />
          </Row>
        ) : null}
        <Row style={{ gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Field
              label="Litros"
              value={liters}
              onChangeText={setLiters}
              keyboardType="decimal-pad"
              placeholder="0,0"
            />
          </View>
          <View style={{ flex: 1.4 }}>
            <Field
              label="Odômetro (km)"
              value={odo}
              onChangeText={setOdo}
              keyboardType="number-pad"
            />
          </View>
        </Row>

        <Field
          label="Rodei desde o último abastecimento (km)"
          value={distance}
          onChangeText={setDistance}
          keyboardType="number-pad"
          placeholder="Ex.: 200 — ou deixe em branco"
          hint="Se a trip do painel diz 200 km, coloque aqui: eu somo no odômetro sozinho."
        />

        <Toggle
          label="Completei o tanque"
          desc="Tanque cheio deixa a média de km/l precisa"
          value={full}
          onChange={setFull}
        />

        <Card style={{ backgroundColor: c.panel2 }}>
          <Row>
            <T size={10.5} color={c.muted}>
              Preço por litro agora
            </T>
            <T size={13} weight="bold" color={c.accent}>
              {Number.isFinite(value) && l > 0 ? money(value / l) + " / L" : "—"}
            </T>
          </Row>
          <Row style={{ marginTop: 8 }}>
            <T size={10.5} color={c.muted}>
              Odômetro depois de salvar
            </T>
            <T size={12} weight="semi">
              {num(targetOdo)} km
            </T>
          </Row>
          <Row style={{ marginTop: 8 }}>
            <T size={10.5} color={c.muted}>
              Média {fuel === "alc" ? "do álcool" : "da gasolina"}
            </T>
            <T size={12} weight="semi" color={c.accent}>
              {previewStats.avgKmL > 0
                ? `${previewStats.avgKmL.toFixed(1).replace(".", ",")} km/l`
                : currentStats.avgKmL > 0
                ? `${currentStats.avgKmL.toFixed(1).replace(".", ",")} km/l`
                : "Primeiro abastecimento"}
            </T>
          </Row>
        </Card>

        <Btn title="Lançar abastecimento" icon="checkmark" onPress={save} />
      </View>
    </Screen>
  );
}
