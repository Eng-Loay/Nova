'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Header } from '@/components/dashboard/header';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useToast } from '@/components/ui/use-toast';
import { useLanguageStore } from '@/stores/language.store';
import { t } from '@/lib/i18n';
import { formatDate, formatCurrency } from '@/lib/utils';
import api from '@/lib/api';
import {
  Search,
  Loader2,
  Crown,
  Building,
  MessageSquare,
  Calendar,
  RefreshCw,
  X,
  Check,
  Power,
  Edit,
  Zap,
  Star,
  Ban,
} from 'lucide-react';

interface Company {
  id: string;
  name: string;
  email: string;
  plan: string;
  messagesUsed: number;
  messageLimit: number;
  isActive: boolean;
  subscriptionEndDate: string | null;
  trialEndDate: string | null;
  createdAt: string;
}

const planColors: Record<string, string> = {
  TRIAL: 'bg-gray-500/20 text-gray-400 border-gray-500/30',
  BASIC: 'bg-blue-500/20 text-blue-400 border-blue-500/30',
  PRO: 'bg-purple-500/20 text-purple-400 border-purple-500/30',
  ENTERPRISE: 'bg-amber-500/20 text-amber-400 border-amber-500/30',
};

const planIcons: Record<string, any> = {
  TRIAL: Zap,
  BASIC: Zap,
  PRO: Star,
  ENTERPRISE: Crown,
};

export default function AdminSubscriptionsPage() {
  const { toast } = useToast();
  const { language } = useLanguageStore();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [businessTypeFilter, setBusinessTypeFilter] = useState(''); // 'ai' or 'store' or ''
  const [selectedCompany, setSelectedCompany] = useState<Company | null>(null);
  const [editingPlan, setEditingPlan] = useState(false);
  const [newMessageLimit, setNewMessageLimit] = useState('');
  const [newPlan, setNewPlan] = useState('');

  // Fetch companies
  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'companies', search, businessTypeFilter],
    queryFn: async () => {
      const params: any = { search, limit: 50 };
      if (businessTypeFilter) {
        params.businessType = businessTypeFilter;
      }
      const response = await api.get('/companies/admin/all', { params });
      return response.data.data;
    },
  });

  // Fetch subscription plans
  const { data: plans } = useQuery({
    queryKey: ['subscription', 'plans'],
    queryFn: async () => {
      const response = await api.get('/subscriptions/plans');
      return response.data.data;
    },
  });

  // Update subscription mutation
  const updateSubscriptionMutation = useMutation({
    mutationFn: async ({ companyId, data }: { companyId: string; data: any }) => {
      const response = await api.put(`/subscriptions/admin/${companyId}`, data);
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'companies'] });
      toast({ title: language === 'ar' ? 'تم تحديث الاشتراك' : 'Subscription updated' });
      setEditingPlan(false);
      setSelectedCompany(null);
    },
    onError: (error: any) => {
      toast({
        variant: 'destructive',
        title: language === 'ar' ? 'فشل التحديث' : 'Update failed',
        description: error.response?.data?.error?.message,
      });
    },
  });

  // Toggle company active status
  const toggleActiveMutation = useMutation({
    mutationFn: async (companyId: string) => {
      const response = await api.post(`/subscriptions/admin/${companyId}/toggle`);
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'companies'] });
      toast({ title: language === 'ar' ? 'تم تحديث الحالة' : 'Status updated' });
    },
    onError: (error: any) => {
      toast({
        variant: 'destructive',
        title: language === 'ar' ? 'فشل التحديث' : 'Update failed',
      });
    },
  });

  // End trial mutation
  const endTrialMutation = useMutation({
    mutationFn: async (companyId: string) => {
      const response = await api.post(`/subscriptions/admin/${companyId}/end-trial`);
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'companies'] });
      toast({ 
        title: language === 'ar' ? 'تم إنهاء التجربة' : 'Trial ended',
        description: language === 'ar' ? 'تم إنهاء التجربة المجانية لهذه الشركة' : 'Free trial has been ended for this company'
      });
    },
    onError: (error: any) => {
      toast({
        variant: 'destructive',
        title: language === 'ar' ? 'فشل إنهاء التجربة' : 'Failed to end trial',
        description: error.response?.data?.error?.message,
      });
    },
  });

  const handleUpdateSubscription = () => {
    if (!selectedCompany) return;

    const data: any = {};
    if (newPlan) data.planId = newPlan;
    if (newMessageLimit) data.messageLimit = parseInt(newMessageLimit);

    updateSubscriptionMutation.mutate({ companyId: selectedCompany.id, data });
  };

  const handleResetMessages = () => {
    if (!selectedCompany) return;
    updateSubscriptionMutation.mutate({
      companyId: selectedCompany.id,
      data: { resetMessages: true }
    });
  };

  const getPlanText = (plan: string) => {
    const planMap: Record<string, { ar: string; en: string }> = {
      TRIAL: { ar: 'تجربة', en: 'Trial' },
      BASIC: { ar: 'أساسي', en: 'Basic' },
      PRO: { ar: 'احترافي', en: 'Pro' },
      ENTERPRISE: { ar: 'مؤسسي', en: 'Enterprise' },
    };
    return language === 'ar' ? planMap[plan]?.ar : planMap[plan]?.en;
  };

  return (
    <div className="min-h-screen" dir={language === 'ar' ? 'rtl' : 'ltr'}>
      <Header
        title={language === 'ar' ? 'إدارة الاشتراكات' : 'Subscription Management'}
        description={language === 'ar' ? 'التحكم في اشتراكات وباقات العملاء' : 'Manage customer subscriptions and plans'}
      />

      <div className="p-6 space-y-6">
        {/* Stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <Card className="bg-slate-900/50 border-slate-800">
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-gray-500/20 rounded-lg">
                  <Zap className="h-5 w-5 text-gray-400" />
                </div>
                <div>
                  <p className="text-2xl font-bold text-white">
                    {data?.filter((c: Company) => c.plan === 'TRIAL').length || 0}
                  </p>
                  <p className="text-xs text-gray-400">{language === 'ar' ? 'تجربة' : 'Trial'}</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="bg-slate-900/50 border-slate-800">
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-blue-500/20 rounded-lg">
                  <Zap className="h-5 w-5 text-blue-400" />
                </div>
                <div>
                  <p className="text-2xl font-bold text-white">
                    {data?.filter((c: Company) => c.plan === 'BASIC').length || 0}
                  </p>
                  <p className="text-xs text-gray-400">{language === 'ar' ? 'أساسي' : 'Basic'}</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="bg-slate-900/50 border-slate-800">
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-purple-500/20 rounded-lg">
                  <Star className="h-5 w-5 text-purple-400" />
                </div>
                <div>
                  <p className="text-2xl font-bold text-white">
                    {data?.filter((c: Company) => c.plan === 'PRO').length || 0}
                  </p>
                  <p className="text-xs text-gray-400">{language === 'ar' ? 'احترافي' : 'Pro'}</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="bg-slate-900/50 border-slate-800">
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-amber-500/20 rounded-lg">
                  <Crown className="h-5 w-5 text-amber-400" />
                </div>
                <div>
                  <p className="text-2xl font-bold text-white">
                    {data?.filter((c: Company) => c.plan === 'ENTERPRISE').length || 0}
                  </p>
                  <p className="text-xs text-gray-400">{language === 'ar' ? 'مؤسسي' : 'Enterprise'}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Search and Filters */}
        <div className="flex flex-wrap gap-4 items-center">
          <div className="relative flex-1 min-w-[200px]">
            <Search className={`absolute ${language === 'ar' ? 'right-3' : 'left-3'} top-1/2 -translate-y-1/2 h-4 w-4 text-gray-500`} />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={language === 'ar' ? 'بحث بالاسم أو البريد...' : 'Search by name or email...'}
              className={`${language === 'ar' ? 'pr-10' : 'pl-10'} bg-slate-800/50 border-slate-700 text-white placeholder:text-gray-500`}
            />
          </div>
          
          <select
            value={businessTypeFilter}
            onChange={(e) => setBusinessTypeFilter(e.target.value)}
            className="h-10 rounded-md bg-slate-800 border border-slate-700 text-white px-3 min-w-[150px]"
          >
            <option value="">{language === 'ar' ? 'كل الاشتراكات' : 'All Subscriptions'}</option>
            <option value="ai">{language === 'ar' ? 'اشتراكات AI' : 'AI Subscriptions'}</option>
            <option value="ecommerce">{language === 'ar' ? 'اشتراكات المتاجر' : 'Store Subscriptions'}</option>
          </select>
        </div>

        {/* Companies List */}
        <Card className="bg-slate-900/50 border-slate-800">
          <CardContent className="p-0">
            {isLoading ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="h-8 w-8 text-blue-400 animate-spin" />
              </div>
            ) : data?.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center">
                <Building className="h-12 w-12 text-gray-600 mb-4" />
                <p className="text-gray-400">{language === 'ar' ? 'لا توجد شركات' : 'No companies found'}</p>
              </div>
            ) : (
              <ScrollArea className="h-[600px]">
                <div className="divide-y divide-slate-800">
                  {data?.map((company: Company) => {
                    const PlanIcon = planIcons[company.plan] || Zap;
                    const messagesPercent = (company.messagesUsed / company.messageLimit) * 100;
                    
                    return (
                      <div
                        key={company.id}
                        className="p-4 hover:bg-slate-800/50 transition-colors"
                      >
                        <div className="flex items-start gap-4">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-3 mb-2">
                              <h3 className="font-medium text-white">{company.name}</h3>
                              <Badge className={`${planColors[company.plan]} border`}>
                                <PlanIcon className="h-3 w-3 mr-1" />
                                {getPlanText(company.plan)}
                              </Badge>
                              {!company.isActive && (
                                <Badge className="bg-red-500/20 text-red-400 border-red-500/30 border">
                                  {language === 'ar' ? 'معطل' : 'Inactive'}
                                </Badge>
                              )}
                            </div>
                            
                            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                              <div className="text-gray-400">
                                <span className="text-gray-500">{language === 'ar' ? 'البريد: ' : 'Email: '}</span>
                                {company.email || '-'}
                              </div>
                              <div className="text-gray-400">
                                <MessageSquare className="h-4 w-4 inline mr-1" />
                                {company.messagesUsed?.toLocaleString()} / {company.messageLimit?.toLocaleString()}
                              </div>
                              <div className="text-gray-400">
                                <Calendar className="h-4 w-4 inline mr-1" />
                                {company.subscriptionEndDate 
                                  ? formatDate(company.subscriptionEndDate)
                                  : company.trialEndDate 
                                  ? formatDate(company.trialEndDate)
                                  : '-'}
                              </div>
                              <div>
                                <div className="h-2 bg-slate-700 rounded-full overflow-hidden">
                                  <div 
                                    className={`h-full ${messagesPercent > 90 ? 'bg-red-500' : messagesPercent > 70 ? 'bg-yellow-500' : 'bg-green-500'}`}
                                    style={{ width: `${Math.min(100, messagesPercent)}%` }}
                                  />
                                </div>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            {company.plan === 'TRIAL' && (
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => {
                                  if (confirm(language === 'ar' 
                                    ? 'هل أنت متأكد من إنهاء التجربة المجانية لهذه الشركة؟ سيتم حجب وصولهم للنظام.'
                                    : 'Are you sure you want to end the trial for this company? They will be blocked from accessing the system.'
                                  )) {
                                    endTrialMutation.mutate(company.id);
                                  }
                                }}
                                className="text-gray-400 hover:text-red-400"
                                title={language === 'ar' ? 'إنهاء التجربة' : 'End Trial'}
                              >
                                <Ban className="h-4 w-4" />
                              </Button>
                            )}
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => toggleActiveMutation.mutate(company.id)}
                              className="text-gray-400 hover:text-white"
                            >
                              <Power className={`h-4 w-4 ${company.isActive ? 'text-green-400' : 'text-red-400'}`} />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => {
                                setSelectedCompany(company);
                                setNewMessageLimit(company.messageLimit?.toString() || '');
                                setNewPlan('');
                                setEditingPlan(true);
                              }}
                              className="text-gray-400 hover:text-white"
                            >
                              <Edit className="h-4 w-4" />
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

      {/* Edit Modal */}
      {editingPlan && selectedCompany && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
          <Card className="w-full max-w-md mx-4 bg-slate-900 border-slate-700">
            <CardHeader className="flex flex-row items-center justify-between border-b border-slate-800">
              <div>
                <CardTitle className="text-white">
                  {language === 'ar' ? 'تعديل الاشتراك' : 'Edit Subscription'}
                </CardTitle>
                <CardDescription>{selectedCompany.name}</CardDescription>
              </div>
              <Button variant="ghost" size="icon" onClick={() => setEditingPlan(false)}>
                <X className="h-4 w-4" />
              </Button>
            </CardHeader>
            <CardContent className="space-y-4 pt-6">
              {/* Current Plan */}
              <div className="p-3 rounded-lg bg-slate-800/50">
                <p className="text-sm text-gray-400 mb-1">
                  {language === 'ar' ? 'الباقة الحالية' : 'Current Plan'}
                </p>
                <Badge className={`${planColors[selectedCompany.plan]} border`}>
                  {getPlanText(selectedCompany.plan)}
                </Badge>
              </div>

              {/* Change Plan */}
              <div className="space-y-2">
                <Label className="text-gray-300">
                  {language === 'ar' ? 'تغيير الباقة' : 'Change Plan'}
                </Label>
                <select
                  value={newPlan}
                  onChange={(e) => setNewPlan(e.target.value)}
                  className="w-full h-10 rounded-md bg-slate-800 border border-slate-700 text-white px-3"
                >
                  <option value="">{language === 'ar' ? 'اختر باقة' : 'Select plan'}</option>
                  {plans?.map((plan: any) => (
                    <option key={plan.id} value={plan.id}>
                      {language === 'ar' ? plan.nameAr : plan.name} - {formatCurrency(plan.price, plan.currency)}
                    </option>
                  ))}
                </select>
              </div>

              {/* Message Limit */}
              <div className="space-y-2">
                <Label className="text-gray-300">
                  {language === 'ar' ? 'حد الرسائل' : 'Message Limit'}
                </Label>
                <Input
                  type="number"
                  value={newMessageLimit}
                  onChange={(e) => setNewMessageLimit(e.target.value)}
                  className="bg-slate-800 border-slate-700 text-white"
                />
              </div>

              {/* Current Usage */}
              <div className="p-3 rounded-lg bg-slate-800/50">
                <p className="text-sm text-gray-400 mb-1">
                  {language === 'ar' ? 'الاستخدام الحالي' : 'Current Usage'}
                </p>
                <p className="text-white">
                  {selectedCompany.messagesUsed?.toLocaleString()} / {selectedCompany.messageLimit?.toLocaleString()}
                </p>
              </div>

              <div className="flex gap-2 pt-4">
                <Button
                  variant="outline"
                  onClick={handleResetMessages}
                  disabled={updateSubscriptionMutation.isPending}
                  className="flex-1 border-slate-700"
                >
                  <RefreshCw className={`h-4 w-4 ${language === 'ar' ? 'ml-2' : 'mr-2'}`} />
                  {language === 'ar' ? 'إعادة تعيين الرسائل' : 'Reset Messages'}
                </Button>
                <Button
                  onClick={handleUpdateSubscription}
                  disabled={updateSubscriptionMutation.isPending}
                  className="flex-1 bg-blue-600 hover:bg-blue-500"
                >
                  {updateSubscriptionMutation.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <>
                      <Check className={`h-4 w-4 ${language === 'ar' ? 'ml-2' : 'mr-2'}`} />
                      {t('common.save', language)}
                    </>
                  )}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}

