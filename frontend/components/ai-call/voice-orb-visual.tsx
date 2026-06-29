'use client';

import { useEffect, useRef } from 'react';

type OrbMode = 'idle' | 'active' | 'speaking' | 'listening';

interface VoiceOrbVisualProps {
  mode: OrbMode;
}

function readViewport() {
  if (typeof window === 'undefined') return { width: 0, height: 0 };
  return {
    width: window.visualViewport?.width ?? window.innerWidth,
    height: window.visualViewport?.height ?? window.innerHeight,
  };
}

interface Star {
  angle: number;
  speed: number;
  radius: number;
  tilt: number;
  size: number;
  twinklePhase: number;
  points: number;
  warm: boolean;
}

const MODES: Record<OrbMode, { glow: string; ring: string; speed: number; pulse: number }> = {
  idle: {
    glow: 'rgba(147, 197, 253, 0.55)',
    ring: 'rgba(147, 197, 253, 0.35)',
    speed: 1,
    pulse: 0.012,
  },
  active: {
    glow: 'rgba(96, 165, 250, 0.65)',
    ring: 'rgba(96, 165, 250, 0.45)',
    speed: 1.35,
    pulse: 0.018,
  },
  speaking: {
    glow: 'rgba(59, 130, 246, 0.85)',
    ring: 'rgba(59, 130, 246, 0.65)',
    speed: 2.1,
    pulse: 0.035,
  },
  listening: {
    glow: 'rgba(52, 211, 153, 0.75)',
    ring: 'rgba(52, 211, 153, 0.55)',
    speed: 1.55,
    pulse: 0.022,
  },
};

const MOON_CRATERS = [
  { x: -0.28, y: -0.2, r: 0.17 },
  { x: 0.12, y: 0.3, r: 0.13 },
  { x: 0.32, y: -0.08, r: 0.11 },
  { x: -0.1, y: 0.12, r: 0.09 },
  { x: 0.22, y: 0.18, r: 0.08 },
  { x: -0.35, y: 0.15, r: 0.07 },
  { x: 0.05, y: -0.32, r: 0.1 },
  { x: -0.18, y: -0.35, r: 0.06 },
];

const MOON_MARIA = [
  { x: -0.15, y: 0.05, r: 0.38, shade: 0.22 },
  { x: 0.28, y: -0.12, r: 0.28, shade: 0.18 },
  { x: -0.32, y: -0.28, r: 0.22, shade: 0.15 },
];

interface MoonCrater3D {
  nx: number;
  ny: number;
  nz: number;
  angR: number;
  depth: number;
}

const MOON_CRATERS_3D: MoonCrater3D[] = MOON_CRATERS.map((c) => {
  const lon = c.x * Math.PI * 1.15;
  const lat = c.y * Math.PI * 0.58;
  const cosLat = Math.cos(lat);
  return {
    nx: cosLat * Math.sin(lon),
    ny: Math.sin(lat),
    nz: cosLat * Math.cos(lon),
    angR: c.r * 1.45,
    depth: 0.28 + c.r * 1.05,
  };
});

const MOON_MARIA_3D = MOON_MARIA.map((m) => {
  const lon = m.x * Math.PI * 1.1;
  const lat = m.y * Math.PI * 0.55;
  const cosLat = Math.cos(lat);
  return {
    nx: cosLat * Math.sin(lon),
    ny: Math.sin(lat),
    nz: cosLat * Math.cos(lon),
    angR: m.r * 1.2,
    shade: m.shade,
  };
});

function rotateMoonPoint(
  x: number,
  y: number,
  z: number,
  rotY: number,
  rotX: number
): [number, number, number] {
  const cy = Math.cos(rotY);
  const sy = Math.sin(rotY);
  const x1 = x * cy + z * sy;
  const z1 = -x * sy + z * cy;
  const cx = Math.cos(rotX);
  const sx = Math.sin(rotX);
  const y2 = y * cx - z1 * sx;
  const z2 = y * sx + z1 * cx;
  return [x1, y2, z2];
}

function angularDistance(
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number
): number {
  const dot = Math.max(-1, Math.min(1, ax * bx + ay * by + az * bz));
  return Math.acos(dot);
}

function sampleMoonSurface(
  viewNx: number,
  viewNy: number,
  viewNz: number,
  texNx: number,
  texNy: number,
  texNz: number,
  lightX: number,
  lightY: number,
  lightZ: number
): [number, number, number, number] {
  let shade = viewNx * lightX + viewNy * lightY + viewNz * lightZ;
  shade = 0.14 + shade * 0.86;

  for (const m of MOON_MARIA_3D) {
    const dist = angularDistance(texNx, texNy, texNz, m.nx, m.ny, m.nz);
    if (dist < m.angR) {
      const t = 1 - dist / m.angR;
      const falloff = t * t * (3 - 2 * t);
      shade *= 1 - m.shade * falloff;
    }
  }

  for (const c of MOON_CRATERS_3D) {
    const dist = angularDistance(texNx, texNy, texNz, c.nx, c.ny, c.nz);
    if (dist < c.angR) {
      const t = 1 - dist / c.angR;
      const bowl = t * t;
      shade *= 1 - c.depth * bowl;

      const rimDist = Math.abs(dist - c.angR * 0.92);
      if (rimDist < c.angR * 0.08) {
        shade += 0.07 * (1 - rimDist / (c.angR * 0.08));
      }
    }
  }

  const limb = Math.pow(viewNz, 0.55);
  shade *= 0.55 + limb * 0.45;

  const fresnel = Math.pow(1 - viewNz, 2.2) * 0.22;
  shade = Math.max(0.06, shade - fresnel);

  const earthshine = Math.max(0, -viewNx * 0.28 - viewNy * 0.12 + viewNz * 0.18) * 0.1;
  shade += earthshine;

  const specDot = Math.max(0, viewNx * 0.58 + viewNy * -0.72 + viewNz * 0.38);
  const spec = Math.pow(specDot, 18) * 0.95;

  const r = Math.min(255, (162 + shade * 94 + spec * 255) | 0);
  const g = Math.min(255, (166 + shade * 90 + spec * 255) | 0);
  const b = Math.min(255, (176 + shade * 82 + spec * 255) | 0);

  return [r, g, b, 255];
}

function drawMoon3D(
  ctx: CanvasRenderingContext2D,
  moonCanvas: HTMLCanvasElement,
  cx: number,
  cy: number,
  r: number,
  glow: string,
  shadowBlur: number,
  rotY: number,
  rotX: number
) {
  const pad = Math.ceil(r * 0.35);
  const dim = Math.ceil(r * 2 + pad * 2);
  if (moonCanvas.width !== dim || moonCanvas.height !== dim) {
    moonCanvas.width = dim;
    moonCanvas.height = dim;
  }

  const mctx = moonCanvas.getContext('2d', { willReadFrequently: true });
  if (!mctx) return;

  const imageData = mctx.createImageData(dim, dim);
  const data = imageData.data;
  const center = dim / 2;
  const rSq = r * r;
  const step = r > 120 ? 2 : 1;

  const lightLen = Math.hypot(0.55, -0.68, 0.48);
  const lightX = 0.55 / lightLen;
  const lightY = -0.68 / lightLen;
  const lightZ = 0.48 / lightLen;

  for (let py = 0; py < dim; py += step) {
    for (let px = 0; px < dim; px += step) {
      const dx = px - center;
      const dy = py - center;
      const distSq = dx * dx + dy * dy;
      if (distSq > rSq) continue;

      const nz0 = Math.sqrt(rSq - distSq) / r;
      const nx0 = dx / r;
      const ny0 = dy / r;

      const [texNx, texNy, texNz] = rotateMoonPoint(nx0, ny0, nz0, rotY, rotX);
      const [cr, cg, cb, ca] = sampleMoonSurface(
        nx0,
        ny0,
        nz0,
        texNx,
        texNy,
        texNz,
        lightX,
        lightY,
        lightZ
      );

      for (let oy = 0; oy < step; oy++) {
        for (let ox = 0; ox < step; ox++) {
          const x = px + ox;
          const y = py + oy;
          if (x >= dim || y >= dim) continue;
          const idx = (y * dim + x) * 4;
          data[idx] = cr;
          data[idx + 1] = cg;
          data[idx + 2] = cb;
          data[idx + 3] = ca;
        }
      }
    }
  }

  mctx.putImageData(imageData, 0, 0);

  ctx.save();
  ctx.shadowColor = glow;
  ctx.shadowBlur = shadowBlur * 1.4;
  const outerGlow = ctx.createRadialGradient(cx, cy, r * 0.72, cx, cy, r * 1.55);
  outerGlow.addColorStop(0, glow.replace(/[\d.]+\)$/, '0.28)'));
  outerGlow.addColorStop(0.55, glow.replace(/[\d.]+\)$/, '0.1)'));
  outerGlow.addColorStop(1, 'transparent');
  ctx.beginPath();
  ctx.arc(cx, cy, r * 1.55, 0, Math.PI * 2);
  ctx.fillStyle = outerGlow;
  ctx.fill();

  ctx.drawImage(moonCanvas, cx - center, cy - center, dim, dim);
  ctx.shadowBlur = 0;
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  const terminator = ctx.createLinearGradient(cx - r * 0.95, cy - r * 0.15, cx + r * 0.85, cy + r * 0.1);
  terminator.addColorStop(0, 'rgba(0,0,0,0)');
  terminator.addColorStop(0.58, 'rgba(0,0,0,0)');
  terminator.addColorStop(1, 'rgba(0,0,0,0.38)');
  ctx.fillStyle = terminator;
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);

  const specX = cx - r * 0.28;
  const specY = cy - r * 0.32;
  const spec = ctx.createRadialGradient(specX, specY, 0, specX, specY, r * 0.42);
  spec.addColorStop(0, 'rgba(255,255,255,0.55)');
  spec.addColorStop(0.45, 'rgba(255,255,255,0.08)');
  spec.addColorStop(1, 'transparent');
  ctx.fillStyle = spec;
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  ctx.restore();

  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = Math.max(1, r * 0.018);
  ctx.stroke();
}

function buildStars(count: number, scale: number): Star[] {
  return Array.from({ length: count }, (_, i) => ({
    angle: (i / count) * Math.PI * 2 + Math.random() * 0.7,
    speed: 0.003 + Math.random() * 0.006,
    radius: (108 + (i % 5) * 44 + Math.random() * 30) * scale,
    tilt: 0.36 + (i % 4) * 0.12,
    size: (2.2 + Math.random() * 4.5) * scale,
    twinklePhase: Math.random() * Math.PI * 2,
    points: i % 3 === 0 ? 5 : 4,
    warm: i % 4 === 0,
  }));
}

function drawStar3D(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  outerR: number,
  alpha: number,
  twinkle: number,
  points: number,
  warm: boolean
) {
  const innerR = outerR * 0.36;
  const t = twinkle;

  const halo = ctx.createRadialGradient(x, y, 0, x, y, outerR * 5);
  halo.addColorStop(0, warm ? `rgba(255,240,200,${alpha * t * 0.55})` : `rgba(220,235,255,${alpha * t * 0.5})`);
  halo.addColorStop(0.4, `rgba(180,200,255,${alpha * t * 0.15})`);
  halo.addColorStop(1, 'transparent');
  ctx.beginPath();
  ctx.arc(x, y, outerR * 5, 0, Math.PI * 2);
  ctx.fillStyle = halo;
  ctx.fill();

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.PI / 4);
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const angle = (i * Math.PI) / points - Math.PI / 2;
    const rad = i % 2 === 0 ? outerR * t : innerR * t;
    const px = Math.cos(angle) * rad;
    const py = Math.sin(angle) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();

  const core = ctx.createRadialGradient(-outerR * 0.15, -outerR * 0.15, 0, 0, 0, outerR * 1.2);
  if (warm) {
    core.addColorStop(0, `rgba(255,252,240,${alpha * t})`);
    core.addColorStop(0.45, `rgba(255,230,180,${alpha * t * 0.85})`);
    core.addColorStop(1, `rgba(255,200,120,${alpha * t * 0.4})`);
  } else {
    core.addColorStop(0, `rgba(255,255,255,${alpha * t})`);
    core.addColorStop(0.45, `rgba(230,240,255,${alpha * t * 0.9})`);
    core.addColorStop(1, `rgba(180,200,255,${alpha * t * 0.45})`);
  }
  ctx.fillStyle = core;
  ctx.fill();

  ctx.beginPath();
  ctx.arc(-outerR * 0.12, -outerR * 0.14, outerR * 0.22 * t, 0, Math.PI * 2);
  ctx.fillStyle = `rgba(255,255,255,${alpha * t * 0.9})`;
  ctx.fill();
  ctx.restore();
}

function drawOrbitRing3D(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  tilt: number,
  sceneRot: number,
  opacity: number
) {
  const points: { x: number; y: number; z: number }[] = [];
  for (let a = 0; a <= Math.PI * 2; a += 0.04) {
    const x3 = Math.cos(a) * radius;
    const y3 = Math.sin(a) * radius * tilt;
    const z3 = Math.sin(a) * radius * Math.sqrt(1 - tilt * tilt * 0.85);
    const xr = x3 * Math.cos(sceneRot) + z3 * Math.sin(sceneRot);
    const zr = -x3 * Math.sin(sceneRot) + z3 * Math.cos(sceneRot);
    points.push({ x: cx + xr, y: cy + y3, z: zr });
  }

  for (let i = 1; i < points.length; i++) {
    const p0 = points[i - 1];
    const p1 = points[i];
    const depth = (p0.z + radius) / (2 * radius);
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p1.x, p1.y);
    ctx.strokeStyle = `rgba(180,210,255,${opacity * (0.3 + depth * 0.7)})`;
    ctx.lineWidth = 0.7 + depth * 1.2;
    ctx.stroke();
  }
}

export function VoiceOrbVisual({ mode }: VoiceOrbVisualProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const modeRef = useRef(mode);
  const starsRef = useRef<Star[]>([]);
  const pulseRef = useRef(0);
  const rafRef = useRef<number>(0);
  const dimsRef = useRef(readViewport());

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useEffect(() => {
    const syncStars = () => {
      const { width, height } = dimsRef.current;
      const base = Math.max(width, height) || 360;
      starsRef.current = buildStars(160, base / 360);
    };

    syncStars();

    const onResize = () => {
      dimsRef.current = readViewport();
      syncStars();
    };

    window.addEventListener('resize', onResize);
    window.visualViewport?.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      window.visualViewport?.removeEventListener('resize', onResize);
    };
  }, []);

  useEffect(() => {
    dimsRef.current = readViewport();

    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const moonCanvas = document.createElement('canvas');

    const draw = (time: number) => {
      dimsRef.current = readViewport();
      const { width, height } = dimsRef.current;
      if (width <= 0 || height <= 0) {
        rafRef.current = requestAnimationFrame(draw);
        return;
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const bufW = Math.ceil(width * dpr);
      const bufH = Math.ceil(height * dpr);
      if (canvas.width !== bufW || canvas.height !== bufH) {
        canvas.width = bufW;
        canvas.height = bufH;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }

      canvas.style.position = 'fixed';
      canvas.style.top = '0';
      canvas.style.left = '0';
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      canvas.style.maxWidth = 'none';

      const cfg = MODES[modeRef.current];
      pulseRef.current = (pulseRef.current + cfg.pulse) % (Math.PI * 2);
      const pulse = Math.sin(pulseRef.current);
      const speakBoost = modeRef.current === 'speaking' ? 1 + Math.sin(time * 0.012) * 0.18 : 0;
      const sceneRot = time * 0.00022;

      const cx = width / 2;
      const cy = height / 2;
      const scale = Math.max(width, height) / 360;
      const xStretch = width / Math.max(height, 1);
      const bloomRadius = Math.hypot(width, height) * 0.72;

      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = '#030014';
      ctx.fillRect(0, 0, width, height);

      const bloom = ctx.createRadialGradient(cx, cy, 0, cx, cy, bloomRadius);
      bloom.addColorStop(0, cfg.glow.replace(/[\d.]+\)$/, '0.42)'));
      bloom.addColorStop(0.4, cfg.glow.replace(/[\d.]+\)$/, '0.16)'));
      bloom.addColorStop(0.75, cfg.glow.replace(/[\d.]+\)$/, '0.05)'));
      bloom.addColorStop(1, 'rgba(3, 0, 20, 0.85)');
      ctx.fillStyle = bloom;
      ctx.fillRect(0, 0, width, height);

      for (let ring = 0; ring < 6; ring++) {
        drawOrbitRing3D(
          ctx,
          cx,
          cy,
          (108 + ring * 40) * scale * 1.15,
          0.4 + ring * 0.08,
          sceneRot + ring * 0.4,
          0.05 + ring * 0.012
        );
      }

      const projected: { x: number; y: number; z: number; s: Star; alpha: number; twinkle: number }[] = [];

      for (const s of starsRef.current) {
        s.angle += s.speed * cfg.speed;
        const x3 = Math.cos(s.angle) * s.radius;
        const y3 = Math.sin(s.angle) * s.radius * s.tilt;
        const z3 = Math.sin(s.angle) * s.radius * Math.sqrt(1 - s.tilt * s.tilt * 0.8);
        const xr = x3 * Math.cos(sceneRot) + z3 * Math.sin(sceneRot);
        const zr = -x3 * Math.sin(sceneRot) + z3 * Math.cos(sceneRot);

        const depth = (zr + s.radius) / (2 * s.radius);
        const twinkle = 0.55 + Math.sin(time * 0.004 + s.twinklePhase) * 0.45;

        projected.push({
          x: cx + xr * xStretch,
          y: cy + y3,
          z: zr,
          s,
          alpha: 0.4 + depth * 0.6,
          twinkle,
        });
      }

      projected.sort((a, b) => a.z - b.z);

      for (const item of projected) {
        const depthScale = 0.55 + ((item.z + item.s.radius) / (2 * item.s.radius)) * 1;
        const starR = item.s.size * depthScale * (1 + speakBoost * 0.25);
        drawStar3D(ctx, item.x, item.y, starR, item.alpha, item.twinkle, item.s.points, item.s.warm);
      }

      const moonR = (58 + pulse * 6 + speakBoost * 8) * scale;
      const moonRotY = time * 0.00028;
      const moonRotX = Math.sin(time * 0.00035) * 0.08;
      drawMoon3D(
        ctx,
        moonCanvas,
        cx,
        cy,
        moonR,
        cfg.glow,
        (50 + pulse * 22 + speakBoost * 40) * scale,
        moonRotY,
        moonRotX
      );

      if (modeRef.current === 'speaking' || modeRef.current === 'listening') {
        const ringR = moonR + 28 * scale + Math.sin(time * 0.01) * 12 * scale;
        ctx.beginPath();
        ctx.strokeStyle = cfg.ring;
        ctx.lineWidth = 2.5 * scale;
        ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
        ctx.stroke();
      }

      rafRef.current = requestAnimationFrame(draw);
    };

    rafRef.current = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafRef.current);
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="ai-call-canvas"
      aria-hidden
    />
  );
}
