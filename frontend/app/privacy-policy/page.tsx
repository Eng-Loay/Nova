'use client';

import Link from 'next/link';
import Image from 'next/image';
import { ArrowRight } from 'lucide-react';

export default function PrivacyPolicyPage() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-blue-950 to-slate-950" dir="rtl">
      {/* Header */}
      <header className="border-b border-white/10 bg-slate-900/50 backdrop-blur-xl sticky top-0 z-50">
        <div className="container mx-auto px-4 py-4 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-3">
            <Image src="/logo.png" alt="Flomers" width={40} height={40} className="rounded-lg" />
            <span className="text-xl font-bold text-white">Anmka</span>
          </Link>
          <Link href="/" className="flex items-center gap-2 text-gray-400 hover:text-white transition-colors">
            <span>العودة للرئيسية</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </header>

      {/* Content */}
      <main className="container mx-auto px-4 py-12 max-w-4xl">
        <div className="bg-slate-900/50 backdrop-blur-xl border border-white/10 rounded-2xl p-8 md:p-12">
          <h1 className="text-3xl md:text-4xl font-bold text-white mb-8">سياسة الخصوصية</h1>
          <p className="text-gray-400 mb-8">آخر تحديث: ديسمبر 2024</p>

          <div className="space-y-8 text-gray-300">
            <section>
              <h2 className="text-xl font-bold text-white mb-4">1. المقدمة</h2>
              <p className="leading-relaxed">
                نحن في Anmka نلتزم بحماية خصوصيتك. توضح سياسة الخصوصية هذه كيفية جمعنا واستخدامنا والكشف عن معلوماتك الشخصية عند استخدامك لخدماتنا.
              </p>
            </section>

            <section>
              <h2 className="text-xl font-bold text-white mb-4">2. المعلومات التي نجمعها</h2>
              <ul className="list-disc list-inside space-y-2 mr-4">
                <li>معلومات الحساب: الاسم، البريد الإلكتروني، رقم الهاتف</li>
                <li>بيانات الاستخدام: كيفية تفاعلك مع خدماتنا</li>
                <li>بيانات المحادثات: الرسائل المرسلة عبر قنوات التواصل المرتبطة</li>
                <li>معلومات الدفع: عند الاشتراك في خدماتنا المدفوعة</li>
              </ul>
            </section>

            <section>
              <h2 className="text-xl font-bold text-white mb-4">3. كيف نستخدم معلوماتك</h2>
              <ul className="list-disc list-inside space-y-2 mr-4">
                <li>تقديم وتحسين خدماتنا</li>
                <li>معالجة الطلبات والمدفوعات</li>
                <li>التواصل معك بشأن حسابك</li>
                <li>تحليل الاستخدام لتحسين تجربة المستخدم</li>
                <li>الامتثال للمتطلبات القانونية</li>
              </ul>
            </section>

            <section>
              <h2 className="text-xl font-bold text-white mb-4">4. مشاركة المعلومات</h2>
              <p className="leading-relaxed">
                لا نبيع معلوماتك الشخصية. قد نشارك بياناتك مع:
              </p>
              <ul className="list-disc list-inside space-y-2 mr-4 mt-2">
                <li>مزودي الخدمات الذين يساعدوننا في تشغيل خدماتنا</li>
                <li>منصات التواصل الاجتماعي (فيسبوك، واتساب، انستجرام) لتقديم خدمات الشات بوت</li>
                <li>السلطات القانونية عند الضرورة</li>
              </ul>
            </section>

            <section>
              <h2 className="text-xl font-bold text-white mb-4">5. أمان البيانات</h2>
              <p className="leading-relaxed">
                نستخدم إجراءات أمنية متقدمة لحماية معلوماتك، بما في ذلك التشفير والتخزين الآمن والوصول المحدود.
              </p>
            </section>

            <section>
              <h2 className="text-xl font-bold text-white mb-4">6. حقوقك</h2>
              <ul className="list-disc list-inside space-y-2 mr-4">
                <li>الوصول إلى بياناتك الشخصية</li>
                <li>تصحيح البيانات غير الدقيقة</li>
                <li>حذف بياناتك</li>
                <li>الاعتراض على معالجة بياناتك</li>
                <li>نقل بياناتك</li>
              </ul>
            </section>

            <section>
              <h2 className="text-xl font-bold text-white mb-4">7. ملفات تعريف الارتباط (Cookies)</h2>
              <p className="leading-relaxed">
                نستخدم ملفات تعريف الارتباط لتحسين تجربتك وتحليل استخدام الموقع. يمكنك التحكم في إعدادات الكوكيز من خلال متصفحك.
              </p>
            </section>

            <section>
              <h2 className="text-xl font-bold text-white mb-4">8. التغييرات على هذه السياسة</h2>
              <p className="leading-relaxed">
                قد نقوم بتحديث سياسة الخصوصية من وقت لآخر. سنخطرك بأي تغييرات جوهرية عبر البريد الإلكتروني أو إشعار على الموقع.
              </p>
            </section>

            <section>
              <h2 className="text-xl font-bold text-white mb-4">9. التواصل معنا</h2>
              <p className="leading-relaxed">
                إذا كان لديك أي أسئلة حول سياسة الخصوصية، يرجى التواصل معنا على:
              </p>
              <ul className="list-none space-y-2 mt-2 mr-4">
                <li>البريد الإلكتروني: <a href="mailto:support@anmka.com" className="text-blue-400 hover:underline">support@anmka.com</a></li>
                <li>واتساب: <a href="https://wa.me/201113988835" className="text-blue-400 hover:underline">+20 111 398 8835</a></li>
              </ul>
            </section>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-white/10 bg-slate-900/50 py-8 mt-12">
        <div className="container mx-auto px-4 text-center text-gray-400">
          <p>© 2024 Anmka. جميع الحقوق محفوظة.</p>
        </div>
      </footer>
    </div>
  );
}

