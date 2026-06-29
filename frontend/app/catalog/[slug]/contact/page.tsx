'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';
import { 
  Phone, 
  Mail, 
  MapPin, 
  MessageCircle,
  Clock,
  Globe,
  Sun,
  Moon,
  ArrowRight,
  ArrowLeft,
  Send,
  Facebook,
  Instagram,
  Twitter,
  CheckCircle,
  Loader2,
} from 'lucide-react';
import { AIChatbot } from '@/components/website/ai-chatbot';
import Preloader from '@/components/website/preloader';
import SuspendedPage from '@/components/website/suspended-page';

interface Store {
  name: string;
  logo: string;
  phone: string;
  address: string;
  email: string;
  website: string;
  whatsappNumber: string;
  slug: string;
}

interface WebsiteSettings {
  primaryColor: string;
  secondaryColor: string;
  accentColor?: string;
  themeMode: string;
  contactPhone?: string;
  contactEmail?: string;
  contactAddress?: string;
  workingHoursAr?: string;
  workingHoursEn?: string;
  socialLinks?: { facebook?: string; instagram?: string; twitter?: string };
  footerTextAr?: string;
  footerTextEn?: string;
}

export default function ContactPage() {
  const params = useParams();
  const slug = params?.slug as string;
  
  const [loading, setLoading] = useState(true);
  const [store, setStore] = useState<Store | null>(null);
  const [websiteSettings, setWebsiteSettings] = useState<WebsiteSettings | null>(null);
  const [isDark, setIsDark] = useState(true);
  const [lang, setLang] = useState<'ar' | 'en'>('ar');
  const [subscriptionStatus, setSubscriptionStatus] = useState<string>('active');
  const [formData, setFormData] = useState({ name: '', email: '', phone: '', message: '' });
  const [formSubmitting, setFormSubmitting] = useState(false);
  const [formSuccess, setFormSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://workflow.anmka.com/chatbot-api';
  
  // Get colors from settings or defaults
  const primaryColor = websiteSettings?.primaryColor || '#10B981';
  const secondaryColor = websiteSettings?.secondaryColor || '#3B82F6';

  useEffect(() => {
    const fetchData = async () => {
      try {
        // Fetch website settings
        const settingsResponse = await fetch(`${API_URL}/api/v1/website/public/${slug}`);
        const settingsData = await settingsResponse.json();
        
        if (settingsData.success) {
          if (settingsData.data?.subscriptionStatus) {
            setSubscriptionStatus(settingsData.data.subscriptionStatus);
          }
          
          if (settingsData.data?.settings) {
            setWebsiteSettings(settingsData.data.settings);
            
            const themeMode = settingsData.data.settings.themeMode || 'dark';
            if (themeMode === 'light') {
              setIsDark(false);
            } else if (themeMode === 'auto') {
              const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
              setIsDark(prefersDark);
            }
            
            const savedLang = localStorage.getItem('website-lang');
            if (savedLang === 'en' || savedLang === 'ar') {
              setLang(savedLang);
            }
          }
        }
        
        // Fetch store info
        const storeResponse = await fetch(`${API_URL}/api/v1/products/public/${slug}`);
        const storeData = await storeResponse.json();
        
        if (storeData.success) {
          setStore(storeData.data.store);
        } else {
          setError(storeData.error?.message || 'المتجر غير موجود');
        }
      } catch (err) {
        setError('فشل في تحميل البيانات');
      } finally {
        setLoading(false);
      }
    };
    
    if (slug) fetchData();
  }, [slug, API_URL]);
  
  const toggleLanguage = () => {
    const newLang = lang === 'ar' ? 'en' : 'ar';
    setLang(newLang);
    localStorage.setItem('website-lang', newLang);
  };
  
  const toggleTheme = () => {
    setIsDark(!isDark);
    localStorage.setItem('website-theme', isDark ? 'light' : 'dark');
  };
  
  const getImageUrl = (image: string) => {
    if (!image) return '/logo.png';
    if (image.startsWith('http')) return image;
    return `${API_URL}${image.startsWith('/') ? '' : '/'}${image}`;
  };

  const getWhatsAppLink = (message: string) => {
    const phone = store?.whatsappNumber?.replace(/[^0-9]/g, '');
    return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormSubmitting(true);
    
    // Simulate form submission - in reality, you'd send this to an API
    setTimeout(() => {
      setFormSubmitting(false);
      setFormSuccess(true);
      setFormData({ name: '', email: '', phone: '', message: '' });
      
      setTimeout(() => setFormSuccess(false), 5000);
    }, 1000);
  };

  // Check subscription status
  if (['trial_expired', 'subscription_expired', 'inactive'].includes(subscriptionStatus)) {
    return (
      <SuspendedPage 
        companyName={store?.name} 
        companyLogo={store?.logo ? getImageUrl(store.logo) : undefined}
        status={subscriptionStatus as 'trial_expired' | 'subscription_expired' | 'inactive'}
      />
    );
  }
  
  if (loading) {
    return <Preloader primaryColor={primaryColor} secondaryColor={secondaryColor} brandName={store?.name} logo={store?.logo} />;
  }
  
  if (error) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-950 flex items-center justify-center p-4">
        <div className="bg-slate-900/80 backdrop-blur-xl border border-slate-700/50 rounded-3xl p-8 max-w-md text-center shadow-2xl">
          <h2 className="text-2xl font-bold text-white mb-3 font-cairo">خطأ</h2>
          <p className="text-gray-400 font-cairo">{error}</p>
        </div>
      </div>
    );
  }
  
  // Dynamic theme classes
  const bgGradient = isDark 
    ? 'from-slate-950 via-indigo-950 to-slate-950' 
    : 'from-gray-50 via-white to-gray-100';
  const headerBg = isDark ? 'bg-slate-900/70 border-white/10' : 'bg-white/80 border-gray-200';
  const textColor = isDark ? 'text-white' : 'text-gray-900';
  const textMuted = isDark ? 'text-gray-400' : 'text-gray-600';
  const cardBg = isDark ? 'bg-slate-900/50 border-slate-700/50' : 'bg-white border-gray-200';
  const inputBg = isDark ? 'bg-slate-800/50 border-slate-700' : 'bg-gray-50 border-gray-300';

  // Get contact info from website settings or store
  const contactPhone = websiteSettings?.contactPhone || store?.phone;
  const contactEmail = websiteSettings?.contactEmail || store?.email;
  const contactAddress = websiteSettings?.contactAddress || store?.address;
  const workingHours = lang === 'ar' 
    ? (websiteSettings?.workingHoursAr || 'السبت - الخميس: 9 ص - 9 م')
    : (websiteSettings?.workingHoursEn || 'Sat - Thu: 9 AM - 9 PM');

  return (
    <div className={`min-h-screen bg-gradient-to-br ${bgGradient}`} dir={lang === 'ar' ? 'rtl' : 'ltr'}>
      {/* Decorative Background */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-0 left-1/4 w-96 h-96 rounded-full blur-3xl opacity-50" style={{ backgroundColor: `${primaryColor}15` }} />
        <div className="absolute bottom-0 right-1/4 w-96 h-96 rounded-full blur-3xl opacity-50" style={{ backgroundColor: `${secondaryColor}15` }} />
      </div>

      {/* Header */}
      <header className={`sticky top-0 z-50 backdrop-blur-xl ${headerBg} border-b`}>
        <div className="container mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              {store?.logo && (
                <Link href={`/catalog/${slug}`}>
                  <div 
                    className="relative w-12 h-12 rounded-xl overflow-hidden ring-2 shadow-lg cursor-pointer" 
                    style={{ boxShadow: `0 10px 40px ${primaryColor}30`, borderColor: `${primaryColor}50` }}
                  >
                    <Image src={getImageUrl(store.logo)} alt={store.name} fill className="object-cover" />
                  </div>
                </Link>
              )}
              <div>
                <Link href={`/catalog/${slug}`}>
                  <h1 className={`text-xl font-bold ${textColor} font-cairo hover:opacity-80 transition-opacity`}>{store?.name}</h1>
                </Link>
                <p className="text-xs font-cairo" style={{ color: primaryColor }}>
                  {lang === 'ar' ? 'تواصل معنا' : 'Contact Us'}
                </p>
              </div>
            </div>
            
            <div className="flex items-center gap-2">
              <button
                onClick={toggleLanguage}
                className={`p-2.5 rounded-xl ${isDark ? 'bg-slate-800/50 hover:bg-slate-700/50' : 'bg-gray-100 hover:bg-gray-200'} transition-colors`}
              >
                <Globe className={`h-4 w-4 ${textMuted}`} />
              </button>
              
              <button
                onClick={toggleTheme}
                className={`p-2.5 rounded-xl ${isDark ? 'bg-slate-800/50 hover:bg-slate-700/50' : 'bg-gray-100 hover:bg-gray-200'} transition-colors`}
              >
                {isDark ? <Sun className="h-4 w-4 text-yellow-400" /> : <Moon className="h-4 w-4 text-indigo-500" />}
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-8 relative z-10">
        {/* Back Button */}
        <Link
          href={`/catalog/${slug}`}
          className={`inline-flex items-center gap-2 mb-8 ${textMuted} hover:opacity-80 transition-colors font-cairo`}
        >
          {lang === 'ar' ? <ArrowRight className="h-4 w-4" /> : <ArrowLeft className="h-4 w-4" />}
          <span>{lang === 'ar' ? 'العودة للمتجر' : 'Back to Store'}</span>
        </Link>

        {/* Page Title */}
        <div className="text-center mb-12">
          <h1 className={`text-4xl font-bold ${textColor} mb-4 font-cairo`}>
            {lang === 'ar' ? 'تواصل معنا' : 'Contact Us'}
          </h1>
          <p className={`${textMuted} font-cairo max-w-2xl mx-auto`}>
            {lang === 'ar' 
              ? 'نحن هنا لمساعدتك. لا تتردد في التواصل معنا لأي استفسار أو طلب.'
              : 'We are here to help. Feel free to contact us for any questions or requests.'
            }
          </p>
        </div>

        <div className="grid lg:grid-cols-2 gap-8 max-w-6xl mx-auto">
          {/* Contact Info Cards */}
          <div className="space-y-6">
            {/* Phone */}
            {contactPhone && (
              <a
                href={`tel:${contactPhone}`}
                className={`flex items-center gap-4 ${cardBg} backdrop-blur-sm border rounded-2xl p-6 transition-all hover:-translate-y-1`}
                style={{ '--hover-shadow': `0 20px 40px ${primaryColor}15` } as any}
                onMouseEnter={(e) => e.currentTarget.style.boxShadow = `0 20px 40px ${primaryColor}15`}
                onMouseLeave={(e) => e.currentTarget.style.boxShadow = ''}
              >
                <div 
                  className="w-14 h-14 rounded-xl flex items-center justify-center flex-shrink-0"
                  style={{ backgroundColor: `${primaryColor}15` }}
                >
                  <Phone className="h-6 w-6" style={{ color: primaryColor }} />
                </div>
                <div>
                  <h3 className={`font-bold ${textColor} font-cairo mb-1`}>
                    {lang === 'ar' ? 'رقم الهاتف' : 'Phone Number'}
                  </h3>
                  <p className={`${textMuted} font-cairo`} dir="ltr">{contactPhone}</p>
                </div>
              </a>
            )}

            {/* Email */}
            {contactEmail && (
              <a
                href={`mailto:${contactEmail}`}
                className={`flex items-center gap-4 ${cardBg} backdrop-blur-sm border rounded-2xl p-6 transition-all hover:-translate-y-1`}
                onMouseEnter={(e) => e.currentTarget.style.boxShadow = `0 20px 40px ${secondaryColor}15`}
                onMouseLeave={(e) => e.currentTarget.style.boxShadow = ''}
              >
                <div 
                  className="w-14 h-14 rounded-xl flex items-center justify-center flex-shrink-0"
                  style={{ backgroundColor: `${secondaryColor}15` }}
                >
                  <Mail className="h-6 w-6" style={{ color: secondaryColor }} />
                </div>
                <div>
                  <h3 className={`font-bold ${textColor} font-cairo mb-1`}>
                    {lang === 'ar' ? 'البريد الإلكتروني' : 'Email Address'}
                  </h3>
                  <p className={`${textMuted} font-cairo`}>{contactEmail}</p>
                </div>
              </a>
            )}

            {/* Address */}
            {contactAddress && (
              <div className={`flex items-start gap-4 ${cardBg} backdrop-blur-sm border rounded-2xl p-6`}>
                <div 
                  className="w-14 h-14 rounded-xl flex items-center justify-center flex-shrink-0"
                  style={{ backgroundColor: `${primaryColor}15` }}
                >
                  <MapPin className="h-6 w-6" style={{ color: primaryColor }} />
                </div>
                <div>
                  <h3 className={`font-bold ${textColor} font-cairo mb-1`}>
                    {lang === 'ar' ? 'العنوان' : 'Address'}
                  </h3>
                  <p className={`${textMuted} font-cairo`}>{contactAddress}</p>
                </div>
              </div>
            )}

            {/* Working Hours */}
            <div className={`flex items-center gap-4 ${cardBg} backdrop-blur-sm border rounded-2xl p-6`}>
              <div 
                className="w-14 h-14 rounded-xl flex items-center justify-center flex-shrink-0"
                style={{ backgroundColor: `${secondaryColor}15` }}
              >
                <Clock className="h-6 w-6" style={{ color: secondaryColor }} />
              </div>
              <div>
                <h3 className={`font-bold ${textColor} font-cairo mb-1`}>
                  {lang === 'ar' ? 'ساعات العمل' : 'Working Hours'}
                </h3>
                <p className={`${textMuted} font-cairo`}>{workingHours}</p>
              </div>
            </div>

            {/* WhatsApp CTA */}
            {store?.whatsappNumber && (
              <a
                href={getWhatsAppLink(lang === 'ar' ? 'مرحباً، أود الاستفسار' : 'Hello, I would like to inquire')}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-3 w-full py-4 rounded-2xl text-white font-bold transition-all hover:-translate-y-1"
                style={{ 
                  background: '#25D366',
                  boxShadow: '0 10px 30px rgba(37, 211, 102, 0.3)'
                }}
              >
                <MessageCircle className="h-6 w-6" />
                <span className="font-cairo">
                  {lang === 'ar' ? 'تواصل معنا عبر واتساب' : 'Contact us via WhatsApp'}
                </span>
              </a>
            )}

            {/* Social Links */}
            {websiteSettings?.socialLinks && (
              <div className={`${cardBg} backdrop-blur-sm border rounded-2xl p-6`}>
                <h3 className={`font-bold ${textColor} font-cairo mb-4`}>
                  {lang === 'ar' ? 'تابعنا على' : 'Follow us on'}
                </h3>
                <div className="flex items-center gap-3">
                  {websiteSettings.socialLinks.facebook && (
                    <a 
                      href={websiteSettings.socialLinks.facebook}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`w-12 h-12 rounded-xl flex items-center justify-center transition-all hover:-translate-y-1 ${isDark ? 'bg-slate-800 hover:bg-slate-700' : 'bg-gray-100 hover:bg-gray-200'}`}
                    >
                      <Facebook className={`h-5 w-5 ${textMuted}`} />
                    </a>
                  )}
                  {websiteSettings.socialLinks.instagram && (
                    <a 
                      href={websiteSettings.socialLinks.instagram}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`w-12 h-12 rounded-xl flex items-center justify-center transition-all hover:-translate-y-1 ${isDark ? 'bg-slate-800 hover:bg-slate-700' : 'bg-gray-100 hover:bg-gray-200'}`}
                    >
                      <Instagram className={`h-5 w-5 ${textMuted}`} />
                    </a>
                  )}
                  {websiteSettings.socialLinks.twitter && (
                    <a 
                      href={websiteSettings.socialLinks.twitter}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`w-12 h-12 rounded-xl flex items-center justify-center transition-all hover:-translate-y-1 ${isDark ? 'bg-slate-800 hover:bg-slate-700' : 'bg-gray-100 hover:bg-gray-200'}`}
                    >
                      <Twitter className={`h-5 w-5 ${textMuted}`} />
                    </a>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Contact Form */}
          <div className={`${cardBg} backdrop-blur-sm border rounded-3xl p-8`}>
            <h2 className={`text-2xl font-bold ${textColor} mb-6 font-cairo`}>
              {lang === 'ar' ? 'أرسل لنا رسالة' : 'Send us a message'}
            </h2>

            {formSuccess ? (
              <div className="text-center py-12">
                <div 
                  className="w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-6"
                  style={{ backgroundColor: `${primaryColor}20` }}
                >
                  <CheckCircle className="h-10 w-10" style={{ color: primaryColor }} />
                </div>
                <h3 className={`text-xl font-bold ${textColor} mb-3 font-cairo`}>
                  {lang === 'ar' ? 'تم إرسال رسالتك بنجاح!' : 'Message sent successfully!'}
                </h3>
                <p className={`${textMuted} font-cairo`}>
                  {lang === 'ar' ? 'سنتواصل معك في أقرب وقت ممكن.' : 'We will contact you as soon as possible.'}
                </p>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className={`block ${textMuted} mb-2 font-cairo text-sm`}>
                    {lang === 'ar' ? 'الاسم' : 'Name'} *
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className={`w-full px-4 py-3 ${inputBg} border rounded-xl ${textColor} font-cairo focus:outline-none focus:ring-2 transition-all`}
                    style={{ '--tw-ring-color': `${primaryColor}50` } as any}
                    placeholder={lang === 'ar' ? 'أدخل اسمك' : 'Enter your name'}
                  />
                </div>

                <div className="grid md:grid-cols-2 gap-4">
                  <div>
                    <label className={`block ${textMuted} mb-2 font-cairo text-sm`}>
                      {lang === 'ar' ? 'رقم الهاتف' : 'Phone'} *
                    </label>
                    <input
                      type="tel"
                      required
                      value={formData.phone}
                      onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                      className={`w-full px-4 py-3 ${inputBg} border rounded-xl ${textColor} font-cairo focus:outline-none focus:ring-2 transition-all`}
                      style={{ '--tw-ring-color': `${primaryColor}50` } as any}
                      placeholder="01xxxxxxxxx"
                    />
                  </div>
                  <div>
                    <label className={`block ${textMuted} mb-2 font-cairo text-sm`}>
                      {lang === 'ar' ? 'البريد الإلكتروني' : 'Email'}
                    </label>
                    <input
                      type="email"
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      className={`w-full px-4 py-3 ${inputBg} border rounded-xl ${textColor} font-cairo focus:outline-none focus:ring-2 transition-all`}
                      style={{ '--tw-ring-color': `${primaryColor}50` } as any}
                      placeholder={lang === 'ar' ? 'example@email.com' : 'example@email.com'}
                    />
                  </div>
                </div>

                <div>
                  <label className={`block ${textMuted} mb-2 font-cairo text-sm`}>
                    {lang === 'ar' ? 'الرسالة' : 'Message'} *
                  </label>
                  <textarea
                    required
                    rows={5}
                    value={formData.message}
                    onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                    className={`w-full px-4 py-3 ${inputBg} border rounded-xl ${textColor} font-cairo focus:outline-none focus:ring-2 transition-all resize-none`}
                    style={{ '--tw-ring-color': `${primaryColor}50` } as any}
                    placeholder={lang === 'ar' ? 'اكتب رسالتك هنا...' : 'Write your message here...'}
                  />
                </div>

                <button
                  type="submit"
                  disabled={formSubmitting}
                  className="w-full flex items-center justify-center gap-3 py-4 rounded-2xl text-white font-bold transition-all hover:-translate-y-1 disabled:opacity-50 disabled:hover:translate-y-0"
                  style={{ 
                    background: `linear-gradient(135deg, ${primaryColor} 0%, ${secondaryColor} 100%)`,
                    boxShadow: `0 10px 30px ${primaryColor}40`
                  }}
                >
                  {formSubmitting ? (
                    <>
                      <Loader2 className="h-5 w-5 animate-spin" />
                      <span className="font-cairo">{lang === 'ar' ? 'جاري الإرسال...' : 'Sending...'}</span>
                    </>
                  ) : (
                    <>
                      <Send className="h-5 w-5" />
                      <span className="font-cairo">{lang === 'ar' ? 'إرسال الرسالة' : 'Send Message'}</span>
                    </>
                  )}
                </button>
              </form>
            )}
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className={`mt-16 border-t ${isDark ? 'border-white/10 bg-slate-900/50' : 'border-gray-200 bg-white/50'} backdrop-blur-xl relative z-10`}>
        <div className="container mx-auto px-4 py-8">
          <div className="flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              {store?.logo && (
                <div className={`relative w-10 h-10 rounded-lg overflow-hidden ring-2 ${isDark ? 'ring-slate-700' : 'ring-gray-200'}`}>
                  <Image src={getImageUrl(store.logo)} alt={store.name} fill className="object-cover" />
                </div>
              )}
              <span className={`${textColor} font-bold font-cairo`}>{store?.name}</span>
            </div>
            <p className={`${textMuted} text-sm font-cairo`}>
              {lang === 'ar' ? 'مدعوم بواسطة' : 'Powered by'}{' '}
              <span className="font-semibold" style={{ color: primaryColor }}>Anmka</span>
            </p>
          </div>
        </div>
      </footer>

      {/* AI Chatbot */}
      {store && (
        <AIChatbot
          companySlug={slug}
          companyName={store.name}
          companyLogo={store.logo}
          primaryColor={primaryColor}
          secondaryColor={secondaryColor}
        />
      )}
    </div>
  );
}

