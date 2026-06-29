'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Loader2, ArrowLeft, Send, CheckCircle, KeyRound } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { useToast } from '@/components/ui/use-toast';
import api from '@/lib/api';
import { useLanguageStore } from '@/stores/language.store';
import { t } from '@/lib/i18n';

const identifierSchema = z.object({
  identifier: z.string().min(1, 'Email or phone number is required'),
});

const otpSchema = z.object({
  otp: z.string().min(4, 'OTP must be at least 4 characters'),
});

const passwordSchema = z.object({
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .regex(
      /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/,
      'Password must contain uppercase, lowercase, and number'
    ),
  confirmPassword: z.string().min(1, 'Please confirm your password'),
}).refine((data) => data.password === data.confirmPassword, {
  message: "Passwords don't match",
  path: ['confirmPassword'],
});

type IdentifierForm = z.infer<typeof identifierSchema>;
type OtpForm = z.infer<typeof otpSchema>;
type PasswordForm = z.infer<typeof passwordSchema>;

export default function ForgotPasswordPage() {
  const router = useRouter();
  const { toast } = useToast();
  const { language } = useLanguageStore();
  const [isLoading, setIsLoading] = useState(false);
  const [step, setStep] = useState<'identifier' | 'otp' | 'password'>('identifier');
  const [identifier, setIdentifier] = useState('');
  const [resetToken, setResetToken] = useState('');

  const identifierForm = useForm<IdentifierForm>({
    resolver: zodResolver(identifierSchema),
  });

  const otpForm = useForm<OtpForm>({
    resolver: zodResolver(otpSchema),
  });

  const passwordForm = useForm<PasswordForm>({
    resolver: zodResolver(passwordSchema),
  });

  const onIdentifierSubmit = async (data: IdentifierForm) => {
    setIsLoading(true);
    try {
      await api.post('/auth/forgot-password', { identifier: data.identifier.trim() });
      setIdentifier(data.identifier.trim());
      setStep('otp');
      toast({
        title: language === 'ar' ? 'تم إرسال الرمز' : 'OTP Sent',
        description: language === 'ar' 
          ? 'تم إرسال رمز التحقق إلى بريدك الإلكتروني أو هاتفك'
          : 'Verification code sent to your email or phone',
      });
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: language === 'ar' ? 'خطأ' : 'Error',
        description: error.response?.data?.error?.message || 
          (language === 'ar' ? 'المستخدم غير موجود' : 'User not found'),
      });
    } finally {
      setIsLoading(false);
    }
  };

  const onOtpSubmit = async (data: OtpForm) => {
    setIsLoading(true);
    try {
      const response = await api.post('/auth/verify-reset-otp', { 
        identifier, 
        code: data.otp 
      });
      setResetToken(response.data.data.resetToken);
      setStep('password');
      toast({
        title: language === 'ar' ? 'تم التحقق' : 'Verified',
        description: language === 'ar' 
          ? 'يمكنك الآن تعيين كلمة مرور جديدة'
          : 'You can now set a new password',
      });
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: language === 'ar' ? 'رمز خاطئ' : 'Invalid OTP',
        description: error.response?.data?.error?.message || 
          (language === 'ar' ? 'الرمز غير صحيح أو منتهي الصلاحية' : 'Invalid or expired code'),
      });
    } finally {
      setIsLoading(false);
    }
  };

  const onPasswordSubmit = async (data: PasswordForm) => {
    setIsLoading(true);
    try {
      await api.post('/auth/reset-password', { 
        resetToken, 
        newPassword: data.password 
      });
      toast({
        title: language === 'ar' ? 'تم بنجاح!' : 'Success!',
        description: language === 'ar' 
          ? 'تم تغيير كلمة المرور. يمكنك الآن تسجيل الدخول.'
          : 'Password changed successfully. You can now login.',
      });
      router.push('/auth/login');
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: language === 'ar' ? 'خطأ' : 'Error',
        description: error.response?.data?.error?.message || 
          (language === 'ar' ? 'حدث خطأ ما' : 'Something went wrong'),
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div 
      className="min-h-screen bg-gradient-to-br from-slate-950 via-blue-950 to-slate-950 flex items-center justify-center p-4"
      dir={language === 'ar' ? 'rtl' : 'ltr'}
    >
      <Card className="w-full max-w-md bg-white/5 backdrop-blur-lg border-white/10">
        <CardHeader className="text-center">
          <CardTitle className="text-2xl text-white">
            {language === 'ar' ? 'إعادة تعيين كلمة المرور' : 'Reset Password'}
          </CardTitle>
          <CardDescription className="text-gray-400">
            {step === 'identifier' && (language === 'ar'
              ? 'أدخل بريدك الإلكتروني أو رقم هاتفك'
              : 'Enter your email or phone number')}
            {step === 'otp' && (language === 'ar'
              ? 'أدخل رمز التحقق المرسل إليك'
              : 'Enter the verification code sent to you')}
            {step === 'password' && (language === 'ar'
              ? 'أدخل كلمة المرور الجديدة'
              : 'Enter your new password')}
          </CardDescription>

          {/* Step Indicator */}
          <div className="flex items-center justify-center gap-2 mt-4">
            <div className={`h-2 w-8 rounded-full ${step === 'identifier' || step === 'otp' || step === 'password' ? 'bg-blue-500' : 'bg-gray-600'}`} />
            <div className={`h-2 w-8 rounded-full ${step === 'otp' || step === 'password' ? 'bg-blue-500' : 'bg-gray-600'}`} />
            <div className={`h-2 w-8 rounded-full ${step === 'password' ? 'bg-blue-500' : 'bg-gray-600'}`} />
          </div>
        </CardHeader>

        <CardContent>
          {/* Step 1: Enter Identifier */}
          {step === 'identifier' && (
            <form onSubmit={identifierForm.handleSubmit(onIdentifierSubmit)} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="identifier" className="text-gray-300">
                  {language === 'ar' ? 'البريد الإلكتروني أو رقم الهاتف' : 'Email or Phone Number'}
                </Label>
                <Input
                  id="identifier"
                  type="text"
                  placeholder={language === 'ar' ? 'name@example.com أو 01xxxxxxxxx' : 'name@example.com or 01xxxxxxxxx'}
                  className="bg-white/10 border-white/20 text-white placeholder:text-gray-500"
                  {...identifierForm.register('identifier')}
                />
                {identifierForm.formState.errors.identifier && (
                  <p className="text-sm text-red-400">{identifierForm.formState.errors.identifier.message}</p>
                )}
              </div>
              <Button
                type="submit"
                className="w-full bg-blue-600 hover:bg-blue-500"
                disabled={isLoading}
              >
                {isLoading ? (
                  <Loader2 className={`h-4 w-4 animate-spin ${language === 'ar' ? 'ml-2' : 'mr-2'}`} />
                ) : (
                  <Send className={`h-4 w-4 ${language === 'ar' ? 'ml-2' : 'mr-2'}`} />
                )}
                {language === 'ar' ? 'إرسال رمز التحقق' : 'Send Verification Code'}
              </Button>
            </form>
          )}

          {/* Step 2: Enter OTP */}
          {step === 'otp' && (
            <form onSubmit={otpForm.handleSubmit(onOtpSubmit)} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="otp" className="text-gray-300">
                  {language === 'ar' ? 'رمز التحقق' : 'Verification Code'}
                </Label>
                <Input
                  id="otp"
                  type="text"
                  placeholder="XXXXXX"
                  maxLength={6}
                  className="bg-white/10 border-white/20 text-white placeholder:text-gray-500 text-center text-lg tracking-widest"
                  {...otpForm.register('otp')}
                />
                {otpForm.formState.errors.otp && (
                  <p className="text-sm text-red-400">{otpForm.formState.errors.otp.message}</p>
                )}
                <p className="text-xs text-gray-500 text-center">
                  {language === 'ar' 
                    ? 'أدخل الرمز المكون من 6 أرقام'
                    : 'Enter the 6-digit code'}
                </p>
              </div>
              <Button
                type="submit"
                className="w-full bg-blue-600 hover:bg-blue-500"
                disabled={isLoading}
              >
                {isLoading ? (
                  <Loader2 className={`h-4 w-4 animate-spin ${language === 'ar' ? 'ml-2' : 'mr-2'}`} />
                ) : (
                  <CheckCircle className={`h-4 w-4 ${language === 'ar' ? 'ml-2' : 'mr-2'}`} />
                )}
                {language === 'ar' ? 'تحقق' : 'Verify'}
              </Button>
              <Button
                type="button"
                variant="outline"
                className="w-full border-white/20 text-white hover:bg-white/10"
                onClick={() => setStep('identifier')}
              >
                {language === 'ar' ? 'إعادة إرسال' : 'Resend Code'}
              </Button>
            </form>
          )}

          {/* Step 3: New Password */}
          {step === 'password' && (
            <form onSubmit={passwordForm.handleSubmit(onPasswordSubmit)} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="password" className="text-gray-300">
                  {language === 'ar' ? 'كلمة المرور الجديدة' : 'New Password'}
                </Label>
                <Input
                  id="password"
                  type="password"
                  className="bg-white/10 border-white/20 text-white"
                  {...passwordForm.register('password')}
                />
                {passwordForm.formState.errors.password && (
                  <p className="text-sm text-red-400">{passwordForm.formState.errors.password.message}</p>
                )}
                <p className="text-xs text-gray-500">
                  {language === 'ar' 
                    ? 'يجب أن تحتوي على 8 أحرف على الأقل، حرف كبير، حرف صغير، ورقم'
                    : 'Must contain at least 8 characters, uppercase, lowercase, and number'}
                </p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="confirmPassword" className="text-gray-300">
                  {language === 'ar' ? 'تأكيد كلمة المرور' : 'Confirm Password'}
                </Label>
                <Input
                  id="confirmPassword"
                  type="password"
                  className="bg-white/10 border-white/20 text-white"
                  {...passwordForm.register('confirmPassword')}
                />
                {passwordForm.formState.errors.confirmPassword && (
                  <p className="text-sm text-red-400">{passwordForm.formState.errors.confirmPassword.message}</p>
                )}
              </div>
              <Button
                type="submit"
                className="w-full bg-blue-600 hover:bg-blue-500"
                disabled={isLoading}
              >
                {isLoading ? (
                  <Loader2 className={`h-4 w-4 animate-spin ${language === 'ar' ? 'ml-2' : 'mr-2'}`} />
                ) : (
                  <KeyRound className={`h-4 w-4 ${language === 'ar' ? 'ml-2' : 'mr-2'}`} />
                )}
                {language === 'ar' ? 'تعيين كلمة المرور' : 'Set Password'}
              </Button>
            </form>
          )}
        </CardContent>

        <CardFooter className="flex flex-col gap-4">
          <Link 
            href="/auth/login" 
            className="text-sm text-blue-400 hover:underline flex items-center justify-center gap-2"
          >
            <ArrowLeft className={`h-4 w-4 ${language === 'ar' ? 'rotate-180' : ''}`} />
            {language === 'ar' ? 'رجوع لتسجيل الدخول' : 'Back to Login'}
          </Link>
        </CardFooter>
      </Card>
    </div>
  );
}
