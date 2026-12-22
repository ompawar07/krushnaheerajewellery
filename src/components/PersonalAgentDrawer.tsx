import { type ChangeEvent, type FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  ImagePlus,
  Loader2,
  MessageCircle,
  Mic,
  MicOff,
  Phone,
  RotateCcw,
  Scale,
  Search,
  Send,
  ShoppingBag,
  Sparkles,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { BUSINESS_INFO } from '../data/seedData';
import type {
  BusinessSettings,
  CustomerReview,
  DailyMarketRate,
  JewelleryCategory,
  JewelleryProduct,
  SpecialOffer,
} from '../types/jewellery';
import {
  buildTelLink,
  buildWhatsAppLink,
  calculateProductPrice,
  formatGrams,
  formatINR,
} from '../utils/pricing';
import {
  buildCatalogEntriesForRag,
  buildWebsiteKnowledgeIndex,
  retrieveWebsiteContext,
  type RagSourceRef,
} from '../utils/websiteRag';
import {
  requestPersonalAgent,
  type AgentChatMessage,
} from '../services/aiService';

interface PersonalAgentDrawerProps {
  open: boolean;
  products: JewelleryProduct[];
  rates: DailyMarketRate;
  categories?: JewelleryCategory[];
  offers?: SpecialOffer[];
  reviews?: CustomerReview[];
  settings?: BusinessSettings | null;
  customerProfile?: {
    faceShape: string;
    undertone: string;
    colourPreferences: string[];
    occasion: string;
    budgetBucket: string;
    stylePreference: string;
  } | null;
  initialPrompt?: string | null;
  onClearInitialPrompt: () => void;
  onClose: () => void;
  onSelectProduct: (product: JewelleryProduct) => void;
  onTryOnProduct: (product: JewelleryProduct) => void;
  onAddToCart: (product: JewelleryProduct, size?: string) => void;
}

interface RichMessage {
  id: string;
  role: 'user' | 'agent';
  text: string;
  imagePreview?: string;
  suggestedProductIds?: string[];
  compareProductIds?: string[];
  tryOnProductId?: string;
  showContactCard?: boolean;
  quickPrompts?: string[];
  sources?: RagSourceRef[];
  responseTimeMs?: number;
  mode?: 'ai-rag' | 'instant';
  budgetDetected?: string;
  queryContext?: string;
}

type AgentMode = 'ai-rag' | 'instant';

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const CHAT_STORAGE_KEY = 'kh_agent_chat_v2';

const WELCOME_PROMPTS = [
  "What is today's 22K gold rate?",
  'Best wedding jewellery under ₹1,50,000',
  'How do I download my PDF invoice?',
];

const QUICK_ACTIONS: { label: string; prompt: string }[] = [
  { label: 'Rates', prompt: "What are today's gold and silver rates?" },
  { label: 'Offers', prompt: 'What offers and commitments are available?' },
  { label: 'Care Guide', prompt: 'How do I care for gold, silver and kundan jewellery?' },
  { label: 'Delivery & Returns', prompt: 'What is the delivery, COD and return policy?' },
  { label: 'Under ₹50k', prompt: 'Show in-stock jewellery under ₹50,000' },
  { label: 'Reviews', prompt: 'What do customer reviews say?' },
  { label: 'Contact', prompt: 'How can I contact or WhatsApp the store owners?' },
];

function formatSpeed(ms?: number): string {
  if (!ms || ms <= 0) return '';
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

function makeWelcomeMessage(rates: DailyMarketRate): RichMessage {
  return {
    id: 'welcome',
    role: 'agent',
    text: `Namaste! I am Meera, your KrushnaHeera Jewellery concierge powered by full-website RAG search. Ask me anything about live stock, today's rate (${formatINR(rates.gold22kPerGram)}/g for 22K Gold), offers, care tips, policies, PDF invoices, or upload an outfit photo.`,
    quickPrompts: WELCOME_PROMPTS,
  };
}

function loadSavedMessages(rates: DailyMarketRate): RichMessage[] {
  try {
    const raw = window.localStorage.getItem(CHAT_STORAGE_KEY);
    if (!raw) return [makeWelcomeMessage(rates)];
    const parsed = JSON.parse(raw) as RichMessage[];
    if (!Array.isArray(parsed) || parsed.length === 0) return [makeWelcomeMessage(rates)];
    return parsed.slice(-30);
  } catch {
    return [makeWelcomeMessage(rates)];
  }
}

export function PersonalAgentDrawer({
  open,
  products,
  rates,
  categories,
  offers,
  reviews,
  settings,
  customerProfile,
  initialPrompt,
  onClearInitialPrompt,
  onClose,
  onSelectProduct,
  onTryOnProduct,
  onAddToCart,
}: PersonalAgentDrawerProps) {
  const inStockProducts = useMemo(
    () => products.filter((p) => p.published && p.stockQuantity > 0),
    [products]
  );

  const ragIndex = useMemo(
    () =>
      buildWebsiteKnowledgeIndex({
        rates,
        products: buildCatalogEntriesForRag(products, (p) => calculateProductPrice(p, rates).finalPrice),
        categories,
        offers,
        reviews,
        settings,
      }),
    [rates, products, categories, offers, reviews, settings]
  );

  const [mode, setMode] = useState<AgentMode>('ai-rag');
  const [messages, setMessages] = useState<RichMessage[]>(() => loadSavedMessages(rates));
  const [inputText, setInputText] = useState('');
  const [attachedImage, setAttachedImage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expandedBreakdownId, setExpandedBreakdownId] = useState<string | null>(null);
  const [selectedCompareIds, setSelectedCompareIds] = useState<string[]>([]);
  const [listening, setListening] = useState(false);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);

  const endRef = useRef<HTMLDivElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  const phonePrimary = settings?.primaryPhone || BUSINESS_INFO.primaryPhone;
  const phoneSecondary = settings?.secondaryPhone || BUSINESS_INFO.secondaryPhone;
  const ownerName = settings?.ownerName || BUSINESS_INFO.owner;

  useEffect(() => {
    try {
      const toStore = messages
        .slice(-24)
        .map((m) => ({ ...m, imagePreview: undefined }));
      window.localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(toStore));
    } catch {
      // Ignore storage quota errors
    }
  }, [messages]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  useEffect(() => {
    if (!open && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      setSpeakingMsgId(null);
    }
  }, [open]);

  const stopSpeech = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setSpeakingMsgId(null);
  };

  const toggleSpeak = (msg: RichMessage) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setError('Read-aloud is not supported in this browser.');
      return;
    }
    if (speakingMsgId === msg.id) {
      stopSpeech();
      return;
    }
    stopSpeech();
    const utterance = new SpeechSynthesisUtterance(msg.text.replace(/\s+/g, ' '));
    utterance.lang = 'en-IN';
    utterance.rate = 1.02;
    utterance.onend = () => setSpeakingMsgId(null);
    utterance.onerror = () => setSpeakingMsgId(null);
    setSpeakingMsgId(msg.id);
    window.speechSynthesis.speak(utterance);
  };

  const toggleVoiceInput = () => {
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }

    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRec = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SpeechRec) {
      setError('Voice input is not supported in this browser. Please type your question.');
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.lang = 'en-IN';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript?.trim();
        if (transcript) {
          setInputText((prev) => (prev ? `${prev} ${transcript}` : transcript));
        }
      };
      rec.onerror = () => {
        setListening(false);
        setError('Could not capture voice. Check microphone permission or type your question.');
      };
      rec.onend = () => {
        setListening(false);
      };
      recognitionRef.current = rec;
      setError(null);
      setListening(true);
      rec.start();
    } catch {
      setListening(false);
      setError('Could not start voice input. Please try again.');
    }
  };

  const toggleComparePick = (productId: string) => {
    setSelectedCompareIds((prev) => {
      if (prev.includes(productId)) return prev.filter((id) => id !== productId);
      if (prev.length >= 3) return [...prev.slice(1), productId];
      return [...prev, productId];
    });
  };

  const showComparisonMessage = (ids: string[]) => {
    const valid = ids
      .map((id) => inStockProducts.find((p) => p.id === id))
      .filter((p): p is JewelleryProduct => Boolean(p));
    if (valid.length < 2) return;

    const msg: RichMessage = {
      id: `cmp-${Date.now()}`,
      role: 'agent',
      text: `Side-by-side comparison of ${valid.map((v) => v.name).join(' vs ')} calculated on today's active market rates.`,
      compareProductIds: valid.map((v) => v.id),
      sources: [{ source: 'catalogue', label: 'Live Catalogue', title: 'Selected comparison' }],
      responseTimeMs: 1,
      mode: 'instant',
      quickPrompts: ['Which one is better for weddings?', 'How is gold price calculated?'],
    };
    setMessages((prev) => [...prev, msg]);
    setSelectedCompareIds([]);
  };

  const sendMessage = async (
    textOverride?: string,
    photoOverride?: string | null,
    modeOverride?: AgentMode
  ) => {
    const cleanText = (textOverride ?? inputText).trim();
    const imgToSend = photoOverride !== undefined ? photoOverride : attachedImage;
    const effectiveMode = imgToSend ? 'ai-rag' : modeOverride ?? mode;
    if ((!cleanText && !imgToSend) || loading) return;

    const userMsg: RichMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: cleanText || 'Please match jewellery to this photo.',
      imagePreview: imgToSend || undefined,
    };

    const historyForApi: AgentChatMessage[] = messages
      .filter((m) => m.id !== 'welcome')
      .slice(-6)
      .map((m) => ({ role: m.role, text: m.text }));

    setMessages((prev) => [...prev, userMsg]);
    if (!textOverride) setInputText('');
    setAttachedImage(null);
    setError(null);
    setLoading(true);

    // Instant zero-wait local RAG search across the entire website
    if (effectiveMode === 'instant') {
      const t0 = performance.now();
      const historyText = historyForApi.map((h) => h.text).join(' ');
      const rag = retrieveWebsiteContext(userMsg.text, ragIndex, {
        maxChunks: 6,
        maxProducts: 6,
        historyText,
      });
      const elapsed = Math.max(1, Math.round(performance.now() - t0));

      const agentMsg: RichMessage = {
        id: `a-${Date.now()}`,
        role: 'agent',
        text: rag.instantSummary,
        suggestedProductIds: rag.productChunks
          .filter((c) => c.productId && c.inStock)
          .map((c) => c.productId as string)
          .slice(0, 4),
        compareProductIds: rag.compareProductIds,
        showContactCard: rag.showContactCard,
        sources: rag.sources,
        budgetDetected: rag.budgetConstraint?.label,
        responseTimeMs: elapsed,
        mode: 'instant',
        queryContext: userMsg.text,
        quickPrompts:
          rag.productChunks.length >= 2
            ? ['Compare these items', 'Try AI detailed answer']
            : ["What is today's 22K gold rate?", 'How do I place an order?'],
      };
      setMessages((prev) => [...prev, agentMsg]);
      setLoading(false);
      return;
    }

    try {
      const res = await requestPersonalAgent({
        userMessage: userMsg.text,
        history: historyForApi,
        imageDataUrl: imgToSend,
        products,
        rates,
        siteContext: {
          categories,
          offers,
          reviews,
          settings: settings || undefined,
        },
        customerProfile,
      });

      const agentMsg: RichMessage = {
        id: `a-${Date.now()}`,
        role: 'agent',
        text: res.reply,
        suggestedProductIds: res.suggestedProductIds,
        compareProductIds: res.compareProductIds,
        tryOnProductId: res.tryOnProductId,
        showContactCard: res.showContactCard,
        quickPrompts: res.quickPrompts,
        sources: res.sources,
        responseTimeMs: res.responseTimeMs,
        budgetDetected: res.budgetDetected,
        mode: 'ai-rag',
        queryContext: userMsg.text,
      };
      setMessages((prev) => [...prev, agentMsg]);
    } catch (err) {
      setError(
        err instanceof Error
          ? `${err.message} Switch to Instant Search above for zero-wait website answers.`
          : 'Unable to reach your personal stylist. Try Instant Search above.'
      );
    } finally {
      setLoading(false);
    }
  };

  // Trigger an initial prompt passed from a product Try-On or Detail card
  useEffect(() => {
    if (open && initialPrompt) {
      onClearInitialPrompt();
      void sendMessage(initialPrompt, null, 'ai-rag');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialPrompt]);

  const handlePhotoPick = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Please upload a JPG, PNG, or WebP outfit photo.');
      e.target.value = '';
      return;
    }
    if (file.size > 6 * 1024 * 1024) {
      setError('Photo is too large. Please choose an image under 6 MB.');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setAttachedImage(reader.result);
        setError(null);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleClearChat = () => {
    stopSpeech();
    setSelectedCompareIds([]);
    setError(null);
    const fresh = [makeWelcomeMessage(rates)];
    setMessages(fresh);
    try {
      window.localStorage.removeItem(CHAT_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendMessage();
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#0C0B09]/65"
      role="dialog"
      aria-modal="true"
      aria-label="Personal Jewellery Stylist Agent"
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-md flex-col border-l border-[#C5A059]/45 bg-[#F8F5EE] text-[#171410] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="border-b border-[#2E271E] bg-[#0C0B09] px-4 py-3.5 text-[#F8F5EE]">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center border border-[#C5A059] bg-[#1C1710] text-[#C5A059]">
                <Sparkles className="h-4 w-4" />
              </div>
              <div>
                <h2 className="font-display text-xl font-semibold leading-none">
                  Meera · Personal Agent
                </h2>
                <p className="mt-1 text-[10px] text-[#BFB5A3]">
                  RAG Indexed ({ragIndex.length} sections · {inStockProducts.length} in stock)
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleClearChat}
                title="Clear conversation"
                aria-label="Clear conversation"
                className="flex h-8 w-8 items-center justify-center text-[#BFB5A3] hover:text-[#C5A059]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close personal agent"
                className="flex h-8 w-8 items-center justify-center text-[#BFB5A3] hover:text-[#F8F5EE]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Fast Mode Toggle */}
          <div className="mt-3 grid grid-cols-2 gap-1.5 border border-[#2E271E] bg-[#161411] p-1">
            <button
              type="button"
              onClick={() => setMode('ai-rag')}
              className={`inline-flex items-center justify-center gap-1.5 py-1.5 text-[10px] font-semibold transition-colors ${
                mode === 'ai-rag'
                  ? 'bg-[#C5A059] text-[#0C0B09]'
                  : 'text-[#BFB5A3] hover:text-[#F8F5EE]'
              }`}
            >
              <Zap className="h-3 w-3" />
              AI + RAG (Fast)
            </button>
            <button
              type="button"
              onClick={() => setMode('instant')}
              className={`inline-flex items-center justify-center gap-1.5 py-1.5 text-[10px] font-semibold transition-colors ${
                mode === 'instant'
                  ? 'bg-[#C5A059] text-[#0C0B09]'
                  : 'text-[#BFB5A3] hover:text-[#F8F5EE]'
              }`}
            >
              <Search className="h-3 w-3" />
              Instant Search
            </button>
          </div>
        </div>

        {/* One-Tap Website Knowledge Strip */}
        <div className="flex gap-1.5 overflow-x-auto border-b border-[#DFD8CA] bg-[#EFEAE0] px-3 py-2">
          {QUICK_ACTIONS.map((qa) => (
            <button
              key={qa.label}
              type="button"
              disabled={loading}
              onClick={() => void sendMessage(qa.prompt, null)}
              className="shrink-0 whitespace-nowrap border border-[#D8CFC0] bg-white px-2.5 py-1 text-[10px] font-medium text-[#3D372F] hover:border-[#C5A059] hover:text-[#0C0B09] disabled:opacity-50"
            >
              {qa.label}
            </button>
          ))}
        </div>

        {/* Messages */}
        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          {messages.map((msg) => {
            const suggested = (msg.suggestedProductIds || [])
              .map((id) => inStockProducts.find((p) => p.id === id))
              .filter((p): p is JewelleryProduct => Boolean(p));
            const compareList = (msg.compareProductIds || [])
              .map((id) => inStockProducts.find((p) => p.id === id))
              .filter((p): p is JewelleryProduct => Boolean(p));
            const tryOnProd = msg.tryOnProductId
              ? inStockProducts.find((p) => p.id === msg.tryOnProductId)
              : undefined;

            return (
              <div
                key={msg.id}
                className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[92%] px-3.5 py-2.5 text-xs leading-relaxed ${
                    msg.role === 'user'
                      ? 'bg-[#0C0B09] text-[#F8F5EE]'
                      : 'border border-[#DFD8CA] bg-white text-[#231F19]'
                  }`}
                >
                  {msg.imagePreview && (
                    <img
                      src={msg.imagePreview}
                      alt="Uploaded outfit"
                      className="mb-2 max-h-36 w-auto object-cover"
                    />
                  )}
                  <p className="whitespace-pre-line">{msg.text}</p>

                  {/* Agent meta row: RAG sources, latency, read-aloud */}
                  {msg.role === 'agent' && msg.id !== 'welcome' && (
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[#EFEAE0] pt-1.5 text-[10px] text-[#7A7062]">
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="font-semibold text-[#8E6A26]">
                          {msg.mode === 'instant' ? 'Instant RAG' : 'AI + RAG'}
                          {msg.responseTimeMs ? ` · ${formatSpeed(msg.responseTimeMs)}` : ''}
                        </span>
                        {msg.budgetDetected && (
                          <span className="bg-[#EFEAE0] px-1.5 py-0.5 text-[#3D372F]">
                            {msg.budgetDetected}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleSpeak(msg)}
                        title={speakingMsgId === msg.id ? 'Stop reading' : 'Read aloud'}
                        aria-label={speakingMsgId === msg.id ? 'Stop reading reply' : 'Read reply aloud'}
                        className="inline-flex items-center gap-1 text-[#6E6456] hover:text-[#171410]"
                      >
                        {speakingMsgId === msg.id ? (
                          <>
                            <VolumeX className="h-3 w-3 text-[#8C2B2B]" />
                            <span>Stop</span>
                          </>
                        ) : (
                          <>
                            <Volume2 className="h-3 w-3" />
                            <span>Listen</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}

                  {msg.role === 'agent' && msg.sources && msg.sources.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {msg.sources.map((src, i) => (
                        <span
                          key={`${src.source}-${i}`}
                          title={src.title}
                          className="border border-[#E4DDD0] bg-[#FAF8F4] px-1.5 py-0.5 text-[9px] font-medium text-[#5C5449]"
                        >
                          {src.label}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Direct Contact & WhatsApp Card */}
                {msg.showContactCard && (
                  <div className="mt-2 w-full border border-[#C5A059] bg-[#FAF8F4] p-3 text-xs">
                    <p className="font-display text-sm font-semibold text-[#171410]">
                      {BUSINESS_INFO.name}
                    </p>
                    <p className="text-[11px] text-[#5C5449]">Owners: {ownerName}</p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <a
                        href={buildTelLink(phonePrimary)}
                        className="inline-flex items-center gap-1 bg-[#0C0B09] px-2.5 py-1.5 text-[10px] font-semibold text-[#F8F5EE] hover:bg-[#C5A059] hover:text-[#0C0B09]"
                      >
                        <Phone className="h-3 w-3" />
                        {phonePrimary}
                      </a>
                      <a
                        href={buildTelLink(phoneSecondary)}
                        className="inline-flex items-center gap-1 border border-[#171410] px-2.5 py-1.5 text-[10px] font-semibold text-[#171410] hover:bg-[#EFEAE0]"
                      >
                        <Phone className="h-3 w-3" />
                        {phoneSecondary}
                      </a>
                      <a
                        href={buildWhatsAppLink(
                          phonePrimary,
                          `Hello KrushnaHeera Jewellery, I have a question: ${msg.queryContext || 'Jewellery enquiry'}`
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 border border-[#2F6A42] bg-[#EDF5EF] px-2.5 py-1.5 text-[10px] font-semibold text-[#1F4B2D] hover:bg-[#DCECE1]"
                      >
                        <MessageCircle className="h-3 w-3" />
                        WhatsApp
                      </a>
                    </div>
                  </div>
                )}

                {/* Direct Try-On action button when agent identifies a piece */}
                {tryOnProd && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onTryOnProduct(tryOnProd);
                    }}
                    className="mt-2 inline-flex items-center gap-1.5 bg-[#C5A059] px-3 py-1.5 text-[11px] font-semibold text-[#0C0B09] hover:bg-[#D8B672]"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    Open Live Try-On: {tryOnProd.name}
                  </button>
                )}

                {/* Inline Side-by-Side Comparison Matrix */}
                {compareList.length >= 2 && (
                  <div className="mt-2.5 w-full overflow-x-auto border border-[#C5A059]/60 bg-white">
                    <div className="flex items-center gap-1.5 border-b border-[#EFEAE0] bg-[#FAF8F4] px-2.5 py-1.5 text-[10px] font-semibold text-[#8E6A26]">
                      <Scale className="h-3 w-3" />
                      Side-by-Side Comparison
                    </div>
                    <table className="w-full text-left text-[10px]">
                      <thead>
                        <tr className="border-b border-[#EFEAE0]">
                          <th className="p-2 text-[#6E6456]">Detail</th>
                          {compareList.map((cp) => (
                            <th key={cp.id} className="p-2 font-display text-[11px] font-semibold text-[#171410]">
                              {cp.name.length > 20 ? `${cp.name.slice(0, 18)}…` : cp.name}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F3EEE4] font-mono tabular-nums">
                        <tr>
                          <td className="p-2 font-sans text-[#6E6456]">Price</td>
                          {compareList.map((cp) => (
                            <td key={cp.id} className="p-2 font-semibold text-[#8E6A26]">
                              {formatINR(calculateProductPrice(cp, rates).finalPrice)}
                            </td>
                          ))}
                        </tr>
                        <tr>
                          <td className="p-2 font-sans text-[#6E6456]">Purity</td>
                          {compareList.map((cp) => (
                            <td key={cp.id} className="p-2 font-sans">{cp.purity}</td>
                          ))}
                        </tr>
                        <tr>
                          <td className="p-2 font-sans text-[#6E6456]">Net Wt.</td>
                          {compareList.map((cp) => (
                            <td key={cp.id} className="p-2">{formatGrams(cp.netWeightGrams)}</td>
                          ))}
                        </tr>
                        <tr>
                          <td className="p-2 font-sans text-[#6E6456]">Making</td>
                          {compareList.map((cp) => (
                            <td key={cp.id} className="p-2">
                              {formatINR(calculateProductPrice(cp, rates).makingCharges)}
                            </td>
                          ))}
                        </tr>
                        <tr>
                          <td className="p-2 font-sans text-[#6E6456]">Stock</td>
                          {compareList.map((cp) => (
                            <td key={cp.id} className="p-2 font-sans text-[#1E4D2B]">
                              {cp.stockQuantity} left
                            </td>
                          ))}
                        </tr>
                        <tr>
                          <td className="p-2 font-sans text-[#6E6456]">Action</td>
                          {compareList.map((cp) => (
                            <td key={cp.id} className="p-2">
                              <button
                                type="button"
                                onClick={() => onAddToCart(cp, cp.sizes[0])}
                                className="bg-[#0C0B09] px-2 py-1 font-sans text-[9px] font-semibold text-[#F8F5EE] hover:bg-[#C5A059] hover:text-[#0C0B09]"
                              >
                                Add
                              </button>
                            </td>
                          ))}
                        </tr>
                      </tbody>
                    </table>
                  </div>
                )}

                {/* Real In-Stock Product Cards inside chat */}
                {suggested.length > 0 && (
                  <div className="mt-2.5 w-full space-y-2">
                    {suggested.map((prod) => {
                      const breakdown = calculateProductPrice(prod, rates);
                      const isExpanded = expandedBreakdownId === `${msg.id}-${prod.id}`;
                      const isPickedCompare = selectedCompareIds.includes(prod.id);
                      return (
                        <div
                          key={prod.id}
                          className={`border bg-white p-2 ${
                            isPickedCompare ? 'border-[#C5A059]' : 'border-[#DFD8CA]'
                          }`}
                        >
                          <div className="flex gap-2.5">
                            <img
                              src={prod.imageUrl}
                              alt={prod.name}
                              className={`h-16 w-16 shrink-0 object-cover ${prod.imagePosition ?? 'object-center'}`}
                            />
                            <div className="min-w-0 flex-1">
                              <p className="truncate font-display text-sm font-semibold text-[#171410]">
                                {prod.name}
                              </p>
                              <p className="text-[10px] text-[#6E6456]">
                                {prod.purity} · <span className="text-[#1E4D2B]">{prod.stockQuantity} in stock</span>
                              </p>
                              <p className="mt-0.5 font-mono text-xs font-semibold text-[#8E6A26]">
                                {formatINR(breakdown.finalPrice)}
                              </p>
                              <div className="mt-1.5 flex flex-wrap gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    onClose();
                                    onTryOnProduct(prod);
                                  }}
                                  className="inline-flex items-center gap-1 bg-[#0C0B09] px-2 py-1 text-[10px] font-semibold text-[#F8F5EE] hover:bg-[#C5A059] hover:text-[#0C0B09]"
                                >
                                  <Camera className="h-2.5 w-2.5" />
                                  Try On
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    onClose();
                                    onSelectProduct(prod);
                                  }}
                                  className="border border-[#D8CFC0] px-2 py-1 text-[10px] font-medium hover:border-[#171410]"
                                >
                                  Details
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onAddToCart(prod, prod.sizes[0])}
                                  className="inline-flex items-center gap-1 border border-[#C5A059] px-2 py-1 text-[10px] font-medium text-[#8E6A26] hover:bg-[#EFEAE0]"
                                >
                                  <ShoppingBag className="h-2.5 w-2.5" />
                                  Add
                                </button>
                                <button
                                  type="button"
                                  aria-pressed={isPickedCompare}
                                  onClick={() => toggleComparePick(prod.id)}
                                  className={`inline-flex items-center gap-1 border px-1.5 py-1 text-[10px] font-medium ${
                                    isPickedCompare
                                      ? 'border-[#8E6A26] bg-[#C5A059]/20 text-[#171410]'
                                      : 'border-[#D8CFC0] text-[#6E6456] hover:border-[#171410]'
                                  }`}
                                >
                                  {isPickedCompare ? (
                                    <Check className="h-2.5 w-2.5" />
                                  ) : (
                                    <Scale className="h-2.5 w-2.5" />
                                  )}
                                  Compare
                                </button>
                              </div>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() =>
                              setExpandedBreakdownId(isExpanded ? null : `${msg.id}-${prod.id}`)
                            }
                            className="mt-1.5 flex w-full items-center justify-between border-t border-[#F3EEE4] pt-1 text-[10px] text-[#6E6456] hover:text-[#171410]"
                          >
                            <span>Price breakdown ({formatGrams(prod.netWeightGrams)} net)</span>
                            {isExpanded ? (
                              <ChevronUp className="h-3 w-3" />
                            ) : (
                              <ChevronDown className="h-3 w-3" />
                            )}
                          </button>

                          {isExpanded && (
                            <div className="mt-1.5 grid grid-cols-2 gap-x-3 gap-y-0.5 bg-[#FAF8F4] p-2 font-mono text-[10px] text-[#4F483E] tabular-nums">
                              <span>Metal Value:</span>
                              <span className="text-right">{formatINR(breakdown.metalValue)}</span>
                              <span>Making:</span>
                              <span className="text-right">{formatINR(breakdown.makingCharges)}</span>
                              <span>Stone/Other:</span>
                              <span className="text-right">
                                {formatINR(breakdown.stoneCharges + breakdown.otherCharges)}
                              </span>
                              <span>GST ({breakdown.gstRatePercent}%):</span>
                              <span className="text-right">{formatINR(breakdown.gstAmount)}</span>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Quick follow-up chips */}
                {msg.role === 'agent' && msg.quickPrompts && msg.quickPrompts.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {msg.quickPrompts.map((qp) => (
                      <button
                        key={qp}
                        type="button"
                        disabled={loading}
                        onClick={() => {
                          if (qp === 'Try AI detailed answer') {
                            const lastUser = [...messages].reverse().find((m) => m.role === 'user');
                            void sendMessage(lastUser?.text || qp, null, 'ai-rag');
                          } else {
                            void sendMessage(qp, null);
                          }
                        }}
                        className="border border-[#D8CFC0] bg-[#EFEAE0] px-2.5 py-1 text-[10px] font-medium text-[#3D372F] hover:border-[#C5A059]"
                      >
                        {qp}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}

          {loading && (
            <div className="inline-flex items-center gap-2 border border-[#DFD8CA] bg-white px-3 py-2 text-xs text-[#6E6456]">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#8E6A26]" />
              {mode === 'instant'
                ? 'Searching website knowledge…'
                : 'Searching website RAG & crafting fast reply…'}
            </div>
          )}

          {error && (
            <p className="border border-[#8C2B2B]/40 bg-[#F9ECEA] px-3 py-2 text-xs text-[#7D2222]">
              {error}
            </p>
          )}

          <div ref={endRef} />
        </div>

        {/* Sticky Compare Bar when shopper checks 2+ products */}
        {selectedCompareIds.length > 0 && (
          <div className="flex items-center justify-between gap-2 border-t border-[#C5A059] bg-[#161411] px-3 py-2 text-[11px] text-[#F8F5EE]">
            <span>{selectedCompareIds.length} selected to compare</span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedCompareIds([])}
                className="px-2 py-1 text-[10px] text-[#BFB5A3] hover:text-[#F8F5EE]"
              >
                Clear
              </button>
              <button
                type="button"
                disabled={selectedCompareIds.length < 2}
                onClick={() => showComparisonMessage(selectedCompareIds)}
                className="inline-flex items-center gap-1 bg-[#C5A059] px-2.5 py-1 text-[10px] font-semibold text-[#0C0B09] disabled:opacity-45"
              >
                <Scale className="h-3 w-3" />
                Compare ({selectedCompareIds.length})
              </button>
            </div>
          </div>
        )}

        {/* Input Composer */}
        <form onSubmit={handleSubmit} className="border-t border-[#DFD8CA] bg-white p-3">
          {attachedImage && (
            <div className="mb-2 flex items-center gap-2 border border-[#DFD8CA] bg-[#F8F5EE] p-1.5">
              <img src={attachedImage} alt="Attached" className="h-10 w-10 object-cover" />
              <span className="flex-1 text-[11px] text-[#5C5449]">
                Photo attached for AI outfit match
              </span>
              <button
                type="button"
                onClick={() => setAttachedImage(null)}
                className="text-[#7A7062] hover:text-[#171410]"
                aria-label="Remove attached photo"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          <div className="flex items-end gap-1.5">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              title="Attach outfit photo"
              aria-label="Attach outfit photo"
              className="flex h-10 w-10 shrink-0 items-center justify-center border border-[#D8CFC0] text-[#5C5449] hover:border-[#C5A059] hover:text-[#171410]"
            >
              <ImagePlus className="h-4 w-4" />
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handlePhotoPick}
              className="hidden"
            />
            <button
              type="button"
              onClick={toggleVoiceInput}
              title={listening ? 'Stop voice input' : 'Speak your question'}
              aria-label={listening ? 'Stop voice input' : 'Speak your question'}
              className={`flex h-10 w-10 shrink-0 items-center justify-center border ${
                listening
                  ? 'border-[#8C2B2B] bg-[#FBEFEF] text-[#8C2B2B]'
                  : 'border-[#D8CFC0] text-[#5C5449] hover:border-[#C5A059] hover:text-[#171410]'
              }`}
            >
              {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>
            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder={
                mode === 'instant'
                  ? 'Instant search rates, stock, FAQ, policy...'
                  : 'Ask anything on this website...'
              }
              className="min-h-[40px] flex-1 border border-[#D8CFC0] bg-[#FAF8F4] px-3 text-xs focus:border-[#C5A059] focus:outline-none"
            />
            <button
              type="submit"
              disabled={loading || (!inputText.trim() && !attachedImage)}
              aria-label="Send message"
              className="flex h-10 w-10 shrink-0 items-center justify-center bg-[#0C0B09] text-[#F8F5EE] hover:bg-[#C5A059] hover:text-[#0C0B09] disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
