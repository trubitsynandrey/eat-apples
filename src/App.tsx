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
  const [eatenCount, setEatenCount] = useState(0);
  const animationRef = useRef<number | null>(null);
  const landmarksRef = useRef<Keypoint[] | null>(null);
  const applesRef = useRef<
    { x: number; y: number; vy: number; r: number; seed: number }[]
  >([]);
  const lastFrameTimeRef = useRef<number | null>(null);
  const mouthOpenRef = useRef(false);
  const mouthPaintUntilRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const lastChewTimeRef = useRef(0);
  const lastYamTimeRef = useRef(0);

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
          playYam(audioCtxRef, lastYamTimeRef);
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
      let eatenThisFrame = 0;
      const eatZone =
        mouthPaintUntilRef.current && now <= mouthPaintUntilRef.current && mouth
          ? { x: mouth.centerX, y: mouth.centerY, r: mouth.width * 0.7 }
          : null;

      applesRef.current.forEach((apple) => {
        apple.vy += APPLE_GRAVITY * delta;
        apple.y += apple.vy * delta;

        if (eatZone) {
          const dist = Math.hypot(apple.x - eatZone.x, apple.y - eatZone.y);
          if (dist <= apple.r + eatZone.r) {
            eatenThisFrame += 1;
            return;
          }
        }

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
      if (eatenThisFrame > 0) {
        setEatenCount((prev) => prev + eatenThisFrame);
        playChew(audioCtxRef, lastChewTimeRef, eatenThisFrame);
      }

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
        <div className="eat-counter">
          <div className="label">Eaten</div>
          <div className="value">{eatenCount}</div>
        </div>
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

function playChew(
  audioCtxRef: React.MutableRefObject<AudioContext | null>,
  lastChewTimeRef: React.MutableRefObject<number>,
  count: number
) {
  const now = performance.now();
  if (now - lastChewTimeRef.current < 120) return;
  lastChewTimeRef.current = now;

  const AudioContextCtor =
    window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioContextCtor) return;

  if (!audioCtxRef.current) {
    audioCtxRef.current = new AudioContextCtor();
  }
  const ctx = audioCtxRef.current;
  if (ctx.state === "suspended") {
    void ctx.resume();
  }

  const t0 = ctx.currentTime;
  const chewCount = Math.min(3, count);

  for (let i = 0; i < chewCount; i += 1) {
    const t = t0 + i * 0.09;

    const osc = ctx.createOscillator();
    osc.type = "square";
    osc.frequency.setValueAtTime(180, t);
    osc.frequency.exponentialRampToValueAtTime(80, t + 0.08);

    const noise = ctx.createBufferSource();
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.08), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let j = 0; j < data.length; j += 1) {
      data[j] = (Math.random() * 2 - 1) * 0.6;
    }
    noise.buffer = buffer;

    const noiseFilter = ctx.createBiquadFilter();
    noiseFilter.type = "lowpass";
    noiseFilter.frequency.setValueAtTime(700, t);
    noiseFilter.frequency.exponentialRampToValueAtTime(300, t + 0.08);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.35, t + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);

    osc.connect(gain);
    noise.connect(noiseFilter);
    noiseFilter.connect(gain);
    gain.connect(ctx.destination);

    osc.start(t);
    osc.stop(t + 0.09);
    noise.start(t);
    noise.stop(t + 0.09);
  }
}

function playYam(
  audioCtxRef: React.MutableRefObject<AudioContext | null>,
  lastYamTimeRef: React.MutableRefObject<number>
) {
  const now = performance.now();
  if (now - lastYamTimeRef.current < 300) return;
  lastYamTimeRef.current = now;

  const AudioContextCtor =
    window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioContextCtor) return;

  if (!audioCtxRef.current) {
    audioCtxRef.current = new AudioContextCtor();
  }
  const ctx = audioCtxRef.current;
  if (ctx.state === "suspended") {
    void ctx.resume();
  }

  const t0 = ctx.currentTime;
  const osc = ctx.createOscillator();
  osc.type = "sawtooth";
  osc.frequency.setValueAtTime(170, t0);
  osc.frequency.exponentialRampToValueAtTime(135, t0 + 0.18);

  const formant1 = ctx.createBiquadFilter();
  formant1.type = "bandpass";
  formant1.frequency.setValueAtTime(700, t0);
  formant1.Q.value = 7;

  const formant2 = ctx.createBiquadFilter();
  formant2.type = "bandpass";
  formant2.frequency.setValueAtTime(1200, t0);
  formant2.Q.value = 8;

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(0.35, t0 + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.22);

  osc.connect(formant1);
  osc.connect(formant2);
  formant1.connect(gain);
  formant2.connect(gain);
  gain.connect(ctx.destination);

  osc.start(t0);
  osc.stop(t0 + 0.25);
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
