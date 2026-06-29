'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Header } from '@/components/dashboard/header';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/components/ui/use-toast';
import { useLanguageStore } from '@/stores/language.store';
import { t } from '@/lib/i18n';
import { formatCurrency } from '@/lib/utils';
import api from '@/lib/api';
import {
  Loader2,
  Crown,
  Plus,
  Edit,
  Trash2,
  X,
  Check,
  Zap,
  Star,
  Package,
  MessageSquare,
  Save,
} from 'lucide-react';

interface Plan {
  id: string;
  name: string;
  nameAr: string;
  description: string;
  descriptionAr: string;
  price: string;
  currency: string;
  billingCycle: string;
  messageLimit: number;
  isActive: boolean;
  isPopular: boolean;
  sortOrder: number;
  whatsappEnabled: boolean;
  facebookEnabled: boolean;
  webChatEnabled: boolean;
  apiEnabled: boolean;
  advancedDashboard: boolean;
  unlimitedTraining: boolean;
  customModelTuning: boolean;
  webhooksEnabled: boolean;
  woocommerceEnabled: boolean;
  adminRoles: boolean;
  multiAgents: boolean;
  slaSupport: boolean;
  advancedAI: boolean;
  ecommerceEnabled: boolean;
  supportLevel: string;
}

const defaultPlan: Partial<Plan> = {
  name: '',
  nameAr: '',
  description: '',
  descriptionAr: '',
  price: '0',
  currency: 'EGP',
  billingCycle: 'MONTHLY',
  messageLimit: 1000,
  isActive: true,
  isPopular: false,
  sortOrder: 0,
  whatsappEnabled: false,
  facebookEnabled: false,
  webChatEnabled: true,
  apiEnabled: false,
  advancedDashboard: false,
  unlimitedTraining: false,
  customModelTuning: false,
  webhooksEnabled: false,
  woocommerceEnabled: false,
  adminRoles: false,
  multiAgents: false,
  slaSupport: false,
  advancedAI: false,
  ecommerceEnabled: false,
  supportLevel: 'EMAIL',
};

export default function AdminPlansPage() {
  const { toast } = useToast();
  const { language } = useLanguageStore();
  const queryClient = useQueryClient();
  const [editingPlan, setEditingPlan] = useState<Plan | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [formData, setFormData] = useState<Partial<Plan>>(defaultPlan);

  // Fetch plans
  const { data: plans, isLoading } = useQuery({
    queryKey: ['admin', 'plans'],
    queryFn: async () => {
      const response = await api.get('/subscriptions/admin/plans');
      return response.data.data;
    },
  });

  // Create plan mutation
  const createPlanMutation = useMutation({
    mutationFn: async (data: Partial<Plan>) => {
      const response = await api.post('/subscriptions/admin/plans', data);
      return response.data;
    },
    onSuccess: () => {
      // Invalidate and refetch both admin and customer queries
      queryClient.invalidateQueries({ queryKey: ['admin', 'plans'] });
      queryClient.invalidateQueries({ queryKey: ['subscription', 'plans'] });
      queryClient.refetchQueries({ queryKey: ['admin', 'plans'] });
      queryClient.refetchQueries({ queryKey: ['subscription', 'plans'] });
      toast({ title: language === 'ar' ? 'تم إنشاء الباقة' : 'Plan created' });
      setIsCreating(false);
      setFormData(defaultPlan);
    },
    onError: (error: any) => {
      toast({
        variant: 'destructive',
        title: language === 'ar' ? 'فشل الإنشاء' : 'Creation failed',
        description: error.response?.data?.error?.message,
      });
    },
  });

  // Update plan mutation
  const updatePlanMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: Partial<Plan> }) => {
      const response = await api.put(`/subscriptions/admin/plans/${id}`, data);
      return response.data;
    },
    onSuccess: () => {
      // Invalidate and refetch both admin and customer queries
      queryClient.invalidateQueries({ queryKey: ['admin', 'plans'] });
      queryClient.invalidateQueries({ queryKey: ['subscription', 'plans'] });
      queryClient.refetchQueries({ queryKey: ['admin', 'plans'] });
      queryClient.refetchQueries({ queryKey: ['subscription', 'plans'] });
      toast({ title: language === 'ar' ? 'تم تحديث الباقة' : 'Plan updated' });
      setEditingPlan(null);
      setFormData(defaultPlan);
    },
    onError: (error: any) => {
      toast({
        variant: 'destructive',
        title: language === 'ar' ? 'فشل التحديث' : 'Update failed',
        description: error.response?.data?.error?.message,
      });
    },
  });

  // Delete plan mutation
  const deletePlanMutation = useMutation({
    mutationFn: async (id: string) => {
      const response = await api.delete(`/subscriptions/admin/plans/${id}`);
      return response.data;
    },
    onSuccess: () => {
      // Invalidate and refetch both admin and customer queries
      queryClient.invalidateQueries({ queryKey: ['admin', 'plans'] });
      queryClient.invalidateQueries({ queryKey: ['subscription', 'plans'] });
      queryClient.refetchQueries({ queryKey: ['admin', 'plans'] });
      queryClient.refetchQueries({ queryKey: ['subscription', 'plans'] });
      toast({ title: language === 'ar' ? 'تم حذف الباقة' : 'Plan deleted' });
    },
    onError: (error: any) => {
      toast({
        variant: 'destructive',
        title: language === 'ar' ? 'فشل الحذف' : 'Deletion failed',
        description: error.response?.data?.error?.message,
      });
    },
  });

  const handleEdit = (plan: Plan) => {
    setEditingPlan(plan);
    setFormData(plan);
    setIsCreating(false);
  };

  const handleCreate = () => {
    setIsCreating(true);
    setEditingPlan(null);
    setFormData(defaultPlan);
  };

  const handleSave = () => {
    if (editingPlan) {
      updatePlanMutation.mutate({ id: editingPlan.id, data: formData });
    } else {
      createPlanMutation.mutate(formData);
    }
  };

  const handleCancel = () => {
    setEditingPlan(null);
    setIsCreating(false);
    setFormData(defaultPlan);
  };

  const updateFormField = (field: string, value: any) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const getPlanIcon = (name: string) => {
    if (name.toLowerCase().includes('enterprise')) return Crown;
    if (name.toLowerCase().includes('pro')) return Star;
    return Zap;
  };

  return (
    <div className="min-h-screen" dir={language === 'ar' ? 'rtl' : 'ltr'}>
      <Header
        title={language === 'ar' ? 'إدارة الباقات' : 'Plan Management'}
        description={language === 'ar' ? 'إضافة وتعديل باقات الاشتراك' : 'Add and edit subscription plans'}
      />

      <div className="p-6 space-y-6">
        {/* Header Actions */}
        <div className="flex justify-between items-center">
          <h2 className="text-xl font-bold text-white">
            {language === 'ar' ? 'الباقات المتاحة' : 'Available Plans'}
          </h2>
          <Button onClick={handleCreate} className="bg-blue-600 hover:bg-blue-500">
            <Plus className={`h-4 w-4 ${language === 'ar' ? 'ml-2' : 'mr-2'}`} />
            {language === 'ar' ? 'إضافة باقة جديدة' : 'Add New Plan'}
          </Button>
        </div>

        {/* Plans Grid */}
        {isLoading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-8 w-8 text-blue-400 animate-spin" />
          </div>
        ) : (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {plans?.map((plan: Plan) => {
              const Icon = getPlanIcon(plan.name);
              return (
                <Card key={plan.id} className={`bg-slate-900/50 border-slate-800 ${!plan.isActive ? 'opacity-50' : ''}`}>
                  <CardHeader>
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-3">
                        <div className="p-2 bg-blue-500/20 rounded-lg">
                          <Icon className="h-5 w-5 text-blue-400" />
                        </div>
                        <div>
                          <CardTitle className="text-white text-lg">
                            {language === 'ar' ? plan.nameAr : plan.name}
                          </CardTitle>
                          <CardDescription>
                            {formatCurrency(parseFloat(plan.price), plan.currency)} / {plan.billingCycle === 'YEARLY' ? (language === 'ar' ? 'سنوياً' : 'Year') : (language === 'ar' ? 'شهرياً' : 'Month')}
                          </CardDescription>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {plan.isPopular && (
                          <Badge className="bg-green-500/20 text-green-400 border-green-500/30 border">
                            {language === 'ar' ? 'الأكثر شعبية' : 'Popular'}
                          </Badge>
                        )}
                        {!plan.isActive && (
                          <Badge className="bg-red-500/20 text-red-400 border-red-500/30 border">
                            {language === 'ar' ? 'معطل' : 'Inactive'}
                          </Badge>
                        )}
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="flex items-center gap-2 text-gray-400">
                      <MessageSquare className="h-4 w-4" />
                      <span>{plan.messageLimit.toLocaleString()} {language === 'ar' ? 'رسالة' : 'messages'}</span>
                    </div>

                    <p className="text-sm text-gray-500 line-clamp-2">
                      {language === 'ar' ? plan.descriptionAr : plan.description}
                    </p>

                    <div className="flex flex-wrap gap-2">
                      {plan.whatsappEnabled && <Badge variant="outline" className="text-xs">WhatsApp</Badge>}
                      {plan.facebookEnabled && <Badge variant="outline" className="text-xs">Facebook</Badge>}
                      {plan.webChatEnabled && <Badge variant="outline" className="text-xs">Web Chat</Badge>}
                      {plan.apiEnabled && <Badge variant="outline" className="text-xs">API</Badge>}
                    </div>

                    <div className="flex gap-2 pt-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleEdit(plan)}
                        className="flex-1 border-slate-700"
                      >
                        <Edit className={`h-4 w-4 ${language === 'ar' ? 'ml-1' : 'mr-1'}`} />
                        {language === 'ar' ? 'تعديل' : 'Edit'}
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          if (confirm(language === 'ar' ? 'هل أنت متأكد من حذف هذه الباقة؟' : 'Are you sure you want to delete this plan?')) {
                            deletePlanMutation.mutate(plan.id);
                          }
                        }}
                        className="border-red-500/30 text-red-400 hover:bg-red-500/10"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* Edit/Create Modal */}
      {(editingPlan || isCreating) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm overflow-y-auto py-8">
          <Card className="w-full max-w-2xl mx-4 bg-slate-900 border-slate-700 max-h-[90vh] overflow-y-auto">
            <CardHeader className="flex flex-row items-center justify-between border-b border-slate-800 sticky top-0 bg-slate-900 z-10">
              <div>
                <CardTitle className="text-white">
                  {isCreating 
                    ? (language === 'ar' ? 'إضافة باقة جديدة' : 'Add New Plan')
                    : (language === 'ar' ? 'تعديل الباقة' : 'Edit Plan')
                  }
                </CardTitle>
                <CardDescription>
                  {editingPlan ? (language === 'ar' ? editingPlan.nameAr : editingPlan.name) : ''}
                </CardDescription>
              </div>
              <Button variant="ghost" size="icon" onClick={handleCancel}>
                <X className="h-4 w-4" />
              </Button>
            </CardHeader>
            <CardContent className="space-y-6 pt-6">
              {/* Basic Info */}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className="text-gray-300">{language === 'ar' ? 'الاسم (إنجليزي)' : 'Name (English)'}</Label>
                  <Input
                    value={formData.name || ''}
                    onChange={(e) => updateFormField('name', e.target.value)}
                    className="bg-slate-800 border-slate-700 text-white"
                    placeholder="Basic"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-gray-300">{language === 'ar' ? 'الاسم (عربي)' : 'Name (Arabic)'}</Label>
                  <Input
                    value={formData.nameAr || ''}
                    onChange={(e) => updateFormField('nameAr', e.target.value)}
                    className="bg-slate-800 border-slate-700 text-white"
                    placeholder="أساسي"
                    dir="rtl"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className="text-gray-300">{language === 'ar' ? 'الوصف (إنجليزي)' : 'Description (English)'}</Label>
                  <Textarea
                    value={formData.description || ''}
                    onChange={(e) => updateFormField('description', e.target.value)}
                    className="bg-slate-800 border-slate-700 text-white"
                    rows={2}
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-gray-300">{language === 'ar' ? 'الوصف (عربي)' : 'Description (Arabic)'}</Label>
                  <Textarea
                    value={formData.descriptionAr || ''}
                    onChange={(e) => updateFormField('descriptionAr', e.target.value)}
                    className="bg-slate-800 border-slate-700 text-white"
                    rows={2}
                    dir="rtl"
                  />
                </div>
              </div>

              {/* Pricing */}
              <div className="grid grid-cols-3 gap-4">
                <div className="space-y-2">
                  <Label className="text-gray-300">{language === 'ar' ? 'السعر' : 'Price'}</Label>
                  <Input
                    type="number"
                    value={formData.price || ''}
                    onChange={(e) => updateFormField('price', e.target.value)}
                    className="bg-slate-800 border-slate-700 text-white"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-gray-300">{language === 'ar' ? 'العملة' : 'Currency'}</Label>
                  <select
                    value={formData.currency || 'EGP'}
                    onChange={(e) => updateFormField('currency', e.target.value)}
                    className="w-full h-10 rounded-md bg-slate-800 border border-slate-700 text-white px-3"
                  >
                    <option value="EGP">EGP</option>
                    <option value="USD">USD</option>
                    <option value="SAR">SAR</option>
                  </select>
                </div>
                <div className="space-y-2">
                  <Label className="text-gray-300">{language === 'ar' ? 'دورة الفوترة' : 'Billing Cycle'}</Label>
                  <select
                    value={formData.billingCycle || 'MONTHLY'}
                    onChange={(e) => updateFormField('billingCycle', e.target.value)}
                    className="w-full h-10 rounded-md bg-slate-800 border border-slate-700 text-white px-3"
                  >
                    <option value="MONTHLY">{language === 'ar' ? 'شهري' : 'Monthly'}</option>
                    <option value="YEARLY">{language === 'ar' ? 'سنوي' : 'Yearly'}</option>
                  </select>
                </div>
              </div>

              {/* Limits */}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className="text-gray-300">{language === 'ar' ? 'حد الرسائل' : 'Message Limit'}</Label>
                  <Input
                    type="number"
                    value={formData.messageLimit || ''}
                    onChange={(e) => updateFormField('messageLimit', parseInt(e.target.value))}
                    className="bg-slate-800 border-slate-700 text-white"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-gray-300">{language === 'ar' ? 'ترتيب العرض' : 'Sort Order'}</Label>
                  <Input
                    type="number"
                    value={formData.sortOrder || 0}
                    onChange={(e) => updateFormField('sortOrder', parseInt(e.target.value))}
                    className="bg-slate-800 border-slate-700 text-white"
                  />
                </div>
              </div>

              {/* Toggles */}
              <div className="space-y-4">
                <h3 className="text-white font-medium">{language === 'ar' ? 'الحالة' : 'Status'}</h3>
                <div className="grid grid-cols-2 gap-4">
                  <div className="flex items-center justify-between p-3 bg-slate-800/50 rounded-lg">
                    <Label className="text-gray-300">{language === 'ar' ? 'نشط' : 'Active'}</Label>
                    <Switch
                      checked={formData.isActive}
                      onCheckedChange={(checked) => updateFormField('isActive', checked)}
                    />
                  </div>
                  <div className="flex items-center justify-between p-3 bg-slate-800/50 rounded-lg">
                    <Label className="text-gray-300">{language === 'ar' ? 'الأكثر شعبية' : 'Popular'}</Label>
                    <Switch
                      checked={formData.isPopular}
                      onCheckedChange={(checked) => updateFormField('isPopular', checked)}
                    />
                  </div>
                </div>
              </div>

              {/* Channels */}
              <div className="space-y-4">
                <h3 className="text-white font-medium">{language === 'ar' ? 'القنوات' : 'Channels'}</h3>
                <div className="grid grid-cols-2 gap-4">
                  <div className="flex items-center justify-between p-3 bg-slate-800/50 rounded-lg">
                    <Label className="text-gray-300">WhatsApp</Label>
                    <Switch
                      checked={formData.whatsappEnabled}
                      onCheckedChange={(checked) => updateFormField('whatsappEnabled', checked)}
                    />
                  </div>
                  <div className="flex items-center justify-between p-3 bg-slate-800/50 rounded-lg">
                    <Label className="text-gray-300">Facebook</Label>
                    <Switch
                      checked={formData.facebookEnabled}
                      onCheckedChange={(checked) => updateFormField('facebookEnabled', checked)}
                    />
                  </div>
                  <div className="flex items-center justify-between p-3 bg-slate-800/50 rounded-lg">
                    <Label className="text-gray-300">Web Chat</Label>
                    <Switch
                      checked={formData.webChatEnabled}
                      onCheckedChange={(checked) => updateFormField('webChatEnabled', checked)}
                    />
                  </div>
                  <div className="flex items-center justify-between p-3 bg-slate-800/50 rounded-lg">
                    <Label className="text-gray-300">API</Label>
                    <Switch
                      checked={formData.apiEnabled}
                      onCheckedChange={(checked) => updateFormField('apiEnabled', checked)}
                    />
                  </div>
                </div>
              </div>

              {/* Features */}
              <div className="space-y-4">
                <h3 className="text-white font-medium">{language === 'ar' ? 'المميزات' : 'Features'}</h3>
                <div className="grid grid-cols-2 gap-4">
                  <div className="flex items-center justify-between p-3 bg-slate-800/50 rounded-lg">
                    <Label className="text-gray-300">{language === 'ar' ? 'لوحة تحكم متقدمة' : 'Advanced Dashboard'}</Label>
                    <Switch
                      checked={formData.advancedDashboard}
                      onCheckedChange={(checked) => updateFormField('advancedDashboard', checked)}
                    />
                  </div>
                  <div className="flex items-center justify-between p-3 bg-slate-800/50 rounded-lg">
                    <Label className="text-gray-300">{language === 'ar' ? 'تدريب غير محدود' : 'Unlimited Training'}</Label>
                    <Switch
                      checked={formData.unlimitedTraining}
                      onCheckedChange={(checked) => updateFormField('unlimitedTraining', checked)}
                    />
                  </div>
                  <div className="flex items-center justify-between p-3 bg-slate-800/50 rounded-lg">
                    <Label className="text-gray-300">{language === 'ar' ? 'تخصيص النموذج' : 'Custom Model Tuning'}</Label>
                    <Switch
                      checked={formData.customModelTuning}
                      onCheckedChange={(checked) => updateFormField('customModelTuning', checked)}
                    />
                  </div>
                  <div className="flex items-center justify-between p-3 bg-slate-800/50 rounded-lg">
                    <Label className="text-gray-300">Webhooks</Label>
                    <Switch
                      checked={formData.webhooksEnabled}
                      onCheckedChange={(checked) => updateFormField('webhooksEnabled', checked)}
                    />
                  </div>
                  <div className="flex items-center justify-between p-3 bg-slate-800/50 rounded-lg">
                    <Label className="text-gray-300">WooCommerce</Label>
                    <Switch
                      checked={formData.woocommerceEnabled}
                      onCheckedChange={(checked) => updateFormField('woocommerceEnabled', checked)}
                    />
                  </div>
                  <div className="flex items-center justify-between p-3 bg-slate-800/50 rounded-lg">
                    <Label className="text-gray-300">{language === 'ar' ? 'أدوار إدارية' : 'Admin Roles'}</Label>
                    <Switch
                      checked={formData.adminRoles}
                      onCheckedChange={(checked) => updateFormField('adminRoles', checked)}
                    />
                  </div>
                  <div className="flex items-center justify-between p-3 bg-slate-800/50 rounded-lg">
                    <Label className="text-gray-300">{language === 'ar' ? 'وكلاء متعددين' : 'Multi Agents'}</Label>
                    <Switch
                      checked={formData.multiAgents}
                      onCheckedChange={(checked) => updateFormField('multiAgents', checked)}
                    />
                  </div>
                  <div className="flex items-center justify-between p-3 bg-slate-800/50 rounded-lg">
                    <Label className="text-gray-300">{language === 'ar' ? 'ذكاء اصطناعي متقدم' : 'Advanced AI'}</Label>
                    <Switch
                      checked={formData.advancedAI}
                      onCheckedChange={(checked) => updateFormField('advancedAI', checked)}
                    />
                  </div>
                  <div className="flex items-center justify-between p-3 bg-emerald-800/30 rounded-lg border border-emerald-500/30">
                    <Label className="text-emerald-300">{language === 'ar' ? 'المتجر الإلكتروني' : 'E-commerce Store'}</Label>
                    <Switch
                      checked={formData.ecommerceEnabled}
                      onCheckedChange={(checked) => updateFormField('ecommerceEnabled', checked)}
                    />
                  </div>
                </div>
              </div>

              {/* Support Level */}
              <div className="space-y-2">
                <Label className="text-gray-300">{language === 'ar' ? 'مستوى الدعم' : 'Support Level'}</Label>
                <select
                  value={formData.supportLevel || 'EMAIL'}
                  onChange={(e) => updateFormField('supportLevel', e.target.value)}
                  className="w-full h-10 rounded-md bg-slate-800 border border-slate-700 text-white px-3"
                >
                  <option value="EMAIL">{language === 'ar' ? 'بريد إلكتروني' : 'Email'}</option>
                  <option value="PRIORITY">{language === 'ar' ? 'أولوية' : 'Priority'}</option>
                  <option value="DEDICATED">{language === 'ar' ? 'مخصص' : 'Dedicated'}</option>
                </select>
              </div>

              {/* Actions */}
              <div className="flex gap-2 pt-4 sticky bottom-0 bg-slate-900 py-4 border-t border-slate-800">
                <Button
                  variant="outline"
                  onClick={handleCancel}
                  className="flex-1 border-slate-700"
                >
                  {language === 'ar' ? 'إلغاء' : 'Cancel'}
                </Button>
                <Button
                  onClick={handleSave}
                  disabled={createPlanMutation.isPending || updatePlanMutation.isPending}
                  className="flex-1 bg-blue-600 hover:bg-blue-500"
                >
                  {(createPlanMutation.isPending || updatePlanMutation.isPending) ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <>
                      <Save className={`h-4 w-4 ${language === 'ar' ? 'ml-2' : 'mr-2'}`} />
                      {language === 'ar' ? 'حفظ' : 'Save'}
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

