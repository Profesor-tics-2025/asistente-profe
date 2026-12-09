import React from 'react';

interface VoiceVisualizerProps {
  active: boolean;
  mode: 'listening' | 'speaking' | 'thinking';
  bars?: number;
}

const DELAYS = ['0ms', '120ms', '240ms', '90ms', '300ms', '170ms', '60ms'];
const HEIGHTS = ['h-3', 'h-5', 'h-6', 'h-4', 'h-6', 'h-5', 'h-3'];

export const VoiceVisualizer: React.FC<VoiceVisualizerProps> = ({
  active,
  mode,
  bars = 7,
}) => {
  const colors = [
    'var(--accent)',
    'var(--accent-secondary)',
    'var(--accent-tertiary)',
    'var(--accent)',
    'var(--accent-secondary)',
    'var(--accent-tertiary)',
    'var(--accent)',
  ];

  const label =
    mode === 'listening'
      ? 'Micrófono activo'
      : mode === 'speaking'
        ? 'Leyendo en vivo'
        : 'Generando';

  return (
    <div
      className="inline-flex items-center gap-1.5"
      aria-label={label}
      title={label}
    >
      <div className="flex h-6 items-center gap-[3px]">
        {Array.from({ length: bars }).map((_, idx) => (
          <span
            key={idx}
            className={`w-[3px] rounded-full transition-transform ${
              HEIGHTS[idx % HEIGHTS.length]
            } ${active ? 'voice-bar' : 'scale-y-[0.35] opacity-60'}`}
            style={{
              backgroundColor: colors[idx % colors.length],
              animationDelay: DELAYS[idx % DELAYS.length],
              animationDuration:
                mode === 'speaking' ? '0.68s' : mode === 'listening' ? '0.85s' : '1.15s',
            }}
          />
        ))}
      </div>
    </div>
  );
};
