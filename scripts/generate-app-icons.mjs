/**
 * Genera iconos, splash, favicon y logo interno a partir del icono nuevo
 * de assets/brand/app-icon-1024.png.
 *
 * Uso: node scripts/generate-app-icons.mjs
 */
import fs from 'node:fs';
import path from 'node:path';

import sharp from 'sharp';

import { BRAND_COLORS, assetsDir, brandDir, centerBrandSvg, loadBrandSvg, renderSvg, svgDocument } from './lib/brandSvg.mjs';

const CANVAS = 1024;
const masterIcon = path.join(brandDir, 'app-icon-1024.png');
const mark = loadBrandSvg('progline-mark.svg');

/** Android recorta el icono adaptativo con máscaras de hasta 66/108 del lienzo (círculo seguro). */
const ADAPTIVE_MARK_WIDTH = 0.48;
const ADAPTIVE_SAFE_RADIUS = (66 / 108 / 2) * CANVAS;
const OPTICAL_OFFSET_Y = 0.015;

const output = (name) => path.join(assetsDir, name);

async function assertInsideAdaptiveSafeZone(filePath) {
  const { data, info } = await sharp(filePath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const center = info.width / 2;
  let maxDistance = 0;
  for (let y = 0; y < info.height; y += 1) {
    for (let x = 0; x < info.width; x += 1) {
      if (data[(y * info.width + x) * 4 + 3] < 8) continue;
      maxDistance = Math.max(maxDistance, Math.hypot(x + 0.5 - center, y + 0.5 - center));
    }
  }
  if (maxDistance > ADAPTIVE_SAFE_RADIUS) {
    throw new Error(
      `${path.basename(filePath)} se sale de la zona segura de Android (${maxDistance.toFixed(0)} px > ${ADAPTIVE_SAFE_RADIUS.toFixed(0)} px)`,
    );
  }
}

/** App Store rechaza iconos con canal alfa: los iconos a sangre se guardan sin transparencia. */
async function writeOpaqueMaster(filePath) {
  await sharp(masterIcon).resize(CANVAS, CANVAS).flatten({ background: '#000000' }).removeAlpha().png().toFile(filePath);
}

async function main() {
  if (!fs.existsSync(masterIcon)) {
    throw new Error('Falta assets/brand/app-icon-1024.png');
  }

  await writeOpaqueMaster(output('icon.png'));
  await writeOpaqueMaster(output('ios-icon.png'));
  await writeOpaqueMaster(output('splash-icon.png'));

  const adaptiveIcon = await sharp(masterIcon).resize(420, 420).png().toBuffer();
  await sharp({
    create: { width: CANVAS, height: CANVAS, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite([{ input: adaptiveIcon, gravity: 'centre' }])
    .png()
    .toFile(output('android-icon-foreground.png'));
  await sharp({ create: { width: CANVAS, height: CANVAS, channels: 3, background: '#000000' } })
    .png()
    .toFile(output('android-icon-background.png'));

  const monochrome = svgDocument(
    CANVAS,
    CANVAS,
    centerBrandSvg(mark, {
      canvas: CANVAS,
      widthRatio: ADAPTIVE_MARK_WIDTH,
      offsetY: OPTICAL_OFFSET_Y,
      ink: BRAND_COLORS.white,
      monochrome: true,
    }),
  );
  await renderSvg(monochrome).png().toFile(output('android-icon-monochrome.png'));
  await assertInsideAdaptiveSafeZone(output('android-icon-foreground.png'));

  await sharp(masterIcon).resize(512, 512).png().toFile(output('app-logo.png'));
  await sharp(masterIcon).resize(48, 48, { kernel: 'lanczos3' }).png().toFile(output('favicon.png'));

  console.log('Iconos generados en assets/ desde assets/brand/app-icon-1024.png');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
