import { ArrowRight } from 'lucide-react';
import type { DailyMarketRate } from '../types/jewellery';
import { formatINR } from '../utils/pricing';
import { HERO_IMAGE_PATH } from '../data/seedData';
import { JewelleryImage } from './JewelleryImage';

interface HeroProps {
  rates: DailyMarketRate;
  onExploreCatalogue: () => void;
  onViewRates: () => void;
}

export function Hero({ rates, onExploreCatalogue, onViewRates }: HeroProps) {
  const rateItems = [
    { label: '24K Gold (999)', value: rates.gold24kPerGram, unit: 'per gram' },
    { label: '22K Gold (916)', value: rates.gold22kPerGram, unit: 'per gram' },
    { label: '18K Gold (750)', value: rates.gold18kPerGram, unit: 'per gram' },
    { label: 'Silver (999)', value: rates.silverPerGram, unit: 'per gram' },
  ];

  return (
    <section id="top" className="bg-[#0C0B09] text-[#F8F5EE]">
      {/* Main Full-Bleed Campaign Hero */}
      <div className="relative min-h-[540px] w-full overflow-hidden lg:min-h-[620px]">
        <JewelleryImage
          src={HERO_IMAGE_PATH}
          alt="KrushnaHeera Jewellery 22K gold bridal necklace and jhumka set on obsidian stone"
          darkSurface
          objectPosition="object-[68%_center]"
          className="absolute inset-0 h-full w-full"
        />

        {/* Measured scrim guaranteeing >=4.5:1 text legibility */}
        <div
          className="absolute inset-0 bg-gradient-to-r from-[#0C0B09]/95 via-[#0C0B09]/72 to-[#0C0B09]/15"
          aria-hidden="true"
        />
        <div
          className="absolute inset-0 bg-gradient-to-t from-[#0C0B09]/85 via-transparent to-[#0C0B09]/20"
          aria-hidden="true"
        />

        <div className="relative mx-auto flex min-h-[540px] max-w-7xl items-center px-4 py-20 sm:px-6 lg:min-h-[620px] lg:px-10">
          <div className="max-w-xl">
            <p className="mb-4 text-xs font-medium tracking-[0.18em] text-[#DFC180]">
              KrushnaHeera Jewellery
            </p>
            <h1 className="font-display text-[clamp(2.5rem,5vw,4.25rem)] font-medium leading-[1.06] tracking-[-0.01em] text-[#F8F5EE] [text-wrap:balance]">
              Timeless Indian craft, honest daily pricing
            </h1>
            <p className="mt-6 max-w-lg text-[15px] leading-[1.7] text-[#DDD5C6] sm:text-base">
              Explore gold, silver, diamond, and ceremonial imitation jewellery where every
              piece is calculated openly from net weight and the active daily market rate.
            </p>

            <div className="mt-9 flex flex-wrap items-center gap-6">
              <button
                type="button"
                onClick={onExploreCatalogue}
                className="inline-flex min-h-[44px] items-center gap-2.5 bg-[#C5A059] px-7 py-3 text-sm font-semibold tracking-[0.02em] text-[#0C0B09] transition-colors duration-150 hover:bg-[#DFC180] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E2C78B] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0C0B09]"
              >
                Explore Collections
                <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
              </button>

              <button
                type="button"
                onClick={onViewRates}
                className="min-h-[44px] border-b border-[#C5A059]/60 pb-0.5 text-sm font-medium text-[#E2C78B] transition-colors duration-150 hover:border-[#F8F5EE] hover:text-[#F8F5EE] whitespace-nowrap shrink-0"
              >
                View Rate Breakdown
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Full-width Active Market Rate Reference Strip directly beneath Hero */}
      <div className="border-t border-b border-[#26211A] bg-[#13110D]">
        <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6 lg:px-10">
          <div className="grid grid-cols-2 gap-x-6 gap-y-4 lg:grid-cols-5 lg:items-center">
            {rateItems.map((item) => (
              <div key={item.label} className="lg:border-r lg:border-[#26211A] lg:pr-6">
                <p className="text-xs tracking-[0.04em] text-[#B8AE9E]">{item.label}</p>
                <p className="mt-1 font-mono text-lg font-medium text-[#E2C78B] tabular-nums">
                  {formatINR(item.value)}
                  <span className="ml-1.5 font-sans text-xs font-normal text-[#9F9585]">
                    {item.unit}
                  </span>
                </p>
              </div>
            ))}
            <div className="col-span-2 flex flex-col justify-center lg:col-span-1 lg:pl-2">
              <p className="text-xs tracking-[0.04em] text-[#B8AE9E]">Reference Date</p>
              <p className="mt-1 text-sm text-[#EFEAE0] tabular-nums">
                {rates.effectiveDate} · {rates.effectiveTime}
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
