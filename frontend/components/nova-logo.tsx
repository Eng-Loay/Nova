import { cn } from '@/lib/utils';
import { NOVA_BRAND_LOGO } from '@/lib/nova-brand';

type NovaLogoProps = {
  size?: number;
  className?: string;
  showGlow?: boolean;
  /** full = show icon + NEXT CREATIVE text; mark = square crop */
  variant?: 'full' | 'mark';
};

export function NovaLogo({
  size = 40,
  className,
  showGlow = false,
  variant = 'full',
}: NovaLogoProps) {
  const height = size;
  const width = variant === 'full' ? Math.round(size * 2.75) : size;

  return (
    <div
      className={cn('relative shrink-0', className)}
      style={{ width, height }}
    >
      {showGlow ? (
        <div
          className="absolute inset-0 rounded-xl bg-cyan-500/20 blur-lg"
          aria-hidden
        />
      ) : null}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={NOVA_BRAND_LOGO}
        alt="Nova — NEXT CREATIVE"
        width={width}
        height={height}
        className="relative h-full w-full object-contain object-center"
        decoding="async"
      />
    </div>
  );
}
