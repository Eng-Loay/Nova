'use client';

import { useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Header } from '@/components/dashboard/header';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { companyApi } from '@/lib/api';
import { useToast } from '@/components/ui/use-toast';
import { useAuthStore } from '@/stores/auth.store';
import { useLanguageStore } from '@/stores/language.store';
import {
  Loader2,
  Save,
  Truck,
  Plus,
  Trash2,
  MapPin,
} from 'lucide-react';

// Egyptian governorates list
const EGYPT_GOVERNORATES = [
  'القاهرة', 'الجيزة', 'الإسكندرية', 'الدقهلية', 'البحيرة', 'القليوبية',
  'الشرقية', 'المنوفية', 'الغربية', 'كفر الشيخ', 'دمياط', 'بورسعيد',
  'الإسماعيلية', 'السويس', 'شمال سيناء', 'جنوب سيناء', 'الفيوم', 'بني سويف',
  'المنيا', 'أسيوط', 'سوهاج', 'قنا', 'الأقصر', 'أسوان', 'البحر الأحمر',
  'الوادي الجديد', 'مطروح'
];

interface GovernorateShipping {
  name: string;
  price: number;
}

interface ShippingSettings {
  type: 'fixed' | 'governorate';
  fixedPrice: number;
  defaultPrice: number;
  governorates: GovernorateShipping[];
}

export default function StoreSettingsPage() {
  const { toast } = useToast();
  const { user } = useAuthStore();
  const { language } = useLanguageStore();
  const queryClient = useQueryClient();

  // Shipping settings state
  const [shippingSettings, setShippingSettings] = useState<ShippingSettings>({
    type: 'fixed',
    fixedPrice: 0,
    defaultPrice: 0,
    governorates: [],
  });
  const [newGovernorate, setNewGovernorate] = useState({ name: '', price: 0 });

  // Fetch company data
  const { data: company, isLoading } = useQuery({
    queryKey: ['company', 'current'],
    queryFn: async () => {
      const response = await companyApi.getCurrent();
      return response.data.data;
    },
  });

  // Fetch shipping settings
  const { data: shippingData } = useQuery({
    queryKey: ['shipping-settings', user?.companyId],
    queryFn: async () => {
      if (!user?.companyId) return null;
      const response = await companyApi.getShipping(user.companyId);
      return response.data.data;
    },
    enabled: !!user?.companyId,
  });

  // Update shipping settings when data loads
  useEffect(() => {
    if (shippingData) {
      setShippingSettings({
        type: shippingData.type || 'fixed',
        fixedPrice: shippingData.fixedPrice || 0,
        defaultPrice: shippingData.defaultPrice || 0,
        governorates: shippingData.governorates || [],
      });
    }
  }, [shippingData]);

  // Save shipping settings mutation
  const saveShippingMutation = useMutation({
    mutationFn: (data: ShippingSettings) => companyApi.updateShipping(user?.companyId!, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['shipping-settings'] });
      toast({
        title: language === 'ar' ? 'تم حفظ إعدادات الشحن' : 'Shipping settings saved',
      });
    },
    onError: (error: any) => {
      toast({
        variant: 'destructive',
        title: language === 'ar' ? 'فشل حفظ إعدادات الشحن' : 'Failed to save shipping settings',
        description: error.response?.data?.error?.message,
      });
    },
  });

  const handleSaveShipping = () => {
    saveShippingMutation.mutate(shippingSettings);
  };

  const addGovernorate = () => {
    if (!newGovernorate.name) return;
    
    // Check if governorate already exists
    if (shippingSettings.governorates.find(g => g.name === newGovernorate.name)) {
      toast({
        variant: 'destructive',
        title: language === 'ar' ? 'المحافظة موجودة بالفعل' : 'Governorate already exists',
      });
      return;
    }

    setShippingSettings({
      ...shippingSettings,
      governorates: [...shippingSettings.governorates, { ...newGovernorate }],
    });
    setNewGovernorate({ name: '', price: 0 });
  };

  const removeGovernorate = (name: string) => {
    setShippingSettings({
      ...shippingSettings,
      governorates: shippingSettings.governorates.filter(g => g.name !== name),
    });
  };

  const updateGovernoratePrice = (name: string, price: number) => {
    setShippingSettings({
      ...shippingSettings,
      governorates: shippingSettings.governorates.map(g =>
        g.name === name ? { ...g, price } : g
      ),
    });
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 text-blue-400 animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      <Header
        title={language === 'ar' ? 'إعدادات الشحن' : 'Shipping Settings'}
        description={language === 'ar' 
          ? 'قم بتحديد تكلفة الشحن للطلبات'
          : 'Configure shipping costs for orders'}
      />

      <div className="p-6 max-w-4xl mx-auto space-y-6">
        {/* Shipping Settings Section */}
        <Card className="bg-slate-900/50 border-slate-800 mt-8">
          <CardHeader>
            <CardTitle className="text-white flex items-center gap-2">
              <Truck className="h-5 w-5 text-emerald-400" />
              {language === 'ar' ? 'إعدادات الشحن' : 'Shipping Settings'}
            </CardTitle>
            <CardDescription>
              {language === 'ar' 
                ? 'قم بتحديد تكلفة الشحن للطلبات'
                : 'Configure shipping costs for orders'}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* Shipping Type Selection */}
            <div className="space-y-4">
              <Label className="text-gray-300">
                {language === 'ar' ? 'نوع الشحن' : 'Shipping Type'}
              </Label>
              <div className="grid grid-cols-2 gap-4">
                <button
                  type="button"
                  onClick={() => setShippingSettings({ ...shippingSettings, type: 'fixed' })}
                  className={`p-4 rounded-xl border-2 transition-all ${
                    shippingSettings.type === 'fixed'
                      ? 'border-emerald-500 bg-emerald-500/10'
                      : 'border-slate-700 bg-slate-800 hover:border-slate-600'
                  }`}
                >
                  <div className="text-center">
                    <Truck className={`h-8 w-8 mx-auto mb-2 ${
                      shippingSettings.type === 'fixed' ? 'text-emerald-400' : 'text-gray-400'
                    }`} />
                    <p className={`font-medium ${
                      shippingSettings.type === 'fixed' ? 'text-emerald-400' : 'text-white'
                    }`}>
                      {language === 'ar' ? 'سعر موحد' : 'Fixed Price'}
                    </p>
                    <p className="text-xs text-gray-500 mt-1">
                      {language === 'ar' ? 'سعر شحن واحد لكل مصر' : 'One shipping price for all Egypt'}
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setShippingSettings({ ...shippingSettings, type: 'governorate' })}
                  className={`p-4 rounded-xl border-2 transition-all ${
                    shippingSettings.type === 'governorate'
                      ? 'border-emerald-500 bg-emerald-500/10'
                      : 'border-slate-700 bg-slate-800 hover:border-slate-600'
                  }`}
                >
                  <div className="text-center">
                    <MapPin className={`h-8 w-8 mx-auto mb-2 ${
                      shippingSettings.type === 'governorate' ? 'text-emerald-400' : 'text-gray-400'
                    }`} />
                    <p className={`font-medium ${
                      shippingSettings.type === 'governorate' ? 'text-emerald-400' : 'text-white'
                    }`}>
                      {language === 'ar' ? 'حسب المحافظة' : 'Per Governorate'}
                    </p>
                    <p className="text-xs text-gray-500 mt-1">
                      {language === 'ar' ? 'سعر مختلف لكل محافظة' : 'Different price per governorate'}
                    </p>
                  </div>
                </button>
              </div>
            </div>

            {/* Fixed Price Input */}
            {shippingSettings.type === 'fixed' && (
              <div className="space-y-2">
                <Label className="text-gray-300">
                  {language === 'ar' ? 'تكلفة الشحن (جنيه)' : 'Shipping Cost (EGP)'}
                </Label>
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  value={shippingSettings.fixedPrice}
                  onChange={(e) => setShippingSettings({
                    ...shippingSettings,
                    fixedPrice: parseFloat(e.target.value) || 0
                  })}
                  className="bg-slate-800 border-slate-700 text-white"
                  placeholder="0"
                />
                <p className="text-xs text-gray-500">
                  {language === 'ar' 
                    ? 'هذا السعر سيطبق على جميع الطلبات (مرة واحدة لكل طلب، ليس لكل منتج)'
                    : 'This price will be applied once per order (not per product)'}
                </p>
              </div>
            )}

            {/* Governorate Pricing */}
            {shippingSettings.type === 'governorate' && (
              <div className="space-y-4">
                {/* Default price */}
                <div className="space-y-2">
                  <Label className="text-gray-300">
                    {language === 'ar' ? 'السعر الافتراضي (جنيه)' : 'Default Price (EGP)'}
                  </Label>
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    value={shippingSettings.defaultPrice}
                    onChange={(e) => setShippingSettings({
                      ...shippingSettings,
                      defaultPrice: parseFloat(e.target.value) || 0
                    })}
                    className="bg-slate-800 border-slate-700 text-white"
                    placeholder="0"
                  />
                  <p className="text-xs text-gray-500">
                    {language === 'ar' 
                      ? 'سيستخدم هذا السعر للمحافظات غير المحددة'
                      : 'This price will be used for governorates not listed below'}
                  </p>
                </div>

                {/* Add new governorate */}
                <div className="space-y-2">
                  <Label className="text-gray-300">
                    {language === 'ar' ? 'إضافة محافظة' : 'Add Governorate'}
                  </Label>
                  <div className="flex gap-2">
                    <select
                      value={newGovernorate.name}
                      onChange={(e) => setNewGovernorate({ ...newGovernorate, name: e.target.value })}
                      className="flex-1 bg-slate-800 border border-slate-700 rounded-md text-white px-3 py-2"
                    >
                      <option value="">{language === 'ar' ? 'اختر محافظة' : 'Select governorate'}</option>
                      {EGYPT_GOVERNORATES.filter(
                        g => !shippingSettings.governorates.find(sg => sg.name === g)
                      ).map(gov => (
                        <option key={gov} value={gov}>{gov}</option>
                      ))}
                    </select>
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      value={newGovernorate.price || ''}
                      onChange={(e) => setNewGovernorate({
                        ...newGovernorate,
                        price: parseFloat(e.target.value) || 0
                      })}
                      className="w-32 bg-slate-800 border-slate-700 text-white"
                      placeholder={language === 'ar' ? 'السعر' : 'Price'}
                    />
                    <Button
                      type="button"
                      onClick={addGovernorate}
                      disabled={!newGovernorate.name}
                      className="bg-emerald-600 hover:bg-emerald-500"
                    >
                      <Plus className="h-4 w-4" />
                    </Button>
                  </div>
                </div>

                {/* Governorates list */}
                {shippingSettings.governorates.length > 0 && (
                  <div className="space-y-2">
                    <Label className="text-gray-300">
                      {language === 'ar' ? 'المحافظات المحددة' : 'Configured Governorates'}
                    </Label>
                    <div className="space-y-2 max-h-60 overflow-y-auto">
                      {shippingSettings.governorates.map((gov) => (
                        <div
                          key={gov.name}
                          className="flex items-center gap-2 bg-slate-800 rounded-lg p-3"
                        >
                          <MapPin className="h-4 w-4 text-emerald-400 flex-shrink-0" />
                          <span className="flex-1 text-white">{gov.name}</span>
                          <Input
                            type="number"
                            min="0"
                            step="0.01"
                            value={gov.price}
                            onChange={(e) => updateGovernoratePrice(gov.name, parseFloat(e.target.value) || 0)}
                            className="w-24 bg-slate-700 border-slate-600 text-white text-center"
                          />
                          <span className="text-gray-400 text-sm">
                            {language === 'ar' ? 'ج.م' : 'EGP'}
                          </span>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => removeGovernorate(gov.name)}
                            className="h-8 w-8 text-red-400 hover:text-red-300 hover:bg-red-500/10"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Note about free shipping */}
            <div className="p-4 rounded-lg bg-blue-500/10 border border-blue-500/20">
              <h4 className="font-medium text-blue-300 mb-2">
                {language === 'ar' ? 'ملاحظة عن الشحن المجاني' : 'Free Shipping Note'}
              </h4>
              <p className="text-sm text-gray-400">
                {language === 'ar'
                  ? 'يمكنك تحديد "شحن مجاني" لمنتجات معينة من صفحة المنتجات. إذا كان الطلب يحتوي على منتجات شحن مجاني فقط، لن يتم إضافة تكلفة شحن. إذا كان هناك منتجات أخرى، سيتم تطبيق تكلفة الشحن العادية.'
                  : 'You can set "Free Shipping" for specific products from the Products page. If an order contains only free shipping products, no shipping cost will be added. If there are other products, normal shipping will apply.'}
              </p>
            </div>

            {/* Save shipping button */}
            <div className="flex justify-end">
              <Button
                onClick={handleSaveShipping}
                disabled={saveShippingMutation.isPending}
                className="bg-emerald-600 hover:bg-emerald-500"
              >
                {saveShippingMutation.isPending ? (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                ) : (
                  <Save className="h-4 w-4 mr-2" />
                )}
                {language === 'ar' ? 'حفظ إعدادات الشحن' : 'Save Shipping Settings'}
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}








