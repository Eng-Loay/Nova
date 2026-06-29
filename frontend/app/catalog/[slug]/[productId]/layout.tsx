import { Metadata } from 'next';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://workflow.anmka.com/chatbot-api';

async function getProductData(slug: string, productId: string) {
  try {
    const response = await fetch(`${API_URL}/api/v1/products/public/${slug}/${productId}`, {
      next: { revalidate: 3600 }, // Cache for 1 hour
      headers: {
        'Accept': 'application/json',
      },
    });
    
    if (!response.ok) {
      return null;
    }
    
    const data = await response.json();
    if (data.success && data.data) {
      return data.data;
    }
    
    return null;
  } catch (error) {
    // Silently fail during build - will use fallback metadata
    return null;
  }
}

export async function generateMetadata({ params }: { params: { slug: string; productId: string } }): Promise<Metadata> {
  const slug = decodeURIComponent(params.slug);
  const productId = decodeURIComponent(params.productId);
  const data = await getProductData(slug, productId);
  
  if (!data || !data.product || !data.store) {
    return {
      title: 'المنتج غير موجود',
      description: 'المنتج الذي تبحث عنه غير موجود',
    };
  }

  const { product, store } = data;

  // Get full image URLs
  const getImageUrl = (image: string) => {
    if (!image) return 'https://workflow.anmka.com/logo.png';
    if (image.startsWith('http')) return image;
    return `${API_URL}${image.startsWith('/') ? '' : '/'}${image}`;
  };

  const getLogoUrl = (logo: string) => {
    if (!logo) return 'https://workflow.anmka.com/logo.png';
    if (logo.startsWith('http')) return logo;
    return `${API_URL}${logo.startsWith('/') ? '' : '/'}${logo}`;
  };

  const productImageUrl = getImageUrl(product.image);
  const logoUrl = getLogoUrl(store.logo);
  const siteUrl = `https://workflow.anmka.com/catalog/${slug}/${productId}`;
  const productTitle = `${product.title} - ${store.name}`;
  const productDescription = product.description || `${product.title} من ${store.name} - السعر: ${product.price} ${product.currency}`;

  return {
    title: productTitle,
    description: productDescription,
    keywords: [product.title, store.name, product.category, 'منتج', 'تسوق'],
    
    openGraph: {
      type: 'website',
      locale: 'ar_EG',
      url: siteUrl,
      siteName: store.name,
      title: productTitle,
      description: productDescription,
      images: [
        {
          url: productImageUrl,
          width: 1200,
          height: 630,
          alt: product.title,
        },
        {
          url: logoUrl,
          width: 512,
          height: 512,
          alt: `${store.name} Logo`,
        },
      ],
    },
    
    twitter: {
      card: 'summary_large_image',
      title: productTitle,
      description: productDescription,
      images: [productImageUrl],
    },
    
    alternates: {
      canonical: siteUrl,
    },
    
    robots: {
      index: true,
      follow: true,
    },
    
    other: {
      'og:image': productImageUrl,
      'og:image:width': '1200',
      'og:image:height': '630',
      'og:image:alt': product.title,
      'product:price:amount': product.price.toString(),
      'product:price:currency': product.currency,
    },
  };
}

export default function ProductLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}

