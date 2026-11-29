import React, { useMemo, useState } from "react";
import { Pressable, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import {
  Badge,
  Btn,
  Card,
  Chip,
  Empty,
  Field,
  Label,
  PageHeader,
  Row,
  Screen,
  Sheet,
  T,
} from "@/components/ui";
import { useStore } from "@/lib/store";
import { useTheme } from "@/lib/theme";
import { useToast } from "@/components/Toast";
import { useConfirm } from "@/components/Confirm";
import { formatDate, parseDateInput, todayIso } from "@/lib/dates";
import { money, num, parseAmount } from "@/lib/format";
import type { ServiceLog } from "@/lib/types";

const SUGGESTIONS = [
  "Troca de óleo",
  "Revisão geral",
  "Pneus",
  "Freios",
  "Kit relação",
  "Bateria",
  "Elétrica",
  "Outro",
];

type Form = {
  service: string;
  shop: string;
  date: string;
  km: string;
  amount: string;
  note: string;
};

const blankForm = (km: number): Form => ({
  service: "",
  shop: "",
  date: formatDate(todayIso()),
  km: String(Math.round(km)),
  amount: "",
  note: "",
});

export default function Servicos() {
  const { state, vehicle, addService, updateService, removeService } = useStore();
  const { c } = useTheme();
  const { show } = useToast();
  const { confirm } = useConfirm();

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<ServiceLog | null>(null);
  const [form, setForm] = useState<Form>(blankForm(vehicle.km));

  const services = useMemo(
    () =>
      state.services
        .filter((s) => s.vehicleId === vehicle.id)
        .sort((a, b) => b.date.localeCompare(a.date)),
    [state.services, vehicle.id]
  );

  const total = services.reduce((sum, s) => sum + s.amount, 0);
  const last = services[0] ?? null;

  const openNew = () => {
    setEditing(null);
    setForm(blankForm(vehicle.km));
    setOpen(true);
  };

  const openEdit = (service: ServiceLog) => {
    setEditing(service);
    setForm({
      service: service.service,
      shop: service.shop ?? "",
      date: formatDate(service.date),
      km: String(service.km),
      amount: service.amount ? String(service.amount).replace(".", ",") : "",
      note: service.note ?? "",
    });
    setOpen(true);
  };

  const save = () => {
    const service = form.service.trim();
    if (!service) {
      show("Informe qual serviço foi feito.", "alert-circle");
      return;
    }
    const date = parseDateInput(form.date);
    if (!date) {
      show("Informe a data no formato DD/MM/AAAA.", "alert-circle");
      return;
    }
    const km = parseAmount(form.km);
    if (!Number.isFinite(km) || km < 0) {
      show("Km inválido.", "alert-circle");
      return;
    }
    const amount = form.amount.trim() ? parseAmount(form.amount) : 0;
    if (form.amount.trim() && (!Number.isFinite(amount) || amount < 0)) {
      show("Valor inválido.", "alert-circle");
      return;
    }
    if (editing) {
      updateService(editing.id, {
        service,
        shop: form.shop,
        date,
        km,
        amount,
        note: form.note,
      });
      show("Serviço atualizado.");
    } else {
      addService({
        vehicleId: vehicle.id,
        service,
        shop: form.shop,
        date,
        km,
        amount,
        note: form.note,
      });
      show("Serviço adicionado.");
    }
    setOpen(false);
    setEditing(null);
  };

  const confirmDelete = async (service: ServiceLog) => {
    setOpen(false);
    const ok = await confirm({
      title: "Apagar serviço?",
      message: `${service.service} · ${formatDate(service.date)}${
        service.amount > 0 ? ` · ${money(service.amount)}` : ""
      }. Se ele gerou um gasto, o gasto sai junto.`,
      confirmLabel: "Apagar",
      tone: "danger",
      icon: "trash-outline",
    });
    if (!ok) return;
    removeService(service.id);
    show("Serviço apagado.");
  };

  return (
    <Screen>
      <PageHeader
        title="Serviços"
        subtitle={`Histórico da ${vehicle.alias}`}
        right={
          <Pressable
            onPress={openNew}
            style={({ pressed }) => ({
              width: 42,
              height: 42,
              borderRadius: 21,
              backgroundColor: c.accent,
              alignItems: "center",
              justifyContent: "center",
              opacity: pressed ? 0.8 : 1,
            })}
          >
            <Ionicons name="add" size={24} color="#06130B" />
          </Pressable>
        }
      />

      <Card tone="accent">
        <Row>
          <View style={{ flex: 1, paddingRight: 12 }}>
            <Label>Gasto em serviços</Label>
            <T size={30} weight="displayHeavy" style={{ letterSpacing: -1.2, marginTop: 3 }}>
              {money(total)}
            </T>
            <T size={10.5} color={c.muted} style={{ marginTop: 3 }}>
              {services.length} serviço{services.length === 1 ? "" : "s"} registrado
              {services.length === 1 ? "" : "s"}
              {last ? ` · último em ${formatDate(last.date)}` : ""}
            </T>
          </View>
          <View
            style={{
              width: 46,
              height: 46,
              borderRadius: 23,
              backgroundColor: c.accent + "18",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Ionicons name="construct-outline" size={22} color={c.accent} />
          </View>
        </Row>
      </Card>

      <Row style={{ marginTop: 14, marginBottom: 2 }}>
        <Label>Serviços feitos</Label>
        {last ? <Badge text={`${num(last.km)} km`} color={c.muted} /> : null}
      </Row>

      {services.length === 0 ? (
        <Card style={{ marginTop: 8 }}>
          <Empty
            text="Anote cada serviço com oficina, km e valor. Assim você sabe o custo real da moto e o que já foi feito."
            icon="construct-outline"
          />
          <Btn
            title="Adicionar serviço"
            icon="add"
            variant="soft"
            small
            onPress={openNew}
            style={{ marginTop: 4 }}
          />
        </Card>
      ) : (
        services.map((service) => (
          <Card key={service.id} style={{ marginTop: 10 }}>
            <Row>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 11, flex: 1 }}>
                <View
                  style={{
                    width: 38,
                    height: 38,
                    borderRadius: 12,
                    backgroundColor: c.accent + "18",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Ionicons name="construct-outline" size={18} color={c.accent} />
                </View>
                <View style={{ flex: 1, paddingRight: 8 }}>
                  <T size={13} weight="semi" numberOfLines={1}>
                    {service.service}
                  </T>
                  <T size={10} color={c.muted2} numberOfLines={1}>
                    {formatDate(service.date)} · {num(service.km)} km
                    {service.shop ? ` · ${service.shop}` : ""}
                  </T>
                </View>
              </View>
              {service.amount > 0 ? (
                <T size={13} weight="displayBold">
                  {money(service.amount)}
                </T>
              ) : null}
            </Row>
            {service.note ? (
              <T size={10.5} color={c.muted} style={{ marginTop: 9, lineHeight: 16 }}>
                {service.note}
              </T>
            ) : null}
            <Row style={{ marginTop: 10, justifyContent: "flex-end", gap: 8 }}>
              <Btn
                title="Editar"
                icon="create-outline"
                small
                variant="ghost"
                onPress={() => openEdit(service)}
              />
              <Btn
                title="Apagar"
                icon="trash-outline"
                small
                variant="danger"
                onPress={() => void confirmDelete(service)}
              />
            </Row>
          </Card>
        ))
      )}

      <T size={10} color={c.muted2} style={{ marginTop: 14, lineHeight: 16, textAlign: "center" }}>
        Serviço com valor entra sozinho como gasto de Manutenção nas Finanças.
      </T>

      <Sheet
        visible={open}
        onClose={() => {
          setOpen(false);
          setEditing(null);
        }}
        title={editing ? "Editar serviço" : "Novo serviço"}
        subtitle="Oficina, km e valor ficam no histórico"
      >
        <View style={{ gap: 14 }}>
          <View>
            <Label>O que foi feito</Label>
            <Row style={{ gap: 7, marginTop: 8, flexWrap: "wrap", justifyContent: "flex-start" }}>
              {SUGGESTIONS.map((s) => (
                <Chip
                  key={s}
                  label={s}
                  active={form.service === s}
                  onPress={() =>
                    setForm({
                      ...form,
                      service: s === "Outro" ? (form.service === "Outro" ? "" : "Outro") : s,
                    })
                  }
                  small
                />
              ))}
            </Row>
            <Field
              value={form.service}
              onChangeText={(v) => setForm({ ...form, service: v })}
              placeholder="Ou descreva o serviço"
              style={{ marginTop: 8 }}
            />
          </View>

          <Row style={{ gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Field
                label="Data"
                value={form.date}
                onChangeText={(v) => setForm({ ...form, date: v })}
                placeholder="DD/MM/AAAA"
                keyboardType="numbers-and-punctuation"
              />
            </View>
            <View style={{ flex: 1 }}>
              <Field
                label="Km"
                value={form.km}
                onChangeText={(v) => setForm({ ...form, km: v })}
                keyboardType="number-pad"
              />
            </View>
          </Row>

          <Row style={{ gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Field
                label="Valor (R$)"
                value={form.amount}
                onChangeText={(v) => setForm({ ...form, amount: v })}
                placeholder="Opcional"
                keyboardType="decimal-pad"
              />
            </View>
            <View style={{ flex: 1 }}>
              <Field
                label="Oficina"
                value={form.shop}
                onChangeText={(v) => setForm({ ...form, shop: v })}
                placeholder="Opcional"
              />
            </View>
          </Row>

          <Field
            label="Observação (opcional)"
            value={form.note}
            onChangeText={(v) => setForm({ ...form, note: v })}
            placeholder="Ex.: trocado também o filtro"
            maxLength={120}
          />

          <Btn
            title={editing ? "Salvar serviço" : "Adicionar serviço"}
            icon="checkmark"
            onPress={save}
          />
          {editing ? (
            <Btn
              title="Apagar serviço"
              icon="trash-outline"
              variant="danger"
              small
              onPress={() => void confirmDelete(editing)}
            />
          ) : null}
        </View>
      </Sheet>
    </Screen>
  );
}
