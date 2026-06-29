'use client';

import { useQuery } from '@tanstack/react-query';
import { Header } from '@/components/dashboard/header';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { dashboardApi } from '@/lib/api';
import { formatCurrency } from '@/lib/utils';
import {
  Package,
  DollarSign,
  ShoppingCart,
  TrendingUp,
  Loader2,
  CheckCircle,
  Clock,
} from 'lucide-react';
import { ScrollArea } from '@/components/ui/scroll-area';
import Image from 'next/image';

export default function OverviewPage() {
  const { data: storeStats, isLoading: storeStatsLoading } = useQuery({
    queryKey: ['dashboard', 'store-stats'],
    queryFn: async () => {
      const response = await dashboardApi.getStoreStats();
      return response.data.data;
    },
  });

  const getImageUrl = (image?: string) => {
    if (!image) return null;
    if (image.startsWith('http')) return image;
    const apiUrl = process.env.NEXT_PUBLIC_API_URL || '';
    return `${apiUrl}${image.startsWith('/') ? '' : '/'}${image}`;
  };

  if (storeStatsLoading) {
    return (
      <div className="flex items-center justify-center h-full">
        <Loader2 className="h-8 w-8 text-blue-400 animate-spin" />
      </div>
    );
  }

  const stats = [
    {
      title: 'عدد المنتجات',
      value: storeStats?.totalProducts || 0,
      change: 'منتج',
      icon: Package,
      color: 'text-blue-400',
      bgColor: 'bg-blue-400/10',
    },
    {
      title: 'إجمالي المبيعات',
      value: formatCurrency(storeStats?.totalSales || 0, 'EGP'),
      change: 'إجمالي',
      icon: DollarSign,
      color: 'text-green-400',
      bgColor: 'bg-green-400/10',
    },
    {
      title: 'مبيعات اليوم',
      value: formatCurrency(storeStats?.todaySales || 0, 'EGP'),
      change: 'اليوم',
      icon: TrendingUp,
      color: 'text-yellow-400',
      bgColor: 'bg-yellow-400/10',
    },
    {
      title: 'إجمالي الطلبات',
      value: storeStats?.totalOrders || 0,
      change: 'طلب',
      icon: ShoppingCart,
      color: 'text-purple-400',
      bgColor: 'bg-purple-400/10',
    },
  ];

  return (
    <div className="min-h-screen" dir="rtl">
      <Header
        title="لوحة التحكم"
        description="نظرة عامة على متجرك الإلكتروني"
      />

      <div className="p-3 sm:p-4 md:p-6 space-y-3 sm:space-y-4 md:space-y-6">
        {/* Stats Grid */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3 md:gap-4 lg:gap-6">
          {stats.map((stat) => (
            <Card key={stat.title} className="bg-slate-900/50 border-slate-800">
              <CardContent className="p-3 sm:p-4 md:p-6">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex-1 min-w-0">
                    <p className="text-[10px] sm:text-xs md:text-sm font-medium text-gray-400 truncate">{stat.title}</p>
                    <p className="text-lg sm:text-xl md:text-2xl lg:text-3xl font-bold text-white mt-0.5 sm:mt-1 md:mt-2">
                      {stat.value}
                    </p>
                    <p className="text-[10px] sm:text-xs md:text-sm text-gray-500 mt-0.5 sm:mt-1">{stat.change}</p>
                  </div>
                  <div className={`p-1.5 sm:p-2 md:p-3 rounded-lg flex-shrink-0 ${stat.bgColor}`}>
                    <stat.icon className={`h-4 w-4 sm:h-5 sm:w-5 md:h-6 md:w-6 ${stat.color}`} />
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Main Content Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 sm:gap-4 md:gap-6">
          {/* Best Selling Products */}
          <Card className="lg:col-span-2 bg-slate-900/50 border-slate-800">
            <CardHeader className="px-3 sm:px-4 md:px-6 pt-3 sm:pt-4 md:pt-6 pb-2 sm:pb-3">
              <CardTitle className="text-base sm:text-lg md:text-xl text-white">أفضل المنتجات مبيعاً</CardTitle>
              <CardDescription className="text-[10px] sm:text-xs md:text-sm">المنتجات الأكثر طلباً</CardDescription>
            </CardHeader>
            <CardContent className="px-3 sm:px-4 md:px-6 pb-3 sm:pb-4 md:pb-6">
              {storeStats?.bestSellingProducts?.length === 0 ? (
                <div className="text-center py-6 sm:py-8 text-gray-400 text-xs sm:text-sm">
                  لا توجد منتجات مبيعة بعد
                </div>
              ) : (
                <ScrollArea className="h-[200px] sm:h-[250px] md:h-[300px]">
                  <div className="space-y-2 sm:space-y-3 md:space-y-4">
                    {storeStats?.bestSellingProducts?.map((product: any, index: number) => (
                      <div
                        key={product.id || index}
                        className="flex items-center gap-2 sm:gap-3 md:gap-4 p-2 sm:p-3 md:p-4 rounded-lg bg-slate-800/50 hover:bg-slate-800 active:bg-slate-700 transition-colors"
                      >
                        <div className="flex-shrink-0 w-10 h-10 sm:w-12 sm:h-12 md:w-14 md:h-14 rounded-lg bg-slate-700/50 flex items-center justify-center overflow-hidden">
                          {getImageUrl(product.image) ? (
                            <Image
                              src={getImageUrl(product.image)!}
                              alt={product.title}
                              width={56}
                              height={56}
                              className="w-full h-full object-cover"
                              unoptimized
                            />
                          ) : (
                            <Package className="h-5 w-5 sm:h-6 sm:w-6 text-gray-400" />
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-[11px] sm:text-xs md:text-sm font-medium text-white truncate">
                            {product.title}
                          </p>
                          <div className="flex items-center gap-2 sm:gap-3 mt-0.5 sm:mt-1">
                            <span className="text-[10px] sm:text-xs text-gray-400">
                              الكمية: {product.totalQuantity}
                            </span>
                            <span className="text-[10px] sm:text-xs text-gray-400">•</span>
                            <span className="text-[10px] sm:text-xs text-green-400">
                              {formatCurrency(product.totalRevenue, product.currency || 'EGP')}
                            </span>
                          </div>
                        </div>
                        <div className="flex-shrink-0">
                          <Badge variant="outline" className="bg-yellow-500/10 text-yellow-400 border-yellow-500/20 text-[9px] sm:text-[10px] md:text-xs">
                            #{index + 1}
                          </Badge>
                        </div>
                      </div>
                    ))}
                  </div>
                </ScrollArea>
              )}
            </CardContent>
          </Card>

          {/* Order Status */}
          <Card className="bg-slate-900/50 border-slate-800">
            <CardHeader className="px-3 sm:px-4 md:px-6 pt-3 sm:pt-4 md:pt-6 pb-2 sm:pb-3">
              <CardTitle className="text-base sm:text-lg md:text-xl text-white">حالة الطلبات</CardTitle>
              <CardDescription className="text-[10px] sm:text-xs md:text-sm">إحصائيات الطلبات</CardDescription>
            </CardHeader>
            <CardContent className="px-3 sm:px-4 md:px-6 pb-3 sm:pb-4 md:pb-6">
              <div className="space-y-2 sm:space-y-3 md:space-y-4">
                <div className="flex items-center justify-between p-2 sm:p-2.5 md:p-3 rounded-lg bg-slate-800/50">
                  <div className="flex items-center gap-2 sm:gap-2.5 md:gap-3">
                    <Clock className="h-4 w-4 sm:h-5 sm:w-5 text-yellow-400" />
                    <span className="text-[11px] sm:text-xs md:text-sm text-white">قيد الانتظار</span>
                  </div>
                  <Badge variant="outline" className="bg-yellow-500/10 text-yellow-400 border-yellow-500/20 text-[9px] sm:text-[10px] md:text-xs">
                    {storeStats?.pendingOrders || 0}
                  </Badge>
                </div>
                <div className="flex items-center justify-between p-2 sm:p-2.5 md:p-3 rounded-lg bg-slate-800/50">
                  <div className="flex items-center gap-2 sm:gap-2.5 md:gap-3">
                    <CheckCircle className="h-4 w-4 sm:h-5 sm:w-5 text-green-400" />
                    <span className="text-[11px] sm:text-xs md:text-sm text-white">مكتملة</span>
                  </div>
                  <Badge variant="outline" className="bg-green-500/10 text-green-400 border-green-500/20 text-[9px] sm:text-[10px] md:text-xs">
                    {storeStats?.completedOrders || 0}
                  </Badge>
                </div>
                <div className="flex items-center justify-between p-2 sm:p-2.5 md:p-3 rounded-lg bg-slate-800/50">
                  <div className="flex items-center gap-2 sm:gap-2.5 md:gap-3">
                    <ShoppingCart className="h-4 w-4 sm:h-5 sm:w-5 text-blue-400" />
                    <span className="text-[11px] sm:text-xs md:text-sm text-white">إجمالي الطلبات</span>
                  </div>
                  <Badge variant="outline" className="bg-blue-500/10 text-blue-400 border-blue-500/20 text-[9px] sm:text-[10px] md:text-xs">
                    {storeStats?.totalOrders || 0}
                  </Badge>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

      </div>
    </div>
  );
}
