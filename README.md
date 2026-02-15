# Face Yoga – Chin Lift Counter

A minimal, extensible React + TypeScript app that detects and counts a "lift chin up" exercise using the webcam. It uses TensorFlow.js with the MediaPipe FaceMesh runtime and keeps the codebase modular for future exercises.

## Install

```bash
npm install
```

## Run

```bash
npm run dev
```

Open the printed local URL in your browser and allow camera access.

## Architecture

- `src/camera/Camera.tsx`
  - Owns webcam permission + video stream lifecycle.
  - Exposes `video` and `canvas` element refs to the app.
- `src/face/createFaceDetector.ts`
  - Singleton factory for the MediaPipe FaceMesh detector.
  - Ensures the TensorFlow WebGL backend is initialized once.
- `src/face/useFaceDetection.ts`
  - `requestAnimationFrame` detection loop.
  - Produces landmarks and detection status with low re-render pressure.
- `src/exercises/chinLiftDetector.ts`
  - Pure state machine for the chin lift exercise.
  - Computes normalized chin distance and emits repetition events.
- `src/exercises/useExerciseCounter.ts`
  - Hook wrapper around the detector that accumulates repetitions.
- `src/ui/*`
  - Minimal, presentation-only components.
- `src/utils/math.ts`
  - Reusable math helpers.

### Extending with new exercises

Add a new detector in `src/exercises/` (e.g. `smileDetector.ts`) that exposes a similar `update()` state machine. Then create a new hook or swap the detector inside `useExerciseCounter.ts` without changing the camera or face-detection layers.

## Notes

- The video is mirrored via CSS to feel natural for the user.
- The chin lift logic is intentionally isolated to keep the app extensible.
