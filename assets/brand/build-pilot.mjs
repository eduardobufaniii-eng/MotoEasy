// gera o avatar do Piloto a partir do capacete da marca.
// sharp não é dependência do app: rode `npm i --no-save --package-lock=false sharp` antes.
import sharp from "sharp";
import path from "node:path";

const SIZE = 256;
const INNER = Math.round(SIZE * 0.88);
const SRC = path.resolve("assets/brand/icon-foreground.svg");
const OUT = path.resolve("assets/pilot-helmet.png");

// recorta o capacete transparente e centraliza ocupando 88% do avatar
const helmet = await sharp(SRC)
  .trim()
  .resize(INNER, INNER, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
  .png()
  .toBuffer();

const pad = Math.round((SIZE - INNER) / 2);

await sharp({
  create: {
    width: SIZE,
    height: SIZE,
    channels: 4,
    background: { r: 0, g: 0, b: 0, alpha: 0 },
  },
})
  .composite([{ input: helmet, left: pad, top: pad }])
  .png()
  .toFile(OUT);

console.log("ok: pilot-helmet.png");
