import React, { useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleProp,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TextInputProps,
  TextStyle,
  View,
  ViewStyle,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/lib/theme";

export const F = {
  regular: "Inter_400Regular",
  medium: "Inter_500Medium",
  semi: "Inter_600SemiBold",
  bold: "Inter_700Bold",
  black: "Inter_800ExtraBold",
  display: "Sora_600SemiBold",
  displayBold: "Sora_700Bold",
  displayHeavy: "Sora_800ExtraBold",
} as const;

export type IconName = React.ComponentProps<typeof Ionicons>["name"];

export function T({
  children,
  size = 13.5,
  weight = "regular",
  color,
  style,
  numberOfLines,
}: {
  children?: React.ReactNode;
  size?: number;
  weight?: keyof typeof F;
  color?: string;
  style?: StyleProp<TextStyle>;
  numberOfLines?: number;
}) {
  const { c, large } = useTheme();
  return (
    <Text
      numberOfLines={numberOfLines}
      style={[
        { fontFamily: F[weight], fontSize: large ? Math.round(size * 1.12 * 10) / 10 : size, color: color ?? c.text },
        style,
      ]}
    >
      {children}
    </Text>
  );
}

export function Screen({
  children,
  scroll = true,
  contentStyle,
}: {
  children: React.ReactNode;
  scroll?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
}) {
  const { c } = useTheme();
  const base = [{ padding: 16, paddingBottom: 36 }, contentStyle];
  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: c.bg }}>
      {scroll ? (
        <ScrollView
          contentContainerStyle={base}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[{ flex: 1, padding: 16 }, contentStyle]}>{children}</View>
      )}
    </SafeAreaView>
  );
}

export function PageHeader({
  title,
  subtitle,
  right,
}: {
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
}) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-start", marginBottom: 18 }}>
      <View style={{ flex: 1 }}>
        {subtitle ? (
          <T size={11.5} weight="semi" color={c.muted} style={{ letterSpacing: 0.3, marginBottom: 4 }}>
            {subtitle}
          </T>
        ) : null}
        <T size={27} weight="displayHeavy" style={{ letterSpacing: -0.8 }}>
          {title}
        </T>
      </View>
      {right}
    </View>
  );
}

export function Card({
  children,
  style,
  tone,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  tone?: "accent";
}) {
  const { c } = useTheme();
  return (
    <View
      style={[
        {
          backgroundColor: c.panel,
          borderRadius: 20,
          borderWidth: 1,
          borderColor: tone === "accent" ? c.accent + "44" : c.line,
          padding: 16,
        },
        tone === "accent" && { backgroundColor: c.accent + "0E" },
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function Row({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View
      style={[
        { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function Label({ children, style }: { children: React.ReactNode; style?: StyleProp<TextStyle> }) {
  const { c } = useTheme();
  return (
    <T
      size={9.5}
      weight="bold"
      color={c.muted}
      style={[{ letterSpacing: 1.3, textTransform: "uppercase" }, style]}
    >
      {children}
    </T>
  );
}

export function Divider({ style }: { style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  return <View style={[{ height: 1, backgroundColor: c.line }, style]} />;
}

export function Badge({
  text,
  color,
  bg,
}: {
  text: string;
  color?: string;
  bg?: string;
}) {
  const { c } = useTheme();
  return (
    <View
      style={{
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 99,
        backgroundColor: bg ?? (color ?? c.muted) + "22",
      }}
    >
      <T size={9.5} weight="bold" color={color ?? c.muted} style={{ letterSpacing: 0.6 }}>
        {text.toUpperCase()}
      </T>
    </View>
  );
}

type BtnVariant = "primary" | "soft" | "ghost" | "danger";

export function Btn({
  title,
  onPress,
  variant = "primary",
  icon,
  small,
  disabled,
  loading,
  style,
}: {
  title?: string;
  onPress?: () => void;
  variant?: BtnVariant;
  icon?: IconName;
  small?: boolean;
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { c } = useTheme();
  const bg =
    variant === "primary"
      ? c.accent
      : variant === "soft"
        ? c.accent + "18"
        : variant === "danger"
          ? c.red + "18"
          : c.panel2;
  const fg =
    variant === "primary"
      ? "#06130B"
      : variant === "soft"
        ? c.accent
        : variant === "danger"
          ? c.red
          : c.text;
  const border = variant === "ghost" ? c.line2 : "transparent";

  return (
    <Pressable
      onPress={disabled || loading ? undefined : onPress}
      style={({ pressed }) => [
        {
          backgroundColor: bg,
          borderWidth: 1,
          borderColor: border,
          borderRadius: 14,
          paddingVertical: small ? 8 : 14,
          paddingHorizontal: small ? 12 : 18,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: 7,
          opacity: disabled ? 0.45 : pressed ? 0.82 : 1,
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} size="small" />
      ) : (
        <>
          {icon ? <Ionicons name={icon} size={small ? 14 : 17} color={fg} /> : null}
          {title ? (
            <T size={small ? 12 : 14.5} weight="bold" color={fg}>
              {title}
            </T>
          ) : null}
        </>
      )}
    </Pressable>
  );
}

export function IconBtn({
  icon,
  onPress,
  color,
  size = 18,
  bg,
  hit = 38,
}: {
  icon: IconName;
  onPress?: () => void;
  color?: string;
  size?: number;
  bg?: string;
  hit?: number;
}) {
  const { c } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => ({
        width: hit,
        height: hit,
        borderRadius: hit / 2,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: bg ?? "transparent",
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <Ionicons name={icon} size={size} color={color ?? c.muted} />
    </Pressable>
  );
}

export function Field({
  label,
  hint,
  right,
  style,
  ...rest
}: TextInputProps & { label?: string; hint?: string; right?: React.ReactNode; style?: StyleProp<TextStyle> }) {
  const { c } = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: 7 }}>
      {label ? <Label>{label}</Label> : null}
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          backgroundColor: c.input,
          borderWidth: 1,
          borderColor: focused ? c.accent + "88" : c.line,
          borderRadius: 14,
          paddingHorizontal: 14,
        }}
      >
        <TextInput
          {...rest}
          onFocus={(e) => {
            setFocused(true);
            rest.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            rest.onBlur?.(e);
          }}
          placeholderTextColor={c.muted2}
          selectionColor={c.accent}
          style={[
            {
              flex: 1,
              paddingVertical: 13,
              fontFamily: F.medium,
              fontSize: 15,
              color: c.text,
            },
            style,
          ]}
        />
        {right}
      </View>
      {hint ? (
        <T size={11} color={c.muted}>
          {hint}
        </T>
      ) : null}
    </View>
  );
}

export function TimeField({
  label,
  value,
  onChange,
}: {
  label?: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <Field
      label={label}
      value={value}
      onChangeText={(raw) => {
        const d = raw.replace(/\D/g, "").slice(0, 4);
        onChange(d.length >= 3 ? d.slice(0, 2) + ":" + d.slice(2) : d);
      }}
      keyboardType="number-pad"
      maxLength={5}
      placeholder="23:00"
      style={{ fontSize: 18, fontFamily: F.displayBold, letterSpacing: 0.5 }}
    />
  );
}

export function Stat({
  k,
  v,
  tone,
  style,
}: {
  k: string;
  v: string;
  tone?: "green" | "red" | "amber";
  style?: StyleProp<ViewStyle>;
}) {
  const { c } = useTheme();
  const color = tone === "red" ? c.red : tone === "amber" ? c.amber : tone === "green" ? c.accent : c.text;
  return (
    <View
      style={[
        {
          flex: 1,
          backgroundColor: c.panel,
          borderWidth: 1,
          borderColor: c.line,
          borderRadius: 16,
          padding: 12,
        },
        style,
      ]}
    >
      <Label style={{ marginBottom: 6 }}>{k}</Label>
      <T size={17} weight="displayBold" color={color} numberOfLines={1} style={{ letterSpacing: -0.4 }}>
        {v}
      </T>
    </View>
  );
}

export function Chip({
  label,
  active,
  onPress,
  color,
  small,
}: {
  label: string;
  active?: boolean;
  onPress?: () => void;
  color?: string;
  small?: boolean;
}) {
  const { c } = useTheme();
  const tint = color ?? c.accent;
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        paddingVertical: small ? 5 : 8,
        paddingHorizontal: small ? 10 : 12,
        borderRadius: 99,
        borderWidth: 1,
        borderColor: active ? tint + "AA" : c.line,
        backgroundColor: active ? tint + "1F" : "transparent",
        opacity: pressed ? 0.75 : 1,
      })}
    >
      {color ? (
        <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: color }} />
      ) : null}
      <T size={small ? 11 : 12.5} weight="semi" color={active ? (color ?? c.accent) : c.muted}>
        {label}
      </T>
    </Pressable>
  );
}

export function Bar({ pct, color, height = 7 }: { pct: number; color?: string; height?: number }) {
  const { c } = useTheme();
  return (
    <View
      style={{
        height,
        borderRadius: 99,
        backgroundColor: c.track,
        overflow: "hidden",
      }}
    >
      <View
        style={{
          width: `${Math.max(0, Math.min(1, pct)) * 100}%`,
          height: "100%",
          borderRadius: 99,
          backgroundColor: color ?? c.accent,
        }}
      />
    </View>
  );
}

export function Sheet({
  visible,
  onClose,
  title,
  subtitle,
  children,
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: "flex-end" }}>
        <Pressable
          onPress={onClose}
          style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(0,0,0,0.55)" }]}
        />
        <View
          style={{
            backgroundColor: c.panel,
            borderTopLeftRadius: 26,
            borderTopRightRadius: 26,
            borderTopWidth: 1,
            borderColor: c.line2,
            maxHeight: "90%",
            paddingBottom: Math.max(insets.bottom, 14),
          }}
        >
          <View style={{ alignItems: "center", paddingTop: 10 }}>
            <View style={{ width: 38, height: 4, borderRadius: 2, backgroundColor: c.line2 }} />
          </View>
          <Row style={{ paddingHorizontal: 18, paddingTop: 14, paddingBottom: 10 }}>
            <View style={{ flex: 1 }}>
              <T size={19} weight="displayBold" style={{ letterSpacing: -0.4 }}>
                {title}
              </T>
              {subtitle ? (
                <T size={11.5} color={c.muted} style={{ marginTop: 2 }}>
                  {subtitle}
                </T>
              ) : null}
            </View>
            <IconBtn icon="close" onPress={onClose} bg={c.panel2} />
          </Row>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: 20 }}
          >
            {children}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

export function Empty({ text, icon = "leaf-outline" }: { text: string; icon?: IconName }) {
  const { c } = useTheme();
  return (
    <View style={{ alignItems: "center", paddingVertical: 28, gap: 8 }}>
      <Ionicons name={icon} size={26} color={c.muted2} />
      <T size={12.5} color={c.muted} style={{ textAlign: "center" }}>
        {text}
      </T>
    </View>
  );
}

export function Toggle({
  label,
  desc,
  value,
  onChange,
  disabled,
  badge,
  badgeColor,
}: {
  label: string;
  desc?: string;
  value: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
  badge?: string;
  badgeColor?: string;
}) {
  const { c } = useTheme();
  return (
    <Row style={{ paddingVertical: 9 }}>
      <View style={{ flex: 1, paddingRight: 14 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
          <T size={12.5} weight="semi" color={disabled ? c.muted : c.text}>
            {label}
          </T>
          {badge ? <Badge text={badge} color={badgeColor ?? c.accent} /> : null}
        </View>
        {desc ? (
          <T size={10.5} color={c.muted} style={{ marginTop: 2, lineHeight: 15 }}>
            {desc}
          </T>
        ) : null}
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        disabled={disabled}
        trackColor={{ false: c.track, true: c.accent + "77" }}
        thumbColor={value ? c.accent : c.muted2}
        ios_backgroundColor={c.track}
      />
    </Row>
  );
}
