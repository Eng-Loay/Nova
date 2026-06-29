'use client';

import { Header } from '@/components/dashboard/header';
import { Card, CardContent } from '@/components/ui/card';
import { Volume2 } from 'lucide-react';
import { useLanguageStore } from '@/stores/language.store';

export default function VoiceClonePage() {
  const { language } = useLanguageStore();

  return (
    <div className="flex flex-col h-full">
      <Header
        title={language === 'ar' ? 'استنساخ الصوت' : 'Voice Clone'}
        description={
          language === 'ar'
            ? 'قريباً - ميزة استنساخ الصوت قيد التطوير'
            : 'Coming Soon - Voice cloning feature under development'
        }
      />

      <div className="flex-1 overflow-y-auto p-6">
        <div className="max-w-4xl mx-auto space-y-6">
          {/* Coming Soon Card */}
          <Card className="border-blue-500/50 bg-gradient-to-br from-blue-950/50 to-purple-950/50">
            <CardContent className="pt-16 pb-16 text-center">
              <div className="flex flex-col items-center gap-8">
                <div className="p-8 rounded-full bg-blue-500/20 border-2 border-blue-500/30 animate-pulse">
                  <Volume2 className="h-20 w-20 text-blue-400" />
                </div>
                <div className="space-y-4">
                  <h2 className="text-4xl font-bold text-white">
                    {language === 'ar' ? 'قريباً' : 'Coming Soon'}
                  </h2>
                  <p className="text-xl text-gray-300 max-w-lg mx-auto">
                    {language === 'ar'
                      ? 'ميزة استنساخ الصوت قيد التطوير حالياً. سيتم إتاحتها قريباً!'
                      : 'Voice cloning feature is currently under development. It will be available soon!'}
                  </p>
                  <div className="mt-8 p-6 rounded-lg bg-blue-500/10 border border-blue-500/20 backdrop-blur-sm">
                    <p className="text-base text-blue-300 leading-relaxed">
                      {language === 'ar' ? (
                        <>
                          💡 <strong>ملاحظة مهمة:</strong> البوت يدعم الردود الصوتية تلقائياً عند طلب العميل!
                          <br />
                          <br />
                          عندما يقول العميل: <strong>"مش بعرف أقرأ"</strong> أو <strong>"كلمني بصوت"</strong> أو أي طلب صوتي،
                          <br />
                          سيتم تلقائياً توليد رد صوتي واقعي باستخدام <strong>OpenAI TTS</strong> الذي يدعم اللغة العربية بشكل ممتاز.
                        </>
                      ) : (
                        <>
                          💡 <strong>Important Note:</strong> The bot automatically supports voice replies when requested!
                          <br />
                          <br />
                          When a customer says: <strong>"I cannot read"</strong> or <strong>"speak to me"</strong> or any voice request,
                          <br />
                          a realistic voice reply will be automatically generated using <strong>OpenAI TTS</strong> which has excellent Arabic support.
                        </>
                      )}
                    </p>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
