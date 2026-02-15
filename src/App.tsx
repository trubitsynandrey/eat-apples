import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Keypoint } from "@tensorflow-models/face-landmarks-detection";
import Camera from "./camera/Camera";
import useFaceDetection from "./face/useFaceDetection";
import useExerciseCounter from "./exercises/useExerciseCounter";
import Status from "./ui/Status";

const CLEAR_COLOR = "rgba(0, 0, 0, 0)";
const APPLE_SPAWN_PER_SEC = 1 / 3;
const APPLE_GRAVITY = 140;
const APPLE_RADIUS_MIN = 16;
const APPLE_RADIUS_MAX = 28;
const APPLE_COLOR = "rgba(220, 38, 38, 0.95)";
const APPLE_STEM_COLOR = "rgba(22, 101, 52, 0.9)";
const APPLE_HIGHLIGHT = "rgba(254, 226, 226, 0.9)";
const MOUTH_OPEN_THRESHOLD = 0.28;
const MOUTH_OPEN_HOLD_MS = 500;
const MOUTH_PAINT_COLOR = "rgba(16, 185, 129, 0.35)";

export default function App() {
  const [videoEl, setVideoEl] = useState<HTMLVideoElement | null>(null);
  const [canvasEl, setCanvasEl] = useState<HTMLCanvasElement | null>(null);
  const animationRef = useRef<number | null>(null);
  const landmarksRef = useRef<Keypoint[] | null>(null);
  const applesRef = useRef<
    { x: number; y: number; vy: number; r: number; seed: number }[]
  >([]);
  const lastFrameTimeRef = useRef<number | null>(null);
  const mouthOpenRef = useRef(false);
  const mouthPaintUntilRef = useRef<number | null>(null);

  const handleReady = useCallback(
    (video: HTMLVideoElement | null, canvas: HTMLCanvasElement | null) => {
      setVideoEl(video);
      setCanvasEl(canvas);
    },
    []
  );

  const { landmarks, status } = useFaceDetection(videoEl);
  const { state, chinY } = useExerciseCounter(landmarks);

  useEffect(() => {
    landmarksRef.current = landmarks;
  }, [landmarks]);

  const statusLabel = useMemo(() => {
    if (status === "idle") return "Waiting for camera";
    if (status === "loading") return "Loading model";
    if (status === "error") return "Detector error";
    if (status === "no-face") return "No face";
    return "Tracking";
  }, [status]);

  useEffect(() => {
    if (!videoEl || !canvasEl) return undefined;

    const ctx = canvasEl.getContext("2d");
    if (!ctx) return undefined;

    const resize = () => {
      const { videoWidth, videoHeight } = videoEl;
      if (videoWidth && videoHeight) {
        canvasEl.width = videoWidth;
        canvasEl.height = videoHeight;
      }
    };

    const loop = () => {
      resize();
      const now = performance.now();
      const lastTime = lastFrameTimeRef.current ?? now;
      const delta = Math.min(0.05, (now - lastTime) / 1000);
      lastFrameTimeRef.current = now;
      ctx.clearRect(0, 0, canvasEl.width, canvasEl.height);
      ctx.fillStyle = CLEAR_COLOR;
      ctx.fillRect(0, 0, canvasEl.width, canvasEl.height);

      const mouth = landmarksRef.current
        ? getMouthMetrics(landmarksRef.current)
        : null;
      if (mouth) {
        const isOpen = mouth.openRatio > MOUTH_OPEN_THRESHOLD;
        if (isOpen && !mouthOpenRef.current) {
          mouthPaintUntilRef.current = now + MOUTH_OPEN_HOLD_MS;
        }
        mouthOpenRef.current = isOpen;
        if (mouthPaintUntilRef.current && now <= mouthPaintUntilRef.current) {
          ctx.fillStyle = MOUTH_PAINT_COLOR;
          ctx.beginPath();
          ctx.arc(mouth.centerX, mouth.centerY, mouth.width * 0.7, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        mouthOpenRef.current = false;
      }

      const spawnChance = APPLE_SPAWN_PER_SEC * delta;
      if (Math.random() < spawnChance) {
        const r =
          APPLE_RADIUS_MIN +
          Math.random() * (APPLE_RADIUS_MAX - APPLE_RADIUS_MIN);
        applesRef.current.push({
          x: r + Math.random() * (canvasEl.width - r * 2),
          y: -r * 2,
          vy: 40 + Math.random() * 80,
          r,
          seed: Math.random() * Math.PI * 2,
        });
      }

      const remainingApples: { x: number; y: number; vy: number; r: number; seed: number }[] = [];

      applesRef.current.forEach((apple) => {
        apple.vy += APPLE_GRAVITY * delta;
        apple.y += apple.vy * delta;

        ctx.fillStyle = APPLE_COLOR;
        ctx.beginPath();
        ctx.arc(apple.x, apple.y, apple.r, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = APPLE_HIGHLIGHT;
        ctx.beginPath();
        ctx.ellipse(
          apple.x - apple.r * 0.3,
          apple.y - apple.r * 0.3,
          apple.r * 0.25,
          apple.r * 0.18,
          0,
          0,
          Math.PI * 2
        );
        ctx.fill();

        ctx.strokeStyle = APPLE_STEM_COLOR;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(apple.x, apple.y - apple.r * 0.9);
        ctx.lineTo(
          apple.x + Math.cos(apple.seed) * apple.r * 0.3,
          apple.y - apple.r * 1.2
        );
        ctx.stroke();

        remainingApples.push(apple);
      });

      applesRef.current = remainingApples.filter(
        (apple) => apple.y - apple.r < canvasEl.height + 40
      );

      animationRef.current = requestAnimationFrame(loop);
    };

    animationRef.current = requestAnimationFrame(loop);
    return () => {
      if (animationRef.current) cancelAnimationFrame(animationRef.current);
    };
  }, [videoEl, canvasEl]);

  return (
    <div className="app">
      <div className="stage">
        <Camera onReady={handleReady} />
      </div>
      <div className="hud">
        <div className="panel">
          <div className="status">State</div>
          <Status label={state} detail={statusLabel} />
        </div>
        <div className="panel">
          <div className="status">Chin Y (debug)</div>
          <div className="value">{chinY.toFixed(4)}</div>
        </div>
      </div>
    </div>
  );
}

function getMouthMetrics(landmarks: Keypoint[]): {
  centerX: number;
  centerY: number;
  width: number;
  openRatio: number;
} | null {
  const byName = (names: string[]) =>
    landmarks.find((point) =>
      names.some((name) => (point as { name?: string }).name === name)
    ) ?? null;

  const upper =
    byName(["lipsUpperInner", "lipsUpperCenter", "upperLipCenter"]) ??
    landmarks[13] ??
    null;
  const lower =
    byName(["lipsLowerInner", "lipsLowerCenter", "lowerLipCenter"]) ??
    landmarks[14] ??
    null;
  const left =
    byName(["lipsLeft", "mouthLeft", "lipsOuterLeft"]) ??
    landmarks[61] ??
    null;
  const right =
    byName(["lipsRight", "mouthRight", "lipsOuterRight"]) ??
    landmarks[291] ??
    null;

  if (!upper || !lower || !left || !right) return null;

  const width = Math.hypot(right.x - left.x, right.y - left.y);
  if (!Number.isFinite(width) || width <= 0.0001) return null;

  const open = Math.hypot(lower.x - upper.x, lower.y - upper.y);
  const openRatio = open / width;
  return {
    centerX: (left.x + right.x) * 0.5,
    centerY: (upper.y + lower.y) * 0.5,
    width,
    openRatio,
  };
}
