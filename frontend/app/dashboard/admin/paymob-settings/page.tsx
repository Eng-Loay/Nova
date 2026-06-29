'use client';

import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Header } from '@/components/dashboard/header';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { adminApi } from '@/lib/api';
import api from '@/lib/api';
import { useToast } from '@/components/ui/use-toast';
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
  Search,
  Building2,
  Eye,
  EyeOff,
} from 'lucide-react';

interface Company {
  id: string;
  name: string;
  slug: string;
}

interface PaymobConfig {
  id: string;
  companyId: string;
  apiKey: string | null;
  secretKey: string | null;
  publicKey: string | null;
  integrationId: string | null;
  environment: string;
  isActive: boolean;
  company?: Company;
}

export default function AdminPaymobSettingsPage() {
  const { toast } = useToast();
  const { language } = useLanguageStore();
  const queryClient = useQueryClient();
  const isArabic = language === 'ar';

  const [search, setSearch] = useState('');
  const [selectedCompanyId, setSelectedCompanyId] = useState<string | null>(null);
  const [showFullKeys, setShowFullKeys] = useState<Record<string, boolean>>({});
  const [formData, setFormData] = useState({
    apiKey: '',
    secretKey: '',
    publicKey: '',
    integrationId: '',
    environment: 'test',
    isActive: false,
  });

  // Fetch all companies
  const { data: companiesData, isLoading: companiesLoading } = useQuery({
    queryKey: ['admin-companies-list'],
    queryFn: async () => {
      const response = await adminApi.listCompanies({ page: 1, limit: 1000 });
      return response.data.data?.companies || [];
    },
  });

  // We'll fetch configs individually when needed
  const configsData: PaymobConfig[] = [];

  // Fetch selected company config
  const { data: selectedConfig, isLoading: configLoading } = useQuery({
    queryKey: ['paymob-config', selectedCompanyId],
    queryFn: async () => {
      if (!selectedCompanyId) return null;
      const response = await api.get(`/companies/${selectedCompanyId}/paymob`);
      return response.data.data;
    },
    enabled: !!selectedCompanyId,
  });

  // Update form when config loads
  useEffect(() => {
    if (selectedConfig) {
      setFormData({
        apiKey: selectedConfig.apiKey || '',
        secretKey: selectedConfig.secretKey || '',
        publicKey: selectedConfig.publicKey || '',
        integrationId: selectedConfig.integrationId || '',
        environment: selectedConfig.environment || 'test',
        isActive: selectedConfig.isActive || false,
      });
    } else if (selectedCompanyId) {
      // Reset form if no config exists
      setFormData({
        apiKey: '',
        secretKey: '',
        publicKey: '',
        integrationId: '',
        environment: 'test',
        isActive: false,
      });
    }
  }, [selectedConfig, selectedCompanyId]);

  // Save configuration mutation
  const saveMutation = useMutation({
    mutationFn: async (data: typeof formData) => {
      if (!selectedCompanyId) throw new Error('No company selected');
      const response = await api.put(`/companies/${selectedCompanyId}/paymob`, data);
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['paymob-config'] });
      queryClient.invalidateQueries({ queryKey: ['admin-paymob-configs'] });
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
    if (!selectedCompanyId) {
      toast({
        variant: 'destructive',
        title: isArabic ? 'خطأ' : 'Error',
        description: isArabic ? 'يرجى اختيار شركة أولاً' : 'Please select a company first',
      });
      return;
    }
    saveMutation.mutate(formData);
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    toast({
      title: isArabic ? 'تم النسخ' : 'Copied',
      description: isArabic ? 'تم نسخ النص إلى الحافظة' : 'Text copied to clipboard',
    });
  };

  const toggleShowKey = (companyId: string) => {
    setShowFullKeys(prev => ({ ...prev, [companyId]: !prev[companyId] }));
  };

  const filteredCompanies = companiesData?.filter((company: Company) =>
    company.name.toLowerCase().includes(search.toLowerCase()) ||
    company.slug.toLowerCase().includes(search.toLowerCase())
  ) || [];

  const getConfigForCompany = (companyId: string) => {
    return configsData?.find((config: PaymobConfig) => config.companyId === companyId);
  };

  const isLoading = companiesLoading;

  return (
    <div className="min-h-screen bg-slate-950">
      <Header 
        title={isArabic ? 'إعدادات Paymob' : 'Paymob Settings'}
        description={isArabic
          ? 'إدارة إعدادات Paymob لجميع الشركات'
          : 'Manage Paymob settings for all companies'}
      />
      
      <div className="container mx-auto px-4 py-8 max-w-7xl">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Companies List */}
          <div className="lg:col-span-1">
            <Card className="bg-slate-900/50 border-slate-700">
              <CardHeader>
                <CardTitle className="text-white flex items-center gap-2">
                  <Building2 className="h-5 w-5" />
                  {isArabic ? 'الشركات' : 'Companies'}
                </CardTitle>
                <CardDescription className="text-slate-400">
                  {isArabic ? 'اختر شركة لإدارة إعداداتها' : 'Select a company to manage its settings'}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* Search */}
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <Input
                    placeholder={isArabic ? 'ابحث عن شركة...' : 'Search companies...'}
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="pl-10 bg-slate-800 border-slate-700 text-white placeholder:text-slate-500"
                  />
                </div>

                {/* Companies List */}
                <div className="space-y-2 max-h-[600px] overflow-y-auto">
                  {isLoading ? (
                    <div className="flex items-center justify-center py-8">
                      <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
                    </div>
                  ) : filteredCompanies.length === 0 ? (
                    <p className="text-slate-400 text-center py-4">
                      {isArabic ? 'لا توجد شركات' : 'No companies found'}
                    </p>
                  ) : (
                    filteredCompanies.map((company: Company) => {
                      const config = getConfigForCompany(company.id);
                      const isSelected = selectedCompanyId === company.id;
                      
                      return (
                        <button
                          key={company.id}
                          onClick={() => setSelectedCompanyId(company.id)}
                          className={`w-full text-right p-3 rounded-lg border transition-all ${
                            isSelected
                              ? 'bg-blue-600/20 border-blue-500 text-white'
                              : 'bg-slate-800/50 border-slate-700 text-slate-300 hover:bg-slate-800 hover:border-slate-600'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <div className="flex-1">
                              <p className="font-medium">{company.name}</p>
                              <p className="text-xs text-slate-400 mt-1">{company.slug}</p>
                            </div>
                            <div className="flex items-center gap-2">
                              {config?.isActive ? (
                                <Badge className="bg-green-500/20 text-green-400 border-green-500/50">
                                  <CheckCircle2 className="h-3 w-3 mr-1" />
                                  {isArabic ? 'نشط' : 'Active'}
                                </Badge>
                              ) : (
                                <Badge className="bg-slate-700 text-slate-400 border-slate-600">
                                  {isArabic ? 'غير نشط' : 'Inactive'}
                                </Badge>
                              )}
                            </div>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Configuration Form */}
          <div className="lg:col-span-2">
            {!selectedCompanyId ? (
              <Card className="bg-slate-900/50 border-slate-700">
                <CardContent className="flex items-center justify-center py-16">
                  <div className="text-center">
                    <CreditCard className="h-12 w-12 text-slate-600 mx-auto mb-4" />
                    <p className="text-slate-400">
                      {isArabic ? 'اختر شركة من القائمة لإدارة إعدادات Paymob' : 'Select a company from the list to manage Paymob settings'}
                    </p>
                  </div>
                </CardContent>
              </Card>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-6">
                {/* Selected Company Info */}
                <Card className="bg-slate-900/50 border-slate-700">
                  <CardHeader>
                    <CardTitle className="text-white flex items-center gap-2">
                      <Building2 className="h-5 w-5" />
                      {companiesData?.find((c: Company) => c.id === selectedCompanyId)?.name || ''}
                    </CardTitle>
                    <CardDescription className="text-slate-400">
                      {isArabic ? 'إعدادات Paymob لهذه الشركة' : 'Paymob settings for this company'}
                    </CardDescription>
                  </CardHeader>
                </Card>

                {/* Configuration Card */}
                <Card className="bg-slate-900/50 border-slate-700">
                  <CardHeader>
                    <CardTitle className="text-white flex items-center gap-2">
                      <CreditCard className="h-5 w-5" />
                      {isArabic ? 'إعدادات Paymob' : 'Paymob Settings'}
                    </CardTitle>
                    <CardDescription className="text-slate-400">
                      {isArabic
                        ? 'أدخل بيانات اعتماد Paymob الخاصة بهذه الشركة'
                        : 'Enter Paymob credentials for this company'}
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
                          type={showFullKeys[selectedCompanyId] ? 'text' : 'password'}
                          value={formData.apiKey}
                          onChange={(e) => setFormData({ ...formData, apiKey: e.target.value })}
                          placeholder={isArabic ? 'أدخل مفتاح API' : 'Enter API Key'}
                          className="bg-slate-800 border-slate-700 text-white placeholder:text-slate-500"
                        />
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          onClick={() => toggleShowKey(selectedCompanyId)}
                          className="border-slate-700 text-slate-400 hover:bg-slate-800"
                        >
                          {showFullKeys[selectedCompanyId] ? (
                            <EyeOff className="h-4 w-4" />
                          ) : (
                            <Eye className="h-4 w-4" />
                          )}
                        </Button>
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
                          type={showFullKeys[selectedCompanyId] ? 'text' : 'password'}
                          value={formData.secretKey}
                          onChange={(e) => setFormData({ ...formData, secretKey: e.target.value })}
                          placeholder={isArabic ? 'أدخل المفتاح السري' : 'Enter Secret Key'}
                          className="bg-slate-800 border-slate-700 text-white placeholder:text-slate-500"
                        />
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          onClick={() => toggleShowKey(selectedCompanyId)}
                          className="border-slate-700 text-slate-400 hover:bg-slate-800"
                        >
                          {showFullKeys[selectedCompanyId] ? (
                            <EyeOff className="h-4 w-4" />
                          ) : (
                            <Eye className="h-4 w-4" />
                          )}
                        </Button>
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
                          type={showFullKeys[selectedCompanyId] ? 'text' : 'password'}
                          value={formData.publicKey}
                          onChange={(e) => setFormData({ ...formData, publicKey: e.target.value })}
                          placeholder={isArabic ? 'أدخل المفتاح العام' : 'Enter Public Key'}
                          className="bg-slate-800 border-slate-700 text-white placeholder:text-slate-500"
                        />
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          onClick={() => toggleShowKey(selectedCompanyId)}
                          className="border-slate-700 text-slate-400 hover:bg-slate-800"
                        >
                          {showFullKeys[selectedCompanyId] ? (
                            <EyeOff className="h-4 w-4" />
                          ) : (
                            <Eye className="h-4 w-4" />
                          )}
                        </Button>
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
                          <li>{isArabic ? 'قم بتسجيل الدخول إلى حساب Paymob الخاص بالشركة' : 'Log in to the company\'s Paymob account'}</li>
                          <li>{isArabic ? 'انتقل إلى الإعدادات ثم معلومات الحساب' : 'Navigate to Settings then Account Info'}</li>
                          <li>{isArabic ? 'انقر على "عرض مفتاح API، المفتاح السري، أو المفتاح العام"' : 'Click on "View API Key, Secret key, or public key"'}</li>
                        </ol>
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
                    </div>
                  </CardContent>
                </Card>

                {/* Status Card */}
                {selectedConfig && (
                  <Card className="bg-slate-900/50 border-slate-700">
                    <CardHeader>
                      <CardTitle className="text-white flex items-center gap-2">
                        {selectedConfig.isActive ? (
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
                            selectedConfig.isActive
                              ? 'bg-green-500/20 text-green-400 border-green-500/50'
                              : 'bg-yellow-500/20 text-yellow-400 border-yellow-500/50'
                          }
                        >
                          {selectedConfig.isActive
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
                    disabled={saveMutation.isPending || configLoading}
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
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
