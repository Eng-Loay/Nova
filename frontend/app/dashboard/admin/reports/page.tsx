'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Header } from '@/components/dashboard/header';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useLanguageStore } from '@/stores/language.store';
import { formatCurrency, formatDate } from '@/lib/utils';
import api from '@/lib/api';
import {
  Loader2,
  TrendingUp,
  DollarSign,
  Users,
  CreditCard,
  Calendar,
  Download,
  BarChart3,
  PieChart,
  Cpu,
  Coins,
  BadgeDollarSign,
  Eye,
  Globe,
  Monitor,
  Smartphone,
  Store,
  ShoppingBag,
  Gift,
  Clock,
  FileText,
  MousePointer,
  Activity,
  Wallet,
  CheckCircle,
  AlertCircle,
} from 'lucide-react';

interface ReportData {
  totalRevenue: number;
  totalRevenueEGP: number;
  totalSubscriptions: number;
  activeSubscriptions: number;
  expiredSubscriptions: number;
  revenueByPlan: {
    plan: string;
    revenue: number;
    count: number;
  }[];
  monthlyRevenue: {
    month: string;
    revenue: number;
  }[];
  recentInvoices: {
    id: string;
    companyName: string;
    amount: number;
    status: string;
    createdAt: string;
  }[];
  tokenStats?: {
    totalTokens: number;
    totalPromptTokens: number;
    totalCompletionTokens: number;
    totalMessages: number;
    tokenCostUSD: string;
    tokenCostEGP: string;
    netProfitEGP: string;
    exchangeRate: number;
    tokensPerCompany: Array<{
      companyId: string;
      companyName: string;
      totalTokens: number;
      messageCount: number;
    }>;
  };
  visitorStats?: {
    totalVisitors: number;
    uniqueVisitors: number;
    activeVisitors: number;
    visitorsPerDay: Array<{
      date: string;
      total: number;
      unique_visitors: number;
    }>;
    deviceDistribution: Array<{
      device: string;
      _count: { id: number };
    }>;
    browserDistribution: Array<{
      browser: string;
      _count: { id: number };
    }>;
    topPaths: Array<{
      path: string;
      _count: { id: number };
    }>;
  };
  storeStats?: {
    totalStores: number;
    activeStoreSubscriptions: number;
    freeStores: number;
    totalStoreSales: number;
    storeSubscriptionsRevenue: number;
  };
}

export default function AdminReportsPage() {
  const { language } = useLanguageStore();
  const [dateRange, setDateRange] = useState('30'); // days

  const { data: reports, isLoading } = useQuery<ReportData>({
    queryKey: ['admin', 'reports', dateRange],
    queryFn: async () => {
      const response = await api.get('/dashboard/admin/reports', {
        params: { days: dateRange }
      });
      return response.data.data;
    },
    refetchInterval: 30000,
  });

  // Fetch today's sales separately
  const { data: todayReports } = useQuery<ReportData>({
    queryKey: ['admin', 'reports', 'today'],
    queryFn: async () => {
      const response = await api.get('/dashboard/admin/reports', {
        params: { days: '1' }
      });
      return response.data.data;
    },
    refetchInterval: 30000,
  });

  // Calculate pending invoices
  const pendingInvoices = reports?.recentInvoices?.filter(inv => inv.status === 'PENDING') || [];
  const paidInvoices = reports?.recentInvoices?.filter(inv => inv.status === 'PAID') || [];
  
  // Get token stats from main reports
  const tokenStats = reports?.tokenStats;
  
  // Calculate token cost in EGP
  const tokenCostEGP = tokenStats?.tokenCostEGP ? parseFloat(tokenStats.tokenCostEGP) : 0;
  const netProfit = tokenStats?.netProfitEGP ? parseFloat(tokenStats.netProfitEGP) : (reports?.totalRevenue || 0) - tokenCostEGP;

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 text-blue-400 animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen" dir={language === 'ar' ? 'rtl' : 'ltr'}>
      <Header
        title={language === 'ar' ? 'تقارير المبيعات والأداء' : 'Sales & Performance Reports'}
        description={language === 'ar' ? 'إحصائيات شاملة للمبيعات والاشتراكات والزيارات' : 'Comprehensive statistics for sales, subscriptions and visits'}
      />

      <div className="p-6 space-y-6">
        {/* Date Range Filter */}
        <div className="flex gap-2 flex-wrap">
          {['1', '7', '30', '90', '365'].map((days) => (
            <Button
              key={days}
              variant={dateRange === days ? 'default' : 'outline'}
              onClick={() => setDateRange(days)}
              className={dateRange === days ? 'bg-blue-600' : 'border-slate-700 text-gray-300'}
            >
              {days === '1' && (language === 'ar' ? 'اليوم' : 'Today')}
              {days === '7' && (language === 'ar' ? '7 أيام' : '7 Days')}
              {days === '30' && (language === 'ar' ? '30 يوم' : '30 Days')}
              {days === '90' && (language === 'ar' ? '3 أشهر' : '3 Months')}
              {days === '365' && (language === 'ar' ? 'سنة' : '1 Year')}
            </Button>
          ))}
        </div>

        {/* Main Financial Stats */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Today's Sales */}
          <Card className="bg-gradient-to-br from-cyan-500/20 to-cyan-600/10 border-cyan-500/30">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-cyan-400 mb-1">
                    {language === 'ar' ? 'مبيعات اليوم' : "Today's Sales"}
                  </p>
                  <p className="text-3xl font-bold text-white">
                    {formatCurrency(todayReports?.totalRevenue || 0, 'EGP')}
                  </p>
                  <p className="text-xs text-gray-400 mt-1">
                    {todayReports?.totalSubscriptions || 0} {language === 'ar' ? 'اشتراك' : 'subscriptions'}
                  </p>
                </div>
                <div className="p-3 bg-cyan-500/20 rounded-xl">
                  <Clock className="h-8 w-8 text-cyan-400" />
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Total Sales */}
          <Card className="bg-gradient-to-br from-green-500/20 to-green-600/10 border-green-500/30">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-green-400 mb-1">
                    {language === 'ar' ? 'إجمالي المبيعات' : 'Total Sales'}
                  </p>
                  <p className="text-3xl font-bold text-white">
                    {formatCurrency(reports?.totalRevenue || 0, 'EGP')}
                  </p>
                  <p className="text-xs text-gray-400 mt-1">
                    {reports?.totalSubscriptions || 0} {language === 'ar' ? 'فاتورة' : 'invoices'}
                  </p>
                </div>
                <div className="p-3 bg-green-500/20 rounded-xl">
                  <DollarSign className="h-8 w-8 text-green-400" />
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Token Cost */}
          <Card className="bg-gradient-to-br from-red-500/20 to-red-600/10 border-red-500/30">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-red-400 mb-1">
                    {language === 'ar' ? 'تكلفة التوكنز' : 'Token Cost'}
                  </p>
                  <p className="text-3xl font-bold text-white">
                    {formatCurrency(tokenCostEGP, 'EGP')}
                  </p>
                  <p className="text-xs text-gray-400 mt-1">
                    ${tokenStats?.tokenCostUSD || '0.00'} USD
                  </p>
                </div>
                <div className="p-3 bg-red-500/20 rounded-xl">
                  <Coins className="h-8 w-8 text-red-400" />
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Net Profit */}
          <Card className={`bg-gradient-to-br ${netProfit >= 0 ? 'from-emerald-500/20 to-emerald-600/10 border-emerald-500/30' : 'from-red-500/20 to-red-600/10 border-red-500/30'}`}>
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className={`text-sm ${netProfit >= 0 ? 'text-emerald-400' : 'text-red-400'} mb-1`}>
                    {language === 'ar' ? 'صافي الربح' : 'Net Profit'}
                  </p>
                  <p className={`text-3xl font-bold ${netProfit >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                    {formatCurrency(netProfit, 'EGP')}
                  </p>
                  <p className="text-xs text-gray-400 mt-1">
                    {language === 'ar' ? 'المبيعات - التكلفة' : 'Sales - Cost'}
                  </p>
                </div>
                <div className={`p-3 ${netProfit >= 0 ? 'bg-emerald-500/20' : 'bg-red-500/20'} rounded-xl`}>
                  <BadgeDollarSign className={`h-8 w-8 ${netProfit >= 0 ? 'text-emerald-400' : 'text-red-400'}`} />
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Token Usage Stats */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <Card className="bg-gradient-to-br from-purple-500/20 to-purple-600/10 border-purple-500/30">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-purple-400 mb-1">
                    {language === 'ar' ? 'إجمالي التوكنز' : 'Total Tokens'}
                  </p>
                  <p className="text-3xl font-bold text-white">
                    {(tokenStats?.totalTokens || 0).toLocaleString()}
                  </p>
                  <p className="text-xs text-gray-400 mt-1">
                    {tokenStats?.totalMessages || 0} {language === 'ar' ? 'رسالة' : 'messages'}
                  </p>
                </div>
                <div className="p-3 bg-purple-500/20 rounded-xl">
                  <Cpu className="h-8 w-8 text-purple-400" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="bg-gradient-to-br from-blue-500/20 to-blue-600/10 border-blue-500/30">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-blue-400 mb-1">
                    {language === 'ar' ? 'اشتراكات نشطة' : 'Active Subscriptions'}
                  </p>
                  <p className="text-3xl font-bold text-white">
                    {reports?.activeSubscriptions || 0}
                  </p>
                </div>
                <div className="p-3 bg-blue-500/20 rounded-xl">
                  <TrendingUp className="h-8 w-8 text-blue-400" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="bg-gradient-to-br from-amber-500/20 to-amber-600/10 border-amber-500/30">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-amber-400 mb-1">
                    {language === 'ar' ? 'إجمالي الشركات' : 'Total Companies'}
                  </p>
                  <p className="text-3xl font-bold text-white">
                    {(reports?.activeSubscriptions || 0) + (reports?.expiredSubscriptions || 0)}
                  </p>
                </div>
                <div className="p-3 bg-amber-500/20 rounded-xl">
                  <Users className="h-8 w-8 text-amber-400" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="bg-gradient-to-br from-orange-500/20 to-orange-600/10 border-orange-500/30">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-orange-400 mb-1">
                    {language === 'ar' ? 'سعر الدولار' : 'USD Rate'}
                  </p>
                  <p className="text-3xl font-bold text-white">
                    {tokenStats?.exchangeRate || 49.45}
                  </p>
                  <p className="text-xs text-gray-400 mt-1">EGP</p>
                </div>
                <div className="p-3 bg-orange-500/20 rounded-xl">
                  <Wallet className="h-8 w-8 text-orange-400" />
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Store/E-commerce & Visitor Statistics */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Store Stats */}
          <Card className="bg-gradient-to-br from-indigo-500/20 to-indigo-600/10 border-indigo-500/30">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-indigo-400 mb-1">
                    {language === 'ar' ? 'مبيعات المتاجر' : 'Store Sales'}
                  </p>
                  <p className="text-3xl font-bold text-white">
                    {formatCurrency(reports?.storeStats?.totalStoreSales || 0, 'EGP')}
                  </p>
                  <p className="text-xs text-gray-400 mt-1">
                    {reports?.storeStats?.totalStores || 0} {language === 'ar' ? 'متجر' : 'stores'}
                  </p>
                </div>
                <div className="p-3 bg-indigo-500/20 rounded-xl">
                  <Store className="h-8 w-8 text-indigo-400" />
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Total Visitors */}
          <Card className="bg-gradient-to-br from-pink-500/20 to-pink-600/10 border-pink-500/30">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-pink-400 mb-1">
                    {language === 'ar' ? 'إجمالي الزيارات' : 'Total Visits'}
                  </p>
                  <p className="text-3xl font-bold text-white">
                    {(reports?.visitorStats?.totalVisitors || 0).toLocaleString()}
                  </p>
                  <p className="text-xs text-gray-400 mt-1">
                    {reports?.visitorStats?.uniqueVisitors || 0} {language === 'ar' ? 'زائر فريد' : 'unique'}
                  </p>
                </div>
                <div className="p-3 bg-pink-500/20 rounded-xl">
                  <Eye className="h-8 w-8 text-pink-400" />
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Active Visitors */}
          <Card className="bg-gradient-to-br from-teal-500/20 to-teal-600/10 border-teal-500/30">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-teal-400 mb-1">
                    {language === 'ar' ? 'زوار الآن' : 'Active Now'}
                  </p>
                  <p className="text-3xl font-bold text-white">
                    {reports?.visitorStats?.activeVisitors || 0}
                  </p>
                  <p className="text-xs text-gray-400 mt-1">
                    {language === 'ar' ? 'آخر 5 دقائق' : 'Last 5 min'}
                  </p>
                </div>
                <div className="p-3 bg-teal-500/20 rounded-xl">
                  <Activity className="h-8 w-8 text-teal-400" />
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Device Distribution */}
          <Card className="bg-gradient-to-br from-violet-500/20 to-violet-600/10 border-violet-500/30">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-violet-400 mb-1">
                    {language === 'ar' ? 'الأجهزة' : 'Devices'}
                  </p>
                  <div className="flex gap-4 mt-2">
                    <div className="text-center">
                      <Monitor className="h-5 w-5 text-blue-400 mx-auto" />
                      <p className="text-white text-sm font-bold">
                        {reports?.visitorStats?.deviceDistribution?.find(d => d.device === 'desktop')?._count?.id || 0}
                      </p>
                    </div>
                    <div className="text-center">
                      <Smartphone className="h-5 w-5 text-green-400 mx-auto" />
                      <p className="text-white text-sm font-bold">
                        {(reports?.visitorStats?.deviceDistribution?.find(d => d.device === 'mobile')?._count?.id || 0) +
                         (reports?.visitorStats?.deviceDistribution?.find(d => d.device === 'tablet')?._count?.id || 0)}
                      </p>
                    </div>
                  </div>
                </div>
                <div className="p-3 bg-violet-500/20 rounded-xl">
                  <Globe className="h-8 w-8 text-violet-400" />
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Invoices Section - Pending and Recent */}
        <div className="grid md:grid-cols-2 gap-6">
          {/* Pending Invoices */}
          <Card className="bg-slate-900/50 border-slate-800">
            <CardHeader>
              <CardTitle className="text-white flex items-center gap-2">
                <AlertCircle className="h-5 w-5 text-yellow-400" />
                {language === 'ar' ? 'الفواتير المعلقة' : 'Pending Invoices'}
                <Badge className="bg-yellow-500/20 text-yellow-400 border-yellow-500/30 ml-2">
                  {pendingInvoices.length}
                </Badge>
              </CardTitle>
            </CardHeader>
            <CardContent>
              {pendingInvoices.length > 0 ? (
                <div className="space-y-3 max-h-64 overflow-y-auto">
                  {pendingInvoices.map((invoice) => (
                    <div key={invoice.id} className="flex items-center justify-between p-3 rounded-lg bg-yellow-500/10 border border-yellow-500/20">
                      <div>
                        <p className="text-white font-medium">{invoice.companyName}</p>
                        <p className="text-sm text-gray-400">{formatDate(invoice.createdAt)}</p>
                      </div>
                      <div className="text-right">
                        <p className="text-white font-semibold">{formatCurrency(invoice.amount, 'EGP')}</p>
                        <Badge className="bg-yellow-500/20 text-yellow-400 border-yellow-500/30">
                          {language === 'ar' ? 'معلق' : 'Pending'}
                        </Badge>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-gray-400 text-center py-8">
                  {language === 'ar' ? 'لا توجد فواتير معلقة' : 'No pending invoices'}
                </p>
              )}
            </CardContent>
          </Card>

          {/* Recent Paid Invoices */}
          <Card className="bg-slate-900/50 border-slate-800">
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-white flex items-center gap-2">
                <CheckCircle className="h-5 w-5 text-green-400" />
                {language === 'ar' ? 'آخر الفواتير المدفوعة' : 'Recent Paid Invoices'}
              </CardTitle>
              <Button variant="ghost" size="sm" className="text-gray-400 hover:text-white">
                <Download className="h-4 w-4 mr-2" />
                {language === 'ar' ? 'تصدير' : 'Export'}
              </Button>
            </CardHeader>
            <CardContent>
              {paidInvoices.length > 0 ? (
                <div className="space-y-3 max-h-64 overflow-y-auto">
                  {paidInvoices.slice(0, 10).map((invoice) => (
                    <div key={invoice.id} className="flex items-center justify-between p-3 rounded-lg bg-green-500/10 border border-green-500/20">
                      <div>
                        <p className="text-white font-medium">{invoice.companyName}</p>
                        <p className="text-sm text-gray-400">{formatDate(invoice.createdAt)}</p>
                      </div>
                      <div className="text-right">
                        <p className="text-green-400 font-semibold">{formatCurrency(invoice.amount, 'EGP')}</p>
                        <Badge className="bg-green-500/20 text-green-400 border-green-500/30">
                          {language === 'ar' ? 'مدفوع' : 'Paid'}
                        </Badge>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-gray-400 text-center py-8">
                  {language === 'ar' ? 'لا توجد فواتير مدفوعة' : 'No paid invoices'}
                </p>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Visitor Analytics Section */}
        <div className="grid md:grid-cols-2 gap-6">
          {/* Daily Visits Chart */}
          <Card className="bg-slate-900/50 border-slate-800">
            <CardHeader>
              <CardTitle className="text-white flex items-center gap-2">
                <BarChart3 className="h-5 w-5 text-blue-400" />
                {language === 'ar' ? 'الزيارات اليومية' : 'Daily Visits'}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {reports?.visitorStats?.visitorsPerDay && reports.visitorStats.visitorsPerDay.length > 0 ? (
                <div className="flex items-end gap-1 h-48">
                  {reports.visitorStats.visitorsPerDay.slice(-14).map((day, index) => {
                    const maxVisits = Math.max(...reports.visitorStats!.visitorsPerDay.map(d => d.total || 0), 1);
                    const height = ((day.total || 0) / maxVisits) * 100;
                    const date = new Date(day.date);
                    const dayName = date.toLocaleDateString(language === 'ar' ? 'ar-EG' : 'en-US', { weekday: 'short' });
                    
                    return (
                      <div key={index} className="flex-1 flex flex-col items-center gap-1">
                        <div className="relative w-full flex items-end justify-center h-36">
                          <div 
                            className="w-full max-w-8 bg-gradient-to-t from-blue-600 to-cyan-400 rounded-t-lg transition-all duration-500"
                            style={{ height: `${Math.max(height, 5)}%` }}
                            title={`${day.total} visits`}
                          />
                        </div>
                        <p className="text-xs text-gray-500 truncate">{dayName}</p>
                        <p className="text-xs text-white font-medium">{day.total}</p>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="h-48 flex items-center justify-center">
                  <p className="text-gray-400">{language === 'ar' ? 'لا توجد بيانات' : 'No data'}</p>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Top Pages */}
          <Card className="bg-slate-900/50 border-slate-800">
            <CardHeader>
              <CardTitle className="text-white flex items-center gap-2">
                <MousePointer className="h-5 w-5 text-purple-400" />
                {language === 'ar' ? 'أكثر الصفحات زيارة' : 'Top Visited Pages'}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {reports?.visitorStats?.topPaths && reports.visitorStats.topPaths.length > 0 ? (
                <div className="space-y-3 max-h-64 overflow-y-auto">
                  {reports.visitorStats.topPaths.slice(0, 10).map((page, index) => {
                    const maxVisits = Math.max(...reports.visitorStats!.topPaths.map(p => p._count?.id || 0), 1);
                    const percentage = ((page._count?.id || 0) / maxVisits) * 100;
                    
                    return (
                      <div key={index} className="space-y-1">
                        <div className="flex items-center justify-between text-sm">
                          <span className="text-gray-300 truncate max-w-[200px]" title={page.path}>
                            {page.path || '/'}
                          </span>
                          <span className="text-white font-medium">{page._count?.id || 0}</span>
                        </div>
                        <div className="h-2 bg-slate-700 rounded-full overflow-hidden">
                          <div 
                            className="h-full bg-gradient-to-r from-purple-500 to-pink-500 rounded-full transition-all duration-500"
                            style={{ width: `${percentage}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="h-48 flex items-center justify-center">
                  <p className="text-gray-400">{language === 'ar' ? 'لا توجد بيانات' : 'No data'}</p>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Token Usage per Company */}
        <Card className="bg-slate-900/50 border-slate-800">
          <CardHeader>
            <CardTitle className="text-white flex items-center gap-2">
              <Cpu className="h-5 w-5 text-cyan-400" />
              {language === 'ar' ? 'استخدام التوكنز حسب الشركة' : 'Token Usage by Company'}
            </CardTitle>
            <CardDescription>
              {language === 'ar' ? 'سعر الدولار: ' : 'Exchange Rate: '}{tokenStats?.exchangeRate || 49.45} EGP
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-slate-700">
                    <th className="text-right text-gray-400 font-medium py-3 px-4">
                      {language === 'ar' ? 'الشركة' : 'Company'}
                    </th>
                    <th className="text-right text-gray-400 font-medium py-3 px-4">
                      {language === 'ar' ? 'التوكنز' : 'Tokens'}
                    </th>
                    <th className="text-right text-gray-400 font-medium py-3 px-4">
                      {language === 'ar' ? 'الرسائل' : 'Messages'}
                    </th>
                    <th className="text-right text-gray-400 font-medium py-3 px-4">
                      {language === 'ar' ? 'التكلفة (جنيه)' : 'Cost (EGP)'}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {tokenStats?.tokensPerCompany?.map((company, index) => {
                    // Calculate cost based on tokens (gpt-4o-mini pricing)
                    const costUSD = (company.totalTokens / 1000000) * 0.15;
                    const costEGP = costUSD * (tokenStats?.exchangeRate || 49.45);
                    
                    return (
                      <tr key={index} className="border-b border-slate-800 hover:bg-slate-800/50">
                        <td className="py-3 px-4 text-white">{company.companyName}</td>
                        <td className="py-3 px-4 text-gray-300">
                          {company.totalTokens?.toLocaleString() || 0}
                        </td>
                        <td className="py-3 px-4 text-gray-300">
                          {company.messageCount?.toLocaleString() || 0}
                        </td>
                        <td className="py-3 px-4 text-amber-400 font-medium">
                          {formatCurrency(costEGP, 'EGP')}
                        </td>
                      </tr>
                    );
                  })}
                  {!tokenStats?.tokensPerCompany?.length && (
                    <tr>
                      <td colSpan={4} className="py-8 text-center text-gray-400">
                        {language === 'ar' ? 'لا توجد بيانات' : 'No data available'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        {/* Revenue Charts */}
        <div className="grid md:grid-cols-2 gap-6">
          {/* Revenue by Plan */}
          <Card className="bg-slate-900/50 border-slate-800">
            <CardHeader>
              <CardTitle className="text-white flex items-center gap-2">
                <PieChart className="h-5 w-5 text-blue-400" />
                {language === 'ar' ? 'الإيرادات حسب الباقة' : 'Revenue by Plan'}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {reports?.revenueByPlan?.map((item, index) => (
                  <div key={index} className="flex items-center justify-between p-3 rounded-lg bg-slate-800/50">
                    <div className="flex items-center gap-3">
                      <div className={`w-3 h-3 rounded-full ${
                        item.plan === 'BASIC' ? 'bg-blue-500' :
                        item.plan === 'PRO' ? 'bg-purple-500' :
                        item.plan === 'ENTERPRISE' ? 'bg-amber-500' : 'bg-gray-500'
                      }`} />
                      <div>
                        <p className="text-white font-medium">{item.plan}</p>
                        <p className="text-sm text-gray-400">{item.count} {language === 'ar' ? 'اشتراك' : 'subscriptions'}</p>
                      </div>
                    </div>
                    <p className="text-white font-semibold">
                      {formatCurrency(item.revenue, 'EGP')}
                    </p>
                  </div>
                ))}
                {!reports?.revenueByPlan?.length && (
                  <p className="text-gray-400 text-center py-4">
                    {language === 'ar' ? 'لا توجد بيانات' : 'No data available'}
                  </p>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Monthly Revenue */}
          <Card className="bg-slate-900/50 border-slate-800">
            <CardHeader>
              <CardTitle className="text-white flex items-center gap-2">
                <BarChart3 className="h-5 w-5 text-purple-400" />
                {language === 'ar' ? 'الإيرادات الشهرية' : 'Monthly Revenue'}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-end gap-2 h-48">
                {reports?.monthlyRevenue?.map((item, index) => {
                  const maxRevenue = Math.max(...(reports.monthlyRevenue?.map(r => r.revenue) || [1]));
                  const height = (item.revenue / maxRevenue) * 100;
                  
                  return (
                    <div key={index} className="flex-1 flex flex-col items-center gap-2">
                      <div className="relative w-full flex items-end justify-center h-36">
                        <div 
                          className="w-full max-w-12 bg-gradient-to-t from-purple-600 to-pink-500 rounded-t-lg transition-all duration-500"
                          style={{ height: `${Math.max(height, 5)}%` }}
                        />
                      </div>
                      <div className="text-center">
                        <p className="text-xs text-gray-400">{item.month}</p>
                        <p className="text-xs text-white font-medium">
                          {formatCurrency(item.revenue, 'EGP')}
                        </p>
                      </div>
                    </div>
                  );
                })}
                {!reports?.monthlyRevenue?.length && (
                  <div className="w-full flex items-center justify-center h-36">
                    <p className="text-gray-400">
                      {language === 'ar' ? 'لا توجد بيانات' : 'No data available'}
                    </p>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
