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
import {
  DocScanError,
  cleanDocFields,
  docFieldCount,
  docFieldSummary,
  pickPdf,
  pickPhoto,
  scanDocument,
} from "@/lib/docScan";
import type { DocFields, DocKind, VehicleDoc } from "@/lib/types";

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
  fields: DocFields;
};

const blankForm = (): Form => ({
  kind: "crlv",
  name: "CRLV",
  dueDate: "",
  amount: "",
  note: "",
  fields: {},
});

type ScanSource = "pdf" | "library" | "camera";

export default function Documentos() {
  const { state, vehicle, addDoc, updateDoc, removeDoc } = useStore();
  const { c } = useTheme();
  const { show } = useToast();
  const { confirm } = useConfirm();

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<VehicleDoc | null>(null);
  const [form, setForm] = useState<Form>(blankForm());
  const [showFields, setShowFields] = useState(false);
  const [scanned, setScanned] = useState(false);
  const [scanning, setScanning] = useState<ScanSource | null>(null);

  const docs = useMemo(
    () =>
      state.docs
        .filter((d) => d.vehicleId === vehicle.id)
        .sort((a, b) => {
          if (!a.dueDate) return 1;
          if (!b.dueDate) return -1;
          return a.dueDate.localeCompare(b.dueDate);
        }),
    [state.docs, vehicle.id]
  );

  const late = docs.filter((d) => (dueInfo(d.dueDate)?.days ?? 0) < 0);
  const next = docs.find((d) => (dueInfo(d.dueDate)?.days ?? -1) >= 0) ?? null;
  const nextInfo = next ? dueInfo(next.dueDate) : null;

  const openNew = () => {
    setEditing(null);
    setScanned(false);
    setShowFields(false);
    setForm(blankForm());
    setOpen(true);
  };

  const openEdit = (doc: VehicleDoc) => {
    setEditing(doc);
    setScanned(false);
    setShowFields(docFieldCount(doc.fields) > 0);
    setForm({
      kind: doc.kind,
      name: doc.name,
      dueDate: doc.dueDate ? formatDate(doc.dueDate) : "",
      amount: doc.amount ? String(doc.amount).replace(".", ",") : "",
      note: doc.note ?? "",
      fields: { ...(doc.fields ?? {}) },
    });
    setOpen(true);
  };

  const chooseKind = (kind: DocKind) => {
    const label = kindOf(kind).label;
    const isDefault = KINDS.some((k) => k.label === form.name) || !form.name.trim();
    setForm({ ...form, kind, name: isDefault ? label : form.name });
  };

  const setField = (key: keyof DocFields, value: string) =>
    setForm((f) => ({ ...f, fields: { ...f.fields, [key]: value } }));

  const runScan = async (source: ScanSource) => {
    if (scanning) return;
    setScanning(source);
    try {
      const file = source === "pdf" ? await pickPdf() : await pickPhoto(source);
      if (!file) return;

      const res = await scanDocument(file);
      const count = docFieldCount(res.fields);

      setEditing(null);
      setScanned(true);
      setShowFields(true);
      setForm({
        kind: res.kind === "outro" ? "crlv" : res.kind,
        name: res.name || kindOf(res.kind).label,
        dueDate: res.dueDate ? formatDate(res.dueDate) : "",
        amount: "",
        note: "",
        fields: res.fields,
      });
      setOpen(true);

      show(
        count >= 4
          ? "Dados lidos. Confira antes de salvar."
          : `Li ${count} campo${count === 1 ? "" : "s"}. Complete o que faltar.`
      );
    } catch (err) {
      show(
        err instanceof DocScanError ? err.message : "Não consegui ler o documento.",
        "alert-circle"
      );
    } finally {
      setScanning(null);
    }
  };

  const save = () => {
    const name = form.name.trim();
    if (!name) {
      show("Dê um nome para o documento.", "alert-circle");
      return;
    }

    const dueDate = form.dueDate.trim() ? parseDateInput(form.dueDate) ?? "" : "";
    if (form.dueDate.trim() && !dueDate) {
      show("Informe o vencimento no formato DD/MM/AAAA.", "alert-circle");
      return;
    }

    const amount = form.amount.trim() ? parseAmount(form.amount) : 0;
    if (form.amount.trim() && (!Number.isFinite(amount) || amount < 0)) {
      show("Valor inválido.", "alert-circle");
      return;
    }

    const fields = cleanDocFields(form.fields);

    if (editing) {
      updateDoc(editing.id, {
        kind: form.kind,
        name,
        dueDate,
        amount: amount > 0 ? amount : undefined,
        note: form.note,
        fields,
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
        fields,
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
      message: doc.dueDate
        ? `${doc.name} · vencimento ${formatDate(doc.dueDate)}.`
        : `${doc.name} · sem vencimento.`,
      confirmLabel: "Apagar",
      tone: "danger",
      icon: "trash-outline",
    });
    if (!ok) return;
    removeDoc(doc.id);
    show("Documento apagado.");
  };

  const clearFields = () => {
    setForm((f) => ({ ...f, fields: {} }));
    setScanned(false);
    show("Dados do documento limpos.");
  };

  const fieldCount = docFieldCount(form.fields);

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
                Nenhum vencimento cadastrado. Envie o documento ou informe a data.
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

      <Card style={{ marginTop: 12 }}>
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
              <Ionicons name="scan-outline" size={19} color={c.accent} />
            </View>
            <View style={{ flex: 1, paddingRight: 8 }}>
              <T size={13} weight="semi">
                Preencher pelo documento
              </T>
              <T size={10} color={c.muted2} style={{ marginTop: 2, lineHeight: 15 }}>
                Envie o PDF ou uma foto. O app lê RENAVAM, placa, chassi, marca e ano.
              </T>
            </View>
          </View>
        </Row>
        <Row style={{ gap: 8, marginTop: 12 }}>
          <Btn
            title="PDF"
            icon="document-attach-outline"
            variant="soft"
            small
            loading={scanning === "pdf"}
            disabled={scanning !== null}
            onPress={() => void runScan("pdf")}
            style={{ flex: 1 }}
          />
          <Btn
            title="Galeria"
            icon="images-outline"
            variant="soft"
            small
            loading={scanning === "library"}
            disabled={scanning !== null}
            onPress={() => void runScan("library")}
            style={{ flex: 1 }}
          />
          <Btn
            title="Câmera"
            icon="camera-outline"
            variant="soft"
            small
            loading={scanning === "camera"}
            disabled={scanning !== null}
            onPress={() => void runScan("camera")}
            style={{ flex: 1 }}
          />
        </Row>
        <T size={9.5} color={c.muted2} style={{ marginTop: 9, lineHeight: 14 }}>
          O arquivo é enviado só para ler os dados e não fica guardado. Nada é salvo sem você
          confirmar.
        </T>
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
          const summary = docFieldSummary(doc.fields);
          return (
            <Card key={doc.id} style={{ marginTop: 10 }}>
              <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 11 }}>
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
                <View style={{ flex: 1 }}>
                  <Row style={{ gap: 8, alignItems: "flex-start" }}>
                    <T size={13} weight="semi" numberOfLines={2} style={{ flex: 1 }}>
                      {doc.name}
                    </T>
                    <Badge text={info?.label ?? "Sem data"} color={tint} />
                  </Row>
                  <T size={10} color={c.muted2} numberOfLines={1} style={{ marginTop: 3 }}>
                    {k.label}
                    {doc.dueDate ? ` · vence ${formatDate(doc.dueDate)}` : " · sem vencimento"}
                    {doc.amount ? ` · ${money(doc.amount)}` : ""}
                  </T>
                </View>
              </View>

              {summary ? (
                <View style={{ marginTop: 9, gap: 3 }}>
                  <T size={10} color={c.muted} numberOfLines={1}>
                    {summary}
                  </T>
                  {doc.fields?.chassis ? (
                    <T size={9.5} color={c.muted2} numberOfLines={1}>
                      Chassi {doc.fields.chassis}
                    </T>
                  ) : null}
                </View>
              ) : null}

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
        subtitle={
          scanned
            ? "Dados lidos do arquivo. Confira e ajuste o que precisar."
            : "O vencimento é opcional; sem ele não há aviso."
        }
      >
        <View style={{ gap: 14 }}>
          {scanned ? (
            <Row style={{ justifyContent: "flex-start" }}>
              <Badge text="Lido do documento" color={c.accent} />
              <T size={9.5} color={c.muted2}>
                Confira antes de salvar
              </T>
            </Row>
          ) : null}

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
                label="Vencimento (opcional)"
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

          <View>
            <Row>
              <Label>Dados do documento</Label>
              <Row style={{ gap: 8 }}>
                {fieldCount > 0 ? <Badge text={`${fieldCount}`} color={c.accent} /> : null}
                <Pressable onPress={() => setShowFields((v) => !v)} hitSlop={10}>
                  <T size={10} weight="semi" color={c.accent}>
                    {showFields ? "Ocultar" : "Mostrar"}
                  </T>
                </Pressable>
              </Row>
            </Row>

            {showFields ? (
              <View style={{ gap: 12, marginTop: 10 }}>
                <Row style={{ gap: 10 }}>
                  <View style={{ flex: 1 }}>
                    <Field
                      label="RENAVAM"
                      value={form.fields.renavam ?? ""}
                      onChangeText={(v) => setField("renavam", v)}
                      placeholder="Só números"
                      keyboardType="number-pad"
                      maxLength={11}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Field
                      label="Placa"
                      value={form.fields.plate ?? ""}
                      onChangeText={(v) => setField("plate", v)}
                      placeholder="ABC1D23"
                      autoCapitalize="characters"
                      maxLength={7}
                    />
                  </View>
                </Row>

                <Field
                  label="Chassi"
                  value={form.fields.chassis ?? ""}
                  onChangeText={(v) => setField("chassis", v)}
                  placeholder="17 caracteres"
                  autoCapitalize="characters"
                  maxLength={17}
                />

                <Row style={{ gap: 10 }}>
                  <View style={{ flex: 1 }}>
                    <Field
                      label="Marca"
                      value={form.fields.brand ?? ""}
                      onChangeText={(v) => setField("brand", v)}
                      placeholder="Honda"
                      autoCapitalize="characters"
                    />
                  </View>
                  <View style={{ flex: 1.4 }}>
                    <Field
                      label="Modelo"
                      value={form.fields.model ?? ""}
                      onChangeText={(v) => setField("model", v)}
                      placeholder="CG 160 Titan"
                      autoCapitalize="characters"
                    />
                  </View>
                </Row>

                <Row style={{ gap: 10 }}>
                  <View style={{ flex: 1 }}>
                    <Field
                      label="Ano fabricação"
                      value={form.fields.yearFab ?? ""}
                      onChangeText={(v) => setField("yearFab", v)}
                      placeholder="2020"
                      keyboardType="number-pad"
                      maxLength={4}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Field
                      label="Ano modelo"
                      value={form.fields.yearModel ?? ""}
                      onChangeText={(v) => setField("yearModel", v)}
                      placeholder="2021"
                      keyboardType="number-pad"
                      maxLength={4}
                    />
                  </View>
                </Row>

                <Row style={{ gap: 10 }}>
                  <View style={{ flex: 1 }}>
                    <Field
                      label="Categoria"
                      value={form.fields.category ?? ""}
                      onChangeText={(v) => setField("category", v)}
                      placeholder="Particular"
                      autoCapitalize="characters"
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Field
                      label="Combustível"
                      value={form.fields.fuel ?? ""}
                      onChangeText={(v) => setField("fuel", v)}
                      placeholder="Gasolina"
                      autoCapitalize="characters"
                    />
                  </View>
                </Row>

                <Row style={{ gap: 10 }}>
                  <View style={{ flex: 1 }}>
                    <Field
                      label="Exercício"
                      value={form.fields.exercise ?? ""}
                      onChangeText={(v) => setField("exercise", v)}
                      placeholder="2026"
                      keyboardType="number-pad"
                      maxLength={4}
                    />
                  </View>
                  <View style={{ flex: 0.7 }}>
                    <Field
                      label="UF"
                      value={form.fields.uf ?? ""}
                      onChangeText={(v) => setField("uf", v)}
                      placeholder="SP"
                      autoCapitalize="characters"
                      maxLength={2}
                    />
                  </View>
                </Row>

                <Field
                  label="Município"
                  value={form.fields.city ?? ""}
                  onChangeText={(v) => setField("city", v)}
                  placeholder="São Paulo"
                  autoCapitalize="words"
                />

                {fieldCount > 0 ? (
                  <Btn
                    title="Limpar dados do documento"
                    icon="close-circle-outline"
                    variant="ghost"
                    small
                    onPress={clearFields}
                  />
                ) : null}
              </View>
            ) : (
              <T size={9.5} color={c.muted2} style={{ marginTop: 6 }}>
                RENAVAM, placa, chassi, marca, modelo e ano. Opcional.
              </T>
            )}
          </View>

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
