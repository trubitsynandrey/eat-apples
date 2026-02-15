import { useEffect, useRef, useState } from "react";
import * as faceLandmarksDetection from "@tensorflow-models/face-landmarks-detection";
import { getFaceDetector } from "./createFaceDetector";

type DetectionStatus = "idle" | "loading" | "detecting" | "no-face" | "error";

type UseFaceDetectionResult = {
  landmarks: faceLandmarksDetection.Keypoint[] | null;
  status: DetectionStatus;
};

const MIN_UPDATE_MS = 50;

export default function useFaceDetection(
  video: HTMLVideoElement | null
): UseFaceDetectionResult {
  const [landmarks, setLandmarks] = useState<faceLandmarksDetection.Keypoint[] | null>(
    null
  );
  const [status, setStatus] = useState<DetectionStatus>("idle");
  const frameRef = useRef<number | null>(null);
  const lastUpdateRef = useRef(0);
  const inFlightRef = useRef(false);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!video) return undefined;

    let detector: faceLandmarksDetection.FaceLandmarksDetector | null = null;
    let active = true;

    const run = async () => {
      try {
        setStatus("loading");
        detector = await getFaceDetector();
        if (!active) return;
        setStatus("detecting");

        const loop = async () => {
          if (!active || !detector || !video) return;

          const now = performance.now();
          if (now - lastUpdateRef.current >= MIN_UPDATE_MS && !inFlightRef.current) {
            if (video.readyState < 2) {
              frameRef.current = requestAnimationFrame(loop);
              return;
            }
            inFlightRef.current = true;
            try {
              const faces = await detector.estimateFaces(video, { flipHorizontal: true });
              if (!active) return;

              const nextLandmarks = faces[0]?.keypoints ?? null;
              lastUpdateRef.current = now;
              setLandmarks(nextLandmarks);
              setStatus(nextLandmarks ? "detecting" : "no-face");
            } finally {
              inFlightRef.current = false;
            }
          }

          frameRef.current = requestAnimationFrame(loop);
        };

        frameRef.current = requestAnimationFrame(loop);
      } catch (error) {
        console.error("Face detection failed", error);
        if (isMountedRef.current) {
          setStatus("error");
        }
      }
    };

    void run();

    return () => {
      active = false;
      if (frameRef.current) cancelAnimationFrame(frameRef.current);
    };
  }, [video]);

  return { landmarks, status };
}
