import { Platform } from "react-native";
import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import { hasSupabase, supabase } from "./supabase";
import type { DocFields, DocKind } from "./types";

/** Limite do arquivo que vai para a leitura (base64 cresce ~33%). */
const MAX_BYTES = 9 * 1024 * 1024;

export class DocScanError extends Error {}

export type PickedDoc = {
  base64: string;
  mime: string;
  name: string;
};

export type ScanResult = {
  kind: DocKind;
  name: string;
  dueDate: string;
  fields: DocFields;
  /** campos importantes que não foram encontrados */
  missing: string[];
  /** alta, media ou baixa */
  confidence: string;
};

const KINDS: DocKind[] = ["crlv", "ipva", "licenciamento", "seguro", "outro"];

const digits = (v?: string | null) => (v ?? "").replace(/\D+/g, "");
const upper = (v?: string | null) =>
  (v ?? "")
    .replace(/[^0-9A-Za-zÀ-ÿ /.-]+/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toUpperCase();

/** Deixa os dados no padrão do app e descarta o que veio vazio. */
export function cleanDocFields(input: Partial<DocFields> | null | undefined): DocFields {
  const out: DocFields = {};
  if (!input) return out;

  const renavam = digits(input.renavam).slice(0, 11);
  if (renavam) out.renavam = renavam;

  const plate = (input.plate ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 7);
  if (plate) out.plate = plate;

  const chassis = (input.chassis ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 17);
  if (chassis) out.chassis = chassis;

  const brand = upper(input.brand).slice(0, 40);
  if (brand) out.brand = brand;

  const model = upper(input.model).slice(0, 60);
  if (model) out.model = model;

  const yearFab = digits(input.yearFab).slice(0, 4);
  if (yearFab) out.yearFab = yearFab;

  const yearModel = digits(input.yearModel).slice(0, 4);
  if (yearModel) out.yearModel = yearModel;

  const category = upper(input.category).slice(0, 24);
  if (category) out.category = category;

  const fuel = upper(input.fuel).slice(0, 24);
  if (fuel) out.fuel = fuel;

  const exercise = digits(input.exercise).slice(0, 4);
  if (exercise) out.exercise = exercise;

  const city = upper(input.city).slice(0, 48);
  if (city) out.city = city;

  const uf = (input.uf ?? "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 2);
  if (uf) out.uf = uf;

  return out;
}

export const docFieldCount = (fields?: DocFields | null) =>
  Object.values(cleanDocFields(fields)).filter(Boolean).length;

/** Resumo curto para mostrar no cartão do documento. */
export function docFieldSummary(fields?: DocFields | null): string {
  const f = cleanDocFields(fields);
  const parts: string[] = [];
  if (f.plate) parts.push(`Placa ${f.plate}`);
  if (f.renavam) parts.push(`RENAVAM ${f.renavam}`);
  const model = [f.brand, f.model].filter(Boolean).join(" ");
  if (model) parts.push(model);
  if (f.yearModel) parts.push(`ano ${f.yearModel}`);
  return parts.join(" · ");
}

async function readNativeBase64(uri: string): Promise<string> {
  const { File } = await import("expo-file-system");
  const file = new File(uri);
  if (file.size && file.size > MAX_BYTES) {
    throw new DocScanError("O arquivo é muito grande. Envie um PDF de até 9 MB.");
  }
  return file.base64();
}

/** Abre o seletor de arquivos e devolve o PDF em base64. */
export async function pickPdf(): Promise<PickedDoc | null> {
  const res = await DocumentPicker.getDocumentAsync({
    type: "application/pdf",
    copyToCacheDirectory: true,
    base64: true,
  });
  if (res.canceled || !res.assets?.length) return null;

  const asset = res.assets[0];
  if (asset.size && asset.size > MAX_BYTES) {
    throw new DocScanError("O arquivo é muito grande. Envie um PDF de até 9 MB.");
  }

  let base64 = asset.base64 ?? "";
  if (!base64) {
    if (Platform.OS === "web") {
      throw new DocScanError("Não consegui abrir esse PDF. Tente de novo.");
    }
    base64 = await readNativeBase64(asset.uri);
  }

  return {
    base64,
    mime: asset.mimeType || "application/pdf",
    name: asset.name || "documento.pdf",
  };
}

/** Abre a galeria (ou a câmera) e devolve a foto em base64. */
export async function pickPhoto(source: "library" | "camera"): Promise<PickedDoc | null> {
  const options: ImagePicker.ImagePickerOptions = {
    mediaTypes: ["images"],
    quality: 0.7,
    base64: true,
    allowsEditing: false,
  };

  let res: ImagePicker.ImagePickerResult;
  if (source === "camera") {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      throw new DocScanError("Sem permissão para usar a câmera. Libere nos ajustes do celular.");
    }
    res = await ImagePicker.launchCameraAsync(options);
  } else {
    res = await ImagePicker.launchImageLibraryAsync(options);
  }

  if (res.canceled || !res.assets?.length) return null;

  const asset = res.assets[0];
  if (!asset.base64) {
    throw new DocScanError("Não consegui ler essa foto. Tente outra.");
  }

  const bytes = Math.round((asset.base64.length * 3) / 4);
  if (bytes > MAX_BYTES) {
    throw new DocScanError("A foto é muito grande. Tire de novo com menos resolução.");
  }

  return {
    base64: asset.base64,
    mime: asset.mimeType || "image/jpeg",
    name: asset.fileName || "documento.jpg",
  };
}

type ScanPayload = {
  ok?: boolean;
  error?: string;
  kind?: string;
  name?: string;
  dueDate?: string;
  fields?: Partial<DocFields>;
  missing?: string[];
  confidence?: string;
};

async function functionError(error: unknown): Promise<string> {
  const ctx = (error as { context?: Response }).context;
  try {
    const body = (await ctx?.json()) as { error?: string } | undefined;
    if (body?.error) return body.error;
  } catch {
    // resposta sem JSON: cai no texto padrão
  }
  return "";
}

/** Envia o arquivo para a função do Supabase e devolve os dados lidos. */
export async function scanDocument(file: PickedDoc): Promise<ScanResult> {
  if (!hasSupabase || !supabase) {
    throw new DocScanError("A leitura automática precisa de conexão com a nuvem.");
  }

  const { data, error } = await supabase.functions.invoke("ler-documento", {
    body: { file: file.base64, mime: file.mime, name: file.name },
  });

  if (error) {
    const detail = await functionError(error);
    throw new DocScanError(detail || "Não consegui ler o documento agora. Tente de novo.");
  }

  const payload = (data ?? {}) as ScanPayload;
  if (payload.ok === false) {
    throw new DocScanError(payload.error || "Não consegui ler o documento agora.");
  }

  const fields = cleanDocFields(payload.fields);
  if (docFieldCount(fields) === 0) {
    throw new DocScanError(
      "Não achei os dados nesse arquivo. Veja se o documento está legível ou preencha na mão."
    );
  }

  const kind = KINDS.includes(payload.kind as DocKind) ? (payload.kind as DocKind) : "outro";
  const dueDate = /^\d{4}-\d{2}-\d{2}$/.test(payload.dueDate ?? "") ? payload.dueDate! : "";

  return {
    kind,
    name: (payload.name ?? "").trim().slice(0, 48),
    dueDate,
    fields,
    missing: Array.isArray(payload.missing) ? payload.missing.slice(0, 6) : [],
    confidence: (payload.confidence ?? "").toLowerCase(),
  };
}
