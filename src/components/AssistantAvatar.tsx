import React, { useState } from 'react';

interface AssistantAvatarProps {
  src?: string;
  name: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export const AssistantAvatar: React.FC<AssistantAvatarProps> = ({
  src,
  name,
  size = 'md',
  className = '',
}) => {
  const [failed, setFailed] = useState(false);

  const dims =
    size === 'sm'
      ? 'h-7 w-7 rounded-lg text-xs'
      : size === 'lg'
        ? 'h-14 w-14 rounded-2xl text-lg'
        : 'h-9 w-9 rounded-xl text-sm';

  if (!src || failed) {
    return (
      <div
        className={`flex shrink-0 items-center justify-center font-display font-bold text-white shadow-sm ${dims} ${className}`}
        style={{ background: 'var(--accent-gradient)' }}
        aria-hidden="true"
      >
        {name.slice(0, 1).toUpperCase() || 'N'}
      </div>
    );
  }

  return (
    <div
      className={`relative shrink-0 overflow-hidden shadow-sm ring-1 ring-black/10 dark:ring-white/15 ${dims} ${className}`}
      style={{ background: 'var(--accent-gradient)' }}
    >
      <img
        src={src}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="h-full w-full object-cover"
      />
    </div>
  );
};
