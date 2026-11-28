import React, { useState } from "react";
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
import { MOTO_MODELS } from "@/lib/parts";
import { parseAmount } from "@/lib/format";
import type { ProfileMode } from "@/lib/types";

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
      desc: "quanto sobrou hoje, meta, horas e km. é a primeira coisa que você vê.",
    },
    {
      icon: "time-outline",
      title: "Turnos",
      desc: "começa e termina o turno pra calcular horas, km e ganho por hora.",
    },
    {
      icon: "wallet-outline",
      title: "Grana",
      desc: "lança ganhos por app e gastos. tudo separado por dia e por categoria.",
    },
    {
      icon: "construct-outline",
      title: "Moto",
      desc: "óleo, peças, parcela e combustível. o app avisa antes de vencer.",
    },
    {
      icon: "water-outline",
      title: "Combustível",
      desc: "com litros e odômetro, o app calcula sua média real de km por litro.",
    },
    {
      icon: "mic-outline",
      title: "Piloto e voz",
      desc: "fala “ganhei 30 no ifood” ou “quanto sobrou hoje?” sem abrir menu.",
    },
  ],
  pessoal: [
    {
      icon: "home-outline",
      title: "Meu mês",
      desc: "quanto a moto custou no mês: combustível, contas, parcela e manutenção.",
    },
    {
      icon: "receipt-outline",
      title: "Contas fixas",
      desc: "aluguel, água, luz e internet com aviso no dia do vencimento.",
    },
    {
      icon: "water-outline",
      title: "Combustível",
      desc: "lança cada abastecimento e vê a média real e o custo por km.",
    },
    {
      icon: "construct-outline",
      title: "Moto",
      desc: "peças, óleo e financiamento. o app avisa quando tá perto da troca.",
    },
    {
      icon: "location-outline",
      title: "Perto de mim",
      desc: "borracharia, oficina, posto e autopeças direto no mapa.",
    },
    {
      icon: "settings-outline",
      title: "Configurações",
      desc: "muda tema, letras grandes, modo de uso e sai da conta quando quiser.",
    },
  ],
};

export default function BoasVindas() {
  const router = useRouter();
  const params = useLocalSearchParams<{ replay?: string }>();
  const replay = params.replay === "1";
  const { c } = useTheme();
  const { vehicle, updateVehicle, updateSettings, state } = useStore();

  const [step, setStep] = useState(replay ? 2 : 0);
  const [mode, setMode] = useState<ProfileMode>(state.settings.mode ?? "entregador");
  const [alias, setAlias] = useState(vehicle.alias === "Minha moto" ? "" : vehicle.alias);
  const [model, setModel] = useState(vehicle.model ?? "");
  const [year, setYear] = useState(String(vehicle.year || new Date().getFullYear()));
  const [km, setKm] = useState(vehicle.km ? String(vehicle.km) : "");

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

  const dots = replay ? [2, 3] : [0, 1, 2, 3];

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
              pular
            </T>
          </Pressable>
        ) : (
          <Pressable onPress={() => router.back()} hitSlop={8}>
            <T size={11} weight="semi" color={c.muted}>
              fechar
            </T>
          </Pressable>
        )}
      </Row>

      {step === 0 ? (
        <View style={{ gap: 14 }}>
          <View
            style={{
              width: 62,
              height: 62,
              borderRadius: 20,
              backgroundColor: c.accent + "18",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Ionicons name="bicycle" size={32} color={c.accent} />
          </View>
          <T size={30} weight="displayHeavy" style={{ letterSpacing: -1 }}>
            bem-vindo ao{"\n"}No Corre!
          </T>
          <T size={13} color={c.muted} style={{ lineHeight: 20 }}>
            antes de começar, me conta uma coisa: você roda de entrega ou só quer cuidar da sua moto?
          </T>
          <View style={{ gap: 10, marginTop: 4 }}>
            {(
              [
                {
                  id: "entregador" as ProfileMode,
                  icon: "bicycle" as const,
                  title: "Sou entregador",
                  desc: "quero controlar corridas, turnos e ganhos.",
                },
                {
                  id: "pessoal" as ProfileMode,
                  icon: "home-outline" as const,
                  title: "Só cuido da minha moto",
                  desc: "quero controlar gastos, contas e manutenção.",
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
            dá pra mudar depois em Configurações.
          </T>
        </View>
      ) : null}

      {step === 1 ? (
        <View style={{ gap: 14 }}>
          <T size={26} weight="displayHeavy" style={{ letterSpacing: -0.8 }}>
            agora, sua moto
          </T>
          <T size={12.5} color={c.muted} style={{ lineHeight: 19 }}>
            começa em branco de propósito: nada de moto pronta. preenche do seu jeito — se não
            souber algum dado, pode deixar em branco e ajustar depois.
          </T>
          <Field
            label="Apelido"
            value={alias}
            onChangeText={setAlias}
            placeholder="ex: minha moto, trampo..."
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
              placeholder="ou digite o modelo"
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
              deixa pra depois
            </T>
          </Pressable>
        </View>
      ) : null}

      {step === 2 ? (
        <View style={{ gap: 12 }}>
          <T size={26} weight="displayHeavy" style={{ letterSpacing: -0.8 }}>
            como o app funciona
          </T>
          <T size={12} color={c.muted} style={{ lineHeight: 18 }}>
            {mode === "entregador"
              ? "o app é dividido em 5 abas. cada uma resolve uma parte do seu dia."
              : "o app é dividido em 5 abas, pensadas pra cuidar da moto sem complicação."}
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
            um atalho esperto
          </T>
          <T size={12.5} color={c.muted} style={{ lineHeight: 19 }}>
            ligue a escuta e chame o app pelo nome. sem apertar microfone: fala o comando e, depois
            de 5 segundos de silêncio, ele executa.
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
                  “Fala aí, chefe”
                </T>
                <T size={10.5} color={c.muted} style={{ marginTop: 2, lineHeight: 15 }}>
                  exemplo: “fala aí, chefe, ganhei 25 no ifood”
                </T>
              </View>
            </Row>
            <Toggle
              label="Ativar escuta"
              desc="usa o microfone e gasta mais bateria"
              value={state.settings.wakeWord}
              onChange={(v) => updateSettings({ wakeWord: v })}
            />
          </Card>
          <Card>
            <Label>Dica</Label>
            <T size={11.5} color={c.muted} style={{ marginTop: 6, lineHeight: 17 }}>
              o microfone do topo do painel também funciona: toca, fala e toca de novo pra enviar.
              dá pra escrever no Piloto se preferir.
            </T>
          </Card>
          <Btn title="Começar a usar" icon="checkmark" onPress={() => finish(true)} />
          <Pressable onPress={() => setStep(2)} hitSlop={8} style={{ alignItems: "center" }}>
            <T size={11} color={c.muted2}>
              voltar
            </T>
          </Pressable>
        </View>
      ) : null}

      <View style={{ alignItems: "center", marginTop: 24 }}>
        <Badge text="passo a passo" color={c.muted} />
      </View>
    </Screen>
  );
}
