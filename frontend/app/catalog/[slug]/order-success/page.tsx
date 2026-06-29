'use client';

import { useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';
import { 
  CheckCircle, 
  Package, 
  Truck, 
  Phone, 
  MapPin,
  ArrowRight,
  ShoppingBag,
  Receipt
} from 'lucide-react';

interface OrderItem {
  productId: string;
  name: string;
  price: number;
  basePrice: number;
  quantity: number;
  image: string | null;
  currency: string;
  lineTotal: number;
  selectedExtras?: { name: string; price: number }[];
}

interface OrderData {
  id: string;
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  customerAddress: string | null;
  items: OrderItem[];
  subtotal: number;
  shipping: number;
  tax: number;
  total: number;
  status: string;
  createdAt: string;
}

interface Store {
  name: string;
  logo: string;
  phone: string;
  email?: string;
}

interface WebsiteSettings {
  primaryColor: string;
  secondaryColor: string;
  themeMode: string;
}

export default function OrderSuccessPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const slug = params?.slug as string;
  const orderId = searchParams?.get('orderId');
  
  const [loading, setLoading] = useState(true);
  const [order, setOrder] = useState<OrderData | null>(null);
  const [store, setStore] = useState<Store | null>(null);
  const [websiteSettings, setWebsiteSettings] = useState<WebsiteSettings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [iframeUrl, setIframeUrl] = useState<string | null>(null);

  const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://workflow.anmka.com/chatbot-api';
  const useIframeParam = searchParams?.get('useIframe') === 'true';

  useEffect(() => {
    if (useIframeParam && typeof window !== 'undefined') {
      try {
        const stored = sessionStorage.getItem('fawaterakIframeConfig');
        if (stored) {
          const parsed = JSON.parse(stored) as { url?: string };
          if (parsed?.url) setIframeUrl(parsed.url);
        }
      } catch {
        /* ignore */
      }
    }
  }, [useIframeParam]);

  // Dynamic colors from website settings
  const primaryColor = websiteSettings?.primaryColor || '#10B981';
  const secondaryColor = websiteSettings?.secondaryColor || '#3B82F6';
  const isDark = websiteSettings?.themeMode !== 'light';

  // Theme-based classes
  const bgGradient = isDark 
    ? 'bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-950' 
    : 'bg-gradient-to-br from-gray-50 via-white to-gray-100';
  const textColor = isDark ? 'text-white' : 'text-gray-900';
  const textMuted = isDark ? 'text-gray-400' : 'text-gray-600';
  const cardBg = isDark ? 'bg-slate-900/50' : 'bg-white/80';
  const cardBorder = isDark ? 'border-slate-700/50' : 'border-gray-200';

  useEffect(() => {
    const fetchOrderDetails = async () => {
      if (!orderId) {
        setError('رقم الطلب غير موجود');
        setLoading(false);
        return;
      }

      try {
        // Fetch website settings
        const settingsResponse = await fetch(`${API_URL}/api/v1/website/public/${slug}`);
        const settingsData = await settingsResponse.json();
        if (settingsData.success && settingsData.data?.settings) {
          setWebsiteSettings(settingsData.data.settings);
        }

        // Fetch order details
        const response = await fetch(`${API_URL}/api/v1/orders/public/${orderId}?slug=${slug}`);
        const data = await response.json();
        
        if (data.success) {
          const orderData = data.data;
          
          // Parse items if it's a string
          if (typeof orderData.items === 'string') {
            orderData.items = JSON.parse(orderData.items);
          }
          
          setOrder(orderData);
          setStore(data.data.store || null);
        } else {
          setError(data.error?.message || 'لم يتم العثور على الطلب');
        }
      } catch (err) {
        console.error('Error fetching order:', err);
        setError('فشل في تحميل تفاصيل الطلب');
      } finally {
        setLoading(false);
      }
    };

    fetchOrderDetails();
  }, [orderId, slug, API_URL]);

  const getImageUrl = (image: string | null) => {
    if (!image) return '/logo.png';
    if (image.startsWith('http')) return image;
    return `${API_URL}${image.startsWith('/') ? '' : '/'}${image}`;
  };

  const formatPrice = (price: number, currency: string = 'EGP') => {
    return new Intl.NumberFormat('ar-EG', {
      style: 'decimal',
      minimumFractionDigits: 0,
      maximumFractionDigits: 2
    }).format(price) + ' ' + currency;
  };

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleString('ar-EG', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  if (loading) {
    return (
      <div className={`min-h-screen ${bgGradient} flex items-center justify-center`}>
        <div className="text-center">
          <div 
            className="w-16 h-16 border-4 rounded-full animate-spin mx-auto mb-4"
            style={{ 
              borderColor: `${primaryColor}30`,
              borderTopColor: primaryColor
            }}
          ></div>
          <p className={`${textMuted} font-cairo`}>جاري تحميل تفاصيل الطلب...</p>
        </div>
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className={`min-h-screen ${bgGradient} flex items-center justify-center p-4`}>
        <div className={`${cardBg} backdrop-blur-xl border ${cardBorder} rounded-3xl p-8 max-w-md text-center shadow-2xl`}>
          <div className="w-20 h-20 bg-red-500/20 rounded-full flex items-center justify-center mx-auto mb-6">
            <Package className="h-10 w-10 text-red-400" />
          </div>
          <h2 className={`text-2xl font-bold ${textColor} mb-3 font-cairo`}>خطأ في الطلب</h2>
          <p className={`${textMuted} font-cairo mb-6`}>{error || 'لم يتم العثور على الطلب'}</p>
          <Link
            href={`/catalog/${slug}`}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl text-white font-medium transition-all"
            style={{ backgroundColor: primaryColor }}
          >
            <ArrowRight className="h-5 w-5" />
            <span className="font-cairo">العودة للكتالوج</span>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className={`min-h-screen ${bgGradient}`} dir="rtl">
      {/* Decorative Background */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none">
        <div 
          className="absolute top-0 left-1/4 w-96 h-96 rounded-full blur-3xl opacity-60" 
          style={{ backgroundColor: `${primaryColor}20` }}
        />
        <div 
          className="absolute bottom-0 right-1/4 w-96 h-96 rounded-full blur-3xl opacity-60" 
          style={{ backgroundColor: `${secondaryColor}20` }}
        />
        <div 
          className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] rounded-full blur-3xl opacity-30" 
          style={{ backgroundColor: `${primaryColor}10` }}
        />
        
        {/* Animated confetti dots */}
        {[...Array(20)].map((_, i) => (
          <div
            key={i}
            className="absolute animate-pulse rounded-full"
            style={{
              width: Math.random() * 10 + 5,
              height: Math.random() * 10 + 5,
              backgroundColor: i % 2 === 0 ? primaryColor : secondaryColor,
              opacity: 0.3,
              left: `${Math.random() * 100}%`,
              top: `${Math.random() * 100}%`,
              animationDelay: `${Math.random() * 2}s`,
              animationDuration: `${Math.random() * 2 + 2}s`,
            }}
          />
        ))}
      </div>

      {/* Header */}
      <header className={`sticky top-0 z-50 backdrop-blur-xl ${isDark ? 'bg-slate-900/70 border-white/10' : 'bg-white/70 border-gray-200'} border-b`}>
        <div className="container mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <Link
              href={`/catalog/${slug}`}
              className={`flex items-center gap-2 ${textMuted} hover:opacity-80 transition-colors`}
            >
              <ArrowRight className="h-5 w-5" />
              <span className="font-cairo text-sm">العودة للكتالوج</span>
            </Link>
            
            {store?.logo && (
              <div className="flex items-center gap-3">
                <span className={`text-sm font-bold ${textColor} font-cairo hidden sm:inline`}>{store.name}</span>
                <div 
                  className="relative w-10 h-10 rounded-lg overflow-hidden ring-2"
                  style={{ boxShadow: `0 0 0 2px ${primaryColor}50` }}
                >
                  <Image
                    src={getImageUrl(store.logo)}
                    alt={store.name}
                    fill
                    className="object-cover"
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-8 relative z-10">
        <div className="max-w-2xl mx-auto">
          {/* Paymob / Fawaterak iframe: complete payment */}
          {iframeUrl && (
            <div className={`${cardBg} border ${cardBorder} rounded-2xl overflow-hidden mb-6`}>
              <div className="px-4 py-3 border-b" style={{ borderColor: `${primaryColor}30` }}>
                <p className={`${textColor} font-cairo font-medium`}>أكمل الدفع أدناه</p>
              </div>
              <div className="relative w-full" style={{ minHeight: '380px' }}>
                <iframe
                  title="Payment"
                  src={iframeUrl}
                  className="w-full border-0"
                  style={{ minHeight: '380px', height: '380px' }}
                  sandbox="allow-same-origin allow-scripts allow-forms allow-popups"
                />
              </div>
            </div>
          )}

          {/* Success Animation */}
          <div className="text-center mb-8">
            {/* Success Icon with animated ring */}
            <div className="relative w-28 h-28 mx-auto mb-6">
              <div 
                className="absolute inset-0 rounded-full animate-ping opacity-30"
                style={{ backgroundColor: primaryColor }}
              />
              <div 
                className="relative w-28 h-28 rounded-full flex items-center justify-center"
                style={{ 
                  background: `linear-gradient(135deg, ${primaryColor} 0%, ${secondaryColor} 100%)`,
                  boxShadow: `0 20px 40px ${primaryColor}40`
                }}
              >
                <CheckCircle className="h-14 w-14 text-white" />
              </div>
            </div>
            
            <h1 
              className={`text-3xl lg:text-4xl font-bold mb-4 font-cairo`}
              style={{ 
                background: `linear-gradient(135deg, ${primaryColor} 0%, ${secondaryColor} 100%)`,
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
                backgroundClip: 'text',
              }}
            >
              تم إتمام الطلب بنجاح! 🎉
            </h1>
            <p className={`${textMuted} font-cairo text-lg`}>
              شكراً لك! سيتم التواصل معك قريباً لتأكيد الطلب
            </p>
          </div>

          {/* Order Info Card */}
          <div className={`${cardBg} backdrop-blur-sm border ${cardBorder} rounded-3xl overflow-hidden mb-6`}>
            {/* Order Number Header */}
            <div 
              className="px-6 py-4 border-b"
              style={{ 
                backgroundColor: `${primaryColor}15`,
                borderColor: `${primaryColor}30`
              }}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <Receipt className="h-6 w-6" style={{ color: primaryColor }} />
                  <span className={`${textColor} font-bold font-cairo`}>رقم الطلب</span>
                </div>
                <span className="font-bold font-mono text-lg" style={{ color: primaryColor }}>{order.orderNumber}</span>
              </div>
            </div>

            {/* Customer Info */}
            <div className={`p-6 border-b ${cardBorder}`}>
              <h3 className={`${textColor} font-bold mb-4 font-cairo flex items-center gap-2`}>
                <Phone className="h-5 w-5" style={{ color: primaryColor }} />
                معلومات العميل
              </h3>
              <div className={`space-y-2 ${isDark ? 'text-gray-300' : 'text-gray-700'} font-cairo`}>
                <p><span className="text-gray-500">الاسم:</span> {order.customerName}</p>
                <p><span className="text-gray-500">رقم الهاتف:</span> {order.customerPhone}</p>
                {order.customerAddress && (
                  <p className="flex items-start gap-2">
                    <span className="text-gray-500">العنوان:</span>
                    <span>{order.customerAddress}</span>
                  </p>
                )}
              </div>
            </div>

            {/* Order Items */}
            <div className={`p-6 border-b ${cardBorder}`}>
              <h3 className={`${textColor} font-bold mb-4 font-cairo flex items-center gap-2`}>
                <Package className="h-5 w-5" style={{ color: primaryColor }} />
                المنتجات
              </h3>
              <div className="space-y-4">
                {order.items.map((item, index) => (
                  <div 
                    key={index} 
                    className={`flex gap-4 items-start rounded-xl p-4 ${isDark ? 'bg-slate-800/50' : 'bg-gray-50'}`}
                  >
                    {/* Product Image */}
                    <div className={`relative w-20 h-20 flex-shrink-0 rounded-lg overflow-hidden ${isDark ? 'bg-slate-700' : 'bg-gray-200'}`}>
                      <Image
                        src={getImageUrl(item.image)}
                        alt={item.name}
                        fill
                        className="object-cover"
                      />
                    </div>
                    
                    {/* Product Details */}
                    <div className="flex-1 min-w-0">
                      <h4 className={`${textColor} font-bold font-cairo truncate`}>{item.name}</h4>
                      <div className={`${textMuted} text-sm font-cairo mt-1`}>
                        <span>الكمية: {item.quantity}</span>
                        <span className="mx-2">×</span>
                        <span>{formatPrice(item.price, item.currency)}</span>
                      </div>
                      
                      {/* Extra Features */}
                      {item.selectedExtras && item.selectedExtras.length > 0 && (
                        <div className="mt-2 text-xs text-gray-500 font-cairo">
                          <span>الإضافات: </span>
                          {item.selectedExtras.map((extra, i) => (
                            <span key={i}>
                              {extra.name} (+{formatPrice(extra.price)})
                              {i < item.selectedExtras!.length - 1 ? '، ' : ''}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    
                    {/* Line Total */}
                    <div className="font-bold font-cairo whitespace-nowrap" style={{ color: primaryColor }}>
                      {formatPrice(item.lineTotal, item.currency)}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Order Summary */}
            <div className="p-6">
              <h3 className={`${textColor} font-bold mb-4 font-cairo flex items-center gap-2`}>
                <Truck className="h-5 w-5" style={{ color: primaryColor }} />
                ملخص الطلب
              </h3>
              <div className="space-y-3 font-cairo">
                <div className={`flex justify-between ${isDark ? 'text-gray-300' : 'text-gray-700'}`}>
                  <span>المجموع الفرعي</span>
                  <span>{formatPrice(order.subtotal)}</span>
                </div>
                
                {order.shipping > 0 && (
                  <div className={`flex justify-between ${isDark ? 'text-gray-300' : 'text-gray-700'}`}>
                    <span>تكلفة الشحن</span>
                    <span>{formatPrice(order.shipping)}</span>
                  </div>
                )}
                
                {order.shipping === 0 && (
                  <div className="flex justify-between" style={{ color: primaryColor }}>
                    <span>تكلفة الشحن</span>
                    <span>مجاني</span>
                  </div>
                )}
                
                <div className={`border-t ${cardBorder} pt-3 flex justify-between text-xl font-bold`}>
                  <span className={textColor}>الإجمالي</span>
                  <span style={{ color: primaryColor }}>{formatPrice(order.total)}</span>
                </div>
              </div>
            </div>

            {/* Shipping Information Note - Only for karim.samir.m.h.m@gmail.com company */}
            {store?.email === 'karim.samir.m.h.m@gmail.com' && (
              <div className={`p-6 border-t ${cardBorder}`}>
                <div className={`${isDark ? 'bg-blue-900/20 border-blue-500/30' : 'bg-blue-50 border-blue-200'} border rounded-2xl p-5 space-y-3 font-cairo`}>
                  <h4 className={`font-bold text-lg ${isDark ? 'text-blue-300' : 'text-blue-700'}`}>
                    📦 معلومات الشحن والتسليم
                  </h4>
                  <div className={`space-y-2 text-sm ${isDark ? 'text-blue-200' : 'text-blue-800'}`}>
                    <p>
                      <strong>🔻</strong> التسليم يافندم بيكون في خلال ١٢ يوم حد أقصى عمل نظرا ان جمعة و سبت أجازه <strong>🔻</strong>
                    </p>
                    <p className="mt-2">
                      بيكون الدفع عند الاستلام
                    </p>
                    <p className="mt-3">
                      <strong>🔻</strong> في حالة طلب تيشرت بأسم او لوجو المده المتوقعه للتسليم ١٥ يوم <strong>🔻</strong>
                    </p>
                    <p className="mt-2">
                      بيكون الدفع مسبق عن طريق التحويل
                    </p>
                    <p className="mt-3">
                      الشحن مع شركة ارامكس و بيكون من ٦٥ الي ١٢٠ جنيه حسب المكان داخل مصر و خارج مصر حسب الاوردر و الوزن و شكرا لانك عميل مميز في نوتس ❤️
                    </p>
                    <p className={`mt-3 font-bold text-base ${isDark ? 'text-yellow-300' : 'text-yellow-700'}`}>
                      💥💥💥 ملحوظة: التسليم بيكون قبل الساعه ٥ المغرب 💥💥💥
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Order Date */}
          <div className="text-center text-gray-500 text-sm font-cairo mb-8">
            تاريخ الطلب: {formatDate(order.createdAt)}
          </div>

          {/* Action Buttons */}
          <div className="flex flex-col sm:flex-row gap-4">
            <Link
              href={`/catalog/${slug}`}
              className="flex-1 flex items-center justify-center gap-3 px-8 py-4 rounded-2xl text-white font-bold transition-all"
              style={{ 
                background: `linear-gradient(135deg, ${primaryColor} 0%, ${secondaryColor} 100%)`,
                boxShadow: `0 10px 30px ${primaryColor}40`
              }}
            >
              <ShoppingBag className="h-6 w-6" />
              <span className="font-cairo">متابعة التسوق</span>
            </Link>
            
            {store?.phone && (
              <a
                href={`tel:${store.phone}`}
                className={`flex-1 flex items-center justify-center gap-3 px-8 py-4 rounded-2xl font-medium transition-all ${
                  isDark 
                    ? 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-gray-300'
                    : 'bg-gray-100 hover:bg-gray-200 border-gray-200 text-gray-700'
                } border`}
              >
                <Phone className="h-5 w-5" />
                <span className="font-cairo">تواصل معنا</span>
              </a>
            )}
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className={`mt-16 border-t ${isDark ? 'border-white/10 bg-slate-900/50' : 'border-gray-200 bg-white/50'} backdrop-blur-xl relative z-10`}>
        <div className="container mx-auto px-4 py-6">
          <div className="flex flex-col items-center gap-3">
            {/* Store Logo */}
            {store?.logo && (
              <div 
                className="w-12 h-12 rounded-xl overflow-hidden ring-2"
                style={{ 
                  boxShadow: `0 10px 30px ${primaryColor}30`,
                  borderColor: `${primaryColor}50`
                }}
              >
                <Image
                  src={getImageUrl(store.logo)}
                  alt={store.name}
                  width={48}
                  height={48}
                  className="object-cover"
                />
              </div>
            )}
            <p className={`text-center ${textMuted} text-sm font-cairo`}>
              © {new Date().getFullYear()} {store?.name}
            </p>
            <p className="text-center text-gray-500 text-xs font-cairo">
              مدعوم بواسطة <a href="https://anmka.com" target="_blank" rel="noopener noreferrer" className="font-semibold transition-colors" style={{ color: primaryColor }}>Anmka</a>
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}










