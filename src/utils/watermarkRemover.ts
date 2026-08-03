/**
 * Gemini Watermark Remover Engine
 * Supports CDN global integration with pure client-side fallback
 */

export interface WatermarkOptions {
  alphaMax?: number; // Default 0.18 for standard Gemini watermark
  size?: number;     // Logo size in pixels
  marginRight?: number;
  marginBottom?: number;
  autoDetect?: boolean;
}

export interface WatermarkRegion {
  x: number;
  y: number;
  size: number;
  alphaMax: number;
}

export interface ProcessResult {
  processedDataUrl: string;
  originalDataUrl: string;
  width: number;
  height: number;
  region: WatermarkRegion;
}

/**
 * Creates the exact 4-pointed Gemini sparkle alpha mask
 */
function createSparkleAlphaMap(size: number): Float32Array {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return new Float32Array(size * size);

  const c = size / 2;
  const r = size * 0.44; // Sparkle arm radius

  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.moveTo(c, c - r);
  ctx.quadraticCurveTo(c, c, c + r, c);
  ctx.quadraticCurveTo(c, c, c, c + r);
  ctx.quadraticCurveTo(c, c, c - r, c);
  ctx.quadraticCurveTo(c, c, c, c - r);
  ctx.closePath();
  ctx.fill();

  // Gentle anti-aliasing blur
  const blurCanvas = document.createElement('canvas');
  blurCanvas.width = size;
  blurCanvas.height = size;
  const blurCtx = blurCanvas.getContext('2d', { willReadFrequently: true });
  if (blurCtx) {
    blurCtx.filter = 'blur(0.8px)';
    blurCtx.drawImage(canvas, 0, 0);
  }

  const imgData = (blurCtx || ctx).getImageData(0, 0, size, size);
  const data = imgData.data;
  const alphaMap = new Float32Array(size * size);

  for (let i = 0; i < size * size; i++) {
    alphaMap[i] = data[i * 4] / 255;
  }

  return alphaMap;
}

/**
 * Calculates standard Gemini watermark position
 */
function calculateWatermarkRegion(width: number, height: number, options?: WatermarkOptions): WatermarkRegion {
  const alphaMax = options?.alphaMax ?? 0.18;
  const minDim = Math.min(width, height);

  // Default Gemini dimensions: 96px for standard/large images, 48px for small images
  let size = options?.size ?? (minDim >= 800 ? 96 : 48);
  let marginRight = options?.marginRight ?? (minDim >= 800 ? 32 : 16);
  let marginBottom = options?.marginBottom ?? (minDim >= 800 ? 32 : 16);

  // Ensure watermark stays safely within canvas bounds
  if (size > width * 0.4) size = Math.floor(width * 0.2);
  if (size > height * 0.4) size = Math.floor(height * 0.2);

  const x = Math.max(0, width - size - marginRight);
  const y = Math.max(0, height - size - marginBottom);

  return { x, y, size, alphaMax };
}

/**
 * Pure client-side reverse alpha blending algorithm
 */
function processWatermarkLocally(
  img: HTMLImageElement,
  options?: WatermarkOptions
): ProcessResult {
  const width = img.naturalWidth || img.width;
  const height = img.naturalHeight || img.height;

  if (width === 0 || height === 0) {
    throw new Error('Dimensões da imagem inválidas.');
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    throw new Error('Erro ao criar contexto do Canvas.');
  }

  // Draw original image onto canvas
  ctx.drawImage(img, 0, 0, width, height);
  const originalDataUrl = canvas.toDataURL('image/png');

  // Extract pixel array
  const imgData = ctx.getImageData(0, 0, width, height);
  const pixels = imgData.data;

  // Determine region
  const region = calculateWatermarkRegion(width, height, options);
  const { x: startX, y: startY, size, alphaMax } = region;

  // Generate sparkle alpha mask
  const alphaMap = createSparkleAlphaMap(size);

  // Apply Reverse Alpha Blending ONLY inside the watermark bounding box
  for (let r = 0; r < size; r++) {
    const py = startY + r;
    if (py < 0 || py >= height) continue;

    for (let c = 0; c < size; c++) {
      const px = startX + c;
      if (px < 0 || px >= width) continue;

      const maskAlpha = alphaMap[r * size + c];
      const alpha = maskAlpha * alphaMax;

      if (alpha <= 0.002) continue; // Skip unchanged pixels

      const idx = (py * width + px) * 4;
      const rOut = pixels[idx];
      const gOut = pixels[idx + 1];
      const bOut = pixels[idx + 2];
      const aOut = pixels[idx + 3];

      if (aOut === 0) continue; // Ignore transparent pixels

      // Reverse Alpha Blending formula:
      // C_orig = (C_out - 255 * alpha) / (1 - alpha)
      const invAlpha = 1 - alpha;
      const sub = 255 * alpha;

      let rOrig = (rOut - sub) / invAlpha;
      let gOrig = (gOut - sub) / invAlpha;
      let bOrig = (bOut - sub) / invAlpha;

      // Handle dark background thresholding
      if (rOut < sub) rOrig = rOut;
      if (gOut < sub) gOrig = gOut;
      if (bOut < sub) bOrig = bOut;

      // Clamp RGB values
      pixels[idx] = Math.round(Math.min(255, Math.max(0, rOrig)));
      pixels[idx + 1] = Math.round(Math.min(255, Math.max(0, gOrig)));
      pixels[idx + 2] = Math.round(Math.min(255, Math.max(0, bOrig)));
    }
  }

  ctx.putImageData(imgData, 0, 0);
  const processedDataUrl = canvas.toDataURL('image/png');

  return {
    processedDataUrl,
    originalDataUrl,
    width,
    height,
    region,
  };
}

/**
 * Removes Gemini Watermark using CDN library if present, or local client-side algorithm
 */
export async function removeGeminiWatermark(
  imageFile: File | Blob | string,
  options?: WatermarkOptions
): Promise<ProcessResult> {
  return new Promise((resolve, reject) => {
    const img = new Image();

    img.onload = async () => {
      try {
        // 1. Check if CDN global function is available on window
        const win = window as any;
        const cdnRemover = win.GeminiWatermarkRemover || win.removeGeminiWatermark || win.WatermarkRemover;

        if (typeof cdnRemover === 'function') {
          try {
            const res = await cdnRemover(img, options);
            if (res && res.processedDataUrl) {
              resolve(res);
              return;
            }
          } catch (cdnErr) {
            console.warn('CDN processing fallback to local engine:', cdnErr);
          }
        } else if (cdnRemover && typeof cdnRemover.remove === 'function') {
          try {
            const res = await cdnRemover.remove(img, options);
            if (res && res.processedDataUrl) {
              resolve(res);
              return;
            }
          } catch (cdnErr) {
            console.warn('CDN object processing fallback to local engine:', cdnErr);
          }
        }

        // 2. Execute primary client-side engine
        const result = processWatermarkLocally(img, options);
        resolve(result);
      } catch (err) {
        reject(err);
      }
    };

    img.onerror = () => {
      reject(new Error('Falha ao carregar a imagem. Verifique se o arquivo de imagem está íntegro.'));
    };

    // Handle string (URL or Data URL) vs File/Blob
    if (typeof imageFile === 'string') {
      if (imageFile.startsWith('http://') || imageFile.startsWith('https://')) {
        img.crossOrigin = 'anonymous';
      }
      img.src = imageFile;
    } else if (imageFile && typeof imageFile === 'object') {
      const objectUrl = URL.createObjectURL(imageFile as Blob);
      const originalOnload = img.onload;
      img.onload = (e) => {
        URL.revokeObjectURL(objectUrl);
        if (originalOnload) {
          (originalOnload as Function)(e);
        }
      };
      const originalOnerror = img.onerror;
      img.onerror = (e) => {
        URL.revokeObjectURL(objectUrl);
        if (originalOnerror) {
          (originalOnerror as Function)(e);
        }
      };
      img.src = objectUrl;
    } else {
      reject(new Error('Formato de entrada de arquivo inválido.'));
    }
  });
}
