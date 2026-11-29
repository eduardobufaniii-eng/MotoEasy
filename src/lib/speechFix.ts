/**
 * Ajuda o reconhecimento de voz com quem fala enrolado, baixo ou com
 * dificuldade de pronúncia.
 *
 * O aparelho devolve várias transcrições possíveis. Aqui a gente:
 *  1. conserta palavras que o reconhecimento costuma trocar (ifude → iFood);
 *  2. aproxima palavras parecidas com o vocabulário do app (gaste → gastei);
 *  3. escolhe a alternativa que mais parece um comando de verdade.
 */

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();

/** trocas conhecidas: o que o aparelho escreve → o que a gente entende */
const FIXES: [RegExp, string][] = [
  // apps de entrega
  [/\b(ifude|ifudi|ifud|ifod|ifoodi|ifome|ifome|ifool|ifor|ifu|ifoody|ai food|ai fuud|ai foodi)\b/g, "ifood"],
  [/\b(ubi|ubber|uberi|ube|uber eats|ubereats)\b/g, "uber"],
  [/\b(99 food|99food|nove nove food|noventa e nove food)\b/g, "99food"],
  [/\b(queta|kita|keta|quita|keetaa)\b/g, "keeta"],
  [/\b(rape|rapi|happi|rapido food)\b/g, "rappi"],
  [/\b(logi|logui|logy|loggi)\b/g, "loggi"],
  [/\b(gorgeta|caixinha|gojeta)\b/g, "gorjeta"],

  // verbos de lançamento
  [/\b(gaste|gastey|gastai|gasti|gastei|gastei)\b/g, "gastei"],
  [/\b(ganhe|ganhey|ganhai|ganei|ganhei|ganhe)\b/g, "ganhei"],
  [/\b(pague|paguey|pagai|pagay|paguei)\b/g, "paguei"],
  [/\b(recebe|recebi|recebir|recebi)\b/g, "recebi"],
  [/\b(abastece|abastec|abastecei|bastasse|abasteci)\b/g, "abasteci"],
  [/\b(rode|rodey|rodai|andey|andei|percorri|rodo)\b/g, "rodei"],

  // combustível e valores
  [/\b(gasosa|gasol|gasulina|gasolina)\b/g, "gasolina"],
  [/\b(alcol|etano|etanol|alcool)\b/g, "alcool"],
  [/\b(litro|litrus|litros|litro)\b/g, "litros"],
  [/\b(reis|reau|real|reais)\b/g, "reais"],
  [/\b(hodometro|odometro|odometro|quilometragem)\b/g, "odometro"],
  [/\b(cincuenta|cincoenta|cinquenta)\b/g, "cinquenta"],
  [/\b(quorenta|quarenta)\b/g, "quarenta"],
  [/\b(tresentos|trezentos)\b/g, "trezentos"],
  [/\b(deis|dez)\b/g, "dez"],
  [/\b(quinse|quinze)\b/g, "quinze"],

  // o resto do app
  [/\b(reserve|riserva|reseva|reserva)\b/g, "reserva"],
  [/\b(metta|metah|meta)\b/g, "meta"],
  [/\b(turnu|turnos|turno)\b/g, "turno"],
  [/\b(documeto|documentos|doc|documento)\b/g, "documento"],
  [/\b(manutencao|mantencao|manutencaum|manutencao)\b/g, "manutencao"],
  [/\b(pecas|peca|peças|peça)\b/g, "peca"],
  [/\b(viage|viagens|viagem)\b/g, "viagem"],
  [/\b(parcela|parcella|prestacao|prestacaum)\b/g, "parcela"],
  [/\b(combustiveu|combustive|combustivel)\b/g, "combustivel"],
  [/\b(almocu|almoco|almocei)\b/g, "almoco"],
  [/\b(janta|jantar|jantei)\b/g, "janta"],
];

/** palavras que o app entende; não mexemos nelas */
const VOCAB = new Set(
  [
    "ifood", "uber", "99food", "keeta", "rappi", "loggi", "gorjeta", "particular",
    "gastei", "ganhei", "paguei", "recebi", "abasteci", "rodei", "comprei", "botei",
    "coloquei", "saiu", "fiz", "entrou", "troquei", "almocei", "jantei", "guardar",
    "guarda", "separa", "separar", "coloca", "colocar", "bota", "botar", "poe", "por",
    "usar", "usa", "tira", "tirar", "pega", "pegar", "retira", "retirar",
    "gasolina", "alcool", "etanol", "litros", "reais", "odometro", "painel",
    "combustivel", "posto", "manutencao", "peca", "pecas", "oleo", "pneu", "freio",
    "corrente", "revisao", "mecanico", "alimentacao", "comida", "almoco", "janta",
    "lanche", "padaria", "agua", "luz", "internet", "celular", "aluguel", "parcela",
    "financiamento", "conta", "contas", "documento", "documentos", "doc", "turno",
    "turnos", "viagem", "viagens", "meta", "reserva", "lucro", "sobrou", "sobra",
    "total", "hoje", "ontem", "semana", "mes", "media", "consumo", "desfazer",
    "apagar", "apaga", "iniciar", "comecar", "encerrar", "fechar", "abrir", "abre",
    "mostra", "ver", "quanto", "quantos", "qual", "quais", "onde", "como", "quando",
    "vence", "vencimento", "moto", "km", "quilometros", "valor", "preco", "custa",
  ].map(norm)
);

const STOP = new Set(
  [
    "a", "o", "as", "os", "um", "uma", "de", "da", "do", "das", "dos", "no", "na",
    "nos", "nas", "em", "por", "para", "pra", "pro", "com", "sem", "que", "e", "ou",
    "meu", "minha", "meus", "minhas", "eu", "voce", "vc", "ele", "ela", "se", "me",
    "te", "lhe", "ja", "nao", "sim", "mais", "menos", "muito", "pouco", "foi", "era",
    "tem", "ter", "vou", "vai", "aqui", "ai", "la", "sobre", "entre", "ate", "depois",
    "antes", "agora", "tambem", "so", "bem", "mal", "num", "numa", "ao", "aos",
  ].map(norm)
);

/** distância de edição simples, para aproximar palavras parecidas */
function distance(a: string, b: string): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > 2) return 99;
  const prev = new Array(b.length + 1);
  const cur = new Array(b.length + 1);
  for (let j = 0; j <= b.length; j++) prev[j] = j;
  for (let i = 1; i <= a.length; i++) {
    cur[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= b.length; j++) prev[j] = cur[j];
  }
  return prev[b.length];
}

const CANON = [...VOCAB];

/** aproxima uma palavra desconhecida de uma palavra do vocabulário */
function fuzzyWord(word: string): string {
  if (word.length < 4 || /^\d/.test(word) || STOP.has(word) || VOCAB.has(word)) return word;

  const limit = word.length >= 7 ? 2 : 1;
  let best = word;
  let bestDist = limit + 1;
  let ties = 0;
  for (const target of CANON) {
    const d = distance(word, target);
    if (d < bestDist) {
      best = target;
      bestDist = d;
      ties = 1;
    } else if (d === bestDist) {
      ties += 1;
    }
  }
  // empate pode mudar o sentido: melhor deixar como veio
  return bestDist <= limit && ties === 1 ? best : word;
}

/**
 * Devolve o texto pronto para o bot entender: sem acento, com as trocas
 * conhecidas e as palavras parecidas aproximadas do vocabulário.
 */
export function fixSpeech(text: string): string {
  let t = norm(text);
  for (const [re, to] of FIXES) t = t.replace(re, to);
  return t
    .split(" ")
    .map((w) => (w ? fuzzyWord(w) : w))
    .join(" ");
}

const WAKE_HINTS = ["fala", "falai", "chefe", "xefe", "patrao", "corre", "oi", "ei", "opa"];

/**
 * Escolhe, entre as transcrições que o aparelho devolveu, a que mais parece
 * um comando do app. A primeira continua sendo a preferida em caso de empate.
 */
export function pickBestTranscript(options: string[] | undefined, fallback = ""): string {
  const list = (options ?? []).map((s) => (s ?? "").trim()).filter(Boolean);
  if (list.length === 0) return fallback;
  if (list.length === 1) return list[0];

  let best = list[0];
  let bestScore = -1;
  for (const option of list) {
    const t = fixSpeech(option);
    const words = t.split(" ").filter(Boolean);
    let score = 0;
    for (const w of words) {
      if (VOCAB.has(w)) score += 2;
      else if (WAKE_HINTS.includes(w)) score += 1;
      else if (/^\d/.test(w)) score += 2;
    }
    // frase um pouco maior costuma vir mais completa
    score += Math.min(4, words.length) * 0.1;
    if (score > bestScore) {
      bestScore = score;
      best = option;
    }
  }
  return best;
}
