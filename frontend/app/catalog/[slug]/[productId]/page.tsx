'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';
import { 
  Loader2, 
  ArrowRight,
  ShoppingBag, 
  Phone, 
  MapPin, 
  Share2,
  Check,
  Package,
  Palette,
  Ruler,
  Clock,
  Upload,
  CreditCard,
  Lock,
} from 'lucide-react';
import { AIChatbot } from '@/components/website/ai-chatbot';
import { WebsiteFooter } from '@/components/website/website-footer';
import { WebsiteHeader } from '@/components/website/website-header';
import { CartDrawer } from '@/components/website/cart-drawer';
import { CartCheckoutModal } from '@/components/website/cart-checkout-modal';
import Preloader from '@/components/website/preloader';
import { useCart } from '@/contexts/cart-context';

interface CustomizationType {
  id: string;
  name: string;
  nameAr?: string;
}

interface CustomizationOptions {
  types: CustomizationType[];
  positions: CustomizationType[];
}

interface ExtraFee {
  id: string;
  name: string;
  nameAr?: string;
  price: number;
  description?: string;
  requiresCustomization?: boolean;
  customizationOptions?: CustomizationOptions;
  requireOnlinePayment?: boolean; // If true, selecting this extra requires online payment (no COD)
}

interface CustomizationData {
  type: 'text' | 'logo' | null;
  text?: string;
  textPosition?: string;
  logoFile?: File | null;
  logoPreview?: string;
  logoPosition?: string;
  position: string; // Keep for backward compatibility
}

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
  extraFeatures?: string;
  /** When true, hide COD when customer selects any add-on for this product */
  hideCodWhenAddOns?: boolean;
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
  themeMode?: string;
}

export default function ProductDetailPage() {
  const params = useParams();
  const router = useRouter();
  const slug = params?.slug as string;
  const productId = params?.productId as string;
  
  const [loading, setLoading] = useState(true);
  const [store, setStore] = useState<Store | null>(null);
  const [product, setProduct] = useState<Product | null>(null);
  const [selectedSize, setSelectedSize] = useState<string | null>(null);
  const [selectedColor, setSelectedColor] = useState<string | null>(null);
  const [selectedExtraFees, setSelectedExtraFees] = useState<string[]>([]);
  const [customizations, setCustomizations] = useState<Record<string, CustomizationData>>({});
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showOrderForm, setShowOrderForm] = useState(false);
  const [orderFormData, setOrderFormData] = useState({
    name: '',
    phone: '',
    governorate: '',
    address: '',
  });
  const [paymentMethod, setPaymentMethod] = useState<'cod' | 'paymob' | 'fawaterak'>('cod');
  const [activePaymentGateway, setActivePaymentGateway] = useState<'paymob' | 'fawaterak' | 'cod'>('cod');
  const [paymobEnabled, setPaymobEnabled] = useState(false);
  const [fawaterakEnabled, setFawaterakEnabled] = useState(false);
  const [gatewayDataLoaded, setGatewayDataLoaded] = useState(false);
  const [paymentScreenshot, setPaymentScreenshot] = useState<File | null>(null);
  const [paymentScreenshotPreview, setPaymentScreenshotPreview] = useState<string | null>(null);
  const [validatingPayment, setValidatingPayment] = useState(false);
  const [paymentValidationError, setPaymentValidationError] = useState<string | null>(null);
  const [shippingSettings, setShippingSettings] = useState<{
    type: 'fixed' | 'governorate';
    fixedPrice: number;
    defaultPrice: number;
    governorates: { name: string; price: number }[];
  } | null>(null);
  
  // Egyptian governorates list
  const EGYPT_GOVERNORATES = [
    'القاهرة', 'الجيزة', 'الإسكندرية', 'الدقهلية', 'البحيرة', 'القليوبية',
    'الشرقية', 'المنوفية', 'الغربية', 'كفر الشيخ', 'دمياط', 'بورسعيد',
    'الإسماعيلية', 'السويس', 'شمال سيناء', 'جنوب سيناء', 'الفيوم', 'بني سويف',
    'المنيا', 'أسيوط', 'سوهاج', 'قنا', 'الأقصر', 'أسوان', 'البحر الأحمر',
    'الوادي الجديد', 'مطروح'
  ];
  const [isSubmittingOrder, setIsSubmittingOrder] = useState(false);
  const [websiteSettings, setWebsiteSettings] = useState<WebsiteSettings | null>(null);
  const [subscriptionStatus, setSubscriptionStatus] = useState<string>('active');
  const [isDark, setIsDark] = useState(true);
  const [lang, setLang] = useState<'ar' | 'en'>('ar');
  const [addedToCart, setAddedToCart] = useState(false);
  const [showSizeChart, setShowSizeChart] = useState(false);
  const [showCheckoutModal, setShowCheckoutModal] = useState(false);
  
  const { addItem, setStoreSlug, setIsOpen: setCartOpen } = useCart();
  
  const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://workflow.anmka.com/chatbot-api';

  // Parse sizes from metadata or sizes field
  const getSizes = (): string[] => {
    if (!product) return [];
    try {
      if (product.metadata) {
        const metadata = JSON.parse(product.metadata);
        if (metadata.variations?.sizes) {
          return metadata.variations.sizes;
        }
      }
      if (product.sizes) {
        return JSON.parse(product.sizes);
      }
    } catch (e) {}
    return [];
  };

  // Parse colors from metadata
  const getColors = (): { name: string; value: string; hex: string }[] => {
    if (!product) return [];
    try {
      if (product.metadata) {
        const metadata = JSON.parse(product.metadata);
        if (metadata.variations?.colors) {
          const colorMap: Record<string, { name: string; hex: string }> = {
            'black': { name: 'أسود', hex: '#000000' },
            'white': { name: 'أبيض', hex: '#FFFFFF' },
            'gray': { name: 'رمادي', hex: '#808080' },
            'red': { name: 'أحمر', hex: '#FF0000' },
            'blue': { name: 'أزرق', hex: '#0000FF' },
            'green': { name: 'أخضر', hex: '#008000' },
            'yellow': { name: 'أصفر', hex: '#FFFF00' },
            'orange': { name: 'برتقالي', hex: '#FFA500' },
            'purple': { name: 'بنفسجي', hex: '#800080' },
            'pink': { name: 'وردي', hex: '#FFC0CB' },
            'brown': { name: 'بني', hex: '#A52A2A' },
            'beige': { name: 'بيج', hex: '#F5F5DC' },
          };
          return metadata.variations.colors.map((c: string) => ({
            value: c,
            name: colorMap[c]?.name || c,
            hex: colorMap[c]?.hex || '#808080'
          }));
        }
      }
    } catch (e) {}
    return [];
  };

  // Parse extra fees/features
  const getExtraFees = (): ExtraFee[] => {
    if (!product) return [];
    try {
      // First try extraFeatures field (new structure)
      if (product.extraFeatures) {
        const fees = JSON.parse(product.extraFeatures);
        if (Array.isArray(fees)) {
          return fees;
        }
      }
      // Fallback to metadata (old structure)
      if (product.metadata) {
        const metadata = JSON.parse(product.metadata);
        if (metadata.extraFeatures && Array.isArray(metadata.extraFeatures)) {
          // If it's old format (just strings), convert to ExtraFee format
          if (typeof metadata.extraFeatures[0] === 'string') {
            return metadata.extraFeatures.map((f: string, i: number) => ({
              id: `legacy_${i}`,
              name: f,
              nameAr: f,
              price: 0,
              description: ''
            }));
          }
          return metadata.extraFeatures;
        }
      }
    } catch (e) {}
    return [];
  };
  
  // Set store slug for cart context
  useEffect(() => {
    if (slug) {
      setStoreSlug(slug);
    }
  }, [slug, setStoreSlug]);

  // When COD is hidden: check per-extra requireOnlinePayment flag
  // Only hide COD for specific extras that require online payment (e.g., "إضافة اسم على التيشرت أو لوجو")
  // "سكارف لحماية الوجه" does NOT have requireOnlinePayment, so COD remains available
  const extraFeesList = getExtraFees();
  const hasExtraRequiringOnlinePayment = selectedExtraFees.some(feeId => {
    const fee = extraFeesList.find(f => f.id === feeId);
    return fee?.requireOnlinePayment === true;
  });
  const hideCodForAddOns = hasExtraRequiringOnlinePayment;
  useEffect(() => {
    if (hideCodForAddOns && paymentMethod === 'cod') {
      if (fawaterakEnabled) setPaymentMethod('fawaterak');
      else if (paymobEnabled) setPaymentMethod('paymob');
    }
  }, [hideCodForAddOns, paymentMethod, fawaterakEnabled, paymobEnabled]);

  const handleAddToCart = () => {
    if (!product) return;
    
    // Check if size is required (product has sizes) but not selected
    const availableSizes = getSizes();
    if (availableSizes.length > 0 && !selectedSize) {
      alert('الرجاء اختيار المقاس قبل إضافة المنتج للسلة');
      return;
    }
    
    const extraFees = getExtraFees();
    const selectedExtrasDetails = selectedExtraFees.map(feeId => {
      const fee = extraFees.find(f => f.id === feeId);
      // Prices are stored in EGP (not piasters)
      return fee ? { 
        id: fee.id, 
        name: fee.nameAr || fee.name, 
        price: normalizePriceEGP(fee.price || 0),
        requireOnlinePayment: fee.requireOnlinePayment || false 
      } : null;
    }).filter(Boolean) as { id: string; name: string; price: number; requireOnlinePayment?: boolean }[];

    const productColors = getColors();
    const selectedColorName = selectedColor ? (productColors.find(c => c.value === selectedColor)?.name || selectedColor) : undefined;

    addItem({
      id: `${product.id}_${Date.now()}`,
      productId: product.id,
      title: product.title,
      price: product.price,
      currency: product.currency,
      image: product.image,
      quantity: 1,
      selectedSize: selectedSize || undefined,
      selectedColor: selectedColorName,
      selectedExtras: selectedExtrasDetails.length > 0 ? selectedExtrasDetails : undefined,
      category: product.category,
      hideCodWhenAddOns: product?.hideCodWhenAddOns,
    });

    setAddedToCart(true);
    
    // Force refresh to ensure cart state is updated across all components
    // Use setTimeout to allow state update to complete first
    setTimeout(() => {
      // Refresh the current page to ensure cart is properly loaded
      window.location.reload();
    }, 100);
  };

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
    let timeoutId: NodeJS.Timeout | null = null;
    
    const fetchProduct = async () => {
      if (!slug || !productId) {
        setError('معاملات غير صحيحة');
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        setError(null);

        // Add timeout to prevent infinite loading
        timeoutId = setTimeout(() => {
          console.warn('Product fetch timeout - setting loading to false');
          setLoading(false);
        }, 30000); // 30 second timeout

        // Fetch website settings first (optional - 404 is acceptable)
        try {
          const settingsResponse = await fetch(`${API_URL}/api/v1/website/public/${slug}`);
          if (settingsResponse.ok) {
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
          } else if (settingsResponse.status === 404) {
            // 404 is acceptable - store may not have website settings configured
            // Silently continue - no need to log or handle this as an error
          }
        } catch (e) {
          // Only log non-404 errors
          if (e instanceof Error && !e.message.includes('404')) {
            console.log('Website settings not available:', e);
          }
        }

        // Fetch shipping settings
        try {
          const shippingResponse = await fetch(`${API_URL}/api/v1/products/public/${slug}/shipping`);
          if (shippingResponse.ok) {
            const shippingData = await shippingResponse.json();
            if (shippingData.success && shippingData.data) {
              setShippingSettings(shippingData.data);
            }
          }
        } catch (e) {
          console.log('Shipping settings not available:', e);
        }

        // Fetch payment status
        try {
          const paymentResponse = await fetch(`${API_URL}/api/v1/products/public/${slug}/payment-status`);
          if (paymentResponse.ok) {
            const paymentData = await paymentResponse.json();
            if (paymentData.success && paymentData.data) {
              setPaymobEnabled(paymentData.data.paymobEnabled || false);
              // Set default payment method based on Paymob availability
              if (!paymentData.data.paymobEnabled) {
                setPaymentMethod('cod');
              }
            }
          }

          // Fetch active payment gateway
          try {
            const gatewayResponse = await fetch(`${API_URL}/api/v1/products/public/${slug}/payment-gateway`);
            if (gatewayResponse.ok) {
              const gatewayData = await gatewayResponse.json();
              console.log('Payment Gateway Data:', gatewayData);
              if (gatewayData.success && gatewayData.data) {
                const gateway = gatewayData.data.activeGateway || 'cod';
                const paymobActive = gatewayData.data.paymob?.isActive || false;
                const fawaterakActive = gatewayData.data.fawaterak?.isActive || false;
                
                console.log('Payment Gateway Status:', { gateway, paymobActive, fawaterakActive });
                console.log('Full Gateway Data:', JSON.stringify(gatewayData.data, null, 2));
                
                setActivePaymentGateway(gateway);
                setPaymobEnabled(paymobActive);
                setFawaterakEnabled(fawaterakActive);
                setGatewayDataLoaded(true);
                
                console.log('State updated:', { fawaterakEnabled: fawaterakActive, paymobEnabled: paymobActive });
                
                // Set default payment method based on active gateway
                if (fawaterakActive) {
                  setPaymentMethod('fawaterak');
                } else if (paymobActive) {
                  setPaymentMethod('paymob');
                } else {
                  setPaymentMethod('cod');
                }
              }
            }
          } catch (gatewayError) {
            console.error('Error fetching payment gateway:', gatewayError);
            setGatewayDataLoaded(true); // Mark as loaded even on error
          }
        } catch (e) {
          console.log('Payment status not available:', e);
        }

        // Fetch product
        const response = await fetch(`${API_URL}/api/v1/products/public/${slug}/${productId}`);
        
        if (!response.ok) {
          throw new Error(`HTTP error! status: ${response.status}`);
        }
        
        const data = await response.json();
        
        if (data.success && data.data) {
          if (data.data.store) {
            setStore(data.data.store);
          }
          if (data.data.product) {
            setProduct(data.data.product);
          } else {
            setError('المنتج غير موجود');
          }
        } else {
          console.error('Product API error:', data);
          setError(data.error?.message || 'المنتج غير موجود');
        }
      } catch (err: any) {
        console.error('Error fetching product:', err);
        setError(err.message || 'فشل في تحميل المنتج');
      } finally {
        if (timeoutId) clearTimeout(timeoutId);
        setLoading(false);
      }
    };
    
    fetchProduct();
    
    return () => {
      if (timeoutId) clearTimeout(timeoutId);
    };
  }, [slug, productId]);
  
  const getImageUrl = (image?: string) => {
    if (!image) return '/logo.png';
    if (image.startsWith('http')) return image;
    return `${API_URL}${image.startsWith('/') ? '' : '/'}${image}`;
  };

  const formatPrice = (price: number | string, currency: string) => {
    const numPrice = Number(price) || 0;
    return new Intl.NumberFormat('ar-EG', {
      style: 'decimal',
      minimumFractionDigits: 0,
      maximumFractionDigits: 2
    }).format(numPrice) + ' ' + currency;
  };

  // Normalize price: convert piasters to EGP when needed
  function normalizePriceEGP(value: number | string): number {
    const n = Number(value) || 0;
    // Heuristic: prices stored as piasters are typically >= 1000
    return n >= 1000 ? Math.round(n) / 100 : n;
  }

  // Check if order has customization (text or logo)
  const hasCustomization = (): boolean => {
    const extraFees = getExtraFees();
    return selectedExtraFees.some(feeId => {
      const fee = extraFees.find(f => f.id === feeId);
      if (!fee || !fee.requiresCustomization) return false;
      const cust = customizations[feeId];
      return !!(cust?.text || cust?.logoPreview);
    });
  };

  // Check if company requires payment verification
  const requiresPaymentVerification = (): boolean => {
    // Company email is often empty; use store slug for this tenant
    return store?.slug === 'fananko-4b888c6e';
  };

  // Hide COD when:
  // 1. Any selected extra has requireOnlinePayment: true (e.g., "إضافة اسم على التيشرت أو لوجو")
  // 2. OR (store or product) hideCodWhenAddOns is true AND selected extras that require online payment
  // Note: "سكارف لحماية الوجه" does NOT require online payment, so COD stays available
  const showCodOption = !hideCodForAddOns;
  // Store-level: for stores that hide COD when add-ons, we don't require payment screenshot (they use online payment for add-ons)
  const isKarimSamirCompany = !!store?.hideCodWhenAddOns;

  // Note: Payment validation happens on the backend during order creation
  // No need for separate validation call


  const handleCompleteOrder = async () => {
    if (!orderFormData.name || !orderFormData.phone || !orderFormData.governorate || !orderFormData.address) {
      alert('الرجاء إدخال جميع البيانات المطلوبة');
      return;
    }

    // Check if size is required (product has sizes) but not selected
    const productSizes = getSizes();
    if (productSizes.length > 0 && !selectedSize) {
      alert('الرجاء اختيار المقاس قبل إتمام الطلب');
      setIsSubmittingOrder(false);
      return;
    }

    // Check if payment verification is required (not for karim.samir.m.h.m - no screenshot)
    if (requiresPaymentVerification() && hasCustomization() && !isKarimSamirCompany) {
      if (!paymentScreenshot) {
        alert('الرجاء رفع صورة إثبات التحويل. الطلبات المخصصة (مع طباعة) تتطلب دفع مقدم');
        setIsSubmittingOrder(false);
        return;
      }
      // Payment validation will happen on the backend
      setValidatingPayment(true);
    }

    setIsSubmittingOrder(true);
    try {
      // Get selected extra fees details with customization data
      const extraFees = getExtraFees();
      const selectedFeesDetails = selectedExtraFees.map(feeId => {
        const fee = extraFees.find(f => f.id === feeId);
        if (!fee) return null;
        
        const feeData: any = { 
          name: fee.nameAr || fee.name, 
          price: fee.price 
        };
        
        // Add customization data if applicable
        if (fee.requiresCustomization && customizations[feeId]) {
          const cust = customizations[feeId];
          // Don't send full logoBase64 to avoid field length issues
          // The logo will be stored separately if needed, or we'll just keep a flag
          feeData.customization = {
            type: cust.text && cust.logoPreview ? 'both' : (cust.text ? 'text' : (cust.logoPreview ? 'logo' : null)),
            text: cust.text || null,
            textPosition: cust.textPosition || null,
            logoPosition: cust.logoPosition || null,
            position: cust.position || cust.textPosition || cust.logoPosition || null, // Keep for backward compatibility
            hasLogo: !!cust.logoPreview,
            // logoBase64 removed to avoid "Field value too long" error
            // Logo data will be handled separately if needed
          };
        }
        
        return feeData;
      }).filter(Boolean);

      // Prices are already in EGP
      const extraFeesInEGP = selectedFeesDetails;

      const items = [{
        productId: product?.id,
        name: product?.title,
        title: product?.title,
        price: calculateTotal(),
        basePrice: product?.price || 0,
        quantity: 1,
        size: selectedSize,
        color: selectedColor,
        extraFees: extraFeesInEGP,
        customizations: Object.keys(customizations).length > 0 ? customizations : undefined,
      }];

      // Full address with governorate
      const fullAddress = `${orderFormData.governorate} - ${orderFormData.address}`;

      // Prepare form data for order submission
      const orderFormDataToSend = new FormData();
      orderFormDataToSend.append('companySlug', slug);
      orderFormDataToSend.append('customerName', orderFormData.name);
      orderFormDataToSend.append('customerPhone', orderFormData.phone);
      orderFormDataToSend.append('customerAddress', fullAddress);
      orderFormDataToSend.append('customerGovernorate', orderFormData.governorate);
      orderFormDataToSend.append('shippingCost', calculateShipping().toString());
      orderFormDataToSend.append('items', JSON.stringify(items));
      orderFormDataToSend.append('paymentMethod', paymentMethod); // 'cod' or 'paymob'
      
      // Add payment screenshot if exists
      if (paymentScreenshot) {
        orderFormDataToSend.append('paymentScreenshot', paymentScreenshot);
      }

      const response = await fetch(`${API_URL}/api/v1/orders/public`, {
        method: 'POST',
        body: orderFormDataToSend,
      });

      let data: { success?: boolean; data?: { id?: string; paymentUrl?: string; useIframe?: boolean; iframeConfig?: unknown }; error?: { message?: string; messageAr?: string } };
      try {
        data = await response.json();
      } catch {
        setValidatingPayment(false);
        setIsSubmittingOrder(false);
        alert(response.ok ? 'حدث خطأ أثناء معالجة الرد' : 'حدث خطأ في الخادم. يرجى المحاولة لاحقاً أو استخدام الدفع عند الاستلام.');
        return;
      }
      
      setValidatingPayment(false);
      
      if (data?.success) {
        // Check payment method and handle accordingly
        if (paymentMethod === 'paymob' || paymentMethod === 'fawaterak') {
          if (data.data?.useIframe && data.data?.iframeConfig) {
            // Paymob or Fawaterak iframe: show payment form in iframe on order-success page
            sessionStorage.setItem('fawaterakIframeConfig', JSON.stringify(data.data.iframeConfig));
            sessionStorage.setItem('pendingOrderId', data.data.id ?? '');
            router.push(`/catalog/${slug}/order-success?orderId=${data.data.id}&useIframe=true`);
          } else if (data.data?.paymentUrl) {
            // Redirect to payment gateway (e.g. Paymob Unified Checkout)
            window.location.href = data.data.paymentUrl;
          } else {
            // This should not happen - if payment gateway is selected, paymentUrl must exist
            // But handle it gracefully
            alert('فشل إنشاء رابط الدفع. يرجى المحاولة مرة أخرى أو استخدام الدفع عند الاستلام.');
            setIsSubmittingOrder(false);
          }
        } else {
          // COD or no payment URL - proceed to success page
          const orderId = data.data?.id;
          if (orderId) router.push(`/catalog/${slug}/order-success?orderId=${orderId}`);
          else setIsSubmittingOrder(false);
        }
      } else {
        // Show better error messages for payment validation failures
        const errorMsg = data?.error?.messageAr || data?.error?.message || 'فشل إنشاء الطلب';
        if (errorMsg.includes('Payment amount') || errorMsg.includes('المبلغ')) {
          setPaymentValidationError(errorMsg);
        } else {
          alert(errorMsg);
        }
        setIsSubmittingOrder(false);
      }
    } catch (err) {
      alert('حدث خطأ أثناء إنشاء الطلب');
      setIsSubmittingOrder(false);
    }
  };

  // Calculate shipping cost based on governorate
  function calculateShipping(): number {
    if (!shippingSettings) return 0;
    
    if (shippingSettings.type === 'fixed') {
      return Number(shippingSettings.fixedPrice) || 0;
    }
    
    // Governorate-based shipping
    if (orderFormData.governorate && shippingSettings.governorates) {
      const govShipping = shippingSettings.governorates.find(
        g => g.name === orderFormData.governorate
      );
      if (govShipping) {
        return Number(govShipping.price) || 0;
      }
    }
    
    return Number(shippingSettings.defaultPrice) || 0;
  }

  // Calculate total price with selected extra fees
  function calculateTotal(): number {
    if (!product) return 0;
    // Ensure price is a number (may come as string from API)
    const basePrice = normalizePriceEGP(product.price);
    const extraFees = getExtraFees();
    const selectedFeesTotal = selectedExtraFees.reduce((sum, feeId) => {
      const fee = extraFees.find(f => f.id === feeId);
      // Ensure fee price is a number
      const feePrice = normalizePriceEGP(fee?.price || 0);
      return sum + feePrice;
    }, 0);
    return basePrice + selectedFeesTotal;
  }

  // Calculate grand total including shipping
  function calculateGrandTotal(): number {
    return calculateTotal() + calculateShipping();
  }

  // Toggle extra fee selection
  const toggleExtraFee = (feeId: string) => {
    setSelectedExtraFees(prev => 
      prev.includes(feeId) 
        ? prev.filter(id => id !== feeId)
        : [...prev, feeId]
    );
  };

  const handleShare = async () => {
    const shareData = {
      title: product?.title,
      text: `${product?.title} - ${formatPrice(product?.price || 0, product?.currency || 'EGP')}`,
      url: window.location.href
    };

    try {
      if (navigator.share) {
        await navigator.share(shareData);
      } else {
        await navigator.clipboard.writeText(window.location.href);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }
    } catch (err) {
      // Fallback to copying link
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const sizes = getSizes();
  const colors = getColors();
  
  // Suspended subscription page
  if (['trial_expired', 'subscription_expired', 'inactive'].includes(subscriptionStatus)) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-950 flex items-center justify-center p-4" dir="rtl">
        <div className="fixed inset-0 overflow-hidden pointer-events-none">
          <div className="absolute top-0 left-1/4 w-96 h-96 bg-amber-500/10 rounded-full blur-3xl" />
          <div className="absolute bottom-0 right-1/4 w-96 h-96 bg-orange-500/10 rounded-full blur-3xl" />
        </div>
        <div className="bg-slate-900/80 backdrop-blur-xl border border-slate-700/50 rounded-3xl p-8 max-w-md text-center shadow-2xl relative z-10">
          <div className="w-20 h-20 bg-amber-500/20 rounded-full flex items-center justify-center mx-auto mb-6">
            <Clock className="h-10 w-10 text-amber-400" />
          </div>
          <h2 className="text-xl font-semibold text-amber-400 mb-4 font-cairo">مغلق مؤقتاً</h2>
          <p className="text-gray-400 font-cairo mb-6">هذا الموقع غير متاح حالياً. نعمل على إعادة تفعيله قريباً.</p>
          <div className="mt-6 pt-6 border-t border-slate-800">
            <p className="text-gray-500 text-sm font-cairo">مدعوم بواسطة <span className="text-amber-400 font-semibold">Anmka</span></p>
          </div>
        </div>
      </div>
    );
  }

  // Get colors from website settings or defaults (before using in Preloader)
  const primaryColor = websiteSettings?.primaryColor || '#10B981';
  const secondaryColor = websiteSettings?.secondaryColor || '#3B82F6';

  if (loading) {
    return (
      <Preloader
        primaryColor={primaryColor}
        secondaryColor={secondaryColor}
        brandName={store?.name}
        logo={store?.logo}
        storeSlug={slug}
      />
    );
  }
  
  if (error || !product) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-950 flex items-center justify-center p-4">
        <div className="bg-slate-900/80 backdrop-blur-xl border border-slate-700/50 rounded-3xl p-8 max-w-md text-center shadow-2xl">
          <div className="w-20 h-20 bg-red-500/20 rounded-full flex items-center justify-center mx-auto mb-6">
            <Package className="h-10 w-10 text-red-400" />
          </div>
          <h2 className="text-2xl font-bold text-white mb-3 font-cairo">{lang === 'ar' ? 'المنتج غير موجود' : 'Product Not Found'}</h2>
          <p className="text-gray-400 font-cairo mb-6">{error || (lang === 'ar' ? 'لم يتم العثور على المنتج المطلوب' : 'Product not found')}</p>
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
  
  // Dynamic styles based on theme and brand colors
  const bgGradient = isDark 
    ? 'from-slate-950 via-indigo-950 to-slate-950' 
    : 'from-gray-50 via-white to-gray-100';
  const textColor = isDark ? 'text-white' : 'text-gray-900';
  const textMuted = isDark ? 'text-gray-400' : 'text-gray-600';
  const cardBg = isDark ? 'bg-slate-900/50 border-slate-700/50' : 'bg-white border-gray-200';
  
  return (
    <div className={`min-h-screen bg-gradient-to-br ${bgGradient}`} dir="rtl">
      {/* Decorative Background */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-0 left-1/4 w-96 h-96 rounded-full blur-3xl" style={{ backgroundColor: `${primaryColor}15` }} />
        <div className="absolute bottom-0 right-1/4 w-96 h-96 rounded-full blur-3xl" style={{ backgroundColor: `${secondaryColor}15` }} />
      </div>

      {/* Header */}
      <WebsiteHeader
        store={store}
        primaryColor={primaryColor}
        secondaryColor={secondaryColor}
        isDark={isDark}
        lang={lang}
        onToggleLanguage={() => {
          const newLang = lang === 'ar' ? 'en' : 'ar';
          setLang(newLang);
          localStorage.setItem('website-lang', newLang);
        }}
        onToggleTheme={() => {
          setIsDark(!isDark);
          localStorage.setItem('website-theme', isDark ? 'light' : 'dark');
        }}
        showProducts={undefined}
        setShowProducts={undefined}
        getImageUrl={getImageUrl}
        showCart={true}
        onCartClick={() => setCartOpen(true)}
      />

      <main className="container mx-auto px-4 py-8 relative z-10">
        <div className="grid lg:grid-cols-2 gap-8 lg:gap-12">
          {/* Product Image */}
          <div className="space-y-4">
            <div className={`relative aspect-square ${cardBg} backdrop-blur-sm border rounded-3xl overflow-hidden`}>
              <Image
                src={getImageUrl(product.image)}
                alt={product.title}
                fill
                className="object-contain p-4"
                priority
              />
              {!product.inStock && (
                <div className="absolute inset-0 bg-black/70 flex items-center justify-center">
                  <span className="px-6 py-3 bg-red-500/90 rounded-xl text-white text-lg font-bold font-cairo">{lang === 'ar' ? 'نفذ المخزون' : 'Out of Stock'}</span>
                </div>
              )}
              {product.category && (
                <span 
                  className={`absolute top-4 right-4 px-3 py-1.5 ${isDark ? 'bg-slate-900/80' : 'bg-white/90'} backdrop-blur-sm rounded-lg text-sm font-cairo`}
                  style={{ color: primaryColor }}
                >
                  {product.category}
                </span>
              )}
            </div>
          </div>

          {/* Product Details */}
          <div className="space-y-6">
            {/* Title & Price */}
            <div>
              <h1 className={`text-2xl lg:text-3xl font-bold ${textColor} font-cairo mb-4`}>
                {product.title}
              </h1>
              <div className="flex items-baseline gap-2 flex-wrap">
                {selectedExtraFees.length > 0 ? (
                  <>
                    <span className="text-lg text-gray-500 line-through font-cairo">
                      {formatPrice(product.price, product.currency)}
                    </span>
                    <span className="text-3xl lg:text-4xl font-bold font-cairo" style={{ color: primaryColor }}>
                      {formatPrice(calculateTotal(), product.currency)}
                    </span>
                    <span className="text-sm text-gray-500 font-cairo">(مع الإضافات)</span>
                  </>
                ) : (
                  <span className="text-3xl lg:text-4xl font-bold font-cairo" style={{ color: primaryColor }}>
                    {formatPrice(product.price, product.currency)}
                  </span>
                )}
              </div>
            </div>

            {/* Sizes */}
            {sizes.length > 0 && (
              <div className={`${cardBg} backdrop-blur-sm border rounded-2xl p-5`}>
                <h3 className={`${textColor} font-bold mb-4 font-cairo flex items-center gap-2`}>
                  <Ruler className="h-5 w-5" style={{ color: primaryColor }} />
                  {lang === 'ar' ? 'اختر المقاس' : 'Choose Size'} <span className="text-red-500">*</span>
                </h3>
                <div className="flex flex-wrap gap-2">
                  {sizes.map((size) => (
                    <button
                      key={size}
                      onClick={() => {
                        setSelectedSize(selectedSize === size ? null : size);
                        if (selectedSize !== size) {
                          setShowSizeChart(true);
                        }
                      }}
                      className={`px-5 py-2.5 rounded-xl text-sm font-medium transition-all font-cairo ${
                        selectedSize === size
                          ? 'text-white shadow-lg'
                          : isDark 
                            ? 'bg-slate-800 text-gray-300 hover:bg-slate-700 border border-slate-700'
                            : 'bg-gray-100 text-gray-700 hover:bg-gray-200 border border-gray-300'
                      }`}
                      style={selectedSize === size ? { 
                        backgroundColor: primaryColor, 
                        boxShadow: `0 10px 25px ${primaryColor}40` 
                      } : undefined}
                    >
                      {size}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Colors */}
            {colors.length > 0 && (
              <div className={`${cardBg} backdrop-blur-sm border rounded-2xl p-5`}>
                <h3 className={`${textColor} font-bold mb-4 font-cairo flex items-center gap-2`}>
                  <Palette className="h-5 w-5" style={{ color: primaryColor }} />
                  {lang === 'ar' ? 'اختر اللون' : 'Choose Color'}
                </h3>
                <div className="flex flex-wrap gap-3">
                  {colors.map((color) => (
                    <button
                      key={color.value}
                      onClick={() => setSelectedColor(selectedColor === color.value ? null : color.value)}
                      className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-all font-cairo ${
                        selectedColor === color.value
                          ? 'border-2'
                          : isDark
                            ? 'bg-slate-800 text-gray-300 hover:bg-slate-700 border border-slate-700'
                            : 'bg-gray-100 text-gray-700 hover:bg-gray-200 border border-gray-300'
                      }`}
                      style={selectedColor === color.value ? { 
                        backgroundColor: `${primaryColor}20`, 
                        borderColor: primaryColor,
                        color: primaryColor
                      } : undefined}
                    >
                      <span
                        className="w-5 h-5 rounded-full border-2 border-slate-600"
                        style={{ backgroundColor: color.hex }}
                      />
                      {color.name}
                      {selectedColor === color.value && <Check className="h-4 w-4" />}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Extra Fees / Customization Options */}
            {getExtraFees().length > 0 && (
              <div className={`${cardBg} backdrop-blur-sm border rounded-2xl p-5`}>
                <h3 className={`${textColor} font-bold mb-4 font-cairo flex items-center gap-2`}>
                  <Check className="h-5 w-5" style={{ color: primaryColor }} />
                  {lang === 'ar' ? 'خيارات إضافية' : 'Additional Options'}
                </h3>
                <div className="space-y-2">
                  {getExtraFees().map((fee) => (
                    <div key={fee.id} className="space-y-2">
                    <button
                      onClick={() => toggleExtraFee(fee.id)}
                      className={`w-full flex items-center justify-between p-3 rounded-xl text-right transition-all font-cairo ${
                        selectedExtraFees.includes(fee.id)
                          ? 'border-2'
                          : isDark
                            ? 'bg-slate-800 text-gray-300 hover:bg-slate-700 border border-slate-700'
                            : 'bg-gray-100 text-gray-700 hover:bg-gray-200 border border-gray-300'
                      }`}
                      style={selectedExtraFees.includes(fee.id) ? {
                        backgroundColor: `${primaryColor}20`,
                        borderColor: primaryColor,
                        color: primaryColor
                      } : undefined}
                    >
                      <div className="flex items-center gap-3">
                        <div 
                          className="w-5 h-5 rounded-md border-2 flex items-center justify-center"
                          style={selectedExtraFees.includes(fee.id) ? {
                            backgroundColor: primaryColor,
                            borderColor: primaryColor
                          } : { borderColor: isDark ? '#64748b' : '#9ca3af' }}
                        >
                          {selectedExtraFees.includes(fee.id) && (
                            <Check className="h-3 w-3 text-white" />
                          )}
                        </div>
                        <div className="text-right">
                          <span className="font-medium">{fee.nameAr || fee.name}</span>
                          {fee.description && (
                            <p className="text-xs text-gray-500 mt-0.5">{fee.description}</p>
                          )}
                        </div>
                      </div>
                      <span 
                        className="font-bold"
                        style={{ color: selectedExtraFees.includes(fee.id) ? primaryColor : (isDark ? '#9ca3af' : '#6b7280') }}
                      >
                        +{formatPrice(normalizePriceEGP(fee.price || 0), product?.currency || 'EGP')}
                      </span>
                    </button>
                    
                    {/* Customization Options Panel */}
                    {fee.requiresCustomization && selectedExtraFees.includes(fee.id) && fee.customizationOptions && (
                      <div className={`mt-3 p-4 rounded-xl ${isDark ? 'bg-slate-800/50 border border-slate-700' : 'bg-gray-50 border border-gray-200'}`}>
                        {/* Text Input - Always available */}
                        <div className="mb-4">
                          <label className={`block text-sm font-medium mb-2 ${isDark ? 'text-gray-300' : 'text-gray-700'}`}>
                            Desired Text (Optional):
                          </label>
                          <input
                            type="text"
                            value={customizations[fee.id]?.text || ''}
                            onChange={(e) => setCustomizations(prev => ({
                              ...prev,
                              [fee.id]: { 
                                ...prev[fee.id], 
                                text: e.target.value,
                                type: e.target.value ? 'text' : (prev[fee.id]?.logoPreview ? 'logo' : prev[fee.id]?.type || null)
                              }
                            }))}
                            placeholder={lang === 'ar' ? 'اكتب الاسم أو النص هنا...' : 'Enter name or text here...'}
                            className={`w-full px-4 py-2 rounded-lg border focus:outline-none focus:ring-2 ${
                              isDark 
                                ? 'bg-slate-900 border-slate-700 text-white placeholder-gray-500' 
                                : 'bg-white border-gray-300 text-gray-900 placeholder-gray-400'
                            }`}
                            style={{ focusRing: primaryColor } as any}
                          />
                        </div>
                        
                        {/* Text Position Selection */}
                        {customizations[fee.id]?.text && (
                          <div className="mb-4">
                            <label className={`block text-sm font-medium mb-2 ${isDark ? 'text-gray-300' : 'text-gray-700'}`}>
                              {lang === 'ar' ? 'موضع النص على التيشرت:' : 'Text Position on T-shirt:'}
                            </label>
                            <div className="grid grid-cols-2 gap-2">
                              {fee.customizationOptions.positions.map((pos) => (
                                <button
                                  key={pos.id}
                                  type="button"
                                  onClick={() => setCustomizations(prev => ({
                                    ...prev,
                                    [fee.id]: { 
                                      ...prev[fee.id], 
                                      textPosition: pos.id,
                                      position: pos.id // Keep for backward compatibility
                                    }
                                  }))}
                                  className={`py-2 px-3 rounded-lg text-sm font-medium transition-all ${
                                    customizations[fee.id]?.textPosition === pos.id
                                      ? 'text-white'
                                      : isDark 
                                        ? 'bg-slate-700 text-gray-300 hover:bg-slate-600'
                                        : 'bg-white text-gray-700 hover:bg-gray-100 border border-gray-300'
                                  }`}
                                  style={customizations[fee.id]?.textPosition === pos.id ? { backgroundColor: primaryColor } : undefined}
                                >
                                  {pos.nameAr || pos.name}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Logo Upload - Always available */}
                        <div className="mb-4">
                          <label className={`block text-sm font-medium mb-2 ${isDark ? 'text-gray-300' : 'text-gray-700'}`}>
                            {lang === 'ar' ? 'رفع اللوجو (اختياري):' : 'Upload Logo (Optional):'}
                          </label>
                          <div className="flex items-center gap-4">
                            <label 
                              className={`flex-1 flex items-center justify-center gap-2 py-3 px-4 rounded-lg border-2 border-dashed cursor-pointer transition-all ${
                                isDark 
                                  ? 'border-slate-600 hover:border-slate-500 bg-slate-900/50' 
                                  : 'border-gray-300 hover:border-gray-400 bg-gray-50'
                              }`}
                            >
                              <Upload className="h-5 w-5" style={{ color: primaryColor }} />
                              <span className={isDark ? 'text-gray-300' : 'text-gray-600'}>
                                {lang === 'ar' ? 'اختر صورة' : 'Choose Image'}
                              </span>
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={(e) => {
                                  const file = e.target.files?.[0];
                                  if (file) {
                                    const reader = new FileReader();
                                    reader.onloadend = () => {
                                      setCustomizations(prev => ({
                                        ...prev,
                                        [fee.id]: { 
                                          ...prev[fee.id], 
                                          logoFile: file,
                                          logoPreview: reader.result as string,
                                          type: reader.result ? 'logo' : (prev[fee.id]?.text ? 'text' : prev[fee.id]?.type || null)
                                        }
                                      }));
                                    };
                                    reader.readAsDataURL(file);
                                  }
                                }}
                              />
                            </label>
                            {customizations[fee.id]?.logoPreview && (
                              <div className="relative">
                                <img 
                                  src={customizations[fee.id]?.logoPreview} 
                                  alt="Logo preview" 
                                  className="h-16 w-16 object-contain rounded-lg border"
                                  style={{ borderColor: primaryColor }}
                                />
                                <button
                                  type="button"
                                  onClick={() => setCustomizations(prev => ({
                                    ...prev,
                                    [fee.id]: { 
                                      ...prev[fee.id], 
                                      logoFile: null, 
                                      logoPreview: undefined,
                                      logoPosition: undefined,
                                      type: prev[fee.id]?.text ? 'text' : null
                                    }
                                  }))}
                                  className="absolute -top-2 -right-2 w-5 h-5 bg-red-500 text-white rounded-full flex items-center justify-center text-xs"
                                >
                                  ×
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                        
                        {/* Logo Position Selection */}
                        {customizations[fee.id]?.logoPreview && (
                          <div className="mb-4">
                            <label className={`block text-sm font-medium mb-2 ${isDark ? 'text-gray-300' : 'text-gray-700'}`}>
                              {lang === 'ar' ? 'موضع اللوجو على التيشرت:' : 'Logo Position on T-shirt:'}
                            </label>
                            <div className="grid grid-cols-2 gap-2">
                              {fee.customizationOptions.positions.map((pos) => (
                                <button
                                  key={pos.id}
                                  type="button"
                                  onClick={() => setCustomizations(prev => ({
                                    ...prev,
                                    [fee.id]: { 
                                      ...prev[fee.id], 
                                      logoPosition: pos.id,
                                      position: pos.id // Keep for backward compatibility if no text position
                                    }
                                  }))}
                                  className={`py-2 px-3 rounded-lg text-sm font-medium transition-all ${
                                    customizations[fee.id]?.logoPosition === pos.id
                                      ? 'text-white'
                                      : isDark 
                                        ? 'bg-slate-700 text-gray-300 hover:bg-slate-600'
                                        : 'bg-white text-gray-700 hover:bg-gray-100 border border-gray-300'
                                  }`}
                                  style={customizations[fee.id]?.logoPosition === pos.id ? { backgroundColor: primaryColor } : undefined}
                                >
                                  {pos.nameAr || pos.name}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                    </div>
                  ))}
                </div>
                {selectedExtraFees.length > 0 && (
                  <div className={`mt-4 pt-4 border-t ${isDark ? 'border-slate-700' : 'border-gray-200'} flex items-center justify-between`}>
                    <span className={textMuted + " font-cairo"}>{lang === 'ar' ? 'الإجمالي مع الإضافات:' : 'Total with Extras:'}</span>
                    <span className="text-xl font-bold font-cairo" style={{ color: primaryColor }}>
                      {formatPrice(calculateTotal(), product?.currency || 'EGP')}
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* Action Buttons */}
            <div className="space-y-3 pt-4">
              {product.inStock && (
                <>
                  <button
                    onClick={() => {
                      // Check if size is required before opening order form
                      const itemSizes = getSizes();
                      if (itemSizes.length > 0 && !selectedSize) {
                        alert('الرجاء اختيار المقاس قبل إتمام الطلب');
                        return;
                      }
                      setShowOrderForm(true);
                    }}
                    className="w-full flex items-center justify-center gap-3 px-8 py-4 rounded-2xl text-white text-lg font-bold transition-all hover:-translate-y-0.5"
                    style={{ 
                      background: `linear-gradient(135deg, ${primaryColor} 0%, ${secondaryColor} 100%)`,
                      boxShadow: `0 10px 30px ${primaryColor}40`
                    }}
                  >
                    <ShoppingBag className="h-6 w-6" />
                    <span className="font-cairo">{lang === 'ar' ? 'إتمام الطلب الآن' : 'Complete Order Now'}</span>
                  </button>
                  
                  {/* Add to Cart Button */}
                  <button
                    onClick={handleAddToCart}
                    disabled={addedToCart}
                    className={`w-full flex items-center justify-center gap-3 px-8 py-3.5 rounded-2xl font-medium transition-all ${
                      addedToCart
                        ? 'text-white'
                        : isDark 
                          ? 'bg-slate-800 hover:bg-slate-700 border border-slate-700 text-gray-300'
                          : 'bg-white hover:bg-gray-50 border border-gray-300 text-gray-700'
                    }`}
                    style={addedToCart ? { 
                      backgroundColor: '#22c55e',
                    } : undefined}
                  >
                    {addedToCart ? (
                      <>
                        <Check className="h-5 w-5" />
                        <span className="font-cairo">{lang === 'ar' ? 'تمت الإضافة للسلة' : 'Added to Cart'}</span>
                      </>
                    ) : (
                      <>
                        <ShoppingBag className="h-5 w-5" />
                        <span className="font-cairo">{lang === 'ar' ? 'أضف للسلة' : 'Add to Cart'}</span>
                      </>
                    )}
                  </button>
                </>
              )}

              <button
                onClick={handleShare}
                className={`w-full flex items-center justify-center gap-3 px-8 py-3.5 rounded-2xl font-medium transition-all ${
                  isDark 
                    ? 'bg-slate-800 hover:bg-slate-700 border border-slate-700 text-gray-300'
                    : 'bg-white hover:bg-gray-50 border border-gray-300 text-gray-700'
                }`}
              >
                {copied ? <Check className="h-5 w-5" style={{ color: primaryColor }} /> : <Share2 className="h-5 w-5" />}
                <span className="font-cairo">{copied ? (lang === 'ar' ? 'تم نسخ الرابط!' : 'Link Copied!') : (lang === 'ar' ? 'مشاركة المنتج' : 'Share Product')}</span>
              </button>
            </div>

            {/* Contact Info */}
            <div className={`${cardBg} backdrop-blur-sm border rounded-2xl p-5 space-y-3`}>
              <h3 className={`${textColor} font-bold font-cairo mb-3`}>للتواصل والاستفسار</h3>
              {store?.phone && (
                <a
                  href={`tel:${store.phone}`}
                  className={`flex items-center gap-3 ${textMuted} transition-colors`}
                  style={{ '--hover-color': primaryColor } as any}
                  onMouseEnter={(e) => e.currentTarget.style.color = primaryColor}
                  onMouseLeave={(e) => e.currentTarget.style.color = ''}
                >
                  <div className={`w-10 h-10 ${isDark ? 'bg-slate-800' : 'bg-gray-100'} rounded-lg flex items-center justify-center`}>
                    <Phone className="h-5 w-5" />
                  </div>
                  <span className="font-cairo" dir="ltr">{store.phone}</span>
                </a>
              )}
              {store?.address && (
                <div className={`flex items-center gap-3 ${textMuted}`}>
                  <div className={`w-10 h-10 ${isDark ? 'bg-slate-800' : 'bg-gray-100'} rounded-lg flex items-center justify-center flex-shrink-0`}>
                    <MapPin className="h-5 w-5" />
                  </div>
                  <span className="font-cairo text-sm">{store.address}</span>
                </div>
              )}
              
              {/* Product Description */}
              {product.description && (
                <div className="mt-4 pt-4 border-t" style={{ borderColor: isDark ? '#475569' : '#e5e7eb' }}>
                  <h4 className={`${textColor} font-bold mb-2 font-cairo flex items-center gap-2`}>
                    <Package className="h-4 w-4" style={{ color: primaryColor }} />
                    {lang === 'ar' ? 'وصف المنتج' : 'Product Description'}
                  </h4>
                  <p className={`${textMuted} font-cairo leading-relaxed whitespace-pre-wrap text-sm`}>
                    {product.description}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>

      {/* Footer */}
      <WebsiteFooter
        store={store}
        websiteSettings={null}
        primaryColor={primaryColor}
        secondaryColor={secondaryColor}
        isDark={isDark}
        lang="ar"
        getImageUrl={getImageUrl}
      />

      {/* Order Form Modal */}
      {showOrderForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4" onClick={() => setShowOrderForm(false)}>
          <div className={`${isDark ? 'bg-slate-900 border-slate-700' : 'bg-white border-gray-200'} rounded-3xl p-6 max-w-md w-full border max-h-[90vh] overflow-y-auto`} onClick={(e) => e.stopPropagation()}>
            <h2 className={`text-2xl font-bold ${textColor} mb-6 font-cairo`}>إتمام الطلب</h2>
            
            <div className="space-y-4">
              <div>
                <label className={`block ${textMuted} mb-2 font-cairo`}>الاسم *</label>
                <input
                  type="text"
                  value={orderFormData.name}
                  onChange={(e) => setOrderFormData({ ...orderFormData, name: e.target.value })}
                  className={`w-full px-4 py-3 rounded-xl font-cairo ${
                    isDark 
                      ? 'bg-slate-800 border-slate-700 text-white'
                      : 'bg-gray-50 border-gray-300 text-gray-900'
                  } border`}
                  placeholder="أدخل اسمك"
                />
              </div>
              
              <div>
                <label className={`block ${textMuted} mb-2 font-cairo`}>رقم الهاتف *</label>
                <input
                  type="tel"
                  value={orderFormData.phone}
                  onChange={(e) => setOrderFormData({ ...orderFormData, phone: e.target.value })}
                  className={`w-full px-4 py-3 rounded-xl font-cairo ${
                    isDark 
                      ? 'bg-slate-800 border-slate-700 text-white'
                      : 'bg-gray-50 border-gray-300 text-gray-900'
                  } border`}
                  placeholder="01xxxxxxxxx"
                />
              </div>
              
              {/* Governorate Selection */}
              <div>
                <label className={`block ${textMuted} mb-2 font-cairo`}>المحافظة *</label>
                <select
                  value={orderFormData.governorate}
                  onChange={(e) => setOrderFormData({ ...orderFormData, governorate: e.target.value })}
                  className={`w-full px-4 py-3 rounded-xl font-cairo ${
                    isDark 
                      ? 'bg-slate-800 border-slate-700 text-white'
                      : 'bg-gray-50 border-gray-300 text-gray-900'
                  } border`}
                >
                  <option value="">اختر المحافظة</option>
                  {EGYPT_GOVERNORATES.map(gov => (
                    <option key={gov} value={gov}>{gov}</option>
                  ))}
                </select>
              </div>
              
              <div>
                <label className={`block ${textMuted} mb-2 font-cairo`}>العنوان بالتفصيل *</label>
                <textarea
                  value={orderFormData.address}
                  onChange={(e) => setOrderFormData({ ...orderFormData, address: e.target.value })}
                  className={`w-full px-4 py-3 rounded-xl font-cairo ${
                    isDark 
                      ? 'bg-slate-800 border-slate-700 text-white'
                      : 'bg-gray-50 border-gray-300 text-gray-900'
                  } border`}
                  placeholder="الحي، الشارع، رقم المبنى، الطابق، علامة مميزة"
                  rows={3}
                />
              </div>

              {/* Custom Order Warning - not shown for karim.samir.m.h.m@gmail.com (no screenshot upload) */}
              {requiresPaymentVerification() && hasCustomization() && !isKarimSamirCompany && (
                <div className={`p-4 rounded-xl border-2 ${isDark ? 'bg-amber-500/10 border-amber-500/30' : 'bg-amber-50 border-amber-200'}`}>
                  <div className="flex items-start gap-3">
                    <div className={`w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 ${isDark ? 'bg-amber-500/20' : 'bg-amber-100'}`}>
                      <span className="text-amber-500 text-lg">⚠️</span>
                    </div>
                    <div className="flex-1">
                      <h4 className={`font-bold mb-1 font-cairo ${isDark ? 'text-amber-400' : 'text-amber-700'}`}>
                        تنبيه مهم
                      </h4>
                      <p className={`text-sm font-cairo ${isDark ? 'text-amber-300' : 'text-amber-800'}`}>
                        الطلبات المخصصة (مع طباعة اسم أو لوجو) تتطلب دفع مقدم. يرجى إتمام التحويل ثم رفع صورة إثبات التحويل.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Payment Screenshot Upload - removed for karim.samir.m.h.m@gmail.com */}
              {requiresPaymentVerification() && hasCustomization() && !isKarimSamirCompany && (
                <div>
                  <label className={`block ${textMuted} mb-2 font-cairo`}>
                    صورة إثبات التحويل * <span className="text-red-500">(مطلوب للطلبات المخصصة)</span>
                  </label>
                  <div className="space-y-2">
                    <label 
                      className={`flex items-center justify-center gap-2 py-3 px-4 rounded-xl border-2 border-dashed cursor-pointer transition-all ${
                        isDark 
                          ? 'border-slate-600 hover:border-slate-500 bg-slate-800/50' 
                          : 'border-gray-300 hover:border-gray-400 bg-gray-50'
                      }`}
                    >
                      <Upload className="h-5 w-5" style={{ color: primaryColor }} />
                      <span className={isDark ? 'text-gray-300' : 'text-gray-600'}>
                        {paymentScreenshot ? 'تم اختيار الصورة' : 'اختر صورة إثبات التحويل'}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            setPaymentScreenshot(file);
                            const reader = new FileReader();
                            reader.onloadend = () => {
                              setPaymentScreenshotPreview(reader.result as string);
                            };
                            reader.readAsDataURL(file);
                            setPaymentValidationError(null);
                          }
                        }}
                      />
                    </label>
                    {paymentScreenshotPreview && (
                      <div className="relative inline-block">
                        <img 
                          src={paymentScreenshotPreview} 
                          alt="Payment screenshot" 
                          className="h-32 w-auto rounded-lg border border-slate-700"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setPaymentScreenshot(null);
                            setPaymentScreenshotPreview(null);
                            setPaymentValidationError(null);
                          }}
                          className="absolute -top-2 -right-2 w-6 h-6 bg-red-500 text-white rounded-full flex items-center justify-center text-xs"
                        >
                          ×
                        </button>
                      </div>
                    )}
                    {validatingPayment && (
                      <p className="text-sm text-blue-400 font-cairo">جاري التحقق من صورة الدفع...</p>
                    )}
                    {paymentValidationError && (
                      <p className="text-sm text-red-400 font-cairo">{paymentValidationError}</p>
                    )}
                  </div>
                </div>
              )}

              {/* Order Summary */}
              <div className={`p-4 rounded-xl ${isDark ? 'bg-slate-800/50' : 'bg-gray-100'}`}>
                <h3 className={`font-bold ${textColor} mb-3 font-cairo`}>ملخص الطلب</h3>
                <div className="space-y-2 text-sm font-cairo">
                  <div className={`flex justify-between ${textMuted}`}>
                    <span>المنتج</span>
                    <span>{formatPrice(calculateTotal(), product?.currency || 'EGP')}</span>
                  </div>
                  {orderFormData.governorate && (
                    <div className={`flex justify-between ${textMuted}`}>
                      <span>الشحن إلى {orderFormData.governorate}</span>
                      <span>
                        {calculateShipping() === 0 
                          ? <span style={{ color: primaryColor }}>مجاني</span>
                          : formatPrice(calculateShipping(), 'EGP')
                        }
                      </span>
                    </div>
                  )}
                  {!orderFormData.governorate && shippingSettings && (
                    <div className={`flex justify-between ${textMuted}`}>
                      <span>الشحن</span>
                      <span className="text-yellow-500">اختر المحافظة</span>
                    </div>
                  )}
                  <div className={`border-t ${isDark ? 'border-slate-700' : 'border-gray-300'} pt-2 mt-2 flex justify-between font-bold ${textColor}`}>
                    <span>الإجمالي</span>
                    <span style={{ color: primaryColor }}>
                      {formatPrice(calculateGrandTotal(), product?.currency || 'EGP')}
                    </span>
                  </div>
                  
                  {/* Payment Method Selection */}
                  <div className={`mt-4 p-4 rounded-xl border ${isDark ? 'border-slate-700 bg-slate-800/50' : 'border-gray-300 bg-gray-50'}`}>
                    <p className={`text-sm font-medium ${textColor} font-cairo mb-3`}>
                      اختر طريقة الدفع
                    </p>
                    <p className={`text-xs ${textMuted} font-cairo mb-3`}>
                      يمكنك الدفع بالفيزا / كارد، المحفظة الإلكترونية، أو فوري
                    </p>
                    <div className="space-y-2">
                      {/* Fawaterak Payment Option - Show if enabled */}
                      {fawaterakEnabled && (
                        <label className={`flex items-center gap-3 p-3 rounded-lg border-2 cursor-pointer transition-all ${
                          paymentMethod === 'fawaterak'
                            ? `${isDark ? 'border-slate-600' : 'border-gray-400'}` 
                            : `${isDark ? 'border-slate-700' : 'border-gray-300'} opacity-60`
                        }`} style={paymentMethod === 'fawaterak' ? { borderColor: primaryColor, backgroundColor: `${primaryColor}10` } : {}}>
                          <input
                            type="radio"
                            name="paymentMethod"
                            value="fawaterak"
                            checked={paymentMethod === 'fawaterak'}
                            onChange={(e) => setPaymentMethod(e.target.value as 'fawaterak')}
                            className="w-4 h-4"
                            style={{ accentColor: primaryColor }}
                          />
                          <CreditCard className="h-5 w-5" style={{ color: paymentMethod === 'fawaterak' ? primaryColor : textMuted }} />
                          <div className="flex-1">
                            <p className={`font-medium ${textColor} font-cairo`}>
                              الدفع بالفيزا / كارد
                            </p>
                            <p className={`text-xs ${textMuted} font-cairo flex items-center gap-1`}>
                              <Lock className="h-3 w-3" />
                              دفع آمن عبر Fawaterak - فيزا / كارد / محفظة إلكترونية / فوري
                            </p>
                          </div>
                        </label>
                      )}
                      
                      {/* Paymob Payment Option - Show if enabled */}
                      {paymobEnabled && (
                        <label className={`flex items-center gap-3 p-3 rounded-lg border-2 cursor-pointer transition-all ${
                          paymentMethod === 'paymob'
                            ? `${isDark ? 'border-slate-600' : 'border-gray-400'}` 
                            : `${isDark ? 'border-slate-700' : 'border-gray-300'} opacity-60`
                        }`} style={paymentMethod === 'paymob' ? { borderColor: primaryColor, backgroundColor: `${primaryColor}10` } : {}}>
                          <input
                            type="radio"
                            name="paymentMethod"
                            value="paymob"
                            checked={paymentMethod === 'paymob'}
                            onChange={(e) => setPaymentMethod(e.target.value as 'paymob')}
                            className="w-4 h-4"
                            style={{ accentColor: primaryColor }}
                          />
                          <CreditCard className="h-5 w-5" style={{ color: paymentMethod === 'paymob' ? primaryColor : textMuted }} />
                          <div className="flex-1">
                            <p className={`font-medium ${textColor} font-cairo`}>
                              الدفع بالفيزا / كارد
                            </p>
                            <p className={`text-xs ${textMuted} font-cairo flex items-center gap-1`}>
                              <Lock className="h-3 w-3" />
                              دفع آمن عبر Paymob - فيزا / كارد / محفظة إلكترونية / فوري
                            </p>
                          </div>
                        </label>
                      )}
                      
                      {/* COD Option - for karim.samir.m.h.m@gmail.com show only when no add-ons */}
                      {showCodOption && (
                        <label className={`flex items-center gap-3 p-3 rounded-lg border-2 cursor-pointer transition-all ${
                          paymentMethod === 'cod' 
                            ? `${isDark ? 'border-slate-600' : 'border-gray-400'}` 
                            : `${isDark ? 'border-slate-700' : 'border-gray-300'} opacity-60`
                        }`} style={paymentMethod === 'cod' ? { borderColor: primaryColor, backgroundColor: `${primaryColor}10` } : {}}>
                          <input
                            type="radio"
                            name="paymentMethod"
                            value="cod"
                            checked={paymentMethod === 'cod'}
                            onChange={(e) => setPaymentMethod(e.target.value as 'cod')}
                            className="w-4 h-4"
                            style={{ accentColor: primaryColor }}
                          />
                          <ShoppingBag className="h-5 w-5" style={{ color: paymentMethod === 'cod' ? primaryColor : textMuted }} />
                          <div className="flex-1">
                            <p className={`font-medium ${textColor} font-cairo`}>
                              الدفع عند الاستلام
                            </p>
                            <p className={`text-xs ${textMuted} font-cairo`}>
                              ادفع عند استلام الطلب
                            </p>
                          </div>
                        </label>
                      )}
                    </div>
                  </div>
                </div>
              </div>
              
              <div className="flex gap-3 pt-4">
                <button
                  onClick={() => setShowOrderForm(false)}
                  className={`flex-1 px-6 py-3 rounded-xl font-cairo transition-all ${
                    isDark
                      ? 'bg-slate-800 hover:bg-slate-700 text-gray-300'
                      : 'bg-gray-100 hover:bg-gray-200 text-gray-700'
                  }`}
                >
                  إلغاء
                </button>
                <button
                  onClick={handleCompleteOrder}
                  disabled={
                    isSubmittingOrder || 
                    validatingPayment ||
                    !orderFormData.name || 
                    !orderFormData.phone || 
                    !orderFormData.governorate || 
                    !orderFormData.address ||
                    (requiresPaymentVerification() && hasCustomization() && !isKarimSamirCompany && !paymentScreenshot)
                  }
                  className="flex-1 px-6 py-3 rounded-xl text-white font-bold font-cairo transition-all disabled:opacity-50"
                  style={{ 
                    background: `linear-gradient(135deg, ${primaryColor} 0%, ${secondaryColor} 100%)`
                  }}
                >
                  {isSubmittingOrder ? 'جاري الإرسال...' : 'إتمام الطلب'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Size Chart Modal */}
      {showSizeChart && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4" onClick={() => setShowSizeChart(false)}>
          <div className={`${isDark ? 'bg-slate-900 border-slate-700' : 'bg-white border-gray-200'} rounded-3xl p-6 max-w-2xl w-full border max-h-[90vh] overflow-y-auto`} onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-6">
              <h2 className={`text-2xl font-bold ${textColor} font-cairo`}>دليل المقاسات</h2>
              <button
                onClick={() => setShowSizeChart(false)}
                className={`${isDark ? 'text-gray-400 hover:text-white' : 'text-gray-600 hover:text-gray-900'} transition-colors`}
              >
                <span className="text-2xl">×</span>
              </button>
            </div>
            
            <div className="space-y-4">
              <div className={`${isDark ? 'bg-slate-800/50' : 'bg-gray-50'} rounded-xl p-4`}>
                <h3 className={`${textColor} font-bold mb-3 font-cairo`}>كيفية قياس محيط الصدر:</h3>
                <ol className={`${textMuted} space-y-2 text-sm font-cairo list-decimal list-inside`}>
                  <li>استخدم شريط قياس: تأكد من أن الشريط ليس مشدودًا أو مرتخيًا.</li>
                  <li>قم بقياس محيط الصدر: لف الشريط حول الجزء الأوسع من صدرك، تحت الإبط مباشرة.</li>
                  <li>سجل القياس: احصل على الرقم الذي حصلت عليه.</li>
                </ol>
              </div>

              <div>
                <h3 className={`${textColor} font-bold mb-3 font-cairo`}>جدول المقاسات:</h3>
                <div className="overflow-x-auto">
                  <table className={`w-full ${isDark ? 'bg-slate-800/50' : 'bg-gray-50'} rounded-xl overflow-hidden`}>
                    <thead>
                      <tr className={isDark ? 'bg-slate-700' : 'bg-gray-200'}>
                        <th className={`px-4 py-3 text-right font-bold ${textColor} font-cairo`}>المقاس</th>
                        <th className={`px-4 py-3 text-right font-bold ${textColor} font-cairo`}>محيط الصدر (سم)</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr className={isDark ? 'border-b border-slate-700' : 'border-b border-gray-200'}>
                        <td className={`px-4 py-3 ${textMuted} font-cairo`}>S</td>
                        <td className={`px-4 py-3 ${textMuted} font-cairo`}>89 سم</td>
                      </tr>
                      <tr className={isDark ? 'border-b border-slate-700' : 'border-b border-gray-200'}>
                        <td className={`px-4 py-3 ${textMuted} font-cairo`}>M</td>
                        <td className={`px-4 py-3 ${textMuted} font-cairo`}>94 سم</td>
                      </tr>
                      <tr className={isDark ? 'border-b border-slate-700' : 'border-b border-gray-200'}>
                        <td className={`px-4 py-3 ${textMuted} font-cairo`}>L</td>
                        <td className={`px-4 py-3 ${textMuted} font-cairo`}>99 سم</td>
                      </tr>
                      <tr className={isDark ? 'border-b border-slate-700' : 'border-b border-gray-200'}>
                        <td className={`px-4 py-3 ${textMuted} font-cairo`}>XL</td>
                        <td className={`px-4 py-3 ${textMuted} font-cairo`}>106 سم</td>
                      </tr>
                      <tr className={isDark ? 'border-b border-slate-700' : 'border-b border-gray-200'}>
                        <td className={`px-4 py-3 ${textMuted} font-cairo`}>XXL</td>
                        <td className={`px-4 py-3 ${textMuted} font-cairo`}>111 سم</td>
                      </tr>
                      <tr className={isDark ? 'border-b border-slate-700' : 'border-b border-gray-200'}>
                        <td className={`px-4 py-3 ${textMuted} font-cairo`}>3XL</td>
                        <td className={`px-4 py-3 ${textMuted} font-cairo`}>116 سم</td>
                      </tr>
                      <tr className={isDark ? 'border-b border-slate-700' : 'border-b border-gray-200'}>
                        <td className={`px-4 py-3 ${textMuted} font-cairo`}>4XL</td>
                        <td className={`px-4 py-3 ${textMuted} font-cairo`}>122 سم</td>
                      </tr>
                      <tr>
                        <td className={`px-4 py-3 ${textMuted} font-cairo`}>5XL</td>
                        <td className={`px-4 py-3 ${textMuted} font-cairo`}>127 سم</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              <div className={`${isDark ? 'bg-blue-500/10 border-blue-500/20' : 'bg-blue-50 border-blue-200'} border rounded-xl p-4`}>
                <p className={`${isDark ? 'text-blue-300' : 'text-blue-700'} text-sm font-cairo`}>
                  💡 إذا كنت بحاجة لمزيد من المساعدة في تحديد المقاس، فلا تتردد في التواصل معنا!
                </p>
              </div>
            </div>

            <div className="flex justify-end mt-6">
              <button
                onClick={() => setShowSizeChart(false)}
                className="px-6 py-3 rounded-xl text-white font-bold font-cairo transition-all"
                style={{ 
                  background: `linear-gradient(135deg, ${primaryColor} 0%, ${secondaryColor} 100%)`
                }}
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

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

      {/* Floating Order Button for Mobile */}
      {product.inStock && (
        <div className={`fixed bottom-0 left-0 right-0 p-4 lg:hidden z-40 ${
          isDark 
            ? 'bg-gradient-to-t from-slate-950 via-slate-950/95 to-transparent'
            : 'bg-gradient-to-t from-white via-white/95 to-transparent'
        }`}>
          <button
            onClick={() => setShowOrderForm(true)}
            className="w-full flex items-center justify-center gap-3 px-8 py-4 rounded-2xl text-white text-lg font-bold"
            style={{ 
              background: `linear-gradient(135deg, ${primaryColor} 0%, ${secondaryColor} 100%)`,
              boxShadow: `0 10px 30px ${primaryColor}40`
            }}
          >
            <ShoppingBag className="h-6 w-6" />
            <span className="font-cairo">إتمام الطلب</span>
          </button>
        </div>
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

