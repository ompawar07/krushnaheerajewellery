import type { NormalizedLandmark } from '@mediapipe/tasks-vision';
import { getFaceLandmarker } from '../three/faceTracker';
import type {
  BudgetBucket,
  FaceAnalysisResult,
  FaceShape,
  JewelleryColour,
  Undertone,
} from '../types/stylist';
import { BUDGET_OPTIONS } from '../types/stylist';
import type { JewelleryProduct } from '../types/jewellery';

export interface FaceShapeGuide {
  title: string;
  recommendedEarrings: string[];
  necklaceTip: string;
  note: string;
}

export const FACE_SHAPE_GUIDES: Record<FaceShape, FaceShapeGuide> = {
  Round: {
    title: 'Round Face Balance',
    recommendedEarrings: ['Long drop earrings', 'Dangle earrings', 'Elongated designs'],
    necklaceTip: 'V-shaped chains, graduated haar sets, or longer pendants naturally draw the eye vertically.',
    note: 'A gentle styling suggestion — elongated silhouettes add vertical grace, while studs remain lovely whenever you prefer minimalism.',
  },
  Oval: {
    title: 'Oval Face Versatility',
    recommendedEarrings: ['Stud earrings', 'Hoops', 'Chandbali earrings'],
    necklaceTip: 'Almost every neckline pairs effortlessly — chokers, princess necklaces, and classic mangalsutras all balance well.',
    note: 'A gentle styling suggestion — oval proportions give you the widest freedom to choose purely by outfit and occasion.',
  },
  Square: {
    title: 'Square Face Softening',
    recommendedEarrings: ['Round earrings', 'Curved designs', 'Soft drop earrings'],
    necklaceTip: 'Rounded collar necklaces, pearl-inspired curves, and circular pendants soften angular jawlines.',
    note: 'A gentle styling suggestion — curved motifs add harmony without restricting your personal taste.',
  },
  Heart: {
    title: 'Heart-Shaped Face Harmony',
    recommendedEarrings: ['Teardrop earrings', 'Chandelier earrings', 'Wider-base jhumkas'],
    necklaceTip: 'Short rounded necklaces, chokers, and delicate collarbone chains balance the neckline beautifully.',
    note: 'A gentle styling suggestion — fuller lower silhouettes complement a tapered chin gracefully.',
  },
  Diamond: {
    title: 'Diamond Face Accent',
    recommendedEarrings: ['Studs', 'Oval-shaped earrings', 'Soft curved designs'],
    necklaceTip: 'Shorter curved necklaces and balanced collar designs highlight high cheekbones without overpowering them.',
    note: 'A gentle styling suggestion — soft curves keep cheekbones radiant and balanced.',
  },
  Oblong: {
    title: 'Oblong Face Width & Balance',
    recommendedEarrings: ['Wide earrings', 'Chandbali designs', 'Medium-sized hoops'],
    necklaceTip: 'Broad chokers, collar necklaces, and layered shorter sets create balanced visual fullness.',
    note: 'A gentle styling suggestion — wider statement pieces bring effortless equilibrium, though you can always wear what feels most you.',
  },
};

export interface MetalCompatibilityInfo {
  colour: JewelleryColour;
  bestWith: Undertone[];
  whyItComplements: string;
}

export const METAL_COLOUR_GUIDE: Record<JewelleryColour, MetalCompatibilityInfo> = {
  'Yellow Gold': {
    colour: 'Yellow Gold',
    bestWith: ['Warm', 'Neutral'],
    whyItComplements: 'Classic 22K warmth brings out golden, olive, and neutral radiance — timeless for bridal and festive silks.',
  },
  'Rose Gold': {
    colour: 'Rose Gold',
    bestWith: ['Warm', 'Cool', 'Neutral'],
    whyItComplements: 'Soft copper-blush shimmer adapts gracefully across all undertones, ideal for modern engagements and parties.',
  },
  'White Gold': {
    colour: 'White Gold',
    bestWith: ['Cool', 'Neutral'],
    whyItComplements: 'Crisp luminous tone brightens cool and neutral undertones and frames diamonds cleanly for evening wear.',
  },
  Silver: {
    colour: 'Silver',
    bestWith: ['Cool', 'Neutral'],
    whyItComplements: 'Clean sterling lustre offers understated contrast for daily wear, office styling, and traditional pooja sets.',
  },
  Platinum: {
    colour: 'Platinum',
    bestWith: ['Cool', 'Neutral'],
    whyItComplements: 'Pure mirror-white sheen never clashes with crisp pastels, jewel tones, or solitaire diamond settings.',
  },
  Diamond: {
    colour: 'Diamond',
    bestWith: ['Warm', 'Cool', 'Neutral'],
    whyItComplements: 'Light-refracting brilliance harmonizes effortlessly with every undertone and elevates gold, rose gold, or white metals alike.',
  },
  'Antique Gold': {
    colour: 'Antique Gold',
    bestWith: ['Warm', 'Neutral'],
    whyItComplements: 'Muted heirloom patina softens high contrast and pairs richly with deep maroon, emerald, and ivory heritage attire.',
  },
};

export function inferProductJewelleryColours(product: JewelleryProduct): JewelleryColour[] {
  const txt = `${product.name} ${product.description} ${product.categoryName} ${product.purity}`.toLowerCase();
  const found: JewelleryColour[] = [];
  if (product.group === 'diamond' || /diamond|solitaire|kundan|polki/.test(txt)) found.push('Diamond');
  if (/antique|temple|oxidised|heritage|matte/.test(txt)) found.push('Antique Gold');
  if (/rose gold|rose-gold/.test(txt)) found.push('Rose Gold');
  if (/white gold|rhodium/.test(txt)) found.push('White Gold');
  if (/platinum/.test(txt)) found.push('Platinum');
  if (product.metalType === 'SILVER' || product.group === 'silver' || /silver|chandi|925/.test(txt)) found.push('Silver');
  if (
    (product.metalType === 'GOLD' || product.group === 'gold' || /gold|22k|24k|18k|mangalsutra|haar|choker|jhumka|nath/.test(txt)) &&
    !found.includes('White Gold') &&
    !found.includes('Rose Gold')
  ) {
    found.push('Yellow Gold');
  }
  if (found.length === 0) found.push('Yellow Gold');
  return found;
}

export function getBudgetRange(bucket: BudgetBucket): { label: string; min: number; max: number | null } {
  return BUDGET_OPTIONS.find((b) => b.id === bucket) ?? BUDGET_OPTIONS[BUDGET_OPTIONS.length - 1];
}

export function isPriceInBudget(price: number, bucket: BudgetBucket): boolean {
  const range = getBudgetRange(bucket);
  if (bucket === 'any') return true;
  if (range.max === null) return price >= range.min;
  if (range.min === 0) return price <= range.max;
  return price >= range.min && price <= range.max;
}

function dist(a: NormalizedLandmark, b: NormalizedLandmark, w: number, h: number): number {
  return Math.hypot((a.x - b.x) * w, (a.y - b.y) * h);
}

function rgbToHex(r: number, g: number, b: number): string {
  const to = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${to(r)}${to(g)}${to(b)}`;
}

function estimateUndertoneFromPatches(
  img: HTMLImageElement,
  landmarks: NormalizedLandmark[]
): { undertone: Undertone; hex: string } {
  const canvas = document.createElement('canvas');
  const maxDim = 320;
  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
  const cw = Math.max(32, Math.round((img.naturalWidth || 320) * scale));
  const ch = Math.max(32, Math.round((img.naturalHeight || 320) * scale));
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext('2d');
  if (!ctx) return { undertone: 'Neutral', hex: '#C69A78' };

  try {
    ctx.drawImage(img, 0, 0, cw, ch);
  } catch {
    return { undertone: 'Neutral', hex: '#C69A78' };
  }

  // Cheek & forehead mid-tone landmarks (avoiding shadows, eyes, lips)
  const patchIndices = [50, 280, 101, 330, 151];
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let count = 0;

  for (const idx of patchIndices) {
    const lm = landmarks[idx];
    if (!lm) continue;
    const cx = Math.round(lm.x * cw);
    const cy = Math.round(lm.y * ch);
    const r = Math.max(2, Math.round(Math.min(cw, ch) * 0.014));
    const sx = Math.max(0, cx - r);
    const sy = Math.max(0, cy - r);
    const sw = Math.min(cw - sx, r * 2 + 1);
    const sh = Math.min(ch - sy, r * 2 + 1);
    if (sw <= 0 || sh <= 0) continue;

    const data = ctx.getImageData(sx, sy, sw, sh).data;
    for (let i = 0; i < data.length; i += 4) {
      const rr = data[i];
      const gg = data[i + 1];
      const bb = data[i + 2];
      const lum = 0.299 * rr + 0.587 * gg + 0.114 * bb;
      // Ignore blown highlights or deep shadows
      if (lum > 45 && lum < 238) {
        sumR += rr;
        sumG += gg;
        sumB += bb;
        count++;
      }
    }
  }

  if (count === 0) return { undertone: 'Neutral', hex: '#C69A78' };
  const avgR = sumR / count;
  const avgG = sumG / count;
  const avgB = sumB / count;

  // Approximate CIE b* (yellow vs blue) and a* (red vs green) warmth cues from sRGB
  const yellowness = (avgR + avgG) * 0.5 - avgB;
  const redness = avgR - avgG;
  const warmIndex = yellowness * 0.72 + (redness - 18) * 0.15;

  let undertone: Undertone = 'Neutral';
  if (warmIndex >= 31) undertone = 'Warm';
  else if (warmIndex <= 19) undertone = 'Cool';
  else undertone = 'Neutral';

  return { undertone, hex: rgbToHex(avgR, avgG, avgB) };
}

function classifyFaceShape(
  lengthToWidth: number,
  jawToCheek: number,
  foreheadToCheek: number,
  chinRatio: number
): { faceShape: FaceShape; confidence: 'high' | 'moderate' } {
  if (lengthToWidth >= 1.56) {
    return { faceShape: 'Oblong', confidence: lengthToWidth >= 1.64 ? 'high' : 'moderate' };
  }
  if (lengthToWidth <= 1.24) {
    if (jawToCheek >= 0.86 && foreheadToCheek >= 0.86) {
      return { faceShape: 'Square', confidence: 'high' };
    }
    return { faceShape: 'Round', confidence: lengthToWidth <= 1.18 ? 'high' : 'moderate' };
  }
  if (jawToCheek >= 0.88 && foreheadToCheek >= 0.85 && chinRatio >= 0.44) {
    return { faceShape: 'Square', confidence: 'moderate' };
  }
  if (foreheadToCheek - jawToCheek >= 0.1 && chinRatio < 0.44) {
    return { faceShape: 'Heart', confidence: foreheadToCheek - jawToCheek >= 0.14 ? 'high' : 'moderate' };
  }
  if (foreheadToCheek <= 0.87 && jawToCheek <= 0.83) {
    return { faceShape: 'Diamond', confidence: 'moderate' };
  }
  return { faceShape: 'Oval', confidence: 'high' };
}

/**
 * Runs 100% free on-device MediaPipe FaceLandmarker geometry + Canvas skin patch sampling.
 * Users can manually override any result at any time.
 */
export async function analyzeFacePhoto(dataUrl: string): Promise<FaceAnalysisResult | null> {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  const loaded = await new Promise<boolean>((resolve) => {
    img.onload = () => resolve(true);
    img.onerror = () => resolve(false);
    img.src = dataUrl;
  });
  if (!loaded || img.naturalWidth <= 0) return null;

  const faceLm = await getFaceLandmarker('IMAGE').catch(() => null);
  if (!faceLm) return null;

  let landmarks: NormalizedLandmark[] | null = null;
  let faceCount = 0;
  try {
    const result = faceLm.detect(img);
    faceCount = result.faceLandmarks?.length ?? 0;
    landmarks = result.faceLandmarks?.[0] ?? null;
  } catch {
    return null;
  }
  if (!landmarks || landmarks.length < 460) return null;

  const w = img.naturalWidth;
  const h = img.naturalHeight;

  const foreheadTop = landmarks[10];
  const chinBottom = landmarks[152];
  const cheekL = landmarks[234];
  const cheekR = landmarks[454];
  const jawL = landmarks[172];
  const jawR = landmarks[397];
  const foreheadL = landmarks[103];
  const foreheadR = landmarks[332];
  const chinL = landmarks[149];
  const chinR = landmarks[378];

  const faceLength = Math.max(1, dist(foreheadTop, chinBottom, w, h));
  const cheekWidth = Math.max(1, dist(cheekL, cheekR, w, h));
  const jawWidth = Math.max(1, dist(jawL, jawR, w, h));
  const foreheadWidth = Math.max(1, dist(foreheadL, foreheadR, w, h));
  const chinWidth = Math.max(1, dist(chinL, chinR, w, h));

  const lengthToWidthRatio = Number((faceLength / cheekWidth).toFixed(2));
  const jawToCheekRatio = Number((jawWidth / cheekWidth).toFixed(2));
  const foreheadToCheekRatio = Number((foreheadWidth / cheekWidth).toFixed(2));
  const chinRatio = Number((chinWidth / cheekWidth).toFixed(2));

  const { faceShape, confidence } = classifyFaceShape(
    lengthToWidthRatio,
    jawToCheekRatio,
    foreheadToCheekRatio,
    chinRatio
  );
  const { undertone, hex } = estimateUndertoneFromPatches(img, landmarks);

  const proportionsSummary =
    `Length/Width ${lengthToWidthRatio} · Jaw/Cheek ${jawToCheekRatio} · Forehead/Cheek ${foreheadToCheekRatio}`;

  return {
    faceShape,
    confidence: faceCount > 1 ? 'moderate' : confidence,
    proportionsSummary,
    lengthToWidthRatio,
    jawToCheekRatio,
    foreheadToCheekRatio,
    undertone,
    skinSampleHex: hex,
    lightingNote:
      faceCount > 1
        ? `Multiple faces (${faceCount}) detected — analysis focused on the primary face. For best results upload a solo front-facing photo. You can adjust manually below.`
        : 'Skin-tone undertone is estimated under your photo’s current lighting. Warm bulbs or daylight can shift readings — feel free to adjust manually below.',
  };
}

export function getUndertoneColourExplanation(undertone: Undertone, colours: JewelleryColour[]): string {
  const chosen = colours.length > 0 ? colours : ['Yellow Gold' as JewelleryColour];
  const matched = chosen.filter((c) => METAL_COLOUR_GUIDE[c].bestWith.includes(undertone));
  if (matched.length === chosen.length) {
    return `${chosen.join(', ')} naturally harmonize with a ${undertone.toLowerCase()} undertone preference — creating an effortless, radiant glow without harsh contrast.`;
  }
  const primary = chosen[0];
  return `${primary} brings a refined personal statement; with a ${undertone.toLowerCase()} undertone preference, pairing it with ${METAL_COLOUR_GUIDE[primary].bestWith.includes('Neutral') ? 'neutral-friendly accents like Diamond or Rose Gold' : 'balanced gemstone tones'} gives an inviting, flexible look.`;
}
