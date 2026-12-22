export type MetalType = 'GOLD' | 'SILVER' | 'DIAMOND' | 'ARTIFICIAL';

export type MetalPurity = '24K' | '22K' | '18K' | '925 Silver' | '999 Silver' | 'Imitation';

export type MakingChargeType = 'PERCENT' | 'FIXED';

export type CategoryGroup = 'gold' | 'silver' | 'diamond' | 'artificial';

export type OrderStatus =
  | 'Pending Confirmation'
  | 'Confirmed'
  | 'Processing'
  | 'Ready for Dispatch'
  | 'Shipped'
  | 'Delivered'
  | 'Cancelled';

export type PaymentStatus = 'Pending' | 'Paid' | 'Refunded';

export type OnlinePaymentMethod =
  | 'Pay at Store'
  | 'Cash on Delivery'
  | 'Confirm Payment Later';

export type OfflinePaymentMethod =
  | 'Cash'
  | 'Bank Transfer'
  | 'UPI Verified'
  | 'Card at Store';

export interface DailyMarketRate {
  id: string;
  gold24kPerGram: number;
  gold22kPerGram: number;
  gold18kPerGram: number;
  silverPerGram: number;
  effectiveDate: string;
  effectiveTime: string;
  notes?: string;
  updatedBy: string;
  isActive?: boolean;
  createdAt?: unknown;
}

export interface JewelleryCategory {
  id: string;
  name: string;
  group: CategoryGroup;
  slug: string;
  description: string;
}

export interface JewelleryProduct {
  id: string;
  sku: string;
  name: string;
  group: CategoryGroup;
  categoryId: string;
  categoryName: string;
  metalType: MetalType;
  purity: MetalPurity;
  grossWeightGrams: number;
  netWeightGrams: number;
  stoneWeightGrams: number;
  basePrice?: number;
  makingChargeType: MakingChargeType;
  makingChargeValue: number;
  stoneCharges: number;
  otherCharges: number;
  gstRatePercent: number;
  stockQuantity: number;
  sizes: string[];
  occasionTags: string[];
  imageUrl: string;
  imagePosition?: string;
  description: string;
  craftsmanshipNote: string;
  featured: boolean;
  newArrival: boolean;
  bestSeller: boolean;
  published: boolean;
}

export interface PriceBreakdown {
  metalRateUsed: number;
  metalRateLabel: string;
  metalValue: number;
  makingCharges: number;
  stoneCharges: number;
  otherCharges: number;
  subtotal: number;
  gstRatePercent: number;
  gstAmount: number;
  finalPrice: number;
  effectiveDate: string;
  effectiveTime: string;
}

export interface CartItem {
  productId: string;
  quantity: number;
  selectedSize?: string;
  quotedUnitPrice?: number;
  quotedRateDate?: string;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  phone?: string;
  defaultAddress?: string;
  city?: string;
  pincode?: string;
  wishlistIds?: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface OrderRecord {
  id: string;
  orderNumber: string;
  userId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  deliveryAddress: string;
  paymentMethod: OnlinePaymentMethod;
  paymentStatus: PaymentStatus;
  status: OrderStatus;
  subtotal: number;
  gstTotal: number;
  grandTotal: number;
  itemCount: number;
  rateEffectiveDate: string;
  rateSnapshot: {
    gold24kPerGram: number;
    gold22kPerGram: number;
    gold18kPerGram: number;
    silverPerGram: number;
    effectiveDate: string;
    effectiveTime: string;
  };
  notes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface OrderItemSnapshot {
  id: string;
  orderId: string;
  userId: string;
  productId: string;
  sku: string;
  productName: string;
  purity: string;
  netWeightGrams: number;
  selectedSize: string;
  quantity: number;
  metalRateUsed: number;
  metalValue: number;
  makingCharges: number;
  stoneCharges: number;
  otherCharges: number;
  gstAmount: number;
  unitFinalPrice: number;
  lineTotal: number;
  createdAt?: unknown;
}

export interface InventoryLog {
  id: string;
  productId: string;
  sku: string;
  productName: string;
  changeQty: number;
  newStock: number;
  reason: string;
  updatedBy: string;
  createdAt?: unknown;
}

export interface CustomerReview {
  id: string;
  userId?: string;
  customerName: string;
  purchaseLabel: string;
  rating: number;
  comment: string;
  dateLabel: string;
  approved?: boolean;
  createdAt?: unknown;
}

export interface SpecialOffer {
  id: string;
  title: string;
  subtitle: string;
  terms: string;
  targetGroup: CategoryGroup | 'all';
  active?: boolean;
}

export interface OfflineSale {
  id: string;
  receiptNumber: string;
  customerName: string;
  customerPhone: string;
  productId: string;
  productName: string;
  metalType: MetalType;
  purity: string;
  netWeightGrams: number;
  metalRateUsed: number;
  metalValue: number;
  makingCharges: number;
  stoneCharges: number;
  otherCharges: number;
  taxAmount: number;
  finalAmount: number;
  paymentMethod: OfflinePaymentMethod;
  purchaseDate: string;
  recordedBy: string;
  createdAt?: unknown;
}

export interface BusinessSettings {
  businessName: string;
  ownerName: string;
  primaryPhone: string;
  secondaryPhone: string;
  additionalContact: string;
  defaultGstPercent: number;
  codEnabled: boolean;
  lowStockThreshold: number;
  storeNotice?: string;
}

export interface BusinessInfo {
  name: string;
  owner: string;
  primaryPhone: string;
  secondaryPhone: string;
  additionalContact: string;
  tagline: string;
}

export interface EnquiryRecord {
  id: string;
  enquiryCode?: string;
  name: string;
  phone: string;
  subject: string;
  message: string;
  status?: 'Open' | 'Responded';
  createdAt: string;
}
