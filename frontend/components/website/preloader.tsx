'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';

interface PreloaderProps {
  primaryColor?: string;
  secondaryColor?: string;
  brandName?: string;
  logo?: string;
  storeSlug?: string;
}

export function Preloader({
  primaryColor = '#3B82F6',
  secondaryColor = '#10B981',
  brandName,
  logo,
  storeSlug
}: PreloaderProps) {
  const [progress, setProgress] = useState(0);
  const [cachedBrand, setCachedBrand] = useState<{ name?: string; logo?: string } | null>(null);
  
  const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://workflow.anmka.com/chatbot-api';
  
  // Get logo URL helper
  const getLogoUrl = (logoPath?: string) => {
    if (!logoPath || logoPath.trim() === '') return null;
    if (logoPath.startsWith('http://') || logoPath.startsWith('https://')) return logoPath;
    // Remove leading slash if exists, then add it back properly
    const cleanPath = logoPath.startsWith('/') ? logoPath : `/${logoPath}`;
    return `${API_URL}${cleanPath}`;
  };

  // Use provided values or cached values
  const displayName = brandName || cachedBrand?.name;
  const displayLogo = logo || cachedBrand?.logo;
  const logoUrl = getLogoUrl(displayLogo);

  // Load cached brand info from localStorage
  useEffect(() => {
    if (storeSlug && typeof window !== 'undefined') {
      const cached = localStorage.getItem(`brand-info-${storeSlug}`);
      if (cached) {
        try {
          setCachedBrand(JSON.parse(cached));
        } catch {}
      }
    }
  }, [storeSlug]);

  // Save brand info to localStorage when available
  useEffect(() => {
    if (storeSlug && typeof window !== 'undefined' && (brandName || logo)) {
      const brandInfo = { name: brandName, logo };
      localStorage.setItem(`brand-info-${storeSlug}`, JSON.stringify(brandInfo));
    }
  }, [storeSlug, brandName, logo]);

  useEffect(() => {
    const interval = setInterval(() => {
      setProgress(prev => {
        if (prev >= 100) {
          clearInterval(interval);
          return 100;
        }
        return prev + Math.random() * 15;
      });
    }, 100);

    return () => clearInterval(interval);
  }, []);

  return (
    <div 
      className="fixed inset-0 z-50 flex flex-col items-center justify-center"
      style={{
        background: `linear-gradient(135deg, #0f172a 0%, #1e1b4b 50%, #0f172a 100%)`
      }}
    >
      {/* Animated Background */}
      <div className="absolute inset-0 overflow-hidden">
        <div 
          className="absolute top-1/4 left-1/4 w-96 h-96 rounded-full blur-3xl animate-pulse"
          style={{ backgroundColor: `${primaryColor}15` }}
        />
        <div 
          className="absolute bottom-1/4 right-1/4 w-96 h-96 rounded-full blur-3xl animate-pulse"
          style={{ backgroundColor: `${secondaryColor}15`, animationDelay: '0.5s' }}
        />
      </div>

      {/* Logo Container with Animated Ring */}
      <div className="relative mb-8">
        {/* Outer Ring */}
        <div 
          className="absolute -inset-2 rounded-full animate-spin-slow"
          style={{
            background: `conic-gradient(from 0deg, ${primaryColor}, ${secondaryColor}, transparent)`,
            padding: '4px',
            WebkitMask: 'radial-gradient(farthest-side, transparent calc(100% - 4px), black calc(100% - 4px))',
            mask: 'radial-gradient(farthest-side, transparent calc(100% - 4px), black calc(100% - 4px))',
          }}
        />
        
        {/* Logo Circle - Larger for brand logo */}
        <div 
          className="relative w-32 h-32 rounded-full flex items-center justify-center overflow-hidden"
          style={{ 
            background: `linear-gradient(135deg, ${primaryColor}20 0%, ${secondaryColor}20 100%)`,
            boxShadow: `0 0 80px ${primaryColor}40, 0 0 120px ${secondaryColor}20`
          }}
        >
          {logoUrl ? (
            <div className="relative w-24 h-24 rounded-xl overflow-hidden">
              <Image
                src={logoUrl}
                alt={displayName || 'Loading'}
                fill
                className="object-contain"
                priority
              />
            </div>
          ) : displayName ? (
            <div 
              className="text-5xl font-bold font-cairo"
              style={{ color: primaryColor }}
            >
              {displayName.charAt(0).toUpperCase()}
            </div>
          ) : (
            <div 
              className="w-16 h-16 rounded-full border-4 border-t-transparent animate-spin"
              style={{ borderColor: `${primaryColor}30`, borderTopColor: primaryColor }}
            />
          )}
        </div>
      </div>

      {/* Brand Name */}
      {displayName && (
        <h2 
          className="text-2xl font-bold mb-6 font-cairo text-center"
          style={{
            background: `linear-gradient(135deg, ${primaryColor} 0%, ${secondaryColor} 100%)`,
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
            backgroundClip: 'text'
          }}
        >
          {displayName}
        </h2>
      )}

      {/* Progress Bar */}
      <div className="w-56 h-2 bg-slate-800 rounded-full overflow-hidden mb-4">
        <div 
          className="h-full rounded-full transition-all duration-300 ease-out"
          style={{ 
            width: `${Math.min(progress, 100)}%`,
            background: `linear-gradient(90deg, ${primaryColor} 0%, ${secondaryColor} 100%)`
          }}
        />
      </div>

      {/* Loading Text */}
      <p className="text-gray-400 text-sm font-cairo animate-pulse">
        جاري التحميل...
      </p>

      {/* Floating Dots */}
      <div className="absolute bottom-10 flex gap-3">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="w-2.5 h-2.5 rounded-full animate-bounce"
            style={{ 
              backgroundColor: i === 0 ? primaryColor : i === 1 ? secondaryColor : primaryColor,
              animationDelay: `${i * 0.15}s`
            }}
          />
        ))}
      </div>

      <style jsx global>{`
        @keyframes spin-slow {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        .animate-spin-slow {
          animation: spin-slow 2s linear infinite;
        }
      `}</style>
    </div>
  );
}

export default Preloader;


