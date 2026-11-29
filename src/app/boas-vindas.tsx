import React, { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import {
  Badge,
  Btn,
  Card,
  Chip,
  Field,
  Label,
  Row,
  Screen,
  T,
  Toggle,
} from "@/components/ui";
import { useStore } from "@/lib/store";
import { useTheme } from "@/lib/theme";
import { PermissionsCard } from "@/components/PermissionsCard";
import { AppIcon } from "@/components/AppIcon";
import { useToast } from "@/components/Toast";
import { isTripWatchEnabled, startTripWatch, stopTripWatch } from "@/lib/tripWatch";
import { MOTO_MODELS } from "@/lib/parts";
import { parseAmount } from "@/lib/format";
import type { ProfileMode } from "@/lib/types";
import { WAKE_PHRASES } from "@/lib/types";

type TourItem = {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  desc: string;
};

const TOUR: Record<ProfileMode, TourItem[]> = {
  entregador: [
    {
      icon: "home-outline",
      title: "Painel",
      desc: "Quanto sobrou hoje, meta, horas e km. É a primeira coisa que você vê.",
    },
    {
      icon: "time-outline",
      title: "Turnos",
      desc: "Começa e termina o turno para calcular horas, km e ganho por hora.",
    },
    {
      icon: "wallet-outline",
      title: "Grana",
      desc: "Lança ganhos por app e gastos. Tudo separado por dia e por categoria.",
    },
    {
      icon: "construct-outline",
      title: "Moto",
      desc: "Óleo, peças, parcela e combustível. O app avisa antes de vencer.",
    },
    {
      icon: "document-text-outline",
      title: "Documentos",
      desc: "CRLV, IPVA e seguro. Envie o PDF ou a foto e o app preenche RENAVAM, placa e chassi.",
    },
    {
      icon: "water-outline",
      title: "Combustível",
      desc: "Com litros e odômetro, o app calcula sua média real de km por litro.",
    },
    {
      icon: "mic-outline",
      title: "Piloto e voz",
      desc: "Fala “Ganhei 30 no iFood” ou “Quanto sobrou hoje?” sem abrir menu.",
    },
  ],
  pessoal: [
    {
      icon: "home-outline",
      title: "Meu mês",
      desc: "Quanto a moto custou no mês: combustível, contas, parcela e manutenção.",
    },
    {
      icon: "receipt-outline",
      title: "Contas fixas",
      desc: "Aluguel, água, luz e internet com aviso no dia do vencimento.",
    },
    {
      icon: "water-outline",
      title: "Combustível",
      desc: "Lança cada abastecimento e vê a média real e o custo por km.",
    },
    {
      icon: "construct-outline",
      title: "Moto",
      desc: "Peças, óleo e financiamento. O app avisa quando está perto da troca.",
    },
    {
      icon: "document-text-outline",
      title: "Documentos",
      desc: "CRLV, IPVA e seguro. Envie o PDF ou a foto e o app preenche RENAVAM, placa e chassi.",
    },
    {
      icon: "location-outline",
      title: "Perto de mim",
      desc: "Borracharia, oficina, posto e autopeças direto no mapa.",
    },
    {
      icon: "settings-outline",
      title: "Configurações",
      desc: "Muda tema, letras grandes, modo de uso e sai da conta quando quiser.",
    },
  ],
};

export default function BoasVindas() {
  const router = useRouter();
  const params = useLocalSearchParams<{ replay?: string }>();
  const replay = params.replay === "1";
  const { c, large, setLarge } = useTheme();
  const { vehicle, updateVehicle, updateSettings, state } = useStore();
  const { show } = useToast();

  const [step, setStep] = useState(replay ? 2 : 0);
  const [mode, setMode] = useState<ProfileMode>(state.settings.mode ?? "entregador");
  const [tripOn, setTripOn] = useState(state.settings.tripTracking);
  const [tripBusy, setTripBusy] = useState(false);
  const [alias, setAlias] = useState(vehicle.alias === "Minha moto" ? "" : vehicle.alias);
  const [model, setModel] = useState(vehicle.model ?? "");
  const [year, setYear] = useState(String(vehicle.year || new Date().getFullYear()));
  const [km, setKm] = useState(vehicle.km ? String(vehicle.km) : "");

  useEffect(() => {
    void isTripWatchEnabled().then(setTripOn);
  }, []);

  const toggleTrip = async (v: boolean) => {
    setTripBusy(true);
    if (v) {
      const r = await startTripWatch();
      setTripBusy(false);
      if (!r.ok) {
        show(r.error ?? "Não deu para ligar o km automático.");
        return;
      }
      setTripOn(true);
      updateSettings({ tripTracking: true });
      show("Km automático ligado.");
    } else {
      await stopTripWatch();
      setTripBusy(false);
      setTripOn(false);
      updateSettings({ tripTracking: false });
      show("Km automático desligado.");
    }
  };

  const finish = (skipBike = false) => {
    if (!skipBike && !replay) {
      updateVehicle({
        alias: alias.trim() || "Minha moto",
        model: model.trim(),
        year: Math.round(parseAmount(year)) || new Date().getFullYear(),
        km: Math.max(0, Math.round(parseAmount(km) || 0)),
      });
    }
    updateSettings({
      mode,
      onboarded: true,
      dailyGoal: mode === "entregador" ? state.settings.dailyGoal || 200 : 0,
    });
    if (replay && router.canGoBack()) router.back();
    else router.replace("/");
  };

  const saveBike = () => {
    updateVehicle({
      alias: alias.trim() || "Minha moto",
      model: model.trim(),
      year: Math.round(parseAmount(year)) || new Date().getFullYear(),
      km: Math.max(0, Math.round(parseAmount(km) || 0)),
    });
    setStep(2);
  };

  const dots = replay ? [2, 3, 4, 5] : [0, 1, 2, 3, 4, 5];
  const wakeLabel =
    WAKE_PHRASES.find((p) => p.id === state.settings.wakePhrase)?.label ?? "Fala aí, chefe";

  return (
    <Screen>
      <Row style={{ marginBottom: 16 }}>
        <Row style={{ gap: 6, justifyContent: "flex-start" }}>
          {dots.map((d) => (
            <View
              key={d}
              style={{
                width: d === step ? 22 : 7,
                height: 7,
                borderRadius: 99,
                backgroundColor: d <= step ? c.accent : c.track,
              }}
            />
          ))}
        </Row>
        {!replay ? (
          <Pressable onPress={() => finish(true)} hitSlop={8}>
            <T size={11} weight="semi" color={c.muted}>
              Pular
            </T>
          </Pressable>
        ) : (
          <Pressable onPress={() => router.back()} hitSlop={8}>
            <T size={11} weight="semi" color={c.muted}>
              Fechar
            </T>
          </Pressable>
        )}
      </Row>

      {step === 0 ? (
        <View style={{ gap: 14 }}>
          <AppIcon size={62} />
          <T size={30} weight="displayHeavy" style={{ letterSpacing: -1 }}>
            Bem-vindo ao{"\n"}No Corre!
          </T>
          <T size={13} color={c.muted} style={{ lineHeight: 20 }}>
            Antes de começar, me conta uma coisa: você roda de entrega ou só quer cuidar da sua moto?
          </T>
          <View style={{ gap: 10, marginTop: 4 }}>
            {(
              [
                {
                  id: "entregador" as ProfileMode,
                  icon: "speedometer-outline" as const,
                  title: "Sou entregador",
                  desc: "Quero controlar corridas, turnos e ganhos.",
                },
                {
                  id: "pessoal" as ProfileMode,
                  icon: "home-outline" as const,
                  title: "Só cuido da minha moto",
                  desc: "Quero controlar gastos, contas e manutenção.",
                },
              ]
            ).map((m) => {
              const on = mode === m.id;
              return (
                <Pressable
                  key={m.id}
                  onPress={() => setMode(m.id)}
                  style={({ pressed }) => ({
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 12,
                    padding: 14,
                    borderRadius: 18,
                    borderWidth: 1,
                    borderColor: on ? c.accent + "88" : c.line,
                    backgroundColor: on ? c.accent + "12" : c.panel,
                    opacity: pressed ? 0.8 : 1,
                  })}
                >
                  <View
                    style={{
                      width: 44,
                      height: 44,
                      borderRadius: 14,
                      backgroundColor: on ? c.accent + "22" : c.track,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Ionicons name={m.icon} size={21} color={on ? c.accent : c.muted} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <T size={14} weight="semi" color={on ? c.accent : c.text}>
                      {m.title}
                    </T>
                    <T size={10.5} color={c.muted} style={{ marginTop: 2 }}>
                      {m.desc}
                    </T>
                  </View>
                  {on ? <Ionicons name="checkmark-circle" size={20} color={c.accent} /> : null}
                </Pressable>
              );
            })}
          </View>
          <Btn title="Continuar" icon="arrow-forward" onPress={() => setStep(1)} />
          <T size={10} color={c.muted2} style={{ textAlign: "center" }}>
            Dá para mudar depois em Configurações.
          </T>
        </View>
      ) : null}

      {step === 1 ? (
        <View style={{ gap: 14 }}>
          <T size={26} weight="displayHeavy" style={{ letterSpacing: -0.8 }}>
            Agora, sua moto
          </T>
          <T size={12.5} color={c.muted} style={{ lineHeight: 19 }}>
            Começa em branco de propósito: nada de moto pronta. Preenche do seu jeito — se não
            souber algum dado, pode deixar em branco e ajustar depois.
          </T>
          <Field
            label="Apelido"
            value={alias}
            onChangeText={setAlias}
            placeholder="Ex.: minha moto, trampo..."
          />
          <View>
            <Label>Modelo</Label>
            <Row style={{ gap: 7, marginTop: 8, flexWrap: "wrap", justifyContent: "flex-start" }}>
              {MOTO_MODELS.slice(0, 6).map((m) => (
                <Chip
                  key={m.model}
                  label={m.model.replace(/^(Honda|Yamaha)\s+/, "")}
                  active={model === m.model}
                  onPress={() => setModel(m.model)}
                  small
                />
              ))}
            </Row>
            <Field
              value={model}
              onChangeText={setModel}
              placeholder="Ou digite o modelo"
              style={{ marginTop: 8 }}
            />
          </View>
          <Row style={{ gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Field label="Ano" value={year} onChangeText={setYear} keyboardType="number-pad" />
            </View>
            <View style={{ flex: 1 }}>
              <Field
                label="Odômetro (km)"
                value={km}
                onChangeText={setKm}
                keyboardType="number-pad"
                placeholder="0"
              />
            </View>
          </Row>
          <Btn title="Salvar e ver o tutorial" icon="arrow-forward" onPress={saveBike} />
          <Pressable onPress={() => setStep(2)} hitSlop={8} style={{ alignItems: "center" }}>
            <T size={11} color={c.muted2}>
              Deixa para depois
            </T>
          </Pressable>
        </View>
      ) : null}

      {step === 2 ? (
        <View style={{ gap: 12 }}>
          <T size={26} weight="displayHeavy" style={{ letterSpacing: -0.8 }}>
            Como o app funciona
          </T>
          <T size={12} color={c.muted} style={{ lineHeight: 18 }}>
            {mode === "entregador"
              ? "O app é dividido em 5 abas. Cada uma resolve uma parte do seu dia."
              : "O app é dividido em 5 abas, pensadas para cuidar da moto sem complicação."}
          </T>
          {TOUR[mode].map((t) => (
            <Card key={t.title}>
              <Row style={{ justifyContent: "flex-start", gap: 12 }}>
                <View
                  style={{
                    width: 38,
                    height: 38,
                    borderRadius: 12,
                    backgroundColor: c.accent + "16",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Ionicons name={t.icon} size={19} color={c.accent} />
                </View>
                <View style={{ flex: 1 }}>
                  <T size={13} weight="semi">
                    {t.title}
                  </T>
                  <T size={10.5} color={c.muted} style={{ marginTop: 2, lineHeight: 15 }}>
                    {t.desc}
                  </T>
                </View>
              </Row>
            </Card>
          ))}
          <Btn title="Continuar" icon="arrow-forward" onPress={() => setStep(3)} />
        </View>
      ) : null}

      {step === 3 ? (
        <View style={{ gap: 14 }}>
          <T size={26} weight="displayHeavy" style={{ letterSpacing: -0.8 }}>
            Libere as permissões
          </T>
          <T size={12.5} color={c.muted} style={{ lineHeight: 19 }}>
            É rápido: toque em permitir em cada item. São necessárias para o app funcionar por
            completo e cada uma é usada apenas para o que está explicado aqui.
          </T>
          <PermissionsCard showUsage={mode === "entregador"} />
          <Btn title="Continuar" icon="arrow-forward" onPress={() => setStep(4)} />
        </View>
      ) : null}

      {step === 4 ? (
        <View style={{ gap: 14 }}>
          <T size={26} weight="displayHeavy" style={{ letterSpacing: -0.8 }}>
            Escolha seus atalhos
          </T>
          <T size={12.5} color={c.muted} style={{ lineHeight: 19 }}>
            Tudo aqui é opcional. Ligue só o que for útil para você. O selo Recomendado mostra o que
            mais ajuda no dia a dia — dá para mudar depois em Configurações.
          </T>

          <Card>
            <Toggle
              label="Fala aí, chefe"
              desc="Chame o app pelo nome e fale o comando sem tocar no microfone. Usa mais bateria."
              value={state.settings.wakeWord}
              onChange={(v) => updateSettings({ wakeWord: v })}
              badge="Recomendado"
            />
            {state.settings.wakeWord ? (
              <>
                <Label style={{ marginTop: 2 }}>Como quer chamar</Label>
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
                  O celular vai pedir acesso ao microfone quando a escuta começar.
                </T>
              </>
            ) : null}
          </Card>

          <Card>
            <Toggle
              label="Km automático"
              desc="Conta os km das viagens de moto pelo GPS, sem abrir Waze ou Maps."
              value={tripOn}
              onChange={(v) => void toggleTrip(v)}
              disabled={tripBusy}
              badge="Recomendado"
            />
            {mode === "entregador" ? (
              <>
                <Toggle
                  label="Iniciar turno ao abrir app de entrega"
                  desc="Quando você volta ao No Corre depois do iFood, o turno começa sozinho."
                  value={state.settings.autoApp}
                  onChange={(v) => updateSettings({ autoApp: v })}
                  badge="Opcional"
                  badgeColor={c.muted}
                />
                {state.settings.autoApp ? (
                  <T
                    size={10}
                    color={c.muted2}
                    style={{ marginTop: -2, marginBottom: 4, lineHeight: 15 }}
                  >
                    Precisa do Acesso ao uso liberado no passo de permissões.
                  </T>
                ) : null}
                <Toggle
                  label="Fechar turno sozinho"
                  desc={`No horário que você escolher (${state.settings.closeHour}), com resumo do dia.`}
                  value={state.settings.autoClose}
                  onChange={(v) => updateSettings({ autoClose: v })}
                  badge="Opcional"
                  badgeColor={c.muted}
                />
              </>
            ) : null}
          </Card>

          <Card>
            <Toggle
              label="Letras grandes"
              desc="Deixa os textos maiores para ler com facilidade."
              value={large}
              onChange={(v) => {
                setLarge(v);
                updateSettings({ largeText: v });
              }}
              badge="Opcional"
              badgeColor={c.muted}
            />
            <Toggle
              label="Atalho rápido no painel"
              desc="Ganhei, gastei e turno em um toque, sem procurar menu."
              value={state.settings.quickActions !== false}
              onChange={(v) => updateSettings({ quickActions: v })}
              badge="Recomendado"
            />
            <Toggle
              label="Dicas do Piloto"
              desc="Recados curtos sobre meta, óleo, documentos e reserva."
              value={state.settings.pilotTips !== false}
              onChange={(v) => updateSettings({ pilotTips: v })}
              badge="Recomendado"
            />
            <Toggle
              label="Modo segurança"
              desc="Esconde os valores do painel e do relatório. O olho mostra por 15 segundos."
              value={state.settings.safeMode === true}
              onChange={(v) => updateSettings({ safeMode: v })}
              badge="Opcional"
              badgeColor={c.muted}
            />
          </Card>

          <Btn title="Continuar" icon="arrow-forward" onPress={() => setStep(5)} />
          <Pressable onPress={() => setStep(3)} hitSlop={8} style={{ alignItems: "center" }}>
            <T size={11} color={c.muted2}>
              Voltar
            </T>
          </Pressable>
        </View>
      ) : null}

      {step === 5 ? (
        <View style={{ gap: 14 }}>
          <T size={26} weight="displayHeavy" style={{ letterSpacing: -0.8 }}>
            Um atalho esperto
          </T>
          <T size={12.5} color={c.muted} style={{ lineHeight: 19 }}>
            Com a escuta ligada, chame o app pelo nome. Sem apertar microfone: fale o comando e,
            depois de 2 segundos de silêncio, ele executa.
          </T>
          <Card tone="accent">
            <Row style={{ justifyContent: "flex-start", gap: 12 }}>
              <View
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 14,
                  backgroundColor: c.accent + "22",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Ionicons name="mic" size={22} color={c.accent} />
              </View>
              <View style={{ flex: 1 }}>
                <T size={14} weight="semi">
                  “{wakeLabel}”
                </T>
                <T size={10.5} color={c.muted} style={{ marginTop: 2, lineHeight: 15 }}>
                  exemplo: “{wakeLabel},{" "}
                  {mode === "entregador" ? "ganhei 25 no iFood" : "gastei 80 de luz"}”
                </T>
              </View>
            </Row>
            <Row style={{ marginTop: 10, justifyContent: "flex-start", gap: 8 }}>
              <Ionicons
                name={state.settings.wakeWord ? "checkmark-circle" : "ellipse-outline"}
                size={15}
                color={state.settings.wakeWord ? c.accent : c.muted2}
              />
              <T size={10.5} color={c.muted} style={{ flex: 1, lineHeight: 15 }}>
                {state.settings.wakeWord
                  ? "Escuta ligada. Pode chamar quando quiser."
                  : "Escuta desligada. Você pode ligar no passo anterior ou em Configurações."}
              </T>
            </Row>
          </Card>
          <Card>
            <Label>Dica</Label>
            <T size={11.5} color={c.muted} style={{ marginTop: 6, lineHeight: 17 }}>
              O microfone do topo do painel também funciona: toca, fala e toca de novo para enviar.
              Dá para escrever no Piloto se preferir.
            </T>
          </Card>
          <Btn title="Começar a usar" icon="checkmark" onPress={() => finish(true)} />
          <Pressable onPress={() => setStep(4)} hitSlop={8} style={{ alignItems: "center" }}>
            <T size={11} color={c.muted2}>
              Voltar
            </T>
          </Pressable>
        </View>
      ) : null}

      <View style={{ alignItems: "center", marginTop: 24 }}>
        <Badge text="Passo a passo" color={c.muted} />
      </View>
    </Screen>
  );
}
