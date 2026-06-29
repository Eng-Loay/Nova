import { MetadataRoute } from 'next';

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = 'https://workflow.anmka.com';
  const currentDate = new Date().toISOString();

  // Core Pages - High Priority
  const corePages: MetadataRoute.Sitemap = [
    {
      url: baseUrl,
      lastModified: currentDate,
      changeFrequency: 'daily',
      priority: 1.0,
    },
    // Brand Pages - IMPORTANT for SEO
    {
      url: `${baseUrl}/anmka`,
      lastModified: currentDate,
      changeFrequency: 'daily',
      priority: 1.0,
    },
    {
      url: `${baseUrl}/anmka-ai`,
      lastModified: currentDate,
      changeFrequency: 'daily',
      priority: 1.0,
    },
    {
      url: `${baseUrl}/أنمكا`,
      lastModified: currentDate,
      changeFrequency: 'daily',
      priority: 1.0,
    },
    {
      url: `${baseUrl}/أنمكا-ai`,
      lastModified: currentDate,
      changeFrequency: 'daily',
      priority: 1.0,
    },
    {
      url: `${baseUrl}/auth/login`,
      lastModified: currentDate,
      changeFrequency: 'monthly',
      priority: 0.8,
    },
    {
      url: `${baseUrl}/auth/register`,
      lastModified: currentDate,
      changeFrequency: 'monthly',
      priority: 0.9,
    },
  ];

  // English SEO Landing Pages - AI & Chatbot Keywords
  const englishSeoPages: MetadataRoute.Sitemap = [
    // Primary AI Keywords
    { url: `${baseUrl}/ai-chatbot`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.95 },
    { url: `${baseUrl}/artificial-intelligence-chatbot`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${baseUrl}/ai-customer-service`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${baseUrl}/ai-sales-bot`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${baseUrl}/conversational-ai`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.9 },
    
    // Platform Keywords
    { url: `${baseUrl}/whatsapp-chatbot`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.95 },
    { url: `${baseUrl}/whatsapp-bot`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${baseUrl}/whatsapp-automation`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${baseUrl}/whatsapp-business-bot`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${baseUrl}/facebook-chatbot`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.95 },
    { url: `${baseUrl}/facebook-messenger-bot`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${baseUrl}/messenger-automation`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${baseUrl}/instagram-chatbot`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.85 },
    
    // Technology Keywords
    { url: `${baseUrl}/gpt-chatbot`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${baseUrl}/openai-chatbot`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${baseUrl}/chatgpt-for-business`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${baseUrl}/nlp-chatbot`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.85 },
    { url: `${baseUrl}/machine-learning-chatbot`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.85 },
    
    // Business Use Cases
    { url: `${baseUrl}/customer-service-automation`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${baseUrl}/sales-automation`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${baseUrl}/lead-generation-bot`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.85 },
    { url: `${baseUrl}/ecommerce-chatbot`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${baseUrl}/order-management-bot`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.85 },
    { url: `${baseUrl}/automated-customer-support`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${baseUrl}/24-7-chatbot`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.85 },
    
    // Industry Specific
    { url: `${baseUrl}/restaurant-chatbot`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${baseUrl}/retail-chatbot`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${baseUrl}/healthcare-chatbot`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${baseUrl}/real-estate-chatbot`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${baseUrl}/hotel-chatbot`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${baseUrl}/travel-chatbot`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.8 },
    
    // Feature Keywords
    { url: `${baseUrl}/no-code-chatbot`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.85 },
    { url: `${baseUrl}/chatbot-builder`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${baseUrl}/chatbot-platform`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${baseUrl}/multilingual-chatbot`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.85 },
    { url: `${baseUrl}/arabic-chatbot`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${baseUrl}/voice-chatbot`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.85 },
    
    // Location Based - English
    { url: `${baseUrl}/ai-chatbot-egypt`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.85 },
    { url: `${baseUrl}/ai-chatbot-saudi-arabia`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.85 },
    { url: `${baseUrl}/ai-chatbot-uae`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.85 },
    { url: `${baseUrl}/ai-chatbot-middle-east`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.85 },
    { url: `${baseUrl}/ai-chatbot-arab-world`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.85 },
  ];

  // Arabic SEO Landing Pages - كلمات مفتاحية عربية
  const arabicSeoPages: MetadataRoute.Sitemap = [
    // كلمات رئيسية - ذكاء اصطناعي وشات بوت
    { url: `${baseUrl}/شات-بوت`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.95 },
    { url: `${baseUrl}/ذكاء-اصطناعي`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.95 },
    { url: `${baseUrl}/روبوت-دردشة`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${baseUrl}/بوت-ذكي`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${baseUrl}/مساعد-ذكي`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${baseUrl}/موظف-ذكي`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${baseUrl}/موظف-ai`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.9 },
    
    // منصات التواصل
    { url: `${baseUrl}/بوت-واتساب`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.95 },
    { url: `${baseUrl}/شات-بوت-واتساب`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${baseUrl}/رد-آلي-واتساب`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${baseUrl}/بوت-فيسبوك`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.95 },
    { url: `${baseUrl}/شات-بوت-فيسبوك`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${baseUrl}/رد-آلي-فيسبوك`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${baseUrl}/بوت-انستجرام`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.85 },
    { url: `${baseUrl}/بوت-ماسنجر`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.85 },
    
    // استخدامات الأعمال
    { url: `${baseUrl}/خدمة-عملاء-آلية`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${baseUrl}/اتمتة-خدمة-العملاء`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${baseUrl}/بوت-مبيعات`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${baseUrl}/اتمتة-المبيعات`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${baseUrl}/بوت-طلبات`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${baseUrl}/بوت-اوردرات`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${baseUrl}/بوت-تجارة-الكترونية`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.85 },
    
    // مصطلحات مصرية
    { url: `${baseUrl}/بوت-بيتكلم-مصري`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${baseUrl}/شات-بوت-مصري`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${baseUrl}/بوت-عربي`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${baseUrl}/رد-آلي-بالمصري`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.85 },
    { url: `${baseUrl}/موظف-الكتروني`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.85 },
    
    // صناعات محددة
    { url: `${baseUrl}/بوت-مطاعم`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${baseUrl}/بوت-متاجر`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${baseUrl}/بوت-عقارات`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${baseUrl}/بوت-فنادق`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${baseUrl}/بوت-سياحة`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${baseUrl}/بوت-تعليم`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${baseUrl}/بوت-صحة`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.8 },
    
    // مميزات
    { url: `${baseUrl}/بوت-صوتي`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.85 },
    { url: `${baseUrl}/بوت-متعدد-اللغات`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.85 },
    { url: `${baseUrl}/بوت-حجز-مواعيد`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${baseUrl}/بوت-اسئلة-شائعة`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${baseUrl}/بوت-24-ساعة`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.85 },
    
    // مواقع جغرافية
    { url: `${baseUrl}/شات-بوت-مصر`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.85 },
    { url: `${baseUrl}/بوت-السعودية`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.85 },
    { url: `${baseUrl}/بوت-الامارات`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.85 },
    { url: `${baseUrl}/بوت-الخليج`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.85 },
    { url: `${baseUrl}/بوت-الكويت`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${baseUrl}/بوت-قطر`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${baseUrl}/بوت-البحرين`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${baseUrl}/بوت-عمان`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${baseUrl}/بوت-الاردن`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${baseUrl}/بوت-لبنان`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.8 },
  ];

  // Comparison Pages - مقارنات
  const comparisonPages: MetadataRoute.Sitemap = [
    { url: `${baseUrl}/alternatives/chatgpt-alternative`, lastModified: currentDate, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${baseUrl}/alternatives/manychat-alternative`, lastModified: currentDate, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${baseUrl}/alternatives/intercom-alternative`, lastModified: currentDate, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${baseUrl}/alternatives/zendesk-alternative`, lastModified: currentDate, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${baseUrl}/alternatives/drift-alternative`, lastModified: currentDate, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${baseUrl}/بدائل/بديل-شات-جي-بي-تي`, lastModified: currentDate, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${baseUrl}/بدائل/افضل-بوت-واتساب`, lastModified: currentDate, changeFrequency: 'monthly', priority: 0.8 },
  ];

  // Resource Pages - موارد
  const resourcePages: MetadataRoute.Sitemap = [
    { url: `${baseUrl}/pricing`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${baseUrl}/features`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${baseUrl}/الاسعار`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${baseUrl}/المميزات`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${baseUrl}/how-it-works`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.85 },
    { url: `${baseUrl}/كيف-يعمل`, lastModified: currentDate, changeFrequency: 'weekly', priority: 0.85 },
    { url: `${baseUrl}/contact`, lastModified: currentDate, changeFrequency: 'monthly', priority: 0.7 },
    { url: `${baseUrl}/تواصل-معنا`, lastModified: currentDate, changeFrequency: 'monthly', priority: 0.7 },
  ];

  return [
    ...corePages,
    ...englishSeoPages,
    ...arabicSeoPages,
    ...comparisonPages,
    ...resourcePages,
  ];
}
