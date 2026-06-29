'use client';

import Image from 'next/image';
import Link from 'next/link';
import { ShoppingBag, Globe, Sun, Moon, MessageCircle } from 'lucide-react';
import { useCartSafe } from '@/contexts/cart-context';

interface WebsiteHeaderProps {
  store: {
    name: string;
    logo?: string;
    whatsappNumber?: string;
    slug: string;
  } | null;
  primaryColor: string;
  secondaryColor: string;
  isDark: boolean;
  lang: 'ar' | 'en';
  onToggleLanguage: () => void;
  onToggleTheme: () => void;
  showProducts?: boolean;
  setShowProducts?: (show: boolean) => void;
  getImageUrl: (image?: string) => string;
  showCart?: boolean;
  onCartClick?: () => void;
}

export function WebsiteHeader({
  store,
  primaryColor,
  secondaryColor,
  isDark,
  lang,
  onToggleLanguage,
  onToggleTheme,
  showProducts,
  setShowProducts,
  getImageUrl,
  showCart = false,
  onCartClick,
}: WebsiteHeaderProps) {
  // Safely use cart context - returns default values when CartProvider is not available
  const { getItemCount } = useCartSafe();
  const cartItemCount = getItemCount();
  
  const headerBg = isDark ? 'bg-slate-900/70 border-white/10' : 'bg-white/80 border-gray-200';
  const textColor = isDark ? 'text-white' : 'text-gray-900';
  const textMuted = isDark ? 'text-gray-400' : 'text-gray-600';

  const getWhatsAppLink = (message: string) => {
    const phone = store?.whatsappNumber?.replace(/[^0-9]/g, '');
    return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
  };

  return (
    <header className={`sticky top-0 left-0 right-0 z-50 backdrop-blur-xl ${headerBg} border-b w-full`}>
      <div className="container mx-auto px-4 py-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            {store?.logo && (
              <Link href={`/catalog/${store.slug}`}>
                <div 
                  className="relative w-12 h-12 rounded-xl overflow-hidden ring-2 shadow-lg cursor-pointer" 
                  style={{ 
                    boxShadow: `0 10px 40px ${primaryColor}30`,
                    borderColor: `${primaryColor}50`
                  }}
                >
                  <Image
                    src={getImageUrl(store.logo)}
                    alt={store.name}
                    fill
                    className="object-cover"
                  />
                </div>
              </Link>
            )}
            <div className="flex flex-col leading-tight">
              <Link href={`/catalog/${store?.slug}`}>
                <h1 className={`text-xl font-bold ${textColor} font-cairo hover:opacity-80 transition-opacity`}>{store?.name}</h1>
              </Link>
              <p className="text-[10px] font-cairo -mt-0.5" style={{ color: primaryColor }}>
                {lang === 'ar' ? 'متجر إلكتروني' : 'Online Store'}
              </p>
            </div>
          </div>
          
          <div className="flex items-center gap-2">
            {/* Navigation */}
            {setShowProducts && (
              <nav className="hidden md:flex items-center gap-4 mr-4">
                <button
                  onClick={() => setShowProducts(false)}
                  className={`font-cairo text-sm transition-colors ${!showProducts ? '' : textMuted}`}
                  style={!showProducts ? { color: primaryColor } : undefined}
                >
                  {lang === 'ar' ? 'الرئيسية' : 'Home'}
                </button>
                <button
                  onClick={() => setShowProducts(true)}
                  className={`font-cairo text-sm transition-colors ${showProducts ? '' : textMuted}`}
                  style={showProducts ? { color: primaryColor } : undefined}
                >
                  {lang === 'ar' ? 'المنتجات' : 'Products'}
                </button>
                <Link
                  href={`/catalog/${store?.slug}/contact`}
                  className={`font-cairo text-sm transition-colors ${textMuted}`}
                >
                  {lang === 'ar' ? 'تواصل معنا' : 'Contact'}
                </Link>
              </nav>
            )}
            
            {/* Language Toggle */}
            <button
              onClick={onToggleLanguage}
              className={`p-2.5 rounded-xl ${isDark ? 'bg-slate-800/50 hover:bg-slate-700/50' : 'bg-gray-100 hover:bg-gray-200'} transition-colors`}
              title={lang === 'ar' ? 'Switch to English' : 'تغيير إلى العربية'}
            >
              <Globe className={`h-4 w-4 ${textMuted}`} />
            </button>
            
            {/* Theme Toggle */}
            <button
              onClick={onToggleTheme}
              className={`p-2.5 rounded-xl ${isDark ? 'bg-slate-800/50 hover:bg-slate-700/50' : 'bg-gray-100 hover:bg-gray-200'} transition-colors`}
            >
              {isDark ? (
                <Sun className="h-4 w-4 text-yellow-400" />
              ) : (
                <Moon className="h-4 w-4 text-indigo-500" />
              )}
            </button>
            
            {/* Cart Button */}
            {showCart && onCartClick && (
              <button
                onClick={onCartClick}
                className={`relative p-2.5 rounded-xl transition-colors ${isDark ? 'bg-slate-800/50 hover:bg-slate-700/50' : 'bg-gray-100 hover:bg-gray-200'}`}
              >
                <ShoppingBag className={`h-5 w-5 ${textMuted}`} />
                {cartItemCount > 0 && (
                  <span 
                    className="absolute -top-1 -right-1 min-w-[20px] h-5 flex items-center justify-center px-1 rounded-full text-xs font-bold text-white"
                    style={{ backgroundColor: primaryColor }}
                  >
                    {cartItemCount}
                  </span>
                )}
              </button>
            )}

            {store?.whatsappNumber && (
              <a
                href={getWhatsAppLink(lang === 'ar' ? 'مرحباً، أود الاستفسار عن منتجاتكم' : 'Hello, I would like to inquire about your products')}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-white text-sm font-medium transition-all shadow-lg"
                style={{ 
                  background: `linear-gradient(135deg, ${primaryColor} 0%, ${secondaryColor} 100%)`,
                  boxShadow: `0 10px 40px ${primaryColor}40`
                }}
              >
                <MessageCircle className="h-4 w-4" />
                <span className="hidden sm:inline font-cairo">
                  {lang === 'ar' ? 'تواصل معنا' : 'Contact Us'}
                </span>
              </a>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}

