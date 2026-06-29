'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Header } from '@/components/dashboard/header';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/components/ui/use-toast';
import { useLanguageStore } from '@/stores/language.store';
import { t, getDirection } from '@/lib/i18n';
import api from '@/lib/api';
import {
  Loader2,
  Plus,
  Edit,
  Trash2,
  Save,
  X,
  Crown,
  Zap,
  Star,
  MessageSquare,
  Percent,
  DollarSign,
  Store,
  Package,
  ShoppingCart,
  Calendar,
} from 'lucide-react';

interface Plan {
  id: string;
  name: string;
  nameAr: string;
  description?: string;
  descriptionAr?: string;
  price: number;
  originalPrice?: number;
  discount?: number;
  currency: string;
  billingCycle: string;
  messageLimit: number;
  features?: any;
  whatsappEnabled: boolean;
  facebookEnabled: boolean;
  webChatEnabled: boolean;
  apiEnabled: boolean;
  basicDashboard: boolean;
  advancedDashboard: boolean;
  basicTraining: boolean;
  unlimitedTraining: boolean;
  customModelTuning: boolean;
  webhooksEnabled: boolean;
  woocommerceEnabled: boolean;
  adminRoles: boolean;
  multiAgents: boolean;
  slaSupport: boolean;
  advancedAI: boolean;
  supportLevel: string;
  isActive: boolean;
  isPopular: boolean;
  sortOrder: number;
  allowedUserTypes?: string | null; // 'all', 'ai', 'ecommerce', or null
  productLimit?: number | null; // Limit for products (null = unlimited)
  orderLimit?: number | null; // Monthly order limit (null = unlimited)
  trialDays?: number | null; // Always null for store plans - no trial
}

const defaultPlan: Partial<Plan> = {
  name: '',
  nameAr: '',
  description: '',
  descriptionAr: '',
  price: 0,
  originalPrice: 0,
  discount: 0,
  currency: 'EGP',
  billingCycle: 'YEARLY',
  messageLimit: 10000,
  whatsappEnabled: true,
  facebookEnabled: true,
  webChatEnabled: true,
  apiEnabled: false,
  basicDashboard: true,
  advancedDashboard: false,
  basicTraining: true,
  unlimitedTraining: false,
  customModelTuning: false,
  webhooksEnabled: false,
  woocommerceEnabled: false,
  adminRoles: false,
  multiAgents: false,
  slaSupport: false,
  advancedAI: false,
  supportLevel: 'EMAIL',
  isActive: true,
  isPopular: false,
  sortOrder: 0,
  allowedUserTypes: 'ecommerce', // Default to store users only
  productLimit: null, // null = unlimited
  orderLimit: null, // null = unlimited
  trialDays: null, // Always null - no trial for store plans
};

export default function AdminStorePlansPage() {
  const { toast } = useToast();
  const { language } = useLanguageStore();
  const queryClient = useQueryClient();
  const [editingPlan, setEditingPlan] = useState<Partial<Plan> | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  // Fetch plans - filter for store plans only
  const { data: allPlans, isLoading } = useQuery({
    queryKey: ['admin-plans'],
    queryFn: async () => {
      const response = await api.get('/subscriptions/admin/plans');
      return response.data.data;
    },
  });

  // Filter plans to show only store plans (ecommerce or all)
  const plans = allPlans?.filter((plan: Plan) => 
    !plan.allowedUserTypes || plan.allowedUserTypes === 'all' || plan.allowedUserTypes === 'ecommerce'
  ) || [];

  // Create/Update plan mutation
  const saveMutation = useMutation({
    mutationFn: async (plan: Partial<Plan>) => {
      if (plan.id) {
        return api.put(`/subscriptions/admin/plans/${plan.id}`, plan);
      }
      return api.post('/subscriptions/admin/plans', plan);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-plans'] });
      toast({
        title: language === 'ar' ? 'تم الحفظ بنجاح' : 'Saved successfully',
      });
      setEditingPlan(null);
      setIsCreating(false);
    },
    onError: (error: any) => {
      toast({
        variant: 'destructive',
        title: language === 'ar' ? 'فشل الحفظ' : 'Save failed',
        description: error.response?.data?.error?.message,
      });
    },
  });

  // Delete plan mutation
  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/subscriptions/admin/plans/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-plans'] });
      toast({
        title: language === 'ar' ? 'تم الحذف بنجاح' : 'Deleted successfully',
      });
    },
    onError: (error: any) => {
      toast({
        variant: 'destructive',
        title: language === 'ar' ? 'فشل الحذف' : 'Delete failed',
        description: error.response?.data?.error?.message,
      });
    },
  });

  const getPlanIcon = (name: string) => {
    const lowerName = name.toLowerCase();
    if (lowerName.includes('enterprise')) return Crown;
    if (lowerName.includes('pro')) return Star;
    return Zap;
  };

  const getPlanColor = (name: string) => {
    const lowerName = name.toLowerCase();
    if (lowerName.includes('enterprise')) return 'from-amber-600 to-amber-400';
    if (lowerName.includes('pro')) return 'from-purple-600 to-purple-400';
    return 'from-blue-600 to-blue-400';
  };

  const handleEdit = (plan: Plan) => {
    setEditingPlan({ ...plan });
    setIsCreating(false);
  };

  const handleCreate = () => {
    setEditingPlan({ ...defaultPlan });
    setIsCreating(true);
  };

  const handleSave = () => {
    if (!editingPlan) return;
    saveMutation.mutate(editingPlan);
  };

  const handleCancel = () => {
    setEditingPlan(null);
    setIsCreating(false);
  };

  const updateField = (field: keyof Plan, value: any) => {
    if (!editingPlan) return;
    setEditingPlan({ ...editingPlan, [field]: value });
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 text-blue-400 animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen" dir={getDirection(language)}>
      <Header
        title={language === 'ar' ? 'باقات المتاجر' : 'Store Plans'}
        description={language === 'ar' ? 'إدارة الباقات الخاصة بمستخدمي المتاجر الإلكترونية فقط' : 'Manage plans for e-commerce store users only'}
      />

      <div className="p-6 space-y-6">
        {/* Add Plan Button */}
        <div className="flex justify-end">
          <Button onClick={handleCreate} className="bg-blue-600 hover:bg-blue-500">
            <Plus className="h-4 w-4 mr-2" />
            {language === 'ar' ? 'إضافة باقة جديدة للمتاجر' : 'Add New Store Plan'}
          </Button>
        </div>

        {/* Edit/Create Form */}
        {editingPlan && (
          <Card className="bg-slate-900/50 border-slate-800">
            <CardHeader>
              <CardTitle className="text-white flex items-center gap-2">
                <Store className="h-5 w-5 text-blue-400" />
                {isCreating 
                  ? (language === 'ar' ? 'إنشاء باقة جديدة للمتاجر' : 'Create New Store Plan')
                  : (language === 'ar' ? 'تعديل باقة المتجر' : 'Edit Store Plan')}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* Basic Info */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className="text-gray-300">{language === 'ar' ? 'الاسم (English)' : 'Name (English)'}</Label>
                  <Input
                    value={editingPlan.name || ''}
                    onChange={(e) => updateField('name', e.target.value)}
                    className="bg-slate-800 border-slate-700 text-white"
                    placeholder="e.g., Store Basic, Store Pro"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-gray-300">{language === 'ar' ? 'الاسم (عربي)' : 'Name (Arabic)'}</Label>
                  <Input
                    value={editingPlan.nameAr || ''}
                    onChange={(e) => updateField('nameAr', e.target.value)}
                    className="bg-slate-800 border-slate-700 text-white"
                    placeholder="مثال: متجر أساسي، متجر احترافي"
                  />
                </div>
              </div>

              {/* Description */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className="text-gray-300">{language === 'ar' ? 'الوصف (English)' : 'Description (English)'}</Label>
                  <Textarea
                    value={editingPlan.description || ''}
                    onChange={(e) => updateField('description', e.target.value)}
                    className="bg-slate-800 border-slate-700 text-white"
                    rows={2}
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-gray-300">{language === 'ar' ? 'الوصف (عربي)' : 'Description (Arabic)'}</Label>
                  <Textarea
                    value={editingPlan.descriptionAr || ''}
                    onChange={(e) => updateField('descriptionAr', e.target.value)}
                    className="bg-slate-800 border-slate-700 text-white"
                    rows={2}
                  />
                </div>
              </div>

              {/* Pricing */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div className="space-y-2">
                  <Label className="text-gray-300 flex items-center gap-2">
                    <DollarSign className="h-4 w-4" />
                    {language === 'ar' ? 'السعر' : 'Price'}
                  </Label>
                  <Input
                    type="number"
                    value={editingPlan.price || 0}
                    onChange={(e) => updateField('price', parseFloat(e.target.value))}
                    className="bg-slate-800 border-slate-700 text-white"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-gray-300">{language === 'ar' ? 'السعر الأصلي' : 'Original Price'}</Label>
                  <Input
                    type="number"
                    value={editingPlan.originalPrice || 0}
                    onChange={(e) => updateField('originalPrice', parseFloat(e.target.value))}
                    className="bg-slate-800 border-slate-700 text-white"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-gray-300 flex items-center gap-2">
                    <Percent className="h-4 w-4" />
                    {language === 'ar' ? 'نسبة الخصم %' : 'Discount %'}
                  </Label>
                  <Input
                    type="number"
                    value={editingPlan.discount || 0}
                    onChange={(e) => updateField('discount', parseFloat(e.target.value))}
                    className="bg-slate-800 border-slate-700 text-white"
                    min="0"
                    max="100"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-gray-300 flex items-center gap-2">
                    <MessageSquare className="h-4 w-4" />
                    {language === 'ar' ? 'عدد الرسائل' : 'Message Limit'}
                  </Label>
                  <Input
                    type="number"
                    value={editingPlan.messageLimit || 0}
                    onChange={(e) => updateField('messageLimit', parseInt(e.target.value))}
                    className="bg-slate-800 border-slate-700 text-white"
                  />
                </div>
              </div>

              {/* Store Limits */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className="text-gray-300 flex items-center gap-2">
                    <Package className="h-4 w-4" />
                    {language === 'ar' ? 'حد المنتجات' : 'Product Limit'}
                  </Label>
                  <Input
                    type="number"
                    value={editingPlan.productLimit ?? ''}
                    onChange={(e) => updateField('productLimit', e.target.value === '' ? null : parseInt(e.target.value))}
                    className="bg-slate-800 border-slate-700 text-white"
                    placeholder={language === 'ar' ? 'اتركه فارغاً للغير محدود' : 'Leave empty for unlimited'}
                  />
                  <p className="text-xs text-gray-500">
                    {language === 'ar' ? 'اتركه فارغاً للسماح بعدد غير محدود من المنتجات' : 'Leave empty to allow unlimited products'}
                  </p>
                </div>
                <div className="space-y-2">
                  <Label className="text-gray-300 flex items-center gap-2">
                    <ShoppingCart className="h-4 w-4" />
                    {language === 'ar' ? 'حد الطلبات الشهري' : 'Monthly Order Limit'}
                  </Label>
                  <Input
                    type="number"
                    value={editingPlan.orderLimit ?? ''}
                    onChange={(e) => updateField('orderLimit', e.target.value === '' ? null : parseInt(e.target.value))}
                    className="bg-slate-800 border-slate-700 text-white"
                    placeholder={language === 'ar' ? 'اتركه فارغاً للغير محدود' : 'Leave empty for unlimited'}
                  />
                  <p className="text-xs text-gray-500">
                    {language === 'ar' ? 'اتركه فارغاً للسماح بعدد غير محدود من الطلبات' : 'Leave empty to allow unlimited orders'}
                  </p>
                </div>
              </div>

              {/* Billing & Sort */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-2">
                  <Label className="text-gray-300">{language === 'ar' ? 'دورة الفوترة' : 'Billing Cycle'}</Label>
                  <select
                    value={editingPlan.billingCycle || 'YEARLY'}
                    onChange={(e) => updateField('billingCycle', e.target.value)}
                    className="w-full h-10 rounded-md bg-slate-800 border border-slate-700 text-white px-3"
                  >
                    <option value="MONTHLY">{language === 'ar' ? 'شهري' : 'Monthly'}</option>
                    <option value="YEARLY">{language === 'ar' ? 'سنوي' : 'Yearly'}</option>
                  </select>
                </div>
                <div className="space-y-2">
                  <Label className="text-gray-300">{language === 'ar' ? 'مستوى الدعم' : 'Support Level'}</Label>
                  <select
                    value={editingPlan.supportLevel || 'EMAIL'}
                    onChange={(e) => updateField('supportLevel', e.target.value)}
                    className="w-full h-10 rounded-md bg-slate-800 border border-slate-700 text-white px-3"
                  >
                    <option value="EMAIL">{language === 'ar' ? 'بريد إلكتروني' : 'Email'}</option>
                    <option value="VIP">{language === 'ar' ? 'VIP' : 'VIP'}</option>
                    <option value="DEDICATED">{language === 'ar' ? 'مخصص' : 'Dedicated'}</option>
                  </select>
                </div>
                <div className="space-y-2">
                  <Label className="text-gray-300">{language === 'ar' ? 'ترتيب العرض' : 'Sort Order'}</Label>
                  <Input
                    type="number"
                    value={editingPlan.sortOrder || 0}
                    onChange={(e) => updateField('sortOrder', parseInt(e.target.value))}
                    className="bg-slate-800 border-slate-700 text-white"
                  />
                </div>
              </div>

              {/* Allowed User Types - Fixed to ecommerce */}
              <div className="space-y-2">
                <Label className="text-gray-300">{language === 'ar' ? 'أنواع المستخدمين المسموح لهم' : 'Allowed User Types'}</Label>
                <select
                  value={editingPlan.allowedUserTypes || 'ecommerce'}
                  onChange={(e) => updateField('allowedUserTypes', e.target.value === 'all' ? null : e.target.value)}
                  className="w-full h-10 rounded-md bg-slate-800 border border-slate-700 text-white px-3"
                >
                  <option value="ecommerce">{language === 'ar' ? 'مستخدمي المتاجر فقط' : 'Store Users Only'}</option>
                  <option value="all">{language === 'ar' ? 'الكل (جميع المستخدمين)' : 'All (All Users)'}</option>
                </select>
                <p className="text-xs text-gray-500">
                  {language === 'ar' 
                    ? 'هذه الباقة خاصة بمستخدمي المتاجر الإلكترونية'
                    : 'This plan is for e-commerce store users'}
                </p>
              </div>

              {/* Features Toggles */}
              <div className="space-y-4">
                <Label className="text-gray-300 text-lg">{language === 'ar' ? 'المميزات' : 'Features'}</Label>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  {[
                    { key: 'whatsappEnabled', label: 'WhatsApp', labelAr: 'واتساب' },
                    { key: 'facebookEnabled', label: 'Facebook', labelAr: 'فيسبوك' },
                    { key: 'webChatEnabled', label: 'Web Chat', labelAr: 'دردشة الويب' },
                    { key: 'apiEnabled', label: 'API Access', labelAr: 'وصول API' },
                    { key: 'advancedDashboard', label: 'Advanced Dashboard', labelAr: 'لوحة متقدمة' },
                    { key: 'unlimitedTraining', label: 'Unlimited Training', labelAr: 'تدريب غير محدود' },
                    { key: 'customModelTuning', label: 'Custom Model', labelAr: 'نموذج مخصص' },
                    { key: 'webhooksEnabled', label: 'Webhooks', labelAr: 'Webhooks' },
                    { key: 'woocommerceEnabled', label: 'WooCommerce', labelAr: 'WooCommerce' },
                    { key: 'adminRoles', label: 'Admin Roles', labelAr: 'أدوار المدير' },
                    { key: 'multiAgents', label: 'Multi Agents', labelAr: 'وكلاء متعددون' },
                    { key: 'slaSupport', label: 'SLA Support', labelAr: 'دعم SLA' },
                    { key: 'advancedAI', label: 'Advanced AI', labelAr: 'ذكاء متقدم' },
                    { key: 'isActive', label: 'Active', labelAr: 'نشط' },
                    { key: 'isPopular', label: 'Popular Badge', labelAr: 'شارة شائع' },
                  ].map((feature) => (
                    <div key={feature.key} className="flex items-center gap-2">
                      <Switch
                        checked={(editingPlan as any)[feature.key] || false}
                        onCheckedChange={(checked) => updateField(feature.key as keyof Plan, checked)}
                      />
                      <Label className="text-gray-400 text-sm">
                        {language === 'ar' ? feature.labelAr : feature.label}
                      </Label>
                    </div>
                  ))}
                </div>
              </div>

              {/* Actions */}
              <div className="flex justify-end gap-3 pt-4 border-t border-slate-800">
                <Button variant="outline" onClick={handleCancel} className="border-slate-700">
                  <X className="h-4 w-4 mr-2" />
                  {language === 'ar' ? 'إلغاء' : 'Cancel'}
                </Button>
                <Button 
                  onClick={handleSave} 
                  className="bg-green-600 hover:bg-green-500"
                  disabled={saveMutation.isPending}
                >
                  {saveMutation.isPending ? (
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  ) : (
                    <Save className="h-4 w-4 mr-2" />
                  )}
                  {language === 'ar' ? 'حفظ' : 'Save'}
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Plans List */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {plans?.map((plan: Plan) => {
            const Icon = getPlanIcon(plan.name);
            const colorClass = getPlanColor(plan.name);
            
            return (
              <Card key={plan.id} className="bg-slate-900/50 border-slate-800 relative overflow-hidden">
                <div className={`absolute top-0 left-0 right-0 h-1 bg-gradient-to-r ${colorClass}`} />
                
                {plan.isPopular && (
                  <Badge className="absolute top-4 right-4 bg-purple-600 text-white">
                    {language === 'ar' ? 'الأكثر شيوعاً' : 'Popular'}
                  </Badge>
                )}
                
                {!plan.isActive && (
                  <Badge className="absolute top-4 left-4 bg-red-600 text-white">
                    {language === 'ar' ? 'غير نشط' : 'Inactive'}
                  </Badge>
                )}

                <CardHeader>
                  <div className="flex items-center gap-3">
                    <div className={`p-2 rounded-lg bg-gradient-to-br ${colorClass}`}>
                      <Icon className="h-6 w-6 text-white" />
                    </div>
                    <div>
                      <CardTitle className="text-white">
                        {language === 'ar' ? plan.nameAr : plan.name}
                      </CardTitle>
                      <CardDescription>
                        {language === 'ar' ? plan.descriptionAr : plan.description}
                      </CardDescription>
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="space-y-4">
                  {/* Price */}
                  <div className="text-center py-2">
                    {plan.originalPrice && plan.originalPrice > plan.price && (
                      <span className="text-gray-500 line-through text-sm mr-2">
                        {plan.originalPrice} {plan.currency}
                      </span>
                    )}
                    <span className="text-3xl font-bold text-white">{plan.price}</span>
                    <span className="text-gray-400 mr-1">{plan.currency}</span>
                    <span className="text-gray-500">
                      / {plan.billingCycle === 'YEARLY' 
                        ? (language === 'ar' ? 'سنوياً' : 'year')
                        : (language === 'ar' ? 'شهرياً' : 'month')}
                    </span>
                    {plan.discount && plan.discount > 0 && (
                      <Badge className="ml-2 bg-green-500/20 text-green-400">
                        -{plan.discount}%
                      </Badge>
                    )}
                  </div>

                  {/* Message Limit */}
                  <div className="flex items-center justify-center gap-2 text-gray-300">
                    <MessageSquare className="h-4 w-4 text-blue-400" />
                    <span>{plan.messageLimit.toLocaleString()} {language === 'ar' ? 'رسالة' : 'messages'}</span>
                  </div>

                  {/* Features Summary */}
                  <div className="text-xs text-gray-500 space-y-1">
                    <div>
                      {language === 'ar' ? 'القنوات: ' : 'Channels: '}
                      {[
                        plan.whatsappEnabled && 'WhatsApp',
                        plan.facebookEnabled && 'Facebook',
                        plan.webChatEnabled && 'Web',
                        plan.apiEnabled && 'API',
                      ].filter(Boolean).join(', ')}
                    </div>
                    <div>
                      {language === 'ar' ? 'الدعم: ' : 'Support: '}
                      {plan.supportLevel}
                    </div>
                    <div className="pt-2">
                      {language === 'ar' ? 'المستخدمون المسموح لهم: ' : 'Allowed Users: '}
                      <Badge className="ml-1 bg-green-500/20 text-green-400 text-xs">
                        {!plan.allowedUserTypes || plan.allowedUserTypes === 'all' 
                          ? (language === 'ar' ? 'الكل' : 'All')
                          : plan.allowedUserTypes === 'ecommerce'
                          ? (language === 'ar' ? 'مستخدمي المتاجر' : 'Store Users')
                          : (language === 'ar' ? 'مستخدمي AI' : 'AI Users')}
                      </Badge>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex gap-2 pt-4 border-t border-slate-800">
                    <Button
                      variant="outline"
                      className="flex-1 border-slate-700"
                      onClick={() => handleEdit(plan)}
                    >
                      <Edit className="h-4 w-4 mr-2" />
                      {language === 'ar' ? 'تعديل' : 'Edit'}
                    </Button>
                    <Button
                      variant="destructive"
                      size="icon"
                      onClick={() => {
                        if (confirm(language === 'ar' ? 'هل أنت متأكد من حذف هذه الباقة؟' : 'Are you sure you want to delete this plan?')) {
                          deleteMutation.mutate(plan.id);
                        }
                      }}
                      disabled={deleteMutation.isPending}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>

        {(!plans || plans.length === 0) && !editingPlan && (
          <Card className="bg-slate-900/50 border-slate-800">
            <CardContent className="py-12 text-center">
              <Store className="h-12 w-12 text-gray-500 mx-auto mb-4" />
              <p className="text-gray-400 mb-4">
                {language === 'ar' ? 'لا توجد باقات للمتاجر بعد' : 'No store plans yet'}
              </p>
              <Button onClick={handleCreate} className="bg-blue-600 hover:bg-blue-500">
                <Plus className="h-4 w-4 mr-2" />
                {language === 'ar' ? 'إنشاء أول باقة للمتاجر' : 'Create First Store Plan'}
              </Button>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}

