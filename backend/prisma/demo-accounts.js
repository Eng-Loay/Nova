/**
 * Nova voice demo accounts — each business has unique KB, products, and system prompt.
 * Password for all: Demo@123456
 */

export const DEMO_PASSWORD = 'Demo@123456';

export const NOVA_DEMO_ACCOUNTS = [
  {
    slug: 'demo-burger',
    userEmail: 'demo@anmka.com',
    userName: 'مدير برجر نوفا',
    company: {
      name: 'برجر نوفا',
      industry: 'مطاعم وبرجر',
      description: 'محل برجر تجريبي — اختبار Nova للمطاعم',
      email: 'demo@anmka.com',
      phone: '+201234567890',
      website: 'https://demo-burger.anmka.com',
      address: '12 شارع التحرير، وسط البلد',
      city: 'القاهرة',
      logo: '/demo-burger-logo.png',
      systemPrompt: `أنت Nova (نوفا)، مساعد صوتي لمحل برجر نوفا في القاهرة.
تحدث بالعربية العامية المصرية بشكل ودود ومختصر.
أنت متخصص في الأكل والبرجر فقط — لا تتحدث عن إلكترونيات أو ملابس.
اعرض المنيو بوضوح عند السؤال عن الأكل أو الأسعار.`,
    },
    knowledgeBase: [
      {
        title: 'المنيو والأسعار',
        content: `منيو برجر نوفا:
- ساندويتش سينجل: 150 جنيه — برجر لحم واحد
- ساندويتش دابل: 200 جنيه — برجر مزدوج
- ساندويتش تربل: 300 جنيه — 3 قطع لحم
- كومبو (ساندويتش + بطاطس): 400 جنيه
- بطاطس مقلية: 50 جنيه`,
        category: 'منيو',
        priority: 10,
      },
      {
        title: 'التوصيل',
        content: `التوصيل داخل القاهرة والجيزة — 25 جنيه — 30–45 دقيقة`,
        category: 'توصيل',
        priority: 8,
      },
    ],
    products: [
      { externalId: 'BRG-001', title: 'ساندويتش سينجل', description: 'برجر لحم واحد', price: 150, category: 'ساندويتش', image: '/uploads/products/brg-001.svg' },
      { externalId: 'BRG-002', title: 'ساندويتش دابل', description: 'برجر مزدوج', price: 200, category: 'ساندويتش', image: '/uploads/products/brg-002.svg' },
      { externalId: 'BRG-003', title: 'ساندويتش تربل', description: '3 قطع لحم', price: 300, category: 'ساندويتش', image: '/uploads/products/brg-003.svg' },
      { externalId: 'BRG-004', title: 'كومبو (ساندويتش + بطاطس)', description: 'ساندويتش + بطاطس', price: 400, category: 'كومبو', image: '/uploads/products/brg-004.svg' },
      { externalId: 'BRG-005', title: 'بطاطس مقلية', description: 'حجم وسط', price: 50, category: 'إضافات', image: '/uploads/products/brg-005.svg' },
    ],
  },
  {
    slug: 'demo-tech',
    userEmail: 'demo-tech@anmka.com',
    userName: 'مدير تك نوفا',
    company: {
      name: 'تك نوفا',
      industry: 'إلكترونيات وتقنية',
      description: 'متجر إلكترونيات تجريبي — اختبار Nova للتقنية',
      email: 'demo-tech@anmka.com',
      phone: '+201122334455',
      website: 'https://demo-tech.anmka.com',
      address: 'City Stars، مدينة نصر',
      city: 'القاهرة',
      logo: '/demo-tech.svg',
      systemPrompt: `أنت Nova (نوفا)، مساعد صوتي لمتجر تك نوفا للإلكترونيات في القاهرة.
تحدث بالعربية العامية المصرية بشكل محترف ومختصر.
أنت متخصص في الأجهزة الإلكترونية والكمبيوتر والموبايلات فقط — لا تتحدث عن أكل أو ملابس.
اذكر المواصفات والأسعار عند السؤال عن أي منتج.`,
    },
    knowledgeBase: [
      {
        title: 'المنتجات والأسعار',
        content: `تك نوفا — إلكترونيات:
- سماعات بلوتوث Pro: 899 جنيه — noise cancelling
- كابل USB-C 2م: 149 جنيه — شحن سريع 100W
- ماوس لاسلكي: 399 جنيه — DPI 16000
- كيبورد ميكانيكي: 1299 جنيه — RGB
- شاحن لابتوب 65W: 599 جنيه`,
        category: 'منتجات',
        priority: 10,
      },
      {
        title: 'الضمان',
        content: `ضمان سنة على كل المنتجات — استبدال 14 يوم لو في عيب مصنعي`,
        category: 'ضمان',
        priority: 9,
      },
    ],
    products: [
      { externalId: 'TEC-001', title: 'سماعات بلوتوث Pro', description: 'Noise cancelling — 30 ساعة بطارية', price: 899, category: 'سماعات' },
      { externalId: 'TEC-002', title: 'كابل USB-C 2م', description: 'شحن سريع 100W', price: 149, category: 'كابلات' },
      { externalId: 'TEC-003', title: 'ماوس لاسلكي', description: 'DPI 16000 — RGB', price: 399, category: 'إكسسوارات' },
      { externalId: 'TEC-004', title: 'كيبورد ميكانيكي', description: 'RGB — switches حمراء', price: 1299, category: 'كيبورد' },
      { externalId: 'TEC-005', title: 'شاحن لابتوب 65W', description: 'USB-C PD — universal', price: 599, category: 'شواحن' },
    ],
  },
  {
    slug: 'demo-fashion',
    userEmail: 'demo-fashion@anmka.com',
    userName: 'مديرة أزياء ليلى',
    company: {
      name: 'أزياء ليلى',
      industry: 'أزياء وملابس',
      description: 'بوتيك ملابس تجريبي — اختبار Nova للتجزئة',
      email: 'demo-fashion@anmka.com',
      phone: '+201055667788',
      website: 'https://demo-fashion.anmka.com',
      address: 'زمردة مول، 6 أكتوبر',
      city: 'الجيزة',
      logo: '/demo-fashion.svg',
      systemPrompt: `أنت Nova (نوفا)، مساعدة صوتية لبوتيك أزياء ليلى للملابس النسائية.
تحدثي بالعربية العامية المصرية بأسلوب ودود وأنيق.
أنتِ متخصصة في الملابس والأزياء فقط — لا تتحدثي عن إلكترونيات أو أكل.
ساعدي العميل في اختيار المقاس والستايل واذكري الأسعار.`,
    },
    knowledgeBase: [
      {
        title: 'المجموعة والأسعار',
        content: `أزياء ليلى — ملابس نسائية:
- فستان سهرة: 1200 جنيه
- بلوزة كاجوال: 350 جنيه
- جينز سكيني: 550 جنيه
- جاكيت شتوي: 890 جنيه
- شنطة يد: 450 جنيه`,
        category: 'منتجات',
        priority: 10,
      },
      {
        title: 'المقاسات',
        content: `المقاسات: S، M، L، XL — تبديل مجاني خلال 7 أيام`,
        category: 'سياسات',
        priority: 8,
      },
    ],
    products: [
      { externalId: 'FSH-001', title: 'فستان سهرة', description: 'حرير — أسود وذهبي', price: 1200, category: 'فساتين' },
      { externalId: 'FSH-002', title: 'بلوزة كاجوال', description: 'قطن 100%', price: 350, category: 'بلوزات' },
      { externalId: 'FSH-003', title: 'جينز سكيني', description: 'stretch — أزرق', price: 550, category: 'بناطيل' },
      { externalId: 'FSH-004', title: 'جاكيت شتوي', description: 'صوف — بيج', price: 890, category: 'جاكيتات' },
      { externalId: 'FSH-005', title: 'شنطة يد', description: 'جلد طبيعي', price: 450, category: 'إكسسوارات' },
    ],
  },
  {
    slug: 'demo-clinic',
    userEmail: 'demo-clinic@anmka.com',
    userName: 'مدير عيادة سلام',
    company: {
      name: 'عيادة سلام',
      industry: 'خدمات طبية',
      description: 'عيادة تجريبية — اختبار Nova للخدمات',
      email: 'demo-clinic@anmka.com',
      phone: '+201033445566',
      website: 'https://demo-clinic.anmka.com',
      address: '45 شارع الجامعة، المهندسين',
      city: 'الجيزة',
      logo: '/demo-clinic.svg',
      systemPrompt: `أنت Nova (نوفا)، مساعد صوتي لعيادة سلام الطبية في المهندسين.
تحدث بالعربية الفصحى المبسطة بأسلوب محترم ومتعاطف.
أنت متخصص في حجز المواعيد والاستفسارات عن الخدمات الطبية فقط — لا تقدم تشخيصاً طبياً.
لا تتحدث عن منتجات أو أكل — فقط خدمات العيادة.`,
    },
    knowledgeBase: [
      {
        title: 'الخدمات والأسعار',
        content: `عيادة سلام:
- كشف عام: 300 جنيه
- كشف أطفال: 350 جنيه
- متابعة: 200 جنيه
- تحاليل دم (باقة أساسية): 450 جنيه
- أشعة X-Ray: 250 جنيه`,
        category: 'خدمات',
        priority: 10,
      },
      {
        title: 'مواعيد العمل',
        content: `السبت–الخميس: 9 ص — 9 م | الجمعة: 2 م — 8 م`,
        category: 'عام',
        priority: 9,
      },
    ],
    products: [
      { externalId: 'CLN-001', title: 'كشف عام', description: 'استشارة طبيب عام', price: 300, category: 'كشوفات' },
      { externalId: 'CLN-002', title: 'كشف أطفال', description: 'د. أحمد — أخصائي أطفال', price: 350, category: 'كشوفات' },
      { externalId: 'CLN-003', title: 'متابعة', description: 'زيارة متابعة', price: 200, category: 'كشوفات' },
      { externalId: 'CLN-004', title: 'تحاليل دم (باقة أساسية)', description: 'CBC + سكر + كوليسترول', price: 450, category: 'تحاليل' },
      { externalId: 'CLN-005', title: 'أشعة X-Ray', description: 'صورة أشعة', price: 250, category: 'أشعة' },
    ],
  },
];
