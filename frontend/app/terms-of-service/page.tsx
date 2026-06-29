'use client';

import Link from 'next/link';
import Image from 'next/image';
import { ArrowRight } from 'lucide-react';

export default function TermsOfServicePage() {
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
          <h1 className="text-3xl md:text-4xl font-bold text-white mb-8">شروط الخدمة</h1>
          <p className="text-gray-400 mb-8">آخر تحديث: ديسمبر 2024</p>

          <div className="space-y-8 text-gray-300">
            <section>
              <h2 className="text-xl font-bold text-white mb-4">1. قبول الشروط</h2>
              <p className="leading-relaxed">
                باستخدامك لخدمات Anmka، فإنك توافق على الالتزام بهذه الشروط والأحكام. إذا كنت لا توافق على أي جزء من هذه الشروط، يرجى عدم استخدام خدماتنا.
              </p>
            </section>

            <section>
              <h2 className="text-xl font-bold text-white mb-4">2. وصف الخدمة</h2>
              <p className="leading-relaxed">
                توفر Anmka منصة شات بوت ذكية تعمل بالذكاء الاصطناعي لأتمتة محادثات العملاء عبر قنوات متعددة بما في ذلك واتساب وفيسبوك ماسنجر وانستجرام.
              </p>
            </section>

            <section>
              <h2 className="text-xl font-bold text-white mb-4">3. التسجيل والحساب</h2>
              <ul className="list-disc list-inside space-y-2 mr-4">
                <li>يجب أن تكون 18 عامًا أو أكثر لاستخدام خدماتنا</li>
                <li>يجب تقديم معلومات دقيقة وكاملة عند التسجيل</li>
                <li>أنت مسؤول عن الحفاظ على سرية حسابك وكلمة المرور</li>
                <li>أنت مسؤول عن جميع الأنشطة التي تتم تحت حسابك</li>
              </ul>
            </section>

            <section>
              <h2 className="text-xl font-bold text-white mb-4">4. الاستخدام المقبول</h2>
              <p className="leading-relaxed mb-2">توافق على عدم استخدام الخدمة من أجل:</p>
              <ul className="list-disc list-inside space-y-2 mr-4">
                <li>إرسال رسائل مزعجة (spam) أو محتوى غير مرغوب فيه</li>
                <li>انتهاك حقوق الملكية الفكرية</li>
                <li>نشر محتوى غير قانوني أو ضار</li>
                <li>محاولة اختراق أو تعطيل الخدمة</li>
                <li>انتحال هوية أي شخص أو كيان</li>
                <li>جمع بيانات المستخدمين بدون إذن</li>
              </ul>
            </section>

            <section>
              <h2 className="text-xl font-bold text-white mb-4">5. الاشتراكات والدفع</h2>
              <ul className="list-disc list-inside space-y-2 mr-4">
                <li>تتوفر فترة تجريبية مجانية للمستخدمين الجدد</li>
                <li>الاشتراكات تتجدد تلقائيًا ما لم يتم إلغاؤها</li>
                <li>الأسعار قابلة للتغيير مع إشعار مسبق</li>
                <li>لا يتم استرداد المبالغ المدفوعة إلا في حالات استثنائية</li>
              </ul>
            </section>

            <section>
              <h2 className="text-xl font-bold text-white mb-4">6. الملكية الفكرية</h2>
              <p className="leading-relaxed">
                جميع حقوق الملكية الفكرية في الخدمة ومحتواها (باستثناء محتوى المستخدم) مملوكة لـ Anmka. يُمنح المستخدمون ترخيصًا محدودًا وغير حصري لاستخدام الخدمة وفقًا لهذه الشروط.
              </p>
            </section>

            <section>
              <h2 className="text-xl font-bold text-white mb-4">7. محتوى المستخدم</h2>
              <ul className="list-disc list-inside space-y-2 mr-4">
                <li>تحتفظ بملكية المحتوى الذي تنشئه</li>
                <li>تمنح Anmka ترخيصًا لاستخدام محتواك لتقديم الخدمة</li>
                <li>أنت مسؤول عن المحتوى الذي تنشره</li>
              </ul>
            </section>

            <section>
              <h2 className="text-xl font-bold text-white mb-4">8. إخلاء المسؤولية</h2>
              <p className="leading-relaxed">
                تُقدم الخدمة "كما هي" دون أي ضمانات صريحة أو ضمنية. لا نضمن أن الخدمة ستكون خالية من الأخطاء أو متاحة دائمًا.
              </p>
            </section>

            <section>
              <h2 className="text-xl font-bold text-white mb-4">9. حدود المسؤولية</h2>
              <p className="leading-relaxed">
                لن تكون Anmka مسؤولة عن أي أضرار غير مباشرة أو عرضية أو خاصة أو تبعية ناتجة عن استخدام أو عدم القدرة على استخدام الخدمة.
              </p>
            </section>

            <section>
              <h2 className="text-xl font-bold text-white mb-4">10. إنهاء الخدمة</h2>
              <p className="leading-relaxed">
                يحق لنا تعليق أو إنهاء حسابك في أي وقت إذا انتهكت هذه الشروط. يمكنك إلغاء حسابك في أي وقت من خلال إعدادات الحساب.
              </p>
            </section>

            <section>
              <h2 className="text-xl font-bold text-white mb-4">11. التعديلات</h2>
              <p className="leading-relaxed">
                نحتفظ بالحق في تعديل هذه الشروط في أي وقت. سنخطرك بأي تغييرات جوهرية عبر البريد الإلكتروني أو إشعار على الموقع.
              </p>
            </section>

            <section>
              <h2 className="text-xl font-bold text-white mb-4">12. القانون الحاكم</h2>
              <p className="leading-relaxed">
                تخضع هذه الشروط لقوانين جمهورية مصر العربية وتُفسر وفقًا لها.
              </p>
            </section>

            <section>
              <h2 className="text-xl font-bold text-white mb-4">13. التواصل معنا</h2>
              <p className="leading-relaxed">
                إذا كان لديك أي أسئلة حول شروط الخدمة، يرجى التواصل معنا على:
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

