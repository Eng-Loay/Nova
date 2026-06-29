'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Loader2, Globe, CheckCircle, Gift, MessageSquare, Clock, CreditCard } from 'lucide-react';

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
  website: z.string().url().optional().or(z.literal('')),
  hasWebsite: z.boolean().optional(),
});

type RegisterForm = z.infer<typeof registerSchema>;

export default function RegisterPage() {
  const router = useRouter();
  const { toast } = useToast();
  const { login } = useAuthStore();
  const { language } = useLanguageStore();
  const [isLoading, setIsLoading] = useState(false);
  const [step, setStep] = useState(1);
  const [hasWebsite, setHasWebsite] = useState<boolean | null>(null);

  // Track Pixel Events - View Registration Page
  useEffect(() => {
    // Facebook Pixel
    trackViewContent({
      content_name: 'Registration Page',
      content_category: 'Registration',
      content_type: 'product',
      content_ids: ['registration_page'],
    });
    
    // TikTok Pixel
    ttqViewContent({
      content_name: 'Registration Page',
      content_id: 'registration_page',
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
        hasWebsite: hasWebsite || false,
        websiteUrl: hasWebsite ? data.website : undefined,
        registrationType: undefined, // AI + Store registration - don't set businessType to ecommerce
        // Facebook and Instagram connection removed - users can connect later from dashboard
      });
      login(
        response.data.data.user,
        response.data.data.accessToken,
        response.data.data.refreshToken
      );
      
      // Track Facebook Pixel events for free plan registration
      trackSubmitForm({
        content_name: 'Registration Form',
        form_type: 'registration',
      });
      trackContact({
        content_name: 'New User Registration',
      });
      trackLead({
        content_name: 'Free Plan Registration',
        content_category: 'Registration',
        value: 0,
        currency: 'EGP',
      });
      trackCompleteRegistration({
        content_name: 'Free Plan',
        status: 'completed',
        value: 0,
        currency: 'EGP',
      });

      // Track TikTok Pixel events for free plan registration
      // Include user data for better EMQ score
      const userId = response.data.data.user?.id || response.data.data.user?._id;
      ttqSubmitForm({
        content_name: 'Registration Form',
        form_type: 'registration_form',
      });
      ttqContact({
        content_name: 'New User Registration',
      });
      ttqCompleteRegistration({
        content_name: 'ANMKA Free Plan Registration',
        value: 0,
        phone: data.phone, // Send phone for EMQ
        external_id: userId, // Send user ID for EMQ
      });
      
      toast({
        title: language === 'ar' ? 'تم إنشاء الحساب!' : 'Account created!',
        description: language === 'ar' 
          ? 'مرحباً بك في أنمكا. هيّا نجهز موظف المبيعات الذكي!'
          : 'Welcome to Anmka. Let\'s set up your AI sales assistant!',
      });
      // Start onboarding flow - redirect to knowledge-base (unified onboarding)
      // Set onboarding flag in localStorage
      localStorage.setItem('onboarding_step', '1');
      router.push('/dashboard/knowledge-base?onboarding=true');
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
              {language === 'ar' ? 'ابدأ مجاناً' : 'Start Free'}
            </h1>
            <p className="text-gray-400 text-lg">
              {language === 'ar' 
                ? 'أنشئ حسابك المجاني وابدأ الآن'
                : 'Create your free account and get started'}
            </p>
          </div>

          <div className="space-y-4">
            <div className="flex items-center gap-4 p-4 rounded-xl bg-white/5 backdrop-blur border border-white/10">
              <div className="p-3 bg-green-500/20 rounded-lg">
                <Gift className="h-6 w-6 text-green-400" />
              </div>
              <div>
                <h3 className="text-white font-medium">
                  {language === 'ar' ? 'باقة مجانية للأبد' : 'Free Forever'}
                </h3>
                <p className="text-sm text-gray-400">
                  {language === 'ar' ? 'مميزات أساسية بدون مقابل' : 'Basic features at no cost'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-4 p-4 rounded-xl bg-white/5 backdrop-blur border border-white/10">
              <div className="p-3 bg-blue-500/20 rounded-lg">
                <MessageSquare className="h-6 w-6 text-blue-400" />
              </div>
              <div>
                <h3 className="text-white font-medium">
                  {language === 'ar' ? 'بوت ذكي' : 'Smart Bot'}
                </h3>
                <p className="text-sm text-gray-400">
                  {language === 'ar' ? 'موظف مبيعات يعمل 24/7' : 'Sales assistant works 24/7'}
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
                  {language === 'ar' ? 'لا تحتاج بطاقة ائتمان للتسجيل' : 'No credit card needed to start'}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Right Side - Form */}
        <Card className="w-full bg-white/5 backdrop-blur-lg border-white/10">
          <CardHeader className="text-center px-4 md:px-6">
            <CardTitle className="text-xl md:text-2xl text-white">{t('auth.createAccount', language)}</CardTitle>
            <CardDescription className="text-sm md:text-base text-gray-400">
              {language === 'ar' ? 'أنشئ حسابك وابدأ في إعداد موظف المبيعات الذكي' : 'Create your account and start setting up your AI sales assistant'}
            </CardDescription>
            
            {/* Free Badge */}
            <div className="flex items-center justify-center gap-2 mt-4 px-4 py-2 bg-green-500/10 border border-green-500/20 rounded-full">
              <CheckCircle className="h-4 w-4 text-green-400" />
              <span className="text-sm text-green-400">
                {language === 'ar' ? 'باقة مجانية متاحة' : 'Free plan available'}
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
                    className="w-full bg-blue-600 hover:bg-blue-500"
                  >
                    {t('common.next', language)}
                  </Button>
                </>
              )}

              {step === 2 && (
                <>
                  {/* Website Question */}
                  <div className="space-y-4">
                    <Label className="text-gray-300 text-lg">{t('auth.hasWebsite', language)}</Label>
                    
                    <div className="grid grid-cols-2 gap-4">
                      <button
                        type="button"
                        onClick={() => setHasWebsite(true)}
                        className={`p-4 rounded-xl border-2 transition-all ${
                          hasWebsite === true
                            ? 'border-blue-500 bg-blue-500/10'
                            : 'border-white/20 hover:border-white/40'
                        }`}
                      >
                        <Globe className={`h-8 w-8 mx-auto mb-2 ${hasWebsite === true ? 'text-blue-400' : 'text-gray-400'}`} />
                        <p className={`font-medium ${hasWebsite === true ? 'text-white' : 'text-gray-400'}`}>
                          {t('common.yes', language)}
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => setHasWebsite(false)}
                        className={`p-4 rounded-xl border-2 transition-all ${
                          hasWebsite === false
                            ? 'border-blue-500 bg-blue-500/10'
                            : 'border-white/20 hover:border-white/40'
                        }`}
                      >
                        <div className={`h-8 w-8 mx-auto mb-2 rounded-full border-2 ${
                          hasWebsite === false ? 'border-blue-400' : 'border-gray-400'
                        }`} />
                        <p className={`font-medium ${hasWebsite === false ? 'text-white' : 'text-gray-400'}`}>
                          {t('common.no', language)}
                        </p>
                      </button>
                    </div>

                    {hasWebsite === true && (
                      <div className="space-y-2 animate-in slide-in-from-top">
                        <Label htmlFor="website" className="text-gray-300">{t('auth.websiteUrl', language)}</Label>
                        <Input
                          id="website"
                          type="url"
                          placeholder="https://www.example.com"
                          className="bg-white/10 border-white/20 text-white placeholder:text-gray-500"
                          {...register('website')}
                        />
                        {errors.website && (
                          <p className="text-sm text-red-400">{errors.website.message}</p>
                        )}
                      </div>
                    )}

                    {hasWebsite === false && (
                      <p className="text-sm text-gray-400 text-center">
                        {language === 'ar' 
                          ? 'لا مشكلة! يمكنك إضافة موقعك لاحقاً'
                          : "No problem! You can add your website later"}
                      </p>
                    )}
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
                      className="flex-1 bg-blue-600 hover:bg-blue-500"
                      disabled={isLoading || hasWebsite === null}
                    >
                      {isLoading ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          {t('auth.creatingAccount', language)}
                        </>
                      ) : (
                        t('auth.createAccount', language)
                      )}
                    </Button>
                  </div>
                </>
              )}
            </CardContent>

            <CardFooter className="flex flex-col gap-4">
              {/* Step Indicator */}
              <div className="flex items-center justify-center gap-2">
                <div className={`h-2 w-8 rounded-full ${step >= 1 ? 'bg-blue-500' : 'bg-gray-600'}`} />
                <div className={`h-2 w-8 rounded-full ${step >= 2 ? 'bg-blue-500' : 'bg-gray-600'}`} />
              </div>

              <p className="text-center text-gray-400 text-sm">
                {t('auth.haveAccount', language)}{' '}
                <Link href="/auth/login" className="text-blue-400 hover:underline">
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
