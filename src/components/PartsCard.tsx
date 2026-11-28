import React, { useState } from "react";
import { Alert, Linking, Pressable, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useStore } from "@/lib/store";
import { useTheme } from "@/lib/theme";
import {
  budgetBrandsFor,
  budgetMercadoLivreUrl,
  budgetShopeeUrl,
  mercadoLivreUrl,
  motoModelInfo,
  partDef,
  partIcon,
  partSize,
  partState,
  shopeeUrl,
  statusLabel,
} from "@/lib/parts";
import type { Part } from "@/lib/types";
import { Badge, Bar, Btn, Card, Chip, Field, Label, Row, Sheet, T } from "./ui";
import { useToast } from "./Toast";
import { parseAmount } from "@/lib/format";

function StoreBtn({
  label,
  bg,
  fg,
  onPress,
}: {
  label: string;
  bg: string;
  fg: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({
        backgroundColor: bg,
        borderRadius: 9,
        paddingHorizontal: 9,
        paddingVertical: 6,
        opacity: pressed ? 0.75 : 1,
      })}
    >
      <T size={10} weight="bold" color={fg} style={{ letterSpacing: 0.2 }}>
        {label}
      </T>
    </Pressable>
  );
}

export function PartsCard({
  limit,
  onlyUrgent,
  showLinks = true,
  onSeeAll,
}: {
  limit?: number;
  onlyUrgent?: boolean;
  showLinks?: boolean;
  onSeeAll?: () => void;
}) {
  const { state, vehicle, replacePart, updatePart, removePart } = useStore();
  const { c } = useTheme();
  const { show } = useToast();

  const [editing, setEditing] = useState<Part | null>(null);
  const [brand, setBrand] = useState("");
  const [model, setModel] = useState("");
  const [lastKm, setLastKm] = useState("");
  const [intervalKm, setIntervalKm] = useState("");

  const items = state.parts
    .filter((p) => p.vehicleId === vehicle.id)
    .map((p) => ({ p, st: partState(p, vehicle.km) }))
    .sort((a, b) => b.st.pct - a.st.pct);

  const urgent = items.filter((x) => x.st.status !== "ok");
  const base = onlyUrgent ? urgent : items;
  const list = limit ? base.slice(0, limit) : base;

  const open = (url: string) => {
    Linking.openURL(url).catch(() => show("não consegui abrir o link", "alert-circle"));
  };

  const openEdit = (p: Part) => {
    setEditing(p);
    setBrand(p.brand ?? "");
    setModel(p.model ?? "");
    setLastKm(String(p.lastKm));
    setIntervalKm(String(p.intervalKm));
  };

  const saveEdit = () => {
    if (!editing) return;
    const last = parseAmount(lastKm);
    const interval = parseAmount(intervalKm);
    if (!Number.isFinite(last) || last < 0) {
      show("km da última troca inválido", "alert-circle");
      return;
    }
    if (!Number.isFinite(interval) || interval <= 0) {
      show("intervalo de troca inválido", "alert-circle");
      return;
    }
    updatePart(editing.id, {
      name: editing.name.trim() || editing.name,
      brand: brand.trim() || null,
      model: model.trim() || null,
      lastKm: Math.round(last),
      intervalKm: Math.round(interval),
    });
    setEditing(null);
    show("peça atualizada");
  };

  if (onlyUrgent && urgent.length === 0) return null;

  const editingDef = editing ? partDef(editing.key) : null;
  const sizeChips = editingDef?.tire
    ? [motoModelInfo(vehicle)?.front, motoModelInfo(vehicle)?.rear].filter(
        (x): x is string => !!x
      )
    : [];

  return (
    <Card>
      <Row style={{ marginBottom: 4 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Label>Peças e revisões</Label>
          {urgent.length > 0 ? (
            <Badge
              text={`${urgent.length} pra trocar`}
              color={urgent.some((x) => x.st.status === "late") ? c.red : c.amber}
            />
          ) : null}
        </View>
        {onSeeAll ? (
          <Pressable onPress={onSeeAll} hitSlop={8}>
            <T size={11} weight="semi" color={c.accent}>
              ver todas
            </T>
          </Pressable>
        ) : null}
      </Row>

      {list.length === 0 ? (
        <T size={12} color={c.muted} style={{ marginTop: 10, lineHeight: 18 }}>
          {onlyUrgent
            ? "nenhuma peça acompanhada ainda."
            : "nenhuma peça acompanhada. toca em “adicionar peça” e escolhe na lista — já vem com a média de troca."}
        </T>
      ) : (
        list.map(({ p, st }, i) => {
          const tint = st.status === "late" ? c.red : st.status === "soon" ? c.amber : c.accent;
          const urgentPart = st.status !== "ok";
          const size = partSize(p, vehicle);
          const details = [p.brand, size].filter(Boolean).join(" · ");
          return (
            <View
              key={p.id}
              style={{
                paddingTop: 12,
                marginTop: i === 0 ? 6 : 0,
                borderTopWidth: i === 0 ? 0 : 1,
                borderColor: c.line,
              }}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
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
                  <Ionicons name={partIcon(p.category) as any} size={16} color={tint} />
                </View>
                <View style={{ flex: 1 }}>
                  <T size={12.5} weight="semi" numberOfLines={1}>
                    {p.name}
                  </T>
                  {details ? (
                    <T size={9.5} color={c.muted2} numberOfLines={1}>
                      {details}
                    </T>
                  ) : null}
                  <T size={10.5} weight="semi" color={tint}>
                    {statusLabel(st.status, st.remaining)}
                  </T>
                </View>
                <Pressable onPress={() => openEdit(p)} hitSlop={8} style={{ padding: 4 }}>
                  <Ionicons name="create-outline" size={15} color={c.muted} />
                </Pressable>
                <T size={10} color={c.muted2}>
                  {Math.round(st.pct * 100)}%
                </T>
              </View>

              <View style={{ marginTop: 9 }}>
                <Bar pct={st.pct} color={tint} height={5} />
              </View>

              {showLinks ? (
                <Row style={{ marginTop: 10, justifyContent: "flex-start", gap: 8 }}>
                  {urgentPart ? (
                    <>
                      <StoreBtn
                        label="Mercado Livre"
                        bg="#FFE600"
                        fg="#1B1B1B"
                        onPress={() => open(mercadoLivreUrl(p, vehicle))}
                      />
                      <StoreBtn
                        label="Shopee"
                        bg="#EE4D2D"
                        fg="#FFFFFF"
                        onPress={() => open(shopeeUrl(p, vehicle))}
                      />
                    </>
                  ) : null}
                  <Pressable
                    onPress={() =>
                      Alert.alert(
                        "Troquei essa peça",
                        `Marcar "${p.name}" como trocada agora, com ${vehicle.km.toLocaleString("pt-BR")} km?`,
                        [
                          { text: "cancelar", style: "cancel" },
                          {
                            text: "troquei",
                            onPress: () => {
                              replacePart(p.id);
                              show("peça marcada como trocada");
                            },
                          },
                        ]
                      )
                    }
                    hitSlop={6}
                    style={({ pressed }) => ({
                      marginLeft: "auto",
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 4,
                      opacity: pressed ? 0.6 : 1,
                    })}
                  >
                    <Ionicons name="checkmark-circle-outline" size={13} color={c.muted} />
                    <T size={10} weight="semi" color={c.muted}>
                      troquei
                    </T>
                  </Pressable>
                </Row>
              ) : null}

              {showLinks && urgentPart ? (
                <Row style={{ marginTop: 8, justifyContent: "flex-start", gap: 10 }}>
                  <T size={9.5} color={c.muted2}>
                    mais em conta:
                  </T>
                  <Pressable onPress={() => open(budgetMercadoLivreUrl(p, vehicle))} hitSlop={6}>
                    <T size={9.5} weight="semi" color={c.accent}>
                      Mercado Livre
                    </T>
                  </Pressable>
                  <Pressable onPress={() => open(budgetShopeeUrl(p, vehicle))} hitSlop={6}>
                    <T size={9.5} weight="semi" color={c.accent}>
                      Shopee
                    </T>
                  </Pressable>
                  {budgetBrandsFor(p.key).length > 0 ? (
                    <T size={9.5} color={c.muted2} numberOfLines={1} style={{ flex: 1 }}>
                      {budgetBrandsFor(p.key).slice(0, 3).join(" · ")}
                    </T>
                  ) : null}
                </Row>
              ) : null}
            </View>
          );
        })
      )}

      <Sheet
        visible={!!editing}
        onClose={() => setEditing(null)}
        title="Editar peça"
        subtitle="marca, medida e quilometragem"
      >
        {editing ? (
          <View style={{ gap: 13 }}>
            <Field
              label="Peça"
              value={editing.name}
              onChangeText={(v) => setEditing({ ...editing, name: v })}
            />
            <View>
              <Label>Marca</Label>
              <Row style={{ gap: 8, marginTop: 8, flexWrap: "wrap", justifyContent: "flex-start" }}>
                {(editingDef?.brands ?? []).map((b) => (
                  <Chip
                    key={b}
                    label={b}
                    active={brand === b}
                    onPress={() => setBrand(brand === b ? "" : b)}
                    small
                  />
                ))}
              </Row>
              <Field
                value={brand}
                onChangeText={setBrand}
                placeholder="ou digite a marca"
                style={{ marginTop: 8 }}
              />
            </View>
            {sizeChips.length > 0 ? (
              <View>
                <Label>Medida</Label>
                <Row style={{ gap: 8, marginTop: 8, flexWrap: "wrap", justifyContent: "flex-start" }}>
                  {sizeChips.map((s) => (
                    <Chip
                      key={s}
                      label={s}
                      active={model === s}
                      onPress={() => setModel(model === s ? "" : s)}
                      small
                    />
                  ))}
                </Row>
              </View>
            ) : null}
            <Field
              label={sizeChips.length > 0 ? "Medida / modelo" : "Modelo / referência"}
              value={model}
              onChangeText={setModel}
              placeholder={editingDef?.tire ? "ex: 90/90-18" : "opcional"}
            />
            <Row style={{ gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Field
                  label="Última troca (km)"
                  value={lastKm}
                  onChangeText={setLastKm}
                  keyboardType="number-pad"
                />
              </View>
              <View style={{ flex: 1 }}>
                <Field
                  label="Troca a cada (km)"
                  value={intervalKm}
                  onChangeText={setIntervalKm}
                  keyboardType="number-pad"
                />
              </View>
            </Row>
            {editingDef?.kmRange ? (
              <T size={10} color={c.muted2}>
                média de troca: {editingDef.kmRange[0].toLocaleString("pt-BR")} a{" "}
                {editingDef.kmRange[1].toLocaleString("pt-BR")} km
              </T>
            ) : null}
            {partState(editing, vehicle.km).used > editing.intervalKm * 3 ? (
              <Card style={{ backgroundColor: c.panel2 }}>
                <T size={10.5} color={c.muted} style={{ lineHeight: 16 }}>
                  a contagem dessa peça tá muito atrasada. se você não lembra a última troca, pode
                  recomeçar a contagem a partir do km de agora.
                </T>
                <Btn
                  title="Recomeçar contagem de agora"
                  icon="refresh-outline"
                  small
                  variant="ghost"
                  style={{ marginTop: 10 }}
                  onPress={() => {
                    const id = editing.id;
                    Alert.alert(
                      "Recomeçar contagem",
                      `Marcar "${editing.name}" como trocada agora, com ${vehicle.km.toLocaleString(
                        "pt-BR"
                      )} km?`,
                      [
                        { text: "cancelar", style: "cancel" },
                        {
                          text: "recomeçar",
                          onPress: () => {
                            updatePart(id, { lastKm: vehicle.km });
                            setLastKm(String(vehicle.km));
                            show("contagem recomeçada");
                          },
                        },
                      ]
                    );
                  }}
                />
              </Card>
            ) : null}
            <Btn title="Salvar peça" icon="checkmark" onPress={saveEdit} />
            <Btn
              title="Remover peça"
              icon="trash-outline"
              variant="danger"
              small
              onPress={() => {
                const id = editing.id;
                setEditing(null);
                Alert.alert("Remover peça", "quer parar de acompanhar essa peça?", [
                  { text: "cancelar", style: "cancel" },
                  { text: "remover", style: "destructive", onPress: () => removePart(id) },
                ]);
              }}
            />
          </View>
        ) : null}
      </Sheet>
    </Card>
  );
}
