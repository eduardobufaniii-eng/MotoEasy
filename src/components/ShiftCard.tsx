import React, { useMemo, useState } from "react";
import { View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useStore } from "@/lib/store";
import { useTheme } from "@/lib/theme";
import { useNow } from "@/lib/useNow";
import { avgSpeed } from "@/lib/stats";
import { dateLabel, parseAmount, timerText } from "@/lib/format";
import { Bar, Btn, Card, Chip, Field, Label, Row, Sheet, T } from "./ui";
import { useToast } from "./Toast";

export function ShiftCard() {
  const { state, beginShift, stopShift } = useStore();
  const { c } = useTheme();
  const { show } = useToast();
  const now = useNow(1000);
  const [open, setOpen] = useState(false);
  const [km, setKm] = useState("");
  const active = state.activeShift;

  const speed = useMemo(() => avgSpeed(state.shifts), [state.shifts]);
  const estimate = useMemo(() => {
    if (!active) return 0;
    const h = Math.max(0, (now - new Date(active.start).getTime()) / 3_600_000);
    return Math.round(active.kmStart + h * speed);
  }, [active, now, speed]);

  if (!active) {
    return (
      <Card>
        <Row>
          <View style={{ gap: 4 }}>
            <Label>Turno</Label>
            <T size={16} weight="displayBold">
              Turno parado
            </T>
          </View>
          <View
            style={{
              width: 40,
              height: 40,
              borderRadius: 20,
              backgroundColor: c.panel2,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Ionicons name="play" size={18} color={c.muted} />
          </View>
        </Row>
        <T size={12} color={c.muted} style={{ marginTop: 10, lineHeight: 18 }}>
          Um toque inicia e um toque fecha. O km final vem estimado pela sua média — dá para corrigir.
        </T>
        <Btn
          title="Iniciar turno"
          icon="play"
          onPress={() => {
            if (beginShift("manual")) show("Turno iniciado.");
          }}
          style={{ marginTop: 14 }}
        />
        {state.settings.autoShift ? (
          <T size={10.5} color={c.muted2} style={{ marginTop: 10, textAlign: "center" }}>
            O turno também começa sozinho no primeiro ganho do dia.
          </T>
        ) : null}
      </Card>
    );
  }

  return (
    <>
      <Card tone="accent">
        <Row>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 7 }}>
            <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: c.accent }} />
            <Label style={{ color: c.accent }}>Turno em andamento</Label>
          </View>
          <T size={10.5} weight="semi" color={c.muted}>
            {active.source === "app"
              ? `${active.app ?? "App"} detectado`
              : active.source === "income"
                ? "Início automático"
                : "Manual"}
          </T>
        </Row>

        <T
          size={40}
          weight="displayHeavy"
          style={{ letterSpacing: -1.5, marginTop: 10, fontVariant: ["tabular-nums"] }}
        >
          {timerText(active.start)}
        </T>

        <Row style={{ marginTop: 4 }}>
          <T size={11.5} color={c.muted}>
            Km inicial {active.kmStart.toLocaleString("pt-BR")} · ~{estimate.toLocaleString("pt-BR")} km agora
          </T>
          <T size={11} color={c.muted2}>
            {dateLabel(active.start)}
          </T>
        </Row>

        <View style={{ marginTop: 14, gap: 10 }}>
          <Bar pct={Math.min(1, ((now - new Date(active.start).getTime()) / 3_600_000) / 8)} />
          <Row>
            <T size={10.5} color={c.muted2}>
              {speed.toFixed(1)} km/h de média
            </T>
            <Btn
              title="Encerrar turno"
              icon="stop"
              small
              onPress={() => {
                setKm(String(estimate));
                setOpen(true);
              }}
            />
          </Row>
        </View>
      </Card>

      <Sheet
        visible={open}
        onClose={() => setOpen(false)}
        title="Encerrar turno"
        subtitle="Confira o km e feche o turno"
      >
        <View style={{ gap: 14 }}>
          <Card>
            <Row>
              <View>
                <Label>Duração</Label>
                <T size={20} weight="displayBold">
                  {timerText(active.start)}
                </T>
              </View>
              <View style={{ alignItems: "flex-end" }}>
                <Label>Estimado</Label>
                <T size={20} weight="displayBold" color={c.accent}>
                  {estimate.toLocaleString("pt-BR")} km
                </T>
              </View>
            </Row>
          </Card>
          <Field
            label="Km do painel no fim"
            value={km}
            onChangeText={setKm}
            keyboardType="number-pad"
            hint="Se você não olhou o painel, deixe o valor estimado."
          />
          <Row style={{ gap: 6, flexWrap: "wrap", justifyContent: "flex-start" }}>
            <Chip
              label={`Estimado (${estimate.toLocaleString("pt-BR")})`}
              active={km === ""}
              onPress={() => setKm("")}
              small
            />
            {[10, 20, 50].map((d) => (
              <Chip
                key={d}
                label={`+${d} km`}
                active={km === String(estimate + d)}
                onPress={() => setKm(String(estimate + d))}
                small
              />
            ))}
          </Row>
          <Btn
            title="Fechar turno"
            icon="checkmark"
            onPress={async () => {
              const abs = parseAmount(km);
              const res = await stopShift(Number.isFinite(abs) && abs > 0 ? abs : undefined);
              setOpen(false);
              show(res ? "Turno salvo." : "Turno curto descartado.");
            }}
          />
        </View>
      </Sheet>
    </>
  );
}
