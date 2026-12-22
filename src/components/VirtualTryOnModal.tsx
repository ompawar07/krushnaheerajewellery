import {
  type ChangeEvent,
  type PointerEvent as ReactPointerEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Camera,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Crosshair,
  Download,
  Image as ImageIcon,
  Layers,
  Loader2,
  MessageSquare,
  Plus,
  RefreshCw,
  RotateCcw,
  Share2,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { DailyMarketRate, JewelleryProduct } from '../types/jewellery';
import { calculateProductPrice, formatGrams, formatINR } from '../utils/pricing';
import type { NormalizedLandmark } from '@mediapipe/tasks-vision';
import {
  extractFaceAnchors,
  getFaceLandmarker,
  type FaceAnchors,
} from '../three/faceTracker';
import {
  extractHandAnchors,
  getHandLandmarker,
  type HandAnchors,
} from '../three/handTracker';
import {
  clearProductCalibration,
  drawCurvedNecklace,
  estimateSceneLighting,
  getDefaultAnchorConfig,
  getProductARConfig,
  getProductPlacement,
  getRealProductCutout,
  loadProductCalibration,
  saveProductCalibration,
  type PlacementZone,
  type ProductCutout,
  type SceneLightingEstimate,
} from '../utils/productCutout';
import {
  getProductStyleProfile,
  rankTriedAndUntried,
  type JewelleryMatchResult,
} from '../utils/jewelleryMatcher';
import { requestTryOnAnalysis, type AITryOnFeedback } from '../services/aiService';

interface VirtualTryOnModalProps {
  open: boolean;
  products: JewelleryProduct[];
  rates: DailyMarketRate;
  initialProductId?: string | null;
  sharedPhotoDataUrl?: string | null;
  onSharedPhotoChange?: (dataUrl: string | null) => void;
  replaceOnInitialProduct?: boolean;
  onClose: () => void;
  onAddToCart: (product: JewelleryProduct, size?: string) => void;
  onAskAgent: (prompt: string, product?: JewelleryProduct) => void;
}

type ModalTab = 'ar' | 'closeup';
type BackdropMode = 'idle' | 'camera' | 'photo';
type TrackingStatus =
  | 'idle'
  | 'loading'
  | 'tracking'
  | 'tracking-hand'
  | 'no-face'
  | 'no-hand'
  | 'manual'
  | 'unavailable';

interface ManualAdjust {
  offsetX: number; // -0.4 .. +0.4
  offsetY: number; // -0.4 .. +0.4
  scaleMul: number; // 0.45 .. 2.0
  rotDeg: number; // -45 .. +45
  opacity: number; // 0.55 .. 1.0
  shadow: boolean;
}

const DEFAULT_ADJUST: ManualAdjust = {
  offsetX: 0,
  offsetY: 0,
  scaleMul: 1,
  rotDeg: 0,
  opacity: 1,
  shadow: true,
};

const TRIED_STORAGE_KEY = 'kh_tryon_tried_v1';
const NEED_PRESETS = [
  'Complete Bridal Set',
  'Daily Wear',
  'Wedding Reception',
  'Matching Earrings',
  'Matching Necklace',
  'Festive Gift',
];

function loadSavedTriedIds(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(TRIED_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed)
      ? parsed.filter((v): v is string => typeof v === 'string' && v.length > 0).slice(0, 60)
      : [];
  } catch {
    return [];
  }
}

function saveTriedIds(ids: string[]) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(TRIED_STORAGE_KEY, JSON.stringify(ids.slice(0, 60)));
  } catch {
    // ignore storage quota errors
  }
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function VirtualTryOnModal({
  open,
  products,
  rates,
  initialProductId,
  sharedPhotoDataUrl,
  onSharedPhotoChange,
  replaceOnInitialProduct = false,
  onClose,
  onAddToCart,
  onAskAgent,
}: VirtualTryOnModalProps) {
  // Strictly show REAL in-stock products only
  const inStockProducts = useMemo(
    () => products.filter((p) => p.published && p.stockQuantity > 0),
    [products]
  );

  const [selectedId, setSelectedId] = useState<string>('');
  const [groupFilter, setGroupFilter] = useState<'all' | 'gold' | 'silver' | 'diamond' | 'artificial'>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | PlacementZone>('all');
  const [triedFilter, setTriedFilter] = useState<'all' | 'tried' | 'untried'>('all');
  const [triedIds, setTriedIds] = useState<string[]>(() => loadSavedTriedIds());
  const [layeredIds, setLayeredIds] = useState<string[]>([]);
  const [multiTryMode, setMultiTryMode] = useState(true);
  const [activeTab, setActiveTab] = useState<ModalTab>('ar');
  const [backdropMode, setBackdropMode] = useState<BackdropMode>('idle');
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(sharedPhotoDataUrl ?? null);
  const [trackingStatus, setTrackingStatus] = useState<TrackingStatus>('idle');
  const [autoTrack, setAutoTrack] = useState(true);
  const [showGuides, setShowGuides] = useState(false);
  const [controlsOpen, setControlsOpen] = useState(true);
  const [adjust, setAdjust] = useState<ManualAdjust>(DEFAULT_ADJUST);
  const [hasSavedCal, setHasSavedCal] = useState(false);
  const [cutoutLoading, setCutoutLoading] = useState(false);
  const [cutoutInfo, setCutoutInfo] = useState<{ bgRemoved: boolean } | null>(null);
  const [shareNote, setShareNote] = useState<string | null>(null);
  const [detailZoom, setDetailZoom] = useState(1);

  // Free Gemini AI Fit & Style + Tried/Untried Required-Need Agent Drawer
  const [agentPanelOpen, setAgentPanelOpen] = useState(false);
  const [matchViewTab, setMatchViewTab] = useState<'tried' | 'suitable' | 'not-suitable' | 'untried'>('tried');
  const [requiredNeed, setRequiredNeed] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiFeedback, setAiFeedback] = useState<AITryOnFeedback | null>(null);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const photoImgRef = useRef<HTMLImageElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // Live refs for rAF rendering loop
  const cutoutRef = useRef<ProductCutout | null>(null);
  const layeredCutoutsRef = useRef<Map<string, { product: JewelleryProduct; cutout: ProductCutout }>>(new Map());
  const backdropModeRef = useRef<BackdropMode>(backdropMode);
  const facingModeRef = useRef<'user' | 'environment'>(facingMode);
  const autoTrackRef = useRef(autoTrack);
  const showGuidesRef = useRef(showGuides);
  const adjustRef = useRef<ManualAdjust>(adjust);
  const photoAnchorsRef = useRef<FaceAnchors | null>(null);
  const photoHandAnchorsRef = useRef<HandAnchors | null>(null);
  const rawPhotoFaceRef = useRef<NormalizedLandmark[] | null>(null);
  const rawPhotoHandRef = useRef<NormalizedLandmark[] | null>(null);
  const lastPhotoSizeRef = useRef<{ w: number; h: number }>({ w: 0, h: 0 });
  const activeProductRef = useRef<JewelleryProduct | null>(null);
  const loadedCalForIdRef = useRef<string | null>(null);
  const selectionCountRef = useRef<number>(0);

  const dragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    baseX: number;
    baseY: number;
  }>({ active: false, startX: 0, startY: 0, baseX: 0, baseY: 0 });

  const activeProduct = useMemo(() => {
    if (inStockProducts.length === 0) return null;
    return inStockProducts.find((p) => p.id === selectedId) ?? inStockProducts[0];
  }, [inStockProducts, selectedId]);

  const activePlacement = useMemo(
    () => (activeProduct ? getProductPlacement(activeProduct) : 'free'),
    [activeProduct]
  );

  const activeBreakdown = useMemo(
    () => (activeProduct ? calculateProductPrice(activeProduct, rates) : null),
    [activeProduct, rates]
  );

  const triedSet = useMemo(() => {
    const valid = new Set(inStockProducts.map((p) => p.id));
    return new Set(triedIds.filter((id) => valid.has(id)));
  }, [triedIds, inStockProducts]);

  const triedCount = triedSet.size;
  const untriedCount = Math.max(0, inStockProducts.length - triedCount);

  const wornProducts = useMemo(() => {
    const list: JewelleryProduct[] = [];
    if (activeProduct) list.push(activeProduct);
    for (const lid of layeredIds) {
      if (activeProduct && lid === activeProduct.id) continue;
      const p = inStockProducts.find((item) => item.id === lid);
      if (p) list.push(p);
    }
    return list;
  }, [activeProduct, layeredIds, inStockProducts]);

  const activeProfile = useMemo(
    () => (activeProduct ? getProductStyleProfile(activeProduct) : null),
    [activeProduct]
  );

  // Honest un-clamped suitability percentage breakdown across Tried & Untried items (18%..99%)
  const suitabilityBreakdown = useMemo(() => {
    if (!activeProduct) {
      return {
        bestTried: null,
        triedAll: [] as JewelleryMatchResult[],
        triedSuitable: [] as JewelleryMatchResult[],
        triedNotSuitable: [] as JewelleryMatchResult[],
        untriedAll: [] as JewelleryMatchResult[],
        untriedSuitable: [] as JewelleryMatchResult[],
        untriedNotSuitable: [] as JewelleryMatchResult[],
        allSuitable: [] as JewelleryMatchResult[],
        allNotSuitable: [] as JewelleryMatchResult[],
      };
    }
    return rankTriedAndUntried({
      selected: activeProduct,
      wornProducts,
      allInStock: inStockProducts,
      triedSet,
      requiredNeed,
    });
  }, [activeProduct, wornProducts, inStockProducts, triedSet, requiredNeed]);

  const CATEGORY_ORDER: { id: PlacementZone; label: string; step: number }[] = useMemo(
    () => [
      { id: 'neck', label: 'Necklaces', step: 1 },
      { id: 'ears', label: 'Earrings', step: 2 },
      { id: 'nose', label: 'Nath', step: 3 },
      { id: 'ring', label: 'Rings', step: 4 },
      { id: 'wrist', label: 'Bangles', step: 5 },
      { id: 'free', label: 'Table', step: 6 },
    ],
    []
  );

  const filteredCarouselProducts = useMemo(() => {
    return inStockProducts.filter((p) => {
      if (categoryFilter !== 'all' && getProductPlacement(p) !== categoryFilter) return false;
      if (groupFilter !== 'all' && p.group !== groupFilter) return false;
      if (triedFilter === 'tried' && !triedSet.has(p.id)) return false;
      if (triedFilter === 'untried' && triedSet.has(p.id)) return false;
      return true;
    });
  }, [inStockProducts, categoryFilter, groupFilter, triedFilter, triedSet]);

  const groupCounts = useMemo(() => {
    const counts = { all: inStockProducts.length, gold: 0, silver: 0, diamond: 0, artificial: 0 };
    for (const p of inStockProducts) {
      if (p.group === 'gold') counts.gold++;
      else if (p.group === 'silver') counts.silver++;
      else if (p.group === 'diamond') counts.diamond++;
      else if (p.group === 'artificial') counts.artificial++;
    }
    return counts;
  }, [inStockProducts]);

  // Per-category stats + #1 best-% matching product recommendation for EACH wearable category
  const categoryJourney = useMemo(() => {
    const allScored = [...suitabilityBreakdown.allSuitable, ...suitabilityBreakdown.allNotSuitable];
    return CATEGORY_ORDER.map((cat) => {
      const items = inStockProducts.filter((p) => getProductPlacement(p) === cat.id);
      const triedInCat = items.filter((p) => triedSet.has(p.id));
      const wornInCat = wornProducts.filter((p) => getProductPlacement(p) === cat.id);
      const scoredInCat = allScored
        .filter((m) => getProductPlacement(m.product) === cat.id)
        .sort((a, b) => b.score - a.score);
      const bestMatch = scoredInCat[0] ?? null;
      return {
        ...cat,
        items,
        count: items.length,
        triedCount: triedInCat.length,
        hasTried: triedInCat.length > 0,
        hasWorn: wornInCat.length > 0,
        wornName: wornInCat[0]?.name ?? null,
        bestMatch,
      };
    }).filter((c) => c.count > 0);
  }, [CATEGORY_ORDER, inStockProducts, triedSet, wornProducts, suitabilityBreakdown]);

  const markTried = useCallback((productId: string) => {
    setTriedIds((prev) => {
      if (prev.includes(productId)) return prev;
      const next = [productId, ...prev].slice(0, 60);
      saveTriedIds(next);
      return next;
    });
  }, []);

  const promoteActiveCutoutToLayered = useCallback(() => {
    const active = activeProductRef.current;
    if (active && cutoutRef.current) {
      layeredCutoutsRef.current.set(active.id, {
        product: active,
        cutout: cutoutRef.current,
      });
    }
  }, []);

  const selectProductInTryOn = useCallback(
    (productId: string, openMatchesAlways = false, clearLayers = false) => {
      selectionCountRef.current += 1;
      if (clearLayers) {
        setLayeredIds([]);
        layeredCutoutsRef.current.clear();
      }
      setSelectedId(productId);
      setAiFeedback(null);
      setAiError(null);
      if (openMatchesAlways || selectionCountRef.current >= 2) {
        setAgentPanelOpen(true);
        setMatchViewTab((prev) =>
          prev === 'suitable' || prev === 'not-suitable' || prev === 'untried' ? prev : 'tried'
        );
      }
    },
    []
  );

  // Pure, flat state updates (ZERO nested setState inside updaters!)
  const toggleLayerProduct = useCallback(
    (product: JewelleryProduct) => {
      markTried(product.id);
      selectionCountRef.current += 1;
      const targetZone = getProductPlacement(product);

      // Removing the currently focused item -> promote first layered piece if present
      if (activeProduct && product.id === activeProduct.id) {
        if (layeredIds.length > 0) {
          const [nextId, ...rest] = layeredIds;
          setSelectedId(nextId);
          setLayeredIds(rest);
        }
        return;
      }

      // Already worn as a layered item -> remove cleanly
      if (layeredIds.includes(product.id)) {
        setLayeredIds(layeredIds.filter((id) => id !== product.id));
        return;
      }

      // Necklaces CAN stack together simultaneously (bridal multi-layer set).
      // Other single-slot zones (ears/nose/ring/wrist) swap smoothly to avoid double-drawing.
      const kept =
        targetZone === 'neck'
          ? layeredIds.filter((id) => id !== product.id)
          : layeredIds.filter((id) => {
              const existing = inStockProducts.find((p) => p.id === id);
              return existing ? getProductPlacement(existing) !== targetZone : false;
            });

      // Same non-neck zone as the active product -> swap focus cleanly without double-drawing
      if (targetZone !== 'neck' && activeProduct && getProductPlacement(activeProduct) === targetZone) {
        setLayeredIds(kept);
        setSelectedId(product.id);
        setAiFeedback(null);
        setAiError(null);
        setAgentPanelOpen(true);
        return;
      }

      // Otherwise add alongside currently worn items!
      setMultiTryMode(true);
      setLayeredIds([...kept, product.id]);
      setAgentPanelOpen(true);
    },
    [activeProduct, inStockProducts, layeredIds, markTried]
  );

  const handleCardSelect = useCallback(
    (product: JewelleryProduct) => {
      if (!activeProduct || product.id === activeProduct.id) {
        selectProductInTryOn(product.id);
        return;
      }
      if (!multiTryMode) {
        // Single-try mode: cleanly remove previous overlay and show only the selected product
        selectProductInTryOn(product.id, false, true);
        return;
      }

      const targetZone = getProductPlacement(product);
      const activeZone = getProductPlacement(activeProduct);
      const alreadyLayered = layeredIds.includes(product.id);

      promoteActiveCutoutToLayered();

      if (alreadyLayered) {
        setLayeredIds([
          ...layeredIds.filter((id) => id !== product.id && id !== activeProduct.id),
          activeProduct.id,
        ]);
        selectProductInTryOn(product.id, true, false);
        return;
      }

      if (targetZone === 'neck' || targetZone !== activeZone) {
        const base =
          targetZone === 'neck'
            ? layeredIds.filter((id) => id !== product.id)
            : layeredIds.filter((id) => {
                if (id === product.id) return false;
                const existing = inStockProducts.find((p) => p.id === id);
                return existing ? getProductPlacement(existing) !== targetZone : false;
              });
        const nextLayers = base.includes(activeProduct.id) ? base : [...base, activeProduct.id];
        setLayeredIds(nextLayers);
      } else {
        // Same non-neck zone: keep other-zone layers, replace active item cleanly
        setLayeredIds(layeredIds.filter((id) => id !== product.id && id !== activeProduct.id));
      }
      selectProductInTryOn(product.id, true, false);
    },
    [multiTryMode, activeProduct, layeredIds, inStockProducts, promoteActiveCutoutToLayered, selectProductInTryOn]
  );

  const stepProduct = useCallback(
    (delta: number) => {
      const pool = filteredCarouselProducts.length > 0 ? filteredCarouselProducts : inStockProducts;
      if (pool.length === 0) return;
      const idx = Math.max(0, pool.findIndex((p) => p.id === activeProduct?.id));
      const next = pool[(idx + delta + pool.length) % pool.length];
      if (!next) return;
      selectProductInTryOn(next.id, true, !multiTryMode);
    },
    [filteredCarouselProducts, inStockProducts, activeProduct, multiTryMode, selectProductInTryOn]
  );

  // Switch category filter and immediately try on the highest-% matching piece from that category
  const handleSelectCategory = useCallback(
    (cat: 'all' | PlacementZone, autoWearBest = true) => {
      setCategoryFilter(cat);
      setGroupFilter('all');
      setTriedFilter('all');
      if (cat === 'all' || !autoWearBest) return;

      const entry = categoryJourney.find((c) => c.id === cat);
      if (!entry || entry.items.length === 0) return;
      const alreadyWorn = wornProducts.find((p) => getProductPlacement(p) === cat);
      const target = alreadyWorn ?? entry.bestMatch?.product ?? entry.items[0];
      if (!target) return;
      if (multiTryMode && activeProduct && target.id !== activeProduct.id && !alreadyWorn) {
        handleCardSelect(target);
      } else {
        selectProductInTryOn(target.id, true, !multiTryMode);
      }
      setAgentPanelOpen(true);
    },
    [categoryJourney, wornProducts, multiTryMode, activeProduct, handleCardSelect, selectProductInTryOn]
  );

  const handleNextCategory = useCallback(() => {
    const wearable = categoryJourney.filter((c) => c.id !== 'free');
    if (wearable.length === 0) return;
    const currentId = categoryFilter === 'all' ? activePlacement : categoryFilter;
    const idx = wearable.findIndex((c) => c.id === currentId);
    const next = wearable[(idx + 1 + wearable.length) % wearable.length];
    if (next) handleSelectCategory(next.id, true);
  }, [categoryJourney, categoryFilter, activePlacement, handleSelectCategory]);

  useEffect(() => {
    activeProductRef.current = activeProduct;
  }, [activeProduct]);

  useEffect(() => {
    backdropModeRef.current = backdropMode;
  }, [backdropMode]);

  useEffect(() => {
    facingModeRef.current = facingMode;
  }, [facingMode]);

  useEffect(() => {
    autoTrackRef.current = autoTrack;
  }, [autoTrack]);

  useEffect(() => {
    showGuidesRef.current = showGuides;
  }, [showGuides]);

  useEffect(() => {
    adjustRef.current = adjust;
  }, [adjust]);

  // Sync externally uploaded/captured customer face photo into the modal whenever updated
  useEffect(() => {
    if (sharedPhotoDataUrl && sharedPhotoDataUrl !== photoDataUrl) {
      photoAnchorsRef.current = null;
      photoHandAnchorsRef.current = null;
      rawPhotoFaceRef.current = null;
      rawPhotoHandRef.current = null;
      lastPhotoSizeRef.current = { w: 0, h: 0 };
      setPhotoDataUrl(sharedPhotoDataUrl);
      setBackdropMode('photo');
      setTrackingStatus('loading');
    }
  }, [sharedPhotoDataUrl, photoDataUrl]);

  // Initialize selected in-stock product when modal opens — keep customer's uploaded face photo!
  useEffect(() => {
    if (!open) return;
    setActiveTab('ar');
    setCameraError(null);
    setShareNote(null);
    setAiFeedback(null);
    setAiError(null);
    setDetailZoom(1);
    if (initialProductId && inStockProducts.some((p) => p.id === initialProductId)) {
      setSelectedId(initialProductId);
      if (replaceOnInitialProduct) {
        setLayeredIds([]);
        layeredCutoutsRef.current.clear();
      }
    } else if (inStockProducts[0]) {
      setSelectedId((prev) =>
        inStockProducts.some((p) => p.id === prev) ? prev : inStockProducts[0].id
      );
    }
    const activePhoto = sharedPhotoDataUrl || photoDataUrl;
    if (activePhoto) {
      setPhotoDataUrl(activePhoto);
      setBackdropMode('photo');
      setTrackingStatus(photoAnchorsRef.current || photoHandAnchorsRef.current ? 'tracking' : 'loading');
    }
    setGroupFilter('all');
    setCategoryFilter('all');
    setTriedFilter('all');
    setAgentPanelOpen(false);
    selectionCountRef.current = 1;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialProductId, replaceOnInitialProduct, inStockProducts]);

  // Load saved per-product calibration & process REAL AR product cutout whenever selected product changes
  useEffect(() => {
    if (!open || !activeProduct) {
      cutoutRef.current = null;
      return;
    }
    const saved = loadProductCalibration(activeProduct.id);
    loadedCalForIdRef.current = activeProduct.id;
    const nextAdjust: ManualAdjust = saved
      ? {
          ...DEFAULT_ADJUST,
          offsetX: saved.offsetX,
          offsetY: saved.offsetY,
          scaleMul: saved.scaleMul,
          rotDeg: saved.rotDeg,
        }
      : DEFAULT_ADJUST;
    // Update ref synchronously so rAF loop NEVER draws 1 frame of the previous product's offsets
    adjustRef.current = nextAdjust;
    setAdjust(nextAdjust);
    setHasSavedCal(Boolean(saved));

    let cancelled = false;
    markTried(activeProduct.id);
    // Keep multiple necklaces layered together! Only remove duplicates of the exact same ID
    // or a same-zone piece on non-neck single slots (ears/nose/ring/wrist).
    const activeZone = getProductPlacement(activeProduct);
    setLayeredIds((prev) =>
      prev.filter((id) => {
        if (id === activeProduct.id) return false;
        if (activeZone === 'neck') return true;
        const p = inStockProducts.find((x) => x.id === id);
        return p ? getProductPlacement(p) !== activeZone : false;
      })
    );

    // Clear previous cutout synchronously unless the new active product's cutout is already cached in layeredCutoutsRef
    const cachedLayered = layeredCutoutsRef.current.get(activeProduct.id);
    cutoutRef.current = cachedLayered ? cachedLayered.cutout : null;

    setCutoutLoading(!cachedLayered);
    setCutoutInfo(cachedLayered ? { bgRemoved: cachedLayered.cutout.backgroundRemoved } : null);
    getRealProductCutout(activeProduct)
      .then((res) => {
        if (cancelled) return;
        cutoutRef.current = res;
        setCutoutInfo({ bgRemoved: res.backgroundRemoved });
      })
      .catch(() => {
        if (cancelled) return;
        cutoutRef.current = null;
      })
      .finally(() => {
        if (!cancelled) setCutoutLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, activeProduct, markTried, inStockProducts]);

  // Load transparent studio cutouts for all simultaneously layered pieces
  useEffect(() => {
    if (!open) {
      layeredCutoutsRef.current.clear();
      return;
    }
    const activeSet = new Set(layeredIds);
    for (const existingId of Array.from(layeredCutoutsRef.current.keys())) {
      if (!activeSet.has(existingId)) {
        layeredCutoutsRef.current.delete(existingId);
      }
    }
    let cancelled = false;
    for (const lid of layeredIds) {
      if (layeredCutoutsRef.current.has(lid)) continue;
      const prod = inStockProducts.find((p) => p.id === lid);
      if (!prod) continue;
      getRealProductCutout(prod)
        .then((cutout) => {
          if (!cancelled && activeSet.has(lid)) {
            layeredCutoutsRef.current.set(lid, { product: prod, cutout });
          }
        })
        .catch(() => {
          // ignore failed layer load
        });
    }
    return () => {
      cancelled = true;
    };
  }, [open, layeredIds, inStockProducts]);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    const vid = videoRef.current;
    if (vid) {
      vid.pause();
      vid.srcObject = null;
    }
  }, []);

  useEffect(() => {
    if (!open || activeTab !== 'ar') {
      stopCamera();
      if (backdropModeRef.current === 'camera') {
        setBackdropMode(sharedPhotoDataUrl ? 'photo' : 'idle');
      }
      if (!open && !onSharedPhotoChange) {
        setPhotoDataUrl(null);
        photoAnchorsRef.current = null;
        photoHandAnchorsRef.current = null;
        rawPhotoFaceRef.current = null;
        rawPhotoHandRef.current = null;
        lastPhotoSizeRef.current = { w: 0, h: 0 };
        setTrackingStatus('idle');
      }
    }
  }, [open, activeTab, stopCamera, sharedPhotoDataUrl, onSharedPhotoChange]);

  // Persist user fine-tune adjustment per product so next try-on keeps their exact fit
  const updateAdjust = useCallback(
    (updater: ManualAdjust | ((prev: ManualAdjust) => ManualAdjust)) => {
      setAdjust((prev) => {
        const next = typeof updater === 'function' ? updater(prev) : updater;
        const prod = activeProductRef.current;
        if (prod && loadedCalForIdRef.current === prod.id) {
          const isDefault =
            Math.abs(next.offsetX) < 0.002 &&
            Math.abs(next.offsetY) < 0.002 &&
            Math.abs(next.scaleMul - 1) < 0.01 &&
            Math.abs(next.rotDeg) < 0.5;
          if (isDefault) {
            clearProductCalibration(prod.id);
            setHasSavedCal(false);
          } else {
            saveProductCalibration(prod.id, {
              offsetX: Number(next.offsetX.toFixed(4)),
              offsetY: Number(next.offsetY.toFixed(4)),
              scaleMul: Number(next.scaleMul.toFixed(3)),
              rotDeg: Math.round(next.rotDeg),
            });
            setHasSavedCal(true);
          }
        }
        return next;
      });
    },
    []
  );

  useEffect(() => {
    return () => stopCamera();
  }, [stopCamera]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const startCamera = useCallback(
    async (requestedFacing: 'user' | 'environment' = facingModeRef.current) => {
      setCameraError(null);
      setCameraStarting(true);
      setShareNote(null);
      setAiFeedback(null);
      setAiError(null);
      stopCamera();
      photoAnchorsRef.current = null;
      photoHandAnchorsRef.current = null;
      rawPhotoFaceRef.current = null;
      rawPhotoHandRef.current = null;
      lastPhotoSizeRef.current = { w: 0, h: 0 };
      setPhotoDataUrl(null);

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraStarting(false);
        setCameraError(
          'Live camera is blocked in this view. Allow camera permissions or upload a clear selfie photo instead.'
        );
        setBackdropMode('idle');
        return;
      }

      let stream: MediaStream | null = null;
      try {
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: requestedFacing },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
            audio: false,
          });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false,
          });
        }

        const vid = videoRef.current;
        if (!vid) {
          stream.getTracks().forEach((t) => t.stop());
          setCameraStarting(false);
          return;
        }
        streamRef.current = stream;
        vid.srcObject = stream;
        await new Promise<void>((resolve, reject) => {
          const cleanup = () => {
            vid.removeEventListener('loadedmetadata', onReady);
            vid.removeEventListener('error', onErr);
          };
          const onReady = () => {
            cleanup();
            resolve();
          };
          const onErr = () => {
            cleanup();
            reject(new Error('Camera stream failed'));
          };
          if (vid.readyState >= 1) resolve();
          else {
            vid.addEventListener('loadedmetadata', onReady, { once: true });
            vid.addEventListener('error', onErr, { once: true });
          }
        });
        await vid.play();
        setFacingMode(requestedFacing);
        setBackdropMode('camera');
        setTrackingStatus('loading');
      } catch (err) {
        stream?.getTracks().forEach((t) => t.stop());
        const name = err instanceof DOMException ? err.name : '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setCameraError(
            'Camera permission was denied. Allow camera access in your browser bar or use Upload Photo below.'
          );
        } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
          setCameraError('No camera found on this device. Upload a photo to try on this product.');
        } else {
          setCameraError('Could not start live camera right now. Upload a photo to try on this piece.');
        }
        setBackdropMode('idle');
        setTrackingStatus('idle');
      } finally {
        setCameraStarting(false);
      }
    },
    [stopCamera]
  );

  const handleUploadPhoto = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    stopCamera();
    setCameraError(null);
    setShareNote(null);
    setAiFeedback(null);
    setAiError(null);
    photoAnchorsRef.current = null;
    photoHandAnchorsRef.current = null;
    rawPhotoFaceRef.current = null;
    rawPhotoHandRef.current = null;
    lastPhotoSizeRef.current = { w: 0, h: 0 };
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPhotoDataUrl(reader.result);
        onSharedPhotoChange?.(reader.result);
        setBackdropMode('photo');
        setTrackingStatus('loading');
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  // Run BOTH FaceLandmarker and HandLandmarker ONCE per uploaded photo and cache raw landmarks
  // so switching or layering ANY product one-by-one (or resizing panels) is instant & exact!
  const handlePhotoLoaded = useCallback(async () => {
    const img = photoImgRef.current;
    const stage = stageRef.current;
    if (!img || !stage || img.naturalWidth <= 0) return;

    const viewW = stage.clientWidth || 640;
    const viewH = stage.clientHeight || 480;
    lastPhotoSizeRef.current = { w: viewW, h: viewH };
    setTrackingStatus('loading');

    const [faceLm, handLm] = await Promise.all([
      getFaceLandmarker('IMAGE').catch(() => null),
      getHandLandmarker('IMAGE').catch(() => null),
    ]);

    let foundFace = false;
    let foundHand = false;

    if (faceLm) {
      try {
        const res = faceLm.detect(img);
        const face = res.faceLandmarks?.[0] ?? null;
        rawPhotoFaceRef.current = face;
        photoAnchorsRef.current = face
          ? extractFaceAnchors(face, img.naturalWidth, img.naturalHeight, viewW, viewH, false)
          : null;
        foundFace = Boolean(photoAnchorsRef.current);
      } catch {
        rawPhotoFaceRef.current = null;
        photoAnchorsRef.current = null;
      }
    }

    if (handLm) {
      try {
        const res = handLm.detect(img);
        const hand = res.landmarks?.[0] ?? null;
        rawPhotoHandRef.current = hand;
        photoHandAnchorsRef.current = hand
          ? extractHandAnchors(hand, img.naturalWidth, img.naturalHeight, viewW, viewH, false)
          : null;
        foundHand = Boolean(photoHandAnchorsRef.current);
      } catch {
        rawPhotoHandRef.current = null;
        photoHandAnchorsRef.current = null;
      }
    }

    const activeZone = activeProductRef.current ? getProductPlacement(activeProductRef.current) : 'free';
    if (activeZone === 'free') {
      setTrackingStatus('manual');
    } else if (activeZone === 'ring' || activeZone === 'wrist') {
      setTrackingStatus(foundHand ? 'tracking-hand' : !handLm ? 'unavailable' : 'no-hand');
    } else {
      setTrackingStatus(foundFace ? 'tracking' : !faceLm ? 'unavailable' : 'no-face');
    }
  }, []);

  // Keep status readout accurate immediately when switching between Face / Hand / Table items on an uploaded photo
  useEffect(() => {
    if (!open || backdropMode !== 'photo' || !activeProduct) return;
    if (!autoTrack) {
      setTrackingStatus('manual');
      return;
    }
    const z = getProductPlacement(activeProduct);
    if (z === 'free') {
      setTrackingStatus('manual');
    } else if (z === 'ring' || z === 'wrist') {
      setTrackingStatus(photoHandAnchorsRef.current ? 'tracking-hand' : 'no-hand');
    } else {
      setTrackingStatus(photoAnchorsRef.current ? 'tracking' : 'no-face');
    }
  }, [open, backdropMode, activeProduct, autoTrack]);

  // Real-time 2D High-DPI Canvas overlay drawing the ACTUAL in-stock product cutout using pixel-space Face & Hand tracking
  useEffect(() => {
    if (!open || activeTab !== 'ar') return;
    const stage = stageRef.current;
    const canvas = overlayCanvasRef.current;
    if (!stage || !canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let disposed = false;
    let rafId = 0;
    let videoFaceLm: Awaited<ReturnType<typeof getFaceLandmarker>> = null;
    let faceLoading = false;
    let faceFailed = false;
    let videoHandLm: Awaited<ReturnType<typeof getHandLandmarker>> = null;
    let handLoading = false;
    let handFailed = false;
    let lastVideoTime = -1;
    let lastDetectTs = 0;
    let prevNeedFace = false;
    let prevNeedHand = false;
    let lastLightTs = 0;
    let lastStatus: TrackingStatus = 'idle';
    let liveFaceAnchors: FaceAnchors | null = null;
    let liveHandAnchors: HandAnchors | null = null;
    let sceneLight: SceneLightingEstimate = {
      brightness: 1,
      warmth: 0,
      contrast: 1.04,
      shadowShiftX: 0,
    };

    // Independent per-product smoothed transform map — snaps immediately (k=1) on first frame
    // or on static photos so switching recommended items places jewellery with zero sliding lag!
    interface SmoothState {
      initialized: boolean;
      x: number;
      y: number;
      w: number;
      angle: number;
      yaw: number;
      lx: number;
      ly: number;
      rx: number;
      ry: number;
      earW: number;
    }
    const smoothMap = new Map<string, SmoothState>();
    const getSmooth = (id: string): SmoothState => {
      let s = smoothMap.get(id);
      if (!s) {
        s = {
          initialized: false,
          x: 0.5,
          y: 0.62,
          w: 200,
          angle: 0,
          yaw: 0,
          lx: 0.36,
          ly: 0.52,
          rx: 0.64,
          ry: 0.52,
          earW: 48,
        };
        smoothMap.set(id, s);
      }
      return s;
    };

    const setStatusIfChanged = (s: TrackingStatus) => {
      if (s !== lastStatus && !disposed) {
        lastStatus = s;
        setTrackingStatus(s);
      }
    };

    const ensureFaceLandmarker = () => {
      if (videoFaceLm || faceLoading || faceFailed) return;
      faceLoading = true;
      void getFaceLandmarker('VIDEO').then((res) => {
        faceLoading = false;
        if (disposed) return;
        if (res) videoFaceLm = res;
        else {
          faceFailed = true;
          setStatusIfChanged('unavailable');
        }
      });
    };

    const ensureHandLandmarker = () => {
      if (videoHandLm || handLoading || handFailed) return;
      handLoading = true;
      void getHandLandmarker('VIDEO').then((res) => {
        handLoading = false;
        if (disposed) return;
        if (res) videoHandLm = res;
        else {
          handFailed = true;
          setStatusIfChanged('unavailable');
        }
      });
    };

    const drawGuidePin = (xPx: number, yPx: number, label: string) => {
      ctx.save();
      ctx.strokeStyle = 'rgba(197, 160, 89, 0.92)';
      ctx.fillStyle = '#0C0B09';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(xPx, yPx, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(xPx - 9, yPx);
      ctx.lineTo(xPx + 9, yPx);
      ctx.moveTo(xPx, yPx - 9);
      ctx.lineTo(xPx, yPx + 9);
      ctx.stroke();

      ctx.font = '600 9px monospace';
      ctx.fillStyle = '#DFC487';
      ctx.fillText(label, xPx + 7, yPx - 6);
      ctx.restore();
    };

      const drawPieceAtZone = (
      product: JewelleryProduct,
      cutout: ProductCutout,
      zone: PlacementZone,
      faceAnchors: FaceAnchors | null,
      handAnchors: HandAnchors | null,
      mode: BackdropMode,
      adj: ManualAdjust,
      isPairedLayer: boolean,
      w: number,
      h: number,
      neckStackIndex = 0
    ) => {
      const aspect = Math.max(0.25, Math.min(4.0, cutout.aspect));
      const cfg = getProductARConfig(product) ?? getDefaultAnchorConfig(zone);
      const anchorX = cfg.anchorX ?? 0.5;
      const anchorY = cfg.anchorY ?? 0.5;
      const widthFactor = cfg.widthFactor;
      // Auto-stagger multiple simultaneous necklaces downward so they drape cleanly without colliding
      const baseDropRatio = cfg.dropRatio ?? 0.16;
      const dropRatio = baseDropRatio + (zone === 'neck' ? neckStackIndex * 0.11 : 0);
      const curveStrength = cfg.curveStrength ?? 0.08;

      const isCoolMetal = product.metalType === 'SILVER' || product.metalType === 'DIAMOND';
      const effectiveWarmth = isCoolMetal ? sceneLight.warmth * 0.2 : sceneLight.warmth * 0.55;
      const filterStr =
        mode !== 'idle'
          ? `brightness(${sceneLight.brightness.toFixed(2)}) contrast(${sceneLight.contrast.toFixed(2)}) sepia(${effectiveWarmth.toFixed(2)})`
          : 'none';

      ctx.save();
      ctx.globalAlpha = adj.opacity;
      if ('filter' in ctx) {
        ctx.filter = filterStr;
      }
      if (adj.shadow) {
        ctx.shadowColor = 'rgba(0, 0, 0, 0.34)';
        ctx.shadowBlur = zone === 'nose' || zone === 'ring' ? 5 : 8;
        ctx.shadowOffsetX = sceneLight.shadowShiftX * 3.0;
        ctx.shadowOffsetY = 3;
      }

      const sm = getSmooth(product.id);
      // Snap immediately on first frame or on static photos; gently smooth live camera jitter
      const k = !sm.initialized || mode === 'photo' || mode === 'idle' ? 1 : faceAnchors || handAnchors ? 0.42 : 0.55;
      sm.initialized = true;

      // Apply each product's OWN saved calibration even when worn simultaneously in Multi-Try!
      const savedCal = isPairedLayer ? loadProductCalibration(product.id) : null;
      const layerScale = isPairedLayer ? (savedCal?.scaleMul ?? 1.0) : adj.scaleMul;
      const ox = isPairedLayer ? (savedCal?.offsetX ?? 0) : adj.offsetX;
      const oy = isPairedLayer ? (savedCal?.offsetY ?? 0) : adj.offsetY;
      const rotAdd = ((isPairedLayer ? (savedCal?.rotDeg ?? 0) : adj.rotDeg) * Math.PI) / 180;

      if (zone === 'ears') {
        const earWTargetPx = faceAnchors
          ? faceAnchors.faceWidthPx * widthFactor * layerScale
          : Math.min(w, h) * (mode === 'idle' ? 0.11 : 0.11) * layerScale;
        const earLX = faceAnchors ? faceAnchors.leftEar.x + ox : 0.37 + ox;
        const earLY = faceAnchors ? faceAnchors.leftEar.y + oy : (mode === 'idle' ? 0.38 : 0.5) + oy;
        const earRX = faceAnchors ? faceAnchors.rightEar.x + ox : 0.63 + ox;
        const earRY = faceAnchors ? faceAnchors.rightEar.y + oy : (mode === 'idle' ? 0.38 : 0.5) + oy;
        const earAngle = faceAnchors ? faceAnchors.roll * 0.55 + rotAdd : rotAdd;

        const earPxW = (sm.earW = lerp(sm.earW, earWTargetPx, k));
        const earPxH = earPxW / aspect;
        const drawLX = (sm.lx = lerp(sm.lx, earLX, k)) * w;
        const drawLY = (sm.ly = lerp(sm.ly, earLY, k)) * h;
        const drawRX = (sm.rx = lerp(sm.rx, earRX, k)) * w;
        const drawRY = (sm.ry = lerp(sm.ry, earRY, k)) * h;
        const drawA = (sm.angle = lerp(sm.angle, earAngle, k));

        const showLeft = !faceAnchors || faceAnchors.yaw > -0.62;
        const showRight = !faceAnchors || faceAnchors.yaw < 0.62;

        if (showLeft) {
          ctx.save();
          ctx.translate(drawLX, drawLY);
          ctx.rotate(drawA);
          ctx.drawImage(cutout.canvas, -earPxW * anchorX, -earPxH * anchorY, earPxW, earPxH);
          ctx.restore();
        }
        if (showRight) {
          ctx.save();
          ctx.translate(drawRX, drawRY);
          ctx.rotate(drawA);
          ctx.scale(-1, 1);
          ctx.drawImage(cutout.canvas, -earPxW * anchorX, -earPxH * anchorY, earPxW, earPxH);
          ctx.restore();
        }
      } else {
        // In idle mannequin preview (no camera/photo yet), place every zone cleanly on the mannequin SVG
        const idlePos: Record<PlacementZone, { x: number; y: number; sizeFrac: number }> = {
          neck: { x: 0.5, y: 0.56 + neckStackIndex * 0.09, sizeFrac: 0.32 },
          ears: { x: 0.5, y: 0.38, sizeFrac: 0.11 },
          nose: { x: 0.47, y: 0.36, sizeFrac: 0.07 },
          ring: { x: 0.72, y: 0.72, sizeFrac: 0.12 },
          wrist: { x: 0.28, y: 0.72, sizeFrac: 0.24 },
          free: { x: 0.5, y: 0.55, sizeFrac: 0.36 },
        };
        const ip = idlePos[zone];
        let tx = (mode === 'idle' ? ip.x : 0.5) + ox;
        let ty = (mode === 'idle' ? ip.y : zone === 'neck' ? 0.66 : 0.55) + oy;
        let twPx =
          (mode === 'idle'
            ? Math.min(w, h) * ip.sizeFrac
            : zone === 'nose'
              ? Math.min(w, h) * 0.07
              : zone === 'ring'
                ? Math.min(w, h) * 0.13
                : zone === 'wrist'
                  ? Math.min(w, h) * 0.30
                  : Math.min(w, h) * 0.40) * layerScale;
        let ta = rotAdd;
        let tyaw = 0;

        if (zone === 'neck' && faceAnchors) {
          // Exact 2D rotation matrix down-vector from chin along tilted head midline
          const downX = -Math.sin(faceAnchors.roll);
          const downY = Math.cos(faceAnchors.roll);
          const dropPx = faceAnchors.faceHeightPx * dropRatio;
          tx = (faceAnchors.chin.x * w + downX * dropPx) / w + ox;
          ty = (faceAnchors.chin.y * h + downY * dropPx) / h + oy;
          twPx = faceAnchors.faceWidthPx * widthFactor * layerScale;
          ta = faceAnchors.roll + rotAdd;
          tyaw = faceAnchors.yaw;
        } else if (zone === 'nose' && faceAnchors) {
          const noseForeshorten = Math.max(0.55, Math.cos(faceAnchors.yaw * 0.6));
          tx = faceAnchors.noseWing.x + ox;
          ty = faceAnchors.noseWing.y + oy;
          twPx = faceAnchors.faceWidthPx * widthFactor * noseForeshorten * layerScale;
          ta = faceAnchors.roll + rotAdd;
          tyaw = faceAnchors.yaw;
        } else if (zone === 'ring' && handAnchors) {
          tx = handAnchors.ringCenter.x + ox;
          ty = handAnchors.ringCenter.y + oy;
          twPx = handAnchors.ringWidthPx * widthFactor * layerScale;
          ta = handAnchors.ringAngle + rotAdd;
        } else if (zone === 'wrist' && handAnchors) {
          tx = handAnchors.wristCenter.x + ox;
          ty = handAnchors.wristCenter.y + oy;
          twPx = handAnchors.wristWidthPx * widthFactor * layerScale;
          ta = handAnchors.wristAngle + rotAdd;
        }

        const drawX = (sm.x = lerp(sm.x, tx, k)) * w;
        const drawY = (sm.y = lerp(sm.y, ty, k)) * h;
        const drawW = (sm.w = lerp(sm.w, twPx, k));
        const drawH = drawW / aspect;
        const drawA = (sm.angle = lerp(sm.angle, ta, k));
        const drawYaw = (sm.yaw = lerp(sm.yaw, tyaw, k));

        // Soft ambient neck contact shadow directly beneath necklace on skin
        if (zone === 'neck' && adj.shadow && mode !== 'idle') {
          ctx.save();
          if ('filter' in ctx) ctx.filter = 'none';
          ctx.shadowBlur = 0;
          ctx.globalAlpha = 0.16 * adj.opacity;
          ctx.translate(drawX + sceneLight.shadowShiftX * 3.5, drawY + drawH * (0.5 - anchorY) + 4);
          ctx.rotate(drawA);
          const grad = ctx.createRadialGradient(0, 0, drawW * 0.08, 0, 0, drawW * 0.46);
          grad.addColorStop(0, 'rgba(0,0,0,0.58)');
          grad.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = grad;
          ctx.scale(1, Math.max(0.24, Math.min(0.45, drawH / Math.max(1, drawW))));
          ctx.beginPath();
          ctx.arc(0, 0, drawW * 0.46, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        ctx.translate(drawX, drawY);
        ctx.rotate(drawA);

        if (zone === 'neck' && mode !== 'idle') {
          drawCurvedNecklace(ctx, cutout, drawW, drawH, anchorY, curveStrength, drawYaw);
        } else {
          ctx.drawImage(cutout.canvas, -drawW * anchorX, -drawH * anchorY, drawW, drawH);
        }
      }

      ctx.restore();
    };

    const renderLoop = (now: number) => {
      if (disposed) return;

      const w = stage.clientWidth || 640;
      const h = stage.clientHeight || 480;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const prod = activeProductRef.current;
      const cutout = cutoutRef.current;
      const mode = backdropModeRef.current;
      const adj = adjustRef.current;
      const zone: PlacementZone = prod ? getProductPlacement(prod) : 'free';
      const layeredEntries = Array.from(layeredCutoutsRef.current.values());
      const zonesInUse = new Set<PlacementZone>([zone]);
      for (const entry of layeredEntries) {
        if (entry.product.id !== prod?.id) {
          zonesInUse.add(getProductPlacement(entry.product));
        }
      }
      const needHand = zonesInUse.has('ring') || zonesInUse.has('wrist');
      const needFace = zonesInUse.has('neck') || zonesInUse.has('ears') || zonesInUse.has('nose');
      const useAuto = autoTrackRef.current && (needFace || needHand);

      if (now - lastLightTs > 260) {
        lastLightTs = now;
        if (mode === 'camera' && videoRef.current && videoRef.current.readyState >= 2) {
          sceneLight = estimateSceneLighting(
            videoRef.current,
            videoRef.current.videoWidth,
            videoRef.current.videoHeight,
            facingModeRef.current === 'user'
          );
        } else if (mode === 'photo' && photoImgRef.current && photoImgRef.current.complete) {
          sceneLight = estimateSceneLighting(
            photoImgRef.current,
            photoImgRef.current.naturalWidth,
            photoImgRef.current.naturalHeight,
            false
          );
        }
      }

      let faceAnchors: FaceAnchors | null = null;
      let handAnchors: HandAnchors | null = null;

      // When user switches zones in live camera (e.g., Necklace -> Ring), trigger the new tracker immediately!
      if (needFace !== prevNeedFace || needHand !== prevNeedHand) {
        prevNeedFace = needFace;
        prevNeedHand = needHand;
        lastVideoTime = -1;
        lastDetectTs = 0;
        if (!needFace) liveFaceAnchors = null;
        if (!needHand) liveHandAnchors = null;
      }

      if (mode === 'camera' && useAuto) {
        const vid = videoRef.current;
        if (vid && vid.readyState >= 2 && vid.videoWidth > 0) {
          const isNewFrame = vid.currentTime !== lastVideoTime && now - lastDetectTs >= 36;
          if (needFace) ensureFaceLandmarker();
          if (needHand) ensureHandLandmarker();

          if (isNewFrame && ((needFace && videoFaceLm) || (needHand && videoHandLm))) {
            lastVideoTime = vid.currentTime;
            lastDetectTs = now;
            if (needFace && videoFaceLm) {
              try {
                const res = videoFaceLm.detectForVideo(vid, now);
                const face = res.faceLandmarks?.[0];
                liveFaceAnchors = face
                  ? extractFaceAnchors(
                      face,
                      vid.videoWidth,
                      vid.videoHeight,
                      w,
                      h,
                      facingModeRef.current === 'user'
                    )
                  : null;
              } catch {
                // ignore transient frame error
              }
            }
            if (needHand && videoHandLm) {
              try {
                const res = videoHandLm.detectForVideo(vid, now);
                const hand = res.landmarks?.[0];
                liveHandAnchors = hand
                  ? extractHandAnchors(
                      hand,
                      vid.videoWidth,
                      vid.videoHeight,
                      w,
                      h,
                      facingModeRef.current === 'user'
                    )
                  : null;
              } catch {
                // ignore transient frame error
              }
            }

            if (needFace && liveFaceAnchors) setStatusIfChanged('tracking');
            else if (needHand && liveHandAnchors) setStatusIfChanged('tracking-hand');
            else if ((needFace && faceLoading) || (needHand && handLoading)) setStatusIfChanged('loading');
            else if (needHand && !needFace) setStatusIfChanged('no-hand');
            else setStatusIfChanged('no-face');
          } else if ((needFace && faceLoading) || (needHand && handLoading)) {
            setStatusIfChanged('loading');
          }

          if (needFace) faceAnchors = liveFaceAnchors;
          if (needHand) handAnchors = liveHandAnchors;
        }
      } else if (mode === 'photo' && useAuto) {
        // Re-project cached raw photo landmarks whenever the stage resizes (opening/closing panels)
        const img = photoImgRef.current;
        if (
          img &&
          img.naturalWidth > 0 &&
          (Math.abs(lastPhotoSizeRef.current.w - w) > 2 || Math.abs(lastPhotoSizeRef.current.h - h) > 2)
        ) {
          lastPhotoSizeRef.current = { w, h };
          if (rawPhotoFaceRef.current) {
            photoAnchorsRef.current = extractFaceAnchors(
              rawPhotoFaceRef.current,
              img.naturalWidth,
              img.naturalHeight,
              w,
              h,
              false
            );
          }
          if (rawPhotoHandRef.current) {
            photoHandAnchorsRef.current = extractHandAnchors(
              rawPhotoHandRef.current,
              img.naturalWidth,
              img.naturalHeight,
              w,
              h,
              false
            );
          }
        }
        if (needHand) handAnchors = photoHandAnchorsRef.current;
        if (needFace) faceAnchors = photoAnchorsRef.current;
      } else if (mode === 'camera' || mode === 'photo') {
        setStatusIfChanged('manual');
      }

      // Collect all active + layered pieces and compute neckLayerRank stacking for multiple necklaces
      const allDrawable: { product: JewelleryProduct; cutout: ProductCutout; zone: PlacementZone; isPaired: boolean }[] = [];
      for (const entry of layeredEntries) {
        if (entry.product.id === prod?.id) continue;
        const pZone = getProductPlacement(entry.product);
        if (pZone !== 'neck' && pZone === zone) continue;
        allDrawable.push({ product: entry.product, cutout: entry.cutout, zone: pZone, isPaired: true });
      }
      if (prod && cutout) {
        allDrawable.push({ product: prod, cutout, zone, isPaired: false });
      }

      const neckSorted = allDrawable
        .filter((d) => d.zone === 'neck')
        .sort((a, b) => {
          const ra = getProductARConfig(a.product)?.neckLayerRank ?? 1;
          const rb = getProductARConfig(b.product)?.neckLayerRank ?? 1;
          return ra - rb;
        });
      const neckIndexMap = new Map<string, number>();
      neckSorted.forEach((n, idx) => neckIndexMap.set(n.product.id, idx));

      // Draw layered pieces first, then focused active piece on top (so user edits stand out cleanly)
      for (const d of allDrawable) {
        drawPieceAtZone(
          d.product,
          d.cutout,
          d.zone,
          faceAnchors,
          handAnchors,
          mode,
          adj,
          d.isPaired,
          w,
          h,
          neckIndexMap.get(d.product.id) ?? 0
        );
      }

      // Optional anatomical guide pins so user can verify exact anchor lock
      if (showGuidesRef.current && mode !== 'idle') {
        if (faceAnchors) {
          drawGuidePin(faceAnchors.leftEar.x * w, faceAnchors.leftEar.y * h, 'L-EAR');
          drawGuidePin(faceAnchors.rightEar.x * w, faceAnchors.rightEar.y * h, 'R-EAR');
          drawGuidePin(faceAnchors.chin.x * w, faceAnchors.chin.y * h, 'CHIN');
          drawGuidePin(faceAnchors.noseWing.x * w, faceAnchors.noseWing.y * h, 'NOSE');
        }
        if (handAnchors) {
          drawGuidePin(handAnchors.ringCenter.x * w, handAnchors.ringCenter.y * h, 'RING');
          drawGuidePin(handAnchors.wristCenter.x * w, handAnchors.wristCenter.y * h, 'WRIST');
        }
      }

      rafId = window.requestAnimationFrame(renderLoop);
    };

    rafId = window.requestAnimationFrame(renderLoop);
    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
    };
  }, [open, activeTab]);

  // Pointer drag to nudge real product photograph anywhere on frame.
  // CRITICAL: Never capture pointer events when clicking buttons, inputs, or the Matches drawer!
  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (
      target &&
      target !== e.currentTarget &&
      target.closest('button, input, select, textarea, a, label, [data-no-drag]')
    ) {
      return;
    }
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      baseX: adjust.offsetX,
      baseY: adjust.offsetY,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active || !stageRef.current) return;
    const w = stageRef.current.clientWidth || 640;
    const h = stageRef.current.clientHeight || 480;
    updateAdjust((prev) => ({
      ...prev,
      offsetX: Math.max(-0.44, Math.min(0.44, dragRef.current.baseX + (e.clientX - dragRef.current.startX) / w)),
      offsetY: Math.max(-0.44, Math.min(0.44, dragRef.current.baseY + (e.clientY - dragRef.current.startY) / h)),
    }));
  };

  const handlePointerUp = () => {
    dragRef.current.active = false;
  };

  const buildCompositeCanvas = (scale = 2, includeWatermark = true): HTMLCanvasElement | null => {
    const stage = stageRef.current;
    const overlay = overlayCanvasRef.current;
    if (!stage || !overlay) return null;

    const w = stage.clientWidth || 800;
    const h = stage.clientHeight || 600;
    const out = document.createElement('canvas');
    out.width = Math.round(w * scale);
    out.height = Math.round(h * scale);
    const ctx = out.getContext('2d');
    if (!ctx) return null;
    ctx.scale(scale, scale);

    ctx.fillStyle = '#14110D';
    ctx.fillRect(0, 0, w, h);

    const drawCover = (el: HTMLVideoElement | HTMLImageElement, sw: number, sh: number, mirror: boolean) => {
      if (sw <= 0 || sh <= 0) return;
      const srcAspect = sw / sh;
      const dstAspect = w / h;
      let dw = w;
      let dh = h;
      let ox = 0;
      let oy = 0;
      if (srcAspect > dstAspect) {
        dw = h * srcAspect;
        ox = (w - dw) / 2;
      } else {
        dh = w / srcAspect;
        oy = (h - dh) / 2;
      }
      ctx.save();
      if (mirror) {
        ctx.translate(w, 0);
        ctx.scale(-1, 1);
      }
      ctx.drawImage(el, ox, oy, dw, dh);
      ctx.restore();
    };

    if (backdropMode === 'camera' && videoRef.current && videoRef.current.readyState >= 2) {
      drawCover(
        videoRef.current,
        videoRef.current.videoWidth,
        videoRef.current.videoHeight,
        facingMode === 'user'
      );
    } else if (backdropMode === 'photo' && photoImgRef.current) {
      drawCover(photoImgRef.current, photoImgRef.current.naturalWidth, photoImgRef.current.naturalHeight, false);
    }

    ctx.drawImage(overlay, 0, 0, w, h);

    if (includeWatermark && activeProduct) {
      ctx.fillStyle = 'rgba(12, 11, 9, 0.78)';
      ctx.fillRect(14, h - 42, Math.min(w - 28, 380), 28);
      ctx.fillStyle = '#C5A059';
      ctx.font = '600 11px sans-serif';
      ctx.fillText(
        `KrushnaHeera Jewellery · ${activeProduct.name} (${activeProduct.sku})`,
        24,
        h - 24
      );
    }
    return out;
  };

  const handleSaveSnapshot = () => {
    const c = buildCompositeCanvas(2, true);
    if (!c || !activeProduct) return;
    const a = document.createElement('a');
    a.download = `krushnaheera-tryon-${activeProduct.sku}.png`;
    a.href = c.toDataURL('image/png');
    a.click();
    setShareNote('Saved PNG preview to your device (nothing was uploaded).');
  };

  const handleShareSnapshot = async () => {
    const c = buildCompositeCanvas(2, true);
    if (!c || !activeProduct) return;
    try {
      const blob = await new Promise<Blob | null>((resolve) => c.toBlob(resolve, 'image/png'));
      if (!blob) return;
      const file = new File([blob], `krushnaheera-tryon-${activeProduct.sku}.png`, { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: `KrushnaHeera Jewellery — ${activeProduct.name}`,
          text: `Trying on ${activeProduct.name} (${formatINR(activeBreakdown?.finalPrice || 0)}) from KrushnaHeera Jewellery.`,
        });
      } else {
        handleSaveSnapshot();
      }
    } catch {
      setShareNote('Share cancelled — you can use Save PNG instead.');
    }
  };

  const handleRunAIAnalysis = async (customNeed?: string) => {
    if (!activeProduct) return;
    setAgentPanelOpen(true);
    setAiLoading(true);
    setAiError(null);
    const needText = (customNeed ?? requiredNeed).trim();
    try {
      let dataUrl: string | undefined;
      if (backdropMode !== 'idle') {
        const c = buildCompositeCanvas(1, false);
        if (c) dataUrl = c.toDataURL('image/jpeg', 0.8);
      }
      const triedArray = Array.from(triedSet);
      if (!triedArray.includes(activeProduct.id)) triedArray.push(activeProduct.id);
      const triedCats = categoryJourney.filter((c) => c.hasTried).map((c) => c.label);
      const activeCatLabel =
        categoryJourney.find((c) => c.id === (categoryFilter === 'all' ? activePlacement : categoryFilter))?.label ??
        'All';
      const enrichedNeed = [
        needText,
        triedCats.length > 0 ? `Tried categories: ${triedCats.join(', ')}` : '',
        `Current category focus: ${activeCatLabel}`,
      ]
        .filter(Boolean)
        .join(' | ');
      const res = await requestTryOnAnalysis({
        imageDataUrl: dataUrl,
        product: activeProduct,
        allProducts: inStockProducts,
        rates,
        triedProductIds: triedArray,
        wornProductIds: wornProducts.map((p) => p.id),
        requiredNeed: enrichedNeed,
      });
      setAiFeedback(res);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'AI Stylist check failed. Please try again.');
    } finally {
      setAiLoading(false);
    }
  };

  if (!open) return null;

  const statusText: Record<TrackingStatus, string> = {
    idle: 'Start live camera or upload a photo',
    loading:
      activePlacement === 'ring' || activePlacement === 'wrist'
        ? 'Loading real-time hand tracker…'
        : 'Loading real-time face tracker…',
    tracking: 'Face locked · Exact anchor active',
    'tracking-hand':
      activePlacement === 'ring'
        ? 'Hand locked · Ring finger synced'
        : 'Hand locked · Wrist synced',
    'no-face': 'Center your face (or drag product directly)',
    'no-hand': 'Show your hand palm clearly in frame',
    manual: 'Manual fit · Drag product & adjust sliders',
    unavailable: 'Manual fit · Drag to place',
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0C0B09]/88 p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Real Product Virtual Try-On Studio"
      onClick={onClose}
    >
      <div
        className="flex h-[94vh] w-full max-w-6xl flex-col overflow-hidden border border-[#C5A059]/45 bg-[#12100C] text-[#F8F5EE]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2E271E] bg-[#0C0B09] px-4 py-3 sm:px-6">
          <div className="min-w-0">
            <p className="font-mono text-[10px] tracking-[0.14em] text-[#C5A059] uppercase">
              Real In-Stock Try-On · {inStockProducts.length} Available Now
            </p>
            <h2 className="truncate font-display text-lg font-semibold text-[#F8F5EE] sm:text-2xl">
              {activeProduct ? activeProduct.name : 'No In-Stock Products'}
              {activeBreakdown && (
                <span className="ml-2 font-mono text-xs font-normal text-[#DFC487]">
                  {formatINR(activeBreakdown.finalPrice)}
                </span>
              )}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex border border-[#3A3124] bg-[#16130F]" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'ar'}
                onClick={() => setActiveTab('ar')}
                className={`inline-flex min-h-[34px] items-center gap-1.5 px-3 text-xs font-semibold ${
                  activeTab === 'ar'
                    ? 'bg-[#C5A059] text-[#0C0B09]'
                    : 'text-[#D7CEBE] hover:text-[#F8F5EE]'
                }`}
              >
                <Camera className="h-3.5 w-3.5" />
                Live Try-On
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'closeup'}
                onClick={() => setActiveTab('closeup')}
                className={`inline-flex min-h-[34px] items-center gap-1.5 px-3 text-xs font-semibold ${
                  activeTab === 'closeup'
                    ? 'bg-[#C5A059] text-[#0C0B09]'
                    : 'text-[#D7CEBE] hover:text-[#F8F5EE]'
                }`}
              >
                <ImageIcon className="h-3.5 w-3.5" />
                Real Product Photo
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close try-on"
              className="flex h-9 w-9 items-center justify-center border border-[#3A3124] text-[#DFD8CA] hover:border-[#C5A059]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Empty stock safeguard */}
        {!activeProduct ? (
          <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
            <p className="font-display text-2xl text-[#F8F5EE]">No in-stock products available right now</p>
            <p className="mt-2 max-w-md text-sm text-[#BFB5A3]">
              Once the admin adds stock quantities in Inventory, real in-stock jewellery items will appear here automatically.
            </p>
          </div>
        ) : activeTab === 'closeup' ? (
          /* REAL PRODUCT HIGH-RES CLOSE-UP TAB */
          <div className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto bg-[#F8F5EE] text-[#171410] lg:grid-cols-12">
            <div className="relative flex flex-col bg-[#14110D] lg:col-span-7">
              <div className="flex min-h-[340px] flex-1 items-center justify-center overflow-hidden p-4">
                <img
                  src={activeProduct.imageUrl}
                  alt={activeProduct.name}
                  style={{ transform: `scale(${detailZoom})` }}
                  className={`max-h-[60vh] w-auto max-w-full object-contain transition-transform duration-200 ${activeProduct.imagePosition ?? ''}`}
                />
              </div>
              <div className="flex items-center justify-center gap-2 border-t border-[#2E271E] bg-[#0C0B09] py-2.5 text-xs text-[#E8DFCE]">
                <button
                  type="button"
                  onClick={() => setDetailZoom((z) => Math.max(1, Number((z - 0.25).toFixed(2))))}
                  className="inline-flex min-h-[32px] items-center gap-1 border border-[#3A3124] px-3 hover:border-[#C5A059]"
                >
                  <ZoomOut className="h-3.5 w-3.5" /> Zoom Out
                </button>
                <span className="min-w-[46px] text-center font-mono">{Math.round(detailZoom * 100)}%</span>
                <button
                  type="button"
                  onClick={() => setDetailZoom((z) => Math.min(2.5, Number((z + 0.25).toFixed(2))))}
                  className="inline-flex min-h-[32px] items-center gap-1 border border-[#3A3124] px-3 hover:border-[#C5A059]"
                >
                  <ZoomIn className="h-3.5 w-3.5" /> Zoom In
                </button>
              </div>
            </div>

            <div className="flex flex-col p-6 lg:col-span-5">
              <p className="text-xs text-[#6E6456]">
                {activeProduct.categoryName} · <span className="font-mono">{activeProduct.sku}</span>
              </p>
              <h3 className="mt-1 font-display text-3xl font-semibold">{activeProduct.name}</h3>
              <p className="mt-2 inline-flex w-fit border border-[#2F5D3A]/30 bg-[#E6F2E9] px-2.5 py-0.5 text-[11px] font-semibold text-[#1E4D2B]">
                In Stock: {activeProduct.stockQuantity} available
              </p>
              <p className="mt-3 text-sm leading-relaxed text-[#4F483E]">{activeProduct.description}</p>

              <dl className="mt-5 grid grid-cols-3 gap-3 border-y border-[#DFD8CA] py-3 text-xs">
                <div>
                  <dt className="text-[#7A7062]">Purity</dt>
                  <dd className="mt-0.5 font-semibold">{activeProduct.purity}</dd>
                </div>
                <div>
                  <dt className="text-[#7A7062]">Gross Wt.</dt>
                  <dd className="mt-0.5 font-mono font-semibold">{formatGrams(activeProduct.grossWeightGrams)}</dd>
                </div>
                <div>
                  <dt className="text-[#7A7062]">Net Metal</dt>
                  <dd className="mt-0.5 font-mono font-semibold">
                    {activeProduct.metalType === 'ARTIFICIAL' ? '—' : formatGrams(activeProduct.netWeightGrams)}
                  </dd>
                </div>
              </dl>

              {activeBreakdown && (
                <div className="mt-4 border border-[#DFD8CA] bg-white p-4 text-xs">
                  <div className="flex justify-between py-1">
                    <span>Metal / Base Value</span>
                    <span className="font-mono">{formatINR(activeBreakdown.metalValue)}</span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span>Making Charges</span>
                    <span className="font-mono">{formatINR(activeBreakdown.makingCharges)}</span>
                  </div>
                  {activeBreakdown.stoneCharges > 0 && (
                    <div className="flex justify-between py-1">
                      <span>Stone Charges</span>
                      <span className="font-mono">{formatINR(activeBreakdown.stoneCharges)}</span>
                    </div>
                  )}
                  <div className="flex justify-between py-1">
                    <span>GST ({activeBreakdown.gstRatePercent}%)</span>
                    <span className="font-mono">{formatINR(activeBreakdown.gstAmount)}</span>
                  </div>
                  <div className="mt-2 flex justify-between border-t border-[#DFD8CA] pt-2 text-sm font-semibold">
                    <span>Live Total</span>
                    <span className="font-mono text-[#8E6A26]">{formatINR(activeBreakdown.finalPrice)}</span>
                  </div>
                </div>
              )}

              <div className="mt-5 flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={() => onAddToCart(activeProduct, activeProduct.sizes[0])}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 bg-[#0C0B09] text-xs font-semibold text-[#F8F5EE] hover:bg-[#C5A059] hover:text-[#0C0B09]"
                >
                  <ShoppingBag className="h-4 w-4" />
                  Add This Piece to Bag
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('ar')}
                  className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 border border-[#171410] text-xs font-semibold hover:bg-[#EFEAE0]"
                >
                  <Camera className="h-4 w-4" />
                  Try On With Live Camera
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onAskAgent(`Tell me about ${activeProduct.name} and suggest matching in-stock items.`, activeProduct);
                  }}
                  className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 border border-[#C5A059] text-xs font-semibold text-[#8E6A26] hover:bg-[#EFEAE0]"
                >
                  <MessageSquare className="h-4 w-4" />
                  Ask Personal Agent About This Piece
                </button>
              </div>
            </div>
          </div>
        ) : (
          /* LIVE REAL-PRODUCT CAMERA AR TRY-ON */
          <div className="flex min-h-0 flex-1 flex-col">
            <div
              ref={stageRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className="relative min-h-[300px] flex-1 select-none overflow-hidden bg-[#16130F] touch-none cursor-move"
            >
              {/* Visible mirrored live video feed behind real product canvas overlay */}
              <video
                ref={videoRef}
                playsInline
                muted
                autoPlay
                className={`absolute inset-0 h-full w-full object-cover ${
                  facingMode === 'user' ? 'scale-x-[-1]' : ''
                } ${backdropMode === 'camera' ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
              />

              {/* Uploaded photo backdrop */}
              {photoDataUrl && backdropMode === 'photo' && (
                <img
                  ref={photoImgRef}
                  src={photoDataUrl}
                  alt="Uploaded try-on photo"
                  onLoad={() => void handlePhotoLoaded()}
                  className="absolute inset-0 h-full w-full object-cover"
                />
              )}

              {/* Idle prompt + subtle mannequin silhouette guide */}
              {backdropMode === 'idle' && (
                <>
                  <div className="pointer-events-none absolute inset-x-0 top-4 px-4 text-center">
                    <p className="font-mono text-[10px] tracking-[0.16em] text-[#C5A059] uppercase">
                      Mannequin Preview · Exact Zone Layout
                    </p>
                    <p className="mt-0.5 text-xs text-[#C7BCAE]">
                      Start Live Cam or upload a photo to lock {activeProduct.sku} onto your real face or hand.
                    </p>
                  </div>
                  <svg
                    viewBox="0 0 400 320"
                    className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.16]"
                    aria-hidden="true"
                  >
                    <ellipse cx="200" cy="112" rx="46" ry="60" fill="none" stroke="#C5A059" strokeWidth="1" strokeDasharray="3 4" />
                    <path d="M168 164 C162 200 132 212 96 238 M232 164 C238 200 268 212 304 238" fill="none" stroke="#C5A059" strokeWidth="1" strokeDasharray="3 4" />
                  </svg>
                </>
              )}

              {/* Live real-product cutout canvas overlay */}
              <canvas
                ref={overlayCanvasRef}
                className="pointer-events-none absolute inset-0 h-full w-full"
              />

              {/* Top-left compact status + Prev / Next one-by-one product switcher */}
              <div
                data-no-drag="true"
                onPointerDown={(e) => e.stopPropagation()}
                className="absolute left-3 top-3 z-20 flex max-w-[85%] items-center gap-1.5"
              >
                <button
                  type="button"
                  onClick={() => stepProduct(-1)}
                  className="flex h-7 w-7 shrink-0 items-center justify-center border border-[#3A3124] bg-[#0C0B09]/92 text-[#DFC487] hover:border-[#C5A059]"
                  title="Previous product"
                  aria-label="Previous product"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <div className="pointer-events-none truncate border border-[#3A3124] bg-[#0C0B09]/92 px-2.5 py-1 text-[11px] text-[#E6DEC8]">
                  <span className="font-mono text-[#C5A059]">
                    {Math.max(1, inStockProducts.findIndex((p) => p.id === activeProduct.id) + 1)}/{inStockProducts.length}
                  </span>
                  <span className="mx-1.5 text-[#5C5449]">·</span>
                  <span className="font-semibold text-[#F8F5EE]">{activeProduct.sku}</span>
                  {backdropMode !== 'idle' && (
                    <>
                      <span className="mx-1.5 text-[#5C5449]">·</span>
                      <span>{statusText[trackingStatus]}</span>
                    </>
                  )}
                  {cutoutLoading && <span className="ml-2 text-[#BFB5A3]">Loading photo…</span>}
                  {!cutoutLoading && cutoutInfo && !cutoutInfo.bgRemoved && (
                    <span className="ml-2 text-[#DFC487]">(Studio frame)</span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => stepProduct(1)}
                  className="flex h-7 w-7 shrink-0 items-center justify-center border border-[#3A3124] bg-[#0C0B09]/92 text-[#DFC487] hover:border-[#C5A059]"
                  title="Next product"
                  aria-label="Next product"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* AI & Instant Size/Shape/Look/Colour Perfect Matches Drawer inside Try-On */}
              {agentPanelOpen && (
                <div
                  data-no-drag="true"
                  onPointerDown={(e) => e.stopPropagation()}
                  className="absolute right-3 top-14 z-30 max-h-[76%] w-[min(365px,calc(100%-24px))] cursor-auto overflow-y-auto border border-[#C5A059]/75 bg-[#0C0B09]/96 p-3.5 text-xs text-[#F2ECE1]"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-[#2E271E] pb-2">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[#C5A059]">
                      <Sparkles className="h-3.5 w-3.5" />
                      Perfect Matches · Size, Shape, Look &amp; Colour
                    </span>
                    <button
                      type="button"
                      onClick={() => setAgentPanelOpen(false)}
                      className="text-[#9E9382] hover:text-[#F8F5EE]"
                      aria-label="Close matches panel"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {/* Active Piece Profile Strip */}
                  {activeProfile && (
                    <div className="mt-2 border border-[#2E271E] bg-[#16130F] px-2.5 py-1.5 text-[10px] text-[#D7CEBE]">
                      <span className="font-semibold text-[#F8F5EE]">For {activeProduct.name}</span>
                      <p className="mt-0.5 text-[#DFC487]">
                        {activeProfile.colourLabel} · {activeProfile.shapeLabel} · {activeProfile.sizeLabel} · {activeProfile.lookLabel}
                      </p>
                    </div>
                  )}

                  {/* Category-by-Category Best Agent Recommendations */}
                  <div className="mt-2 border border-[#C5A059]/40 bg-[#14110C] p-2">
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <span className="text-[9.5px] font-semibold tracking-wider text-[#C5A059] uppercase">
                        Agent Picks By Category
                      </span>
                      <button
                        type="button"
                        onClick={handleNextCategory}
                        className="inline-flex items-center gap-0.5 border border-[#C5A059]/60 bg-[#241D14] px-1.5 py-0.5 text-[9px] font-semibold text-[#DFC487] hover:bg-[#C5A059] hover:text-[#0C0B09]"
                      >
                        Next Category <ChevronRight className="h-2.5 w-2.5" />
                      </button>
                    </div>
                    <div className="flex flex-col gap-1">
                      {categoryJourney
                        .filter((c) => c.id !== 'free')
                        .map((cat) => {
                          const bm = cat.bestMatch;
                          const isCurrentCat = cat.id === activePlacement;
                          const isWorn = cat.hasWorn;
                          return (
                            <div
                              key={cat.id}
                              className={`flex items-center justify-between gap-1.5 border px-1.5 py-1 text-[9.5px] ${
                                isCurrentCat
                                  ? 'border-[#C5A059]/70 bg-[#201A12]'
                                  : isWorn
                                  ? 'border-[#8FBC98]/45 bg-[#121912]'
                                  : 'border-[#2B241B] bg-[#0F0D0A]'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => handleSelectCategory(cat.id, true)}
                                className="min-w-0 flex-1 text-left"
                              >
                                <span className="font-semibold text-[#F8F5EE]">
                                  {cat.step}. {cat.label}
                                  {cat.hasTried && <span className="ml-1 text-[#8FBC98]">✓</span>}
                                </span>
                                <p className="truncate text-[9px] text-[#BFB5A3]">
                                  {isWorn && cat.wornName
                                    ? `Wearing: ${cat.wornName}`
                                    : bm
                                    ? `Best: ${bm.product.name}`
                                    : 'Tap to try'}
                                </p>
                              </button>
                              {bm && !isWorn ? (
                                <button
                                  type="button"
                                  onClick={() => handleCardSelect(bm.product)}
                                  className={`shrink-0 border px-1.5 py-0.5 font-mono text-[9px] font-semibold ${
                                    bm.isSuitable
                                      ? 'border-[#8FBC98]/60 text-[#8FBC98] hover:bg-[#8FBC98] hover:text-[#0C0B09]'
                                      : 'border-[#C96B5B]/60 text-[#E5988B] hover:bg-[#C96B5B] hover:text-[#0C0B09]'
                                  }`}
                                  title={`Wear ${bm.product.name} (${bm.score}%)`}
                                >
                                  {bm.score}% +
                                </button>
                              ) : isWorn ? (
                                <span className="shrink-0 text-[9px] font-semibold text-[#8FBC98]">Worn</span>
                              ) : null}
                            </div>
                          );
                        })}
                    </div>
                  </div>

                  {/* Active Summary + Honest Percentage Filter Tabs */}
                  {(() => {
                    const effectiveTab: 'tried' | 'suitable' | 'not-suitable' | 'untried' =
                      matchViewTab === 'tried' && suitabilityBreakdown.triedAll.length === 0
                        ? 'suitable'
                        : matchViewTab;

                    const activeList: JewelleryMatchResult[] =
                      effectiveTab === 'tried'
                        ? suitabilityBreakdown.triedAll
                        : effectiveTab === 'suitable'
                        ? suitabilityBreakdown.allSuitable
                        : effectiveTab === 'not-suitable'
                        ? suitabilityBreakdown.allNotSuitable
                        : suitabilityBreakdown.untriedAll;

                    const verdictTone = (score: number) =>
                      score >= 80
                        ? { text: 'text-[#8FBC98]', bar: 'bg-[#8FBC98]', border: 'border-[#8FBC98]/60', bg: 'bg-[#8FBC98]/15' }
                        : score >= 62
                        ? { text: 'text-[#DFC487]', bar: 'bg-[#C5A059]', border: 'border-[#C5A059]/60', bg: 'bg-[#C5A059]/15' }
                        : score >= 50
                        ? { text: 'text-[#E3B574]', bar: 'bg-[#D99B52]', border: 'border-[#D99B52]/55', bg: 'bg-[#D99B52]/12' }
                        : { text: 'text-[#E5988B]', bar: 'bg-[#C96B5B]', border: 'border-[#C96B5B]/55', bg: 'bg-[#C96B5B]/12' };

                    const renderMatchCard = (m: JewelleryMatchResult, rankIdx?: number) => {
                      const isLayered = layeredIds.includes(m.product.id);
                      const canLayer = !m.isSameZone || getProductPlacement(m.product) === 'neck';
                      const arImg = getProductARConfig(m.product)?.arImageUrl;
                      const tone = verdictTone(m.score);
                      const isBestTried =
                        suitabilityBreakdown.bestTried?.product.id === m.product.id && m.isSuitable;
                      return (
                        <div
                          key={m.product.id}
                          className={`border p-1.5 ${
                            isBestTried
                              ? 'border-[#8FBC98]/75 bg-[#121811]'
                              : m.isSuitable
                              ? 'border-[#3A3124] bg-[#14110C] hover:border-[#C5A059]/60'
                              : 'border-[#4A2D28]/70 bg-[#18100F]'
                          }`}
                        >
                          <div className="flex items-start gap-2">
                            <img
                              src={arImg || m.product.imageUrl}
                              alt={m.product.name}
                              referrerPolicy="no-referrer"
                              className={`h-10 w-10 shrink-0 ${
                                arImg
                                  ? 'bg-white object-contain p-0.5'
                                  : `object-cover ${m.product.imagePosition ?? 'object-center'}`
                              }`}
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-1.5">
                                <p className="truncate text-[11px] font-semibold text-[#F8F5EE]">
                                  {rankIdx !== undefined ? `#${rankIdx + 1} ` : ''}
                                  {m.product.name}
                                </p>
                                <span className={`shrink-0 font-mono text-[11px] font-bold ${tone.text}`}>
                                  {m.score}%
                                </span>
                              </div>
                              {/* Visual percentage bar */}
                              <div className="mt-1 h-1 w-full bg-[#241E17]">
                                <div
                                  className={`h-full transition-all ${tone.bar}`}
                                  style={{ width: `${m.score}%` }}
                                />
                              </div>
                              <div className="mt-1 flex items-center justify-between gap-1">
                                <span className={`border px-1 py-0 text-[9px] font-semibold ${tone.border} ${tone.bg} ${tone.text}`}>
                                  {isBestTried ? 'Best Tried' : m.verdict}
                                </span>
                                <span className="truncate font-mono text-[9px] text-[#DFC487]">
                                  {formatINR(calculateProductPrice(m.product, rates).finalPrice)} · {m.isUntried ? 'Untried' : 'Tried'}
                                </span>
                              </div>
                              <div className="mt-1 flex flex-wrap gap-1">
                                {m.matchedDimensions.map((dim) => (
                                  <span
                                    key={`ok-${dim}`}
                                    className="border border-[#C5A059]/45 bg-[#1D1810] px-1 py-0 text-[8.5px] text-[#DFC487]"
                                  >
                                    {dim}
                                  </span>
                                ))}
                                {m.mismatchedDimensions.map((dim) => (
                                  <span
                                    key={`no-${dim}`}
                                    className="border border-[#C96B5B]/45 bg-[#241412] px-1 py-0 text-[8.5px] text-[#E5988B]"
                                  >
                                    ≠ {dim}
                                  </span>
                                ))}
                              </div>
                            </div>
                          </div>
                          <p className={`mt-1 text-[10px] leading-snug ${m.isSuitable ? 'text-[#CFC5B4]' : 'text-[#E5B3AA]'}`}>
                            {m.reason}
                          </p>
                          <div className="mt-1.5 flex gap-1.5">
                            {canLayer && (
                              <button
                                type="button"
                                onClick={() => toggleLayerProduct(m.product)}
                                className={`flex-1 border py-1 text-[10px] font-semibold ${
                                  isLayered
                                    ? 'border-[#8FBC98] bg-[#8FBC98] text-[#0C0B09]'
                                    : 'border-[#C5A059]/70 text-[#DFC487] hover:bg-[#241D14]'
                                }`}
                              >
                                {isLayered ? 'Wearing' : '+ Layer'}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => selectProductInTryOn(m.product.id, true)}
                              className="flex-1 bg-[#C5A059] py-1 text-[10px] font-semibold text-[#0C0B09] hover:bg-[#D8B672]"
                            >
                              Try On
                            </button>
                            <button
                              type="button"
                              onClick={() => onAddToCart(m.product, m.product.sizes[0])}
                              className="border border-[#3A3124] px-2 py-1 text-[10px] text-[#E8DFCE] hover:border-[#C5A059]"
                            >
                              + Bag
                            </button>
                          </div>
                        </div>
                      );
                    };

                    return (
                      <div className="mt-2.5 border-b border-[#241E17] pb-2.5">
                        {/* Best Tried Verdict Banner */}
                        {suitabilityBreakdown.bestTried ? (
                          <div className="mb-2 flex items-center justify-between border border-[#8FBC98]/45 bg-[#121811] px-2 py-1.5 text-[10px]">
                            <span className="truncate text-[#D7CEBE]">
                              Best Tried: <strong className="text-[#F8F5EE]">{suitabilityBreakdown.bestTried.product.name}</strong>
                            </span>
                            <span className={`ml-2 shrink-0 font-mono font-bold ${verdictTone(suitabilityBreakdown.bestTried.score).text}`}>
                              {suitabilityBreakdown.bestTried.score}% · {suitabilityBreakdown.bestTried.isSuitable ? 'Suitable' : 'Not Suitable'}
                            </span>
                          </div>
                        ) : (
                          <p className="mb-2 text-[10px] text-[#9E9382]">
                            Try 2+ items to compare every tried product by percentage Suitable vs Not Suitable.
                          </p>
                        )}

                        {/* 4 Clear Tabs */}
                        <div className="mb-2 grid grid-cols-4 gap-1">
                          {(
                            [
                              { id: 'tried', label: `Tried (${suitabilityBreakdown.triedAll.length})` },
                              { id: 'suitable', label: `Suitable (${suitabilityBreakdown.allSuitable.length})` },
                              { id: 'not-suitable', label: `Not Suit. (${suitabilityBreakdown.allNotSuitable.length})` },
                              { id: 'untried', label: `Untried (${suitabilityBreakdown.untriedAll.length})` },
                            ] as const
                          ).map((tab) => {
                            const active = effectiveTab === tab.id;
                            return (
                              <button
                                key={tab.id}
                                type="button"
                                onClick={() => setMatchViewTab(tab.id)}
                                className={`border px-1 py-1 text-[9.5px] font-semibold transition-colors ${
                                  active
                                    ? tab.id === 'not-suitable'
                                      ? 'border-[#C96B5B] bg-[#C96B5B]/25 text-[#F2B5AA]'
                                      : 'border-[#C5A059] bg-[#C5A059] text-[#0C0B09]'
                                    : 'border-[#3A3124] bg-[#16130F] text-[#BFB5A3] hover:border-[#C5A059]/60'
                                }`}
                              >
                                {tab.label}
                              </button>
                            );
                          })}
                        </div>

                        {/* Section split inside Tried Ranking tab: Suitable first, then Not Suitable */}
                        {effectiveTab === 'tried' ? (
                          <div className="flex flex-col gap-2">
                            {suitabilityBreakdown.triedSuitable.length > 0 && (
                              <div>
                                <p className="mb-1 text-[9.5px] font-semibold tracking-wider text-[#8FBC98] uppercase">
                                  Suitable From Tried ({suitabilityBreakdown.triedSuitable.length})
                                </p>
                                <div className="flex flex-col gap-1.5">
                                  {suitabilityBreakdown.triedSuitable.map((m, idx) => renderMatchCard(m, idx))}
                                </div>
                              </div>
                            )}
                            {suitabilityBreakdown.triedNotSuitable.length > 0 && (
                              <div>
                                <p className="mb-1 text-[9.5px] font-semibold tracking-wider text-[#E5988B] uppercase">
                                  Not Suitable From Tried ({suitabilityBreakdown.triedNotSuitable.length})
                                </p>
                                <div className="flex flex-col gap-1.5">
                                  {suitabilityBreakdown.triedNotSuitable.map((m) => renderMatchCard(m))}
                                </div>
                              </div>
                            )}
                          </div>
                        ) : activeList.length === 0 ? (
                          <p className="py-2 text-center text-[10px] text-[#9E9382]">
                            No products in this group right now.
                          </p>
                        ) : (
                          <div className="flex flex-col gap-1.5">
                            {activeList.map((m, idx) => renderMatchCard(m, effectiveTab === 'suitable' || effectiveTab === 'untried' ? idx : undefined))}
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {/* Required Product Need Selector (Free Gemini Deep Analysis) */}
                  <div className="mt-2.5 space-y-2 border-b border-[#241E17] pb-2.5">
                    <div className="flex items-center justify-between text-[10px] text-[#BFB5A3]">
                      <span>Tried: <strong className="text-[#DFC487]">{triedCount}</strong> · Untried: <strong className="text-[#8FBC98]">{untriedCount}</strong></span>
                      <span>Wearing: <strong className="text-[#F8F5EE]">{wornProducts.length}</strong></span>
                    </div>
                    <p className="text-[10px] font-semibold tracking-wider text-[#C5A059] uppercase">
                      Ask AI Stylist By Your Need
                    </p>
                    <div className="flex flex-wrap gap-1">
                      {NEED_PRESETS.map((preset) => {
                        const selected = requiredNeed === preset;
                        return (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setRequiredNeed(selected ? '' : preset)}
                            className={`border px-2 py-0.5 text-[10px] transition-colors ${
                              selected
                                ? 'border-[#C5A059] bg-[#C5A059] font-semibold text-[#0C0B09]'
                                : 'border-[#3A3124] bg-[#16130F] text-[#D7CEBE] hover:border-[#C5A059]/70'
                            }`}
                          >
                            {preset}
                          </button>
                        );
                      })}
                    </div>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={requiredNeed}
                        onChange={(e) => setRequiredNeed(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') void handleRunAIAnalysis();
                        }}
                        placeholder="e.g. gold earrings for red saree under ₹60k"
                        className="min-w-0 flex-1 border border-[#3A3124] bg-[#16130F] px-2.5 py-1.5 text-[11px] text-[#F8F5EE] placeholder:text-[#7A7062] focus:border-[#C5A059] focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={aiLoading}
                        onClick={() => void handleRunAIAnalysis()}
                        className="shrink-0 bg-[#C5A059] px-3 py-1.5 text-[10px] font-semibold text-[#0C0B09] hover:bg-[#D8B672] disabled:opacity-60"
                      >
                        {aiLoading ? '…' : 'Recommend'}
                      </button>
                    </div>
                  </div>

                  {aiLoading && (
                    <p className="mt-3 flex items-center gap-2 text-[#DFC487]">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Comparing your {triedCount} tried &amp; {untriedCount} untried items for your need…
                    </p>
                  )}

                  {aiError && <p className="mt-2 text-[#F2A696]">{aiError}</p>}

                  {aiFeedback && !aiLoading && (
                    <div className="mt-2.5 space-y-2.5">
                      {aiFeedback.fitNote && (
                        <div>
                          <p className="text-[10px] font-semibold tracking-wider text-[#C5A059] uppercase">Fit Check</p>
                          <p className="mt-0.5 leading-relaxed text-[#E6DEC8]">{aiFeedback.fitNote}</p>
                        </div>
                      )}
                      {aiFeedback.harmonyNote && (
                        <div>
                          <p className="text-[10px] font-semibold tracking-wider text-[#C5A059] uppercase">Match Summary</p>
                          <p className="mt-0.5 leading-relaxed text-[#E6DEC8]">{aiFeedback.harmonyNote}</p>
                        </div>
                      )}

                      {/* Recommended FROM TRIED */}
                      {aiFeedback.recommendedFromTried.length > 0 && (
                        <div className="border-t border-[#2E271E] pt-2">
                          <p className="mb-1.5 text-[10px] font-semibold tracking-wider text-[#DFC487] uppercase">
                            Best From Your Tried ({aiFeedback.recommendedFromTried.length})
                          </p>
                          <div className="flex flex-col gap-1.5">
                            {aiFeedback.recommendedFromTried.map((rec) => {
                              const match = inStockProducts.find((p) => p.id === rec.id);
                              if (!match) return null;
                              const isCurrent = match.id === activeProduct.id;
                              const isLayered = layeredIds.includes(match.id);
                              const canLayer = !isCurrent && (getProductPlacement(match) === 'neck' || getProductPlacement(match) !== activePlacement);
                              return (
                                <div key={rec.id} className="border border-[#C5A059]/45 bg-[#1B160F] p-1.5">
                                  <div className="flex items-center gap-2">
                                    <img
                                      src={getProductARConfig(match)?.arImageUrl || match.imageUrl}
                                      alt={match.name}
                                      referrerPolicy="no-referrer"
                                      className={`h-9 w-9 shrink-0 ${
                                        getProductARConfig(match)
                                          ? 'bg-white object-contain p-0.5'
                                          : `object-cover ${match.imagePosition ?? 'object-center'}`
                                      }`}
                                    />
                                    <div className="min-w-0 flex-1">
                                      <p className="truncate text-[11px] font-semibold text-[#F8F5EE]">
                                        {match.name}
                                      </p>
                                      <p className="font-mono text-[10px] text-[#DFC487]">
                                        {formatINR(calculateProductPrice(match, rates).finalPrice)}
                                      </p>
                                    </div>
                                  </div>
                                  {rec.reason && (
                                    <p className="mt-1 text-[10px] leading-snug text-[#CFC5B4]">{rec.reason}</p>
                                  )}
                                  <div className="mt-1.5 flex gap-1.5">
                                    {canLayer && (
                                      <button
                                        type="button"
                                        onClick={() => toggleLayerProduct(match)}
                                        className={`flex-1 border py-1 text-[10px] font-semibold ${
                                          isLayered
                                            ? 'border-[#C5A059] bg-[#C5A059] text-[#0C0B09]'
                                            : 'border-[#C5A059]/70 text-[#DFC487] hover:bg-[#241D14]'
                                        }`}
                                      >
                                        {isLayered ? 'Wearing' : '+ Layer'}
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => selectProductInTryOn(match.id, true, false)}
                                      className="flex-1 border border-[#3A3124] py-1 text-[10px] text-[#E8DFCE] hover:border-[#C5A059]"
                                    >
                                      {isCurrent ? 'Focused' : 'Wear Now'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => onAddToCart(match, match.sizes[0])}
                                      className="border border-[#3A3124] px-2 py-1 text-[10px] text-[#DFC487] hover:border-[#C5A059]"
                                      title="Add to Bag"
                                    >
                                      + Bag
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Recommended FROM UNTRIED */}
                      {aiFeedback.recommendedFromUntried.length > 0 && (
                        <div className="border-t border-[#2E271E] pt-2">
                          <p className="mb-1.5 text-[10px] font-semibold tracking-wider text-[#8FBC98] uppercase">
                            Try Next — Untried Matches ({aiFeedback.recommendedFromUntried.length})
                          </p>
                          <div className="flex flex-col gap-1.5">
                            {aiFeedback.recommendedFromUntried.map((rec) => {
                              const match = inStockProducts.find((p) => p.id === rec.id);
                              if (!match) return null;
                              const isLayered = layeredIds.includes(match.id);
                              const canLayer = getProductPlacement(match) === 'neck' || getProductPlacement(match) !== activePlacement;
                              return (
                                <div key={rec.id} className="border border-[#2F5D3A]/60 bg-[#121712] p-1.5">
                                  <div className="flex items-center gap-2">
                                    <img
                                      src={getProductARConfig(match)?.arImageUrl || match.imageUrl}
                                      alt={match.name}
                                      referrerPolicy="no-referrer"
                                      className={`h-9 w-9 shrink-0 ${
                                        getProductARConfig(match)
                                          ? 'bg-white object-contain p-0.5'
                                          : `object-cover ${match.imagePosition ?? 'object-center'}`
                                      }`}
                                    />
                                    <div className="min-w-0 flex-1">
                                      <p className="truncate text-[11px] font-semibold text-[#F8F5EE]">
                                        {match.name}
                                      </p>
                                      <p className="font-mono text-[10px] text-[#8FBC98]">
                                        {formatINR(calculateProductPrice(match, rates).finalPrice)} · {match.stockQuantity} left
                                      </p>
                                    </div>
                                  </div>
                                  {rec.reason && (
                                    <p className="mt-1 text-[10px] leading-snug text-[#CFC5B4]">{rec.reason}</p>
                                  )}
                                  <div className="mt-1.5 flex gap-1.5">
                                    {canLayer && (
                                      <button
                                        type="button"
                                        onClick={() => toggleLayerProduct(match)}
                                        className={`flex-1 border py-1 text-[10px] font-semibold ${
                                          isLayered
                                            ? 'border-[#8FBC98] bg-[#8FBC98] text-[#0C0B09]'
                                            : 'border-[#8FBC98]/70 text-[#B4DEC0] hover:bg-[#1B241B]'
                                        }`}
                                      >
                                        {isLayered ? 'Wearing' : '+ Layer'}
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => selectProductInTryOn(match.id, true, false)}
                                      className="flex-1 bg-[#C5A059] py-1 text-[10px] font-semibold text-[#0C0B09] hover:bg-[#D8B672]"
                                    >
                                      Try On
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {aiFeedback.stylingTips.length > 0 && (
                        <ul className="list-disc space-y-1 border-t border-[#2E271E] pl-4 pt-2 text-[#CFC5B4]">
                          {aiFeedback.stylingTips.map((tip, i) => (
                            <li key={i}>{tip}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      const triedNames = inStockProducts
                        .filter((p) => triedSet.has(p.id))
                        .map((p) => p.name)
                        .join(', ');
                      const wornNames = wornProducts.map((p) => p.name).join(' + ');
                      const needPart = requiredNeed.trim()
                        ? ` My required need is: ${requiredNeed.trim()}.`
                        : '';
                      onClose();
                      onAskAgent(
                        `In Virtual Try-On I am wearing: ${wornNames || activeProduct.name}. I have tried: ${triedNames || activeProduct.name} (${triedCount} tried, ${untriedCount} untried remaining).${needPart} Please recommend the best option from what I tried and suggest untried in-stock items that match my need.`,
                        activeProduct
                      );
                    }}
                    className="mt-3 inline-flex min-h-[32px] w-full items-center justify-center gap-1.5 border border-[#C5A059] bg-[#1C1710] text-[11px] font-semibold text-[#DFC487] hover:bg-[#C5A059] hover:text-[#0C0B09]"
                  >
                    <MessageSquare className="h-3.5 w-3.5" />
                    Chat With Meera (Tried &amp; Untried)
                  </button>
                </div>
              )}

              {/* Idle Action Buttons */}
              {backdropMode === 'idle' && (
                <div
                  data-no-drag="true"
                  onPointerDown={(e) => e.stopPropagation()}
                  className="absolute inset-x-0 bottom-5 z-20 flex flex-wrap items-center justify-center gap-3 px-4"
                >
                  <button
                    type="button"
                    disabled={cameraStarting}
                    onClick={() => void startCamera(facingMode)}
                    className="inline-flex min-h-[42px] items-center gap-2 bg-[#C5A059] px-5 text-xs font-semibold text-[#0C0B09] hover:bg-[#D8B672] disabled:opacity-60"
                  >
                    <Camera className="h-4 w-4" />
                    {cameraStarting ? 'Starting Camera…' : 'Start Live Camera'}
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex min-h-[42px] items-center gap-2 border border-[#C5A059] bg-[#0C0B09]/95 px-4 text-xs font-semibold text-[#F8F5EE] hover:bg-[#241D14]"
                  >
                    <Upload className="h-4 w-4 text-[#C5A059]" />
                    Upload Photo
                  </button>
                </div>
              )}

              {cameraError && (
                <div className="absolute inset-x-4 top-14 mx-auto max-w-lg border border-[#8C3B2B] bg-[#1C1210] px-4 py-3 text-xs text-[#F5D7CE]">
                  {cameraError}
                </div>
              )}

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleUploadPhoto}
                className="hidden"
              />
            </div>

            {/* Bottom Control Dock */}
            <div className="border-t border-[#2E271E] bg-[#0C0B09]">
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2">
                <div className="flex flex-wrap items-center gap-2">
                  {backdropMode === 'camera' ? (
                    <>
                      <button
                        type="button"
                        onClick={() => void startCamera(facingMode === 'user' ? 'environment' : 'user')}
                        className="inline-flex min-h-[30px] items-center gap-1 border border-[#3A3124] px-2.5 text-[11px] font-medium text-[#E8DFCE] hover:border-[#C5A059]"
                      >
                        <RefreshCw className="h-3 w-3" /> Flip Cam
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          stopCamera();
                          setBackdropMode('idle');
                          setTrackingStatus('idle');
                        }}
                        className="inline-flex min-h-[30px] items-center gap-1 border border-[#3A3124] px-2.5 text-[11px] font-medium text-[#E8DFCE] hover:border-[#C5A059]"
                      >
                        Stop
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      disabled={cameraStarting}
                      onClick={() => void startCamera(facingMode)}
                      className="inline-flex min-h-[30px] items-center gap-1 border border-[#C5A059] px-2.5 text-[11px] font-semibold text-[#C5A059] hover:bg-[#241D14]"
                    >
                      <Camera className="h-3 w-3" /> Live Cam
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex min-h-[30px] items-center gap-1 border border-[#3A3124] px-2.5 text-[11px] text-[#E8DFCE] hover:border-[#C5A059]"
                  >
                    <Upload className="h-3 w-3" /> Photo
                  </button>
                  <button
                    type="button"
                    disabled={aiLoading}
                    onClick={() => {
                      if (!agentPanelOpen) {
                        setAgentPanelOpen(true);
                      } else {
                        void handleRunAIAnalysis();
                      }
                    }}
                    className={`inline-flex min-h-[30px] items-center gap-1 px-3 text-[11px] font-semibold disabled:opacity-60 ${
                      agentPanelOpen
                        ? 'bg-[#D8B672] text-[#0C0B09]'
                        : 'bg-[#C5A059] text-[#0C0B09] hover:bg-[#D8B672]'
                    }`}
                  >
                    <Sparkles className="h-3 w-3" />
                    {aiLoading ? 'Matching…' : `Agent Picks (${triedCount}/${inStockProducts.length})`}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = !multiTryMode;
                      setMultiTryMode(next);
                      if (!next) {
                        setLayeredIds([]);
                        layeredCutoutsRef.current.clear();
                      }
                    }}
                    className={`inline-flex min-h-[30px] items-center gap-1 border px-2.5 text-[11px] font-semibold transition-colors ${
                      multiTryMode
                        ? 'border-[#8FBC98] bg-[#1A261B] text-[#B4DEC0]'
                        : 'border-[#3A3124] text-[#9E9382] hover:border-[#C5A059]'
                    }`}
                    title="Wear multiple selected products at the same time"
                  >
                    <Layers className="h-3 w-3" />
                    Multi-Try {multiTryMode ? 'ON' : 'OFF'}
                  </button>
                  {activePlacement !== 'free' && (
                    <>
                      <button
                        type="button"
                        onClick={() => setAutoTrack((v) => !v)}
                        className={`inline-flex min-h-[30px] items-center gap-1 border px-2.5 text-[11px] ${
                          autoTrack ? 'border-[#C5A059] text-[#DFC487]' : 'border-[#3A3124] text-[#9E9382]'
                        }`}
                      >
                        Auto-Track {autoTrack ? 'ON' : 'OFF'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowGuides((v) => !v)}
                        className={`inline-flex min-h-[30px] items-center gap-1 border px-2.5 text-[11px] ${
                          showGuides ? 'border-[#C5A059] text-[#DFC487]' : 'border-[#3A3124] text-[#9E9382]'
                        }`}
                        title="Show anatomical tracking anchor dots"
                      >
                        <Crosshair className="h-3 w-3" />
                        Guides {showGuides ? 'ON' : 'OFF'}
                      </button>
                    </>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onAddToCart(activeProduct, activeProduct.sizes[0])}
                    className="inline-flex min-h-[30px] items-center gap-1 border border-[#C5A059]/70 px-2.5 text-[11px] font-semibold text-[#DFC487] hover:bg-[#C5A059] hover:text-[#0C0B09]"
                  >
                    <ShoppingBag className="h-3 w-3" />
                    <span className="hidden sm:inline">Add to Bag</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveSnapshot}
                    className="inline-flex min-h-[30px] items-center gap-1 border border-[#3A3124] px-2 text-[11px] text-[#E8DFCE] hover:border-[#C5A059]"
                    title="Save PNG"
                  >
                    <Download className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleShareSnapshot()}
                    className="inline-flex min-h-[30px] items-center gap-1 border border-[#3A3124] px-2 text-[11px] text-[#E8DFCE] hover:border-[#C5A059]"
                    title="Share"
                  >
                    <Share2 className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setControlsOpen((v) => !v)}
                    className="inline-flex min-h-[30px] items-center gap-1 border border-[#3A3124] px-2 text-[11px] text-[#BFB5A3] hover:border-[#C5A059]"
                  >
                    <SlidersHorizontal className="h-3 w-3" />
                    {controlsOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </div>

              {shareNote && (
                <p className="border-t border-[#241E17] px-4 py-1.5 text-[11px] text-[#DFC487]">
                  {shareNote}
                </p>
              )}

              {controlsOpen && (
                <div className="space-y-2.5 border-t border-[#241E17] px-4 py-2.5">
                  <div className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-6">
                    <label className="text-[10px] text-[#BFB5A3]">
                      Size ({adjust.scaleMul.toFixed(2)}×)
                      <input
                        type="range"
                        min={0.45}
                        max={2.0}
                        step={0.02}
                        value={adjust.scaleMul}
                        onChange={(e) => updateAdjust((p) => ({ ...p, scaleMul: Number(e.target.value) }))}
                        className="mt-1 block w-full accent-[#C5A059]"
                      />
                    </label>
                    <label className="text-[10px] text-[#BFB5A3]">
                      Left/Right ({Math.round(adjust.offsetX * 100)}%)
                      <input
                        type="range"
                        min={-0.38}
                        max={0.38}
                        step={0.01}
                        value={adjust.offsetX}
                        onChange={(e) => updateAdjust((p) => ({ ...p, offsetX: Number(e.target.value) }))}
                        className="mt-1 block w-full accent-[#C5A059]"
                      />
                    </label>
                    <label className="text-[10px] text-[#BFB5A3]">
                      Up/Down ({Math.round(adjust.offsetY * 100)}%)
                      <input
                        type="range"
                        min={-0.38}
                        max={0.38}
                        step={0.01}
                        value={adjust.offsetY}
                        onChange={(e) => updateAdjust((p) => ({ ...p, offsetY: Number(e.target.value) }))}
                        className="mt-1 block w-full accent-[#C5A059]"
                      />
                    </label>
                    <label className="text-[10px] text-[#BFB5A3]">
                      Tilt ({adjust.rotDeg}°)
                      <input
                        type="range"
                        min={-45}
                        max={45}
                        step={1}
                        value={adjust.rotDeg}
                        onChange={(e) => updateAdjust((p) => ({ ...p, rotDeg: Number(e.target.value) }))}
                        className="mt-1 block w-full accent-[#C5A059]"
                      />
                    </label>
                    <label className="text-[10px] text-[#BFB5A3]">
                      Blend ({Math.round(adjust.opacity * 100)}%)
                      <input
                        type="range"
                        min={0.55}
                        max={1}
                        step={0.02}
                        value={adjust.opacity}
                        onChange={(e) => setAdjust((p) => ({ ...p, opacity: Number(e.target.value) }))}
                        className="mt-1 block w-full accent-[#C5A059]"
                      />
                    </label>
                    <div className="flex items-end gap-2">
                      <button
                        type="button"
                        onClick={() => setAdjust((p) => ({ ...p, shadow: !p.shadow }))}
                        className={`h-7 flex-1 border text-[10px] font-medium ${
                          adjust.shadow ? 'border-[#C5A059] text-[#DFC487]' : 'border-[#3A3124] text-[#9E9382]'
                        }`}
                      >
                        Shadow {adjust.shadow ? 'ON' : 'OFF'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (activeProduct) clearProductCalibration(activeProduct.id);
                          setHasSavedCal(false);
                          setAdjust(DEFAULT_ADJUST);
                        }}
                        title={hasSavedCal ? 'Reset saved calibration' : 'Reset position'}
                        className={`flex h-7 w-7 items-center justify-center border hover:border-[#C5A059] ${
                          hasSavedCal ? 'border-[#C5A059] text-[#DFC487]' : 'border-[#3A3124] text-[#BFB5A3]'
                        }`}
                      >
                        <RotateCcw className="h-3 w-3" />
                      </button>
                    </div>
                  </div>

                  {/* Millimeter Fine-Nudge Arrows + Saved Per-Product Fit Notice */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
                    <div className="flex flex-wrap items-center gap-1">
                      <span className="mr-1 text-[#9E9382]">Fine Nudge (1%):</span>
                      <button
                        type="button"
                        onClick={() => updateAdjust((p) => ({ ...p, offsetX: Math.max(-0.38, +(p.offsetX - 0.01).toFixed(3)) }))}
                        className="border border-[#3A3124] bg-[#16130F] px-2 py-0.5 text-[#E8DFCE] hover:border-[#C5A059]"
                        title="Move Left 1%"
                      >
                        ←
                      </button>
                      <button
                        type="button"
                        onClick={() => updateAdjust((p) => ({ ...p, offsetY: Math.max(-0.38, +(p.offsetY - 0.01).toFixed(3)) }))}
                        className="border border-[#3A3124] bg-[#16130F] px-2 py-0.5 text-[#E8DFCE] hover:border-[#C5A059]"
                        title="Move Up 1%"
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        onClick={() => updateAdjust((p) => ({ ...p, offsetY: Math.min(0.38, +(p.offsetY + 0.01).toFixed(3)) }))}
                        className="border border-[#3A3124] bg-[#16130F] px-2 py-0.5 text-[#E8DFCE] hover:border-[#C5A059]"
                        title="Move Down 1%"
                      >
                        ↓
                      </button>
                      <button
                        type="button"
                        onClick={() => updateAdjust((p) => ({ ...p, offsetX: Math.min(0.38, +(p.offsetX + 0.01).toFixed(3)) }))}
                        className="border border-[#3A3124] bg-[#16130F] px-2 py-0.5 text-[#E8DFCE] hover:border-[#C5A059]"
                        title="Move Right 1%"
                      >
                        →
                      </button>
                    </div>
                    {hasSavedCal ? (
                      <p className="text-[#C5A059]">
                        Exact fit saved for {activeProduct.sku} (stays locked when wearing multiple items).
                      </p>
                    ) : (
                      <p className="text-[#8E8475]">
                        Tip: Drag or nudge {activeProduct.sku} — saved automatically per product.
                      </p>
                    )}
                  </div>

                  {/* Wearing Together Strip (always visible when Multi-Try ON or wearing 2+ pieces) */}
                  {(wornProducts.length > 1 || multiTryMode) && (
                    <div className="flex flex-wrap items-center gap-1.5 border border-[#C5A059]/35 bg-[#17130E] px-2.5 py-1.5">
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#C5A059]">
                        <Layers className="h-3 w-3" />
                        Wearing ({wornProducts.length}):
                      </span>
                      {wornProducts.map((wp) => {
                        const isFocus = wp.id === activeProduct.id;
                        const z = getProductPlacement(wp);
                        return (
                          <span
                            key={wp.id}
                            className={`inline-flex items-center gap-1 border px-2 py-0.5 text-[10px] ${
                              isFocus
                                ? 'border-[#C5A059] bg-[#241D14] text-[#F8F5EE]'
                                : 'border-[#3A3124] bg-[#0C0B09] text-[#D7CEBE]'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                if (!isFocus) {
                                  promoteActiveCutoutToLayered();
                                  setLayeredIds([
                                    ...layeredIds.filter((id) => id !== wp.id && id !== activeProduct.id),
                                    activeProduct.id,
                                  ]);
                                  setSelectedId(wp.id);
                                }
                              }}
                              className="max-w-[140px] truncate hover:text-[#DFC487]"
                              title={`Focus sliders & drag on ${wp.name}`}
                            >
                              {wp.name}
                              <span className="ml-1 text-[8.5px] uppercase text-[#8FBC98]">({z === 'free' ? 'table' : z})</span>
                            </button>
                            {!isFocus && (
                              <button
                                type="button"
                                onClick={() => setLayeredIds((prev) => prev.filter((id) => id !== wp.id))}
                                className="text-[#9E9382] hover:text-[#F8F5EE]"
                                aria-label={`Remove ${wp.name}`}
                              >
                                <X className="h-2.5 w-2.5" />
                              </button>
                            )}
                          </span>
                        );
                      })}
                      {wornProducts.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setLayeredIds([])}
                          className="ml-auto text-[10px] text-[#9E9382] underline hover:text-[#DFC487]"
                        >
                          Clear All
                        </button>
                      )}
                      {wornProducts.length === 1 && multiTryMode && (
                        <span className="ml-auto text-[10px] text-[#8FBC98]">
                          Tap any item below to wear together!
                        </span>
                      )}
                    </div>
                  )}

                  {/* Guided Category-by-Category Try-On Stepper */}
                  <div className="flex flex-wrap items-center gap-1.5 border border-[#2E271E] bg-[#14110C] px-2 py-1.5">
                    <span className="mr-0.5 text-[10px] font-semibold text-[#C5A059]">Category:</span>
                    <button
                      type="button"
                      onClick={() => handleSelectCategory('all', false)}
                      className={`border px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                        categoryFilter === 'all'
                          ? 'border-[#C5A059] bg-[#C5A059] text-[#0C0B09]'
                          : 'border-[#2E271E] bg-[#16130F] text-[#BFB5A3] hover:border-[#C5A059]/60'
                      }`}
                    >
                      All ({inStockProducts.length})
                    </button>
                    {categoryJourney.map((cat) => {
                      const isActive = categoryFilter === cat.id;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => handleSelectCategory(cat.id, true)}
                          className={`inline-flex items-center gap-1 border px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                            isActive
                              ? 'border-[#C5A059] bg-[#C5A059] text-[#0C0B09]'
                              : cat.hasWorn
                              ? 'border-[#8FBC98]/70 bg-[#162017] text-[#B4DEC0]'
                              : 'border-[#2E271E] bg-[#16130F] text-[#BFB5A3] hover:border-[#C5A059]/60'
                          }`}
                          title={
                            cat.bestMatch
                              ? `Try ${cat.label} — Best match: ${cat.bestMatch.product.name} (${cat.bestMatch.score}%)`
                              : `Try ${cat.label}`
                          }
                        >
                          <span>
                            {cat.step}. {cat.label}
                          </span>
                          {cat.hasTried && (
                            <Check className={`h-2.5 w-2.5 ${isActive ? 'text-[#0C0B09]' : 'text-[#8FBC98]'}`} />
                          )}
                          <span className="opacity-80">({cat.count})</span>
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onClick={handleNextCategory}
                      className="ml-auto inline-flex items-center gap-0.5 border border-[#C5A059] bg-[#241D14] px-2.5 py-0.5 text-[10px] font-semibold text-[#DFC487] hover:bg-[#C5A059] hover:text-[#0C0B09]"
                    >
                      Next Category <ChevronRight className="h-3 w-3" />
                    </button>
                  </div>

                  {/* Metal + Tried / Untried Filter Tabs inside Virtual Try-On */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(
                        [
                          { id: 'all', label: 'All' },
                          { id: 'gold', label: 'Gold' },
                          { id: 'silver', label: 'Silver' },
                          { id: 'diamond', label: 'Diamond' },
                          { id: 'artificial', label: 'Artificial' },
                        ] as const
                      ).map((tab) => {
                        const count = groupCounts[tab.id];
                        if (tab.id !== 'all' && count === 0) return null;
                        const isActive = groupFilter === tab.id;
                        return (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => setGroupFilter(tab.id)}
                            className={`border px-2.5 py-0.5 text-[10px] font-semibold tracking-wide transition-colors ${
                              isActive
                                ? 'border-[#C5A059] bg-[#C5A059] text-[#0C0B09]'
                                : 'border-[#2E271E] bg-[#16130F] text-[#BFB5A3] hover:border-[#C5A059]/60 hover:text-[#F8F5EE]'
                            }`}
                          >
                            {tab.label} ({count})
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {(
                        [
                          { id: 'all', label: 'All Status' },
                          { id: 'tried', label: `Tried (${triedCount})` },
                          { id: 'untried', label: `Untried (${untriedCount})` },
                        ] as const
                      ).map((st) => {
                        const isActive = triedFilter === st.id;
                        return (
                          <button
                            key={st.id}
                            type="button"
                            onClick={() => setTriedFilter(st.id)}
                            className={`border px-2 py-0.5 text-[10px] font-medium transition-colors ${
                              isActive
                                ? 'border-[#8FBC98] bg-[#1F2C20] text-[#B4DEC0]'
                                : 'border-[#2E271E] bg-[#16130F] text-[#9E9382] hover:border-[#8FBC98]/60 hover:text-[#E8DFCE]'
                            }`}
                          >
                            {st.label}
                          </button>
                        );
                      })}
                      {triedCount > 1 && (
                        <button
                          type="button"
                          onClick={() => {
                            const next = activeProduct ? [activeProduct.id] : [];
                            setTriedIds(next);
                            saveTriedIds(next);
                            setTriedFilter('all');
                          }}
                          className="text-[10px] text-[#9E9382] underline hover:text-[#DFC487]"
                          title="Reset tried history"
                        >
                          Reset Tried
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Real In-Stock Product Photo Carousel with Multi-Zone Layering & Tried Badge */}
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {filteredCarouselProducts.length === 0 ? (
                      <p className="py-2 text-[11px] text-[#9E9382]">
                        No items match this filter. Try switching back to All.
                      </p>
                    ) : (
                      filteredCarouselProducts.map((item) => {
                        const active = item.id === activeProduct.id;
                        const isLayered = layeredIds.includes(item.id);
                        const wasTried = triedSet.has(item.id);
                        const price = calculateProductPrice(item, rates).finalPrice;
                        const zone = getProductPlacement(item);
                        const hasStudioAR = Boolean(getProductARConfig(item));
                        const canLayer = !active && (zone === 'neck' || zone !== activePlacement);
                        const zoneLabel: Record<PlacementZone, string> = {
                          neck: 'Neck',
                          ears: 'Ears',
                          nose: 'Nose',
                          ring: 'Ring',
                          wrist: 'Wrist',
                          free: 'Table',
                        };
                        return (
                          <div
                            key={item.id}
                            className={`flex shrink-0 items-center gap-2 border p-1.5 pr-2 transition-colors ${
                              active
                                ? 'border-[#C5A059] bg-[#241D14] text-[#F8F5EE]'
                                : isLayered
                                  ? 'border-[#8FBC98] bg-[#162017] text-[#F8F5EE]'
                                  : 'border-[#2E271E] bg-[#16130F] text-[#BFB5A3] hover:border-[#7A6338]'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => handleCardSelect(item)}
                              className="flex items-center gap-2.5 text-left"
                            >
                              <div className="relative h-11 w-11 shrink-0">
                                <img
                                  src={getProductARConfig(item)?.arImageUrl || item.imageUrl}
                                  alt={item.name}
                                  referrerPolicy="no-referrer"
                                  className={`h-11 w-11 ${
                                    hasStudioAR
                                      ? 'bg-white object-contain p-0.5'
                                      : `object-cover ${item.imagePosition ?? 'object-center'}`
                                  }`}
                                />
                                {wasTried && (
                                  <span
                                    className="absolute right-0 top-0 flex h-3.5 w-3.5 items-center justify-center bg-[#0C0B09]/90 text-[#C5A059]"
                                    title="Tried in this session"
                                  >
                                    <Check className="h-2.5 w-2.5" />
                                  </span>
                                )}
                              </div>
                              <div>
                                <p className="max-w-[134px] truncate text-[11px] font-semibold">
                                  {item.name}
                                </p>
                                <p className="font-mono text-[10px] text-[#DFC487]">
                                  {formatINR(price)}
                                </p>
                                <p className="text-[9px] text-[#8FBC98]">
                                  {zoneLabel[zone]} · {active ? 'Focused' : isLayered ? 'Worn' : wasTried ? 'Tried' : 'Untried'} · {item.stockQuantity} left
                                </p>
                              </div>
                            </button>
                            <div className="flex flex-col gap-1">
                              <button
                                type="button"
                                onClick={() => selectProductInTryOn(item.id, true)}
                                title={`Show suitability matches for ${item.name}`}
                                className="flex h-6 w-6 shrink-0 items-center justify-center border border-[#3A3124] bg-[#0C0B09] text-[#C5A059] hover:border-[#C5A059] hover:bg-[#241D14]"
                              >
                                <Sparkles className="h-3 w-3" />
                              </button>
                              {canLayer && (
                                <button
                                  type="button"
                                  onClick={() => toggleLayerProduct(item)}
                                  title={
                                    isLayered
                                      ? `Remove ${item.name}`
                                      : `Wear ${item.name} together`
                                  }
                                  className={`flex h-6 w-6 shrink-0 items-center justify-center border text-[10px] transition-colors ${
                                    isLayered
                                      ? 'border-[#8FBC98] bg-[#8FBC98] text-[#0C0B09]'
                                      : 'border-[#3A3124] bg-[#0C0B09] text-[#DFC487] hover:border-[#C5A059]'
                                  }`}
                                >
                                  {isLayered ? <Check className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
