import { MessageCircle, Phone } from 'lucide-react';
import { BUSINESS_INFO, CATEGORY_GROUPS } from '../data/seedData';
import type { CategoryGroup } from '../types/jewellery';
import { buildTelLink, buildWhatsAppLink } from '../utils/pricing';
import type { SupportTopic } from './SupportModal';

interface FooterProps {
  isAdmin: boolean;
  onSelectGroup: (group: CategoryGroup) => void;
  onOpenSupport: (topic: Exclude<SupportTopic, null>) => void;
  onOpenTryOn: () => void;
  onOpenFinder: () => void;
  onOpenAccount: () => void;
  onOpenAdmin: () => void;
  onNavigateSection: (sectionId: string) => void;
}

export function Footer({
  isAdmin,
  onSelectGroup,
  onOpenSupport,
  onOpenTryOn,
  onOpenFinder,
  onOpenAccount,
  onOpenAdmin,
  onNavigateSection,
}: FooterProps) {
  return (
    <footer className="border-t border-[#26211A] bg-[#0C0B09] text-[#DCD5C7] print:hidden">
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-10">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-2 lg:grid-cols-4">
          <div>
            <p className="font-display text-2xl font-semibold tracking-[0.06em] text-[#E2C78B]">
              {BUSINESS_INFO.name}
            </p>
            <p className="mt-3 max-w-xs text-xs leading-relaxed text-[#A79D8E]">
              {BUSINESS_INFO.tagline}
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <a
                href={buildTelLink(BUSINESS_INFO.primaryPhone)}
                className="inline-flex min-h-[38px] items-center gap-1.5 border border-[#C5A059]/60 px-3.5 text-xs font-medium text-[#E2C78B] hover:bg-[#C5A059] hover:text-[#0C0B09]"
              >
                <Phone className="h-3.5 w-3.5" strokeWidth={1.75} />
                Call
              </a>
              <a
                href={buildWhatsAppLink(
                  BUSINESS_INFO.primaryPhone,
                  'Hello KrushnaHeera Jewellery, I would like assistance with your jewellery collection.'
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[38px] items-center gap-1.5 border border-[#3B3328] px-3.5 text-xs font-medium text-[#EFEAE0] hover:border-[#C5A059] hover:text-[#E2C78B]"
              >
                <MessageCircle className="h-3.5 w-3.5" strokeWidth={1.75} />
                WhatsApp
              </a>
            </div>
          </div>

          <div>
            <h3 className="text-xs font-semibold tracking-[0.12em] text-[#E2C78B]">
              Collections &amp; Tools
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm">
              {CATEGORY_GROUPS.map((group) => (
                <li key={group.id}>
                  <button
                    type="button"
                    onClick={() => onSelectGroup(group.id)}
                    className="text-[#C8BFB0] hover:text-[#E2C78B]"
                  >
                    {group.label}
                  </button>
                </li>
              ))}
              <li>
                <button type="button" onClick={onOpenTryOn} className="text-[#C8BFB0] hover:text-[#E2C78B]">
                  Virtual Try-On Studio
                </button>
              </li>
              <li>
                <button type="button" onClick={onOpenFinder} className="text-[#C8BFB0] hover:text-[#E2C78B]">
                  Jewellery Finder
                </button>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-semibold tracking-[0.12em] text-[#E2C78B]">
              Customer Care
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li>
                <button type="button" onClick={() => onNavigateSection('rates')} className="text-[#C8BFB0] hover:text-[#E2C78B]">
                  Daily Market Rates
                </button>
              </li>
              <li>
                <button type="button" onClick={onOpenAccount} className="text-[#C8BFB0] hover:text-[#E2C78B]">
                  Orders &amp; Account
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onOpenSupport('faq')} className="text-[#C8BFB0] hover:text-[#E2C78B]">
                  Frequently Asked Questions
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onOpenSupport('care')} className="text-[#C8BFB0] hover:text-[#E2C78B]">
                  Jewellery Care Guide
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onOpenSupport('policies')} className="text-[#C8BFB0] hover:text-[#E2C78B]">
                  Delivery &amp; Return Policy
                </button>
              </li>
              {isAdmin && (
                <li>
                  <button type="button" onClick={onOpenAdmin} className="font-semibold text-[#E2C78B] hover:underline">
                    Admin Dashboard
                  </button>
                </li>
              )}
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-semibold tracking-[0.12em] text-[#E2C78B]">
              Direct Contact
            </h3>
            <dl className="mt-4 space-y-3 text-sm text-[#C8BFB0]">
              <div>
                <dt className="text-xs text-[#8D8374]">Owners</dt>
                <dd className="mt-0.5 text-[#EFEAE0]">{BUSINESS_INFO.owner}</dd>
              </div>
              <div>
                <dt className="text-xs text-[#8D8374]">Phone Numbers</dt>
                <dd className="mt-0.5 flex flex-col gap-1 font-mono text-[13px] tabular-nums">
                  <a href={buildTelLink(BUSINESS_INFO.primaryPhone)} className="text-[#E2C78B] hover:underline">
                    +91 {BUSINESS_INFO.primaryPhone}
                  </a>
                  <a href={buildTelLink(BUSINESS_INFO.secondaryPhone)} className="text-[#E2C78B] hover:underline">
                    +91 {BUSINESS_INFO.secondaryPhone}
                  </a>
                </dd>
              </div>
            </dl>
          </div>
        </div>

        <div className="mt-14 flex flex-col items-start justify-between gap-3 border-t border-[#221E18] pt-6 text-xs text-[#8D8374] sm:flex-row sm:items-center">
          <p>© {new Date().getFullYear()} {BUSINESS_INFO.name}. All rights reserved.</p>
          <p>Pay at Store · Cash on Delivery Enquiry · WhatsApp Order Assistance</p>
        </div>
      </div>
    </footer>
  );
}
