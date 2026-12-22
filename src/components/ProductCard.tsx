import { Heart, Plus } from 'lucide-react';
import type { DailyMarketRate, JewelleryProduct } from '../types/jewellery';
import { calculateProductPrice, formatGrams, formatINR } from '../utils/pricing';
import { JewelleryImage } from './JewelleryImage';

interface ProductCardProps {
  product: JewelleryProduct;
  rates: DailyMarketRate;
  isWishlisted: boolean;
  onSelect: (product: JewelleryProduct) => void;
  onQuickAdd: (product: JewelleryProduct) => void;
  onToggleWishlist: (productId: string) => void;
}

export function ProductCard({
  product,
  rates,
  isWishlisted,
  onSelect,
  onQuickAdd,
  onToggleWishlist,
}: ProductCardProps) {
  const breakdown = calculateProductPrice(product, rates);
  const statusText = product.newArrival
    ? 'New Arrival'
    : product.bestSeller
      ? 'Best Seller'
      : product.stockQuantity > 0
        ? 'In Stock'
        : 'Enquire';

  return (
    <article className="group flex h-full flex-col border border-[#E4DDD0] bg-[#FFFFFF] transition-transform duration-200 ease-out hover:-translate-y-0.5">
      {/* Uniform 4:3 visual area */}
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#EFEAE0]">
        <button
          type="button"
          onClick={() => onSelect(product)}
          aria-label={`View details for ${product.name}`}
          className="block h-full w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#C5A059]"
        >
          <JewelleryImage
            src={product.imageUrl}
            alt={product.name}
            objectPosition={product.imagePosition ?? 'object-center'}
            darkSurface={product.group === 'diamond'}
            className="h-full w-full group-hover:scale-[1.03]"
          />
        </button>

        {/* Functional wishlist toggle */}
        <button
          type="button"
          onClick={() => onToggleWishlist(product.id)}
          aria-label={
            isWishlisted ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`
          }
          className={`absolute right-3 top-3 flex h-9 w-9 items-center justify-center border transition-colors duration-150 ${
            isWishlisted
              ? 'border-[#C5A059] bg-[#0C0B09] text-[#E2C78B]'
              : 'border-[#DFD8CA]/80 bg-[#F8F5EE]/90 text-[#171410] hover:border-[#C5A059] hover:text-[#9B7732]'
          }`}
        >
          <Heart className="h-4 w-4" strokeWidth={1.7} fill={isWishlisted ? 'currentColor' : 'none'} />
        </button>
      </div>

      {/* Consistent metadata & price baseline */}
      <div className="flex flex-1 flex-col p-5">
        <p className="text-xs tracking-[0.04em] text-[#6E6456]">
          <span>{product.categoryName}</span>
          <span className="mx-1.5" aria-hidden="true">·</span>
          <span>{statusText}</span>
        </p>

        <button
          type="button"
          onClick={() => onSelect(product)}
          className="mt-2 text-left focus-visible:outline-none focus-visible:underline"
        >
          <h3 className="font-display text-[22px] font-semibold leading-snug text-[#171410] transition-colors group-hover:text-[#8E6A26]">
            {product.name}
          </h3>
        </button>

        <p className="mt-1.5 text-xs text-[#6E6456] tabular-nums">
          {product.metalType === 'ARTIFICIAL'
            ? `Imitation · Gross ${formatGrams(product.grossWeightGrams)}`
            : `${product.purity} · Net ${formatGrams(product.netWeightGrams)}`}
        </p>

        <div className="mt-auto flex items-end justify-between gap-3 border-t border-[#ECE6DA] pt-4">
          <div>
            <p className="text-[11px] tracking-[0.03em] text-[#7A7062]">
              Incl. {product.gstRatePercent}% GST
            </p>
            <p className="font-mono text-base font-medium text-[#171410] tabular-nums">
              {formatINR(breakdown.finalPrice)}
            </p>
          </div>

          <button
            type="button"
            onClick={() => onQuickAdd(product)}
            className="inline-flex min-h-[38px] items-center gap-1.5 border border-[#171410] px-3.5 py-1.5 text-xs font-semibold text-[#171410] transition-colors duration-150 hover:bg-[#171410] hover:text-[#F8F5EE] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#C5A059]"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={2} />
            Add
          </button>
        </div>
      </div>
    </article>
  );
}
