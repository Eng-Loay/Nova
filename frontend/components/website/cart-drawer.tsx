'use client';

import { useEffect, useRef, useState } from 'react';
import { X, Minus, Plus, Trash2, ShoppingBag, ArrowLeft, ArrowRight } from 'lucide-react';
import Image from 'next/image';
import { useCart } from '@/contexts/cart-context';

interface CartDrawerProps {
  primaryColor: string;
  secondaryColor: string;
  isDark: boolean;
  lang: 'ar' | 'en';
  onCheckout: () => void;
  getImageUrl: (image: string) => string;
}

export function CartDrawer({
  primaryColor,
  secondaryColor,
  isDark,
  lang,
  onCheckout,
  getImageUrl,
}: CartDrawerProps) {
  const { items, isOpen, setIsOpen, removeItem, updateQuantity, getTotal, clearCart } = useCart();
  const drawerRef = useRef<HTMLDivElement>(null);
  const [localItems, setLocalItems] = useState(items);
  
  // Reload cart from localStorage when drawer opens to ensure fresh data
  useEffect(() => {
    if (isOpen && typeof window !== 'undefined') {
      try {
        const savedCart = localStorage.getItem('cart');
        if (savedCart) {
          const parsedCart = JSON.parse(savedCart);
          setLocalItems(parsedCart);
        }
      } catch (e) {
        console.error('Error reloading cart:', e);
      }
    }
  }, [isOpen]);
  
  // Sync localItems with items from context
  useEffect(() => {
    setLocalItems(items);
  }, [items]);
  
  // Use localItems for display to ensure fresh data
  const displayItems = isOpen ? localItems : items;

  // Close on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (drawerRef.current && !drawerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.body.style.overflow = 'hidden';
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.body.style.overflow = '';
    };
  }, [isOpen, setIsOpen]);

  // Close on escape
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [setIsOpen]);

  const formatPrice = (price: number, currency: string = 'EGP') => {
    return new Intl.NumberFormat('ar-EG', {
      style: 'decimal',
      minimumFractionDigits: 0,
      maximumFractionDigits: 2
    }).format(price) + ' ' + currency;
  };

  const textColor = isDark ? 'text-white' : 'text-gray-900';
  const textMuted = isDark ? 'text-gray-400' : 'text-gray-600';
  const bgMain = isDark ? 'bg-slate-900' : 'bg-white';
  const bgSecondary = isDark ? 'bg-slate-800' : 'bg-gray-50';
  const borderColor = isDark ? 'border-slate-700' : 'border-gray-200';

  const getItemTotal = (item: typeof displayItems[0]) => {
    let total = item.price * item.quantity;
    if (item.selectedExtras) {
      const extrasTotal = item.selectedExtras.reduce((sum, extra) => sum + extra.price, 0);
      total += extrasTotal * item.quantity;
    }
    return total;
  };
  
  // Calculate total from displayItems
  const getDisplayTotal = () => {
    return displayItems.reduce((total, item) => {
      let itemTotal = item.price * item.quantity;
      if (item.selectedExtras) {
        const extrasTotal = item.selectedExtras.reduce((sum, extra) => sum + extra.price, 0);
        itemTotal += extrasTotal * item.quantity;
      }
      return total + itemTotal;
    }, 0);
  };

  return (
    <>
      {/* Backdrop */}
      <div 
        className={`fixed inset-0 z-50 bg-black/60 backdrop-blur-sm transition-opacity duration-300 ${
          isOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      />

      {/* Drawer */}
      <div
        ref={drawerRef}
        className={`fixed top-0 ${lang === 'ar' ? 'left-0' : 'right-0'} z-50 h-full w-full sm:w-[420px] ${bgMain} shadow-2xl transition-transform duration-300 flex flex-col ${
          isOpen 
            ? 'translate-x-0' 
            : lang === 'ar' ? '-translate-x-full' : 'translate-x-full'
        }`}
        dir={lang === 'ar' ? 'rtl' : 'ltr'}
      >
        {/* Header */}
        <div 
          className="flex items-center justify-between p-4 border-b"
          style={{ borderColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)' }}
        >
          <div className="flex items-center gap-3">
            <div 
              className="w-10 h-10 rounded-xl flex items-center justify-center"
              style={{ backgroundColor: `${primaryColor}20` }}
            >
              <ShoppingBag className="h-5 w-5" style={{ color: primaryColor }} />
            </div>
            <div>
              <h2 className={`font-bold ${textColor} font-cairo`}>
                {lang === 'ar' ? 'سلة التسوق' : 'Shopping Cart'}
              </h2>
              <p className={`text-sm ${textMuted} font-cairo`}>
                {displayItems.length} {lang === 'ar' ? 'منتج' : 'items'}
              </p>
            </div>
          </div>
          <button
            onClick={() => setIsOpen(false)}
            className={`p-2 rounded-lg transition-colors ${isDark ? 'hover:bg-slate-800' : 'hover:bg-gray-100'}`}
          >
            <X className={`h-5 w-5 ${textMuted}`} />
          </button>
        </div>

        {/* Cart Items */}
        <div className="flex-1 overflow-y-auto p-4">
          {displayItems.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-center">
              <div 
                className="w-24 h-24 rounded-full flex items-center justify-center mb-4"
                style={{ backgroundColor: `${primaryColor}15` }}
              >
                <ShoppingBag className="h-12 w-12" style={{ color: `${primaryColor}50` }} />
              </div>
              <h3 className={`text-lg font-bold ${textColor} font-cairo mb-2`}>
                {lang === 'ar' ? 'السلة فارغة' : 'Cart is empty'}
              </h3>
              <p className={`${textMuted} font-cairo text-sm`}>
                {lang === 'ar' ? 'أضف منتجات للبدء بالتسوق' : 'Add products to start shopping'}
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {displayItems.map((item) => (
                <div 
                  key={item.id} 
                  className={`${bgSecondary} rounded-2xl p-4 border ${borderColor}`}
                >
                  <div className="flex gap-4">
                    {/* Image */}
                    <div className="relative w-20 h-20 flex-shrink-0 rounded-xl overflow-hidden">
                      <Image
                        src={getImageUrl(item.image)}
                        alt={item.title}
                        fill
                        className="object-cover"
                      />
                    </div>

                    {/* Details */}
                    <div className="flex-1 min-w-0">
                      <h4 className={`font-bold ${textColor} text-sm font-cairo line-clamp-2`}>
                        {item.title}
                      </h4>
                      
                      {/* Options */}
                      <div className={`text-xs ${textMuted} font-cairo mt-1 space-y-0.5`}>
                        {item.selectedSize && (
                          <p>{lang === 'ar' ? 'المقاس' : 'Size'}: {item.selectedSize}</p>
                        )}
                        {item.selectedColor && (
                          <p>{lang === 'ar' ? 'اللون' : 'Color'}: {item.selectedColor}</p>
                        )}
                        {item.selectedExtras && item.selectedExtras.length > 0 && (
                          <p>
                            {lang === 'ar' ? 'إضافات' : 'Extras'}: {item.selectedExtras.map(e => e.name).join('، ')}
                          </p>
                        )}
                      </div>

                      {/* Price */}
                      <p className="text-sm font-bold font-cairo mt-2" style={{ color: primaryColor }}>
                        {formatPrice(getItemTotal(item), item.currency)}
                      </p>
                    </div>

                    {/* Remove Button */}
                    <button
                      onClick={() => {
                        removeItem(item.id);
                        // Refresh page to ensure cart state is updated
                        setTimeout(() => window.location.reload(), 100);
                      }}
                      className="p-1.5 h-fit rounded-lg text-red-400 hover:bg-red-500/20 transition-colors"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  {/* Quantity Controls */}
                  <div className="flex items-center justify-between mt-4 pt-4 border-t" style={{ borderColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)' }}>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => {
                          updateQuantity(item.id, item.quantity - 1);
                          // Refresh page to ensure cart state is updated
                          setTimeout(() => window.location.reload(), 100);
                        }}
                        className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${
                          isDark ? 'bg-slate-700 hover:bg-slate-600' : 'bg-gray-200 hover:bg-gray-300'
                        }`}
                      >
                        <Minus className="h-4 w-4" />
                      </button>
                      <span className={`w-8 text-center font-bold ${textColor} font-cairo`}>
                        {item.quantity}
                      </span>
                      <button
                        onClick={() => {
                          updateQuantity(item.id, item.quantity + 1);
                          // Refresh page to ensure cart state is updated
                          setTimeout(() => window.location.reload(), 100);
                        }}
                        className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${
                          isDark ? 'bg-slate-700 hover:bg-slate-600' : 'bg-gray-200 hover:bg-gray-300'
                        }`}
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>
                    <span className={`text-xs ${textMuted} font-cairo`}>
                      {formatPrice(item.price, item.currency)} × {item.quantity}
                    </span>
                  </div>
                </div>
              ))}

              {/* Clear Cart */}
              <button
                onClick={() => {
                  clearCart();
                  // Refresh page to ensure cart state is updated
                  setTimeout(() => window.location.reload(), 100);
                }}
                className={`w-full py-2 text-sm font-cairo text-red-400 hover:text-red-300 transition-colors`}
              >
                {lang === 'ar' ? 'إفراغ السلة' : 'Clear Cart'}
              </button>
            </div>
          )}
        </div>

        {/* Footer - Checkout */}
        {displayItems.length > 0 && (
          <div 
            className={`p-4 border-t ${borderColor}`}
            style={{ backgroundColor: isDark ? 'rgba(15, 23, 42, 0.95)' : 'rgba(255,255,255,0.95)' }}
          >
            {/* Subtotal */}
            <div className="flex items-center justify-between mb-4">
              <span className={`${textMuted} font-cairo`}>
                {lang === 'ar' ? 'المجموع الفرعي' : 'Subtotal'}
              </span>
              <span className={`text-xl font-bold ${textColor} font-cairo`}>
                {formatPrice(getDisplayTotal(), displayItems[0]?.currency || 'EGP')}
              </span>
            </div>

            {/* Checkout Button */}
            <button
              onClick={() => {
                setIsOpen(false);
                onCheckout();
              }}
              className="w-full flex items-center justify-center gap-3 py-4 rounded-2xl text-white font-bold font-cairo transition-all hover:-translate-y-0.5"
              style={{ 
                background: `linear-gradient(135deg, ${primaryColor} 0%, ${secondaryColor} 100%)`,
                boxShadow: `0 10px 30px ${primaryColor}40`
              }}
            >
              <span>{lang === 'ar' ? 'إتمام الطلب' : 'Checkout'}</span>
              {lang === 'ar' ? <ArrowLeft className="h-5 w-5" /> : <ArrowRight className="h-5 w-5" />}
            </button>

            <p className={`text-xs text-center ${textMuted} font-cairo mt-3`}>
              {lang === 'ar' ? 'الشحن والضرائب تُحسب عند الدفع' : 'Shipping and taxes calculated at checkout'}
            </p>
          </div>
        )}
      </div>
    </>
  );
}

export default CartDrawer;



