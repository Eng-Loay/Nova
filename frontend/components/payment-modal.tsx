'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { X, Loader2, CreditCard, Shield, CheckCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useLanguageStore } from '@/stores/language.store';

interface PaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  iframeConfig: any;
  planName: string;
  planPrice: number;
  currency: string;
  onSuccess?: () => void;
  onFail?: () => void;
}

export function PaymentModal({
  isOpen,
  onClose,
  iframeConfig,
  planName,
  planPrice,
  currency,
  onSuccess,
  onFail
}: PaymentModalProps) {
  const { language } = useLanguageStore();
  const [isLoading, setIsLoading] = useState(true);
  const [paymentStatus, setPaymentStatus] = useState<'loading' | 'ready' | 'success' | 'failed'>('loading');
  const iframeRef = useRef<HTMLDivElement>(null);
  const sdkLoadedRef = useRef(false);

  // Reset state when modal opens
  useEffect(() => {
    if (isOpen) {
      setIsLoading(true);
      setPaymentStatus('loading');
    }
  }, [isOpen]);

  const initializePayment = useCallback(() => {
    try {
      const FawaterkCheckout = (window as any).FawaterkCheckout;
      
      if (!FawaterkCheckout) {
        console.warn('FawaterkCheckout not available');
        setIsLoading(false);
        setPaymentStatus('failed');
        return;
      }

      // Clear previous content
      if (iframeRef.current) {
        iframeRef.current.innerHTML = '';
      }

      console.log('Initializing Fawaterak with config:', JSON.stringify(iframeConfig, null, 2));

      // Initialize Fawaterak checkout
      const checkout = new FawaterkCheckout({
        envType: iframeConfig.envType,
        hashKey: iframeConfig.hashKey,
        style: iframeConfig.style,
        version: iframeConfig.version,
        requestBody: iframeConfig.requestBody,
        onSuccessfulPayment: (data: any) => {
          console.log('Payment successful:', data);
          setPaymentStatus('success');
          setTimeout(() => {
            onSuccess?.();
            onClose();
          }, 2000);
        },
        onPaymentFailure: (data: any) => {
          console.log('Payment failed:', data);
          setPaymentStatus('failed');
          onFail?.();
        },
        onClose: () => {
          onClose();
        }
      });

      // Render in container
      if (iframeRef.current) {
        checkout.render(iframeRef.current);
      }

      setIsLoading(false);
      setPaymentStatus('ready');

    } catch (error) {
      console.error('Failed to initialize Fawaterak:', error);
      setIsLoading(false);
      setPaymentStatus('failed');
    }
  }, [iframeConfig, onSuccess, onFail, onClose]);

  // Load SDK only when modal is actually open
  useEffect(() => {
    // Don't load SDK if modal is not open or no config
    if (!isOpen || !iframeConfig) return;

    // Load Fawaterak SDK
    const loadFawaterakSDK = () => {
      // Check if SDK already loaded
      if ((window as any).FawaterkCheckout) {
        sdkLoadedRef.current = true;
        initializePayment();
        return;
      }

      // Remove any existing script first
      const existingScript = document.getElementById('fawaterak-sdk');
      if (existingScript) {
        existingScript.remove();
      }

      const script = document.createElement('script');
      script.id = 'fawaterak-sdk';
      // Use the correct SDK URLs
      script.src = iframeConfig.envType === 'live' 
        ? 'https://app.fawaterk.com/libs/fawaterk/checkout/1.0.2/fawaterk-checkout.min.js'
        : 'https://staging.fawaterk.com/libs/fawaterk/checkout/1.0.2/fawaterk-checkout.min.js';
      script.async = true;
      script.onload = () => {
        console.log('Fawaterak SDK loaded successfully');
        sdkLoadedRef.current = true;
        // Wait a bit for the SDK to initialize
        setTimeout(() => {
          initializePayment();
        }, 500);
      };
      script.onerror = () => {
        console.warn('Failed to load Fawaterak SDK, trying alternative...');
        // Try alternative SDK URL
        const altScript = document.createElement('script');
        altScript.src = 'https://app.fawaterk.com/f.c.sdk.js';
        altScript.async = true;
        altScript.onload = () => {
          console.log('Fawaterak SDK (alt) loaded successfully');
          sdkLoadedRef.current = true;
          setTimeout(() => {
            initializePayment();
          }, 500);
        };
        altScript.onerror = () => {
          console.warn('Failed to load Fawaterak SDK (alternative)');
          setIsLoading(false);
          setPaymentStatus('failed');
        };
        document.body.appendChild(altScript);
      };
      document.body.appendChild(script);
    };

    loadFawaterakSDK();

    // Cleanup
    return () => {
      if (iframeRef.current) {
        iframeRef.current.innerHTML = '';
      }
    };
  }, [isOpen, iframeConfig, initializePayment]);

  // Listen for payment status from URL params
  useEffect(() => {
    if (!isOpen) return;

    const handleMessage = (event: MessageEvent) => {
      if (event.data?.type === 'fawaterak_payment_success') {
        setPaymentStatus('success');
        onSuccess?.();
      } else if (event.data?.type === 'fawaterak_payment_failed') {
        setPaymentStatus('failed');
        onFail?.();
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [isOpen, onSuccess, onFail]);

  // Don't render anything if modal is not open
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      {/* Backdrop */}
      <div 
        className="absolute inset-0 bg-black/80 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Modal */}
      <div 
        className="relative w-full max-w-2xl max-h-[90vh] bg-slate-900 rounded-2xl shadow-2xl overflow-hidden"
        dir={language === 'ar' ? 'rtl' : 'ltr'}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-blue-600 rounded-lg">
              <CreditCard className="h-5 w-5 text-white" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-white">
                {language === 'ar' ? 'إتمام الدفع' : 'Complete Payment'}
              </h2>
              <p className="text-sm text-gray-400">
                {planName} - {planPrice} {currency}
              </p>
            </div>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={onClose}
            className="text-gray-400 hover:text-white"
          >
            <X className="h-5 w-5" />
          </Button>
        </div>

        {/* Content */}
        <div className="p-4">
          {/* Security Badge */}
          <div className="flex items-center justify-center gap-2 mb-4 py-2 px-4 bg-green-900/20 border border-green-500/30 rounded-lg">
            <Shield className="h-4 w-4 text-green-400" />
            <span className="text-sm text-green-400">
              {language === 'ar' ? 'دفع آمن ومشفر' : 'Secure & Encrypted Payment'}
            </span>
          </div>

          {/* Payment Status */}
          {paymentStatus === 'success' && (
            <div className="flex flex-col items-center justify-center py-12">
              <div className="w-20 h-20 bg-green-500 rounded-full flex items-center justify-center mb-4 animate-bounce">
                <CheckCircle className="h-10 w-10 text-white" />
              </div>
              <h3 className="text-xl font-bold text-green-400 mb-2">
                {language === 'ar' ? 'تم الدفع بنجاح!' : 'Payment Successful!'}
              </h3>
              <p className="text-gray-400">
                {language === 'ar' ? 'جارٍ تفعيل اشتراكك...' : 'Activating your subscription...'}
              </p>
            </div>
          )}

          {paymentStatus === 'failed' && (
            <div className="flex flex-col items-center justify-center py-12">
              <div className="w-20 h-20 bg-red-500 rounded-full flex items-center justify-center mb-4">
                <X className="h-10 w-10 text-white" />
              </div>
              <h3 className="text-xl font-bold text-red-400 mb-2">
                {language === 'ar' ? 'فشل الدفع' : 'Payment Failed'}
              </h3>
              <p className="text-gray-400 mb-4">
                {language === 'ar' ? 'حدث خطأ أثناء الدفع. يرجى المحاولة مرة أخرى.' : 'An error occurred. Please try again.'}
              </p>
              <Button onClick={onClose} className="bg-red-600 hover:bg-red-500">
                {language === 'ar' ? 'إغلاق' : 'Close'}
              </Button>
            </div>
          )}

          {(paymentStatus === 'loading' || paymentStatus === 'ready') && (
            <>
              {isLoading && (
                <div className="flex flex-col items-center justify-center py-12">
                  <Loader2 className="h-12 w-12 text-blue-400 animate-spin mb-4" />
                  <p className="text-gray-400">
                    {language === 'ar' ? 'جارٍ تحميل نموذج الدفع...' : 'Loading payment form...'}
                  </p>
                </div>
              )}

              {/* Fawaterak IFrame Container */}
              <div 
                ref={iframeRef} 
                id="fawaterak-checkout-container"
                className={`min-h-[400px] ${isLoading ? 'hidden' : ''}`}
                style={{ minHeight: '450px' }}
              />
            </>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-slate-800 bg-slate-800/50">
          <div className="flex items-center justify-center gap-4 text-xs text-gray-500">
            <span>{language === 'ar' ? 'مدعوم من' : 'Powered by'}</span>
            <img 
              src="https://app.fawaterk.com/assets/images/logo.png" 
              alt="Fawaterak" 
              className="h-5 opacity-60"
              onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

