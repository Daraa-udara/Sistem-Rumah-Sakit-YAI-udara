import {
  FaceLandmarker,
  FilesetResolver,
  PoseLandmarker,
} from "@mediapipe/tasks-vision";

const WASM_CDN_URL =
  "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm";

const FACE_MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";

const POSE_MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task";

export interface VisionModelBundle {
  faceLandmarker: FaceLandmarker;
  poseLandmarker: PoseLandmarker;
  delegate: "GPU" | "CPU";
}

let cachedBundle: VisionModelBundle | null = null;
let loadingPromise: Promise<VisionModelBundle> | null = null;

async function createFaceLandmarkerWithFallback(
  vision: Awaited<ReturnType<typeof FilesetResolver.forVisionTasks>>,
) {
  const commonOptions = {
    runningMode: "VIDEO" as const,
    outputFaceBlendshapes: true,
    outputFacialTransformationMatrixes: false,
    numFaces: 1,
    minFaceDetectionConfidence: 0.45,
    minFacePresenceConfidence: 0.45,
    minTrackingConfidence: 0.45,
  };

  try {
    const model = await FaceLandmarker.createFromOptions(vision, {
      ...commonOptions,
      baseOptions: { modelAssetPath: FACE_MODEL_URL, delegate: "GPU" },
    });
    return { model, delegate: "GPU" as const };
  } catch {
    const model = await FaceLandmarker.createFromOptions(vision, {
      ...commonOptions,
      baseOptions: { modelAssetPath: FACE_MODEL_URL, delegate: "CPU" },
    });
    return { model, delegate: "CPU" as const };
  }
}

async function createPoseLandmarkerWithFallback(
  vision: Awaited<ReturnType<typeof FilesetResolver.forVisionTasks>>,
) {
  const commonOptions = {
    runningMode: "VIDEO" as const,
    numPoses: 1,
    minPoseDetectionConfidence: 0.45,
    minPosePresenceConfidence: 0.45,
    minTrackingConfidence: 0.45,
  };

  try {
    const model = await PoseLandmarker.createFromOptions(vision, {
      ...commonOptions,
      baseOptions: { modelAssetPath: POSE_MODEL_URL, delegate: "GPU" },
    });
    return { model, delegate: "GPU" as const };
  } catch {
    const model = await PoseLandmarker.createFromOptions(vision, {
      ...commonOptions,
      baseOptions: { modelAssetPath: POSE_MODEL_URL, delegate: "CPU" },
    });
    return { model, delegate: "CPU" as const };
  }
}

/**
 * Singleton loader for MediaPipe FaceLandmarker (with Blendshapes) + PoseLandmarker.
 */
export async function initVisionModels(): Promise<VisionModelBundle> {
  if (cachedBundle) return cachedBundle;
  if (loadingPromise) return loadingPromise;

  loadingPromise = (async () => {
    try {
      const vision = await FilesetResolver.forVisionTasks(WASM_CDN_URL);
      const [faceRes, poseRes] = await Promise.all([
        createFaceLandmarkerWithFallback(vision),
        createPoseLandmarkerWithFallback(vision),
      ]);

      cachedBundle = {
        faceLandmarker: faceRes.model,
        poseLandmarker: poseRes.model,
        delegate:
          faceRes.delegate === "GPU" && poseRes.delegate === "GPU" ? "GPU" : "CPU",
      };
      return cachedBundle;
    } catch (error) {
      loadingPromise = null;
      throw error;
    }
  })();

  return loadingPromise;
}

export function getLoadedVisionModels(): VisionModelBundle | null {
  return cachedBundle;
}
