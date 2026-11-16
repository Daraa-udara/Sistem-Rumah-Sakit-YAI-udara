import React, { useRef } from 'react';
import gsap from 'gsap';

const VARIANT_STYLES = {
  primary:
    'bg-gradient-to-r from-cyan-500 via-teal-400 to-emerald-500 text-slate-950 font-semibold shadow-[0_0_25px_rgba(6,182,212,0.45)] hover:shadow-[0_0_38px_rgba(16,185,129,0.7)] border border-cyan-300/50',
  secondary:
    'bg-slate-900/80 text-slate-100 border border-slate-700/90 hover:border-cyan-400/60 hover:bg-slate-800/90 shadow-[0_0_20px_rgba(15,23,42,0.6)]',
  cyan:
    'bg-cyan-500/15 text-cyan-300 border border-cyan-500/50 hover:bg-cyan-500/25 hover:border-cyan-400 shadow-[0_0_22px_rgba(6,182,212,0.25)]',
  emerald:
    'bg-emerald-500/15 text-emerald-300 border border-emerald-500/50 hover:bg-emerald-500/25 hover:border-emerald-400 shadow-[0_0_22px_rgba(16,185,129,0.25)]',
  amber:
    'bg-amber-500/15 text-amber-300 border border-amber-500/50 hover:bg-amber-500/25 hover:border-amber-400 shadow-[0_0_22px_rgba(245,158,11,0.25)]',
  rose:
    'bg-rose-500/20 text-rose-200 border border-rose-500/60 hover:bg-rose-500/30 hover:border-rose-400 shadow-[0_0_26px_rgba(244,63,94,0.35)]',
  judge:
    'bg-gradient-to-r from-emerald-500/20 via-cyan-500/20 to-amber-500/20 text-emerald-200 border border-emerald-400/60 hover:border-cyan-300 shadow-[0_0_28px_rgba(16,185,129,0.3)]',
  ghost:
    'bg-slate-900/70 text-slate-200 border border-slate-800 hover:border-slate-600 hover:bg-slate-800/80',
};

export function MagneticButton({
  children,
  onClick,
  variant = 'primary',
  strength = 0.3,
  className = '',
  type = 'button',
  disabled = false,
  ...rest
}) {
  const buttonRef = useRef(null);
  const contentRef = useRef(null);

  const handleMouseMove = (e) => {
    if (disabled || !buttonRef.current) return;
    const rect = buttonRef.current.getBoundingClientRect();
    const relX = e.clientX - (rect.left + rect.width / 2);
    const relY = e.clientY - (rect.top + rect.height / 2);

    gsap.to(buttonRef.current, {
      x: relX * strength,
      y: relY * strength,
      duration: 0.3,
      ease: 'power3.out',
      overwrite: 'auto',
    });

    if (contentRef.current) {
      gsap.to(contentRef.current, {
        x: relX * (strength * 0.45),
        y: relY * (strength * 0.45),
        duration: 0.3,
        ease: 'power3.out',
        overwrite: 'auto',
      });
    }
  };

  const handleMouseLeave = () => {
    if (!buttonRef.current) return;
    gsap.to(buttonRef.current, {
      x: 0,
      y: 0,
      duration: 0.65,
      ease: 'elastic.out(1, 0.35)',
      overwrite: 'auto',
    });

    if (contentRef.current) {
      gsap.to(contentRef.current, {
        x: 0,
        y: 0,
        duration: 0.65,
        ease: 'elastic.out(1, 0.35)',
        overwrite: 'auto',
      });
    }
  };

  const variantClasses = VARIANT_STYLES[variant] || VARIANT_STYLES.primary;

  return (
    <button
      ref={buttonRef}
      type={type}
      disabled={disabled}
      onClick={onClick}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className={`relative inline-flex items-center justify-center rounded-xl px-5 py-2.5 text-sm transition-colors duration-200 cursor-pointer select-none disabled:opacity-50 disabled:pointer-events-none ${variantClasses} ${className}`}
      {...rest}
    >
      <span ref={contentRef} className="inline-flex items-center gap-2">
        {children}
      </span>
    </button>
  );
}

export default MagneticButton;
