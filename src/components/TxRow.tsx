import React from "react";
import { Pressable, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/lib/theme";
import { money, timeLabel } from "@/lib/format";
import { platformColor, type Tx } from "@/lib/types";
import { T } from "./ui";

export function TxRow({
  tx,
  onDelete,
  onEdit,
  last,
}: {
  tx: Tx;
  onDelete?: () => void;
  onEdit?: () => void;
  last?: boolean;
}) {
  const { c } = useTheme();
  const isIn = tx.type === "in";
  const tint = platformColor(tx.tag);

  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        paddingVertical: 11,
        borderBottomWidth: last ? 0 : 1,
        borderColor: c.line,
      }}
    >
      <View
        style={{
          width: 9,
          height: 9,
          borderRadius: 5,
          backgroundColor: tint,
          shadowColor: tint,
          shadowOpacity: 0.5,
          shadowRadius: 5,
        }}
      />
      <View style={{ flex: 1 }}>
        <T size={12.5} weight="semi">
          {tx.tag}
        </T>
        <T size={10.5} color={c.muted} numberOfLines={1}>
          {timeLabel(tx.ts)}
          {tx.note ? ` · ${tx.note}` : ""}
        </T>
      </View>
      <T size={13} weight="bold" color={isIn ? c.accent : c.text} style={{ fontVariant: ["tabular-nums"] }}>
        {isIn ? "+" : "−"} {money(tx.amount)}
      </T>
      {onEdit ? (
        <Pressable onPress={onEdit} hitSlop={8} style={{ paddingLeft: 2 }}>
          <Ionicons name="pencil-outline" size={15} color={c.muted2} />
        </Pressable>
      ) : null}
      {onDelete ? (
        <Pressable onPress={onDelete} hitSlop={8} style={{ paddingLeft: 2 }}>
          <Ionicons name="trash-outline" size={15} color={c.muted2} />
        </Pressable>
      ) : null}
    </View>
  );
}
