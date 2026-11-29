import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { Animated, Modal, Pressable, StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Btn, Row, T } from "./ui";
import { useTheme } from "@/lib/theme";

type Tone = "default" | "danger" | "warning";
type IconName = keyof typeof Ionicons.glyphMap;

export type ConfirmOptions = {
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: Tone;
  icon?: IconName;
};

export type NotifyOptions = {
  title: string;
  message?: string;
  buttonLabel?: string;
  tone?: Tone;
  icon?: IconName;
};

type Dialog =
  | { kind: "confirm"; options: ConfirmOptions; resolve: (ok: boolean) => void }
  | { kind: "notify"; options: NotifyOptions; resolve: () => void };

type Ctx = {
  confirm: (options: ConfirmOptions) => Promise<boolean>;
  notify: (options: NotifyOptions) => Promise<void>;
};

const ConfirmCtx = createContext<Ctx | null>(null);

/**
 * Confirmações e avisos com a cara do app.
 *
 * O `Alert.alert` nativo foge do visual do No Corre! (e no navegador nem
 * aparece). Aqui todo aviso usa o mesmo painel escuro, as mesmas fontes e os
 * mesmos botões do resto do app.
 */
export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const { c } = useTheme();
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [anim] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!dialog) return;
    anim.setValue(0);
    Animated.spring(anim, {
      toValue: 1,
      useNativeDriver: true,
      speed: 18,
      bounciness: 5,
    }).start();
  }, [dialog, anim]);

  const confirm = useCallback(
    (options: ConfirmOptions) =>
      new Promise<boolean>((resolve) => setDialog({ kind: "confirm", options, resolve })),
    []
  );

  const notify = useCallback(
    (options: NotifyOptions) =>
      new Promise<void>((resolve) => setDialog({ kind: "notify", options, resolve })),
    []
  );

  const close = useCallback(
    (ok: boolean) => {
      setDialog((current) => {
        if (!current) return null;
        if (current.kind === "confirm") current.resolve(ok);
        else current.resolve();
        return null;
      });
    },
    []
  );

  const value = useMemo<Ctx>(() => ({ confirm, notify }), [confirm, notify]);

  const options = dialog?.options;
  const tone: Tone = options?.tone ?? "default";
  const tint = tone === "danger" ? c.red : tone === "warning" ? c.amber : c.accent;
  const icon: IconName =
    options?.icon ??
    (tone === "danger" ? "trash-outline" : tone === "warning" ? "alert-circle-outline" : "help-circle-outline");
  const isConfirm = dialog?.kind === "confirm";

  return (
    <ConfirmCtx.Provider value={value}>
      {children}
      <Modal
        visible={!!dialog}
        transparent
        animationType="fade"
        onRequestClose={() => close(false)}
        statusBarTranslucent
      >
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 24 }}>
          <Pressable
            onPress={() => close(false)}
            style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(0,0,0,0.62)" }]}
          />
          {options ? (
            <Animated.View
              style={{
                width: "100%",
                maxWidth: 380,
                backgroundColor: c.panel,
                borderRadius: 24,
                borderWidth: 1,
                borderColor: c.line2,
                padding: 20,
                opacity: anim,
                transform: [
                  {
                    scale: anim.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] }),
                  },
                ],
                shadowColor: "#000",
                shadowOpacity: 0.4,
                shadowRadius: 24,
                shadowOffset: { width: 0, height: 12 },
                elevation: 12,
              }}
            >
              <View
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: 16,
                  backgroundColor: tint + "18",
                  alignItems: "center",
                  justifyContent: "center",
                  marginBottom: 14,
                }}
              >
                <Ionicons name={icon} size={24} color={tint} />
              </View>

              <T size={18.5} weight="displayBold" style={{ letterSpacing: -0.3 }}>
                {options.title}
              </T>
              {options.message ? (
                <T size={12} color={c.muted} style={{ marginTop: 7, lineHeight: 18 }}>
                  {options.message}
                </T>
              ) : null}

              <Row style={{ gap: 10, marginTop: 20 }}>
                {isConfirm ? (
                  <Btn
                    title={(options as ConfirmOptions).cancelLabel ?? "Cancelar"}
                    variant="ghost"
                    style={{ flex: 1 }}
                    onPress={() => close(false)}
                  />
                ) : null}
                <Btn
                  title={
                    isConfirm
                      ? ((options as ConfirmOptions).confirmLabel ?? "Confirmar")
                      : ((options as NotifyOptions).buttonLabel ?? "Entendi")
                  }
                  variant={tone === "danger" ? "danger" : "primary"}
                  style={{ flex: 1 }}
                  onPress={() => close(true)}
                />
              </Row>
            </Animated.View>
          ) : null}
        </View>
      </Modal>
    </ConfirmCtx.Provider>
  );
}

export function useConfirm() {
  const ctx = useContext(ConfirmCtx);
  if (!ctx) throw new Error("useConfirm fora do ConfirmProvider");
  return ctx;
}
