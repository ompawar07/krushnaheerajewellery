import { FilesetResolver, HandLandmarker, type NormalizedLandmark } from '@mediapipe/tasks-vision';
import {
  installMediaPipeInfoFilter,
  mapLandmarkToPixels,
  MEDIAPIPE_WASM_CDN,
  type TrackerMode,
} from './faceTracker';

export interface HandAnchors {
  ringCenter: { x: number; y: number };   // Normalized 0..1 ring finger midpoint (between MCP 13 & PIP 14)
  ringAngle: number;                      // Clockwise HTML5 Canvas radian angle perpendicular to ring finger
  ringWidthPx: number;                    // Estimated ring band span in viewport pixels
  wristCenter: { x: number; y: number };  // Normalized 0..1 wrist point slightly toward forearm
  wristAngle: number;                     // Clockwise HTML5 Canvas radian angle across the wrist
  wristWidthPx: number;                   // Estimated wrist bangle span in viewport pixels
  palmWidthPx: number;                    // Distance between index MCP (5) and pinky MCP (17)
}

const HAND_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

const cachedHandLandmarkers: Partial<Record<TrackerMode, HandLandmarker>> = {};
const inflightHandPromises: Partial<Record<TrackerMode, Promise<HandLandmarker | null>>> = {};

export async function getHandLandmarker(mode: TrackerMode): Promise<HandLandmarker | null> {
  installMediaPipeInfoFilter();
  if (cachedHandLandmarkers[mode]) {
    return cachedHandLandmarkers[mode]!;
  }
  if (inflightHandPromises[mode]) {
    return inflightHandPromises[mode]!;
  }

  const task = (async (): Promise<HandLandmarker | null> => {
    try {
      const vision = await FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_CDN);
      try {
        const lm = await HandLandmarker.createFromOptions(vision, {
          baseOptions: { modelAssetPath: HAND_MODEL_URL, delegate: 'GPU' },
          runningMode: mode,
          numHands: 1,
          minHandDetectionConfidence: 0.45,
          minHandPresenceConfidence: 0.45,
          minTrackingConfidence: 0.45,
        });
        cachedHandLandmarkers[mode] = lm;
        return lm;
      } catch {
        const lm = await HandLandmarker.createFromOptions(vision, {
          baseOptions: { modelAssetPath: HAND_MODEL_URL, delegate: 'CPU' },
          runningMode: mode,
          numHands: 1,
          minHandDetectionConfidence: 0.45,
          minHandPresenceConfidence: 0.45,
          minTrackingConfidence: 0.45,
        });
        cachedHandLandmarkers[mode] = lm;
        return lm;
      }
    } catch {
      return null;
    } finally {
      delete inflightHandPromises[mode];
    }
  })();

  inflightHandPromises[mode] = task;
  return task;
}

/**
 * Extracts exact pixel-space ring finger and wrist anchors from a MediaPipe hand skeleton.
 */
export function extractHandAnchors(
  landmarks: NormalizedLandmark[],
  sourceWidth: number,
  sourceHeight: number,
  viewWidth: number,
  viewHeight: number,
  mirrored: boolean
): HandAnchors | null {
  if (!landmarks || landmarks.length < 21) return null;

  const vw = Math.max(1, viewWidth);
  const vh = Math.max(1, viewHeight);
  const px = (idx: number) =>
    mapLandmarkToPixels(landmarks[idx], sourceWidth, sourceHeight, vw, vh, mirrored);

  const wrist = px(0);
  const indexMcp = px(5);
  const middleMcp = px(9);
  const ringMcp = px(13);
  const ringPip = px(14);
  const pinkyMcp = px(17);

  const palmWidthPx = Math.max(24, Math.hypot(pinkyMcp.x - indexMcp.x, pinkyMcp.y - indexMcp.y));

  // Ring finger base phalanx (between MCP 13 and PIP 14 — slightly closer to knuckle for natural fit)
  const ringX = ringMcp.x + (ringPip.x - ringMcp.x) * 0.48;
  const ringY = ringMcp.y + (ringPip.y - ringMcp.y) * 0.48;
  const fingerDx = ringPip.x - ringMcp.x;
  const fingerDy = ringPip.y - ringMcp.y;
  // Angle of finger bone itself; perpendicular band angle keeps diamond/floral crest facing knuckles
  const fingerAngle = Math.atan2(fingerDy, fingerDx);
  let ringAngle = fingerAngle + Math.PI / 2;
  while (ringAngle > Math.PI) ringAngle -= Math.PI * 2;
  while (ringAngle < -Math.PI) ringAngle += Math.PI * 2;

  // Ring finger width derived from palm width & inter-knuckle span (more accurate to real finger girth)
  const knuckleGap = Math.hypot(middleMcp.x - ringMcp.x, middleMcp.y - ringMcp.y);
  const ringToPinkyGap = Math.hypot(ringMcp.x - pinkyMcp.x, ringMcp.y - pinkyMcp.y);
  const ringWidthPx = Math.max(14, Math.min(palmWidthPx * 0.30, (knuckleGap + ringToPinkyGap) * 0.56));

  // Wrist center sitting directly at the narrowest bracelet crease just below landmark 0
  const handAxisDx = middleMcp.x - wrist.x;
  const handAxisDy = middleMcp.y - wrist.y;
  const handAxisLen = Math.max(1, Math.hypot(handAxisDx, handAxisDy));
  const wristX = wrist.x - (handAxisDx / handAxisLen) * (palmWidthPx * 0.10);
  const wristY = wrist.y - (handAxisDy / handAxisLen) * (palmWidthPx * 0.10);
  const handAngle = Math.atan2(handAxisDy, handAxisDx);
  let wristAngle = handAngle + Math.PI / 2;
  while (wristAngle > Math.PI) wristAngle -= Math.PI * 2;
  while (wristAngle < -Math.PI) wristAngle += Math.PI * 2;

  const wristWidthPx = Math.max(36, palmWidthPx * 0.88);

  return {
    ringCenter: { x: ringX / vw, y: ringY / vh },
    ringAngle,
    ringWidthPx,
    wristCenter: { x: wristX / vw, y: wristY / vh },
    wristAngle,
    wristWidthPx,
    palmWidthPx,
  };
}
