import React, { useMemo, useState } from "react";
import { Linking, Pressable, View } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import {
  PageHeader,
  Screen,
  Card,
  Row,
  Label,
  T,
  Bar,
  Btn,
  Field,
  Sheet,
  Badge,
  Divider,
  Empty,
  Chip,
} from "@/components/ui";
import { PartsCard } from "@/components/PartsCard";
import { useStore } from "@/lib/store";
import { useTheme } from "@/lib/theme";
import { oilProgress } from "@/lib/stats";
import { money, num, parseAmount } from "@/lib/format";
import {
  MOTO_MODELS,
  PART_CATALOG,
  mercadoLivreUrl,
  motoModelInfo,
  shopeeUrl,
  vehicleOilPart,
  type PartDef,
} from "@/lib/parts";
import { installmentInfo } from "@/lib/reminders";
import { useToast } from "@/components/Toast";
import { useConfirm } from "@/components/Confirm";
import { fuelStats } from "@/lib/fuel";
import { dueInfo, formatDate, parseDateInput, timeProgress, todayIso } from "@/lib/dates";
import type { TimeTask } from "@/lib/types";

function FuelOption({
  title,
  price,
  km,
  cost,
  best,
}: {
  title: string;
  price: number;
  km: number;
  cost: number;
  best: boolean;
}) {
  const { c } = useTheme();
  return (
    <View
      style={{
        flex: 1,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: best ? c.accent + "55" : c.line,
        backgroundColor: best ? c.accent + "0F" : c.panel2,
        padding: 12,
      }}
    >
      <Row>
        <T size={11} weight="semi" color={best ? c.accent : c.muted}>
          {title}
        </T>
        {best ? <Ionicons name="checkmark-circle" size={14} color={c.accent} /> : null}
      </Row>
      <T size={19} weight="displayBold" style={{ marginTop: 4 }}>
        {money(cost)}
      </T>
      <T size={9.5} color={c.muted2}>
        por km · {money(price)} · {km} km/l
      </T>
    </View>
  );
}

type VForm = {
  alias: string;
  model: string;
  year: string;
  km: string;
  fuelType: "flex" | "gas" | "alc";
  gasPrice: string;
  gasKm: string;
  alcPrice: string;
  alcKm: string;
  oilLastKm: string;
  oilInterval: string;
};

type TimeForm = {
  name: string;
  intervalMonths: string;
  lastDate: string;
  key: string;
};

const TIME_SUGGESTIONS = [
  { name: "Óleo do motor", months: 6, key: "oleo" },
  { name: "Revisão geral", months: 12, key: "" },
  { name: "Fluido de freio", months: 12, key: "" },
  { name: "Filtro de ar", months: 12, key: "" },
];

const blankTimeForm = (): TimeForm => ({
  name: "Óleo do motor",
  intervalMonths: "6",
  lastDate: formatDate(todayIso()),
  key: "oleo",
});

function VehicleFields({
  form,
  setForm,
}: {
  form: VForm;
  setForm: (f: VForm) => void;
}) {
  const { c } = useTheme();
  return (
    <View style={{ gap: 13 }}>
      <Field
        label="Apelido"
        value={form.alias}
        onChangeText={(v) => setForm({ ...form, alias: v })}
        placeholder="Ex.: TRAMPO"
      />
      <View>
        <Label>Modelo</Label>
        <Row style={{ gap: 7, marginTop: 8, flexWrap: "wrap", justifyContent: "flex-start" }}>
          {MOTO_MODELS.map((m) => (
            <Chip
              key={m.model}
              label={m.model.replace(/^(Honda|Yamaha)\s+/, "")}
              active={form.model === m.model}
              onPress={() => setForm({ ...form, model: m.model })}
              small
            />
          ))}
        </Row>
        <Field
          value={form.model}
          onChangeText={(v) => setForm({ ...form, model: v })}
          placeholder="Ou digite o modelo"
          style={{ marginTop: 8 }}
        />
      </View>
      <Row style={{ gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Field
            label="Ano"
            value={form.year}
            onChangeText={(v) => setForm({ ...form, year: v })}
            keyboardType="number-pad"
          />
        </View>
        <View style={{ flex: 1 }}>
          <Field
            label="Odômetro (km)"
            value={form.km}
            onChangeText={(v) => setForm({ ...form, km: v })}
            keyboardType="number-pad"
          />
        </View>
      </Row>
      <View>
        <Label>Combustível da moto</Label>
        <Row style={{ gap: 8, marginTop: 8, flexWrap: "wrap", justifyContent: "flex-start" }}>
          {(
            [
              { k: "flex" as const, label: "Flex" },
              { k: "gas" as const, label: "Só gasolina" },
              { k: "alc" as const, label: "Só álcool" },
            ]
          ).map((opt) => (
            <Chip
              key={opt.k}
              label={opt.label}
              active={form.fuelType === opt.k}
              onPress={() => setForm({ ...form, fuelType: opt.k })}
              small
            />
          ))}
        </Row>
      </View>
      <T size={10} color={c.muted2}>
        O modelo ajuda a sugerir a medida do pneu e as peças certas.
      </T>
    </View>
  );
}

export default function Moto() {
  const {
    state,
    vehicle,
    vehicles,
    updateVehicle,
    addPart,
    setActiveVehicle,
    addVehicle,
    removeVehicle,
    resetInstallment,
    addTimeTask,
    updateTimeTask,
    removeTimeTask,
  } = useStore();
  const { c } = useTheme();
  const { show } = useToast();
  const { confirm } = useConfirm();
  const router = useRouter();

  const openBuy = (url: string) =>
    Linking.openURL(url).catch(() => show("Não consegui abrir o link.", "alert-circle"));

  const [editOpen, setEditOpen] = useState(false);
  const [newOpen, setNewOpen] = useState(false);
  const [partOpen, setPartOpen] = useState(false);
  const [draft, setDraft] = useState<{
    def: PartDef;
    brand: string;
    model: string;
    lastKm: string;
    intervalKm: string;
  } | null>(null);
  const [instOpen, setInstOpen] = useState(false);
  const [timeOpen, setTimeOpen] = useState(false);
  const [timeEditing, setTimeEditing] = useState<TimeTask | null>(null);
  const [timeForm, setTimeForm] = useState<TimeForm>(blankTimeForm());

  const [form, setForm] = useState<VForm>({
    alias: "",
    model: "",
    year: "",
    km: "",
    fuelType: "flex",
    gasPrice: "",
    gasKm: "",
    alcPrice: "",
    alcKm: "",
    oilLastKm: "",
    oilInterval: "",
  });
  const [newForm, setNewForm] = useState<VForm>({
    alias: "",
    model: "",
    year: String(new Date().getFullYear()),
    km: "0",
    fuelType: "flex",
    gasPrice: "",
    gasKm: "",
    alcPrice: "",
    alcKm: "",
    oilLastKm: "0",
    oilInterval: "2000",
  });
  const [instForm, setInstForm] = useState({
    amount: "",
    total: "",
    paid: "",
    day: "10",
  });

  const openEdit = () => {
    setForm({
      alias: vehicle.alias,
      model: vehicle.model,
      year: String(vehicle.year),
      km: String(vehicle.km),
      fuelType: vehicle.fuelType ?? "flex",
      gasPrice: String(vehicle.gasPrice),
      gasKm: String(vehicle.gasKm),
      alcPrice: String(vehicle.alcPrice),
      alcKm: String(vehicle.alcKm),
      oilLastKm: String(vehicle.oilLastKm),
      oilInterval: String(vehicle.oilInterval),
    });
    setEditOpen(true);
  };

  const oil = oilProgress(vehicle);
  const fuelType = vehicle.fuelType ?? "flex";
  const fuelLabel = fuelType === "gas" ? "Só gasolina" : fuelType === "alc" ? "Só álcool" : "Flex";
  const gasCost = vehicle.gasKm > 0 ? vehicle.gasPrice / vehicle.gasKm : 0;
  const alcCost = vehicle.alcKm > 0 ? vehicle.alcPrice / vehicle.alcKm : 0;
  const best = alcCost > 0 && alcCost < gasCost ? "álcool" : "gasolina";
  const inst = installmentInfo(vehicle);

  const instPreview = useMemo(() => {
    const amount = parseAmount(instForm.amount);
    const total = Math.max(0, Math.round(parseAmount(instForm.total) || 0));
    const paidRaw = Math.max(0, Math.round(parseAmount(instForm.paid) || 0));
    if (!Number.isFinite(amount) || amount <= 0 || total <= 0) return null;
    const paid = Math.min(paidRaw, total);
    const remaining = Math.max(0, total - paid);
    return {
      total,
      paid,
      remaining,
      paidValue: Math.round(paid * amount * 100) / 100,
      remainingValue: Math.round(remaining * amount * 100) / 100,
      totalValue: Math.round(total * amount * 100) / 100,
    };
  }, [instForm.amount, instForm.total, instForm.paid]);
  const modelInfo = motoModelInfo(vehicle);
  const realFuel = vehicle.fuelType === "alc" ? "alc" : "gas";
  const realStats = fuelStats(
    state.fuelLogs,
    vehicle.fuelType === "flex" ? undefined : realFuel
  );

  const available = useMemo(() => {
    const used = new Set(state.parts.filter((p) => p.vehicleId === vehicle.id).map((p) => p.key));
    return PART_CATALOG.filter((d) => !used.has(d.key));
  }, [state.parts, vehicle.id]);

  const timeTasks = useMemo(
    () =>
      state.timeTasks
        .filter((t) => t.vehicleId === vehicle.id)
        .map((task) => ({ task, progress: timeProgress(task.lastDate, task.intervalMonths) }))
        .sort((a, b) => (a.progress?.days ?? 99999) - (b.progress?.days ?? 99999)),
    [state.timeTasks, vehicle.id]
  );
  const timeDue = timeTasks.filter((x) => (x.progress?.days ?? 999) <= 7);

  const saveVehicle = () => {
    const n = (v: string, fallback: number) => {
      const parsed = parseAmount(v);
      return Number.isFinite(parsed) ? parsed : fallback;
    };
    updateVehicle({
      alias: form.alias.trim() || "Principal",
      model: form.model.trim() || vehicle.model,
      year: Math.round(n(form.year, vehicle.year)),
      km: Math.round(n(form.km, vehicle.km)),
      fuelType: form.fuelType,
      gasPrice: n(form.gasPrice, vehicle.gasPrice),
      gasKm: n(form.gasKm, vehicle.gasKm),
      alcPrice: n(form.alcPrice, vehicle.alcPrice),
      alcKm: n(form.alcKm, vehicle.alcKm),
      oilLastKm: Math.round(n(form.oilLastKm, vehicle.oilLastKm)),
      oilInterval: Math.round(n(form.oilInterval, vehicle.oilInterval)),
    });
    setEditOpen(false);
    show("Moto atualizada.");
  };

  const openNew = () => {
    setNewForm({
      alias: "",
      model: "",
      year: String(new Date().getFullYear()),
      km: "0",
      fuelType: "flex",
      gasPrice: "",
      gasKm: "",
      alcPrice: "",
      alcKm: "",
      oilLastKm: "0",
      oilInterval: "2000",
    });
    setNewOpen(true);
  };

  const saveNew = () => {
    const n = (v: string, fallback: number) => {
      const parsed = parseAmount(v);
      return Number.isFinite(parsed) ? parsed : fallback;
    };
    if (!newForm.alias.trim()) {
      show("Dê um apelido para a moto.", "alert-circle");
      return;
    }
    addVehicle({
      alias: newForm.alias,
      model: newForm.model,
      year: n(newForm.year, new Date().getFullYear()),
      km: n(newForm.km, 0),
      fuelType: newForm.fuelType,
    });
    setNewOpen(false);
    show("Moto adicionada.");
  };

  const openPart = (def: PartDef) => {
    const size =
      def.tire === "front" ? modelInfo?.front ?? "" : def.tire === "rear" ? modelInfo?.rear ?? "" : "";
    setDraft({
      def,
      brand: "",
      model: size,
      lastKm: String(vehicle.km),
      intervalKm: String(def.intervalKm),
    });
  };

  const savePart = () => {
    if (!draft) return;
    const last = parseAmount(draft.lastKm);
    const interval = parseAmount(draft.intervalKm);
    if (!Number.isFinite(last) || last < 0) {
      show("Km da última troca inválido.", "alert-circle");
      return;
    }
    if (!Number.isFinite(interval) || interval <= 0) {
      show("Intervalo de troca inválido.", "alert-circle");
      return;
    }
    addPart(draft.def, {
      brand: draft.brand,
      model: draft.model,
      lastKm: Math.round(last),
      intervalKm: Math.round(interval),
    });
    setDraft(null);
    show("Peça adicionada.");
  };

  const openInst = () => {
    setInstForm({
      amount: vehicle.installmentAmount ? String(vehicle.installmentAmount).replace(".", ",") : "",
      total: vehicle.installmentTotal ? String(vehicle.installmentTotal) : "",
      paid: vehicle.installmentPaid ? String(vehicle.installmentPaid) : "0",
      day: String(vehicle.installmentDay || 10),
    });
    setInstOpen(true);
  };

  const saveInst = () => {
    const amount = parseAmount(instForm.amount);
    const total = parseAmount(instForm.total);
    const paid = parseAmount(instForm.paid);
    const day = parseAmount(instForm.day);
    if (!Number.isFinite(amount) || amount < 0) {
      show("Valor da parcela inválido.", "alert-circle");
      return;
    }
    if (!Number.isFinite(total) || total <= 0) {
      show("Informe quantas parcelas no total.", "alert-circle");
      return;
    }
    updateVehicle({
      installmentAmount: amount,
      installmentTotal: Math.round(total),
      installmentPaid: Math.min(Math.max(0, Math.round(paid || 0)), Math.round(total)),
      installmentDay: Math.min(28, Math.max(1, Math.round(day || 10))),
    });
    setInstOpen(false);
    show("Parcela configurada.");
  };

  const payInst = () => {
    if (!inst || vehicle.installmentTotal <= 0) return;
    const paid = Math.min(vehicle.installmentPaid + 1, vehicle.installmentTotal);
    const month = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, "0")}`;
    updateVehicle({ installmentPaid: paid, installmentLastPaid: month });
    show(
      paid >= vehicle.installmentTotal
        ? "Última parcela paga. Moto quitada."
        : `Parcela paga. Faltam ${vehicle.installmentTotal - paid}.`
    );
  };

  const confirmResetInst = async () => {
    const ok = await confirm({
      title: "Zerar financiamento?",
      message:
        "Apaga valor da parcela, total, parcelas pagas e vencimento desta moto. Não dá para desfazer.",
      confirmLabel: "Zerar tudo",
      tone: "danger",
      icon: "close-circle-outline",
    });
    if (!ok) return;
    resetInstallment();
    show("Financiamento zerado.");
  };

  const openTime = () => {
    setTimeEditing(null);
    setTimeForm(blankTimeForm());
    setTimeOpen(true);
  };

  const editTime = (task: TimeTask) => {
    setTimeEditing(task);
    setTimeForm({
      name: task.name,
      intervalMonths: String(task.intervalMonths),
      lastDate: formatDate(task.lastDate),
      key: task.key ?? "",
    });
    setTimeOpen(true);
  };

  const saveTime = () => {
    const name = timeForm.name.trim();
    if (!name) {
      show("Dê um nome para a manutenção.", "alert-circle");
      return;
    }
    const months = parseAmount(timeForm.intervalMonths);
    if (!Number.isFinite(months) || months < 1) {
      show("Intervalo em meses inválido.", "alert-circle");
      return;
    }
    const lastDate = parseDateInput(timeForm.lastDate);
    if (!lastDate) {
      show("Informe a última troca no formato DD/MM/AAAA.", "alert-circle");
      return;
    }
    if (
      timeForm.key === "oleo" &&
      state.timeTasks.some(
        (t) => t.vehicleId === vehicle.id && t.key === "oleo" && t.id !== timeEditing?.id
      )
    ) {
      show("O óleo já está acompanhado por tempo.", "alert-circle");
      return;
    }
    if (timeEditing) {
      updateTimeTask(timeEditing.id, {
        name,
        intervalMonths: Math.round(months),
        lastDate,
        key: timeForm.key || null,
      });
      show("Manutenção atualizada.");
    } else {
      addTimeTask({
        vehicleId: vehicle.id,
        name,
        intervalMonths: Math.round(months),
        lastDate,
        key: timeForm.key || null,
      });
      show("Manutenção adicionada.");
    }
    setTimeOpen(false);
    setTimeEditing(null);
  };

  const confirmRemoveTime = async (task: TimeTask) => {
    setTimeOpen(false);
    const ok = await confirm({
      title: "Apagar manutenção?",
      message: `${task.name} · a cada ${task.intervalMonths} meses.`,
      confirmLabel: "Apagar",
      tone: "danger",
      icon: "trash-outline",
    });
    if (!ok) return;
    removeTimeTask(task.id);
    show("Manutenção apagada.");
  };

  const markTimeDone = (task: TimeTask) => {
    updateTimeTask(task.id, { lastDate: todayIso() });
    show(`${task.name} marcada como feita hoje.`);
  };

  const confirmRemoveVehicle = async () => {
    const v = vehicle;
    // fecha a folha antes da confirmação, para o diálogo não abrir atrás dela
    setEditOpen(false);
    const ok = await confirm({
      title: "Apagar esta moto?",
      message: `${v.alias} · ${v.model}. As peças dela saem junto. Turnos e viagens antigos continuam no histórico.`,
      confirmLabel: "Apagar moto",
      tone: "danger",
      icon: "trash-outline",
    });
    if (!ok) return;
    const done = removeVehicle(v.id);
    if (!done) {
      show("Não consegui apagar: o app precisa de uma moto ativa.", "alert-circle");
      return;
    }
    show("Moto apagada.");
  };

  const instBadge = !inst
    ? "Sem parcela"
    : inst.done
    ? "Quitada"
    : inst.overdue
    ? "Atrasada"
    : inst.dueToday
    ? "Vence hoje"
    : inst.paidThisMonth
    ? "Paga este mês"
    : `Vence em ${inst.days}d`;
  const instTint = !inst
    ? c.muted
    : inst.overdue
    ? c.red
    : inst.dueToday
    ? c.amber
    : c.accent;

  return (
    <Screen>
      <PageHeader
        title="Moto"
        subtitle={[vehicle.alias, vehicle.model, fuelLabel].filter(Boolean).join(" · ")}
      />

      <Row style={{ gap: 8, marginBottom: 12, flexWrap: "wrap", justifyContent: "flex-start" }}>
        {vehicles.map((v) => (
          <Chip
            key={v.id}
            label={v.alias}
            active={v.id === vehicle.id}
            onPress={() => setActiveVehicle(v.id)}
            small
          />
        ))}
        <Chip label="+ nova moto" onPress={openNew} small />
      </Row>

      <Card tone="accent">
        <Row>
          <View>
            <Label>Odômetro</Label>
            <T size={34} weight="displayHeavy" style={{ letterSpacing: -1.4, marginTop: 2 }}>
              {num(vehicle.km)} <T size={14} color={c.muted}>km</T>
            </T>
          </View>
          <View
            style={{
              width: 44,
              height: 44,
              borderRadius: 22,
              backgroundColor: c.accent + "18",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Ionicons name="speedometer-outline" size={21} color={c.accent} />
          </View>
        </Row>
        <T size={11.5} color={c.muted} style={{ marginTop: 4 }}>
          {vehicle.model} · {vehicle.year}
        </T>
        <View style={{ marginTop: 14, gap: 7 }}>
          <Row>
            <T size={10.5} weight="semi" color={c.muted}>
              Óleo: {oil.since} km rodados
            </T>
            <T
              size={10.5}
              weight="bold"
              color={oil.pct >= 1 ? c.red : oil.pct >= 0.8 ? c.amber : c.muted}
            >
              {oil.pct >= 1
                ? "Troca atrasada"
                : `Faltam ${Math.max(0, vehicle.oilInterval - oil.since)} km`}
            </T>
          </Row>
          <Bar
            pct={oil.pct}
            color={oil.pct >= 1 ? c.red : oil.pct >= 0.8 ? c.amber : c.accent}
          />
          {oil.pct >= 0.8 ? (
            <Row style={{ marginTop: 10, gap: 8 }}>
              <Btn
                title="Mercado Livre"
                icon="cart-outline"
                small
                variant="soft"
                onPress={() => openBuy(mercadoLivreUrl(vehicleOilPart(vehicle), vehicle))}
                style={{ flex: 1 }}
              />
              <Btn
                title="Shopee"
                icon="cart-outline"
                small
                variant="ghost"
                onPress={() => openBuy(shopeeUrl(vehicleOilPart(vehicle), vehicle))}
                style={{ flex: 1 }}
              />
            </Row>
          ) : null}
        </View>
        <Row style={{ marginTop: 14, gap: 8 }}>
          <Btn title="Editar moto" icon="create-outline" variant="ghost" small onPress={openEdit} style={{ flex: 1 }} />
          <Btn title="Adicionar peça" icon="add" variant="soft" small onPress={() => setPartOpen(true)} style={{ flex: 1 }} />
        </Row>
        <Row style={{ marginTop: 8, gap: 8 }}>
          <Btn
            title="Documentos"
            icon="document-text-outline"
            variant="ghost"
            small
            onPress={() => router.push("/documentos")}
            style={{ flex: 1 }}
          />
          <Btn
            title="Serviços"
            icon="construct-outline"
            variant="ghost"
            small
            onPress={() => router.push("/servicos")}
            style={{ flex: 1 }}
          />
        </Row>
      </Card>

      <Card style={{ marginTop: 12 }}>
        <Row>
          <Label>Parcela da moto</Label>
          <Badge text={instBadge} color={instTint} />
        </Row>
        {inst ? (
          <>
            <Row style={{ marginTop: 10, alignItems: "flex-end" }}>
              <View>
                <T size={24} weight="displayBold">
                  {money(inst.amount)}
                </T>
                <T size={10.5} color={c.muted} style={{ marginTop: 2 }}>
                  {inst.paid} de {inst.total} pagas
                  {inst.done ? " · financiamento quitado" : ` · faltam ${inst.remaining}`}
                </T>
              </View>
              {inst.done ? (
                <T size={11} weight="semi" color={c.accent}>
                  Quitada
                </T>
              ) : (
                <T size={11} weight="semi" color={instTint}>
                  {inst.due.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })}
                </T>
              )}
            </Row>
            <View style={{ marginTop: 10 }}>
              <Bar pct={inst.total > 0 ? inst.paid / inst.total : 0} color={instTint} height={6} />
            </View>

            <Row style={{ marginTop: 12, gap: 8, alignItems: "stretch" }}>
              <View
                style={{
                  flex: 1,
                  backgroundColor: c.panel2,
                  borderRadius: 12,
                  paddingVertical: 9,
                  paddingHorizontal: 11,
                }}
              >
                <T size={8.5} color={c.muted2} style={{ letterSpacing: 0.5 }}>
                  JÁ PAGO
                </T>
                <T size={15} weight="displayBold" color={c.accent} style={{ marginTop: 2 }}>
                  {money(inst.paidValue)}
                </T>
              </View>
              <View
                style={{
                  flex: 1,
                  backgroundColor: c.panel2,
                  borderRadius: 12,
                  paddingVertical: 9,
                  paddingHorizontal: 11,
                }}
              >
                <T size={8.5} color={c.muted2} style={{ letterSpacing: 0.5 }}>
                  FALTA PAGAR
                </T>
                <T size={15} weight="displayBold" style={{ marginTop: 2 }}>
                  {money(inst.remainingValue)}
                </T>
              </View>
            </Row>
            <T size={9.5} color={c.muted2} style={{ marginTop: 7 }}>
              Total do financiamento: {money(inst.totalValue)} em {inst.total} parcelas.
            </T>

            {inst.overdue || inst.dueToday ? (
              <T size={10.5} color={instTint} style={{ marginTop: 9 }}>
                {inst.overdue
                  ? "A parcela deste mês está atrasada. Já pagou?"
                  : "A parcela vence hoje. Já pagou?"}
              </T>
            ) : null}
            <Row style={{ marginTop: 12, gap: 8 }}>
              {!inst.done && !inst.paidThisMonth ? (
                <Btn
                  title="Já paguei"
                  icon="checkmark"
                  small
                  variant="soft"
                  onPress={payInst}
                  style={{ flex: 1 }}
                />
              ) : null}
              <Btn
                title="Configurar"
                icon="options-outline"
                small
                variant="ghost"
                onPress={openInst}
                style={{ flex: 1 }}
              />
              <Btn
                title="Zerar"
                icon="refresh-outline"
                small
                variant="danger"
                onPress={() => void confirmResetInst()}
                style={{ flex: 1 }}
              />
            </Row>
          </>
        ) : (
          <>
            <T size={11.5} color={c.muted} style={{ marginTop: 8, lineHeight: 17 }}>
              Coloque o valor, quantas parcelas faltam e o dia do vencimento. O app avisa e pergunta
              se você já pagou.
            </T>
            <Btn
              title="Configurar parcela"
              icon="calendar-outline"
              small
              variant="soft"
              onPress={openInst}
              style={{ marginTop: 10 }}
            />
          </>
        )}
      </Card>

      <View style={{ marginTop: 12 }}>
        <Card>
          <Row>
            <Label>Combustível e custo por km</Label>
            <Badge text={fuelLabel} color={c.accent} />
          </Row>
          {fuelType === "flex" ? (
            <>
              <Row style={{ gap: 9, marginTop: 12, alignItems: "stretch" }}>
                <FuelOption
                  title="Gasolina"
                  price={vehicle.gasPrice}
                  km={vehicle.gasKm}
                  cost={gasCost}
                  best={best === "gasolina"}
                />
                <FuelOption
                  title="Álcool"
                  price={vehicle.alcPrice}
                  km={vehicle.alcKm}
                  cost={alcCost}
                  best={best === "álcool"}
                />
              </Row>
              <T size={10} color={c.muted2} style={{ marginTop: 10 }}>
                Regra dos 70%: se o álcool custa até 70% da gasolina, compensa.
              </T>
            </>
          ) : (
            <>
              <Row style={{ gap: 9, marginTop: 12, alignItems: "stretch" }}>
                <FuelOption
                  title={fuelType === "alc" ? "Álcool" : "Gasolina"}
                  price={fuelType === "alc" ? vehicle.alcPrice : vehicle.gasPrice}
                  km={fuelType === "alc" ? vehicle.alcKm : vehicle.gasKm}
                  cost={fuelType === "alc" ? alcCost : gasCost}
                  best
                />
              </Row>
              <T size={10} color={c.muted2} style={{ marginTop: 10 }}>
                Moto configurada como {fuelLabel.toLowerCase()}, então o comparativo fica desligado.
                Dá para mudar em “Editar moto”.
              </T>
            </>
          )}
          <Row style={{ marginTop: 12 }}>
            <View style={{ flex: 1, paddingRight: 10 }}>
              <T size={10.5} color={c.muted}>
                Média real nos abastecimentos
              </T>
              <T size={13} weight="semi" color={realStats.avgKmL > 0 ? c.accent : c.muted}>
                {realStats.avgKmL > 0
                  ? `${realStats.avgKmL.toFixed(1).replace(".", ",")} km/l`
                  : "Ainda sem histórico"}
              </T>
            </View>
            <Btn
              title="Ver histórico"
              icon="stats-chart-outline"
              small
              variant="ghost"
              onPress={() => router.push("/combustivel")}
            />
          </Row>
          <Row style={{ gap: 8, marginTop: 12 }}>
            <Btn
              title="Abastecer"
              icon="water-outline"
              small
              variant="soft"
              onPress={() => router.push("/abastecer")}
              style={{ flex: 1 }}
            />
            <Btn
              title="Ajustar preços"
              icon="options-outline"
              small
              variant="ghost"
              onPress={openEdit}
              style={{ flex: 1 }}
            />
          </Row>
        </Card>
      </View>

      <View style={{ marginTop: 12 }}>
        <PartsCard showLinks includeOil={false} />
      </View>

      <Card style={{ marginTop: 12 }}>
        <Row>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Label>Manutenção por tempo</Label>
            {timeDue.length > 0 ? (
              <Badge text={`${timeDue.length} vencendo`} color={c.amber} />
            ) : null}
          </View>
          <T size={10} color={c.muted2}>
            {timeTasks.length} cadastrada{timeTasks.length === 1 ? "" : "s"}
          </T>
        </Row>
        <T size={10.5} color={c.muted} style={{ marginTop: 8, lineHeight: 16 }}>
          Para quem roda pouco: óleo e revisão também vencem pelo calendário, mesmo sem chegar no km.
        </T>

        {timeTasks.length === 0 ? (
          <T size={11.5} color={c.muted} style={{ marginTop: 10, lineHeight: 17 }}>
            Nenhuma manutenção por tempo. Comece pelo óleo do motor: a cada 6 meses, por exemplo.
          </T>
        ) : (
          timeTasks.map(({ task, progress }, i) => {
            const info = progress ? dueInfo(progress.next) : null;
            const tint = !info
              ? c.muted
              : info.overdue
                ? c.red
                : info.days <= 30
                  ? c.amber
                  : c.accent;
            return (
              <View
                key={task.id}
                style={{
                  paddingTop: 12,
                  marginTop: i === 0 ? 6 : 0,
                  borderTopWidth: i === 0 ? 0 : 1,
                  borderColor: c.line,
                }}
              >
                <Row>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1 }}>
                    <View
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: 10,
                        backgroundColor: tint + "18",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <Ionicons name="calendar-outline" size={16} color={tint} />
                    </View>
                    <View style={{ flex: 1, paddingRight: 8 }}>
                      <T size={12.5} weight="semi" numberOfLines={1}>
                        {task.name}
                      </T>
                      <T size={9.5} color={c.muted2} numberOfLines={1}>
                        A cada {task.intervalMonths} {task.intervalMonths === 1 ? "mês" : "meses"} ·
                        última {formatDate(task.lastDate)}
                      </T>
                      <T size={10.5} weight="semi" color={tint}>
                        {info && progress
                          ? info.overdue
                            ? info.label
                            : `Próxima em ${formatDate(progress.next)}`
                          : "Sem data"}
                      </T>
                    </View>
                  </View>
                  <Pressable onPress={() => editTime(task)} hitSlop={8} style={{ padding: 4 }}>
                    <Ionicons name="create-outline" size={15} color={c.muted} />
                  </Pressable>
                </Row>
                <View style={{ marginTop: 9 }}>
                  <Bar pct={progress?.pct ?? 0} color={tint} height={5} />
                </View>
                <Row style={{ marginTop: 9, justifyContent: "flex-start", gap: 8 }}>
                  <Btn
                    title="Troquei"
                    icon="checkmark-circle-outline"
                    small
                    variant="ghost"
                    onPress={() => markTimeDone(task)}
                  />
                  <Btn
                    title="Apagar"
                    icon="trash-outline"
                    small
                    variant="danger"
                    onPress={() => void confirmRemoveTime(task)}
                  />
                </Row>
              </View>
            );
          })
        )}

        <Btn
          title="Adicionar manutenção"
          icon="add"
          variant="soft"
          small
          onPress={openTime}
          style={{ marginTop: 12 }}
        />
      </Card>

      <Sheet
        visible={newOpen}
        onClose={() => setNewOpen(false)}
        title="Nova moto"
        subtitle="Escolha o modelo e já vem com as peças certas"
      >
        <VehicleFields form={newForm} setForm={setNewForm} />
        <Btn title="Adicionar moto" icon="add" onPress={saveNew} style={{ marginTop: 16 }} />
      </Sheet>

      <Sheet
        visible={editOpen}
        onClose={() => setEditOpen(false)}
        title="Editar moto"
        subtitle="Os números que fazem o cálculo do seu custo"
      >
        <View style={{ gap: 13 }}>
          <VehicleFields form={form} setForm={setForm} />
          <Divider />
          {form.fuelType !== "alc" ? (
            <Row style={{ gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Field label="Gasolina R$" value={form.gasPrice} onChangeText={(v) => setForm({ ...form, gasPrice: v })} keyboardType="decimal-pad" />
              </View>
              <View style={{ flex: 1 }}>
                <Field label="Gasolina km/l" value={form.gasKm} onChangeText={(v) => setForm({ ...form, gasKm: v })} keyboardType="decimal-pad" />
              </View>
            </Row>
          ) : null}
          {form.fuelType !== "gas" ? (
            <Row style={{ gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Field label="Álcool R$" value={form.alcPrice} onChangeText={(v) => setForm({ ...form, alcPrice: v })} keyboardType="decimal-pad" />
              </View>
              <View style={{ flex: 1 }}>
                <Field label="Álcool km/l" value={form.alcKm} onChangeText={(v) => setForm({ ...form, alcKm: v })} keyboardType="decimal-pad" />
              </View>
            </Row>
          ) : null}
          <Divider />
          <Row style={{ gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Field label="Óleo trocado em (km)" value={form.oilLastKm} onChangeText={(v) => setForm({ ...form, oilLastKm: v })} keyboardType="number-pad" />
            </View>
            <View style={{ flex: 1 }}>
              <Field label="Intervalo do óleo" value={form.oilInterval} onChangeText={(v) => setForm({ ...form, oilInterval: v })} keyboardType="number-pad" />
            </View>
          </Row>
          <Btn title="Salvar" icon="checkmark" onPress={saveVehicle} />
          {vehicles.length > 1 ? (
            <Btn
              title="Apagar esta moto"
              icon="trash-outline"
              variant="danger"
              onPress={() => void confirmRemoveVehicle()}
            />
          ) : (
            <T size={10} color={c.muted2} style={{ textAlign: "center" }}>
              Para apagar esta moto, cadastre outra antes. O app precisa de uma moto ativa.
            </T>
          )}
        </View>
      </Sheet>

      <Sheet
        visible={partOpen}
        onClose={() => setPartOpen(false)}
        title="Adicionar peça"
        subtitle="Escolha na lista — já vem com a média de troca"
      >
        {available.length === 0 ? (
          <Empty text="Todas as peças do catálogo já estão sendo acompanhadas." icon="checkmark-done-outline" />
        ) : (
          <View style={{ gap: 8 }}>
            {available.map((def) => (
              <Pressable
                key={def.key}
                onPress={() => {
                  setPartOpen(false);
                  openPart(def);
                }}
                style={({ pressed }) => ({
                  padding: 12,
                  borderRadius: 14,
                  borderWidth: 1,
                  borderColor: c.line,
                  backgroundColor: c.panel2,
                  opacity: pressed ? 0.75 : 1,
                })}
              >
                <Row>
                  <View style={{ flex: 1, paddingRight: 10 }}>
                    <T size={12.5} weight="semi">
                      {def.name}
                    </T>
                    <T size={10} color={c.muted} style={{ marginTop: 2 }}>
                      {def.category} · troca a cada {num(def.intervalKm)} km
                    </T>
                    {def.note ? (
                      <T size={9.5} color={c.muted2} style={{ marginTop: 2 }}>
                        {def.note}
                      </T>
                    ) : null}
                  </View>
                  <Ionicons name="chevron-forward" size={16} color={c.muted2} />
                </Row>
              </Pressable>
            ))}
          </View>
        )}
      </Sheet>

      <Sheet
        visible={!!draft}
        onClose={() => setDraft(null)}
        title={draft?.def.name ?? "Peça"}
        subtitle="Marca e medida são opcionais"
      >
        {draft ? (
          <View style={{ gap: 13 }}>
            <View>
              <Label>Marca</Label>
              <Row style={{ gap: 7, marginTop: 8, flexWrap: "wrap", justifyContent: "flex-start" }}>
                {(draft.def.brands ?? []).map((b) => (
                  <Chip
                    key={b}
                    label={b}
                    active={draft.brand === b}
                    onPress={() =>
                      setDraft({ ...draft, brand: draft.brand === b ? "" : b })
                    }
                    small
                  />
                ))}
              </Row>
              <Field
                value={draft.brand}
                onChangeText={(v) => setDraft({ ...draft, brand: v })}
                placeholder="Ou digite a marca"
                style={{ marginTop: 8 }}
              />
            </View>
            {draft.def.tire ? (
              <View>
                <Label>Medida do pneu</Label>
                <Row style={{ gap: 8, marginTop: 8, flexWrap: "wrap", justifyContent: "flex-start" }}>
                  {[modelInfo?.front, modelInfo?.rear]
                    .filter((x): x is string => !!x)
                    .map((s) => (
                      <Chip
                        key={s}
                        label={s}
                        active={draft.model === s}
                        onPress={() => setDraft({ ...draft, model: draft.model === s ? "" : s })}
                        small
                      />
                    ))}
                </Row>
              </View>
            ) : null}
            <Field
              label={draft.def.tire ? "Medida / modelo" : "Modelo / referência (opcional)"}
              value={draft.model}
              onChangeText={(v) => setDraft({ ...draft, model: v })}
              placeholder={draft.def.tire ? "Ex.: 90/90-18" : "Opcional"}
            />
            <Row style={{ gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Field
                  label="Última troca (km)"
                  value={draft.lastKm}
                  onChangeText={(v) => setDraft({ ...draft, lastKm: v })}
                  keyboardType="number-pad"
                />
              </View>
              <View style={{ flex: 1 }}>
                <Field
                  label="Troca a cada (km)"
                  value={draft.intervalKm}
                  onChangeText={(v) => setDraft({ ...draft, intervalKm: v })}
                  keyboardType="number-pad"
                />
              </View>
            </Row>
            <Row style={{ gap: 8, flexWrap: "wrap", justifyContent: "flex-start" }}>
              {(draft.def.kmRange ? [draft.def.kmRange[0], draft.def.kmRange[1]] : []).map((km) => (
                <Chip
                  key={km}
                  label={`${num(km)} km`}
                  active={draft.intervalKm === String(km)}
                  onPress={() => setDraft({ ...draft, intervalKm: String(km) })}
                  small
                />
              ))}
            </Row>
            {draft.def.note ? (
              <T size={10} color={c.muted2}>
                {draft.def.note}
              </T>
            ) : null}
            <Btn title="Adicionar peça" icon="add" onPress={savePart} />
          </View>
        ) : null}
      </Sheet>

      <Sheet
        visible={instOpen}
        onClose={() => setInstOpen(false)}
        title="Parcela da moto"
        subtitle="O app avisa antes e pergunta se você já pagou"
      >
        <View style={{ gap: 13 }}>
          <Field
            label="Valor da parcela (R$)"
            value={instForm.amount}
            onChangeText={(v) => setInstForm({ ...instForm, amount: v })}
            keyboardType="decimal-pad"
            placeholder="0,00"
          />
          <Row style={{ gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Field
                label="Total de parcelas"
                value={instForm.total}
                onChangeText={(v) => setInstForm({ ...instForm, total: v })}
                keyboardType="number-pad"
                placeholder="36"
              />
            </View>
            <View style={{ flex: 1 }}>
              <Field
                label="Já pagas"
                value={instForm.paid}
                onChangeText={(v) => setInstForm({ ...instForm, paid: v })}
                keyboardType="number-pad"
                placeholder="0"
              />
            </View>
          </Row>
          <Row style={{ gap: 6, flexWrap: "wrap", justifyContent: "flex-start" }}>
            {[12, 24, 36, 48].map((n) => (
              <Chip
                key={n}
                label={`${n}x`}
                active={instForm.total === String(n)}
                onPress={() => setInstForm({ ...instForm, total: String(n) })}
                small
              />
            ))}
          </Row>
          <Field
            label="Dia do vencimento"
            value={instForm.day}
            onChangeText={(v) => setInstForm({ ...instForm, day: v })}
            keyboardType="number-pad"
            placeholder="10"
          />
          <Row style={{ gap: 6, flexWrap: "wrap", justifyContent: "flex-start" }}>
            {[5, 10, 15, 20, 25].map((d) => (
              <Chip
                key={d}
                label={`Dia ${d}`}
                active={instForm.day === String(d)}
                onPress={() => setInstForm({ ...instForm, day: String(d) })}
                small
              />
            ))}
          </Row>
          <T size={10} color={c.muted2}>
            A cada mês pago, o app soma uma parcela e recalcula quantas faltam.
          </T>

          {instPreview ? (
            <View
              style={{
                backgroundColor: c.panel2,
                borderRadius: 14,
                borderWidth: 1,
                borderColor: c.line,
                padding: 12,
                gap: 9,
              }}
            >
              <Row>
                <Label>Resumo do financiamento</Label>
                <Badge
                  text={instPreview.remaining === 0 ? "Quitado" : `${instPreview.total}x`}
                  color={instPreview.remaining === 0 ? c.accent : c.muted}
                />
              </Row>
              <Row style={{ gap: 8, alignItems: "stretch" }}>
                <View style={{ flex: 1 }}>
                  <T size={8.5} color={c.muted2} style={{ letterSpacing: 0.5 }}>
                    JÁ PAGO
                  </T>
                  <T size={16} weight="displayBold" color={c.accent} style={{ marginTop: 2 }}>
                    {money(instPreview.paidValue)}
                  </T>
                  <T size={9} color={c.muted2} style={{ marginTop: 1 }}>
                    {instPreview.paid} parcela{instPreview.paid === 1 ? "" : "s"}
                  </T>
                </View>
                <View style={{ width: 1, backgroundColor: c.line }} />
                <View style={{ flex: 1 }}>
                  <T size={8.5} color={c.muted2} style={{ letterSpacing: 0.5 }}>
                    FALTA PAGAR
                  </T>
                  <T size={16} weight="displayBold" style={{ marginTop: 2 }}>
                    {money(instPreview.remainingValue)}
                  </T>
                  <T size={9} color={c.muted2} style={{ marginTop: 1 }}>
                    {instPreview.remaining} parcela{instPreview.remaining === 1 ? "" : "s"}
                  </T>
                </View>
              </Row>
              <T size={9.5} color={c.muted2}>
                Total de {money(instPreview.totalValue)} em {instPreview.total} parcelas de{" "}
                {money(instPreview.totalValue / instPreview.total)}.
              </T>
            </View>
          ) : null}

          <Btn title="Salvar parcela" icon="checkmark" onPress={saveInst} />
        </View>
      </Sheet>

      <Sheet
        visible={timeOpen}
        onClose={() => {
          setTimeOpen(false);
          setTimeEditing(null);
        }}
        title={timeEditing ? "Editar manutenção" : "Manutenção por tempo"}
        subtitle="Para óleo e revisões que vencem pelo calendário"
      >
        <View style={{ gap: 14 }}>
          <View>
            <Label>O que vence</Label>
            <Row style={{ gap: 7, marginTop: 8, flexWrap: "wrap", justifyContent: "flex-start" }}>
              {TIME_SUGGESTIONS.map((s) => (
                <Chip
                  key={s.name}
                  label={s.name}
                  active={timeForm.name === s.name}
                  onPress={() =>
                    setTimeForm({
                      ...timeForm,
                      name: s.name,
                      intervalMonths: String(s.months),
                      key: s.key,
                    })
                  }
                  small
                />
              ))}
            </Row>
            <Field
              value={timeForm.name}
              onChangeText={(v) => setTimeForm({ ...timeForm, name: v, key: "" })}
              placeholder="Ou descreva a manutenção"
              style={{ marginTop: 8 }}
            />
          </View>

          <Row style={{ gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Field
                label="A cada (meses)"
                value={timeForm.intervalMonths}
                onChangeText={(v) => setTimeForm({ ...timeForm, intervalMonths: v })}
                keyboardType="number-pad"
              />
            </View>
            <View style={{ flex: 1 }}>
              <Field
                label="Última vez"
                value={timeForm.lastDate}
                onChangeText={(v) => setTimeForm({ ...timeForm, lastDate: v })}
                placeholder="DD/MM/AAAA"
                keyboardType="numbers-and-punctuation"
              />
            </View>
          </Row>

          <Row style={{ gap: 7, flexWrap: "wrap", justifyContent: "flex-start" }}>
            {[3, 6, 12, 24].map((m) => (
              <Chip
                key={m}
                label={`${m} meses`}
                active={timeForm.intervalMonths === String(m)}
                onPress={() => setTimeForm({ ...timeForm, intervalMonths: String(m) })}
                small
              />
            ))}
            <Chip
              label="Hoje"
              onPress={() => setTimeForm({ ...timeForm, lastDate: formatDate(todayIso()) })}
              small
            />
          </Row>

          <T size={10} color={c.muted2} style={{ lineHeight: 15 }}>
            Se a última troca foi há mais tempo, coloque a data real. O app calcula a próxima e avisa
            7 dias antes.
          </T>

          <Btn
            title={timeEditing ? "Salvar manutenção" : "Adicionar manutenção"}
            icon="checkmark"
            onPress={saveTime}
          />
          {timeEditing ? (
            <Btn
              title="Apagar manutenção"
              icon="trash-outline"
              variant="danger"
              small
              onPress={() => void confirmRemoveTime(timeEditing)}
            />
          ) : null}
        </View>
      </Sheet>
    </Screen>
  );
}
