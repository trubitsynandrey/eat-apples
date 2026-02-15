import { useEffect, useRef, useState } from "react";
import type { FaceLandmarks } from "./types";
import { createChinLiftDetector, type ChinLiftState } from "./chinLiftDetector";

type ExerciseCounterResult = {
  count: number;
  state: ChinLiftState;
  chinY: number;
};

export default function useExerciseCounter(landmarks: FaceLandmarks | null): ExerciseCounterResult {
  const detectorRef = useRef<ReturnType<typeof createChinLiftDetector> | null>(null);
  const [count, setCount] = useState(0);
  const [state, setState] = useState<ChinLiftState>("neutral");
  const [chinY, setChinY] = useState(0);

  if (!detectorRef.current) {
    detectorRef.current = createChinLiftDetector();
  }

  useEffect(() => {
    if (!landmarks || !detectorRef.current) return;

    const result = detectorRef.current.update(landmarks);
    setState(result.state);
    setChinY(result.chinY);

    if (result.isRepComplete) {
      setCount((prev) => prev + 1);
    }
  }, [landmarks]);

  return { count, state, chinY };
}
