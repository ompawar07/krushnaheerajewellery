import { useState } from 'react';
import type { DailyMarketRate, MetalPurity, MetalType } from '../types/jewellery';
import { calculatePriceBreakdown, formatGrams, formatINR } from '../utils/pricing';

interface RateCalculatorSectionProps {
  rates: DailyMarketRate;
}

export function RateCalculatorSection({ rates }: RateCalculatorSectionProps) {
  const [metalType, setMetalType] = useState<MetalType>('GOLD');
  const [purity, setPurity] = useState<MetalPurity>('22K');
  const [grossWeight, setGrossWeight] = useState<string>('11.4');
  const [stoneWeight, setStoneWeight] = useState<string>('1.4');
  const [makingPercent, setMakingPercent] = useState<string>('10');
  const [stoneCharges, setStoneCharges] = useState<string>('2000');
  const [otherCharges, setOtherCharges] = useState<string>('0');
  const [gstPercent, setGstPercent] = useState<string>('3');

  const grossNum = Math.max(0, Number.parseFloat(grossWeight) || 0);
  const stoneWtNum = Math.min(grossNum, Math.max(0, Number.parseFloat(stoneWeight) || 0));
  const netWeight = Math.max(0, Number((grossNum - stoneWtNum).toFixed(3)));

  const breakdown = calculatePriceBreakdown(
    {
      metalType,
      purity,
      netWeightGrams: netWeight,
      makingChargeType: 'PERCENT',
      makingChargeValue: Math.max(0, Number.parseFloat(makingPercent) || 0),
      stoneCharges: Math.max(0, Number.parseFloat(stoneCharges) || 0),
      otherCharges: Math.max(0, Number.parseFloat(otherCharges) || 0),
      gstRatePercent: Math.max(0, Number.parseFloat(gstPercent) || 0),
    },
    rates
  );

  const handleMetalSwitch = (nextMetal: MetalType) => {
    setMetalType(nextMetal);
    if (nextMetal === 'SILVER') {
      setPurity('925 Silver');
    } else if (nextMetal === 'DIAMOND') {
      setPurity('18K');
    } else {
      setPurity('22K');
    }
  };

  const purityOptions: MetalPurity[] =
    metalType === 'SILVER'
      ? ['999 Silver', '925 Silver']
      : ['24K', '22K', '18K'];

  return (
    <section
      id="rates"
      className="border-y border-[#DFD8CA] bg-[#12100C] py-20 text-[#F8F5EE] lg:py-24"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-10">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:gap-16">
          {/* Left: Daily Rate Card */}
          <div className="lg:col-span-5">
            <p className="text-xs font-medium tracking-[0.14em] text-[#C5A059]">
              Daily Rate Transparency
            </p>
            <h2 className="mt-3 font-display text-3xl font-medium leading-tight text-[#F8F5EE] sm:text-4xl [text-wrap:balance]">
              Manually published rates, zero hidden markup
            </h2>
            <p className="mt-4 text-sm leading-[1.7] text-[#C8BFB0]">
              KrushnaHeera Jewellery never pulls unpredictable automated feeds. Every rate is
              entered directly by the owner so online quotes and in-store billing always match.
            </p>

            <div className="mt-8 overflow-hidden border border-[#2D271E]">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#2D271E] bg-[#1A1712] text-xs text-[#B8AE9E]">
                  <tr>
                    <th className="px-4 py-3 font-medium">Metal &amp; Purity</th>
                    <th className="px-4 py-3 text-right font-medium">Rate / Gram</th>
                    <th className="px-4 py-3 text-right font-medium">Per 10 g</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#242019] font-mono text-[13px] tabular-nums">
                  {[
                    { name: '24K Gold (999)', rate: rates.gold24kPerGram },
                    { name: '22K Gold (916)', rate: rates.gold22kPerGram },
                    { name: '18K Gold (750)', rate: rates.gold18kPerGram },
                    { name: 'Pure Silver (999)', rate: rates.silverPerGram },
                  ].map((row) => (
                    <tr key={row.name}>
                      <td className="px-4 py-3.5 font-sans text-[#EFEAE0]">{row.name}</td>
                      <td className="px-4 py-3.5 text-right text-[#E2C78B]">
                        {formatINR(row.rate)}
                      </td>
                      <td className="px-4 py-3.5 text-right text-[#C8BFB0]">
                        {formatINR(row.rate * 10)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <p className="mt-4 text-xs leading-relaxed text-[#9F9585]">
              Reference entry: {rates.effectiveDate} at {rates.effectiveTime}. {rates.notes}
            </p>
          </div>

          {/* Right: Interactive Automatic Price Calculator */}
          <div className="border border-[#2D271E] bg-[#171410] p-6 sm:p-8 lg:col-span-7">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#2A241C] pb-4">
              <h3 className="font-display text-2xl font-medium text-[#F8F5EE]">
                Verify a Price Calculation
              </h3>
              <span className="text-xs text-[#B8AE9E]">Stone weight deducted automatically</span>
            </div>

            {/* Metal type switcher */}
            <div className="mt-5 flex flex-wrap gap-2">
              {(['GOLD', 'SILVER', 'DIAMOND'] as MetalType[]).map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => handleMetalSwitch(type)}
                  className={`min-h-[38px] border px-4 py-1.5 text-xs font-semibold tracking-[0.04em] transition-colors ${
                    metalType === type
                      ? 'border-[#C5A059] bg-[#C5A059] text-[#0C0B09]'
                      : 'border-[#332C22] text-[#D8CFC0] hover:border-[#C5A059]'
                  }`}
                >
                  {type === 'GOLD' ? 'Gold' : type === 'SILVER' ? 'Silver' : 'Diamond (18K)'}
                </button>
              ))}
            </div>

            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="block text-xs text-[#B8AE9E]">
                Purity
                <select
                  value={purity}
                  onChange={(e) => setPurity(e.target.value as MetalPurity)}
                  className="mt-1.5 min-h-[42px] w-full border border-[#332C22] bg-[#0F0D0A] px-3 text-sm text-[#F8F5EE] focus:border-[#C5A059] focus:outline-none"
                >
                  {purityOptions.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-xs text-[#B8AE9E]">
                Gross Weight (grams)
                <input
                  type="number"
                  min="0"
                  step="0.1"
                  value={grossWeight}
                  onChange={(e) => setGrossWeight(e.target.value)}
                  className="mt-1.5 min-h-[42px] w-full border border-[#332C22] bg-[#0F0D0A] px-3 font-mono text-sm text-[#F8F5EE] tabular-nums focus:border-[#C5A059] focus:outline-none"
                />
              </label>

              <label className="block text-xs text-[#B8AE9E]">
                Stone / Bead Weight (deducted)
                <input
                  type="number"
                  min="0"
                  step="0.1"
                  value={stoneWeight}
                  onChange={(e) => setStoneWeight(e.target.value)}
                  className="mt-1.5 min-h-[42px] w-full border border-[#332C22] bg-[#0F0D0A] px-3 font-mono text-sm text-[#F8F5EE] tabular-nums focus:border-[#C5A059] focus:outline-none"
                />
              </label>

              <label className="block text-xs text-[#B8AE9E]">
                Making Charges (%)
                <input
                  type="number"
                  min="0"
                  step="0.5"
                  value={makingPercent}
                  onChange={(e) => setMakingPercent(e.target.value)}
                  className="mt-1.5 min-h-[42px] w-full border border-[#332C22] bg-[#0F0D0A] px-3 font-mono text-sm text-[#F8F5EE] tabular-nums focus:border-[#C5A059] focus:outline-none"
                />
              </label>

              <label className="block text-xs text-[#B8AE9E]">
                Stone Charges (₹)
                <input
                  type="number"
                  min="0"
                  step="100"
                  value={stoneCharges}
                  onChange={(e) => setStoneCharges(e.target.value)}
                  className="mt-1.5 min-h-[42px] w-full border border-[#332C22] bg-[#0F0D0A] px-3 font-mono text-sm text-[#F8F5EE] tabular-nums focus:border-[#C5A059] focus:outline-none"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="block text-xs text-[#B8AE9E]">
                  Other Charges (₹)
                  <input
                    type="number"
                    min="0"
                    step="50"
                    value={otherCharges}
                    onChange={(e) => setOtherCharges(e.target.value)}
                    className="mt-1.5 min-h-[42px] w-full border border-[#332C22] bg-[#0F0D0A] px-3 font-mono text-sm text-[#F8F5EE] tabular-nums focus:border-[#C5A059] focus:outline-none"
                  />
                </label>

                <label className="block text-xs text-[#B8AE9E]">
                  GST (%)
                  <input
                    type="number"
                    min="0"
                    max="28"
                    step="0.5"
                    value={gstPercent}
                    onChange={(e) => setGstPercent(e.target.value)}
                    className="mt-1.5 min-h-[42px] w-full border border-[#332C22] bg-[#0F0D0A] px-3 font-mono text-sm text-[#F8F5EE] tabular-nums focus:border-[#C5A059] focus:outline-none"
                  />
                </label>
              </div>
            </div>

            {/* Output Breakdown */}
            <dl className="mt-6 space-y-2 border-t border-[#2D271E] pt-5 text-xs text-[#C8BFB0]">
              <div className="flex justify-between">
                <dt>
                  Net Metal Value ({formatGrams(netWeight)} × {formatINR(breakdown.metalRateUsed)}/g)
                </dt>
                <dd className="font-mono text-[#F8F5EE] tabular-nums">
                  {formatINR(breakdown.metalValue)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt>Making Charges ({makingPercent || 0}%)</dt>
                <dd className="font-mono text-[#F8F5EE] tabular-nums">
                  {formatINR(breakdown.makingCharges)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt>Stone &amp; Other Charges</dt>
                <dd className="font-mono text-[#F8F5EE] tabular-nums">
                  {formatINR(breakdown.stoneCharges + breakdown.otherCharges)}
                </dd>
              </div>
              <div className="flex justify-between border-t border-[#26211A] pt-2 text-[#EFEAE0]">
                <dt>Subtotal</dt>
                <dd className="font-mono font-medium tabular-nums">
                  {formatINR(breakdown.subtotal)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt>GST ({breakdown.gstRatePercent}%)</dt>
                <dd className="font-mono text-[#F8F5EE] tabular-nums">
                  {formatINR(breakdown.gstAmount)}
                </dd>
              </div>
              <div className="flex justify-between border-t border-[#3A3227] pt-3 text-base font-semibold text-[#E2C78B]">
                <dt className="font-display text-xl font-medium">Estimated Final Price</dt>
                <dd className="font-mono tabular-nums">{formatINR(breakdown.finalPrice)}</dd>
              </div>
            </dl>
          </div>
        </div>
      </div>
    </section>
  );
}
