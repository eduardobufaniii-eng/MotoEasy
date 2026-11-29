import React, { useEffect, useState } from "react";
import { Platform, type StyleProp, type ViewStyle } from "react-native";
import { useRouter } from "expo-router";
import { Badge, Btn, Card, Label, Row, T, Toggle } from "./ui";
import { useTheme } from "@/lib/theme";
import { useToast } from "./Toast";
import { useConfirm } from "./Confirm";
import {
  isFuelWatchEnabled,
  simulateFuelPrompt,
  startFuelWatch,
  stopFuelWatch,
} from "@/lib/fuelWatch";

export function FuelWatchCard({ style }: { style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  const { show } = useToast();
  const { notify } = useConfirm();
  const router = useRouter();

  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void isFuelWatchEnabled().then(setOn);
  }, []);

  const toggle = async (v: boolean) => {
    if (v) {
      setBusy(true);
      const r = await startFuelWatch();
      setBusy(false);
      if (!r.ok) {
        void notify({
          title: "Não foi possível ligar",
          message: r.error ?? "Tente de novo.",
          tone: "warning",
          icon: "location-outline",
        });
        return;
      }
      setOn(true);
      show("Aviso de abastecimento ligado");
    } else {
      await stopFuelWatch();
      setOn(false);
      show("Aviso de abastecimento desligado.");
    }
  };

  return (
    <Card style={style}>
      <Row>
        <Label>Abastecimento automático</Label>
        <Badge text="GPS" color={c.blue} />
      </Row>
      <Toggle
        label="Perguntar se abasteceu"
        desc="Para 5 min a menos de 150 m de um posto e avisa"
        value={on}
        onChange={(v) => void toggle(v)}
        disabled={busy}
      />
      <T size={10} color={c.muted} style={{ lineHeight: 15 }}>
        Você toca na notificação e informa o valor, os litros e o km. Funciona com o app fechado,
        mas precisa do app instalado (não roda no preview).
      </T>
      <Row style={{ gap: 8, marginTop: 10, justifyContent: "flex-start" }}>
        <Btn
          title="Testar aviso"
          icon="notifications-outline"
          small
          variant="ghost"
          onPress={async () => {
            if (Platform.OS === "web") {
              show("Notificação só no celular", "phone-portrait-outline");
              return;
            }
            await simulateFuelPrompt("Posto Ipiranga");
            show("Notificação enviada");
          }}
        />
        <Btn
          title="Abrir lançamento"
          icon="water-outline"
          small
          variant="ghost"
          onPress={() => router.push("/abastecer")}
        />
      </Row>
    </Card>
  );
}
