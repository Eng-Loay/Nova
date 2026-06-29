'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Header } from '@/components/dashboard/header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { useLanguageStore } from '@/stores/language.store';
import api from '@/lib/api';
import { getStoreDomainLabel, getStorePublicUrl } from '@/lib/store-subdomain';
import {
  Store,
  Search,
  ExternalLink,
  Users,
  ShoppingCart,
  Eye,
  TrendingUp,
  Calendar,
  Building2,
  Globe,
  Loader2,
  CheckCircle,
  XCircle,
  BarChart3,
  DollarSign,
} from 'lucide-react';
import Image from 'next/image';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://workflow.anmka.com/chatbot-api';

interface StoreData {
  id: string;
  companyId: string;
  companyName: string;
  companyLogo: string | null;
  slug: string;
  isEnabled: boolean;
  isPublished: boolean;
  primaryColor: string;
  secondaryColor: string;
  template: string;
  createdAt: string;
  updatedAt: string;
  owner: {
    id: string;
    name: string;
    email: string;
  };
  stats: {
    products: number;
    orders: number;
    totalRevenue: number;
    visitors: number;
  };
}

export default function AdminStoresPage() {
  const { language } = useLanguageStore();
  const isRTL = language === 'ar';
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'draft'>('all');

  // Fetch all stores
  const { data: storesData, isLoading, error: storesError, refetch: refetchStores } = useQuery({
    queryKey: ['admin-stores', search, statusFilter],
    queryFn: async () => {
      const response = await api.get('/admin/stores', {
        params: { search, status: statusFilter !== 'all' ? statusFilter : undefined }
      });
      return response.data.data;
    },
    retry: 2,
    refetchOnWindowFocus: false,
  });

  // Fetch stats summary
  const { data: statsData, error: statsError } = useQuery({
    queryKey: ['admin-stores-stats'],
    queryFn: async () => {
      const response = await api.get('/admin/stores/stats');
      return response.data.data;
    },
    retry: 2,
    refetchOnWindowFocus: false,
  });

  const getImageUrl = (image: string | null) => {
    if (!image) return '/logo.png';
    if (image.startsWith('http')) return image;
    return `${API_URL}${image.startsWith('/') ? '' : '/'}${image}`;
  };

  // The API already handles search and status filtering
  // So we can use the data directly
  const stores: StoreData[] = storesData || [];

  return (
    <div className="min-h-screen" dir={isRTL ? 'rtl' : 'ltr'}>
      <Header
        title={isRTL ? 'إدارة المتاجر' : 'Store Management'}
        description={isRTL ? 'عرض وإدارة جميع المتاجر المنشأة' : 'View and manage all created stores'}
      />

      <div className="p-4 md:p-6 space-y-6">
        {/* Stats Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <Card className="bg-slate-900/50 border-slate-800">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-gray-400 text-sm">
                    {isRTL ? 'إجمالي المتاجر' : 'Total Stores'}
                  </p>
                  <p className="text-2xl font-bold text-white mt-1">{statsData?.totalStores || stores.length}</p>
                </div>
                <div className="w-12 h-12 rounded-xl bg-blue-500/20 flex items-center justify-center">
                  <Store className="h-6 w-6 text-blue-400" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="bg-slate-900/50 border-slate-800">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-gray-400 text-sm">
                    {isRTL ? 'المتاجر المنشورة' : 'Published'}
                  </p>
                  <p className="text-2xl font-bold text-emerald-400 mt-1">{statsData?.publishedStores || stores.filter(s => s.isPublished).length}</p>
                </div>
                <div className="w-12 h-12 rounded-xl bg-emerald-500/20 flex items-center justify-center">
                  <CheckCircle className="h-6 w-6 text-emerald-400" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="bg-slate-900/50 border-slate-800">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-gray-400 text-sm">
                    {isRTL ? 'إجمالي الطلبات' : 'Total Orders'}
                  </p>
                  <p className="text-2xl font-bold text-purple-400 mt-1">{statsData?.totalOrders || 0}</p>
                </div>
                <div className="w-12 h-12 rounded-xl bg-purple-500/20 flex items-center justify-center">
                  <ShoppingCart className="h-6 w-6 text-purple-400" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="bg-slate-900/50 border-slate-800">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-gray-400 text-sm">
                    {isRTL ? 'إجمالي المبيعات' : 'Total Revenue'}
                  </p>
                  <p className="text-2xl font-bold text-amber-400 mt-1">
                    {(statsData?.totalRevenue || 0).toLocaleString()} EGP
                  </p>
                </div>
                <div className="w-12 h-12 rounded-xl bg-amber-500/20 flex items-center justify-center">
                  <DollarSign className="h-6 w-6 text-amber-400" />
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Filters */}
        <Card className="bg-slate-900/50 border-slate-800">
          <CardContent className="p-4">
            <div className="flex flex-col md:flex-row gap-4 items-start md:items-center justify-between">
              <div className="relative flex-1 max-w-md">
                <Search className={`absolute ${isRTL ? 'right-3' : 'left-3'} top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400`} />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={isRTL ? 'بحث عن متجر أو مالك...' : 'Search store or owner...'}
                  className={`bg-slate-800 border-slate-700 text-white ${isRTL ? 'pr-10' : 'pl-10'}`}
                />
              </div>
              
              <div className="flex items-center gap-2">
                <Button
                  variant={statusFilter === 'all' ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setStatusFilter('all')}
                  className={statusFilter === 'all' ? 'bg-blue-600' : 'border-slate-600 text-gray-400'}
                >
                  {isRTL ? 'الكل' : 'All'}
                </Button>
                <Button
                  variant={statusFilter === 'published' ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setStatusFilter('published')}
                  className={statusFilter === 'published' ? 'bg-emerald-600' : 'border-slate-600 text-gray-400'}
                >
                  {isRTL ? 'منشور' : 'Published'}
                </Button>
                <Button
                  variant={statusFilter === 'draft' ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setStatusFilter('draft')}
                  className={statusFilter === 'draft' ? 'bg-yellow-600' : 'border-slate-600 text-gray-400'}
                >
                  {isRTL ? 'مسودة' : 'Draft'}
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Stores List */}
        {isLoading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-8 w-8 text-blue-400 animate-spin" />
          </div>
        ) : storesError ? (
          <Card className="bg-slate-900/50 border-slate-800">
            <CardContent className="p-12 text-center">
              <div className="w-20 h-20 rounded-full bg-red-500/20 flex items-center justify-center mx-auto mb-4">
                <XCircle className="h-10 w-10 text-red-400" />
              </div>
              <h3 className="text-xl font-bold text-white mb-2">
                {isRTL ? 'حدث خطأ' : 'Error occurred'}
              </h3>
              <p className="text-gray-400 mb-4">
                {isRTL 
                  ? 'فشل تحميل بيانات المتاجر. يرجى المحاولة مرة أخرى.'
                  : 'Failed to load stores data. Please try again.'
                }
              </p>
              <Button 
                onClick={() => refetchStores()} 
                variant="outline"
                className="border-slate-600 text-gray-400 hover:bg-slate-800"
              >
                {isRTL ? 'إعادة المحاولة' : 'Retry'}
              </Button>
            </CardContent>
          </Card>
        ) : stores.length === 0 ? (
          <Card className="bg-slate-900/50 border-slate-800">
            <CardContent className="p-12 text-center">
              <div className="w-20 h-20 rounded-full bg-slate-800 flex items-center justify-center mx-auto mb-4">
                <Store className="h-10 w-10 text-gray-500" />
              </div>
              <h3 className="text-xl font-bold text-white mb-2">
                {isRTL ? 'لا توجد متاجر' : 'No stores found'}
              </h3>
              <p className="text-gray-400">
                {search 
                  ? (isRTL ? 'لا توجد نتائج لبحثك' : 'No results for your search')
                  : (isRTL ? 'لم يتم إنشاء أي متاجر بعد' : 'No stores have been created yet')
                }
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4">
            {stores.map((store) => (
              <Card key={store.id} className="bg-slate-900/50 border-slate-800 overflow-hidden">
                <CardContent className="p-0">
                  <div className="flex flex-col md:flex-row">
                    {/* Store Preview */}
                    <div 
                      className="w-full md:w-48 h-32 md:h-auto flex-shrink-0 flex items-center justify-center relative"
                      style={{ 
                        background: `linear-gradient(135deg, ${store.primaryColor || '#3B82F6'} 0%, ${store.secondaryColor || '#10B981'} 100%)`
                      }}
                    >
                      {store.companyLogo ? (
                        <div className="relative w-16 h-16 rounded-xl overflow-hidden bg-white/20 backdrop-blur-sm">
                          <Image
                            src={getImageUrl(store.companyLogo)}
                            alt={store.companyName}
                            fill
                            className="object-cover"
                          />
                        </div>
                      ) : (
                        <Store className="h-10 w-10 text-white/80" />
                      )}
                      {/* Status Badge */}
                      <div className="absolute top-2 right-2">
                        <Badge className={store.isPublished 
                          ? 'bg-emerald-500/80 text-white border-0' 
                          : 'bg-yellow-500/80 text-white border-0'
                        }>
                          {store.isPublished 
                            ? (isRTL ? 'منشور' : 'Published')
                            : (isRTL ? 'مسودة' : 'Draft')
                          }
                        </Badge>
                      </div>
                    </div>

                    {/* Store Details */}
                    <div className="flex-1 p-4 md:p-6">
                      <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                        <div className="flex-1">
                          <h3 className="text-lg font-bold text-white mb-1">{store.companyName}</h3>
                          <a 
                            href={getStorePublicUrl(store.slug)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-blue-400 hover:underline text-sm font-mono flex items-center gap-1 mb-3"
                          >
                            {getStoreDomainLabel(store.slug)}
                            <ExternalLink className="h-3 w-3" />
                          </a>
                          
                          {/* Owner Info */}
                          <div className="flex items-center gap-2 text-gray-400 text-sm">
                            <Building2 className="h-4 w-4" />
                            <span>{store.owner?.name || 'Unknown'}</span>
                            <span className="text-gray-600">•</span>
                            <span>{store.owner?.email}</span>
                          </div>
                        </div>

                        {/* Stats */}
                        <div className="grid grid-cols-4 gap-4 md:gap-6">
                          <div className="text-center">
                            <div className="flex items-center justify-center w-10 h-10 rounded-lg bg-blue-500/10 mx-auto mb-1">
                              <ShoppingCart className="h-5 w-5 text-blue-400" />
                            </div>
                            <p className="text-lg font-bold text-white">{store.stats?.products || 0}</p>
                            <p className="text-xs text-gray-500">{isRTL ? 'منتج' : 'Products'}</p>
                          </div>
                          <div className="text-center">
                            <div className="flex items-center justify-center w-10 h-10 rounded-lg bg-purple-500/10 mx-auto mb-1">
                              <BarChart3 className="h-5 w-5 text-purple-400" />
                            </div>
                            <p className="text-lg font-bold text-white">{store.stats?.orders || 0}</p>
                            <p className="text-xs text-gray-500">{isRTL ? 'طلب' : 'Orders'}</p>
                          </div>
                          <div className="text-center">
                            <div className="flex items-center justify-center w-10 h-10 rounded-lg bg-emerald-500/10 mx-auto mb-1">
                              <DollarSign className="h-5 w-5 text-emerald-400" />
                            </div>
                            <p className="text-lg font-bold text-white">{(store.stats?.totalRevenue || 0).toLocaleString()}</p>
                            <p className="text-xs text-gray-500">EGP</p>
                          </div>
                          <div className="text-center">
                            <div className="flex items-center justify-center w-10 h-10 rounded-lg bg-amber-500/10 mx-auto mb-1">
                              <Eye className="h-5 w-5 text-amber-400" />
                            </div>
                            <p className="text-lg font-bold text-white">{store.stats?.visitors || 0}</p>
                            <p className="text-xs text-gray-500">{isRTL ? 'زائر' : 'Visitors'}</p>
                          </div>
                        </div>
                      </div>

                      {/* Actions */}
                      <div className="flex items-center justify-between mt-4 pt-4 border-t border-slate-700">
                        <div className="flex items-center gap-2 text-gray-500 text-sm">
                          <Calendar className="h-4 w-4" />
                          <span>
                            {isRTL ? 'تم الإنشاء: ' : 'Created: '}
                            {new Date(store.createdAt).toLocaleDateString(isRTL ? 'ar-EG' : 'en-US')}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <a
                            href={getStorePublicUrl(store.slug)}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            <Button variant="outline" size="sm" className="border-slate-600 text-gray-400 hover:bg-slate-800">
                              <Eye className={`h-4 w-4 ${isRTL ? 'ml-2' : 'mr-2'}`} />
                              {isRTL ? 'زيارة المتجر' : 'Visit Store'}
                            </Button>
                          </a>
                        </div>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}




