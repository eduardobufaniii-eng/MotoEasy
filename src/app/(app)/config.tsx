import React, { useEffect, useState } from "react";
import { Alert, Platform, Pressable, View } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import {
  Badge,
  Btn,
  Card,
  Chip,
  Divider,
  Label,
  PageHeader,
  Row,
  Screen,
  T,
  Toggle,
} from "@/components/ui";
import { useStore } from "@/lib/store";
import { useAuth } from "@/lib/auth";
import { ACCENTS, useTheme, type AccentId } from "@/lib/theme";
import { WAKE_PHRASES, type ProfileMode } from "@/lib/types";
import { useToast } from "@/components/Toast";
import { testReminder } from "@/lib/reminders";
import { money } from "@/lib/format";
import { isTripWatchEnabled, startTripWatch, stopTripWatch } from "@/lib/tripWatch";

const MODES: { id: ProfileMode; title: string; desc: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  {
    id: "entregador",
    title: "Sou entregador",
    desc: "vivo de corrida: turnos, ganhos por app, meta do dia e custo por km.",
    icon: "bicycle",
  },
  {
    id: "pessoal",
    title: "Só cuido da minha moto",
    desc: "sem corridas: combustível, contas do mês, parcela e manutenção.",
    icon: "home-outline",
  },
];

export default function Config() {
  const router = useRouter();
  const { c, mode: themeMode, setMode: setThemeMode, accent, setAccent, large, setLarge } =
    useTheme();
  const {
    state,
    vehicle,
    updateSettings,
    resetInstallment,
    syncState,
    lastSync,
    syncNow,
    setMode,
  } = useStore();
  const { session, signOut, configured } = useAuth();
  const { show } = useToast();

  const mode = state.settings.mode ?? "entregador";
  const [tripOn, setTripOn] = useState(false);
  const [tripBusy, setTripBusy] = useState(false);

  useEffect(() => {
    void isTripWatchEnabled().then(setTripOn);
  }, []);

  const toggleTrip = async (v: boolean) => {
    if (Platform.OS === "web") {
      show("o GPS automático roda só no celular", "phone-portrait-outline");
      return;
    }
    setTripBusy(true);
    if (v) {
      const r = await startTripWatch();
      setTripBusy(false);
      if (!r.ok) {
        Alert.alert("Não deu pra ligar", r.error ?? "tenta de novo");
        return;
      }
      setTripOn(true);
      updateSettings({ tripTracking: true });
      show("km automático ligado");
    } else {
      await stopTripWatch();
      setTripBusy(false);
      setTripOn(false);
      updateSettings({ tripTracking: false });
      show("km automático desligado");
    }
  };

  const changeMode = (next: ProfileMode) => {
    if (next === mode) return;
    const label = next === "entregador" ? "entregador" : "só cuido da moto";
    Alert.alert("Mudar o jeito do app", `Agora o app fica no modo ${label}. Dá pra voltar quando quiser.`, [
      { text: "cancelar", style: "cancel" },
      {
        text: "mudar",
        onPress: () => {
          setMode(next);
          updateSettings({ mode: next, dailyGoal: next === "entregador" ? state.settings.dailyGoal || 200 : 0 });
          show(`modo ${label}`);
        },
      },
    ]);
  };

  const confirmResetInst = () => {
    Alert.alert(
      "Zerar financiamento",
      "Apaga valor da parcela, total de parcelas, parcelas pagas e vencimento. Não dá pra desfazer.",
      [
        { text: "cancelar", style: "cancel" },
        {
          text: "zerar tudo",
          style: "destructive",
          onPress: () => {
            resetInstallment();
            show("financiamento zerado");
          },
        },
      ]
    );
  };

  const confirmSignOut = () => {
    Alert.alert("Sair da conta", "Seus dados continuam salvos neste aparelho e na nuvem.", [
      { text: "cancelar", style: "cancel" },
      { text: "sair", style: "destructive", onPress: () => void signOut() },
    ]);
  };

  return (
    <Screen>
      <PageHeader title="Configurações" subtitle="o app do seu jeito" />

      <Card>
        <Label>Como você usa o app</Label>
        <View style={{ gap: 9, marginTop: 10 }}>
          {MODES.map((m) => {
            const on = mode === m.id;
            return (
              <Pressable
                key={m.id}
                onPress={() => changeMode(m.id)}
                style={({ pressed }) => ({
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 12,
                  padding: 13,
                  borderRadius: 16,
                  borderWidth: 1,
                  borderColor: on ? c.accent + "77" : c.line,
                  backgroundColor: on ? c.accent + "12" : c.panel2,
                  opacity: pressed ? 0.8 : 1,
                })}
              >
                <View
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 13,
                    backgroundColor: on ? c.accent + "22" : c.track,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Ionicons name={m.icon} size={20} color={on ? c.accent : c.muted} />
                </View>
                <View style={{ flex: 1 }}>
                  <T size={13} weight="semi" color={on ? c.accent : c.text}>
                    {m.title}
                  </T>
                  <T size={10.5} color={c.muted} style={{ marginTop: 2, lineHeight: 15 }}>
                    {m.desc}
                  </T>
                </View>
                {on ? <Ionicons name="checkmark-circle" size={20} color={c.accent} /> : null}
              </Pressable>
            );
          })}
        </View>
        <T size={10} color={c.muted2} style={{ marginTop: 9, lineHeight: 15 }}>
          trocar de modo não apaga nada: só muda o que aparece na tela inicial.
        </T>
      </Card>

      <Card style={{ marginTop: 12 }}>
        <Row>
          <Label>Km automático</Label>
          <Badge text={tripOn ? "ligado" : "desligado"} color={tripOn ? c.accent : c.muted} />
        </Row>
        <Toggle
          label="Detectar viagens pelo GPS"
          desc="conta seus km sem depender do Waze ou do Maps"
          value={tripOn}
          onChange={(v) => void toggleTrip(v)}
          disabled={tripBusy}
        />
        <T size={10.5} color={c.muted} style={{ lineHeight: 16 }}>
          o app percebe quando você anda, fecha a viagem quando para e pergunta se foi de moto. só
          soma no odômetro depois da sua confirmação — ou de 24h, pra não perder o km.
        </T>
        <Btn
          title="Ver viagens e confirmar km"
          icon="navigate-outline"
          small
          variant="soft"
          onPress={() => router.push("/viagens")}
          style={{ marginTop: 10 }}
        />
      </Card>

      <Card style={{ marginTop: 12 }}>
        <Row>
          <Label>Aparência</Label>
          <Badge text={themeMode === "dark" ? "escuro" : "claro"} color={c.accent} />
        </Row>
        <Row style={{ gap: 8, marginTop: 10, justifyContent: "flex-start" }}>
          <Chip label="Escuro" active={themeMode === "dark"} onPress={() => setThemeMode("dark")} small />
          <Chip label="Claro" active={themeMode === "light"} onPress={() => setThemeMode("light")} small />
        </Row>
        <Row style={{ gap: 10, marginTop: 14, justifyContent: "flex-start", flexWrap: "wrap" }}>
          {(Object.keys(ACCENTS) as AccentId[]).map((id) => {
            const a = ACCENTS[id];
            const on = accent === id;
            return (
              <Pressable
                key={id}
                onPress={() => setAccent(id)}
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 17,
                  backgroundColor: a.accent,
                  alignItems: "center",
                  justifyContent: "center",
                  borderWidth: 2,
                  borderColor: on ? c.text : "transparent",
                }}
              >
                {on ? <Ionicons name="checkmark" size={16} color="#06130B" /> : null}
              </Pressable>
            );
          })}
        </Row>
        <Divider style={{ marginVertical: 12 }} />
        <Toggle
          label="Letras maiores"
          desc="aumenta os textos do app pra facilitar a leitura"
          value={large}
          onChange={(v) => {
            setLarge(v);
            updateSettings({ largeText: v });
          }}
        />
      </Card>

      <Card style={{ marginTop: 12 }}>
        <Row>
          <Label>Fala aí, chefe</Label>
          <Badge text="mãos livres" color={c.blue} />
        </Row>
        <T size={10.5} color={c.muted} style={{ marginTop: 8, lineHeight: 16 }}>
          chama pelo nome e fala o comando sem apertar microfone. depois de 5 segundos de silêncio,
          o app executa. funciona melhor com o app aberto.
        </T>
        <Toggle
          label="Escutar o tempo todo"
          desc="usa o microfone e gasta mais bateria"
          value={state.settings.wakeWord}
          onChange={(v) => {
            updateSettings({ wakeWord: v });
            show(v ? "pode chamar: “fala aí, chefe”" : "escuta desligada");
          }}
        />
        <Label style={{ marginTop: 8 }}>Como quer ser chamado</Label>
        <Row style={{ gap: 7, marginTop: 8, flexWrap: "wrap", justifyContent: "flex-start" }}>
          {WAKE_PHRASES.map((p) => (
            <Chip
              key={p.id}
              label={p.label}
              active={state.settings.wakePhrase === p.id}
              onPress={() => updateSettings({ wakePhrase: p.id })}
              small
            />
          ))}
        </Row>
        <T size={10} color={c.muted2} style={{ marginTop: 8, lineHeight: 15 }}>
          exemplos: “fala aí, chefe, ganhei 30 no ifood”, “fala aí, chefe, quanto sobrou hoje?”,
          “fala aí, chefe, abre as contas”.
        </T>
      </Card>

      <Card style={{ marginTop: 12 }}>
        <Row>
          <Label>Parcela da moto</Label>
          <Badge
            text={vehicle.installmentTotal > 0 ? `${vehicle.installmentPaid}/${vehicle.installmentTotal}` : "sem parcela"}
            color={vehicle.installmentTotal > 0 ? c.amber : c.muted}
          />
        </Row>
        <T size={10.5} color={c.muted} style={{ marginTop: 8, lineHeight: 16 }}>
          {vehicle.installmentTotal > 0
            ? `parcela de ${money(vehicle.installmentAmount)} · vence dia ${vehicle.installmentDay}.`
            : "nenhum financiamento configurado nessa moto."}
        </T>
        <Row style={{ gap: 8, marginTop: 12 }}>
          <Btn
            title="Editar parcela"
            icon="calendar-outline"
            small
            variant="soft"
            onPress={() => router.push("/moto")}
            style={{ flex: 1 }}
          />
          <Btn
            title="Zerar"
            icon="refresh-outline"
            small
            variant="danger"
            disabled={vehicle.installmentTotal <= 0}
            onPress={confirmResetInst}
            style={{ flex: 1 }}
          />
        </Row>
      </Card>

      <Card style={{ marginTop: 12 }}>
        <Row>
          <Label>Ajuda</Label>
          <Badge text="tutorial" color={c.accent} />
        </Row>
        <T size={10.5} color={c.muted} style={{ marginTop: 8, lineHeight: 16 }}>
          pode rever o passo a passo quantas vezes quiser. ele explica cada menu com calma.
        </T>
        <Btn
          title="Ver tutorial de novo"
          icon="school-outline"
          small
          variant="soft"
          onPress={() => router.push({ pathname: "/boas-vindas", params: { replay: "1" } })}
          style={{ marginTop: 10 }}
        />
        {Platform.OS !== "web" ? (
          <Btn
            title="Testar notificação"
            icon="notifications-outline"
            small
            variant="ghost"
            onPress={async () => {
              const ok = await testReminder();
              show(ok ? "notificação enviada" : "libera as notificações do app", "notifications-outline");
            }}
            style={{ marginTop: 8 }}
          />
        ) : null}
      </Card>

      <Card style={{ marginTop: 12 }}>
        <Row>
          <Label>Conta</Label>
          <Badge text={configured ? "nuvem" : "local"} color={configured ? c.accent : c.amber} />
        </Row>
        <T size={12} weight="semi" style={{ marginTop: 8 }} numberOfLines={1}>
          {session?.email ?? "modo local"}
        </T>
        <T size={10.5} color={c.muted} style={{ marginTop: 3 }}>
          {syncState === "off"
            ? "seus dados ficam só neste celular."
            : syncState === "error"
            ? "sem conexão com a nuvem agora."
            : lastSync
            ? `sincronizado às ${new Date(lastSync).toLocaleTimeString("pt-BR", {
                hour: "2-digit",
                minute: "2-digit",
              })}.`
            : "sincroniza sozinho quando você lança algo."}
        </T>
        {syncState !== "off" ? (
          <Btn
            title={syncState === "syncing" ? "Sincronizando..." : "Sincronizar agora"}
            icon="cloud-upload-outline"
            small
            variant="ghost"
            loading={syncState === "syncing"}
            onPress={() => void syncNow()}
            style={{ marginTop: 10 }}
          />
        ) : null}
        <Btn
          title="Sair da conta"
          icon="log-out-outline"
          small
          variant="danger"
          onPress={confirmSignOut}
          style={{ marginTop: 8 }}
        />
      </Card>

      <View style={{ alignItems: "center", marginTop: 22, gap: 4 }}>
        <T size={11} weight="displayBold" color={c.muted}>
          No Corre! v0.3.0
        </T>
        <T size={9.5} color={c.muted2}>
          feito pra quem roda — e pra quem só cuida da moto
        </T>
      </View>
    </Screen>
  );
}
