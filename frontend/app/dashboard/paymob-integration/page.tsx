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
} from 'lucide-react';

export default function PaymobIntegrationPage() {
  const { toast } = useToast();
  const { user } = useAuthStore();
  const { language } = useLanguageStore();
  const queryClient = useQueryClient();
  const isArabic = language === 'ar';

  // Form state
  const [formData, setFormData] = useState({
    apiKey: '',
    secretKey: '',
    publicKey: '',
    integrationId: '',
    iframeId: '',
    environment: 'test',
    isActive: false,
  });

  const [showFullKeys, setShowFullKeys] = useState(false);

  // Fetch current configuration
  const { data: config, isLoading } = useQuery({
    queryKey: ['paymob-config', user?.companyId],
    queryFn: async () => {
      if (!user?.companyId) return null;
      const response = await companyApi.getPaymob(user.companyId);
      return response.data.data;
    },
    enabled: !!user?.companyId,
  });

  // Update form when config loads
  useEffect(() => {
    if (config) {
      setFormData({
        apiKey: config.apiKey || '',
        secretKey: config.secretKey || '',
        publicKey: config.publicKey || '',
        integrationId: config.integrationId || '',
        iframeId: config.iframeId || '',
        environment: config.environment || 'test',
        isActive: config.isActive || false,
      });
    }
  }, [config]);

  // Save configuration mutation
  const saveMutation = useMutation({
    mutationFn: (data: typeof formData) => companyApi.updatePaymob(user?.companyId!, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['paymob-config'] });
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

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    saveMutation.mutate(formData);
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    toast({
      title: isArabic ? 'تم النسخ' : 'Copied',
      description: isArabic ? 'تم نسخ النص إلى الحافظة' : 'Text copied to clipboard',
    });
  };

  const backendUrl = process.env.NEXT_PUBLIC_API_URL?.replace('/api/v1', '') || 'https://workflow.anmka.com/chatbot-api';
  const webhookUrl = `${backendUrl}/api/v1/paymob/webhook/transaction-processed/${user?.companyId}`;
  const redirectUrl = `${backendUrl}/api/v1/paymob/webhook/transaction-response/${user?.companyId}`;

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950">
      <Header 
        title={isArabic ? 'تكامل Paymob' : 'Paymob Integration'}
        description={isArabic
          ? 'قم بربط حساب Paymob الخاص بك لقبول المدفوعات عبر الإنترنت'
          : 'Connect your Paymob account to accept online payments'}
      />
      <div className="container mx-auto px-4 py-8 max-w-4xl">

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Configuration Card */}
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
            <CardContent className="space-y-4">
              {/* Environment */}
              <div className="space-y-2">
                <Label htmlFor="environment" className="text-slate-300">
                  {isArabic ? 'البيئة' : 'Environment'}
                </Label>
                <select
                  id="environment"
                  value={formData.environment}
                  onChange={(e) => setFormData({ ...formData, environment: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-md text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="test">{isArabic ? 'اختبار' : 'Test'}</option>
                  <option value="live">{isArabic ? 'إنتاج' : 'Live'}</option>
                </select>
              </div>

              {/* API Key */}
              <div className="space-y-2">
                <Label htmlFor="apiKey" className="text-slate-300">
                  {isArabic ? 'مفتاح API' : 'API Key'}
                </Label>
                <div className="flex gap-2">
                  <Input
                    id="apiKey"
                    type={showFullKeys ? 'text' : 'password'}
                    value={formData.apiKey}
                    onChange={(e) => setFormData({ ...formData, apiKey: e.target.value })}
                    placeholder={isArabic ? 'أدخل مفتاح API' : 'Enter API Key'}
                    className="bg-slate-800 border-slate-700 text-white placeholder:text-slate-500"
                  />
                  {formData.apiKey && (
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      onClick={() => copyToClipboard(formData.apiKey)}
                      className="border-slate-700 text-slate-400 hover:bg-slate-800"
                    >
                      <Copy className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              </div>

              {/* Secret Key */}
              <div className="space-y-2">
                <Label htmlFor="secretKey" className="text-slate-300">
                  {isArabic ? 'المفتاح السري' : 'Secret Key'}
                </Label>
                <div className="flex gap-2">
                  <Input
                    id="secretKey"
                    type={showFullKeys ? 'text' : 'password'}
                    value={formData.secretKey}
                    onChange={(e) => setFormData({ ...formData, secretKey: e.target.value })}
                    placeholder={isArabic ? 'أدخل المفتاح السري' : 'Enter Secret Key'}
                    className="bg-slate-800 border-slate-700 text-white placeholder:text-slate-500"
                  />
                  {formData.secretKey && (
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      onClick={() => copyToClipboard(formData.secretKey)}
                      className="border-slate-700 text-slate-400 hover:bg-slate-800"
                    >
                      <Copy className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              </div>

              {/* Public Key */}
              <div className="space-y-2">
                <Label htmlFor="publicKey" className="text-slate-300">
                  {isArabic ? 'المفتاح العام' : 'Public Key'}
                </Label>
                <div className="flex gap-2">
                  <Input
                    id="publicKey"
                    type={showFullKeys ? 'text' : 'password'}
                    value={formData.publicKey}
                    onChange={(e) => setFormData({ ...formData, publicKey: e.target.value })}
                    placeholder={isArabic ? 'أدخل المفتاح العام' : 'Enter Public Key'}
                    className="bg-slate-800 border-slate-700 text-white placeholder:text-slate-500"
                  />
                  {formData.publicKey && (
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      onClick={() => copyToClipboard(formData.publicKey)}
                      className="border-slate-700 text-slate-400 hover:bg-slate-800"
                    >
                      <Copy className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              </div>

              {/* Integration ID */}
              <div className="space-y-2">
                <Label htmlFor="integrationId" className="text-slate-300">
                  {isArabic ? 'معرف التكامل (مطلوب للدفع بالبطاقة)' : 'Integration ID (Required for card payments)'}
                </Label>
                <Input
                  id="integrationId"
                  type="text"
                  value={formData.integrationId}
                  onChange={(e) => setFormData({ ...formData, integrationId: e.target.value })}
                  placeholder={isArabic ? 'أدخل معرف التكامل' : 'Enter Integration ID'}
                  className="bg-slate-800 border-slate-700 text-white placeholder:text-slate-500"
                />
              </div>

              {/* Iframe ID (للدفع المضمن - Paymob Developers → Iframes) */}
              <div className="space-y-2">
                <Label htmlFor="iframeId" className="text-slate-300">
                  {isArabic ? 'معرف Iframe (للدفع داخل الصفحة)' : 'Iframe ID (for embedded payment)'}
                </Label>
                <Input
                  id="iframeId"
                  type="text"
                  value={formData.iframeId}
                  onChange={(e) => setFormData({ ...formData, iframeId: e.target.value.trim() })}
                  placeholder="830559"
                  className="bg-slate-800 border-slate-700 text-white placeholder:text-slate-500"
                />
                <p className="text-xs text-slate-500">
                  {isArabic ? 'مطلوب للدفع. مثال: 830559 (من رابط iframe في Paymob)' : 'Required for payment. Example: 830559 (from Paymob iframe link)'}
                </p>
              </div>

              {/* Active Toggle */}
              <div className="flex items-center justify-between p-4 bg-slate-800/50 rounded-lg border border-slate-700">
                <div className="space-y-0.5">
                  <Label htmlFor="isActive" className="text-slate-300">
                    {isArabic ? 'تفعيل الدفع عبر Paymob' : 'Enable Paymob Payments'}
                  </Label>
                  <p className="text-sm text-slate-500">
                    {isArabic
                      ? 'قم بتفعيل هذا الخيار لتفعيل المدفوعات عبر Paymob'
                      : 'Enable this option to activate Paymob payments'}
                  </p>
                </div>
                <Switch
                  id="isActive"
                  checked={formData.isActive}
                  onCheckedChange={(checked) => setFormData({ ...formData, isActive: checked })}
                />
              </div>

              {/* Show/Hide Keys Toggle */}
              <div className="flex items-center gap-2">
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
            </CardContent>
          </Card>

          {/* Instructions Card */}
          <Card className="bg-slate-900/50 border-slate-700">
            <CardHeader>
              <CardTitle className="text-white flex items-center gap-2">
                <Info className="h-5 w-5" />
                {isArabic ? 'تعليمات الإعداد' : 'Setup Instructions'}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-3 text-slate-300">
                <div>
                  <h3 className="font-semibold mb-2 text-white">
                    {isArabic ? '1. الحصول على المفاتيح من Paymob' : '1. Get Keys from Paymob'}
                  </h3>
                  <ol className="list-decimal list-inside space-y-1 text-sm text-slate-400">
                    <li>
                      {isArabic
                        ? 'قم بتسجيل الدخول إلى حساب Paymob الخاص بك'
                        : 'Log in to your Paymob account'}
                    </li>
                    <li>
                      {isArabic
                        ? 'انتقل إلى الإعدادات (Settings) ثم معلومات الحساب (Account Info)'
                        : 'Navigate to Settings then Account Info'}
                    </li>
                    <li>
                      {isArabic
                        ? 'انقر على "عرض مفتاح API، المفتاح السري، أو المفتاح العام"'
                        : 'Click on "View API Key, Secret key, or public key"'}
                    </li>
                    <li>
                      {isArabic
                        ? 'تأكد من اختيار الوضع الصحيح (Test أو Live)'
                        : 'Make sure to select the correct mode (Test or Live)'}
                    </li>
                    <li>
                      {isArabic
                        ? 'احصل على Integration ID من Developers → Payment Integrations (مثال: 4062108 للبطاقات)'
                        : 'Get Integration ID from Developers → Payment Integrations (e.g. 4062108 for Online Card)'}
                    </li>
                  </ol>
                </div>

                <div>
                  <h3 className="font-semibold mb-2 text-white">
                    {isArabic ? '2. إعداد Webhook URLs' : '2. Setup Webhook URLs'}
                  </h3>
                  <p className="text-sm text-slate-400 mb-2">
                    {isArabic
                      ? 'استخدم الروابط التالية في إعدادات Paymob:'
                      : 'Use the following URLs in your Paymob settings:'}
                  </p>
                  
                  <div className="space-y-2">
                    <div>
                      <Label className="text-xs text-slate-400">
                        {isArabic ? 'Transaction Processed Callback URL:' : 'Transaction Processed Callback URL:'}
                      </Label>
                      <div className="flex gap-2 mt-1">
                        <Input
                          value={webhookUrl}
                          readOnly
                          className="font-mono text-xs bg-slate-800 border-slate-700 text-slate-300"
                        />
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          onClick={() => copyToClipboard(webhookUrl)}
                          className="border-slate-700 text-slate-400 hover:bg-slate-800"
                        >
                          <Copy className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>

                    <div>
                      <Label className="text-xs text-slate-400">
                        {isArabic ? 'Redirection URL:' : 'Redirection URL:'}
                      </Label>
                      <div className="flex gap-2 mt-1">
                        <Input
                          value={redirectUrl}
                          readOnly
                          className="font-mono text-xs bg-slate-800 border-slate-700 text-slate-300"
                        />
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          onClick={() => copyToClipboard(redirectUrl)}
                          className="border-slate-700 text-slate-400 hover:bg-slate-800"
                        >
                          <Copy className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 p-3 bg-yellow-500/10 border border-yellow-500/30 rounded-lg">
                    <div className="flex gap-2">
                      <AlertCircle className="h-4 w-4 text-yellow-400 flex-shrink-0 mt-0.5" />
                      <div>
                        <p className="font-semibold text-yellow-400 text-sm mb-1">
                          {isArabic ? 'مهم' : 'Important'}
                        </p>
                        <p className="text-sm text-yellow-300/80">
                          {isArabic
                            ? 'يجب إضافة هذه الروابط في إعدادات Integration ID في لوحة تحكم Paymob'
                            : 'You must add these URLs in the Integration ID settings in your Paymob dashboard'}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                <div>
                  <h3 className="font-semibold mb-2 text-white">
                    {isArabic ? '3. حفظ الإعدادات' : '3. Save Settings'}
                  </h3>
                  <p className="text-sm text-slate-400">
                    {isArabic
                      ? 'بعد إدخال جميع البيانات، انقر على "حفظ الإعدادات" لتفعيل التكامل'
                      : 'After entering all data, click "Save Settings" to activate the integration'}
                  </p>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-700">
                <a
                  href="https://accept.paymob.com/docs/getting-started"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-blue-400 hover:text-blue-300 flex items-center gap-2 text-sm"
                >
                  {isArabic ? 'اقرأ المزيد في وثائق Paymob' : 'Read more in Paymob documentation'}
                  <ExternalLink className="h-4 w-4" />
                </a>
              </div>
            </CardContent>
          </Card>

          {/* Status Card */}
          {config && (
            <Card className="bg-slate-900/50 border-slate-700">
              <CardHeader>
                <CardTitle className="text-white flex items-center gap-2">
                  {config.isActive ? (
                    <CheckCircle2 className="h-5 w-5 text-green-500" />
                  ) : (
                    <AlertCircle className="h-5 w-5 text-yellow-500" />
                  )}
                  {isArabic ? 'حالة التكامل' : 'Integration Status'}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-slate-400">
                    {isArabic ? 'الحالة:' : 'Status:'}
                  </span>
                  <Badge
                    className={
                      config.isActive
                        ? 'bg-green-500/20 text-green-400 border-green-500/50'
                        : 'bg-yellow-500/20 text-yellow-400 border-yellow-500/50'
                    }
                  >
                    {config.isActive
                      ? (isArabic ? 'نشط' : 'Active')
                      : (isArabic ? 'غير نشط' : 'Inactive')}
                  </Badge>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Submit Button */}
          <div className="flex justify-end">
            <Button
              type="submit"
              disabled={saveMutation.isPending}
              className="min-w-[120px] bg-blue-600 hover:bg-blue-700"
            >
              {saveMutation.isPending ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  {isArabic ? 'جاري الحفظ...' : 'Saving...'}
                </>
              ) : (
                <>
                  <Save className="mr-2 h-4 w-4" />
                  {isArabic ? 'حفظ الإعدادات' : 'Save Settings'}
                </>
              )}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

