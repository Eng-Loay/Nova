'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Header } from '@/components/dashboard/header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { adminApi } from '@/lib/api';
import api from '@/lib/api';
import { useLanguageStore } from '@/stores/language.store';
import { useToast } from '@/components/ui/use-toast';
import { t, getDirection } from '@/lib/i18n';
import {
  Loader2,
  Search,
  Building2,
  Users,
  MessageSquare,
  Package,
  ChevronLeft,
  ChevronRight,
  Calendar,
  CheckCircle,
  XCircle,
  Bot,
  Power,
} from 'lucide-react';

export default function AdminCompaniesPage() {
  const { language } = useLanguageStore();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [planFilter, setPlanFilter] = useState('');

  // Toggle bot mutation
  const toggleBotMutation = useMutation({
    mutationFn: async (companyId: string) => {
      const response = await api.post(`/subscriptions/admin/${companyId}/bot/toggle`);
      return response.data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['admin-companies'] });
      toast({
        title: data.data.botEnabled 
          ? (language === 'ar' ? 'تم تشغيل البوت' : 'Bot Enabled')
          : (language === 'ar' ? 'تم إيقاف البوت' : 'Bot Disabled'),
      });
    },
    onError: () => {
      toast({
        variant: 'destructive',
        title: language === 'ar' ? 'حدث خطأ' : 'Error occurred',
      });
    },
  });

  // Fetch companies with REAL data
  const { data: companiesData, isLoading } = useQuery({
    queryKey: ['admin-companies', page, search, planFilter],
    queryFn: async () => {
      const params: any = { page, limit: 20 };
      if (search) params.search = search;
      if (planFilter) params.plan = planFilter;
      const response = await adminApi.listCompanies(params);
      return response.data;
    },
    refetchInterval: 30000, // Refresh every 30 seconds for real data
  });

  // Fetch stats
  const { data: statsData } = useQuery({
    queryKey: ['admin-stats'],
    queryFn: async () => {
      const response = await adminApi.getStats();
      return response.data.data;
    },
  });

  const getPlanBadge = (plan: string) => {
    switch (plan) {
      case 'ENTERPRISE':
        return <Badge className="bg-purple-500">{language === 'ar' ? 'مؤسسات' : 'Enterprise'}</Badge>;
      case 'PROFESSIONAL':
        return <Badge className="bg-blue-500">{language === 'ar' ? 'احترافي' : 'Professional'}</Badge>;
      case 'STARTER':
        return <Badge className="bg-green-500">{language === 'ar' ? 'مبتدئ' : 'Starter'}</Badge>;
      default:
        return <Badge variant="secondary">{language === 'ar' ? 'مجاني' : 'Free'}</Badge>;
    }
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
  };

  const companies = companiesData?.data || [];
  const pagination = companiesData?.pagination || { page: 1, totalPages: 1, total: 0 };

  return (
    <div className="min-h-screen" dir={getDirection(language)}>
      <Header
        title={t('admin.companyList', language)}
        description={t('admin.desc', language)}
      />

      <div className="p-6 space-y-6">
        {/* Stats Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card className="bg-slate-900/50 border-slate-800">
            <CardContent className="pt-6">
              <div className="flex items-center gap-4">
                <div className="p-3 rounded-lg bg-blue-500/20">
                  <Building2 className="h-6 w-6 text-blue-400" />
                </div>
                <div>
                  <p className="text-sm text-gray-400">{t('admin.totalCompanies', language)}</p>
                  <p className="text-2xl font-bold text-white">{statsData?.totals?.companies || 0}</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="bg-slate-900/50 border-slate-800">
            <CardContent className="pt-6">
              <div className="flex items-center gap-4">
                <div className="p-3 rounded-lg bg-green-500/20">
                  <Users className="h-6 w-6 text-green-400" />
                </div>
                <div>
                  <p className="text-sm text-gray-400">{t('admin.totalUsers', language)}</p>
                  <p className="text-2xl font-bold text-white">{statsData?.totals?.users || 0}</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="bg-slate-900/50 border-slate-800">
            <CardContent className="pt-6">
              <div className="flex items-center gap-4">
                <div className="p-3 rounded-lg bg-purple-500/20">
                  <MessageSquare className="h-6 w-6 text-purple-400" />
                </div>
                <div>
                  <p className="text-sm text-gray-400">{language === 'ar' ? 'المحادثات' : 'Conversations'}</p>
                  <p className="text-2xl font-bold text-white">{statsData?.totals?.conversations || 0}</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="bg-slate-900/50 border-slate-800">
            <CardContent className="pt-6">
              <div className="flex items-center gap-4">
                <div className="p-3 rounded-lg bg-orange-500/20">
                  <Package className="h-6 w-6 text-orange-400" />
                </div>
                <div>
                  <p className="text-sm text-gray-400">{t('admin.totalChannels', language)}</p>
                  <p className="text-2xl font-bold text-white">{statsData?.totals?.channels || 0}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Search and Filters */}
        <Card className="bg-slate-900/50 border-slate-800">
          <CardContent className="pt-6">
            <form onSubmit={handleSearch} className="flex flex-wrap gap-4">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-500" />
                <Input
                  placeholder={language === 'ar' ? 'بحث بالاسم أو البريد...' : 'Search by name or email...'}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-10 bg-slate-800 border-slate-700 text-white"
                />
              </div>
              <select
                value={planFilter}
                onChange={(e) => { setPlanFilter(e.target.value); setPage(1); }}
                className="h-10 rounded-md bg-slate-800 border border-slate-700 text-white px-3 min-w-[150px]"
              >
                <option value="">{language === 'ar' ? 'كل الخطط' : 'All Plans'}</option>
                <option value="FREE">{language === 'ar' ? 'مجاني' : 'Free'}</option>
                <option value="STARTER">{language === 'ar' ? 'مبتدئ' : 'Starter'}</option>
                <option value="PROFESSIONAL">{language === 'ar' ? 'احترافي' : 'Professional'}</option>
                <option value="ENTERPRISE">{language === 'ar' ? 'مؤسسات' : 'Enterprise'}</option>
              </select>
              <Button type="submit" className="bg-blue-600 hover:bg-blue-500">
                <Search className="h-4 w-4 mr-2" />
                {t('common.search', language)}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Companies Table */}
        <Card className="bg-slate-900/50 border-slate-800">
          <CardHeader>
            <CardTitle className="text-white flex items-center gap-2">
              <Building2 className="h-5 w-5 text-blue-400" />
              {t('admin.companyList', language)}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="h-8 w-8 text-blue-400 animate-spin" />
              </div>
            ) : companies.length === 0 ? (
              <div className="text-center py-8 text-gray-400">
                {language === 'ar' ? 'لا توجد شركات' : 'No companies found'}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-slate-700">
                      <th className="text-left py-3 px-4 text-gray-400 font-medium">{t('common.name', language)}</th>
                      <th className="text-left py-3 px-4 text-gray-400 font-medium">{language === 'ar' ? 'الخطة' : 'Plan'}</th>
                      <th className="text-left py-3 px-4 text-gray-400 font-medium">{t('nav.users', language)}</th>
                      <th className="text-left py-3 px-4 text-gray-400 font-medium">{t('nav.conversations', language)}</th>
                      <th className="text-left py-3 px-4 text-gray-400 font-medium">{t('common.status', language)}</th>
                      <th className="text-left py-3 px-4 text-gray-400 font-medium">{language === 'ar' ? 'البوت' : 'Bot'}</th>
                      <th className="text-left py-3 px-4 text-gray-400 font-medium">{language === 'ar' ? 'تاريخ الإنشاء' : 'Created'}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {companies.map((company: any) => (
                      <tr key={company.id} className="border-b border-slate-800 hover:bg-slate-800/50">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-lg bg-slate-700 flex items-center justify-center">
                              {company.logo ? (
                                <img src={company.logo} alt={company.name} className="w-full h-full rounded-lg object-cover" />
                              ) : (
                                <Building2 className="h-5 w-5 text-gray-400" />
                              )}
                            </div>
                            <div>
                              <span className="text-white font-medium">{company.name}</span>
                              {company.industry && (
                                <p className="text-xs text-gray-500">{company.industry}</p>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4">{getPlanBadge(company.plan)}</td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2 text-gray-400">
                            <Users className="h-4 w-4" />
                            {company._count?.users || 0}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2 text-gray-400">
                            <MessageSquare className="h-4 w-4" />
                            {company._count?.conversations || 0}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          {company.isActive ? (
                            <Badge className="bg-green-500/20 text-green-400 flex items-center gap-1 w-fit">
                              <CheckCircle className="h-3 w-3" />
                              {language === 'ar' ? 'نشط' : 'Active'}
                            </Badge>
                          ) : (
                            <Badge className="bg-red-500/20 text-red-400 flex items-center gap-1 w-fit">
                              <XCircle className="h-3 w-3" />
                              {language === 'ar' ? 'غير نشط' : 'Inactive'}
                            </Badge>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2">
                            <Switch
                              checked={company.botEnabled !== false}
                              onCheckedChange={() => toggleBotMutation.mutate(company.id)}
                              disabled={toggleBotMutation.isPending}
                            />
                            <span className={`text-xs ${company.botEnabled !== false ? 'text-green-400' : 'text-red-400'}`}>
                              {company.botEnabled !== false 
                                ? (language === 'ar' ? 'يعمل' : 'On')
                                : (language === 'ar' ? 'متوقف' : 'Off')}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2 text-gray-400 text-sm">
                            <Calendar className="h-4 w-4" />
                            {new Date(company.createdAt).toLocaleDateString(language === 'ar' ? 'ar-EG' : 'en-US')}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Pagination */}
            {pagination.totalPages > 1 && (
              <div className="flex items-center justify-between mt-4 pt-4 border-t border-slate-800">
                <span className="text-sm text-gray-400">
                  {language === 'ar'
                    ? `صفحة ${page} من ${pagination.totalPages}`
                    : `Page ${page} of ${pagination.totalPages}`}
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setPage(page - 1)}
                    disabled={page === 1}
                    className="border-slate-700"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setPage(page + 1)}
                    disabled={page === pagination.totalPages}
                    className="border-slate-700"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}



