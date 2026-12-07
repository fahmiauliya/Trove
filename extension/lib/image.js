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

// Returns { base64, dataUrl, size }. A <canvas> and toDataURL give the bytes
// directly; reading back a Blob (OffscreenCanvas.convertToBlob + arrayBuffer) can
// stall while the popup opens.
export async function screenshotToWebp(pngDataUrl, opts = PREVIEW) {
  const img = new Image();
  img.src = pngDataUrl;
  await img.decode();
  const { sx, sy, sw, sh } = coverCrop(img.naturalWidth, img.naturalHeight, opts.width, opts.height);
  const canvas = document.createElement('canvas');
  canvas.width = opts.width;
  canvas.height = opts.height;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, opts.width, opts.height);
  const dataUrl = canvas.toDataURL('image/webp', opts.quality);
  if (!dataUrl.startsWith('data:image/webp')) throw new Error('This browser could not encode WebP.');
  const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
  return { base64, dataUrl, size: Math.floor((base64.length * 3) / 4) - (base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0) };
}
