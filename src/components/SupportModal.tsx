import { useEffect } from 'react';
import { X } from 'lucide-react';
import { CARE_GUIDE, FAQS, POLICY_ITEMS } from '../data/seedData';

export type SupportTopic = 'faq' | 'care' | 'policies' | null;

interface SupportModalProps {
  topic: SupportTopic;
  onClose: () => void;
}

export function SupportModal({ topic, onClose }: SupportModalProps) {
  useEffect(() => {
    if (!topic) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [topic, onClose]);

  if (!topic) return null;

  const title =
    topic === 'faq'
      ? 'Frequently Asked Questions'
      : topic === 'care'
        ? 'Jewellery Care Guide'
        : 'Delivery, Returns & Order Policy';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0C0B09]/75 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="support-modal-title"
      onClick={onClose}
    >
      <div
        className="animate-modal-in max-h-[85vh] w-full max-w-2xl overflow-y-auto border border-[#D8CFC0] bg-[#F8F5EE] p-6 text-[#171410] sm:p-9"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#DFD8CA] pb-4">
          <h2 id="support-modal-title" className="font-display text-3xl font-semibold">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close guide"
            className="flex h-9 w-9 shrink-0 items-center justify-center text-[#5C5449] hover:text-[#171410]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-6 space-y-6">
          {topic === 'faq' &&
            FAQS.map((item) => (
              <div key={item.q} className="border-b border-[#E7E0D4] pb-5 last:border-b-0">
                <h3 className="text-base font-semibold text-[#171410]">{item.q}</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#524B41]">{item.a}</p>
              </div>
            ))}

          {topic === 'care' &&
            CARE_GUIDE.map((item) => (
              <div key={item.title} className="border-b border-[#E7E0D4] pb-5 last:border-b-0">
                <h3 className="font-display text-2xl font-semibold text-[#171410]">
                  {item.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#524B41]">{item.body}</p>
              </div>
            ))}

          {topic === 'policies' &&
            POLICY_ITEMS.map((item) => (
              <div key={item.title} className="border-b border-[#E7E0D4] pb-5 last:border-b-0">
                <h3 className="font-display text-2xl font-semibold text-[#171410]">
                  {item.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#524B41]">{item.body}</p>
              </div>
            ))}
        </div>
      </div>
    </div>
  );
}
