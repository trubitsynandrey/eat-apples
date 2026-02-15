import type { FaceLandmarks } from "./types";
import { clamp, movingAverage } from "../utils/math";

export type ChinLiftState = "neutral" | "up";

export type ChinLiftResult = {
  state: ChinLiftState;
  isRepComplete: boolean;
  chinY: number;
};

const CHIN_INDEX = 152;
const NOSE_INDEX = 1;
const HISTORY_SIZE = 6;

const DEFAULTS = {
  threshold: 0.08,
  hysteresis: 0.04,
  neutralSmoothing: 0.08,
};

type DetectorOptions = Partial<typeof DEFAULTS>;

type DetectorState = {
  state: ChinLiftState;
  baseline: number | null;
  history: number[];
};

function getDistance(landmarks: FaceLandmarks) {
  const chin = landmarks[CHIN_INDEX];
  const nose = landmarks[NOSE_INDEX];

  if (!chin || !nose) return null;

  const ys = landmarks.map((point) => point.y);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const faceHeight = Math.max(1, maxY - minY);

  return (chin.y - nose.y) / faceHeight;
}

export function createChinLiftDetector(options: DetectorOptions = {}) {
  const config = { ...DEFAULTS, ...options };
  const state: DetectorState = {
    state: "neutral",
    baseline: null,
    history: [],
  };

  return {
    update(landmarks: FaceLandmarks): ChinLiftResult {
      const distance = getDistance(landmarks);
      if (distance === null) {
        return { state: state.state, isRepComplete: false, chinY: 0 };
      }

      state.history.push(distance);
      if (state.history.length > HISTORY_SIZE) {
        state.history.shift();
      }
      const smoothed = movingAverage(state.history, HISTORY_SIZE);

      if (state.baseline === null) {
        state.baseline = smoothed;
      }

      let isRepComplete = false;
      const delta = state.baseline - smoothed;

      if (state.state === "neutral") {
        const blended = state.baseline + (smoothed - state.baseline) * config.neutralSmoothing;
        state.baseline = clamp(blended, -1, 1);

        if (delta > config.threshold) {
          state.state = "up";
        }
      } else if (state.state === "up") {
        if (delta < config.hysteresis) {
          state.state = "neutral";
          isRepComplete = true;
        }
      }

      return {
        state: state.state,
        isRepComplete,
        chinY: smoothed,
      };
    },
  };
}
