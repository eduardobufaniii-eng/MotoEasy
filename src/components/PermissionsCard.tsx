import React, { useCallback, useEffect, useState } from "react";
import { AppState, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Notifications from "expo-notifications";
import * as Location from "expo-location";
import { Badge, Btn, Card, Label, Row, T } from "./ui";
import { useTheme } from "@/lib/theme";
import { askUsageAccess, usageAccessGranted } from "@/lib/appUsage";

type PermState = {
  notif: boolean;
  loc: boolean;
  usage: boolean;
};

async function notifGranted(): Promise<boolean> {
  try {
    return (await Notifications.getPermissionsAsync()).status === "granted";
  } catch {
    return false;
  }
}

async function locGranted(): Promise<boolean> {
  try {
    return (await Location.getForegroundPermissionsAsync()).status === "granted";
  } catch {
    return false;
  }
}

function PermRow({
  icon,
  title,
  desc,
  ok,
  askLabel,
  onAsk,
  badge,
  badgeColor,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  desc: string;
  ok: boolean;
  askLabel: string;
  onAsk: () => void;
  badge?: string;
  badgeColor?: string;
}) {
  const { c } = useTheme();
  return (
    <Row style={{ justifyContent: "flex-start", gap: 11, marginTop: 12 }}>
      <View
        style={{
          width: 36,
          height: 36,
          borderRadius: 12,
          backgroundColor: (ok ? c.accent : c.muted2) + "18",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Ionicons name={icon} size={18} color={ok ? c.accent : c.muted} />
      </View>
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
          <T size={12.5} weight="semi">
            {title}
          </T>
          {badge ? <Badge text={badge} color={badgeColor ?? c.accent} /> : null}
        </View>
        <T size={10.5} color={c.muted} style={{ marginTop: 2, lineHeight: 15 }}>
          {desc}
        </T>
      </View>
      {ok ? (
        <Ionicons name="checkmark-circle" size={20} color={c.accent} />
      ) : (
        <Btn title={askLabel} small variant="soft" onPress={onAsk} />
      )}
    </Row>
  );
}

/**
 * Pede as permissões do app com a cara do No Corre (sem alerta nativo).
 * Usado no fim do cadastro e pode ser reaproveitado em Configurações.
 */
export function PermissionsCard({ showUsage = true }: { showUsage?: boolean }) {
  const { c } = useTheme();
  const [state, setState] = useState<PermState>({ notif: false, loc: false, usage: false });

  const check = useCallback(async () => {
    const [notif, loc] = await Promise.all([notifGranted(), locGranted()]);
    setState({ notif, loc, usage: usageAccessGranted() });
  }, []);

  useEffect(() => {
    // espera o primeiro render para não disparar setState dentro do efeito
    const first = setTimeout(() => void check(), 0);
    const sub = AppState.addEventListener("change", (next) => {
      if (next === "active") void check();
    });
    return () => {
      clearTimeout(first);
      sub.remove();
    };
  }, [check]);

  const askNotif = async () => {
    try {
      await Notifications.requestPermissionsAsync();
    } catch {
      // usuário pode ter bloqueado: o botão continua disponível
    }
    void check();
  };

  const askLoc = async () => {
    try {
      await Location.requestForegroundPermissionsAsync();
    } catch {
      // idem
    }
    void check();
  };

  return (
    <Card>
      <Label>Permissões</Label>
      <T size={11} color={c.muted} style={{ marginTop: 6, lineHeight: 16 }}>
        Estas liberações são necessárias para o app avisar, contar seus km e saber qual app de
        entrega está aberto. Você pode mudar depois nas configurações do celular.
      </T>

      <PermRow
        icon="notifications-outline"
        title="Notificações"
        desc="Avisos de vencimento, fim de turno e meta do dia."
        ok={state.notif}
        askLabel="Permitir"
        onAsk={() => void askNotif()}
        badge="Necessário"
      />

      <PermRow
        icon="navigate-outline"
        title="Localização"
        desc="Conta os km das viagens e mostra posto e oficina perto de você."
        ok={state.loc}
        askLabel="Permitir"
        onAsk={() => void askLoc()}
        badge="Necessário"
      />

      {showUsage ? (
        <PermRow
          icon="apps-outline"
          title="Acesso ao uso"
          desc="Deixa o app saber se o iFood, o Uber ou o 99 está aberto."
          ok={state.usage}
          askLabel="Liberar"
          onAsk={() => askUsageAccess()}
          badge="Necessário"
        />
      ) : null}
    </Card>
  );
}
