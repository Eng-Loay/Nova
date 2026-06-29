'use client';

import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Header } from '@/components/dashboard/header';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { productApi } from '@/lib/api';
import { useToast } from '@/components/ui/use-toast';
import { formatRelativeTime } from '@/lib/utils';
import {
  Plus,
  Search,
  Loader2,
  Pencil,
  Trash2,
  X,
  Package,
  DollarSign,
  Upload,
  Image as ImageIcon,
  FileSpreadsheet,
  Download,
  CheckCircle,
  AlertCircle,
  ExternalLink,
  Copy,
  Check,
} from 'lucide-react';
import api, { companyApi } from '@/lib/api';

interface ExtraFee {
  id: string;
  name: string;
  nameAr?: string;
  price: number;
  description?: string;
  requireOnlinePayment?: boolean; // If true, selecting this extra requires online payment (no COD)
}

interface Product {
  id: string;
  externalId: string;
  title: string;
  description: string | null;
  price: number;
  currency: string;
  image: string | null;
  category: string | null;
  inStock: boolean;
  freeShipping?: boolean;
  updatedAt: string;
  metadata?: string | null;
  extraFeatures?: string | null;
}

// Predefined size charts
const CLOTHING_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL'];
const SHOE_SIZES = ['35', '36', '37', '38', '39', '40', '41', '42', '43', '44', '45', '46', '47', '48'];
const COLORS = [
  { name: 'أسود', value: 'black', hex: '#000000' },
  { name: 'أبيض', value: 'white', hex: '#FFFFFF' },
  { name: 'رمادي', value: 'gray', hex: '#808080' },
  { name: 'أحمر', value: 'red', hex: '#FF0000' },
  { name: 'أزرق', value: 'blue', hex: '#0000FF' },
  { name: 'أخضر', value: 'green', hex: '#008000' },
  { name: 'أصفر', value: 'yellow', hex: '#FFFF00' },
  { name: 'برتقالي', value: 'orange', hex: '#FFA500' },
  { name: 'بنفسجي', value: 'purple', hex: '#800080' },
  { name: 'وردي', value: 'pink', hex: '#FFC0CB' },
  { name: 'بني', value: 'brown', hex: '#A52A2A' },
  { name: 'بيج', value: 'beige', hex: '#F5F5DC' },
];

export default function ProductsPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isExcelModalOpen, setIsExcelModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [isUploadingExcel, setIsUploadingExcel] = useState(false);
  const [catalogLinkCopied, setCatalogLinkCopied] = useState(false);
  const [excelImportResult, setExcelImportResult] = useState<{
    total: number;
    imported: number;
    skipped: number;
    errors: { row: number; error: string }[];
    categoriesCreated: number;
  } | null>(null);
  const [newCategory, setNewCategory] = useState('');
  const [showNewCategoryInput, setShowNewCategoryInput] = useState(false);
  const [formData, setFormData] = useState({
    title: '',
    description: '',
    price: 0,
    currency: 'EGP',
    image: '',
    category: '',
    quantity: 0,
    freeShipping: false,
    variations: {
      sizes: [] as string[],
      colors: [] as string[],
    },
    extraFees: [] as ExtraFee[],
    hideCodWhenAddOns: false,
  });

  // Fetch company data to get slug for catalog link
  const { data: companyData } = useQuery({
    queryKey: ['company', 'current'],
    queryFn: async () => {
      const response = await companyApi.getCurrent();
      return response.data.data;
    },
  });

  const catalogUrl = companyData?.slug 
    ? `${typeof window !== 'undefined' ? window.location.origin : ''}/catalog/${companyData.slug}`
    : '';

  const copyToClipboard = async () => {
    if (catalogUrl) {
      try {
        await navigator.clipboard.writeText(catalogUrl);
        setCatalogLinkCopied(true);
        toast({ title: 'تم نسخ رابط الكتالوج بنجاح' });
        setTimeout(() => setCatalogLinkCopied(false), 2000);
      } catch (err) {
        toast({ variant: 'destructive', title: 'فشل في نسخ الرابط' });
      }
    }
  };

  // Fetch products (get all products by setting a very high limit)
  const { data, isLoading } = useQuery({
    queryKey: ['products', search],
    queryFn: async () => {
      const response = await productApi.list({ search, limit: 10000 });
      return response.data.data;
    },
  });

  // Fetch categories
  const { data: categories = [] } = useQuery({
    queryKey: ['product-categories'],
    queryFn: async () => {
      const response = await productApi.getCategories();
      return response.data.data || [];
    },
  });

  const createMutation = useMutation({
    mutationFn: (data: any) => productApi.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: ['product-categories'] });
      toast({ title: 'تم إنشاء المنتج بنجاح' });
      closeModal();
    },
    onError: (error: any) => {
      toast({
        variant: 'destructive',
        title: 'فشل إنشاء المنتج',
        description: error.response?.data?.error?.message,
      });
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: any }) =>
      productApi.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: ['product-categories'] });
      toast({ title: 'تم تحديث المنتج بنجاح' });
      closeModal();
    },
    onError: (error: any) => {
      toast({
        variant: 'destructive',
        title: 'فشل تحديث المنتج',
        description: error.response?.data?.error?.message,
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => productApi.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['products'] });
      toast({ title: 'تم حذف المنتج بنجاح' });
    },
    onError: (error: any) => {
      toast({
        variant: 'destructive',
        title: 'فشل حذف المنتج',
        description: error.response?.data?.error?.message,
      });
    },
  });

  const imageUploadMutation = useMutation({
    mutationFn: (file: File) => productApi.uploadImage(file),
    onSuccess: (response) => {
      const imageUrl = response.data.data.imageUrl;
      setFormData({ ...formData, image: imageUrl });
      setIsUploadingImage(false);
      toast({ title: 'تم رفع الصورة بنجاح' });
    },
    onError: (error: any) => {
      setIsUploadingImage(false);
      toast({
        variant: 'destructive',
        title: 'فشل رفع الصورة',
        description: error.response?.data?.error?.message,
      });
    },
  });

  const openCreateModal = () => {
    setEditingProduct(null);
    setFormData({
      title: '',
      description: '',
      price: 0,
      currency: 'EGP',
      image: '',
      category: '',
      quantity: 0,
      freeShipping: false,
      variations: {
        sizes: [],
        colors: [],
      },
      extraFees: [],
      hideCodWhenAddOns: false,
    });
    setNewCategory('');
    setShowNewCategoryInput(false);
    setIsModalOpen(true);
  };

  const openEditModal = (product: Product) => {
    setEditingProduct(product);
    
    // Parse metadata for variations, quantity, hideCodWhenAddOns
    let quantity = 0;
    let variations = { sizes: [] as string[], colors: [] as string[] };
    let hideCodWhenAddOns = false;
    let extraFees: ExtraFee[] = [];
    
    if (product.metadata) {
      try {
        const metadata = JSON.parse(product.metadata);
        quantity = metadata.quantity || 0;
        variations = metadata.variations || { sizes: [], colors: [] };
        hideCodWhenAddOns = !!metadata.hideCodWhenAddOns;
      } catch (e) {
        // If metadata is not valid JSON, use defaults
      }
    }

    // Parse extraFeatures
    if (product.extraFeatures) {
      try {
        extraFees = JSON.parse(product.extraFeatures);
      } catch (e) {
        extraFees = [];
      }
    }

    setFormData({
      title: product.title,
      description: product.description || '',
      price: Number(product.price),
      currency: product.currency,
      image: product.image || '',
      category: product.category || '',
      quantity,
      freeShipping: product.freeShipping || false,
      variations,
      extraFees,
      hideCodWhenAddOns,
    });
    setNewCategory('');
    setShowNewCategoryInput(false);
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingProduct(null);
    setNewCategory('');
    setShowNewCategoryInput(false);
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate file type
    if (!file.type.startsWith('image/')) {
      toast({
        variant: 'destructive',
        title: 'خطأ',
        description: 'الرجاء اختيار ملف صورة',
      });
      return;
    }

    // Validate file size (10MB)
    if (file.size > 10 * 1024 * 1024) {
      toast({
        variant: 'destructive',
        title: 'خطأ',
        description: 'حجم الصورة يجب أن يكون أقل من 10 ميجابايت',
      });
      return;
    }

    setIsUploadingImage(true);
    imageUploadMutation.mutate(file);
  };

  const handleAddCategory = () => {
    if (newCategory.trim()) {
      setFormData({ ...formData, category: newCategory.trim() });
      setNewCategory('');
      setShowNewCategoryInput(false);
    }
  };

  const handleExcelUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate file type
    const validTypes = [
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.ms-excel',
      'text/csv'
    ];
    const isValidType = validTypes.includes(file.type) || 
      file.name.endsWith('.xlsx') || 
      file.name.endsWith('.xls') || 
      file.name.endsWith('.csv');

    if (!isValidType) {
      toast({
        variant: 'destructive',
        title: 'خطأ',
        description: 'الرجاء اختيار ملف Excel (.xlsx, .xls) أو CSV',
      });
      return;
    }

    // Validate file size (10MB)
    if (file.size > 10 * 1024 * 1024) {
      toast({
        variant: 'destructive',
        title: 'خطأ',
        description: 'حجم الملف يجب أن يكون أقل من 10 ميجابايت',
      });
      return;
    }

    setIsUploadingExcel(true);
    setExcelImportResult(null);

    try {
      const formData = new FormData();
      formData.append('file', file);

      const response = await api.post('/products/import-excel', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });

      setExcelImportResult(response.data.data);
      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: ['product-categories'] });
      
      toast({
        title: 'تم استيراد المنتجات',
        description: response.data.message,
      });
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'فشل استيراد المنتجات',
        description: error.response?.data?.error?.message || 'حدث خطأ أثناء الاستيراد',
      });
    } finally {
      setIsUploadingExcel(false);
    }
  };

  const downloadExcelTemplate = () => {
    // Create a simple CSV template
    const headers = ['name,price,category,description,sizes,image_url'];
    const example = ['منتج تجريبي,100,ملابس,وصف المنتج,"S,M,L,XL",https://example.com/image.jpg'];
    const csvContent = headers.join('\n') + '\n' + example.join('\n');
    
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'products_template.csv';
    link.click();
  };

  const handleVariationToggle = (type: 'sizes' | 'colors', value: string) => {
    const current = formData.variations[type];
    const updated = current.includes(value)
      ? current.filter((v) => v !== value)
      : [...current, value];
    
    setFormData({
      ...formData,
      variations: {
        ...formData.variations,
        [type]: updated,
      },
    });
  };

  const handleSubmit = () => {
    if (!formData.title || !formData.price) {
      toast({
        variant: 'destructive',
        title: 'الحقول المطلوبة',
        description: 'الاسم والسعر مطلوبان',
      });
      return;
    }

    const submitData = {
      title: formData.title,
      description: formData.description,
      price: formData.price,
      currency: formData.currency,
      image: formData.image,
      category: formData.category || null,
      quantity: formData.quantity,
      freeShipping: formData.freeShipping,
      variations: formData.variations,
      inStock: formData.quantity > 0,
      extraFeatures: formData.extraFees.length > 0 ? formData.extraFees : null,
      hideCodWhenAddOns: formData.hideCodWhenAddOns,
    };

    if (editingProduct) {
      updateMutation.mutate({ id: editingProduct.id, data: submitData });
    } else {
      createMutation.mutate(submitData);
    }
  };

  // Extra Fees handlers
  const addExtraFee = () => {
    const newFee: ExtraFee = {
      id: Date.now().toString(),
      name: '',
      nameAr: '',
      price: 0,
      description: '',
    };
    setFormData({
      ...formData,
      extraFees: [...formData.extraFees, newFee],
    });
  };

  const updateExtraFee = (id: string, field: keyof ExtraFee, value: string | number | boolean) => {
    setFormData({
      ...formData,
      extraFees: formData.extraFees.map((fee) =>
        fee.id === id ? { ...fee, [field]: value } : fee
      ),
    });
  };

  const removeExtraFee = (id: string) => {
    setFormData({
      ...formData,
      extraFees: formData.extraFees.filter((fee) => fee.id !== id),
    });
  };

  // Determine if variations should be shown
  const showSizeVariations = formData.category && (
    formData.category.toLowerCase().includes('ملابس') ||
    formData.category.toLowerCase().includes('clothing') ||
    formData.category.toLowerCase().includes('أحذية') ||
    formData.category.toLowerCase().includes('shoes')
  );

  const showClothingSizes = formData.category && (
    formData.category.toLowerCase().includes('ملابس') ||
    formData.category.toLowerCase().includes('clothing')
  );

  const showShoeSizes = formData.category && (
    formData.category.toLowerCase().includes('أحذية') ||
    formData.category.toLowerCase().includes('shoes')
  );

  return (
    <div className="min-h-screen" dir="rtl">
      <Header
        title="المنتجات"
        description="إدارة المنتجات للشات بوت الذكي"
      />

      <div className="p-3 sm:p-4 md:p-6 space-y-4 sm:space-y-6">
        {/* Actions Bar */}
        <div className="flex flex-col gap-3 sm:gap-4">
          {/* Search */}
          <div className="relative w-full">
            <Search className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-500" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="بحث في المنتجات..."
              className="pr-10 bg-slate-800/50 border-slate-700 text-white placeholder:text-gray-500"
            />
          </div>
          
          {/* Action Buttons - Scrollable on mobile */}
          <div className="flex gap-2 overflow-x-auto pb-2 hide-scrollbar -mx-3 px-3 sm:mx-0 sm:px-0 sm:flex-wrap">
            {companyData?.slug && (
              <>
                <Button
                  onClick={copyToClipboard}
                  variant="outline"
                  size="sm"
                  className="border-purple-600 text-purple-400 hover:bg-purple-600/20 whitespace-nowrap flex-shrink-0"
                >
                  {catalogLinkCopied ? (
                    <Check className="h-4 w-4 ml-1.5" />
                  ) : (
                    <Copy className="h-4 w-4 ml-1.5" />
                  )}
                  <span className="hidden sm:inline">{catalogLinkCopied ? 'تم النسخ!' : 'نسخ رابط الكتالوج'}</span>
                  <span className="sm:hidden">{catalogLinkCopied ? 'تم!' : 'نسخ'}</span>
                </Button>
                <a
                  href={catalogUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center rounded-md text-sm font-medium ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 border h-9 px-3 border-cyan-600 text-cyan-400 hover:bg-cyan-600/20 whitespace-nowrap flex-shrink-0"
                >
                  <ExternalLink className="h-4 w-4 ml-1.5" />
                  <span className="hidden sm:inline">عرض الكتالوج</span>
                  <span className="sm:hidden">الكتالوج</span>
                </a>
              </>
            )}
            <Button 
              onClick={() => setIsExcelModalOpen(true)} 
              variant="outline"
              size="sm"
              className="border-green-600 text-green-400 hover:bg-green-600/20 whitespace-nowrap flex-shrink-0"
            >
              <FileSpreadsheet className="h-4 w-4 ml-1.5" />
              <span className="hidden sm:inline">استيراد Excel</span>
              <span className="sm:hidden">استيراد</span>
            </Button>
            <Button onClick={openCreateModal} size="sm" className="bg-blue-600 hover:bg-blue-500 whitespace-nowrap flex-shrink-0">
              <Plus className="h-4 w-4 ml-1.5" />
              <span className="hidden sm:inline">إضافة منتج</span>
              <span className="sm:hidden">إضافة</span>
            </Button>
          </div>
        </div>

        {/* Products Grid */}
        {isLoading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-8 w-8 text-blue-400 animate-spin" />
          </div>
        ) : data?.length === 0 ? (
          <Card className="bg-slate-900/50 border-slate-800">
            <CardContent className="flex flex-col items-center justify-center py-8 sm:py-12 text-center px-4">
              <Package className="h-10 w-10 sm:h-12 sm:w-12 text-gray-600 mb-3 sm:mb-4" />
              <p className="text-gray-400 text-sm sm:text-base">لا توجد منتجات</p>
              <p className="text-xs sm:text-sm text-gray-500 mt-2">
                أضف منتجات يمكن للشات بوت الإشارة إليها
              </p>
              <Button onClick={openCreateModal} size="sm" className="mt-4 bg-blue-600 hover:bg-blue-500">
                <Plus className="h-4 w-4 ml-2" />
                إضافة منتج
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4 md:gap-6">
            {data?.map((product: Product) => (
              <Card key={product.id} className="bg-slate-900/50 border-slate-800 overflow-hidden hover:border-slate-700 transition-colors">
                {product.image && (
                  <div className="h-32 sm:h-40 bg-slate-800 flex items-center justify-center">
                    <img
                      src={
                        product.image.startsWith('http')
                          ? product.image
                          : product.image.startsWith('/')
                          ? `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000'}${product.image}`
                          : `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000'}/uploads/products/${product.image}`
                      }
                      alt={product.title}
                      className="h-full w-full object-cover"
                      onError={(e) => {
                        (e.target as HTMLImageElement).style.display = 'none';
                      }}
                    />
                  </div>
                )}
                <CardContent className="p-3 sm:p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      <h3 className="font-medium text-white truncate text-sm sm:text-base">{product.title}</h3>
                      <p className="text-xs sm:text-sm text-gray-400 line-clamp-2 mt-1">
                        {product.description || 'لا يوجد وصف'}
                      </p>
                    </div>
                    <Badge variant={product.inStock ? 'success' : 'secondary'} className="text-[10px] sm:text-xs flex-shrink-0">
                      {product.inStock ? 'متوفر' : 'نفد'}
                    </Badge>
                  </div>
                  <div className="flex items-center justify-between mt-3 sm:mt-4">
                    <div className="flex items-center text-base sm:text-lg font-bold text-white">
                      {Number(product.price).toFixed(0)}
                      <span className="text-xs sm:text-sm text-gray-400 mr-1">{product.currency}</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => openEditModal(product)}
                        className="text-gray-400 hover:text-white h-8 w-8 sm:h-9 sm:w-9"
                      >
                        <Pencil className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => {
                          if (confirm('هل تريد حذف هذا المنتج؟')) {
                            deleteMutation.mutate(product.id);
                          }
                        }}
                        className="text-gray-400 hover:text-red-400 h-8 w-8 sm:h-9 sm:w-9"
                      >
                        <Trash2 className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                      </Button>
                    </div>
                  </div>
                  {product.category && (
                    <Badge variant="outline" className="mt-2 text-[10px] sm:text-xs">
                      {product.category}
                    </Badge>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm">
          <Card className="w-full sm:max-w-3xl sm:mx-4 bg-slate-900 border-slate-700 max-h-[95vh] sm:max-h-[90vh] overflow-auto rounded-t-2xl sm:rounded-2xl">
            <CardHeader className="flex flex-row items-center justify-between border-b border-slate-800 px-4 sm:px-6 py-3 sm:py-4 sticky top-0 bg-slate-900 z-10">
              <div>
                <CardTitle className="text-white text-base sm:text-lg">
                  {editingProduct ? 'تعديل المنتج' : 'منتج جديد'}
                </CardTitle>
                <CardDescription className="text-xs sm:text-sm">
                  {editingProduct ? 'تحديث تفاصيل المنتج' : 'إضافة منتج جديد'}
                </CardDescription>
              </div>
              <Button variant="ghost" size="icon" onClick={closeModal} className="h-8 w-8 sm:h-9 sm:w-9">
                <X className="h-4 w-4" />
              </Button>
            </CardHeader>
            <CardContent className="space-y-4 p-4 sm:p-6">
              {/* Product Name */}
              <div className="space-y-2">
                <Label className="text-gray-300">اسم المنتج *</Label>
                <Input
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  placeholder="اسم المنتج"
                  className="bg-slate-800 border-slate-700 text-white"
                />
              </div>

              {/* Description */}
              <div className="space-y-2">
                <Label className="text-gray-300">الوصف القصير</Label>
                <Textarea
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  placeholder="وصف المنتج..."
                  rows={3}
                  className="bg-slate-800 border-slate-700 text-white"
                />
              </div>

              {/* Price and Currency */}
              <div className="grid md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className="text-gray-300">السعر (جنيه مصري) *</Label>
                  <Input
                    type="number"
                    step="0.01"
                    min="0"
                    value={formData.price}
                    onChange={(e) => setFormData({ ...formData, price: parseFloat(e.target.value) || 0 })}
                    placeholder="0.00"
                    className="bg-slate-800 border-slate-700 text-white"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-gray-300">العملة</Label>
                  <select
                    value={formData.currency}
                    onChange={(e) => setFormData({ ...formData, currency: e.target.value })}
                    className="w-full h-10 rounded-md bg-slate-800 border border-slate-700 text-white px-3"
                    disabled
                  >
                    <option value="EGP">جنيه مصري (EGP)</option>
                  </select>
                </div>
              </div>

              {/* Category */}
              <div className="space-y-2">
                <Label className="text-gray-300">التصنيف</Label>
                <div className="flex gap-2">
                  <select
                    value={formData.category}
                    onChange={(e) => {
                      if (e.target.value === '__new__') {
                        setShowNewCategoryInput(true);
                        setFormData({ ...formData, category: '' });
                      } else {
                        setFormData({ ...formData, category: e.target.value });
                        setShowNewCategoryInput(false);
                      }
                    }}
                    className="flex-1 h-10 rounded-md bg-slate-800 border border-slate-700 text-white px-3"
                  >
                    <option value="">اختر التصنيف</option>
                    {categories.map((cat: string) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                    <option value="__new__">+ إضافة تصنيف جديد</option>
                  </select>
                </div>
                {showNewCategoryInput && (
                  <div className="flex gap-2 mt-2">
                    <Input
                      value={newCategory}
                      onChange={(e) => setNewCategory(e.target.value)}
                      placeholder="اسم التصنيف الجديد"
                      className="bg-slate-800 border-slate-700 text-white"
                      onKeyPress={(e) => {
                        if (e.key === 'Enter') {
                          handleAddCategory();
                        }
                      }}
                    />
                    <Button
                      onClick={handleAddCategory}
                      size="sm"
                      className="bg-blue-600 hover:bg-blue-500"
                    >
                      إضافة
                    </Button>
                    <Button
                      onClick={() => {
                        setShowNewCategoryInput(false);
                        setNewCategory('');
                      }}
                      variant="ghost"
                      size="sm"
                    >
                      إلغاء
                    </Button>
                  </div>
                )}
              </div>

              {/* Image Upload */}
              <div className="space-y-2">
                <Label className="text-gray-300">صورة المنتج</Label>
                <div className="flex flex-col gap-2">
                  {formData.image ? (
                    <div className="relative">
                      <img
                        src={
                          formData.image.startsWith('http')
                            ? formData.image
                            : formData.image.startsWith('/')
                            ? `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000'}${formData.image}`
                            : `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000'}/uploads/products/${formData.image}`
                        }
                        alt="Product preview"
                        className="w-full h-48 object-cover rounded-lg border border-slate-700"
                        onError={(e) => {
                          (e.target as HTMLImageElement).style.display = 'none';
                        }}
                      />
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => setFormData({ ...formData, image: '' })}
                        className="absolute top-2 left-2 bg-black/50 hover:bg-black/70"
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  ) : (
                    <label className="flex flex-col items-center justify-center w-full h-32 border-2 border-dashed border-slate-700 rounded-lg cursor-pointer bg-slate-800/50 hover:bg-slate-800 transition-colors">
                      <div className="flex flex-col items-center justify-center pt-5 pb-6">
                        {isUploadingImage ? (
                          <Loader2 className="h-8 w-8 text-blue-400 animate-spin mb-2" />
                        ) : (
                          <Upload className="h-8 w-8 text-gray-400 mb-2" />
                        )}
                        <p className="text-sm text-gray-400">
                          {isUploadingImage ? 'جاري الرفع...' : 'انقر لرفع صورة'}
                        </p>
                      </div>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleImageUpload}
                        className="hidden"
                        disabled={isUploadingImage}
                      />
                    </label>
                  )}
                </div>
              </div>

              {/* Quantity */}
              <div className="space-y-2">
                <Label className="text-gray-300">الكمية المتوفرة</Label>
                <Input
                  type="number"
                  min="0"
                  value={formData.quantity}
                  onChange={(e) => setFormData({ ...formData, quantity: parseInt(e.target.value) || 0 })}
                  placeholder="0"
                  className="bg-slate-800 border-slate-700 text-white"
                />
              </div>

              {/* Free Shipping */}
              <div className="flex items-center gap-3 p-4 bg-slate-800/50 rounded-lg border border-slate-700">
                <input
                  type="checkbox"
                  id="freeShipping"
                  checked={formData.freeShipping}
                  onChange={(e) => setFormData({ ...formData, freeShipping: e.target.checked })}
                  className="w-5 h-5 rounded border-slate-600 bg-slate-700 text-emerald-500 focus:ring-emerald-500"
                />
                <div className="flex-1">
                  <Label htmlFor="freeShipping" className="text-white font-medium cursor-pointer">
                    شحن مجاني
                  </Label>
                  <p className="text-xs text-gray-500 mt-1">
                    عند تفعيل هذا الخيار، لن يتم احتساب تكلفة شحن لهذا المنتج
                  </p>
                </div>
              </div>

              {/* Extra Fees / Customization Options */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <Label className="text-gray-300">رسوم إضافية / خيارات التخصيص</Label>
                  <Button
                    type="button"
                    onClick={addExtraFee}
                    variant="outline"
                    size="sm"
                    className="border-blue-600 text-blue-400 hover:bg-blue-600/20"
                  >
                    <Plus className="h-4 w-4 ml-1" />
                    إضافة
                  </Button>
                </div>
                
                {formData.extraFees.length > 0 && (
                  <div className="space-y-3 p-3 bg-slate-800/50 rounded-lg border border-slate-700">
                    {formData.extraFees.map((fee, index) => (
                      <div key={fee.id} className="space-y-2 pb-3 border-b border-slate-700 last:border-0 last:pb-0">
                        <div className="flex items-center justify-between">
                          <span className="text-sm text-gray-400">خيار {index + 1}</span>
                          <Button
                            type="button"
                            onClick={() => removeExtraFee(fee.id)}
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-red-400 hover:text-red-300 hover:bg-red-400/10"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <Input
                              value={fee.name}
                              onChange={(e) => updateExtraFee(fee.id, 'name', e.target.value)}
                              placeholder="اسم الخيار (بالإنجليزية)"
                              className="bg-slate-800 border-slate-700 text-white text-sm"
                            />
                          </div>
                          <div>
                            <Input
                              value={fee.nameAr || ''}
                              onChange={(e) => updateExtraFee(fee.id, 'nameAr', e.target.value)}
                              placeholder="اسم الخيار (بالعربية)"
                              className="bg-slate-800 border-slate-700 text-white text-sm"
                            />
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <Input
                              type="number"
                              min="0"
                              step="0.01"
                              value={fee.price}
                              onChange={(e) => updateExtraFee(fee.id, 'price', parseFloat(e.target.value) || 0)}
                              placeholder="السعر الإضافي"
                              className="bg-slate-800 border-slate-700 text-white text-sm"
                            />
                          </div>
                          <div>
                            <Input
                              value={fee.description || ''}
                              onChange={(e) => updateExtraFee(fee.id, 'description', e.target.value)}
                              placeholder="وصف اختياري"
                              className="bg-slate-800 border-slate-700 text-white text-sm"
                            />
                          </div>
                        </div>
                        {/* Per-extra COD restriction */}
                        <div className="flex items-center gap-2 mt-2 p-2 rounded bg-slate-900/50">
                          <input
                            type="checkbox"
                            id={`requireOnlinePayment-${fee.id}`}
                            checked={fee.requireOnlinePayment || false}
                            onChange={(e) => updateExtraFee(fee.id, 'requireOnlinePayment', e.target.checked)}
                            className="w-4 h-4 rounded border-slate-600 bg-slate-700 text-amber-500 focus:ring-amber-500"
                          />
                          <label htmlFor={`requireOnlinePayment-${fee.id}`} className="text-xs text-amber-200 cursor-pointer">
                            يتطلب دفع إلكتروني (لا يسمح بالدفع عند الاستلام)
                          </label>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                
                <p className="text-xs text-gray-500">
                  الرسوم الإضافية تضاف لسعر المنتج عند اختيارها من قبل العميل (مثل: تغليف هدية، توصيل سريع، تخصيص...)
                </p>
                {formData.extraFees.length > 0 && (
                  <div className="flex items-start gap-3 p-3 mt-2 rounded-lg border border-amber-600/40 bg-amber-500/5">
                    <input
                      type="checkbox"
                      id="hideCodWhenAddOns"
                      checked={formData.hideCodWhenAddOns}
                      onChange={(e) => setFormData({ ...formData, hideCodWhenAddOns: e.target.checked })}
                      className="w-5 h-5 mt-0.5 rounded border-slate-600 bg-slate-700 text-amber-500 focus:ring-amber-500"
                    />
                    <div className="flex-1">
                      <Label htmlFor="hideCodWhenAddOns" className="text-amber-200 font-medium cursor-pointer">
                        الخيارات الإضافية غير مصرح لها بالدفع عند الاستلام
                      </Label>
                      <p className="text-xs text-gray-500 mt-1">
                        عند تفعيل هذا الخيار، يختفي خيار الدفع عند الاستلام إذا اختار العميل أي خيار إضافي لهذا المنتج
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {/* Variations - Sizes (Clothing) */}
              {showClothingSizes && (
                <div className="space-y-2">
                  <Label className="text-gray-300">المقاسات المتوفرة (ملابس)</Label>
                  <div className="flex flex-wrap gap-2">
                    {CLOTHING_SIZES.map((size) => (
                      <button
                        key={size}
                        type="button"
                        onClick={() => handleVariationToggle('sizes', size)}
                        className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                          formData.variations.sizes.includes(size)
                            ? 'bg-blue-600 text-white'
                            : 'bg-slate-800 text-gray-300 hover:bg-slate-700 border border-slate-700'
                        }`}
                      >
                        {size}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Variations - Sizes (Shoes) */}
              {showShoeSizes && (
                <div className="space-y-2">
                  <Label className="text-gray-300">المقاسات المتوفرة (أحذية)</Label>
                  <div className="flex flex-wrap gap-2">
                    {SHOE_SIZES.map((size) => (
                      <button
                        key={size}
                        type="button"
                        onClick={() => handleVariationToggle('sizes', size)}
                        className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                          formData.variations.sizes.includes(size)
                            ? 'bg-blue-600 text-white'
                            : 'bg-slate-800 text-gray-300 hover:bg-slate-700 border border-slate-700'
                        }`}
                      >
                        {size}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Variations - Colors */}
              {formData.category && (
                <div className="space-y-2">
                  <Label className="text-gray-300">الألوان المتوفرة</Label>
                  <div className="flex flex-wrap gap-2">
                    {COLORS.map((color) => (
                      <button
                        key={color.value}
                        type="button"
                        onClick={() => handleVariationToggle('colors', color.value)}
                        className={`px-4 py-2 rounded-md text-sm font-medium transition-colors flex items-center gap-2 ${
                          formData.variations.colors.includes(color.value)
                            ? 'bg-blue-600 text-white'
                            : 'bg-slate-800 text-gray-300 hover:bg-slate-700 border border-slate-700'
                        }`}
                      >
                        <span
                          className="w-4 h-4 rounded-full border border-slate-600"
                          style={{ backgroundColor: color.hex }}
                        />
                        {color.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Submit Buttons */}
              <div className="flex justify-end gap-2 pt-4 border-t border-slate-800">
                <Button variant="ghost" onClick={closeModal}>
                  إلغاء
                </Button>
                <Button
                  onClick={handleSubmit}
                  disabled={createMutation.isPending || updateMutation.isPending || isUploadingImage}
                  className="bg-blue-600 hover:bg-blue-500"
                >
                  {(createMutation.isPending || updateMutation.isPending) && (
                    <Loader2 className="h-4 w-4 ml-2 animate-spin" />
                  )}
                  {editingProduct ? 'تحديث' : 'إنشاء'}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Excel Import Modal */}
      {isExcelModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
          <Card className="w-full max-w-lg mx-4 bg-slate-900 border-slate-700">
            <CardHeader className="flex flex-row items-center justify-between border-b border-slate-800">
              <div>
                <CardTitle className="text-white flex items-center gap-2">
                  <FileSpreadsheet className="h-5 w-5 text-green-400" />
                  استيراد منتجات من Excel
                </CardTitle>
                <CardDescription>
                  قم برفع ملف Excel أو CSV يحتوي على المنتجات
                </CardDescription>
              </div>
              <Button 
                variant="ghost" 
                size="icon" 
                onClick={() => {
                  setIsExcelModalOpen(false);
                  setExcelImportResult(null);
                }}
              >
                <X className="h-4 w-4" />
              </Button>
            </CardHeader>
            <CardContent className="space-y-4 pt-6">
              {/* Template Download */}
              <div className="p-4 bg-slate-800/50 rounded-lg border border-slate-700">
                <h4 className="text-white font-medium mb-2">قالب الملف</h4>
                <p className="text-sm text-gray-400 mb-3">
                  قم بتحميل القالب واملأه بالمنتجات ثم ارفعه
                </p>
                <Button 
                  variant="outline" 
                  size="sm" 
                  onClick={downloadExcelTemplate}
                  className="border-slate-600 text-gray-300 hover:bg-slate-700"
                >
                  <Download className="h-4 w-4 ml-2" />
                  تحميل القالب
                </Button>
              </div>

              {/* Column Mapping Info */}
              <div className="p-4 bg-blue-500/10 rounded-lg border border-blue-500/30">
                <h4 className="text-blue-400 font-medium mb-2">الأعمدة المطلوبة</h4>
                <ul className="text-sm text-gray-400 space-y-1">
                  <li>• <span className="text-white">name</span> أو <span className="text-white">الاسم</span> - اسم المنتج (مطلوب)</li>
                  <li>• <span className="text-white">price</span> أو <span className="text-white">السعر</span> - سعر المنتج</li>
                  <li>• <span className="text-white">category</span> أو <span className="text-white">التصنيف</span> - التصنيف</li>
                  <li>• <span className="text-white">description</span> أو <span className="text-white">الوصف</span> - الوصف</li>
                  <li>• <span className="text-white">sizes</span> أو <span className="text-white">المقاسات</span> - المقاسات (S,M,L)</li>
                  <li>• <span className="text-white">image_url</span> أو <span className="text-white">الصورة</span> - رابط الصورة</li>
                </ul>
              </div>

              {/* Upload Area */}
              <div className="space-y-2">
                <Label className="text-gray-300">ملف Excel أو CSV</Label>
                <label className="flex flex-col items-center justify-center w-full h-32 border-2 border-dashed border-slate-700 rounded-lg cursor-pointer bg-slate-800/50 hover:bg-slate-800 transition-colors">
                  <div className="flex flex-col items-center justify-center pt-5 pb-6">
                    {isUploadingExcel ? (
                      <>
                        <Loader2 className="h-8 w-8 text-green-400 animate-spin mb-2" />
                        <p className="text-sm text-gray-400">جاري استيراد المنتجات...</p>
                      </>
                    ) : (
                      <>
                        <Upload className="h-8 w-8 text-gray-400 mb-2" />
                        <p className="text-sm text-gray-400">انقر لرفع ملف Excel أو CSV</p>
                        <p className="text-xs text-gray-500 mt-1">.xlsx, .xls, .csv</p>
                      </>
                    )}
                  </div>
                  <input
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    onChange={handleExcelUpload}
                    className="hidden"
                    disabled={isUploadingExcel}
                  />
                </label>
              </div>

              {/* Import Results */}
              {excelImportResult && (
                <div className="p-4 bg-slate-800/50 rounded-lg border border-slate-700 space-y-3">
                  <h4 className="text-white font-medium flex items-center gap-2">
                    {excelImportResult.imported > 0 ? (
                      <CheckCircle className="h-5 w-5 text-green-400" />
                    ) : (
                      <AlertCircle className="h-5 w-5 text-yellow-400" />
                    )}
                    نتائج الاستيراد
                  </h4>
                  
                  <div className="grid grid-cols-2 gap-2 text-sm">
                    <div className="flex justify-between p-2 bg-slate-900/50 rounded">
                      <span className="text-gray-400">إجمالي الصفوف:</span>
                      <span className="text-white">{excelImportResult.total}</span>
                    </div>
                    <div className="flex justify-between p-2 bg-green-500/10 rounded border border-green-500/30">
                      <span className="text-green-400">تم الاستيراد:</span>
                      <span className="text-green-400 font-medium">{excelImportResult.imported}</span>
                    </div>
                    <div className="flex justify-between p-2 bg-yellow-500/10 rounded border border-yellow-500/30">
                      <span className="text-yellow-400">تم التخطي:</span>
                      <span className="text-yellow-400">{excelImportResult.skipped}</span>
                    </div>
                    <div className="flex justify-between p-2 bg-blue-500/10 rounded border border-blue-500/30">
                      <span className="text-blue-400">تصنيفات جديدة:</span>
                      <span className="text-blue-400">{excelImportResult.categoriesCreated}</span>
                    </div>
                  </div>

                  {excelImportResult.errors.length > 0 && (
                    <div className="mt-2">
                      <p className="text-sm text-red-400 mb-1">الأخطاء:</p>
                      <ScrollArea className="h-24">
                        <ul className="text-xs text-gray-400 space-y-1">
                          {excelImportResult.errors.map((err, idx) => (
                            <li key={idx} className="text-red-300">
                              صف {err.row}: {err.error}
                            </li>
                          ))}
                        </ul>
                      </ScrollArea>
                    </div>
                  )}
                </div>
              )}

              {/* Close Button */}
              <div className="flex justify-end pt-4 border-t border-slate-800">
                <Button 
                  onClick={() => {
                    setIsExcelModalOpen(false);
                    setExcelImportResult(null);
                  }}
                  className="bg-blue-600 hover:bg-blue-500"
                >
                  إغلاق
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
