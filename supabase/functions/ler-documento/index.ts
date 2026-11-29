// ============================================================
// No Corre! · leitura de documento da moto (CRLV / CRV / ATPV-e)
// Recebe { file: base64, mime } e devolve os dados em JSON.
//
// Precisa de uma chave gratuita do Google AI Studio:
//   npx supabase secrets set GEMINI_API_KEY=... --project-ref <ref>
// ============================================================

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const API = "https://generativelanguage.googleapis.com/v1beta";
const MAX_BYTES = 9 * 1024 * 1024;
const ACCEPTED = ["application/pdf", "image/jpeg", "image/png", "image/webp", "image/heic"];

const PROMPT = `Você lê documentos veiculares brasileiros (CRLV, CRV, ATPV-e, licenciamento, IPVA, seguro).
Leia o arquivo inteiro e devolva SOMENTE os dados do veículo em JSON, seguindo o formato pedido.

Regras:
- renavam: somente os dígitos, de 9 a 11 números.
- plate: placa sem hífen, em maiúsculas, formato ABC1234 (antiga) ou ABC1D23 (Mercosul).
- chassis: 17 caracteres em maiúsculas, sem espaços.
- brand: só a marca, por exemplo "HONDA", "YAMAHA", "SHINERAY".
- model: o modelo sem a marca, por exemplo "CG 160 TITAN", "FACTOR 150".
- yearFab e yearModel: 4 dígitos cada.
- category: como está no documento, por exemplo "PARTICULAR", "ALUGUEL", "OFICIAL".
- fuel: como está no documento, por exemplo "GASOLINA", "ÁLCOOL", "FLEX".
- exercise: o ano do exercício do documento, 4 dígitos.
- city e uf: município e estado do emplacamento. uf com 2 letras.
- dueDate: só preencha se o documento mostrar uma data de vencimento explícita, no formato AAAA-MM-DD. Se não houver, devolva "".
- kind: "crlv" para CRLV/CRV, "ipva" para IPVA, "licenciamento" para licenciamento/DPVAT, "seguro" para seguro, "outro" quando não souber.
- name: nome curto do documento, por exemplo "CRLV 2026".
- confidence: "alta", "media" ou "baixa" conforme a legibilidade.

Não invente nenhum dado. Quando não conseguir ler um campo com segurança, devolva "" nesse campo.
Nunca inclua nome, CPF ou endereço do proprietário.`;

const SCHEMA = {
  type: "OBJECT",
  properties: {
    kind: { type: "STRING", enum: ["crlv", "ipva", "licenciamento", "seguro", "outro"] },
    name: { type: "STRING" },
    dueDate: { type: "STRING" },
    renavam: { type: "STRING" },
    plate: { type: "STRING" },
    chassis: { type: "STRING" },
    brand: { type: "STRING" },
    model: { type: "STRING" },
    yearFab: { type: "STRING" },
    yearModel: { type: "STRING" },
    category: { type: "STRING" },
    fuel: { type: "STRING" },
    exercise: { type: "STRING" },
    city: { type: "STRING" },
    uf: { type: "STRING" },
    confidence: { type: "STRING", enum: ["alta", "media", "baixa"] },
  },
  required: [
    "kind",
    "name",
    "dueDate",
    "renavam",
    "plate",
    "chassis",
    "brand",
    "model",
    "yearFab",
    "yearModel",
    "category",
    "fuel",
    "exercise",
    "city",
    "uf",
    "confidence",
  ],
};

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "Content-Type": "application/json" },
  });

const text = (v: unknown, max = 80) =>
  typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "";

const onlyDigits = (v: unknown, max: number) =>
  typeof v === "string" ? v.replace(/\D+/g, "").slice(0, max) : "";

const onlyAlnum = (v: unknown, max: number) =>
  typeof v === "string" ? v.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, max) : "";

let cachedModel = "";

async function chooseModel(key: string): Promise<string> {
  const override = (Deno.env.get("GEMINI_MODEL") ?? "").trim();
  if (override) return override;
  if (cachedModel) return cachedModel;

  const res = await fetch(`${API}/models?pageSize=100&key=${encodeURIComponent(key)}`);
  if (!res.ok) {
    if (res.status === 400 || res.status === 403) {
      throw new HttpError(503, "A chave da leitura automática está inválida.");
    }
    throw new HttpError(503, "Não consegui falar com o leitor de documentos.");
  }

  const body = (await res.json()) as {
    models?: { name?: string; supportedGenerationMethods?: string[] }[];
  };

  const usable = (body.models ?? [])
    .filter((m) => (m.supportedGenerationMethods ?? []).includes("generateContent"))
    .map((m) => (m.name ?? "").replace(/^models\//, ""))
    .filter((name) => name && !/(embedding|aqa|imagen|veo|tts|image|live)/.test(name));

  const score = (name: string) => {
    if (/flash-lite/.test(name) && !/preview|exp/.test(name)) return 0;
    if (/flash/.test(name) && !/preview|exp/.test(name)) return 1;
    if (/flash-lite/.test(name)) return 2;
    if (/flash/.test(name)) return 3;
    if (/pro/.test(name)) return 4;
    return 5;
  };

  usable.sort((a, b) => score(a) - score(b));
  if (!usable.length) throw new HttpError(503, "Nenhum modelo de leitura disponível nesta chave.");
  cachedModel = usable[0];
  return cachedModel;
}

type GeminiBody = {
  candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[];
  promptFeedback?: { blockReason?: string };
  error?: { message?: string; status?: string };
};

async function generate(
  model: string,
  key: string,
  file: string,
  mime: string
): Promise<string> {
  const url = `${API}/models/${model}:generateContent?key=${encodeURIComponent(key)}`;

  const call = (withThinking: boolean) =>
    fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [
          {
            role: "user",
            parts: [{ text: PROMPT }, { inline_data: { mime_type: mime, data: file } }],
          },
        ],
        generationConfig: {
          temperature: 0,
          maxOutputTokens: 2048,
          responseMimeType: "application/json",
          responseSchema: SCHEMA,
          ...(withThinking ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
        },
      }),
    });

  const withThinking = /^gemini-2\.5/.test(model);
  let res = await call(withThinking);
  // O thinkingBudget 0 só existe nos modelos 2.5. Nos modelos novos o 400 vem
  // com mensagem genérica, então a chamada é refeita sem thinking.
  if (res.status === 400 && withThinking) {
    res = await call(false);
  }

  if (res.status === 429) {
    throw new HttpError(429, "Muitas leituras em pouco tempo. Espere um minuto e tente de novo.");
  }
  if (res.status === 403) {
    throw new HttpError(503, "A chave da leitura automática não tem permissão para ler documentos.");
  }
  if (res.status === 400) {
    throw new HttpError(503, "O leitor não aceitou esse arquivo. Tente outra foto ou o PDF.");
  }
  if (!res.ok) {
    throw new HttpError(503, "O leitor de documentos falhou agora. Tente de novo em instantes.");
  }

  const body = (await res.json()) as GeminiBody;
  if (body.promptFeedback?.blockReason) {
    throw new HttpError(422, "O arquivo foi bloqueado na leitura. Envie outra foto ou o PDF.");
  }

  const candidate = body.candidates?.[0];
  const out = (candidate?.content?.parts ?? [])
    .map((p) => p.text ?? "")
    .join("")
    .trim();

  if (!out) {
    throw new HttpError(422, "Não consegui ler esse arquivo. Tente uma foto mais nítida.");
  }
  return out;
}

function parseJson(raw: string): Record<string, unknown> {
  const clean = raw
    .replace(/^```(?:json)?/i, "")
    .replace(/```$/i, "")
    .trim();
  try {
    return JSON.parse(clean) as Record<string, unknown>;
  } catch {
    const start = clean.indexOf("{");
    const end = clean.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(clean.slice(start, end + 1)) as Record<string, unknown>;
      } catch {
        // segue para o erro padrão
      }
    }
    throw new HttpError(422, "A leitura saiu incompleta. Tente de novo.");
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ ok: false, error: "Método não permitido." }, 405);

  const key = (Deno.env.get("GEMINI_API_KEY") ?? "").trim();
  if (!key) {
    return json(
      {
        ok: false,
        error:
          "Leitura automática ainda não está ligada. Falta configurar a chave GEMINI_API_KEY no Supabase.",
      },
      503
    );
  }

  let payload: { file?: string; mime?: string };
  try {
    payload = (await req.json()) as { file?: string; mime?: string };
  } catch {
    return json({ ok: false, error: "Pedido inválido." }, 400);
  }

  const file = (payload.file ?? "").replace(/^data:[^,]+,/, "").replace(/\s+/g, "");
  const mime = (payload.mime ?? "").toLowerCase().split(";")[0];

  if (!file) return json({ ok: false, error: "Nenhum arquivo recebido." }, 400);
  if (!ACCEPTED.includes(mime)) {
    return json({ ok: false, error: "Formato não aceito. Envie PDF, JPG ou PNG." }, 415);
  }
  if ((file.length * 3) / 4 > MAX_BYTES) {
    return json({ ok: false, error: "O arquivo é muito grande. Envie um PDF de até 9 MB." }, 413);
  }

  try {
    const model = await chooseModel(key);
    const raw = await generate(model, key, file, mime);
    const data = parseJson(raw);

    const fields = {
      renavam: onlyDigits(data.renavam, 11),
      plate: onlyAlnum(data.plate, 7),
      chassis: onlyAlnum(data.chassis, 17),
      brand: text(data.brand, 40),
      model: text(data.model, 60),
      yearFab: onlyDigits(data.yearFab, 4),
      yearModel: onlyDigits(data.yearModel, 4),
      category: text(data.category, 24),
      fuel: text(data.fuel, 24),
      exercise: onlyDigits(data.exercise, 4),
      city: text(data.city, 48),
      uf: (typeof data.uf === "string" ? data.uf.toUpperCase().replace(/[^A-Z]/g, "") : "").slice(0, 2),
    };

    const missing: string[] = [];
    if (!fields.renavam) missing.push("RENAVAM");
    if (!fields.plate) missing.push("Placa");
    if (!fields.chassis) missing.push("Chassi");
    if (!fields.model) missing.push("Modelo");

    const kindRaw = text(data.kind, 20).toLowerCase();
    const kind = ["crlv", "ipva", "licenciamento", "seguro", "outro"].includes(kindRaw)
      ? kindRaw
      : "outro";

    const dueDate = /^\d{4}-\d{2}-\d{2}$/.test(text(data.dueDate, 10))
      ? text(data.dueDate, 10)
      : "";

    return json({
      ok: true,
      model,
      kind,
      name: text(data.name, 48),
      dueDate,
      fields,
      missing,
      confidence: ["alta", "media", "baixa"].includes(text(data.confidence, 10))
        ? text(data.confidence, 10)
        : "baixa",
    });
  } catch (err) {
    if (err instanceof HttpError) return json({ ok: false, error: err.message }, err.status);
    console.error("ler-documento", err);
    return json(
      { ok: false, error: "Não consegui ler o documento agora. Tente de novo." },
      500
    );
  }
});
