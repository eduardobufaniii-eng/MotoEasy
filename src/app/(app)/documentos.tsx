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
import { addDays, dueInfo, formatDate, parseDateInput, todayIso } from "@/lib/dates";
import { money, parseAmount } from "@/lib/format";
import type { DocKind, VehicleDoc } from "@/lib/types";

const KINDS: {
  id: DocKind;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  hint: string;
}[] = [
  { id: "crlv", label: "CRLV", icon: "document-text-outline", hint: "Documento do veículo" },
  { id: "ipva", label: "IPVA", icon: "cash-outline", hint: "Imposto anual" },
  {
    id: "licenciamento",
    label: "Licenciamento",
    icon: "shield-checkmark-outline",
    hint: "Taxa anual do Detran",
  },
  { id: "seguro", label: "Seguro", icon: "umbrella-outline", hint: "Apólice e renovação" },
  { id: "outro", label: "Outro", icon: "document-outline", hint: "Multa, vistoria..." },
];

const kindOf = (id: DocKind) => KINDS.find((k) => k.id === id) ?? KINDS[KINDS.length - 1];

type Form = {
  kind: DocKind;
  name: string;
  dueDate: string;
  amount: string;
  note: string;
};

const blankForm = (): Form => ({
  kind: "crlv",
  name: "CRLV",
  dueDate: "",
  amount: "",
  note: "",
});

export default function Documentos() {
  const { state, vehicle, addDoc, updateDoc, removeDoc } = useStore();
  const { c } = useTheme();
  const { show } = useToast();
  const { confirm } = useConfirm();

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<VehicleDoc | null>(null);
  const [form, setForm] = useState<Form>(blankForm());

  const docs = useMemo(
    () =>
      state.docs
        .filter((d) => d.vehicleId === vehicle.id)
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate)),
    [state.docs, vehicle.id]
  );

  const late = docs.filter((d) => (dueInfo(d.dueDate)?.days ?? 0) < 0);
  const next = docs.find((d) => (dueInfo(d.dueDate)?.days ?? -1) >= 0) ?? null;
  const nextInfo = next ? dueInfo(next.dueDate) : null;

  const openNew = () => {
    setEditing(null);
    setForm(blankForm());
    setOpen(true);
  };

  const openEdit = (doc: VehicleDoc) => {
    setEditing(doc);
    setForm({
      kind: doc.kind,
      name: doc.name,
      dueDate: formatDate(doc.dueDate),
      amount: doc.amount ? String(doc.amount).replace(".", ",") : "",
      note: doc.note ?? "",
    });
    setOpen(true);
  };

  const chooseKind = (kind: DocKind) => {
    const label = kindOf(kind).label;
    const isDefault = KINDS.some((k) => k.label === form.name) || !form.name.trim();
    setForm({ ...form, kind, name: isDefault ? label : form.name });
  };

  const save = () => {
    const name = form.name.trim();
    if (!name) {
      show("Dê um nome para o documento.", "alert-circle");
      return;
    }
    const dueDate = parseDateInput(form.dueDate);
    if (!dueDate) {
      show("Informe o vencimento no formato DD/MM/AAAA.", "alert-circle");
      return;
    }
    const amount = form.amount.trim() ? parseAmount(form.amount) : 0;
    if (form.amount.trim() && (!Number.isFinite(amount) || amount < 0)) {
      show("Valor inválido.", "alert-circle");
      return;
    }
    if (editing) {
      updateDoc(editing.id, {
        kind: form.kind,
        name,
        dueDate,
        amount: amount > 0 ? amount : undefined,
        note: form.note,
      });
      show("Documento atualizado.");
    } else {
      addDoc({
        vehicleId: vehicle.id,
        kind: form.kind,
        name,
        dueDate,
        amount: amount > 0 ? amount : undefined,
        note: form.note,
      });
      show("Documento adicionado.");
    }
    setOpen(false);
    setEditing(null);
  };

  const confirmDelete = async (doc: VehicleDoc) => {
    setOpen(false);
    const ok = await confirm({
      title: "Apagar documento?",
      message: `${doc.name} · vencimento ${formatDate(doc.dueDate)}.`,
      confirmLabel: "Apagar",
      tone: "danger",
      icon: "trash-outline",
    });
    if (!ok) return;
    removeDoc(doc.id);
    show("Documento apagado.");
  };

  return (
    <Screen>
      <PageHeader
        title="Documentos"
        subtitle={`Vencimentos da ${vehicle.alias}`}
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
            <Label>Próximo vencimento</Label>
            {next && nextInfo ? (
              <>
                <T size={20} weight="displayBold" style={{ marginTop: 4 }} numberOfLines={1}>
                  {next.name}
                </T>
                <T
                  size={11.5}
                  weight="semi"
                  color={nextInfo.tone === "late" ? c.red : nextInfo.tone === "soon" ? c.amber : c.accent}
                  style={{ marginTop: 3 }}
                >
                  {formatDate(next.dueDate)} · {nextInfo.label}
                </T>
              </>
            ) : (
              <T size={13} color={c.muted} style={{ marginTop: 6, lineHeight: 19 }}>
                Nenhum vencimento cadastrado. Comece pelo CRLV e pelo IPVA.
              </T>
            )}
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
            <Ionicons name="document-text-outline" size={22} color={c.accent} />
          </View>
        </Row>
        {late.length > 0 ? (
          <Row style={{ marginTop: 12 }}>
            <Badge
              text={`${late.length} atrasado${late.length > 1 ? "s" : ""}`}
              color={c.red}
            />
            <T size={10} color={c.muted2}>
              Regularize para evitar multa
            </T>
          </Row>
        ) : null}
      </Card>

      <Row style={{ marginTop: 14, marginBottom: 2 }}>
        <Label>Seus documentos</Label>
        <T size={10.5} color={c.muted2}>
          {docs.length} cadastrado{docs.length === 1 ? "" : "s"}
        </T>
      </Row>

      {docs.length === 0 ? (
        <Card style={{ marginTop: 8 }}>
          <Empty
            text="Cadastre CRLV, IPVA, licenciamento e seguro para receber aviso antes do vencimento."
            icon="document-text-outline"
          />
          <Btn
            title="Adicionar documento"
            icon="add"
            variant="soft"
            small
            onPress={openNew}
            style={{ marginTop: 4 }}
          />
        </Card>
      ) : (
        docs.map((doc) => {
          const info = dueInfo(doc.dueDate);
          const k = kindOf(doc.kind);
          const tint = !info ? c.muted : info.overdue ? c.red : info.days <= 30 ? c.amber : c.accent;
          return (
            <Card key={doc.id} style={{ marginTop: 10 }}>
              <Row>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 11, flex: 1 }}>
                  <View
                    style={{
                      width: 38,
                      height: 38,
                      borderRadius: 12,
                      backgroundColor: tint + "18",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Ionicons name={k.icon} size={18} color={tint} />
                  </View>
                  <View style={{ flex: 1, paddingRight: 8 }}>
                    <T size={13} weight="semi" numberOfLines={1}>
                      {doc.name}
                    </T>
                    <T size={10} color={c.muted2} numberOfLines={1}>
                      {k.label} · vence {formatDate(doc.dueDate)}
                      {doc.amount ? ` · ${money(doc.amount)}` : ""}
                    </T>
                  </View>
                </View>
                <Badge text={info?.label ?? "Sem data"} color={tint} />
              </Row>
              {doc.note ? (
                <T size={10.5} color={c.muted} style={{ marginTop: 9, lineHeight: 16 }}>
                  {doc.note}
                </T>
              ) : null}
              <Row style={{ marginTop: 10, justifyContent: "flex-end", gap: 8 }}>
                <Btn
                  title="Editar"
                  icon="create-outline"
                  small
                  variant="ghost"
                  onPress={() => openEdit(doc)}
                />
                <Btn
                  title="Apagar"
                  icon="trash-outline"
                  small
                  variant="danger"
                  onPress={() => void confirmDelete(doc)}
                />
              </Row>
            </Card>
          );
        })
      )}

      <T size={10} color={c.muted2} style={{ marginTop: 14, lineHeight: 16, textAlign: "center" }}>
        O app avisa 7 dias antes e no dia do vencimento.
      </T>

      <Sheet
        visible={open}
        onClose={() => {
          setOpen(false);
          setEditing(null);
        }}
        title={editing ? "Editar documento" : "Novo documento"}
        subtitle="Vencimento e valor são opcionais para o aviso"
      >
        <View style={{ gap: 14 }}>
          <View>
            <Label>Tipo</Label>
            <Row style={{ gap: 7, marginTop: 8, flexWrap: "wrap", justifyContent: "flex-start" }}>
              {KINDS.map((k) => (
                <Chip
                  key={k.id}
                  label={k.label}
                  active={form.kind === k.id}
                  onPress={() => chooseKind(k.id)}
                  small
                />
              ))}
            </Row>
            <T size={9.5} color={c.muted2} style={{ marginTop: 6 }}>
              {kindOf(form.kind).hint}
            </T>
          </View>

          <Field
            label="Nome"
            value={form.name}
            onChangeText={(v) => setForm({ ...form, name: v })}
            placeholder="Ex.: CRLV 2026"
          />

          <Row style={{ gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Field
                label="Vencimento"
                value={form.dueDate}
                onChangeText={(v) => setForm({ ...form, dueDate: v })}
                placeholder="DD/MM/AAAA"
                keyboardType="numbers-and-punctuation"
              />
            </View>
            <View style={{ flex: 1 }}>
              <Field
                label="Valor (R$)"
                value={form.amount}
                onChangeText={(v) => setForm({ ...form, amount: v })}
                placeholder="Opcional"
                keyboardType="decimal-pad"
              />
            </View>
          </Row>
          <Row style={{ gap: 7, justifyContent: "flex-start" }}>
            <Chip
              label="Hoje"
              active={form.dueDate === formatDate(todayIso())}
              onPress={() => setForm({ ...form, dueDate: formatDate(todayIso()) })}
              small
            />
            <Chip
              label="Daqui a 30 dias"
              onPress={() => setForm({ ...form, dueDate: formatDate(addDays(todayIso(), 30)) })}
              small
            />
          </Row>

          <Field
            label="Observação (opcional)"
            value={form.note}
            onChangeText={(v) => setForm({ ...form, note: v })}
            placeholder="Ex.: pagar no app do banco"
            maxLength={120}
          />

          <Btn
            title={editing ? "Salvar documento" : "Adicionar documento"}
            icon="checkmark"
            onPress={save}
          />
          {editing ? (
            <Btn
              title="Apagar documento"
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
