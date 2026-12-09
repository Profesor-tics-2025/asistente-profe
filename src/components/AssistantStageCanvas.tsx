import React, { useEffect, useRef } from 'react';

export type AssistantVisualState = 'idle' | 'listening' | 'thinking' | 'speaking';

interface AssistantStageCanvasProps {
  state: AssistantVisualState;
  primaryColor: string;
  secondaryColor: string;
  tertiaryColor: string;
  mode: 'banner' | 'stage';
  className?: string;
}

export const AssistantStageCanvas: React.FC<AssistantStageCanvasProps> = ({
  state,
  primaryColor,
  secondaryColor,
  tertiaryColor,
  mode,
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let rafId = 0;
    let width = 0;
    let height = 0;
    let phase = 0;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = rect.width;
      height = rect.height;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const drawBanner = (t: number) => {
      ctx.clearRect(0, 0, width, height);

      const ampScale =
        state === 'speaking'
          ? 1.0
          : state === 'listening'
            ? 0.88
            : state === 'thinking'
              ? 0.72
              : 0.34;

      const speedScale =
        state === 'speaking'
          ? 1.8
          : state === 'listening'
            ? 1.5
            : state === 'thinking'
              ? 2.2
              : 0.65;

      const waves = [
        { color: primaryColor, alpha: 0.55, freq: 0.015, amp: height * 0.28 * ampScale, offset: 0, lineWidth: 2.2 },
        { color: secondaryColor, alpha: 0.48, freq: 0.021, amp: height * 0.24 * ampScale, offset: 1.7, lineWidth: 2 },
        { color: tertiaryColor, alpha: 0.42, freq: 0.027, amp: height * 0.19 * ampScale, offset: 3.1, lineWidth: 1.8 },
      ];

      for (const w of waves) {
        ctx.beginPath();
        const midY = height / 2;
        for (let x = 0; x <= width; x += 3) {
          const envelope = Math.sin((x / Math.max(width, 1)) * Math.PI);
          const y =
            midY +
            Math.sin(x * w.freq + t * speedScale + w.offset) * w.amp * envelope +
            Math.cos(x * w.freq * 0.55 - t * speedScale * 0.7) * (w.amp * 0.32) * envelope;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = w.color;
        ctx.globalAlpha = w.alpha;
        ctx.lineWidth = w.lineWidth;
        ctx.stroke();

        // Subtle fill wash below wave
        ctx.lineTo(width, height);
        ctx.lineTo(0, height);
        ctx.closePath();
        ctx.globalAlpha = w.alpha * 0.14;
        ctx.fillStyle = w.color;
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    };

    const drawStage = (t: number) => {
      ctx.clearRect(0, 0, width, height);
      const cx = width / 2;
      const cy = height / 2;
      const baseRadius = Math.min(width, height) * 0.26;

      const intensity =
        state === 'speaking'
          ? 1.0
          : state === 'listening'
            ? 0.9
            : state === 'thinking'
              ? 0.78
              : 0.32;

      const speed =
        state === 'speaking'
          ? 2.1
          : state === 'listening'
            ? 1.7
            : state === 'thinking'
              ? 2.6
              : 0.7;

      const rings = [
        { color: primaryColor, radius: baseRadius * 1.12, amp: 14 * intensity, lobes: 5, offset: 0 },
        { color: secondaryColor, radius: baseRadius * 1.28, amp: 18 * intensity, lobes: 7, offset: 2.1 },
        { color: tertiaryColor, radius: baseRadius * 1.44, amp: 12 * intensity, lobes: 4, offset: 4.2 },
      ];

      // Ambient glow center
      const grad = ctx.createRadialGradient(cx, cy, baseRadius * 0.3, cx, cy, baseRadius * 1.85);
      grad.addColorStop(0, `${primaryColor}33`);
      grad.addColorStop(0.55, `${secondaryColor}1a`);
      grad.addColorStop(1, 'transparent');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, baseRadius * 1.85, 0, Math.PI * 2);
      ctx.fill();

      for (const r of rings) {
        ctx.beginPath();
        const steps = 120;
        for (let i = 0; i <= steps; i++) {
          const angle = (i / steps) * Math.PI * 2;
          const wave =
            Math.sin(angle * r.lobes + t * speed + r.offset) * r.amp +
            Math.cos(angle * (r.lobes - 2) - t * speed * 0.8) * (r.amp * 0.45);
          const rad = r.radius + wave;
          const x = cx + Math.cos(angle) * rad;
          const y = cy + Math.sin(angle) * rad;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.strokeStyle = r.color;
        ctx.globalAlpha = 0.55;
        ctx.lineWidth = 2.2;
        ctx.stroke();

        ctx.fillStyle = r.color;
        ctx.globalAlpha = 0.06;
        ctx.fill();
      }

      // Radial audio bars around core
      const barCount = 48;
      for (let i = 0; i < barCount; i++) {
        const angle = (i / barCount) * Math.PI * 2 - Math.PI / 2;
        const n =
          Math.abs(Math.sin(i * 0.65 + t * speed * 1.4)) * 0.65 +
          Math.abs(Math.cos(i * 0.35 - t * speed)) * 0.35;
        const barLen = 6 + n * 28 * intensity;
        const rStart = baseRadius * 0.94;
        const rEnd = rStart + barLen;

        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(angle) * rStart, cy + Math.sin(angle) * rStart);
        ctx.lineTo(cx + Math.cos(angle) * rEnd, cy + Math.sin(angle) * rEnd);
        ctx.strokeStyle =
          i % 3 === 0 ? primaryColor : i % 3 === 1 ? secondaryColor : tertiaryColor;
        ctx.globalAlpha = state === 'idle' ? 0.32 : 0.78;
        ctx.lineWidth = 2.5;
        ctx.lineCap = 'round';
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    };

    const render = () => {
      phase += 0.025;
      if (mode === 'banner') {
        drawBanner(phase);
      } else {
        drawStage(phase);
      }
      if (!prefersReduced) {
        rafId = requestAnimationFrame(render);
      }
    };

    render();

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [state, primaryColor, secondaryColor, tertiaryColor, mode]);

  return <canvas ref={canvasRef} className={className} aria-hidden="true" />;
};
