import type {
  DailyMarketRate,
  JewelleryProduct,
  MetalPurity,
  MetalType,
  PriceBreakdown,
} from '../types/jewellery';

export function formatINR(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(safe);
}

export function formatGrams(grams: number): string {
  return `${grams.toFixed(2)} g`;
}

export function getRateForPurity(
  metalType: MetalType,
  purity: MetalPurity,
  rates: DailyMarketRate
): { rate: number; label: string } {
  if (metalType === 'SILVER') {
    const silverMultiplier = purity === '925 Silver' ? 0.925 : 1;
    const rate = Math.round(rates.silverPerGram * silverMultiplier);
    return {
      rate,
      label: purity === '925 Silver' ? '925 Sterling Silver Rate' : '999 Pure Silver Rate',
    };
  }

  if (metalType === 'ARTIFICIAL') {
    return { rate: 0, label: 'Fixed Design Craft Rate' };
  }

  switch (purity) {
    case '24K':
      return { rate: rates.gold24kPerGram, label: '24K Gold Rate' };
    case '18K':
      return { rate: rates.gold18kPerGram, label: '18K Gold Rate' };
    case '22K':
    default:
      return { rate: rates.gold22kPerGram, label: '22K Gold Rate' };
  }
}

export interface CalculationInput {
  metalType: MetalType;
  purity: MetalPurity;
  netWeightGrams: number;
  basePrice?: number;
  makingChargeType: 'PERCENT' | 'FIXED';
  makingChargeValue: number;
  stoneCharges: number;
  otherCharges: number;
  gstRatePercent: number;
}

/**
 * Authoritative pure pricing engine mirroring the planned trusted backend calculation.
 * Never double-counts stone weight: metal value uses net metal weight only.
 */
export function calculatePriceBreakdown(
  item: CalculationInput,
  rates: DailyMarketRate
): PriceBreakdown {
  const { rate: rawRate, label } = getRateForPurity(item.metalType, item.purity, rates);
  const rate = Number.isFinite(Number(rawRate)) ? Math.max(0, Number(rawRate)) : 0;
  const netWeight = Number.isFinite(Number(item.netWeightGrams)) ? Math.max(0, Number(item.netWeightGrams)) : 0;
  const basePrice = Number.isFinite(Number(item.basePrice)) ? Math.max(0, Number(item.basePrice)) : 0;
  const makingVal = Number.isFinite(Number(item.makingChargeValue)) ? Math.max(0, Number(item.makingChargeValue)) : 0;
  const gstPercent = Number.isFinite(Number(item.gstRatePercent)) ? Math.max(0, Math.min(28, Number(item.gstRatePercent))) : 3;

  const metalValue =
    item.metalType === 'ARTIFICIAL'
      ? Math.max(0, Math.round(basePrice))
      : Math.max(0, Math.round(netWeight * rate));

  const makingCharges =
    item.makingChargeType === 'PERCENT'
      ? Math.max(0, Math.round((metalValue * makingVal) / 100))
      : Math.max(0, Math.round(makingVal));

  const stoneCharges = Number.isFinite(Number(item.stoneCharges)) ? Math.max(0, Math.round(Number(item.stoneCharges))) : 0;
  const otherCharges = Number.isFinite(Number(item.otherCharges)) ? Math.max(0, Math.round(Number(item.otherCharges))) : 0;

  const subtotal = metalValue + makingCharges + stoneCharges + otherCharges;
  const gstAmount = Math.max(0, Math.round((subtotal * gstPercent) / 100));
  const finalPrice = subtotal + gstAmount;

  return {
    metalRateUsed: rate,
    metalRateLabel: label,
    metalValue,
    makingCharges,
    stoneCharges,
    otherCharges,
    subtotal,
    gstRatePercent: gstPercent,
    gstAmount,
    finalPrice,
    effectiveDate: String(rates.effectiveDate || new Date().toLocaleDateString('en-IN')),
    effectiveTime: String(rates.effectiveTime || ''),
  };
}

export function calculateProductPrice(
  product: JewelleryProduct,
  rates: DailyMarketRate
): PriceBreakdown {
  return calculatePriceBreakdown(
    {
      metalType: product.metalType,
      purity: product.purity,
      netWeightGrams: product.netWeightGrams,
      basePrice: product.basePrice,
      makingChargeType: product.makingChargeType,
      makingChargeValue: product.makingChargeValue,
      stoneCharges: product.stoneCharges,
      otherCharges: product.otherCharges,
      gstRatePercent: product.gstRatePercent,
    },
    rates
  );
}

export function buildTelLink(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  return `tel:+91${digits}`;
}

export function buildWhatsAppLink(phone: string, message: string): string {
  const digits = phone.replace(/\D/g, '');
  const number = digits.startsWith('91') ? digits : `91${digits}`;
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
}
