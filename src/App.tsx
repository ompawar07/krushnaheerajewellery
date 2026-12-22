import { type FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowRight, Camera, MessageCircle, Phone, Search, Sparkles, Star } from 'lucide-react';
import type {
  BusinessSettings,
  CartItem,
  CategoryGroup,
  CustomerReview,
  DailyMarketRate,
  EnquiryRecord,
  JewelleryCategory,
  JewelleryProduct,
  OfflineSale,
  OrderItemSnapshot,
  OrderRecord,
  SpecialOffer,
} from './types/jewellery';
import {
  BUSINESS_INFO,
  CATEGORIES as SEED_CATEGORIES,
  CATEGORY_GROUPS,
  INITIAL_MARKET_RATES,
  NEW_TRYON_SEED_IDS,
  PRODUCTS as SEED_PRODUCTS,
  SPECIAL_OFFERS as SEED_OFFERS,
  TESTIMONIALS as SEED_REVIEWS,
} from './data/seedData';
import {
  buildTelLink,
  buildWhatsAppLink,
  calculateProductPrice,
} from './utils/pricing';
import { useAuth } from './context/AuthContext';
import { formatFriendlyFirestoreError } from './lib/firestoreErrors';
import {
  fetchActiveOffers,
  fetchApprovedReviews,
  fetchBusinessSettings,
  fetchCategories,
  fetchMarketRates,
  fetchPublishedProducts,
  submitCustomerEnquiry,
  subscribeActiveMarketRate,
  updateCustomerProfile,
} from './services/firestoreService';
import { Header } from './components/Header';
import { Hero } from './components/Hero';
import { ProductCard } from './components/ProductCard';
import { ProductDetailModal } from './components/ProductDetailModal';
import { CartDrawer } from './components/CartDrawer';
import { RateCalculatorSection } from './components/RateCalculatorSection';
import { SupportModal, type SupportTopic } from './components/SupportModal';
import { Footer } from './components/Footer';
import { JewelleryImage } from './components/JewelleryImage';
import { AccountModal } from './components/AccountModal';
import { AdminDashboard } from './components/AdminDashboard';
import { VirtualTryOnModal } from './components/VirtualTryOnModal';
import { RecommendationModal } from './components/RecommendationModal';
import { InvoiceModal } from './components/InvoiceModal';
import { PersonalAgentDrawer } from './components/PersonalAgentDrawer';
import { AIStylistSection } from './components/AIStylistSection';
import {
  DEFAULT_CUSTOMER_PROFILE,
  type CustomerStyleProfile,
} from './types/stylist';

type CatalogueTab =
  | 'featured'
  | 'new'
  | 'best'
  | 'gold'
  | 'silver'
  | 'diamond'
  | 'artificial'
  | 'all';

type SortOption = 'featured' | 'price-asc' | 'price-desc';

const STORAGE_CART_KEY = 'kh_jewellery_cart_v1';
const STORAGE_WISHLIST_KEY = 'kh_jewellery_wishlist_v1';

const TAB_OPTIONS: { id: CatalogueTab; label: string }[] = [
  { id: 'featured', label: 'Featured' },
  { id: 'new', label: 'New Arrivals' },
  { id: 'best', label: 'Best Sellers' },
  { id: 'gold', label: 'Gold' },
  { id: 'silver', label: 'Silver' },
  { id: 'diamond', label: 'Diamond' },
  { id: 'artificial', label: 'Artificial' },
  { id: 'all', label: 'All Pieces' },
];

const DEFAULT_SETTINGS: BusinessSettings = {
  businessName: BUSINESS_INFO.name,
  ownerName: BUSINESS_INFO.owner,
  primaryPhone: BUSINESS_INFO.primaryPhone,
  secondaryPhone: BUSINESS_INFO.secondaryPhone,
  additionalContact: BUSINESS_INFO.additionalContact,
  defaultGstPercent: 3,
  codEnabled: true,
  lowStockThreshold: 3,
  storeNotice: '',
};

export default function App() {
  const { user, profile, isAdmin } = useAuth();

  // Live Firestore-backed state with clean initial reference defaults
  const [rates, setRates] = useState<DailyMarketRate>(INITIAL_MARKET_RATES);
  const [products, setProducts] = useState<JewelleryProduct[]>(SEED_PRODUCTS);
  const [categories, setCategories] = useState<JewelleryCategory[]>(SEED_CATEGORIES);
  const [offers, setOffers] = useState<SpecialOffer[]>(SEED_OFFERS);
  const [reviews, setReviews] = useState<CustomerReview[]>(SEED_REVIEWS);
  const [settings, setSettings] = useState<BusinessSettings>(DEFAULT_SETTINGS);

  const [activeTab, setActiveTab] = useState<CatalogueTab>('featured');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortBy, setSortBy] = useState<SortOption>('featured');

  const [selectedProduct, setSelectedProduct] = useState<JewelleryProduct | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [cartInitialTab, setCartInitialTab] = useState<'bag' | 'wishlist'>('bag');
  const [supportTopic, setSupportTopic] = useState<SupportTopic>(null);
  const [accountOpen, setAccountOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [tryOnOpen, setTryOnOpen] = useState(false);
  const [tryOnProduct, setTryOnProduct] = useState<JewelleryProduct | null>(null);
  const [tryOnReplaceMode, setTryOnReplaceMode] = useState(false);
  const [sharedFacePhoto, setSharedFacePhoto] = useState<string | null>(null);
  const [customerStyleProfile, setCustomerStyleProfile] = useState<CustomerStyleProfile>(
    DEFAULT_CUSTOMER_PROFILE
  );
  const [finderOpen, setFinderOpen] = useState(false);
  const [agentOpen, setAgentOpen] = useState(false);
  const [agentInitialPrompt, setAgentInitialPrompt] = useState<string | null>(null);
  const [invoiceState, setInvoiceState] = useState<{
    order?: OrderRecord | null;
    orderItems?: OrderItemSnapshot[];
    offlineSale?: OfflineSale | null;
  } | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_CART_KEY);
      return saved ? (JSON.parse(saved) as CartItem[]) : [];
    } catch {
      return [];
    }
  });

  const [wishlistIds, setWishlistIds] = useState<string[]>(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_WISHLIST_KEY);
      return saved ? (JSON.parse(saved) as string[]) : [];
    } catch {
      return [];
    }
  });

  // Enquiry form
  const [enquiryName, setEnquiryName] = useState('');
  const [enquiryPhone, setEnquiryPhone] = useState('');
  const [enquirySubject, setEnquirySubject] = useState('Gold Jewellery Enquiry');
  const [enquiryMessage, setEnquiryMessage] = useState('');
  const [enquiryError, setEnquiryError] = useState('');
  const [enquirySubmitting, setEnquirySubmitting] = useState(false);
  const [enquirySubmitted, setEnquirySubmitted] = useState<EnquiryRecord | null>(null);

  const loadStorefrontFromFirestore = useCallback(async () => {
    try {
      const [liveRates, liveProducts, liveCats, liveOffers, liveReviews, liveSettings] =
        await Promise.all([
          fetchMarketRates().catch(() => []),
          fetchPublishedProducts().catch(() => []),
          fetchCategories().catch(() => []),
          fetchActiveOffers().catch(() => []),
          fetchApprovedReviews().catch(() => []),
          fetchBusinessSettings().catch(() => null),
        ]);

      const activeRate = liveRates.find((r) => r.isActive) ?? liveRates[0];
      if (activeRate) setRates(activeRate);
      if (liveProducts.length > 0) {
        const existingIds = new Set(liveProducts.map((p) => p.id));
        const missingNewItems = SEED_PRODUCTS.filter(
          (p) => NEW_TRYON_SEED_IDS.has(p.id) && !existingIds.has(p.id)
        );
        setProducts(missingNewItems.length > 0 ? [...liveProducts, ...missingNewItems] : liveProducts);
      }
      if (liveCats.length > 0) setCategories(liveCats);
      if (liveOffers.length > 0) setOffers(liveOffers);
      if (liveReviews.length > 0) setReviews(liveReviews);
      if (liveSettings) setSettings(liveSettings);
    } catch {
      // Keep storefront functional with initial reference values
    }
  }, []);

  useEffect(() => {
    void loadStorefrontFromFirestore();
  }, [loadStorefrontFromFirestore]);

  // Real-time sync: whenever admin saves a new daily rate, all open pages recalculate immediately
  useEffect(() => {
    const unsubscribe = subscribeActiveMarketRate((activeRate) => {
      setRates(activeRate);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (profile?.wishlistIds && profile.wishlistIds.length > 0 && wishlistIds.length === 0) {
      setWishlistIds(profile.wishlistIds);
    }
  }, [profile, wishlistIds.length]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_CART_KEY, JSON.stringify(cart));
    } catch {
      // Ignore storage errors
    }
  }, [cart]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_WISHLIST_KEY, JSON.stringify(wishlistIds));
    } catch {
      // Ignore storage errors
    }
  }, [wishlistIds]);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 2600);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  const totalCartItems = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart]
  );

  const activeGroupForSubcategories: CategoryGroup | null =
    activeTab === 'gold' ||
    activeTab === 'silver' ||
    activeTab === 'diamond' ||
    activeTab === 'artificial'
      ? activeTab
      : null;

  const visibleSubCategories = useMemo(() => {
    if (!activeGroupForSubcategories) return [];
    return categories.filter((cat) => cat.group === activeGroupForSubcategories);
  }, [activeGroupForSubcategories, categories]);

  const filteredProducts = useMemo(() => {
    const queryText = searchQuery.trim().toLowerCase();

    const list = products.filter((product) => {
      if (!product.published) return false;
      if (activeTab === 'featured' && !product.featured) return false;
      if (activeTab === 'new' && !product.newArrival) return false;
      if (activeTab === 'best' && !product.bestSeller) return false;
      if (
        (activeTab === 'gold' ||
          activeTab === 'silver' ||
          activeTab === 'diamond' ||
          activeTab === 'artificial') &&
        product.group !== activeTab
      ) {
        return false;
      }
      if (selectedCategoryId !== 'all' && product.categoryId !== selectedCategoryId) {
        return false;
      }
      if (queryText.length > 0) {
        const haystack = [
          product.name,
          product.sku,
          product.categoryName,
          product.purity,
          product.occasionTags.join(' '),
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(queryText)) return false;
      }
      return true;
    });

    if (sortBy === 'price-asc') {
      return [...list].sort(
        (a, b) =>
          calculateProductPrice(a, rates).finalPrice -
          calculateProductPrice(b, rates).finalPrice
      );
    }
    if (sortBy === 'price-desc') {
      return [...list].sort(
        (a, b) =>
          calculateProductPrice(b, rates).finalPrice -
          calculateProductPrice(a, rates).finalPrice
      );
    }
    return list;
  }, [products, activeTab, selectedCategoryId, searchQuery, sortBy, rates]);

  const scrollToSection = (sectionId: string) => {
    const el = document.getElementById(sectionId);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleSelectGroup = (group: CategoryGroup) => {
    setActiveTab(group);
    setSelectedCategoryId('all');
    setSearchQuery('');
    scrollToSection('catalogue');
  };

  const handleAddToCart = (product: JewelleryProduct, size?: string) => {
    const chosenSize = size ?? product.sizes[0] ?? 'Standard';
    const quotedPrice = calculateProductPrice(product, rates).finalPrice;
    setCart((prev) => {
      const existingIndex = prev.findIndex(
        (item) => item.productId === product.id && item.selectedSize === chosenSize
      );
      if (existingIndex >= 0) {
        const next = [...prev];
        next[existingIndex] = {
          ...next[existingIndex],
          quantity: next[existingIndex].quantity + 1,
          quotedUnitPrice: quotedPrice,
          quotedRateDate: rates.effectiveDate,
        };
        return next;
      }
      return [
        ...prev,
        {
          productId: product.id,
          quantity: 1,
          selectedSize: chosenSize,
          quotedUnitPrice: quotedPrice,
          quotedRateDate: rates.effectiveDate,
        },
      ];
    });
    setToastMessage(`Added ${product.name} to bag`);
  };

  const handleUpdateQty = (
    productId: string,
    selectedSize: string | undefined,
    delta: number
  ) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.productId === productId && item.selectedSize === selectedSize) {
            return { ...item, quantity: item.quantity + delta };
          }
          return item;
        })
        .filter((item) => item.quantity > 0)
    );
  };

  const handleRemoveItem = (productId: string, selectedSize: string | undefined) => {
    setCart((prev) =>
      prev.filter(
        (item) => !(item.productId === productId && item.selectedSize === selectedSize)
      )
    );
  };

  const handleToggleWishlist = (productId: string) => {
    setWishlistIds((prev) => {
      const exists = prev.includes(productId);
      const next = exists ? prev.filter((id) => id !== productId) : [...prev, productId];
      const product = products.find((p) => p.id === productId);
      setToastMessage(
        exists
          ? `Removed ${product?.name ?? 'item'} from wishlist`
          : `Saved ${product?.name ?? 'item'} to wishlist`
      );
      if (user) {
        void updateCustomerProfile(user.uid, { wishlistIds: next }).catch(() => {});
      }
      return next;
    });
  };

  const handleMoveWishlistToBag = (product: JewelleryProduct) => {
    handleAddToCart(product, product.sizes[0]);
    const next = wishlistIds.filter((id) => id !== product.id);
    setWishlistIds(next);
    if (user) {
      void updateCustomerProfile(user.uid, { wishlistIds: next }).catch(() => {});
    }
  };

  const handleEnquirySubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmedName = enquiryName.trim();
    const trimmedPhone = enquiryPhone.replace(/\D/g, '');
    const trimmedMsg = enquiryMessage.trim();

    if (trimmedName.length < 2) {
      setEnquiryError('Please enter your full name.');
      return;
    }
    if (trimmedPhone.length < 10) {
      setEnquiryError('Please enter a valid 10-digit mobile number.');
      return;
    }
    if (trimmedMsg.length < 8) {
      setEnquiryError('Please share a brief note about your enquiry.');
      return;
    }

    setEnquiryError('');
    setEnquirySubmitting(true);
    try {
      const saved = await submitCustomerEnquiry({
        name: trimmedName,
        phone: trimmedPhone,
        subject: enquirySubject,
        message: trimmedMsg,
      });
      setEnquirySubmitted(saved);
      setEnquiryName('');
      setEnquiryPhone('');
      setEnquiryMessage('');
    } catch (err) {
      setEnquiryError(formatFriendlyFirestoreError(err));
    } finally {
      setEnquirySubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8F5EE] text-[#171410]">
      <Header
        cartCount={totalCartItems}
        wishlistCount={wishlistIds.length}
        isSignedIn={Boolean(user)}
        isAdmin={isAdmin}
        onOpenCart={(tab = 'bag') => {
          setCartInitialTab(tab);
          setCartOpen(true);
        }}
        onOpenAccount={() => setAccountOpen(true)}
        onOpenTryOn={() => {
          setTryOnProduct(null);
          setTryOnOpen(true);
        }}
        onOpenAdmin={() => setAdminOpen(true)}
        onNavigateSection={scrollToSection}
      />

      <main className="print:hidden">
        {settings.storeNotice && (
          <div className="border-b border-[#C5A059]/40 bg-[#1B1711] px-4 py-2 text-center text-xs text-[#E2C78B]">
            {settings.storeNotice}
          </div>
        )}

        <Hero
          rates={rates}
          onExploreCatalogue={() => scrollToSection('catalogue')}
          onViewRates={() => scrollToSection('rates')}
        />

        {/* Collections */}
        <section id="collections" className="py-20 lg:py-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-10">
            <div className="flex flex-col items-start justify-between gap-4 border-b border-[#DFD8CA] pb-6 sm:flex-row sm:items-end">
              <div>
                <p className="text-xs font-medium tracking-[0.14em] text-[#8E6A26]">
                  House Collections
                </p>
                <h2 className="mt-2 font-display text-3xl font-medium text-[#171410] sm:text-4xl">
                  Four pillars of adornment
                </h2>
              </div>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => scrollToSection('ai-stylist')}
                  className="inline-flex min-h-[40px] items-center gap-1.5 bg-[#0C0B09] px-4 text-xs font-semibold text-[#F8F5EE] hover:bg-[#C5A059] hover:text-[#0C0B09]"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  AI Stylist
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTryOnProduct(null);
                    setTryOnReplaceMode(false);
                    setTryOnOpen(true);
                  }}
                  className="inline-flex min-h-[40px] items-center gap-1.5 border border-[#171410] px-4 text-xs font-semibold text-[#171410] hover:bg-[#171410] hover:text-[#F8F5EE]"
                >
                  <Camera className="h-3.5 w-3.5" />
                  Virtual Try-On
                </button>
                <button
                  type="button"
                  onClick={() => setFinderOpen(true)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 border border-[#C5A059] px-4 text-xs font-semibold text-[#8E6A26] hover:bg-[#EFEAE0]"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Jewellery Finder
                </button>
              </div>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {CATEGORY_GROUPS.map((group) => {
                const count = categories.filter((c) => c.group === group.id).length;
                return (
                  <button
                    key={group.id}
                    type="button"
                    onClick={() => handleSelectGroup(group.id)}
                    className="group flex h-full flex-col border border-[#E4DDD0] bg-[#FFFFFF] text-left transition-transform duration-200 hover:-translate-y-0.5"
                  >
                    <div className="aspect-[4/3] w-full overflow-hidden bg-[#EFEAE0]">
                      <JewelleryImage
                        src={group.imageUrl}
                        alt={group.label}
                        darkSurface={group.id === 'diamond'}
                        className="h-full w-full group-hover:scale-[1.03]"
                      />
                    </div>
                    <div className="flex flex-1 flex-col p-5">
                      <p className="text-xs text-[#7A7062] tabular-nums">{count} sub-categories</p>
                      <h3 className="mt-1 font-display text-2xl font-semibold text-[#171410] group-hover:text-[#8E6A26]">
                        {group.label}
                      </h3>
                      <p className="mt-1.5 text-xs leading-relaxed text-[#5C5449]">
                        {group.subtitle}
                      </p>
                      <span className="mt-auto inline-flex items-center gap-1.5 pt-4 text-xs font-semibold text-[#171410]">
                        Browse
                        <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        <AIStylistSection
          products={products}
          rates={rates}
          wishlistIds={wishlistIds}
          sharedFacePhoto={sharedFacePhoto}
          onSharedFacePhotoChange={setSharedFacePhoto}
          profile={customerStyleProfile}
          onProfileChange={setCustomerStyleProfile}
          onTryVirtually={(item) => {
            setTryOnProduct(item);
            setTryOnReplaceMode(true);
            setTryOnOpen(true);
          }}
          onViewProduct={setSelectedProduct}
          onToggleWishlist={handleToggleWishlist}
        />

        {/* Catalogue */}
        <section id="catalogue" className="border-t border-[#DFD8CA] bg-[#F3EEE4] py-20 lg:py-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-10">
            <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
              <div>
                <p className="text-xs font-medium tracking-[0.14em] text-[#8E6A26]">
                  Live-Priced Catalogue
                </p>
                <h2 className="mt-2 font-display text-3xl font-medium text-[#171410] sm:text-4xl">
                  Curated designs
                </h2>
              </div>

              <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
                <div className="relative flex-1 sm:w-64">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7A7062]" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search name, SKU, occasion..."
                    aria-label="Search jewellery catalogue"
                    className="min-h-[42px] w-full border border-[#D8CFC0] bg-[#FFFFFF] pl-9 pr-3 text-sm focus:border-[#C5A059] focus:outline-none"
                  />
                </div>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortOption)}
                  aria-label="Sort jewellery"
                  className="min-h-[42px] border border-[#D8CFC0] bg-[#FFFFFF] px-3 text-sm focus:border-[#C5A059] focus:outline-none"
                >
                  <option value="featured">Sort: Featured</option>
                  <option value="price-asc">Price: Low to High</option>
                  <option value="price-desc">Price: High to Low</option>
                </select>
              </div>
            </div>

            <div className="mt-8 flex flex-wrap gap-1.5 border-b border-[#DFD8CA] pb-4" role="tablist">
              {TAB_OPTIONS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === tab.id}
                  onClick={() => {
                    setActiveTab(tab.id);
                    setSelectedCategoryId('all');
                  }}
                  className={`min-h-[38px] border px-4 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 ${
                    activeTab === tab.id
                      ? 'border-[#0C0B09] bg-[#0C0B09] text-[#F8F5EE]'
                      : 'border-[#D8CFC0] bg-[#FFFFFF] text-[#4F483E] hover:border-[#C5A059]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {visibleSubCategories.length > 0 && (
              <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
                <button
                  type="button"
                  onClick={() => setSelectedCategoryId('all')}
                  className={`border-b pb-0.5 whitespace-nowrap ${
                    selectedCategoryId === 'all'
                      ? 'border-[#171410] font-semibold text-[#171410]'
                      : 'border-transparent text-[#6E6456] hover:text-[#171410]'
                  }`}
                >
                  All {activeGroupForSubcategories} categories
                </button>
                {visibleSubCategories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategoryId(cat.id)}
                    className={`border-b pb-0.5 whitespace-nowrap ${
                      selectedCategoryId === cat.id
                        ? 'border-[#171410] font-semibold text-[#171410]'
                        : 'border-transparent text-[#6E6456] hover:text-[#171410]'
                    }`}
                  >
                    {cat.name}
                  </button>
                ))}
              </div>
            )}

            {filteredProducts.length === 0 ? (
              <div className="mt-12 border border-[#DFD8CA] bg-[#FFFFFF] px-6 py-16 text-center">
                <p className="font-display text-2xl text-[#171410]">
                  No pieces match your current filter
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('all');
                    setSelectedCategoryId('all');
                    setSearchQuery('');
                  }}
                  className="mt-6 min-h-[40px] border border-[#171410] px-5 text-xs font-semibold hover:bg-[#171410] hover:text-[#F8F5EE]"
                >
                  Show All Pieces
                </button>
              </div>
            ) : (
              <div className="mt-10 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 lg:gap-8">
                {filteredProducts.map((product) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    rates={rates}
                    isWishlisted={wishlistIds.includes(product.id)}
                    onSelect={setSelectedProduct}
                    onQuickAdd={(item) => handleAddToCart(item)}
                    onToggleWishlist={handleToggleWishlist}
                  />
                ))}
              </div>
            )}
          </div>
        </section>

        <RateCalculatorSection rates={rates} />

        {/* Offers & Testimonials */}
        <section className="py-20 lg:py-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-10">
            <div className="border-b border-[#DFD8CA] pb-16">
              <p className="text-xs font-medium tracking-[0.14em] text-[#8E6A26]">
                House Commitments &amp; Offers
              </p>
              <div className="mt-6 grid grid-cols-1 gap-8 md:grid-cols-3">
                {offers.map((offer, idx) => (
                  <div key={offer.id} className="flex flex-col border-t border-[#C5A059] pt-5">
                    <p className="font-mono text-xs text-[#8E6A26]">0{idx + 1}.</p>
                    <h3 className="mt-2 font-display text-2xl font-semibold leading-snug text-[#171410]">
                      {offer.title}
                    </h3>
                    <p className="mt-2.5 text-sm leading-relaxed text-[#524B41]">{offer.subtitle}</p>
                    <p className="mt-auto pt-4 text-xs text-[#7A7062]">{offer.terms}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-16">
              <p className="text-xs font-medium tracking-[0.14em] text-[#8E6A26]">Client Notes</p>
              <h2 className="mt-2 font-display text-3xl font-medium text-[#171410] sm:text-4xl">
                Trusted by families across generations
              </h2>
              <div className="mt-10 grid grid-cols-1 gap-8 md:grid-cols-3">
                {reviews.map((review) => (
                  <figure key={review.id} className="flex h-full flex-col border border-[#E4DDD0] bg-[#FFFFFF] p-6">
                    <div className="flex items-center gap-1 text-[#C5A059]">
                      {Array.from({ length: Math.min(5, Math.max(1, review.rating)) }).map((_, i) => (
                        <Star key={i} className="h-3.5 w-3.5 fill-current" strokeWidth={1.5} />
                      ))}
                    </div>
                    <blockquote className="mt-4 text-sm leading-[1.7] text-[#3B352D]">
                      “{review.comment}”
                    </blockquote>
                    <figcaption className="mt-auto border-t border-[#ECE6DA] pt-4 text-xs">
                      <p className="font-semibold text-[#171410]">{review.customerName}</p>
                      <p className="mt-0.5 text-[#7A7062]">
                        {review.purchaseLabel} · {review.dateLabel}
                      </p>
                    </figcaption>
                  </figure>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* About & Contact */}
        <section id="about" className="border-t border-[#DFD8CA] bg-[#EFEAE0] py-20 lg:py-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-10">
            <div className="grid grid-cols-1 gap-14 lg:grid-cols-12 lg:gap-16">
              <div id="contact" className="lg:col-span-5">
                <p className="text-xs font-medium tracking-[0.14em] text-[#8E6A26]">
                  About &amp; Direct Assistance
                </p>
                <h2 className="mt-2 font-display text-3xl font-medium leading-tight sm:text-4xl [text-wrap:balance]">
                  Personal service backed by transparent billing
                </h2>
                <p className="mt-4 text-sm leading-[1.75] text-[#4F483E]">
                  Led by <strong className="font-semibold text-[#171410]">{BUSINESS_INFO.owner}</strong>,
                  KrushnaHeera Jewellery brings together gold, silver, diamond, and bridal artificial
                  collections priced openly on daily rates.
                </p>

                <dl className="mt-8 space-y-4 border-t border-[#D8CFC0] pt-6 text-sm">
                  <div className="flex items-baseline justify-between gap-4 border-b border-[#DFD8CA] pb-3">
                    <dt className="text-xs text-[#6E6456]">Owners</dt>
                    <dd className="text-right font-medium">{BUSINESS_INFO.owner}</dd>
                  </div>
                  <div className="flex items-baseline justify-between gap-4 border-b border-[#DFD8CA] pb-3">
                    <dt className="text-xs text-[#6E6456]">Primary Phone</dt>
                    <dd className="font-mono tabular-nums">
                      <a href={buildTelLink(BUSINESS_INFO.primaryPhone)} className="underline decoration-[#C5A059] underline-offset-4">
                        {BUSINESS_INFO.primaryPhone}
                      </a>
                    </dd>
                  </div>
                  <div className="flex items-baseline justify-between gap-4">
                    <dt className="text-xs text-[#6E6456]">Alternate Phone</dt>
                    <dd className="font-mono tabular-nums">
                      <a href={buildTelLink(BUSINESS_INFO.secondaryPhone)} className="underline decoration-[#C5A059] underline-offset-4">
                        {BUSINESS_INFO.secondaryPhone}
                      </a>
                    </dd>
                  </div>
                </dl>

                <div className="mt-7 flex flex-wrap gap-3">
                  <a
                    href={buildTelLink(BUSINESS_INFO.primaryPhone)}
                    className="inline-flex min-h-[44px] items-center gap-2 bg-[#0C0B09] px-5 text-sm font-semibold text-[#F8F5EE] hover:bg-[#C5A059] hover:text-[#0C0B09]"
                  >
                    <Phone className="h-4 w-4" />
                    Call Now
                  </a>
                  <a
                    href={buildWhatsAppLink(BUSINESS_INFO.primaryPhone, 'Hello KrushnaHeera Jewellery, I would like to enquire about your designs.')}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[44px] items-center gap-2 border border-[#171410] px-5 text-sm font-semibold hover:bg-[#171410] hover:text-[#F8F5EE]"
                  >
                    <MessageCircle className="h-4 w-4" />
                    WhatsApp Us
                  </a>
                </div>
              </div>

              <div className="border border-[#DFD8CA] bg-[#FFFFFF] p-6 sm:p-8 lg:col-span-7">
                <h3 className="font-display text-2xl font-semibold">Send an Enquiry</h3>
                {enquirySubmitted ? (
                  <div className="mt-6 border border-[#C5A059] bg-[#F8F5EE] p-5">
                    <p className="font-display text-xl font-semibold">
                      Enquiry Recorded ({enquirySubmitted.enquiryCode || enquirySubmitted.id})
                    </p>
                    <p className="mt-2 text-sm text-[#4F483E]">
                      Thank you, {enquirySubmitted.name}. For immediate response from{' '}
                      {BUSINESS_INFO.owner}, send your enquiry on WhatsApp.
                    </p>
                    <div className="mt-4 flex flex-wrap gap-3">
                      <a
                        href={buildWhatsAppLink(
                          BUSINESS_INFO.primaryPhone,
                          `Hello KrushnaHeera Jewellery (${enquirySubmitted.enquiryCode || enquirySubmitted.id})\nName: ${enquirySubmitted.name}\nPhone: ${enquirySubmitted.phone}\nTopic: ${enquirySubmitted.subject}\nMessage: ${enquirySubmitted.message}`
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[40px] items-center gap-2 bg-[#0C0B09] px-5 text-xs font-semibold text-[#F8F5EE]"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        Send via WhatsApp
                      </a>
                      <button
                        type="button"
                        onClick={() => setEnquirySubmitted(null)}
                        className="min-h-[40px] border border-[#D8CFC0] px-4 text-xs"
                      >
                        New Enquiry
                      </button>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={handleEnquirySubmit} className="mt-6 space-y-4" noValidate>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <label className="block text-xs font-medium text-[#4F483E]">
                        Full Name
                        <input
                          type="text"
                          value={enquiryName}
                          onChange={(e) => setEnquiryName(e.target.value)}
                          placeholder="Your name"
                          className="mt-1.5 min-h-[42px] w-full border border-[#D8CFC0] bg-[#FAF8F4] px-3 text-sm"
                        />
                      </label>
                      <label className="block text-xs font-medium text-[#4F483E]">
                        Mobile Number
                        <input
                          type="tel"
                          value={enquiryPhone}
                          onChange={(e) => setEnquiryPhone(e.target.value)}
                          placeholder="10-digit mobile number"
                          className="mt-1.5 min-h-[42px] w-full border border-[#D8CFC0] bg-[#FAF8F4] px-3 font-mono text-sm tabular-nums"
                        />
                      </label>
                    </div>
                    <label className="block text-xs font-medium text-[#4F483E]">
                      Subject
                      <select
                        value={enquirySubject}
                        onChange={(e) => setEnquirySubject(e.target.value)}
                        className="mt-1.5 min-h-[42px] w-full border border-[#D8CFC0] bg-[#FAF8F4] px-3 text-sm"
                      >
                        <option>Gold Jewellery Enquiry</option>
                        <option>Silver Jewellery &amp; Pooja Items</option>
                        <option>Diamond Solitaire Enquiry</option>
                        <option>Artificial Bridal Jewellery</option>
                        <option>Order Confirmation / Support</option>
                      </select>
                    </label>
                    <label className="block text-xs font-medium text-[#4F483E]">
                      Message
                      <textarea
                        rows={4}
                        value={enquiryMessage}
                        onChange={(e) => setEnquiryMessage(e.target.value)}
                        placeholder="Share preferred design, approximate weight, or questions..."
                        className="mt-1.5 w-full resize-none border border-[#D8CFC0] bg-[#FAF8F4] p-3 text-sm"
                      />
                    </label>
                    {enquiryError && <p className="text-xs font-medium text-[#8C2B2B]">{enquiryError}</p>}
                    <button
                      type="submit"
                      disabled={enquirySubmitting}
                      className="min-h-[44px] bg-[#0C0B09] px-7 text-sm font-semibold text-[#F8F5EE] hover:bg-[#C5A059] hover:text-[#0C0B09]"
                    >
                      {enquirySubmitting ? 'Submitting...' : 'Submit Enquiry'}
                    </button>
                  </form>
                )}
              </div>
            </div>
          </div>
        </section>
      </main>

      <Footer
        isAdmin={isAdmin}
        onSelectGroup={handleSelectGroup}
        onOpenSupport={setSupportTopic}
        onOpenTryOn={() => {
          setTryOnProduct(null);
          setTryOnOpen(true);
        }}
        onOpenFinder={() => setFinderOpen(true)}
        onOpenAccount={() => setAccountOpen(true)}
        onOpenAdmin={() => setAdminOpen(true)}
        onNavigateSection={scrollToSection}
      />

      <ProductDetailModal
        product={selectedProduct}
        rates={rates}
        isWishlisted={selectedProduct ? wishlistIds.includes(selectedProduct.id) : false}
        onClose={() => setSelectedProduct(null)}
        onAddToCart={(item, size) => handleAddToCart(item, size)}
        onToggleWishlist={handleToggleWishlist}
        onTryOnProduct={(item) => {
          setSelectedProduct(null);
          setTryOnProduct(item);
          setTryOnOpen(true);
        }}
      />

      <CartDrawer
        open={cartOpen}
        initialTab={cartInitialTab}
        cart={cart}
        wishlistIds={wishlistIds}
        products={products}
        rates={rates}
        settings={settings}
        onClose={() => setCartOpen(false)}
        onUpdateQty={handleUpdateQty}
        onRemoveItem={handleRemoveItem}
        onClearCart={() => setCart([])}
        onMoveWishlistToBag={handleMoveWishlistToBag}
        onRemoveWishlist={handleToggleWishlist}
        onSelectProduct={setSelectedProduct}
        onOpenAccount={() => setAccountOpen(true)}
        onOrderConfirmed={(order, items) => {
          setToastMessage(`Order ${order.orderNumber} confirmed with locked rate`);
          setInvoiceState({ order, orderItems: items });
        }}
      />

      <AccountModal
        open={accountOpen}
        onClose={() => setAccountOpen(false)}
        onOpenAdmin={() => setAdminOpen(true)}
        onViewInvoice={(order, orderItems) => setInvoiceState({ order, orderItems })}
      />

      <AdminDashboard
        open={adminOpen}
        activeRateFallback={rates}
        initialSettings={settings}
        onClose={() => setAdminOpen(false)}
        onDataChanged={loadStorefrontFromFirestore}
        onPrintOrder={(order, orderItems) => setInvoiceState({ order, orderItems })}
        onPrintOfflineReceipt={(offlineSale) => setInvoiceState({ offlineSale })}
      />

      <VirtualTryOnModal
        open={tryOnOpen}
        products={products}
        rates={rates}
        initialProductId={tryOnProduct?.id ?? null}
        sharedPhotoDataUrl={sharedFacePhoto}
        onSharedPhotoChange={setSharedFacePhoto}
        replaceOnInitialProduct={tryOnReplaceMode}
        onClose={() => {
          setTryOnOpen(false);
          setTryOnProduct(null);
          setTryOnReplaceMode(false);
        }}
        onAddToCart={(item, size) => handleAddToCart(item, size)}
        onAskAgent={(promptText) => {
          setAgentInitialPrompt(promptText);
          setAgentOpen(true);
        }}
      />

      <RecommendationModal
        open={finderOpen}
        products={products}
        rates={rates}
        onClose={() => setFinderOpen(false)}
        onSelectProduct={setSelectedProduct}
        onTryOnProduct={(item) => {
          setTryOnProduct(item);
          setTryOnReplaceMode(true);
          setTryOnOpen(true);
        }}
      />

      <PersonalAgentDrawer
        open={agentOpen}
        products={products}
        rates={rates}
        categories={categories}
        offers={offers}
        reviews={reviews}
        settings={settings}
        customerProfile={customerStyleProfile}
        initialPrompt={agentInitialPrompt}
        onClearInitialPrompt={() => setAgentInitialPrompt(null)}
        onClose={() => setAgentOpen(false)}
        onSelectProduct={setSelectedProduct}
        onTryOnProduct={(item) => {
          setTryOnProduct(item);
          setTryOnReplaceMode(true);
          setTryOnOpen(true);
        }}
        onAddToCart={(item, size) => handleAddToCart(item, size)}
      />

      <SupportModal topic={supportTopic} onClose={() => setSupportTopic(null)} />

      <InvoiceModal
        order={invoiceState?.order}
        orderItems={invoiceState?.orderItems}
        offlineSale={invoiceState?.offlineSale}
        onClose={() => setInvoiceState(null)}
      />

      {/* Unobtrusive Personal Agent Launcher */}
      {!agentOpen && !tryOnOpen && !adminOpen && (
        <button
          type="button"
          onClick={() => setAgentOpen(true)}
          aria-label="Open Meera Personal Jewellery Agent"
          className="fixed bottom-5 right-5 z-40 inline-flex min-h-[46px] items-center gap-2 border border-[#C5A059] bg-[#0C0B09] px-4 py-2.5 text-xs font-semibold tracking-[0.04em] text-[#F8F5EE] shadow-xl transition-colors hover:bg-[#C5A059] hover:text-[#0C0B09] print:hidden"
        >
          <Sparkles className="h-4 w-4 text-[#C5A059]" />
          <span>Personal Agent</span>
        </button>
      )}

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 right-5 z-50 border border-[#C5A059] bg-[#0C0B09] px-5 py-3 text-xs font-medium text-[#F8F5EE] shadow-lg print:hidden"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}
