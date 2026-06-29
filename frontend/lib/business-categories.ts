/**
 * Business Types and Categories for AI Bot Configuration
 * Each business type has its own list of subcategories
 */

export interface BusinessCategory {
  value: string;
  labelAr: string;
  labelEn: string;
}

export interface BusinessType {
  value: string;
  labelAr: string;
  labelEn: string;
  icon: string;
  categories: BusinessCategory[];
}

export const businessTypes: BusinessType[] = [
  {
    value: 'ecommerce',
    labelAr: 'تجارة إلكترونية',
    labelEn: 'E-Commerce',
    icon: '🛒',
    categories: [
      { value: 'fashion', labelAr: 'ملابس وأزياء', labelEn: 'Fashion & Clothing' },
      { value: 'electronics', labelAr: 'إلكترونيات', labelEn: 'Electronics' },
      { value: 'home_furniture', labelAr: 'أثاث ومفروشات', labelEn: 'Home & Furniture' },
      { value: 'beauty', labelAr: 'مستحضرات تجميل', labelEn: 'Beauty & Cosmetics' },
      { value: 'food_grocery', labelAr: 'طعام وبقالة', labelEn: 'Food & Grocery' },
      { value: 'sports', labelAr: 'رياضة ولياقة', labelEn: 'Sports & Fitness' },
      { value: 'jewelry', labelAr: 'مجوهرات واكسسوارات', labelEn: 'Jewelry & Accessories' },
      { value: 'health', labelAr: 'صحة ومكملات', labelEn: 'Health & Supplements' },
      { value: 'toys', labelAr: 'ألعاب أطفال', labelEn: 'Toys & Kids' },
      { value: 'pets', labelAr: 'مستلزمات حيوانات', labelEn: 'Pet Supplies' },
      { value: 'automotive', labelAr: 'سيارات وقطع غيار', labelEn: 'Automotive' },
      { value: 'books', labelAr: 'كتب ومستلزمات', labelEn: 'Books & Stationery' },
      { value: 'gifts', labelAr: 'هدايا ومناسبات', labelEn: 'Gifts & Occasions' },
      { value: 'general_store', labelAr: 'متجر عام', labelEn: 'General Store' },
    ],
  },
  {
    value: 'services',
    labelAr: 'خدمات',
    labelEn: 'Services',
    icon: '🔧',
    categories: [
      { value: 'maintenance', labelAr: 'صيانة وإصلاح', labelEn: 'Maintenance & Repair' },
      { value: 'cleaning', labelAr: 'تنظيف', labelEn: 'Cleaning Services' },
      { value: 'delivery', labelAr: 'توصيل وشحن', labelEn: 'Delivery & Shipping' },
      { value: 'consulting', labelAr: 'استشارات', labelEn: 'Consulting' },
      { value: 'legal', labelAr: 'خدمات قانونية', labelEn: 'Legal Services' },
      { value: 'accounting', labelAr: 'محاسبة ومالية', labelEn: 'Accounting & Finance' },
      { value: 'marketing', labelAr: 'تسويق وإعلان', labelEn: 'Marketing & Advertising' },
      { value: 'it_tech', labelAr: 'تقنية معلومات', labelEn: 'IT & Technology' },
      { value: 'design', labelAr: 'تصميم', labelEn: 'Design Services' },
      { value: 'photography', labelAr: 'تصوير', labelEn: 'Photography' },
      { value: 'events', labelAr: 'تنظيم مناسبات', labelEn: 'Event Planning' },
      { value: 'travel', labelAr: 'سفر وسياحة', labelEn: 'Travel & Tourism' },
      { value: 'real_estate', labelAr: 'عقارات', labelEn: 'Real Estate' },
      { value: 'healthcare', labelAr: 'رعاية صحية', labelEn: 'Healthcare' },
      { value: 'salon_spa', labelAr: 'صالون وسبا', labelEn: 'Salon & Spa' },
      { value: 'fitness_gym', labelAr: 'نادي رياضي', labelEn: 'Fitness & Gym' },
      { value: 'restaurant', labelAr: 'مطعم ومقهى', labelEn: 'Restaurant & Cafe' },
      { value: 'general_services', labelAr: 'خدمات عامة', labelEn: 'General Services' },
    ],
  },
  {
    value: 'academy',
    labelAr: 'تعليم وأكاديمية',
    labelEn: 'Education & Academy',
    icon: '🎓',
    categories: [
      { value: 'school', labelAr: 'مدرسة', labelEn: 'School' },
      { value: 'university', labelAr: 'جامعة', labelEn: 'University' },
      { value: 'training_center', labelAr: 'مركز تدريب', labelEn: 'Training Center' },
      { value: 'online_courses', labelAr: 'كورسات أونلاين', labelEn: 'Online Courses' },
      { value: 'language_school', labelAr: 'تعليم لغات', labelEn: 'Language School' },
      { value: 'tutoring', labelAr: 'دروس خصوصية', labelEn: 'Tutoring' },
      { value: 'tech_bootcamp', labelAr: 'برمجة وتقنية', labelEn: 'Tech Bootcamp' },
      { value: 'driving_school', labelAr: 'تعليم قيادة', labelEn: 'Driving School' },
      { value: 'arts_music', labelAr: 'فنون وموسيقى', labelEn: 'Arts & Music' },
      { value: 'religious', labelAr: 'تعليم ديني', labelEn: 'Religious Education' },
      { value: 'vocational', labelAr: 'تعليم مهني', labelEn: 'Vocational Training' },
      { value: 'kindergarten', labelAr: 'حضانة وروضة', labelEn: 'Kindergarten' },
      { value: 'coaching', labelAr: 'كوتشينج', labelEn: 'Coaching' },
      { value: 'general_education', labelAr: 'تعليم عام', labelEn: 'General Education' },
    ],
  },
];

export const botGoalTypes = [
  {
    value: 'sales',
    labelAr: 'مبيعات',
    labelEn: 'Sales',
    icon: '💰',
    descriptionAr: 'البوت يرسل رابط الكتالوج ويساعد العملاء في إتمام الطلبات - للمتاجر التي تبيع منتجات',
    descriptionEn: 'Bot sends catalog link and helps customers complete orders - for stores selling products',
    features: ['catalog', 'orders', 'products'],
  },
  {
    value: 'catalog_only',
    labelAr: 'كاتالوج فقط (بدون طلبات)',
    labelEn: 'Catalog Only (No Orders)',
    icon: '📖',
    descriptionAr: 'البوت يساعد العملاء في اختيار المنتجات ويرد على الاستفسارات ويبعت رابط الكاتالوج فقط - لكن مش بيستقبل أي طلبات نهائياً',
    descriptionEn: 'Bot helps customers choose products, answers questions, and sends catalog link only - but does NOT accept any orders',
    features: ['catalog', 'questions', 'no-orders'],
  },
  {
    value: 'leads',
    labelAr: 'جمع ليدز',
    labelEn: 'Lead Collection',
    icon: '📋',
    descriptionAr: 'البوت يسأل أسئلة عن احتياجات العميل ويجمع الاسم والرقم بشكل ذكي - حد من الفريق هيتواصل معاه',
    descriptionEn: 'Bot asks questions about customer needs and smartly collects name & phone - team will follow up',
    features: ['leads', 'questions', 'follow-up'],
  },
  {
    value: 'support',
    labelAr: 'دعم فني',
    labelEn: 'Technical Support',
    icon: '🛠️',
    descriptionAr: 'البوت يرد على الأسئلة التقنية ويجمع الاسم والرقم فقط - بدون كتالوج أو طلبات',
    descriptionEn: 'Bot answers technical questions and only collects name & phone - no catalog or orders',
    features: ['support', 'questions', 'contact-info'],
  },
];

// Helper function to get categories by business type
export function getCategoriesByType(businessType: string): BusinessCategory[] {
  const type = businessTypes.find((t) => t.value === businessType);
  return type?.categories || [];
}

// Helper function to get business type label
export function getBusinessTypeLabel(value: string, language: 'ar' | 'en'): string {
  const type = businessTypes.find((t) => t.value === value);
  return language === 'ar' ? type?.labelAr || value : type?.labelEn || value;
}

// Helper function to get category label
export function getCategoryLabel(businessType: string, categoryValue: string, language: 'ar' | 'en'): string {
  const categories = getCategoriesByType(businessType);
  const category = categories.find((c) => c.value === categoryValue);
  return language === 'ar' ? category?.labelAr || categoryValue : category?.labelEn || categoryValue;
}

// Helper function to get goal type label
export function getGoalTypeLabel(value: string, language: 'ar' | 'en'): string {
  const goal = botGoalTypes.find((g) => g.value === value);
  return language === 'ar' ? goal?.labelAr || value : goal?.labelEn || value;
}






