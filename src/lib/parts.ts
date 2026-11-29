import { clamp } from "./format";
import type { Part, Vehicle } from "./types";

/**
 * Links de afiliado (opcional). Quando você tiver as tags, cole aqui:
 * Mercado Livre: https://www.mercadolivre.com.br/afiliados
 * Shopee: https://affiliate.shopee.com.br/
 */
export const AFFILIATE = {
  ml: "",
  shopee: "",
};

export type PartDef = {
  key: string;
  name: string;
  category: string;
  /** intervalo sugerido pra uso de motoboy (km) */
  intervalKm: number;
  /** faixa comum de troca encontrada em manual/oficina (km) */
  kmRange?: [number, number];
  /** dica curta mostrada no menu */
  note?: string;
  /** marcas conhecidas pra escolher sem digitar */
  brands?: string[];
  /** marcas mais em conta que costumam servir */
  budgetBrands?: string[];
  /** se for pneu, usa a medida da moto automaticamente */
  tire?: "front" | "rear";
  query: string;
  /** km já rodados na peça — usado só nos dados de demonstração */
  demoOffset?: number;
};

export const PART_CATALOG: PartDef[] = [
  {
    key: "oleo",
    name: "Óleo do motor",
    category: "Motor",
    intervalKm: 2000,
    kmRange: [1500, 3000],
    note: "Mineral 1.500–2.000 km · semissintético 2.500–3.000 km",
    brands: ["Motul", "Mobil", "Lubrax", "Castrol", "Ipiranga"],
    budgetBrands: ["Lubrax", "Ipiranga", "Br"],
    query: "óleo motor 10w30",
    demoOffset: 830,
  },
  {
    key: "filtro-oleo",
    name: "Filtro de óleo",
    category: "Motor",
    intervalKm: 6000,
    kmRange: [3000, 6000],
    note: "Troca junto com o óleo ou a cada 2 trocas",
    brands: ["Tecfil", "Mann", "Original Honda", "Original Yamaha"],
    budgetBrands: ["Tecfil", "Wega"],
    query: "filtro de óleo moto",
    demoOffset: 1200,
  },
  {
    key: "relacao",
    name: "Kit relação (corrente, coroa e pinhão)",
    category: "Transmissão",
    intervalKm: 20000,
    kmRange: [15000, 30000],
    note: "Com lubrificação em dia, passa dos 25.000 km",
    brands: ["DID", "KMC", "Regina", "RK"],
    budgetBrands: ["KMC", "Regina"],
    query: "kit relação moto",
    demoOffset: 9950,
  },
  {
    key: "pastilha",
    name: "Pastilha de freio dianteira",
    category: "Freios",
    intervalKm: 12000,
    kmRange: [8000, 15000],
    note: "Motoboy urbano costuma trocar entre 8.000 e 15.000 km",
    brands: ["Cobreq", "Fras-le", "Brembo", "Original"],
    budgetBrands: ["Cobreq", "Fras-le"],
    query: "pastilha de freio dianteira moto",
    demoOffset: 3100,
  },
  {
    key: "pastilha-tras",
    name: "Pastilha de freio traseira",
    category: "Freios",
    intervalKm: 15000,
    kmRange: [12000, 20000],
    note: "O freio traseiro costuma durar um pouco mais",
    brands: ["Cobreq", "Fras-le", "Brembo", "Original"],
    budgetBrands: ["Cobreq", "Fras-le"],
    query: "pastilha de freio traseira moto",
    demoOffset: 4200,
  },
  {
    key: "lona",
    name: "Lona de freio traseira",
    category: "Freios",
    intervalKm: 18000,
    kmRange: [15000, 25000],
    note: "Só para motos com freio a tambor",
    brands: ["Cobreq", "Fras-le", "Original"],
    budgetBrands: ["Cobreq", "Fras-le"],
    query: "lona de freio traseira moto",
  },
  {
    key: "pneu-tras",
    name: "Pneu traseiro",
    category: "Pneus",
    intervalKm: 15000,
    kmRange: [10000, 20000],
    note: "O traseiro gasta mais rápido, principalmente em entrega",
    brands: ["Pirelli", "Levorin", "Rinaldi", "Michelin", "Metzeler"],
    budgetBrands: ["Levorin", "Rinaldi", "Kenda"],
    tire: "rear",
    query: "pneu traseiro moto",
    demoOffset: 4200,
  },
  {
    key: "pneu-diant",
    name: "Pneu dianteiro",
    category: "Pneus",
    intervalKm: 20000,
    kmRange: [15000, 25000],
    note: "O dianteiro costuma durar mais que o traseiro",
    brands: ["Pirelli", "Levorin", "Rinaldi", "Michelin", "Metzeler"],
    budgetBrands: ["Levorin", "Rinaldi", "Kenda"],
    tire: "front",
    query: "pneu dianteiro moto",
    demoOffset: 5200,
  },
  {
    key: "vela",
    name: "Vela de ignição",
    category: "Motor",
    intervalKm: 12000,
    kmRange: [10000, 12000],
    note: "Vela de irídio chega a 30.000 km",
    brands: ["NGK", "Bosch", "Denso"],
    budgetBrands: ["NGK", "Bosch"],
    query: "vela de ignição moto",
    demoOffset: 2400,
  },
  {
    key: "filtro-ar",
    name: "Filtro de ar",
    category: "Motor",
    intervalKm: 10000,
    kmRange: [6000, 12000],
    note: "Em cidade com muita poeira, troque antes",
    brands: ["Tecfil", "Original Honda", "Original Yamaha"],
    budgetBrands: ["Tecfil", "Wega"],
    query: "filtro de ar moto",
    demoOffset: 1100,
  },
  {
    key: "fluido-freio",
    name: "Fluido de freio",
    category: "Freios",
    intervalKm: 12000,
    kmRange: [10000, 20000],
    note: "Troque a cada 12.000 km ou 1 ano",
    brands: ["Bosch", "Motul", "Fras-le"],
    budgetBrands: ["Bosch", "Fras-le"],
    query: "fluido de freio moto dot 4",
  },
  {
    key: "bateria",
    name: "Bateria",
    category: "Elétrica",
    intervalKm: 24000,
    kmRange: [20000, 30000],
    note: "Em média, dura de 2 a 3 anos",
    brands: ["Yuasa", "Moura", "Bosch", "Heliar"],
    budgetBrands: ["Moura", "Heliar"],
    query: "bateria moto",
    demoOffset: 8000,
  },
];

/** modelos populares: medida de pneu e óleo pra sugerir sem digitar */
export type MotoModel = {
  model: string;
  front: string;
  rear: string;
  oil: string;
};

export const MOTO_MODELS: MotoModel[] = [
  { model: "Honda CG 160 Fan", front: "80/100-18", rear: "90/90-18", oil: "10W30" },
  { model: "Honda CG 160 Titan", front: "80/100-18", rear: "100/80-18", oil: "10W30" },
  { model: "Honda Biz 125", front: "80/100-17", rear: "90/90-17", oil: "10W30" },
  { model: "Honda Pop 110i", front: "80/100-14", rear: "90/90-14", oil: "10W30" },
  { model: "Honda NXR 160 Bros", front: "90/90-19", rear: "110/90-17", oil: "10W30" },
  { model: "Honda PCX 160", front: "100/80-14", rear: "120/70-14", oil: "10W30" },
  { model: "Yamaha Factor 150", front: "90/90-18", rear: "110/80-18", oil: "20W50" },
  { model: "Yamaha Fazer 250", front: "100/80-17", rear: "130/70-17", oil: "20W50" },
  { model: "Yamaha Crosser 150", front: "90/90-19", rear: "110/90-17", oil: "20W50" },
];

const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

export function motoModelInfo(vehicle: Vehicle): MotoModel | null {
  const target = norm(vehicle.model);
  if (!target) return null;
  return (
    MOTO_MODELS.find((m) => norm(m.model) === target) ??
    MOTO_MODELS.find((m) => {
      const short = norm(m.model).replace(/^(honda|yamaha)\s+/, "");
      return target.includes(short) || short.includes(target);
    }) ??
    null
  );
}

export type PartStatus = "ok" | "soon" | "late";

export function partState(p: Part, km: number) {
  const interval = p.intervalKm > 0 ? p.intervalKm : 1;
  const base = Number.isFinite(p.lastKm) ? Math.max(0, p.lastKm) : km;
  const used = Math.max(0, km - base);
  const remaining = interval - used;
  const pct = used / interval;
  const status: PartStatus = pct >= 1 ? "late" : pct >= 0.8 ? "soon" : "ok";
  return { used, remaining, pct: clamp(pct, 0, 1), status };
}

export const statusLabel = (s: PartStatus, remaining: number) => {
  if (s === "late") {
    if (remaining < 0) return `Atrasada há ${Math.abs(remaining)} km`;
    return "Hora de trocar";
  }
  return `Faltam ${Math.max(0, remaining)} km`;
};

/**
 * O óleo do motor é controlado pelos campos da própria moto (oilLastKm/oilInterval).
 * Esta peça virtual permite que ele apareça nos mesmos avisos e links de compra das outras peças.
 */
export function vehicleOilPart(vehicle: Vehicle): Part {
  const def = PART_CATALOG.find((d) => d.key === "oleo");
  return {
    id: `oil-${vehicle.id}`,
    vehicleId: vehicle.id,
    key: "oleo",
    name: def?.name ?? "Óleo do motor",
    category: def?.category ?? "Motor",
    intervalKm: vehicle.oilInterval > 0 ? vehicle.oilInterval : def?.intervalKm ?? 1000,
    lastKm: Math.max(0, vehicle.oilLastKm || 0),
    brand: null,
    model: null,
  };
}

export const isOilPart = (p: Part) => p.id.startsWith("oil-");

const slug = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

export function partSize(p: Part, vehicle: Vehicle) {
  if (p.model && p.model.trim()) return p.model.trim();
  const info = motoModelInfo(vehicle);
  if (!info) return "";
  const def = PART_CATALOG.find((d) => d.key === p.key);
  if (def?.tire === "front") return info.front;
  if (def?.tire === "rear") return info.rear;
  if (p.key === "pneu-diant") return info.front;
  if (p.key === "pneu-tras") return info.rear;
  return "";
}

export function searchQuery(part: Part, vehicle: Vehicle) {
  const model = `${vehicle.model} ${vehicle.year}`.trim();
  const size = partSize(part, vehicle);
  const brand = part.brand?.trim() ? `${part.brand.trim()} ` : "";
  return `${brand}${part.name} ${size} ${model}`.replace(/\s+/g, " ").trim();
}

export function budgetQuery(part: Part, vehicle: Vehicle) {
  return `${searchQuery(part, vehicle)} barato`.replace(/\s+/g, " ").trim();
}

export function mercadoLivreUrl(part: Part, vehicle: Vehicle) {
  const base = "https://lista.mercadolivre.com.br/" + slug(searchQuery(part, vehicle));
  return AFFILIATE.ml ? `${base}?matt_tool=${AFFILIATE.ml}` : base;
}

export function shopeeUrl(part: Part, vehicle: Vehicle) {
  const base = "https://shopee.com.br/search?keyword=" + encodeURIComponent(searchQuery(part, vehicle));
  return AFFILIATE.shopee ? `${base}&af_id=${AFFILIATE.shopee}` : base;
}

export function budgetMercadoLivreUrl(part: Part, vehicle: Vehicle) {
  return "https://lista.mercadolivre.com.br/" + slug(budgetQuery(part, vehicle));
}

export function budgetShopeeUrl(part: Part, vehicle: Vehicle) {
  return "https://shopee.com.br/search?keyword=" + encodeURIComponent(budgetQuery(part, vehicle));
}

export function partDef(key: string) {
  return PART_CATALOG.find((d) => d.key === key);
}

export function budgetBrandsFor(key: string) {
  return partDef(key)?.budgetBrands ?? [];
}

export const partIcon = (category: string): string => {
  switch (category) {
    case "Motor":
      return "water-outline";
    case "Transmissão":
      return "git-compare-outline";
    case "Freios":
      return "disc-outline";
    case "Pneus":
      return "ellipse-outline";
    case "Elétrica":
      return "flash-outline";
    default:
      return "construct-outline";
  }
};

export function makePart(
  def: PartDef,
  vehicleId: string,
  km: number,
  demo = false,
  extra: { brand?: string; model?: string; lastKm?: number; intervalKm?: number } = {}
): Part {
  const used = demo ? def.demoOffset ?? 0 : 0;
  return {
    id: `${vehicleId}-${def.key}`,
    vehicleId,
    key: def.key,
    name: def.name,
    category: def.category,
    intervalKm: extra.intervalKm && extra.intervalKm > 0 ? extra.intervalKm : def.intervalKm,
    lastKm:
      extra.lastKm !== undefined && extra.lastKm >= 0
        ? Math.round(extra.lastKm)
        : Math.max(0, Math.round(km - used)),
    brand: extra.brand?.trim() || null,
    model: extra.model?.trim() || null,
    updatedAt: new Date().toISOString(),
  };
}
