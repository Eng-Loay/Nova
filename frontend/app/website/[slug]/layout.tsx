import { Metadata } from 'next';
import { getStorePublicUrl } from '@/lib/store-subdomain';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://workflow.anmka.com/chatbot-api';

async function getCompanyData(slug: string) {
  try {
    const response = await fetch(`${API_URL}/api/v1/products/public/${slug}`, {
      next: { revalidate: 3600 },
      headers: {
        'Accept': 'application/json',
      },
    });
    
    if (!response.ok) {
      return null;
    }
    
    const data = await response.json();
    if (data.success && data.data?.store) {
      return data.data.store;
    }
    
    return null;
  } catch (error) {
    return null;
  }
}

async function getWebsiteSettings(slug: string) {
  try {
    const response = await fetch(`${API_URL}/api/v1/website/public/${slug}`, {
      next: { revalidate: 3600 },
      headers: {
        'Accept': 'application/json',
      },
    });
    
    if (!response.ok) {
      return null;
    }
    
    const data = await response.json();
    if (data.success && data.data?.settings) {
      return data.data.settings;
    }
    
    return null;
  } catch (error) {
    return null;
  }
}

export async function generateMetadata({ params }: { params: { slug: string } }): Promise<Metadata> {
  const slug = decodeURIComponent(params.slug);
  const [store, websiteSettings] = await Promise.all([
    getCompanyData(slug),
    getWebsiteSettings(slug),
  ]);
  
  if (!store) {
    return {
      title: 'الموقع غير موجود',
      description: 'الموقع الذي تبحث عنه غير موجود',
    };
  }

  const getLogoUrl = (logo: string) => {
    if (!logo) return 'https://workflow.anmka.com/logo.png';
    if (logo.startsWith('http')) return logo;
    return `${API_URL}${logo.startsWith('/') ? '' : '/'}${logo}`;
  };

  const logoUrl = getLogoUrl(store.logo);
  const siteUrl = getStorePublicUrl(slug);
  const storeName = store.name || 'متجر';
  
  const title = websiteSettings?.heroTitleAr || websiteSettings?.heroTitleEn || storeName;
  const description = websiteSettings?.heroSubtitleAr 
    || websiteSettings?.heroSubtitleEn 
    || `مرحباً بكم في ${storeName} - منتجات عالية الجودة بأسعار منافسة`;

  return {
    title: `${storeName} | ${title}`,
    description: description,
    keywords: [storeName, 'متجر', 'منتجات', 'تسوق', 'واتساب'],
    
    openGraph: {
      type: 'website',
      locale: 'ar_EG',
      url: siteUrl,
      siteName: storeName,
      title: `${storeName} | ${title}`,
      description: description,
      images: [
        {
          url: websiteSettings?.heroImage ? `${API_URL}${websiteSettings.heroImage}` : logoUrl,
          width: 1200,
          height: 630,
          alt: storeName,
        },
      ],
    },
    
    twitter: {
      card: 'summary_large_image',
      title: `${storeName} | ${title}`,
      description: description,
      images: [websiteSettings?.heroImage ? `${API_URL}${websiteSettings.heroImage}` : logoUrl],
    },
    
    alternates: {
      canonical: siteUrl,
    },
    
    robots: {
      index: true,
      follow: true,
    },
  };
}

export default function WebsiteLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}










