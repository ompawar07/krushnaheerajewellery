import { type ChangeEvent, type FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Eye,
  Heart,
  Layers,
  Loader2,
  Send,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import type { DailyMarketRate, JewelleryProduct } from '../types/jewellery';
import {
  BUDGET_OPTIONS,
  FACE_SHAPES,
  JEWELLERY_COLOURS,
  STYLIST_OCCASIONS,
  STYLE_PREFERENCES,
  UNDERTONES,
  type CustomerStyleProfile,
  type FaceAnalysisResult,
  type JewelleryColour,
  type StylistActionIntent,
} from '../types/stylist';
import {
  FACE_SHAPE_GUIDES,
  METAL_COLOUR_GUIDE,
  analyzeFacePhoto,
  getBudgetRange,
  getUndertoneColourExplanation,
  inferProductJewelleryColours,
  isPriceInBudget,
} from '../utils/faceAnalysis';
import { calculateProductPrice, formatINR } from '../utils/pricing';
import {
  requestPersonalAgent,
  requestStylistRecommendations,
  type AIStylistRecommendResponse,
  type AgentChatMessage,
} from '../services/aiService';

interface AIStylistSectionProps {
  products: JewelleryProduct[];
  rates: DailyMarketRate;
  wishlistIds: string[];
  sharedFacePhoto: string | null;
  onSharedFacePhotoChange: (dataUrl: string | null) => void;
  profile: CustomerStyleProfile;
  onProfileChange: (next: CustomerStyleProfile) => void;
  onTryVirtually: (product: JewelleryProduct) => void;
  onViewProduct: (product: JewelleryProduct) => void;
  onToggleWishlist: (productId: string) => void;
}

interface StylistChatEntry {
  id: string;
  role: 'user' | 'agent';
  text: string;
  suggestedProductIds?: string[];
  tryOnProductId?: string;
}

const CONVERSATION_STARTERS = [
  'Which earrings suit my face?',
  'Which gold colour should I choose?',
  'Suggest wedding jewellery',
  'Recommend jewellery under ₹5,000',
  'Which necklace matches these earrings?',
];

export function AIStylistSection({
  products,
  rates,
  wishlistIds,
  sharedFacePhoto,
  onSharedFacePhotoChange,
  profile,
  onProfileChange,
  onTryVirtually,
  onViewProduct,
  onToggleWishlist,
}: AIStylistSectionProps) {
  const inStockProducts = useMemo(
    () => products.filter((p) => p.published && p.stockQuantity > 0),
    [products]
  );

  const [analysis, setAnalysis] = useState<FaceAnalysisResult | null>(null);
  const [analyzingFace, setAnalyzingFace] = useState(false);
  const [faceError, setFaceError] = useState<string | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const [activeIntent, setActiveIntent] = useState<StylistActionIntent>('find-perfect');
  const [baseMatchProductId, setBaseMatchProductId] = useState<string>('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiResult, setAiResult] = useState<AIStylistRecommendResponse | null>(null);

  // Conversational AI Stylist state
  const [chatMessages, setChatMessages] = useState<StylistChatEntry[]>([
    {
      id: 'intro',
      role: 'agent',
      text: 'Namaste! I am Meera, your KRUSHNAHEERA AI jewellery stylist. Upload your face photo or pick your preferences above, then ask me anything — I recommend only real in-stock pieces linked directly to Virtual Try-On.',
    },
  ]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.pause();
      videoRef.current.srcObject = null;
    }
  }, []);

  useEffect(() => {
    return () => stopCamera();
  }, [stopCamera]);

  // Clear stale AI response when customer changes filters so cards immediately reflect budget/occasion/colour
  const profileKey = `${profile.faceShape}|${profile.undertone}|${profile.occasion}|${profile.budgetBucket}|${profile.stylePreference}|${profile.colourPreferences.join(',')}`;
  const prevProfileKeyRef = useRef(profileKey);
  useEffect(() => {
    if (prevProfileKeyRef.current !== profileKey) {
      prevProfileKeyRef.current = profileKey;
      setAiResult(null);
    }
  }, [profileKey]);

  // Run free on-device MediaPipe face shape + cheek skin-tone analysis
  const runFaceAnalysis = useCallback(
    async (dataUrl: string) => {
      setAnalyzingFace(true);
      setFaceError(null);
      try {
        const res = await analyzeFacePhoto(dataUrl);
        if (!res) {
          setAnalysis(null);
          setFaceError(
            'Could not clearly detect facial landmarks in this photo. Please try a well-lit front-facing photo or select your face shape manually below.'
          );
          return;
        }
        setAnalysis(res);
        onProfileChange({
          ...profile,
          faceShape: res.faceShape,
          undertone: res.undertone,
        });
      } catch {
        setFaceError('Face analysis could not run on this image. You can select your preferences manually.');
      } finally {
        setAnalyzingFace(false);
      }
    },
    [profile, onProfileChange]
  );

  const handlePhotoUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!/^image\/(jpeg|jpg|png|webp)$/i.test(file.type)) {
      setFaceError('Please upload a valid JPG, PNG, or WebP face photograph.');
      e.target.value = '';
      return;
    }
    if (file.size > 6 * 1024 * 1024) {
      setFaceError('This photo is too large (max 6 MB). Please choose a smaller JPG or PNG photo.');
      e.target.value = '';
      return;
    }
    stopCamera();
    setCameraOpen(false);
    setCameraError(null);
    setFaceError(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        const url = reader.result;
        onSharedFacePhotoChange(url);
        void runFaceAnalysis(url);
      }
    };
    reader.onerror = () => {
      setFaceError('Could not read the selected file. Please try another photo.');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleStartCamera = async () => {
    setCameraError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError('Camera access is unavailable in this view. Please upload a clear selfie photo instead.');
      return;
    }
    try {
      stopCamera();
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'user' }, width: { ideal: 960 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOpen(true);
      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play().catch(() => {});
        }
      }, 60);
    } catch {
      setCameraError('Camera permission was denied or unavailable. Please upload a photo instead.');
    }
  };

  const handleCapturePhoto = () => {
    const vid = videoRef.current;
    if (!vid || vid.videoWidth <= 0) return;
    const canvas = document.createElement('canvas');
    canvas.width = vid.videoWidth;
    canvas.height = vid.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    // Save mirrored frame so left/right matches customer expectation
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
    stopCamera();
    setCameraOpen(false);
    onSharedFacePhotoChange(dataUrl);
    void runFaceAnalysis(dataUrl);
  };

  const toggleColourPref = (colour: JewelleryColour) => {
    const exists = profile.colourPreferences.includes(colour);
    const next = exists
      ? profile.colourPreferences.filter((c) => c !== colour)
      : [...profile.colourPreferences, colour];
    onProfileChange({
      ...profile,
      colourPreferences: next.length > 0 ? next : [colour],
    });
  };

  const runAIStylist = useCallback(
    async (intent: StylistActionIntent) => {
      setActiveIntent(intent);
      setAiError(null);
      if (intent === 'analyze-face') {
        if (sharedFacePhoto) {
          await runFaceAnalysis(sharedFacePhoto);
        } else {
          fileInputRef.current?.click();
          return;
        }
      }
      if (inStockProducts.length === 0) {
        setAiError('No in-stock products available in the catalogue right now.');
        return;
      }
      setAiLoading(true);
      try {
        const res = await requestStylistRecommendations({
          products: inStockProducts,
          rates,
          profile,
          actionIntent: intent,
          baseProductId: intent === 'matching' ? baseMatchProductId || undefined : undefined,
          faceImageDataUrl: sharedFacePhoto || undefined,
        });
        setAiResult(res);
      } catch (err) {
        setAiError(err instanceof Error ? err.message : 'Unable to fetch AI recommendations right now.');
      } finally {
        setAiLoading(false);
      }
    },
    [sharedFacePhoto, runFaceAnalysis, inStockProducts, rates, profile, baseMatchProductId]
  );

  // Instant deterministic local ranking shown before/alongside Gemini AI call so cards ALWAYS reflect real DB items
  const localRanking = useMemo(() => {
    const shapeGuide = FACE_SHAPE_GUIDES[profile.faceShape];
    const shapeKeywords = shapeGuide.recommendedEarrings.join(' ').toLowerCase();

    const priced = inStockProducts.map((p) => ({
      product: p,
      price: calculateProductPrice(p, rates).finalPrice,
      colours: inferProductJewelleryColours(p),
    }));

    const budgetMatched = priced.filter((item) => isPriceInBudget(item.price, profile.budgetBucket));
    const closestAlternativesUsed = budgetMatched.length === 0;
    const pool = budgetMatched.length > 0 ? budgetMatched : [...priced].sort((a, b) => a.price - b.price);

    const scored = pool
      .filter((entry) => {
        const txt = `${entry.product.categoryName} ${entry.product.name}`.toLowerCase();
        if (activeIntent === 'earrings') return /earring|jhumka|stud|hoop|chandbali|bali|drop/.test(txt);
        if (activeIntent === 'necklaces') return /necklace|haar|choker|mangalsutra|chain|pendant/.test(txt);
        return true;
      })
      .map((entry) => {
        const p = entry.product;
        const txt = `${p.name} ${p.description} ${p.categoryName} ${p.occasionTags.join(' ')}`.toLowerCase();
        let score = 56;
        const colourHit = entry.colours.some((c) => profile.colourPreferences.includes(c));
        if (colourHit) score += 16;
        const toneHit = entry.colours.some((c) => METAL_COLOUR_GUIDE[c].bestWith.includes(profile.undertone));
        if (toneHit) score += 7;
        const occHit = p.occasionTags.some((t) =>
          t.toLowerCase().includes(profile.occasion.toLowerCase().split(' ')[0])
        ) || txt.includes(profile.occasion.toLowerCase().split(' ')[0]);
        if (occHit) score += 10;
        const shapeWordHit = shapeKeywords
          .split(/\W+/)
          .filter((w) => w.length > 3)
          .some((w) => txt.includes(w));
        if (shapeWordHit) score += 8;
        if (profile.stylePreference === 'Royal Bridal' && /bridal|haar|choker|set/.test(txt)) score += 6;
        if (profile.stylePreference === 'Minimal Modern' && /stud|chain|ring|diamond|silver/.test(txt)) score += 6;
        if (profile.stylePreference === 'Classic Everyday' && /daily|mangalsutra|chain|stud|ring/.test(txt)) score += 6;
        if (closestAlternativesUsed) score = Math.min(72, score);

        const primaryColour = entry.colours[0] || 'Yellow Gold';
        return {
          product: p,
          price: entry.price,
          colours: entry.colours,
          score: Math.max(40, Math.min(97, score)),
          reason: `${primaryColour} ${p.categoryName} selected for ${profile.occasion.toLowerCase()} and ${profile.faceShape} face balance.`,
          colourNote: `${primaryColour} complements ${profile.undertone.toLowerCase()} undertone preferences.`,
          faceShapeNote: shapeWordHit
            ? `Matches ${profile.faceShape} styling cues.`
            : `Flexible option for ${profile.faceShape} proportions.`,
          pairingIds: [] as string[],
        };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 6);

    return {
      items: scored,
      budgetExactMatchCount: budgetMatched.length,
      closestAlternativesUsed,
    };
  }, [inStockProducts, rates, profile, activeIntent]);

  // Display AI-ranked results when available, mapped strictly to real live DB products
  const displayedRecommendations = useMemo(() => {
    if (aiResult && aiResult.recommendations.length > 0) {
      const mapped = aiResult.recommendations
        .map((r) => {
          const prod = inStockProducts.find((p) => p.id === r.id);
          if (!prod) return null;
          return {
            product: prod,
            price: calculateProductPrice(prod, rates).finalPrice,
            colours: inferProductJewelleryColours(prod),
            score: r.score,
            reason: r.reason,
            colourNote: r.colourNote,
            faceShapeNote: r.faceShapeNote,
            pairingIds: r.pairingIds,
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);
      if (mapped.length > 0) return mapped;
    }
    return localRanking.items;
  }, [aiResult, inStockProducts, rates, localRanking.items]);

  // Build real matching combination sets fallback if Gemini sets haven't been triggered yet
  const displayedMatchingSets = useMemo(() => {
    if (aiResult && aiResult.matchingSets.length > 0) {
      return aiResult.matchingSets
        .map((s) => ({
          title: s.title,
          description: s.description,
          products: s.productIds
            .map((id) => inStockProducts.find((p) => p.id === id))
            .filter((p): p is JewelleryProduct => Boolean(p)),
        }))
        .filter((s) => s.products.length >= 2);
    }
    const necks = inStockProducts.filter((p) => /necklace|haar|choker|mangalsutra/i.test(p.categoryName));
    const ears = inStockProducts.filter((p) => /earring|jhumka|stud/i.test(p.categoryName));
    const bangles = inStockProducts.filter((p) => /bangle|kada|bracelet/i.test(p.categoryName));
    const sets: { title: string; description: string; products: JewelleryProduct[] }[] = [];
    if (necks[0] && ears[0]) {
      sets.push({
        title: 'Classic Necklace & Earring Pairing',
        description: 'Coordinated neckline focus balanced with matching ear pieces from live stock.',
        products: [necks[0], ears[0], ...(bangles[0] ? [bangles[0]] : [])],
      });
    }
    if (necks[1] && ears[1]) {
      sets.push({
        title: 'Festive Complete Ensemble',
        description: 'Pair heirloom lustre across ears, neckline, and wrist for weddings or traditional functions.',
        products: [necks[1], ears[1], ...(bangles[1] ? [bangles[1]] : [])],
      });
    }
    return sets;
  }, [aiResult, inStockProducts]);

  const budgetRange = getBudgetRange(profile.budgetBucket);
  const shapeGuide = FACE_SHAPE_GUIDES[profile.faceShape];
  const colourExplanation =
    aiResult?.colourExplanation || getUndertoneColourExplanation(profile.undertone, profile.colourPreferences);

  const sendStylistChat = async (textOverride?: string) => {
    const clean = (textOverride ?? chatInput).trim();
    if (!clean || chatLoading) return;
    const userMsg: StylistChatEntry = { id: `cu-${Date.now()}`, role: 'user', text: clean };
    const history: AgentChatMessage[] = chatMessages
      .filter((m) => m.id !== 'intro')
      .slice(-8)
      .map((m) => ({ role: m.role, text: m.text }));
    setChatMessages((prev) => [...prev, userMsg]);
    if (!textOverride) setChatInput('');
    setChatError(null);
    setChatLoading(true);
    try {
      const res = await requestPersonalAgent({
        userMessage: clean,
        history,
        products: inStockProducts,
        rates,
        customerProfile: profile,
      });
      setChatMessages((prev) => [
        ...prev,
        {
          id: `ca-${Date.now()}`,
          role: 'agent',
          text: res.reply,
          suggestedProductIds: res.suggestedProductIds,
          tryOnProductId: res.tryOnProductId,
        },
      ]);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Unable to reach AI stylist.');
    } finally {
      setChatLoading(false);
    }
  };

  const handleChatSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendStylistChat();
  };

  return (
    <section
      id="ai-stylist"
      className="border-t border-[#C5A059]/40 bg-[#0C0B09] py-20 text-[#F8F5EE] lg:py-24"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-10">
        {/* Heading Block */}
        <div className="flex flex-col items-start justify-between gap-6 border-b border-[#2E271E] pb-8 lg:flex-row lg:items-end">
          <div className="max-w-2xl">
            <p className="inline-flex items-center gap-2 font-mono text-[11px] tracking-[0.16em] text-[#C5A059] uppercase">
              <Sparkles className="h-3.5 w-3.5" />
              KRUSHNAHEERA · AI Jewellery Stylist
            </p>
            <h2 className="mt-2 font-display text-3xl font-medium leading-tight text-[#F8F5EE] sm:text-5xl">
              Discover Jewellery That Matches You
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#CFC5B4] sm:text-base">
              Let our AI jewellery stylist find designs that complement your style, preferences and occasion.
            </p>
          </div>
          {sharedFacePhoto && (
            <div className="flex items-center gap-3 border border-[#C5A059]/60 bg-[#17130E] px-3 py-2">
              <img
                src={sharedFacePhoto}
                alt="Your uploaded portrait"
                className="h-11 w-11 object-cover object-top"
              />
              <div className="text-[11px]">
                <p className="font-semibold text-[#DFC487]">Face Photo Ready</p>
                <p className="text-[#BFB5A3]">Synced with Virtual Try-On</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onSharedFacePhotoChange(null);
                  setAnalysis(null);
                }}
                aria-label="Remove face photo"
                className="ml-1 text-[#9E9382] hover:text-[#F8F5EE]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>

        {/* All 6 Required Action Buttons */}
        <div className="mt-7 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
          {(
            [
              { id: 'analyze-face', label: 'Analyse My Face' },
              { id: 'find-perfect', label: 'Find My Perfect Jewellery' },
              { id: 'earrings', label: 'Recommend Earrings' },
              { id: 'necklaces', label: 'Recommend Necklaces' },
              { id: 'sets', label: 'Recommend Jewellery Sets' },
              { id: 'matching', label: 'Find Matching Products' },
            ] as const
          ).map((btn) => {
            const active = activeIntent === btn.id;
            return (
              <button
                key={btn.id}
                type="button"
                disabled={aiLoading || analyzingFace}
                onClick={() => void runAIStylist(btn.id)}
                className={`min-h-[44px] border px-3 py-2 text-[11px] font-semibold tracking-wide transition-colors disabled:opacity-60 ${
                  active
                    ? 'border-[#C5A059] bg-[#C5A059] text-[#0C0B09]'
                    : 'border-[#3A3124] bg-[#16130F] text-[#F2ECE1] hover:border-[#C5A059] hover:text-[#DFC487]'
                }`}
              >
                {btn.label}
              </button>
            );
          })}
        </div>

        {/* Main Studio Grid: Customer Analysis & Preferences (Left) + Guidance & Results (Right) */}
        <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Left Panel: Customer Photo + Manual Overrides */}
          <div className="space-y-6 border border-[#2E271E] bg-[#14110C] p-5 lg:col-span-4">
            {/* Face Photo Upload / Camera Capture */}
            <div>
              <h3 className="font-display text-xl font-semibold text-[#F8F5EE]">
                1. Customer Analysis
              </h3>
              <p className="mt-1 text-xs text-[#BFB5A3]">
                Upload or capture a face photo. It stays loaded automatically across every Virtual Try-On click.
              </p>

              <div className="mt-3 overflow-hidden border border-[#2E271E] bg-[#0C0B09]">
                {cameraOpen ? (
                  <div className="relative">
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      autoPlay
                      className="h-56 w-full scale-x-[-1] object-cover"
                    />
                    <div className="flex gap-2 border-t border-[#2E271E] p-2">
                      <button
                        type="button"
                        onClick={handleCapturePhoto}
                        className="flex-1 bg-[#C5A059] py-2 text-xs font-semibold text-[#0C0B09]"
                      >
                        Capture &amp; Analyse
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          stopCamera();
                          setCameraOpen(false);
                        }}
                        className="border border-[#3A3124] px-3 py-2 text-xs text-[#E8DFCE]"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : sharedFacePhoto ? (
                  <div className="relative">
                    <img
                      src={sharedFacePhoto}
                      alt="Uploaded customer face"
                      className="h-56 w-full object-cover object-top"
                    />
                    {analyzingFace && (
                      <div className="absolute inset-0 flex items-center justify-center bg-[#0C0B09]/70 text-xs text-[#DFC487]">
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Analysing face shape &amp; lighting…
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="flex h-44 flex-col items-center justify-center px-4 text-center text-xs text-[#9E9382]">
                    <Camera className="mb-2 h-7 w-7 text-[#C5A059]/70" />
                    <p>Upload a front-facing photo or capture via camera</p>
                  </div>
                )}
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex min-h-[38px] items-center justify-center gap-1.5 border border-[#C5A059] bg-[#1C1710] px-3 text-xs font-semibold text-[#DFC487] hover:bg-[#C5A059] hover:text-[#0C0B09]"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Upload Photo
                </button>
                <button
                  type="button"
                  onClick={() => void handleStartCamera()}
                  className="inline-flex min-h-[38px] items-center justify-center gap-1.5 border border-[#3A3124] bg-[#16130F] px-3 text-xs font-semibold text-[#F2ECE1] hover:border-[#C5A059]"
                >
                  <Camera className="h-3.5 w-3.5" />
                  Use Camera
                </button>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handlePhotoUpload}
                className="hidden"
              />
              {cameraError && <p className="mt-2 text-[11px] text-[#E5988B]">{cameraError}</p>}
              {faceError && <p className="mt-2 text-[11px] text-[#E5B3AA]">{faceError}</p>}

              {analysis && (
                <div className="mt-3 border border-[#C5A059]/45 bg-[#1B160F] p-3 text-[11px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#DFC487]">
                      Detected: {analysis.faceShape} Face
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-[#E8DFCE]">
                      <span
                        className="h-3 w-3 border border-[#F8F5EE]/40"
                        style={{ backgroundColor: analysis.skinSampleHex }}
                      />
                      {analysis.undertone}
                    </span>
                  </div>
                  <p className="mt-1 font-mono text-[10px] text-[#BFB5A3]">
                    {analysis.proportionsSummary}
                  </p>
                  <p className="mt-1 text-[10px] leading-relaxed text-[#9E9382]">
                    {analysis.lightingNote}
                  </p>
                </div>
              )}
            </div>

            {/* Manual Override: Face Shape */}
            <div className="border-t border-[#2E271E] pt-4">
              <p className="text-[11px] font-semibold tracking-wider text-[#C5A059] uppercase">
                Face Shape (Manual Override)
              </p>
              <div className="mt-2 grid grid-cols-3 gap-1.5">
                {FACE_SHAPES.map((shape) => {
                  const selected = profile.faceShape === shape;
                  return (
                    <button
                      key={shape}
                      type="button"
                      onClick={() => onProfileChange({ ...profile, faceShape: shape })}
                      className={`border py-1.5 text-[11px] font-medium transition-colors ${
                        selected
                          ? 'border-[#C5A059] bg-[#C5A059] font-semibold text-[#0C0B09]'
                          : 'border-[#2E271E] bg-[#0C0B09] text-[#CFC5B4] hover:border-[#C5A059]/60'
                      }`}
                    >
                      {shape}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Manual Override: Undertone */}
            <div className="border-t border-[#2E271E] pt-4">
              <p className="text-[11px] font-semibold tracking-wider text-[#C5A059] uppercase">
                Skin-Tone Undertone Preference
              </p>
              <div className="mt-2 grid grid-cols-3 gap-1.5">
                {UNDERTONES.map((tone) => {
                  const selected = profile.undertone === tone;
                  return (
                    <button
                      key={tone}
                      type="button"
                      onClick={() => onProfileChange({ ...profile, undertone: tone })}
                      className={`border py-1.5 text-[11px] font-medium transition-colors ${
                        selected
                          ? 'border-[#C5A059] bg-[#C5A059] font-semibold text-[#0C0B09]'
                          : 'border-[#2E271E] bg-[#0C0B09] text-[#CFC5B4] hover:border-[#C5A059]/60'
                      }`}
                    >
                      {tone}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Jewellery Colour Preferences */}
            <div className="border-t border-[#2E271E] pt-4">
              <p className="text-[11px] font-semibold tracking-wider text-[#C5A059] uppercase">
                Jewellery Colour Preferences
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {JEWELLERY_COLOURS.map((colour) => {
                  const selected = profile.colourPreferences.includes(colour);
                  return (
                    <button
                      key={colour}
                      type="button"
                      onClick={() => toggleColourPref(colour)}
                      className={`inline-flex items-center gap-1 border px-2.5 py-1 text-[10.5px] font-medium transition-colors ${
                        selected
                          ? 'border-[#C5A059] bg-[#241D14] text-[#DFC487]'
                          : 'border-[#2E271E] bg-[#0C0B09] text-[#9E9382] hover:border-[#C5A059]/50'
                      }`}
                    >
                      {selected && <Check className="h-3 w-3 text-[#C5A059]" />}
                      {colour}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Occasion, Budget & Style Selects */}
            <div className="space-y-3 border-t border-[#2E271E] pt-4">
              <label className="block text-[11px] font-semibold tracking-wider text-[#C5A059] uppercase">
                Occasion
                <select
                  value={profile.occasion}
                  onChange={(e) =>
                    onProfileChange({
                      ...profile,
                      occasion: e.target.value as CustomerStyleProfile['occasion'],
                    })
                  }
                  className="mt-1.5 min-h-[38px] w-full border border-[#3A3124] bg-[#0C0B09] px-3 text-xs font-normal tracking-normal text-[#F8F5EE] focus:border-[#C5A059] focus:outline-none"
                >
                  {STYLIST_OCCASIONS.map((occ) => (
                    <option key={occ} value={occ}>
                      {occ}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-[11px] font-semibold tracking-wider text-[#C5A059] uppercase">
                Budget Range
                <select
                  value={profile.budgetBucket}
                  onChange={(e) =>
                    onProfileChange({
                      ...profile,
                      budgetBucket: e.target.value as CustomerStyleProfile['budgetBucket'],
                    })
                  }
                  className="mt-1.5 min-h-[38px] w-full border border-[#3A3124] bg-[#0C0B09] px-3 text-xs font-normal tracking-normal text-[#F8F5EE] focus:border-[#C5A059] focus:outline-none"
                >
                  {BUDGET_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-[11px] font-semibold tracking-wider text-[#C5A059] uppercase">
                Personal Style
                <select
                  value={profile.stylePreference}
                  onChange={(e) =>
                    onProfileChange({
                      ...profile,
                      stylePreference: e.target.value as CustomerStyleProfile['stylePreference'],
                    })
                  }
                  className="mt-1.5 min-h-[38px] w-full border border-[#3A3124] bg-[#0C0B09] px-3 text-xs font-normal tracking-normal text-[#F8F5EE] focus:border-[#C5A059] focus:outline-none"
                >
                  {STYLE_PREFERENCES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-[11px] font-semibold tracking-wider text-[#C5A059] uppercase">
                Match Against Specific Piece (Optional)
                <select
                  value={baseMatchProductId}
                  onChange={(e) => setBaseMatchProductId(e.target.value)}
                  className="mt-1.5 min-h-[38px] w-full border border-[#3A3124] bg-[#0C0B09] px-3 text-xs font-normal tracking-normal text-[#F8F5EE] focus:border-[#C5A059] focus:outline-none"
                >
                  <option value="">All catalogue combinations</option>
                  {inStockProducts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.categoryName})
                    </option>
                  ))}
                </select>
              </label>

              <button
                type="button"
                disabled={aiLoading}
                onClick={() => void runAIStylist(activeIntent)}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 bg-[#C5A059] text-xs font-semibold tracking-wide text-[#0C0B09] hover:bg-[#D8B672] disabled:opacity-60"
              >
                {aiLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Curating Your Matches…
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    Run AI Stylist Ranking
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Right Panel: Guidance Summary + Real Product Cards + Matching Combos + Chat */}
          <div className="space-y-6 lg:col-span-8">
            {/* Stylist Insight Cards */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="border border-[#2E271E] bg-[#14110C] p-4">
                <p className="font-mono text-[10px] tracking-[0.14em] text-[#C5A059] uppercase">
                  {shapeGuide.title} · Styling Suggestion
                </p>
                <p className="mt-2 text-xs font-semibold text-[#F8F5EE]">
                  Earrings: {shapeGuide.recommendedEarrings.join(' · ')}
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-[#CFC5B4]">
                  {aiResult?.faceShapeGuidance || shapeGuide.necklaceTip}
                </p>
                <p className="mt-1.5 text-[11px] text-[#9E9382]">{shapeGuide.note}</p>
              </div>
              <div className="border border-[#2E271E] bg-[#14110C] p-4">
                <p className="font-mono text-[10px] tracking-[0.14em] text-[#C5A059] uppercase">
                  Colour Compatibility · {profile.undertone} Undertone
                </p>
                <p className="mt-2 text-xs leading-relaxed text-[#CFC5B4]">
                  {colourExplanation}
                </p>
                <p className="mt-1.5 text-[11px] text-[#9E9382]">
                  Style suggestions respect your taste — never rigid rules based only on skin colour.
                </p>
              </div>
            </div>

            {/* Budget Honesty Notice */}
            {((aiResult && aiResult.closestAlternativesUsed) ||
              (!aiResult && localRanking.closestAlternativesUsed)) && (
              <div className="border border-[#D99B52]/60 bg-[#221A10] px-4 py-3 text-xs text-[#F2D3A8]">
                <strong className="font-semibold text-[#DFC487]">Budget Note ({budgetRange.label}):</strong>{' '}
                {aiResult?.budgetNote ||
                  `No in-stock pieces currently fall strictly inside ${budgetRange.label}. Showing the closest lowest-priced real catalogue alternatives available now.`}
              </div>
            )}

            {aiError && (
              <p className="border border-[#C96B5B]/50 bg-[#231412] px-4 py-2.5 text-xs text-[#F2B5AA]">
                {aiError}
              </p>
            )}

            {aiResult?.summary && (
              <div className="border-l-2 border-[#C5A059] bg-[#16130F] px-4 py-3 text-xs leading-relaxed text-[#E8DFCE]">
                {aiResult.summary}
              </div>
            )}

            {/* Recommended Real Product Cards */}
            <div>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-2xl font-medium text-[#F8F5EE]">
                  Recommended For You ({displayedRecommendations.length})
                </h3>
                <span className="text-[11px] text-[#BFB5A3]">
                  {aiResult ? 'AI-ranked from live stock' : 'Instant match preview · Click Run AI Stylist for Gemini ranking'}
                </span>
              </div>

              {displayedRecommendations.length === 0 ? (
                <div className="border border-[#2E271E] bg-[#14110C] p-6 text-center text-xs text-[#BFB5A3]">
                  No in-stock items match this exact category filter. Try switching to Find My Perfect Jewellery or Flexible Budget.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {displayedRecommendations.map((rec) => {
                    const isWishlisted = wishlistIds.includes(rec.product.id);
                    return (
                      <article
                        key={rec.product.id}
                        className="flex flex-col border border-[#2E271E] bg-[#14110C] transition-colors hover:border-[#C5A059]/70"
                      >
                        <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#1D1812]">
                          <img
                            src={rec.product.imageUrl}
                            alt={rec.product.name}
                            referrerPolicy="no-referrer"
                            className={`h-full w-full object-cover ${rec.product.imagePosition ?? 'object-center'}`}
                          />
                          <div className="absolute right-2.5 top-2.5 border border-[#C5A059]/80 bg-[#0C0B09]/92 px-2 py-0.5 font-mono text-[11px] font-bold text-[#DFC487]">
                            {rec.score}% Match
                          </div>
                        </div>

                        <div className="flex flex-1 flex-col p-4">
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-[10.5px] tracking-wide text-[#C5A059] uppercase">
                              {rec.product.categoryName} · {rec.colours[0] || rec.product.group}
                            </p>
                            <span className="shrink-0 font-mono text-xs font-semibold text-[#F8F5EE]">
                              {formatINR(rec.price)}
                            </span>
                          </div>
                          <h4 className="mt-1 font-display text-xl font-semibold text-[#F8F5EE]">
                            {rec.product.name}
                          </h4>
                          <div className="mt-2 h-1 w-full bg-[#241E17]">
                            <div
                              className="h-full bg-[#C5A059]"
                              style={{ width: `${rec.score}%` }}
                            />
                          </div>
                          <p className="mt-2.5 text-xs leading-relaxed text-[#CFC5B4]">
                            {rec.reason}
                          </p>
                          <p className="mt-1.5 text-[10.5px] text-[#9E9382]">
                            {rec.colourNote} · {rec.faceShapeNote}
                          </p>

                          <div className="mt-auto grid grid-cols-1 gap-2 pt-4">
                            <button
                              type="button"
                              onClick={() => onTryVirtually(rec.product)}
                              className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 bg-[#C5A059] text-[11px] font-semibold tracking-wide text-[#0C0B09] hover:bg-[#D8B672]"
                            >
                              <Camera className="h-3.5 w-3.5" />
                              TRY VIRTUALLY
                            </button>
                            <div className="grid grid-cols-2 gap-2">
                              <button
                                type="button"
                                onClick={() => onViewProduct(rec.product)}
                                className="inline-flex min-h-[34px] items-center justify-center gap-1 border border-[#3A3124] text-[10.5px] font-semibold text-[#F2ECE1] hover:border-[#C5A059]"
                              >
                                <Eye className="h-3 w-3" />
                                VIEW PRODUCT
                              </button>
                              <button
                                type="button"
                                onClick={() => onToggleWishlist(rec.product.id)}
                                className={`inline-flex min-h-[34px] items-center justify-center gap-1 border text-[10.5px] font-semibold transition-colors ${
                                  isWishlisted
                                    ? 'border-[#C5A059] bg-[#241D14] text-[#DFC487]'
                                    : 'border-[#3A3124] text-[#CFC5B4] hover:border-[#C5A059]'
                                }`}
                              >
                                <Heart className={`h-3 w-3 ${isWishlisted ? 'fill-current' : ''}`} />
                                {isWishlisted ? 'WISHLISTED' : 'ADD TO WISHLIST'}
                              </button>
                            </div>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Intelligent Matching Combinations */}
            {displayedMatchingSets.length > 0 && (
              <div className="border border-[#2E271E] bg-[#14110C] p-5">
                <p className="inline-flex items-center gap-1.5 font-mono text-[10px] tracking-[0.14em] text-[#C5A059] uppercase">
                  <Layers className="h-3.5 w-3.5" />
                  Matching Jewellery Combinations
                </p>
                <div className="mt-4 space-y-4">
                  {displayedMatchingSets.map((set, idx) => (
                    <div key={`${set.title}-${idx}`} className="border-t border-[#2E271E] pt-3 first:border-t-0 first:pt-0">
                      <h4 className="font-display text-lg font-semibold text-[#F8F5EE]">
                        {set.title}
                      </h4>
                      <p className="mt-0.5 text-xs text-[#BFB5A3]">{set.description}</p>
                      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                        {set.products.map((p) => (
                          <div
                            key={p.id}
                            className="flex items-center gap-2.5 border border-[#2E271E] bg-[#0C0B09] p-2"
                          >
                            <img
                              src={p.imageUrl}
                              alt={p.name}
                              referrerPolicy="no-referrer"
                              className={`h-12 w-12 shrink-0 object-cover ${p.imagePosition ?? 'object-center'}`}
                            />
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-[11px] font-semibold text-[#F8F5EE]">
                                {p.name}
                              </p>
                              <p className="font-mono text-[10px] text-[#DFC487]">
                                {formatINR(calculateProductPrice(p, rates).finalPrice)}
                              </p>
                              <button
                                type="button"
                                onClick={() => onTryVirtually(p)}
                                className="mt-1 text-[10px] font-semibold text-[#C5A059] underline underline-offset-2 hover:text-[#F8F5EE]"
                              >
                                Try Virtually
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Conversational AI Jewellery Stylist */}
            <div className="border border-[#C5A059]/45 bg-[#14110C] p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2E271E] pb-3">
                <div>
                  <p className="font-mono text-[10px] tracking-[0.14em] text-[#C5A059] uppercase">
                    Conversational AI Jewellery Stylist
                  </p>
                  <h3 className="mt-1 font-display text-2xl font-medium text-[#F8F5EE]">
                    Ask Meera Anything About Your Look
                  </h3>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap gap-1.5">
                {CONVERSATION_STARTERS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    disabled={chatLoading}
                    onClick={() => void sendStylistChat(q)}
                    className="border border-[#3A3124] bg-[#0C0B09] px-2.5 py-1 text-[10.5px] text-[#DFC487] hover:border-[#C5A059]"
                  >
                    {q}
                  </button>
                ))}
              </div>

              <div className="mt-4 max-h-72 space-y-3 overflow-y-auto pr-1">
                {chatMessages.map((msg) => {
                  const recs = (msg.suggestedProductIds || [])
                    .map((id) => inStockProducts.find((p) => p.id === id))
                    .filter((p): p is JewelleryProduct => Boolean(p));
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className={`max-w-[90%] px-3.5 py-2 text-xs leading-relaxed ${
                          msg.role === 'user'
                            ? 'bg-[#C5A059] font-medium text-[#0C0B09]'
                            : 'border border-[#2E271E] bg-[#0C0B09] text-[#E8DFCE]'
                        }`}
                      >
                        {msg.text}
                      </div>
                      {recs.length > 0 && (
                        <div className="mt-2 grid w-full grid-cols-1 gap-2 sm:grid-cols-2">
                          {recs.map((prod) => (
                            <div
                              key={prod.id}
                              className="flex items-center gap-2 border border-[#2E271E] bg-[#0C0B09] p-2"
                            >
                              <img
                                src={prod.imageUrl}
                                alt={prod.name}
                                referrerPolicy="no-referrer"
                                className="h-11 w-11 shrink-0 object-cover"
                              />
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-[11px] font-semibold text-[#F8F5EE]">
                                  {prod.name}
                                </p>
                                <p className="font-mono text-[10px] text-[#DFC487]">
                                  {formatINR(calculateProductPrice(prod, rates).finalPrice)}
                                </p>
                                <div className="mt-1 flex gap-2">
                                  <button
                                    type="button"
                                    onClick={() => onTryVirtually(prod)}
                                    className="text-[10px] font-semibold text-[#C5A059] hover:text-[#F8F5EE]"
                                  >
                                    TRY VIRTUALLY
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onViewProduct(prod)}
                                    className="text-[10px] text-[#BFB5A3] hover:text-[#F8F5EE]"
                                  >
                                    View
                                  </button>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
                {chatLoading && (
                  <p className="inline-flex items-center gap-2 text-xs text-[#DFC487]">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Checking real stock &amp; styling preferences…
                  </p>
                )}
              </div>

              {chatError && <p className="mt-2 text-xs text-[#E5988B]">{chatError}</p>}

              <form onSubmit={handleChatSubmit} className="mt-3 flex gap-2">
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Ask e.g. 'Which earrings suit my face under ₹5,000?'"
                  className="min-h-[40px] flex-1 border border-[#3A3124] bg-[#0C0B09] px-3 text-xs text-[#F8F5EE] placeholder:text-[#7A7062] focus:border-[#C5A059] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={chatLoading || !chatInput.trim()}
                  className="inline-flex min-h-[40px] items-center gap-1.5 bg-[#C5A059] px-4 text-xs font-semibold text-[#0C0B09] hover:bg-[#D8B672] disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" />
                  Ask
                </button>
              </form>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
