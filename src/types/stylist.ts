export type FaceShape = 'Oval' | 'Round' | 'Square' | 'Heart' | 'Diamond' | 'Oblong';

export type Undertone = 'Warm' | 'Cool' | 'Neutral';

export type JewelleryColour =
  | 'Yellow Gold'
  | 'Rose Gold'
  | 'White Gold'
  | 'Silver'
  | 'Platinum'
  | 'Diamond'
  | 'Antique Gold';

export type StylistOccasion =
  | 'Wedding'
  | 'Engagement'
  | 'Party'
  | 'Traditional function'
  | 'Daily wear'
  | 'Office wear'
  | 'Festival'
  | 'Casual wear';

export type BudgetBucket =
  | 'under-1000'
  | '1000-3000'
  | '3000-5000'
  | '5000-10000'
  | 'above-10000'
  | 'any';

export type StylePreference =
  | 'Traditional Heritage'
  | 'Minimal Modern'
  | 'Royal Bridal'
  | 'Festive Statement'
  | 'Classic Everyday';

export type StylistActionIntent =
  | 'analyze-face'
  | 'find-perfect'
  | 'earrings'
  | 'necklaces'
  | 'sets'
  | 'matching';

export interface FaceAnalysisResult {
  faceShape: FaceShape;
  confidence: 'high' | 'moderate' | 'estimated';
  proportionsSummary: string;
  lengthToWidthRatio: number;
  jawToCheekRatio: number;
  foreheadToCheekRatio: number;
  undertone: Undertone;
  skinSampleHex: string;
  lightingNote: string;
}

export interface CustomerStyleProfile {
  faceShape: FaceShape;
  undertone: Undertone;
  colourPreferences: JewelleryColour[];
  occasion: StylistOccasion;
  budgetBucket: BudgetBucket;
  stylePreference: StylePreference;
}

export const FACE_SHAPES: FaceShape[] = [
  'Oval',
  'Round',
  'Square',
  'Heart',
  'Diamond',
  'Oblong',
];

export const UNDERTONES: Undertone[] = ['Warm', 'Cool', 'Neutral'];

export const JEWELLERY_COLOURS: JewelleryColour[] = [
  'Yellow Gold',
  'Rose Gold',
  'White Gold',
  'Silver',
  'Platinum',
  'Diamond',
  'Antique Gold',
];

export const STYLIST_OCCASIONS: StylistOccasion[] = [
  'Wedding',
  'Engagement',
  'Party',
  'Traditional function',
  'Daily wear',
  'Office wear',
  'Festival',
  'Casual wear',
];

export const BUDGET_OPTIONS: { id: BudgetBucket; label: string; min: number; max: number | null }[] = [
  { id: 'under-1000', label: 'Under ₹1,000', min: 0, max: 1000 },
  { id: '1000-3000', label: '₹1,000–₹3,000', min: 1000, max: 3000 },
  { id: '3000-5000', label: '₹3,000–₹5,000', min: 3000, max: 5000 },
  { id: '5000-10000', label: '₹5,000–₹10,000', min: 5000, max: 10000 },
  { id: 'above-10000', label: 'Above ₹10,000', min: 10000, max: null },
  { id: 'any', label: 'Flexible Budget', min: 0, max: null },
];

export const STYLE_PREFERENCES: StylePreference[] = [
  'Traditional Heritage',
  'Minimal Modern',
  'Royal Bridal',
  'Festive Statement',
  'Classic Everyday',
];

export const DEFAULT_CUSTOMER_PROFILE: CustomerStyleProfile = {
  faceShape: 'Oval',
  undertone: 'Warm',
  colourPreferences: ['Yellow Gold', 'Antique Gold'],
  occasion: 'Wedding',
  budgetBucket: 'any',
  stylePreference: 'Traditional Heritage',
};
