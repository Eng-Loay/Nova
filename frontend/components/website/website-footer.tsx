'use client';

import Image from 'next/image';
import Link from 'next/link';
import { 
  Phone, 
  MapPin, 
  MessageCircle, 
  Mail, 
  Instagram, 
  Facebook, 
  Twitter,
  ShoppingBag,
  Zap,
} from 'lucide-react';

interface WebsiteFooterProps {
  store: {
    name: string;
    logo?: string;
    phone?: string;
    address?: string;
    email?: string;
    whatsappNumber?: string;
    slug: string;
  } | null;
  websiteSettings?: {
    footerTextAr?: string;
    footerTextEn?: string;
    aboutTextAr?: string;
    aboutTextEn?: string;
    socialLinks?: {
      facebook?: string;
      instagram?: string;
      twitter?: string;
    };
    contactAddressAr?: string;
    contactAddressEn?: string;
    contactPhone?: string;
  } | null;
  primaryColor: string;
  secondaryColor: string;
  isDark: boolean;
  lang: 'ar' | 'en';
  getImageUrl: (image?: string) => string;
  showProducts?: boolean;
  setShowProducts?: (show: boolean) => void;
}

export function WebsiteFooter({
  store,
  websiteSettings,
  primaryColor,
  secondaryColor,
  isDark,
  lang,
  getImageUrl,
  showProducts,
  setShowProducts,
}: WebsiteFooterProps) {
  const textColor = isDark ? 'text-white' : 'text-gray-900';
  const textMuted = isDark ? 'text-gray-400' : 'text-gray-600';

  const getWhatsAppLink = (message: string) => {
    const phone = store?.whatsappNumber?.replace(/[^0-9]/g, '');
    return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
  };

  const getText = (ar?: string, en?: string, fallbackAr?: string, fallbackEn?: string) => {
    if (lang === 'ar') return ar || fallbackAr || '';
    return en || fallbackEn || '';
  };

  return (
    <footer className={`mt-16 border-t ${isDark ? 'border-white/10 bg-slate-900/80' : 'border-gray-200 bg-white/90'} backdrop-blur-xl relative z-10`}>
      {/* Decorative gradient line */}
      <div 
        className="absolute top-0 left-0 right-0 h-1"
        style={{ 
          background: `linear-gradient(90deg, ${primaryColor} 0%, ${secondaryColor} 50%, ${primaryColor} 100%)`
        }}
      />
      
      <div className="container mx-auto px-4 py-12">
        {/* Footer Top */}
        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-8 mb-10">
          {/* Brand Column */}
          <div className="lg:col-span-2">
            <div className="flex items-center gap-4 mb-4">
              {store?.logo && (
                <div className={`relative w-14 h-14 rounded-xl overflow-hidden ring-2 ${isDark ? 'ring-slate-700' : 'ring-gray-200'}`}>
                  <Image
                    src={getImageUrl(store.logo)}
                    alt={store.name}
                    fill
                    className="object-cover"
                  />
                </div>
              )}
              <div>
                <h3 className={`text-xl font-bold ${textColor} font-cairo`}>{store?.name}</h3>
                <p className="text-sm font-cairo" style={{ color: primaryColor }}>
                  {lang === 'ar' ? 'متجر إلكتروني' : 'Online Store'}
                </p>
              </div>
            </div>
            <p className={`${textMuted} font-cairo text-sm leading-relaxed max-w-md mb-4`}>
              {getText(
                websiteSettings?.footerTextAr || websiteSettings?.aboutTextAr,
                websiteSettings?.footerTextEn || websiteSettings?.aboutTextEn,
                'نقدم لك تجربة تسوق فريدة ومميزة مع منتجات عالية الجودة وخدمة عملاء متميزة',
                'We offer you a unique shopping experience with high-quality products and excellent customer service'
              )}
            </p>
            
            {/* Social Links */}
            {websiteSettings?.socialLinks && (
              <div className="flex items-center gap-3">
                {websiteSettings.socialLinks.facebook && (
                  <a 
                    href={websiteSettings.socialLinks.facebook} 
                    target="_blank" 
                    rel="noopener noreferrer"
                    className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors ${isDark ? 'bg-slate-800 hover:bg-slate-700' : 'bg-gray-100 hover:bg-gray-200'}`}
                  >
                    <Facebook className={`h-5 w-5 ${textMuted}`} />
                  </a>
                )}
                {websiteSettings.socialLinks.instagram && (
                  <a 
                    href={websiteSettings.socialLinks.instagram} 
                    target="_blank" 
                    rel="noopener noreferrer"
                    className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors ${isDark ? 'bg-slate-800 hover:bg-slate-700' : 'bg-gray-100 hover:bg-gray-200'}`}
                  >
                    <Instagram className={`h-5 w-5 ${textMuted}`} />
                  </a>
                )}
                {websiteSettings.socialLinks.twitter && (
                  <a 
                    href={websiteSettings.socialLinks.twitter} 
                    target="_blank" 
                    rel="noopener noreferrer"
                    className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors ${isDark ? 'bg-slate-800 hover:bg-slate-700' : 'bg-gray-100 hover:bg-gray-200'}`}
                  >
                    <Twitter className={`h-5 w-5 ${textMuted}`} />
                  </a>
                )}
              </div>
            )}
          </div>

          {/* Quick Links */}
          <div>
            <h4 className={`font-bold ${textColor} font-cairo mb-4 flex items-center gap-2`}>
              <Zap className="h-4 w-4" style={{ color: primaryColor }} />
              {lang === 'ar' ? 'روابط سريعة' : 'Quick Links'}
            </h4>
            <ul className="space-y-3">
              {setShowProducts && (
                <>
                  <li>
                    <button 
                      onClick={() => setShowProducts(false)}
                      className={`${textMuted} hover:opacity-80 transition-colors font-cairo text-sm`}
                      onMouseEnter={(e) => e.currentTarget.style.color = primaryColor}
                      onMouseLeave={(e) => e.currentTarget.style.color = ''}
                    >
                      {lang === 'ar' ? 'الرئيسية' : 'Home'}
                    </button>
                  </li>
                  <li>
                    <button 
                      onClick={() => setShowProducts(true)}
                      className={`${textMuted} hover:opacity-80 transition-colors font-cairo text-sm`}
                      onMouseEnter={(e) => e.currentTarget.style.color = primaryColor}
                      onMouseLeave={(e) => e.currentTarget.style.color = ''}
                    >
                      {lang === 'ar' ? 'المنتجات' : 'Products'}
                    </button>
                  </li>
                </>
              )}
              <li>
                <Link 
                  href={`/catalog/${store?.slug}`}
                  className={`${textMuted} hover:opacity-80 transition-colors font-cairo text-sm flex items-center gap-2`}
                  onMouseEnter={(e) => e.currentTarget.style.color = primaryColor}
                  onMouseLeave={(e) => e.currentTarget.style.color = ''}
                >
                  <ShoppingBag className="h-4 w-4" />
                  {lang === 'ar' ? 'الكتالوج' : 'Catalog'}
                </Link>
              </li>
              <li>
                <Link 
                  href={`/catalog/${store?.slug}/contact`}
                  className={`${textMuted} hover:opacity-80 transition-colors font-cairo text-sm flex items-center gap-2`}
                  onMouseEnter={(e) => e.currentTarget.style.color = primaryColor}
                  onMouseLeave={(e) => e.currentTarget.style.color = ''}
                >
                  <MessageCircle className="h-4 w-4" />
                  {lang === 'ar' ? 'تواصل معنا' : 'Contact Us'}
                </Link>
              </li>
            </ul>
          </div>

          {/* Contact Info */}
          <div>
            <h4 className={`font-bold ${textColor} font-cairo mb-4 flex items-center gap-2`}>
              <Phone className="h-4 w-4" style={{ color: primaryColor }} />
              {lang === 'ar' ? 'تواصل معنا' : 'Contact Us'}
            </h4>
            <ul className="space-y-3">
              {(websiteSettings?.contactPhone || store?.phone) && (
                <li>
                  <a 
                    href={`tel:${websiteSettings?.contactPhone || store?.phone}`}
                    className={`flex items-center gap-3 ${textMuted} hover:opacity-80 transition-colors font-cairo text-sm`}
                    onMouseEnter={(e) => e.currentTarget.style.color = primaryColor}
                    onMouseLeave={(e) => e.currentTarget.style.color = ''}
                  >
                    <div 
                      className="w-8 h-8 rounded-lg flex items-center justify-center"
                      style={{ backgroundColor: `${primaryColor}15` }}
                    >
                      <Phone className="h-4 w-4" style={{ color: primaryColor }} />
                    </div>
                    <span dir="ltr">{websiteSettings?.contactPhone || store?.phone}</span>
                  </a>
                </li>
              )}
              {store?.email && (
                <li>
                  <a 
                    href={`mailto:${store.email}`}
                    className={`flex items-center gap-3 ${textMuted} hover:opacity-80 transition-colors font-cairo text-sm`}
                    onMouseEnter={(e) => e.currentTarget.style.color = primaryColor}
                    onMouseLeave={(e) => e.currentTarget.style.color = ''}
                  >
                    <div 
                      className="w-8 h-8 rounded-lg flex items-center justify-center"
                      style={{ backgroundColor: `${primaryColor}15` }}
                    >
                      <Mail className="h-4 w-4" style={{ color: primaryColor }} />
                    </div>
                    <span>{store.email}</span>
                  </a>
                </li>
              )}
              {(getText(websiteSettings?.contactAddressAr, websiteSettings?.contactAddressEn) || store?.address) && (
                <li className={`flex items-start gap-3 ${textMuted} font-cairo text-sm`}>
                  <div 
                    className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0"
                    style={{ backgroundColor: `${primaryColor}15` }}
                  >
                    <MapPin className="h-4 w-4" style={{ color: primaryColor }} />
                  </div>
                  <span>
                    {getText(websiteSettings?.contactAddressAr, websiteSettings?.contactAddressEn) || store?.address}
                  </span>
                </li>
              )}
            </ul>
            
            {/* WhatsApp Button */}
            {store?.whatsappNumber && (
              <a
                href={getWhatsAppLink(lang === 'ar' ? 'مرحباً' : 'Hello')}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-xl text-white text-sm font-medium transition-all"
                style={{ backgroundColor: '#25D366' }}
              >
                <MessageCircle className="h-4 w-4" />
                <span className="font-cairo">{lang === 'ar' ? 'واتساب' : 'WhatsApp'}</span>
              </a>
            )}
          </div>
        </div>

        {/* Footer Bottom */}
        <div className={`pt-8 border-t ${isDark ? 'border-slate-800' : 'border-gray-200'}`}>
          <div className="flex flex-col md:flex-row items-center justify-between gap-4">
            <p className={`${textMuted} text-sm font-cairo`}>
              © {new Date().getFullYear()} {store?.name}. {lang === 'ar' ? 'جميع الحقوق محفوظة' : 'All rights reserved'}
            </p>
            <div className="flex items-center gap-4">
              <Link
                href={`/catalog/${store?.slug}`}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-white text-sm font-medium transition-all hover:scale-105"
                style={{ 
                  background: `linear-gradient(135deg, ${primaryColor} 0%, ${secondaryColor} 100%)`,
                  boxShadow: `0 5px 20px ${primaryColor}30`
                }}
              >
                <ShoppingBag className="h-4 w-4" />
                <span className="font-cairo">
                  {lang === 'ar' ? 'تسوق الآن' : 'Shop Now'}
                </span>
              </Link>
            </div>
          </div>
          <div className="text-center mt-4">
            <p className={`text-xs ${textMuted} font-cairo`}>
              {lang === 'ar' ? 'مدعوم بواسطة' : 'Powered by'}{' '}
              <a 
                href="https://anmka.com" 
                target="_blank" 
                rel="noopener noreferrer"
                className="font-semibold transition-colors"
                style={{ color: primaryColor }}
              >
                Anmka
              </a>
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
}



