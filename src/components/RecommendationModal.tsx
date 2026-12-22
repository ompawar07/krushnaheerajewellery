import { type ChangeEvent, useMemo, useRef, useState } from 'react';
import { Camera, Loader2, Sparkles, Upload, X } from 'lucide-react';
import type { CategoryGroup, DailyMarketRate, JewelleryProduct } from '../types/jewellery';
import { calculateProductPrice, formatINR } from '../utils/pricing';
import { JewelleryImage } from './JewelleryImage';
import { requestAIRecommendations, type AIRecommendResponse } from '../services/aiService';

interface RecommendationModalProps {
  open: boolean;
  products: JewelleryProduct[];
  rates: DailyMarketRate;
  onClose: () => void;
  onSelectProduct: (product: JewelleryProduct) => void;
  onTryOnProduct: (product: JewelleryProduct) => void;
}

const OCCASIONS = ['Any', 'Daily Wear', 'Wedding', 'Traditional', 'Modern', 'Party Wear', 'Gift Collection'];
const OUTFIT_COLOURS = ['Any', 'Red / Maroon', 'Gold / Ivory', 'Pastel / Pink', 'Black / Emerald', 'Silk Multicolour'];

export function RecommendationModal({
  open,
  products,
  rates,
  onClose,
  onSelectProduct,
  onTryOnProduct,
}: RecommendationModalProps) {
  const [group, setGroup] = useState<'all' | CategoryGroup>('all');
  const [occasion, setOccasion] = useState('Any');
  const [outfit, setOutfit] = useState('Any');
  const [maxBudget, setMaxBudget] = useState<string>('150000');
  const [prompt, setPrompt] = useState('');
  const [outfitPhoto, setOutfitPhoto] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiResult, setAiResult] = useState<AIRecommendResponse | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Strictly real in-stock products only
  const inStockProducts = useMemo(
    () => products.filter((p) => p.published && p.stockQuantity > 0),
    [products]
  );

  const localRecommendations = useMemo(() => {
    const budget = Math.max(0, Number(maxBudget) || 0);
    return inStockProducts
      .map((product) => {
        const price = calculateProductPrice(product, rates).finalPrice;
        let score = 0;

        if (group === 'all' || product.group === group) score += 3;
        if (occasion === 'Any' || product.occasionTags.includes(occasion)) score += 3;
        if (budget === 0 || price <= budget) score += 3;
        if (outfit === 'Red / Maroon' && (product.group === 'gold' || product.group === 'artificial')) score += 2;
        if (outfit === 'Black / Emerald' && (product.group === 'diamond' || product.group === 'silver')) score += 2;
        if (outfit === 'Gold / Ivory' && (product.group === 'gold' || product.group === 'artificial')) score += 2;
        if (outfit === 'Pastel / Pink' && (product.group === 'diamond' || product.group === 'silver')) score += 2;
        if (product.featured) score += 1;

        return { product, price, score, reason: '', matchScore: 0 };
      })
      .filter((item) => (budget === 0 ? true : item.price <= budget * 1.2))
      .sort((a, b) => b.score - a.score || a.price - b.price)
      .slice(0, 6);
  }, [inStockProducts, rates, group, occasion, outfit, maxBudget]);

  const displayedItems = useMemo(() => {
    if (aiResult && aiResult.recommendations.length > 0) {
      return aiResult.recommendations
        .map((rec) => {
          const product = inStockProducts.find((p) => p.id === rec.id);
          if (!product) return null;
          return {
            product,
            price: calculateProductPrice(product, rates).finalPrice,
            reason: rec.reason,
            matchScore: rec.matchScore,
          };
        })
        .filter((item): item is NonNullable<typeof item> => item !== null);
    }
    return localRecommendations;
  }, [aiResult, inStockProducts, rates, localRecommendations]);

  const handleOutfitUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setOutfitPhoto(reader.result);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleAskAI = async () => {
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await requestAIRecommendations({
        products: inStockProducts,
        rates,
        preferences: {
          group,
          occasion,
          outfit,
          maxBudget: Number(maxBudget) || 0,
        },
        query: prompt.trim(),
        outfitImageDataUrl: outfitPhoto,
      });
      setAiResult(res);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Could not run AI recommendations.');
    } finally {
      setAiLoading(false);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0C0B09]/78 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="AI Jewellery Recommendations"
      onClick={onClose}
    >
      <div
        className="animate-modal-in max-h-[92vh] w-full max-w-5xl overflow-y-auto border border-[#D8CFC0] bg-[#F8F5EE] p-6 text-[#171410] sm:p-8"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#DFD8CA] pb-4">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-medium tracking-[0.12em] text-[#8E6A26]">
              <Sparkles className="h-3.5 w-3.5" />
              AI In-Stock Stylist · {inStockProducts.length} Real Pieces Available
            </p>
            <h2 className="mt-1 font-display text-3xl font-semibold">
              Find Your Ideal Jewellery
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close finder"
            className="flex h-9 w-9 items-center justify-center text-[#5C5449] hover:text-[#171410]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Filters */}
        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="text-xs font-medium text-[#5C5449]">
            Category
            <select
              value={group}
              onChange={(e) => {
                setGroup(e.target.value as 'all' | CategoryGroup);
                setAiResult(null);
              }}
              className="mt-1 min-h-[40px] w-full border border-[#D8CFC0] bg-white px-3 text-sm text-[#171410]"
            >
              <option value="all">All Categories</option>
              <option value="gold">Gold Jewellery</option>
              <option value="silver">Silver Jewellery</option>
              <option value="diamond">Diamond Jewellery</option>
              <option value="artificial">Artificial Jewellery</option>
            </select>
          </label>

          <label className="text-xs font-medium text-[#5C5449]">
            Occasion
            <select
              value={occasion}
              onChange={(e) => {
                setOccasion(e.target.value);
                setAiResult(null);
              }}
              className="mt-1 min-h-[40px] w-full border border-[#D8CFC0] bg-white px-3 text-sm text-[#171410]"
            >
              {OCCASIONS.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>

          <label className="text-xs font-medium text-[#5C5449]">
            Outfit Colour
            <select
              value={outfit}
              onChange={(e) => {
                setOutfit(e.target.value);
                setAiResult(null);
              }}
              className="mt-1 min-h-[40px] w-full border border-[#D8CFC0] bg-white px-3 text-sm text-[#171410]"
            >
              {OUTFIT_COLOURS.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>

          <label className="text-xs font-medium text-[#5C5449]">
            Max Budget (₹)
            <input
              type="number"
              min="500"
              step="1000"
              value={maxBudget}
              onChange={(e) => {
                setMaxBudget(e.target.value);
                setAiResult(null);
              }}
              className="mt-1 min-h-[40px] w-full border border-[#D8CFC0] bg-white px-3 font-mono text-sm text-[#171410] tabular-nums"
            />
          </label>
        </div>

        {/* AI Natural Language + Optional Outfit Photo */}
        <div className="mt-4 border border-[#D8CFC0] bg-white p-4">
          <label className="block text-xs font-medium text-[#4F483E]">
            Ask AI Stylist (describe your saree/outfit, event, or weight preference)
            <textarea
              rows={2}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="e.g. Wearing a maroon Paithani saree for my cousin's wedding, want traditional 22K gold under ₹1,80,000..."
              className="mt-1.5 w-full resize-none border border-[#D8CFC0] bg-[#FAF8F4] p-2.5 text-sm focus:border-[#C5A059] focus:outline-none"
            />
          </label>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex min-h-[38px] items-center gap-1.5 border border-[#D8CFC0] px-3 text-xs font-medium text-[#4F483E] hover:border-[#C5A059]"
              >
                <Upload className="h-3.5 w-3.5 text-[#8E6A26]" />
                {outfitPhoto ? 'Change Outfit Photo' : 'Match Outfit Photo (Optional)'}
              </button>
              {outfitPhoto && (
                <div className="flex items-center gap-2 border border-[#DFD8CA] bg-[#F8F5EE] p-1 pr-2">
                  <img src={outfitPhoto} alt="Outfit" className="h-8 w-8 object-cover" />
                  <button
                    type="button"
                    onClick={() => setOutfitPhoto(null)}
                    className="text-[11px] text-[#7A7062] hover:text-[#171410]"
                    aria-label="Remove outfit photo"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleOutfitUpload}
                className="hidden"
              />
            </div>

            <div className="flex items-center gap-2">
              {aiResult && (
                <button
                  type="button"
                  onClick={() => setAiResult(null)}
                  className="min-h-[38px] border border-[#D8CFC0] px-3 text-xs text-[#5C5449] hover:text-[#171410]"
                >
                  Reset AI
                </button>
              )}
              <button
                type="button"
                disabled={aiLoading || inStockProducts.length === 0}
                onClick={() => void handleAskAI()}
                className="inline-flex min-h-[38px] items-center gap-1.5 bg-[#0C0B09] px-5 text-xs font-semibold text-[#F8F5EE] hover:bg-[#C5A059] hover:text-[#0C0B09] disabled:opacity-60"
              >
                {aiLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                {aiLoading ? 'Matching…' : 'Get AI Matches'}
              </button>
            </div>
          </div>

          {aiError && <p className="mt-2.5 text-xs font-medium text-[#8C2B2B]">{aiError}</p>}

          {aiResult && (
            <div className="mt-3 border-t border-[#ECE6DA] pt-3 text-xs text-[#3D372F]">
              <p className="font-medium text-[#171410]">{aiResult.summary}</p>
              {aiResult.stylingTip && (
                <p className="mt-1 text-[#726859]">
                  <strong className="text-[#8E6A26]">Styling Tip:</strong> {aiResult.stylingTip}
                </p>
              )}
            </div>
          )}
        </div>

        {/* In-Stock Product Grid */}
        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {displayedItems.length === 0 ? (
            <p className="col-span-full py-10 text-center text-sm text-[#6E6456]">
              No in-stock pieces fit this budget yet. Try raising your budget or exploring Artificial
              or Silver jewellery.
            </p>
          ) : (
            displayedItems.map(({ product, price, reason, matchScore }) => (
              <div
                key={product.id}
                className="flex h-full flex-col border border-[#DFD8CA] bg-white transition-colors hover:border-[#C5A059]"
              >
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onSelectProduct(product);
                  }}
                  className="aspect-[4/3] w-full overflow-hidden bg-[#EFEAE0] text-left"
                >
                  <JewelleryImage
                    src={product.imageUrl}
                    alt={product.name}
                    objectPosition={product.imagePosition ?? 'object-center'}
                    darkSurface={product.group === 'diamond'}
                    className="h-full w-full"
                  />
                </button>
                <div className="flex flex-1 flex-col p-4">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="text-[#7A7062]">
                      {product.categoryName} · {product.purity}
                    </span>
                    <span className="font-medium text-[#1E4D2B]">
                      {product.stockQuantity} in stock
                    </span>
                  </div>
                  <h3 className="mt-1 font-display text-lg font-semibold leading-snug text-[#171410]">
                    {product.name}
                  </h3>
                  {reason && (
                    <p className="mt-1.5 text-[11px] leading-relaxed text-[#5C5449]">
                      {matchScore > 0 && (
                        <strong className="mr-1 font-mono text-[#8E6A26]">{matchScore}% match ·</strong>
                      )}
                      {reason}
                    </p>
                  )}
                  <p className="mt-2 font-mono text-sm font-semibold text-[#8E6A26] tabular-nums">
                    {formatINR(price)}
                  </p>
                  <div className="mt-auto flex gap-2 pt-3">
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onSelectProduct(product);
                      }}
                      className="min-h-[34px] flex-1 border border-[#D8CFC0] text-[11px] font-semibold hover:border-[#171410]"
                    >
                      Details
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onTryOnProduct(product);
                      }}
                      className="inline-flex min-h-[34px] flex-1 items-center justify-center gap-1 bg-[#0C0B09] text-[11px] font-semibold text-[#F8F5EE] hover:bg-[#C5A059] hover:text-[#0C0B09]"
                    >
                      <Camera className="h-3 w-3" />
                      Try On
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
