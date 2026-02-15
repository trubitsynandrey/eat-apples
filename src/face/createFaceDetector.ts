import * as faceLandmarksDetection from "@tensorflow-models/face-landmarks-detection";
import * as tf from "@tensorflow/tfjs-core";
import "@tensorflow/tfjs-backend-webgl";

let detectorPromise: Promise<faceLandmarksDetection.FaceLandmarksDetector> | null = null;

async function createDetector() {
  if (tf.getBackend() !== "webgl") {
    await tf.setBackend("webgl");
  }
  await tf.ready();

  return faceLandmarksDetection.createDetector(
    faceLandmarksDetection.SupportedModels.MediaPipeFaceMesh,
    {
      runtime: "mediapipe",
      refineLandmarks: true,
      solutionPath: "https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh",
    }
  );
}

export async function getFaceDetector() {
  if (!detectorPromise) {
    detectorPromise = createDetector();
  }
  return detectorPromise;
}
