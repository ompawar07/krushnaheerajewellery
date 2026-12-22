import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { handleFirestoreError, OperationType } from '../lib/firestoreErrors';
import type {
  BusinessSettings,
  CartItem,
  CustomerReview,
  DailyMarketRate,
  EnquiryRecord,
  InventoryLog,
  JewelleryCategory,
  JewelleryProduct,
  OfflineSale,
  OnlinePaymentMethod,
  OrderItemSnapshot,
  OrderRecord,
  OrderStatus,
  PaymentStatus,
  SpecialOffer,
  UserProfile,
} from '../types/jewellery';
import { calculateProductPrice } from '../utils/pricing';
import { BUSINESS_INFO, CATEGORIES, INITIAL_MARKET_RATES, PRODUCTS, SPECIAL_OFFERS } from '../data/seedData';

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 80) || `id-${Date.now()}`;
}

function getTimestampMs(value: unknown): number {
  if (!value) return 0;
  if (typeof value === 'object' && value !== null) {
    if ('toMillis' in value && typeof (value as { toMillis: unknown }).toMillis === 'function') {
      return (value as { toMillis: () => number }).toMillis();
    }
    if ('seconds' in value && typeof (value as { seconds: unknown }).seconds === 'number') {
      return (value as { seconds: number }).seconds * 1000;
    }
  }
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'string' || typeof value === 'number') {
    const parsed = new Date(value).getTime();
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

function sortOrdersNewestFirst(list: OrderRecord[]): OrderRecord[] {
  return [...list].sort((a, b) => {
    const diff = getTimestampMs(b.createdAt) - getTimestampMs(a.createdAt);
    if (diff !== 0) return diff;
    return b.id.localeCompare(a.id);
  });
}

// ---- Public Storefront Reads ----

export async function fetchPublishedProducts(): Promise<JewelleryProduct[]> {
  try {
    const q = query(collection(db, 'products'), where('published', '==', true), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ ...(d.data() as JewelleryProduct), id: d.id }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'products');
  }
}

export async function fetchAllProductsAdmin(): Promise<JewelleryProduct[]> {
  try {
    const q = query(collection(db, 'products'), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ ...(d.data() as JewelleryProduct), id: d.id }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'products');
  }
}

export async function fetchCategories(): Promise<JewelleryCategory[]> {
  try {
    const q = query(collection(db, 'categories'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ ...(d.data() as JewelleryCategory), id: d.id }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'categories');
  }
}

export async function fetchMarketRates(): Promise<DailyMarketRate[]> {
  try {
    const q = query(collection(db, 'metalRates'), orderBy('createdAt', 'desc'), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ ...(d.data() as DailyMarketRate), id: d.id }));
  } catch {
    // Fallback unordered query if index isn't ready yet
    try {
      const q = query(collection(db, 'metalRates'), limit(30));
      const snap = await getDocs(q);
      return snap.docs.map((d) => ({ ...(d.data() as DailyMarketRate), id: d.id }));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'metalRates');
    }
  }
}

export function subscribeActiveMarketRate(
  onRate: (rate: DailyMarketRate) => void
): () => void {
  const q = query(collection(db, 'metalRates'), orderBy('createdAt', 'desc'), limit(20));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({ ...(d.data() as DailyMarketRate), id: d.id }));
      const active = list.find((r) => r.isActive) ?? list[0];
      if (active) onRate(active);
    },
    () => {
      // Ignore transient listener errors and keep last known rate
    }
  );
}

export async function fetchApprovedReviews(): Promise<CustomerReview[]> {
  try {
    const q = query(collection(db, 'reviews'), where('approved', '==', true), limit(40));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ ...(d.data() as CustomerReview), id: d.id }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'reviews');
  }
}

export async function fetchAllReviewsAdmin(): Promise<CustomerReview[]> {
  try {
    const q = query(collection(db, 'reviews'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ ...(d.data() as CustomerReview), id: d.id }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'reviews');
  }
}

export async function fetchActiveOffers(): Promise<SpecialOffer[]> {
  try {
    const q = query(collection(db, 'offers'), where('active', '==', true), limit(20));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ ...(d.data() as SpecialOffer), id: d.id }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'offers');
  }
}

export async function fetchAllOffersAdmin(): Promise<SpecialOffer[]> {
  try {
    const q = query(collection(db, 'offers'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ ...(d.data() as SpecialOffer), id: d.id }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'offers');
  }
}

export async function fetchBusinessSettings(): Promise<BusinessSettings | null> {
  try {
    const snap = await getDoc(doc(db, 'settings', 'store'));
    return snap.exists() ? (snap.data() as BusinessSettings) : null;
  } catch {
    return null;
  }
}

// ---- Customer Profile, Reviews & Enquiries ----

export async function updateCustomerProfile(
  uid: string,
  updates: Partial<Pick<UserProfile, 'displayName' | 'phone' | 'defaultAddress' | 'city' | 'pincode' | 'wishlistIds'>>
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      ...(updates.displayName !== undefined ? { displayName: updates.displayName.slice(0, 120) } : {}),
      ...(updates.phone !== undefined ? { phone: updates.phone.slice(0, 20) } : {}),
      ...(updates.defaultAddress !== undefined ? { defaultAddress: updates.defaultAddress.slice(0, 400) } : {}),
      ...(updates.city !== undefined ? { city: updates.city.slice(0, 80) } : {}),
      ...(updates.pincode !== undefined ? { pincode: updates.pincode.slice(0, 12) } : {}),
      ...(updates.wishlistIds !== undefined ? { wishlistIds: updates.wishlistIds.slice(0, 60) } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function submitCustomerReview(input: {
  userId: string;
  customerName: string;
  purchaseLabel: string;
  rating: number;
  comment: string;
}): Promise<string> {
  const id = `rev-${Date.now()}`;
  const dateLabel = new Date().toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
  try {
    await setDoc(doc(db, 'reviews', id), {
      userId: input.userId,
      customerName: input.customerName.slice(0, 100),
      purchaseLabel: input.purchaseLabel.slice(0, 120) || 'Verified Client',
      rating: Math.min(5, Math.max(1, Math.round(input.rating))),
      comment: input.comment.slice(0, 600),
      dateLabel,
      approved: false,
      createdAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `reviews/${id}`);
  }
}

export async function submitCustomerEnquiry(input: {
  name: string;
  phone: string;
  subject: string;
  message: string;
}): Promise<EnquiryRecord> {
  const id = `enq-${Date.now()}`;
  const enquiryCode = `ENQ-${Date.now().toString().slice(-6)}`;
  try {
    await setDoc(doc(db, 'enquiries', id), {
      enquiryCode,
      name: input.name.slice(0, 120),
      phone: input.phone.slice(0, 20),
      subject: input.subject.slice(0, 120),
      message: input.message.slice(0, 800),
      status: 'Open',
      createdAt: serverTimestamp(),
    });
    return {
      id,
      enquiryCode,
      name: input.name,
      phone: input.phone,
      subject: input.subject,
      message: input.message,
      status: 'Open',
      createdAt: new Date().toLocaleString('en-IN'),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `enquiries/${id}`);
  }
}

// ---- Orders (Atomic order + immutable rate-snapshot orderItems) ----

export async function placeCustomerOrder(input: {
  userId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  deliveryAddress: string;
  paymentMethod: OnlinePaymentMethod;
  notes?: string;
  cart: CartItem[];
  products: JewelleryProduct[];
  rates: DailyMarketRate;
}): Promise<{ order: OrderRecord; items: OrderItemSnapshot[] }> {
  const suffix = Math.random().toString(36).slice(2, 6);
  const now = Date.now();
  const orderId = sanitizeId(`ord-${now}-${suffix}`);
  const orderNumber = `KH-${new Date().getFullYear()}-${String(now).slice(-5)}${suffix.slice(0, 1).toUpperCase()}`;

  const cleanName = input.customerName.trim().slice(0, 120);
  const cleanEmail = (input.customerEmail || '').trim().slice(0, 180);
  const cleanPhone = input.customerPhone.replace(/\s+/g, ' ').trim().slice(0, 20);
  const cleanAddress = input.deliveryAddress.trim().slice(0, 450);
  const cleanNotes = (input.notes || '').trim().slice(0, 400);
  const cleanDate = String(
    input.rates.effectiveDate ||
      new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
  ).slice(0, 40);
  const cleanTime = String(input.rates.effectiveTime || '').slice(0, 40);

  if (!cleanName || cleanPhone.length < 8 || cleanAddress.length < 4) {
    throw new Error('Please enter a valid name, mobile number (at least 8 digits), and delivery address.');
  }

  const items: OrderItemSnapshot[] = [];
  let subtotal = 0;
  let gstTotal = 0;
  let grandTotal = 0;
  let itemCount = 0;

  for (let idx = 0; idx < input.cart.length; idx++) {
    const cartLine = input.cart[idx];
    const product = input.products.find((p) => p.id === cartLine.productId);
    if (!product) continue;

    const breakdown = calculateProductPrice(product, input.rates);
    const qty = Math.max(1, Math.min(100, Math.round(Number(cartLine.quantity) || 1)));
    const unitFinalPrice = Math.max(0, Math.round(breakdown.finalPrice));
    const lineTotal = unitFinalPrice * qty;

    subtotal += Math.max(0, Math.round(breakdown.subtotal)) * qty;
    gstTotal += Math.max(0, Math.round(breakdown.gstAmount)) * qty;
    grandTotal += lineTotal;
    itemCount += qty;

    const itemId = sanitizeId(`${orderId}-i${idx + 1}`);
    const itemDoc: OrderItemSnapshot = {
      id: itemId,
      orderId,
      userId: input.userId,
      productId: String(product.id).slice(0, 80),
      sku: String(product.sku || 'KH-ITEM').slice(0, 40),
      productName: String(product.name || 'Jewellery Piece').slice(0, 140),
      purity: String(product.purity || 'Standard').slice(0, 30),
      netWeightGrams: Number.isFinite(Number(product.netWeightGrams))
        ? Math.max(0, Number(product.netWeightGrams))
        : 0,
      selectedSize: String(cartLine.selectedSize || 'Standard').slice(0, 40),
      quantity: qty,
      metalRateUsed: Math.max(0, Math.round(breakdown.metalRateUsed)),
      metalValue: Math.max(0, Math.round(breakdown.metalValue)),
      makingCharges: Math.max(0, Math.round(breakdown.makingCharges)),
      stoneCharges: Math.max(0, Math.round(breakdown.stoneCharges)),
      otherCharges: Math.max(0, Math.round(breakdown.otherCharges)),
      gstAmount: Math.max(0, Math.round(breakdown.gstAmount)),
      unitFinalPrice,
      lineTotal,
    };

    items.push(itemDoc);
  }

  if (items.length === 0) {
    throw new Error('Cannot place an empty order. Please re-add items to your bag.');
  }

  const rateSnapshot = {
    gold24kPerGram: Number.isFinite(Number(input.rates.gold24kPerGram))
      ? Math.max(0, Number(input.rates.gold24kPerGram))
      : 0,
    gold22kPerGram: Number.isFinite(Number(input.rates.gold22kPerGram))
      ? Math.max(0, Number(input.rates.gold22kPerGram))
      : 0,
    gold18kPerGram: Number.isFinite(Number(input.rates.gold18kPerGram))
      ? Math.max(0, Number(input.rates.gold18kPerGram))
      : 0,
    silverPerGram: Number.isFinite(Number(input.rates.silverPerGram))
      ? Math.max(0, Number(input.rates.silverPerGram))
      : 0,
    effectiveDate: cleanDate,
    effectiveTime: cleanTime,
  };

  const orderPayload = {
    orderNumber,
    userId: input.userId,
    customerName: cleanName,
    customerEmail: cleanEmail,
    customerPhone: cleanPhone,
    deliveryAddress: cleanAddress,
    paymentMethod: input.paymentMethod,
    paymentStatus: 'Pending' as PaymentStatus,
    status: 'Pending Confirmation' as OrderStatus,
    subtotal,
    gstTotal,
    grandTotal,
    itemCount,
    rateEffectiveDate: cleanDate,
    rateSnapshot,
    notes: cleanNotes,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const batch = writeBatch(db);
  batch.set(doc(db, 'orders', orderId), orderPayload);

  for (const itemDoc of items) {
    batch.set(doc(db, 'orderItems', itemDoc.id), {
      orderId: itemDoc.orderId,
      userId: itemDoc.userId,
      productId: itemDoc.productId,
      sku: itemDoc.sku,
      productName: itemDoc.productName,
      purity: itemDoc.purity,
      netWeightGrams: itemDoc.netWeightGrams,
      selectedSize: itemDoc.selectedSize,
      quantity: itemDoc.quantity,
      metalRateUsed: itemDoc.metalRateUsed,
      metalValue: itemDoc.metalValue,
      makingCharges: itemDoc.makingCharges,
      stoneCharges: itemDoc.stoneCharges,
      otherCharges: itemDoc.otherCharges,
      gstAmount: itemDoc.gstAmount,
      unitFinalPrice: itemDoc.unitFinalPrice,
      lineTotal: itemDoc.lineTotal,
      createdAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    return {
      order: {
        ...orderPayload,
        id: orderId,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      items,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `orders/${orderId}`);
  }
}

export async function fetchCustomerOrders(userId: string): Promise<OrderRecord[]> {
  try {
    const q = query(collection(db, 'orders'), where('userId', '==', userId), limit(50));
    const snap = await getDocs(q);
    return sortOrdersNewestFirst(
      snap.docs.map((d) => ({ ...(d.data() as OrderRecord), id: d.id }))
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'orders');
  }
}

export async function fetchCustomerOrderItems(userId: string): Promise<OrderItemSnapshot[]> {
  try {
    const q = query(collection(db, 'orderItems'), where('userId', '==', userId), limit(150));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ ...(d.data() as OrderItemSnapshot), id: d.id }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'orderItems');
  }
}

export async function cancelPendingOrder(order: OrderRecord): Promise<void> {
  try {
    await updateDoc(doc(db, 'orders', order.id), {
      status: 'Cancelled',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${order.id}`);
  }
}

// ---- Admin Mutations & Reads ----

export async function saveDailyMarketRate(input: {
  gold24kPerGram: number;
  gold22kPerGram: number;
  gold18kPerGram: number;
  silverPerGram: number;
  effectiveDate: string;
  effectiveTime: string;
  notes?: string;
  updatedBy: string;
  existingRates: DailyMarketRate[];
}): Promise<DailyMarketRate> {
  const id = `rate-${Date.now()}`;
  const batch = writeBatch(db);

  for (const prev of input.existingRates) {
    if (prev.isActive) {
      // Only toggle isActive so Firestore rules preserve createdAt and pass affectedKeys check
      batch.update(doc(db, 'metalRates', prev.id), {
        isActive: false,
      });
    }
  }

  const newRateData = {
    id,
    gold24kPerGram: Number(input.gold24kPerGram),
    gold22kPerGram: Number(input.gold22kPerGram),
    gold18kPerGram: Number(input.gold18kPerGram),
    silverPerGram: Number(input.silverPerGram),
    effectiveDate: input.effectiveDate.slice(0, 40),
    effectiveTime: input.effectiveTime.slice(0, 40),
    notes: (input.notes || '').slice(0, 300),
    updatedBy: input.updatedBy.slice(0, 120),
    isActive: true,
    createdAt: serverTimestamp(),
  };

  batch.set(doc(db, 'metalRates', id), newRateData);

  try {
    await batch.commit();
    return { ...newRateData, createdAt: new Date() };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `metalRates/${id}`);
  }
}

export async function saveProductAdmin(product: JewelleryProduct): Promise<void> {
  const id = sanitizeId(product.id || `prod-${Date.now()}`);
  const payload = {
    id,
    sku: product.sku.slice(0, 40),
    name: product.name.slice(0, 140),
    group: product.group,
    categoryId: product.categoryId.slice(0, 80),
    categoryName: product.categoryName.slice(0, 80),
    metalType: product.metalType,
    purity: product.purity,
    grossWeightGrams: Math.max(0, Number(product.grossWeightGrams) || 0),
    netWeightGrams: Math.max(0, Number(product.netWeightGrams) || 0),
    stoneWeightGrams: Math.max(0, Number(product.stoneWeightGrams) || 0),
    ...(product.basePrice !== undefined ? { basePrice: Math.max(0, Number(product.basePrice) || 0) } : {}),
    makingChargeType: product.makingChargeType,
    makingChargeValue: Math.max(0, Number(product.makingChargeValue) || 0),
    stoneCharges: Math.max(0, Number(product.stoneCharges) || 0),
    otherCharges: Math.max(0, Number(product.otherCharges) || 0),
    gstRatePercent: Number.isFinite(Number(product.gstRatePercent))
      ? Math.max(0, Math.min(28, Number(product.gstRatePercent)))
      : 3,
    stockQuantity: Math.max(0, Math.round(Number(product.stockQuantity) || 0)),
    sizes: product.sizes.slice(0, 20),
    occasionTags: product.occasionTags.slice(0, 12),
    imageUrl: product.imageUrl.slice(0, 500),
    imagePosition: (product.imagePosition || 'object-center').slice(0, 40),
    description: product.description.slice(0, 1000),
    craftsmanshipNote: product.craftsmanshipNote.slice(0, 400),
    featured: Boolean(product.featured),
    newArrival: Boolean(product.newArrival),
    bestSeller: Boolean(product.bestSeller),
    published: Boolean(product.published),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'products', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `products/${id}`);
  }
}

export async function deleteProductAdmin(productId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'products', productId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `products/${productId}`);
  }
}

export async function saveCategoryAdmin(cat: JewelleryCategory): Promise<void> {
  const id = sanitizeId(cat.id || `cat-${Date.now()}`);
  try {
    await setDoc(doc(db, 'categories', id), {
      id,
      name: cat.name.slice(0, 80),
      group: cat.group,
      slug: (cat.slug || cat.name.toLowerCase().replace(/\s+/g, '-')).slice(0, 100),
      description: cat.description.slice(0, 300),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `categories/${id}`);
  }
}

export async function deleteCategoryAdmin(categoryId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'categories', categoryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `categories/${categoryId}`);
  }
}

export async function saveOfferAdmin(offer: SpecialOffer): Promise<void> {
  const id = sanitizeId(offer.id || `offer-${Date.now()}`);
  try {
    await setDoc(doc(db, 'offers', id), {
      id,
      title: offer.title.slice(0, 120),
      subtitle: offer.subtitle.slice(0, 280),
      terms: offer.terms.slice(0, 200),
      targetGroup: offer.targetGroup,
      active: offer.active !== false,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `offers/${id}`);
  }
}

export async function deleteOfferAdmin(offerId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'offers', offerId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `offers/${offerId}`);
  }
}

export async function updateReviewApprovalAdmin(
  review: CustomerReview,
  approved: boolean
): Promise<void> {
  try {
    await updateDoc(doc(db, 'reviews', review.id), {
      approved,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `reviews/${review.id}`);
  }
}

export async function deleteReviewAdmin(reviewId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'reviews', reviewId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `reviews/${reviewId}`);
  }
}

export async function fetchAllOrdersAdmin(): Promise<OrderRecord[]> {
  try {
    const q = query(collection(db, 'orders'), limit(150));
    const snap = await getDocs(q);
    return sortOrdersNewestFirst(
      snap.docs.map((d) => ({ ...(d.data() as OrderRecord), id: d.id }))
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'orders');
  }
}

export async function fetchAllOrderItemsAdmin(): Promise<OrderItemSnapshot[]> {
  try {
    const q = query(collection(db, 'orderItems'), limit(300));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ ...(d.data() as OrderItemSnapshot), id: d.id }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'orderItems');
  }
}

export async function updateOrderStatusAdmin(
  order: OrderRecord,
  status: OrderStatus,
  paymentStatus: PaymentStatus
): Promise<void> {
  try {
    await updateDoc(doc(db, 'orders', order.id), {
      paymentStatus,
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${order.id}`);
  }
}

export async function fetchAllUsersAdmin(): Promise<UserProfile[]> {
  try {
    const q = query(collection(db, 'users'), limit(150));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ ...(d.data() as UserProfile), uid: d.id }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

export async function fetchEnquiriesAdmin(): Promise<EnquiryRecord[]> {
  try {
    const q = query(collection(db, 'enquiries'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        enquiryCode: String(data.enquiryCode || d.id),
        name: String(data.name || ''),
        phone: String(data.phone || ''),
        subject: String(data.subject || ''),
        message: String(data.message || ''),
        status: (data.status === 'Responded' ? 'Responded' : 'Open') as 'Open' | 'Responded',
        createdAt:
          typeof data.createdAt === 'string'
            ? data.createdAt
            : 'Recent',
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'enquiries');
  }
}

export async function fetchOfflineSalesAdmin(): Promise<OfflineSale[]> {
  try {
    const q = query(collection(db, 'offlineSales'), limit(150));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ ...(d.data() as OfflineSale), id: d.id }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'offlineSales');
  }
}

export async function recordOfflineSaleAdmin(
  sale: Omit<OfflineSale, 'id' | 'createdAt'>
): Promise<OfflineSale> {
  const id = `off-${Date.now()}`;
  const payload = {
    receiptNumber: sale.receiptNumber.slice(0, 40),
    customerName: sale.customerName.slice(0, 120),
    customerPhone: sale.customerPhone.slice(0, 20),
    productId: sale.productId.slice(0, 80),
    productName: sale.productName.slice(0, 140),
    metalType: sale.metalType,
    purity: sale.purity.slice(0, 30),
    netWeightGrams: Math.max(0, Number(sale.netWeightGrams) || 0),
    metalRateUsed: Math.max(0, Number(sale.metalRateUsed) || 0),
    metalValue: Math.max(0, Math.round(sale.metalValue)),
    makingCharges: Math.max(0, Math.round(sale.makingCharges)),
    stoneCharges: Math.max(0, Math.round(sale.stoneCharges)),
    otherCharges: Math.max(0, Math.round(sale.otherCharges)),
    taxAmount: Math.max(0, Math.round(sale.taxAmount)),
    finalAmount: Math.max(0, Math.round(sale.finalAmount)),
    paymentMethod: sale.paymentMethod,
    purchaseDate: sale.purchaseDate.slice(0, 40),
    recordedBy: sale.recordedBy.slice(0, 120),
    createdAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'offlineSales', id), payload);
    return { ...payload, id, createdAt: new Date() };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `offlineSales/${id}`);
  }
}

export async function fetchInventoryLogsAdmin(): Promise<InventoryLog[]> {
  try {
    const q = query(collection(db, 'inventory'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ ...(d.data() as InventoryLog), id: d.id }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'inventory');
  }
}

export async function adjustProductStockAdmin(
  product: JewelleryProduct,
  changeQty: number,
  reason: string,
  updatedBy: string
): Promise<number> {
  const newStock = Math.max(0, product.stockQuantity + changeQty);
  const logId = `inv-${Date.now()}`;
  const batch = writeBatch(db);
  batch.update(doc(db, 'products', product.id), {
    stockQuantity: newStock,
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'inventory', logId), {
    productId: product.id,
    sku: product.sku.slice(0, 40),
    productName: product.name.slice(0, 140),
    changeQty,
    newStock,
    reason: reason.slice(0, 200) || 'Manual stock adjustment',
    updatedBy: updatedBy.slice(0, 120),
    createdAt: serverTimestamp(),
  });
  try {
    await batch.commit();
    return newStock;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `products/${product.id}`);
  }
}

export async function saveBusinessSettingsAdmin(settings: BusinessSettings): Promise<void> {
  try {
    await setDoc(doc(db, 'settings', 'store'), {
      businessName: settings.businessName.slice(0, 100),
      ownerName: settings.ownerName.slice(0, 100),
      primaryPhone: settings.primaryPhone.slice(0, 20),
      secondaryPhone: settings.secondaryPhone.slice(0, 20),
      additionalContact: settings.additionalContact.slice(0, 100),
      defaultGstPercent: Math.max(0, Math.min(28, Number(settings.defaultGstPercent) || 3)),
      codEnabled: Boolean(settings.codEnabled),
      lowStockThreshold: Math.max(1, Math.min(100, Math.round(Number(settings.lowStockThreshold) || 3))),
      storeNotice: (settings.storeNotice || '').slice(0, 300),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'settings/store');
  }
}

/**
 * Explicit one-click Admin seed action. Never called on mount automatically.
 */
export async function seedInitialStoreData(adminName: string): Promise<void> {
  const rateBatch = writeBatch(db);
  rateBatch.set(doc(db, 'metalRates', INITIAL_MARKET_RATES.id), {
    ...INITIAL_MARKET_RATES,
    notes: INITIAL_MARKET_RATES.notes || '',
    updatedBy: adminName,
    isActive: true,
    createdAt: serverTimestamp(),
  });
  rateBatch.set(doc(db, 'settings', 'store'), {
    businessName: BUSINESS_INFO.name,
    ownerName: BUSINESS_INFO.owner,
    primaryPhone: BUSINESS_INFO.primaryPhone,
    secondaryPhone: BUSINESS_INFO.secondaryPhone,
    additionalContact: BUSINESS_INFO.additionalContact,
    defaultGstPercent: 3,
    codEnabled: true,
    lowStockThreshold: 3,
    storeNotice: '',
    updatedAt: serverTimestamp(),
  });
  for (const offer of SPECIAL_OFFERS) {
    rateBatch.set(doc(db, 'offers', offer.id), {
      ...offer,
      active: true,
      updatedAt: serverTimestamp(),
    });
  }
  await rateBatch.commit();

  const prodBatch = writeBatch(db);
  for (const product of PRODUCTS) {
    prodBatch.set(doc(db, 'products', product.id), {
      ...product,
      updatedAt: serverTimestamp(),
    });
  }
  await prodBatch.commit();

  const catBatch = writeBatch(db);
  for (const cat of CATEGORIES) {
    catBatch.set(doc(db, 'categories', cat.id), {
      ...cat,
      updatedAt: serverTimestamp(),
    });
  }
  await catBatch.commit();
}
