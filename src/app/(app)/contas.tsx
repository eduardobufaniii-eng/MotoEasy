import React, { useMemo, useState } from "react";
import { Alert, Pressable, View } from "react-native";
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
import { money, parseAmount } from "@/lib/format";
import type { Bill } from "@/lib/types";

const monthKey = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

const monthLabel = (d = new Date()) =>
  d.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });

const COMMON = ["Aluguel", "Água", "Luz", "Internet", "Celular", "Parcela da moto", "Outra"];

export default function Contas() {
  const { state, addBill, updateBill, removeBill, payBill, unpayBill } = useStore();
  const { c } = useTheme();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Bill | null>(null);
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [day, setDay] = useState("10");

  const month = monthKey();
  const bills = useMemo(
    () => [...state.bills].sort((a, b) => a.dueDay - b.dueDay),
    [state.bills]
  );

  const paid = bills.filter((b) => b.paidMonth === month);
  const unpaid = bills.filter((b) => b.paidMonth !== month);
  const total = bills.reduce((a, b) => a + b.amount, 0);
  const totalPaid = paid.reduce((a, b) => a + b.amount, 0);
  const totalOpen = unpaid.reduce((a, b) => a + b.amount, 0);
  const today = new Date().getDate();

  const openNew = () => {
    setEditing(null);
    setName("");
    setAmount("");
    setDay("10");
    setOpen(true);
  };

  const openEdit = (b: Bill) => {
    setEditing(b);
    setName(b.name);
    setAmount(String(b.amount).replace(".", ","));
    setDay(String(b.dueDay));
    setOpen(true);
  };

  const save = () => {
    const value = parseAmount(amount);
    if (!name.trim()) return;
    if (!Number.isFinite(value) || value <= 0) return;
    const dueDay = Math.min(28, Math.max(1, Math.round(parseAmount(day) || 10)));
    if (editing) updateBill(editing.id, { name: name.trim(), amount: value, dueDay });
    else addBill({ name, amount: value, dueDay });
    setOpen(false);
  };

  const confirmRemove = (b: Bill) => {
    Alert.alert("Apagar conta", `${b.name} · ${money(b.amount)}`, [
      { text: "cancelar", style: "cancel" },
      { text: "apagar", style: "destructive", onPress: () => removeBill(b.id) },
    ]);
  };

  return (
    <Screen>
      <PageHeader
        title="Contas fixas"
        subtitle={monthLabel()}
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
        <Label>Total do mês</Label>
        <T size={32} weight="displayHeavy" style={{ letterSpacing: -1.2, marginTop: 3 }}>
          {money(total)}
        </T>
        <Row style={{ marginTop: 10 }}>
          <T size={11} color={c.muted}>
            pago {money(totalPaid)}
          </T>
          <T size={11} weight="semi" color={totalOpen > 0 ? c.amber : c.accent}>
            falta {money(totalOpen)}
          </T>
        </Row>
      </Card>

      {bills.length === 0 ? (
        <Card style={{ marginTop: 12 }}>
          <Empty
            text="nenhuma conta fixa ainda. cadastra aluguel, água, luz e o app te lembra todo mês."
            icon="receipt-outline"
          />
          <Btn title="Adicionar primeira conta" icon="add" onPress={openNew} />
        </Card>
      ) : (
        <>
          {unpaid.length > 0 ? (
            <View style={{ marginTop: 16 }}>
              <Label>Para pagar</Label>
              {unpaid.map((b) => {
                const late = b.dueDay < today;
                return (
                  <Card key={b.id} style={{ marginTop: 10 }}>
                    <Row>
                      <View style={{ flex: 1, paddingRight: 10 }}>
                        <Row style={{ justifyContent: "flex-start", gap: 8 }}>
                          <T size={14} weight="semi">
                            {b.name}
                          </T>
                          {late ? <Badge text="atrasada" color={c.red} /> : null}
                        </Row>
                        <T size={11} color={c.muted} style={{ marginTop: 3 }}>
                          vence dia {b.dueDay} · {money(b.amount)}
                        </T>
                      </View>
                      <Btn
                        title="Paguei"
                        icon="checkmark"
                        small
                        variant="soft"
                        onPress={() => payBill(b.id)}
                      />
                    </Row>
                    <Row style={{ marginTop: 10, gap: 8, justifyContent: "flex-start" }}>
                      <Btn
                        title="Editar"
                        icon="create-outline"
                        small
                        variant="ghost"
                        onPress={() => openEdit(b)}
                      />
                      <Btn
                        title="Apagar"
                        icon="trash-outline"
                        small
                        variant="danger"
                        onPress={() => confirmRemove(b)}
                      />
                    </Row>
                  </Card>
                );
              })}
            </View>
          ) : null}

          {paid.length > 0 ? (
            <View style={{ marginTop: 16 }}>
              <Label>Pagas neste mês</Label>
              {paid.map((b) => (
                <Card key={b.id} style={{ marginTop: 10 }}>
                  <Row>
                    <View style={{ flex: 1 }}>
                      <T size={14} weight="semi" color={c.muted}>
                        {b.name}
                      </T>
                      <T size={11} color={c.muted2} style={{ marginTop: 3 }}>
                        {money(b.amount)} · paga
                      </T>
                    </View>
                    <Btn
                      title="Desfazer"
                      icon="arrow-undo-outline"
                      small
                      variant="ghost"
                      onPress={() => unpayBill(b.id)}
                    />
                  </Row>
                </Card>
              ))}
            </View>
          ) : null}

          <T size={10.5} color={c.muted2} style={{ marginTop: 16, lineHeight: 16 }}>
            ao marcar “paguei”, o valor entra sozinho nos gastos do mês na categoria Contas. se
            desfizer, o lançamento também sai.
          </T>
        </>
      )}

      <Sheet
        visible={open}
        onClose={() => setOpen(false)}
        title={editing ? "Editar conta" : "Nova conta fixa"}
        subtitle="o app avisa todo mês no dia do vencimento"
      >
        <View style={{ gap: 13 }}>
          <View>
            <Label>Nome da conta</Label>
            <Row style={{ gap: 7, marginTop: 8, flexWrap: "wrap", justifyContent: "flex-start" }}>
              {COMMON.map((n) => (
                <Chip
                  key={n}
                  label={n}
                  active={name === n}
                  onPress={() => setName(n === "Outra" ? "" : n)}
                  small
                />
              ))}
            </Row>
            <Field
              value={name}
              onChangeText={setName}
              placeholder="ex: aluguel"
              style={{ marginTop: 8 }}
            />
          </View>
          <Field
            label="Valor (R$)"
            value={amount}
            onChangeText={setAmount}
            keyboardType="decimal-pad"
            placeholder="0,00"
          />
          <View>
            <Field
              label="Dia do vencimento"
              value={day}
              onChangeText={setDay}
              keyboardType="number-pad"
              placeholder="10"
            />
            <Row style={{ gap: 6, marginTop: 8, flexWrap: "wrap", justifyContent: "flex-start" }}>
              {[5, 10, 15, 20, 25].map((d) => (
                <Chip
                  key={d}
                  label={`dia ${d}`}
                  active={day === String(d)}
                  onPress={() => setDay(String(d))}
                  small
                />
              ))}
            </Row>
          </View>
          <Btn title={editing ? "Salvar" : "Adicionar conta"} icon="checkmark" onPress={save} />
        </View>
      </Sheet>
    </Screen>
  );
}
