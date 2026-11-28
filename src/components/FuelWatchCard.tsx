import React, { useEffect, useState } from "react";
import { Alert, Platform, type StyleProp, type ViewStyle } from "react-native";
import { useRouter } from "expo-router";
import { Badge, Btn, Card, Label, Row, T, Toggle } from "./ui";
import { useTheme } from "@/lib/theme";
import { useToast } from "./Toast";
import {
  isFuelWatchEnabled,
  simulateFuelPrompt,
  startFuelWatch,
  stopFuelWatch,
} from "@/lib/fuelWatch";

export function FuelWatchCard({ style }: { style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  const { show } = useToast();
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
        Alert.alert("Não deu pra ligar", r.error ?? "tenta de novo");
        return;
      }
      setOn(true);
      show("aviso de abastecimento ligado");
    } else {
      await stopFuelWatch();
      setOn(false);
      show("aviso de abastecimento desligado");
    }
  };

  return (
    <Card style={style}>
      <Row>
        <Label>Abastecimento automático</Label>
        <Badge text="gps" color={c.blue} />
      </Row>
      <Toggle
        label="Perguntar se abasteceu"
        desc="5 min parado a menos de 150 m de um posto → notificação"
        value={on}
        onChange={(v) => void toggle(v)}
        disabled={busy}
      />
      <T size={10} color={c.muted} style={{ lineHeight: 15 }}>
        você toca na notificação e fala o valor, os litros e o km. funciona com o app fechado, mas
        precisa do app instalado (não roda no preview).
      </T>
      <Row style={{ gap: 8, marginTop: 10, justifyContent: "flex-start" }}>
        <Btn
          title="Testar aviso"
          icon="notifications-outline"
          small
          variant="ghost"
          onPress={async () => {
            if (Platform.OS === "web") {
              show("notificação só no celular", "phone-portrait-outline");
              return;
            }
            await simulateFuelPrompt("Posto Ipiranga");
            show("notificação enviada");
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
