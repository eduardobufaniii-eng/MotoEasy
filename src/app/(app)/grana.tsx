import React, { useMemo, useState } from "react";
import { Pressable, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import {
  Btn,
  Card,
  Chip,
  Empty,
  Label,
  PageHeader,
  Row,
  Screen,
  T,
} from "@/components/ui";
import { TxRow } from "@/components/TxRow";
import { TxSheet } from "@/components/TxSheet";
import { ReserveCard } from "@/components/ReserveCard";
import { useStore } from "@/lib/store";
import { useTheme } from "@/lib/theme";
import { useConfirm } from "@/components/Confirm";
import { monthStats } from "@/lib/stats";
import { keyOf, money, num } from "@/lib/format";
import type { Tx, TxType } from "@/lib/types";

type Filter = "all" | "in" | "out";

const dayTitle = (key: string) => {
  const today = keyOf(new Date());
  const y = new Date();
  y.setDate(y.getDate() - 1);
  const yesterday = keyOf(y);
  if (key === today) return "Hoje";
  if (key === yesterday) return "Ontem";
  const [y2, m, d] = key.split("-");
  const date = new Date(Number(y2), Number(m) - 1, Number(d));
  return date.toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit" });
};

export default function Grana() {
  const { state, removeTx } = useStore();
  const { c } = useTheme();
  const { confirm } = useConfirm();
  const params = useLocalSearchParams<{ novo?: string }>();
  const initialType: TxType = params.novo === "out" ? "out" : "in";
  const [filter, setFilter] = useState<Filter>("all");
  const [expanded, setExpanded] = useState(false);
  const [sheet, setSheet] = useState(params.novo === "in" || params.novo === "out");
  const [editing, setEditing] = useState<Tx | null>(null);
  const personal = state.settings.mode === "pessoal";
  const sheetType: TxType = editing?.type ?? initialType;

  const month = monthStats(state);

  const filtered = useMemo(
    () => state.tx.filter((t) => (filter === "all" ? true : t.type === filter)),
    [state.tx, filter]
  );
  const total = filtered.length;

  const groups = useMemo(() => {
    const list = expanded ? filtered : filtered.slice(0, 3);
    const out: { key: string; net: number; items: Tx[] }[] = [];
    for (const t of list) {
      const k = keyOf(t.ts);
      let g = out.find((x) => x.key === k);
      if (!g) {
        g = { key: k, net: 0, items: [] };
        out.push(g);
      }
      g.items.push(t);
      g.net += t.type === "in" ? t.amount : -t.amount;
    }
    return out;
  }, [filtered, expanded]);

  const confirmDelete = async (t: Tx) => {
    const ok = await confirm({
      title: "Apagar lançamento?",
      message: `${t.tag} · ${money(t.amount)}`,
      confirmLabel: "Apagar",
      tone: "danger",
      icon: "trash-outline",
    });
    if (ok) removeTx(t.id);
  };

  return (
    <Screen>
      <PageHeader
        title={personal ? "Finanças" : "Grana"}
        subtitle={
          new Date()
            .toLocaleDateString("pt-BR", { month: "long", year: "numeric" })
            .replace(/^./, (s) => s.toUpperCase())
        }
        right={
          <Pressable
            onPress={() => setSheet(true)}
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
          <View>
            <Label>Sobrou no mês</Label>
            <T
              size={32}
              weight="displayHeavy"
              color={month.net < 0 ? c.red : c.text}
              style={{ letterSpacing: -1.2, marginTop: 3 }}
            >
              {month.net < 0 ? "−" : ""}
              {money(month.net)}
            </T>
          </View>
          <View style={{ alignItems: "flex-end", gap: 3 }}>
            <T size={10.5} color={c.muted}>
              + {money(month.gross)}
            </T>
            <T size={10.5} color={c.muted}>
              − {money(month.exp)}
            </T>
            {personal ? null : (
              <T size={10} color={c.muted2}>
                {num(month.km)} km
              </T>
            )}
          </View>
        </Row>
      </Card>

      <ReserveCard />

      <Row style={{ gap: 7, marginTop: 12, justifyContent: "flex-start" }}>
        <Chip label="Tudo" active={filter === "all"} onPress={() => setFilter("all")} small />
        <Chip
          label={personal ? "Entradas" : "Ganhos"}
          active={filter === "in"}
          onPress={() => setFilter("in")}
          small
        />
        <Chip label="Gastos" active={filter === "out"} onPress={() => setFilter("out")} small />
      </Row>

      {groups.length === 0 ? (
        <Card style={{ marginTop: 12 }}>
          <Empty text="Nada lançado neste filtro ainda." icon="wallet-outline" />
        </Card>
      ) : (
        <>
          {groups.map((g) => (
            <Card key={g.key} style={{ marginTop: 12 }}>
              <Row style={{ marginBottom: 2 }}>
                <Label>{dayTitle(g.key)}</Label>
                <T size={11} weight="semi" color={g.net < 0 ? c.red : c.accent}>
                  {g.net < 0 ? "−" : "+"} {money(g.net)}
                </T>
              </Row>
              {g.items.map((t, i) => (
                <TxRow
                  key={t.id}
                  tx={t}
                  last={i === g.items.length - 1}
                  onEdit={() => setEditing(t)}
                  onDelete={() => void confirmDelete(t)}
                />
              ))}
            </Card>
          ))}
          {total > 3 ? (
            <Btn
              title={expanded ? "Mostrar menos" : `Ver todos os ${total} lançamentos`}
              variant="ghost"
              onPress={() => setExpanded((v) => !v)}
              style={{ marginTop: 12 }}
            />
          ) : null}
        </>
      )}

      <TxSheet
        visible={sheet || editing !== null}
        type={sheetType}
        editTx={editing}
        personal={personal}
        onClose={() => {
          setSheet(false);
          setEditing(null);
        }}
      />
    </Screen>
  );
}
