'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Image from 'next/image';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Loader2, ShoppingBag, Search, X } from 'lucide-react';
import { Input } from '@/components/ui/input';

interface Product {
  id: string;
  title: string;
  description: string;
  price: number;
  currency: string;
  image: string;
  category: string;
  sizes: string;
  inStock: boolean;
}

interface Store {
  name: string;
  logo: string;
}

export default function PublicStorePage() {
  const params = useParams();
  const slug = params?.slug as string;
  
  const [loading, setLoading] = useState(true);
  const [store, setStore] = useState<Store | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [filteredProducts, setFilteredProducts] = useState<Product[]>([]);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [error, setError] = useState<string | null>(null);
  
  const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://workflow.anmka.com/chatbot-api';
  
  useEffect(() => {
    const fetchStore = async () => {
      try {
        const response = await fetch(`${API_URL}/api/v1/products/public/${slug}`);
        const data = await response.json();
        
        if (data.success) {
          setStore(data.data.store);
          setProducts(data.data.products || []);
          setFilteredProducts(data.data.products || []);
        } else {
          setError(data.error?.message || 'Store not found');
        }
      } catch (err) {
        setError('Failed to load store');
      } finally {
        setLoading(false);
      }
    };
    
    if (slug) {
      fetchStore();
    }
  }, [slug, API_URL]);
  
  useEffect(() => {
    let filtered = products;
    
    if (search) {
      filtered = filtered.filter(p => 
        p.title.toLowerCase().includes(search.toLowerCase()) ||
        p.description?.toLowerCase().includes(search.toLowerCase())
      );
    }
    
    if (selectedCategory) {
      filtered = filtered.filter(p => p.category === selectedCategory);
    }
    
    setFilteredProducts(filtered);
  }, [search, selectedCategory, products]);
  
  const categories = Array.from(new Set(products.map(p => p.category).filter(Boolean)));
  
  const getImageUrl = (image: string) => {
    if (!image) return null;
    if (image.startsWith('http')) return image;
    return `${API_URL}${image.startsWith('/') ? '' : '/'}${image}`;
  };
  
  const handleSelectProduct = (product: Product) => {
    setSelectedProduct(product);
    
    // Copy product info to clipboard for sharing
    const productInfo = `${product.title}\nالسعر: ${product.price} ${product.currency}\n${product.description || ''}`;
    
    // Try to use Web Share API
    if (navigator.share) {
      navigator.share({
        title: product.title,
        text: productInfo,
        url: window.location.href
      }).catch(() => {});
    }
  };
  
  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center">
        <Loader2 className="h-8 w-8 text-blue-400 animate-spin" />
      </div>
    );
  }
  
  if (error) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center">
        <Card className="bg-slate-900/50 border-slate-800 max-w-md">
          <CardContent className="pt-8 pb-8 text-center">
            <ShoppingBag className="h-12 w-12 text-gray-600 mx-auto mb-4" />
            <h2 className="text-xl font-bold text-white mb-2">المتجر غير موجود</h2>
            <p className="text-gray-400">{error}</p>
          </CardContent>
        </Card>
      </div>
    );
  }
  
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-blue-950 to-slate-950" dir="rtl">
      {/* Header */}
      <header className="border-b border-white/10 bg-slate-900/50 backdrop-blur-lg sticky top-0 z-40">
        <div className="container mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              {store?.logo && (
                <Image
                  src={getImageUrl(store.logo) || '/logo.png'}
                  alt={store.name}
                  width={40}
                  height={40}
                  className="rounded-lg"
                />
              )}
              <span className="text-xl font-bold text-white">{store?.name}</span>
            </div>
            <Badge className="bg-green-500/20 text-green-400 border-green-500/30">
              {products.length} منتج
            </Badge>
          </div>
        </div>
      </header>
      
      <main className="container mx-auto px-4 py-6">
        {/* Search & Filter */}
        <div className="mb-6 space-y-4">
          <div className="relative">
            <Search className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-500" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ابحث عن منتج..."
              className="pr-10 bg-slate-800/50 border-slate-700 text-white"
            />
          </div>
          
          {categories.length > 0 && (
            <div className="flex gap-2 flex-wrap">
              <Button
                variant={selectedCategory === null ? 'default' : 'outline'}
                size="sm"
                onClick={() => setSelectedCategory(null)}
                className={selectedCategory === null ? 'bg-blue-600' : 'border-slate-700'}
              >
                الكل
              </Button>
              {categories.map((cat) => (
                <Button
                  key={cat}
                  variant={selectedCategory === cat ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setSelectedCategory(cat)}
                  className={selectedCategory === cat ? 'bg-blue-600' : 'border-slate-700'}
                >
                  {cat}
                </Button>
              ))}
            </div>
          )}
        </div>
        
        {/* Products Grid */}
        {filteredProducts.length === 0 ? (
          <div className="text-center py-12">
            <ShoppingBag className="h-12 w-12 text-gray-600 mx-auto mb-4" />
            <p className="text-gray-400">لا توجد منتجات</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {filteredProducts.map((product) => (
              <Card
                key={product.id}
                className="bg-slate-900/50 border-slate-800 overflow-hidden cursor-pointer hover:border-blue-500/50 transition-colors"
                onClick={() => handleSelectProduct(product)}
              >
                {product.image && (
                  <div className="aspect-square bg-slate-800 relative">
                    <Image
                      src={getImageUrl(product.image) || '/logo.png'}
                      alt={product.title}
                      fill
                      className="object-cover"
                    />
                    {!product.inStock && (
                      <div className="absolute inset-0 bg-black/60 flex items-center justify-center">
                        <Badge variant="destructive">نفذ المخزون</Badge>
                      </div>
                    )}
                  </div>
                )}
                <CardContent className="p-3">
                  <h3 className="font-medium text-white text-sm truncate">{product.title}</h3>
                  <p className="text-blue-400 font-bold mt-1">
                    {product.price.toLocaleString()} {product.currency}
                  </p>
                  {product.category && (
                    <Badge variant="outline" className="mt-2 text-xs">
                      {product.category}
                    </Badge>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </main>
      
      {/* Product Detail Modal */}
      {selectedProduct && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-end md:items-center justify-center"
          onClick={() => setSelectedProduct(null)}
        >
          <div
            className="bg-slate-900 w-full md:max-w-lg md:rounded-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative">
              {selectedProduct.image && (
                <div className="aspect-video bg-slate-800 relative">
                  <Image
                    src={getImageUrl(selectedProduct.image) || '/logo.png'}
                    alt={selectedProduct.title}
                    fill
                    className="object-contain"
                  />
                </div>
              )}
              <button
                onClick={() => setSelectedProduct(null)}
                className="absolute top-4 right-4 p-2 bg-black/50 rounded-full"
              >
                <X className="h-5 w-5 text-white" />
              </button>
            </div>
            
            <div className="p-6 space-y-4">
              <div>
                <h2 className="text-xl font-bold text-white">{selectedProduct.title}</h2>
                <p className="text-2xl text-blue-400 font-bold mt-2">
                  {selectedProduct.price.toLocaleString()} {selectedProduct.currency}
                </p>
              </div>
              
              {selectedProduct.description && (
                <p className="text-gray-400">{selectedProduct.description}</p>
              )}
              
              {selectedProduct.sizes && (
                <div>
                  <p className="text-gray-300 text-sm mb-2">المقاسات المتوفرة:</p>
                  <div className="flex gap-2 flex-wrap">
                    {JSON.parse(selectedProduct.sizes || '[]').map((size: string) => (
                      <Badge key={size} variant="outline">{size}</Badge>
                    ))}
                  </div>
                </div>
              )}
              
              <div className="pt-4 border-t border-slate-800">
                <p className="text-center text-gray-500 text-sm">
                  📱 لطلب هذا المنتج، ارسل صورته للبوت في الشات
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
      
      {/* Footer */}
      <footer className="border-t border-white/10 mt-12 py-6">
        <div className="container mx-auto px-4 text-center">
          <p className="text-gray-500 text-sm">
            متجر مدعوم بـ <span className="text-blue-400">Anmka</span>
          </p>
        </div>
      </footer>
    </div>
  );
}

