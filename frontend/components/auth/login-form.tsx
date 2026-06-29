'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Loader2, Eye, EyeOff } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { useToast } from '@/components/ui/use-toast';
import api from '@/lib/api';
import { normalizeAppRoute } from '@/lib/base-path';
import { useAuthStore } from '@/stores/auth.store';
import { LanguageToggle } from '@/components/language-toggle';
import { useLanguageStore } from '@/stores/language.store';
import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { getAiCallThemeById } from '@/lib/ai-call-theme';
import { NovaLogo } from '@/components/nova-logo';

const NOVA_LOGIN_THEME = getAiCallThemeById('restaurant');

const loginSchema = z.object({
  identifier: z.string().min(1, 'Email or phone number is required'),
  password: z.string().min(1, 'Password is required'),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export type LoginFormVariant = 'default' | 'nova';

type LoginFormProps = {
  defaultRedirect: string;
  fallbackRedirect?: string;
  variant?: LoginFormVariant;
};

export function LoginForm({
  defaultRedirect,
  fallbackRedirect = '/dashboard/overview',
  variant = 'default',
}: LoginFormProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawRedirect = searchParams.get('redirect') || defaultRedirect;
  let decodedRedirect = rawRedirect;
  try {
    decodedRedirect = decodeURIComponent(rawRedirect);
  } catch {
    /* keep raw value */
  }
  const redirectTo = normalizeAppRoute(decodedRedirect);
  const { toast } = useToast();
  const { login } = useAuthStore();
  const { language } = useLanguageStore();
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const isNova = variant === 'nova';

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit = async (data: LoginFormValues) => {
    setIsLoading(true);

    try {
      const response = await api.post('/auth/login', {
        identifier: data.identifier.trim().toLowerCase(),
        password: data.password.trim(),
      });

      login(
        response.data.data.user,
        response.data.data.accessToken,
        response.data.data.refreshToken
      );

      toast({
        title: isNova
          ? language === 'ar'
            ? 'مرحباً بك في Nova'
            : 'Welcome to Nova'
          : t('auth.welcomeBack', language),
        description: language === 'ar' ? 'تم تسجيل الدخول بنجاح.' : 'You have successfully logged in.',
      });

      const target = redirectTo.startsWith('/') ? redirectTo : fallbackRedirect;
      router.push(target);
    } catch (error: unknown) {
      let errorMessage = language === 'ar' ? 'بيانات الاعتماد غير صحيحة' : 'Invalid credentials';
      let errorTitle = language === 'ar' ? 'فشل تسجيل الدخول' : 'Login failed';

      const axiosErr = error as {
        response?: { status?: number; data?: { error?: { message?: string; messageAr?: string }; message?: string } };
        request?: unknown;
        message?: string;
      };

      if (axiosErr.response) {
        const errorData = axiosErr.response.data;

        if (errorData?.error?.message) {
          errorMessage = errorData.error.message;
        } else if (errorData?.error?.messageAr && language === 'ar') {
          errorMessage = errorData.error.messageAr;
        } else if (errorData?.message) {
          errorMessage = errorData.message;
        } else if (axiosErr.response.status === 401) {
          errorMessage =
            language === 'ar'
              ? 'البريد الإلكتروني/رقم الهاتف أو كلمة المرور غير صحيحة'
              : 'Invalid email/phone or password';
        } else if (axiosErr.response.status === 429) {
          errorMessage =
            errorData?.error?.messageAr ||
            errorData?.error?.message ||
            (language === 'ar'
              ? 'تم تجاوز عدد المحاولات المسموح بها. يرجى المحاولة بعد قليل'
              : 'Too many login attempts. Please try again later');
          errorTitle = language === 'ar' ? 'كثرة المحاولات' : 'Too many attempts';
        } else if (axiosErr.response.status && axiosErr.response.status >= 500) {
          errorMessage =
            language === 'ar' ? 'خطأ في الخادم، حاول مرة أخرى لاحقاً' : 'Server error, please try again later';
        }
      } else if (axiosErr.request) {
        errorMessage =
          language === 'ar'
            ? 'تعذر الاتصال بالخادم، تحقق من اتصالك بالإنترنت'
            : 'Unable to connect to server, check your internet connection';
        errorTitle = language === 'ar' ? 'خطأ في الاتصال' : 'Connection error';
      } else if (axiosErr.message) {
        errorMessage = axiosErr.message;
      }

      toast({
        variant: 'destructive',
        title: errorTitle,
        description: errorMessage,
        duration: 5000,
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div
      className={cn(
        'min-h-screen flex items-center justify-center p-4',
        isNova ? '' : 'bg-gradient-to-br from-slate-950 via-blue-950 to-slate-950'
      )}
      style={isNova ? (NOVA_LOGIN_THEME.cssVars as React.CSSProperties) : undefined}
      dir={language === 'ar' ? 'rtl' : 'ltr'}
    >
      {isNova && (
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background: `radial-gradient(ellipse 120% 80% at 50% 20%, ${NOVA_LOGIN_THEME.cssVars['--ai-screen-glow']} 0%, transparent 55%), ${NOVA_LOGIN_THEME.bg}`,
          }}
        />
      )}

      <div className={`absolute top-4 z-10 ${language === 'ar' ? 'left-4' : 'right-4'}`}>
        <LanguageToggle className="text-white hover:text-blue-400 border border-white/20" />
      </div>

      <Card className="relative z-10 w-full max-w-lg bg-white/5 backdrop-blur-lg border-white/10">
        <CardHeader className="text-center px-4 md:px-6">
          {isNova && (
            <div className="mb-4 flex justify-center">
              <NovaLogo size={56} variant="full" showGlow />
            </div>
          )}
          <CardTitle className="text-xl md:text-2xl text-white">
            {isNova
              ? language === 'ar'
                ? 'Nova — تسجيل الدخول'
                : 'Nova — Sign in'
              : t('auth.welcomeBack', language)}
          </CardTitle>
          <CardDescription className="text-sm md:text-base text-gray-400">
            {isNova
              ? language === 'ar'
                ? 'سجّل دخولك للوصول للمساعد الصوتي'
                : 'Sign in to access the voice assistant'
              : t('auth.signInDesc', language)}
          </CardDescription>
        </CardHeader>

        <form onSubmit={handleSubmit(onSubmit)}>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="identifier" className="text-gray-300">
                {language === 'ar' ? 'البريد الإلكتروني أو رقم الهاتف' : 'Email or Phone Number'}
              </Label>
              <Input
                id="identifier"
                type="text"
                placeholder={language === 'ar' ? 'you@example.com' : 'you@example.com'}
                className="bg-white/10 border-white/20 text-white placeholder:text-gray-500"
                autoComplete="username"
                {...register('identifier', {
                  setValueAs: (value) => value?.trim(),
                })}
              />
              {errors.identifier && (
                <p className="text-sm text-red-400">{errors.identifier.message}</p>
              )}
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="password" className="text-gray-300">
                  {t('common.password', language)}
                </Label>
                {!isNova && (
                  <Link href="/auth/forgot-password" className="text-sm text-blue-400 hover:underline">
                    {t('auth.forgotPassword', language)}
                  </Link>
                )}
              </div>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  className={cn(
                    'bg-white/10 border-white/20 text-white',
                    language === 'ar' ? 'pl-10' : 'pr-10'
                  )}
                  autoComplete="current-password"
                  {...register('password')}
                />
                <button
                  type="button"
                  tabIndex={-1}
                  aria-label={showPassword ? (language === 'ar' ? 'إخفاء كلمة المرور' : 'Hide password') : (language === 'ar' ? 'إظهار كلمة المرور' : 'Show password')}
                  className={cn(
                    'absolute top-1/2 -translate-y-1/2 text-gray-400 hover:text-white',
                    language === 'ar' ? 'left-3' : 'right-3'
                  )}
                  onClick={() => setShowPassword((v) => !v)}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {errors.password && (
                <p className="text-sm text-red-400">{errors.password.message}</p>
              )}
            </div>

            <Button
              type="submit"
              className={cn(
                'w-full',
                isNova ? 'bg-orange-600 hover:bg-orange-500' : 'bg-blue-600 hover:bg-blue-500'
              )}
              disabled={isLoading}
            >
              {isLoading ? (
                <>
                  <Loader2 className={`h-4 w-4 animate-spin ${language === 'ar' ? 'ml-2' : 'mr-2'}`} />
                  {t('auth.signingIn', language)}
                </>
              ) : isNova ? (
                language === 'ar' ? 'الدخول إلى Nova' : 'Enter Nova'
              ) : (
                t('auth.signIn', language)
              )}
            </Button>
          </CardContent>
        </form>

        {!isNova && (
          <CardFooter className="flex flex-col gap-4">
            <p className="text-center text-gray-400 text-sm">
              {t('auth.noAccount', language)}{' '}
              <Link href="/auth/register" className="text-blue-400 hover:underline">
                {t('auth.signUp', language)}
              </Link>
            </p>
          </CardFooter>
        )}
      </Card>
    </div>
  );
}
