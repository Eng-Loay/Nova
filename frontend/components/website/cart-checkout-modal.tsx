'use client';

import { useState, useEffect } from 'react';
import { X, Loader2, MapPin, Phone, User, Truck, ShoppingBag, ArrowLeft, ArrowRight, CreditCard, Lock, Wallet } from 'lucide-react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useCart } from '@/contexts/cart-context';

interface CartCheckoutModalProps {
  isOpen: boolean;
  onClose: () => void;
  primaryColor: string;
  secondaryColor: string;
  isDark: boolean;
  lang: 'ar' | 'en';
  storeSlug: string;
  storeEmail?: string;
  /** When true, hide COD option when cart has any item with add-ons (from API store.hideCodWhenAddOns) */
  storeHideCodWhenAddOns?: boolean;
  getImageUrl: (image: string) => string;
  shippingSettings: {
    type: 'fixed' | 'governorate';
    fixedPrice: number;
    defaultPrice: number;
    governorates: { name: string; price: number }[];
  } | null;
}

const EGYPT_GOVERNORATES = [
  'القاهرة', 'الجيزة', 'الإسكندرية', 'الدقهلية', 'البحيرة', 'القليوبية',
  'الشرقية', 'المنوفية', 'الغربية', 'كفر الشيخ', 'دمياط', 'بورسعيد',
  'الإسماعيلية', 'السويس', 'شمال سيناء', 'جنوب سيناء', 'الفيوم', 'بني سويف',
  'المنيا', 'أسيوط', 'سوهاج', 'قنا', 'الأقصر', 'أسوان', 'البحر الأحمر',
  'الوادي الجديد', 'مطروح'
];

export function CartCheckoutModal({
  isOpen,
  onClose,
  primaryColor,
  secondaryColor,
  isDark,
  lang,
  storeSlug,
  storeEmail,
  storeHideCodWhenAddOns,
  getImageUrl,
  shippingSettings,
}: CartCheckoutModalProps) {
  const router = useRouter();
  const { items, getTotal, clearCart } = useCart();
  // Store-level: hide COD when any cart item has add-ons
  const cartHasAddOns = items.some((i) => (i.selectedExtras?.length ?? 0) > 0);
  // Product-level: hide COD when any item has hideCodWhenAddOns and has add-ons
  const cartHasAddOnsThatDisallowCod = items.some(
    (i) => !!i.hideCodWhenAddOns && (i.selectedExtras?.length ?? 0) > 0
  );
  // Per-extra: hide COD when any selected extra has requireOnlinePayment
  const cartHasExtraRequiringOnlinePayment = items.some(
    (i) => i.selectedExtras?.some((extra: any) => extra.requireOnlinePayment === true)
  );
  const showCodOption =
    (!storeHideCodWhenAddOns || !cartHasAddOns) && !cartHasAddOnsThatDisallowCod && !cartHasExtraRequiringOnlinePayment;
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<'cod' | 'paymob' | 'fawaterak'>('cod');
  const [activePaymentGateway, setActivePaymentGateway] = useState<'paymob' | 'fawaterak' | 'cod'>('cod');
  const [paymobEnabled, setPaymobEnabled] = useState(false);
  const [fawaterakEnabled, setFawaterakEnabled] = useState(false);
  const [gatewayDataLoaded, setGatewayDataLoaded] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    phone: '',
    governorate: '',
    address: '',
  });

  const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://workflow.anmka.com/chatbot-api';

  // Fetch payment gateway status when modal opens
  useEffect(() => {
    if (isOpen && storeSlug) {
      const fetchPaymentGateway = async () => {
        try {
          const gatewayResponse = await fetch(`${API_URL}/api/v1/products/public/${storeSlug}/payment-gateway`);
          if (gatewayResponse.ok) {
            const gatewayData = await gatewayResponse.json();
            console.log('CartCheckoutModal - Payment Gateway Data:', gatewayData);
            if (gatewayData.success && gatewayData.data) {
              const gateway = gatewayData.data.activeGateway || 'cod';
              const paymobActive = gatewayData.data.paymob?.isActive || false;
              const fawaterakActive = gatewayData.data.fawaterak?.isActive || false;
              
              console.log('CartCheckoutModal - Payment Gateway Status:', { gateway, paymobActive, fawaterakActive });
              console.log('CartCheckoutModal - Full Gateway Data:', JSON.stringify(gatewayData.data, null, 2));
              
              setActivePaymentGateway(gateway);
              setPaymobEnabled(paymobActive);
              setFawaterakEnabled(fawaterakActive);
              setGatewayDataLoaded(true);
              
              console.log('CartCheckoutModal - State updated:', { fawaterakEnabled: fawaterakActive, paymobEnabled: paymobActive });
              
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
        } catch (error) {
          console.error('CartCheckoutModal - Error fetching payment gateway:', error);
          setGatewayDataLoaded(true); // Mark as loaded even on error to prevent infinite loading
        }
      };
      fetchPaymentGateway();
    }
  }, [isOpen, storeSlug, API_URL]);

  // When COD is hidden (store or product hideCodWhenAddOns + cart has add-ons), switch to online payment
  useEffect(() => {
    if ((storeHideCodWhenAddOns && cartHasAddOns || cartHasAddOnsThatDisallowCod) && paymentMethod === 'cod') {
      if (fawaterakEnabled) setPaymentMethod('fawaterak');
      else if (paymobEnabled) setPaymentMethod('paymob');
    }
  }, [storeHideCodWhenAddOns, cartHasAddOns, cartHasAddOnsThatDisallowCod, paymentMethod, fawaterakEnabled, paymobEnabled]);

  // Prevent body scroll when modal is open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isOpen]);

  const textColor = isDark ? 'text-white' : 'text-gray-900';
  const textMuted = isDark ? 'text-gray-400' : 'text-gray-600';
  const bgMain = isDark ? 'bg-slate-900' : 'bg-white';
  const bgSecondary = isDark ? 'bg-slate-800' : 'bg-gray-50';
  const borderColor = isDark ? 'border-slate-700' : 'border-gray-200';
  const inputBg = isDark ? 'bg-slate-800' : 'bg-white';

  const formatPrice = (price: number, currency: string = 'EGP') => {
    return new Intl.NumberFormat('ar-EG', {
      style: 'decimal',
      minimumFractionDigits: 0,
      maximumFractionDigits: 2
    }).format(price) + ' ' + currency;
  };

  const calculateShipping = (): number => {
    if (!shippingSettings) return 0;
    
    if (shippingSettings.type === 'fixed') {
      return shippingSettings.fixedPrice || 0;
    }
    
    if (formData.governorate && shippingSettings.governorates) {
      const govShipping = shippingSettings.governorates.find(
        g => g.name === formData.governorate
      );
      if (govShipping) {
        return govShipping.price;
      }
    }
    
    return shippingSettings.defaultPrice || 0;
  };

  const getItemTotal = (item: typeof items[0]) => {
    let total = item.price * item.quantity;
    if (item.selectedExtras) {
      const extrasTotal = item.selectedExtras.reduce((sum, extra) => sum + extra.price, 0);
      total += extrasTotal * item.quantity;
    }
    return total;
  };

  const handleSubmit = async () => {
    if (!formData.name || !formData.phone || !formData.governorate || !formData.address) {
      alert(lang === 'ar' ? 'الرجاء إدخال جميع البيانات المطلوبة' : 'Please fill in all required fields');
      return;
    }

    if (items.length === 0) {
      alert(lang === 'ar' ? 'السلة فارغة' : 'Cart is empty');
      return;
    }

    setIsSubmitting(true);

    try {
      const orderItems = items.map(item => ({
        productId: item.productId,
        name: item.title,
        title: item.title,
        price: getItemTotal(item),
        basePrice: item.price,
        quantity: item.quantity,
        size: item.selectedSize,
        color: item.selectedColor,
        selectedExtras: item.selectedExtras?.map(e => ({ name: e.name, price: e.price })) || [],
        extraFees: item.selectedExtras?.map(e => ({ name: e.name, price: e.price })) || [],
        image: item.image,
      }));

      const fullAddress = `${formData.governorate} - ${formData.address}`;

      // Use FormData like product quick-checkout so backend receives same format (multer parses body)
      const formDataToSend = new FormData();
      formDataToSend.append('companySlug', storeSlug);
      formDataToSend.append('customerName', formData.name);
      formDataToSend.append('customerPhone', formData.phone);
      formDataToSend.append('customerAddress', fullAddress);
      formDataToSend.append('customerGovernorate', formData.governorate);
      formDataToSend.append('shippingCost', calculateShipping().toString());
      formDataToSend.append('items', JSON.stringify(orderItems));
      formDataToSend.append('paymentMethod', paymentMethod);

      const response = await fetch(`${API_URL}/api/v1/orders/public`, {
        method: 'POST',
        body: formDataToSend,
      });

      const data = await response.json();
      if (data.success) {
        // Check payment method and handle accordingly
        if (data.data.useIframe && data.data.iframeConfig) {
          // Paymob or Fawaterak iframe payment
          sessionStorage.setItem('fawaterakIframeConfig', JSON.stringify(data.data.iframeConfig));
          sessionStorage.setItem('pendingOrderId', data.data.id);
          clearCart();
          onClose();
          router.push(`/catalog/${storeSlug}/order-success?orderId=${data.data.id}&useIframe=true`);
        } else if ((paymentMethod === 'paymob' || paymentMethod === 'fawaterak') && data.data.paymentUrl) {
          window.location.href = data.data.paymentUrl;
        } else {
          // COD or no payment URL - proceed to success page
          clearCart();
          onClose();
          router.push(`/catalog/${storeSlug}/order-success?orderId=${data.data.id}`);
        }
      } else {
        alert(data.error?.message || (lang === 'ar' ? 'فشل إنشاء الطلب' : 'Failed to create order'));
      }
    } catch (err) {
      alert(lang === 'ar' ? 'حدث خطأ أثناء إنشاء الطلب' : 'An error occurred while creating the order');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  const subtotal = getTotal();
  const shipping = calculateShipping();
  const total = subtotal + shipping;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div 
        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Modal */}
      <div 
        className={`relative w-full max-w-2xl max-h-[90vh] ${bgMain} rounded-3xl shadow-2xl overflow-hidden flex flex-col`}
        dir={lang === 'ar' ? 'rtl' : 'ltr'}
      >
        {/* Header */}
        <div 
          className="flex items-center justify-between p-6 border-b"
          style={{ borderColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)' }}
        >
          <div className="flex items-center gap-3">
            <div 
              className="w-12 h-12 rounded-xl flex items-center justify-center"
              style={{ backgroundColor: `${primaryColor}20` }}
            >
              <ShoppingBag className="h-6 w-6" style={{ color: primaryColor }} />
            </div>
            <div>
              <h2 className={`text-xl font-bold ${textColor} font-cairo`}>
                {lang === 'ar' ? 'إتمام الطلب' : 'Checkout'}
              </h2>
              <p className={`text-sm ${textMuted} font-cairo`}>
                {items.length} {lang === 'ar' ? 'منتج' : 'items'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className={`p-2 rounded-lg transition-colors ${isDark ? 'hover:bg-slate-800' : 'hover:bg-gray-100'}`}
          >
            <X className={`h-5 w-5 ${textMuted}`} />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6">
          <div className="grid md:grid-cols-2 gap-6">
            {/* Order Summary */}
            <div>
              <h3 className={`font-bold ${textColor} font-cairo mb-4`}>
                {lang === 'ar' ? 'ملخص الطلب' : 'Order Summary'}
              </h3>
              <div className={`${bgSecondary} rounded-2xl p-4 space-y-3 border ${borderColor}`}>
                {items.map((item) => (
                  <div key={item.id} className="flex gap-3">
                    <div className="relative w-16 h-16 flex-shrink-0 rounded-lg overflow-hidden">
                      <Image
                        src={getImageUrl(item.image)}
                        alt={item.title}
                        fill
                        className="object-cover"
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className={`font-medium ${textColor} text-sm font-cairo line-clamp-1`}>
                        {item.title}
                      </p>
                      <p className={`text-xs ${textMuted} font-cairo`}>
                        {item.quantity} × {formatPrice(item.price, item.currency)}
                      </p>
                      {item.selectedSize && (
                        <span className={`text-xs ${textMuted}`}> • {item.selectedSize}</span>
                      )}
                    </div>
                    <p className="font-bold text-sm font-cairo" style={{ color: primaryColor }}>
                      {formatPrice(getItemTotal(item), item.currency)}
                    </p>
                  </div>
                ))}

                <div className={`pt-3 mt-3 border-t ${borderColor} space-y-2`}>
                  <div className={`flex justify-between text-sm ${textMuted} font-cairo`}>
                    <span>{lang === 'ar' ? 'المجموع الفرعي' : 'Subtotal'}</span>
                    <span>{formatPrice(subtotal)}</span>
                  </div>
                  <div className={`flex justify-between text-sm ${textMuted} font-cairo`}>
                    <span className="flex items-center gap-1">
                      <Truck className="h-4 w-4" />
                      {lang === 'ar' ? 'الشحن' : 'Shipping'}
                      {formData.governorate && ` (${formData.governorate})`}
                    </span>
                    <span>{shipping === 0 ? (lang === 'ar' ? 'مجاني' : 'Free') : formatPrice(shipping)}</span>
                  </div>
                  <div className={`flex justify-between text-lg font-bold ${textColor} font-cairo pt-2 border-t ${borderColor}`}>
                    <span>{lang === 'ar' ? 'الإجمالي' : 'Total'}</span>
                    <span style={{ color: primaryColor }}>{formatPrice(total)}</span>
                  </div>
                  
                  {/* Payment Method Selection */}
                  <div className={`mt-4 p-4 rounded-xl border ${borderColor} ${bgSecondary}`}>
                    <p className={`text-sm font-medium ${textColor} font-cairo mb-3`}>
                      {lang === 'ar' ? 'اختر طريقة الدفع' : 'Choose Payment Method'}
                    </p>
                    <p className={`text-xs ${textMuted} font-cairo mb-3`}>
                      {lang === 'ar' 
                        ? 'يمكنك الدفع بالفيزا / كارد، المحفظة الإلكترونية، أو فوري' 
                        : 'You can pay by Visa/Card, E-Wallet, or Fawry'}
                    </p>
                    <div className="space-y-2">
                      {/* Fawaterak Payment Option - Show if enabled */}
                      {fawaterakEnabled && (
                        <label className={`flex items-center gap-3 p-3 rounded-lg border-2 cursor-pointer transition-all ${
                          paymentMethod === 'fawaterak'
                            ? `${borderColor}` 
                            : `${borderColor} opacity-60`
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
                              {lang === 'ar' ? 'الدفع بالفيزا / كارد' : 'Card Payment'}
                            </p>
                            <p className={`text-xs ${textMuted} font-cairo flex items-center gap-1`}>
                              <Lock className="h-3 w-3" />
                              {lang === 'ar' 
                                ? 'دفع آمن عبر Fawaterak - فيزا / كارد / محفظة إلكترونية / فوري'
                                : 'Secure payment via Fawaterak - Visa / Card / E-Wallet / Fawry'}
                            </p>
                          </div>
                        </label>
                      )}
                      
                      {/* Paymob Payment Option - Show if enabled */}
                      {paymobEnabled && (
                        <label className={`flex items-center gap-3 p-3 rounded-lg border-2 cursor-pointer transition-all ${
                          paymentMethod === 'paymob'
                            ? `${borderColor}` 
                            : `${borderColor} opacity-60`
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
                              {lang === 'ar' ? 'الدفع بالفيزا / كارد' : 'Card Payment'}
                            </p>
                            <p className={`text-xs ${textMuted} font-cairo flex items-center gap-1`}>
                              <Lock className="h-3 w-3" />
                              {lang === 'ar' 
                                ? 'دفع آمن عبر Paymob - فيزا / كارد / محفظة إلكترونية / فوري'
                                : 'Secure payment via Paymob - Visa / Card / E-Wallet / Fawry'}
                            </p>
                          </div>
                        </label>
                      )}
                      
                      {/* COD Option - hidden for karim.samir.m.h.m when cart has add-ons */}
                      {showCodOption && (
                        <label className={`flex items-center gap-3 p-3 rounded-lg border-2 cursor-pointer transition-all ${
                          paymentMethod === 'cod' 
                            ? `${borderColor}` 
                            : `${borderColor} opacity-60`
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
                              {lang === 'ar' ? 'الدفع عند الاستلام' : 'Cash on Delivery'}
                            </p>
                            <p className={`text-xs ${textMuted} font-cairo`}>
                              {lang === 'ar' ? 'ادفع عند استلام الطلب' : 'Pay when you receive the order'}
                            </p>
                          </div>
                        </label>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Customer Form */}
            <div>
              <h3 className={`font-bold ${textColor} font-cairo mb-4`}>
                {lang === 'ar' ? 'بيانات التوصيل' : 'Delivery Information'}
              </h3>
              <div className="space-y-4">
                {/* Name */}
                <div>
                  <label className={`block text-sm font-medium ${textMuted} font-cairo mb-2`}>
                    <User className="h-4 w-4 inline-block ml-1" />
                    {lang === 'ar' ? 'الاسم' : 'Name'} *
                  </label>
                  <input
                    type="text"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder={lang === 'ar' ? 'أدخل اسمك الكامل' : 'Enter your full name'}
                    className={`w-full px-4 py-3 rounded-xl ${inputBg} border ${borderColor} ${textColor} placeholder:${textMuted} font-cairo focus:outline-none focus:ring-2 transition-all`}
                    style={{ '--tw-ring-color': `${primaryColor}50` } as any}
                  />
                </div>

                {/* Phone */}
                <div>
                  <label className={`block text-sm font-medium ${textMuted} font-cairo mb-2`}>
                    <Phone className="h-4 w-4 inline-block ml-1" />
                    {lang === 'ar' ? 'رقم الهاتف' : 'Phone'} *
                  </label>
                  <input
                    type="tel"
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    placeholder={lang === 'ar' ? 'أدخل رقم هاتفك' : 'Enter your phone number'}
                    className={`w-full px-4 py-3 rounded-xl ${inputBg} border ${borderColor} ${textColor} placeholder:${textMuted} font-cairo focus:outline-none focus:ring-2 transition-all`}
                    style={{ '--tw-ring-color': `${primaryColor}50` } as any}
                    dir="ltr"
                  />
                </div>

                {/* Governorate */}
                <div>
                  <label className={`block text-sm font-medium ${textMuted} font-cairo mb-2`}>
                    <MapPin className="h-4 w-4 inline-block ml-1" />
                    {lang === 'ar' ? 'المحافظة' : 'Governorate'} *
                  </label>
                  <select
                    value={formData.governorate}
                    onChange={(e) => setFormData({ ...formData, governorate: e.target.value })}
                    className={`w-full px-4 py-3 rounded-xl ${inputBg} border ${borderColor} ${textColor} font-cairo focus:outline-none focus:ring-2 transition-all`}
                    style={{ '--tw-ring-color': `${primaryColor}50` } as any}
                  >
                    <option value="">{lang === 'ar' ? 'اختر المحافظة' : 'Select Governorate'}</option>
                    {EGYPT_GOVERNORATES.map((gov) => (
                      <option key={gov} value={gov}>{gov}</option>
                    ))}
                  </select>
                </div>

                {/* Address */}
                <div>
                  <label className={`block text-sm font-medium ${textMuted} font-cairo mb-2`}>
                    <MapPin className="h-4 w-4 inline-block ml-1" />
                    {lang === 'ar' ? 'العنوان التفصيلي' : 'Detailed Address'} *
                  </label>
                  <textarea
                    value={formData.address}
                    onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                    placeholder={lang === 'ar' ? 'أدخل عنوانك التفصيلي' : 'Enter your detailed address'}
                    rows={3}
                    className={`w-full px-4 py-3 rounded-xl ${inputBg} border ${borderColor} ${textColor} placeholder:${textMuted} font-cairo focus:outline-none focus:ring-2 transition-all resize-none`}
                    style={{ '--tw-ring-color': `${primaryColor}50` } as any}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div 
          className={`p-6 border-t ${borderColor}`}
          style={{ backgroundColor: isDark ? 'rgba(15, 23, 42, 0.95)' : 'rgba(255,255,255,0.95)' }}
        >
          <button
            onClick={handleSubmit}
            disabled={isSubmitting || items.length === 0}
            className="w-full flex items-center justify-center gap-3 py-4 rounded-2xl text-white font-bold font-cairo transition-all hover:-translate-y-0.5 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:translate-y-0"
            style={{ 
              background: `linear-gradient(135deg, ${primaryColor} 0%, ${secondaryColor} 100%)`,
              boxShadow: `0 10px 30px ${primaryColor}40`
            }}
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" />
                <span>{lang === 'ar' ? 'جاري الإرسال...' : 'Processing...'}</span>
              </>
            ) : (
              <>
                <span>{lang === 'ar' ? 'تأكيد الطلب' : 'Confirm Order'}</span>
                {lang === 'ar' ? <ArrowLeft className="h-5 w-5" /> : <ArrowRight className="h-5 w-5" />}
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

export default CartCheckoutModal;



