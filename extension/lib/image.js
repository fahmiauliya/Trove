// The screenshot as a preview like the ones `npm run previews` makes:
// 480 × 300 (16:10) WebP at quality 0.7. The capture is cropped to 16:10 from the
// top (the first screen of the page), centred sideways, then scaled down.

export const PREVIEW = { width: 480, height: 300, quality: 0.7 };

export function coverCrop(srcW, srcH, outW = PREVIEW.width, outH = PREVIEW.height) {
  const want = outW / outH;
  if (srcW / srcH > want) {
    const w = Math.round(srcH * want);
    return { sx: Math.round((srcW - w) / 2), sy: 0, sw: w, sh: srcH };
  }
  return { sx: 0, sy: 0, sw: srcW, sh: Math.round(srcW / want) };
}

export async function screenshotToWebp(dataUrl, opts = PREVIEW) {
  const src = await (await fetch(dataUrl)).blob();
  const bitmap = await createImageBitmap(src);
  const { sx, sy, sw, sh } = coverCrop(bitmap.width, bitmap.height, opts.width, opts.height);
  const canvas = new OffscreenCanvas(opts.width, opts.height);
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, opts.width, opts.height);
  bitmap.close();
  const blob = await canvas.convertToBlob({ type: 'image/webp', quality: opts.quality });
  if (blob.type !== 'image/webp') throw new Error('This browser could not encode WebP.');
  return blob;
}
