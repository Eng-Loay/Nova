import { Metadata } from 'next';
import Link from 'next/link';
import Image from 'next/image';
import { notFound } from 'next/navigation';

// SEO Data for all landing pages
const seoData: Record<string, {
  title: string;
  titleAr: string;
  description: string;
  descriptionAr: string;
  h1: string;
  h1Ar: string;
  keywords: string[];
  isArabic: boolean;
}> = {
  // === Brand Pages - Anmka & Anmka AI ===
  'anmka': {
    title: 'Anmka - AI Chatbot Platform | منصة أنمكا للذكاء الاصطناعي',
    titleAr: 'أنمكا - منصة شات بوت ذكاء اصطناعي | Anmka AI Platform',
    description: 'Anmka is the leading AI chatbot platform in the Middle East. Build powerful chatbots for WhatsApp, Facebook, and Telegram. Automate customer service, sales, and orders 24/7. Free trial available!',
    descriptionAr: 'أنمكا هي منصة شات بوت الذكاء الاصطناعي الرائدة في الشرق الأوسط. ابني روبوتات ذكية للواتساب والفيسبوك والتيلجرام. أتمتة خدمة العملاء والمبيعات والطلبات 24 ساعة. تجربة مجانية!',
    h1: 'Anmka - AI Chatbot Platform',
    h1Ar: 'أنمكا - منصة شات بوت الذكاء الاصطناعي',
    keywords: ['Anmka', 'Anmka AI', 'Anmka chatbot', 'Anmka platform', 'أنمكا', 'أنمكا AI', 'workflow.anmka.com', 'anmka.com', 'Anmka Egypt', 'أنمكا مصر'],
    isArabic: false,
  },
  'anmka-ai': {
    title: 'Anmka AI - Artificial Intelligence Chatbot Platform | أنمكا AI',
    titleAr: 'أنمكا AI - منصة الذكاء الاصطناعي للدردشة | Anmka AI',
    description: 'Anmka AI provides cutting-edge artificial intelligence chatbot solutions. GPT-powered, multilingual, voice-enabled chatbots for WhatsApp, Facebook, and Telegram. Start your free trial today!',
    descriptionAr: 'أنمكا AI توفر حلول شات بوت متقدمة بالذكاء الاصطناعي. روبوتات مدعومة بـ GPT، متعددة اللغات، مع دعم الصوت للواتساب والفيسبوك والتيلجرام. ابدأ تجربتك المجانية اليوم!',
    h1: 'Anmka AI - Artificial Intelligence Chatbot Platform',
    h1Ar: 'أنمكا AI - منصة الذكاء الاصطناعي للدردشة',
    keywords: ['Anmka AI', 'Anmka artificial intelligence', 'Anmka GPT', 'Anmka OpenAI', 'أنمكا AI', 'أنمكا ذكاء اصطناعي', 'Anmka chatbot AI'],
    isArabic: false,
  },
  'أنمكا': {
    title: 'أنمكا - منصة شات بوت الذكاء الاصطناعي | Anmka Platform',
    titleAr: 'أنمكا - منصة شات بوت ذكاء اصطناعي',
    description: 'أنمكا هي منصة شات بوت الذكاء الاصطناعي الرائدة. ابني روبوتات ذكية للواتساب والفيسبوك والتيلجرام. أتمتة خدمة العملاء والمبيعات والطلبات.',
    descriptionAr: 'أنمكا - منصة شات بوت ذكاء اصطناعي متقدمة. روبوتات ذكية للواتساب والفيسبوك والتيلجرام. أتمتة كاملة لخدمة العملاء والمبيعات.',
    h1: 'أنمكا - منصة شات بوت الذكاء الاصطناعي',
    h1Ar: 'أنمكا - منصة شات بوت ذكاء اصطناعي',
    keywords: ['أنمكا', 'أنمكا AI', 'أنمكا شات بوت', 'أنمكا مصر', 'workflow.anmka.com', 'Anmka', 'Anmka platform'],
    isArabic: true,
  },
  'أنمكا-ai': {
    title: 'أنمكا AI - منصة الذكاء الاصطناعي | Anmka AI Platform',
    titleAr: 'أنمكا AI - منصة ذكاء اصطناعي للدردشة',
    description: 'أنمكا AI - حلول شات بوت متقدمة بالذكاء الاصطناعي. روبوتات GPT، متعددة اللغات، مع دعم الصوت. ابدأ تجربتك المجانية!',
    descriptionAr: 'أنمكا AI توفر حلول شات بوت متقدمة بالذكاء الاصطناعي. روبوتات مدعومة بـ GPT، متعددة اللغات، مع دعم الصوت.',
    h1: 'أنمكا AI - منصة الذكاء الاصطناعي',
    h1Ar: 'أنمكا AI - منصة ذكاء اصطناعي',
    keywords: ['أنمكا AI', 'أنمكا ذكاء اصطناعي', 'أنمكا GPT', 'Anmka AI', 'Anmka artificial intelligence'],
    isArabic: true,
  },
  // === English SEO Pages - AI & Chatbot ===
  'ai-chatbot': {
    title: 'AI Chatbot | Best Artificial Intelligence Chatbot Platform',
    titleAr: 'شات بوت ذكاء اصطناعي | أفضل منصة شات بوت AI',
    description: 'Build powerful AI chatbots for your business. Automate customer support, sales, and orders with artificial intelligence. WhatsApp & Facebook integration. Free trial!',
    descriptionAr: 'ابني شات بوت ذكي لعملك. أتمتة خدمة العملاء والمبيعات والطلبات بالذكاء الاصطناعي. تكامل مع واتساب وفيسبوك. تجربة مجانية!',
    h1: 'AI Chatbot - Automate Your Business with Artificial Intelligence',
    h1Ar: 'شات بوت ذكاء اصطناعي - أتمت عملك بالذكاء الاصطناعي',
    keywords: ['ai chatbot', 'artificial intelligence chatbot', 'AI bot', 'smart chatbot', 'automated chatbot'],
    isArabic: false,
  },
  'whatsapp-chatbot': {
    title: 'WhatsApp Chatbot | AI Bot for WhatsApp Business',
    titleAr: 'شات بوت واتساب | بوت ذكي للواتساب بيزنس',
    description: 'Create AI-powered WhatsApp chatbot for automated customer service & sales. Respond 24/7, take orders, send catalogs. Works with WhatsApp Business API.',
    descriptionAr: 'إنشاء شات بوت واتساب بالذكاء الاصطناعي لخدمة العملاء والمبيعات التلقائية. رد 24 ساعة، أخذ الطلبات، إرسال الكتالوج.',
    h1: 'WhatsApp Chatbot - AI-Powered Automation for WhatsApp Business',
    h1Ar: 'شات بوت واتساب - أتمتة ذكية للواتساب بيزنس',
    keywords: ['whatsapp chatbot', 'whatsapp bot', 'whatsapp automation', 'whatsapp business bot', 'whatsapp ai'],
    isArabic: false,
  },
  'facebook-chatbot': {
    title: 'Facebook Chatbot | AI Messenger Bot for Business',
    titleAr: 'شات بوت فيسبوك | بوت ماسنجر ذكي للأعمال',
    description: 'Build AI chatbot for Facebook Messenger. Automate responses, generate leads, and sell products 24/7. Easy integration with Facebook Business Page.',
    descriptionAr: 'ابني شات بوت لفيسبوك ماسنجر. ردود تلقائية، توليد عملاء محتملين، وبيع المنتجات 24 ساعة.',
    h1: 'Facebook Chatbot - Messenger Automation with AI',
    h1Ar: 'شات بوت فيسبوك - أتمتة ماسنجر بالذكاء الاصطناعي',
    keywords: ['facebook chatbot', 'messenger bot', 'facebook automation', 'messenger ai', 'facebook business bot'],
    isArabic: false,
  },
  'customer-service-automation': {
    title: 'Customer Service Automation | AI-Powered Support Bot',
    titleAr: 'أتمتة خدمة العملاء | بوت دعم بالذكاء الاصطناعي',
    description: 'Automate customer service with AI chatbot. Handle inquiries 24/7, reduce response time by 90%, improve customer satisfaction. Works on WhatsApp & Facebook.',
    descriptionAr: 'أتمتة خدمة العملاء بشات بوت ذكي. رد على الاستفسارات 24 ساعة، قلل وقت الرد 90%، زيادة رضا العملاء.',
    h1: 'Customer Service Automation - AI Support That Never Sleeps',
    h1Ar: 'أتمتة خدمة العملاء - دعم ذكي لا ينام',
    keywords: ['customer service automation', 'automated support', 'ai customer service', 'support bot', '24/7 support'],
    isArabic: false,
  },
  'sales-automation': {
    title: 'Sales Automation | AI Sales Bot for WhatsApp & Facebook',
    titleAr: 'أتمتة المبيعات | بوت مبيعات ذكي للواتساب والفيسبوك',
    description: 'Automate your sales with AI chatbot. Show products, answer questions, take orders automatically. Increase sales by 40% with 24/7 AI sales assistant.',
    descriptionAr: 'أتمت مبيعاتك بشات بوت ذكي. عرض المنتجات، الرد على الأسئلة، أخذ الطلبات تلقائياً. زيادة المبيعات 40%.',
    h1: 'Sales Automation - AI Bot That Sells While You Sleep',
    h1Ar: 'أتمتة المبيعات - بوت يبيع وأنت نايم',
    keywords: ['sales automation', 'ai sales bot', 'automated selling', 'sales chatbot', 'ecommerce bot'],
    isArabic: false,
  },
  'ecommerce-chatbot': {
    title: 'Ecommerce Chatbot | AI Bot for Online Stores',
    titleAr: 'شات بوت التجارة الإلكترونية | بوت للمتاجر الإلكترونية',
    description: 'AI chatbot for ecommerce stores. Product recommendations, order tracking, automated customer support. Integrates with WhatsApp, Facebook & your website.',
    descriptionAr: 'شات بوت ذكي للمتاجر الإلكترونية. توصيات المنتجات، تتبع الطلبات، دعم العملاء التلقائي.',
    h1: 'Ecommerce Chatbot - Boost Your Online Store Sales with AI',
    h1Ar: 'شات بوت التجارة الإلكترونية - زيادة مبيعات متجرك بالذكاء الاصطناعي',
    keywords: ['ecommerce chatbot', 'online store bot', 'shopping assistant', 'product recommendation bot', 'order bot'],
    isArabic: false,
  },
  'gpt-chatbot': {
    title: 'GPT Chatbot | ChatGPT-Powered Business Bot',
    titleAr: 'شات بوت GPT | بوت أعمال مدعوم بـ ChatGPT',
    description: 'Build GPT-powered chatbot for your business. Uses OpenAI GPT technology for intelligent, human-like conversations. WhatsApp & Facebook integration.',
    descriptionAr: 'ابني شات بوت بتقنية GPT لعملك. يستخدم تقنية OpenAI للمحادثات الذكية. تكامل مع واتساب وفيسبوك.',
    h1: 'GPT Chatbot - ChatGPT Technology for Your Business',
    h1Ar: 'شات بوت GPT - تقنية ChatGPT لعملك',
    keywords: ['gpt chatbot', 'chatgpt business', 'openai chatbot', 'gpt-4 bot', 'ai chatbot gpt'],
    isArabic: false,
  },
  'arabic-chatbot': {
    title: 'Arabic Chatbot | AI Bot that Speaks Arabic',
    titleAr: 'شات بوت عربي | بوت ذكي يتحدث العربية',
    description: 'AI chatbot that speaks fluent Arabic & Egyptian dialect. Perfect for Arab businesses. Understands Arabic customers and responds naturally.',
    descriptionAr: 'شات بوت يتكلم عربي فصحى ومصري. مثالي للأعمال العربية. يفهم العملاء العرب ويرد بشكل طبيعي.',
    h1: 'Arabic Chatbot - AI That Speaks Your Language',
    h1Ar: 'شات بوت عربي - ذكاء اصطناعي يتحدث لغتك',
    keywords: ['arabic chatbot', 'arabic ai bot', 'arabic speaking bot', 'arab chatbot', 'middle east chatbot'],
    isArabic: false,
  },
  'chatbot-builder': {
    title: 'Chatbot Builder | No-Code AI Bot Platform',
    titleAr: 'منشئ الشات بوت | منصة بوت بدون كود',
    description: 'Build AI chatbots without coding. Easy drag-and-drop chatbot builder. Create WhatsApp & Facebook bots in minutes. Free trial available.',
    descriptionAr: 'ابني شات بوت بدون برمجة. منشئ بوت سهل بالسحب والإفلات. إنشاء بوتات واتساب وفيسبوك في دقائق.',
    h1: 'Chatbot Builder - Create AI Bots Without Coding',
    h1Ar: 'منشئ الشات بوت - ابني بوتات ذكية بدون برمجة',
    keywords: ['chatbot builder', 'no-code chatbot', 'bot builder', 'chatbot platform', 'easy chatbot'],
    isArabic: false,
  },

  // === Arabic SEO Pages - صفحات عربية ===
  'شات-بوت': {
    title: 'شات بوت | أفضل منصة شات بوت بالذكاء الاصطناعي',
    titleAr: 'شات بوت | أفضل منصة شات بوت بالذكاء الاصطناعي',
    description: 'أفضل شات بوت للأعمال. بوت ذكي للواتساب والفيسبوك. رد تلقائي 24 ساعة، أخذ الطلبات، خدمة العملاء. تجربة مجانية يومين!',
    descriptionAr: 'أفضل شات بوت للأعمال. بوت ذكي للواتساب والفيسبوك. رد تلقائي 24 ساعة، أخذ الطلبات، خدمة العملاء. تجربة مجانية يومين!',
    h1: 'شات بوت - روبوت دردشة ذكي لعملك',
    h1Ar: 'شات بوت - روبوت دردشة ذكي لعملك',
    keywords: ['شات بوت', 'chatbot', 'روبوت دردشة', 'بوت ذكي', 'شات بوت عربي'],
    isArabic: true,
  },
  'ذكاء-اصطناعي': {
    title: 'ذكاء اصطناعي | شات بوت AI للأعمال',
    titleAr: 'ذكاء اصطناعي | شات بوت AI للأعمال',
    description: 'استخدم الذكاء الاصطناعي في عملك مع شات بوت ذكي. أتمتة خدمة العملاء والمبيعات. يتكلم عربي ومصري. واتساب وفيسبوك.',
    descriptionAr: 'استخدم الذكاء الاصطناعي في عملك مع شات بوت ذكي. أتمتة خدمة العملاء والمبيعات. يتكلم عربي ومصري. واتساب وفيسبوك.',
    h1: 'ذكاء اصطناعي - AI لخدمة عملك',
    h1Ar: 'ذكاء اصطناعي - AI لخدمة عملك',
    keywords: ['ذكاء اصطناعي', 'AI', 'artificial intelligence', 'بوت ذكي', 'تقنية AI'],
    isArabic: true,
  },
  'بوت-واتساب': {
    title: 'بوت واتساب | شات بوت واتساب بالذكاء الاصطناعي',
    titleAr: 'بوت واتساب | شات بوت واتساب بالذكاء الاصطناعي',
    description: 'بوت واتساب ذكي لعملك. رد آلي 24 ساعة، أخذ الطلبات، عرض المنتجات، خدمة العملاء. بيتكلم مصري وعربي. ابدأ مجاناً!',
    descriptionAr: 'بوت واتساب ذكي لعملك. رد آلي 24 ساعة، أخذ الطلبات، عرض المنتجات، خدمة العملاء. بيتكلم مصري وعربي. ابدأ مجاناً!',
    h1: 'بوت واتساب - موظف ذكي على الواتساب',
    h1Ar: 'بوت واتساب - موظف ذكي على الواتساب',
    keywords: ['بوت واتساب', 'شات بوت واتساب', 'whatsapp bot', 'رد آلي واتساب', 'واتساب بيزنس'],
    isArabic: true,
  },
  'بوت-فيسبوك': {
    title: 'بوت فيسبوك | شات بوت ماسنجر ذكي',
    titleAr: 'بوت فيسبوك | شات بوت ماسنجر ذكي',
    description: 'بوت فيسبوك ماسنجر ذكي لصفحتك. رد تلقائي على العملاء، توليد عملاء محتملين، بيع المنتجات. يعمل 24 ساعة!',
    descriptionAr: 'بوت فيسبوك ماسنجر ذكي لصفحتك. رد تلقائي على العملاء، توليد عملاء محتملين، بيع المنتجات. يعمل 24 ساعة!',
    h1: 'بوت فيسبوك - ماسنجر بوت ذكي',
    h1Ar: 'بوت فيسبوك - ماسنجر بوت ذكي',
    keywords: ['بوت فيسبوك', 'شات بوت فيسبوك', 'ماسنجر بوت', 'رد آلي فيسبوك', 'facebook bot'],
    isArabic: true,
  },
  'موظف-ذكي': {
    title: 'موظف ذكي | موظف AI للرد على العملاء',
    titleAr: 'موظف ذكي | موظف AI للرد على العملاء',
    description: 'موظف ذكي بالذكاء الاصطناعي يشتغل 24 ساعة. بيرد على العملاء، بيبيع، بياخد الطلبات. على الواتساب والفيسبوك. تجربة مجانية!',
    descriptionAr: 'موظف ذكي بالذكاء الاصطناعي يشتغل 24 ساعة. بيرد على العملاء، بيبيع، بياخد الطلبات. على الواتساب والفيسبوك. تجربة مجانية!',
    h1: 'موظف ذكي - AI بيشتغل بدالك',
    h1Ar: 'موظف ذكي - AI بيشتغل بدالك',
    keywords: ['موظف ذكي', 'موظف AI', 'بوت ذكي', 'مساعد ذكي', 'خدمة عملاء آلية'],
    isArabic: true,
  },
  'خدمة-عملاء-آلية': {
    title: 'خدمة عملاء آلية | أتمتة الدعم بالذكاء الاصطناعي',
    titleAr: 'خدمة عملاء آلية | أتمتة الدعم بالذكاء الاصطناعي',
    description: 'أتمتة خدمة العملاء بشات بوت ذكي. رد فوري 24 ساعة، تقليل وقت الانتظار 90%، زيادة رضا العملاء. واتساب وفيسبوك.',
    descriptionAr: 'أتمتة خدمة العملاء بشات بوت ذكي. رد فوري 24 ساعة، تقليل وقت الانتظار 90%، زيادة رضا العملاء. واتساب وفيسبوك.',
    h1: 'خدمة عملاء آلية - دعم ذكي لا يتوقف',
    h1Ar: 'خدمة عملاء آلية - دعم ذكي لا يتوقف',
    keywords: ['خدمة عملاء آلية', 'أتمتة خدمة العملاء', 'دعم آلي', 'بوت خدمة عملاء', 'customer service automation'],
    isArabic: true,
  },
  'بوت-مبيعات': {
    title: 'بوت مبيعات | زيادة المبيعات بالذكاء الاصطناعي',
    titleAr: 'بوت مبيعات | زيادة المبيعات بالذكاء الاصطناعي',
    description: 'بوت مبيعات ذكي يبيع لوحده 24 ساعة. عرض المنتجات، الرد على الاستفسارات، أخذ الطلبات. زيادة المبيعات حتى 40%!',
    descriptionAr: 'بوت مبيعات ذكي يبيع لوحده 24 ساعة. عرض المنتجات، الرد على الاستفسارات، أخذ الطلبات. زيادة المبيعات حتى 40%!',
    h1: 'بوت مبيعات - بيع أكتر وانت مرتاح',
    h1Ar: 'بوت مبيعات - بيع أكتر وانت مرتاح',
    keywords: ['بوت مبيعات', 'أتمتة المبيعات', 'sales bot', 'بوت بيع', 'زيادة المبيعات'],
    isArabic: true,
  },
  'بوت-طلبات': {
    title: 'بوت طلبات | بوت أخذ الطلبات تلقائياً',
    titleAr: 'بوت طلبات | بوت أخذ الطلبات تلقائياً',
    description: 'بوت ذكي لأخذ الطلبات على الواتساب والفيسبوك. بيجمع بيانات العميل والمنتجات ويبعت الأوردر للداشبورد. مثالي للمطاعم والمتاجر!',
    descriptionAr: 'بوت ذكي لأخذ الطلبات على الواتساب والفيسبوك. بيجمع بيانات العميل والمنتجات ويبعت الأوردر للداشبورد. مثالي للمطاعم والمتاجر!',
    h1: 'بوت طلبات - أوردرات أوتوماتيك',
    h1Ar: 'بوت طلبات - أوردرات أوتوماتيك',
    keywords: ['بوت طلبات', 'بوت اوردرات', 'order bot', 'أخذ الطلبات', 'بوت مطاعم'],
    isArabic: true,
  },
  'شات-بوت-مصري': {
    title: 'شات بوت مصري | بوت بيتكلم مصري',
    titleAr: 'شات بوت مصري | بوت بيتكلم مصري',
    description: 'شات بوت بيتكلم مصري! بيفهم العملاء المصريين ويرد عليهم بالعامية. مثالي للأعمال في مصر. واتساب وفيسبوك. ابدأ مجاناً!',
    descriptionAr: 'شات بوت بيتكلم مصري! بيفهم العملاء المصريين ويرد عليهم بالعامية. مثالي للأعمال في مصر. واتساب وفيسبوك. ابدأ مجاناً!',
    h1: 'شات بوت مصري - بوت بيفهمك',
    h1Ar: 'شات بوت مصري - بوت بيفهمك',
    keywords: ['شات بوت مصري', 'بوت مصري', 'بوت بيتكلم مصري', 'chatbot egypt', 'بوت عامية'],
    isArabic: true,
  },
  'بوت-مطاعم': {
    title: 'بوت مطاعم | شات بوت للمطاعم والكافيهات',
    titleAr: 'بوت مطاعم | شات بوت للمطاعم والكافيهات',
    description: 'بوت ذكي للمطاعم والكافيهات. أخذ الطلبات، عرض المنيو، حجز الطاولات. على الواتساب والفيسبوك. زيادة الطلبات والتوفير في الموظفين!',
    descriptionAr: 'بوت ذكي للمطاعم والكافيهات. أخذ الطلبات، عرض المنيو، حجز الطاولات. على الواتساب والفيسبوك. زيادة الطلبات والتوفير في الموظفين!',
    h1: 'بوت مطاعم - أوردرات أكتر، شغل أقل',
    h1Ar: 'بوت مطاعم - أوردرات أكتر، شغل أقل',
    keywords: ['بوت مطاعم', 'شات بوت مطاعم', 'restaurant chatbot', 'بوت كافيه', 'أخذ طلبات المطاعم'],
    isArabic: true,
  },
  'شات-بوت-مصر': {
    title: 'شات بوت مصر | أفضل بوت في مصر',
    titleAr: 'شات بوت مصر | أفضل بوت في مصر',
    description: 'أفضل شات بوت في مصر! بوت ذكي بيتكلم مصري للأعمال المصرية. واتساب وفيسبوك. دعم فني محلي. أسعار بالجنيه المصري!',
    descriptionAr: 'أفضل شات بوت في مصر! بوت ذكي بيتكلم مصري للأعمال المصرية. واتساب وفيسبوك. دعم فني محلي. أسعار بالجنيه المصري!',
    h1: 'شات بوت مصر - الحل المحلي للأعمال',
    h1Ar: 'شات بوت مصر - الحل المحلي للأعمال',
    keywords: ['شات بوت مصر', 'بوت مصر', 'chatbot egypt', 'بوت للأعمال المصرية', 'AI مصر'],
    isArabic: true,
  },
  'بوت-السعودية': {
    title: 'بوت السعودية | شات بوت للأعمال السعودية',
    titleAr: 'بوت السعودية | شات بوت للأعمال السعودية',
    description: 'شات بوت ذكي للأعمال في السعودية. بيتكلم عربي فصحى وسعودي. واتساب وتويتر. مثالي للمتاجر والمطاعم والخدمات!',
    descriptionAr: 'شات بوت ذكي للأعمال في السعودية. بيتكلم عربي فصحى وسعودي. واتساب وتويتر. مثالي للمتاجر والمطاعم والخدمات!',
    h1: 'بوت السعودية - ذكاء اصطناعي سعودي',
    h1Ar: 'بوت السعودية - ذكاء اصطناعي سعودي',
    keywords: ['بوت السعودية', 'شات بوت السعودية', 'chatbot saudi', 'بوت سعودي', 'AI السعودية'],
    isArabic: true,
  },
  'بوت-الامارات': {
    title: 'بوت الإمارات | شات بوت للأعمال الإماراتية',
    titleAr: 'بوت الإمارات | شات بوت للأعمال الإماراتية',
    description: 'شات بوت ذكي للأعمال في الإمارات. متعدد اللغات عربي وإنجليزي. واتساب وإنستجرام. دبي وأبوظبي والشارقة!',
    descriptionAr: 'شات بوت ذكي للأعمال في الإمارات. متعدد اللغات عربي وإنجليزي. واتساب وإنستجرام. دبي وأبوظبي والشارقة!',
    h1: 'بوت الإمارات - AI للأعمال الإماراتية',
    h1Ar: 'بوت الإمارات - AI للأعمال الإماراتية',
    keywords: ['بوت الامارات', 'شات بوت الامارات', 'chatbot uae', 'بوت دبي', 'AI الامارات'],
    isArabic: true,
  },
};

// Generate metadata for each page
export async function generateMetadata({ params }: { params: { seoPage: string } }): Promise<Metadata> {
  const slug = decodeURIComponent(params.seoPage);
  const pageData = seoData[slug];
  
  if (!pageData) {
    return {
      title: 'Page Not Found',
      description: 'The page you are looking for does not exist.',
    };
  }

  const isArabic = pageData.isArabic;
  
  return {
    title: pageData.title,
    description: pageData.description,
    keywords: pageData.keywords,
    alternates: {
      canonical: `https://workflow.anmka.com/${slug}`,
      languages: {
        'ar': `https://workflow.anmka.com/${slug}`,
        'en': `https://workflow.anmka.com/${slug}`,
      },
    },
    openGraph: {
      title: pageData.title,
      description: pageData.description,
      url: `https://workflow.anmka.com/${slug}`,
      siteName: 'Anmka - AI Chatbot Platform',
      locale: isArabic ? 'ar_EG' : 'en_US',
      type: 'website',
      images: [
        {
          url: '/og-image.png',
          width: 1200,
          height: 630,
          alt: pageData.title,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: pageData.title,
      description: pageData.description,
      images: ['/og-image.png'],
    },
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        'max-image-preview': 'large',
        'max-snippet': -1,
      },
    },
  };
}

// Generate static params for all SEO pages
export async function generateStaticParams() {
  return Object.keys(seoData).map((slug) => ({
    seoPage: slug,
  }));
}

export default function SEOLandingPage({ params }: { params: { seoPage: string } }) {
  const slug = decodeURIComponent(params.seoPage);
  const pageData = seoData[slug];

  if (!pageData) {
    notFound();
  }

  const isArabic = pageData.isArabic;
  const dir = isArabic ? 'rtl' : 'ltr';

  // JSON-LD for this specific page
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: pageData.title,
    description: pageData.description,
    url: `https://workflow.anmka.com/${slug}`,
    inLanguage: isArabic ? 'ar' : 'en',
    isPartOf: {
      '@type': 'WebSite',
      name: 'Anmka - AI Chatbot Platform',
      url: 'https://workflow.anmka.com',
    },
    about: {
      '@type': 'SoftwareApplication',
      name: 'Anmka AI Chatbot',
      applicationCategory: 'BusinessApplication',
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'USD',
        description: 'Free trial available',
      },
    },
    mainEntity: {
      '@type': 'Service',
      name: isArabic ? pageData.h1Ar : pageData.h1,
      description: isArabic ? pageData.descriptionAr : pageData.description,
      provider: {
        '@type': 'Organization',
        name: 'Anmka',
        url: 'https://workflow.anmka.com',
      },
    },
  };

  const features = [
    {
      icon: '🤖',
      title: isArabic ? 'ذكاء اصطناعي متطور' : 'Advanced AI',
      desc: isArabic ? 'يستخدم أحدث تقنيات GPT للردود الذكية' : 'Uses latest GPT technology for smart responses',
    },
    {
      icon: '📱',
      title: isArabic ? 'واتساب وفيسبوك' : 'WhatsApp & Facebook',
      desc: isArabic ? 'تكامل مع واتساب بيزنس وفيسبوك ماسنجر' : 'Integration with WhatsApp Business & Messenger',
    },
    {
      icon: '🕐',
      title: isArabic ? '24/7 بدون توقف' : '24/7 Non-Stop',
      desc: isArabic ? 'يعمل على مدار الساعة بدون إجازات' : 'Works around the clock without breaks',
    },
    {
      icon: '🛒',
      title: isArabic ? 'أخذ الطلبات' : 'Order Taking',
      desc: isArabic ? 'يأخذ الطلبات ويرسلها للداشبورد' : 'Takes orders and sends them to dashboard',
    },
    {
      icon: '🌍',
      title: isArabic ? 'متعدد اللغات' : 'Multilingual',
      desc: isArabic ? 'عربي فصحى ومصري وإنجليزي' : 'Arabic, Egyptian dialect & English',
    },
    {
      icon: '📊',
      title: isArabic ? 'تحليلات متقدمة' : 'Advanced Analytics',
      desc: isArabic ? 'تقارير وإحصائيات عن المحادثات' : 'Reports and statistics about conversations',
    },
  ];

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      
      <div className="min-h-screen bg-gradient-to-br from-slate-950 via-blue-950 to-slate-950" dir={dir}>
        {/* Navigation */}
        <nav className="border-b border-white/10 backdrop-blur-lg sticky top-0 z-50">
          <div className="container mx-auto px-4 py-4 flex items-center justify-between">
            <Link href="/" className="flex items-center gap-2">
              <Image src="/logo.png" alt="Anmka Logo" width={40} height={40} className="rounded-lg" />
              <span className="text-xl font-bold text-white">Anmka</span>
            </Link>
            <div className="flex items-center gap-4">
              <Link href="/auth/login" className="text-white hover:text-blue-400 hidden sm:block">
                {isArabic ? 'تسجيل الدخول' : 'Login'}
              </Link>
              <Link href="/auth/register" className="bg-gradient-to-r from-blue-600 to-cyan-600 text-white px-6 py-2 rounded-lg hover:from-blue-500 hover:to-cyan-500 transition-all">
                {isArabic ? 'ابدأ مجاناً' : 'Start Free'}
              </Link>
            </div>
          </div>
        </nav>

        {/* Hero Section */}
        <section className="container mx-auto px-4 py-16 md:py-24 text-center">
          <div className="inline-flex items-center gap-2 bg-blue-500/20 border border-blue-500/30 rounded-full px-6 py-2 mb-8">
            <span className="text-blue-300">
              {isArabic ? '🚀 تجربة مجانية يومين' : '🚀 Free 2-day trial'}
            </span>
          </div>
          
          <h1 className="text-4xl md:text-6xl font-bold text-white mb-6 leading-tight">
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-400 via-cyan-400 to-teal-400">
              {isArabic ? pageData.h1Ar : pageData.h1}
            </span>
          </h1>
          
          <p className="text-xl text-gray-400 mb-12 max-w-3xl mx-auto leading-relaxed">
            {isArabic ? pageData.descriptionAr : pageData.description}
          </p>
          
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4 mb-12">
            <Link href="/auth/register" className="w-full sm:w-auto">
              <button className="w-full bg-gradient-to-r from-blue-600 to-cyan-600 text-white text-xl px-12 py-6 rounded-2xl hover:from-blue-500 hover:to-cyan-500 transition-all shadow-lg shadow-blue-500/25">
                {isArabic ? 'ابدأ مجاناً الآن' : 'Start Free Now'} →
              </button>
            </Link>
            <Link href="/" className="text-white hover:text-blue-400 px-8 py-6">
              {isArabic ? 'اعرف أكتر' : 'Learn More'}
            </Link>
          </div>

          {/* Trust badges */}
          <div className="flex flex-wrap items-center justify-center gap-6 text-gray-400 text-sm">
            <div className="flex items-center gap-2">
              <span className="text-green-400">✓</span>
              <span>{isArabic ? 'تجربة مجانية يومين' : '2-day free trial'}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-green-400">✓</span>
              <span>{isArabic ? '100 رسالة مجانية' : '100 free messages'}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-green-400">✓</span>
              <span>{isArabic ? 'بدون بطاقة ائتمان' : 'No credit card required'}</span>
            </div>
          </div>
        </section>

        {/* Features Section */}
        <section className="container mx-auto px-4 py-16">
          <h2 className="text-3xl md:text-4xl font-bold text-white text-center mb-12">
            {isArabic ? 'المميزات الرئيسية' : 'Key Features'}
          </h2>
          
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {features.map((feature, index) => (
              <div key={index} className="bg-white/5 border border-white/10 rounded-2xl p-6 hover:bg-white/10 transition-all">
                <div className="text-4xl mb-4">{feature.icon}</div>
                <h3 className="text-xl font-bold text-white mb-2">{feature.title}</h3>
                <p className="text-gray-400">{feature.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* CTA Section */}
        <section className="container mx-auto px-4 py-16">
          <div className="bg-gradient-to-r from-blue-600 to-cyan-600 rounded-3xl p-12 text-center">
            <h2 className="text-3xl md:text-4xl font-bold text-white mb-4">
              {isArabic ? 'جاهز تبدأ؟' : 'Ready to Start?'}
            </h2>
            <p className="text-white/90 text-xl mb-8">
              {isArabic ? 'ابدأ تجربتك المجانية اليوم واكتشف قوة الذكاء الاصطناعي' : 'Start your free trial today and discover the power of AI'}
            </p>
            <Link href="/auth/register">
              <button className="bg-white text-blue-600 text-xl px-12 py-6 rounded-2xl hover:bg-gray-100 transition-all shadow-xl">
                {isArabic ? 'ابدأ مجاناً' : 'Start Free'} →
              </button>
            </Link>
          </div>
        </section>

        {/* Footer */}
        <footer className="border-t border-white/10 py-8">
          <div className="container mx-auto px-4 text-center">
            <p className="text-gray-500">
              © 2024 Anmka. {isArabic ? 'جميع الحقوق محفوظة' : 'All rights reserved'}.
            </p>
          </div>
        </footer>
      </div>
    </>
  );
}





