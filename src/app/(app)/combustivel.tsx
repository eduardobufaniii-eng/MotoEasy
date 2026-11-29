import React, { useEffect, useMemo, useState } from "react";
import { Platform, Pressable, View } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import {
  Badge,
  Bar,
  Btn,
  Card,
  Chip,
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
import { useConfirm } from "@/components/Confirm";
import { useToast } from "@/components/Toast";
import { effectiveCostPerKm, effectiveKmL, fuelStats } from "@/lib/fuel";
import {
  isFuelWatchEnabled,
  simulateFuelPrompt,
  startFuelWatch,
  stopFuelWatch,
} from "@/lib/fuelWatch";
import { money, num, parseAmount } from "@/lib/format";
import type { FuelLog } from "@/lib/types";

const dateLabel = (ts: string) =>
  new Date(ts).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });

export default function Combustivel() {
  const router = useRouter();
  const { c } = useTheme();
  const { confirm, notify } = useConfirm();
  const { show } = useToast();
  const { vehicle, state, removeFuelLog, updateFuelLog } = useStore();

  const [editing, setEditing] = useState<FuelLog | null>(null);
  const [eAmount, setEAmount] = useState("");
  const [eLiters, setELiters] = useState("");
  const [eOdo, setEOdo] = useState("");
  const [eFull, setEFull] = useState(true);
  const [eFuel, setEFuel] = useState<"gas" | "alc">("gas");
  const [fuelOn, setFuelOn] = useState(false);
  const [fuelBusy, setFuelBusy] = useState(false);

  useEffect(() => {
    void isFuelWatchEnabled().then(setFuelOn);
  }, []);

  const toggleFuel = async (v: boolean) => {
    if (v) {
      setFuelBusy(true);
      const r = await startFuelWatch();
      setFuelBusy(false);
      if (!r.ok) {
        void notify({
          title: "Não deu para ligar",
          message: r.error ?? "Tente de novo.",
          tone: "warning",
          icon: "location-outline",
        });
        return;
      }
      setFuelOn(true);
      show("Aviso de abastecimento ligado.");
    } else {
      await stopFuelWatch();
      setFuelOn(false);
      show("Aviso de abastecimento desligado.");
    }
  };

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

  const confirmRemove = async (log: FuelLog) => {
    const ok = await confirm({
      title: "Apagar abastecimento?",
      message: `${dateLabel(log.ts)} · ${log.liters} L · ${money(log.amount)}. A média é recalculada e o gasto sai da grana.`,
      confirmLabel: "Apagar",
      tone: "danger",
      icon: "trash-outline",
    });
    if (ok) removeFuelLog(log.id);
  };

  const openEdit = (log: FuelLog) => {
    setEditing(log);
    setEAmount(String(log.amount).replace(".", ","));
    setELiters(String(log.liters).replace(".", ","));
    setEOdo(String(Math.round(log.odometer)));
    setEFull(log.full);
    setEFuel(log.fuel);
  };

  const saveEdit = () => {
    if (!editing) return;
    const amount = parseAmount(eAmount);
    const liters = parseAmount(eLiters);
    const odometer = parseAmount(eOdo);
    if (!Number.isFinite(amount) || amount <= 0) {
      show("Informe o valor do abastecimento.", "alert-circle");
      return;
    }
    if (!Number.isFinite(liters) || liters <= 0) {
      show("Informe quantos litros entraram.", "alert-circle");
      return;
    }
    if (!Number.isFinite(odometer) || odometer <= 0) {
      show("Informe o km do odômetro.", "alert-circle");
      return;
    }
    updateFuelLog(editing.id, {
      amount,
      liters,
      odometer,
      full: eFull,
      fuel: eFuel,
    });
    setEditing(null);
    show("Abastecimento atualizado.");
  };

  return (
    <Screen>
      <PageHeader
        title="Combustível"
        subtitle="Média real por abastecimento"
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
            text={mainStats.samples > 0 ? `${mainStats.samples} abastecimento${mainStats.samples > 1 ? "s" : ""}` : "Sem histórico"}
            color={mainStats.samples > 0 ? c.accent : c.muted}
          />
        </Row>
        <T size={10.5} color={c.muted} style={{ marginTop: 6, lineHeight: 16 }}>
          {mainStats.samples > 0
            ? `Calculada com ${num(mainStats.km)} km e ${mainStats.liters.toFixed(2).replace(".", ",")} L entre tanques cheios.`
            : "Marcando “Completei o tanque” em cada abastecimento, a média fica precisa."}
        </T>
      </Card>

      <Row style={{ gap: 9, marginTop: 12 }}>
        <Stat k="Custo por km" v={costKm > 0 ? money(costKm) : "—"} tone="green" />
        <Stat k="Preço médio" v={all.pricePerLiter > 0 ? money(all.pricePerLiter) + "/L" : "—"} />
      </Row>

      <Card style={{ marginTop: 12 }}>
        <Row>
          <Label>Abastecimento automático</Label>
          <Badge text={fuelOn ? "Ligado" : "Desligado"} color={fuelOn ? c.accent : c.muted} />
        </Row>
        <Toggle
          label="Perguntar se abasteceu"
          desc="5 min parado a menos de 150 m de um posto → notificação"
          value={fuelOn}
          onChange={(v) => void toggleFuel(v)}
          disabled={fuelBusy}
        />
        <T size={10} color={c.muted} style={{ lineHeight: 15 }}>
          Você toca na notificação e fala o valor, os litros e o km. Funciona mesmo com o app
          fechado.
        </T>
        {Platform.OS !== "web" ? (
          <Btn
            title="Testar aviso"
            icon="notifications-outline"
            small
            variant="ghost"
            onPress={async () => {
              await simulateFuelPrompt("Posto Ipiranga");
              show("Notificação enviada.");
            }}
            style={{ marginTop: 10, alignSelf: "flex-start" }}
          />
        ) : null}
      </Card>

      {vehicle.fuelType === "flex" && gas.samples > 0 && alc.samples > 0 ? (
        <Card style={{ marginTop: 12 }}>
          <Row>
            <Label>Gasolina x álcool</Label>
            <Badge
              text={
                vehicle.alcPrice / Math.max(0.01, vehicle.gasPrice) <= 0.7 ? "Álcool compensa" : "Gasolina compensa"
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
              text="Ainda não tem abastecimento salvo. No próximo, informe litros e odômetro."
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
                    onPress={() => openEdit(log)}
                    onLongPress={() => void confirmRemove(log)}
                    style={({ pressed }) => ({ paddingVertical: 10, opacity: pressed ? 0.65 : 1 })}
                  >
                    <Row>
                      <View style={{ flex: 1, paddingRight: 10 }}>
                        <Row style={{ justifyContent: "flex-start", gap: 8 }}>
                          <T size={12.5} weight="semi">
                            {dateLabel(log.ts)}
                          </T>
                          <Badge
                            text={log.fuel === "alc" ? "Álcool" : "Gasolina"}
                            color={log.fuel === "alc" ? c.blue : c.amber}
                          />
                          {log.full ? null : <Badge text="Parcial" color={c.muted} />}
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
          Toque em um abastecimento para editar. Segure para apagar.
        </T>
      </View>

      <Sheet
        visible={editing !== null}
        onClose={() => setEditing(null)}
        title="Editar abastecimento"
        subtitle="Corrija valor, litros ou odômetro"
      >
        <View style={{ gap: 14 }}>
          <Row style={{ gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Field
                label="Valor (R$)"
                value={eAmount}
                onChangeText={setEAmount}
                keyboardType="decimal-pad"
              />
            </View>
            <View style={{ flex: 1 }}>
              <Field
                label="Litros"
                value={eLiters}
                onChangeText={setELiters}
                keyboardType="decimal-pad"
              />
            </View>
          </Row>
          <Field
            label="Odômetro (km)"
            value={eOdo}
            onChangeText={setEOdo}
            keyboardType="number-pad"
          />
          <Row style={{ gap: 8, justifyContent: "flex-start" }}>
            <Chip label="Gasolina" active={eFuel === "gas"} onPress={() => setEFuel("gas")} small />
            <Chip label="Álcool" active={eFuel === "alc"} onPress={() => setEFuel("alc")} small />
          </Row>
          <Toggle
            label="Completei o tanque"
            desc="Tanque cheio deixa a média de km/l precisa"
            value={eFull}
            onChange={setEFull}
          />
          <Btn title="Salvar alterações" icon="checkmark" onPress={saveEdit} />
          <Btn
            title="Apagar abastecimento"
            icon="trash-outline"
            variant="danger"
            onPress={() => {
              if (editing) {
                const log = editing;
                setEditing(null);
                void confirmRemove(log);
              }
            }}
          />
        </View>
      </Sheet>
    </Screen>
  );
}
