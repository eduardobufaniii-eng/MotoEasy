// gera os assets de ícone a partir da arte do capacete.
// sharp não é dependência do app: rode `npm i --no-save --package-lock=false sharp` antes.
import sharp from "sharp";
import { mkdir } from "node:fs/promises";
import path from "node:path";

const OUT = path.resolve("assets");
const BRAND = path.join(OUT, "brand");
await mkdir(BRAND, { recursive: true });

const SHELL =
  "M256 70 C340 70 402 132 407 222 C410 276 405 322 397 356 C388 398 358 428 314 430 C292 431 220 431 198 430 C154 428 124 398 115 356 C107 322 102 276 105 222 C110 132 172 70 256 70 Z";
const VISOR =
  "M150 224 C150 204 166 190 186 190 L326 190 C346 190 362 204 362 224 L362 262 C362 288 336 304 310 306 C290 307 222 307 202 306 C176 304 150 288 150 262 Z";
const TOP_VENT =
  "M236.5 112 H275.5 A6.5 6.5 0 0 1 282 118.5 A6.5 6.5 0 0 1 275.5 125 H236.5 A6.5 6.5 0 0 1 230 118.5 A6.5 6.5 0 0 1 236.5 112 Z";
const CHIN_SLOT =
  "M227 364 H285 A13 13 0 0 1 298 377 A13 13 0 0 1 285 390 H227 A13 13 0 0 1 214 377 A13 13 0 0 1 227 364 Z";

const COLOR = `
  <path d="${SHELL}" fill="#3DFF8B"/>
  <rect x="230" y="112" width="52" height="13" rx="6.5" fill="#070A08" opacity=".28"/>
  <path d="${VISOR}" fill="#070A08"/>
  <path d="M186 282 L246 208" stroke="#7BFFB5" stroke-opacity=".22" stroke-width="12" stroke-linecap="round"/>
  <path d="M150 182 C190 164 322 164 362 182" stroke="#070A08" stroke-opacity=".16" stroke-width="6" fill="none" stroke-linecap="round"/>
  <path d="M116 332 C170 320 210 338 256 338 C302 338 342 320 396 332" stroke="#070A08" stroke-opacity=".22" stroke-width="7" fill="none" stroke-linecap="round"/>
  <path d="M226 358 L286 358 L298 394 L214 394 Z" fill="#070A08" opacity=".16"/>
  <rect x="230" y="364" width="9" height="24" rx="4.5" fill="#070A08"/>
  <rect x="251.5" y="364" width="9" height="24" rx="4.5" fill="#070A08"/>
  <rect x="273" y="364" width="9" height="24" rx="4.5" fill="#070A08"/>
  <circle cx="134" cy="256" r="12" fill="#070A08"/>
  <circle cx="378" cy="256" r="12" fill="#070A08"/>
  <circle cx="134" cy="256" r="3" fill="#3DFF8B" opacity=".55"/>
  <circle cx="378" cy="256" r="3" fill="#3DFF8B" opacity=".55"/>
`;

const MONO = `
  <path d="${SHELL} ${VISOR} ${TOP_VENT} ${CHIN_SLOT}" fill="#FFFFFF" fill-rule="evenodd"/>
`;

// helmet art is authored in a 512 box; shell bbox = 308 x 360, center (256, 250)
const wrap = (size, scale, content, bg) => {
  const tx = size / 2 - scale * 256;
  const ty = size / 2 - scale * 250;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
    ${bg ? `<rect width="${size}" height="${size}" fill="${bg}"/>` : ""}
    <g transform="translate(${tx.toFixed(2)} ${ty.toFixed(2)}) scale(${scale.toFixed(5)})">${content}</g>
  </svg>`;
};

const ICON = 1024;
const BG = "#070A08";

// launcher: helmet at 70% of the canvas
const fullSvg = wrap(ICON, (0.7 * ICON) / 360, COLOR, BG);
// adaptive foreground: kept inside the 66% safe circle
const fgScale = (0.5 * ICON) / 360;
const fgSvg = wrap(ICON, fgScale, COLOR, null);
const monoSvg = wrap(ICON, fgScale, MONO, null);
// splash: a bit smaller than the launcher
const splashSvg = wrap(ICON, (0.4 * ICON) / 360, COLOR, BG);
// favicon
const faviconSvg = wrap(196, (0.7 * 196) / 360, COLOR, BG);

await Promise.all([
  sharp(Buffer.from(fullSvg)).png().toFile(path.join(OUT, "icon.png")),
  sharp(Buffer.from(fgSvg)).png().toFile(path.join(OUT, "android-icon-foreground.png")),
  sharp(Buffer.from(monoSvg)).png().toFile(path.join(OUT, "android-icon-monochrome.png")),
  sharp(Buffer.from(splashSvg)).png().toFile(path.join(OUT, "splash-icon.png")),
  sharp(Buffer.from(faviconSvg)).png().toFile(path.join(OUT, "favicon.png")),
]);

const { writeFile } = await import("node:fs/promises");
await writeFile(path.join(BRAND, "icon.svg"), fullSvg);
await writeFile(path.join(BRAND, "icon-foreground.svg"), fgSvg);
await writeFile(path.join(BRAND, "icon-monochrome.svg"), monoSvg);

console.log("ok: icon, adaptive, monochrome, splash, favicon");
