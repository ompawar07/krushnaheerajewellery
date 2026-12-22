import { useEffect, useState } from 'react';
import { Camera, Heart, MessageCircle, Phone, ShoppingBag, X } from 'lucide-react';
import type { DailyMarketRate, JewelleryProduct } from '../types/jewellery';
import {
  buildTelLink,
  buildWhatsAppLink,
  calculateProductPrice,
  formatGrams,
  formatINR,
} from '../utils/pricing';
import { BUSINESS_INFO } from '../data/seedData';
import { JewelleryImage } from './JewelleryImage';

interface ProductDetailModalProps {
  product: JewelleryProduct | null;
  rates: DailyMarketRate;
  isWishlisted: boolean;
  onClose: () => void;
  onAddToCart: (product: JewelleryProduct, size?: string) => void;
  onToggleWishlist: (productId: string) => void;
  onTryOnProduct: (product: JewelleryProduct) => void;
}

export function ProductDetailModal({
  product,
  rates,
  isWishlisted,
  onClose,
  onAddToCart,
  onToggleWishlist,
  onTryOnProduct,
}: ProductDetailModalProps) {
  const [selectedSize, setSelectedSize] = useState<string>('');

  useEffect(() => {
    if (product) {
      setSelectedSize(product.sizes[0] ?? 'Standard');
    }
  }, [product]);

  useEffect(() => {
    if (!product) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [product, onClose]);

  if (!product) return null;

  const breakdown = calculateProductPrice(product, rates);
  const waMessage = `Hello KrushnaHeera Jewellery, I would like to enquire about:\n• Product: ${product.name} (${product.sku})\n• Size/Option: ${selectedSize}\n• Purity: ${product.purity}\n• Calculated Total (incl. GST): ${formatINR(breakdown.finalPrice)}\n• Rate Date: ${breakdown.effectiveDate}`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0C0B09]/78 p-4 backdrop-blur-xs sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdp-title"
      onClick={onClose}
    >
      <div
        className="animate-modal-in relative max-h-[92vh] w-full max-w-5xl overflow-y-auto border border-[#D8CFC0] bg-[#F8F5EE] text-[#171410]"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close product details"
          className="absolute right-4 top-4 z-10 flex h-10 w-10 items-center justify-center border border-[#DFD8CA] bg-[#F8F5EE]/95 text-[#171410] transition-colors hover:border-[#171410]"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="grid grid-cols-1 items-stretch lg:grid-cols-2">
          {/* Left: Product Image */}
          <div className="flex flex-col bg-[#EFEAE0]">
            <div className="aspect-[4/3] w-full lg:h-full lg:min-h-[460px]">
              <JewelleryImage
                src={product.imageUrl}
                alt={product.name}
                objectPosition={product.imagePosition ?? 'object-center'}
                darkSurface={product.group === 'diamond'}
                className="h-full w-full"
              />
            </div>
          </div>

          {/* Right: Contiguous Purchase & Price Breakdown Module */}
          <div className="flex flex-col p-6 sm:p-8 lg:p-10">
            <p className="text-xs tracking-[0.06em] text-[#6E6456]">
              <span>{product.categoryName}</span>
              <span className="mx-2" aria-hidden="true">·</span>
              <span className="font-mono">{product.sku}</span>
            </p>

            <h2
              id="pdp-title"
              className="mt-2 font-display text-3xl font-semibold leading-tight text-[#171410] sm:text-4xl"
            >
              {product.name}
            </h2>

            <p className="mt-3 text-sm leading-relaxed text-[#4F483E]">
              {product.description}
            </p>
            <p className="mt-2 text-xs leading-relaxed text-[#726859]">
              {product.craftsmanshipNote}
            </p>

            {/* Weight & Purity Specification */}
            <div className="mt-6 grid grid-cols-3 gap-4 border-y border-[#DFD8CA] py-4 text-xs">
              <div>
                <p className="text-[#7A7062]">Purity</p>
                <p className="mt-1 font-medium text-[#171410]">{product.purity}</p>
              </div>
              <div>
                <p className="text-[#7A7062]">Gross Wt.</p>
                <p className="mt-1 font-mono font-medium text-[#171410] tabular-nums">
                  {formatGrams(product.grossWeightGrams)}
                </p>
              </div>
              <div>
                <p className="text-[#7A7062]">
                  {product.metalType === 'ARTIFICIAL' ? 'Stock' : 'Net Metal Wt.'}
                </p>
                <p className="mt-1 font-mono font-medium text-[#171410] tabular-nums">
                  {product.metalType === 'ARTIFICIAL'
                    ? `${product.stockQuantity} pcs`
                    : formatGrams(product.netWeightGrams)}
                </p>
              </div>
            </div>

            {/* Size / Option Selector */}
            {product.sizes.length > 0 && (
              <div className="mt-6">
                <p className="text-xs font-medium tracking-[0.04em] text-[#5C5449]">
                  Select Size / Variant
                </p>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {product.sizes.map((size) => {
                    const active = selectedSize === size;
                    return (
                      <button
                        key={size}
                        type="button"
                        onClick={() => setSelectedSize(size)}
                        className={`min-h-[38px] border px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                          active
                            ? 'border-[#171410] bg-[#171410] text-[#F8F5EE]'
                            : 'border-[#D8CFC0] bg-transparent text-[#3D372F] hover:border-[#C5A059]'
                        }`}
                      >
                        {size}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Transparent Price Breakdown */}
            <div className="mt-6 border border-[#DFD8CA] bg-[#FFFFFF] p-5">
              <div className="flex items-baseline justify-between gap-2 border-b border-[#ECE6DA] pb-3">
                <h3 className="font-display text-lg font-semibold text-[#171410]">
                  Transparent Price Breakdown
                </h3>
                <span className="text-[11px] text-[#7A7062] tabular-nums">
                  {breakdown.effectiveDate}
                </span>
              </div>

              <dl className="mt-3 space-y-2 text-xs text-[#4F483E]">
                <div className="flex items-center justify-between gap-4">
                  <dt>
                    {product.metalType === 'ARTIFICIAL'
                      ? 'Design Craft Value'
                      : `${breakdown.metalRateLabel} (${formatINR(breakdown.metalRateUsed)}/g × ${formatGrams(product.netWeightGrams)})`}
                  </dt>
                  <dd className="font-mono text-[#171410] tabular-nums">
                    {formatINR(breakdown.metalValue)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <dt>
                    Making Charges (
                    {product.makingChargeType === 'PERCENT'
                      ? `${product.makingChargeValue}%`
                      : 'Fixed'}
                    )
                  </dt>
                  <dd className="font-mono text-[#171410] tabular-nums">
                    {formatINR(breakdown.makingCharges)}
                  </dd>
                </div>
                {breakdown.stoneCharges > 0 && (
                  <div className="flex items-center justify-between gap-4">
                    <dt>
                      Stone Charges
                      {product.stoneWeightGrams > 0
                        ? ` (${formatGrams(product.stoneWeightGrams)} excl. from net metal)`
                        : ''}
                    </dt>
                    <dd className="font-mono text-[#171410] tabular-nums">
                      {formatINR(breakdown.stoneCharges)}
                    </dd>
                  </div>
                )}
                {breakdown.otherCharges > 0 && (
                  <div className="flex items-center justify-between gap-4">
                    <dt>Certification / Other Charges</dt>
                    <dd className="font-mono text-[#171410] tabular-nums">
                      {formatINR(breakdown.otherCharges)}
                    </dd>
                  </div>
                )}
                <div className="flex items-center justify-between gap-4 border-t border-[#ECE6DA] pt-2">
                  <dt className="font-medium text-[#171410]">Subtotal</dt>
                  <dd className="font-mono font-medium text-[#171410] tabular-nums">
                    {formatINR(breakdown.subtotal)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <dt>GST ({breakdown.gstRatePercent}%)</dt>
                  <dd className="font-mono text-[#171410] tabular-nums">
                    {formatINR(breakdown.gstAmount)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-4 border-t border-[#D8CFC0] pt-3 text-sm font-semibold text-[#171410]">
                  <dt>Final Calculated Price</dt>
                  <dd className="font-mono text-lg text-[#171410] tabular-nums">
                    {formatINR(breakdown.finalPrice)}
                  </dd>
                </div>
              </dl>
            </div>

            {/* Primary Actions */}
            <div className="mt-6 flex flex-col gap-3 sm:flex-row">
              <button
                type="button"
                onClick={() => onAddToCart(product, selectedSize)}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 bg-[#0C0B09] px-6 py-3 text-sm font-semibold text-[#F8F5EE] transition-colors hover:bg-[#C5A059] hover:text-[#0C0B09] whitespace-nowrap"
              >
                <ShoppingBag className="h-4 w-4" strokeWidth={1.75} />
                Add to Bag
              </button>

              <button
                type="button"
                onClick={() => onToggleWishlist(product.id)}
                className={`inline-flex min-h-[44px] items-center justify-center gap-2 border px-5 py-3 text-sm font-medium transition-colors whitespace-nowrap ${
                  isWishlisted
                    ? 'border-[#C5A059] bg-[#EFEAE0] text-[#8A6724]'
                    : 'border-[#D8CFC0] text-[#171410] hover:border-[#171410]'
                }`}
              >
                <Heart className="h-4 w-4" strokeWidth={1.75} fill={isWishlisted ? 'currentColor' : 'none'} />
                {isWishlisted ? 'Saved' : 'Wishlist'}
              </button>
            </div>

            <button
              type="button"
              onClick={() => onTryOnProduct(product)}
              className="mt-3 inline-flex min-h-[42px] w-full items-center justify-center gap-2 border border-[#C5A059] bg-[#EFEAE0] px-5 py-2.5 text-xs font-semibold text-[#171410] transition-colors hover:bg-[#C5A059] hover:text-[#0C0B09]"
            >
              <Camera className="h-4 w-4" strokeWidth={1.75} />
              Try On Live Camera (Real Product)
            </button>

            {/* Direct WhatsApp & Phone Enquiry */}
            <div className="mt-4 flex flex-wrap items-center gap-5 text-xs">
              <a
                href={buildWhatsAppLink(BUSINESS_INFO.primaryPhone, waMessage)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 font-medium text-[#171410] underline decoration-[#C5A059] underline-offset-4 transition-colors hover:text-[#8E6A26]"
              >
                <MessageCircle className="h-3.5 w-3.5" strokeWidth={1.75} />
                Enquire on WhatsApp
              </a>
              <a
                href={buildTelLink(BUSINESS_INFO.primaryPhone)}
                className="inline-flex items-center gap-1.5 font-medium text-[#5C5449] transition-colors hover:text-[#171410]"
              >
                <Phone className="h-3.5 w-3.5" strokeWidth={1.75} />
                Call {BUSINESS_INFO.primaryPhone}
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
