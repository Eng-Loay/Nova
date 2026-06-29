'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Header } from '@/components/dashboard/header';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Checkbox } from '@/components/ui/checkbox';
import { useToast } from '@/components/ui/use-toast';
import { useLanguageStore } from '@/stores/language.store';
import { t } from '@/lib/i18n';
import { formatRelativeTime, formatCurrency } from '@/lib/utils';
import api, { orderApi } from '@/lib/api';
import {
  Search,
  Loader2,
  ShoppingCart,
  Package,
  User,
  Phone,
  Mail,
  MapPin,
  MessageSquare,
  Eye,
  ChevronDown,
  X,
  Truck,
  CheckCircle,
  XCircle,
  Clock,
  RefreshCw,
  Send,
  Trash2,
  Download,
  Upload,
} from 'lucide-react';

interface Order {
  id: string;
  orderNumber: string;
  customerName: string | null;
  customerEmail: string | null;
  customerPhone: string | null;
  customerAddress: string | null;
  items: any;
  customerImages?: string | null; // JSON array of image URLs
  _customerImages?: any[];        // Pre-parsed customer images from API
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

export default function OrdersPage() {
  const router = useRouter();
  const { toast } = useToast();
  const { language } = useLanguageStore();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [showChat, setShowChat] = useState(false);
  const [chatData, setChatData] = useState<any[]>([]);
  const [chatLoading, setChatLoading] = useState(false);
  const [showNotificationDialog, setShowNotificationDialog] = useState(false);
  const [pendingStatusUpdate, setPendingStatusUpdate] = useState<{ orderId: string; status: string } | null>(null);
  const [selectedOrderIds, setSelectedOrderIds] = useState<Set<string>>(new Set());
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [showImportDialog, setShowImportDialog] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);

  // Fetch chat data for an order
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

  // Open chat modal with data
  const openChatModal = async (order: Order) => {
    setSelectedOrder(order);
    setShowChat(true);
    await fetchChatData(order.id);
  };

  // Toggle single order selection
  const toggleOrderSelection = (orderId: string) => {
    setSelectedOrderIds(prev => {
      const newSet = new Set(prev);
      if (newSet.has(orderId)) {
        newSet.delete(orderId);
      } else {
        newSet.add(orderId);
      }
      return newSet;
    });
  };

  // Toggle select all
  const toggleSelectAll = () => {
    if (!data || data.length === 0) return;
    if (selectedOrderIds.size === data.length) {
      setSelectedOrderIds(new Set());
    } else {
      setSelectedOrderIds(new Set(data.map((o: Order) => o.id)));
    }
  };

  // Delete multiple orders mutation
  const deleteOrdersMutation = useMutation({
    mutationFn: async (orderIds: string[]) => {
      const response = await orderApi.deleteBatch(orderIds);
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      queryClient.invalidateQueries({ queryKey: ['orders', 'stats'] });
      setSelectedOrderIds(new Set());
      setShowDeleteDialog(false);
      toast({
        title: language === 'ar' ? 'تم حذف الطلبات بنجاح' : 'Orders deleted successfully',
      });
    },
    onError: (error: any) => {
      toast({
        variant: 'destructive',
        title: language === 'ar' ? 'فشل حذف الطلبات' : 'Failed to delete orders',
        description: error.response?.data?.error?.message,
      });
    },
  });

  // Import orders mutation
  const importOrdersMutation = useMutation({
    mutationFn: async (file: File) => {
      const response = await orderApi.import(file);
      return response.data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      queryClient.invalidateQueries({ queryKey: ['orders', 'stats'] });
      setShowImportDialog(false);
      setImportFile(null);
      toast({
        title: language === 'ar' 
          ? `تم استيراد ${data.data?.imported || 0} طلب بنجاح`
          : `Successfully imported ${data.data?.imported || 0} orders`,
      });
    },
    onError: (error: any) => {
      toast({
        variant: 'destructive',
        title: language === 'ar' ? 'فشل استيراد الطلبات' : 'Failed to import orders',
        description: error.response?.data?.error?.message || (language === 'ar' 
          ? 'يرجى التأكد من صحة ملف CSV/Excel'
          : 'Please ensure the CSV/Excel file is valid'),
      });
    },
  });

  const handleDeleteSelected = () => {
    if (selectedOrderIds.size === 0) return;
    deleteOrdersMutation.mutate(Array.from(selectedOrderIds));
  };

  const handleImportFile = () => {
    if (!importFile) return;
    importOrdersMutation.mutate(importFile);
  };

  // Fetch orders
  const { data, isLoading } = useQuery({
    queryKey: ['orders', search, statusFilter],
    queryFn: async () => {
      const response = await api.get('/orders', {
        params: { search, status: statusFilter, limit: 50 }
      });
      return response.data.data;
    },
  });

  // Fetch order stats
  const { data: stats } = useQuery({
    queryKey: ['orders', 'stats'],
    queryFn: async () => {
      const response = await api.get('/orders/stats/summary');
      return response.data.data;
    },
  });

  // Update status mutation
  const updateStatusMutation = useMutation({
    mutationFn: async ({ orderId, status, sendNotification }: { orderId: string; status: string; sendNotification?: boolean }) => {
      const response = await orderApi.updateStatus(orderId, status, sendNotification);
      return response.data;
    },
    onSuccess: (data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      toast({ title: language === 'ar' ? 'تم تحديث حالة الطلب' : 'Order status updated' });
      
      // Update selected order if it's the one being updated
      if (selectedOrder && selectedOrder.id === variables.orderId) {
        setSelectedOrder({ ...selectedOrder, status: variables.status });
      }
      
      // Close notification dialog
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

  // Send notification mutation
  const sendNotificationMutation = useMutation({
    mutationFn: async (orderId: string) => {
      const response = await orderApi.sendStatusNotification(orderId);
      return response.data;
    },
    onSuccess: () => {
      toast({ title: language === 'ar' ? 'تم إرسال الإشعار للعميل' : 'Notification sent to customer' });
      setShowNotificationDialog(false);
      setPendingStatusUpdate(null);
    },
    onError: (error: any) => {
      toast({
        variant: 'destructive',
        title: language === 'ar' ? 'فشل إرسال الإشعار' : 'Failed to send notification',
        description: error.response?.data?.error?.message,
      });
    },
  });

  const handleStatusChange = (orderId: string, status: string) => {
    // Check if order has conversations (can send notification)
    const order = data?.find((o: Order) => o.id === orderId);
    if (order && order.conversations && order.conversations.length > 0) {
      // Show dialog to ask if user wants to send notification
      setPendingStatusUpdate({ orderId, status });
      setShowNotificationDialog(true);
    } else {
      // No conversations, just update status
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
    // Try pre-parsed images first
    if (order._customerImages && Array.isArray(order._customerImages)) {
      return order._customerImages.map((img: any) => ({
        url: typeof img === 'string' ? img : img.url,
        addedAt: typeof img === 'object' ? img.addedAt : null
      }));
    }
    
    // Try parsing customerImages field directly
    if (order.customerImages) {
      try {
        const parsed = typeof order.customerImages === 'string' 
          ? JSON.parse(order.customerImages) 
          : order.customerImages;
        if (Array.isArray(parsed)) {
          return parsed.map((img: any) => ({
            url: typeof img === 'string' ? img : img.url,
            addedAt: typeof img === 'object' ? img.addedAt : null
          }));
        }
      } catch (e) {
        // Fall through to metadata check
      }
    }
    
    // Fallback to metadata
    const metadata = parseMetadata(order.metadata);
    return metadata?.customerImages || [];
  };

  const getProductImages = (order: Order) => {
    const items = parseItems(order.items);
    return items.filter((item: any) => item.image).map((item: any) => ({
      url: item.image,
      name: item.name
    }));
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

  return (
    <div className="min-h-screen" dir={language === 'ar' ? 'rtl' : 'ltr'}>
      <Header
        title={t('orders.title', language)}
        description={t('orders.desc', language)}
      />

      <div className="p-3 sm:p-4 md:p-6 space-y-4 sm:space-y-6">
        {/* Stats - Scrollable on mobile */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 sm:gap-3 md:gap-4">
          <Card className="bg-slate-900/50 border-slate-800">
            <CardContent className="p-2.5 sm:p-3 md:p-4">
              <div className="flex items-center gap-2 sm:gap-3">
                <div className="p-1.5 sm:p-2 bg-blue-500/20 rounded-lg flex-shrink-0">
                  <ShoppingCart className="h-4 w-4 sm:h-5 sm:w-5 text-blue-400" />
                </div>
                <div className="min-w-0">
                  <p className="text-lg sm:text-xl md:text-2xl font-bold text-white">{stats?.totalOrders || 0}</p>
                  <p className="text-[10px] sm:text-xs text-gray-400 truncate">
                    {language === 'ar' ? 'الإجمالي' : 'Total'}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="bg-slate-900/50 border-slate-800">
            <CardContent className="p-2.5 sm:p-3 md:p-4">
              <div className="flex items-center gap-2 sm:gap-3">
                <div className="p-1.5 sm:p-2 bg-yellow-500/20 rounded-lg flex-shrink-0">
                  <Clock className="h-4 w-4 sm:h-5 sm:w-5 text-yellow-400" />
                </div>
                <div className="min-w-0">
                  <p className="text-lg sm:text-xl md:text-2xl font-bold text-white">{stats?.pendingOrders || 0}</p>
                  <p className="text-[10px] sm:text-xs text-gray-400 truncate">
                    {language === 'ar' ? 'انتظار' : 'Pending'}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="bg-slate-900/50 border-slate-800">
            <CardContent className="p-2.5 sm:p-3 md:p-4">
              <div className="flex items-center gap-2 sm:gap-3">
                <div className="p-1.5 sm:p-2 bg-purple-500/20 rounded-lg flex-shrink-0">
                  <RefreshCw className="h-4 w-4 sm:h-5 sm:w-5 text-purple-400" />
                </div>
                <div className="min-w-0">
                  <p className="text-lg sm:text-xl md:text-2xl font-bold text-white">{stats?.processingOrders || 0}</p>
                  <p className="text-[10px] sm:text-xs text-gray-400 truncate">
                    {language === 'ar' ? 'معالجة' : 'Processing'}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="bg-slate-900/50 border-slate-800">
            <CardContent className="p-2.5 sm:p-3 md:p-4">
              <div className="flex items-center gap-2 sm:gap-3">
                <div className="p-1.5 sm:p-2 bg-green-500/20 rounded-lg flex-shrink-0">
                  <CheckCircle className="h-4 w-4 sm:h-5 sm:w-5 text-green-400" />
                </div>
                <div className="min-w-0">
                  <p className="text-lg sm:text-xl md:text-2xl font-bold text-white">{stats?.completedOrders || 0}</p>
                  <p className="text-[10px] sm:text-xs text-gray-400 truncate">
                    {language === 'ar' ? 'مكتمل' : 'Done'}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="bg-slate-900/50 border-slate-800">
            <CardContent className="p-2.5 sm:p-3 md:p-4">
              <div className="flex items-center gap-2 sm:gap-3">
                <div className="p-1.5 sm:p-2 bg-red-500/20 rounded-lg flex-shrink-0">
                  <XCircle className="h-4 w-4 sm:h-5 sm:w-5 text-red-400" />
                </div>
                <div className="min-w-0">
                  <p className="text-lg sm:text-xl md:text-2xl font-bold text-white">{stats?.cancelledOrders || 0}</p>
                  <p className="text-[10px] sm:text-xs text-gray-400 truncate">
                    {language === 'ar' ? 'ملغي' : 'Cancelled'}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="bg-slate-900/50 border-slate-800 col-span-2 sm:col-span-1">
            <CardContent className="p-2.5 sm:p-3 md:p-4">
              <div className="flex items-center gap-2 sm:gap-3">
                <div className="p-1.5 sm:p-2 bg-emerald-500/20 rounded-lg flex-shrink-0">
                  <Package className="h-4 w-4 sm:h-5 sm:w-5 text-emerald-400" />
                </div>
                <div className="min-w-0">
                  <p className="text-lg sm:text-xl md:text-2xl font-bold text-white truncate">
                    {formatCurrency(stats?.totalRevenue || 0, 'EGP')}
                  </p>
                  <p className="text-[10px] sm:text-xs text-gray-400 truncate">
                    {language === 'ar' ? 'الإيرادات' : 'Revenue'}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Filters and Actions */}
        <div className="flex flex-col gap-3 sm:gap-4">
          {/* Search */}
          <div className="relative w-full">
            <Search className={`absolute ${language === 'ar' ? 'right-3' : 'left-3'} top-1/2 -translate-y-1/2 h-4 w-4 text-gray-500`} />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={language === 'ar' ? 'بحث في الطلبات...' : 'Search orders...'}
              className={`${language === 'ar' ? 'pr-10' : 'pl-10'} bg-slate-800/50 border-slate-700 text-white placeholder:text-gray-500`}
            />
          </div>
          
          {/* Status Filters - Scrollable on mobile */}
          <div className="flex gap-1.5 sm:gap-2 overflow-x-auto pb-2 hide-scrollbar -mx-3 px-3 sm:mx-0 sm:px-0 sm:flex-wrap">
            {['all', 'PENDING', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED'].map((status) => (
              <Button
                key={status}
                variant={statusFilter === status ? 'default' : 'outline'}
                size="sm"
                onClick={() => setStatusFilter(status)}
                className={`${statusFilter === status ? 'bg-blue-600' : 'border-slate-700'} whitespace-nowrap flex-shrink-0 text-xs sm:text-sm h-8 sm:h-9 px-2.5 sm:px-3`}
              >
                {status === 'all' ? (language === 'ar' ? 'الكل' : 'All') : getStatusText(status)}
              </Button>
            ))}
          </div>
          
          {/* Bulk Actions */}
          <div className="flex items-center gap-2 flex-wrap">
            {selectedOrderIds.size > 0 && (
              <>
                <span className="text-xs sm:text-sm text-gray-400">
                  {language === 'ar' 
                    ? `${selectedOrderIds.size} محدد`
                    : `${selectedOrderIds.size} selected`}
                </span>
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={() => setShowDeleteDialog(true)}
                  className="gap-1.5 h-8 text-xs sm:text-sm"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{language === 'ar' ? 'حذف المحدد' : 'Delete'}</span>
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setSelectedOrderIds(new Set())}
                  className="border-slate-700 h-8 text-xs sm:text-sm"
                >
                  {language === 'ar' ? 'إلغاء' : 'Clear'}
                </Button>
              </>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowImportDialog(true)}
              className={`${language === 'ar' ? 'mr-auto' : 'ml-auto'} border-slate-700 gap-1.5 h-8 text-xs sm:text-sm`}
            >
              <Upload className="h-3.5 w-3.5" />
              {language === 'ar' ? 'استيراد' : 'Import'}
            </Button>
          </div>
        </div>

        {/* Orders List */}
        <Card className="bg-slate-900/50 border-slate-800">
          <CardContent className="p-0">
            {isLoading ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="h-8 w-8 text-blue-400 animate-spin" />
              </div>
            ) : data?.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center">
                <ShoppingCart className="h-12 w-12 text-gray-600 mb-4" />
                <p className="text-gray-400">{t('orders.noOrders', language)}</p>
              </div>
            ) : (
              <ScrollArea className="h-[600px]">
                <div className="divide-y divide-slate-800">
                  {/* Select All Header */}
                  {data && data.length > 0 && (
                    <div className="p-4 border-b border-slate-800 bg-slate-800/30">
                      <div className="flex items-center gap-3">
                        <Checkbox
                          checked={selectedOrderIds.size === data.length && data.length > 0}
                          onCheckedChange={toggleSelectAll}
                          onClick={(e) => e.stopPropagation()}
                        />
                        <span className="text-sm text-gray-400">
                          {language === 'ar' ? 'تحديد الكل' : 'Select All'}
                        </span>
                      </div>
                    </div>
                  )}
                  
                  {data?.map((order: Order) => {
                    const StatusIcon = statusIcons[order.status] || Clock;
                    const items = parseItems(order.items);
                    const isSelected = selectedOrderIds.has(order.id);
                    
                    return (
                      <div
                        key={order.id}
                        className={`p-3 sm:p-4 hover:bg-slate-800/50 transition-colors cursor-pointer active:bg-slate-800/70 ${isSelected ? 'bg-slate-800/70' : ''}`}
                        onClick={() => router.push(`/dashboard/orders/${order.id}`)}
                      >
                        <div className="flex items-start gap-2 sm:gap-4">
                          <div
                            className="flex items-center pt-0.5 sm:pt-1 flex-shrink-0"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <Checkbox
                              checked={isSelected}
                              onCheckedChange={() => toggleOrderSelection(order.id)}
                              className="h-4 w-4 sm:h-5 sm:w-5"
                            />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 sm:gap-3 mb-1.5 sm:mb-2 flex-wrap">
                              <h3 className="font-medium text-white text-sm sm:text-base">
                                {order.orderNumber}
                              </h3>
                              <Badge className={`${statusColors[order.status]} border text-[10px] sm:text-xs`}>
                                <StatusIcon className="h-2.5 w-2.5 sm:h-3 sm:w-3 mr-0.5 sm:mr-1" />
                                {getStatusText(order.status)}
                              </Badge>
                            </div>
                            
                            {/* Mobile: Stack vertically, Desktop: Grid */}
                            <div className="flex flex-col sm:grid sm:grid-cols-2 lg:grid-cols-4 gap-1 sm:gap-3 text-xs sm:text-sm">
                              <div className="flex items-center gap-1.5 sm:gap-2 text-gray-400">
                                <User className="h-3.5 w-3.5 sm:h-4 sm:w-4 flex-shrink-0" />
                                <span className="truncate">{order.customerName || '-'}</span>
                              </div>
                              <div className="flex items-center gap-1.5 sm:gap-2 text-gray-400">
                                <Phone className="h-3.5 w-3.5 sm:h-4 sm:w-4 flex-shrink-0" />
                                <span dir="ltr" className="truncate">{order.customerPhone || '-'}</span>
                              </div>
                              <div className="flex items-center gap-1.5 sm:gap-2 text-gray-400">
                                <Package className="h-3.5 w-3.5 sm:h-4 sm:w-4 flex-shrink-0" />
                                <span>{items.length} {language === 'ar' ? 'منتج' : 'items'}</span>
                              </div>
                              <div className="flex items-center gap-1.5 sm:gap-2 text-white font-medium">
                                <span>{formatCurrency(order.total, order.currency)}</span>
                              </div>
                            </div>

                            <p className="text-[10px] sm:text-xs text-gray-500 mt-1.5 sm:mt-2">
                              {formatRelativeTime(order.createdAt)}
                            </p>
                          </div>

                          <div className="flex items-center gap-1 flex-shrink-0">
                            {order.conversations?.length > 0 && (
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openChatModal(order);
                                }}
                                className="text-gray-400 hover:text-white h-8 w-8 sm:h-9 sm:w-9"
                              >
                                <MessageSquare className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                              </Button>
                            )}
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={(e) => {
                                e.stopPropagation();
                                router.push(`/dashboard/orders/${order.id}`);
                              }}
                              className="text-gray-400 hover:text-white h-8 w-8 sm:h-9 sm:w-9"
                            >
                              <Eye className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                            </Button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </ScrollArea>
            )}
          </CardContent>
        </Card>
      </div>


      {/* Chat Modal */}
      {selectedOrder && showChat && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-2 sm:p-4">
          <Card className="w-full max-w-2xl bg-slate-900 border-slate-700 max-h-[95vh] sm:max-h-[90vh] overflow-hidden flex flex-col">
            <CardHeader className="flex flex-col sm:flex-row items-start sm:items-center justify-between border-b border-slate-800 p-3 sm:p-6 gap-2 sm:gap-0">
              <div>
                <CardTitle className="text-white flex items-center gap-2 text-base sm:text-lg">
                  <MessageSquare className="h-4 w-4 sm:h-5 sm:w-5 text-blue-400" />
                  {language === 'ar' ? 'المحادثة' : 'Conversation'}
                </CardTitle>
                <CardDescription className="text-sm">{selectedOrder.orderNumber}</CardDescription>
              </div>
              <div className="flex gap-2 w-full sm:w-auto">
                <Button variant="outline" size="sm" onClick={() => setShowChat(false)} className="border-slate-700 flex-1 sm:flex-none text-xs sm:text-sm">
                  {language === 'ar' ? 'تفاصيل الطلب' : 'Order Details'}
                </Button>
                <Button variant="ghost" size="icon" onClick={() => { setSelectedOrder(null); setShowChat(false); }} className="h-8 w-8 sm:h-9 sm:w-9">
                  <X className="h-4 w-4" />
                </Button>
              </div>
            </CardHeader>
            
            <ScrollArea className="flex-1 h-[300px] sm:h-[400px] md:h-[500px] p-3 sm:p-4">
              {chatLoading ? (
                <div className="flex items-center justify-center h-full">
                  <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-blue-500"></div>
                </div>
              ) : chatData.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full text-gray-400">
                  <MessageSquare className="h-12 w-12 mb-2 opacity-50" />
                  <p>{language === 'ar' ? 'لا توجد رسائل' : 'No messages found'}</p>
                </div>
              ) : chatData.map((conv: any) => (
                <div key={conv.id} className="space-y-4">
                  {conv.messages?.map((msg: any) => {
                    // Parse metadata to extract images
                    let messageImages: string[] = [];
                    if (msg.images) {
                      messageImages = msg.images;
                    } else if (msg.metadata) {
                      try {
                        const metadata = typeof msg.metadata === 'string' 
                          ? JSON.parse(msg.metadata) 
                          : msg.metadata;
                        
                        // Collect images from various metadata fields
                        if (metadata.imageUrl) messageImages.push(metadata.imageUrl);
                        if (metadata.image_url) messageImages.push(metadata.image_url);
                        if (metadata.image) messageImages.push(metadata.image);
                        if (metadata.mediaInfo?.url) messageImages.push(metadata.mediaInfo.url);
                        if (metadata.mediaInfo?.imageUrl) messageImages.push(metadata.mediaInfo.imageUrl);
                        if (metadata.mediaInfo?.images && Array.isArray(metadata.mediaInfo.images)) {
                          metadata.mediaInfo.images.forEach((img: any) => {
                            messageImages.push(typeof img === 'string' ? img : img.url);
                          });
                        }
                      } catch (e) {
                        // Ignore parse errors
                      }
                    }
                    
                    // Remove duplicates
                    messageImages = Array.from(new Set(messageImages)).filter(url => 
                      url && (url.startsWith('data:image') || url.startsWith('http') || url.startsWith('/'))
                    );
                    
                    return (
                      <div
                        key={msg.id}
                        className={`flex ${msg.role === 'USER' ? 'justify-start' : 'justify-end'}`}
                      >
                        <div
                          className={`max-w-[80%] p-3 rounded-lg ${
                            msg.role === 'USER'
                              ? 'bg-slate-800 text-white'
                              : 'bg-blue-600 text-white'
                          }`}
                        >
                          {/* Display images if present */}
                          {messageImages.length > 0 && (
                            <div className={`grid gap-2 mb-2 ${messageImages.length === 1 ? 'grid-cols-1' : 'grid-cols-2'}`}>
                              {messageImages.map((imgUrl, idx) => (
                                <img 
                                  key={idx}
                                  src={imgUrl} 
                                  alt={`Message image ${idx + 1}`}
                                  className="w-full max-w-[200px] h-auto rounded-lg object-cover cursor-pointer hover:opacity-80 transition-opacity border border-slate-600"
                                  onClick={() => setLightboxImage(imgUrl)}
                                  onError={(e) => {
                                    e.currentTarget.style.display = 'none';
                                  }}
                                />
                              ))}
                            </div>
                          )}
                          
                          {/* Message content */}
                          {msg.content && (
                            <p className="text-sm whitespace-pre-wrap">{msg.content}</p>
                          )}
                          
                          {/* Voice indicator if applicable */}
                          {msg.isVoice && (
                            <div className="flex items-center gap-1 text-xs opacity-70 mt-1">
                              🎤 {language === 'ar' ? 'رسالة صوتية' : 'Voice message'}
                            </div>
                          )}
                          
                          <p className="text-xs opacity-70 mt-1">
                            {formatRelativeTime(msg.createdAt)}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ))}
            </ScrollArea>
          </Card>
        </div>
      )}

      {/* Notification Dialog */}
      {showNotificationDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-3 sm:p-4">
          <Card className="w-full max-w-md bg-slate-900 border-slate-700">
            <CardHeader className="p-4 sm:p-6">
              <CardTitle className="text-white flex items-center gap-2 text-base sm:text-lg">
                <Send className="h-4 w-4 sm:h-5 sm:w-5 text-blue-400" />
                {language === 'ar' ? 'إرسال إشعار للعميل' : 'Send Notification to Customer'}
              </CardTitle>
              <CardDescription className="text-gray-400 text-xs sm:text-sm">
                {language === 'ar' 
                  ? 'هل تريد إرسال رسالة للعميل لإعلامه بتحديث حالة الطلب؟'
                  : 'Do you want to send a message to the customer to notify them about the order status update?'}
              </CardDescription>
            </CardHeader>
            <CardContent className="p-4 sm:p-6 pt-0 sm:pt-0">
              <div className="flex flex-col-reverse sm:flex-row gap-2 sm:justify-end">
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
                  className="border-slate-700 text-sm"
                  disabled={updateStatusMutation.isPending}
                >
                  {language === 'ar' ? 'تحديث فقط' : 'Update Only'}
                </Button>
                <Button
                  onClick={() => handleConfirmNotification(true)}
                  className="bg-blue-600 hover:bg-blue-500 text-sm"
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

      {/* Delete Confirmation Dialog */}
      {showDeleteDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-3 sm:p-4">
          <Card className="w-full max-w-md bg-slate-900 border-slate-700">
            <CardHeader className="p-4 sm:p-6">
              <CardTitle className="text-white flex items-center gap-2 text-base sm:text-lg">
                <Trash2 className="h-4 w-4 sm:h-5 sm:w-5 text-red-400" />
                {language === 'ar' ? 'حذف الطلبات' : 'Delete Orders'}
              </CardTitle>
              <CardDescription className="text-gray-400 text-xs sm:text-sm">
                {language === 'ar'
                  ? `هل أنت متأكد من حذف ${selectedOrderIds.size} طلب؟ لا يمكن التراجع عن هذا الإجراء.`
                  : `Are you sure you want to delete ${selectedOrderIds.size} order(s)? This action cannot be undone.`}
              </CardDescription>
            </CardHeader>
            <CardContent className="p-4 sm:p-6 pt-0 sm:pt-0">
              <div className="flex flex-col-reverse sm:flex-row gap-2 sm:justify-end">
                <Button
                  variant="outline"
                  onClick={() => setShowDeleteDialog(false)}
                  className="border-slate-700 text-sm"
                  disabled={deleteOrdersMutation.isPending}
                >
                  {language === 'ar' ? 'إلغاء' : 'Cancel'}
                </Button>
                <Button
                  variant="destructive"
                  onClick={handleDeleteSelected}
                  disabled={deleteOrdersMutation.isPending}
                  className="gap-2 text-sm"
                >
                  {deleteOrdersMutation.isPending ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      {language === 'ar' ? 'جاري الحذف...' : 'Deleting...'}
                    </>
                  ) : (
                    <>
                      <Trash2 className="h-4 w-4" />
                      {language === 'ar' ? 'حذف' : 'Delete'}
                    </>
                  )}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Import Dialog */}
      {showImportDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-3 sm:p-4">
          <Card className="w-full max-w-md bg-slate-900 border-slate-700 max-h-[90vh] overflow-y-auto">
            <CardHeader className="p-4 sm:p-6">
              <CardTitle className="text-white flex items-center gap-2 text-base sm:text-lg">
                <Upload className="h-4 w-4 sm:h-5 sm:w-5 text-blue-400" />
                {language === 'ar' ? 'استيراد الطلبات' : 'Import Orders'}
              </CardTitle>
              <CardDescription className="text-gray-400 text-xs sm:text-sm">
                {language === 'ar'
                  ? 'قم برفع ملف CSV أو Excel يحتوي على بيانات الطلبات'
                  : 'Upload a CSV or Excel file containing order data'}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 p-4 sm:p-6 pt-0 sm:pt-0">
              <div className="space-y-2">
                <Label className="text-gray-300 text-sm">
                  {language === 'ar' ? 'ملف الطلبات' : 'Orders File'}
                </Label>
                <Input
                  type="file"
                  accept=".csv,.xlsx,.xls"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      setImportFile(file);
                    }
                  }}
                  className="bg-slate-800/50 border-slate-700 text-white text-sm file:mr-2 sm:file:mr-4 file:py-1.5 sm:file:py-2 file:px-2 sm:file:px-4 file:rounded-md file:border-0 file:text-xs sm:file:text-sm file:font-semibold file:bg-blue-600 file:text-white hover:file:bg-blue-500"
                />
                <p className="text-[10px] sm:text-xs text-gray-500">
                  {language === 'ar'
                    ? 'الصيغ المدعومة: CSV, XLSX, XLS'
                    : 'Supported formats: CSV, XLSX, XLS'}
                </p>
              </div>
              
              <div className="p-2 sm:p-3 rounded-lg bg-slate-800/50">
                <p className="text-[10px] sm:text-xs text-gray-400 mb-1.5 sm:mb-2">
                  {language === 'ar' ? 'العمود المطلوبة:' : 'Required columns:'}
                </p>
                <ul className="text-[10px] sm:text-xs text-gray-500 space-y-0.5 sm:space-y-1 list-disc list-inside">
                  <li>{language === 'ar' ? 'customerName - اسم العميل' : 'customerName - Customer name'}</li>
                  <li>{language === 'ar' ? 'customerPhone - رقم الهاتف' : 'customerPhone - Phone number'}</li>
                  <li>{language === 'ar' ? 'items - المنتجات (JSON)' : 'items - Products (JSON)'}</li>
                  <li>{language === 'ar' ? 'total - الإجمالي' : 'total - Total amount'}</li>
                </ul>
              </div>

              <div className="flex flex-col-reverse sm:flex-row gap-2 sm:justify-end">
                <Button
                  variant="outline"
                  onClick={() => {
                    setShowImportDialog(false);
                    setImportFile(null);
                  }}
                  className="border-slate-700 text-sm"
                  disabled={importOrdersMutation.isPending}
                >
                  {language === 'ar' ? 'إلغاء' : 'Cancel'}
                </Button>
                <Button
                  onClick={handleImportFile}
                  disabled={!importFile || importOrdersMutation.isPending}
                  className="bg-blue-600 hover:bg-blue-500 gap-2 text-sm"
                >
                  {importOrdersMutation.isPending ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      {language === 'ar' ? 'جاري الاستيراد...' : 'Importing...'}
                    </>
                  ) : (
                    <>
                      <Upload className="h-4 w-4" />
                      {language === 'ar' ? 'استيراد' : 'Import'}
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 backdrop-blur-sm p-2 sm:p-4"
          onClick={() => setLightboxImage(null)}
        >
          <div className="relative w-full max-w-4xl max-h-[95vh] sm:max-h-[90vh]">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setLightboxImage(null)}
              className="absolute top-1 right-1 sm:top-2 sm:right-2 bg-black/50 hover:bg-black/70 text-white z-10 h-8 w-8 sm:h-10 sm:w-10"
            >
              <X className="h-5 w-5 sm:h-6 sm:w-6" />
            </Button>
            <img 
              src={lightboxImage} 
              alt="Full size"
              className="w-full h-auto max-h-[95vh] sm:max-h-[90vh] object-contain rounded-lg"
              onClick={(e) => e.stopPropagation()}
            />
          </div>
        </div>
      )}
    </div>
  );
}







