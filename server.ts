import dotenv from 'dotenv';
dotenv.config();

import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import {
  buildWebsiteKnowledgeIndex,
  retrieveWebsiteContext,
  type RagCatalogEntry,
} from './src/utils/websiteRag.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const IS_PROD = process.env.NODE_ENV === 'production';
const portArgIdx = process.argv.indexOf('--port');
const cliPort = portArgIdx >= 0 ? Number(process.argv[portArgIdx + 1]) : NaN;
const PORT =
  Number.isFinite(cliPort) && cliPort > 0
    ? cliPort
    : IS_PROD
      ? Number(process.env.PORT) || 3000
      : 3000;
const MODEL_NAME = 'gemini-helium';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function parseDataUrl(dataUrl?: unknown): { mime_type: string; data: string } | null {
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) return null;
  const match = dataUrl.match(/^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) return null;
  const mime = match[1] === 'image/jpg' ? 'image/jpeg' : match[1];
  const base64 = match[2];
  // Guard against overly large payloads (> ~5MB base64)
  if (base64.length > 7_000_000) return null;
  return { mime_type: mime, data: base64 };
}

interface CatalogSummaryItem extends RagCatalogEntry {
  id: string;
  sku: string;
  name: string;
  group: string;
  categoryName: string;
  metalType: string;
  purity: string;
  grossWeightGrams: number;
  netWeightGrams: number;
  stoneWeightGrams: number;
  stockQuantity: number;
  occasionTags: string[];
  finalPrice: number;
  description: string;
}

function sanitizeCatalog(raw: unknown, includeOutOfStock = false): CatalogSummaryItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(0, 80)
    .map((item) => {
      const o = item as Record<string, unknown>;
      return {
        id: String(o.id ?? '').slice(0, 80),
        sku: String(o.sku ?? '').slice(0, 40),
        name: String(o.name ?? '').slice(0, 140),
        group: String(o.group ?? '').slice(0, 30),
        categoryName: String(o.categoryName ?? '').slice(0, 80),
        metalType: String(o.metalType ?? '').slice(0, 30),
        purity: String(o.purity ?? '').slice(0, 30),
        grossWeightGrams: Number(o.grossWeightGrams) || 0,
        netWeightGrams: Number(o.netWeightGrams) || 0,
        stoneWeightGrams: Number(o.stoneWeightGrams) || 0,
        makingChargeType: o.makingChargeType ? String(o.makingChargeType).slice(0, 16) : undefined,
        makingChargeValue:
          o.makingChargeValue !== undefined ? Number(o.makingChargeValue) || 0 : undefined,
        stoneCharges: o.stoneCharges !== undefined ? Number(o.stoneCharges) || 0 : undefined,
        otherCharges: o.otherCharges !== undefined ? Number(o.otherCharges) || 0 : undefined,
        gstRatePercent: o.gstRatePercent !== undefined ? Number(o.gstRatePercent) || 0 : undefined,
        stockQuantity: Math.max(0, Math.floor(Number(o.stockQuantity) || 0)),
        sizes: Array.isArray(o.sizes)
          ? o.sizes.slice(0, 8).map((s) => String(s).slice(0, 30))
          : undefined,
        occasionTags: Array.isArray(o.occasionTags)
          ? o.occasionTags.slice(0, 8).map((t) => String(t).slice(0, 40))
          : [],
        finalPrice: Math.max(0, Math.round(Number(o.finalPrice) || 0)),
        description: String(o.description ?? '').slice(0, 300),
        craftsmanshipNote: o.craftsmanshipNote
          ? String(o.craftsmanshipNote).slice(0, 220)
          : undefined,
      };
    })
    .filter((p) => p.id.length > 0 && (includeOutOfStock || p.stockQuantity > 0));
}

function formatRatesText(ratesRaw: unknown): string {
  const r = (ratesRaw ?? {}) as Record<string, unknown>;
  const g24 = Number(r.gold24kPerGram) || 0;
  const g22 = Number(r.gold22kPerGram) || 0;
  const g18 = Number(r.gold18kPerGram) || 0;
  const sil = Number(r.silverPerGram) || 0;
  const date = String(r.effectiveDate ?? 'Today').slice(0, 40);
  const time = String(r.effectiveTime ?? '').slice(0, 40);
  return `Active Daily Market Rates (${date} ${time}): 24K Gold ₹${g24}/g, 22K Gold ₹${g22}/g, 18K Gold ₹${g18}/g, Silver ₹${sil}/g.`;
}

function safeJsonParse<T>(text: string | undefined, fallback: T): T {
  if (!text) return fallback;
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '');
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    return fallback;
  }
}

function mapGeminiError(err: unknown): { status: number; message: string } {
  const msg = err instanceof Error ? err.message : String(err);
  if (/API_KEY_INVALID|401|403|PERMISSION_DENIED/i.test(msg)) {
    return {
      status: 403,
      message: 'Please check your Gemini API key in Settings > Secrets.',
    };
  }
  if (/RESOURCE_EXHAUSTED|429|quota/i.test(msg)) {
    return {
      status: 429,
      message: 'Free AI quota is temporarily busy. Please try again in a few moments.',
    };
  }
  return {
    status: 502,
    message: 'AI stylist is temporarily unavailable. Please try again shortly.',
  };
}

const app = express();
app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});
app.use(express.json({ limit: '8mb' }));

// Health check
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true, aiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()) });
});

// 1. AI Jewellery Recommendations (supports natural language + optional outfit photo)
app.post('/api/ai/recommend', async (req: Request, res: Response) => {
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({ error: 'Gemini API key is not configured yet in Settings > Secrets.' });
    return;
  }

  const catalog = sanitizeCatalog(req.body?.products);
  if (catalog.length === 0) {
    res.status(400).json({ error: 'No in-stock products available to recommend.' });
    return;
  }

  const prefs = (req.body?.preferences ?? {}) as Record<string, unknown>;
  const group = String(prefs.group ?? 'all').slice(0, 30);
  const occasion = String(prefs.occasion ?? 'Any').slice(0, 60);
  const outfit = String(prefs.outfit ?? 'Any').slice(0, 60);
  const maxBudget = Number(prefs.maxBudget) || 0;
  const userQuery = String(req.body?.query ?? '').trim().slice(0, 600);
  const outfitImage = parseDataUrl(req.body?.outfitImageDataUrl);
  const validIds = new Set(catalog.map((p) => p.id));

  const catalogText = catalog
    .map(
      (p) =>
        `ID:${p.id} | ${p.name} | SKU:${p.sku} | ${p.group}/${p.categoryName} | ${p.purity} | Net:${p.netWeightGrams}g Gross:${p.grossWeightGrams}g | Price:₹${p.finalPrice} | InStock:${p.stockQuantity} | Occasions:${p.occasionTags.join(',')}`
    )
    .join('\n');

  const promptText = [
    formatRatesText(req.body?.rates),
    `Customer filters: Category=${group}, Occasion=${occasion}, OutfitColour=${outfit}, MaxBudget=${maxBudget > 0 ? `₹${maxBudget}` : 'Flexible'}.`,
    userQuery ? `Customer request: "${userQuery}"` : 'Recommend the best matching in-stock jewellery pieces.',
    outfitImage
      ? 'An outfit photo is attached. Carefully inspect its colours, embroidery/metal tone, neckline, and formality when matching jewellery.'
      : '',
    'In-Stock Catalogue (pick ONLY from these exact IDs):',
    catalogText,
  ]
    .filter(Boolean)
    .join('\n\n');

  const input: Array<
    { type: 'image'; mime_type: string; data: string } | { type: 'text'; text: string }
  > = outfitImage
    ? [
        { type: 'image', mime_type: outfitImage.mime_type, data: outfitImage.data },
        { type: 'text', text: promptText },
      ]
    : [{ type: 'text', text: promptText }];

  try {
    const interaction = await ai.interactions.create({
      model: MODEL_NAME,
      input,
      store: false,
      system_instruction:
        'You are the master Indian jewellery stylist for KrushnaHeera Jewellery. ONLY recommend product IDs present in the provided in-stock catalogue. Respect budget carefully, give warm, concise, practical styling reasons tailored to Indian weddings, festivals, and daily wear. Return strict JSON matching the schema.',
      generation_config: { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            summary: { type: 'string', description: 'Short 1-2 sentence styling summary.' },
            stylingTip: { type: 'string', description: 'One concise tip about layering or metal pairing.' },
            recommendations: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  id: { type: 'string' },
                  reason: { type: 'string', description: 'Why this in-stock piece fits (max 22 words).' },
                  matchScore: { type: 'integer', description: 'Match score from 60 to 99.' },
                },
                required: ['id', 'reason', 'matchScore'],
              },
            },
          },
          required: ['summary', 'stylingTip', 'recommendations'],
        },
      },
    });

    const parsed = safeJsonParse<{
      summary: string;
      stylingTip: string;
      recommendations: { id: string; reason: string; matchScore: number }[];
    }>(interaction.output_text, { summary: '', stylingTip: '', recommendations: [] });

    const filteredRecs = (parsed.recommendations || [])
      .filter((r) => validIds.has(r.id))
      .slice(0, 6)
      .map((r) => ({
        id: r.id,
        reason: String(r.reason ?? '').slice(0, 180),
        matchScore: Math.max(60, Math.min(99, Math.round(Number(r.matchScore) || 85))),
      }));

    res.json({
      summary: String(parsed.summary ?? '').slice(0, 400),
      stylingTip: String(parsed.stylingTip ?? '').slice(0, 320),
      recommendations: filteredRecs,
    });
  } catch (err) {
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// 2. AI Virtual Try-On Fit & Styling Check (compares tried + untried products based on required need)
app.post('/api/ai/tryon-analyze', async (req: Request, res: Response) => {
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({ error: 'Gemini API key is not configured yet in Settings > Secrets.' });
    return;
  }

  const image = parseDataUrl(req.body?.imageDataUrl);
  const requiredNeed = String(req.body?.requiredNeed ?? '').trim().slice(0, 280);
  const catalogRaw = Array.isArray(req.body?.allProducts)
    ? req.body.allProducts
    : req.body?.otherProducts;
  const catalog = sanitizeCatalog(catalogRaw);

  const productRaw = (req.body?.product ?? {}) as Record<string, unknown>;
  const productId = String(productRaw.id ?? '').slice(0, 80);
  const productName = String(productRaw.name ?? 'Selected jewellery').slice(0, 140);
  const productCategory = String(productRaw.categoryName ?? '').slice(0, 80);
  const productPurity = String(productRaw.purity ?? '').slice(0, 40);
  const productPrice = Math.max(0, Math.round(Number(productRaw.finalPrice) || 0));

  const validIds = new Set(catalog.map((p) => p.id));
  const triedList = Array.isArray(req.body?.triedProductIds)
    ? req.body.triedProductIds
        .slice(0, 40)
        .map((id: unknown) => String(id ?? '').slice(0, 80))
        .filter((id: string) => validIds.has(id))
    : [];
  const triedSet = new Set<string>(triedList);
  if (productId && validIds.has(productId)) triedSet.add(productId);

  const wornList = Array.isArray(req.body?.wornProductIds)
    ? req.body.wornProductIds
        .slice(0, 8)
        .map((id: unknown) => String(id ?? '').slice(0, 80))
        .filter((id: string) => validIds.has(id))
    : [];
  const wornSet = new Set<string>(wornList);

  const untriedSet = new Set<string>();
  for (const p of catalog) {
    if (!triedSet.has(p.id)) untriedSet.add(p.id);
  }

  if (!image && catalog.length === 0) {
    res.status(400).json({ error: 'Please select products or capture a photo first.' });
    return;
  }

  const formatItem = (p: CatalogSummaryItem) =>
    `ID:${p.id} | ${p.name} | ${p.group}/${p.categoryName} | ${p.purity} | Net:${p.netWeightGrams}g | ₹${p.finalPrice} | Stock:${p.stockQuantity} | Tags:${p.occasionTags.join(',')}`;

  const triedCatalogText = catalog
    .filter((p) => triedSet.has(p.id))
    .map(formatItem)
    .join('\n');

  const untriedCatalogText = catalog
    .filter((p) => untriedSet.has(p.id))
    .map(formatItem)
    .join('\n');

  const wornNames = catalog
    .filter((p) => wornSet.has(p.id))
    .map((p) => `${p.name} (${p.categoryName})`)
    .join(', ');

  const promptParts = [
    `Currently focused piece: ${productName} (${productCategory}, ${productPurity}, approx ₹${productPrice}).`,
    wornNames ? `Currently layered together on preview: ${wornNames}.` : '',
    requiredNeed
      ? `Customer's required product need: "${requiredNeed}". Prioritize multiple suitable matches (never just one) that satisfy this need.`
      : 'Recommend MULTIPLE suitable matches (aim for 2-3 tried and 3 untried whenever available — NEVER just one product) ranked by Size/Proportion, Shape/Silhouette, Look/Style, and Colour/Metal & Stone harmony.',
    formatRatesText(req.body?.rates),
    image
      ? 'A real-time try-on snapshot is attached. Review placement/size proportion, shape balance against the face/hand, and how the colour/metal tone harmonizes with their outfit and lighting.'
      : 'No snapshot image was attached; base your recommendations on Size/Proportion, Shape/Silhouette, Look/Style, and Colour/Metal harmony across the tried list, untried catalog, and required need.',
    triedCatalogText
      ? `TRIED PRODUCTS (pick 2-3 best recommendedFromTried ONLY from these exact IDs when available):\n${triedCatalogText}`
      : 'TRIED PRODUCTS: (None yet)',
    untriedCatalogText
      ? `UNTRIED IN-STOCK PRODUCTS (pick 3 best recommendedFromUntried ONLY from these exact IDs when available):\n${untriedCatalogText}`
      : 'UNTRIED IN-STOCK PRODUCTS: (All products already tried!)',
  ]
    .filter(Boolean)
    .join('\n\n');

  const input: Array<
    { type: 'image'; mime_type: string; data: string } | { type: 'text'; text: string }
  > = image
    ? [
        { type: 'image', mime_type: image.mime_type, data: image.data },
        { type: 'text', text: promptParts },
      ]
    : [{ type: 'text', text: promptParts }];

  try {
    const interaction = await ai.interactions.create({
      model: MODEL_NAME,
      input,
      store: false,
      system_instruction:
        'You are Meera, the personal Indian jewellery stylist for KrushnaHeera Jewellery. ALWAYS suggest MULTIPLE suitable product options (never just one!) carefully scored on Size/Proportion balance, Shape/Silhouette pairing, Look/Occasion style, and Colour/Metal & Stone harmony. Strictly separate recommendedFromTried (ONLY IDs from TRIED PRODUCTS) and recommendedFromUntried (ONLY IDs from UNTRIED IN-STOCK PRODUCTS). Explain the exact size/shape/look/colour match in each reason concisely. Never mix IDs across lists or invent IDs.',
      generation_config: { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            fitNote: { type: 'string', description: 'Short assessment of size/shape proportion & placement (1-2 sentences).' },
            harmonyNote: { type: 'string', description: 'How colour, metal tone, and look fit their need (1-2 sentences).' },
            stylingTips: {
              type: 'array',
              items: { type: 'string' },
              description: '2-3 concise practical styling tips covering size, shape, look, and colour.',
            },
            recommendedFromTried: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  id: { type: 'string' },
                  reason: { type: 'string', description: 'Exact size, shape, look & colour reason (max 20 words).' },
                },
                required: ['id', 'reason'],
              },
              description: '2-3 best picks ONLY from TRIED PRODUCTS.',
            },
            recommendedFromUntried: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  id: { type: 'string' },
                  reason: { type: 'string', description: 'Exact size, shape, look & colour reason (max 20 words).' },
                },
                required: ['id', 'reason'],
              },
              description: 'Up to 3 best picks ONLY from UNTRIED IN-STOCK PRODUCTS.',
            },
          },
          required: ['fitNote', 'harmonyNote', 'stylingTips', 'recommendedFromTried', 'recommendedFromUntried'],
        },
      },
    });

    const parsed = safeJsonParse<{
      fitNote: string;
      harmonyNote: string;
      stylingTips: string[];
      recommendedFromTried: { id: string; reason: string }[];
      recommendedFromUntried: { id: string; reason: string }[];
    }>(interaction.output_text, {
      fitNote: '',
      harmonyNote: '',
      stylingTips: [],
      recommendedFromTried: [],
      recommendedFromUntried: [],
    });

    const cleanPick = (
      arr: unknown,
      allowed: Set<string>
    ): { id: string; reason: string }[] => {
      if (!Array.isArray(arr)) return [];
      const seen = new Set<string>();
      const out: { id: string; reason: string }[] = [];
      for (const item of arr) {
        const o = item as { id?: unknown; reason?: unknown };
        const id = String(o?.id ?? '');
        if (!id || !allowed.has(id) || seen.has(id)) continue;
        seen.add(id);
        out.push({ id, reason: String(o?.reason ?? '').slice(0, 160) });
        if (out.length >= 3) break;
      }
      return out;
    };

    const recommendedFromTried = cleanPick(parsed.recommendedFromTried, triedSet);
    const recommendedFromUntried = cleanPick(parsed.recommendedFromUntried, untriedSet);
    const combinedMatches = [
      ...recommendedFromUntried.map((x) => x.id),
      ...recommendedFromTried.map((x) => x.id).filter((id) => id !== productId),
    ].slice(0, 3);

    res.json({
      fitNote: String(parsed.fitNote ?? '').slice(0, 320),
      harmonyNote: String(parsed.harmonyNote ?? '').slice(0, 320),
      stylingTips: Array.isArray(parsed.stylingTips)
        ? parsed.stylingTips.slice(0, 3).map((t) => String(t).slice(0, 180))
        : [],
      recommendedFromTried,
      recommendedFromUntried,
      matchingProductIds: combinedMatches,
    });
  } catch (err) {
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// 3. AI Personalized Jewellery Stylist Recommendations (Face shape, colour, occasion, budget, style, matching sets)
app.post('/api/ai/stylist-recommend', async (req: Request, res: Response) => {
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({ error: 'Gemini API key is not configured yet in Settings > Secrets.' });
    return;
  }

  const catalog = sanitizeCatalog(req.body?.products);
  if (catalog.length === 0) {
    res.status(400).json({ error: 'No in-stock products available in the catalogue.' });
    return;
  }

  const profileRaw = (req.body?.profile ?? {}) as Record<string, unknown>;
  const faceShape = String(profileRaw.faceShape ?? 'Oval').slice(0, 30);
  const undertone = String(profileRaw.undertone ?? 'Warm').slice(0, 30);
  const colourPreferences = Array.isArray(profileRaw.colourPreferences)
    ? profileRaw.colourPreferences.slice(0, 7).map((c) => String(c).slice(0, 30))
    : ['Yellow Gold'];
  const occasion = String(profileRaw.occasion ?? 'Wedding').slice(0, 40);
  const budgetBucket = String(profileRaw.budgetBucket ?? 'any').slice(0, 30);
  const stylePreference = String(profileRaw.stylePreference ?? 'Traditional Heritage').slice(0, 50);
  const actionIntent = String(req.body?.actionIntent ?? 'find-perfect').slice(0, 30);
  const baseProductId = String(req.body?.baseProductId ?? '').slice(0, 80);
  const userQuery = String(req.body?.query ?? '').trim().slice(0, 500);
  const faceImage = parseDataUrl(req.body?.faceImageDataUrl);

  const budgetRanges: Record<string, { label: string; min: number; max: number | null }> = {
    'under-1000': { label: 'Under ₹1,000', min: 0, max: 1000 },
    '1000-3000': { label: '₹1,000–₹3,000', min: 1000, max: 3000 },
    '3000-5000': { label: '₹3,000–₹5,000', min: 3000, max: 5000 },
    '5000-10000': { label: '₹5,000–₹10,000', min: 5000, max: 10000 },
    'above-10000': { label: 'Above ₹10,000', min: 10000, max: null },
    any: { label: 'Flexible Budget', min: 0, max: null },
  };
  const bRange = budgetRanges[budgetBucket] ?? budgetRanges.any;

  const isWithinBudget = (price: number) => {
    if (budgetBucket === 'any') return true;
    if (bRange.max === null) return price >= bRange.min;
    if (bRange.min === 0) return price <= bRange.max;
    return price >= bRange.min && price <= bRange.max;
  };

  // Strict category filtering when user clicks Recommend Earrings / Necklaces / Sets
  const matchesIntentCategory = (p: CatalogSummaryItem) => {
    const txt = `${p.categoryName} ${p.name}`.toLowerCase();
    if (actionIntent === 'earrings') return /earring|jhumka|stud|hoop|chandbali|bali|drop/.test(txt);
    if (actionIntent === 'necklaces') return /necklace|haar|choker|mangalsutra|chain|pendant/.test(txt);
    if (actionIntent === 'sets') return /set|bridal|necklace|haar|choker|mangalsutra|bangle|earring/.test(txt);
    return true;
  };

  const budgetExactPool = catalog.filter((p) => isWithinBudget(p.finalPrice));
  const intentBudgetPool = budgetExactPool.filter(matchesIntentCategory);

  const closestAlternativesUsed = budgetExactPool.length === 0;
  const effectivePool =
    intentBudgetPool.length > 0
      ? intentBudgetPool
      : budgetExactPool.length > 0
      ? budgetExactPool
      : [...catalog].sort((a, b) => a.finalPrice - b.finalPrice).slice(0, 12);

  const validAllIds = new Set(catalog.map((p) => p.id));
  const allowedPrimaryIds = new Set(effectivePool.map((p) => p.id));

  const formatRow = (p: CatalogSummaryItem) =>
    `ID:${p.id} | ${p.name} | ${p.group}/${p.categoryName} | ${p.purity} | Net:${p.netWeightGrams}g | Price:₹${p.finalPrice} | Stock:${p.stockQuantity} | Occasions:${p.occasionTags.join(',')} | ${p.description.slice(0, 110)}`;

  const intentLabel: Record<string, string> = {
    'analyze-face': 'Analyse face and recommend best matching everyday & festive pieces',
    'find-perfect': 'Find the perfect personalised jewellery across categories',
    earrings: 'Recommend earrings best suited to face shape, colour, occasion, and budget',
    necklaces: 'Recommend necklaces/haars/chokers/mangalsutras best suited to the customer',
    sets: 'Recommend cohesive jewellery sets (necklace + earrings + bangles/nath)',
    matching: baseProductId
      ? `Find matching pieces pairing with product ID:${baseProductId}`
      : 'Find intelligent matching jewellery combinations from the catalogue',
  };

  const promptParts = [
    formatRatesText(req.body?.rates),
    `Customer Profile: FaceShape=${faceShape}, Undertone=${undertone}, PreferredJewelleryColours=${colourPreferences.join(', ')}, Occasion=${occasion}, Budget=${bRange.label}, StylePreference=${stylePreference}.`,
    `Task: ${intentLabel[actionIntent] ?? intentLabel['find-perfect']}.`,
    userQuery ? `Extra Customer Note: "${userQuery}"` : '',
    faceImage
      ? 'A customer face photograph is attached. Review gentle visual cues (face proportions, neckline, lighting warmth) WITHOUT making rigid assumptions solely based on skin tone.'
      : '',
    closestAlternativesUsed
      ? `IMPORTANT BUDGET NOTICE: 0 in-stock catalogue items fall strictly inside ${bRange.label}. Clearly state this honestly in budgetNote and rank ONLY the closest lowest-priced available alternatives below.`
      : `Strict Budget Pool (${budgetExactPool.length} exact in-stock matches inside ${bRange.label}). ONLY pick primary recommendation IDs from the PRIMARY POOL below.`,
    `PRIMARY POOL (ONLY pick recommendations[].id from these exact IDs):\n${effectivePool.map(formatRow).join('\n')}`,
    `FULL IN-STOCK CATALOGUE (for matchingSets[].productIds and pairingIds):\n${catalog.map(formatRow).join('\n')}`,
  ]
    .filter(Boolean)
    .join('\n\n');

  const input: Array<
    { type: 'image'; mime_type: string; data: string } | { type: 'text'; text: string }
  > = faceImage
    ? [
        { type: 'image', mime_type: faceImage.mime_type, data: faceImage.data },
        { type: 'text', text: promptParts },
      ]
    : [{ type: 'text', text: promptParts }];

  try {
    const interaction = await ai.interactions.create({
      model: MODEL_NAME,
      input,
      store: false,
      system_instruction:
        'You are the master personalised jewellery stylist for KrushnaHeera Jewellery. NEVER invent product names, prices, images, or IDs. Treat face-shape and undertone tips as warm, flexible styling suggestions (never rigid rules). Explain WHY each recommended piece suits the customer across face shape, colour/metal compatibility, occasion, style, and budget. If 0 products fit the selected budget, state that honestly and explain the closest available alternatives. Return strict JSON matching the schema.',
      generation_config: { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            summary: { type: 'string', description: 'Warm 2-sentence personalised styling summary.' },
            colourExplanation: { type: 'string', description: 'Why the recommended jewellery colours complement preferences without rigid assumptions.' },
            faceShapeGuidance: { type: 'string', description: 'Friendly, non-rigid styling advice tailored to the customer face shape.' },
            budgetNote: { type: 'string', description: 'Clear honest note about budget fit or closest available alternatives.' },
            recommendations: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  id: { type: 'string' },
                  score: { type: 'integer', description: 'Relevance match score 40 to 99.' },
                  reason: { type: 'string', description: 'Concise reason covering face shape, colour, occasion, and style (max 24 words).' },
                  colourNote: { type: 'string', description: 'Short metal/colour note (max 14 words).' },
                  faceShapeNote: { type: 'string', description: 'Short face-shape pairing note (max 14 words).' },
                  pairingIds: { type: 'array', items: { type: 'string' }, description: 'Up to 2 matching product IDs from FULL CATALOGUE.' },
                },
                required: ['id', 'score', 'reason', 'colourNote', 'faceShapeNote', 'pairingIds'],
              },
            },
            matchingSets: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  title: { type: 'string', description: 'Short combo name e.g. Royal Bridal Pairing.' },
                  description: { type: 'string', description: 'Why these pieces harmonize together (max 20 words).' },
                  productIds: { type: 'array', items: { type: 'string' }, description: '2 to 4 exact IDs from FULL CATALOGUE.' },
                },
                required: ['title', 'description', 'productIds'],
              },
            },
          },
          required: ['summary', 'colourExplanation', 'faceShapeGuidance', 'budgetNote', 'recommendations', 'matchingSets'],
        },
      },
    });

    const parsed = safeJsonParse<{
      summary: string;
      colourExplanation: string;
      faceShapeGuidance: string;
      budgetNote: string;
      recommendations: {
        id: string;
        score: number;
        reason: string;
        colourNote: string;
        faceShapeNote: string;
        pairingIds: string[];
      }[];
      matchingSets: {
        title: string;
        description: string;
        productIds: string[];
      }[];
    }>(interaction.output_text, {
      summary: '',
      colourExplanation: '',
      faceShapeGuidance: '',
      budgetNote: '',
      recommendations: [],
      matchingSets: [],
    });

    const seenRecs = new Set<string>();
    const recommendations = (parsed.recommendations || [])
      .filter((r) => {
        if (!allowedPrimaryIds.has(r.id) || seenRecs.has(r.id)) return false;
        seenRecs.add(r.id);
        return true;
      })
      .slice(0, 6)
      .map((r) => ({
        id: r.id,
        score: Math.max(40, Math.min(99, Math.round(Number(r.score) || 82))),
        reason: String(r.reason ?? '').slice(0, 200),
        colourNote: String(r.colourNote ?? '').slice(0, 140),
        faceShapeNote: String(r.faceShapeNote ?? '').slice(0, 140),
        pairingIds: Array.isArray(r.pairingIds)
          ? r.pairingIds.filter((pid) => pid !== r.id && validAllIds.has(pid)).slice(0, 2)
          : [],
      }));

    // Ensure at least real items from effectivePool are shown if Gemini returned empty
    if (recommendations.length === 0) {
      effectivePool.slice(0, 4).forEach((p, idx) => {
        recommendations.push({
          id: p.id,
          score: Math.max(60, 88 - idx * 6),
          reason: `In-stock ${p.purity} ${p.categoryName} suited for ${occasion} and ${stylePreference}.`,
          colourNote: `${p.group.toUpperCase()} tone complements your selected preferences.`,
          faceShapeNote: `Balances gracefully with ${faceShape} face proportions.`,
          pairingIds: [],
        });
      });
    }

    const matchingSets = (parsed.matchingSets || [])
      .slice(0, 3)
      .map((s) => ({
        title: String(s.title ?? 'Curated Pairing').slice(0, 80),
        description: String(s.description ?? '').slice(0, 180),
        productIds: Array.isArray(s.productIds)
          ? Array.from(new Set(s.productIds.filter((pid) => validAllIds.has(pid)))).slice(0, 4)
          : [],
      }))
      .filter((s) => s.productIds.length >= 2);

    res.json({
      summary: String(parsed.summary ?? '').slice(0, 420),
      colourExplanation: String(parsed.colourExplanation ?? '').slice(0, 360),
      faceShapeGuidance: String(parsed.faceShapeGuidance ?? '').slice(0, 360),
      budgetNote:
        String(parsed.budgetNote ?? '').slice(0, 360) ||
        (closestAlternativesUsed
          ? `No in-stock items fall strictly inside ${bRange.label}. Showing the closest available real catalogue alternatives.`
          : `Showing ${budgetExactPool.length} in-stock options within ${bRange.label}.`),
      budgetExactMatchCount: budgetExactPool.length,
      closestAlternativesUsed,
      recommendations,
      matchingSets,
    });
  } catch (err) {
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

function sanitizeSiteContext(raw: unknown) {
  const s = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const categories = Array.isArray(s.categories)
    ? s.categories.slice(0, 40).map((c) => {
        const o = c as Record<string, unknown>;
        return {
          id: String(o.id ?? '').slice(0, 60),
          name: String(o.name ?? '').slice(0, 80),
          group: String(o.group ?? 'gold').slice(0, 20) as 'gold' | 'silver' | 'diamond' | 'artificial',
          slug: String(o.slug ?? '').slice(0, 80),
          description: String(o.description ?? '').slice(0, 220),
        };
      })
    : undefined;

  const offers = Array.isArray(s.offers)
    ? s.offers.slice(0, 20).map((f) => {
        const o = f as Record<string, unknown>;
        return {
          id: String(o.id ?? '').slice(0, 60),
          title: String(o.title ?? '').slice(0, 120),
          subtitle: String(o.subtitle ?? '').slice(0, 260),
          terms: String(o.terms ?? '').slice(0, 220),
          targetGroup: String(o.targetGroup ?? 'all').slice(0, 20) as
            | 'gold'
            | 'silver'
            | 'diamond'
            | 'artificial'
            | 'all',
        };
      })
    : undefined;

  const reviews = Array.isArray(s.reviews)
    ? s.reviews.slice(0, 20).map((r) => {
        const o = r as Record<string, unknown>;
        return {
          id: String(o.id ?? '').slice(0, 60),
          customerName: String(o.customerName ?? 'Customer').slice(0, 80),
          purchaseLabel: String(o.purchaseLabel ?? '').slice(0, 100),
          rating: Math.max(1, Math.min(5, Math.round(Number(o.rating) || 5))),
          comment: String(o.comment ?? '').slice(0, 320),
          dateLabel: String(o.dateLabel ?? '').slice(0, 40),
        };
      })
    : undefined;

  const settingsRaw =
    s.settings && typeof s.settings === 'object'
      ? (s.settings as Record<string, unknown>)
      : null;
  const settings = settingsRaw
    ? {
        businessName: String(settingsRaw.businessName ?? '').slice(0, 100) || undefined,
        ownerName: String(settingsRaw.ownerName ?? '').slice(0, 120) || undefined,
        primaryPhone: String(settingsRaw.primaryPhone ?? '').slice(0, 30) || undefined,
        secondaryPhone: String(settingsRaw.secondaryPhone ?? '').slice(0, 30) || undefined,
        defaultGstPercent:
          settingsRaw.defaultGstPercent !== undefined
            ? Number(settingsRaw.defaultGstPercent) || 3
            : undefined,
        codEnabled:
          typeof settingsRaw.codEnabled === 'boolean' ? settingsRaw.codEnabled : undefined,
        storeNotice: String(settingsRaw.storeNotice ?? '').slice(0, 240) || undefined,
      }
    : undefined;

  return { categories, offers, reviews, settings };
}

// 4. Instant Full-Website RAG Search (zero LLM wait)
app.post('/api/ai/rag-search', (req: Request, res: Response) => {
  const startedAt = Date.now();
  const query = String(req.body?.query ?? '').trim().slice(0, 500);
  if (!query) {
    res.status(400).json({ error: 'Please enter a search question.' });
    return;
  }

  const allCatalog = sanitizeCatalog(req.body?.products, true);
  const siteCtx = sanitizeSiteContext(req.body?.siteContext);
  const index = buildWebsiteKnowledgeIndex({
    rates: req.body?.rates ?? null,
    products: allCatalog,
    categories: siteCtx.categories,
    offers: siteCtx.offers,
    reviews: siteCtx.reviews,
    settings: siteCtx.settings,
  });

  const rag = retrieveWebsiteContext(query, index, {
    maxChunks: 6,
    maxProducts: 6,
  });

  res.json({
    reply: rag.instantSummary,
    suggestedProductIds: rag.productChunks
      .filter((c) => c.productId && c.inStock)
      .map((c) => c.productId as string)
      .slice(0, 4),
    compareProductIds: rag.compareProductIds,
    showContactCard: rag.showContactCard,
    sources: rag.sources,
    ragChunksCount: rag.chunks.length,
    totalIndexed: rag.totalIndexed,
    budgetDetected: rag.budgetConstraint?.label ?? '',
    responseTimeMs: Math.max(1, Date.now() - startedAt),
    chunks: rag.chunks.map((c) => ({
      id: c.id,
      source: c.source,
      sourceLabel: c.sourceLabel,
      title: c.title,
      text: c.text,
      productId: c.productId,
    })),
  });
});

// 5. Personal Jewellery Concierge Agent (Fast RAG over entire website + minimal-latency Gemini Helium)
app.post('/api/ai/agent', async (req: Request, res: Response) => {
  const startedAt = Date.now();
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({ error: 'Gemini API key is not configured yet in Settings > Secrets.' });
    return;
  }

  const userMessage = String(req.body?.userMessage ?? '').trim().slice(0, 800);
  const image = parseDataUrl(req.body?.imageDataUrl);
  if (!userMessage && !image) {
    res.status(400).json({ error: 'Please type a message or upload a photo.' });
    return;
  }

  const allCatalog = sanitizeCatalog(req.body?.products, true);
  const inStockCatalog = allCatalog.filter((p) => p.stockQuantity > 0);
  const validInStockIds = new Set(inStockCatalog.map((p) => p.id));
  const siteCtx = sanitizeSiteContext(req.body?.siteContext);

  const cpRaw = req.body?.customerProfile as Record<string, unknown> | undefined;
  const customerProfileLine = cpRaw
    ? `Customer Style Profile: FaceShape=${String(cpRaw.faceShape ?? 'Unknown').slice(0, 30)}, Undertone=${String(cpRaw.undertone ?? 'Unknown').slice(0, 30)}, PreferredColours=${Array.isArray(cpRaw.colourPreferences) ? cpRaw.colourPreferences.slice(0, 7).map(String).join(', ') : 'Any'}, Occasion=${String(cpRaw.occasion ?? 'Any').slice(0, 40)}, Budget=${String(cpRaw.budgetBucket ?? 'any').slice(0, 30)}, Style=${String(cpRaw.stylePreference ?? 'Any').slice(0, 50)}.`
    : '';

  const historyRaw = Array.isArray(req.body?.history) ? req.body.history.slice(-6) : [];
  const historyTranscript = historyRaw
    .map((m: unknown) => {
      const entry = m as { role?: string; text?: string };
      const role = entry.role === 'agent' ? 'Stylist' : 'Customer';
      return `${role}: ${String(entry.text ?? '').slice(0, 320)}`;
    })
    .join('\n');

  // Build live full-website RAG index & retrieve only the top compact chunks for fast response
  const ragIndex = buildWebsiteKnowledgeIndex({
    rates: req.body?.rates ?? null,
    products: allCatalog,
    categories: siteCtx.categories,
    offers: siteCtx.offers,
    reviews: siteCtx.reviews,
    settings: siteCtx.settings,
  });
  const ragResult = retrieveWebsiteContext(
    userMessage || 'best jewellery matching outfit photo',
    ragIndex,
    {
      maxChunks: 7,
      maxProducts: 8,
      historyText: historyTranscript,
    }
  );

  // Compact RAG context block (keeps prompt small for fast response)
  const ragKnowledgeText = ragResult.chunks
    .map((c) => {
      const idTag = c.productId ? ` [ID:${c.productId}${c.inStock === false ? ' | OUT_OF_STOCK' : ''}]` : '';
      return `(${c.sourceLabel}) ${c.title}${idTag}: ${c.text}`;
    })
    .join('\n');

  const compactIdsList = inStockCatalog
    .slice(0, 32)
    .map((p) => `${p.id}:${p.name}(₹${p.finalPrice},${p.categoryName})`)
    .join(' | ');

  const contextBlock = [
    'Store Rules: KrushnaHeera Jewellery. Owners: Satish Pawar & Sampat Dhanawade. Phones: 9960208681, 7038529092. NEVER invent emails, street addresses, products, or prices.',
    formatRatesText(req.body?.rates),
    ragResult.budgetConstraint ? `Detected Budget Filter: ${ragResult.budgetConstraint.label}` : '',
    customerProfileLine,
    `TOP RETRIEVED WEBSITE KNOWLEDGE (${ragResult.chunks.length} of ${ragResult.totalIndexed} website sections):\n${ragKnowledgeText}`,
    compactIdsList ? `In-Stock Quick Index (for exact IDs only): ${compactIdsList}` : '',
    historyTranscript ? `Recent Chat:\n${historyTranscript}` : '',
    `Customer Question: ${userMessage || 'Suggest jewellery matching the attached outfit photo.'}`,
  ]
    .filter(Boolean)
    .join('\n\n');

  const input: Array<
    { type: 'image'; mime_type: string; data: string } | { type: 'text'; text: string }
  > = image
    ? [
        { type: 'image', mime_type: image.mime_type, data: image.data },
        { type: 'text', text: contextBlock },
      ]
    : [{ type: 'text', text: contextBlock }];

  try {
    const interaction = await ai.interactions.create({
      model: MODEL_NAME,
      input,
      store: false,
      system_instruction:
        'You are Meera, the fast, accurate Personal Jewellery Concierge for KrushnaHeera Jewellery. Answer EVERY question using ONLY the retrieved website RAG context (daily rates, products, stock, price breakdowns, categories, offers, reviews, FAQs, care guide, delivery/return policies, account/order/PDF invoice guides, and store contact info). Keep replies crisp, friendly, and clear (2-4 sentences). NEVER invent prices, addresses, emails, policies, or out-of-stock IDs. If an item is not listed on the website, honestly say so and offer direct phone/WhatsApp contact. Only put valid IN-STOCK product IDs into suggestedProductIds, compareProductIds, and tryOnProductId. Set showContactCard=true whenever the customer asks about contact, owner, phone, WhatsApp, store pickup, address, email, returns/exchanges, or custom/bulk orders.',
      generation_config: { thinking_level: 'minimal' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            reply: { type: 'string', description: 'Crisp, grounded concierge answer (2-4 short sentences).' },
            suggestedProductIds: {
              type: 'array',
              items: { type: 'string' },
              description: 'Up to 4 exact IN-STOCK product IDs relevant to the question.',
            },
            compareProductIds: {
              type: 'array',
              items: { type: 'string' },
              description: '2-3 exact IN-STOCK product IDs if user asks to compare items, else empty array.',
            },
            tryOnProductId: {
              type: 'string',
              description: 'Exact IN-STOCK product ID if user asks to try on a specific item, else empty string.',
            },
            showContactCard: {
              type: 'boolean',
              description: 'True if user asks for contact, owner, WhatsApp, returns, bulk/custom order, address, or email.',
            },
            quickPrompts: {
              type: 'array',
              items: { type: 'string' },
              description: '2-3 short follow-up suggestions.',
            },
          },
          required: ['reply', 'suggestedProductIds', 'compareProductIds', 'tryOnProductId', 'showContactCard', 'quickPrompts'],
        },
      },
    });

    const parsed = safeJsonParse<{
      reply: string;
      suggestedProductIds: string[];
      compareProductIds: string[];
      tryOnProductId: string;
      showContactCard: boolean;
      quickPrompts: string[];
    }>(interaction.output_text, {
      reply: ragResult.instantSummary,
      suggestedProductIds: [],
      compareProductIds: [],
      tryOnProductId: '',
      showContactCard: ragResult.showContactCard,
      quickPrompts: [],
    });

    const suggestedIds = Array.isArray(parsed.suggestedProductIds)
      ? Array.from(new Set(parsed.suggestedProductIds.filter((id) => validInStockIds.has(id)))).slice(0, 4)
      : [];

    const compareIdsRaw = Array.isArray(parsed.compareProductIds)
      ? parsed.compareProductIds.filter((id) => validInStockIds.has(id))
      : [];
    const compareProductIds =
      compareIdsRaw.length >= 2
        ? Array.from(new Set(compareIdsRaw)).slice(0, 3)
        : ragResult.compareProductIds.filter((id) => validInStockIds.has(id)).slice(0, 3);

    res.json({
      reply: String(parsed.reply ?? '').slice(0, 1000),
      suggestedProductIds: suggestedIds,
      compareProductIds,
      tryOnProductId:
        typeof parsed.tryOnProductId === 'string' && validInStockIds.has(parsed.tryOnProductId)
          ? parsed.tryOnProductId
          : '',
      showContactCard: Boolean(parsed.showContactCard) || ragResult.showContactCard,
      quickPrompts: Array.isArray(parsed.quickPrompts)
        ? parsed.quickPrompts.slice(0, 3).map((q) => String(q).slice(0, 60))
        : [],
      sources: ragResult.sources,
      ragChunksCount: ragResult.chunks.length,
      totalIndexed: ragResult.totalIndexed,
      budgetDetected: ragResult.budgetConstraint?.label ?? '',
      responseTimeMs: Math.max(1, Date.now() - startedAt),
      modelUsed: 'Gemini Helium (Fast RAG)',
    });
  } catch (err) {
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

async function startServer() {
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req: Request, res: Response) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'API route not found' });
        return;
      }
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(500).send('Build output missing. Run npm run build first.');
      }
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`KrushnaHeera Jewellery server running at http://localhost:${PORT}`);
  });
  server.on('error', (err) => {
    console.error(`Server failed to listen on port ${PORT}:`, err);
    process.exit(1);
  });
}

void startServer();
