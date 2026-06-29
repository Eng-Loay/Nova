export type AiCallThemeId = 'nova' | 'restaurant' | 'retail' | 'services' | 'tech';

export interface AiCallOrbModeColors {
  glow: string;
  ring: string;
  speed: number;
  pulse: number;
}

export interface AiCallTheme {
  id: AiCallThemeId;
  label: string;
  bg: string;
  moonTint: { r: number; g: number; b: number };
  starWarmRatio: number;
  modes: Record<'idle' | 'active' | 'speaking' | 'listening', AiCallOrbModeColors>;
  cssVars: Record<string, string>;
}

const NOVA_THEME: AiCallTheme = {
  id: 'nova',
  label: 'Nova',
  bg: '#030014',
  moonTint: { r: 0, g: 0, b: 0 },
  starWarmRatio: 0.25,
  modes: {
    idle: { glow: 'rgba(147, 197, 253, 0.55)', ring: 'rgba(147, 197, 253, 0.35)', speed: 1, pulse: 0.012 },
    active: { glow: 'rgba(96, 165, 250, 0.65)', ring: 'rgba(96, 165, 250, 0.45)', speed: 1.35, pulse: 0.018 },
    speaking: { glow: 'rgba(59, 130, 246, 0.85)', ring: 'rgba(59, 130, 246, 0.65)', speed: 2.1, pulse: 0.035 },
    listening: { glow: 'rgba(52, 211, 153, 0.75)', ring: 'rgba(52, 211, 153, 0.55)', speed: 1.55, pulse: 0.022 },
  },
  cssVars: {
    '--ai-bg': '#030014',
    '--ai-vignette': 'rgba(3, 0, 20, 0.4)',
    '--ai-screen-glow': 'rgba(99, 102, 241, 0.24)',
    '--ai-screen-glow-mid': 'rgba(59, 130, 246, 0.1)',
    '--ai-accent': 'rgba(199, 210, 254, 0.55)',
    '--ai-accent-strong': 'rgba(129, 140, 248, 0.8)',
    '--ai-accent-faint': 'rgba(165, 180, 252, 0.4)',
    '--ai-brand-shadow': 'rgba(99, 102, 241, 0.22)',
    '--ai-brand-fallback-from': 'rgba(99, 102, 241, 0.35)',
    '--ai-brand-fallback-to': 'rgba(139, 92, 246, 0.25)',
    '--ai-loader': 'rgba(165, 180, 252, 1)',
  },
};

const RESTAURANT_THEME: AiCallTheme = {
  id: 'restaurant',
  label: 'مطعم',
  bg: '#120804',
  moonTint: { r: 28, g: 12, b: -8 },
  starWarmRatio: 0.72,
  modes: {
    idle: { glow: 'rgba(251, 191, 36, 0.55)', ring: 'rgba(251, 191, 36, 0.35)', speed: 1, pulse: 0.012 },
    active: { glow: 'rgba(249, 115, 22, 0.68)', ring: 'rgba(249, 115, 22, 0.45)', speed: 1.35, pulse: 0.018 },
    speaking: { glow: 'rgba(234, 88, 12, 0.88)', ring: 'rgba(234, 88, 12, 0.65)', speed: 2.1, pulse: 0.035 },
    listening: { glow: 'rgba(52, 211, 153, 0.72)', ring: 'rgba(52, 211, 153, 0.52)', speed: 1.55, pulse: 0.022 },
  },
  cssVars: {
    '--ai-bg': '#120804',
    '--ai-vignette': 'rgba(18, 8, 4, 0.5)',
    '--ai-screen-glow': 'rgba(249, 115, 22, 0.28)',
    '--ai-screen-glow-mid': 'rgba(251, 191, 36, 0.12)',
    '--ai-accent': 'rgba(254, 215, 170, 0.62)',
    '--ai-accent-strong': 'rgba(251, 146, 60, 0.85)',
    '--ai-accent-faint': 'rgba(253, 186, 116, 0.42)',
    '--ai-brand-shadow': 'rgba(249, 115, 22, 0.28)',
    '--ai-brand-fallback-from': 'rgba(234, 88, 12, 0.42)',
    '--ai-brand-fallback-to': 'rgba(251, 191, 36, 0.28)',
    '--ai-loader': 'rgba(253, 186, 116, 1)',
  },
};

const RETAIL_THEME: AiCallTheme = {
  id: 'retail',
  label: 'تجارة',
  bg: '#0a0614',
  moonTint: { r: 8, g: 0, b: 18 },
  starWarmRatio: 0.35,
  modes: {
    idle: { glow: 'rgba(216, 180, 254, 0.55)', ring: 'rgba(216, 180, 254, 0.35)', speed: 1, pulse: 0.012 },
    active: { glow: 'rgba(192, 132, 252, 0.65)', ring: 'rgba(192, 132, 252, 0.45)', speed: 1.35, pulse: 0.018 },
    speaking: { glow: 'rgba(168, 85, 247, 0.85)', ring: 'rgba(168, 85, 247, 0.65)', speed: 2.1, pulse: 0.035 },
    listening: { glow: 'rgba(52, 211, 153, 0.75)', ring: 'rgba(52, 211, 153, 0.55)', speed: 1.55, pulse: 0.022 },
  },
  cssVars: {
    '--ai-bg': '#0a0614',
    '--ai-vignette': 'rgba(10, 6, 20, 0.45)',
    '--ai-screen-glow': 'rgba(168, 85, 247, 0.24)',
    '--ai-screen-glow-mid': 'rgba(192, 132, 252, 0.1)',
    '--ai-accent': 'rgba(233, 213, 255, 0.58)',
    '--ai-accent-strong': 'rgba(192, 132, 252, 0.85)',
    '--ai-accent-faint': 'rgba(216, 180, 254, 0.4)',
    '--ai-brand-shadow': 'rgba(168, 85, 247, 0.22)',
    '--ai-brand-fallback-from': 'rgba(168, 85, 247, 0.38)',
    '--ai-brand-fallback-to': 'rgba(236, 72, 153, 0.24)',
    '--ai-loader': 'rgba(216, 180, 254, 1)',
  },
};

const SERVICES_THEME: AiCallTheme = {
  id: 'services',
  label: 'خدمات',
  bg: '#031210',
  moonTint: { r: -6, g: 8, b: 4 },
  starWarmRatio: 0.4,
  modes: {
    idle: { glow: 'rgba(94, 234, 212, 0.52)', ring: 'rgba(94, 234, 212, 0.34)', speed: 1, pulse: 0.012 },
    active: { glow: 'rgba(45, 212, 191, 0.64)', ring: 'rgba(45, 212, 191, 0.44)', speed: 1.35, pulse: 0.018 },
    speaking: { glow: 'rgba(20, 184, 166, 0.82)', ring: 'rgba(20, 184, 166, 0.62)', speed: 2.1, pulse: 0.035 },
    listening: { glow: 'rgba(52, 211, 153, 0.75)', ring: 'rgba(52, 211, 153, 0.55)', speed: 1.55, pulse: 0.022 },
  },
  cssVars: {
    '--ai-bg': '#031210',
    '--ai-vignette': 'rgba(3, 18, 16, 0.45)',
    '--ai-screen-glow': 'rgba(20, 184, 166, 0.22)',
    '--ai-screen-glow-mid': 'rgba(45, 212, 191, 0.1)',
    '--ai-accent': 'rgba(153, 246, 228, 0.58)',
    '--ai-accent-strong': 'rgba(45, 212, 191, 0.85)',
    '--ai-accent-faint': 'rgba(94, 234, 212, 0.4)',
    '--ai-brand-shadow': 'rgba(20, 184, 166, 0.22)',
    '--ai-brand-fallback-from': 'rgba(20, 184, 166, 0.38)',
    '--ai-brand-fallback-to': 'rgba(45, 212, 191, 0.24)',
    '--ai-loader': 'rgba(94, 234, 212, 1)',
  },
};

const TECH_THEME: AiCallTheme = {
  id: 'tech',
  label: 'تقنية',
  bg: '#020617',
  moonTint: { r: -4, g: 2, b: 14 },
  starWarmRatio: 0.18,
  modes: {
    idle: { glow: 'rgba(56, 189, 248, 0.55)', ring: 'rgba(56, 189, 248, 0.35)', speed: 1, pulse: 0.012 },
    active: { glow: 'rgba(14, 165, 233, 0.65)', ring: 'rgba(14, 165, 233, 0.45)', speed: 1.35, pulse: 0.018 },
    speaking: { glow: 'rgba(2, 132, 199, 0.85)', ring: 'rgba(2, 132, 199, 0.65)', speed: 2.1, pulse: 0.035 },
    listening: { glow: 'rgba(52, 211, 153, 0.75)', ring: 'rgba(52, 211, 153, 0.55)', speed: 1.55, pulse: 0.022 },
  },
  cssVars: {
    '--ai-bg': '#020617',
    '--ai-vignette': 'rgba(2, 6, 23, 0.45)',
    '--ai-screen-glow': 'rgba(14, 165, 233, 0.24)',
    '--ai-screen-glow-mid': 'rgba(56, 189, 248, 0.1)',
    '--ai-accent': 'rgba(186, 230, 253, 0.58)',
    '--ai-accent-strong': 'rgba(56, 189, 248, 0.85)',
    '--ai-accent-faint': 'rgba(125, 211, 252, 0.4)',
    '--ai-brand-shadow': 'rgba(14, 165, 233, 0.22)',
    '--ai-brand-fallback-from': 'rgba(14, 165, 233, 0.38)',
    '--ai-brand-fallback-to': 'rgba(59, 130, 246, 0.24)',
    '--ai-loader': 'rgba(125, 211, 252, 1)',
  },
};

const THEMES: Record<AiCallThemeId, AiCallTheme> = {
  nova: NOVA_THEME,
  restaurant: RESTAURANT_THEME,
  retail: RETAIL_THEME,
  services: SERVICES_THEME,
  tech: TECH_THEME,
};

function normalizeHint(value?: string | null): string {
  return (value || '').toLowerCase().trim();
}

export function resolveAiCallTheme(company?: {
  industry?: string | null;
  businessType?: string | null;
  slug?: string | null;
  name?: string | null;
} | null): AiCallTheme {
  if (!company) return NOVA_THEME;

  const haystack = [
    company.industry,
    company.businessType,
    company.slug,
    company.name,
  ]
    .map(normalizeHint)
    .join(' ');

  if (/برجر|burger|مطع|restaurant|food|كاف|cafe|بيتز|pizza|وجبات|مأكول/.test(haystack)) {
    return RESTAURANT_THEME;
  }

  if (/electronic|إلكترون|tech|تقني|software|saas|mobile|computer/.test(haystack)) {
    return TECH_THEME;
  }

  if (/service|خدم|clinic|عياد|salon|صالون|consult|استشار/.test(haystack)) {
    return SERVICES_THEME;
  }

  if (/shop|store|متجر|retail|commerce|تجار|fashion|ملابس/.test(haystack)) {
    return RETAIL_THEME;
  }

  return NOVA_THEME;
}

export function getAiCallThemeById(id: AiCallThemeId): AiCallTheme {
  return THEMES[id] ?? NOVA_THEME;
}

export const DEMO_NOVA_LOGO = '/demo-burger-logo.png';
