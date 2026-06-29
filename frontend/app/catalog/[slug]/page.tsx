'use client';

import { useEffect, useState, useMemo } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';
import { 
  Loader2, 
  Search, 
  ShoppingBag, 
  Phone, 
  MapPin, 
  MessageCircle,
  Grid3X3,
  List,
  Filter,
  ChevronLeft,
  ChevronRight,
  Star,
  Heart,
  Sun,
  Moon,
  Globe,
  Sparkles,
  TrendingUp,
  Shield,
  Truck,
  Clock,
  ArrowRight,
  ArrowLeft,
  Package,
  Users,
  CheckCircle,
  Mail,
  Instagram,
  Facebook,
  Twitter,
  Zap,
  Award,
  Shirt,
  Watch,
  Laptop,
  Smartphone,
  Home,
  UtensilsCrossed,
  Dumbbell,
  Book,
  Music,
  Gamepad2,
  Baby,
  Car,
  Camera,
  Headphones,
  Palette,
  Wrench,
  Flower2,
  Gift,
  X,
} from 'lucide-react';
import { AIChatbot } from '@/components/website/ai-chatbot';
import Preloader from '@/components/website/preloader';
import SuspendedPage from '@/components/website/suspended-page';
import { CartDrawer } from '@/components/website/cart-drawer';
import { CartCheckoutModal } from '@/components/website/cart-checkout-modal';
import { WebsiteHeader } from '@/components/website/website-header';
import { WebsiteFooter } from '@/components/website/website-footer';
import { useCart } from '@/contexts/cart-context';

interface Product {
  id: string;
  title: string;
  description: string;
  price: number;
  currency: string;
  image: string;
  category: string;
  sizes: string;
  inStock: boolean;
  metadata?: string;
  createdAt?: string;
}

interface Store {
  name: string;
  logo: string;
  phone: string;
  address: string;
  email: string;
  website: string;
  whatsappNumber: string;
  slug: string;
  hideCodWhenAddOns?: boolean;
}

interface WebsiteSettings {
  primaryColor: string;
  secondaryColor: string;
  accentColor?: string;
  themeMode: string;
  template: string;
  heroTitleAr?: string;
  heroTitleEn?: string;
  heroSubtitleAr?: string;
  heroSubtitleEn?: string;
  heroButtonTextAr?: string;
  heroButtonTextEn?: string;
  heroButtonUrl?: string;
  heroButton2TextAr?: string;
  heroButton2TextEn?: string;
  heroButton2Url?: string;
  heroImage?: string;
  features?: { icon: string; titleAr: string; titleEn: string; descriptionAr: string; descriptionEn: string }[];
  aboutTextAr?: string;
  aboutTextEn?: string;
  aboutImage?: string;
  ctaTitleAr?: string;
  ctaTitleEn?: string;
  ctaSubtitleAr?: string;
  ctaSubtitleEn?: string;
  footerTextAr?: string;
  footerTextEn?: string;
  socialLinks?: { facebook?: string; instagram?: string; twitter?: string };
  isPublished?: boolean;
}

interface SubscriptionStatus {
  status: 'active' | 'trial' | 'trial_expired' | 'subscription_expired' | 'inactive';
}

export default function PublicCatalogPage() {
  const params = useParams();
  const router = useRouter();
  const slug = params?.slug as string;
  
  const [loading, setLoading] = useState(true);
  const [store, setStore] = useState<Store | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [filteredProducts, setFilteredProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [priceRange, setPriceRange] = useState<{ min: number; max: number } | null>(null);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [showFilters, setShowFilters] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [websiteSettings, setWebsiteSettings] = useState<WebsiteSettings | null>(null);
  const [isDark, setIsDark] = useState(true);
  const [lang, setLang] = useState<'ar' | 'en'>('ar');
  const [subscriptionStatus, setSubscriptionStatus] = useState<string>('active');
  const [showProducts, setShowProducts] = useState(false);
  const [showCheckoutModal, setShowCheckoutModal] = useState(false);
  const [shippingSettings, setShippingSettings] = useState<{
    type: 'fixed' | 'governorate';
    fixedPrice: number;
    defaultPrice: number;
    governorates: { name: string; price: number }[];
  } | null>(null);
  
  const { items: cartItems, getItemCount, isOpen: isCartOpen, setIsOpen: setCartOpen, setStoreSlug } = useCart();
  
  const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://workflow.anmka.com/chatbot-api';
  
  // Get colors from settings or defaults
  const primaryColor = websiteSettings?.primaryColor || '#10B981';
  const secondaryColor = websiteSettings?.secondaryColor || '#3B82F6';
  const accentColor = websiteSettings?.accentColor || '#F59E0B';
  
  // Get latest products (last 8)
  const latestProducts = useMemo(() => {
    return [...products]
      .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime())
      .slice(0, 8);
  }, [products]);

  // Get featured products (first 4 with images)
  const featuredProducts = useMemo(() => {
    return products.filter(p => p.image && p.inStock).slice(0, 4);
  }, [products]);

  // Set store slug for cart context
  useEffect(() => {
    if (slug) {
      setStoreSlug(slug);
    }
  }, [slug, setStoreSlug]);

  // Load saved theme and language from localStorage on mount
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const savedTheme = localStorage.getItem('website-theme');
      const savedLang = localStorage.getItem('website-lang');
      
      if (savedTheme === 'light' || savedTheme === 'dark') {
        setIsDark(savedTheme === 'dark');
      }
      
      if (savedLang === 'en' || savedLang === 'ar') {
        setLang(savedLang);
      }
    }
  }, []);

  useEffect(() => {
    const fetchData = async () => {
      try {
        // Fetch website settings first to check subscription
        try {
          const settingsResponse = await fetch(`${API_URL}/api/v1/website/public/${slug}`);
          const settingsData = await settingsResponse.json();
          
          if (settingsData.success) {
            // Check subscription status
            if (settingsData.data?.subscriptionStatus) {
              setSubscriptionStatus(settingsData.data.subscriptionStatus);
            }
            
            if (settingsData.data?.settings) {
              setWebsiteSettings(settingsData.data.settings);
              
              // Apply theme mode only if user hasn't saved a preference
              const savedTheme = localStorage.getItem('website-theme');
              if (!savedTheme) {
                const themeMode = settingsData.data.settings.themeMode || 'dark';
                if (themeMode === 'light') {
                  setIsDark(false);
                } else if (themeMode === 'auto') {
                  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
                  setIsDark(prefersDark);
                }
              }
              
              // Check saved language preference
              const savedLang = localStorage.getItem('website-lang');
              if (savedLang === 'en' || savedLang === 'ar') {
                setLang(savedLang);
              }
            }
          }
        } catch (settingsError) {
          console.log('Website settings not available');
        }

        // Fetch shipping settings
        try {
          const shippingResponse = await fetch(`${API_URL}/api/v1/products/public/${slug}/shipping`);
          const shippingData = await shippingResponse.json();
          if (shippingData.success && shippingData.data) {
            setShippingSettings(shippingData.data);
          }
        } catch (e) {
          console.log('Shipping settings not available');
        }
        
        // Fetch store and products
        const storeResponse = await fetch(`${API_URL}/api/v1/products/public/${slug}`);
        const storeData = await storeResponse.json();
        
        if (storeData.success) {
          setStore(storeData.data.store);
          // الترتيب من الـ API: من منتج ١١٦ إلى ١ (بدون عكس)
          const prods = storeData.data.products || [];
          setProducts(prods);
          setFilteredProducts(prods);
          setCategories(storeData.data.categories || []);
        } else {
          setError(storeData.error?.message || 'المتجر غير موجود');
        }
      } catch (err) {
        setError('فشل في تحميل المتجر');
      } finally {
        setLoading(false);
      }
    };
    
    if (slug) {
      fetchData();
    }
  }, [slug, API_URL]);
  
  // Toggle language
  const toggleLanguage = () => {
    const newLang = lang === 'ar' ? 'en' : 'ar';
    setLang(newLang);
    localStorage.setItem('website-lang', newLang);
  };
  
  // Toggle theme
  const toggleTheme = () => {
    setIsDark(!isDark);
    localStorage.setItem('website-theme', isDark ? 'light' : 'dark');
  };
  
  useEffect(() => {
    let filtered = products;
    
    if (search) {
      const searchLower = search.toLowerCase();
      filtered = filtered.filter(p => 
        p.title.toLowerCase().includes(searchLower) ||
        p.description?.toLowerCase().includes(searchLower) ||
        p.category?.toLowerCase().includes(searchLower)
      );
    }
    
    if (selectedCategory) {
      filtered = filtered.filter(p => p.category === selectedCategory);
    }
    
    if (priceRange) {
      filtered = filtered.filter(p => {
        const price = Number(p.price);
        return price >= priceRange.min && price <= priceRange.max;
      });
    }
    
    setFilteredProducts(filtered);
  }, [search, selectedCategory, priceRange, products]);
  
  const getImageUrl = (image?: string) => {
    if (!image) return '/logo.png';
    if (image.startsWith('http')) return image;
    return `${API_URL}${image.startsWith('/') ? '' : '/'}${image}`;
  };

  const formatPrice = (price: number, currency: string) => {
    return new Intl.NumberFormat('ar-EG', {
      style: 'decimal',
      minimumFractionDigits: 0,
      maximumFractionDigits: 2
    }).format(price) + ' ' + currency;
  };

  const getWhatsAppLink = (message: string) => {
    const phone = store?.whatsappNumber?.replace(/[^0-9]/g, '');
    return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
  };

  // Get text based on language
  const getText = (ar: string | undefined, en: string | undefined, fallbackAr: string, fallbackEn: string) => {
    return lang === 'ar' ? (ar || fallbackAr) : (en || fallbackEn);
  };

  // Check subscription status
  if (['trial_expired', 'subscription_expired', 'inactive'].includes(subscriptionStatus)) {
    return (
      <SuspendedPage 
        companyName={store?.name} 
        companyLogo={store?.logo ? getImageUrl(store.logo) : undefined}
        status={subscriptionStatus as 'trial_expired' | 'subscription_expired' | 'inactive'}
      />
    );
  }
  
  if (loading) {
    return <Preloader primaryColor={primaryColor} secondaryColor={secondaryColor} brandName={store?.name} logo={store?.logo} storeSlug={slug} />;
  }
  
  if (error) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-950 flex items-center justify-center p-4">
        <div className="bg-slate-900/80 backdrop-blur-xl border border-slate-700/50 rounded-3xl p-8 max-w-md text-center shadow-2xl">
          <div className="w-20 h-20 bg-red-500/20 rounded-full flex items-center justify-center mx-auto mb-6">
            <ShoppingBag className="h-10 w-10 text-red-400" />
          </div>
          <h2 className="text-2xl font-bold text-white mb-3 font-cairo">المتجر غير موجود</h2>
          <p className="text-gray-400 font-cairo">{error}</p>
        </div>
      </div>
    );
  }
  
  // Dynamic theme classes
  const bgGradient = isDark 
    ? 'from-slate-950 via-indigo-950 to-slate-950' 
    : 'from-gray-50 via-white to-gray-100';
  const headerBg = isDark ? 'bg-slate-900/70 border-white/10' : 'bg-white/80 border-gray-200';
  const textColor = isDark ? 'text-white' : 'text-gray-900';
  const textMuted = isDark ? 'text-gray-400' : 'text-gray-600';
  const cardBg = isDark ? 'bg-slate-900/50 border-slate-700/50' : 'bg-white border-gray-200';
  const inputBg = isDark ? 'bg-slate-800/50 border-slate-700/50' : 'bg-white border-gray-300';

  // Trust badges data
  const trustBadges = [
    { icon: Shield, label: lang === 'ar' ? 'ضمان الجودة' : 'Quality Guarantee' },
    { icon: Truck, label: lang === 'ar' ? 'توصيل سريع' : 'Fast Delivery' },
    { icon: Clock, label: lang === 'ar' ? 'دعم 24/7' : '24/7 Support' },
    { icon: CheckCircle, label: lang === 'ar' ? 'استرجاع سهل' : 'Easy Returns' },
  ];

  // Get category icon based on category name
  const getCategoryIcon = (categoryName: string) => {
    const name = categoryName.toLowerCase();
    if (name.includes('ملابس') || name.includes('clothing') || name.includes('shirt') || name.includes('قميص')) return Shirt;
    if (name.includes('ساعة') || name.includes('watch') || name.includes('time')) return Watch;
    if (name.includes('لابتوب') || name.includes('laptop') || name.includes('كمبيوتر') || name.includes('computer')) return Laptop;
    if (name.includes('موبايل') || name.includes('phone') || name.includes('mobile') || name.includes('جوال')) return Smartphone;
    if (name.includes('منزل') || name.includes('home') || name.includes('بيت') || name.includes('أثاث') || name.includes('furniture')) return Home;
    if (name.includes('طعام') || name.includes('food') || name.includes('مطعم') || name.includes('restaurant') || name.includes('أكل')) return UtensilsCrossed;
    if (name.includes('رياضة') || name.includes('sport') || name.includes('gym') || name.includes('جيم')) return Dumbbell;
    if (name.includes('كتاب') || name.includes('book') || name.includes('قراءة') || name.includes('reading')) return Book;
    if (name.includes('موسيقى') || name.includes('music') || name.includes('أغاني') || name.includes('song')) return Music;
    if (name.includes('لعبة') || name.includes('game') || name.includes('ألعاب') || name.includes('gaming')) return Gamepad2;
    if (name.includes('طفل') || name.includes('baby') || name.includes('أطفال') || name.includes('children')) return Baby;
    if (name.includes('سيارة') || name.includes('car') || name.includes('auto') || name.includes('سيارات')) return Car;
    if (name.includes('كاميرا') || name.includes('camera') || name.includes('تصوير') || name.includes('photo')) return Camera;
    if (name.includes('سماعة') || name.includes('headphone') || name.includes('audio') || name.includes('صوت')) return Headphones;
    if (name.includes('فن') || name.includes('art') || name.includes('رسم') || name.includes('drawing') || name.includes('ألوان')) return Palette;
    if (name.includes('أدوات') || name.includes('tool') || name.includes('معدات') || name.includes('equipment')) return Wrench;
    if (name.includes('زهور') || name.includes('flower') || name.includes('ورد') || name.includes('نبات')) return Flower2;
    if (name.includes('هدية') || name.includes('gift') || name.includes('عرض') || name.includes('offer')) return Gift;
    return Package; // Default icon
  };

  // Default features if none provided
  const defaultFeatures = [
    { 
      icon: 'star', 
      titleAr: 'جودة عالية', 
      titleEn: 'High Quality',
      descriptionAr: 'نقدم منتجات بأعلى معايير الجودة',
      descriptionEn: 'We offer products with the highest quality standards'
    },
    { 
      icon: 'truck', 
      titleAr: 'شحن سريع', 
      titleEn: 'Fast Shipping',
      descriptionAr: 'توصيل سريع لجميع أنحاء الجمهورية',
      descriptionEn: 'Fast delivery across the country'
    },
    { 
      icon: 'shield', 
      titleAr: 'دفع آمن', 
      titleEn: 'Secure Payment',
      descriptionAr: 'طرق دفع متعددة وآمنة',
      descriptionEn: 'Multiple secure payment methods'
    },
  ];

  const features = websiteSettings?.features?.length ? websiteSettings.features : defaultFeatures;

  const getFeatureIcon = (iconName: string) => {
    const icons: Record<string, any> = {
      star: Star,
      truck: Truck,
      shield: Shield,
      clock: Clock,
      zap: Zap,
      award: Award,
      package: Package,
      users: Users,
      heart: Heart,
      sparkles: Sparkles,
    };
    return icons[iconName?.toLowerCase()] || Star;
  };

  return (
    <div className={`min-h-screen bg-gradient-to-br ${bgGradient}`} dir={lang === 'ar' ? 'rtl' : 'ltr'}>
      {/* Decorative Background Elements */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-0 left-1/4 w-96 h-96 rounded-full blur-3xl opacity-50" style={{ backgroundColor: `${primaryColor}15` }} />
        <div className="absolute bottom-0 right-1/4 w-96 h-96 rounded-full blur-3xl opacity-50" style={{ backgroundColor: `${secondaryColor}15` }} />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[800px] rounded-full blur-3xl opacity-30" style={{ backgroundColor: `${primaryColor}08` }} />
      </div>

      {/* Header */}
      <WebsiteHeader
        store={store}
        primaryColor={primaryColor}
        secondaryColor={secondaryColor}
        isDark={isDark}
        lang={lang}
        onToggleLanguage={toggleLanguage}
        onToggleTheme={toggleTheme}
        showProducts={showProducts}
        setShowProducts={setShowProducts}
        getImageUrl={getImageUrl}
        showCart={true}
        onCartClick={() => setCartOpen(true)}
      />

      {/* Main Content */}
      {!showProducts ? (
        /* ===== HOMEPAGE ===== */
        <main className="relative z-10">
          {/* Hero Section */}
          <section className="relative min-h-[80vh] flex items-center overflow-hidden">
            {/* Background Pattern */}
            <div className="absolute inset-0 pointer-events-none">
              <div className="absolute inset-0" style={{ 
                backgroundImage: `radial-gradient(${primaryColor}20 1px, transparent 1px)`,
                backgroundSize: '40px 40px'
              }} />
            </div>
            
            <div className="container mx-auto px-4 py-16 lg:py-24">
              <div className="grid lg:grid-cols-2 gap-12 items-center">
                {/* Hero Content */}
                <div className="text-center lg:text-right order-2 lg:order-1">
                  {/* Badge */}
                  <div 
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-sm font-medium mb-6"
                    style={{ backgroundColor: `${primaryColor}20`, color: primaryColor }}
                  >
                    <Sparkles className="h-4 w-4" />
                    <span className="font-cairo">{lang === 'ar' ? 'مرحباً بك' : 'Welcome'}</span>
                  </div>
                  
                  <h1 className={`text-4xl md:text-5xl lg:text-6xl font-bold ${textColor} mb-6 font-cairo leading-tight`}>
                    {getText(
                      websiteSettings?.heroTitleAr, 
                      websiteSettings?.heroTitleEn,
                      `اكتشف أفضل المنتجات في ${store?.name}`,
                      `Discover the Best at ${store?.name}`
                    )}
                  </h1>
                  
                  <p className={`text-lg md:text-xl ${textMuted} mb-8 font-cairo max-w-xl ${lang === 'ar' ? 'lg:ml-auto' : 'lg:mr-auto'} leading-relaxed`}>
                    {getText(
                      websiteSettings?.heroSubtitleAr,
                      websiteSettings?.heroSubtitleEn,
                      'نقدم لك تشكيلة واسعة من المنتجات عالية الجودة بأفضل الأسعار مع ضمان الجودة والتوصيل السريع',
                      'We offer a wide selection of high-quality products at the best prices with quality guarantee and fast delivery'
                    )}
                  </p>
                  
                  <div className="flex flex-wrap gap-4 justify-center lg:justify-start relative z-10">
                    {/* Primary Button - Links to products or custom URL */}
                    {websiteSettings?.heroButtonUrl ? (
                      <Link
                        href={websiteSettings.heroButtonUrl}
                        className="flex items-center gap-3 px-8 py-4 rounded-2xl text-white font-bold transition-all hover:-translate-y-1 shadow-xl cursor-pointer relative z-10"
                        style={{ 
                          background: `linear-gradient(135deg, ${primaryColor} 0%, ${secondaryColor} 100%)`,
                          boxShadow: `0 20px 40px ${primaryColor}40`
                        }}
                      >
                        <ShoppingBag className="h-5 w-5" />
                        <span className="font-cairo">
                          {getText(
                            websiteSettings?.heroButtonTextAr,
                            websiteSettings?.heroButtonTextEn,
                            'تسوق الآن',
                            'Shop Now'
                          )}
                        </span>
                      </Link>
                    ) : (
                      <button
                        onClick={() => setShowProducts(true)}
                        className="flex items-center gap-3 px-8 py-4 rounded-2xl text-white font-bold transition-all hover:-translate-y-1 shadow-xl cursor-pointer relative z-10"
                        style={{ 
                          background: `linear-gradient(135deg, ${primaryColor} 0%, ${secondaryColor} 100%)`,
                          boxShadow: `0 20px 40px ${primaryColor}40`
                        }}
                      >
                        <ShoppingBag className="h-5 w-5" />
                        <span className="font-cairo">
                          {getText(
                            websiteSettings?.heroButtonTextAr,
                            websiteSettings?.heroButtonTextEn,
                            'تسوق الآن',
                            'Shop Now'
                          )}
                        </span>
                      </button>
                    )}
                    
                    {/* Secondary Button - Contact or custom URL */}
                    {websiteSettings?.heroButton2Url ? (
                      <Link
                        href={websiteSettings.heroButton2Url}
                        className={`flex items-center gap-3 px-8 py-4 rounded-2xl font-medium transition-all hover:-translate-y-1 cursor-pointer relative z-10 ${
                          isDark 
                            ? 'bg-slate-800 hover:bg-slate-700 border border-slate-700 text-gray-300'
                            : 'bg-white hover:bg-gray-50 border border-gray-300 text-gray-700'
                        }`}
                      >
                        <MessageCircle className="h-5 w-5" />
                        <span className="font-cairo">
                          {getText(
                            websiteSettings?.heroButton2TextAr,
                            websiteSettings?.heroButton2TextEn,
                            'تواصل معنا',
                            'Contact Us'
                          )}
                        </span>
                      </Link>
                    ) : store?.whatsappNumber ? (
                      <a
                        href={getWhatsAppLink(lang === 'ar' ? 'مرحباً' : 'Hello')}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`flex items-center gap-3 px-8 py-4 rounded-2xl font-medium transition-all hover:-translate-y-1 cursor-pointer relative z-10 ${
                          isDark 
                            ? 'bg-slate-800 hover:bg-slate-700 border border-slate-700 text-gray-300'
                            : 'bg-white hover:bg-gray-50 border border-gray-300 text-gray-700'
                        }`}
                      >
                        <MessageCircle className="h-5 w-5" />
                        <span className="font-cairo">{lang === 'ar' ? 'تواصل معنا' : 'Contact Us'}</span>
                      </a>
                    ) : null}
                  </div>
                  
                  {/* Stats */}
                  <div className="grid grid-cols-3 gap-6 mt-12 pt-8 border-t" style={{ borderColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)' }}>
                    <div className="text-center">
                      <div className="text-3xl font-bold font-cairo" style={{ color: primaryColor }}>{products.length}+</div>
                      <div className={`text-sm ${textMuted} font-cairo`}>{lang === 'ar' ? 'منتج' : 'Products'}</div>
                    </div>
                    <div className="text-center">
                      <div className="text-3xl font-bold font-cairo" style={{ color: primaryColor }}>{categories.length}+</div>
                      <div className={`text-sm ${textMuted} font-cairo`}>{lang === 'ar' ? 'تصنيف' : 'Categories'}</div>
                    </div>
                    <div className="text-center">
                      <div className="text-3xl font-bold font-cairo" style={{ color: primaryColor }}>100%</div>
                      <div className={`text-sm ${textMuted} font-cairo`}>{lang === 'ar' ? 'رضا العملاء' : 'Satisfaction'}</div>
                    </div>
                  </div>
                </div>
                
                {/* Hero Image/Visual */}
                <div className="relative order-1 lg:order-2">
                  <div className="relative aspect-square max-w-lg mx-auto">
                    {/* Glow Effect */}
                    <div 
                      className="absolute inset-0 rounded-full blur-3xl opacity-30"
                      style={{ background: `radial-gradient(circle, ${primaryColor} 0%, transparent 70%)` }}
                    />
                    
                    {/* Hero Image or Default Visual - Products removed from here */}
                    {websiteSettings?.heroImage ? (
                      <Image
                        src={getImageUrl(websiteSettings.heroImage)}
                        alt="Hero"
                        fill
                        className="object-contain"
                      />
                    ) : (
                      <div 
                        className="w-full h-full rounded-3xl flex items-center justify-center"
                        style={{ backgroundColor: `${primaryColor}10` }}
                      >
                        <ShoppingBag className="h-32 w-32" style={{ color: `${primaryColor}40` }} />
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Trust Badges - Auto-scrolling Carousel */}
          <section className={`py-8 border-y ${isDark ? 'border-white/10 bg-slate-900/30' : 'border-gray-200 bg-gray-50/50'} overflow-hidden`}>
            <div className="w-full overflow-hidden relative">
              <div className="flex gap-6" style={{
                animation: `scroll-trust-badges ${trustBadges.length * 4}s linear infinite`,
                width: 'max-content',
                willChange: 'transform',
              }}>
                {/* Duplicate items multiple times for seamless infinite loop */}
                {[...trustBadges, ...trustBadges, ...trustBadges, ...trustBadges, ...trustBadges, ...trustBadges].map((badge, i) => (
                  <div 
                    key={i} 
                    className="flex items-center justify-center gap-3 flex-shrink-0 min-w-[200px] sm:min-w-[250px]"
                  >
                    <div 
                      className="w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0"
                      style={{ backgroundColor: `${primaryColor}15` }}
                    >
                      <badge.icon className="h-6 w-6" style={{ color: primaryColor }} />
                    </div>
                    <span className={`${textColor} font-medium font-cairo text-sm whitespace-nowrap`}>{badge.label}</span>
                  </div>
                ))}
              </div>
            </div>
            <style jsx global>{`
              @keyframes scroll-trust-badges {
                0% {
                  transform: translateX(0);
                }
                100% {
                  transform: translateX(calc(-1 * (200px + 24px) * ${trustBadges.length}));
                }
              }
              @media (min-width: 640px) {
                @keyframes scroll-trust-badges {
                  0% {
                    transform: translateX(0);
                  }
                  100% {
                    transform: translateX(calc(-1 * (250px + 24px) * ${trustBadges.length}));
                  }
                }
              }
            `}</style>
          </section>

          {/* Latest Products Section */}
          {latestProducts.length > 0 && (
            <section className="py-16 lg:py-24">
              <div className="container mx-auto px-4">
                {/* Section Header */}
                <div className="flex items-center justify-between mb-10">
                  <div>
                    <div 
                      className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-medium mb-3"
                      style={{ backgroundColor: `${accentColor}20`, color: accentColor }}
                    >
                      <TrendingUp className="h-3 w-3" />
                      <span className="font-cairo">{lang === 'ar' ? 'جديد' : 'New'}</span>
                    </div>
                    <h2 className={`text-3xl font-bold ${textColor} font-cairo`}>
                      {lang === 'ar' ? 'أحدث المنتجات' : 'Latest Products'}
                    </h2>
                    <p className={`${textMuted} font-cairo mt-2`}>
                      {lang === 'ar' ? 'اكتشف أحدث الإضافات لمجموعتنا' : 'Discover our latest additions'}
                    </p>
                  </div>
                  <button
                    onClick={() => setShowProducts(true)}
                    className="hidden md:flex items-center gap-2 font-cairo text-sm transition-colors"
                    style={{ color: primaryColor }}
                  >
                    {lang === 'ar' ? 'عرض الكل' : 'View All'}
                    {lang === 'ar' ? <ChevronLeft className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                  </button>
                </div>

                {/* Products Grid */}
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 md:gap-6">
                  {latestProducts.map((product) => (
                    <Link
                      key={product.id}
                      href={`/catalog/${slug}/${product.id}`}
                      className={`group ${cardBg} backdrop-blur-sm border rounded-2xl overflow-hidden transition-all hover:-translate-y-2`}
                      style={{ '--hover-shadow': `0 20px 40px ${primaryColor}20` } as any}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.borderColor = `${primaryColor}50`;
                        e.currentTarget.style.boxShadow = `0 20px 40px ${primaryColor}20`;
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.borderColor = '';
                        e.currentTarget.style.boxShadow = '';
                      }}
                    >
                      <div className={`aspect-square relative overflow-hidden ${isDark ? 'bg-slate-800' : 'bg-gray-100'}`}>
                        <Image
                          src={getImageUrl(product.image)}
                          alt={product.title}
                          fill
                          className="object-cover group-hover:scale-110 transition-transform duration-500"
                          loading="lazy"
                        />
                        {!product.inStock && (
                          <div className="absolute inset-0 bg-black/60 flex items-center justify-center">
                            <span className="px-3 py-1.5 bg-red-500/90 rounded-lg text-white text-sm font-cairo">
                              {lang === 'ar' ? 'نفذ المخزون' : 'Out of Stock'}
                            </span>
                          </div>
                        )}
                        {/* New Badge */}
                        <span 
                          className="absolute top-3 right-3 px-2 py-1 rounded-lg text-xs text-white font-cairo"
                          style={{ backgroundColor: accentColor }}
                        >
                          {lang === 'ar' ? 'جديد' : 'New'}
                        </span>
                      </div>
                      <div className="p-4">
                        <h3 className={`font-bold ${textColor} text-sm line-clamp-2 mb-2 font-cairo group-hover:text-opacity-80 transition-colors`}>
                          {product.title}
                        </h3>
                        <div className="flex items-center justify-between">
                          <p className="text-lg font-bold font-cairo" style={{ color: primaryColor }}>
                            {formatPrice(product.price, product.currency)}
                          </p>
                          <div 
                            className="w-8 h-8 rounded-full flex items-center justify-center transition-colors"
                            style={{ backgroundColor: `${primaryColor}20` }}
                          >
                            {lang === 'ar' ? 
                              <ChevronLeft className="h-4 w-4" style={{ color: primaryColor }} /> :
                              <ChevronRight className="h-4 w-4" style={{ color: primaryColor }} />
                            }
                          </div>
                        </div>
                      </div>
                    </Link>
                  ))}
                </div>

                {/* Mobile View All Button */}
                <div className="mt-8 text-center md:hidden">
                  <button
                    onClick={() => setShowProducts(true)}
                    className="inline-flex items-center gap-2 px-6 py-3 rounded-xl font-cairo text-sm transition-all"
                    style={{ 
                      backgroundColor: `${primaryColor}20`,
                      color: primaryColor
                    }}
                  >
                    {lang === 'ar' ? 'عرض كل المنتجات' : 'View All Products'}
                    {lang === 'ar' ? <ChevronLeft className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            </section>
          )}

          {/* Categories Section */}
          {categories.length > 0 && (
            <section className={`py-16 ${isDark ? 'bg-slate-900/30' : 'bg-gray-50/50'}`}>
              <div className="container mx-auto px-4">
                <div className="text-center mb-10">
                  <h2 className={`text-3xl font-bold ${textColor} font-cairo mb-4`}>
                    {lang === 'ar' ? 'تصفح حسب التصنيف' : 'Browse by Category'}
                  </h2>
                  <p className={`${textMuted} font-cairo max-w-2xl mx-auto`}>
                    {lang === 'ar' ? 'اختر التصنيف المناسب للعثور على ما تبحث عنه' : 'Choose the right category to find what you are looking for'}
                  </p>
                </div>
                
                <div className="flex flex-wrap justify-center gap-3">
                  {categories.map((cat, i) => {
                    const CategoryIcon = getCategoryIcon(cat);
                    return (
                      <button
                        key={cat}
                        onClick={() => {
                          setSelectedCategory(cat);
                          setShowProducts(true);
                        }}
                        className={`flex items-center gap-2 px-6 py-3 rounded-2xl font-medium transition-all hover:-translate-y-1 font-cairo ${
                          isDark ? 'bg-slate-800/80 hover:bg-slate-700' : 'bg-white hover:bg-gray-50'
                        } border ${isDark ? 'border-slate-700' : 'border-gray-200'}`}
                        style={{
                          animationDelay: `${i * 50}ms`,
                        }}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.borderColor = primaryColor;
                          e.currentTarget.style.color = primaryColor;
                          e.currentTarget.style.boxShadow = `0 10px 30px ${primaryColor}20`;
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.borderColor = '';
                          e.currentTarget.style.color = '';
                          e.currentTarget.style.boxShadow = '';
                        }}
                      >
                        <CategoryIcon className="h-5 w-5" style={{ color: primaryColor }} />
                        <span className={textColor}>{cat}</span>
                        <span className={`${textMuted} ml-2 text-sm`}>
                          ({products.filter(p => p.category === cat).length})
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>
          )}

          {/* Features Section */}
          <section className="py-16 lg:py-24">
            <div className="container mx-auto px-4">
              <div className="text-center mb-12">
                <h2 className={`text-3xl font-bold ${textColor} font-cairo mb-4`}>
                  {lang === 'ar' ? 'لماذا تختارنا؟' : 'Why Choose Us?'}
                </h2>
                <p className={`${textMuted} font-cairo max-w-2xl mx-auto`}>
                  {lang === 'ar' ? 'نقدم لك تجربة تسوق فريدة ومميزة' : 'We offer you a unique and exceptional shopping experience'}
                </p>
              </div>
              
              <div className="grid md:grid-cols-3 gap-6 lg:gap-8">
                {features.map((feature, i) => {
                  const FeatureIcon = getFeatureIcon(feature.icon);
                  return (
                    <div
                      key={i}
                      className={`${cardBg} border rounded-3xl p-8 text-center transition-all hover:-translate-y-2`}
                      style={{ '--hover-shadow': `0 20px 40px ${primaryColor}15` } as any}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.boxShadow = `0 20px 40px ${primaryColor}15`;
                        e.currentTarget.style.borderColor = `${primaryColor}30`;
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.boxShadow = '';
                        e.currentTarget.style.borderColor = '';
                      }}
                    >
                      <div 
                        className="w-16 h-16 rounded-2xl flex items-center justify-center mx-auto mb-6"
                        style={{ 
                          background: `linear-gradient(135deg, ${primaryColor}20 0%, ${secondaryColor}20 100%)` 
                        }}
                      >
                        <FeatureIcon className="h-8 w-8" style={{ color: primaryColor }} />
                      </div>
                      <h3 className={`text-xl font-bold ${textColor} mb-3 font-cairo`}>
                        {lang === 'ar' ? feature.titleAr : feature.titleEn}
                      </h3>
                      <p className={`${textMuted} font-cairo`}>
                        {lang === 'ar' ? feature.descriptionAr : feature.descriptionEn}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* CTA Section */}
          <section className="py-16 lg:py-24">
            <div className="container mx-auto px-4">
              <div 
                className="relative rounded-3xl overflow-hidden p-8 md:p-16 text-center"
                style={{ 
                  background: `linear-gradient(135deg, ${primaryColor} 0%, ${secondaryColor} 100%)`
                }}
              >
                {/* Pattern Overlay */}
                <div className="absolute inset-0 opacity-10">
                  <div className="absolute inset-0" style={{ 
                    backgroundImage: `radial-gradient(white 1px, transparent 1px)`,
                    backgroundSize: '30px 30px'
                  }} />
                </div>
                
                <div className="relative z-10">
                  <h2 className="text-3xl md:text-4xl font-bold text-white mb-4 font-cairo">
                    {getText(
                      websiteSettings?.ctaTitleAr,
                      websiteSettings?.ctaTitleEn,
                      'هل أنت مستعد للتسوق؟',
                      'Ready to Shop?'
                    )}
                  </h2>
                  <p className="text-white/80 text-lg mb-8 font-cairo max-w-2xl mx-auto">
                    {getText(
                      websiteSettings?.ctaSubtitleAr,
                      websiteSettings?.ctaSubtitleEn,
                      'اكتشف منتجاتنا الآن واستمتع بتجربة تسوق فريدة مع ضمان الجودة والتوصيل السريع',
                      'Discover our products now and enjoy a unique shopping experience with quality guarantee and fast delivery'
                    )}
                  </p>
                  <div className="flex flex-wrap gap-4 justify-center">
                    <button
                      onClick={() => setShowProducts(true)}
                      className="flex items-center gap-3 px-8 py-4 bg-white rounded-2xl font-bold transition-all hover:-translate-y-1"
                      style={{ color: primaryColor }}
                    >
                      <ShoppingBag className="h-5 w-5" />
                      <span className="font-cairo">{lang === 'ar' ? 'تصفح المنتجات' : 'Browse Products'}</span>
                    </button>
                    {store?.whatsappNumber && (
                      <a
                        href={getWhatsAppLink(lang === 'ar' ? 'مرحباً' : 'Hello')}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-3 px-8 py-4 bg-white/10 border border-white/30 text-white rounded-2xl font-medium transition-all hover:-translate-y-1"
                      >
                        <MessageCircle className="h-5 w-5" />
                        <span className="font-cairo">{lang === 'ar' ? 'واتساب' : 'WhatsApp'}</span>
                      </a>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </section>
        </main>
      ) : (
        /* ===== PRODUCTS PAGE ===== */
        <main className="container mx-auto px-4 py-6 relative z-10">
          {/* Back Button */}
          <button
            onClick={() => {
              setShowProducts(false);
              setSelectedCategory(null);
              setSearch('');
            }}
            className={`flex items-center gap-2 mb-6 ${textMuted} hover:${textColor} transition-colors font-cairo`}
          >
            {lang === 'ar' ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
            <span>{lang === 'ar' ? 'العودة للرئيسية' : 'Back to Home'}</span>
          </button>
          
          {/* Search & Filters */}
          <div className="mb-8">
            <div className="flex flex-col lg:flex-row gap-4 items-start lg:items-center justify-between mb-6">
              <div className="relative w-full lg:w-96">
                <Search className={`absolute ${lang === 'ar' ? 'right-4' : 'left-4'} top-1/2 -translate-y-1/2 h-5 w-5 ${textMuted}`} />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={lang === 'ar' ? 'ابحث عن منتج...' : 'Search products...'}
                  className={`w-full ${lang === 'ar' ? 'pr-12 pl-4' : 'pl-12 pr-4'} py-3.5 ${inputBg} backdrop-blur-sm border rounded-2xl ${textColor} placeholder:${textMuted} focus:outline-none focus:ring-2 transition-all font-cairo`}
                  style={{ '--tw-ring-color': `${primaryColor}50` } as any}
                />
              </div>

              <div className="flex items-center gap-3">
                <button
                  onClick={() => setShowFilters(!showFilters)}
                  className={`flex items-center gap-2 px-4 py-2.5 rounded-xl border transition-all`}
                  style={showFilters ? { backgroundColor: `${primaryColor}20`, borderColor: `${primaryColor}50`, color: primaryColor } : undefined}
                >
                  <Filter className="h-4 w-4" />
                  <span className="font-cairo text-sm">{lang === 'ar' ? 'تصفية' : 'Filter'}</span>
                </button>
                
                <div className={`flex items-center ${cardBg} border rounded-xl p-1`}>
                  <button
                    onClick={() => setViewMode('grid')}
                    className={`p-2 rounded-lg transition-all`}
                    style={viewMode === 'grid' ? { backgroundColor: primaryColor, color: 'white' } : undefined}
                  >
                    <Grid3X3 className={`h-4 w-4 ${viewMode !== 'grid' ? textMuted : ''}`} />
                  </button>
                  <button
                    onClick={() => setViewMode('list')}
                    className={`p-2 rounded-lg transition-all`}
                    style={viewMode === 'list' ? { backgroundColor: primaryColor, color: 'white' } : undefined}
                  >
                    <List className={`h-4 w-4 ${viewMode !== 'list' ? textMuted : ''}`} />
                  </button>
                </div>
              </div>
            </div>

            {/* Filters Panel */}
            {showFilters && (
              <div className={`${cardBg} backdrop-blur-sm border rounded-2xl p-4 mb-4`}>
                <div className="grid md:grid-cols-2 gap-4">
                  {/* Category Filter */}
                  <div>
                    <label className={`block ${textColor} font-medium mb-2 font-cairo text-sm`}>
                      {lang === 'ar' ? 'التصنيف' : 'Category'}
                    </label>
                    <select
                      value={selectedCategory || ''}
                      onChange={(e) => setSelectedCategory(e.target.value || null)}
                      className={`w-full ${inputBg} border rounded-xl px-4 py-2.5 ${textColor} focus:outline-none focus:ring-2 transition-all font-cairo text-sm`}
                      style={{ '--tw-ring-color': `${primaryColor}50` } as any}
                    >
                      <option value="">{lang === 'ar' ? 'جميع التصنيفات' : 'All Categories'}</option>
                      {categories.map((cat) => (
                        <option key={cat} value={cat}>{cat}</option>
                      ))}
                    </select>
                  </div>

                  {/* Price Filter */}
                  <div>
                    <label className={`block ${textColor} font-medium mb-2 font-cairo text-sm`}>
                      {lang === 'ar' ? 'نطاق السعر' : 'Price Range'}
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        placeholder={lang === 'ar' ? 'من' : 'Min'}
                        value={priceRange?.min || ''}
                        onChange={(e) => {
                          const min = e.target.value ? Number(e.target.value) : 0;
                          const maxPrice = products.length > 0 ? Math.max(...products.map(p => Number(p.price))) : 10000;
                          setPriceRange(prev => ({ min, max: prev?.max || maxPrice }));
                        }}
                        className={`flex-1 ${inputBg} border rounded-xl px-3 py-2 ${textColor} focus:outline-none focus:ring-2 transition-all font-cairo text-sm`}
                        style={{ '--tw-ring-color': `${primaryColor}50` } as any}
                      />
                      <span className={textMuted}>-</span>
                      <input
                        type="number"
                        placeholder={lang === 'ar' ? 'إلى' : 'Max'}
                        value={priceRange?.max || ''}
                        onChange={(e) => {
                          const maxPrice = products.length > 0 ? Math.max(...products.map(p => Number(p.price))) : 10000;
                          const max = e.target.value ? Number(e.target.value) : maxPrice;
                          setPriceRange(prev => ({ min: prev?.min || 0, max }));
                        }}
                        className={`flex-1 ${inputBg} border rounded-xl px-3 py-2 ${textColor} focus:outline-none focus:ring-2 transition-all font-cairo text-sm`}
                        style={{ '--tw-ring-color': `${primaryColor}50` } as any}
                      />
                      {priceRange && (
                        <button
                          onClick={() => setPriceRange(null)}
                          className={`px-3 py-2 ${isDark ? 'bg-slate-700 hover:bg-slate-600' : 'bg-gray-200 hover:bg-gray-300'} rounded-xl transition-all`}
                        >
                          <X className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Categories */}
            {categories.length > 0 && (
              <div className="flex flex-wrap gap-2 mb-4">
                <button
                  onClick={() => setSelectedCategory(null)}
                  className={`px-4 py-2 rounded-xl text-sm font-medium transition-all font-cairo text-white`}
                  style={selectedCategory === null ? { 
                    background: `linear-gradient(135deg, ${primaryColor} 0%, ${secondaryColor} 100%)`,
                  } : {
                    backgroundColor: isDark ? 'rgb(51 65 85 / 0.5)' : 'white',
                    color: isDark ? 'rgb(156 163 175)' : 'rgb(75 85 99)',
                    border: `1px solid ${isDark ? 'rgb(71 85 105 / 0.5)' : 'rgb(209 213 219)'}`
                  }}
                >
                  {lang === 'ar' ? 'جميع المنتجات' : 'All Products'}
                </button>
                {categories.map((cat) => (
                  <button
                    key={cat}
                    onClick={() => setSelectedCategory(cat)}
                    className={`px-4 py-2 rounded-xl text-sm font-medium transition-all font-cairo`}
                    style={selectedCategory === cat ? { 
                      background: `linear-gradient(135deg, ${primaryColor} 0%, ${secondaryColor} 100%)`,
                      color: 'white'
                    } : {
                      backgroundColor: isDark ? 'rgb(51 65 85 / 0.5)' : 'white',
                      color: isDark ? 'rgb(156 163 175)' : 'rgb(75 85 99)',
                      border: `1px solid ${isDark ? 'rgb(71 85 105 / 0.5)' : 'rgb(209 213 219)'}`
                    }}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            )}

            <p className={`${textMuted} text-sm font-cairo`}>
              {lang === 'ar' 
                ? `عرض ${filteredProducts.length} منتج`
                : `Showing ${filteredProducts.length} products`
              }
            </p>
          </div>

          {/* Products */}
          {filteredProducts.length === 0 ? (
            <div className="text-center py-20">
              <div className={`w-24 h-24 ${cardBg} rounded-full flex items-center justify-center mx-auto mb-6`}>
                <ShoppingBag className={`h-12 w-12 ${textMuted}`} />
              </div>
              <h3 className={`text-xl font-bold ${textColor} mb-2 font-cairo`}>
                {lang === 'ar' ? 'لا توجد منتجات' : 'No Products Found'}
              </h3>
              <p className={`${textMuted} font-cairo`}>
                {lang === 'ar' ? 'لم يتم العثور على منتجات مطابقة لبحثك' : 'No products match your search'}
              </p>
            </div>
          ) : viewMode === 'grid' ? (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 md:gap-6">
              {filteredProducts.map((product) => (
                <Link
                  key={product.id}
                  href={`/catalog/${slug}/${product.id}`}
                  className={`group ${cardBg} backdrop-blur-sm border rounded-2xl overflow-hidden transition-all hover:-translate-y-1`}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.borderColor = `${primaryColor}50`;
                    e.currentTarget.style.boxShadow = `0 20px 40px ${primaryColor}20`;
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.borderColor = '';
                    e.currentTarget.style.boxShadow = '';
                  }}
                >
                  <div className={`aspect-square relative overflow-hidden ${isDark ? 'bg-slate-800' : 'bg-gray-100'}`}>
                    <Image
                      src={getImageUrl(product.image)}
                      alt={product.title}
                      fill
                      className="object-cover group-hover:scale-105 transition-transform duration-500"
                      loading="lazy"
                    />
                    {!product.inStock && (
                      <div className="absolute inset-0 bg-black/70 flex items-center justify-center">
                        <span className="px-3 py-1.5 bg-red-500/90 rounded-lg text-white text-sm font-cairo">
                          {lang === 'ar' ? 'نفذ المخزون' : 'Out of Stock'}
                        </span>
                      </div>
                    )}
                    {product.category && (
                      <span 
                        className={`absolute top-3 ${lang === 'ar' ? 'right-3' : 'left-3'} px-2.5 py-1 ${isDark ? 'bg-slate-900/80' : 'bg-white/90'} backdrop-blur-sm rounded-lg text-xs font-cairo`}
                        style={{ color: primaryColor }}
                      >
                        {product.category}
                      </span>
                    )}
                  </div>
                  <div className="p-4">
                    <h3 className={`font-bold ${textColor} text-sm line-clamp-2 mb-2 font-cairo`}>
                      {product.title}
                    </h3>
                    <div className="flex items-center justify-between">
                      <p className="text-lg font-bold font-cairo" style={{ color: primaryColor }}>
                        {formatPrice(product.price, product.currency)}
                      </p>
                      {lang === 'ar' ? 
                        <ChevronLeft className={`h-5 w-5 ${textMuted}`} /> :
                        <ChevronRight className={`h-5 w-5 ${textMuted}`} />
                      }
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <div className="space-y-4">
              {filteredProducts.map((product) => (
                <Link
                  key={product.id}
                  href={`/catalog/${slug}/${product.id}`}
                  className={`group flex gap-4 ${cardBg} backdrop-blur-sm border rounded-2xl overflow-hidden transition-all p-4`}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.borderColor = `${primaryColor}50`;
                    e.currentTarget.style.boxShadow = `0 20px 40px ${primaryColor}20`;
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.borderColor = '';
                    e.currentTarget.style.boxShadow = '';
                  }}
                >
                  <div className={`w-24 h-24 md:w-32 md:h-32 relative flex-shrink-0 rounded-xl overflow-hidden ${isDark ? 'bg-slate-800' : 'bg-gray-100'}`}>
                    <Image
                      src={getImageUrl(product.image)}
                      alt={product.title}
                      fill
                      className="object-cover group-hover:scale-105 transition-transform duration-500"
                      loading="lazy"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        {product.category && (
                          <span 
                            className="inline-block px-2 py-0.5 rounded text-xs mb-2 font-cairo"
                            style={{ backgroundColor: `${primaryColor}20`, color: primaryColor }}
                          >
                            {product.category}
                          </span>
                        )}
                        <h3 className={`font-bold ${textColor} line-clamp-2 mb-1 font-cairo`}>
                          {product.title}
                        </h3>
                        {product.description && (
                          <p className={`text-sm ${textMuted} line-clamp-2 font-cairo`}>{product.description}</p>
                        )}
                      </div>
                      {lang === 'ar' ? 
                        <ChevronLeft className={`h-5 w-5 ${textMuted} flex-shrink-0`} /> :
                        <ChevronRight className={`h-5 w-5 ${textMuted} flex-shrink-0`} />
                      }
                    </div>
                    <div className="flex items-center justify-between mt-3">
                      <p className="text-lg font-bold font-cairo" style={{ color: primaryColor }}>
                        {formatPrice(product.price, product.currency)}
                      </p>
                      {!product.inStock && (
                        <span className="px-2.5 py-1 bg-red-500/20 rounded-lg text-xs text-red-400 font-cairo">
                          {lang === 'ar' ? 'نفذ المخزون' : 'Out of Stock'}
                        </span>
                      )}
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </main>
      )}

      {/* Footer */}
      <WebsiteFooter
        store={store}
        websiteSettings={websiteSettings}
        primaryColor={primaryColor}
        secondaryColor={secondaryColor}
        isDark={isDark}
        lang={lang}
        getImageUrl={getImageUrl}
        showProducts={showProducts}
        setShowProducts={setShowProducts}
      />

      {/* AI Chatbot */}
      {store && (
        <AIChatbot
          companySlug={slug}
          companyName={store.name}
          companyLogo={store.logo}
          primaryColor={primaryColor}
          secondaryColor={secondaryColor}
        />
      )}

      {/* Cart Drawer */}
      <CartDrawer
        primaryColor={primaryColor}
        secondaryColor={secondaryColor}
        isDark={isDark}
        lang={lang}
        onCheckout={() => setShowCheckoutModal(true)}
        getImageUrl={getImageUrl}
      />

      {/* Checkout Modal */}
      <CartCheckoutModal
        isOpen={showCheckoutModal}
        onClose={() => setShowCheckoutModal(false)}
        primaryColor={primaryColor}
        secondaryColor={secondaryColor}
        isDark={isDark}
        lang={lang}
        storeSlug={slug}
        storeHideCodWhenAddOns={store?.hideCodWhenAddOns}
        getImageUrl={getImageUrl}
        shippingSettings={shippingSettings}
      />
    </div>
  );
}
