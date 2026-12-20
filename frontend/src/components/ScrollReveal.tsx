import React from 'react';
import { motion } from 'motion/react';

export const SCROLL_EASE = [0.22, 1, 0.36, 1] as const;

export type RevealVariant = 'fadeUp' | 'zoomIn' | 'popIn' | 'slideLeft' | 'slideRight';

const VARIANT_HIDDEN: Record<RevealVariant, { opacity: number; y?: number; x?: number; scale?: number }> = {
  fadeUp: { opacity: 0, y: 32 },
  zoomIn: { opacity: 0, scale: 0.92 },
  popIn: { opacity: 0, scale: 0.88, y: 16 },
  slideLeft: { opacity: 0, x: -24 },
  slideRight: { opacity: 0, x: 24 },
};

const VARIANT_VISIBLE = { opacity: 1, x: 0, y: 0, scale: 1 };

export const ScrollReveal: React.FC<{
  children: React.ReactNode;
  variant?: RevealVariant;
  delay?: number;
  duration?: number;
  className?: string;
  as?: 'div' | 'section';
}> = ({
  children,
  variant = 'fadeUp',
  delay = 0,
  duration = 0.65,
  className = '',
  as = 'div',
}) => {
  const Component = as === 'section' ? motion.section : motion.div;
  return (
    <Component
      initial={VARIANT_HIDDEN[variant]}
      whileInView={VARIANT_VISIBLE}
      viewport={{ once: true, amount: 0.06 }}
      transition={{ duration, delay, ease: SCROLL_EASE }}
      className={className}
    >
      {children}
    </Component>
  );
};

export const StaggerCard: React.FC<{
  children: React.ReactNode;
  index?: number;
  staggerSec?: number;
  variant?: 'popIn' | 'zoomIn' | 'fadeUp';
  duration?: number;
  className?: string;
  onClick?: (e: React.MouseEvent<HTMLDivElement>) => void;
  role?: string;
  tabIndex?: number;
  onKeyDown?: (e: React.KeyboardEvent<HTMLDivElement>) => void;
}> = ({
  children,
  index = 0,
  staggerSec = 0.11,
  variant = 'popIn',
  duration = 0.62,
  className = '',
  onClick,
  role,
  tabIndex,
  onKeyDown,
}) => (
  <motion.div
    initial={VARIANT_HIDDEN[variant]}
    whileInView={VARIANT_VISIBLE}
    viewport={{ once: true, amount: 0.06 }}
    transition={{
      duration,
      delay: Math.min(index, 7) * staggerSec,
      ease: SCROLL_EASE,
    }}
    onClick={onClick}
    role={role}
    tabIndex={tabIndex}
    onKeyDown={onKeyDown}
    className={className}
  >
    {children}
  </motion.div>
);

export const ZoomImageFrame: React.FC<{
  children: React.ReactNode;
  delay?: number;
  className?: string;
}> = ({ children, delay = 0.08, className = '' }) => (
  <motion.div
    initial={{ opacity: 0, scale: 0.93 }}
    whileInView={{ opacity: 1, scale: 1 }}
    viewport={{ once: true, amount: 0.08 }}
    transition={{ duration: 0.7, delay, ease: SCROLL_EASE }}
    className={className}
  >
    {children}
  </motion.div>
);
