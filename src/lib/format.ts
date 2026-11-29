export const uid = () =>
  Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export const round2 = (n: number) => Math.round(n * 100) / 100;

export const money = (n: number) =>
  "R$ " + Math.abs(n).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** valor com sinal, pra quando o número pode ficar negativo (sobra/hora, saldo) */
export const signedMoney = (n: number) => (n < 0 ? "−" : "") + money(n);

export const moneyShort = (n: number) =>
  Math.abs(n) >= 1000
    ? "R$ " + (n / 1000).toFixed(1).replace(".", ",") + "k"
    : "R$ " + Math.round(n);

export const num = (n: number) => n.toLocaleString("pt-BR");

/** horas com uma casa decimal no padrão brasileiro: 9,7h */
export const hoursText = (h: number) => h.toFixed(1).replace(".", ",") + "h";

export const keyOf = (d: Date | string) => {
  const x = new Date(d);
  return (
    x.getFullYear() +
    "-" +
    String(x.getMonth() + 1).padStart(2, "0") +
    "-" +
    String(x.getDate()).padStart(2, "0")
  );
};

export const lastDays = (n: number) => {
  const out: Date[] = [];
  const now = new Date();
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    out.push(d);
  }
  return out;
};

export const timeLabel = (ts: string) => {
  const d = new Date(ts);
  const now = new Date();
  const y = new Date(now);
  y.setDate(now.getDate() - 1);
  const hm =
    String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
  if (keyOf(d) === keyOf(now)) return "Hoje · " + hm;
  if (keyOf(d) === keyOf(y)) return "Ontem · " + hm;
  return (
    d.toLocaleDateString("pt-BR", { day: "2-digit", month: "short" }) + " · " + hm
  );
};

export const dateLabel = (ts: string) => {
  const d = new Date(ts);
  return (
    d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }) +
    " " +
    String(d.getHours()).padStart(2, "0") +
    ":" +
    String(d.getMinutes()).padStart(2, "0")
  );
};

export const hm = (ts: string) => {
  const d = new Date(ts);
  return (
    String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0")
  );
};

export const parseAmount = (raw: string): number => {
  const s = String(raw).trim();
  if (!s) return NaN;
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(s)) return parseFloat(s.replace(/\./g, "").replace(",", "."));
  if (s.includes(",")) return parseFloat(s.replace(/\./g, "").replace(",", "."));
  return parseFloat(s);
};

export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export const hoursBetween = (a: string, b: string) =>
  Math.max(0, (new Date(b).getTime() - new Date(a).getTime()) / 3600000);

export const timerText = (start: string) => {
  const ms = Math.max(0, Date.now() - new Date(start).getTime());
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  return [h, m, s].map((x) => String(x).padStart(2, "0")).join(":");
};
