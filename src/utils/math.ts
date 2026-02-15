export function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

export function normalize(value: number, min: number, max: number) {
  if (max === min) return 0;
  return (value - min) / (max - min);
}

export function movingAverage(values: number[], windowSize: number) {
  if (values.length === 0) return 0;
  const slice = values.slice(-windowSize);
  const sum = slice.reduce((acc, val) => acc + val, 0);
  return sum / slice.length;
}
