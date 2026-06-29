'use client';

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Header } from '@/components/dashboard/header';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useToast } from '@/components/ui/use-toast';
import { useLanguageStore } from '@/stores/language.store';
import { t } from '@/lib/i18n';
import { formatRelativeTime, formatCurrency } from '@/lib/utils';
import api, { orderApi } from '@/lib/api';
import {
  Loader2,
  Package,
  User,
  Phone,
  Mail,
  MapPin,
  MessageSquare,
  X,
  Truck,
  CheckCircle,
  XCircle,
  Clock,
  RefreshCw,
  Send,
  ArrowLeft,
} from 'lucide-react';

interface Order {
  id: string;
  orderNumber: string;
  customerName: string | null;
  customerEmail: string | null;
  customerPhone: string | null;
  customerAddress: string | null;
  items: any;
  customerImages?: string | null;
  _customerImages?: any[];
  subtotal: number;
  tax: number;
  shipping: number;
  total: number;
  currency: string;
  status: string;
  channelType?: string | null;
  userIdentifier?: string | null;
  notes: string | null;
  metadata: any;
  confirmedAt?: string | null;
  completedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  conversations: any[];
}

const statusColors: Record<string, string> = {
  PENDING: 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30',
  PROCESSING: 'bg-blue-500/20 text-blue-400 border-blue-500/30',
  SHIPPED: 'bg-purple-500/20 text-purple-400 border-purple-500/30',
  DELIVERED: 'bg-green-500/20 text-green-400 border-green-500/30',
  CANCELLED: 'bg-red-500/20 text-red-400 border-red-500/30',
  REFUNDED: 'bg-gray-500/20 text-gray-400 border-gray-500/30',
};

const statusIcons: Record<string, any> = {
  PENDING: Clock,
  PROCESSING: RefreshCw,
  SHIPPED: Truck,
  DELIVERED: CheckCircle,
  CANCELLED: XCircle,
  REFUNDED: RefreshCw,
};

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'https://workflow.anmka.com/chatbot-api';

// Helper to get full image URL
const getImageUrl = (image: string | null | undefined): string | null => {
  if (!image) return null;
  if (image.startsWith('http://') || image.startsWith('https://') || image.startsWith('data:')) {
    return image;
  }
  // Handle relative paths
  const path = image.startsWith('/') ? image : `/${image}`;
  return `${API_BASE_URL}${path}`;
};

export default function OrderDetailsPage() {
  const params = useParams();
  const router = useRouter();
  const { toast } = useToast();
  const { language } = useLanguageStore();
  const queryClient = useQueryClient();
  const orderId = params?.id as string;
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  const [showChat, setShowChat] = useState(false);
  const [chatData, setChatData] = useState<any[]>([]);
  const [chatLoading, setChatLoading] = useState(false);
  const [showNotificationDialog, setShowNotificationDialog] = useState(false);
  const [pendingStatusUpdate, setPendingStatusUpdate] = useState<{ orderId: string; status: string } | null>(null);

  // Fetch order details
  const { data: order, isLoading } = useQuery({
    queryKey: ['order', orderId],
    queryFn: async () => {
      const response = await api.get(`/orders/${orderId}`);
      return response.data.data as Order;
    },
    enabled: !!orderId,
  });

  // Fetch chat data
  const fetchChatData = async (orderId: string) => {
    setChatLoading(true);
    try {
      const response = await orderApi.getChat(orderId);
      if (response.data.success) {
        setChatData(response.data.data || []);
      }
    } catch (error) {
      console.error('Failed to fetch chat data:', error);
      setChatData([]);
    } finally {
      setChatLoading(false);
    }
  };

  // Update status mutation
  const updateStatusMutation = useMutation({
    mutationFn: async ({ orderId, status, sendNotification }: { orderId: string; status: string; sendNotification?: boolean }) => {
      const response = await orderApi.updateStatus(orderId, status, sendNotification);
      return response.data;
    },
    onSuccess: (data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['order', orderId] });
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      toast({ title: language === 'ar' ? 'تم تحديث حالة الطلب' : 'Order status updated' });
      setShowNotificationDialog(false);
      setPendingStatusUpdate(null);
    },
    onError: (error: any) => {
      toast({
        variant: 'destructive',
        title: language === 'ar' ? 'فشل تحديث الحالة' : 'Failed to update status',
        description: error.response?.data?.error?.message,
      });
      setShowNotificationDialog(false);
      setPendingStatusUpdate(null);
    },
  });

  const handleStatusChange = (orderId: string, status: string) => {
    if (order && order.conversations && order.conversations.length > 0) {
      setPendingStatusUpdate({ orderId, status });
      setShowNotificationDialog(true);
    } else {
      updateStatusMutation.mutate({ orderId, status });
    }
  };

  const handleConfirmNotification = (sendNotification: boolean) => {
    if (pendingStatusUpdate) {
      updateStatusMutation.mutate({
        orderId: pendingStatusUpdate.orderId,
        status: pendingStatusUpdate.status,
        sendNotification
      });
    }
  };

  const getStatusText = (status: string) => {
    const statusMap: Record<string, { ar: string; en: string }> = {
      PENDING: { ar: 'قيد الانتظار', en: 'Pending' },
      PROCESSING: { ar: 'قيد المعالجة', en: 'Processing' },
      SHIPPED: { ar: 'تم الشحن', en: 'Shipped' },
      DELIVERED: { ar: 'تم التسليم', en: 'Delivered' },
      CANCELLED: { ar: 'ملغي', en: 'Cancelled' },
      REFUNDED: { ar: 'مسترد', en: 'Refunded' },
    };
    return language === 'ar' ? statusMap[status]?.ar : statusMap[status]?.en;
  };

  const parseItems = (items: any) => {
    if (typeof items === 'string') {
      try {
        return JSON.parse(items);
      } catch {
        return [];
      }
    }
    return items || [];
  };

  const parseMetadata = (metadata: any) => {
    if (typeof metadata === 'string') {
      try {
        return JSON.parse(metadata);
      } catch {
        return null;
      }
    }
    return metadata;
  };

  const getCustomerImages = (order: Order) => {
    if (order._customerImages && Array.isArray(order._customerImages)) {
      return order._customerImages.map((img: any) => ({
        url: typeof img === 'string' ? img : img.url,
        addedAt: typeof img === 'object' ? img.addedAt : null,
        type: typeof img === 'object' ? img.type : null
      }));
    }
    
    if (order.customerImages) {
      try {
        const parsed = typeof order.customerImages === 'string' 
          ? JSON.parse(order.customerImages) 
          : order.customerImages;
        if (Array.isArray(parsed)) {
          return parsed.map((img: any) => ({
            url: typeof img === 'string' ? img : img.url,
            addedAt: typeof img === 'object' ? img.addedAt : null,
            type: typeof img === 'object' ? img.type : null
          }));
        }
      } catch (e) {
        // Fall through
      }
    }
    
    const metadata = parseMetadata(order.metadata);
    return metadata?.customerImages || [];
  };

  const getChannelBadge = (channelType: string | null | undefined) => {
    if (!channelType) return null;
    const badges: Record<string, { color: string; label: string }> = {
      WHATSAPP: { color: 'bg-green-500/20 text-green-400 border-green-500/30', label: 'WhatsApp' },
      FACEBOOK: { color: 'bg-blue-500/20 text-blue-400 border-blue-500/30', label: 'Facebook' },
      WEB: { color: 'bg-purple-500/20 text-purple-400 border-purple-500/30', label: 'Web' },
    };
    return badges[channelType] || null;
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center" dir={language === 'ar' ? 'rtl' : 'ltr'}>
        <Loader2 className="h-8 w-8 text-blue-400 animate-spin" />
      </div>
    );
  }

  if (!order) {
    return (
      <div className="min-h-screen flex items-center justify-center" dir={language === 'ar' ? 'rtl' : 'ltr'}>
        <div className="text-center">
          <p className="text-gray-400">{language === 'ar' ? 'الطلب غير موجود' : 'Order not found'}</p>
          <Button onClick={() => router.push('/dashboard/orders')} className="mt-4">
            {language === 'ar' ? 'العودة إلى الطلبات' : 'Back to Orders'}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen" dir={language === 'ar' ? 'rtl' : 'ltr'}>
      <Header
        title={order.orderNumber}
        description={formatRelativeTime(order.createdAt)}
      />

      <div className="p-3 sm:p-4 md:p-6">
        <div className="mb-4">
          <Button
            variant="ghost"
            onClick={() => router.push('/dashboard/orders')}
            className="gap-2"
          >
            <ArrowLeft className="h-4 w-4" />
            {language === 'ar' ? 'العودة إلى الطلبات' : 'Back to Orders'}
          </Button>
        </div>

        <Card className="bg-slate-900 border-slate-800">
          <CardContent className="p-4 sm:p-6 space-y-6">
            {/* Status */}
            <div className="space-y-2">
              <Label className="text-gray-300">{t('orders.orderStatus', language)}</Label>
              <div className="flex flex-wrap gap-2">
                {['PENDING', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED'].map((status) => (
                  <Button
                    key={status}
                    variant={order.status === status ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => handleStatusChange(order.id, status)}
                    disabled={updateStatusMutation.isPending}
                    className={order.status === status ? 'bg-blue-600' : 'border-slate-700'}
                  >
                    {getStatusText(status)}
                  </Button>
                ))}
              </div>
            </div>

            {/* Customer Info */}
            <div className="space-y-2">
              <Label className="text-gray-300">{language === 'ar' ? 'بيانات العميل' : 'Customer Info'}</Label>
              <div className="grid grid-cols-2 gap-4 p-4 rounded-lg bg-slate-800/50">
                <div className="flex items-center gap-2 text-gray-300">
                  <User className="h-4 w-4 text-gray-500" />
                  <span>{order.customerName || '-'}</span>
                </div>
                <div className="flex items-center gap-2 text-gray-300">
                  <Phone className="h-4 w-4 text-gray-500" />
                  <span dir="ltr">{order.customerPhone || '-'}</span>
                </div>
                <div className="flex items-center gap-2 text-gray-300">
                  <Mail className="h-4 w-4 text-gray-500" />
                  <span>{order.customerEmail || '-'}</span>
                </div>
                <div className="flex items-center gap-2 text-gray-300">
                  <MapPin className="h-4 w-4 text-gray-500" />
                  <span>{order.customerAddress || '-'}</span>
                </div>
              </div>
            </div>

            {/* Items */}
            <div className="space-y-2">
              <Label className="text-gray-300">{t('orders.orderItems', language)}</Label>
              <div className="space-y-2">
                {parseItems(order.items).map((item: any, index: number) => (
                  <div key={index} className="p-3 rounded-lg bg-slate-800/50 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3 flex-1">
                        {getImageUrl(item.image) && (
                          <img 
                            src={getImageUrl(item.image)!} 
                            alt={item.name} 
                            className="w-16 h-16 rounded-lg object-cover border border-slate-700 cursor-pointer hover:opacity-80 transition-opacity"
                            onClick={() => setLightboxImage(getImageUrl(item.image))}
                            onError={(e) => {
                              e.currentTarget.style.display = 'none';
                            }}
                          />
                        )}
                        <div className="flex-1">
                          <p className="text-white font-medium">{item.name}</p>
                          <p className="text-sm text-gray-400">
                            {item.quantity} x {formatCurrency(item.price, order.currency)}
                          </p>
                          {item.size && (
                            <p className="text-xs text-gray-500 mt-1">
                              {language === 'ar' ? 'المقاس' : 'Size'}: {item.size}
                            </p>
                          )}
                          {item.color && (
                            <p className="text-xs text-gray-500 mt-1">
                              {language === 'ar' ? 'اللون' : 'Color'}: {item.color}
                            </p>
                          )}
                        </div>
                      </div>
                      <p className="text-white font-medium">
                        {formatCurrency(item.price * (item.quantity || 1), order.currency)}
                      </p>
                    </div>
                    
                    {/* Extra Fees with Customization Data */}
                    {item.selectedExtras && item.selectedExtras.length > 0 && (
                      <div className="mt-3 pt-3 border-t border-slate-700 space-y-2">
                        <p className="text-xs text-gray-400 font-medium">
                          {language === 'ar' ? 'الخيارات الإضافية:' : 'Extra Options:'}
                        </p>
                        {item.selectedExtras.map((extra: any, extraIndex: number) => (
                          <div key={extraIndex} className="bg-slate-900/50 rounded-lg p-2 space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="text-sm text-gray-300">{extra.name}</span>
                              <span className="text-sm text-gray-400">
                                +{formatCurrency(extra.price || 0, order.currency)}
                              </span>
                            </div>
                            
                            {/* Customization Details */}
                            {extra.customization && (
                              <div className="mt-2 pt-2 border-t border-slate-800 space-y-2">
                                <p className="text-xs text-gray-500 font-medium">
                                  {language === 'ar' ? 'تفاصيل التخصيص:' : 'Customization Details:'}
                                </p>
                                
                                {/* Text Display */}
                                {extra.customization.text && (
                                  <div className="bg-slate-800/50 p-2 rounded">
                                    <p className="text-xs text-gray-500 mb-1">
                                      {language === 'ar' ? 'النص:' : 'Text:'}
                                    </p>
                                    <p className="text-sm text-gray-300 font-medium">
                                      {extra.customization.text}
                                    </p>
                                  </div>
                                )}
                                
                                {/* Logo Display */}
                                {extra.customization.hasLogo && (
                                  <div>
                                    <p className="text-xs text-gray-500 mb-2">
                                      {language === 'ar' ? 'اللوجو:' : 'Logo:'}
                                    </p>
                                    {extra.customization.logoBase64 ? (
                                      <div className="relative inline-block">
                                        <img 
                                          src={extra.customization.logoBase64} 
                                          alt="Customization logo" 
                                          className="h-32 w-32 object-contain rounded-lg border border-slate-700 cursor-pointer hover:opacity-80 transition-opacity"
                                          onClick={() => setLightboxImage(extra.customization.logoBase64)}
                                          onError={(e) => {
                                            e.currentTarget.style.display = 'none';
                                          }}
                                        />
                                      </div>
                                    ) : (
                                      <p className="text-xs text-gray-400">
                                        {language === 'ar' ? 'تم رفع اللوجو' : 'Logo uploaded'}
                                      </p>
                                    )}
                                  </div>
                                )}
                                
                                {/* Text Position Display */}
                                {extra.customization.text && extra.customization.textPosition && (
                                  <p className="text-xs text-gray-400">
                                    <span className="text-gray-500">
                                      {language === 'ar' ? 'موضع النص:' : 'Text Position:'}
                                    </span>{' '}
                                    <span className="font-medium">{extra.customization.textPosition}</span>
                                  </p>
                                )}
                                
                                {/* Logo Position Display */}
                                {extra.customization.hasLogo && extra.customization.logoPosition && (
                                  <p className="text-xs text-gray-400">
                                    <span className="text-gray-500">
                                      {language === 'ar' ? 'موضع اللوجو:' : 'Logo Position:'}
                                    </span>{' '}
                                    <span className="font-medium">{extra.customization.logoPosition}</span>
                                  </p>
                                )}
                                
                                {/* Fallback: Old position field */}
                                {!extra.customization.textPosition && !extra.customization.logoPosition && extra.customization.position && (
                                  <p className="text-xs text-gray-400">
                                    <span className="text-gray-500">
                                      {language === 'ar' ? 'المكان على التيشرت:' : 'Position on T-shirt:'}
                                    </span>{' '}
                                    <span className="font-medium">{extra.customization.position}</span>
                                  </p>
                                )}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Customer Images */}
            {getCustomerImages(order).length > 0 && (
              <div className="space-y-2">
                <Label className="text-gray-300 flex items-center gap-2">
                  <span>
                    {getCustomerImages(order).some((img: any) => img.type === 'payment_screenshot')
                      ? (language === 'ar' ? '📷 صور من العميل (بما في ذلك صورة التحويل)' : '📷 Images from Customer (Including Payment Screenshot)')
                      : (language === 'ar' ? '📷 صور من العميل' : '📷 Images from Customer')
                    }
                  </span>
                  <Badge variant="outline" className="text-xs border-slate-600">
                    {getCustomerImages(order).length}
                  </Badge>
                </Label>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                  {getCustomerImages(order).map((img: any, index: number) => (
                    <div key={index} className="relative group">
                      {img.type === 'payment_screenshot' && (
                        <div className="absolute top-1 left-1 bg-green-500 text-white text-[10px] px-1.5 py-0.5 rounded z-10 font-medium">
                          {language === 'ar' ? 'تحويل' : 'Payment'}
                        </div>
                      )}
                      <img 
                        src={img.url} 
                        alt={img.type === 'payment_screenshot' ? (language === 'ar' ? 'صورة التحويل' : 'Payment screenshot') : `Customer image ${index + 1}`}
                        className="w-full h-28 rounded-lg object-contain bg-slate-800 border border-slate-700 cursor-pointer hover:border-blue-500 transition-all hover:scale-105"
                        onClick={() => setLightboxImage(img.url)}
                        onError={(e) => {
                          e.currentTarget.parentElement!.style.display = 'none';
                        }}
                      />
                      <div className="absolute bottom-1 right-1 bg-black/60 text-white text-xs px-1.5 py-0.5 rounded">
                        #{index + 1}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Channel Type Badge */}
            {order.channelType && (
              <div className="space-y-2">
                <Label className="text-gray-300">{language === 'ar' ? 'قناة الطلب' : 'Order Channel'}</Label>
                <div className="flex items-center gap-2">
                  {getChannelBadge(order.channelType) && (
                    <Badge className={`${getChannelBadge(order.channelType)!.color} border`}>
                      {getChannelBadge(order.channelType)!.label}
                    </Badge>
                  )}
                  {order.userIdentifier && (
                    <span className="text-sm text-gray-400" dir="ltr">
                      {order.userIdentifier}
                    </span>
                  )}
                </div>
              </div>
            )}

            {/* Confirmation Status */}
            {order.confirmedAt && (
              <div className="flex items-center gap-2 text-sm text-green-400">
                <CheckCircle className="h-4 w-4" />
                <span>
                  {language === 'ar' 
                    ? `تم تأكيد الطلب بواسطة العميل` 
                    : `Confirmed by customer`}
                </span>
              </div>
            )}

            {/* Totals */}
            <div className="space-y-2 p-4 rounded-lg bg-slate-800/50">
              <div className="flex justify-between text-gray-400">
                <span>{language === 'ar' ? 'المجموع الفرعي' : 'Subtotal'}</span>
                <span>{formatCurrency(order.subtotal, order.currency)}</span>
              </div>
              {order.tax > 0 && (
                <div className="flex justify-between text-gray-400">
                  <span>{language === 'ar' ? 'الضريبة' : 'Tax'}</span>
                  <span>{formatCurrency(order.tax, order.currency)}</span>
                </div>
              )}
              {order.shipping > 0 && (
                <div className="flex justify-between text-gray-400">
                  <span>{language === 'ar' ? 'الشحن' : 'Shipping'}</span>
                  <span>{formatCurrency(order.shipping, order.currency)}</span>
                </div>
              )}
              <div className="flex justify-between text-white font-bold text-lg pt-2 border-t border-slate-700">
                <span>{t('common.total', language)}</span>
                <span>{formatCurrency(order.total, order.currency)}</span>
              </div>
            </div>

            {/* Notes */}
            {order.notes && (
              <div className="space-y-2">
                <Label className="text-gray-300">{language === 'ar' ? 'ملاحظات' : 'Notes'}</Label>
                <p className="p-3 rounded-lg bg-slate-800/50 text-gray-300">
                  {order.notes}
                </p>
              </div>
            )}

            {/* Chat Button */}
            {order.conversations?.length > 0 && (
              <Button
                onClick={() => {
                  setShowChat(true);
                  fetchChatData(order.id);
                }}
                className="w-full bg-blue-600 hover:bg-blue-500"
              >
                <MessageSquare className="h-4 w-4 mr-2" />
                {t('orders.openChat', language)}
              </Button>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Notification Dialog */}
      {showNotificationDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
          <Card className="w-full max-w-md mx-4 bg-slate-900 border-slate-700">
            <CardHeader>
              <CardTitle className="text-white flex items-center gap-2">
                <Send className="h-5 w-5 text-blue-400" />
                {language === 'ar' ? 'إرسال إشعار للعميل' : 'Send Notification to Customer'}
              </CardTitle>
              <CardDescription className="text-gray-400">
                {language === 'ar' 
                  ? 'هل تريد إرسال رسالة للعميل لإعلامه بتحديث حالة الطلب؟'
                  : 'Do you want to send a message to the customer to notify them about the order status update?'}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex gap-2 justify-end">
                <Button
                  variant="outline"
                  onClick={() => {
                    setShowNotificationDialog(false);
                    if (pendingStatusUpdate) {
                      updateStatusMutation.mutate({
                        orderId: pendingStatusUpdate.orderId,
                        status: pendingStatusUpdate.status,
                        sendNotification: false
                      });
                    }
                  }}
                  className="border-slate-700"
                  disabled={updateStatusMutation.isPending}
                >
                  {language === 'ar' ? 'تحديث فقط' : 'Update Only'}
                </Button>
                <Button
                  onClick={() => handleConfirmNotification(true)}
                  className="bg-blue-600 hover:bg-blue-500"
                  disabled={updateStatusMutation.isPending}
                >
                  {updateStatusMutation.isPending ? (
                    <>
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      {language === 'ar' ? 'جاري الإرسال...' : 'Sending...'}
                    </>
                  ) : (
                    <>
                      <Send className="h-4 w-4 mr-2" />
                      {language === 'ar' ? 'تحديث وإرسال' : 'Update & Send'}
                    </>
                  )}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Image Lightbox */}
      {lightboxImage && (
        <div 
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 backdrop-blur-sm"
          onClick={() => setLightboxImage(null)}
        >
          <div className="relative max-w-4xl max-h-[90vh] p-4">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setLightboxImage(null)}
              className="absolute top-2 right-2 bg-black/50 hover:bg-black/70 text-white z-10"
            >
              <X className="h-6 w-6" />
            </Button>
            <img 
              src={lightboxImage} 
              alt="Full size"
              className="max-w-full max-h-[90vh] object-contain rounded-lg"
              onClick={(e) => e.stopPropagation()}
            />
          </div>
        </div>
      )}
    </div>
  );
}

