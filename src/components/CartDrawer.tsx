import { useEffect, useRef, useState } from 'react';
import { MessageCircle, Minus, Phone, Plus, Trash2, X } from 'lucide-react';
import type {
  BusinessSettings,
  CartItem,
  DailyMarketRate,
  JewelleryProduct,
  OnlinePaymentMethod,
  OrderItemSnapshot,
  OrderRecord,
} from '../types/jewellery';
import {
  buildTelLink,
  buildWhatsAppLink,
  calculateProductPrice,
  formatINR,
} from '../utils/pricing';
import { BUSINESS_INFO } from '../data/seedData';
import { JewelleryImage } from './JewelleryImage';
import { useAuth } from '../context/AuthContext';
import { placeCustomerOrder } from '../services/firestoreService';
import { formatFriendlyFirestoreError } from '../lib/firestoreErrors';

interface CartDrawerProps {
  open: boolean;
  initialTab: 'bag' | 'wishlist';
  cart: CartItem[];
  wishlistIds: string[];
  products: JewelleryProduct[];
  rates: DailyMarketRate;
  settings: BusinessSettings;
  onClose: () => void;
  onUpdateQty: (productId: string, selectedSize: string | undefined, delta: number) => void;
  onRemoveItem: (productId: string, selectedSize: string | undefined) => void;
  onClearCart: () => void;
  onMoveWishlistToBag: (product: JewelleryProduct) => void;
  onRemoveWishlist: (productId: string) => void;
  onSelectProduct: (product: JewelleryProduct) => void;
  onOrderConfirmed: (order: OrderRecord, items: OrderItemSnapshot[]) => void;
  onOpenAccount: () => void;
}

export function CartDrawer({
  open,
  initialTab,
  cart,
  wishlistIds,
  products,
  rates,
  settings,
  onClose,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
  onMoveWishlistToBag,
  onRemoveWishlist,
  onSelectProduct,
  onOrderConfirmed,
  onOpenAccount,
}: CartDrawerProps) {
  const { user, profile } = useAuth();
  const [activeTab, setActiveTab] = useState<'bag' | 'wishlist'>(initialTab);
  const [paymentMethod, setPaymentMethod] = useState<OnlinePaymentMethod>('Pay at Store');
  const [checkoutOpen, setCheckoutOpen] = useState(false);

  const [custName, setCustName] = useState('');
  const [custPhone, setCustPhone] = useState('');
  const [custAddress, setCustAddress] = useState('');
  const [custNotes, setCustNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const checkoutFormRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open) {
      setActiveTab(initialTab);
      setErrorMsg('');
    }
  }, [open, initialTab]);

  useEffect(() => {
    if (profile || user) {
      setCustName((prev) => prev || profile?.displayName || user?.displayName || '');
      setCustPhone((prev) => prev || profile?.phone || '');
      setCustAddress((prev) =>
        prev ||
        [profile?.defaultAddress, profile?.city, profile?.pincode].filter(Boolean).join(', ')
      );
    }
  }, [profile, user]);

  useEffect(() => {
    if (checkoutOpen && open) {
      window.setTimeout(() => {
        checkoutFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 60);
    }
  }, [checkoutOpen, open]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const cartLines = cart
    .map((item) => {
      const product = products.find((p) => p.id === item.productId);
      if (!product) return null;
      const breakdown = calculateProductPrice(product, rates);
      const rateChanged =
        item.quotedUnitPrice !== undefined &&
        Math.round(item.quotedUnitPrice) !== Math.round(breakdown.finalPrice);
      return { item, product, breakdown, rateChanged };
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null);

  const hasRateChange = cartLines.some((line) => line.rateChanged);
  const wishlistProducts = products.filter((p) => wishlistIds.includes(p.id));

  const bagSubtotal = cartLines.reduce(
    (sum, line) => sum + line.breakdown.subtotal * line.item.quantity,
    0
  );
  const bagGst = cartLines.reduce(
    (sum, line) => sum + line.breakdown.gstAmount * line.item.quantity,
    0
  );
  const bagTotal = cartLines.reduce(
    (sum, line) => sum + line.breakdown.finalPrice * line.item.quantity,
    0
  );

  const handlePlaceOrder = async () => {
    if (!user) {
      onOpenAccount();
      return;
    }
    const cleanName = custName.trim();
    const phoneDigits = custPhone.replace(/\D/g, '');
    const cleanAddr = custAddress.trim();
    if (cleanName.length < 2) {
      setErrorMsg('Please enter your full name (at least 2 characters).');
      checkoutFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    if (phoneDigits.length < 8) {
      setErrorMsg('Please enter a valid mobile number (at least 8 digits).');
      checkoutFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    if (cleanAddr.length < 4) {
      setErrorMsg("Please enter your delivery address or 'Pickup at Store'.");
      checkoutFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    setSubmitting(true);
    setErrorMsg('');
    try {
      const result = await placeCustomerOrder({
        userId: user.uid,
        customerName: custName.trim(),
        customerEmail: user.email || '',
        customerPhone: custPhone.trim(),
        deliveryAddress: custAddress.trim(),
        paymentMethod,
        notes: custNotes.trim(),
        cart,
        products,
        rates,
      });
      onClearCart();
      setCheckoutOpen(false);
      onClose();
      onOrderConfirmed(result.order, result.items);
    } catch (err) {
      setErrorMsg(formatFriendlyFirestoreError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const whatsappSummary = [
    `Hello KrushnaHeera Jewellery, I would like to enquire about this order:`,
    ...cartLines.map(
      (line, idx) =>
        `${idx + 1}. ${line.product.name} (${line.product.sku}) — ${line.item.selectedSize ?? 'Standard'} × ${line.item.quantity} = ${formatINR(line.breakdown.finalPrice * line.item.quantity)}`
    ),
    `Estimated Total (incl. GST): ${formatINR(bagTotal)}`,
    `Active Rate Date: ${rates.effectiveDate}`,
    `Preferred Option: ${paymentMethod}`,
  ].join('\n');

  const paymentOptions: OnlinePaymentMethod[] = settings.codEnabled
    ? ['Pay at Store', 'Cash on Delivery', 'Confirm Payment Later']
    : ['Pay at Store', 'Confirm Payment Later'];

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#0C0B09]/70 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Shopping Bag and Wishlist"
      onClick={onClose}
    >
      <div
        className="animate-drawer-in flex h-full w-full max-w-md flex-col border-l border-[#D8CFC0] bg-[#F8F5EE] text-[#171410]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#DFD8CA] px-6 py-4">
          <h2 className="font-display text-2xl font-semibold text-[#171410]">
            Your Selection
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="flex h-9 w-9 items-center justify-center text-[#5C5449] hover:text-[#171410]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid grid-cols-2 border-b border-[#DFD8CA] bg-[#EFEAE0]/60 p-1.5">
          <button
            type="button"
            onClick={() => setActiveTab('bag')}
            className={`min-h-[38px] text-xs font-semibold transition-colors ${
              activeTab === 'bag'
                ? 'bg-[#FFFFFF] text-[#171410] shadow-xs'
                : 'text-[#6E6456] hover:text-[#171410]'
            }`}
          >
            Shopping Bag ({cartLines.reduce((sum, l) => sum + l.item.quantity, 0)})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('wishlist')}
            className={`min-h-[38px] text-xs font-semibold transition-colors ${
              activeTab === 'wishlist'
                ? 'bg-[#FFFFFF] text-[#171410] shadow-xs'
                : 'text-[#6E6456] hover:text-[#171410]'
            }`}
          >
            Wishlist ({wishlistProducts.length})
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          {activeTab === 'bag' ? (
            cartLines.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center text-center">
                <p className="font-display text-2xl text-[#171410]">Your bag is empty</p>
                <p className="mt-2 max-w-xs text-sm text-[#6E6456]">
                  Explore gold, silver, diamond, or imitation jewellery to view live rate-calculated
                  pricing and place your order.
                </p>
              </div>
            ) : (
              <div className="space-y-5">
                {hasRateChange && (
                  <div className="border border-[#C5A059] bg-[#FAF4E4] p-3 text-xs text-[#6B4F1B]">
                    Market rates updated since items were added. Review the updated totals below
                    before confirming your order.
                  </div>
                )}

                {cartLines.map(({ item, product, breakdown, rateChanged }) => (
                  <div
                    key={`${product.id}-${item.selectedSize ?? 'std'}`}
                    className="flex gap-4 border-b border-[#DFD8CA] pb-5"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onSelectProduct(product);
                      }}
                      className="h-20 w-24 shrink-0 overflow-hidden bg-[#EFEAE0]"
                    >
                      <JewelleryImage
                        src={product.imageUrl}
                        alt={product.name}
                        objectPosition={product.imagePosition ?? 'object-center'}
                        darkSurface={product.group === 'diamond'}
                        className="h-full w-full"
                      />
                    </button>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="truncate font-display text-lg font-semibold leading-snug text-[#171410]">
                          {product.name}
                        </h3>
                        <button
                          type="button"
                          onClick={() => onRemoveItem(product.id, item.selectedSize)}
                          aria-label={`Remove ${product.name}`}
                          className="shrink-0 p-1 text-[#7A7062] hover:text-[#171410]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <p className="text-xs text-[#6E6456]">
                        {product.purity}
                        {item.selectedSize ? ` · ${item.selectedSize}` : ''}
                        {rateChanged ? ' · Updated rate' : ''}
                      </p>

                      <div className="mt-3 flex items-center justify-between gap-2">
                        <div className="inline-flex items-center border border-[#D8CFC0] bg-white">
                          <button
                            type="button"
                            onClick={() => onUpdateQty(product.id, item.selectedSize, -1)}
                            aria-label="Decrease quantity"
                            className="flex h-7 w-7 items-center justify-center text-[#171410] hover:bg-[#EFEAE0]"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="min-w-[28px] text-center font-mono text-xs tabular-nums">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => onUpdateQty(product.id, item.selectedSize, 1)}
                            aria-label="Increase quantity"
                            className="flex h-7 w-7 items-center justify-center text-[#171410] hover:bg-[#EFEAE0]"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>

                        <p className="font-mono text-sm font-medium text-[#171410] tabular-nums">
                          {formatINR(breakdown.finalPrice * item.quantity)}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}

                {checkoutOpen && (
                  <div
                    ref={checkoutFormRef}
                    className="space-y-3 border border-[#C5A059] bg-white p-4"
                  >
                    <p className="text-xs font-semibold text-[#171410]">
                      Order Confirmation Details
                    </p>
                    <input
                      type="text"
                      value={custName}
                      onChange={(e) => {
                        setCustName(e.target.value);
                        if (errorMsg) setErrorMsg('');
                      }}
                      placeholder="Full Name *"
                      className="min-h-[38px] w-full border border-[#D8CFC0] px-3 text-xs"
                    />
                    <input
                      type="tel"
                      value={custPhone}
                      onChange={(e) => {
                        setCustPhone(e.target.value);
                        if (errorMsg) setErrorMsg('');
                      }}
                      placeholder="Mobile Number *"
                      className="min-h-[38px] w-full border border-[#D8CFC0] px-3 font-mono text-xs"
                    />
                    <textarea
                      rows={2}
                      value={custAddress}
                      onChange={(e) => {
                        setCustAddress(e.target.value);
                        if (errorMsg) setErrorMsg('');
                      }}
                      placeholder="Delivery address or 'Pickup at Store' *"
                      className="w-full border border-[#D8CFC0] p-2.5 text-xs"
                    />
                    <input
                      type="text"
                      value={custNotes}
                      onChange={(e) => setCustNotes(e.target.value)}
                      placeholder="Optional note / preferred timing"
                      className="min-h-[38px] w-full border border-[#D8CFC0] px-3 text-xs"
                    />
                  </div>
                )}
              </div>
            )
          ) : wishlistProducts.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <p className="font-display text-2xl text-[#171410]">No saved items yet</p>
              <p className="mt-2 max-w-xs text-sm text-[#6E6456]">
                Tap the heart icon on any piece to compare prices and designs later.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              {wishlistProducts.map((product) => {
                const breakdown = calculateProductPrice(product, rates);
                return (
                  <div key={product.id} className="flex gap-4 border-b border-[#DFD8CA] pb-5">
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onSelectProduct(product);
                      }}
                      className="h-20 w-24 shrink-0 overflow-hidden bg-[#EFEAE0]"
                    >
                      <JewelleryImage
                        src={product.imageUrl}
                        alt={product.name}
                        objectPosition={product.imagePosition ?? 'object-center'}
                        darkSurface={product.group === 'diamond'}
                        className="h-full w-full"
                      />
                    </button>
                    <div className="min-w-0 flex-1">
                      <h3 className="truncate font-display text-lg font-semibold text-[#171410]">
                        {product.name}
                      </h3>
                      <p className="mt-0.5 font-mono text-xs text-[#5C5449] tabular-nums">
                        {formatINR(breakdown.finalPrice)}
                      </p>
                      <div className="mt-3 flex items-center gap-4 text-xs">
                        <button
                          type="button"
                          onClick={() => onMoveWishlistToBag(product)}
                          className="font-semibold text-[#171410] underline decoration-[#C5A059] underline-offset-4"
                        >
                          Move to Bag
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemoveWishlist(product.id)}
                          className="text-[#7A7062] hover:text-[#171410]"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {activeTab === 'bag' && cartLines.length > 0 && (
          <div className="border-t border-[#D8CFC0] bg-[#FFFFFF] px-6 py-4">
            <div className="space-y-1 text-xs text-[#5C5449]">
              <div className="flex justify-between">
                <span>Subtotal (before GST)</span>
                <span className="font-mono text-[#171410] tabular-nums">{formatINR(bagSubtotal)}</span>
              </div>
              <div className="flex justify-between">
                <span>GST</span>
                <span className="font-mono text-[#171410] tabular-nums">{formatINR(bagGst)}</span>
              </div>
              <div className="flex justify-between border-t border-[#ECE6DA] pt-2 text-sm font-semibold text-[#171410]">
                <span>Total (Locked on Confirm)</span>
                <span className="font-mono text-base tabular-nums">{formatINR(bagTotal)}</span>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap gap-1.5">
              {paymentOptions.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setPaymentMethod(opt)}
                  className={`min-h-[32px] flex-1 border px-2 text-[11px] font-medium whitespace-nowrap ${
                    paymentMethod === opt
                      ? 'border-[#171410] bg-[#171410] text-[#F8F5EE]'
                      : 'border-[#DFD8CA] text-[#4F483E]'
                  }`}
                >
                  {opt === 'Confirm Payment Later' ? 'Pay Later' : opt === 'Cash on Delivery' ? 'COD' : 'Pay at Store'}
                </button>
              ))}
            </div>

            <div className="mt-3 flex flex-col gap-2">
              {errorMsg && (
                <div
                  role="alert"
                  className="border border-[#8C2B2B]/50 bg-[#FBEFEF] px-3 py-2 text-xs font-medium text-[#7B2020]"
                >
                  {errorMsg}
                </div>
              )}
              {checkoutOpen && user && (
                <p className="text-[11px] text-[#5C5449]">
                  Placing as <span className="font-medium text-[#171410]">{user.email || user.displayName}</span>
                </p>
              )}
              <button
                type="button"
                disabled={submitting}
                onClick={() => {
                  setErrorMsg('');
                  if (!checkoutOpen) {
                    setCheckoutOpen(true);
                  } else {
                    void handlePlaceOrder();
                  }
                }}
                className="min-h-[42px] w-full bg-[#0C0B09] px-5 text-xs font-semibold text-[#F8F5EE] hover:bg-[#C5A059] hover:text-[#0C0B09] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting
                  ? 'Saving Order...'
                  : !checkoutOpen
                    ? 'Place Order (Lock Today’s Rate)'
                    : user
                      ? 'Confirm & Save Order'
                      : 'Sign In to Confirm Order'}
              </button>

              <a
                href={buildWhatsAppLink(BUSINESS_INFO.primaryPhone, whatsappSummary)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[38px] w-full items-center justify-center gap-2 border border-[#171410] px-4 text-xs font-medium text-[#171410] hover:bg-[#EFEAE0]"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                Enquire on WhatsApp
              </a>
            </div>

            <div className="mt-2.5 flex items-center justify-between text-[11px] text-[#6E6456]">
              <span>Rate Date: {rates.effectiveDate}</span>
              <a
                href={buildTelLink(BUSINESS_INFO.primaryPhone)}
                className="inline-flex items-center gap-1 font-medium text-[#171410]"
              >
                <Phone className="h-3 w-3" />
                {BUSINESS_INFO.primaryPhone}
              </a>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
