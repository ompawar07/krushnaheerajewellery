import type {
  BusinessSettings,
  CustomerReview,
  DailyMarketRate,
  JewelleryCategory,
  JewelleryProduct,
  SpecialOffer,
} from '../types/jewellery';
import { calculateProductPrice } from '../utils/pricing';
import type { RagSourceRef } from '../utils/websiteRag';

export interface CatalogPayloadItem {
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
  makingChargeType?: string;
  makingChargeValue?: number;
  stoneCharges?: number;
  otherCharges?: number;
  gstRatePercent?: number;
  stockQuantity: number;
  sizes?: string[];
  occasionTags: string[];
  finalPrice: number;
  description: string;
  craftsmanshipNote?: string;
}

export interface SiteKnowledgeContext {
  categories?: JewelleryCategory[];
  offers?: SpecialOffer[];
  reviews?: CustomerReview[];
  settings?: Partial<BusinessSettings> | null;
}

export function buildInStockCatalogPayload(
  products: JewelleryProduct[],
  rates: DailyMarketRate
): CatalogPayloadItem[] {
  return products
    .filter((p) => p.published && p.stockQuantity > 0)
    .map((p) => ({
      id: p.id,
      sku: p.sku,
      name: p.name,
      group: p.group,
      categoryName: p.categoryName,
      metalType: p.metalType,
      purity: p.purity,
      grossWeightGrams: p.grossWeightGrams,
      netWeightGrams: p.netWeightGrams,
      stoneWeightGrams: p.stoneWeightGrams,
      makingChargeType: p.makingChargeType,
      makingChargeValue: p.makingChargeValue,
      stoneCharges: p.stoneCharges,
      otherCharges: p.otherCharges,
      gstRatePercent: p.gstRatePercent,
      stockQuantity: p.stockQuantity,
      sizes: p.sizes,
      occasionTags: p.occasionTags,
      finalPrice: calculateProductPrice(p, rates).finalPrice,
      description: p.description,
      craftsmanshipNote: p.craftsmanshipNote,
    }));
}

export function buildAllPublishedCatalogPayload(
  products: JewelleryProduct[],
  rates: DailyMarketRate
): CatalogPayloadItem[] {
  return products
    .filter((p) => p.published)
    .map((p) => ({
      id: p.id,
      sku: p.sku,
      name: p.name,
      group: p.group,
      categoryName: p.categoryName,
      metalType: p.metalType,
      purity: p.purity,
      grossWeightGrams: p.grossWeightGrams,
      netWeightGrams: p.netWeightGrams,
      stoneWeightGrams: p.stoneWeightGrams,
      makingChargeType: p.makingChargeType,
      makingChargeValue: p.makingChargeValue,
      stoneCharges: p.stoneCharges,
      otherCharges: p.otherCharges,
      gstRatePercent: p.gstRatePercent,
      stockQuantity: p.stockQuantity,
      sizes: p.sizes,
      occasionTags: p.occasionTags,
      finalPrice: calculateProductPrice(p, rates).finalPrice,
      description: p.description,
      craftsmanshipNote: p.craftsmanshipNote,
    }));
}

export interface AIRecommendResponse {
  summary: string;
  stylingTip: string;
  recommendations: { id: string; reason: string; matchScore: number }[];
}

export async function requestAIRecommendations(input: {
  products: JewelleryProduct[];
  rates: DailyMarketRate;
  preferences: { group: string; occasion: string; outfit: string; maxBudget: number };
  query: string;
  outfitImageDataUrl?: string | null;
}): Promise<AIRecommendResponse> {
  const res = await fetch('/api/ai/recommend', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      products: buildInStockCatalogPayload(input.products, input.rates),
      rates: input.rates,
      preferences: input.preferences,
      query: input.query,
      outfitImageDataUrl: input.outfitImageDataUrl || undefined,
    }),
  });
  const data = (await res.json()) as AIRecommendResponse & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'Could not load AI recommendations.');
  }
  return data;
}

export interface RecommendedPick {
  id: string;
  reason: string;
}

export interface AITryOnFeedback {
  fitNote: string;
  harmonyNote: string;
  stylingTips: string[];
  recommendedFromTried: RecommendedPick[];
  recommendedFromUntried: RecommendedPick[];
  matchingProductIds: string[];
}

export async function requestTryOnAnalysis(input: {
  imageDataUrl?: string | null;
  product: JewelleryProduct;
  allProducts: JewelleryProduct[];
  rates: DailyMarketRate;
  triedProductIds?: string[];
  wornProductIds?: string[];
  requiredNeed?: string;
}): Promise<AITryOnFeedback> {
  const activePrice = calculateProductPrice(input.product, input.rates).finalPrice;
  const allPayload = buildInStockCatalogPayload(input.allProducts, input.rates);
  const otherProducts = allPayload.filter((p) => p.id !== input.product.id);

  const res = await fetch('/api/ai/tryon-analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      imageDataUrl: input.imageDataUrl || undefined,
      product: {
        id: input.product.id,
        name: input.product.name,
        categoryName: input.product.categoryName,
        purity: input.product.purity,
        finalPrice: activePrice,
      },
      rates: input.rates,
      allProducts: allPayload,
      otherProducts,
      triedProductIds: input.triedProductIds ?? [input.product.id],
      wornProductIds: input.wornProductIds ?? [input.product.id],
      requiredNeed: input.requiredNeed ?? '',
    }),
  });
  const data = (await res.json()) as AITryOnFeedback & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'Could not analyze try-on look.');
  }
  return {
    fitNote: data.fitNote || '',
    harmonyNote: data.harmonyNote || '',
    stylingTips: Array.isArray(data.stylingTips) ? data.stylingTips : [],
    recommendedFromTried: Array.isArray(data.recommendedFromTried) ? data.recommendedFromTried : [],
    recommendedFromUntried: Array.isArray(data.recommendedFromUntried) ? data.recommendedFromUntried : [],
    matchingProductIds: Array.isArray(data.matchingProductIds) ? data.matchingProductIds : [],
  };
}

export interface AIStylistRecommendationItem {
  id: string;
  score: number;
  reason: string;
  colourNote: string;
  faceShapeNote: string;
  pairingIds: string[];
}

export interface AIStylistMatchingSet {
  title: string;
  description: string;
  productIds: string[];
}

export interface AIStylistRecommendResponse {
  summary: string;
  colourExplanation: string;
  faceShapeGuidance: string;
  budgetNote: string;
  budgetExactMatchCount: number;
  closestAlternativesUsed: boolean;
  recommendations: AIStylistRecommendationItem[];
  matchingSets: AIStylistMatchingSet[];
}

export async function requestStylistRecommendations(input: {
  products: JewelleryProduct[];
  rates: DailyMarketRate;
  profile: {
    faceShape: string;
    undertone: string;
    colourPreferences: string[];
    occasion: string;
    budgetBucket: string;
    stylePreference: string;
  };
  actionIntent: 'analyze-face' | 'find-perfect' | 'earrings' | 'necklaces' | 'sets' | 'matching';
  baseProductId?: string | null;
  query?: string;
  faceImageDataUrl?: string | null;
}): Promise<AIStylistRecommendResponse> {
  const res = await fetch('/api/ai/stylist-recommend', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      products: buildInStockCatalogPayload(input.products, input.rates),
      rates: input.rates,
      profile: input.profile,
      actionIntent: input.actionIntent,
      baseProductId: input.baseProductId || undefined,
      query: input.query || undefined,
      faceImageDataUrl: input.faceImageDataUrl || undefined,
    }),
  });
  const data = (await res.json()) as AIStylistRecommendResponse & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'Could not generate personalised recommendations.');
  }
  return {
    summary: data.summary || '',
    colourExplanation: data.colourExplanation || '',
    faceShapeGuidance: data.faceShapeGuidance || '',
    budgetNote: data.budgetNote || '',
    budgetExactMatchCount: Number(data.budgetExactMatchCount) || 0,
    closestAlternativesUsed: Boolean(data.closestAlternativesUsed),
    recommendations: Array.isArray(data.recommendations) ? data.recommendations : [],
    matchingSets: Array.isArray(data.matchingSets) ? data.matchingSets : [],
  };
}

export interface AgentChatMessage {
  role: 'user' | 'agent';
  text: string;
}

export interface AIAgentResponse {
  reply: string;
  suggestedProductIds: string[];
  compareProductIds: string[];
  tryOnProductId: string;
  showContactCard: boolean;
  quickPrompts: string[];
  sources: RagSourceRef[];
  ragChunksCount: number;
  totalIndexed: number;
  budgetDetected: string;
  responseTimeMs: number;
  modelUsed: string;
}

export async function requestPersonalAgent(input: {
  userMessage: string;
  history: AgentChatMessage[];
  imageDataUrl?: string | null;
  products: JewelleryProduct[];
  rates: DailyMarketRate;
  siteContext?: SiteKnowledgeContext;
  customerProfile?: {
    faceShape: string;
    undertone: string;
    colourPreferences: string[];
    occasion: string;
    budgetBucket: string;
    stylePreference: string;
  } | null;
}): Promise<AIAgentResponse> {
  const res = await fetch('/api/ai/agent', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      userMessage: input.userMessage,
      history: input.history,
      imageDataUrl: input.imageDataUrl || undefined,
      products: buildAllPublishedCatalogPayload(input.products, input.rates),
      rates: input.rates,
      siteContext: input.siteContext || undefined,
      customerProfile: input.customerProfile || undefined,
    }),
  });
  const data = (await res.json()) as Partial<AIAgentResponse> & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'Personal stylist is unavailable right now.');
  }
  return {
    reply: data.reply || '',
    suggestedProductIds: Array.isArray(data.suggestedProductIds) ? data.suggestedProductIds : [],
    compareProductIds: Array.isArray(data.compareProductIds) ? data.compareProductIds : [],
    tryOnProductId: data.tryOnProductId || '',
    showContactCard: Boolean(data.showContactCard),
    quickPrompts: Array.isArray(data.quickPrompts) ? data.quickPrompts : [],
    sources: Array.isArray(data.sources) ? data.sources : [],
    ragChunksCount: Number(data.ragChunksCount) || 0,
    totalIndexed: Number(data.totalIndexed) || 0,
    budgetDetected: data.budgetDetected || '',
    responseTimeMs: Number(data.responseTimeMs) || 0,
    modelUsed: data.modelUsed || 'Gemini Helium (Fast RAG)',
  };
}
