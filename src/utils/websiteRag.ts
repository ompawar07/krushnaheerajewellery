import {
  BUSINESS_INFO,
  CARE_GUIDE,
  FAQS,
  POLICY_ITEMS,
} from '../data/seedData.ts';
import type {
  BusinessSettings,
  CustomerReview,
  DailyMarketRate,
  JewelleryCategory,
  JewelleryProduct,
  SpecialOffer,
} from '../types/jewellery.ts';

export type RagSourceType =
  | 'rates'
  | 'catalogue'
  | 'categories'
  | 'offers'
  | 'reviews'
  | 'faq'
  | 'care'
  | 'policy'
  | 'store'
  | 'guide';

export interface RagSourceRef {
  source: RagSourceType;
  label: string;
  title: string;
}

export interface RagChunk {
  id: string;
  source: RagSourceType;
  sourceLabel: string;
  title: string;
  text: string;
  keywords: string[];
  productId?: string;
  price?: number;
  inStock?: boolean;
  categoryName?: string;
  group?: string;
}

export interface RagCatalogEntry {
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

export interface RagSitePayload {
  rates?: Partial<DailyMarketRate> | null;
  products?: RagCatalogEntry[];
  categories?: JewelleryCategory[];
  offers?: SpecialOffer[];
  reviews?: CustomerReview[];
  settings?: Partial<BusinessSettings> | null;
  faqs?: { q: string; a: string }[];
  careGuide?: { title: string; body: string }[];
  policies?: { title: string; body: string }[];
}

export interface BudgetConstraint {
  min: number;
  max: number | null;
  label: string;
}

export interface RagSearchResult {
  chunks: RagChunk[];
  productChunks: RagChunk[];
  sources: RagSourceRef[];
  budgetConstraint: BudgetConstraint | null;
  totalIndexed: number;
  instantSummary: string;
  showContactCard: boolean;
  compareProductIds: string[];
}

const SOURCE_LABELS: Record<RagSourceType, string> = {
  rates: 'Daily Rates',
  catalogue: 'Live Catalogue',
  categories: 'Categories',
  offers: 'Offers',
  reviews: 'Reviews',
  faq: 'FAQ',
  care: 'Care Guide',
  policy: 'Policy',
  store: 'Store Info',
  guide: 'How-To Guide',
};

const STOP_WORDS = new Set([
  'a', 'an', 'the', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
  'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would', 'shall',
  'should', 'can', 'could', 'may', 'might', 'must', 'i', 'me', 'my',
  'we', 'our', 'you', 'your', 'it', 'its', 'this', 'that', 'these',
  'those', 'in', 'on', 'at', 'to', 'for', 'of', 'with', 'from', 'by',
  'about', 'as', 'into', 'like', 'through', 'after', 'over', 'between',
  'out', 'against', 'during', 'without', 'before', 'and', 'or', 'but',
  'if', 'then', 'so', 'what', 'which', 'who', 'when', 'where', 'why',
  'how', 'tell', 'show', 'give', 'please', 'find', 'want', 'need', 'any',
  'some', 'all', 'very', 'much', 'many', 'also', 'just', 'here', 'there',
]);

const SYNONYMS: Record<string, string[]> = {
  earring: ['jhumka', 'chandbali', 'stud', 'hoop', 'bali', 'drop', 'ear'],
  jhumka: ['earring', 'drop', 'traditional'],
  necklace: ['haar', 'choker', 'chain', 'pendant', 'mangalsutra', 'neck'],
  haar: ['necklace', 'temple', 'bridal'],
  choker: ['necklace', 'bridal', 'kundan'],
  anklet: ['payal', 'ghungroo', 'silver'],
  payal: ['anklet', 'silver', 'ghungroo'],
  nose: ['nath', 'pin', 'nosering'],
  nath: ['nose', 'bridal', 'traditional'],
  bangle: ['kada', 'kadas', 'bracelet', 'wrist'],
  kada: ['bangle', 'gold'],
  ring: ['band', 'solitaire', 'engagement'],
  rate: ['price', 'cost', 'gold', 'silver', 'gram', 'today', 'market'],
  price: ['rate', 'cost', 'billing', 'gst', 'making', 'breakdown', 'charge'],
  cost: ['price', 'rate', 'budget'],
  bill: ['invoice', 'pdf', 'receipt', 'download', 'print', 'order'],
  invoice: ['pdf', 'bill', 'receipt', 'download', 'print', 'order'],
  pdf: ['invoice', 'download', 'receipt', 'bill'],
  download: ['pdf', 'invoice', 'save'],
  care: ['clean', 'polish', 'store', 'tarnish', 'maintain', 'wash', 'perfume'],
  clean: ['care', 'polish', 'maintain'],
  return: ['exchange', 'refund', 'replace', 'policy'],
  exchange: ['return', 'refund', 'replace', 'policy'],
  delivery: ['shipping', 'cod', 'pickup', 'collect', 'dispatch', 'order', 'policy'],
  cod: ['cash', 'delivery', 'payment', 'order', 'pay'],
  payment: ['pay', 'cod', 'upi', 'card', 'store', 'checkout', 'order'],
  contact: ['phone', 'call', 'whatsapp', 'owner', 'number', 'reach', 'support', 'visit', 'store'],
  phone: ['contact', 'call', 'whatsapp', 'number'],
  whatsapp: ['contact', 'call', 'phone', 'enquiry', 'chat'],
  owner: ['satish', 'sampat', 'pawar', 'dhanawade', 'contact'],
  address: ['location', 'store', 'contact', 'phone', 'email'],
  email: ['contact', 'phone', 'whatsapp', 'address'],
  login: ['register', 'signup', 'account', 'signin', 'google', 'password'],
  register: ['login', 'signup', 'account', 'customer'],
  order: ['buy', 'purchase', 'checkout', 'place', 'confirm', 'cart', 'bag', 'track'],
  buy: ['order', 'purchase', 'cart', 'bag', 'checkout'],
  tryon: ['try', 'camera', 'virtual', 'ar', 'face', 'photo'],
  try: ['tryon', 'virtual', 'camera', 'ar'],
  offer: ['deal', 'discount', 'commitment', 'promise', 'saving'],
  review: ['rating', 'testimonial', 'feedback', 'trust', 'customer'],
  wedding: ['bridal', 'marriage', 'shaadi', 'traditional'],
  bridal: ['wedding', 'marriage', 'haar', 'choker', 'kundan'],
  pooja: ['puja', 'diya', 'thali', 'kalash', 'silver'],
  compare: ['vs', 'versus', 'difference', 'better'],
  weight: ['gram', 'gross', 'net', 'stone', 'deduct'],
  making: ['charge', 'price', 'percent', 'fixed'],
  gst: ['tax', 'billing', 'price', 'invoice'],
};

function formatINRSimple(value: number): string {
  const safe = Number.isFinite(value) ? Math.round(value) : 0;
  return `₹${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(safe)}`;
}

function normalizeToken(word: string): string {
  let w = word.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (w.length > 4 && w.endsWith('ies')) w = `${w.slice(0, -3)}y`;
  else if (w.length > 4 && w.endsWith('es') && /(ch|sh|x|s|z)es$/.test(w)) w = w.slice(0, -2);
  else if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) w = w.slice(0, -1);
  return w;
}

export function tokenizeText(text: string): string[] {
  const raw = text
    .toLowerCase()
    .replace(/try[\s-]+on/g, 'tryon')
    .replace(/sign[\s-]+in/g, 'signin')
    .replace(/sign[\s-]+up/g, 'signup')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  const tokens: string[] = [];
  for (const part of raw) {
    const norm = normalizeToken(part);
    if (!norm || norm.length < 2 || STOP_WORDS.has(norm)) continue;
    tokens.push(norm);
  }
  return tokens;
}

function expandQueryTokens(tokens: string[]): Set<string> {
  const out = new Set<string>(tokens);
  for (const tok of tokens) {
    const syns = SYNONYMS[tok];
    if (syns) {
      for (const s of syns) out.add(normalizeToken(s));
    }
  }
  return out;
}

function parseIndianNumber(numRaw: string, unitRaw?: string): number {
  const cleaned = numRaw.replace(/,/g, '').trim();
  const base = Number(cleaned);
  if (!Number.isFinite(base) || base <= 0) return 0;
  const unit = (unitRaw || '').toLowerCase();
  if (unit === 'k' || unit === 'thousand') return Math.round(base * 1000);
  if (unit === 'l' || unit === 'lac' || unit === 'lakh' || unit === 'lakhs') {
    return Math.round(base * 100000);
  }
  return Math.round(base);
}

export function parseBudgetFromQuery(query: string): BudgetConstraint | null {
  const lower = query.toLowerCase();

  // "between 10,000 and 50,000" / "10k to 50k"
  const rangeMatch = lower.match(
    /(?:between\s+)?₹?\s*(\d[\d,]*(?:\.\d+)?)\s*(k|thousand|l|lac|lakh|lakhs)?\s*(?:and|to|-|–)\s*₹?\s*(\d[\d,]*(?:\.\d+)?)\s*(k|thousand|l|lac|lakh|lakhs)?/
  );
  if (rangeMatch) {
    const min = parseIndianNumber(rangeMatch[1], rangeMatch[2]);
    const max = parseIndianNumber(rangeMatch[3], rangeMatch[4]);
    if (min > 0 && max > min && max <= 50_000_000) {
      return { min, max, label: `${formatINRSimple(min)}–${formatINRSimple(max)}` };
    }
  }

  // "under / below / within / max / less than / upto / budget"
  const maxMatch = lower.match(
    /(?:under|below|within|max|maximum|less\s+than|up\s*to|upto|budget(?:\s+of)?)\s*₹?\s*(\d[\d,]*(?:\.\d+)?)\s*(k|thousand|l|lac|lakh|lakhs)?/
  );
  if (maxMatch) {
    const max = parseIndianNumber(maxMatch[1], maxMatch[2]);
    if (max >= 100 && max <= 50_000_000) {
      return { min: 0, max, label: `Under ${formatINRSimple(max)}` };
    }
  }

  // "above / over / more than / min"
  const minMatch = lower.match(
    /(?:above|over|more\s+than|min|minimum|starting\s+from)\s*₹?\s*(\d[\d,]*(?:\.\d+)?)\s*(k|thousand|l|lac|lakh|lakhs)?/
  );
  if (minMatch) {
    const min = parseIndianNumber(minMatch[1], minMatch[2]);
    if (min >= 100 && min <= 50_000_000) {
      return { min, max: null, label: `Above ${formatINRSimple(min)}` };
    }
  }

  return null;
}

export function buildWebsiteKnowledgeIndex(site: RagSitePayload): RagChunk[] {
  const chunks: RagChunk[] = [];
  const pushChunk = (
    id: string,
    source: RagSourceType,
    title: string,
    text: string,
    extra?: Partial<RagChunk>
  ) => {
    const keywords = Array.from(new Set(tokenizeText(`${title} ${text}`)));
    chunks.push({
      id,
      source,
      sourceLabel: SOURCE_LABELS[source],
      title,
      text,
      keywords,
      ...extra,
    });
  };

  // 1. Store info & settings
  const bizName = site.settings?.businessName || BUSINESS_INFO.name;
  const owner = site.settings?.ownerName || BUSINESS_INFO.owner;
  const phone1 = site.settings?.primaryPhone || BUSINESS_INFO.primaryPhone;
  const phone2 = site.settings?.secondaryPhone || BUSINESS_INFO.secondaryPhone;
  const codEnabled = site.settings?.codEnabled ?? true;
  const gstDefault = site.settings?.defaultGstPercent ?? 3;
  const notice = site.settings?.storeNotice?.trim();

  pushChunk(
    'store-info',
    'store',
    `${bizName} — Contact & Ownership`,
    [
      `${bizName} is owned and personally managed by ${owner}.`,
      `Phone and WhatsApp numbers: ${phone1} (primary) and ${phone2} (alternate).`,
      `Default GST is ${gstDefault}%.`,
      codEnabled
        ? 'Cash on Delivery (COD) enquiry confirmation and Pay at Store collection are available.'
        : 'Pay at Store collection is currently active.',
      notice ? `Store Notice: ${notice}` : '',
      'Note: No public email address or street address is published on the website; customers should call or WhatsApp the owners directly.',
    ]
      .filter(Boolean)
      .join(' ')
  );

  // 2. Daily Market Rates
  const r = site.rates;
  if (r) {
    const g24 = Number(r.gold24kPerGram) || 0;
    const g22 = Number(r.gold22kPerGram) || 0;
    const g18 = Number(r.gold18kPerGram) || 0;
    const sil = Number(r.silverPerGram) || 0;
    const date = String(r.effectiveDate || 'Today');
    const time = String(r.effectiveTime || '');
    pushChunk(
      'daily-rates',
      'rates',
      `Active Daily Market Rates (${date})`,
      [
        `Active Market Rates updated on ${date}${time ? ` at ${time}` : ''}:`,
        `24K Gold: ${formatINRSimple(g24)}/g,`,
        `22K Gold: ${formatINRSimple(g22)}/g,`,
        `18K Gold: ${formatINRSimple(g18)}/g,`,
        `Silver: ${formatINRSimple(sil)}/g.`,
        r.updatedBy ? `Updated manually by ${r.updatedBy}.` : '',
        r.notes ? `Note: ${r.notes}` : '',
        'All live catalogue prices recalculate automatically whenever the owner updates these rates.',
      ]
        .filter(Boolean)
        .join(' ')
    );
  }

  // 3. Categories & Collections
  const categories = site.categories ?? [];
  if (categories.length > 0) {
    const byGroup = new Map<string, string[]>();
    for (const c of categories) {
      const list = byGroup.get(c.group) ?? [];
      list.push(`${c.name} (${c.description})`);
      byGroup.set(c.group, list);
    }
    for (const [grp, entries] of byGroup.entries()) {
      pushChunk(
        `cat-group-${grp}`,
        'categories',
        `${grp.toUpperCase()} Jewellery Categories`,
        `Available ${grp} sub-categories at ${bizName}: ${entries.join('; ')}.`,
        { group: grp }
      );
    }
  }

  // 4. All Catalogue Products (complete live breakdown)
  const products = site.products ?? [];
  for (const p of products) {
    const makingLabel =
      p.makingChargeType === 'PERCENT' && p.makingChargeValue !== undefined
        ? `${p.makingChargeValue}% making`
        : p.makingChargeValue !== undefined && p.makingChargeValue > 0
          ? `${formatINRSimple(p.makingChargeValue)} fixed making`
          : '';
    const extraCharges = [
      p.stoneCharges ? `stone charges ${formatINRSimple(p.stoneCharges)}` : '',
      p.otherCharges ? `other charges ${formatINRSimple(p.otherCharges)}` : '',
      p.gstRatePercent !== undefined ? `GST ${p.gstRatePercent}%` : '',
    ]
      .filter(Boolean)
      .join(', ');

    const stockText = p.stockQuantity > 0 ? `In stock (${p.stockQuantity} available)` : 'Currently out of stock';
    const parts = [
      `${p.name} (SKU: ${p.sku}) in ${p.group}/${p.categoryName}.`,
      `Purity: ${p.purity} (${p.metalType}).`,
      `Weight: Net ${p.netWeightGrams}g, Gross ${p.grossWeightGrams}g, Stone/Bead deducted ${p.stoneWeightGrams}g.`,
      `Final live price incl. GST: ${formatINRSimple(p.finalPrice)}.`,
      makingLabel || extraCharges ? `Charges: ${[makingLabel, extraCharges].filter(Boolean).join(', ')}.` : '',
      `Status: ${stockText}.`,
      p.sizes && p.sizes.length > 0 ? `Sizes: ${p.sizes.join(', ')}.` : '',
      p.occasionTags.length > 0 ? `Occasions: ${p.occasionTags.join(', ')}.` : '',
      p.description,
      p.craftsmanshipNote || '',
    ].filter(Boolean);

    pushChunk(
      `prod-${p.id}`,
      'catalogue',
      `${p.name} — ${formatINRSimple(p.finalPrice)}`,
      parts.join(' '),
      {
        productId: p.id,
        price: p.finalPrice,
        inStock: p.stockQuantity > 0,
        categoryName: p.categoryName,
        group: p.group,
      }
    );
  }

  // 5. Offers & Commitments
  const offers = site.offers ?? [];
  offers.forEach((o, idx) => {
    pushChunk(
      `offer-${o.id || idx}`,
      'offers',
      `Offer: ${o.title}`,
      `${o.title}. ${o.subtitle} Terms: ${o.terms} (Collection: ${o.targetGroup}).`
    );
  });

  // 6. Customer Reviews
  const reviews = site.reviews ?? [];
  reviews.forEach((rev, idx) => {
    pushChunk(
      `rev-${rev.id || idx}`,
      'reviews',
      `Customer Review — ${rev.customerName} (${rev.rating}/5)`,
      `${rev.customerName} bought ${rev.purchaseLabel} (${rev.dateLabel}) and rated ${rev.rating}/5 stars: "${rev.comment}"`
    );
  });

  // 7. FAQs
  const faqs = site.faqs && site.faqs.length > 0 ? site.faqs : FAQS;
  faqs.forEach((item, idx) => {
    pushChunk(`faq-${idx}`, 'faq', `FAQ: ${item.q}`, `Question: ${item.q} Answer: ${item.a}`);
  });

  // 8. Jewellery Care Guide
  const careGuide = site.careGuide && site.careGuide.length > 0 ? site.careGuide : CARE_GUIDE;
  careGuide.forEach((item, idx) => {
    pushChunk(`care-${idx}`, 'care', `Care Guide: ${item.title}`, `${item.title}: ${item.body}`);
  });

  // 9. Delivery, Returns & Order Policies
  const policies = site.policies && site.policies.length > 0 ? site.policies : POLICY_ITEMS;
  policies.forEach((item, idx) => {
    pushChunk(`policy-${idx}`, 'policy', `Policy: ${item.title}`, `${item.title}: ${item.body}`);
  });

  // 10. Website Features & How-To Guide
  pushChunk(
    'guide-account',
    'guide',
    'How to Register, Sign In & Track Orders',
    'Click the Account button in the header to sign in or register using Google Sign-In. Inside Account > My Orders you can view all placed orders, refresh status updates, inspect itemized line breakdowns, cancel pending orders, and download or print your PDF order invoice.'
  );
  pushChunk(
    'guide-order',
    'guide',
    'How to Buy Jewellery, Place an Order & Download PDF Invoice',
    'Open any product card, pick your size, and click Add to Bag. Open the Bag drawer, review live-priced totals, fill in your name, 10-digit mobile number, delivery address or store pickup, payment method (Pay at Store or Cash on Delivery enquiry), and click Confirm & Save Order. Once confirmed, the Order Invoice opens automatically with a Download PDF button that saves KrushnaHeera-Invoice-<OrderNumber>.pdf directly to your Downloads folder. You can re-open and download it anytime from Account > My Orders.'
  );
  pushChunk(
    'guide-tryon',
    'guide',
    'AI Stylist & Virtual Jewellery Try-On Features',
    'The website includes: (1) AI Personalised Stylist (face shape, undertone, colour preference, occasion, budget matching & outfit photo analysis), (2) Real-Time Virtual Jewellery Try-On using your camera or uploaded photo for earrings, necklaces, mangalsutras, chains, pendants, nose pins, and rings with zoom/drag/resize controls, (3) Jewellery Finder quiz, and (4) Meera Personal Agent with full-website RAG search, voice input, read-aloud, and side-by-side comparison.'
  );
  pushChunk(
    'guide-calculator',
    'guide',
    'Live Rate Calculator & Price Transparency Formula',
    'Use the Rate Calculator section on the homepage to check transparent pricing: Metal Value = Net Metal Weight (Gross Weight minus Stone/Bead Weight) × Active Daily Market Rate per gram. Final Price = Metal Value + Making Charges (% or fixed) + Stone Charges + Other Charges + GST.'
  );

  return chunks;
}

export function detectContactIntent(query: string): boolean {
  return /\b(contact|phone|call|whatsapp|owner|number|reach|address|location|email|visit|store|bulk|custom|return|exchange|refund|complaint|support|help|satish|sampat)\b/i.test(
    query
  );
}

export function retrieveWebsiteContext(
  query: string,
  index: RagChunk[],
  options?: {
    maxChunks?: number;
    maxProducts?: number;
    historyText?: string;
  }
): RagSearchResult {
  const maxChunks = options?.maxChunks ?? 8;
  const maxProducts = options?.maxProducts ?? 6;
  const combinedText = query.trim();
  const rawTokens = tokenizeText(combinedText);
  const expandedTokens = expandQueryTokens(rawTokens);
  const budgetConstraint = parseBudgetFromQuery(combinedText);
  const lowerQuery = combinedText.toLowerCase();
  const wantsCompare = /\b(compare|vs|versus|difference)\b/i.test(lowerQuery);
  const showContactCard = detectContactIntent(lowerQuery);

  // Subtle boost from recent conversation context if query is short ("which one?", "cheaper one?")
  const historyTokens =
    rawTokens.length <= 3 && options?.historyText
      ? new Set(tokenizeText(options.historyText).slice(-12))
      : new Set<string>();

  const scored = index.map((chunk) => {
    let score = 0;
    const titleLower = chunk.title.toLowerCase();
    const textLower = chunk.text.toLowerCase();
    const kwSet = new Set(chunk.keywords);

    // Exact phrase boost
    if (lowerQuery.length >= 4 && (titleLower.includes(lowerQuery) || textLower.includes(lowerQuery))) {
      score += 12;
    }

    // Token matches (title weighted higher than body)
    for (const tok of rawTokens) {
      if (titleLower.includes(tok)) score += 5;
      else if (kwSet.has(tok)) score += 3;
      else if (textLower.includes(tok)) score += 1.5;
    }

    // Synonym expansion matches
    for (const syn of expandedTokens) {
      if (rawTokens.includes(syn)) continue;
      if (titleLower.includes(syn)) score += 2.2;
      else if (kwSet.has(syn)) score += 1.4;
    }

    // Light history tie-breaker
    for (const ht of historyTokens) {
      if (kwSet.has(ht)) score += 0.6;
    }

    // Budget filtering & boost for catalogue products
    if (chunk.source === 'catalogue' && budgetConstraint && typeof chunk.price === 'number') {
      const within =
        (budgetConstraint.max === null || chunk.price <= budgetConstraint.max) &&
        chunk.price >= budgetConstraint.min;
      if (within && chunk.inStock) {
        score += 8;
      } else if (!within) {
        score -= 6;
      }
    }

    // Slight preference for in-stock items
    if (chunk.source === 'catalogue') {
      if (chunk.inStock) score += 0.8;
      else score -= 1.5;
    }

    // Intent-specific source boosts
    if (/\b(rate|today|24k|22k|18k|silver rate|gold rate)\b/i.test(lowerQuery) && chunk.source === 'rates') {
      score += 10;
    }
    if (/\b(pdf|invoice|bill|receipt|download)\b/i.test(lowerQuery) && chunk.id === 'guide-order') {
      score += 10;
    }
    if (/\b(login|register|signup|account|google)\b/i.test(lowerQuery) && chunk.id === 'guide-account') {
      score += 10;
    }
    if (/\b(care|clean|polish|tarnish|store)\b/i.test(lowerQuery) && chunk.source === 'care') {
      score += 8;
    }
    if (/\b(return|exchange|refund|delivery|policy|cod)\b/i.test(lowerQuery) && chunk.source === 'policy') {
      score += 8;
    }
    if (/\b(offer|discount|deal|promise)\b/i.test(lowerQuery) && chunk.source === 'offers') {
      score += 8;
    }
    if (/\b(review|rating|feedback|testimonial|trust)\b/i.test(lowerQuery) && chunk.source === 'reviews') {
      score += 8;
    }
    if (/\b(try|camera|virtual|ar|stylist|finder)\b/i.test(lowerQuery) && chunk.id === 'guide-tryon') {
      score += 8;
    }
    if (/\b(contact|phone|call|whatsapp|owner|address|email)\b/i.test(lowerQuery) && chunk.source === 'store') {
      score += 10;
    }
    if (/\b(categor|collection|what do you sell|types)\b/i.test(lowerQuery) && chunk.source === 'categories') {
      score += 7;
    }

    return { chunk, score };
  });

  scored.sort((a, b) => b.score - a.score);

  const nonProduct = scored
    .filter((x) => x.chunk.source !== 'catalogue' && x.score >= 2.2)
    .slice(0, maxChunks)
    .map((x) => x.chunk);

  let productChunks = scored
    .filter((x) => x.chunk.source === 'catalogue' && x.score >= 2.0)
    .slice(0, maxProducts)
    .map((x) => x.chunk);

  // If user asked with a budget constraint and no keyword matched, show best in-stock budget items
  if (budgetConstraint && productChunks.length === 0) {
    productChunks = index
      .filter((c) => {
        if (c.source !== 'catalogue' || !c.inStock || typeof c.price !== 'number') return false;
        const okMax = budgetConstraint.max === null || c.price <= budgetConstraint.max;
        return c.price >= budgetConstraint.min && okMax;
      })
      .sort((a, b) => (a.price ?? 0) - (b.price ?? 0))
      .slice(0, maxProducts);
  }

  // Always include live daily rates chunk when pricing/budget/gold/silver appears
  const needsRates = /\b(rate|price|cost|gold|silver|budget|₹|rs|rupee|calculated|formula)\b/i.test(lowerQuery);
  const ratesChunk = index.find((c) => c.source === 'rates');
  if (needsRates && ratesChunk && !nonProduct.some((c) => c.id === ratesChunk.id)) {
    nonProduct.unshift(ratesChunk);
  }

  // Ensure store contact chunk is present when contact intent detected
  const storeChunk = index.find((c) => c.source === 'store');
  if (showContactCard && storeChunk && !nonProduct.some((c) => c.id === storeChunk.id)) {
    nonProduct.unshift(storeChunk);
  }

  const finalChunks = [...nonProduct.slice(0, maxChunks), ...productChunks];

  // If nothing strongly matched, provide core overview chunks (rates + store + top in-stock pieces)
  if (finalChunks.length === 0) {
    if (ratesChunk) finalChunks.push(ratesChunk);
    if (storeChunk) finalChunks.push(storeChunk);
    finalChunks.push(
      ...index.filter((c) => c.source === 'catalogue' && c.inStock).slice(0, 4)
    );
  }

  const seenSource = new Set<string>();
  const sources: RagSourceRef[] = [];
  for (const c of finalChunks) {
    const key = `${c.source}:${c.sourceLabel}`;
    if (seenSource.has(key)) continue;
    seenSource.add(key);
    sources.push({ source: c.source, label: c.sourceLabel, title: c.title });
    if (sources.length >= 6) break;
  }

  // Build concise instant summary directly from top retrieved chunks (for zero-wait Fast Search mode)
  const topLines: string[] = [];
  for (const c of nonProduct.slice(0, 2)) {
    topLines.push(`${c.title}: ${c.text.slice(0, 260)}${c.text.length > 260 ? '…' : ''}`);
  }
  if (productChunks.length > 0) {
    const prodList = productChunks
      .slice(0, 4)
      .map((p) => `${p.title}${p.inStock === false ? ' (Out of stock)' : ''}`)
      .join(' · ');
    topLines.push(
      budgetConstraint
        ? `Matching pieces (${budgetConstraint.label}): ${prodList}.`
        : `Matching catalogue items: ${prodList}.`
    );
  }
  if (topLines.length === 0) {
    topLines.push(
      `Here is what I found on KrushnaHeera Jewellery. Call or WhatsApp ${BUSINESS_INFO.primaryPhone} / ${BUSINESS_INFO.secondaryPhone} for personal assistance.`
    );
  }

  const compareProductIds = wantsCompare
    ? productChunks
        .filter((c) => c.productId && c.inStock)
        .slice(0, 3)
        .map((c) => c.productId as string)
    : [];

  return {
    chunks: finalChunks,
    productChunks,
    sources,
    budgetConstraint,
    totalIndexed: index.length,
    instantSummary: topLines.join('\n\n'),
    showContactCard,
    compareProductIds,
  };
}

export function buildCatalogEntriesForRag(
  products: JewelleryProduct[],
  priceFn: (p: JewelleryProduct) => number
): RagCatalogEntry[] {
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
      finalPrice: priceFn(p),
      description: p.description,
      craftsmanshipNote: p.craftsmanshipNote,
    }));
}
