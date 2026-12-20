import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const root = process.cwd();
const svgPath = path.join(root, "public", "brand", "brand-mark.svg");
const outDir = path.join(root, "public", "icons");
fs.mkdirSync(outDir, { recursive: true });

const svgBuffer = fs.readFileSync(svgPath);

await sharp(svgBuffer, { density: 384 })
  .resize(192, 192)
  .png({ compressionLevel: 9 })
  .toFile(path.join(outDir, "icon-192.png"));

await sharp(svgBuffer, { density: 512 })
  .resize(512, 512)
  .png({ compressionLevel: 9 })
  .toFile(path.join(outDir, "icon-512.png"));

// Maskable icon keeps foreground within safe ~72% zone on solid emerald background.
const innerMaskable = await sharp(svgBuffer, { density: 512 })
  .resize(368, 368)
  .png()
  .toBuffer();

await sharp({
  create: {
    width: 512,
    height: 512,
    channels: 4,
    background: { r: 5, g: 150, b: 105, alpha: 1 },
  },
})
  .composite([{ input: innerMaskable, gravity: "center" }])
  .png({ compressionLevel: 9 })
  .toFile(path.join(outDir, "icon-maskable-512.png"));

// Apple touch icon (180x180, opaque emerald backdrop for iOS Home Screen).
const innerApple = await sharp(svgBuffer, { density: 360 })
  .resize(140, 140)
  .png()
  .toBuffer();

await sharp({
  create: {
    width: 180,
    height: 180,
    channels: 4,
    background: { r: 5, g: 150, b: 105, alpha: 1 },
  },
})
  .composite([{ input: innerApple, gravity: "center" }])
  .png({ compressionLevel: 9 })
  .toFile(path.join(outDir, "apple-touch-icon.png"));

console.log("Generated PWA icons in public/icons.");
