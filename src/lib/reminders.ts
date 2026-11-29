import { Platform } from "react-native";
import * as Notifications from "expo-notifications";
import { AndroidImportance } from "expo-notifications";
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { AppState, Part, TimeTask, Vehicle, VehicleDoc } from "./types";
import { partState, vehicleOilPart } from "./parts";
import { addDays, dueInfo, formatDate, timeProgress } from "./dates";

const SENT_KEY = "corre.reminders.sent.v1";
const IDS_KEY = "corre.reminders.ids.v1";
const CHANNEL = "lembretes";
const DAY = 86_400_000;

export type InstallmentInfo = {
  due: Date;
  days: number;
  overdue: boolean;
  dueToday: boolean;
  paidThisMonth: boolean;
  remaining: number;
  paid: number;
  total: number;
  amount: number;
  /** quanto já foi pago em reais */
  paidValue: number;
  /** quanto ainda falta pagar em reais */
  remainingValue: number;
  /** valor total do financiamento em reais */
  totalValue: number;
  /** true quando todas as parcelas foram pagas */
  done: boolean;
};

const round2 = (n: number) => Math.round(n * 100) / 100;

const monthKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
const keyOf = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

export function installmentInfo(v: Vehicle, now = new Date()): InstallmentInfo | null {
  const total = Math.max(0, Math.round(v.installmentTotal || 0));
  const paid = Math.min(Math.max(0, Math.round(v.installmentPaid || 0)), total);
  const remaining = Math.max(0, total - paid);
  if (total <= 0) return null;

  const amount = Math.max(0, v.installmentAmount || 0);
  const done = remaining <= 0;

  const day = Math.min(28, Math.max(1, Math.round(v.installmentDay || 10)));
  const paidThisMonth = v.installmentLastPaid === monthKey(now);

  let due = new Date(now.getFullYear(), now.getMonth(), day, 9, 0, 0);
  if (paidThisMonth) due = new Date(now.getFullYear(), now.getMonth() + 1, day, 9, 0, 0);

  const diff = due.getTime() - now.getTime();
  const days = Math.ceil(diff / DAY);
  const overdue = !done && !paidThisMonth && diff < 0;
  const dueToday = !done && !paidThisMonth && keyOf(due) === keyOf(now);

  return {
    due,
    days,
    overdue,
    dueToday,
    paidThisMonth,
    remaining,
    paid,
    total,
    amount,
    paidValue: round2(paid * amount),
    remainingValue: round2(remaining * amount),
    totalValue: round2(total * amount),
    done,
  };
}

function init() {
  if (Platform.OS === "web") return;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
  if (Platform.OS === "android") {
    void Notifications.setNotificationChannelAsync(CHANNEL, {
      name: "Lembretes",
      description: "Peças, parcelas e vencimentos",
      importance: AndroidImportance.HIGH,
    });
  }
  void Notifications.setNotificationCategoryAsync("installment", [
    {
      identifier: "installment-open",
      buttonTitle: "Ver parcela",
      options: { opensAppToForeground: true },
    },
  ]);
}

async function readSent(): Promise<Record<string, { status: string; at: number }>> {
  try {
    const raw = await AsyncStorage.getItem(SENT_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

async function readIds(): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(IDS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

async function cancelScheduled() {
  const ids = await readIds();
  for (const id of ids) {
    try {
      await Notifications.cancelScheduledNotificationAsync(id);
    } catch {
      // já disparou ou não existe mais
    }
  }
  await AsyncStorage.setItem(IDS_KEY, "[]");
}

async function schedule(
  content: Notifications.NotificationContentInput,
  trigger: Notifications.NotificationTriggerInput
) {
  const id = await Notifications.scheduleNotificationAsync({ content, trigger });
  const ids = await readIds();
  await AsyncStorage.setItem(IDS_KEY, JSON.stringify([...ids, id]));
}

const money = (n: number) =>
  "R$ " + n.toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, ".");

function partAlert(p: Part, km: number) {
  const st = partState(p, km);
  if (st.status === "ok") return null;
  const name = p.brand ? `${p.name} (${p.brand})` : p.name;
  if (st.status === "late") {
    return {
      key: p.id,
      status: "late",
      title: `Peça atrasada: ${p.name}`,
      body:
        st.remaining < 0
          ? `${name} passou ${Math.abs(st.remaining).toLocaleString(
              "pt-BR"
            )} km da troca. Toque para ver opções de compra.`
          : `${name} chegou no km da troca. Toque para ver opções de compra.`,
    };
  }
  return {
    key: p.id,
    status: "soon",
    title: `Peça perto da troca: ${p.name}`,
    body: `Faltam ${st.remaining.toLocaleString("pt-BR")} km. Já vale comprar e agendar a troca.`,
  };
}

function docAlert(d: VehicleDoc, now: Date) {
  const info = dueInfo(d.dueDate, now);
  if (!info || info.days > 30) return null;
  const status = info.overdue ? "late" : "soon";
  const stage = info.overdue ? "late" : info.days <= 7 ? "7" : info.days <= 15 ? "15" : "30";
  const days = info.days === 0 ? "hoje" : `em ${info.days} dia${info.days === 1 ? "" : "s"}`;
  return {
    key: `doc-${d.id}-${stage}`,
    status,
    title: info.overdue ? `Documento atrasado: ${d.name}` : `Documento vence ${days}: ${d.name}`,
    body: info.overdue
      ? `Venceu em ${formatDate(d.dueDate)}. Regularize para evitar multa.`
      : `Vencimento em ${formatDate(d.dueDate)}.`,
  };
}

function timeAlert(t: TimeTask, now: Date) {
  const progress = timeProgress(t.lastDate, t.intervalMonths, now);
  if (!progress) return null;
  const info = dueInfo(progress.next, now);
  if (!info || info.days > 30) return null;
  const status = info.overdue ? "late" : "soon";
  const stage = info.overdue ? "late" : info.days <= 7 ? "7" : info.days <= 15 ? "15" : "30";
  const every = `a cada ${t.intervalMonths} ${t.intervalMonths === 1 ? "mês" : "meses"}`;
  return {
    key: `time-${t.id}-${stage}`,
    status,
    title: info.overdue ? `Manutenção atrasada: ${t.name}` : `Manutenção vencendo: ${t.name}`,
    body: `Última em ${formatDate(t.lastDate)}, ${every}. Próxima em ${formatDate(progress.next)}.`,
  };
}

const atNine = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 9, 0, 0, 0);
};

export async function syncReminders(state: AppState, vehicle: Vehicle) {
  if (Platform.OS === "web") return;

  const now = new Date();

  const partAlerts = state.vehicles.flatMap((v) => {
    const parts = state.parts.filter((p) => p.vehicleId === v.id);
    // o óleo vive nos campos da moto; entra como peça virtual se ainda não foi cadastrado
    const withOil = parts.some((p) => p.key === "oleo") ? parts : [...parts, vehicleOilPart(v)];
    return withOil
      .map((p) => {
        const a = partAlert(p, v.km);
        if (!a) return null;
        return state.vehicles.length > 1 ? { ...a, title: `${a.title} · ${v.alias}` } : a;
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  });

  const aliasOf = (vehicleId: string) =>
    state.vehicles.length > 1
      ? state.vehicles.find((v) => v.id === vehicleId)?.alias ?? null
      : null;

  const dueAlerts = [
    ...state.docs.map((d) => {
      const a = docAlert(d, now);
      const alias = aliasOf(d.vehicleId);
      return a && alias ? { ...a, title: `${a.title} · ${alias}` } : a;
    }),
    ...state.timeTasks.map((t) => {
      const a = timeAlert(t, now);
      const alias = aliasOf(t.vehicleId);
      return a && alias ? { ...a, title: `${a.title} · ${alias}` } : a;
    }),
  ].filter((x): x is NonNullable<typeof x> => x !== null);

  const alerts = [...partAlerts, ...dueAlerts];

  const inst = installmentInfo(vehicle);
  const configured =
    alerts.length > 0 ||
    inst !== null ||
    state.docs.length > 0 ||
    state.timeTasks.length > 0;
  if (!configured) {
    await cancelScheduled();
    return;
  }

  init();

  const perm = await Notifications.getPermissionsAsync();
  if (!perm.granted) {
    const req = await Notifications.requestPermissionsAsync();
    if (!req.granted) return;
  }

  const sent = await readSent();
  const nowMs = Date.now();

  for (const a of alerts) {
    const prev = sent[a.key];
    const changed = !prev || prev.status !== a.status;
    const stale = !prev || nowMs - prev.at > 7 * DAY;
    if (!changed && !stale) continue;
    await Notifications.scheduleNotificationAsync({
      content: {
        title: a.title,
        body: a.body,
        data: { kind: a.key.startsWith("doc-") ? "doc" : a.key.startsWith("time-") ? "time" : "part" },
        ...(Platform.OS === "android" ? { channelId: CHANNEL } : {}),
      },
      trigger: null,
    });
    sent[a.key] = { status: a.status, at: nowMs };
  }

  await cancelScheduled();

  if (inst && !inst.done) {
    const dueTrigger = {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: inst.due,
      ...(Platform.OS === "android" ? { channelId: CHANNEL } : {}),
    } as const;

    if (inst.dueToday || inst.overdue) {
      const memo = sent.installment;
      const already = memo && memo.status === monthKey(new Date()) && nowMs - memo.at < DAY;
      if (!already) {
        await Notifications.scheduleNotificationAsync({
          content: {
            title: inst.overdue ? "Parcela da moto atrasada" : "Parcela da moto vence hoje",
            body: `${money(inst.amount)} · ${inst.paid} de ${inst.total} pagas. Você já pagou essa?`,
            data: { kind: "installment" },
            categoryIdentifier: "installment",
            ...(Platform.OS === "android" ? { channelId: CHANNEL } : {}),
          },
          trigger: null,
        });
        sent.installment = { status: monthKey(new Date()), at: nowMs };
      }
    }

    if (!inst.paidThisMonth) {
      const threeBefore = new Date(inst.due.getTime() - 3 * DAY);
      if (threeBefore.getTime() > nowMs) {
        await schedule(
          {
            title: "Parcela da moto em 3 dias",
            body: `${money(inst.amount)} vence dia ${inst.due.getDate()}. Faltam ${inst.remaining} parcelas.`,
            data: { kind: "installment" },
            categoryIdentifier: "installment",
            ...(Platform.OS === "android" ? { channelId: CHANNEL } : {}),
          },
          {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: threeBefore,
            ...(Platform.OS === "android" ? { channelId: CHANNEL } : {}),
          } as Notifications.DateTriggerInput
        );
      }
      if (inst.due.getTime() > nowMs) {
        await schedule(
          {
            title: "Parcela da moto vence hoje",
            body: `${money(inst.amount)} · ${inst.paid} de ${inst.total} pagas. Já pagou?`,
            data: { kind: "installment" },
            categoryIdentifier: "installment",
            ...(Platform.OS === "android" ? { channelId: CHANNEL } : {}),
          },
          dueTrigger as Notifications.DateTriggerInput
        );
      }
    }
  }

  // Documentos: aviso 30, 15, 7 dias antes e no dia do vencimento.
  for (const doc of state.docs) {
    const info = dueInfo(doc.dueDate, now);
    if (!info || info.days < 0 || info.days > 90) continue;
    for (const offset of [30, 15, 7, 0]) {
      const when = atNine(addDays(doc.dueDate, -offset));
      if (when.getTime() <= nowMs) continue;
      const title =
        offset === 0
          ? `Documento vence hoje: ${doc.name}`
          : `Documento em ${offset} dias: ${doc.name}`;
      await schedule(
        {
          title,
          body: `Vencimento em ${formatDate(doc.dueDate)}.`,
          data: { kind: "doc" },
          ...(Platform.OS === "android" ? { channelId: CHANNEL } : {}),
        },
        {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: when,
          ...(Platform.OS === "android" ? { channelId: CHANNEL } : {}),
        } as Notifications.DateTriggerInput
      );
    }
  }

  // Manutenção por tempo: aviso 30, 15, 7 dias antes e no dia.
  for (const task of state.timeTasks) {
    const progress = timeProgress(task.lastDate, task.intervalMonths, now);
    if (!progress) continue;
    const info = dueInfo(progress.next, now);
    if (!info || info.days < 0 || info.days > 90) continue;
    for (const offset of [30, 15, 7, 0]) {
      const when = atNine(addDays(progress.next, -offset));
      if (when.getTime() <= nowMs) continue;
      const title =
        offset === 0
          ? `Manutenção vence hoje: ${task.name}`
          : `Manutenção em ${offset} dias: ${task.name}`;
      await schedule(
        {
          title,
          body: `A cada ${task.intervalMonths} meses. Última em ${formatDate(task.lastDate)}.`,
          data: { kind: "time" },
          ...(Platform.OS === "android" ? { channelId: CHANNEL } : {}),
        },
        {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: when,
          ...(Platform.OS === "android" ? { channelId: CHANNEL } : {}),
        } as Notifications.DateTriggerInput
      );
    }
  }

  if (alerts.length > 0) {
    await schedule(
      {
        title: `Você tem ${alerts.length} aviso${alerts.length > 1 ? "s" : ""} no No Corre!`,
        body: alerts
          .slice(0, 3)
          .map((a) => a.title.replace(/^Peça (atrasada|perto da troca): /, ""))
          .join(" · "),
        data: { kind: "parts" },
        ...(Platform.OS === "android" ? { channelId: CHANNEL } : {}),
      },
      {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour: 9,
        minute: 0,
        ...(Platform.OS === "android" ? { channelId: CHANNEL } : {}),
      } as Notifications.DailyTriggerInput
    );
  }

  await AsyncStorage.setItem(SENT_KEY, JSON.stringify(sent));
}

export async function testReminder() {
  if (Platform.OS === "web") return false;
  init();
  const perm = await Notifications.requestPermissionsAsync();
  if (!perm.granted) return false;
  await Notifications.scheduleNotificationAsync({
    content: {
      title: "No Corre! de olho",
      body: "Assim você será avisado quando uma peça ou parcela estiver chegando.",
      data: { kind: "parts" },
      ...(Platform.OS === "android" ? { channelId: CHANNEL } : {}),
    },
    trigger: null,
  });
  return true;
}
