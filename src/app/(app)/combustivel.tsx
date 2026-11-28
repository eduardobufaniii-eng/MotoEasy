import React, { useMemo } from "react";
import { Alert, Pressable, View } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import {
  Badge,
  Bar,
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
} from "@/components/ui";
import { useStore } from "@/lib/store";
import { useTheme } from "@/lib/theme";
import { effectiveCostPerKm, effectiveKmL, fuelStats } from "@/lib/fuel";
import { money, num } from "@/lib/format";
import type { FuelLog } from "@/lib/types";

const dateLabel = (ts: string) =>
  new Date(ts).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });

export default function Combustivel() {
  const router = useRouter();
  const { c } = useTheme();
  const { vehicle, state, removeFuelLog } = useStore();

  const gas = useMemo(() => fuelStats(state.fuelLogs, "gas"), [state.fuelLogs]);
  const alc = useMemo(() => fuelStats(state.fuelLogs, "alc"), [state.fuelLogs]);
  const all = useMemo(() => fuelStats(state.fuelLogs), [state.fuelLogs]);

  const kml = effectiveKmL(
    vehicle,
    vehicle.fuelType === "alc" ? alc : vehicle.fuelType === "gas" ? gas : all,
    vehicle.fuelType === "alc" ? "alc" : "gas"
  );
  const costKm = effectiveCostPerKm(
    vehicle,
    vehicle.fuelType === "alc" ? alc : vehicle.fuelType === "gas" ? gas : all,
    vehicle.fuelType === "alc" ? "alc" : "gas"
  );
  const mainStats =
    vehicle.fuelType === "alc" ? alc : vehicle.fuelType === "gas" ? gas : all;

  const logs = useMemo(
    () => [...state.fuelLogs].sort((a, b) => b.odometer - a.odometer),
    [state.fuelLogs]
  );

  const perLog = (log: FuelLog) => {
    const list = state.fuelLogs
      .filter((l) => l.fuel === log.fuel && l.odometer < log.odometer && l.odometer > 0)
      .sort((a, b) => b.odometer - a.odometer);
    const prev = list[0];
    if (!prev || !log.liters) return 0;
    const d = log.odometer - prev.odometer;
    if (d <= 0 || d > 2000) return 0;
    return d / log.liters;
  };

  const confirmRemove = (log: FuelLog) => {
    Alert.alert(
      "Apagar abastecimento",
      `${dateLabel(log.ts)} · ${log.liters} L · ${money(log.amount)}. A média é recalculada.`,
      [
        { text: "cancelar", style: "cancel" },
        { text: "apagar", style: "destructive", onPress: () => removeFuelLog(log.id) },
      ]
    );
  };

  return (
    <Screen>
      <PageHeader
        title="Combustível"
        subtitle="média real por abastecimento"
        right={
          <Pressable
            onPress={() => router.push("/abastecer")}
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
            <Ionicons name="water" size={21} color="#06130B" />
          </Pressable>
        }
      />

      <Card tone="accent">
        <Row>
          <View>
            <Label>Sua média</Label>
            <T size={38} weight="displayHeavy" style={{ letterSpacing: -1.4, marginTop: 2 }}>
              {kml > 0 ? kml.toFixed(1).replace(".", ",") : "—"}
              <T size={15} color={c.muted}> km/l</T>
            </T>
          </View>
          <Badge
            text={mainStats.samples > 0 ? `${mainStats.samples} abastecimento${mainStats.samples > 1 ? "s" : ""}` : "sem histórico"}
            color={mainStats.samples > 0 ? c.accent : c.muted}
          />
        </Row>
        <T size={10.5} color={c.muted} style={{ marginTop: 6, lineHeight: 16 }}>
          {mainStats.samples > 0
            ? `calculada com ${num(mainStats.km)} km e ${mainStats.liters.toFixed(2).replace(".", ",")} L entre tanques cheios.`
            : "marcando “completei o tanque” em cada abastecimento, a média fica precisa."}
        </T>
      </Card>

      <Row style={{ gap: 9, marginTop: 12 }}>
        <Stat k="Custo por km" v={costKm > 0 ? money(costKm) : "—"} tone="green" />
        <Stat k="Preço médio" v={all.pricePerLiter > 0 ? money(all.pricePerLiter) + "/L" : "—"} />
      </Row>

      {vehicle.fuelType === "flex" && gas.samples > 0 && alc.samples > 0 ? (
        <Card style={{ marginTop: 12 }}>
          <Row>
            <Label>Gasolina x álcool</Label>
            <Badge
              text={
                vehicle.alcPrice / Math.max(0.01, vehicle.gasPrice) <= 0.7 ? "álcool compensa" : "gasolina compensa"
              }
              color={c.accent}
            />
          </Row>
          <View style={{ marginTop: 12, gap: 10 }}>
            {[
              { name: "Gasolina", st: gas, price: vehicle.gasPrice, color: c.amber },
              { name: "Álcool", st: alc, price: vehicle.alcPrice, color: c.blue },
            ].map((f) => (
              <View key={f.name}>
                <Row>
                  <T size={11.5} weight="semi">
                    {f.name}
                  </T>
                  <T size={11} color={c.muted}>
                    {f.st.avgKmL.toFixed(1).replace(".", ",")} km/l · {money(f.st.costPerKm)}/km
                  </T>
                </Row>
                <View style={{ marginTop: 5 }}>
                  <Bar pct={Math.min(1, f.st.avgKmL / 45)} color={f.color} height={6} />
                </View>
              </View>
            ))}
          </View>
        </Card>
      ) : null}

      <View style={{ marginTop: 16 }}>
        <Row>
          <Label>Abastecimentos</Label>
          <Badge text={`${logs.length}`} color={c.muted} />
        </Row>
        {logs.length === 0 ? (
          <Card style={{ marginTop: 10 }}>
            <Empty
              text="ainda não tem abastecimento salvo. no próximo, informe litros e odômetro."
              icon="water-outline"
            />
            <Btn title="Lançar abastecimento" icon="add" onPress={() => router.push("/abastecer")} />
          </Card>
        ) : (
          <Card style={{ marginTop: 10 }}>
            {logs.map((log, i) => {
              const kmlLog = perLog(log);
              return (
                <View key={log.id}>
                  <Pressable
                    onLongPress={() => confirmRemove(log)}
                    style={{ paddingVertical: 10 }}
                  >
                    <Row>
                      <View style={{ flex: 1, paddingRight: 10 }}>
                        <Row style={{ justifyContent: "flex-start", gap: 8 }}>
                          <T size={12.5} weight="semi">
                            {dateLabel(log.ts)}
                          </T>
                          <Badge
                            text={log.fuel === "alc" ? "álcool" : "gasolina"}
                            color={log.fuel === "alc" ? c.blue : c.amber}
                          />
                          {log.full ? null : <Badge text="parcial" color={c.muted} />}
                        </Row>
                        <T size={10} color={c.muted} style={{ marginTop: 3 }}>
                          {log.liters.toFixed(2).replace(".", ",")} L · {num(log.odometer)} km ·{" "}
                          {money(log.amount)}
                        </T>
                      </View>
                      <View style={{ alignItems: "flex-end" }}>
                        <T size={13} weight="displayBold" color={kmlLog > 0 ? c.accent : c.muted2}>
                          {kmlLog > 0 ? `${kmlLog.toFixed(1).replace(".", ",")} km/l` : "—"}
                        </T>
                        <T size={9.5} color={c.muted2} style={{ marginTop: 2 }}>
                          {money(log.amount / Math.max(0.01, log.liters))}/L
                        </T>
                      </View>
                    </Row>
                  </Pressable>
                  {i < logs.length - 1 ? <Divider /> : null}
                </View>
              );
            })}
          </Card>
        )}
        <T size={10} color={c.muted2} style={{ marginTop: 8 }}>
          segure um abastecimento pra apagar se lançou errado.
        </T>
      </View>
    </Screen>
  );
}
