'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Loader2, Globe, CheckCircle, Gift, ShoppingCart, Clock, CreditCard } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { useToast } from '@/components/ui/use-toast';
import { authApi } from '@/lib/api';
import { useAuthStore } from '@/stores/auth.store';
import { LanguageToggle } from '@/components/language-toggle';
import { useLanguageStore } from '@/stores/language.store';
import { t } from '@/lib/i18n';
import { trackLead, trackCompleteRegistration, trackViewContent, trackSubmitForm, trackContact } from '@/components/facebook-pixel';
import { ttqCompleteRegistration, ttqSubmitForm, ttqViewContent, ttqContact } from '@/components/tiktok-pixel';

const registerSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters'),
  phone: z.string().min(10, 'Phone number must be at least 10 digits'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .regex(
      /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/,
      'Password must contain uppercase, lowercase, and number'
    ),
  companyName: z.string().optional(),
});

type RegisterForm = z.infer<typeof registerSchema>;

export default function StoreRegisterPage() {
  const router = useRouter();
  const { toast } = useToast();
  const { login } = useAuthStore();
  const { language } = useLanguageStore();
  const [isLoading, setIsLoading] = useState(false);
  const [step, setStep] = useState(1);

  // Track Pixel Events - View Store Registration Page
  useEffect(() => {
    // Facebook Pixel
    trackViewContent({
      content_name: 'Store Registration Page',
      content_category: 'E-commerce Registration',
      content_type: 'product',
      content_ids: ['store_registration_page'],
    });
    
    // TikTok Pixel
    ttqViewContent({
      content_name: 'Store Registration Page',
      content_id: 'store_registration_page',
    });
  }, []);

  const {
    register,
    handleSubmit,
    formState: { errors },
    getValues,
  } = useForm<RegisterForm>({
    resolver: zodResolver(registerSchema),
  });


  const onSubmit = async (data: RegisterForm) => {
    setIsLoading(true);
    try {
      const response = await authApi.register({
        name: data.name,
        phone: data.phone,
        password: data.password,
        companyName: undefined,
        hasWebsite: false,
        websiteUrl: undefined,
        registrationType: 'store', // Flag for store-only registration
      });
      login(
        response.data.data.user,
        response.data.data.accessToken,
        response.data.data.refreshToken
      );
      
      // Track Facebook Pixel events for store registration
      trackSubmitForm({
        content_name: 'Store Registration Form',
        form_type: 'store_registration',
      });
      trackContact({
        content_name: 'New Store Registration',
      });
      trackLead({
        content_name: 'Store Registration',
        content_category: 'E-commerce Store',
        value: 0,
        currency: 'EGP',
      });
      trackCompleteRegistration({
        content_name: 'Store Registration',
        status: 'completed',
        value: 0,
        currency: 'EGP',
      });
      
      // Track TikTok Pixel events for store registration
      // Include user data for better EMQ score
      const userId = response.data.data.user?.id || response.data.data.user?._id;
      ttqSubmitForm({
        content_name: 'Store Registration Form',
        form_type: 'store_registration',
      });
      ttqContact({
        content_name: 'New Store Registration',
      });
      ttqCompleteRegistration({
        content_name: 'ANMKA Store Registration',
        value: 0,
        phone: data.phone, // Send phone for EMQ
        external_id: userId, // Send user ID for EMQ
      });
      
      toast({
        title: language === 'ar' ? 'تم إنشاء الحساب!' : 'Account created!',
        description: language === 'ar' 
          ? 'مرحباً بك في أنمكا. ابدأ بإنشاء متجرك الإلكتروني الآن!'
          : 'Welcome to Anmka. Start creating your online store now!',
      });
      
      // Set flag for store-only user and redirect to website creation
      localStorage.setItem('store_only_user', 'true');
      localStorage.setItem('first_dashboard_visit', 'true');
      router.push('/dashboard/website/create');
    } catch (error: any) {
      const errorCode = error.response?.data?.error?.code;
      if (errorCode === 'PHONE_EXISTS') {
        toast({
          variant: 'destructive',
          title: language === 'ar' ? 'الرقم مسجل بالفعل' : 'Phone Already Registered',
          description: language === 'ar' 
            ? 'هذا الرقم مسجل بالفعل. يمكنك تسجيل الدخول من هنا.' 
            : 'This phone is already registered. You can login instead.',
        });
      } else {
        toast({
          variant: 'destructive',
          title: language === 'ar' ? 'فشل التسجيل' : 'Registration failed',
          description: error.response?.data?.error?.message || (language === 'ar' ? 'حدث خطأ ما' : 'Something went wrong'),
        });
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleNextStep = () => {
    if (step === 1) {
      const { name, password, phone } = getValues();
      
      if (!name || name.length < 2) {
        toast({
          variant: 'destructive',
          title: language === 'ar' ? 'خطأ' : 'Error',
          description: language === 'ar' ? 'أدخل اسمك الكامل' : 'Enter your full name',
        });
        return;
      }
      
      if (!phone || phone.length < 10) {
        toast({
          variant: 'destructive',
          title: language === 'ar' ? 'خطأ' : 'Error',
          description: language === 'ar' ? 'أدخل رقم هاتف صحيح' : 'Enter a valid phone number',
        });
        return;
      }
      
      if (!password || password.length < 8) {
        toast({
          variant: 'destructive',
          title: language === 'ar' ? 'خطأ' : 'Error',
          description: language === 'ar' ? 'كلمة المرور يجب أن تكون 8 أحرف على الأقل' : 'Password must be at least 8 characters',
        });
        return;
      }

      setStep(2);
    }
  };

  return (
    <div 
      className="min-h-screen bg-gradient-to-br from-slate-950 via-blue-950 to-slate-950 flex items-center justify-center p-4"
      dir={language === 'ar' ? 'rtl' : 'ltr'}
    >
      <div className={`absolute top-4 ${language === 'ar' ? 'left-4' : 'right-4'}`}>
        <LanguageToggle className="text-white hover:text-blue-400 border border-white/20" />
      </div>

      <div className="w-full max-w-5xl grid md:grid-cols-2 gap-6 md:gap-8 items-center">
        {/* Left Side - Benefits */}
        <div className="hidden md:block space-y-6 md:space-y-8">
          <div>
            <h1 className="text-3xl font-bold text-white mb-4">
              {language === 'ar' ? 'أنشئ متجرك الإلكتروني في دقيقة' : 'Create Your Online Store in a Minute'}
            </h1>
            <p className="text-gray-400 text-lg">
              {language === 'ar' 
                ? 'متجر إلكتروني احترافي مع لوحة تحكم كاملة لإدارة المنتجات والطلبات'
                : 'Professional online store with complete dashboard for managing products and orders'}
            </p>
          </div>

          <div className="space-y-4">
            <div className="flex items-center gap-4 p-4 rounded-xl bg-white/5 backdrop-blur border border-white/10">
              <div className="p-3 bg-emerald-500/20 rounded-lg">
                <ShoppingCart className="h-6 w-6 text-emerald-400" />
              </div>
              <div>
                <h3 className="text-white font-medium">
                  {language === 'ar' ? 'متجر إلكتروني كامل' : 'Complete E-commerce Store'}
                </h3>
                <p className="text-sm text-gray-400">
                  {language === 'ar' ? 'إدارة المنتجات والطلبات بسهولة' : 'Manage products and orders easily'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-4 p-4 rounded-xl bg-white/5 backdrop-blur border border-white/10">
              <div className="p-3 bg-blue-500/20 rounded-lg">
                <Globe className="h-6 w-6 text-blue-400" />
              </div>
              <div>
                <h3 className="text-white font-medium">
                  {language === 'ar' ? 'موقع إلكتروني احترافي' : 'Professional Website'}
                </h3>
                <p className="text-sm text-gray-400">
                  {language === 'ar' ? 'صمم موقعك الإلكتروني بسهولة' : 'Design your website easily'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-4 p-4 rounded-xl bg-white/5 backdrop-blur border border-white/10">
              <div className="p-3 bg-purple-500/20 rounded-lg">
                <Clock className="h-6 w-6 text-purple-400" />
              </div>
              <div>
                <h3 className="text-white font-medium">
                  {language === 'ar' ? 'إعداد سريع' : 'Quick Setup'}
                </h3>
                <p className="text-sm text-gray-400">
                  {language === 'ar' ? 'ابدأ في دقائق معدودة' : 'Get started in minutes'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-4 p-4 rounded-xl bg-white/5 backdrop-blur border border-white/10">
              <div className="p-3 bg-amber-500/20 rounded-lg">
                <CreditCard className="h-6 w-6 text-amber-400" />
              </div>
              <div>
                <h3 className="text-white font-medium">
                  {language === 'ar' ? 'بدون بطاقة' : 'No Card Required'}
                </h3>
                <p className="text-sm text-gray-400">
                  {language === 'ar' ? 'لا تحتاج بطاقة ائتمان للتجربة' : 'No credit card needed to try'}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Right Side - Form */}
        <Card className="w-full bg-white/5 backdrop-blur-lg border-white/10">
          <CardHeader className="text-center px-4 md:px-6">
            <CardTitle className="text-xl md:text-2xl text-white">
              {language === 'ar' ? 'إنشاء متجر إلكتروني' : 'Create Online Store'}
            </CardTitle>
            <CardDescription className="text-sm md:text-base text-gray-400">
              {language === 'ar' 
                ? 'ابدأ بإنشاء متجرك الإلكتروني الآن'
                : 'Start creating your online store now'}
            </CardDescription>
            
            {/* Store Badge */}
            <div className="flex items-center justify-center gap-2 mt-4 px-4 py-2 bg-emerald-500/10 border border-emerald-500/20 rounded-full">
              <ShoppingCart className="h-4 w-4 text-emerald-400" />
              <span className="text-sm text-emerald-400">
                {language === 'ar' ? 'متجر إلكتروني احترافي' : 'Professional E-commerce Store'}
              </span>
            </div>
          </CardHeader>

          <form onSubmit={handleSubmit(onSubmit)}>
            <CardContent className="space-y-4">
              {step === 1 && (
                <>
                  <div className="space-y-2">
                    <Label htmlFor="name" className="text-gray-300">{t('auth.fullName', language)}</Label>
                    <Input
                      id="name"
                      placeholder={language === 'ar' ? 'أحمد محمد' : 'John Doe'}
                      className="bg-white/10 border-white/20 text-white placeholder:text-gray-500"
                      {...register('name')}
                    />
                    {errors.name && (
                      <p className="text-sm text-red-400">{errors.name.message}</p>
                    )}
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="phone" className="text-gray-300">
                      {t('auth.phone', language)}
                    </Label>
                    <Input
                      id="phone"
                      type="tel"
                      placeholder={language === 'ar' ? '01xxxxxxxxx' : '01xxxxxxxxx'}
                      className="bg-white/10 border-white/20 text-white placeholder:text-gray-500"
                      {...register('phone')}
                    />
                    {errors.phone && (
                      <p className="text-sm text-red-400">{errors.phone.message}</p>
                    )}
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="password" className="text-gray-300">{t('common.password', language)}</Label>
                    <Input
                      id="password"
                      type="password"
                      className="bg-white/10 border-white/20 text-white"
                      {...register('password')}
                    />
                    {errors.password && (
                      <p className="text-sm text-red-400">{errors.password.message}</p>
                    )}
                    <p className="text-xs text-gray-500">
                      {language === 'ar' 
                        ? 'يجب أن تحتوي على 8 أحرف على الأقل، حرف كبير، حرف صغير، ورقم'
                        : 'Must contain at least 8 characters, uppercase, lowercase, and number'}
                    </p>
                  </div>

                  <Button
                    type="button"
                    onClick={handleNextStep}
                    className="w-full bg-emerald-600 hover:bg-emerald-500"
                  >
                    {t('common.next', language)}
                  </Button>
                </>
              )}

              {step === 2 && (
                <>
                  <div className="space-y-4">
                    <div className="text-center p-6 bg-emerald-500/10 border border-emerald-500/20 rounded-xl">
                      <CheckCircle className="h-12 w-12 text-emerald-400 mx-auto mb-3" />
                      <h3 className="text-lg font-semibold text-white mb-2">
                        {language === 'ar' ? 'جاهز لإنشاء متجرك!' : 'Ready to Create Your Store!'}
                      </h3>
                      <p className="text-sm text-gray-400">
                        {language === 'ar' 
                          ? 'سنقوم بإنشاء متجرك الإلكتروني الاحترافي الآن'
                          : 'We will create your professional online store now'}
                      </p>
                    </div>
                  </div>

                  <div className="flex gap-3">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setStep(1)}
                      className="flex-1 border-white/20 text-white hover:bg-white/10"
                    >
                      {t('common.back', language)}
                    </Button>
                    <Button
                      type="submit"
                      className="flex-1 bg-emerald-600 hover:bg-emerald-500"
                      disabled={isLoading}
                    >
                      {isLoading ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          {language === 'ar' ? 'جاري الإنشاء...' : 'Creating...'}
                        </>
                      ) : (
                        language === 'ar' ? 'إنشاء المتجر' : 'Create Store'
                      )}
                    </Button>
                  </div>
                </>
              )}
            </CardContent>

            <CardFooter className="flex flex-col gap-4">
              {/* Step Indicator */}
              <div className="flex items-center justify-center gap-2">
                <div className={`h-2 w-8 rounded-full ${step >= 1 ? 'bg-emerald-500' : 'bg-gray-600'}`} />
                <div className={`h-2 w-8 rounded-full ${step >= 2 ? 'bg-emerald-500' : 'bg-gray-600'}`} />
              </div>

              <p className="text-center text-gray-400 text-sm">
                {language === 'ar' ? 'لديك حساب بالفعل؟' : 'Already have an account?'}{' '}
                <Link href="/auth/login" className="text-emerald-400 hover:underline">
                  {t('auth.signIn', language)}
                </Link>
              </p>
            </CardFooter>
          </form>
        </Card>
      </div>
    </div>
  );
}

