'use client';

import { createPortal } from 'react-dom';
import { Loader2, Package, Phone, User, MapPin, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export interface VoiceOrderPreviewItem {
  name: string;
  quantity: number;
  price: number;
  currency?: string;
  image?: string | null;
}

export interface VoiceOrderPreview {
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  customerAddress?: string;
  notes?: string;
  items: VoiceOrderPreviewItem[];
  subtotal: number;
  shipping: number;
  total: number;
  currency: string;
}

interface VoiceOrderConfirmModalProps {
  preview: VoiceOrderPreview;
  confirming?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  resolveImageUrl: (image?: string | null) => string | null;
}

export function VoiceOrderConfirmModal({
  preview,
  confirming = false,
  onConfirm,
  onCancel,
  resolveImageUrl,
}: VoiceOrderConfirmModalProps) {
  const currency = preview.currency || 'EGP';

  if (typeof document === 'undefined') return null;

  const modal = (
    <div
      className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/85 backdrop-blur-md p-3 sm:p-4"
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-labelledby="voice-order-title"
    >
      <div
        className={cn(
          'relative w-full max-w-md max-h-[92vh] overflow-y-auto rounded-2xl border shadow-2xl',
          'bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 border-white/10',
          'animate-in zoom-in-95 duration-300'
        )}
      >
        {!confirming && (
          <button
            type="button"
            onClick={onCancel}
            className="absolute top-3 left-3 z-10 rounded-full p-1.5 text-gray-400 hover:text-white hover:bg-white/10 transition-colors"
            aria-label="إلغاء"
          >
            <X className="h-5 w-5" />
          </button>
        )}

        <div className="px-5 py-6 text-center border-b border-white/10 bg-gradient-to-b from-orange-500/20 to-amber-500/5">
          <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-2xl bg-orange-500/20">
            <Package className="h-9 w-9 text-orange-300" />
          </div>
          <h2 id="voice-order-title" className="text-xl font-bold text-white mb-1">
            راجع طلبك
          </h2>
          <p className="text-sm text-gray-400">
            تأكد من البيانات على الشاشة ثم اضغط تأكيد أو قل «أكد»
          </p>
          <p className="mt-3 inline-flex items-center gap-2 rounded-full bg-white/5 border border-white/10 px-4 py-1.5 text-sm font-mono text-orange-200">
            #{preview.orderNumber}
          </p>
        </div>

        <div className="px-5 py-4 space-y-3 border-b border-white/10">
          <div className="flex items-center gap-2 text-sm text-gray-300">
            <User className="h-4 w-4 text-orange-300 shrink-0" />
            <span>{preview.customerName}</span>
          </div>
          <div className="flex items-center gap-2 text-sm text-gray-300">
            <Phone className="h-4 w-4 text-orange-300 shrink-0" />
            <span dir="ltr">{preview.customerPhone}</span>
          </div>
          {preview.customerAddress ? (
            <div className="flex items-start gap-2 text-sm text-gray-300">
              <MapPin className="h-4 w-4 text-orange-300 shrink-0 mt-0.5" />
              <span>{preview.customerAddress}</span>
            </div>
          ) : null}
        </div>

        <div className="px-5 py-4 space-y-3">
          <p className="text-xs font-semibold tracking-wide text-gray-500 uppercase">المنتجات</p>
          {preview.items.map((item, idx) => {
            const imageUrl = resolveImageUrl(item.image);
            const lineTotal = item.price * item.quantity;
            return (
              <div
                key={`${item.name}-${idx}`}
                className="flex gap-3 rounded-xl border border-white/10 bg-white/5 p-3"
              >
                <div className="h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-slate-800 border border-white/10">
                  {imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={imageUrl} alt={item.name} className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center">
                      <Package className="h-6 w-6 text-gray-600" />
                    </div>
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-white truncate">{item.name}</p>
                  <p className="text-sm text-gray-400 mt-0.5">
                    {item.quantity} × {item.price} {currency}
                  </p>
                  <p className="text-sm font-semibold text-orange-300 mt-1">
                    {lineTotal} {currency}
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        <div className="px-5 py-4 border-t border-white/10 space-y-2 text-sm">
          <div className="flex justify-between text-gray-400">
            <span>المجموع</span>
            <span>{preview.subtotal} {currency}</span>
          </div>
          {preview.shipping > 0 ? (
            <div className="flex justify-between text-gray-400">
              <span>التوصيل</span>
              <span>{preview.shipping} {currency}</span>
            </div>
          ) : null}
          <div className="flex justify-between text-base font-bold text-white pt-1">
            <span>الإجمالي</span>
            <span className="text-emerald-400">{preview.total} {currency}</span>
          </div>
        </div>

        <div className="px-5 pb-5 flex flex-col sm:flex-row gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={confirming}
            onClick={onCancel}
            className="flex-1 border-white/20 bg-transparent text-white hover:bg-white/10"
          >
            إلغاء
          </Button>
          <Button
            type="button"
            disabled={confirming}
            onClick={onConfirm}
            className="flex-1 bg-orange-600 hover:bg-orange-500 text-white font-semibold"
          >
            {confirming ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin ml-2" />
                جاري التسجيل…
              </>
            ) : (
              'تأكيد الطلب'
            )}
          </Button>
        </div>
      </div>
    </div>
  );

  return createPortal(modal, document.body);
}
