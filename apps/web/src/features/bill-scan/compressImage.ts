// OWNER: Tirth (apps/web). Client-side bill image compression to max 1600px JPEG before upload.
export interface CompressedImage {
  dataUrl: string;
  base64: string;
  mimeType: 'image/jpeg';
  width: number;
  height: number;
  originalBytes: number;
  compressedBytes: number;
}

export const MAX_DIMENSION_PX = 1600;
export const JPEG_QUALITY = 0.82;

/** Compute target width/height keeping aspect ratio with longest side <= maxPx (never upscales). */
export function fitDimensions(width: number, height: number, maxPx = MAX_DIMENSION_PX): { width: number; height: number } {
  if (width <= 0 || height <= 0) return { width: 1, height: 1 };
  const longest = Math.max(width, height);
  if (longest <= maxPx) return { width: Math.round(width), height: Math.round(height) };
  const scale = maxPx / longest;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

function loadImageElement(file: File): Promise<{ img: HTMLImageElement; cleanup: () => void }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => resolve({ img, cleanup: () => URL.revokeObjectURL(url) });
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Photo read nahi hui. Dusri image try karo.'));
    };
    img.src = url;
  });
}

function approxBase64Bytes(base64: string): number {
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((base64.length * 3) / 4) - padding);
}

/** Compress a camera/gallery image File to a JPEG data URL capped at max 1600px on the longest side. */
export async function compressBillImage(file: File, maxPx = MAX_DIMENSION_PX, quality = JPEG_QUALITY): Promise<CompressedImage> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Sirf image file (photo) select karo.');
  }
  const { img, cleanup } = await loadImageElement(file);
  try {
    const naturalW = img.naturalWidth || img.width;
    const naturalH = img.naturalHeight || img.height;
    const { width, height } = fitDimensions(naturalW, naturalH, maxPx);

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Image compress nahi ho paayi.');

    // White background so transparent PNGs become clean readable JPEGs.
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    const commaIdx = dataUrl.indexOf(',');
    const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;

    return {
      dataUrl,
      base64,
      mimeType: 'image/jpeg',
      width,
      height,
      originalBytes: file.size,
      compressedBytes: approxBase64Bytes(base64),
    };
  } finally {
    cleanup();
  }
}
