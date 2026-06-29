'use client';

import { useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Header } from '@/components/dashboard/header';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Separator } from '@/components/ui/separator';
import { companyApi, authApi } from '@/lib/api';
import { useToast } from '@/components/ui/use-toast';
import { useAuthStore } from '@/stores/auth.store';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';
import {
  Loader2,
  Save,
  Building2,
  Mail,
  Phone,
  Globe,
  MapPin,
  Upload,
  Clock,
  Lock,
  User,
  Eye,
  EyeOff,
} from 'lucide-react';
import { Switch } from '@/components/ui/switch';
import api from '@/lib/api';

export default function SettingsPage() {
  const { toast } = useToast();
  const { user, setUser } = useAuthStore();
  const queryClient = useQueryClient();

  const [formData, setFormData] = useState({
    name: '',
    industry: '',
    description: '',
    email: '',
    phone: '',
    website: '',
    address: '',
    city: '',
    country: '',
    timezone: 'Asia/Riyadh',
  });

  // Account settings state
  const [profileForm, setProfileForm] = useState({
    name: '',
    phone: '',
  });
  const [emailForm, setEmailForm] = useState({
    newEmail: '',
    password: '',
  });
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [showEmailPassword, setShowEmailPassword] = useState(false);
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Update profile form when user data loads
  useEffect(() => {
    if (user) {
      setProfileForm({
        name: user.name || '',
        phone: user.phone || '',
      });
    }
  }, [user]);

  // Fetch company data
  const { data: company, isLoading } = useQuery({
    queryKey: ['company', 'current'],
    queryFn: async () => {
      const response = await companyApi.getCurrent();
      return response.data.data;
    },
  });

  // Update form when company data loads
  useEffect(() => {
    if (company) {
      setFormData({
        name: company.name || '',
        industry: company.industry || '',
        description: company.description || '',
        email: company.email || '',
        phone: company.phone || '',
        website: company.website || '',
        address: company.address || '',
        city: company.city || '',
        country: company.country || '',
        timezone: company.timezone || 'Asia/Riyadh',
      });
    }
  }, [company]);

  // Save settings mutation
  const saveMutation = useMutation({
    mutationFn: (data: any) => companyApi.update(user?.companyId!, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['company'] });
      toast({ title: 'تم حفظ الإعدادات بنجاح' });
    },
    onError: (error: any) => {
      toast({
        variant: 'destructive',
        title: 'فشل حفظ الإعدادات',
        description: error.response?.data?.error?.message,
      });
    },
  });

  // Logo upload mutation
  const uploadLogoMutation = useMutation({
    mutationFn: (file: File) => companyApi.uploadLogo(user?.companyId!, file),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['company'] });
      toast({ title: 'تم رفع الشعار بنجاح' });
    },
    onError: (error: any) => {
      toast({
        variant: 'destructive',
        title: 'فشل رفع الشعار',
        description: error.response?.data?.error?.message,
      });
    },
  });

  const handleSave = () => {
    saveMutation.mutate(formData);
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      uploadLogoMutation.mutate(file);
    }
  };

  // Change email mutation
  const changeEmailMutation = useMutation({
    mutationFn: (data: { newEmail: string; password: string }) =>
      authApi.changeEmail(data),
    onSuccess: (response) => {
      queryClient.invalidateQueries({ queryKey: ['auth'] });
      if (response.data.data) {
        setUser(response.data.data);
      }
      setEmailForm({ newEmail: '', password: '' });
      toast({ title: 'تم تغيير البريد الإلكتروني بنجاح' });
    },
    onError: (error: any) => {
      toast({
        variant: 'destructive',
        title: 'فشل تغيير البريد الإلكتروني',
        description: error.response?.data?.error?.message || 'حدث خطأ ما',
      });
    },
  });

  // Change password mutation
  const changePasswordMutation = useMutation({
    mutationFn: (data: { currentPassword: string; newPassword: string }) =>
      authApi.changePassword(data),
    onSuccess: () => {
      setPasswordForm({
        currentPassword: '',
        newPassword: '',
        confirmPassword: '',
      });
      toast({ title: 'تم تغيير كلمة المرور بنجاح' });
    },
    onError: (error: any) => {
      toast({
        variant: 'destructive',
        title: 'فشل تغيير كلمة المرور',
        description: error.response?.data?.error?.message || 'حدث خطأ ما',
      });
    },
  });

  const handleChangeEmail = () => {
    if (!emailForm.newEmail || !emailForm.password) {
      toast({
        variant: 'destructive',
        title: 'خطأ',
        description: 'يرجى إدخال البريد الإلكتروني الجديد وكلمة المرور',
      });
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailForm.newEmail)) {
      toast({
        variant: 'destructive',
        title: 'خطأ',
        description: 'يرجى إدخال بريد إلكتروني صحيح',
      });
      return;
    }

    changeEmailMutation.mutate({
      newEmail: emailForm.newEmail,
      password: emailForm.password,
    });
  };

  const handleChangePassword = () => {
    if (
      !passwordForm.currentPassword ||
      !passwordForm.newPassword ||
      !passwordForm.confirmPassword
    ) {
      toast({
        variant: 'destructive',
        title: 'خطأ',
        description: 'يرجى ملء جميع الحقول',
      });
      return;
    }

    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      toast({
        variant: 'destructive',
        title: 'خطأ',
        description: 'كلمات المرور غير متطابقة',
      });
      return;
    }

    if (passwordForm.newPassword.length < 8) {
      toast({
        variant: 'destructive',
        title: 'خطأ',
        description: 'كلمة المرور يجب أن تكون 8 أحرف على الأقل',
      });
      return;
    }

    if (
      !/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/.test(passwordForm.newPassword)
    ) {
      toast({
        variant: 'destructive',
        title: 'خطأ',
        description:
          'كلمة المرور يجب أن تحتوي على حرف صغير وحرف كبير ورقم على الأقل',
      });
      return;
    }

    changePasswordMutation.mutate({
      currentPassword: passwordForm.currentPassword,
      newPassword: passwordForm.newPassword,
    });
  };

  // Update profile mutation
  const updateProfileMutation = useMutation({
    mutationFn: (data: { name?: string; phone?: string }) =>
      authApi.updateProfile(data),
    onSuccess: (response) => {
      queryClient.invalidateQueries({ queryKey: ['auth'] });
      if (response.data.data) {
        setUser(response.data.data);
      }
      toast({ title: 'تم تحديث الملف الشخصي بنجاح' });
    },
    onError: (error: any) => {
      toast({
        variant: 'destructive',
        title: 'فشل تحديث الملف الشخصي',
        description: error.response?.data?.error?.message || 'حدث خطأ ما',
      });
    },
  });

  // Upload avatar mutation
  const uploadAvatarMutation = useMutation({
    mutationFn: (file: File) => authApi.uploadAvatar(file),
    onSuccess: (response) => {
      queryClient.invalidateQueries({ queryKey: ['auth'] });
      if (response.data.data?.avatar) {
        setUser({ ...user!, avatar: response.data.data.avatar });
      }
      toast({ title: 'تم رفع الصورة بنجاح' });
    },
    onError: (error: any) => {
      toast({
        variant: 'destructive',
        title: 'فشل رفع الصورة',
        description: error.response?.data?.error?.message || 'حدث خطأ ما',
      });
    },
  });

  const handleUpdateProfile = () => {
    if (!profileForm.name || profileForm.name.trim().length < 2) {
      toast({
        variant: 'destructive',
        title: 'خطأ',
        description: 'الاسم يجب أن يكون على الأقل حرفين',
      });
      return;
    }

    updateProfileMutation.mutate({
      name: profileForm.name.trim(),
      phone: profileForm.phone.trim() || undefined,
    });
  };

  const handleAvatarUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      uploadAvatarMutation.mutate(file);
    }
  };

  const timezones = [
    { value: 'Asia/Riyadh', label: 'الرياض (توقيت السعودية)' },
    { value: 'Asia/Dubai', label: 'دبي (توقيت الإمارات)' },
    { value: 'Africa/Cairo', label: 'القاهرة (توقيت مصر)' },
    { value: 'Asia/Kuwait', label: 'الكويت' },
    { value: 'Asia/Bahrain', label: 'البحرين' },
    { value: 'Asia/Qatar', label: 'قطر' },
    { value: 'Asia/Amman', label: 'عمّان (توقيت الأردن)' },
    { value: 'Asia/Beirut', label: 'بيروت (توقيت لبنان)' },
    { value: 'UTC', label: 'التوقيت العالمي (UTC)' },
    { value: 'Europe/London', label: 'لندن' },
    { value: 'America/New_York', label: 'نيويورك' },
  ];

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 text-blue-400 animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen" dir="rtl">
      <Header
        title="إعدادات الشركة"
        description="إدارة ملف الشركة والتفضيلات"
      />

      <div className="p-3 sm:p-4 md:p-6 max-w-4xl mx-auto space-y-4 sm:space-y-6">
        {/* Company Logo */}
        <Card className="bg-slate-900/50 border-slate-800">
          <CardHeader>
            <CardTitle className="text-white">شعار الشركة</CardTitle>
            <CardDescription>
              ارفع شعار شركتك (الحد الأقصى 5 ميجابايت، JPG/PNG/GIF)
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-6">
              <div className="w-24 h-24 rounded-lg bg-slate-800 border border-slate-700 flex items-center justify-center overflow-hidden">
                {company?.logo ? (
                  <img
                    src={company.logo}
                    alt="شعار الشركة"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <Building2 className="h-10 w-10 text-gray-600" />
                )}
              </div>
              <div>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleLogoUpload}
                  className="hidden"
                  id="logo-upload"
                />
                <label htmlFor="logo-upload">
                  <div 
                    className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-md border border-slate-700 bg-transparent text-sm font-medium text-white hover:bg-slate-800 cursor-pointer transition-colors"
                  >
                    {uploadLogoMutation.isPending ? (
                      <Loader2 className="h-4 w-4 ml-2 animate-spin" />
                    ) : (
                      <Upload className="h-4 w-4 ml-2" />
                    )}
                    رفع الشعار
                  </div>
                </label>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Business Information */}
        <Card className="bg-slate-900/50 border-slate-800">
          <CardHeader>
            <CardTitle className="text-white flex items-center gap-2">
              <Building2 className="h-5 w-5 text-blue-400" />
              معلومات الشركة
            </CardTitle>
            <CardDescription>
              معلومات شركتك تظهر في المتجر الإلكتروني والاتصالات
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-gray-300">اسم الشركة</Label>
                <Input
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="bg-slate-800 border-slate-700 text-white"
                />
              </div>
              <div className="space-y-2">
                <Label className="text-gray-300">القطاع</Label>
                <Input
                  value={formData.industry}
                  onChange={(e) => setFormData({ ...formData, industry: e.target.value })}
                  placeholder="مثال: التقنية، التجزئة"
                  className="bg-slate-800 border-slate-700 text-white"
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label className="text-gray-300">الوصف</Label>
              <Textarea
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                placeholder="وصف مختصر عن شركتك..."
                className="bg-slate-800 border-slate-700 text-white"
              />
            </div>
          </CardContent>
        </Card>

        {/* Contact Information */}
        <Card className="bg-slate-900/50 border-slate-800">
          <CardHeader>
            <CardTitle className="text-white flex items-center gap-2">
              <Mail className="h-5 w-5 text-green-400" />
              معلومات التواصل
            </CardTitle>
            <CardDescription>
              كيف يمكن للعملاء التواصل معك
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-gray-300 flex items-center gap-2">
                  <Mail className="h-4 w-4" />
                  البريد الإلكتروني
                </Label>
                <Input
                  type="email"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  className="bg-slate-800 border-slate-700 text-white"
                />
              </div>
              <div className="space-y-2">
                <Label className="text-gray-300 flex items-center gap-2">
                  <Phone className="h-4 w-4" />
                  الهاتف
                </Label>
                <Input
                  value={formData.phone}
                  onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  className="bg-slate-800 border-slate-700 text-white"
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label className="text-gray-300 flex items-center gap-2">
                <Globe className="h-4 w-4" />
                الموقع الإلكتروني
              </Label>
              <Input
                type="url"
                value={formData.website}
                onChange={(e) => setFormData({ ...formData, website: e.target.value })}
                placeholder="https://..."
                className="bg-slate-800 border-slate-700 text-white"
              />
            </div>
          </CardContent>
        </Card>

        {/* Location */}
        <Card className="bg-slate-900/50 border-slate-800">
          <CardHeader>
            <CardTitle className="text-white flex items-center gap-2">
              <MapPin className="h-5 w-5 text-red-400" />
              الموقع
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label className="text-gray-300">العنوان</Label>
              <Textarea
                value={formData.address}
                onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                className="bg-slate-800 border-slate-700 text-white"
              />
            </div>
            <div className="grid md:grid-cols-3 gap-4">
              <div className="space-y-2">
                <Label className="text-gray-300">المدينة</Label>
                <Input
                  value={formData.city}
                  onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                  className="bg-slate-800 border-slate-700 text-white"
                />
              </div>
              <div className="space-y-2">
                <Label className="text-gray-300">الدولة</Label>
                <Input
                  value={formData.country}
                  onChange={(e) => setFormData({ ...formData, country: e.target.value })}
                  className="bg-slate-800 border-slate-700 text-white"
                />
              </div>
              <div className="space-y-2">
                <Label className="text-gray-300 flex items-center gap-2">
                  <Clock className="h-4 w-4" />
                  المنطقة الزمنية
                </Label>
                <select
                  value={formData.timezone}
                  onChange={(e) => setFormData({ ...formData, timezone: e.target.value })}
                  className="w-full h-10 rounded-md bg-slate-800 border border-slate-700 text-white px-3"
                >
                  {timezones.map((tz) => (
                    <option key={tz.value} value={tz.value}>
                      {tz.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Account Settings - Profile, Email & Password */}
        <Card className="bg-slate-900/50 border-slate-800">
          <CardHeader>
            <CardTitle className="text-white flex items-center gap-2">
              <User className="h-5 w-5 text-purple-400" />
              إعدادات الحساب
            </CardTitle>
            <CardDescription>
              إدارة ملفك الشخصي والبريد الإلكتروني وكلمة المرور
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* Profile Picture */}
            <div className="space-y-4">
              <div>
                <Label className="text-gray-300">صورة الملف الشخصي</Label>
                <p className="text-xs text-gray-500 mt-1">
                  ارفع صورة شخصية لك (الحد الأقصى 5 ميجابايت، JPG/PNG/GIF)
                </p>
              </div>
              <div className="flex items-center gap-6">
                <div className="w-20 h-20 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center overflow-hidden">
                  {user?.avatar ? (
                    <img
                      src={user.avatar.startsWith('/') ? `${API_URL}${user.avatar}` : user.avatar}
                      alt="صورة المستخدم"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <User className="h-10 w-10 text-gray-600" />
                  )}
                </div>
                <div>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleAvatarUpload}
                    className="hidden"
                    id="avatar-upload"
                  />
                  <label htmlFor="avatar-upload">
                    <div
                      className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-md border border-slate-700 bg-transparent text-sm font-medium text-white hover:bg-slate-800 cursor-pointer transition-colors"
                    >
                      {uploadAvatarMutation.isPending ? (
                        <Loader2 className="h-4 w-4 ml-2 animate-spin" />
                      ) : (
                        <Upload className="h-4 w-4 ml-2" />
                      )}
                      {user?.avatar ? 'تغيير الصورة' : 'رفع صورة'}
                    </div>
                  </label>
                </div>
              </div>
            </div>

            <Separator className="bg-slate-700" />

            {/* Profile Info */}
            <div className="space-y-4">
              <div>
                <h3 className="text-white font-medium flex items-center gap-2 mb-4">
                  <User className="h-4 w-4" />
                  المعلومات الشخصية
                </h3>
              </div>
              <div className="grid md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className="text-gray-300">الاسم</Label>
                  <Input
                    value={profileForm.name}
                    onChange={(e) =>
                      setProfileForm({ ...profileForm, name: e.target.value })
                    }
                    placeholder="اسمك الكامل"
                    className="bg-slate-800 border-slate-700 text-white"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-gray-300 flex items-center gap-2">
                    <Phone className="h-4 w-4" />
                    رقم الموبايل
                  </Label>
                  <Input
                    type="tel"
                    value={profileForm.phone}
                    onChange={(e) =>
                      setProfileForm({ ...profileForm, phone: e.target.value })
                    }
                    placeholder="01XXXXXXXXX"
                    className="bg-slate-800 border-slate-700 text-white"
                  />
                </div>
              </div>
              <Button
                onClick={handleUpdateProfile}
                disabled={updateProfileMutation.isPending}
                variant="outline"
                className="border-purple-600 text-purple-400 hover:bg-purple-600 hover:text-white"
              >
                {updateProfileMutation.isPending ? (
                  <Loader2 className="h-4 w-4 ml-2 animate-spin" />
                ) : (
                  <Save className="h-4 w-4 ml-2" />
                )}
                حفظ التغييرات
              </Button>
            </div>

            <Separator className="bg-slate-700" />

            {/* Current Email Display */}
            <div className="space-y-2">
              <Label className="text-gray-300">البريد الإلكتروني الحالي</Label>
              <Input
                type="email"
                value={user?.email || ''}
                disabled
                className="bg-slate-800/50 border-slate-700 text-gray-400"
              />
            </div>

            <Separator className="bg-slate-700" />

            {/* Change Email Section */}
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-white font-medium flex items-center gap-2">
                    <Mail className="h-4 w-4" />
                    تغيير البريد الإلكتروني
                  </h3>
                  <p className="text-sm text-gray-400 mt-1">
                    قم بإدخال بريد إلكتروني جديد وكلمة المرور للتأكيد
                  </p>
                </div>
              </div>
              <div className="grid md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className="text-gray-300">البريد الإلكتروني الجديد</Label>
                  <Input
                    type="email"
                    value={emailForm.newEmail}
                    onChange={(e) =>
                      setEmailForm({ ...emailForm, newEmail: e.target.value })
                    }
                    placeholder="example@email.com"
                    className="bg-slate-800 border-slate-700 text-white"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-gray-300">كلمة المرور</Label>
                  <div className="relative">
                    <Input
                      type={showEmailPassword ? 'text' : 'password'}
                      value={emailForm.password}
                      onChange={(e) =>
                        setEmailForm({ ...emailForm, password: e.target.value })
                      }
                      placeholder="أدخل كلمة المرور للتأكيد"
                      className="bg-slate-800 border-slate-700 text-white"
                    />
                    <button
                      type="button"
                      onClick={() => setShowEmailPassword(!showEmailPassword)}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white"
                    >
                      {showEmailPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>
              </div>
              <Button
                onClick={handleChangeEmail}
                disabled={changeEmailMutation.isPending}
                variant="outline"
                className="border-purple-600 text-purple-400 hover:bg-purple-600 hover:text-white"
              >
                {changeEmailMutation.isPending ? (
                  <Loader2 className="h-4 w-4 ml-2 animate-spin" />
                ) : (
                  <Mail className="h-4 w-4 ml-2" />
                )}
                تغيير البريد الإلكتروني
              </Button>
            </div>

            <Separator className="bg-slate-700" />

            {/* Change Password Section */}
            <div className="space-y-4">
              <div>
                <h3 className="text-white font-medium flex items-center gap-2">
                  <Lock className="h-4 w-4" />
                  تغيير كلمة المرور
                </h3>
                <p className="text-sm text-gray-400 mt-1">
                  قم بإدخال كلمة المرور الحالية والجديدة
                </p>
              </div>
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label className="text-gray-300">كلمة المرور الحالية</Label>
                  <div className="relative">
                    <Input
                      type={showCurrentPassword ? 'text' : 'password'}
                      value={passwordForm.currentPassword}
                      onChange={(e) =>
                        setPasswordForm({
                          ...passwordForm,
                          currentPassword: e.target.value,
                        })
                      }
                      placeholder="أدخل كلمة المرور الحالية"
                      className="bg-slate-800 border-slate-700 text-white"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setShowCurrentPassword(!showCurrentPassword)
                      }
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white"
                    >
                      {showCurrentPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>
                <div className="grid md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label className="text-gray-300">كلمة المرور الجديدة</Label>
                    <div className="relative">
                      <Input
                        type={showNewPassword ? 'text' : 'password'}
                        value={passwordForm.newPassword}
                        onChange={(e) =>
                          setPasswordForm({
                            ...passwordForm,
                            newPassword: e.target.value,
                          })
                        }
                        placeholder="كلمة مرور قوية"
                        className="bg-slate-800 border-slate-700 text-white"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPassword(!showNewPassword)}
                        className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white"
                      >
                        {showNewPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label className="text-gray-300">تأكيد كلمة المرور</Label>
                    <div className="relative">
                      <Input
                        type={showConfirmPassword ? 'text' : 'password'}
                        value={passwordForm.confirmPassword}
                        onChange={(e) =>
                          setPasswordForm({
                            ...passwordForm,
                            confirmPassword: e.target.value,
                          })
                        }
                        placeholder="أعد إدخال كلمة المرور"
                        className="bg-slate-800 border-slate-700 text-white"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setShowConfirmPassword(!showConfirmPassword)
                        }
                        className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white"
                      >
                        {showConfirmPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>
                <p className="text-xs text-gray-400">
                  يجب أن تكون كلمة المرور 8 أحرف على الأقل وتحتوي على حرف صغير
                  وحرف كبير ورقم
                </p>
                <Button
                  onClick={handleChangePassword}
                  disabled={changePasswordMutation.isPending}
                  variant="outline"
                  className="border-purple-600 text-purple-400 hover:bg-purple-600 hover:text-white"
                >
                  {changePasswordMutation.isPending ? (
                    <Loader2 className="h-4 w-4 ml-2 animate-spin" />
                  ) : (
                    <Lock className="h-4 w-4 ml-2" />
                  )}
                  تغيير كلمة المرور
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Save Button */}
        <div className="flex justify-end">
          <Button
            onClick={handleSave}
            disabled={saveMutation.isPending}
            className="bg-blue-600 hover:bg-blue-500"
          >
            {saveMutation.isPending ? (
              <Loader2 className="h-4 w-4 ml-2 animate-spin" />
            ) : (
              <Save className="h-4 w-4 ml-2" />
            )}
            حفظ إعدادات الشركة
          </Button>
        </div>
      </div>
    </div>
  );
}
