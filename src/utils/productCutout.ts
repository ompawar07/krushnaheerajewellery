import type { JewelleryProduct } from '../types/jewellery';

export type PlacementZone = 'neck' | 'ears' | 'nose' | 'ring' | 'wrist' | 'free';

export interface ProductARConfig {
  /** Straight-on symmetrical pure-white studio cutout image used inside AR try-on */
  arImageUrl: string;
  zone: PlacementZone;
  /** Trim fraction from the top edge of the tightly cropped cutout (removes back clasp/post) */
  cropTopFrac?: number;
  /** Trim fraction from the bottom edge of the tightly cropped cutout */
  cropBottomFrac?: number;
  /** Attachment point X inside the cropped cutout (0..1, 0.5 = horizontal center) */
  anchorX: number;
  /** Attachment point Y inside the cropped cutout (0..1, 0 = top, 0.5 = center, 1 = bottom) */
  anchorY: number;
  /** Width multiplier relative to faceWidthPx (neck/ears/nose), ringWidthPx, or wristWidthPx */
  widthFactor: number;
  /** For necklaces only: drop below chin (152) in multiples of faceHeightPx */
  dropRatio?: number;
  /** Optional subtle upward wrap curve strength for necklaces (0..0.16) */
  curveStrength?: number;
  /** Stacking order for multiple simultaneous necklaces (0=choker highest, 1=chain/mangalsutra, 2=long haar lowest) */
  neckLayerRank?: number;
}

export interface ProductCutout {
  canvas: HTMLCanvasElement;
  dataUrl: string;
  width: number;
  height: number;
  aspect: number;
  backgroundRemoved: boolean;
}

export interface SceneLightingEstimate {
  brightness: number; // ~0.78..1.18 CSS filter multiplier
  warmth: number;     // 0..0.14 subtle sepia tint for warm tungsten rooms
  contrast: number;   // ~0.95..1.14
  shadowShiftX: number; // -1..+1 horizontal directional light bias
}

export interface SavedProductCalibration {
  offsetX: number;
  offsetY: number;
  scaleMul: number;
  rotDeg: number;
}

/**
 * Visually verified AR anchor calibration for each real KrushnaHeera in-stock product,
 * paired with straight-on, symmetrical pure #FFFFFF studio AR overlay photographs.
 */
export const PRODUCT_AR_CONFIG: Record<string, ProductARConfig> = {
  // Lakshmi Temple Haar Necklace (open-top U-shape — side floral columns hug neck sides naturally)
  'kh-g-001': {
    arImageUrl: '/src/assets/images/ar_temple_haar_1797788535363.jpg',
    zone: 'neck',
    cropTopFrac: 0,
    anchorX: 0.5,
    anchorY: 0.0,
    widthFactor: 0.90,
    dropRatio: 0.11,
    curveStrength: 0.06,
    neckLayerRank: 2,
  },
  // Heera Filigree Gold Mangalsutra (trim top horizontal gold clasp; dual strands drape from neck edge)
  'kh-g-002': {
    arImageUrl: '/src/assets/images/ar_mangalsutra_1797788535150.jpg',
    zone: 'neck',
    cropTopFrac: 0.09,
    anchorX: 0.5,
    anchorY: 0.0,
    widthFactor: 0.72,
    dropRatio: 0.09,
    curveStrength: 0.04,
    neckLayerRank: 1,
  },
  // Royal Engraved Gold Kadas (Pair) — trim visible rear inside brass arc at top so cuff wraps flush on wrist
  'kh-g-003': {
    arImageUrl: '/src/assets/images/ar_gold_kada_1797788554966.jpg',
    zone: 'wrist',
    cropTopFrac: 0.17,
    cropBottomFrac: 0.02,
    anchorX: 0.5,
    anchorY: 0.5,
    widthFactor: 1.04,
  },
  // Maharani Bridal Gold Set & Jhumkas — trim top vertical gold post completely, anchor at ruby lotus center
  'kh-g-004': {
    arImageUrl: '/src/assets/images/ar_gold_jhumka_1797788535644.jpg',
    zone: 'ears',
    cropTopFrac: 0.155,
    anchorX: 0.5,
    anchorY: 0.18,
    widthFactor: 0.21,
  },
  // Classic Solitaire Diamond Ring — tracked live on ring finger
  'kh-d-001': {
    arImageUrl: '/src/assets/images/ar_diamond_ring_1797788555369.jpg',
    zone: 'ring',
    cropTopFrac: 0,
    anchorX: 0.5,
    anchorY: 0.5,
    widthFactor: 1.06,
  },
  // Petite Diamond Stud Earrings — trim top gold post stub completely, center diamond on earlobe
  'kh-d-002': {
    arImageUrl: '/src/assets/images/ar_diamond_stud_1797788556184.jpg',
    zone: 'ears',
    cropTopFrac: 0.26,
    anchorX: 0.5,
    anchorY: 0.5,
    widthFactor: 0.082,
  },
  // Kundan & Pearl Bridal Choker Set — trim top back-clasp + extension chain so choker hugs mid-throat
  'kh-a-001': {
    arImageUrl: '/src/assets/images/ar_kundan_choker_1797788536747.jpg',
    zone: 'neck',
    cropTopFrac: 0.21,
    anchorX: 0.5,
    anchorY: 0.11,
    widthFactor: 0.80,
    dropRatio: 0.15,
    curveStrength: 0.09,
    neckLayerRank: 0,
  },
  // Festive Kundan Drop Earrings — flower stud sits right at top center with no post
  'kh-a-002': {
    arImageUrl: '/src/assets/images/ar_kundan_earring_1797788552747.jpg',
    zone: 'ears',
    cropTopFrac: 0,
    anchorX: 0.5,
    anchorY: 0.11,
    widthFactor: 0.215,
  },
  // Mayuri Floral Ruby Gold Ring — trim thin back inner gold rim so band wraps flush across finger
  'kh-g-005': {
    arImageUrl: '/src/assets/images/ar_gold_ring_1797789024874.jpg',
    zone: 'ring',
    cropTopFrac: 0.06,
    anchorX: 0.5,
    anchorY: 0.52,
    widthFactor: 1.04,
  },
  // Peshwai Moti Gold Nath — anchor right on the gold nostril pinch bead next to the inner wire hook
  'kh-g-006': {
    arImageUrl: '/src/assets/images/ar_gold_nath_1797789024930.jpg',
    zone: 'nose',
    cropTopFrac: 0,
    anchorX: 0.62,
    anchorY: 0.24,
    widthFactor: 0.165,
  },
  // Surya Lakshmi Gold Pendant Chain — open top V-chain anchors cleanly at neck sides
  'kh-g-007': {
    arImageUrl: '/src/assets/images/ar_gold_pendant_chain_1797789026504.jpg',
    zone: 'neck',
    cropTopFrac: 0,
    anchorX: 0.5,
    anchorY: 0.0,
    widthFactor: 0.94,
    dropRatio: 0.075,
    curveStrength: 0.025,
    neckLayerRank: 1,
  },
  // Oxidised Lotus 925 Silver Jhumkas — trim top jump loop completely, anchor at lotus stud center
  'kh-s-003': {
    arImageUrl: '/src/assets/images/ar_silver_jhumka_1797789025862.jpg',
    zone: 'ears',
    cropTopFrac: 0.125,
    anchorX: 0.5,
    anchorY: 0.16,
    widthFactor: 0.215,
  },
  // Royal Lotus 925 Silver Ring — trim bottom rear inside wall ("925" stamp) so only front lotus band shows
  'kh-s-004': {
    arImageUrl: '/src/assets/images/ar_silver_ring_1797789026436.jpg',
    zone: 'ring',
    cropTopFrac: 0.02,
    cropBottomFrac: 0.26,
    anchorX: 0.5,
    anchorY: 0.5,
    widthFactor: 1.04,
  },
  // Sterling Figaro 925 Silver Chain — trim top clasp loops completely, drapes around collarbone
  'kh-s-005': {
    arImageUrl: '/src/assets/images/ar_silver_chain_1797789024370.jpg',
    zone: 'neck',
    cropTopFrac: 0.085,
    anchorX: 0.5,
    anchorY: 0.0,
    widthFactor: 0.80,
    dropRatio: 0.09,
    curveStrength: 0.04,
    neckLayerRank: 1,
  },
};

const CALIBRATION_STORAGE_KEY = 'kh_ar_cal_v2';
const cutoutCache = new Map<string, ProductCutout>();
let sampleCanvas: HTMLCanvasElement | null = null;
let sampleCtx: CanvasRenderingContext2D | null = null;

export function getProductARConfig(product: JewelleryProduct): ProductARConfig | null {
  return PRODUCT_AR_CONFIG[product.id] ?? null;
}

export function getProductPlacement(product: JewelleryProduct): PlacementZone {
  const cfg = PRODUCT_AR_CONFIG[product.id];
  if (cfg) return cfg.zone;

  const cat = product.categoryName.toLowerCase();
  const name = product.name.toLowerCase();

  if (cat.includes('earring') || name.includes('jhumka') || name.includes('stud')) {
    return 'ears';
  }
  if (cat.includes('nose') || name.includes('nath')) {
    return 'nose';
  }
  if (
    cat.includes('necklace') ||
    cat.includes('mangalsutra') ||
    cat.includes('pendant') ||
    cat.includes('chain') ||
    name.includes('haar') ||
    name.includes('choker') ||
    name.includes('mangalsutra') ||
    name.includes('pendant') ||
    name.includes('set')
  ) {
    return 'neck';
  }
  if (cat.includes('ring') && !cat.includes('nose')) {
    return 'ring';
  }
  if (cat.includes('bangle') || cat.includes('bracelet') || name.includes('kada')) {
    return 'wrist';
  }
  return 'free';
}

export function getDefaultAnchorConfig(zone: PlacementZone): Pick<
  ProductARConfig,
  'anchorX' | 'anchorY' | 'widthFactor' | 'dropRatio' | 'curveStrength'
> {
  switch (zone) {
    case 'ears':
      return { anchorX: 0.5, anchorY: 0.14, widthFactor: 0.23 };
    case 'nose':
      return { anchorX: 0.5, anchorY: 0.5, widthFactor: 0.18 };
    case 'ring':
      return { anchorX: 0.5, anchorY: 0.5, widthFactor: 1.12 };
    case 'wrist':
      return { anchorX: 0.5, anchorY: 0.5, widthFactor: 1.06 };
    case 'neck':
      return { anchorX: 0.5, anchorY: 0.16, widthFactor: 0.98, dropRatio: 0.14, curveStrength: 0.08 };
    default:
      return { anchorX: 0.5, anchorY: 0.5, widthFactor: 0.4 };
  }
}

function readAllCalibrations(): Record<string, SavedProductCalibration> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(CALIBRATION_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, SavedProductCalibration>) : {};
  } catch {
    return {};
  }
}

export function loadProductCalibration(productId: string): SavedProductCalibration | null {
  const all = readAllCalibrations();
  const c = all[productId];
  if (
    !c ||
    typeof c.offsetX !== 'number' ||
    typeof c.offsetY !== 'number' ||
    typeof c.scaleMul !== 'number' ||
    typeof c.rotDeg !== 'number'
  ) {
    return null;
  }
  return c;
}

export function saveProductCalibration(productId: string, cal: SavedProductCalibration) {
  if (typeof window === 'undefined') return;
  try {
    const all = readAllCalibrations();
    all[productId] = cal;
    window.localStorage.setItem(CALIBRATION_STORAGE_KEY, JSON.stringify(all));
  } catch {
    // ignore quota errors
  }
}

export function clearProductCalibration(productId: string) {
  if (typeof window === 'undefined') return;
  try {
    const all = readAllCalibrations();
    delete all[productId];
    window.localStorage.setItem(CALIBRATION_STORAGE_KEY, JSON.stringify(all));
  } catch {
    // ignore quota errors
  }
}

function colorDist(r1: number, g1: number, b1: number, r2: number, g2: number, b2: number): number {
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

function median(vals: number[]): number {
  if (vals.length === 0) return 0;
  const sorted = [...vals].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (/^https?:\/\//i.test(src) && !src.startsWith(window.location.origin)) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load product photo'));
    img.src = src;
  });
}

/**
 * Estimates room brightness, warm/cool colour cast, and left/right directional
 * lighting from the live camera or uploaded photo so overlaid real jewellery
 * photographs match the customer's face & skin lighting naturally.
 */
export function estimateSceneLighting(
  source: HTMLVideoElement | HTMLImageElement | null,
  sourceWidth: number,
  sourceHeight: number,
  mirrored: boolean
): SceneLightingEstimate {
  const neutral: SceneLightingEstimate = {
    brightness: 1,
    warmth: 0,
    contrast: 1.04,
    shadowShiftX: 0,
  };
  if (!source || sourceWidth <= 0 || sourceHeight <= 0) return neutral;

  if (!sampleCanvas) {
    sampleCanvas = document.createElement('canvas');
    sampleCanvas.width = 24;
    sampleCanvas.height = 18;
    sampleCtx = sampleCanvas.getContext('2d', { willReadFrequently: true });
  }
  if (!sampleCtx || !sampleCanvas) return neutral;

  try {
    sampleCtx.drawImage(source, 0, 0, 24, 18);
    const { data } = sampleCtx.getImageData(0, 0, 24, 18);

    let rSum = 0;
    let gSum = 0;
    let bSum = 0;
    let lumLeft = 0;
    let lumRight = 0;
    let count = 0;

    for (let y = 3; y <= 15; y++) {
      for (let x = 5; x <= 18; x++) {
        const i = (y * 24 + x) * 4;
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        rSum += r;
        gSum += g;
        bSum += b;
        if (x < 12) lumLeft += lum;
        else lumRight += lum;
        count++;
      }
    }
    if (count === 0) return neutral;

    const avgR = rSum / count;
    const avgG = gSum / count;
    const avgB = bSum / count;
    const avgLum = (0.299 * avgR + 0.587 * avgG + 0.114 * avgB) / 255;

    const brightness = Math.max(0.76, Math.min(1.18, 0.72 + avgLum * 0.58));
    const warmthRaw = (avgR - avgB) / 255;
    const warmth = Math.max(0, Math.min(0.14, warmthRaw * 0.32));
    const contrast = Math.max(0.96, Math.min(1.16, 1.0 + (avgLum - 0.35) * 0.22));
    let lightBias = (lumLeft - lumRight) / Math.max(1, lumLeft + lumRight);
    if (mirrored) lightBias = -lightBias;
    const shadowShiftX = Math.max(-1, Math.min(1, lightBias * 2.5));

    return { brightness, warmth, contrast, shadowShiftX };
  } catch {
    return neutral;
  }
}

let neckScratchCanvas: HTMLCanvasElement | null = null;
let neckScratchCtx: CanvasRenderingContext2D | null = null;

/**
 * Draws a real necklace cutout anchored at (0, 0) using its exact anatomical
 * anchorY fraction, warped smoothly across vertical strips onto an offscreen
 * canvas FIRST so there are ZERO vertical strip seams, double-alpha lines,
 * or inner drop-shadow bands when blitted onto the face/neck canvas.
 */
export function drawCurvedNecklace(
  ctx: CanvasRenderingContext2D,
  cutout: ProductCutout,
  pxW: number,
  pxH: number,
  anchorY: number,
  curveStrength: number,
  yawRad: number
) {
  const strips = 18;
  const sw = cutout.width / strips;
  const sh = cutout.height;
  const foreshorten = Math.max(0.7, Math.cos(yawRad * 0.65));
  const totalW = Math.max(8, pxW * foreshorten);
  const dw = totalW / strips;
  const maxLift = pxH * Math.max(0, curveStrength) + 6;
  const padX = 4;
  const scratchW = Math.ceil(totalW + padX * 2);
  const scratchH = Math.ceil(pxH * 1.14 + maxLift + 6);

  if (!neckScratchCanvas) {
    neckScratchCanvas = document.createElement('canvas');
    neckScratchCtx = neckScratchCanvas.getContext('2d');
  }
  const sCtx = neckScratchCtx;
  const sCan = neckScratchCanvas;

  if (!sCtx || !sCan) {
    ctx.drawImage(cutout.canvas, -totalW / 2, -pxH * anchorY, totalW, pxH);
    return;
  }

  if (sCan.width < scratchW || sCan.height < scratchH) {
    sCan.width = Math.max(sCan.width, scratchW);
    sCan.height = Math.max(sCan.height, scratchH);
  }
  sCtx.clearRect(0, 0, scratchW, scratchH);

  const originY = maxLift + 2;
  for (let i = 0; i < strips; i++) {
    const t = ((i + 0.5) / strips) * 2 - 1;
    const archY = -Math.pow(Math.abs(t), 1.85) * pxH * curveStrength;
    const sideScale = 1 - Math.abs(t) * 0.05 + t * yawRad * 0.08;
    const sliceH = pxH * Math.max(0.86, Math.min(1.08, sideScale));

    sCtx.drawImage(
      cutout.canvas,
      i * sw,
      0,
      sw,
      sh,
      padX + i * dw - 0.5,
      originY + archY,
      dw + 1.0,
      sliceH
    );
  }

  ctx.drawImage(
    sCan,
    0,
    0,
    scratchW,
    scratchH,
    -totalW / 2 - padX,
    -pxH * anchorY - originY,
    scratchW,
    scratchH
  );
}

/**
 * Extracts the real jewellery photograph from its studio background using
 * median corner sampling, edge-connected flood fill, tight pure-white diamond/pearl
 * preservation, optional post/clasp trimming (`cropTopFrac`), and tight auto-crop.
 */
export async function getRealProductCutout(
  product: JewelleryProduct
): Promise<ProductCutout> {
  const arCfg = PRODUCT_AR_CONFIG[product.id];
  const srcUrl = arCfg?.arImageUrl || product.imageUrl;
  const cropTopFrac = arCfg?.cropTopFrac ?? 0;
  const cropBottomFrac = arCfg?.cropBottomFrac ?? 0;
  const cacheKey = `${product.id}|${srcUrl}|${product.imagePosition || 'object-center'}|${cropTopFrac}|${cropBottomFrac}`;
  const cached = cutoutCache.get(cacheKey);
  if (cached) return cached;

  const img = await loadHtmlImage(srcUrl);

  let sx = 0;
  let sy = 0;
  let sw = img.naturalWidth || 512;
  let sh = img.naturalHeight || 512;

  // Only split multi-item editorial photo when no dedicated single-item AR photo exists
  if (!arCfg) {
    if (product.imagePosition === 'object-left') {
      sw = Math.floor(sw * 0.56);
    } else if (product.imagePosition === 'object-right') {
      sx = Math.floor(sw * 0.44);
      sw = (img.naturalWidth || 512) - sx;
    }
  }

  const maxDim = 680;
  const scale = Math.min(1, maxDim / Math.max(sw, sh));
  const dw = Math.max(64, Math.round(sw * scale));
  const dh = Math.max(64, Math.round(sh * scale));

  const work = document.createElement('canvas');
  work.width = dw;
  work.height = dh;
  const ctx = work.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas 2D unavailable');

  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, dw, dh);

  let backgroundRemoved = false;
  try {
    const imgData = ctx.getImageData(0, 0, dw, dh);
    const data = imgData.data;

    const rs: number[] = [];
    const gs: number[] = [];
    const bs: number[] = [];
    const stepX = Math.max(1, Math.floor(dw / 20));
    const stepY = Math.max(1, Math.floor(dh / 20));
    const pushSample = (x: number, y: number) => {
      const i = (y * dw + x) * 4;
      rs.push(data[i]);
      gs.push(data[i + 1]);
      bs.push(data[i + 2]);
    };
    for (let x = 0; x < dw; x += stepX) {
      pushSample(x, 0);
      pushSample(x, dh - 1);
    }
    for (let y = 0; y < dh; y += stepY) {
      pushSample(0, y);
      pushSample(dw - 1, y);
    }

    const bgR = median(rs);
    const bgG = median(gs);
    const bgB = median(bs);

    let spreadSum = 0;
    for (let k = 0; k < rs.length; k++) {
      spreadSum += colorDist(rs[k], gs[k], bs[k], bgR, bgG, bgB);
    }
    const bgSpread = spreadSum / Math.max(1, rs.length);
    const bgLum = 0.299 * bgR + 0.587 * bgG + 0.114 * bgB;
    const isDarkBg = bgLum < 72;
    const isPureWhiteStudio = bgSpread < 10 && bgLum > 240;

    // Tighter thresholds on pure #FFFFFF AR photos preserve sparkling white diamonds & ivory pearls
    const hardThresh = isPureWhiteStudio
      ? 14
      : isDarkBg
        ? 48
        : Math.min(72, Math.max(38, bgSpread * 2.0 + 24));
    const softThresh = isPureWhiteStudio ? 28 : hardThresh + 28;

    if (bgSpread < 105) {
      const visited = new Uint8Array(dw * dh);
      const queue = new Int32Array(dw * dh);
      let head = 0;
      let tail = 0;

      const trySeed = (px: number, py: number) => {
        const idx = py * dw + px;
        if (visited[idx]) return;
        const p4 = idx * 4;
        const d = colorDist(data[p4], data[p4 + 1], data[p4 + 2], bgR, bgG, bgB);
        if (d < softThresh) {
          visited[idx] = 1;
          queue[tail++] = idx;
        }
      };

      for (let x = 0; x < dw; x++) {
        trySeed(x, 0);
        trySeed(x, dh - 1);
      }
      for (let y = 0; y < dh; y++) {
        trySeed(0, y);
        trySeed(dw - 1, y);
      }

      while (head < tail) {
        const curr = queue[head++];
        const cx = curr % dw;
        const cy = (curr - cx) / dw;
        const p4 = curr * 4;
        const d = colorDist(data[p4], data[p4 + 1], data[p4 + 2], bgR, bgG, bgB);

        if (d <= hardThresh) {
          data[p4 + 3] = 0;
        } else {
          const alphaFrac = (d - hardThresh) / (softThresh - hardThresh);
          const eased = alphaFrac * alphaFrac;
          data[p4 + 3] = Math.round(data[p4 + 3] * Math.min(1, Math.max(0, eased)));
          // Only mildly trim edge spillover on non-pure-white studio photos so diamonds/pearls stay bright
          if (!isPureWhiteStudio && eased < 0.65) {
            data[p4] = Math.round(data[p4] * 0.92);
            data[p4 + 1] = Math.round(data[p4 + 1] * 0.92);
            data[p4 + 2] = Math.round(data[p4 + 2] * 0.92);
          }
        }

        if (d < hardThresh + 14) {
          const nbs = [
            cx > 0 ? curr - 1 : -1,
            cx < dw - 1 ? curr + 1 : -1,
            cy > 0 ? curr - dw : -1,
            cy < dh - 1 ? curr + dw : -1,
          ];
          for (let i = 0; i < 4; i++) {
            const nb = nbs[i];
            if (nb < 0 || visited[nb]) continue;
            const n4 = nb * 4;
            const nd = colorDist(data[n4], data[n4 + 1], data[n4 + 2], bgR, bgG, bgB);
            if (nd < softThresh) {
              visited[nb] = 1;
              queue[tail++] = nb;
            }
          }
        }
      }

      ctx.putImageData(imgData, 0, 0);
      backgroundRemoved = true;

      // Auto-crop tightly to visible jewellery pixels
      let minX = dw;
      let minY = dh;
      let maxX = 0;
      let maxY = 0;
      let solidCount = 0;
      for (let y = 0; y < dh; y++) {
        for (let x = 0; x < dw; x++) {
          if (data[(y * dw + x) * 4 + 3] > 32) {
            solidCount++;
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }

      if (solidCount < dw * dh * 0.03 || maxX <= minX || maxY <= minY) {
        ctx.clearRect(0, 0, dw, dh);
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, dw, dh);
        backgroundRemoved = false;
      } else {
        // Optional post / back-clasp trim measured relative to tightly cropped height
        const rawH = maxY - minY;
        const trimTopY = minY + Math.round(rawH * Math.max(0, Math.min(0.4, cropTopFrac)));
        const trimBotY = maxY - Math.round(rawH * Math.max(0, Math.min(0.4, cropBottomFrac)));

        const pad = 4;
        const cx0 = Math.max(0, minX - pad);
        const cy0 = Math.max(0, trimTopY - (cropTopFrac > 0 ? 0 : pad));
        const cw = Math.min(dw - cx0, maxX - minX + pad * 2);
        const ch = Math.max(20, Math.min(dh - cy0, trimBotY - trimTopY + pad));

        const cropped = document.createElement('canvas');
        cropped.width = cw;
        cropped.height = ch;
        const cctx = cropped.getContext('2d')!;
        cctx.drawImage(work, cx0, cy0, cw, ch, 0, 0, cw, ch);

        const result: ProductCutout = {
          canvas: cropped,
          dataUrl: cropped.toDataURL('image/png'),
          width: cw,
          height: ch,
          aspect: cw / ch,
          backgroundRemoved: true,
        };
        cutoutCache.set(cacheKey, result);
        return result;
      }
    }
  } catch {
    backgroundRemoved = false;
  }

  const fallback: ProductCutout = {
    canvas: work,
    dataUrl: srcUrl,
    width: dw,
    height: dh,
    aspect: dw / dh,
    backgroundRemoved,
  };
  cutoutCache.set(cacheKey, fallback);
  return fallback;
}
