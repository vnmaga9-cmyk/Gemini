/**
 * Gemini Watermark Remover - Pure Client-side Reverse Alpha Blending Engine
 * Based on GargantuaX/gemini-watermark-remover
 * 
 * Reverses the exact mathematical alpha compositing operation applied by 
 * Google Gemini / Imagen models when generating images:
 * C_out = C_orig * (1 - alpha) + 255 * alpha
 * => C_orig = (C_out - 255 * alpha) / (1 - alpha)
 */

export interface WatermarkOptions {
  alphaMax?: number; // Default 0.18 for standard Gemini watermark
  size?: number;     // Logo size in pixels (e.g. 96 or 48)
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
 * Generates an offscreen alpha map for the 4-pointed Gemini sparkle logo
 */
function createGeminiSparkleAlphaMap(size: number): Float32Array {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Could not create canvas context');

  const c = size / 2;
  const r = size * 0.44; // Sparkle outer arm radius

  // Draw 4-pointed Gemini sparkle path
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.moveTo(c, c - r);
  ctx.quadraticCurveTo(c, c, c + r, c);
  ctx.quadraticCurveTo(c, c, c, c + r);
  ctx.quadraticCurveTo(c, c, c - r, c);
  ctx.quadraticCurveTo(c, c, c, c - r);
  ctx.closePath();
  ctx.fill();

  // Create anti-aliased smooth alpha mask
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
    // Normalized intensity [0.0 - 1.0] from white shape
    alphaMap[i] = data[i * 4] / 255;
  }

  return alphaMap;
}

/**
 * Detects the most likely Gemini watermark location in the bottom-right corner
 */
function detectWatermarkRegion(
  imgData: ImageData,
  width: number,
  height: number,
  options?: WatermarkOptions
): WatermarkRegion {
  const defaultAlphaMax = options?.alphaMax ?? 0.18;
  const minDim = Math.min(width, height);

  // If specific size & margins were provided and autoDetect is false, use them
  if (options?.autoDetect === false && options.size && options.marginRight !== undefined && options.marginBottom !== undefined) {
    return {
      x: Math.max(0, width - options.size - options.marginRight),
      y: Math.max(0, height - options.size - options.marginBottom),
      size: options.size,
      alphaMax: defaultAlphaMax,
    };
  }

  // Candidate logo sizes and margins commonly used by Gemini/Imagen models
  let candidateSizes = [96, 48, 64, 80, 128];
  if (minDim < 800) {
    candidateSizes = [48, 64, 32, 96];
  } else if (minDim >= 1400) {
    candidateSizes = [96, 128, 64, 48];
  }

  const candidateMargins = [32, 16, 24, 48, 64, 20, 40];
  const data = imgData.data;

  let bestMatch: WatermarkRegion | null = null;
  let maxCorrelation = -Infinity;

  for (const size of candidateSizes) {
    if (size > width * 0.35 || size > height * 0.35) continue;

    const alphaMap = createGeminiSparkleAlphaMap(size);

    for (const mr of candidateMargins) {
      for (const mb of candidateMargins) {
        const startX = width - size - mr;
        const startY = height - size - mb;

        if (startX < width * 0.5 || startY < height * 0.5) continue;
        if (startX < 0 || startY < 0) continue;

        // Calculate correlation between pixel brightness gain and alpha map
        let correlation = 0;
        let count = 0;

        for (let r = 0; r < size; r += 2) {
          const py = startY + r;
          for (let c = 0; c < size; c += 2) {
            const px = startX + c;
            const maskAlpha = alphaMap[r * size + c];

            if (maskAlpha > 0.2) {
              const idx = (py * width + px) * 4;
              const brightness = (data[idx] + data[idx + 1] + data[idx + 2]) / 3;
              correlation += brightness * maskAlpha;
              count++;
            }
          }
        }

        if (count > 0) {
          correlation /= count;
          if (correlation > maxCorrelation) {
            maxCorrelation = correlation;
            bestMatch = {
              x: startX,
              y: startY,
              size,
              alphaMax: defaultAlphaMax,
            };
          }
        }
      }
    }
  }

  // Fallback to standard Gemini defaults (96px or 48px logo, 32px or 16px margin)
  if (!bestMatch) {
    const defaultSize = minDim >= 800 ? 96 : 48;
    const defaultMargin = minDim >= 800 ? 32 : 16;
    bestMatch = {
      x: Math.max(0, width - defaultSize - defaultMargin),
      y: Math.max(0, height - defaultSize - defaultMargin),
      size: defaultSize,
      alphaMax: defaultAlphaMax,
    };
  }

  return bestMatch;
}

/**
 * Removes Gemini watermark using exact Reverse Alpha Blending
 */
export async function removeGeminiWatermark(
  imageFile: File | Blob | string,
  options?: WatermarkOptions
): Promise<ProcessResult> {
  return new Promise((resolve, reject) => {
    const img = new Image();

    img.onload = () => {
      try {
        const width = img.naturalWidth || img.width;
        const height = img.naturalHeight || img.height;

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          reject(new Error('Não foi possível criar o contexto do Canvas.'));
          return;
        }

        // Draw original image onto canvas
        ctx.drawImage(img, 0, 0);
        const originalDataUrl = canvas.toDataURL('image/png');

        // Extract raw pixel RGBA data
        const imgData = ctx.getImageData(0, 0, width, height);
        const pixels = imgData.data;

        // Determine watermark region (detected or specified)
        const region = detectWatermarkRegion(imgData, width, height, options);
        const { x: startX, y: startY, size } = region;
        const alphaMax = options?.alphaMax ?? region.alphaMax ?? 0.18;

        // Generate normalized sparkle alpha map for this size
        const baseAlphaMap = createGeminiSparkleAlphaMap(size);

        // Apply Reverse Alpha Blending
        for (let row = 0; row < size; row++) {
          const pixelY = startY + row;
          if (pixelY < 0 || pixelY >= height) continue;

          for (let col = 0; col < size; col++) {
            const pixelX = startX + col;
            if (pixelX < 0 || pixelX >= width) continue;

            // Compute true pixel alpha opacity
            const shapeIntensity = baseAlphaMap[row * size + col];
            const alpha = shapeIntensity * alphaMax;

            if (alpha <= 0.002) continue; // Skip non-watermark pixels

            const pixelIdx = (pixelY * width + pixelX) * 4;

            const rOut = pixels[pixelIdx];
            const gOut = pixels[pixelIdx + 1];
            const bOut = pixels[pixelIdx + 2];

            // Reverse Alpha Blending Formula:
            // C_orig = (C_out - 255 * alpha) / (1 - alpha)
            const factor = Math.max(0.01, 1 - alpha);
            const watermarkOffset = 255 * alpha;

            let rOrig = (rOut - watermarkOffset) / factor;
            let gOrig = (gOut - watermarkOffset) / factor;
            let bOrig = (bOut - watermarkOffset) / factor;

            // Protection against dark-background noise/clamping black holes
            if (rOrig < 0) rOrig = rOut;
            if (gOrig < 0) gOrig = gOut;
            if (bOrig < 0) bOrig = bOut;

            pixels[pixelIdx] = Math.round(Math.min(255, Math.max(0, rOrig)));
            pixels[pixelIdx + 1] = Math.round(Math.min(255, Math.max(0, gOrig)));
            pixels[pixelIdx + 2] = Math.round(Math.min(255, Math.max(0, bOrig)));
          }
        }

        // Put modified pixels back to canvas
        ctx.putImageData(imgData, 0, 0);

        const processedDataUrl = canvas.toDataURL('image/png');

        resolve({
          processedDataUrl,
          originalDataUrl,
          width,
          height,
          region: {
            ...region,
            alphaMax,
          },
        });
      } catch (err) {
        reject(err);
      }
    };

    img.onerror = () => {
      reject(new Error('Erro ao carregar a imagem. Verifique se o arquivo é válido.'));
    };

    if (typeof imageFile === 'string') {
      if (imageFile.startsWith('http://') || imageFile.startsWith('https://')) {
        img.crossOrigin = 'anonymous';
      }
      img.src = imageFile;
    } else if (imageFile && typeof imageFile === 'object') {
      const objectUrl = URL.createObjectURL(imageFile);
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
      reject(new Error('Formato de arquivo inválido.'));
    }
  });
}
