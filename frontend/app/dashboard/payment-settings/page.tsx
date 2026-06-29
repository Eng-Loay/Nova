'use client';

import { useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Header } from '@/components/dashboard/header';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { companyApi } from '@/lib/api';
import { useToast } from '@/components/ui/use-toast';
import { useAuthStore } from '@/stores/auth.store';
import { useLanguageStore } from '@/stores/language.store';
import {
  Loader2,
  Save,
  CreditCard,
  Info,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  Copy,
  Wallet,
} from 'lucide-react';

export default function PaymentSettingsPage() {
  const { toast } = useToast();
  const { user } = useAuthStore();
  const { language } = useLanguageStore();
  const queryClient = useQueryClient();
  const isArabic = language === 'ar';

  // Form states
  const [paymobFormData, setPaymobFormData] = useState({
    apiKey: '',
    secretKey: '',
    publicKey: '',
    integrationId: '',
    environment: 'test',
    isActive: false,
  });

  const [fawaterakFormData, setFawaterakFormData] = useState({
    apiKey: '',
    vendorKey: '',
    providerKey: 'FAWATERAK.20134',
    environment: 'live',
    isActive: false,
  });

  const [activeGateway, setActiveGateway] = useState<'paymob' | 'fawaterak' | null>(null);
  const [showFullKeys, setShowFullKeys] = useState(false);

  // Fetch current configurations
  const { data: paymobConfig, isLoading: paymobLoading } = useQuery({
    queryKey: ['paymob-config', user?.companyId],
    queryFn: async () => {
      if (!user?.companyId) return null;
      const response = await companyApi.getPaymob(user.companyId);
      return response.data.data;
    },
    enabled: !!user?.companyId,
  });

  const { data: fawaterakConfig, isLoading: fawaterakLoading } = useQuery({
    queryKey: ['fawaterak-config', user?.companyId],
    queryFn: async () => {
      if (!user?.companyId) return null;
      const response = await companyApi.getFawaterak(user.companyId);
      return response.data.data;
    },
    enabled: !!user?.companyId,
  });

  const { data: gatewayData, isLoading: gatewayLoading } = useQuery({
    queryKey: ['payment-gateway', user?.companyId],
    queryFn: async () => {
      if (!user?.companyId) return null;
      const response = await companyApi.getPaymentGateway(user.companyId);
      return response.data.data;
    },
    enabled: !!user?.companyId,
  });

  // Update forms when configs load
  useEffect(() => {
    if (paymobConfig) {
      setPaymobFormData({
        apiKey: paymobConfig.apiKey || '',
        secretKey: paymobConfig.secretKey || '',
        publicKey: paymobConfig.publicKey || '',
        integrationId: paymobConfig.integrationId || '',
        environment: paymobConfig.environment || 'test',
        isActive: paymobConfig.isActive || false,
      });
    }
  }, [paymobConfig]);

  useEffect(() => {
    if (fawaterakConfig) {
      setFawaterakFormData({
        apiKey: fawaterakConfig.apiKey || '',
        vendorKey: fawaterakConfig.vendorKey || '',
        providerKey: fawaterakConfig.providerKey || 'FAWATERAK.20134',
        environment: fawaterakConfig.environment || 'live',
        isActive: fawaterakConfig.isActive || false,
      });
    }
  }, [fawaterakConfig]);

  useEffect(() => {
    if (gatewayData) {
      setActiveGateway(gatewayData.activeGateway);
    }
  }, [gatewayData]);

  // Save mutations
  const savePaymobMutation = useMutation({
    mutationFn: (data: typeof paymobFormData) => companyApi.updatePaymob(user?.companyId!, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['paymob-config'] });
      queryClient.invalidateQueries({ queryKey: ['payment-gateway'] });
      toast({
        title: isArabic ? 'تم حفظ الإعدادات بنجاح' : 'Settings saved successfully',
        description: isArabic
          ? 'تم تحديث إعدادات Paymob بنجاح'
          : 'Paymob settings have been updated successfully',
      });
    },
    onError: (error: any) => {
      toast({
        variant: 'destructive',
        title: isArabic ? 'فشل حفظ الإعدادات' : 'Failed to save settings',
        description: error.response?.data?.error?.message || (isArabic ? 'حدث خطأ غير متوقع' : 'An unexpected error occurred'),
      });
    },
  });

  const saveFawaterakMutation = useMutation({
    mutationFn: (data: typeof fawaterakFormData) => companyApi.updateFawaterak(user?.companyId!, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['fawaterak-config'] });
      queryClient.invalidateQueries({ queryKey: ['payment-gateway'] });
      toast({
        title: isArabic ? 'تم حفظ الإعدادات بنجاح' : 'Settings saved successfully',
        description: isArabic
          ? 'تم تحديث إعدادات Fawaterak بنجاح'
          : 'Fawaterak settings have been updated successfully',
      });
    },
    onError: (error: any) => {
      toast({
        variant: 'destructive',
        title: isArabic ? 'فشل حفظ الإعدادات' : 'Failed to save settings',
        description: error.response?.data?.error?.message || (isArabic ? 'حدث خطأ غير متوقع' : 'An unexpected error occurred'),
      });
    },
  });

  const saveGatewayMutation = useMutation({
    mutationFn: (gateway: 'paymob' | 'fawaterak') => companyApi.updatePaymentGateway(user?.companyId!, { gateway }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['payment-gateway'] });
      queryClient.invalidateQueries({ queryKey: ['paymob-config'] });
      queryClient.invalidateQueries({ queryKey: ['fawaterak-config'] });
      toast({
        title: isArabic ? 'تم تحديث بوابة الدفع' : 'Payment gateway updated',
        description: isArabic
          ? 'تم تحديث بوابة الدفع النشطة بنجاح'
          : 'Active payment gateway has been updated successfully',
      });
    },
    onError: (error: any) => {
      toast({
        variant: 'destructive',
        title: isArabic ? 'فشل تحديث بوابة الدفع' : 'Failed to update gateway',
        description: error.response?.data?.error?.message || (isArabic ? 'حدث خطأ غير متوقع' : 'An unexpected error occurred'),
      });
    },
  });

  const handlePaymobSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    savePaymobMutation.mutate(paymobFormData);
  };

  const handleFawaterakSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    saveFawaterakMutation.mutate(fawaterakFormData);
  };

  const handleGatewayChange = (gateway: 'paymob' | 'fawaterak') => {
    setActiveGateway(gateway);
    saveGatewayMutation.mutate(gateway);
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    toast({
      title: isArabic ? 'تم النسخ' : 'Copied',
      description: isArabic ? 'تم نسخ النص إلى الحافظة' : 'Text copied to clipboard',
    });
  };

  const isLoading = paymobLoading || fawaterakLoading || gatewayLoading;

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-950">
        <Loader2 className="h-8 w-8 animate-spin text-white" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950">
      <Header 
        title={isArabic ? 'إعدادات طرق الدفع' : 'Payment Settings'}
        description={isArabic
          ? 'قم بإعداد بوابات الدفع الخاصة بك (Paymob و Fawaterak) واختر البوابة النشطة'
          : 'Configure your payment gateways (Paymob and Fawaterak) and select the active gateway'}
      />
      <div className="container mx-auto px-4 py-8 max-w-6xl space-y-6">
        
        {/* Active Gateway Selection */}
        <Card className="bg-slate-900/50 border-slate-700">
          <CardHeader>
            <CardTitle className="text-white flex items-center gap-2">
              <CreditCard className="h-5 w-5" />
              {isArabic ? 'البوابة النشطة' : 'Active Payment Gateway'}
            </CardTitle>
            <CardDescription className="text-slate-400">
              {isArabic
                ? 'اختر بوابة الدفع التي ستستخدم في متجرك'
                : 'Select the payment gateway to use in your store'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div className="flex items-center space-x-2 p-4 rounded-lg border border-slate-700 bg-slate-800/50 cursor-pointer hover:bg-slate-800 transition-colors" onClick={() => handleGatewayChange('paymob')}>
                <input
                  type="radio"
                  id="paymob"
                  name="payment-gateway"
                  value="paymob"
                  checked={activeGateway === 'paymob'}
                  onChange={() => handleGatewayChange('paymob')}
                  className="w-4 h-4 text-blue-600 bg-slate-800 border-slate-700 focus:ring-blue-500"
                />
                <Label htmlFor="paymob" className="flex-1 cursor-pointer">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-white font-medium">Paymob</div>
                      <div className="text-sm text-slate-400">
                        {isArabic ? 'بوابة دفع مصرية' : 'Egyptian payment gateway'}
                      </div>
                    </div>
                    {gatewayData?.paymob?.isConfigured ? (
                      <Badge variant={gatewayData.paymob.isActive ? 'default' : 'secondary'}>
                        {gatewayData.paymob.isActive 
                          ? (isArabic ? 'نشط' : 'Active')
                          : (isArabic ? 'مُعد' : 'Configured')}
                      </Badge>
                    ) : (
                      <Badge variant="outline">{isArabic ? 'غير مُعد' : 'Not Configured'}</Badge>
                    )}
                  </div>
                </Label>
              </div>

              <div className="flex items-center space-x-2 p-4 rounded-lg border border-slate-700 bg-slate-800/50 cursor-pointer hover:bg-slate-800 transition-colors" onClick={() => handleGatewayChange('fawaterak')}>
                <input
                  type="radio"
                  id="fawaterak"
                  name="payment-gateway"
                  value="fawaterak"
                  checked={activeGateway === 'fawaterak'}
                  onChange={() => handleGatewayChange('fawaterak')}
                  className="w-4 h-4 text-blue-600 bg-slate-800 border-slate-700 focus:ring-blue-500"
                />
                <Label htmlFor="fawaterak" className="flex-1 cursor-pointer">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-white font-medium">Fawaterak</div>
                      <div className="text-sm text-slate-400">
                        {isArabic ? 'بوابة دفع مصرية' : 'Egyptian payment gateway'}
                      </div>
                    </div>
                    {gatewayData?.fawaterak?.isConfigured ? (
                      <Badge variant={gatewayData.fawaterak.isActive ? 'default' : 'secondary'}>
                        {gatewayData.fawaterak.isActive 
                          ? (isArabic ? 'نشط' : 'Active')
                          : (isArabic ? 'مُعد' : 'Configured')}
                      </Badge>
                    ) : (
                      <Badge variant="outline">{isArabic ? 'غير مُعد' : 'Not Configured'}</Badge>
                    )}
                  </div>
                </Label>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Paymob Configuration */}
        <Card className="bg-slate-900/50 border-slate-700">
          <CardHeader>
            <CardTitle className="text-white flex items-center gap-2">
              <CreditCard className="h-5 w-5" />
              {isArabic ? 'إعدادات Paymob' : 'Paymob Settings'}
            </CardTitle>
            <CardDescription className="text-slate-400">
              {isArabic
                ? 'أدخل بيانات اعتماد Paymob الخاصة بك'
                : 'Enter your Paymob credentials'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handlePaymobSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="paymob-environment" className="text-slate-300">
                  {isArabic ? 'البيئة' : 'Environment'}
                </Label>
                <select
                  id="paymob-environment"
                  value={paymobFormData.environment}
                  onChange={(e) => setPaymobFormData({ ...paymobFormData, environment: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-md text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="test">{isArabic ? 'اختبار' : 'Test'}</option>
                  <option value="live">{isArabic ? 'إنتاج' : 'Live'}</option>
                </select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="paymob-apiKey" className="text-slate-300">
                  {isArabic ? 'مفتاح API' : 'API Key'}
                </Label>
                <div className="flex gap-2">
                  <Input
                    id="paymob-apiKey"
                    type={showFullKeys ? 'text' : 'password'}
                    value={paymobFormData.apiKey}
                    onChange={(e) => setPaymobFormData({ ...paymobFormData, apiKey: e.target.value })}
                    placeholder={isArabic ? 'أدخل مفتاح API' : 'Enter API Key'}
                    className="bg-slate-800 border-slate-700 text-white placeholder:text-slate-500"
                  />
                  {paymobFormData.apiKey && (
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      onClick={() => copyToClipboard(paymobFormData.apiKey)}
                      className="border-slate-700 text-slate-400 hover:bg-slate-800"
                    >
                      <Copy className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="paymob-secretKey" className="text-slate-300">
                  {isArabic ? 'المفتاح السري' : 'Secret Key'}
                </Label>
                <div className="flex gap-2">
                  <Input
                    id="paymob-secretKey"
                    type={showFullKeys ? 'text' : 'password'}
                    value={paymobFormData.secretKey}
                    onChange={(e) => setPaymobFormData({ ...paymobFormData, secretKey: e.target.value })}
                    placeholder={isArabic ? 'أدخل المفتاح السري' : 'Enter Secret Key'}
                    className="bg-slate-800 border-slate-700 text-white placeholder:text-slate-500"
                  />
                  {paymobFormData.secretKey && (
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      onClick={() => copyToClipboard(paymobFormData.secretKey)}
                      className="border-slate-700 text-slate-400 hover:bg-slate-800"
                    >
                      <Copy className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="paymob-publicKey" className="text-slate-300">
                  {isArabic ? 'المفتاح العام' : 'Public Key'}
                </Label>
                <div className="flex gap-2">
                  <Input
                    id="paymob-publicKey"
                    type={showFullKeys ? 'text' : 'password'}
                    value={paymobFormData.publicKey}
                    onChange={(e) => setPaymobFormData({ ...paymobFormData, publicKey: e.target.value })}
                    placeholder={isArabic ? 'أدخل المفتاح العام' : 'Enter Public Key'}
                    className="bg-slate-800 border-slate-700 text-white placeholder:text-slate-500"
                  />
                  {paymobFormData.publicKey && (
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      onClick={() => copyToClipboard(paymobFormData.publicKey)}
                      className="border-slate-700 text-slate-400 hover:bg-slate-800"
                    >
                      <Copy className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="paymob-integrationId" className="text-slate-300">
                  {isArabic ? 'معرف التكامل' : 'Integration ID'}
                </Label>
                <Input
                  id="paymob-integrationId"
                  type="text"
                  value={paymobFormData.integrationId}
                  onChange={(e) => setPaymobFormData({ ...paymobFormData, integrationId: e.target.value })}
                  placeholder={isArabic ? 'أدخل معرف التكامل (من عمود ID في Paymob Dashboard)' : 'Enter Integration ID (from ID column in Paymob Dashboard)'}
                  className="bg-slate-800 border-slate-700 text-white placeholder:text-slate-500"
                />
              </div>

              <div className="flex items-center justify-between p-4 bg-slate-800/50 rounded-lg border border-slate-700">
                <div className="space-y-0.5">
                  <Label htmlFor="paymob-isActive" className="text-slate-300">
                    {isArabic ? 'تفعيل الدفع عبر Paymob' : 'Enable Paymob Payments'}
                  </Label>
                  <p className="text-sm text-slate-500">
                    {isArabic
                      ? 'قم بتفعيل هذا الخيار لتفعيل المدفوعات عبر Paymob'
                      : 'Enable this option to activate Paymob payments'}
                  </p>
                </div>
                <Switch
                  id="paymob-isActive"
                  checked={paymobFormData.isActive}
                  onCheckedChange={(checked) => setPaymobFormData({ ...paymobFormData, isActive: checked })}
                />
              </div>

              <Button
                type="submit"
                disabled={savePaymobMutation.isPending}
                className="w-full bg-blue-600 hover:bg-blue-700 text-white"
              >
                {savePaymobMutation.isPending ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    {isArabic ? 'جاري الحفظ...' : 'Saving...'}
                  </>
                ) : (
                  <>
                    <Save className="mr-2 h-4 w-4" />
                    {isArabic ? 'حفظ إعدادات Paymob' : 'Save Paymob Settings'}
                  </>
                )}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Fawaterak Configuration */}
        <Card className="bg-slate-900/50 border-slate-700">
          <CardHeader>
            <CardTitle className="text-white flex items-center gap-2">
              <Wallet className="h-5 w-5" />
              {isArabic ? 'إعدادات Fawaterak' : 'Fawaterak Settings'}
            </CardTitle>
            <CardDescription className="text-slate-400">
              {isArabic
                ? 'أدخل بيانات اعتماد Fawaterak الخاصة بك'
                : 'Enter your Fawaterak credentials'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleFawaterakSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="fawaterak-environment" className="text-slate-300">
                  {isArabic ? 'البيئة' : 'Environment'}
                </Label>
                <select
                  id="fawaterak-environment"
                  value={fawaterakFormData.environment}
                  onChange={(e) => setFawaterakFormData({ ...fawaterakFormData, environment: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-md text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="test">{isArabic ? 'اختبار' : 'Test'}</option>
                  <option value="live">{isArabic ? 'إنتاج' : 'Live'}</option>
                </select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="fawaterak-apiKey" className="text-slate-300">
                  {isArabic ? 'مفتاح API' : 'API Key'}
                </Label>
                <div className="flex gap-2">
                  <Input
                    id="fawaterak-apiKey"
                    type={showFullKeys ? 'text' : 'password'}
                    value={fawaterakFormData.apiKey}
                    onChange={(e) => setFawaterakFormData({ ...fawaterakFormData, apiKey: e.target.value })}
                    placeholder={isArabic ? 'أدخل مفتاح API' : 'Enter API Key'}
                    className="bg-slate-800 border-slate-700 text-white placeholder:text-slate-500"
                  />
                  {fawaterakFormData.apiKey && (
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      onClick={() => copyToClipboard(fawaterakFormData.apiKey)}
                      className="border-slate-700 text-slate-400 hover:bg-slate-800"
                    >
                      <Copy className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="fawaterak-vendorKey" className="text-slate-300">
                  {isArabic ? 'مفتاح البائع' : 'Vendor Key'}
                </Label>
                <div className="flex gap-2">
                  <Input
                    id="fawaterak-vendorKey"
                    type={showFullKeys ? 'text' : 'password'}
                    value={fawaterakFormData.vendorKey}
                    onChange={(e) => setFawaterakFormData({ ...fawaterakFormData, vendorKey: e.target.value })}
                    placeholder={isArabic ? 'أدخل مفتاح البائع' : 'Enter Vendor Key'}
                    className="bg-slate-800 border-slate-700 text-white placeholder:text-slate-500"
                  />
                  {fawaterakFormData.vendorKey && (
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      onClick={() => copyToClipboard(fawaterakFormData.vendorKey)}
                      className="border-slate-700 text-slate-400 hover:bg-slate-800"
                    >
                      <Copy className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between p-4 bg-slate-800/50 rounded-lg border border-slate-700">
                <div className="space-y-0.5">
                  <Label htmlFor="fawaterak-isActive" className="text-slate-300">
                    {isArabic ? 'تفعيل الدفع عبر Fawaterak' : 'Enable Fawaterak Payments'}
                  </Label>
                  <p className="text-sm text-slate-500">
                    {isArabic
                      ? 'قم بتفعيل هذا الخيار لتفعيل المدفوعات عبر Fawaterak'
                      : 'Enable this option to activate Fawaterak payments'}
                  </p>
                </div>
                <Switch
                  id="fawaterak-isActive"
                  checked={fawaterakFormData.isActive}
                  onCheckedChange={(checked) => setFawaterakFormData({ ...fawaterakFormData, isActive: checked })}
                />
              </div>

              <Button
                type="submit"
                disabled={saveFawaterakMutation.isPending}
                className="w-full bg-blue-600 hover:bg-blue-700 text-white"
              >
                {saveFawaterakMutation.isPending ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    {isArabic ? 'جاري الحفظ...' : 'Saving...'}
                  </>
                ) : (
                  <>
                    <Save className="mr-2 h-4 w-4" />
                    {isArabic ? 'حفظ إعدادات Fawaterak' : 'Save Fawaterak Settings'}
                  </>
                )}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Fawaterak Webhook URLs */}
        {fawaterakConfig && (
          <Card className="bg-slate-900/50 border-slate-700">
            <CardHeader>
              <CardTitle className="text-white flex items-center gap-2">
                <Info className="h-5 w-5" />
                {isArabic ? 'روابط Webhook لـ Fawaterak' : 'Fawaterak Webhook URLs'}
              </CardTitle>
              <CardDescription className="text-slate-400">
                {isArabic
                  ? 'استخدم هذه الروابط في إعدادات Fawaterak Dashboard'
                  : 'Use these URLs in your Fawaterak Dashboard settings'}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <Label className="text-xs text-slate-400 mb-2 block">
                  {isArabic ? 'Webhook URL (يجب أن ينتهي بـ _json):' : 'Webhook URL (must end with _json):'}
                </Label>
                <div className="flex gap-2">
                  <Input
                    value={`${process.env.NEXT_PUBLIC_API_URL?.replace('/api/v1', '') || 'https://workflow.anmka.com/chatbot-api'}/api/v1/orders/webhook/fawaterak_json/${user?.companyId}`}
                    readOnly
                    className="font-mono text-xs bg-slate-800 border-slate-700 text-slate-300"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    onClick={() => copyToClipboard(`${process.env.NEXT_PUBLIC_API_URL?.replace('/api/v1', '') || 'https://workflow.anmka.com/chatbot-api'}/api/v1/orders/webhook/fawaterak_json/${user?.companyId}`)}
                    className="border-slate-700 text-slate-400 hover:bg-slate-800"
                  >
                    <Copy className="h-4 w-4" />
                  </Button>
                </div>
                <div className="mt-2 space-y-1">
                  <p className="text-xs text-yellow-400 flex items-center gap-1">
                    <AlertCircle className="h-3 w-3" />
                    {isArabic
                      ? 'مهم: يجب أن ينتهي الرابط بـ _json لاستقبال البيانات بصيغة JSON'
                      : 'Important: URL must end with _json to receive data in JSON format'}
                  </p>
                  <p className="text-xs text-slate-400">
                    {isArabic
                      ? 'ملاحظة: هذا الرابط ثابت لكل الشركة. سيتم ربط الطلبات تلقائياً عبر invoice_id في webhook data.'
                      : 'Note: This URL is fixed per company. Orders will be automatically linked via invoice_id in webhook data.'}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Show/Hide Keys Toggle */}
        <div className="flex items-center gap-2 p-4 bg-slate-900/50 rounded-lg border border-slate-700">
          <input
            type="checkbox"
            id="showKeys"
            checked={showFullKeys}
            onChange={(e) => setShowFullKeys(e.target.checked)}
            className="rounded bg-slate-800 border-slate-700"
          />
          <Label htmlFor="showKeys" className="cursor-pointer text-slate-300">
            {isArabic ? 'إظهار المفاتيح' : 'Show Keys'}
          </Label>
        </div>
      </div>
    </div>
  );
}
