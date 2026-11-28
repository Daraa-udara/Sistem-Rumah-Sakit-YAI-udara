import {
  FaceLandmarker,
  FilesetResolver,
  PoseLandmarker,
} from '@mediapipe/tasks-vision';

const WASM_CDN_URL =
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm';

const FACE_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

const POSE_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';

let cachedBundle = null;
let loadingPromise = null;

async function createFaceLandmarkerWithFallback(vision) {
  const commonOptions = {
    runningMode: 'VIDEO',
    outputFaceBlendshapes: true,
    outputFacialTransformationMatrixes: false,
    numFaces: 1,
    minFaceDetectionConfidence: 0.5,
    minFacePresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
  };

  try {
    const model = await FaceLandmarker.createFromOptions(vision, {
      ...commonOptions,
      baseOptions: {
        modelAssetPath: FACE_MODEL_URL,
        delegate: 'GPU',
      },
    });
    return { model, delegate: 'GPU' };
  } catch {
    const model = await FaceLandmarker.createFromOptions(vision, {
      ...commonOptions,
      baseOptions: {
        modelAssetPath: FACE_MODEL_URL,
        delegate: 'CPU',
      },
    });
    return { model, delegate: 'CPU' };
  }
}

async function createPoseLandmarkerWithFallback(vision) {
  const commonOptions = {
    runningMode: 'VIDEO',
    numPoses: 1,
    minPoseDetectionConfidence: 0.5,
    minPosePresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
  };

  try {
    const model = await PoseLandmarker.createFromOptions(vision, {
      ...commonOptions,
      baseOptions: {
        modelAssetPath: POSE_MODEL_URL,
        delegate: 'GPU',
      },
    });
    return { model, delegate: 'GPU' };
  } catch {
    const model = await PoseLandmarker.createFromOptions(vision, {
      ...commonOptions,
      baseOptions: {
        modelAssetPath: POSE_MODEL_URL,
        delegate: 'CPU',
      },
    });
    return { model, delegate: 'CPU' };
  }
}

/**
 * Singleton loader for MediaPipe FaceLandmarker + PoseLandmarker in VIDEO mode.
 * Concurrent invocations share a single promise and models load only once.
 */
export async function initVisionModels() {
  if (cachedBundle) {
    return cachedBundle;
  }

  if (loadingPromise) {
    return loadingPromise;
  }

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
        delegate: faceRes.delegate === 'GPU' && poseRes.delegate === 'GPU' ? 'GPU' : 'CPU',
      };

      return cachedBundle;
    } catch (error) {
      loadingPromise = null;
      throw error;
    }
  })();

  return loadingPromise;
}

export function getLoadedVisionModels() {
  return cachedBundle;
}

export default {
  initVisionModels,
  getLoadedVisionModels,
};
