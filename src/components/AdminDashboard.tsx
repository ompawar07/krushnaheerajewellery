import { type FormEvent, useCallback, useEffect, useState } from 'react';
import {
  Database,
  Download,
  Plus,
  Printer,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  adjustProductStockAdmin,
  deleteCategoryAdmin,
  deleteOfferAdmin,
  deleteProductAdmin,
  deleteReviewAdmin,
  fetchAllOffersAdmin,
  fetchAllOrderItemsAdmin,
  fetchAllOrdersAdmin,
  fetchAllProductsAdmin,
  fetchAllReviewsAdmin,
  fetchAllUsersAdmin,
  fetchCategories,
  fetchEnquiriesAdmin,
  fetchInventoryLogsAdmin,
  fetchMarketRates,
  fetchOfflineSalesAdmin,
  recordOfflineSaleAdmin,
  saveBusinessSettingsAdmin,
  saveCategoryAdmin,
  saveDailyMarketRate,
  saveOfferAdmin,
  saveProductAdmin,
  seedInitialStoreData,
  updateOrderStatusAdmin,
  updateReviewApprovalAdmin,
} from '../services/firestoreService';
import type {
  BusinessSettings,
  CategoryGroup,
  CustomerReview,
  DailyMarketRate,
  EnquiryRecord,
  InventoryLog,
  JewelleryCategory,
  JewelleryProduct,
  MakingChargeType,
  MetalPurity,
  MetalType,
  OfflinePaymentMethod,
  OfflineSale,
  OrderItemSnapshot,
  OrderRecord,
  OrderStatus,
  PaymentStatus,
  SpecialOffer,
  UserProfile,
} from '../types/jewellery';
import { calculatePriceBreakdown, calculateProductPrice, formatGrams, formatINR } from '../utils/pricing';
import { formatFriendlyFirestoreError } from '../lib/firestoreErrors';
import { BUSINESS_INFO } from '../data/seedData';

type AdminSection =
  | 'dashboard'
  | 'rates'
  | 'products'
  | 'categories'
  | 'calculator'
  | 'inventory'
  | 'customers'
  | 'orders'
  | 'offline'
  | 'reports'
  | 'offers'
  | 'reviews'
  | 'settings'
  | 'profile';

const SECTIONS: { id: AdminSection; label: string }[] = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'rates', label: 'Daily Market Rates' },
  { id: 'products', label: 'Products' },
  { id: 'categories', label: 'Categories' },
  { id: 'calculator', label: 'Price Calculator' },
  { id: 'inventory', label: 'Inventory' },
  { id: 'customers', label: 'Customers & Enquiries' },
  { id: 'orders', label: 'Online Orders' },
  { id: 'offline', label: 'Offline Sales' },
  { id: 'reports', label: 'Sales Reports' },
  { id: 'offers', label: 'Offers' },
  { id: 'reviews', label: 'Reviews' },
  { id: 'settings', label: 'Business Settings' },
  { id: 'profile', label: 'Admin Profile' },
];

const ORDER_STATUSES: OrderStatus[] = [
  'Pending Confirmation',
  'Confirmed',
  'Processing',
  'Ready for Dispatch',
  'Shipped',
  'Delivered',
  'Cancelled',
];

interface AdminDashboardProps {
  open: boolean;
  activeRateFallback: DailyMarketRate;
  initialSettings: BusinessSettings;
  onClose: () => void;
  onDataChanged: () => Promise<void>;
  onPrintOrder: (order: OrderRecord, items: OrderItemSnapshot[]) => void;
  onPrintOfflineReceipt: (sale: OfflineSale) => void;
}

export function AdminDashboard({
  open,
  activeRateFallback,
  initialSettings,
  onClose,
  onDataChanged,
  onPrintOrder,
  onPrintOfflineReceipt,
}: AdminDashboardProps) {
  const { user, isAdmin } = useAuth();
  const [section, setSection] = useState<AdminSection>('dashboard');
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  // Live Firestore collections
  const [ratesHistory, setRatesHistory] = useState<DailyMarketRate[]>([]);
  const [products, setProducts] = useState<JewelleryProduct[]>([]);
  const [categories, setCategories] = useState<JewelleryCategory[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [orderItems, setOrderItems] = useState<OrderItemSnapshot[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [enquiries, setEnquiries] = useState<EnquiryRecord[]>([]);
  const [offlineSales, setOfflineSales] = useState<OfflineSale[]>([]);
  const [inventoryLogs, setInventoryLogs] = useState<InventoryLog[]>([]);
  const [offers, setOffers] = useState<SpecialOffer[]>([]);
  const [reviews, setReviews] = useState<CustomerReview[]>([]);
  const [settings, setSettings] = useState<BusinessSettings>(initialSettings);

  // Market rate form
  const [r24, setR24] = useState(String(activeRateFallback.gold24kPerGram));
  const [r22, setR22] = useState(String(activeRateFallback.gold22kPerGram));
  const [r18, setR18] = useState(String(activeRateFallback.gold18kPerGram));
  const [rSilver, setRSilver] = useState(String(activeRateFallback.silverPerGram));
  const [rDate, setRDate] = useState(
    new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
  );
  const [rTime, setRTime] = useState('10:30 AM IST');
  const [rNotes, setRNotes] = useState('');

  // Product editor state
  const [editingProduct, setEditingProduct] = useState<JewelleryProduct>({
    id: '',
    sku: '',
    name: '',
    group: 'gold',
    categoryId: 'cat-gold-necklaces',
    categoryName: 'Gold Necklaces',
    metalType: 'GOLD',
    purity: '22K',
    grossWeightGrams: 10,
    netWeightGrams: 10,
    stoneWeightGrams: 0,
    basePrice: 0,
    makingChargeType: 'PERCENT',
    makingChargeValue: 10,
    stoneCharges: 0,
    otherCharges: 0,
    gstRatePercent: 3,
    stockQuantity: 1,
    sizes: ['Standard'],
    occasionTags: ['Wedding', 'Traditional'],
    imageUrl: '/src/assets/images/gold_necklace_kundan_1797782055705.jpg',
    description: '',
    craftsmanshipNote: '',
    featured: false,
    newArrival: true,
    bestSeller: false,
    published: true,
  });

  // Category form
  const [catName, setCatName] = useState('');
  const [catGroup, setCatGroup] = useState<CategoryGroup>('gold');
  const [catDesc, setCatDesc] = useState('');

  // Offer form
  const [offTitle, setOffTitle] = useState('');
  const [offSubtitle, setOffSubtitle] = useState('');
  const [offTerms, setOffTerms] = useState('');
  const [offGroup, setOffGroup] = useState<CategoryGroup | 'all'>('all');

  // Offline sale form
  const [offCustName, setOffCustName] = useState('');
  const [offCustPhone, setOffCustPhone] = useState('');
  const [offProductId, setOffProductId] = useState('');
  const [offPaymentMethod, setOffPaymentMethod] = useState<OfflinePaymentMethod>('Cash');

  const activeRate =
    ratesHistory.find((r) => r.isActive) ?? ratesHistory[0] ?? activeRateFallback;

  const loadAll = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    setError('');
    try {
      const results = await Promise.allSettled([
        fetchMarketRates(),
        fetchAllProductsAdmin(),
        fetchCategories(),
        fetchAllOrdersAdmin(),
        fetchAllOrderItemsAdmin(),
        fetchAllUsersAdmin(),
        fetchEnquiriesAdmin(),
        fetchOfflineSalesAdmin(),
        fetchInventoryLogsAdmin(),
        fetchAllOffersAdmin(),
        fetchAllReviewsAdmin(),
      ]);

      const failures: string[] = [];
      const read = <T,>(idx: number, label: string, fallback: T): T => {
        const res = results[idx];
        if (res.status === 'fulfilled') return res.value as T;
        failures.push(`${label}: ${formatFriendlyFirestoreError(res.reason)}`);
        return fallback;
      };

      const r = read(0, 'Rates', [] as DailyMarketRate[]);
      const p = read(1, 'Products', [] as JewelleryProduct[]);
      const c = read(2, 'Categories', [] as JewelleryCategory[]);
      const o = read(3, 'Orders', [] as OrderRecord[]);
      const oi = read(4, 'Order Items', [] as OrderItemSnapshot[]);
      const u = read(5, 'Customers', [] as UserProfile[]);
      const e = read(6, 'Enquiries', [] as EnquiryRecord[]);
      const off = read(7, 'Offline Sales', [] as OfflineSale[]);
      const inv = read(8, 'Inventory', [] as InventoryLog[]);
      const ofr = read(9, 'Offers', [] as SpecialOffer[]);
      const rev = read(10, 'Reviews', [] as CustomerReview[]);

      setRatesHistory(r);
      setProducts(p);
      setCategories(c);
      setOrders(o);
      setOrderItems(oi);
      setUsers(u);
      setEnquiries(e);
      setOfflineSales(off);
      setInventoryLogs(inv);
      setOffers(ofr);
      setReviews(rev);

      const latest = r.find((item) => item.isActive) ?? r[0];
      if (latest) {
        setR24(String(latest.gold24kPerGram));
        setR22(String(latest.gold22kPerGram));
        setR18(String(latest.gold18kPerGram));
        setRSilver(String(latest.silverPerGram));
      }
      if (p.length > 0) {
        setOffProductId((prev) => prev || p[0].id);
      }
      if (failures.length > 0) {
        setError(`Some sections failed to load — ${failures[0]}`);
      }
    } catch (err) {
      setError(formatFriendlyFirestoreError(err));
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    if (open && isAdmin) {
      void loadAll();
    }
  }, [open, isAdmin, loadAll]);

  useEffect(() => {
    setSettings(initialSettings);
  }, [initialSettings]);

  if (!open) return null;

  if (!isAdmin) {
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-[#0C0B09]/85 p-4"
        role="dialog"
        aria-modal="true"
      >
        <div className="max-w-md border border-[#3B3328] bg-[#12100C] p-8 text-center text-[#F8F5EE]">
          <h2 className="font-display text-3xl">Restricted Area</h2>
          <p className="mt-3 text-sm text-[#B8AE9E]">
            Only the authorized KrushnaHeera Jewellery super-admin account can access this
            dashboard.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="mt-6 min-h-[40px] border border-[#C5A059] px-6 text-xs font-semibold text-[#E2C78B]"
          >
            Return to Store
          </button>
        </div>
      </div>
    );
  }

  const handleSeed = async () => {
    setNotice('');
    setError('');
    setLoading(true);
    try {
      await seedInitialStoreData(user?.displayName || BUSINESS_INFO.owner);
      await loadAll();
      await onDataChanged();
      setNotice('Starter rates, 24 categories, offers, settings, and products initialized in Firestore.');
    } catch (err) {
      setError(formatFriendlyFirestoreError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleSaveRates = async (e: FormEvent) => {
    e.preventDefault();
    setNotice('');
    setError('');
    try {
      await saveDailyMarketRate({
        gold24kPerGram: Number(r24),
        gold22kPerGram: Number(r22),
        gold18kPerGram: Number(r18),
        silverPerGram: Number(rSilver),
        effectiveDate: rDate.trim() || 'Today',
        effectiveTime: rTime.trim() || '10:30 AM IST',
        notes: rNotes.trim(),
        updatedBy: user?.displayName || BUSINESS_INFO.owner,
        existingRates: ratesHistory,
      });
      setRNotes('');
      await loadAll();
      await onDataChanged();
      setNotice('Daily market rates saved. All live jewellery prices now recalculate automatically.');
    } catch (err) {
      setError(formatFriendlyFirestoreError(err));
    }
  };

  const handleSaveProduct = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingProduct.name.trim() || !editingProduct.sku.trim()) {
      setError('Product name and SKU are required.');
      return;
    }
    setNotice('');
    setError('');
    try {
      const cat = categories.find((c) => c.id === editingProduct.categoryId);
      await saveProductAdmin({
        ...editingProduct,
        id: editingProduct.id || `prod-${Date.now()}`,
        categoryName: cat?.name || editingProduct.categoryName,
      });
      await loadAll();
      await onDataChanged();
      setNotice(`Saved product: ${editingProduct.name}`);
    } catch (err) {
      setError(formatFriendlyFirestoreError(err));
    }
  };

  const handleAddCategory = async (e: FormEvent) => {
    e.preventDefault();
    if (!catName.trim()) return;
    setNotice('');
    setError('');
    try {
      await saveCategoryAdmin({
        id: `cat-${catGroup}-${Date.now()}`,
        name: catName.trim(),
        group: catGroup,
        slug: catName.trim().toLowerCase().replace(/\s+/g, '-'),
        description: catDesc.trim() || `${catName.trim()} collection`,
      });
      setCatName('');
      setCatDesc('');
      await loadAll();
      await onDataChanged();
      setNotice('Category added.');
    } catch (err) {
      setError(formatFriendlyFirestoreError(err));
    }
  };

  const handleRecordOfflineSale = async (e: FormEvent) => {
    e.preventDefault();
    const prod = products.find((p) => p.id === offProductId);
    if (!prod || !offCustName.trim()) {
      setError('Select a product and enter customer name.');
      return;
    }
    setNotice('');
    setError('');
    const breakdown = calculateProductPrice(prod, activeRate);
    try {
      const saved = await recordOfflineSaleAdmin({
        receiptNumber: `OFF-${Date.now().toString().slice(-6)}`,
        customerName: offCustName.trim(),
        customerPhone: offCustPhone.trim() || 'Walk-in',
        productId: prod.id,
        productName: prod.name,
        metalType: prod.metalType,
        purity: prod.purity,
        netWeightGrams: prod.netWeightGrams,
        metalRateUsed: breakdown.metalRateUsed,
        metalValue: breakdown.metalValue,
        makingCharges: breakdown.makingCharges,
        stoneCharges: breakdown.stoneCharges,
        otherCharges: breakdown.otherCharges,
        taxAmount: breakdown.gstAmount,
        finalAmount: breakdown.finalPrice,
        paymentMethod: offPaymentMethod,
        purchaseDate: new Date().toLocaleDateString('en-IN'),
        recordedBy: user?.displayName || BUSINESS_INFO.owner,
      });
      setOffCustName('');
      setOffCustPhone('');
      await loadAll();
      setNotice(`Offline receipt ${saved.receiptNumber} recorded.`);
      onPrintOfflineReceipt(saved);
    } catch (err) {
      setError(formatFriendlyFirestoreError(err));
    }
  };

  const handleExportCsv = () => {
    const rows = [
      ['Channel', 'Ref', 'Customer', 'Date', 'Total INR', 'Payment Status/Method'],
      ...orders.map((o) => [
        'Online',
        o.orderNumber,
        o.customerName,
        o.rateEffectiveDate,
        String(o.grandTotal),
        o.paymentStatus,
      ]),
      ...offlineSales.map((s) => [
        'Offline',
        s.receiptNumber,
        s.customerName,
        s.purchaseDate,
        String(s.finalAmount),
        s.paymentMethod,
      ]),
    ];
    const csv = rows.map((r) => r.map((v) => `"${v.replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `krushnaheera-sales-report-${Date.now()}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const onlineTotal = orders
    .filter((o) => o.status !== 'Cancelled')
    .reduce((sum, o) => sum + o.grandTotal, 0);
  const offlineTotal = offlineSales.reduce((sum, s) => sum + s.finalAmount, 0);
  const pendingOrders = orders.filter((o) => o.status === 'Pending Confirmation').length;
  const completedOrders = orders.filter((o) => o.status === 'Delivered').length;
  const lowStockProducts = products.filter((p) => p.stockQuantity <= settings.lowStockThreshold);
  const goldStockGrams = products
    .filter((p) => p.metalType === 'GOLD' || p.metalType === 'DIAMOND')
    .reduce((sum, p) => sum + p.netWeightGrams * p.stockQuantity, 0);
  const silverStockGrams = products
    .filter((p) => p.metalType === 'SILVER')
    .reduce((sum, p) => sum + p.netWeightGrams * p.stockQuantity, 0);

  const previewCalc = calculatePriceBreakdown(
    {
      metalType: editingProduct.metalType,
      purity: editingProduct.purity,
      netWeightGrams: editingProduct.netWeightGrams,
      basePrice: editingProduct.basePrice,
      makingChargeType: editingProduct.makingChargeType,
      makingChargeValue: editingProduct.makingChargeValue,
      stoneCharges: editingProduct.stoneCharges,
      otherCharges: editingProduct.otherCharges,
      gstRatePercent: editingProduct.gstRatePercent,
    },
    activeRate
  );

  return (
    <div
      className="fixed inset-0 z-50 flex bg-[#0C0B09] text-[#F8F5EE]"
      role="dialog"
      aria-modal="true"
      aria-label="Admin Dashboard"
    >
      {/* Sidebar */}
      <aside className="hidden w-60 shrink-0 flex-col border-r border-[#26211A] bg-[#12100C] lg:flex">
        <div className="border-b border-[#26211A] px-5 py-5">
          <p className="font-display text-xl font-semibold text-[#E2C78B]">KrushnaHeera</p>
          <p className="mt-0.5 text-[11px] text-[#9F9585]">Admin Console</p>
        </div>
        <nav className="flex-1 overflow-y-auto px-3 py-3">
          {SECTIONS.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => {
                setSection(s.id);
                setNotice('');
                setError('');
              }}
              className={`mb-0.5 flex min-h-[38px] w-full items-center px-3 text-left text-xs font-medium transition-colors ${
                section === s.id
                  ? 'bg-[#C5A059] text-[#0C0B09]'
                  : 'text-[#C8BFB0] hover:bg-[#1E1A14] hover:text-[#F8F5EE]'
              }`}
            >
              {s.label}
            </button>
          ))}
        </nav>
        <div className="border-t border-[#26211A] p-4">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[38px] w-full border border-[#3A3227] text-xs font-medium text-[#E2C78B] hover:border-[#C5A059]"
          >
            Back to Storefront
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex flex-1 flex-col overflow-hidden bg-[#F8F5EE] text-[#171410]">
        <header className="flex items-center justify-between gap-4 border-b border-[#DFD8CA] bg-white px-5 py-3.5">
          <div className="flex min-w-0 items-center gap-3">
            <select
              value={section}
              onChange={(e) => setSection(e.target.value as AdminSection)}
              className="min-h-[38px] border border-[#D8CFC0] bg-[#F8F5EE] px-2 text-xs font-medium lg:hidden"
            >
              {SECTIONS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
            <h1 className="truncate font-display text-2xl font-semibold">
              {SECTIONS.find((s) => s.id === section)?.label}
            </h1>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void loadAll()}
              disabled={loading}
              aria-label="Refresh admin data"
              className="inline-flex min-h-[36px] items-center gap-1.5 border border-[#DFD8CA] px-3 text-xs font-medium text-[#171410] hover:border-[#171410] disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <button
              type="button"
              onClick={handleSeed}
              disabled={loading}
              className="hidden min-h-[36px] items-center gap-1.5 border border-[#C5A059] px-3 text-xs font-medium text-[#8E6A26] hover:bg-[#EFEAE0] sm:inline-flex"
            >
              <Database className="h-3.5 w-3.5" />
              Initialize Starter Data
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close admin panel"
              className="flex h-9 w-9 items-center justify-center border border-[#DFD8CA] text-[#171410]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-5 sm:p-8">
          {notice && (
            <div className="mb-5 border border-[#2F6A42]/40 bg-[#EDF5EF] px-4 py-3 text-xs font-medium text-[#1F4B2D]">
              {notice}
            </div>
          )}
          {error && (
            <div className="mb-5 border border-[#8C2B2B]/40 bg-[#FBEFEF] px-4 py-3 text-xs font-medium text-[#7B2020]">
              {error}
            </div>
          )}

          {/* 1. DASHBOARD */}
          {section === 'dashboard' && (
            <div className="space-y-8">
              <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
                {[
                  { label: 'Active 22K Gold Rate', value: `${formatINR(activeRate.gold22kPerGram)}/g` },
                  { label: 'Active Silver Rate', value: `${formatINR(activeRate.silverPerGram)}/g` },
                  { label: 'Total Products', value: String(products.length) },
                  { label: 'Registered Customers', value: String(users.length) },
                  { label: 'Online Orders', value: `${orders.length} (${pendingOrders} pending)` },
                  { label: 'Completed Orders', value: String(completedOrders) },
                  { label: 'Online Revenue', value: formatINR(onlineTotal) },
                  { label: 'Offline Revenue', value: formatINR(offlineTotal) },
                  { label: 'Gold Stock (Net)', value: formatGrams(goldStockGrams) },
                  { label: 'Silver Stock (Net)', value: formatGrams(silverStockGrams) },
                  { label: 'Low Stock Alerts', value: String(lowStockProducts.length) },
                  { label: 'Open Enquiries', value: String(enquiries.length) },
                ].map((kpi) => (
                  <div key={kpi.label} className="border border-[#DFD8CA] bg-white p-4">
                    <p className="text-[11px] text-[#6E6456]">{kpi.label}</p>
                    <p className="mt-1.5 font-mono text-lg font-semibold text-[#171410] tabular-nums">
                      {kpi.value}
                    </p>
                  </div>
                ))}
              </div>

              {products.length === 0 && (
                <div className="border border-[#C5A059] bg-white p-6">
                  <p className="font-display text-2xl">Firestore Database Ready</p>
                  <p className="mt-2 text-sm text-[#5C5449]">
                    Click below once to populate initial daily rates, all 24 categories, offers,
                    business settings, and starter jewellery items directly into Cloud Firestore.
                  </p>
                  <button
                    type="button"
                    onClick={handleSeed}
                    className="mt-4 min-h-[42px] bg-[#0C0B09] px-6 text-xs font-semibold text-[#F8F5EE] hover:bg-[#C5A059] hover:text-[#0C0B09]"
                  >
                    Initialize Starter Data in Firestore
                  </button>
                </div>
              )}

              <div className="border border-[#DFD8CA] bg-white p-5">
                <h2 className="font-display text-xl font-semibold">Recent Online Orders</h2>
                {orders.length === 0 ? (
                  <p className="mt-3 text-xs text-[#6E6456]">No customer orders yet.</p>
                ) : (
                  <div className="mt-3 overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-[#ECE6DA] text-[#6E6456]">
                        <tr>
                          <th className="py-2 pr-4">Order #</th>
                          <th className="py-2 pr-4">Customer</th>
                          <th className="py-2 pr-4">Status</th>
                          <th className="py-2 text-right">Locked Total</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F0EBE1]">
                        {orders.slice(0, 6).map((o) => (
                          <tr key={o.id}>
                            <td className="py-2.5 pr-4 font-mono">{o.orderNumber}</td>
                            <td className="py-2.5 pr-4">{o.customerName}</td>
                            <td className="py-2.5 pr-4">{o.status}</td>
                            <td className="py-2.5 text-right font-mono tabular-nums">
                              {formatINR(o.grandTotal)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 2. MANUAL DAILY MARKET RATES */}
          {section === 'rates' && (
            <div className="space-y-8">
              <form onSubmit={handleSaveRates} className="border border-[#DFD8CA] bg-white p-6">
                <h2 className="font-display text-2xl font-semibold">
                  Manual Daily Market Rate Entry
                </h2>
                <p className="mt-1 text-xs text-[#6E6456]">
                  Saving a new rate immediately recalculates every live product price across the
                  website and Android app without altering confirmed historical orders.
                </p>
                <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <label className="text-xs font-medium text-[#4F483E]">
                    24K Gold / gram (₹)
                    <input
                      type="number"
                      min="1"
                      required
                      value={r24}
                      onChange={(e) => setR24(e.target.value)}
                      className="mt-1.5 min-h-[42px] w-full border border-[#D8CFC0] px-3 font-mono text-sm tabular-nums"
                    />
                  </label>
                  <label className="text-xs font-medium text-[#4F483E]">
                    22K Gold / gram (₹)
                    <input
                      type="number"
                      min="1"
                      required
                      value={r22}
                      onChange={(e) => setR22(e.target.value)}
                      className="mt-1.5 min-h-[42px] w-full border border-[#D8CFC0] px-3 font-mono text-sm tabular-nums"
                    />
                  </label>
                  <label className="text-xs font-medium text-[#4F483E]">
                    18K Gold / gram (₹)
                    <input
                      type="number"
                      min="1"
                      required
                      value={r18}
                      onChange={(e) => setR18(e.target.value)}
                      className="mt-1.5 min-h-[42px] w-full border border-[#D8CFC0] px-3 font-mono text-sm tabular-nums"
                    />
                  </label>
                  <label className="text-xs font-medium text-[#4F483E]">
                    Silver / gram (₹)
                    <input
                      type="number"
                      min="1"
                      required
                      value={rSilver}
                      onChange={(e) => setRSilver(e.target.value)}
                      className="mt-1.5 min-h-[42px] w-full border border-[#D8CFC0] px-3 font-mono text-sm tabular-nums"
                    />
                  </label>
                </div>
                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <label className="text-xs font-medium text-[#4F483E]">
                    Effective Date
                    <input
                      type="text"
                      required
                      value={rDate}
                      onChange={(e) => setRDate(e.target.value)}
                      className="mt-1.5 min-h-[42px] w-full border border-[#D8CFC0] px-3 text-sm"
                    />
                  </label>
                  <label className="text-xs font-medium text-[#4F483E]">
                    Effective Time
                    <input
                      type="text"
                      required
                      value={rTime}
                      onChange={(e) => setRTime(e.target.value)}
                      className="mt-1.5 min-h-[42px] w-full border border-[#D8CFC0] px-3 text-sm"
                    />
                  </label>
                  <label className="text-xs font-medium text-[#4F483E]">
                    Notes (Optional)
                    <input
                      type="text"
                      value={rNotes}
                      onChange={(e) => setRNotes(e.target.value)}
                      placeholder="Morning bullion update"
                      className="mt-1.5 min-h-[42px] w-full border border-[#D8CFC0] px-3 text-sm"
                    />
                  </label>
                </div>
                <button
                  type="submit"
                  className="mt-6 min-h-[44px] bg-[#0C0B09] px-7 text-xs font-semibold tracking-[0.06em] text-[#F8F5EE] hover:bg-[#C5A059] hover:text-[#0C0B09]"
                >
                  SAVE DAILY RATES
                </button>
              </form>

              <div className="border border-[#DFD8CA] bg-white p-6">
                <h3 className="font-display text-xl font-semibold">Historical Rate Log</h3>
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#DFD8CA] text-[#6E6456]">
                      <tr>
                        <th className="py-2 pr-4">Date &amp; Time</th>
                        <th className="py-2 pr-4 text-right">24K</th>
                        <th className="py-2 pr-4 text-right">22K</th>
                        <th className="py-2 pr-4 text-right">18K</th>
                        <th className="py-2 pr-4 text-right">Silver</th>
                        <th className="py-2 pr-4">Status</th>
                        <th className="py-2">Notes</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EFEAE0] font-mono tabular-nums">
                      {ratesHistory.map((row) => (
                        <tr key={row.id}>
                          <td className="py-2.5 pr-4 font-sans">
                            {row.effectiveDate} · {row.effectiveTime}
                          </td>
                          <td className="py-2.5 pr-4 text-right">{formatINR(row.gold24kPerGram)}</td>
                          <td className="py-2.5 pr-4 text-right">{formatINR(row.gold22kPerGram)}</td>
                          <td className="py-2.5 pr-4 text-right">{formatINR(row.gold18kPerGram)}</td>
                          <td className="py-2.5 pr-4 text-right">{formatINR(row.silverPerGram)}</td>
                          <td className="py-2.5 pr-4 font-sans">
                            {row.isActive ? 'Active' : 'Archived'}
                          </td>
                          <td className="py-2.5 font-sans text-[#6E6456]">{row.notes || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* 3. PRODUCTS CRUD */}
          {section === 'products' && (
            <div className="space-y-8">
              <form onSubmit={handleSaveProduct} className="border border-[#DFD8CA] bg-white p-6">
                <div className="flex items-center justify-between gap-4 border-b border-[#ECE6DA] pb-3">
                  <h2 className="font-display text-2xl font-semibold">
                    {editingProduct.id ? 'Edit Product' : 'Add New Product'}
                  </h2>
                  <p className="font-mono text-xs text-[#8E6A26] tabular-nums">
                    Auto Price Preview: {formatINR(previewCalc.finalPrice)}
                  </p>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <label className="text-xs font-medium text-[#4F483E]">
                    Product Name
                    <input
                      type="text"
                      required
                      value={editingProduct.name}
                      onChange={(e) => setEditingProduct({ ...editingProduct, name: e.target.value })}
                      className="mt-1 min-h-[40px] w-full border border-[#D8CFC0] px-3 text-sm"
                    />
                  </label>
                  <label className="text-xs font-medium text-[#4F483E]">
                    SKU
                    <input
                      type="text"
                      required
                      value={editingProduct.sku}
                      onChange={(e) => setEditingProduct({ ...editingProduct, sku: e.target.value })}
                      className="mt-1 min-h-[40px] w-full border border-[#D8CFC0] px-3 font-mono text-sm"
                    />
                  </label>
                  <label className="text-xs font-medium text-[#4F483E]">
                    Category
                    <select
                      value={editingProduct.categoryId}
                      onChange={(e) => {
                        const cat = categories.find((c) => c.id === e.target.value);
                        setEditingProduct({
                          ...editingProduct,
                          categoryId: e.target.value,
                          categoryName: cat?.name || '',
                          group: cat?.group || editingProduct.group,
                        });
                      }}
                      className="mt-1 min-h-[40px] w-full border border-[#D8CFC0] px-3 text-sm"
                    >
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.group})
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="text-xs font-medium text-[#4F483E]">
                    Metal Type
                    <select
                      value={editingProduct.metalType}
                      onChange={(e) =>
                        setEditingProduct({ ...editingProduct, metalType: e.target.value as MetalType })
                      }
                      className="mt-1 min-h-[40px] w-full border border-[#D8CFC0] px-3 text-sm"
                    >
                      <option value="GOLD">Gold</option>
                      <option value="SILVER">Silver</option>
                      <option value="DIAMOND">Diamond</option>
                      <option value="ARTIFICIAL">Artificial</option>
                    </select>
                  </label>
                  <label className="text-xs font-medium text-[#4F483E]">
                    Purity
                    <select
                      value={editingProduct.purity}
                      onChange={(e) =>
                        setEditingProduct({ ...editingProduct, purity: e.target.value as MetalPurity })
                      }
                      className="mt-1 min-h-[40px] w-full border border-[#D8CFC0] px-3 text-sm"
                    >
                      <option value="24K">24K</option>
                      <option value="22K">22K</option>
                      <option value="18K">18K</option>
                      <option value="999 Silver">999 Silver</option>
                      <option value="925 Silver">925 Silver</option>
                      <option value="Imitation">Imitation</option>
                    </select>
                  </label>
                  <label className="text-xs font-medium text-[#4F483E]">
                    Image URL (Free External Host)
                    <input
                      type="text"
                      value={editingProduct.imageUrl}
                      onChange={(e) => setEditingProduct({ ...editingProduct, imageUrl: e.target.value })}
                      className="mt-1 min-h-[40px] w-full border border-[#D8CFC0] px-3 text-xs"
                    />
                  </label>
                  <label className="text-xs font-medium text-[#4F483E]">
                    Gross Weight (g)
                    <input
                      type="number"
                      step="0.01"
                      value={editingProduct.grossWeightGrams}
                      onChange={(e) =>
                        setEditingProduct({ ...editingProduct, grossWeightGrams: Number(e.target.value) })
                      }
                      className="mt-1 min-h-[40px] w-full border border-[#D8CFC0] px-3 font-mono text-sm tabular-nums"
                    />
                  </label>
                  <label className="text-xs font-medium text-[#4F483E]">
                    Net Metal Weight (g)
                    <input
                      type="number"
                      step="0.01"
                      value={editingProduct.netWeightGrams}
                      onChange={(e) =>
                        setEditingProduct({ ...editingProduct, netWeightGrams: Number(e.target.value) })
                      }
                      className="mt-1 min-h-[40px] w-full border border-[#D8CFC0] px-3 font-mono text-sm tabular-nums"
                    />
                  </label>
                  <label className="text-xs font-medium text-[#4F483E]">
                    Stone Weight (g)
                    <input
                      type="number"
                      step="0.01"
                      value={editingProduct.stoneWeightGrams}
                      onChange={(e) =>
                        setEditingProduct({ ...editingProduct, stoneWeightGrams: Number(e.target.value) })
                      }
                      className="mt-1 min-h-[40px] w-full border border-[#D8CFC0] px-3 font-mono text-sm tabular-nums"
                    />
                  </label>
                  <label className="text-xs font-medium text-[#4F483E]">
                    Making Type
                    <select
                      value={editingProduct.makingChargeType}
                      onChange={(e) =>
                        setEditingProduct({
                          ...editingProduct,
                          makingChargeType: e.target.value as MakingChargeType,
                        })
                      }
                      className="mt-1 min-h-[40px] w-full border border-[#D8CFC0] px-3 text-sm"
                    >
                      <option value="PERCENT">Percentage (%)</option>
                      <option value="FIXED">Fixed (₹)</option>
                    </select>
                  </label>
                  <label className="text-xs font-medium text-[#4F483E]">
                    Making Value
                    <input
                      type="number"
                      step="0.5"
                      value={editingProduct.makingChargeValue}
                      onChange={(e) =>
                        setEditingProduct({ ...editingProduct, makingChargeValue: Number(e.target.value) })
                      }
                      className="mt-1 min-h-[40px] w-full border border-[#D8CFC0] px-3 font-mono text-sm tabular-nums"
                    />
                  </label>
                  <label className="text-xs font-medium text-[#4F483E]">
                    Stone Charges (₹)
                    <input
                      type="number"
                      value={editingProduct.stoneCharges}
                      onChange={(e) =>
                        setEditingProduct({ ...editingProduct, stoneCharges: Number(e.target.value) })
                      }
                      className="mt-1 min-h-[40px] w-full border border-[#D8CFC0] px-3 font-mono text-sm tabular-nums"
                    />
                  </label>
                  <label className="text-xs font-medium text-[#4F483E]">
                    Stock Quantity
                    <input
                      type="number"
                      value={editingProduct.stockQuantity}
                      onChange={(e) =>
                        setEditingProduct({ ...editingProduct, stockQuantity: Number(e.target.value) })
                      }
                      className="mt-1 min-h-[40px] w-full border border-[#D8CFC0] px-3 font-mono text-sm tabular-nums"
                    />
                  </label>
                  <label className="text-xs font-medium text-[#4F483E]">
                    GST (%)
                    <input
                      type="number"
                      step="0.5"
                      value={editingProduct.gstRatePercent}
                      onChange={(e) =>
                        setEditingProduct({ ...editingProduct, gstRatePercent: Number(e.target.value) })
                      }
                      className="mt-1 min-h-[40px] w-full border border-[#D8CFC0] px-3 font-mono text-sm tabular-nums"
                    />
                  </label>
                  {editingProduct.metalType === 'ARTIFICIAL' && (
                    <label className="text-xs font-medium text-[#4F483E]">
                      Artificial Base Price (₹)
                      <input
                        type="number"
                        value={editingProduct.basePrice ?? 0}
                        onChange={(e) =>
                          setEditingProduct({ ...editingProduct, basePrice: Number(e.target.value) })
                        }
                        className="mt-1 min-h-[40px] w-full border border-[#D8CFC0] px-3 font-mono text-sm tabular-nums"
                      />
                    </label>
                  )}
                </div>

                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <label className="text-xs font-medium text-[#4F483E]">
                    Description
                    <textarea
                      rows={2}
                      value={editingProduct.description}
                      onChange={(e) =>
                        setEditingProduct({ ...editingProduct, description: e.target.value })
                      }
                      className="mt-1 w-full border border-[#D8CFC0] p-2.5 text-sm"
                    />
                  </label>
                  <label className="text-xs font-medium text-[#4F483E]">
                    Craftsmanship Note
                    <textarea
                      rows={2}
                      value={editingProduct.craftsmanshipNote}
                      onChange={(e) =>
                        setEditingProduct({ ...editingProduct, craftsmanshipNote: e.target.value })
                      }
                      className="mt-1 w-full border border-[#D8CFC0] p-2.5 text-sm"
                    />
                  </label>
                </div>

                <div className="mt-4 flex flex-wrap gap-5 text-xs">
                  {(['published', 'featured', 'newArrival', 'bestSeller'] as const).map((flag) => (
                    <label key={flag} className="inline-flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={editingProduct[flag]}
                        onChange={(e) =>
                          setEditingProduct({ ...editingProduct, [flag]: e.target.checked })
                        }
                      />
                      <span className="capitalize">{flag.replace(/([A-Z])/g, ' $1')}</span>
                    </label>
                  ))}
                </div>

                <div className="mt-5 flex gap-3">
                  <button
                    type="submit"
                    className="min-h-[42px] bg-[#0C0B09] px-6 text-xs font-semibold text-[#F8F5EE] hover:bg-[#C5A059] hover:text-[#0C0B09]"
                  >
                    Save Product
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingProduct({ ...editingProduct, id: '', name: '', sku: '' })}
                    className="min-h-[42px] border border-[#D8CFC0] px-4 text-xs"
                  >
                    Clear Form
                  </button>
                </div>
              </form>

              <div className="border border-[#DFD8CA] bg-white p-6">
                <h3 className="font-display text-xl font-semibold">All Products ({products.length})</h3>
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#DFD8CA] text-[#6E6456]">
                      <tr>
                        <th className="py-2 pr-4">SKU &amp; Name</th>
                        <th className="py-2 pr-4">Purity / Net Wt.</th>
                        <th className="py-2 pr-4 text-right">Auto Price</th>
                        <th className="py-2 pr-4 text-right">Stock</th>
                        <th className="py-2 pr-4">State</th>
                        <th className="py-2 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EFEAE0]">
                      {products.map((prod) => (
                        <tr key={prod.id}>
                          <td className="py-2.5 pr-4">
                            <p className="font-medium">{prod.name}</p>
                            <p className="font-mono text-[11px] text-[#6E6456]">{prod.sku}</p>
                          </td>
                          <td className="py-2.5 pr-4">
                            {prod.purity} · {formatGrams(prod.netWeightGrams)}
                          </td>
                          <td className="py-2.5 pr-4 text-right font-mono tabular-nums">
                            {formatINR(calculateProductPrice(prod, activeRate).finalPrice)}
                          </td>
                          <td className="py-2.5 pr-4 text-right font-mono tabular-nums">
                            {prod.stockQuantity}
                          </td>
                          <td className="py-2.5 pr-4">{prod.published ? 'Published' : 'Hidden'}</td>
                          <td className="py-2.5 text-right">
                            <div className="inline-flex gap-2">
                              <button
                                type="button"
                                onClick={() => setEditingProduct(prod)}
                                className="border border-[#D8CFC0] px-2.5 py-1 hover:border-[#171410]"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  setError('');
                                  setNotice('');
                                  try {
                                    await deleteProductAdmin(prod.id);
                                    await loadAll();
                                    await onDataChanged();
                                    setNotice(`Deleted product: ${prod.name}`);
                                  } catch (err) {
                                    setError(formatFriendlyFirestoreError(err));
                                  }
                                }}
                                aria-label={`Delete ${prod.name}`}
                                className="border border-[#DFD8CA] p-1 text-[#8C2B2B] hover:border-[#8C2B2B]"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* 4. CATEGORIES */}
          {section === 'categories' && (
            <div className="space-y-6">
              <form onSubmit={handleAddCategory} className="border border-[#DFD8CA] bg-white p-6">
                <h2 className="font-display text-2xl font-semibold">Add Category</h2>
                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <input
                    type="text"
                    required
                    value={catName}
                    onChange={(e) => setCatName(e.target.value)}
                    placeholder="Category name"
                    className="min-h-[40px] border border-[#D8CFC0] px-3 text-sm"
                  />
                  <select
                    value={catGroup}
                    onChange={(e) => setCatGroup(e.target.value as CategoryGroup)}
                    className="min-h-[40px] border border-[#D8CFC0] px-3 text-sm"
                  >
                    <option value="gold">Gold</option>
                    <option value="silver">Silver</option>
                    <option value="diamond">Diamond</option>
                    <option value="artificial">Artificial</option>
                  </select>
                  <input
                    type="text"
                    value={catDesc}
                    onChange={(e) => setCatDesc(e.target.value)}
                    placeholder="Short description"
                    className="min-h-[40px] border border-[#D8CFC0] px-3 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  className="mt-4 inline-flex min-h-[40px] items-center gap-1.5 bg-[#0C0B09] px-5 text-xs font-semibold text-[#F8F5EE]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Save Category
                </button>
              </form>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {categories.map((cat) => (
                  <div
                    key={cat.id}
                    className="flex items-start justify-between gap-2 border border-[#DFD8CA] bg-white p-4"
                  >
                    <div>
                      <p className="text-[11px] uppercase tracking-[0.06em] text-[#8E6A26]">
                        {cat.group}
                      </p>
                      <p className="mt-0.5 text-sm font-semibold">{cat.name}</p>
                      <p className="mt-1 text-xs text-[#6E6456]">{cat.description}</p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        setError('');
                        setNotice('');
                        try {
                          await deleteCategoryAdmin(cat.id);
                          await loadAll();
                          await onDataChanged();
                          setNotice(`Deleted category: ${cat.name}`);
                        } catch (err) {
                          setError(formatFriendlyFirestoreError(err));
                        }
                      }}
                      aria-label={`Delete ${cat.name}`}
                      className="p-1 text-[#8C2B2B]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 5. CALCULATOR */}
          {section === 'calculator' && (
            <div className="border border-[#DFD8CA] bg-white p-6">
              <h2 className="font-display text-2xl font-semibold">Live Rate Product Matrix</h2>
              <p className="mt-1 text-xs text-[#6E6456]">
                Every product below updates automatically whenever daily rates are saved.
              </p>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#DFD8CA] text-[#6E6456]">
                    <tr>
                      <th className="py-2 pr-3">Product</th>
                      <th className="py-2 pr-3 text-right">Metal Value</th>
                      <th className="py-2 pr-3 text-right">Making</th>
                      <th className="py-2 pr-3 text-right">Stones/Other</th>
                      <th className="py-2 pr-3 text-right">GST</th>
                      <th className="py-2 text-right">Final Price</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFEAE0] font-mono tabular-nums">
                    {products.map((p) => {
                      const b = calculateProductPrice(p, activeRate);
                      return (
                        <tr key={p.id}>
                          <td className="py-2.5 pr-3 font-sans">{p.name}</td>
                          <td className="py-2.5 pr-3 text-right">{formatINR(b.metalValue)}</td>
                          <td className="py-2.5 pr-3 text-right">{formatINR(b.makingCharges)}</td>
                          <td className="py-2.5 pr-3 text-right">
                            {formatINR(b.stoneCharges + b.otherCharges)}
                          </td>
                          <td className="py-2.5 pr-3 text-right">{formatINR(b.gstAmount)}</td>
                          <td className="py-2.5 text-right font-semibold">{formatINR(b.finalPrice)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 6. INVENTORY */}
          {section === 'inventory' && (
            <div className="space-y-6">
              <div className="border border-[#DFD8CA] bg-white p-6">
                <h2 className="font-display text-2xl font-semibold">Inventory Controls</h2>
                <div className="mt-4 space-y-2">
                  {products.map((prod) => (
                    <div
                      key={prod.id}
                      className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EFEAE0] pb-2.5 text-xs"
                    >
                      <div>
                        <p className="font-medium">{prod.name}</p>
                        <p className="text-[#6E6456]">
                          {prod.sku} · Stock: {prod.stockQuantity}{' '}
                          {prod.stockQuantity <= settings.lowStockThreshold ? '(Low Stock)' : ''}
                        </p>
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            setError('');
                            setNotice('');
                            try {
                              await adjustProductStockAdmin(prod, -1, 'Manual reduction', user?.displayName || 'Admin');
                              await loadAll();
                              setNotice(`Updated stock for ${prod.name}`);
                            } catch (err) {
                              setError(formatFriendlyFirestoreError(err));
                            }
                          }}
                          className="border border-[#D8CFC0] px-3 py-1"
                        >
                          -1
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            setError('');
                            setNotice('');
                            try {
                              await adjustProductStockAdmin(prod, 1, 'Restocked', user?.displayName || 'Admin');
                              await loadAll();
                              setNotice(`Updated stock for ${prod.name}`);
                            } catch (err) {
                              setError(formatFriendlyFirestoreError(err));
                            }
                          }}
                          className="border border-[#D8CFC0] px-3 py-1"
                        >
                          +1
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="border border-[#DFD8CA] bg-white p-6">
                <h3 className="font-display text-xl font-semibold">Recent Stock Movements</h3>
                <div className="mt-3 space-y-2 text-xs">
                  {inventoryLogs.slice(0, 15).map((log) => (
                    <div key={log.id} className="flex justify-between border-b border-[#F0EBE1] pb-2">
                      <span>
                        {log.productName} — {log.reason} ({log.changeQty > 0 ? `+${log.changeQty}` : log.changeQty})
                      </span>
                      <span className="font-mono tabular-nums">New: {log.newStock}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 7. CUSTOMERS & ENQUIRIES */}
          {section === 'customers' && (
            <div className="space-y-6">
              <div className="border border-[#DFD8CA] bg-white p-6">
                <h2 className="font-display text-2xl font-semibold">Registered Customers ({users.length})</h2>
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#DFD8CA] text-[#6E6456]">
                      <tr>
                        <th className="py-2 pr-4">Name</th>
                        <th className="py-2 pr-4">Email</th>
                        <th className="py-2 pr-4">Phone</th>
                        <th className="py-2">City</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EFEAE0]">
                      {users.map((u) => (
                        <tr key={u.uid}>
                          <td className="py-2.5 pr-4">{u.displayName}</td>
                          <td className="py-2.5 pr-4">{u.email}</td>
                          <td className="py-2.5 pr-4 font-mono">{u.phone || '—'}</td>
                          <td className="py-2.5">{u.city || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="border border-[#DFD8CA] bg-white p-6">
                <h3 className="font-display text-xl font-semibold">Customer Enquiries ({enquiries.length})</h3>
                <div className="mt-4 space-y-3 text-xs">
                  {enquiries.map((enq) => (
                    <div key={enq.id} className="border border-[#ECE6DA] p-4">
                      <p className="font-semibold">
                        {enq.name} · <span className="font-mono">{enq.phone}</span> — {enq.subject}
                      </p>
                      <p className="mt-1 text-[#524B41]">{enq.message}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 8. ONLINE ORDERS */}
          {section === 'orders' && (
            <div className="space-y-4">
              {orders.length === 0 ? (
                <p className="border border-[#DFD8CA] bg-white p-8 text-center text-sm text-[#6E6456]">
                  No online orders placed yet.
                </p>
              ) : (
                orders.map((ord) => {
                  const items = orderItems.filter((i) => i.orderId === ord.id);
                  return (
                    <div key={ord.id} className="border border-[#DFD8CA] bg-white p-5">
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div>
                          <p className="font-mono text-sm font-semibold">{ord.orderNumber}</p>
                          <p className="text-xs text-[#5C5449]">
                            {ord.customerName} · {ord.customerPhone} · {ord.paymentMethod}
                          </p>
                          {ord.customerEmail && (
                            <p className="text-xs text-[#7A7062]">{ord.customerEmail}</p>
                          )}
                          <p className="text-xs text-[#7A7062]">{ord.deliveryAddress}</p>
                          {ord.notes && (
                            <p className="mt-1 text-xs italic text-[#6E6456]">Note: {ord.notes}</p>
                          )}
                        </div>
                        <div className="text-right">
                          <p className="font-mono text-base font-semibold tabular-nums">
                            {formatINR(ord.grandTotal)}
                          </p>
                          <p className="text-[11px] text-[#6E6456]">Rate Date: {ord.rateEffectiveDate}</p>
                        </div>
                      </div>
                      {items.length > 0 && (
                        <div className="mt-3 space-y-1 border-t border-[#F0EBE1] pt-3 text-xs text-[#4F483E]">
                          {items.map((item) => (
                            <div key={item.id} className="flex items-center justify-between gap-2">
                              <span className="truncate">
                                {item.productName} ({item.sku} · {item.selectedSize}) × {item.quantity}
                              </span>
                              <span className="font-mono tabular-nums">{formatINR(item.lineTotal)}</span>
                            </div>
                          ))}
                        </div>
                      )}
                      <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-[#ECE6DA] pt-4 text-xs">
                        <select
                          value={ord.status}
                          onChange={async (e) => {
                            const nextStatus = e.target.value as OrderStatus;
                            setError('');
                            setNotice('');
                            try {
                              await updateOrderStatusAdmin(ord, nextStatus, ord.paymentStatus);
                              await loadAll();
                              setNotice(`Updated ${ord.orderNumber} status to ${nextStatus}.`);
                            } catch (err) {
                              setError(formatFriendlyFirestoreError(err));
                            }
                          }}
                          className="min-h-[36px] border border-[#D8CFC0] px-2.5"
                        >
                          {ORDER_STATUSES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                        <select
                          value={ord.paymentStatus}
                          onChange={async (e) => {
                            const nextPay = e.target.value as PaymentStatus;
                            setError('');
                            setNotice('');
                            try {
                              await updateOrderStatusAdmin(ord, ord.status, nextPay);
                              await loadAll();
                              setNotice(`Updated ${ord.orderNumber} payment to ${nextPay}.`);
                            } catch (err) {
                              setError(formatFriendlyFirestoreError(err));
                            }
                          }}
                          className="min-h-[36px] border border-[#D8CFC0] px-2.5"
                        >
                          <option value="Pending">Payment: Pending</option>
                          <option value="Paid">Payment: Paid</option>
                          <option value="Refunded">Payment: Refunded</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => onPrintOrder(ord, items)}
                          className="inline-flex min-h-[36px] items-center gap-1.5 border border-[#171410] px-3.5 font-medium hover:bg-[#171410] hover:text-white"
                        >
                          <Printer className="h-3.5 w-3.5" />
                          Invoice
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* 9. OFFLINE SALES */}
          {section === 'offline' && (
            <div className="space-y-6">
              <form onSubmit={handleRecordOfflineSale} className="border border-[#DFD8CA] bg-white p-6">
                <h2 className="font-display text-2xl font-semibold">Record Offline Store Sale</h2>
                <p className="mt-1 text-xs text-[#6E6456]">
                  Uses today’s active daily market rate ({formatINR(activeRate.gold22kPerGram)}/g 22K) automatically.
                </p>
                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <input
                    type="text"
                    required
                    value={offCustName}
                    onChange={(e) => setOffCustName(e.target.value)}
                    placeholder="Customer name"
                    className="min-h-[40px] border border-[#D8CFC0] px-3 text-sm"
                  />
                  <input
                    type="tel"
                    value={offCustPhone}
                    onChange={(e) => setOffCustPhone(e.target.value)}
                    placeholder="Phone number"
                    className="min-h-[40px] border border-[#D8CFC0] px-3 font-mono text-sm"
                  />
                  <select
                    value={offProductId}
                    onChange={(e) => setOffProductId(e.target.value)}
                    className="min-h-[40px] border border-[#D8CFC0] px-3 text-sm"
                  >
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} — {formatINR(calculateProductPrice(p, activeRate).finalPrice)}
                      </option>
                    ))}
                  </select>
                  <select
                    value={offPaymentMethod}
                    onChange={(e) => setOffPaymentMethod(e.target.value as OfflinePaymentMethod)}
                    className="min-h-[40px] border border-[#D8CFC0] px-3 text-sm"
                  >
                    <option value="Cash">Cash</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="UPI Verified">UPI Verified</option>
                    <option value="Card at Store">Card at Store</option>
                  </select>
                </div>
                <button
                  type="submit"
                  className="mt-4 min-h-[42px] bg-[#0C0B09] px-6 text-xs font-semibold text-[#F8F5EE] hover:bg-[#C5A059] hover:text-[#0C0B09]"
                >
                  Save &amp; Print Receipt
                </button>
              </form>

              <div className="border border-[#DFD8CA] bg-white p-6">
                <h3 className="font-display text-xl font-semibold">Offline Sales Receipts ({offlineSales.length})</h3>
                <div className="mt-3 space-y-2 text-xs">
                  {offlineSales.map((sale) => (
                    <div
                      key={sale.id}
                      className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFEAE0] pb-2.5"
                    >
                      <span>
                        <strong className="font-mono">{sale.receiptNumber}</strong> — {sale.customerName} ({sale.productName})
                      </span>
                      <div className="flex items-center gap-3">
                        <span className="font-mono font-medium tabular-nums">
                          {formatINR(sale.finalAmount)}
                        </span>
                        <button
                          type="button"
                          onClick={() => onPrintOfflineReceipt(sale)}
                          className="border border-[#D8CFC0] px-2.5 py-1 hover:border-[#171410]"
                        >
                          Receipt
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 10. SALES REPORTS */}
          {section === 'reports' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="border border-[#DFD8CA] bg-white p-5">
                  <p className="text-xs text-[#6E6456]">Online Sales Total</p>
                  <p className="mt-2 font-mono text-2xl font-semibold tabular-nums">
                    {formatINR(onlineTotal)}
                  </p>
                  <p className="mt-1 text-xs text-[#7A7062]">{orders.length} online orders</p>
                </div>
                <div className="border border-[#DFD8CA] bg-white p-5">
                  <p className="text-xs text-[#6E6456]">Offline Store Sales Total</p>
                  <p className="mt-2 font-mono text-2xl font-semibold tabular-nums">
                    {formatINR(offlineTotal)}
                  </p>
                  <p className="mt-1 text-xs text-[#7A7062]">{offlineSales.length} receipts</p>
                </div>
                <div className="border border-[#DFD8CA] bg-white p-5">
                  <p className="text-xs text-[#6E6456]">Combined Revenue</p>
                  <p className="mt-2 font-mono text-2xl font-semibold text-[#8E6A26] tabular-nums">
                    {formatINR(onlineTotal + offlineTotal)}
                  </p>
                  <button
                    type="button"
                    onClick={handleExportCsv}
                    className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold underline"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Export CSV Report
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 11. OFFERS */}
          {section === 'offers' && (
            <div className="space-y-6">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!offTitle.trim()) return;
                  setError('');
                  setNotice('');
                  try {
                    await saveOfferAdmin({
                      id: `offer-${Date.now()}`,
                      title: offTitle.trim(),
                      subtitle: offSubtitle.trim(),
                      terms: offTerms.trim(),
                      targetGroup: offGroup,
                      active: true,
                    });
                    setOffTitle('');
                    setOffSubtitle('');
                    setOffTerms('');
                    await loadAll();
                    await onDataChanged();
                    setNotice('Offer saved.');
                  } catch (err) {
                    setError(formatFriendlyFirestoreError(err));
                  }
                }}
                className="border border-[#DFD8CA] bg-white p-6"
              >
                <h2 className="font-display text-2xl font-semibold">Create Offer / Commitment</h2>
                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <input
                    required
                    value={offTitle}
                    onChange={(e) => setOffTitle(e.target.value)}
                    placeholder="Title"
                    className="min-h-[40px] border border-[#D8CFC0] px-3 text-sm"
                  />
                  <select
                    value={offGroup}
                    onChange={(e) => setOffGroup(e.target.value as CategoryGroup | 'all')}
                    className="min-h-[40px] border border-[#D8CFC0] px-3 text-sm"
                  >
                    <option value="all">All Collections</option>
                    <option value="gold">Gold</option>
                    <option value="silver">Silver</option>
                    <option value="diamond">Diamond</option>
                    <option value="artificial">Artificial</option>
                  </select>
                  <input
                    value={offSubtitle}
                    onChange={(e) => setOffSubtitle(e.target.value)}
                    placeholder="Subtitle / Description"
                    className="min-h-[40px] border border-[#D8CFC0] px-3 text-sm sm:col-span-2"
                  />
                  <input
                    value={offTerms}
                    onChange={(e) => setOffTerms(e.target.value)}
                    placeholder="Terms"
                    className="min-h-[40px] border border-[#D8CFC0] px-3 text-sm sm:col-span-2"
                  />
                </div>
                <button type="submit" className="mt-4 min-h-[40px] bg-[#0C0B09] px-5 text-xs font-semibold text-[#F8F5EE]">
                  Save Offer
                </button>
              </form>
              <div className="space-y-3">
                {offers.map((o) => (
                  <div key={o.id} className="flex items-start justify-between border border-[#DFD8CA] bg-white p-4">
                    <div>
                      <p className="font-semibold">{o.title}</p>
                      <p className="text-xs text-[#5C5449]">{o.subtitle}</p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        setError('');
                        setNotice('');
                        try {
                          await deleteOfferAdmin(o.id);
                          await loadAll();
                          await onDataChanged();
                          setNotice('Offer deleted.');
                        } catch (err) {
                          setError(formatFriendlyFirestoreError(err));
                        }
                      }}
                      className="text-[#8C2B2B]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 12. REVIEWS */}
          {section === 'reviews' && (
            <div className="space-y-3">
              {reviews.length === 0 ? (
                <p className="border border-[#DFD8CA] bg-white p-6 text-sm text-[#6E6456]">
                  No submitted reviews awaiting moderation.
                </p>
              ) : (
                reviews.map((rev) => (
                  <div key={rev.id} className="flex flex-wrap items-start justify-between gap-4 border border-[#DFD8CA] bg-white p-4 text-xs">
                    <div>
                      <p className="font-semibold">
                        {rev.customerName} · {rev.rating}/5 · {rev.purchaseLabel}
                      </p>
                      <p className="mt-1 text-[#524B41]">{rev.comment}</p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          setError('');
                          setNotice('');
                          try {
                            await updateReviewApprovalAdmin(rev, !rev.approved);
                            await loadAll();
                            await onDataChanged();
                            setNotice(rev.approved ? 'Review hidden.' : 'Review approved.');
                          } catch (err) {
                            setError(formatFriendlyFirestoreError(err));
                          }
                        }}
                        className="border border-[#171410] px-3 py-1"
                      >
                        {rev.approved ? 'Hide' : 'Approve'}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          setError('');
                          setNotice('');
                          try {
                            await deleteReviewAdmin(rev.id);
                            await loadAll();
                            await onDataChanged();
                            setNotice('Review deleted.');
                          } catch (err) {
                            setError(formatFriendlyFirestoreError(err));
                          }
                        }}
                        className="border border-[#D8CFC0] px-2.5 py-1 text-[#8C2B2B]"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* 13. BUSINESS SETTINGS */}
          {section === 'settings' && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setError('');
                setNotice('');
                try {
                  await saveBusinessSettingsAdmin(settings);
                  await onDataChanged();
                  setNotice('Business settings saved.');
                } catch (err) {
                  setError(formatFriendlyFirestoreError(err));
                }
              }}
              className="max-w-2xl space-y-4 border border-[#DFD8CA] bg-white p-6"
            >
              <h2 className="font-display text-2xl font-semibold">Store Settings</h2>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="text-xs font-medium">
                  Default GST (%)
                  <input
                    type="number"
                    step="0.5"
                    value={settings.defaultGstPercent}
                    onChange={(e) => setSettings({ ...settings, defaultGstPercent: Number(e.target.value) })}
                    className="mt-1 min-h-[40px] w-full border border-[#D8CFC0] px-3 font-mono text-sm"
                  />
                </label>
                <label className="text-xs font-medium">
                  Low Stock Threshold
                  <input
                    type="number"
                    value={settings.lowStockThreshold}
                    onChange={(e) => setSettings({ ...settings, lowStockThreshold: Number(e.target.value) })}
                    className="mt-1 min-h-[40px] w-full border border-[#D8CFC0] px-3 font-mono text-sm"
                  />
                </label>
              </div>
              <label className="inline-flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={settings.codEnabled}
                  onChange={(e) => setSettings({ ...settings, codEnabled: e.target.checked })}
                />
                Allow Cash on Delivery enquiry option at checkout
              </label>
              <label className="block text-xs font-medium">
                Optional Store Notice
                <input
                  type="text"
                  value={settings.storeNotice || ''}
                  onChange={(e) => setSettings({ ...settings, storeNotice: e.target.value })}
                  className="mt-1 min-h-[40px] w-full border border-[#D8CFC0] px-3 text-sm"
                />
              </label>
              <button type="submit" className="min-h-[42px] bg-[#0C0B09] px-6 text-xs font-semibold text-[#F8F5EE]">
                Save Settings
              </button>
            </form>
          )}

          {/* 14. ADMIN PROFILE */}
          {section === 'profile' && (
            <div className="max-w-xl border border-[#DFD8CA] bg-white p-6 text-sm">
              <h2 className="font-display text-2xl font-semibold">Super-Admin Profile</h2>
              <dl className="mt-4 space-y-2 text-xs">
                <div className="flex justify-between border-b border-[#ECE6DA] pb-2">
                  <dt className="text-[#6E6456]">Name</dt>
                  <dd className="font-medium">{user?.displayName || BUSINESS_INFO.owner}</dd>
                </div>
                <div className="flex justify-between border-b border-[#ECE6DA] pb-2">
                  <dt className="text-[#6E6456]">Verified Email</dt>
                  <dd className="font-mono">{user?.email}</dd>
                </div>
                <div className="flex justify-between border-b border-[#ECE6DA] pb-2">
                  <dt className="text-[#6E6456]">Admin UID</dt>
                  <dd className="font-mono text-[11px]">{user?.uid}</dd>
                </div>
              </dl>
              <p className="mt-4 text-xs text-[#6E6456]">
                Admin access is enforced server-side in Firestore security rules using verified
                Google authentication (`email_verified == true`). Public signups can never elevate
                to admin.
              </p>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
