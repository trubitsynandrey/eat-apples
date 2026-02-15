import { useEffect, useRef } from "react";

type CameraProps = {
  onReady?: (video: HTMLVideoElement | null, canvas: HTMLCanvasElement | null) => void;
};

export default function Camera({ onReady }: CameraProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    onReady?.(videoRef.current, canvasRef.current);
  }, [onReady]);

  useEffect(() => {
    let stream: MediaStream | null = null;
    const video = videoRef.current;

    const setup = async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user" },
          audio: false,
        });
        if (!video) return;
        video.srcObject = stream;
        await video.play();
      } catch (error) {
        console.error("Failed to initialize camera", error);
      }
    };

    void setup();

    return () => {
      if (stream) {
        stream.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

  return (
    <>
      <video ref={videoRef} autoPlay playsInline muted />
      <canvas ref={canvasRef} />
    </>
  );
}
