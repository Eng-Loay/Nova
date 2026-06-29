import { Metadata } from 'next';
import { CartProvider } from '@/contexts/cart-context';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://workflow.anmka.com/chatbot-api';

async function getCompanyData(slug: string) {
  try {
    const response = await fetch(`${API_URL}/api/v1/products/public/${slug}`, {
      next: { revalidate: 3600 }, // Cache for 1 hour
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
    // Silently fail during build - will use fallback metadata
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
      title: 'المتجر غير موجود',
      description: 'المتجر الذي تبحث عنه غير موجود',
    };
  }

  // Get full logo URL
  const getLogoUrl = (logo: string) => {
    if (!logo) return 'https://workflow.anmka.com/logo.png';
    if (logo.startsWith('http')) return logo;
    return `${API_URL}${logo.startsWith('/') ? '' : '/'}${logo}`;
  };

  const logoUrl = getLogoUrl(store.logo);
  const siteUrl = `https://workflow.anmka.com/catalog/${slug}`;
  const storeName = store.name || 'متجر';
  
  // Use website settings for SEO if available
  const description = websiteSettings?.metaDescriptionAr 
    || websiteSettings?.metaDescriptionEn 
    || `تصفح كتالوج ${storeName} - منتجات عالية الجودة بأسعار منافسة`;

  return {
    title: `${storeName} - كتالوج المنتجات`,
    description: description,
    keywords: [storeName, 'كتالوج', 'منتجات', 'متجر', 'تسوق'],
    
    openGraph: {
      type: 'website',
      locale: 'ar_EG',
      url: siteUrl,
      siteName: storeName,
      title: `${storeName} - كتالوج المنتجات`,
      description: description,
      images: [
        {
          url: logoUrl,
          width: 1200,
          height: 630,
          alt: `${storeName} Logo`,
        },
      ],
    },
    
    twitter: {
      card: 'summary_large_image',
      title: `${storeName} - كتالوج المنتجات`,
      description: description,
      images: [logoUrl],
    },
    
    alternates: {
      canonical: siteUrl,
    },
    
    robots: {
      index: true,
      follow: true,
    },
    
    other: {
      'og:image': logoUrl,
      'og:image:width': '1200',
      'og:image:height': '630',
      'og:image:alt': `${storeName} Logo`,
    },
  };
}

export default function CatalogLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <CartProvider>{children}</CartProvider>;
}

