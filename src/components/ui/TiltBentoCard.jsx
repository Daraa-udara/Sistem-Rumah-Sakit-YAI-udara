import React, { useRef, useState } from 'react';

const SPOTLIGHT_PALETTE = {
  cyan: 'rgba(6, 182, 212, 0.16)',
  emerald: 'rgba(16, 185, 129, 0.16)',
  amber: 'rgba(245, 158, 11, 0.18)',
  orange: 'rgba(249, 115, 22, 0.2)',
  rose: 'rgba(244, 63, 94, 0.22)',
};

const BORDER_HOVER_PALETTE = {
  cyan: 'hover:border-cyan-500/50',
  emerald: 'hover:border-emerald-500/50',
  amber: 'hover:border-amber-500/50',
  orange: 'hover:border-orange-500/60',
  rose: 'hover:border-rose-500/60',
};

export function TiltBentoCard({
  children,
  className = '',
  glowColor = 'cyan',
  maxTilt = 6,
  disableTilt = false,
  onClick,
  ...rest
}) {
  const cardRef = useRef(null);
  const [transformStyle, setTransformStyle] = useState(
    'perspective(1000px) rotateX(0deg) rotateY(0deg) scale3d(1, 1, 1)'
  );
  const [spotlight, setSpotlight] = useState({ x: 0, y: 0, opacity: 0 });

  const handleMouseMove = (e) => {
    if (!cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    setSpotlight({ x, y, opacity: 1 });

    if (!disableTilt) {
      const centerX = rect.width / 2;
      const centerY = rect.height / 2;
      const rotateY = ((x - centerX) / centerX) * maxTilt;
      const rotateX = -((y - centerY) / centerY) * maxTilt;

      setTransformStyle(
        `perspective(1000px) rotateX(${rotateX.toFixed(2)}deg) rotateY(${rotateY.toFixed(
          2
        )}deg) scale3d(1.01, 1.01, 1.01)`
      );
    }
  };

  const handleMouseLeave = () => {
    setSpotlight((prev) => ({ ...prev, opacity: 0 }));
    if (!disableTilt) {
      setTransformStyle(
        'perspective(1000px) rotateX(0deg) rotateY(0deg) scale3d(1, 1, 1)'
      );
    }
  };

  const resolvedGlow = SPOTLIGHT_PALETTE[glowColor] || glowColor || SPOTLIGHT_PALETTE.cyan;
  const hoverBorder = BORDER_HOVER_PALETTE[glowColor] || BORDER_HOVER_PALETTE.cyan;

  return (
    <div
      ref={cardRef}
      onClick={onClick}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={{
        transform: transformStyle,
        transformStyle: 'preserve-3d',
        transition: spotlight.opacity
          ? 'transform 120ms cubic-bezier(0.03, 0.98, 0.52, 0.99), border-color 250ms ease'
          : 'transform 500ms cubic-bezier(0.22, 1, 0.36, 1), border-color 250ms ease',
      }}
      className={`relative overflow-hidden rounded-2xl backdrop-blur-xl bg-slate-900/60 border border-slate-800/80 ${hoverBorder} ${className}`}
      {...rest}
    >
      {/* Dynamic Radial Cursor Spotlight Overlay */}
      <div
        className="pointer-events-none absolute inset-0 transition-opacity duration-300"
        style={{
          opacity: spotlight.opacity,
          background: `radial-gradient(500px circle at ${spotlight.x}px ${spotlight.y}px, ${resolvedGlow}, transparent 40%)`,
        }}
      />

      {/* Corner Clinical Telemetry Accents */}
      <span className="pointer-events-none absolute top-2.5 left-2.5 h-2 w-2 border-t border-l border-slate-600/60" />
      <span className="pointer-events-none absolute top-2.5 right-2.5 h-2 w-2 border-t border-r border-slate-600/60" />
      <span className="pointer-events-none absolute bottom-2.5 left-2.5 h-2 w-2 border-b border-l border-slate-600/60" />
      <span className="pointer-events-none absolute bottom-2.5 right-2.5 h-2 w-2 border-b border-r border-slate-600/60" />

      <div className="relative z-10 h-full">{children}</div>
    </div>
  );
}

export default TiltBentoCard;
