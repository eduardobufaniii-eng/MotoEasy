import React, { useState } from "react";
import { Linking, Pressable, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useStore } from "@/lib/store";
import { useTheme } from "@/lib/theme";
import {
  budgetBrandsFor,
  budgetMercadoLivreUrl,
  budgetShopeeUrl,
  mercadoLivreUrl,
  motoModelInfo,
  isOilPart,
  partDef,
  partIcon,
  partSize,
  partState,
  shopeeUrl,
  statusLabel,
  vehicleOilPart,
} from "@/lib/parts";
import type { Part } from "@/lib/types";
import { Badge, Bar, Btn, Card, Chip, Field, Label, Row, Sheet, T } from "./ui";
import { useToast } from "./Toast";
import { useConfirm } from "./Confirm";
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
  includeOil = true,
  onSeeAll,
}: {
  limit?: number;
  onlyUrgent?: boolean;
  showLinks?: boolean;
  includeOil?: boolean;
  onSeeAll?: () => void;
}) {
  const { state, vehicle, replacePart, updatePart, removePart, updateVehicle } = useStore();
  const { c } = useTheme();
  const { show } = useToast();
  const { confirm } = useConfirm();

  const [editing, setEditing] = useState<Part | null>(null);
  const [brand, setBrand] = useState("");
  const [model, setModel] = useState("");
  const [lastKm, setLastKm] = useState("");
  const [intervalKm, setIntervalKm] = useState("");

  const ownParts = state.parts.filter((p) => p.vehicleId === vehicle.id);
  // se o óleo já foi adicionado como peça, não duplica o alerta
  const showOil = includeOil && !ownParts.some((p) => p.key === "oleo");
  const items = (showOil ? [...ownParts, vehicleOilPart(vehicle)] : ownParts)
    .map((p) => ({ p, st: partState(p, vehicle.km) }))
    .sort((a, b) => b.st.pct - a.st.pct);

  const urgent = items.filter((x) => x.st.status !== "ok");
  const base = onlyUrgent ? urgent : items;
  const list = limit ? base.slice(0, limit) : base;

  const open = (url: string) => {
    Linking.openURL(url).catch(() => show("Não consegui abrir o link.", "alert-circle"));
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
      show("Km da última troca inválido.", "alert-circle");
      return;
    }
    if (!Number.isFinite(interval) || interval <= 0) {
      show("Intervalo de troca inválido.", "alert-circle");
      return;
    }
    if (isOilPart(editing)) {
      updateVehicle({ oilLastKm: Math.round(last), oilInterval: Math.round(interval) });
      setEditing(null);
      show("Óleo atualizado.");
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
    show("Peça atualizada.");
  };

  const markChanged = (p: Part) => {
    if (isOilPart(p)) updateVehicle({ oilLastKm: Math.round(vehicle.km) });
    else replacePart(p.id);
  };

  const resetKm = (p: Part, km: number) => {
    if (isOilPart(p)) updateVehicle({ oilLastKm: Math.round(km) });
    else updatePart(p.id, { lastKm: Math.round(km) });
  };

  if (onlyUrgent && urgent.length === 0) return null;

  const editingDef = editing ? partDef(editing.key) : null;
  const editingIsOil = !!editing && isOilPart(editing);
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
              text={`${urgent.length} para trocar`}
              color={urgent.some((x) => x.st.status === "late") ? c.red : c.amber}
            />
          ) : null}
        </View>
        {onSeeAll ? (
          <Pressable onPress={onSeeAll} hitSlop={8}>
            <T size={11} weight="semi" color={c.accent}>
              Ver todas
            </T>
          </Pressable>
        ) : null}
      </Row>

      {list.length === 0 ? (
        <T size={12} color={c.muted} style={{ marginTop: 10, lineHeight: 18 }}>
          {onlyUrgent
            ? "Nenhuma peça acompanhada ainda."
            : "Nenhuma peça acompanhada. Toque em “Adicionar peça” e escolha na lista — já vem com a média de troca."}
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
                    onPress={async () => {
                      const ok = await confirm({
                        title: "Troquei essa peça",
                        message: `Marcar "${p.name}" como trocada agora, com ${vehicle.km.toLocaleString(
                          "pt-BR"
                        )} km?`,
                        confirmLabel: "Troquei",
                        icon: "checkmark-circle-outline",
                      });
                      if (!ok) return;
                      markChanged(p);
                      show(isOilPart(p) ? "Óleo marcado como trocado." : "Peça marcada como trocada.");
                    }}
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
                      Troquei
                    </T>
                  </Pressable>
                </Row>
              ) : null}

              {showLinks && urgentPart ? (
                <Row style={{ marginTop: 8, justifyContent: "flex-start", gap: 10 }}>
                  <T size={9.5} color={c.muted2}>
                    Mais em conta:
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

      {base.length > list.length ? (
        <Pressable
          onPress={onSeeAll}
          disabled={!onSeeAll}
          style={({ pressed }) => ({
            marginTop: 12,
            paddingTop: 11,
            borderTopWidth: 1,
            borderColor: c.line,
            flexDirection: "row",
            alignItems: "center",
            gap: 8,
            opacity: pressed && onSeeAll ? 0.7 : 1,
          })}
        >
          <Ionicons name="alert-circle-outline" size={15} color={c.amber} />
          <T size={10.5} weight="semi" color={c.amber} style={{ flex: 1 }}>
            Mais {base.length - list.length} peça{base.length - list.length > 1 ? "s" : ""} para
            trocar
          </T>
          {onSeeAll ? (
            <T size={10.5} weight="semi" color={c.accent}>
              Ver todas
            </T>
          ) : null}
        </Pressable>
      ) : null}

      <Sheet
        visible={!!editing}
        onClose={() => setEditing(null)}
        title={editingIsOil ? "Editar óleo" : "Editar peça"}
        subtitle={
          editingIsOil ? "Última troca e intervalo do óleo do motor" : "Marca, medida e quilometragem"
        }
      >
        {editing ? (
          <View style={{ gap: 13 }}>
            {editingIsOil ? null : (
              <Field
                label="Peça"
                value={editing.name}
                onChangeText={(v) => setEditing({ ...editing, name: v })}
              />
            )}
            {editingIsOil ? null : (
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
                  placeholder="Ou digite a marca"
                  style={{ marginTop: 8 }}
                />
              </View>
            )}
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
            {editingIsOil ? null : (
              <Field
                label={sizeChips.length > 0 ? "Medida / modelo" : "Modelo / referência"}
                value={model}
                onChangeText={setModel}
                placeholder={editingDef?.tire ? "Ex.: 90/90-18" : "Opcional"}
              />
            )}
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
                Média de troca: {editingDef.kmRange[0].toLocaleString("pt-BR")} a{" "}
                {editingDef.kmRange[1].toLocaleString("pt-BR")} km
              </T>
            ) : null}
            {partState(editing, vehicle.km).used > editing.intervalKm * 3 ? (
              <Card style={{ backgroundColor: c.panel2 }}>
                <T size={10.5} color={c.muted} style={{ lineHeight: 16 }}>
                  A contagem dessa peça está muito atrasada. Se você não lembra a última troca, pode
                  recomeçar a contagem a partir do km de agora.
                </T>
                <Btn
                  title="Recomeçar contagem de agora"
                  icon="refresh-outline"
                  small
                  variant="ghost"
                  style={{ marginTop: 10 }}
                  onPress={async () => {
                    const part = editing;
                    const name = editing.name;
                    const km = vehicle.km;
                    // fecha a ficha antes de abrir o aviso: no iPhone não dá pra
                    // empilhar duas janelas ao mesmo tempo
                    setEditing(null);
                    const ok = await confirm({
                      title: "Recomeçar contagem",
                      message: `Marcar "${name}" como trocada agora, com ${km.toLocaleString(
                        "pt-BR"
                      )} km?`,
                      confirmLabel: "Recomeçar",
                      icon: "refresh-outline",
                    });
                    if (!ok) return;
                    resetKm(part, km);
                    show("Contagem recomeçada.");
                  }}
                />
              </Card>
            ) : null}
            <Btn title={editingIsOil ? "Salvar óleo" : "Salvar peça"} icon="checkmark" onPress={saveEdit} />
            {editingIsOil ? null : (
              <Btn
                title="Remover peça"
                icon="trash-outline"
                variant="danger"
                small
                onPress={async () => {
                  const id = editing.id;
                  setEditing(null);
                  const ok = await confirm({
                    title: "Remover peça",
                    message: "Quer parar de acompanhar essa peça?",
                    confirmLabel: "Remover",
                    tone: "danger",
                  });
                  if (ok) removePart(id);
                }}
              />
            )}
          </View>
        ) : null}
      </Sheet>
    </Card>
  );
}
