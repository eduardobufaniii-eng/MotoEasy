import type { TxType } from "./types";

const NUM: Record<string, number> = {
  zero: 0,
  um: 1,
  uma: 1,
  dois: 2,
  duas: 2,
  tres: 3,
  quatro: 4,
  cinco: 5,
  seis: 6,
  sete: 7,
  oito: 8,
  nove: 9,
  dez: 10,
  onze: 11,
  doze: 12,
  treze: 13,
  quatorze: 14,
  catorze: 14,
  quinze: 15,
  dezesseis: 16,
  dezessete: 17,
  dezoito: 18,
  dezenove: 19,
  vinte: 20,
  trinta: 30,
  quarenta: 40,
  cinquenta: 50,
  sessenta: 60,
  setenta: 70,
  oitenta: 80,
  noventa: 90,
  cem: 100,
  cento: 100,
  duzentos: 200,
  duzentas: 200,
  trezentos: 300,
  trezentas: 300,
  quatrocentos: 400,
  quatrocentas: 400,
  quinhentos: 500,
  quinhentas: 500,
  seiscentos: 600,
  seiscentas: 600,
  setecentos: 700,
  setecentas: 700,
  oitocentos: 800,
  oitocentas: 800,
  novecentos: 900,
  novecentas: 900,
  mil: 1000,
  milhao: 1000000,
  milhoes: 1000000,
};

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

function wordsToNumber(seq: string[]) {
  let total = 0;
  let cur = 0;
  for (const t of seq) {
    if (t === "mil") {
      cur = (cur || 1) * 1000;
      total += cur;
      cur = 0;
    } else if (t === "milhao" || t === "milhoes") {
      cur = (cur || 1) * 1_000_000;
      total += cur;
      cur = 0;
    } else if (t in NUM) {
      cur += NUM[t];
    }
  }
  return total + cur;
}

function parseDigits(s: string) {
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) return parseFloat(s.replace(/\./g, "").replace(",", "."));
  if (s.includes(",")) return parseFloat(s.replace(/\./g, "").replace(",", "."));
  return parseFloat(s);
}

type Cand = { value: number; start: number; end: number };

const MONEY = ["reais", "real", "conto", "contos", "pila", "pilas", "paus", "mangos"];
const LITERS = ["litros", "litro", "l"];
const KM = ["km", "quilometros", "quilometro", "rodados", "rodado", "odometro", "painel"];

export type Spoken = {
  type: TxType;
  amount: number;
  tag: string;
  liters?: number;
  odometer?: number;
  /** "rodei 200 km" / "trip A 200" — distância, não odômetro */
  distance?: number;
  raw: string;
};

export function parseSpoken(text: string): Spoken | null {
  const n = norm(text).replace(/r\$/g, " reais ");
  const tokens = n
    .replace(/[^a-z0-9,.\s]/g, " ")
    .split(/\s+/)
    // vírgula/ponto no fim ("6 litros,") não pode grudar na palavra
    .map((t) => t.replace(/^[,.;]+|[,.;]+$/g, ""))
    .filter(Boolean);
  if (tokens.length === 0) return null;

  const cands: Cand[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (/^\d/.test(t)) {
      let v = parseDigits(t);
      let end = i;
      if (Number.isFinite(v) && tokens[i + 1] === "mil") {
        v *= 1000;
        end = i + 1;
        const rest = tokens[i + 3] ?? "";
        if (tokens[i + 2] === "e" && /^\d+$/.test(rest)) {
          v += Number(rest);
          end = i + 3;
        } else if (tokens[i + 2] === "e" && rest in NUM) {
          v += NUM[rest];
          end = i + 3;
        }
      }
      if (Number.isFinite(v)) cands.push({ value: v, start: i, end });
      i = end;
      continue;
    }
    if (t in NUM) {
      let j = i;
      const seq: string[] = [];
      while (j < tokens.length) {
        if (tokens[j] in NUM) {
          seq.push(tokens[j]);
          j++;
        } else if (tokens[j] === "e" && tokens[j + 1] in NUM) {
          j++;
        } else break;
      }
      const v = wordsToNumber(seq);
      if (v > 0) cands.push({ value: v, start: i, end: j - 1 });
      i = j - 1;
    }
  }

  if (cands.length === 0) return null;

  const next1 = (c: Cand) => tokens[c.end + 1] ?? "";
  const next2 = (c: Cand) => tokens[c.end + 2] ?? "";
  const prev1 = (c: Cand) => tokens[c.start - 1] ?? "";

  const isMoney = (c: Cand) => MONEY.includes(next1(c)) || MONEY.includes(next2(c));
  const isLiters = (c: Cand) => LITERS.includes(next1(c)) || LITERS.includes(next2(c));
  const isOdo = (c: Cand) =>
    KM.includes(next1(c)) || KM.includes(next2(c)) || KM.includes(prev1(c));
  const isDistance = (c: Cand) => {
    const prev = prev1(c);
    const next = next1(c);
    if (/^(rodei|andei|percorri|girei)$/.test(prev)) return true;
    if (/^(rodados|rodadas|percorridos|percorridas)$/.test(next)) return true;
    if (/^(trip|tripe|tripa|trip a|trip b)$/.test(prev)) return true;
    if (/^(trip|tripe|tripa|trip a|trip b)$/.test(next)) return true;
    if (prev === "fiz" && KM.includes(next)) return true;
    return false;
  };

  const fuel = /abasteci|abastecimento|gasolina|etanol|alcool|posto|litros|litro/.test(n);
  const outWords =
    /gastei|paguei|comprei|almocei|jantei|colocquei|coloquei|botei|troquei|abasteci|saiu/.test(n);
  const type: TxType = fuel || outWords ? "out" : "in";

  let tag = "Particular";
  if (fuel) tag = "Combustível";
  else if (/ifood|ifude|ai food|ifome/.test(n)) tag = "iFood";
  else if (/\b99\b|nove nove/.test(n)) tag = "99Food";
  else if (/keeta|kita/.test(n)) tag = "Keeta";
  else if (/uber/.test(n)) tag = "Uber";
  else if (/rappi/.test(n)) tag = "Rappi";
  else if (/loggi|logui/.test(n)) tag = "Loggi";
  else if (/gorjeta|caixinha/.test(n)) tag = "Gorjeta";
  else if (/particular|passageiro|frete|encomenda/.test(n)) tag = "Particular";
  else if (type === "out") {
    if (/almoco|comida|lanche|janta|agua|refeicao|padaria/.test(n)) tag = "Alimentação";
    else if (/oleo|peca|mecanico|manutencao|pneu|freio|revisao/.test(n)) tag = "Manutenção";
    else tag = "Outros";
  }

  const litersCand = cands.find(isLiters);
  const distCand = cands.find(isDistance);
  const odoCand = cands.find((c) => c !== distCand && isOdo(c));

  const usable = cands.filter((c) => c !== litersCand && c !== odoCand && c !== distCand);
  const moneyCand = usable.find(isMoney);
  const amount = (moneyCand ?? usable[0])?.value;

  if (!amount || amount <= 0) return null;

  return {
    type,
    amount,
    tag,
    liters: litersCand?.value,
    odometer: odoCand?.value,
    distance: distCand?.value,
    raw: text.trim(),
  };
}
