'use client';

import { useEffect, useRef, useState, type ReactNode, type CSSProperties } from 'react';

type RevealProps = {
  children: ReactNode;
  className?: string;
  delay?: number;
  direction?: 'up' | 'down' | 'left' | 'right' | 'scale';
  once?: boolean;
};

export function Reveal({
  children,
  className = '',
  delay = 0,
  direction = 'up',
  once = true,
}: RevealProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          if (once) observer.disconnect();
        } else if (!once) {
          setVisible(false);
        }
      },
      { threshold: 0.12, rootMargin: '0px 0px -40px 0px' }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [once]);

  const dirClass = {
    up: 'reveal-up',
    down: 'reveal-down',
    left: 'reveal-left',
    right: 'reveal-right',
    scale: 'reveal-scale',
  }[direction];

  return (
    <div
      ref={ref}
      className={`reveal ${dirClass} ${visible ? 'reveal-visible' : ''} ${className}`}
      style={{ '--reveal-delay': `${delay}ms` } as CSSProperties}
    >
      {children}
    </div>
  );
}

export function FloatingStars() {
  const stars = [
    { top: '8%', left: '12%', size: 3, delay: 0, dur: 4 },
    { top: '18%', left: '78%', size: 2, delay: 1.2, dur: 5 },
    { top: '42%', left: '6%', size: 2, delay: 0.6, dur: 3.5 },
    { top: '55%', left: '88%', size: 3, delay: 2, dur: 4.5 },
    { top: '72%', left: '22%', size: 2, delay: 1.8, dur: 3.8 },
    { top: '85%', left: '65%', size: 2, delay: 0.4, dur: 5.2 },
    { top: '30%', left: '45%', size: 1, delay: 2.5, dur: 3 },
    { top: '62%', left: '52%', size: 1, delay: 1, dur: 4.2 },
  ];

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      {stars.map((s, i) => (
        <span
          key={i}
          className="landing-star absolute rounded-full bg-indigo-200/60"
          style={{
            top: s.top,
            left: s.left,
            width: s.size,
            height: s.size,
            animationDelay: `${s.delay}s`,
            animationDuration: `${s.dur}s`,
          }}
        />
      ))}
    </div>
  );
}

export function VoiceWaveBars({ className = '' }: { className?: string }) {
  return (
    <div className={`voice-wave flex items-end gap-1 h-5 ${className}`} aria-hidden>
      {[0, 1, 2, 3, 4].map((i) => (
        <span
          key={i}
          className="voice-wave-bar w-1 rounded-full bg-indigo-400/80"
          style={{ animationDelay: `${i * 0.12}s` }}
        />
      ))}
    </div>
  );
}

type HeroChatDemoProps = {
  isAr: boolean;
};

export function HeroChatDemo({ isAr }: HeroChatDemoProps) {
  const [phase, setPhase] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => setPhase((p) => (p + 1) % 4), 2800);
    return () => clearInterval(interval);
  }, []);

  const userMsg = isAr ? 'عايز برجر دبل وكولا' : 'I want a double burger and cola';
  const botMsg = isAr
    ? 'تمام! برجر دبل ٩٥ جنيه + كولا ٢٠ — أؤكد الطلب؟'
    : 'Got it! Double burger 95 EGP + cola 20 — confirm order?';

  return (
    <div className="w-full space-y-3">
      <div className={`flex ${isAr ? 'justify-end' : 'justify-start'} chat-bubble-enter`}>
        <div
          className={`bg-indigo-500/20 border border-indigo-500/30 rounded-2xl px-4 py-2.5 text-sm text-white/80 max-w-[85%] transition-all duration-500 ${
            isAr ? 'rounded-br-sm' : 'rounded-bl-sm'
          } ${phase >= 1 ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-3'}`}
        >
          {phase >= 1 ? userMsg : <TypingDots />}
        </div>
      </div>
      <div className={`flex ${isAr ? 'justify-start' : 'justify-end'}`}>
        <div
          className={`bg-white/5 border border-white/10 rounded-2xl px-4 py-2.5 text-sm text-white/70 max-w-[85%] transition-all duration-500 ${
            isAr ? 'rounded-bl-sm' : 'rounded-br-sm'
          } ${phase >= 3 ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-3'}`}
        >
          {phase >= 3 ? botMsg : phase >= 2 ? <TypingDots /> : null}
        </div>
      </div>
    </div>
  );
}

function TypingDots() {
  return (
    <span className="inline-flex gap-1 items-center h-5 px-1">
      {[0, 1, 2].map((i) => (
        <span key={i} className="typing-dot w-1.5 h-1.5 rounded-full bg-indigo-300/80" style={{ animationDelay: `${i * 0.15}s` }} />
      ))}
    </span>
  );
}

export function MicPulse({ className = '' }: { className?: string }) {
  return (
    <span className={`relative inline-flex ${className}`}>
      <span className="mic-pulse-ring absolute inset-0 rounded-full bg-indigo-400/30" />
      <span className="mic-pulse-ring mic-pulse-ring-delay absolute inset-0 rounded-full bg-violet-400/20" />
    </span>
  );
}
