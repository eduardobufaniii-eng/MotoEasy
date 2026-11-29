import React, { useEffect, useState } from "react";
import { Platform, Pressable, Share, View } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import * as DocumentPicker from "expo-document-picker";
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
  Sheet,
  T,
  Toggle,
} from "@/components/ui";
import { useStore } from "@/lib/store";
import { useAuth } from "@/lib/auth";
import { ACCENTS, useTheme, type AccentId } from "@/lib/theme";
import { WAKE_PHRASES, type ProfileMode } from "@/lib/types";
import { useToast } from "@/components/Toast";
import { useConfirm } from "@/components/Confirm";
import { PermissionsCard } from "@/components/PermissionsCard";
import { AppIcon } from "@/components/AppIcon";
import { testReminder } from "@/lib/reminders";
import { isTripWatchEnabled, startTripWatch, stopTripWatch } from "@/lib/tripWatch";
import { backupFileName, backupSummary } from "@/lib/backup";
import { runSelfTests, type TestResult } from "@/lib/selfTest";
import { clearErrors, readErrors, type ErrorEntry } from "@/lib/errors";
import { readLocalSnapshot } from "@/lib/db";

const MODES: { id: ProfileMode; title: string; desc: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  {
    id: "entregador",
    title: "Sou entregador",
    desc: "Vivo de corrida: turnos, ganhos por app, meta do dia e custo por km.",
    icon: "speedometer-outline",
  },
  {
    id: "pessoal",
    title: "Só cuido da minha moto",
    desc: "Sem corridas: combustível, contas do mês, parcela e manutenção.",
    icon: "home-outline",
  },
];

type Panel = "mode" | "look" | "voice" | "prefs" | "perm" | "backup" | "tests" | "errors" | "help" | null;

function MenuRow({
  icon,
  title,
  desc,
  value,
  badge,
  badgeColor,
  onPress,
  first,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  desc?: string;
  value?: string;
  badge?: string;
  badgeColor?: string;
  onPress: () => void;
  first?: boolean;
}) {
  const { c } = useTheme();
  return (
    <>
      {first ? null : <Divider style={{ marginVertical: 2 }} />}
      <Pressable
        onPress={onPress}
        style={({ pressed }) => ({
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
          paddingVertical: 11,
          opacity: pressed ? 0.7 : 1,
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
          <Ionicons name={icon} size={18} color={c.accent} />
        </View>
        <View style={{ flex: 1 }}>
          <T size={12.5} weight="semi">
            {title}
          </T>
          {desc ? (
            <T size={10} color={c.muted} style={{ marginTop: 2, lineHeight: 14 }}>
              {desc}
            </T>
          ) : null}
        </View>
        {badge ? <Badge text={badge} color={badgeColor ?? c.muted} /> : null}
        {value ? (
          <T size={10.5} color={c.muted} numberOfLines={1} style={{ maxWidth: 96 }}>
            {value}
          </T>
        ) : null}
        <Ionicons name="chevron-forward" size={16} color={c.muted2} />
      </Pressable>
    </>
  );
}

export default function Config() {
  const router = useRouter();
  const { c, mode: themeMode, setMode: setThemeMode, accent, setAccent, large, setLarge } =
    useTheme();
  const {
    state,
    updateSettings,
    syncState,
    lastSync,
    syncWarning,
    syncNow,
    importLocal,
    setMode,
    exportBackup,
    importBackup,
  } = useStore();
  const { session, signOut, configured } = useAuth();
  const { show } = useToast();
  const { confirm, notify } = useConfirm();

  const mode = state.settings.mode ?? "entregador";
  const [panel, setPanel] = useState<Panel>(null);
  const [tripOn, setTripOn] = useState(false);
  const [tripBusy, setTripBusy] = useState(false);
  const [tests, setTests] = useState<TestResult[] | null>(null);
  const [errors, setErrors] = useState<ErrorEntry[]>([]);
  const [localReady, setLocalReady] = useState(false);
  const [localBusy, setLocalBusy] = useState(false);

  useEffect(() => {
    void isTripWatchEnabled().then(setTripOn);
    void readErrors().then(setErrors);
  }, []);

  useEffect(() => {
    if (syncState === "off" || !configured) return;
    let alive = true;
    void readLocalSnapshot().then((s) => {
      if (alive) setLocalReady(!!s);
    });
    return () => {
      alive = false;
    };
  }, [syncState, configured]);

  const summary = backupSummary(state);
  const failed = tests?.filter((t) => !t.pass).length ?? 0;
  const close = () => setPanel(null);

  const exportData = async () => {
    const json = exportBackup();
    if (!json) {
      show("Ainda não consegui abrir seus dados.", "alert-circle");
      return;
    }
    try {
      if (Platform.OS === "web") {
        const blob = new Blob([json], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = backupFileName();
        a.click();
        URL.revokeObjectURL(url);
      } else {
        await Share.share({ title: backupFileName(), message: json });
      }
      show("Backup pronto para salvar ou enviar.");
    } catch {
      show("Não consegui abrir o compartilhamento.", "alert-circle");
    }
  };

  const restoreData = async () => {
    let picked: DocumentPicker.DocumentPickerResult;
    try {
      picked = await DocumentPicker.getDocumentAsync({
        type: ["application/json", "text/plain"],
        copyToCacheDirectory: true,
        base64: true,
      });
    } catch {
      show("Não consegui abrir o seletor de arquivos.", "alert-circle");
      return;
    }
    if (picked.canceled || !picked.assets?.length) return;
    const asset = picked.assets[0];

    const ok = await confirm({
      title: "Restaurar backup?",
      message:
        "Os dados atuais serão substituídos pelos do arquivo. Se estiver na nuvem, ela também é atualizada.",
      confirmLabel: "Restaurar",
      tone: "danger",
      icon: "cloud-download-outline",
    });
    if (!ok) return;

    try {
      let text = "";
      if (Platform.OS === "web") {
        if (asset.base64) {
          const bytes = Uint8Array.from(atob(asset.base64), (ch) => ch.charCodeAt(0));
          text = new TextDecoder().decode(bytes);
        } else {
          text = await (await fetch(asset.uri)).text();
        }
      } else {
        const { File } = await import("expo-file-system");
        text = await new File(asset.uri).text();
      }
      const res = await importBackup(text);
      if (!res.ok) {
        void notify({
          title: "Backup não restaurado",
          message: res.error ?? "O arquivo parece incompleto.",
          tone: "warning",
          icon: "alert-circle-outline",
        });
        return;
      }
      show("Backup restaurado.");
      void readErrors().then(setErrors);
    } catch {
      show("Não consegui ler esse arquivo.", "alert-circle");
    }
  };

  const toggleTrip = async (v: boolean) => {
    if (Platform.OS === "web") {
      show("O GPS automático roda só no celular.", "phone-portrait-outline");
      return;
    }
    setTripBusy(true);
    if (v) {
      const r = await startTripWatch();
      setTripBusy(false);
      if (!r.ok) {
        void notify({
          title: "Não deu para ligar",
          message: r.error ?? "Tente de novo.",
          tone: "warning",
          icon: "location-outline",
        });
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

  const changeMode = async (next: ProfileMode) => {
    if (next === mode) return;
    const label = next === "entregador" ? "entregador" : "só cuido da moto";
    const ok = await confirm({
      title: "Mudar o jeito do app?",
      message: `Agora o app fica no modo ${label}. Dá para voltar quando quiser.`,
      confirmLabel: "Mudar",
      icon: "swap-horizontal-outline",
    });
    if (!ok) return;
    setMode(next);
    updateSettings({
      mode: next,
      dailyGoal: next === "entregador" ? state.settings.dailyGoal || 200 : 0,
    });
    show(`Modo ${label}.`);
    close();
  };

  const confirmSignOut = async () => {
    const local = syncState === "off";
    const ok = await confirm({
      title: local ? "Sair do modo local?" : "Sair da conta?",
      message: local
        ? "Seus dados continuam salvos neste aparelho. Depois você pode criar uma conta e trazê-los."
        : "Seus dados continuam salvos neste aparelho e na nuvem.",
      confirmLabel: "Sair",
      tone: "danger",
      icon: "log-out-outline",
    });
    if (ok) void signOut();
  };

  const bringLocal = async () => {
    const ok = await confirm({
      title: "Trazer dados do modo local?",
      message:
        "Os lançamentos que estavam neste celular antes da conta vão para a sua conta na nuvem.",
      confirmLabel: "Trazer",
      icon: "cloud-upload-outline",
    });
    if (!ok) return;
    setLocalBusy(true);
    const res = await importLocal();
    setLocalBusy(false);
    if (!res.ok) {
      show(res.error ?? "Não consegui importar.", "alert-circle");
      return;
    }
    setLocalReady(false);
    show("Dados trazidos para a conta.");
  };

  const syncWarningText = syncWarning
    ? /user_data|schema cache|PGRST205/i.test(syncWarning)
      ? "Falta ativar a sincronização completa no Supabase. Rode o script cloud-sync.sql no SQL Editor."
      : `Alguns dados não subiram: ${syncWarning}`
    : null;

  const syncLabel =
    syncState === "off"
      ? "Só neste celular"
      : syncState === "error"
        ? "Sem conexão agora"
        : lastSync
          ? `Salvo às ${new Date(lastSync).toLocaleTimeString("pt-BR", {
              hour: "2-digit",
              minute: "2-digit",
            })}`
          : "Sincroniza sozinho";

  const prefsOn =
    (state.settings.safeMode === true ? 1 : 0) +
    (state.settings.quickActions !== false ? 1 : 0) +
    (state.settings.pilotTips !== false ? 1 : 0);

  const voiceLabel = state.settings.wakeWord
    ? "Fala aí ligado"
    : tripOn
      ? "Km automático"
      : "Desligado";

  return (
    <Screen>
      <PageHeader title="Configurações" subtitle="O app do seu jeito" />

      <Card tone="accent">
        <Row>
          <Row style={{ gap: 11, flex: 1, justifyContent: "flex-start" }}>
            <View
              style={{
                width: 42,
                height: 42,
                borderRadius: 21,
                backgroundColor: c.accent + "18",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Ionicons name="person" size={19} color={c.accent} />
            </View>
            <View style={{ flex: 1 }}>
              <T size={13} weight="semi" numberOfLines={1}>
                {session?.email ?? "Modo local"}
              </T>
              <T size={10.5} color={c.muted} style={{ marginTop: 2 }}>
                {configured ? syncLabel : "Sem conta na nuvem"}
              </T>
            </View>
          </Row>
          <Badge
            text={configured ? (syncState === "off" ? "Local" : "Nuvem") : "Local"}
            color={configured && syncState !== "off" ? c.accent : c.amber}
          />
        </Row>

        {syncWarningText ? (
          <T size={10} color={c.amber} style={{ marginTop: 8, lineHeight: 15 }}>
            {syncWarningText}
          </T>
        ) : null}

        {syncState === "off" && configured ? (
          <T size={10} color={c.amber} style={{ marginTop: 8, lineHeight: 15 }}>
            Para salvar na nuvem, saia do modo local e crie uma conta. Depois volte aqui e toque em
            “Trazer para minha conta”.
          </T>
        ) : null}

        <Row style={{ gap: 8, marginTop: 12 }}>
          {syncState !== "off" ? (
            <Btn
              title={syncState === "syncing" ? "Sincronizando..." : "Sincronizar agora"}
              icon="cloud-upload-outline"
              small
              variant="ghost"
              loading={syncState === "syncing"}
              onPress={() => void syncNow()}
              style={{ flex: 1 }}
            />
          ) : null}
          <Btn
            title={syncState === "off" ? "Sair do modo local" : "Sair da conta"}
            icon="log-out-outline"
            small
            variant="danger"
            onPress={() => void confirmSignOut()}
            style={{ flex: 1 }}
          />
        </Row>

        {localReady && syncState !== "off" && configured ? (
          <>
            <Divider style={{ marginVertical: 12 }} />
            <Row>
              <Label>Dados do modo local</Label>
              <Badge text="Antigo" color={c.amber} />
            </Row>
            <T size={10.5} color={c.muted} style={{ marginTop: 6, lineHeight: 15 }}>
              Você já usou este celular sem conta. Traga esses lançamentos para a sua conta e eles
              passam a subir para a nuvem.
            </T>
            <Btn
              title="Trazer para minha conta"
              icon="cloud-upload-outline"
              small
              variant="soft"
              loading={localBusy}
              onPress={() => void bringLocal()}
              style={{ marginTop: 10 }}
            />
          </>
        ) : null}
      </Card>

      <Card style={{ marginTop: 12 }}>
        <Label>Seu app</Label>
        <View style={{ marginTop: 4 }}>
          <MenuRow
            first
            icon="swap-horizontal-outline"
            title="Como você usa"
            desc="Entregador ou só cuido da moto"
            value={mode === "entregador" ? "Entregador" : "Só a moto"}
            onPress={() => setPanel("mode")}
          />
          <MenuRow
            icon="color-palette-outline"
            title="Aparência"
            desc="Tema, cor e tamanho das letras"
            value={`${themeMode === "dark" ? "Escuro" : "Claro"} · ${ACCENTS[accent].name}`}
            onPress={() => setPanel("look")}
          />
          <MenuRow
            icon="mic-outline"
            title="Voz e km automático"
            desc="Fala aí, chefe e viagens pelo GPS"
            value={voiceLabel}
            onPress={() => setPanel("voice")}
          />
          <MenuRow
            icon="options-outline"
            title="Do seu jeito"
            desc="Modo segurança, atalhos e dicas"
            value={`${prefsOn} de 3 ligados`}
            onPress={() => setPanel("prefs")}
          />
        </View>
      </Card>

      <Card style={{ marginTop: 12 }}>
        <Label>Permissões</Label>
        <View style={{ marginTop: 4 }}>
          <MenuRow
            first
            icon="shield-checkmark-outline"
            title="Permissões do celular"
            desc="Localização, microfone, notificações e acesso ao uso"
            onPress={() => setPanel("perm")}
          />
        </View>
      </Card>

      <Card style={{ marginTop: 12 }}>
        <Label>Dados</Label>
        <View style={{ marginTop: 4 }}>
          <MenuRow
            first
            icon="cloud-download-outline"
            title="Backup e restauração"
            desc={`Leve tudo para outro celular · ${summary.tx} lançamentos`}
            onPress={() => setPanel("backup")}
          />
          <MenuRow
            icon="flask-outline"
            title="Testes dos cálculos"
            desc="Reserva, meta, custo por km e relatório"
            badge={tests ? (failed === 0 ? "Tudo certo" : `${failed} falhou`) : "Não rodado"}
            badgeColor={tests ? (failed === 0 ? c.accent : c.red) : c.muted}
            onPress={() => setPanel("tests")}
          />
          <MenuRow
            icon="warning-outline"
            title="Registro de erros"
            desc="O que quebrou fica guardado aqui"
            badge={errors.length > 0 ? `${errors.length}` : "Limpo"}
            badgeColor={errors.length > 0 ? c.amber : c.accent}
            onPress={() => setPanel("errors")}
          />
        </View>
      </Card>

      <Card style={{ marginTop: 12 }}>
        <Label>Ajuda</Label>
        <View style={{ marginTop: 4 }}>
          <MenuRow
            first
            icon="school-outline"
            title="Tutorial"
            desc="Rever o passo a passo do app"
            onPress={() => setPanel("help")}
          />
        </View>
      </Card>

      <View style={{ alignItems: "center", marginTop: 22, gap: 8 }}>
        <AppIcon size={44} radius={14} />
        <T size={11} weight="displayBold" color={c.muted}>
          No Corre! v0.7.0
        </T>
        <T size={9.5} color={c.muted2}>
          Feito para quem roda — e para quem só cuida da moto
        </T>
      </View>

      <Sheet visible={panel === "mode"} onClose={close} title="Como você usa" subtitle="Muda o que aparece no app">
        <View style={{ gap: 9, paddingTop: 4 }}>
          {MODES.map((m) => {
            const on = mode === m.id;
            return (
              <Pressable
                key={m.id}
                onPress={() => void changeMode(m.id)}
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
        <T size={10} color={c.muted2} style={{ marginTop: 12, lineHeight: 15 }}>
          Trocar de modo não apaga nada: só muda o que aparece no app.
        </T>
      </Sheet>

      <Sheet visible={panel === "look"} onClose={close} title="Aparência" subtitle="Tema, cor e leitura">
        <Row style={{ gap: 8, marginTop: 4, justifyContent: "flex-start" }}>
          <Chip label="Escuro" active={themeMode === "dark"} onPress={() => setThemeMode("dark")} small />
          <Chip label="Claro" active={themeMode === "light"} onPress={() => setThemeMode("light")} small />
        </Row>
        <Label style={{ marginTop: 16 }}>Cor do app</Label>
        <Row style={{ gap: 10, marginTop: 10, justifyContent: "flex-start", flexWrap: "wrap" }}>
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
        <Divider style={{ marginVertical: 14 }} />
        <Toggle
          label="Letras maiores"
          desc="Aumenta os textos do app para facilitar a leitura"
          value={large}
          onChange={(v) => {
            setLarge(v);
            updateSettings({ largeText: v });
          }}
        />
      </Sheet>

      <Sheet visible={panel === "voice"} onClose={close} title="Voz e km automático" subtitle="Mãos livres e GPS">
        <Row>
          <Label>Km automático</Label>
          <Badge text={tripOn ? "Ligado" : "Desligado"} color={tripOn ? c.accent : c.muted} />
        </Row>
        <Toggle
          label="Detectar viagens pelo GPS"
          desc="Conta seus km sem depender do Waze ou do Maps"
          value={tripOn}
          onChange={(v) => void toggleTrip(v)}
          disabled={tripBusy}
        />
        <T size={10.5} color={c.muted} style={{ lineHeight: 16 }}>
          O app percebe quando você anda, fecha a viagem quando para e pergunta se foi de moto. Só
          soma no odômetro depois da sua confirmação — ou de 24h, para não perder o km.
        </T>
        <Btn
          title="Ver viagens e confirmar km"
          icon="navigate-outline"
          small
          variant="soft"
          onPress={() => {
            close();
            router.push("/viagens");
          }}
          style={{ marginTop: 10 }}
        />

        <Divider style={{ marginVertical: 14 }} />

        <Row>
          <Label>Fala aí, chefe</Label>
          <Badge text="Mãos livres" color={c.blue} />
        </Row>
        <T size={10.5} color={c.muted} style={{ marginTop: 8, lineHeight: 16 }}>
          Chame pelo nome e fale o comando sem apertar o microfone. Depois de 2 segundos de silêncio,
          o app executa. Precisa do app aberto na tela — se você trocar para o iFood, a escuta pausa.
        </T>
        <Toggle
          label="Escutar o tempo todo"
          desc="Usa o microfone e gasta mais bateria"
          value={state.settings.wakeWord}
          onChange={(v) => {
            updateSettings({ wakeWord: v });
            show(v ? "Pode chamar: “Fala aí, chefe”." : "Escuta desligada.");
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
        <T size={10} color={c.muted2} style={{ marginTop: 10, lineHeight: 15 }}>
          {mode === "pessoal"
            ? "Exemplos: “Fala aí, chefe, gastei 80 de luz”, “Fala aí, chefe, quanto tenho de contas?”, “Fala aí, chefe, abre o combustível”."
            : "Exemplos: “Fala aí, chefe, ganhei 30 no iFood”, “Fala aí, chefe, quanto sobrou hoje?”, “Fala aí, chefe, abre as contas”."}
        </T>
      </Sheet>

      <Sheet visible={panel === "prefs"} onClose={close} title="Do seu jeito" subtitle="Segurança, atalhos e dicas">
        <Toggle
          label="Modo segurança"
          desc="Esconde os valores do painel e do relatório. O olho mostra por 15 segundos."
          value={state.settings.safeMode === true}
          onChange={(v) => {
            updateSettings({ safeMode: v });
            show(v ? "Valores escondidos. Toque no olho para ver." : "Valores visíveis.");
          }}
        />
        <Divider style={{ marginVertical: 4 }} />
        <Toggle
          label="Atalho rápido no painel"
          desc="Ganhei, gastei e turno em um toque, sem procurar menu."
          value={state.settings.quickActions !== false}
          onChange={(v) => updateSettings({ quickActions: v })}
        />
        <Divider style={{ marginVertical: 4 }} />
        <Toggle
          label="Dicas do Piloto"
          desc="Recados curtos sobre meta, óleo, documentos e reserva."
          value={state.settings.pilotTips !== false}
          onChange={(v) => updateSettings({ pilotTips: v })}
        />
      </Sheet>

      <Sheet visible={panel === "perm"} onClose={close} title="Permissões" subtitle="O que o app precisa">
        <PermissionsCard showUsage={mode !== "pessoal"} />
      </Sheet>

      <Sheet visible={panel === "backup"} onClose={close} title="Backup e restauração" subtitle={`${summary.tx} lançamentos`}>
        <T size={10.5} color={c.muted} style={{ lineHeight: 16 }}>
          Exporte um arquivo com tudo: moto, ganhos, gastos, turnos, documentos e ajustes. Guarde no
          e-mail ou no drive. Para voltar, é só restaurar.
        </T>
        <Row style={{ gap: 8, marginTop: 12 }}>
          <Btn
            title="Exportar"
            icon="share-outline"
            small
            variant="soft"
            onPress={() => void exportData()}
            style={{ flex: 1 }}
          />
          <Btn
            title="Restaurar"
            icon="cloud-download-outline"
            small
            variant="ghost"
            onPress={() => void restoreData()}
            style={{ flex: 1 }}
          />
        </Row>
        <T size={9.5} color={c.muted2} style={{ marginTop: 10 }}>
          {summary.vehicles} moto{summary.vehicles === 1 ? "" : "s"} · {summary.shifts} turno
          {summary.shifts === 1 ? "" : "s"} · {summary.docs} documento
          {summary.docs === 1 ? "" : "s"} · {summary.services} serviço
          {summary.services === 1 ? "" : "s"}
        </T>
      </Sheet>

      <Sheet visible={panel === "tests"} onClose={close} title="Testes dos cálculos" subtitle="Confere as contas do app">
        <T size={10.5} color={c.muted} style={{ lineHeight: 16 }}>
          Confere reserva, meta inteligente, custo por km, relatório, financiamento e backup.
        </T>
        <Btn
          title="Rodar testes"
          icon="flask-outline"
          small
          variant="soft"
          onPress={() => {
            const result = runSelfTests();
            setTests(result);
            const bad = result.filter((t) => !t.pass).length;
            show(
              bad === 0 ? "Todos os cálculos passaram." : `${bad} teste(s) falharam.`,
              bad === 0 ? "checkmark-circle-outline" : "alert-circle-outline"
            );
          }}
          style={{ marginTop: 10 }}
        />
        {tests?.map((t) => (
          <Row key={t.name} style={{ marginTop: 8 }}>
            <Row style={{ gap: 7, flex: 1, justifyContent: "flex-start" }}>
              <Ionicons
                name={t.pass ? "checkmark-circle" : "close-circle"}
                size={14}
                color={t.pass ? c.accent : c.red}
              />
              <T size={10.5} color={c.muted} style={{ flex: 1 }}>
                {t.name}
              </T>
            </Row>
            <T size={9.5} color={t.pass ? c.muted2 : c.red} numberOfLines={1} style={{ maxWidth: 140 }}>
              {t.pass ? "ok" : t.detail}
            </T>
          </Row>
        ))}
      </Sheet>

      <Sheet visible={panel === "errors"} onClose={close} title="Registro de erros" subtitle="Só neste aparelho">
        <T size={10.5} color={c.muted} style={{ lineHeight: 16 }}>
          Se algo quebrar, o app guarda o recado aqui. Ajuda a achar o problema sem precisar
          reproduzir na hora.
        </T>
        <View style={{ marginTop: 10 }}>
          {errors.length === 0 ? (
            <T size={12} color={c.muted} style={{ paddingVertical: 18 }}>
              Nenhum erro registrado.
            </T>
          ) : (
            errors.map((e) => (
              <View
                key={e.id}
                style={{
                  borderBottomWidth: 1,
                  borderBottomColor: c.line,
                  paddingVertical: 10,
                  gap: 4,
                }}
              >
                <Row>
                  <T size={10.5} weight="semi">
                    {new Date(e.at).toLocaleString("pt-BR")}
                  </T>
                  <Badge text={e.platform} color={c.muted} />
                </Row>
                <T size={11} color={c.red} style={{ lineHeight: 16 }}>
                  {e.message}
                </T>
                <T size={9} color={c.muted2}>
                  {e.where}
                </T>
              </View>
            ))
          )}
        </View>
        <Btn
          title="Limpar registro"
          icon="trash-outline"
          small
          variant="danger"
          disabled={errors.length === 0}
          onPress={async () => {
            await clearErrors();
            setErrors([]);
            show("Registro de erros limpo.");
          }}
          style={{ marginTop: 12 }}
        />
      </Sheet>

      <Sheet visible={panel === "help"} onClose={close} title="Ajuda" subtitle="Tutorial e atalhos">
        <T size={10.5} color={c.muted} style={{ lineHeight: 16 }}>
          Pode rever o passo a passo quantas vezes quiser. Ele explica cada menu com calma.
        </T>
        <Btn
          title="Ver tutorial de novo"
          icon="school-outline"
          small
          variant="soft"
          onPress={() => {
            close();
            router.push({ pathname: "/boas-vindas", params: { replay: "1" } });
          }}
          style={{ marginTop: 10 }}
        />
        <Row style={{ gap: 8, marginTop: 8 }}>
          <Btn
            title="Relatório"
            icon="stats-chart-outline"
            small
            variant="ghost"
            onPress={() => {
              close();
              router.push("/relatorio");
            }}
            style={{ flex: 1 }}
          />
          <Btn
            title="E se...?"
            icon="flask-outline"
            small
            variant="ghost"
            onPress={() => {
              close();
              router.push("/simulador");
            }}
            style={{ flex: 1 }}
          />
        </Row>
        {Platform.OS !== "web" ? (
          <Btn
            title="Testar notificação"
            icon="notifications-outline"
            small
            variant="ghost"
            onPress={async () => {
              const ok = await testReminder();
              show(ok ? "Notificação enviada." : "Libere as notificações do app.", "notifications-outline");
            }}
            style={{ marginTop: 8 }}
          />
        ) : null}
      </Sheet>
    </Screen>
  );
}
