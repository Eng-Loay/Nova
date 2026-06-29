'use client';

import { Header } from '@/components/dashboard/header';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Truck, Bell, Clock, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function ShippingPage() {
  return (
    <div className="min-h-screen" dir="rtl">
      <Header
        title="ربط شركة الشحن"
        description="اربط متجرك بشركات الشحن المختلفة"
      />

      <div className="p-6 flex items-center justify-center min-h-[60vh]">
        <Card className="bg-slate-900/50 border-slate-800 max-w-lg w-full">
          <CardContent className="pt-12 pb-12 text-center space-y-6">
            {/* Animated Icon */}
            <div className="relative">
              <div className="absolute inset-0 blur-2xl bg-gradient-to-r from-blue-500/30 to-cyan-500/30 rounded-full animate-pulse" />
              <div className="relative mx-auto w-24 h-24 bg-gradient-to-br from-blue-500/20 to-cyan-500/20 border border-blue-500/30 rounded-2xl flex items-center justify-center">
                <Truck className="h-12 w-12 text-blue-400" />
              </div>
            </div>

            {/* Coming Soon Badge */}
            <Badge className="bg-gradient-to-r from-blue-500/20 to-cyan-500/20 border-blue-500/30 text-blue-400 px-4 py-2 text-sm">
              <Sparkles className="h-4 w-4 mr-2 animate-pulse" />
              قريباً جداً
            </Badge>

            {/* Title */}
            <div>
              <h2 className="text-2xl font-bold text-white mb-3">
                نظام الشحن الذكي
              </h2>
              <p className="text-gray-400 max-w-sm mx-auto leading-relaxed">
                قريباً ستتمكن من ربط متجرك بشركات الشحن المختلفة مثل:
              </p>
            </div>

            {/* Shipping Companies */}
            <div className="grid grid-cols-2 gap-3 max-w-xs mx-auto">
              {['أرامكس', 'DHL', 'فيديكس', 'J&T'].map((company) => (
                <div
                  key={company}
                  className="bg-slate-800/50 border border-slate-700 rounded-lg px-4 py-3 text-sm text-gray-300"
                >
                  {company}
                </div>
              ))}
            </div>

            {/* Features Preview */}
            <div className="space-y-3 text-right">
              <div className="flex items-center gap-3 p-3 bg-slate-800/30 rounded-lg">
                <Clock className="h-5 w-5 text-cyan-400 flex-shrink-0" />
                <span className="text-gray-400 text-sm">تتبع الشحنات في الوقت الفعلي</span>
              </div>
              <div className="flex items-center gap-3 p-3 bg-slate-800/30 rounded-lg">
                <Bell className="h-5 w-5 text-green-400 flex-shrink-0" />
                <span className="text-gray-400 text-sm">إشعارات تلقائية للعملاء</span>
              </div>
              <div className="flex items-center gap-3 p-3 bg-slate-800/30 rounded-lg">
                <Truck className="h-5 w-5 text-purple-400 flex-shrink-0" />
                <span className="text-gray-400 text-sm">حساب تكلفة الشحن تلقائياً</span>
              </div>
            </div>

            {/* Notify Button */}
            <Button
              variant="outline"
              className="border-blue-500/30 text-blue-400 hover:bg-blue-500/10"
              disabled
            >
              <Bell className="h-4 w-4 ml-2" />
              أخبرني عند الإطلاق
            </Button>

            <p className="text-gray-600 text-xs">
              سيتم إطلاق هذه الخدمة في التحديث القادم
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
