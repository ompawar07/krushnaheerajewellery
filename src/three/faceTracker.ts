import { FaceLandmarker, FilesetResolver, type NormalizedLandmark } from '@mediapipe/tasks-vision';

export type TrackerMode = 'VIDEO' | 'IMAGE';

export interface FacePoint {
  x: number; // Normalized 0..1 in displayed (mirrored if mirrored=true) viewport space
  y: number; // Normalized 0..1
  z: number; // Relative MediaPipe depth
}

export interface FaceAnchors {
  neckCenter: FacePoint; // Top of collar / throat directly beneath chin along face down axis
  leftEar: FacePoint;    // Displayed left ear lobe
  rightEar: FacePoint;   // Displayed right ear lobe
  noseWing: FacePoint;   // Displayed left nostril edge (nath)
  chin: FacePoint;       // Bottom center of chin (landmark 152)
  faceWidthPx: number;   // Exact pixel distance between tragus points in viewport pixels
  faceHeightPx: number;  // Exact pixel distance forehead-to-chin in viewport pixels
  yaw: number;           // Radians (head turning left/right, negative = turned toward displayed left)
  pitch: number;         // Radians (head tilting up/down)
  roll: number;          // Exact HTML5 2D Canvas clockwise rotation angle (radians)
}

export const MEDIAPIPE_WASM_CDN =
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm';
const FACE_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

const cachedLandmarkers: Partial<Record<TrackerMode, FaceLandmarker>> = {};
const inflightPromises: Partial<Record<TrackerMode, Promise<FaceLandmarker | null>>> = {};

let logFilterInstalled = false;
const TFLITE_INFO_PATTERN =
  /^(?:INFO:|I\d{4}\s).*(?:TensorFlow Lite|XNNPACK|gl_context|GL version|Feedback manager|delegate for CPU)/i;

export function installMediaPipeInfoFilter() {
  if (logFilterInstalled || typeof window === 'undefined') return;
  logFilterInstalled = true;
  const origError = console.error.bind(console);
  console.error = (...args: unknown[]) => {
    const first = args[0];
    if (typeof first === 'string' && TFLITE_INFO_PATTERN.test(first)) {
      console.info(...args);
      return;
    }
    origError(...args);
  };
}

export async function getFaceLandmarker(mode: TrackerMode): Promise<FaceLandmarker | null> {
  installMediaPipeInfoFilter();
  if (cachedLandmarkers[mode]) {
    return cachedLandmarkers[mode]!;
  }
  if (inflightPromises[mode]) {
    return inflightPromises[mode]!;
  }

  const task = (async (): Promise<FaceLandmarker | null> => {
    try {
      const vision = await FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_CDN);
      try {
        const lm = await FaceLandmarker.createFromOptions(vision, {
          baseOptions: { modelAssetPath: FACE_MODEL_URL, delegate: 'GPU' },
          runningMode: mode,
          numFaces: 1,
          minFaceDetectionConfidence: 0.45,
          minFacePresenceConfidence: 0.45,
          minTrackingConfidence: 0.45,
          outputFaceBlendshapes: false,
          outputFacialTransformationMatrixes: false,
        });
        cachedLandmarkers[mode] = lm;
        return lm;
      } catch {
        const lm = await FaceLandmarker.createFromOptions(vision, {
          baseOptions: { modelAssetPath: FACE_MODEL_URL, delegate: 'CPU' },
          runningMode: mode,
          numFaces: 1,
          minFaceDetectionConfidence: 0.45,
          minFacePresenceConfidence: 0.45,
          minTrackingConfidence: 0.45,
          outputFaceBlendshapes: false,
          outputFacialTransformationMatrixes: false,
        });
        cachedLandmarkers[mode] = lm;
        return lm;
      }
    } catch {
      return null;
    } finally {
      delete inflightPromises[mode];
    }
  })();

  inflightPromises[mode] = task;
  return task;
}

/**
 * Converts a MediaPipe normalized landmark (0..1) into exact display viewport PIXELS
 * accounting for CSS `object-cover` cropping and horizontal mirroring (selfie camera).
 */
export function mapLandmarkToPixels(
  lm: NormalizedLandmark,
  sourceWidth: number,
  sourceHeight: number,
  viewWidth: number,
  viewHeight: number,
  mirrored: boolean
): { x: number; y: number; z: number } {
  const vw = Math.max(1, viewWidth);
  const vh = Math.max(1, viewHeight);
  if (sourceWidth <= 0 || sourceHeight <= 0) {
    return {
      x: (mirrored ? 1 - lm.x : lm.x) * vw,
      y: lm.y * vh,
      z: lm.z,
    };
  }

  const srcAspect = sourceWidth / sourceHeight;
  const viewAspect = vw / vh;

  let drawW = vw;
  let drawH = vh;
  let offsetX = 0;
  let offsetY = 0;

  if (srcAspect > viewAspect) {
    drawH = vh;
    drawW = vh * srcAspect;
    offsetX = (vw - drawW) / 2;
  } else {
    drawW = vw;
    drawH = vw / srcAspect;
    offsetY = (vh - drawH) / 2;
  }

  const rawX = mirrored ? 1 - lm.x : lm.x;
  return {
    x: rawX * drawW + offsetX,
    y: lm.y * drawH + offsetY,
    z: lm.z,
  };
}

export function extractFaceAnchors(
  landmarks: NormalizedLandmark[],
  sourceWidth: number,
  sourceHeight: number,
  viewWidth: number,
  viewHeight: number,
  mirrored: boolean
): FaceAnchors | null {
  if (!landmarks || landmarks.length < 460) return null;

  const vw = Math.max(1, viewWidth);
  const vh = Math.max(1, viewHeight);
  const px = (idx: number) =>
    mapLandmarkToPixels(landmarks[idx], sourceWidth, sourceHeight, vw, vh, mirrored);

  const forehead = px(10);
  const chin = px(152);
  const noseBridge = px(168);
  const noseTip = px(4);

  // Cheek/tragus edge (234/454), mid-jaw (132/361), lower-cheek near lobe (177/401)
  const tragusA = px(234);
  const tragusB = px(454);
  const jawA = px(132);
  const jawB = px(361);
  const lobeA = px(177);
  const lobeB = px(401);
  const nostrilA = px(129);
  const nostrilB = px(358);

  // Sort purely by displayed screen X (left < right) so mirrored/unmirrored always stay consistent
  const aIsLeft = tragusA.x < tragusB.x;
  const leftTragus = aIsLeft ? tragusA : tragusB;
  const rightTragus = aIsLeft ? tragusB : tragusA;
  const leftJaw = aIsLeft ? jawA : jawB;
  const rightJaw = aIsLeft ? jawB : jawA;
  const leftLobeRef = aIsLeft ? lobeA : lobeB;
  const rightLobeRef = aIsLeft ? lobeB : lobeA;

  // Compute ear-to-ear horizontal unit vector (rx, ry) in true PIXEL space
  const earDx = rightTragus.x - leftTragus.x;
  const earDy = rightTragus.y - leftTragus.y;
  const faceWidthPx = Math.max(24, Math.hypot(earDx, earDy));
  const rx = earDx / faceWidthPx;
  const ry = earDy / faceWidthPx;

  // Compute forehead-to-chin vertical unit vector (ux, uy) in true PIXEL space
  const downDx = chin.x - forehead.x;
  const downDy = chin.y - forehead.y;
  const faceHeightPx = Math.max(30, Math.hypot(downDx, downDy));
  const ux = downDx / faceHeightPx;
  const uy = downDy / faceHeightPx;

  // Exact clockwise rotation angle for HTML5 2D Canvas (Y axis points DOWN — do NOT negate)
  const roll = Math.atan2(earDy, Math.max(0.001, earDx));

  // Head yaw estimate (-1..+1 range scaled to radians)
  const tragusMidX = (leftTragus.x + rightTragus.x) * 0.5;
  const tragusMidY = (leftTragus.y + rightTragus.y) * 0.5;
  const noseOffsetAlongRight = (noseTip.x - tragusMidX) * rx + (noseTip.y - tragusMidY) * ry;
  const yaw = Math.max(-0.95, Math.min(0.95, (noseOffsetAlongRight / (faceWidthPx * 0.5)) * 0.85));

  // Exact symmetrical ear lobe positions derived in true pixel space:
  // Blend tragus (234/454) with lower-ear cheek edge (177/401) — exclude deep jaw corner so
  // earrings NEVER drift inward onto the cheek — then step outward along ±(rx, ry) onto the lobe.
  const outwardBase = faceWidthPx * 0.082;
  const leftOut = outwardBase * Math.max(0.25, 1 + yaw * 0.72);
  const rightOut = outwardBase * Math.max(0.25, 1 - yaw * 0.72);
  const lobeDrop = faceHeightPx * 0.062;

  const leftEarPx = {
    x: leftTragus.x * 0.56 + leftLobeRef.x * 0.44 - rx * leftOut + ux * lobeDrop,
    y: leftTragus.y * 0.56 + leftLobeRef.y * 0.44 - ry * leftOut + uy * lobeDrop,
    z: leftTragus.z,
  };

  const rightEarPx = {
    x: rightTragus.x * 0.56 + rightLobeRef.x * 0.44 + rx * rightOut + ux * lobeDrop,
    y: rightTragus.y * 0.56 + rightLobeRef.y * 0.44 + ry * rightOut + uy * lobeDrop,
    z: rightTragus.z,
  };

  // Suppress unused warning while keeping leftJaw/rightJaw available for future jaw-contour cues
  void leftJaw;
  void rightJaw;

  // Nose wing (nath): clamp cleanly on outer displayed left nostril rim (slightly above lip line)
  const nathRef = nostrilA.x < nostrilB.x ? nostrilA : nostrilB;
  const noseWingPx = {
    x: nathRef.x - rx * (faceWidthPx * 0.014) - ux * (faceHeightPx * 0.008),
    y: nathRef.y - ry * (faceWidthPx * 0.014) - uy * (faceHeightPx * 0.008),
    z: nathRef.z,
  };

  // Default neck center reference right at throat below chin (products fine-tune exact drop via dropRatio)
  const neckCenterPx = {
    x: chin.x + ux * (faceHeightPx * 0.14),
    y: chin.y + uy * (faceHeightPx * 0.14),
    z: chin.z,
  };

  // Head pitch from bridge-to-tip ratio
  const bridgeToChin = Math.max(1, Math.hypot(chin.x - noseBridge.x, chin.y - noseBridge.y));
  const bridgeToTip = Math.hypot(noseTip.x - noseBridge.x, noseTip.y - noseBridge.y);
  const pitch = Math.max(-0.6, Math.min(0.6, (0.48 - bridgeToTip / bridgeToChin) * 1.4));

  const toNorm = (p: { x: number; y: number; z: number }): FacePoint => ({
    x: p.x / vw,
    y: p.y / vh,
    z: p.z,
  });

  return {
    neckCenter: toNorm(neckCenterPx),
    leftEar: toNorm(leftEarPx),
    rightEar: toNorm(rightEarPx),
    noseWing: toNorm(noseWingPx),
    chin: toNorm(chin),
    faceWidthPx,
    faceHeightPx,
    yaw,
    pitch,
    roll,
  };
}
