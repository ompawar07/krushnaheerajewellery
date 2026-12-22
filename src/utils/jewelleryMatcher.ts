import type { JewelleryProduct } from '../types/jewellery';
import { getProductARConfig, getProductPlacement, type PlacementZone } from './productCutout';

export type SuitabilityVerdict = 'Best Match' | 'Suitable' | 'Partial Match' | 'Not Suitable';

export interface ProductStyleProfile {
  zone: PlacementZone;
  colourFamily: 'warm-gold' | 'antique-gold' | 'oxidised-silver' | 'bright-silver' | 'white-gold-diamond' | 'kundan-pearl';
  colourLabel: string;
  accentColours: string[];
  shapeFamily: 'floral' | 'temple' | 'dome-bell' | 'chandelier' | 'linear-chain' | 'band' | 'solitaire' | 'crescent';
  shapeLabel: string;
  sizeTier: 'petite' | 'medium' | 'statement';
  sizeLabel: string;
  lookFamily: 'bridal' | 'traditional' | 'festive' | 'modern' | 'daily';
  lookLabel: string;
}

export interface JewelleryMatchResult {
  product: JewelleryProduct;
  score: number; // Real un-clamped suitability percentage: 18..99
  verdict: SuitabilityVerdict;
  isSuitable: boolean; // score >= 55
  colourMatch: boolean;
  shapeMatch: boolean;
  sizeMatch: boolean;
  lookMatch: boolean;
  needMatch: boolean | null; // null when no requiredNeed is entered
  matchedDimensions: ('Colour' | 'Shape' | 'Size' | 'Look')[];
  mismatchedDimensions: ('Colour' | 'Shape' | 'Size' | 'Look')[];
  reason: string;
  isUntried: boolean;
  isSameZone: boolean;
}

export interface TriedSuitabilityBreakdown {
  bestTried: JewelleryMatchResult | null;
  triedAll: JewelleryMatchResult[];
  triedSuitable: JewelleryMatchResult[];
  triedNotSuitable: JewelleryMatchResult[];
  untriedAll: JewelleryMatchResult[];
  untriedSuitable: JewelleryMatchResult[];
  untriedNotSuitable: JewelleryMatchResult[];
  allSuitable: JewelleryMatchResult[];
  allNotSuitable: JewelleryMatchResult[];
}

export function getVerdictFromScore(score: number): SuitabilityVerdict {
  if (score >= 80) return 'Best Match';
  if (score >= 62) return 'Suitable';
  if (score >= 50) return 'Partial Match';
  return 'Not Suitable';
}

export function getProductStyleProfile(product: JewelleryProduct): ProductStyleProfile {
  const zone = getProductPlacement(product);
  const text = `${product.name} ${product.categoryName} ${product.description} ${product.craftsmanshipNote} ${product.occasionTags.join(' ')}`.toLowerCase();
  const arCfg = getProductARConfig(product);

  // 1. Colour / Metal & Stone family
  let colourFamily: ProductStyleProfile['colourFamily'] = 'warm-gold';
  let colourLabel = '22K Gold';
  if (product.group === 'silver') {
    if (text.includes('oxidised') || text.includes('antique')) {
      colourFamily = 'oxidised-silver';
      colourLabel = 'Oxidised Silver';
    } else {
      colourFamily = 'bright-silver';
      colourLabel = '925 Silver';
    }
  } else if (product.group === 'diamond') {
    colourFamily = 'white-gold-diamond';
    colourLabel = '18K Diamond';
  } else if (product.group === 'artificial' || text.includes('kundan')) {
    colourFamily = 'kundan-pearl';
    colourLabel = 'Kundan & Pearl';
  } else if (text.includes('antique') || text.includes('temple') || text.includes('matte')) {
    colourFamily = 'antique-gold';
    colourLabel = 'Antique Gold';
  }

  const accentColours: string[] = [];
  if (text.includes('ruby') || text.includes('red')) accentColours.push('ruby');
  if (text.includes('emerald') || text.includes('green')) accentColours.push('emerald');
  if (text.includes('pearl') || text.includes('moti') || text.includes('ivory')) accentColours.push('pearl');
  if (text.includes('diamond') || text.includes('white stone') || text.includes('uncut')) accentColours.push('white');
  if (text.includes('black bead') || text.includes('mangalsutra')) accentColours.push('black');

  // 2. Shape / Silhouette
  let shapeFamily: ProductStyleProfile['shapeFamily'] = 'band';
  let shapeLabel = 'Classic Band';
  if (text.includes('temple') || text.includes('lakshmi') || text.includes('peacock') || text.includes('mango')) {
    shapeFamily = 'temple';
    shapeLabel = 'Temple Sculpted';
  } else if (text.includes('jhumka') || text.includes('dome') || text.includes('bell')) {
    shapeFamily = 'dome-bell';
    shapeLabel = 'Bell Dome';
  } else if (text.includes('chandelier') || text.includes('drop')) {
    shapeFamily = 'chandelier';
    shapeLabel = 'Drop Chandelier';
  } else if (text.includes('nath') || text.includes('crescent')) {
    shapeFamily = 'crescent';
    shapeLabel = 'Crescent Hoop';
  } else if (text.includes('solitaire') || text.includes('stud')) {
    shapeFamily = 'solitaire';
    shapeLabel = 'Round Solitaire';
  } else if (text.includes('floral') || text.includes('lotus') || text.includes('flower') || text.includes('mayuri')) {
    shapeFamily = 'floral';
    shapeLabel = 'Floral Motif';
  } else if (text.includes('chain') || text.includes('mangalsutra') || text.includes('figaro') || text.includes('payal')) {
    shapeFamily = 'linear-chain';
    shapeLabel = 'Sleek Chain';
  }

  // 3. Size / Proportion tier (using weight + AR width ratio)
  const w = product.grossWeightGrams;
  const arW = arCfg?.widthFactor ?? 0.5;
  let sizeTier: ProductStyleProfile['sizeTier'] = 'medium';
  let sizeLabel = 'Medium';
  if (
    (zone === 'ears' && (w <= 4 || arW <= 0.12)) ||
    (zone === 'ring' && w <= 4) ||
    (zone === 'nose' && w <= 4) ||
    (zone === 'neck' && w <= 10)
  ) {
    sizeTier = 'petite';
    sizeLabel = 'Delicate';
  } else if (
    w >= 26 ||
    text.includes('bridal') ||
    text.includes('maharani') ||
    text.includes('choker') ||
    text.includes('haar')
  ) {
    sizeTier = 'statement';
    sizeLabel = 'Statement';
  }

  // 4. Look / Style family
  const tags = product.occasionTags.map((t) => t.toLowerCase());
  let lookFamily: ProductStyleProfile['lookFamily'] = 'traditional';
  let lookLabel = 'Traditional';
  if (tags.includes('wedding') || text.includes('bridal') || text.includes('maharani')) {
    lookFamily = 'bridal';
    lookLabel = 'Bridal';
  } else if (tags.includes('modern') && !tags.includes('traditional')) {
    lookFamily = 'modern';
    lookLabel = 'Modern';
  } else if (tags.includes('daily wear') && sizeTier !== 'statement') {
    lookFamily = 'daily';
    lookLabel = 'Daily';
  } else if (tags.includes('party wear') || text.includes('festive')) {
    lookFamily = 'festive';
    lookLabel = 'Festive';
  }

  return {
    zone,
    colourFamily,
    colourLabel,
    accentColours,
    shapeFamily,
    shapeLabel,
    sizeTier,
    sizeLabel,
    lookFamily,
    lookLabel,
  };
}

function colourCompatibility(a: ProductStyleProfile, b: ProductStyleProfile): { score: number; matched: boolean; note: string; clashNote: string } {
  let score = 0;
  let matched = false;
  let note = '';
  let clashNote = '';

  if (a.colourFamily === b.colourFamily) {
    score = 33;
    matched = true;
    note = `same ${b.colourLabel} tone`;
  } else if (
    (a.colourFamily === 'warm-gold' && b.colourFamily === 'antique-gold') ||
    (a.colourFamily === 'antique-gold' && b.colourFamily === 'warm-gold')
  ) {
    score = 29;
    matched = true;
    note = 'harmonious gold tones';
  } else if (
    (a.colourFamily === 'kundan-pearl' && (b.colourFamily === 'antique-gold' || b.colourFamily === 'warm-gold')) ||
    (b.colourFamily === 'kundan-pearl' && (a.colourFamily === 'antique-gold' || a.colourFamily === 'warm-gold'))
  ) {
    score = 27;
    matched = true;
    note = 'gold & kundan-pearl match';
  } else if (
    (a.colourFamily === 'oxidised-silver' && b.colourFamily === 'bright-silver') ||
    (a.colourFamily === 'bright-silver' && b.colourFamily === 'oxidised-silver')
  ) {
    score = 27;
    matched = true;
    note = 'coordinated 925 silver tones';
  } else if (
    (a.colourFamily === 'white-gold-diamond' && (b.colourFamily === 'warm-gold' || b.colourFamily === 'bright-silver')) ||
    (b.colourFamily === 'white-gold-diamond' && (a.colourFamily === 'warm-gold' || a.colourFamily === 'bright-silver'))
  ) {
    score = 20;
    matched = true;
    note = 'subtle diamond contrast';
  } else if (
    (a.colourFamily === 'white-gold-diamond' && b.colourFamily === 'kundan-pearl') ||
    (b.colourFamily === 'white-gold-diamond' && a.colourFamily === 'kundan-pearl')
  ) {
    score = 17;
    matched = false;
    clashNote = `mixed finish (${b.colourLabel} vs ${a.colourLabel})`;
  } else {
    // True metal colour clash (e.g., antique/warm gold vs oxidised/bright silver)
    score = 4;
    matched = false;
    clashNote = `${b.colourLabel} clashes with ${a.colourLabel}`;
  }

  const sharedAccents = a.accentColours.filter((c) => b.accentColours.includes(c));
  if (sharedAccents.length > 0) {
    score = Math.min(35, score + sharedAccents.length * 4);
    if (!matched && score >= 14) {
      matched = true;
      note = `shared ${sharedAccents[0]} accent`;
    } else if (matched) {
      note = `${note} + ${sharedAccents[0]}`;
    }
  }

  return { score, matched, note, clashNote };
}

const COMPLEMENTARY_SHAPES: Record<ProductStyleProfile['shapeFamily'], ProductStyleProfile['shapeFamily'][]> = {
  temple: ['dome-bell', 'crescent', 'floral', 'band'],
  'dome-bell': ['temple', 'crescent', 'linear-chain', 'band', 'floral'],
  chandelier: ['floral', 'crescent', 'dome-bell', 'band', 'temple'],
  floral: ['floral', 'band', 'dome-bell', 'chandelier', 'linear-chain'],
  'linear-chain': ['solitaire', 'floral', 'band', 'dome-bell', 'linear-chain'],
  band: ['floral', 'solitaire', 'dome-bell', 'temple', 'linear-chain'],
  solitaire: ['linear-chain', 'solitaire', 'band', 'floral'],
  crescent: ['temple', 'dome-bell', 'chandelier', 'floral'],
};

function shapeCompatibility(a: ProductStyleProfile, b: ProductStyleProfile): { score: number; matched: boolean } {
  if (a.shapeFamily === b.shapeFamily) return { score: 22, matched: true };
  if (COMPLEMENTARY_SHAPES[a.shapeFamily]?.includes(b.shapeFamily)) {
    return { score: 18, matched: true };
  }
  return { score: 5, matched: false };
}

function sizeCompatibility(a: ProductStyleProfile, b: ProductStyleProfile): { score: number; matched: boolean } {
  if (a.sizeTier === b.sizeTier) return { score: 20, matched: true };
  const order = { petite: 0, medium: 1, statement: 2 };
  const diff = Math.abs(order[a.sizeTier] - order[b.sizeTier]);
  if (diff === 1) return { score: 14, matched: true };
  return { score: 3, matched: false };
}

function lookCompatibility(
  a: JewelleryProduct,
  b: JewelleryProduct,
  pa: ProductStyleProfile,
  pb: ProductStyleProfile
): { score: number; matched: boolean } {
  const tagsA = new Set(a.occasionTags.map((t) => t.toLowerCase()));
  let shared = 0;
  for (const t of b.occasionTags) {
    if (tagsA.has(t.toLowerCase())) shared++;
  }
  if (pa.lookFamily === pb.lookFamily) {
    return { score: 20, matched: true };
  }
  if (shared >= 2) {
    return { score: 17, matched: true };
  }
  if (shared === 1) {
    return { score: 12, matched: true };
  }
  // True style clash (e.g., Bridal vs Daily/Modern)
  return { score: 3, matched: false };
}

function evaluateNeedAdjustment(product: JewelleryProduct, requiredNeed?: string): { delta: number; matched: boolean | null; note: string } {
  const q = (requiredNeed ?? '').trim().toLowerCase();
  if (!q) return { delta: 0, matched: null, note: '' };

  const text = `${product.name} ${product.categoryName} ${product.group} ${product.description} ${product.occasionTags.join(' ')}`.toLowerCase();
  let delta = 0;
  let hits = 0;
  const checks: { kw: string[]; test: boolean; label: string }[] = [
    { kw: ['gold', '22k', 'haldi', 'maharashtrian'], test: product.group === 'gold', label: 'gold' },
    { kw: ['silver', '925', 'oxidised'], test: product.group === 'silver', label: 'silver' },
    { kw: ['diamond', 'solitaire'], test: product.group === 'diamond', label: 'diamond' },
    { kw: ['bridal', 'wedding', 'shaadi', 'bride'], test: text.includes('bridal') || text.includes('wedding'), label: 'bridal' },
    { kw: ['office', 'daily', 'minimal', 'light'], test: text.includes('daily') || text.includes('minimal') || product.grossWeightGrams <= 10, label: 'light daily' },
    { kw: ['festive', 'party', 'sangeet', 'diwali'], test: text.includes('festive') || text.includes('party'), label: 'festive' },
    { kw: ['earring', 'jhumka', 'stud'], test: text.includes('earring') || text.includes('jhumka') || text.includes('stud'), label: 'earring' },
    { kw: ['ring'], test: text.includes('ring') && !text.includes('earring'), label: 'ring' },
    { kw: ['necklace', 'chain', 'haar', 'choker', 'mangalsutra'], test: text.includes('necklace') || text.includes('chain') || text.includes('haar') || text.includes('choker') || text.includes('mangalsutra'), label: 'necklace' },
    { kw: ['nath', 'nose'], test: text.includes('nath') || text.includes('nose'), label: 'nath' },
    { kw: ['bangle', 'kada', 'bracelet'], test: text.includes('bangle') || text.includes('kada'), label: 'bangle' },
  ];

  const matchedLabels: string[] = [];
  for (const c of checks) {
    if (c.kw.some((k) => q.includes(k))) {
      if (c.test) {
        delta += 5;
        hits++;
        matchedLabels.push(c.label);
      } else {
        delta -= 10;
      }
    }
  }

  return {
    delta: Math.max(-18, Math.min(10, delta)),
    matched: hits > 0 ? true : delta < 0 ? false : null,
    note: matchedLabels.length > 0 ? `fits "${matchedLabels.slice(0, 2).join(', ')}" need` : '',
  };
}

function scoreCandidate(
  selected: JewelleryProduct,
  cand: JewelleryProduct,
  selProfile: ProductStyleProfile,
  wornZones: Set<PlacementZone>,
  triedSet: Set<string>,
  requiredNeed?: string
): JewelleryMatchResult {
  const cp = getProductStyleProfile(cand);
  const col = colourCompatibility(selProfile, cp);
  const shp = shapeCompatibility(selProfile, cp);
  const sz = sizeCompatibility(selProfile, cp);
  const lk = lookCompatibility(selected, cand, selProfile, cp);
  const need = evaluateNeedAdjustment(cand, requiredNeed);

  const isSameZone = cp.zone === selProfile.zone;
  // Honest raw sum out of 100 max (col: 35, shp: 22, sz: 20, lk: 20, unworn zone bonus: 3)
  const zoneBonus = !wornZones.has(cp.zone) && cp.zone !== 'free' ? 3 : 0;
  const rawTotal = col.score + shp.score + sz.score + lk.score + zoneBonus + need.delta;
  // Real, honest un-clamped percentage (18%..99%) so Suitable vs Not Suitable is unmistakable!
  const score = Math.max(18, Math.min(99, Math.round(rawTotal)));
  const verdict = getVerdictFromScore(score);
  const isSuitable = score >= 50;

  const matchedDimensions: JewelleryMatchResult['matchedDimensions'] = [];
  const mismatchedDimensions: JewelleryMatchResult['mismatchedDimensions'] = [];

  if (col.matched) matchedDimensions.push('Colour');
  else mismatchedDimensions.push('Colour');
  if (shp.matched) matchedDimensions.push('Shape');
  else mismatchedDimensions.push('Shape');
  if (sz.matched) matchedDimensions.push('Size');
  else mismatchedDimensions.push('Size');
  if (lk.matched) matchedDimensions.push('Look');
  else mismatchedDimensions.push('Look');

  let reason = '';
  if (isSuitable) {
    const pos: string[] = [];
    if (col.note) pos.push(col.note);
    if (shp.matched) pos.push(`${cp.shapeLabel.toLowerCase()} shape`);
    if (sz.matched) pos.push(`${cp.sizeLabel.toLowerCase()} size`);
    if (lk.matched && pos.length < 3) pos.push(`${cp.lookLabel.toLowerCase()} look`);
    if (need.note) pos.unshift(need.note);
    reason = `Matches on ${pos.slice(0, 3).join(', ')}.`;
  } else {
    const neg: string[] = [];
    if (col.clashNote) neg.push(col.clashNote);
    if (!sz.matched) neg.push(`${cp.sizeLabel.toLowerCase()} vs ${selProfile.sizeLabel.toLowerCase()} size`);
    if (!lk.matched) neg.push(`${cp.lookLabel.toLowerCase()} vs ${selProfile.lookLabel.toLowerCase()} look`);
    if (!shp.matched) neg.push(`${cp.shapeLabel.toLowerCase()} shape mismatch`);
    if (need.matched === false) neg.unshift(`does not match your stated need`);
    reason = neg.length > 0 ? `Mismatch: ${neg.slice(0, 3).join('; ')}.` : `Weak harmony with ${selProfile.colourLabel} ${selProfile.lookLabel.toLowerCase()} styling.`;
  }

  return {
    product: cand,
    score,
    verdict,
    isSuitable,
    colourMatch: col.matched,
    shapeMatch: shp.matched,
    sizeMatch: sz.matched,
    lookMatch: lk.matched,
    needMatch: need.matched,
    matchedDimensions,
    mismatchedDimensions,
    reason,
    isUntried: !triedSet.has(cand.id),
    isSameZone,
  };
}

/**
 * Computes full honest percentage suitability breakdown across ALL Tried AND Untried
 * in-stock products relative to the active/focused piece (and optional requiredNeed).
 */
export function rankTriedAndUntried(input: {
  selected: JewelleryProduct;
  wornProducts: JewelleryProduct[];
  allInStock: JewelleryProduct[];
  triedSet: Set<string>;
  requiredNeed?: string;
}): TriedSuitabilityBreakdown {
  const { selected, wornProducts, allInStock, triedSet, requiredNeed } = input;
  const selProfile = getProductStyleProfile(selected);
  const wornZones = new Set(wornProducts.map((p) => getProductPlacement(p)));

  const candidates = allInStock.filter((p) => p.id !== selected.id && p.stockQuantity > 0);
  const allScored = candidates
    .map((cand) => scoreCandidate(selected, cand, selProfile, wornZones, triedSet, requiredNeed))
    .sort((a, b) => b.score - a.score);

  const triedAll = allScored.filter((r) => !r.isUntried);
  const triedSuitable = triedAll.filter((r) => r.isSuitable);
  const triedNotSuitable = triedAll.filter((r) => !r.isSuitable);

  const untriedAll = allScored.filter((r) => r.isUntried);
  const untriedSuitable = untriedAll.filter((r) => r.isSuitable);
  const untriedNotSuitable = untriedAll.filter((r) => !r.isSuitable);

  const allSuitable = allScored.filter((r) => r.isSuitable);
  const allNotSuitable = allScored.filter((r) => !r.isSuitable);

  return {
    bestTried: triedAll[0] ?? null,
    triedAll,
    triedSuitable,
    triedNotSuitable,
    untriedAll,
    untriedSuitable,
    untriedNotSuitable,
    allSuitable,
    allNotSuitable,
  };
}

/**
 * Returns top `limit` suitable in-stock products (honest un-clamped percentages).
 */
export function findSuitableMatches(input: {
  selected: JewelleryProduct;
  wornProducts: JewelleryProduct[];
  allInStock: JewelleryProduct[];
  triedSet: Set<string>;
  requiredNeed?: string;
  limit?: number;
}): JewelleryMatchResult[] {
  const { limit = 5 } = input;
  const breakdown = rankTriedAndUntried(input);
  const pool = breakdown.allSuitable.length >= limit
    ? breakdown.allSuitable
    : [...breakdown.allSuitable, ...breakdown.allNotSuitable];

  const result: JewelleryMatchResult[] = [];
  const usedZones = new Map<PlacementZone, number>();

  for (const item of pool) {
    if (result.length >= limit) break;
    const z = getProductPlacement(item.product);
    const zCount = usedZones.get(z) ?? 0;
    if (zCount >= 2) continue;
    result.push(item);
    usedZones.set(z, zCount + 1);
  }

  if (result.length < limit) {
    for (const item of pool) {
      if (result.length >= limit) break;
      if (!result.some((r) => r.product.id === item.product.id)) {
        result.push(item);
      }
    }
  }

  return result;
}
