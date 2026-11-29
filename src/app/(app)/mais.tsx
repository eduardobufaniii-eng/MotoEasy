import React, { useEffect, useState } from "react";
import { Alert, Platform, Pressable, Share, View } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import {
  Badge,
  Btn,
  Card,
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
import { useTheme } from "@/lib/theme";
import { useToast } from "@/components/Toast";
import {
  isFuelWatchEnabled,
  simulateFuelPrompt,
  startFuelWatch,
  stopFuelWatch,
} from "@/lib/fuelWatch";
import { money } from "@/lib/format";
import { testReminder } from "@/lib/reminders";

const PLANS = [
  {
    name: "Grátis",
    price: "R$ 0",
    note: "pra sempre",
    features: ["1 moto", "turnos e fechamento automático", "painel do dia e meta", "histórico de 30 dias"],
    accent: false,
  },
  {
    name: "Pro",
    price: "grátis agora",
    note: "depois R$ 9,90/mês · R$ 79/ano",
    features: [
      "motos ilimitadas",
      "peças com alerta e sugestão de compra",
      "gasolina x álcool e custo por km",
      "relatórios de 12 meses",
      "início automático por app",
      "backup na nuvem",
    ],
    accent: true,
  },
  {
    name: "Turbo",
    price: "grátis agora",
    note: "depois R$ 19,90/mês · R$ 169/ano",
    features: [
      "tudo do Pro",
      "ganhos por notificação (beta)",
      "onde rende mais por horário e região",
      "calculadora “aceito essa corrida?”",
      "fechamento mensal pro MEI",
      "suporte prioritário",
    ],
    accent: false,
  },
];

export default function Mais() {
  const {
    state,
    wipe,
    clearTx,
    clearShifts,
    clearParts,
    syncState,
    lastSync,
    syncNow,
  } = useStore();
  const { session, signOut, configured } = useAuth();
  const { c } = useTheme();
  const { show } = useToast();
  const router = useRouter();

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
        Alert.alert("Não deu pra ligar", r.error ?? "tenta de novo");
        return;
      }
      setFuelOn(true);
      show("aviso de abastecimento ligado");
    } else {
      await stopFuelWatch();
      setFuelOn(false);
      show("aviso de abastecimento desligado");
    }
  };

  const exportCsv = async () => {
    const header = "data;tipo;categoria;valor;observacao";
    const rows = state.tx.map((t) =>
      [
        new Date(t.ts).toLocaleString("pt-BR"),
        t.type === "in" ? "ganho" : "gasto",
        t.tag,
        String(t.amount).replace(".", ","),
        (t.note ?? "").replace(/;/g, ","),
      ].join(";")
    );
    try {
      await Share.share({
        title: "corre-lancamentos.csv",
        message: [header, ...rows].join("\n"),
      });
    } catch {
      show("não consegui abrir o compartilhamento", "alert-circle");
    }
  };

  const confirmWipe = () => {
    Alert.alert(
      "Apagar todos os dados",
      "Isso apaga lançamentos, turnos, peças, contas fixas e abastecimentos deste aparelho. Não dá pra desfazer.",
      [
        { text: "cancelar", style: "cancel" },
        {
          text: "apagar tudo",
          style: "destructive",
          onPress: async () => {
            await wipe();
            show("dados apagados");
          },
        },
      ]
    );
  };

  const confirmClear = (
    title: string,
    message: string,
    run: () => Promise<void>
  ) => {
    Alert.alert(title, message, [
      { text: "cancelar", style: "cancel" },
      {
        text: "apagar",
        style: "destructive",
        onPress: async () => {
          await run();
          show("limpo");
        },
      },
    ]);
  };

  const outCount = state.tx.filter((t) => t.type === "out").length;
  const inCount = state.tx.filter((t) => t.type === "in").length;
  const partsCount = state.parts.filter((p) => p.vehicleId === state.activeVehicle).length;

  const confirmSignOut = () => {
    Alert.alert("Sair da conta", "Seus dados continuam salvos.", [
      { text: "cancelar", style: "cancel" },
      { text: "sair", style: "destructive", onPress: () => void signOut() },
    ]);
  };

  return (
    <Screen>
      <PageHeader title="Mais" subtitle="ajustes, planos e seus dados" />

      <Pressable
        onPress={() => router.push("/bot")}
        style={({ pressed }) => ({
          marginBottom: 12,
          borderRadius: 20,
          borderWidth: 1,
          borderColor: c.accent + "44",
          backgroundColor: c.accent + "0E",
          padding: 15,
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
          opacity: pressed ? 0.8 : 1,
        })}
      >
        <View
          style={{
            width: 42,
            height: 42,
            borderRadius: 21,
            backgroundColor: c.accent + "1C",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Ionicons name="chatbubbles" size={20} color={c.accent} />
        </View>
        <View style={{ flex: 1 }}>
          <T size={13} weight="displayBold">
            piloto no corre
          </T>
          <T size={10.5} color={c.muted} style={{ marginTop: 2, lineHeight: 15 }}>
            {state.settings.mode === "pessoal"
              ? "fala ou escreve: “gastei 80 de luz”, “quanto tenho de contas?”, “abre o combustível”."
              : "fala ou escreve: “ganhei 25 no ifood”, “quanto gastei essa semana?”, “peças”."}
          </T>
        </View>
        <Ionicons name="chevron-forward" size={17} color={c.accent} />
      </Pressable>

      <Card>
        <Row>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 11 }}>
            <View
              style={{
                width: 42,
                height: 42,
                borderRadius: 21,
                backgroundColor: c.accent + "16",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Ionicons name="person" size={19} color={c.accent} />
            </View>
            <View>
              <T size={13} weight="semi" numberOfLines={1}>
                {session?.email ?? "motoboy"}
              </T>
              <T size={10.5} color={c.muted} style={{ marginTop: 2 }}>
                {configured ? "conta na nuvem" : "modo local · só neste celular"}
              </T>
            </View>
          </View>
          <Badge
            text={configured ? "sincronizado" : "local"}
            color={configured ? c.accent : c.amber}
          />
        </Row>
      </Card>

      <Card style={{ marginTop: 12 }}>
        <Label>Menu do app</Label>
        {[
          {
            icon: "settings-outline" as const,
            title: "Configurações",
            desc: "modo entregador/pessoal, tema, letras grandes, voz e conta",
            route: "/config",
          },
          {
            icon: "receipt-outline" as const,
            title: "Contas fixas",
            desc: "aluguel, água, luz e vencimentos do mês",
            route: "/contas",
          },
          {
            icon: "water-outline" as const,
            title: "Combustível",
            desc: "média real de km/l e histórico de abastecimentos",
            route: "/combustivel",
          },
          {
            icon: "location-outline" as const,
            title: "Perto de mim",
            desc: "borracharia, oficina, posto e autopeças no mapa",
            route: "/perto",
          },
          {
            icon: "navigate-outline" as const,
            title: "Viagens detectadas",
            desc: "km que o GPS contou sozinho, pra confirmar",
            route: "/viagens",
          },
        ].map((item, i) => (
          <View key={item.route}>
            {i > 0 ? <Divider style={{ marginVertical: 2 }} /> : null}
            <Pressable
              onPress={() => router.push(item.route as never)}
              style={({ pressed }) => ({
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
                paddingVertical: 11,
                opacity: pressed ? 0.75 : 1,
              })}
            >
              <View
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 12,
                  backgroundColor: c.accent + "14",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Ionicons name={item.icon} size={18} color={c.accent} />
              </View>
              <View style={{ flex: 1 }}>
                <T size={12.5} weight="semi">
                  {item.title}
                </T>
                <T size={10} color={c.muted} style={{ marginTop: 2 }}>
                  {item.desc}
                </T>
              </View>
              <Ionicons name="chevron-forward" size={16} color={c.muted2} />
            </Pressable>
          </View>
        ))}
      </Card>

      <Card style={{ marginTop: 12 }}>
        <Row>
          <Label>Abastecimento automático</Label>
          <Badge text="gps" color={c.blue} />
        </Row>
        <Toggle
          label="Perguntar se abasteceu"
          desc="5 min parado a menos de 150 m de um posto → notificação"
          value={fuelOn}
          onChange={(v) => void toggleFuel(v)}
          disabled={fuelBusy}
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

      <Card style={{ marginTop: 12 }}>
        <Row>
          <Label>Lembretes automáticos</Label>
          <Badge text="de graça" color={c.accent} />
        </Row>
        <T size={11} color={c.muted} style={{ marginTop: 8, lineHeight: 17 }}>
          o app avisa sozinho quando uma peça tá perto da troca, quando a parcela da moto tá pra
          vencer e no dia do vencimento pergunta se você já pagou.
        </T>
        <Row style={{ gap: 8, marginTop: 12, justifyContent: "flex-start" }}>
          <Btn
            title="Testar lembrete"
            icon="notifications-outline"
            small
            variant="soft"
            onPress={async () => {
              if (Platform.OS === "web") {
                show("notificação só no celular", "phone-portrait-outline");
                return;
              }
              const ok = await testReminder();
              show(
                ok ? "lembrete enviado" : "libera as notificações do app",
                "notifications-outline"
              );
            }}
          />
        </Row>
      </Card>

      <Card style={{ marginTop: 12 }}>
        <Row>
          <Label>Nuvem</Label>
          <Badge
            text={
              syncState === "off"
                ? "só neste celular"
                : syncState === "syncing"
                ? "sincronizando"
                : syncState === "error"
                ? "sem conexão"
                : "em dia"
            }
            color={
              syncState === "error"
                ? c.red
                : syncState === "syncing"
                ? c.amber
                : syncState === "off"
                ? c.muted
                : c.accent
            }
          />
        </Row>
        <T size={10.5} color={c.muted} style={{ marginTop: 8, lineHeight: 16 }}>
          {syncState === "off"
            ? "entre com uma conta pra levar seus dados pra outro celular."
            : lastSync
            ? `última sincronização às ${new Date(lastSync).toLocaleTimeString("pt-BR", {
                hour: "2-digit",
                minute: "2-digit",
              })}.`
            : "seus dados sobem sozinhos assim que você lança algo."}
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
      </Card>

      <View style={{ marginTop: 18 }}>
        <T size={16} weight="displayBold" style={{ marginBottom: 10 }}>
          Planos
        </T>
        <Card tone="accent" style={{ marginBottom: 10 }}>
          <Row>
            <View style={{ flex: 1, paddingRight: 10 }}>
              <T size={14} weight="displayBold">
                Tudo liberado no começo
              </T>
              <T size={10.5} color={c.muted} style={{ marginTop: 4, lineHeight: 16 }}>
                enquanto o app tá crescendo, todos os recursos são grátis. quando as assinaturas
                entrarem, quem já usa continua com condição especial.
              </T>
            </View>
            <Badge text="grátis" color={c.accent} />
          </Row>
        </Card>
        {PLANS.map((p) => (
          <Card
            key={p.name}
            tone={p.accent ? "accent" : undefined}
            style={{ marginBottom: 10 }}
          >
            <Row>
              <View>
                <Row style={{ gap: 8, justifyContent: "flex-start" }}>
                  <T size={14} weight="displayBold">
                    {p.name}
                  </T>
                  {p.accent ? <Badge text="recomendado" color={c.accent} /> : null}
                </Row>
                <T size={10.5} color={c.muted} style={{ marginTop: 2 }}>
                  {p.note}
                </T>
              </View>
              <T size={15} weight="displayBold" color={p.accent ? c.accent : c.text}>
                {p.price}
              </T>
            </Row>
            <View style={{ marginTop: 10, gap: 5 }}>
              {p.features.map((f) => (
                <Row key={f} style={{ justifyContent: "flex-start", gap: 7 }}>
                  <Ionicons
                    name="checkmark-circle"
                    size={12}
                    color={p.accent ? c.accent : c.muted2}
                  />
                  <T size={10.5} color={c.muted}>
                    {f}
                  </T>
                </Row>
              ))}
            </View>
          </Card>
        ))}
        <T size={10} color={c.muted2}>
          sem cobrança por enquanto. quando as assinaturas entrarem, avisamos com antecedência — e
          quem começou agora mantém desconto.
        </T>
      </View>

      <Card style={{ marginTop: 18 }}>
        <Label>Seus dados</Label>
        <Row style={{ marginTop: 12, gap: 8 }}>
          <Btn title="Exportar CSV" icon="share-outline" small variant="ghost" onPress={exportCsv} style={{ flex: 1 }} />
          <Btn title="Apagar tudo" icon="trash-outline" small variant="danger" onPress={confirmWipe} style={{ flex: 1 }} />
        </Row>
        <Divider style={{ marginVertical: 12 }} />
        <Label>Limpar por categoria</Label>
        <T size={10.5} color={c.muted} style={{ marginTop: 6, lineHeight: 16 }}>
          apaga só o que você escolher. sempre pede confirmação antes e não dá pra desfazer.
        </T>
        <Row style={{ gap: 8, marginTop: 10, flexWrap: "wrap", justifyContent: "flex-start" }}>
          <Btn
            title={`Gastos (${outCount})`}
            icon="arrow-up-outline"
            small
            variant="ghost"
            disabled={outCount === 0}
            onPress={() =>
              confirmClear(
                "Apagar gastos",
                `Vai apagar ${outCount} lançamento${outCount === 1 ? "" : "s"} de gasto.`,
                () => clearTx("out")
              )
            }
          />
          <Btn
            title={`Ganhos (${inCount})`}
            icon="arrow-down-outline"
            small
            variant="ghost"
            disabled={inCount === 0}
            onPress={() =>
              confirmClear(
                "Apagar ganhos",
                `Vai apagar ${inCount} lançamento${inCount === 1 ? "" : "s"} de ganho.`,
                () => clearTx("in")
              )
            }
          />
          <Btn
            title={`Turnos (${state.shifts.length})`}
            icon="time-outline"
            small
            variant="ghost"
            disabled={state.shifts.length === 0 && !state.activeShift}
            onPress={() =>
              confirmClear(
                "Apagar turnos",
                "Vai apagar o histórico de turnos e encerrar o turno em andamento, se tiver.",
                clearShifts
              )
            }
          />
          <Btn
            title={`Peças (${partsCount})`}
            icon="construct-outline"
            small
            variant="ghost"
            disabled={partsCount === 0}
            onPress={() =>
              confirmClear(
                "Apagar peças",
                `Vai apagar ${partsCount} peça${partsCount === 1 ? "" : "s"} desta moto.`,
                clearParts
              )
            }
          />
        </Row>
        <Divider style={{ marginVertical: 12 }} />
        <Row>
          <View style={{ flex: 1 }}>
            <T size={12} weight="semi">
              {state.tx.length} lançamentos · {state.shifts.length} turnos
            </T>
            <T size={10} color={c.muted} style={{ marginTop: 2 }}>
              {money(state.tx.reduce((a, t) => a + (t.type === "in" ? t.amount : -t.amount), 0))} no
              total
            </T>
          </View>
          <Btn title="Sair" icon="log-out-outline" small variant="ghost" onPress={confirmSignOut} />
        </Row>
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
