import React, { useEffect, useState } from "react";
import { Platform, Pressable, Share, View } from "react-native";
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
import { useConfirm } from "@/components/Confirm";
import { PilotAvatar } from "@/components/PilotAvatar";
import { AppIcon } from "@/components/AppIcon";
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
    note: "Para sempre",
    features: ["1 moto", "Turnos e fechamento automático", "Painel do dia e meta", "Histórico de 30 dias"],
    accent: false,
  },
  {
    name: "Pro",
    price: "Grátis agora",
    note: "Depois R$ 9,90/mês · R$ 79/ano",
    features: [
      "Motos ilimitadas",
      "Peças com alerta e sugestão de compra",
      "Gasolina x álcool e custo por km",
      "Relatórios de 12 meses",
      "Início automático por app",
      "Backup na nuvem",
    ],
    accent: true,
  },
  {
    name: "Turbo",
    price: "Grátis agora",
    note: "Depois R$ 19,90/mês · R$ 169/ano",
    features: [
      "Tudo do Pro",
      "Ganhos por notificação (beta)",
      "Onde rende mais por horário e região",
      "Calculadora “Aceito essa corrida?”",
      "Fechamento mensal para MEI",
      "Suporte prioritário",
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
  const { confirm, notify } = useConfirm();
  const router = useRouter();
  const personal = state.settings.mode === "pessoal";

  const plans = personal
    ? PLANS.map((p) => ({
        ...p,
        features: p.features.filter(
          (f) =>
            f !== "Turnos e fechamento automático" &&
            f !== "Painel do dia e meta" &&
            f !== "Início automático por app" &&
            f !== "Ganhos por notificação (beta)" &&
            f !== "Onde rende mais por horário e região" &&
            f !== "Calculadora “Aceito essa corrida?”" &&
            f !== "Fechamento mensal para MEI"
        ),
      }))
    : PLANS;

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

  const exportCsv = async () => {
    const header = "data;tipo;categoria;valor;observacao";
    const rows = state.tx.map((t) =>
      [
        new Date(t.ts).toLocaleString("pt-BR"),
        t.type === "in" ? (personal ? "entrada" : "ganho") : "gasto",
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
      show("Não consegui abrir o compartilhamento.", "alert-circle");
    }
  };

  const confirmWipe = async () => {
    const ok = await confirm({
      title: "Apagar todos os dados?",
      message: personal
        ? "Isso apaga lançamentos, peças, contas fixas, abastecimentos, documentos e serviços deste aparelho. Não dá para desfazer."
        : "Isso apaga lançamentos, turnos, peças, contas fixas, abastecimentos e viagens deste aparelho. Não dá para desfazer.",
      confirmLabel: "Apagar tudo",
      tone: "danger",
      icon: "warning-outline",
    });
    if (!ok) return;
    await wipe();
    show("Dados apagados.");
  };

  const confirmClear = async (title: string, message: string, run: () => Promise<void>) => {
    const ok = await confirm({
      title,
      message,
      confirmLabel: "Apagar",
      tone: "danger",
    });
    if (!ok) return;
    await run();
    show("Dados apagados.");
  };

  const outCount = state.tx.filter((t) => t.type === "out").length;
  const inCount = state.tx.filter((t) => t.type === "in").length;
  const partsCount = state.parts.filter((p) => p.vehicleId === state.activeVehicle).length;

  const confirmSignOut = async () => {
    const ok = await confirm({
      title: "Sair da conta?",
      message: "Seus dados continuam salvos.",
      confirmLabel: "Sair",
      tone: "danger",
      icon: "log-out-outline",
    });
    if (ok) void signOut();
  };

  const menu = [
    {
      icon: "settings-outline" as const,
      title: "Configurações",
      desc: "Modo entregador ou pessoal, tema, letras grandes, voz e conta",
      route: "/config",
    },
    {
      icon: "receipt-outline" as const,
      title: "Contas fixas",
      desc: "Aluguel, água, luz e vencimentos do mês",
      route: "/contas",
    },
    {
      icon: "water-outline" as const,
      title: "Combustível",
      desc: "Média real de km/l e histórico de abastecimentos",
      route: "/combustivel",
    },
    {
      icon: "document-text-outline" as const,
      title: "Documentos e vencimentos",
      desc: "CRLV, IPVA, licenciamento e seguro. Leia o PDF ou a foto e o app preenche.",
      route: "/documentos",
    },
    {
      icon: "construct-outline" as const,
      title: "Histórico de serviços",
      desc: "Oficina, serviço, km e valor de cada manutenção",
      route: "/servicos",
    },
    {
      icon: "location-outline" as const,
      title: "Perto de mim",
      desc: "Borracharia, oficina, posto e autopeças no mapa",
      route: "/perto",
    },
    {
      icon: "stats-chart-outline" as const,
      title: "Relatório",
      desc: "Sobra da semana e do mês, custo real e comparativo",
      route: "/relatorio",
    },
    {
      icon: "flask-outline" as const,
      title: "E se...?",
      desc: "Simule mais corridas, mais um dia ou outro valor",
      route: "/simulador",
    },
    ...(personal
      ? []
      : [
          {
            icon: "navigate-outline" as const,
            title: "Viagens detectadas",
            desc: "Km que o GPS contou sozinho, para confirmar",
            route: "/viagens",
          },
        ]),
  ];

  return (
    <Screen>
      <PageHeader title="Mais" subtitle="Ajustes, planos e seus dados" />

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
        <PilotAvatar size={42} />
        <View style={{ flex: 1 }}>
          <T size={13} weight="displayBold">
            Piloto no corre
          </T>
          <T size={10.5} color={c.muted} style={{ marginTop: 2, lineHeight: 15 }}>
            {state.settings.mode === "pessoal"
              ? "Fale ou escreva: “Gastei 80 de luz”, “Quanto tenho de contas?”, “Abre o combustível”."
              : "Fale ou escreva: “Ganhei 25 no iFood”, “Quanto gastei essa semana?”, “Peças”."}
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
                {session?.email ?? (personal ? "Minha moto" : "Motoboy")}
              </T>
              <T size={10.5} color={c.muted} style={{ marginTop: 2 }}>
                {configured
                  ? "Conta na nuvem"
                  : personal
                    ? "Modo pessoal · só neste celular"
                    : "Modo local · só neste celular"}
              </T>
            </View>
          </View>
          <Badge
            text={configured ? "Sincronizado" : "Local"}
            color={configured ? c.accent : c.amber}
          />
        </Row>
      </Card>

      <Card style={{ marginTop: 12 }}>
        <Label>Menu do app</Label>
        {menu.map((item, i) => (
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
          <Badge text="GPS" color={c.blue} />
        </Row>
        <Toggle
          label="Perguntar se abasteceu"
          desc="5 min parado a menos de 150 m de um posto → notificação"
          value={fuelOn}
          onChange={(v) => void toggleFuel(v)}
          disabled={fuelBusy}
        />
        <T size={10} color={c.muted} style={{ lineHeight: 15 }}>
          Você toca na notificação e fala o valor, os litros e o km. Funciona com o app fechado, mas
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
                show("Notificação só no celular.", "phone-portrait-outline");
                return;
              }
              await simulateFuelPrompt("Posto Ipiranga");
              show("Notificação enviada.");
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
          <Badge text="De graça" color={c.accent} />
        </Row>
        <T size={11} color={c.muted} style={{ marginTop: 8, lineHeight: 17 }}>
          O app avisa sozinho quando uma peça está perto da troca, quando a parcela da moto está para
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
                show("Notificação só no celular.", "phone-portrait-outline");
                return;
              }
              const ok = await testReminder();
              show(
                ok ? "Lembrete enviado." : "Libere as notificações do app.",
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
                ? "Só neste celular"
                : syncState === "syncing"
                ? "Sincronizando"
                : syncState === "error"
                ? "Sem conexão"
                : "Em dia"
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
            ? "Entre com uma conta para levar seus dados para outro celular."
            : lastSync
            ? `Última sincronização às ${new Date(lastSync).toLocaleTimeString("pt-BR", {
                hour: "2-digit",
                minute: "2-digit",
              })}.`
            : "Seus dados sobem sozinhos assim que você lança algo."}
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
                Enquanto o app está crescendo, todos os recursos são grátis. Quando as assinaturas
                entrarem, quem já usa continua com condição especial.
              </T>
            </View>
            <Badge text="Grátis" color={c.accent} />
          </Row>
        </Card>
        {plans.map((p) => (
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
                  {p.accent ? <Badge text="Recomendado" color={c.accent} /> : null}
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
          Sem cobrança por enquanto. Quando as assinaturas entrarem, avisamos com antecedência — e
          quem começou agora mantém desconto.
        </T>
      </View>

      <Card style={{ marginTop: 18 }}>
        <Label>Seus dados</Label>
        <Row style={{ marginTop: 12, gap: 8 }}>
          <Btn title="Exportar CSV" icon="share-outline" small variant="ghost" onPress={exportCsv} style={{ flex: 1 }} />
          <Btn title="Apagar tudo" icon="trash-outline" small variant="danger" onPress={() => void confirmWipe()} style={{ flex: 1 }} />
        </Row>
        <Divider style={{ marginVertical: 12 }} />
        <Label>Limpar por categoria</Label>
        <T size={10.5} color={c.muted} style={{ marginTop: 6, lineHeight: 16 }}>
          Apaga só o que você escolher. Sempre pede confirmação antes e não dá para desfazer.
        </T>
        <Row style={{ gap: 8, marginTop: 10, flexWrap: "wrap", justifyContent: "flex-start" }}>
          <Btn
            title={`Gastos (${outCount})`}
            icon="arrow-up-outline"
            small
            variant="ghost"
            disabled={outCount === 0}
            onPress={() =>
              void confirmClear(
                "Apagar gastos",
                `Vai apagar ${outCount} lançamento${outCount === 1 ? "" : "s"} de gasto.`,
                () => clearTx("out")
              )
            }
          />
          <Btn
            title={personal ? `Entradas (${inCount})` : `Ganhos (${inCount})`}
            icon="arrow-down-outline"
            small
            variant="ghost"
            disabled={inCount === 0}
            onPress={() =>
              void confirmClear(
                personal ? "Apagar entradas" : "Apagar ganhos",
                `Vai apagar ${inCount} lançamento${inCount === 1 ? "" : "s"} de ${
                  personal ? "entrada" : "ganho"
                }.`,
                () => clearTx("in")
              )
            }
          />
          {personal ? null : (
            <Btn
              title={`Turnos (${state.shifts.length})`}
              icon="time-outline"
              small
              variant="ghost"
              disabled={state.shifts.length === 0 && !state.activeShift}
              onPress={() =>
                void confirmClear(
                  "Apagar turnos",
                  "Vai apagar o histórico de turnos e encerrar o turno em andamento, se tiver.",
                  clearShifts
                )
              }
            />
          )}
          <Btn
            title={`Peças (${partsCount})`}
            icon="construct-outline"
            small
            variant="ghost"
            disabled={partsCount === 0}
            onPress={() =>
              void confirmClear(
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
              {state.tx.length} lançamento{state.tx.length === 1 ? "" : "s"}
              {personal
                ? ""
                : ` · ${state.shifts.length} turno${state.shifts.length === 1 ? "" : "s"}`}
            </T>
            <T size={10} color={c.muted} style={{ marginTop: 2 }}>
              {money(state.tx.reduce((a, t) => a + (t.type === "in" ? t.amount : -t.amount), 0))} no
              total
            </T>
          </View>
          <Btn title="Sair" icon="log-out-outline" small variant="ghost" onPress={() => void confirmSignOut()} />
        </Row>
      </Card>

      <View style={{ alignItems: "center", marginTop: 22, gap: 8 }}>
        <AppIcon size={44} radius={14} />
        <T size={11} weight="displayBold" color={c.muted}>
          No Corre! v0.6.0
        </T>
        <T size={9.5} color={c.muted2}>
          Feito para quem roda — e para quem só cuida da moto
        </T>
      </View>
    </Screen>
  );
}
