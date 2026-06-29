'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Header } from '@/components/dashboard/header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/components/ui/use-toast';
import { useLanguageStore } from '@/stores/language.store';
import { websiteApi, companyApi } from '@/lib/api';
import {
  Plus,
  Edit3,
  Trash2,
  GripVertical,
  Loader2,
  Layers,
  X,
  Eye,
  EyeOff,
  Globe,
  Search,
} from 'lucide-react';

interface Category {
  id: string;
  name: string;
  nameAr?: string;
  nameEn?: string;
  slug: string;
  description?: string;
  descriptionAr?: string;
  descriptionEn?: string;
  icon?: string;
  sortOrder: number;
  isActive: boolean;
  showOnWebsite?: boolean;
  _count?: {
    products: number;
  };
}

export default function CategoriesPage() {
  const { language } = useLanguageStore();
  const isRTL = language === 'ar';
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [showModal, setShowModal] = useState(false);

  // Fetch categories
  const { data: categories = [], isLoading } = useQuery({
    queryKey: ['categories'],
    queryFn: async () => {
      const response = await websiteApi.getCategories();
      return response.data.data as Category[];
    },
  });

  // Fetch company
  const { data: company } = useQuery({
    queryKey: ['company', 'current'],
    queryFn: async () => {
      const response = await companyApi.getCurrent();
      return response.data.data;
    },
  });

  // Create category
  const createMutation = useMutation({
    mutationFn: async (data: Partial<Category>) => {
      const response = await websiteApi.createCategory(data);
      return response.data.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['categories'] });
      setShowModal(false);
      setEditingCategory(null);
      toast({ title: isRTL ? 'تم إنشاء التصنيف بنجاح' : 'Category created successfully' });
    },
    onError: (error: any) => {
      toast({
        variant: 'destructive',
        title: isRTL ? 'فشل في إنشاء التصنيف' : 'Failed to create category',
        description: error.response?.data?.error?.message,
      });
    },
  });

  // Update category
  const updateMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: Partial<Category> }) => {
      const response = await websiteApi.updateCategory(id, data);
      return response.data.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['categories'] });
      setShowModal(false);
      setEditingCategory(null);
      toast({ title: isRTL ? 'تم تحديث التصنيف بنجاح' : 'Category updated successfully' });
    },
    onError: (error: any) => {
      toast({
        variant: 'destructive',
        title: isRTL ? 'فشل في تحديث التصنيف' : 'Failed to update category',
        description: error.response?.data?.error?.message,
      });
    },
  });

  // Delete category
  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await websiteApi.deleteCategory(id);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['categories'] });
      toast({ title: isRTL ? 'تم حذف التصنيف' : 'Category deleted' });
    },
    onError: (error: any) => {
      toast({
        variant: 'destructive',
        title: isRTL ? 'فشل في حذف التصنيف' : 'Failed to delete category',
        description: error.response?.data?.error?.message,
      });
    },
  });

  // Toggle active status
  const toggleActiveMutation = useMutation({
    mutationFn: async ({ id, isActive }: { id: string; isActive: boolean }) => {
      const response = await websiteApi.updateCategory(id, { isActive });
      return response.data.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['categories'] });
    },
  });

  // Toggle website visibility
  const toggleWebsiteMutation = useMutation({
    mutationFn: async ({ id, showOnWebsite }: { id: string; showOnWebsite: boolean }) => {
      const response = await websiteApi.updateCategory(id, { showOnWebsite });
      return response.data.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['categories'] });
      toast({ title: isRTL ? 'تم تحديث إعدادات العرض' : 'Display settings updated' });
    },
  });

  // Filter categories
  const filteredCategories = categories.filter(cat => {
    const searchLower = search.toLowerCase();
    return !search || 
      cat.name?.toLowerCase().includes(searchLower) ||
      cat.nameAr?.toLowerCase().includes(searchLower) ||
      cat.nameEn?.toLowerCase().includes(searchLower) ||
      cat.slug?.toLowerCase().includes(searchLower);
  });

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const data = {
      nameAr: formData.get('nameAr') as string,
      nameEn: formData.get('nameEn') as string,
      slug: formData.get('slug') as string || undefined,
      descriptionAr: formData.get('descriptionAr') as string,
      descriptionEn: formData.get('descriptionEn') as string,
      icon: formData.get('icon') as string,
      showOnWebsite: formData.get('showOnWebsite') === 'on',
    };

    if (editingCategory) {
      updateMutation.mutate({ id: editingCategory.id, data });
    } else {
      createMutation.mutate(data);
    }
  };

  return (
    <div className="min-h-screen" dir={isRTL ? 'rtl' : 'ltr'}>
      <Header
        title={isRTL ? 'إدارة التصنيفات' : 'Category Management'}
        description={isRTL ? 'تنظيم منتجاتك في تصنيفات' : 'Organize your products into categories'}
      />

      <div className="p-4 md:p-6 space-y-6">
        {/* Actions Bar */}
        <Card className="bg-slate-900/50 border-slate-800">
          <CardContent className="p-4">
            <div className="flex flex-col md:flex-row gap-4 items-start md:items-center justify-between">
              <div className="relative flex-1 max-w-md">
                <Search className={`absolute ${isRTL ? 'right-3' : 'left-3'} top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400`} />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={isRTL ? 'بحث عن تصنيف...' : 'Search categories...'}
                  className={`bg-slate-800 border-slate-700 text-white ${isRTL ? 'pr-10' : 'pl-10'}`}
                />
              </div>

              <Button
                onClick={() => {
                  setEditingCategory(null);
                  setShowModal(true);
                }}
                className="bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500"
              >
                <Plus className={`h-4 w-4 ${isRTL ? 'ml-2' : 'mr-2'}`} />
                {isRTL ? 'إضافة تصنيف' : 'Add Category'}
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Categories List */}
        {isLoading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-8 w-8 text-blue-400 animate-spin" />
          </div>
        ) : filteredCategories.length === 0 ? (
          <Card className="bg-slate-900/50 border-slate-800">
            <CardContent className="p-12 text-center">
              <Layers className="h-16 w-16 mx-auto text-gray-600 mb-4" />
              <h3 className="text-lg font-medium text-white mb-2">
                {search 
                  ? (isRTL ? 'لا توجد نتائج' : 'No results found')
                  : (isRTL ? 'لا توجد تصنيفات' : 'No Categories')
                }
              </h3>
              <p className="text-gray-400 mb-6">
                {search 
                  ? (isRTL ? 'جرب كلمات بحث أخرى' : 'Try different search terms')
                  : (isRTL ? 'أضف تصنيفات لتنظيم منتجاتك' : 'Add categories to organize your products')
                }
              </p>
              {!search && (
                <Button
                  onClick={() => {
                    setEditingCategory(null);
                    setShowModal(true);
                  }}
                  className="bg-blue-600 hover:bg-blue-500"
                >
                  <Plus className={`h-4 w-4 ${isRTL ? 'ml-2' : 'mr-2'}`} />
                  {isRTL ? 'إضافة أول تصنيف' : 'Add First Category'}
                </Button>
              )}
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-3">
            {filteredCategories.map((category, index) => (
              <Card key={category.id} className="bg-slate-900/50 border-slate-800">
                <CardContent className="p-4">
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-4 flex-1">
                      <div className="flex items-center gap-2 text-gray-500">
                        <GripVertical className="h-4 w-4 cursor-grab" />
                        <span className="text-sm w-6">#{index + 1}</span>
                      </div>

                      {category.icon && (
                        <span className="text-2xl">{category.icon}</span>
                      )}

                      <div className="flex-1">
                        <h4 className="font-medium text-white">
                          {isRTL ? (category.nameAr || category.name) : (category.nameEn || category.name)}
                        </h4>
                        <div className="flex items-center gap-2 text-sm text-gray-400">
                          <span className="font-mono">/{category.slug}</span>
                          {category._count?.products !== undefined && (
                            <>
                              <span>•</span>
                              <span>
                                {category._count.products} {isRTL ? 'منتج' : 'products'}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      {/* Show on Website Toggle */}
                      <div className="flex items-center gap-2">
                        <Globe className="h-4 w-4 text-gray-500" />
                        <Switch
                          checked={category.showOnWebsite ?? true}
                          onCheckedChange={(checked) => {
                            toggleWebsiteMutation.mutate({
                              id: category.id,
                              showOnWebsite: checked
                            });
                          }}
                        />
                      </div>

                      {/* Active Toggle */}
                      <div className="flex items-center gap-2">
                        {category.isActive ? (
                          <Eye className="h-4 w-4 text-green-500" />
                        ) : (
                          <EyeOff className="h-4 w-4 text-gray-500" />
                        )}
                        <Switch
                          checked={category.isActive}
                          onCheckedChange={(checked) => {
                            toggleActiveMutation.mutate({
                              id: category.id,
                              isActive: checked
                            });
                          }}
                        />
                      </div>

                      {/* Edit */}
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => {
                          setEditingCategory(category);
                          setShowModal(true);
                        }}
                        className="text-gray-400 hover:text-white"
                      >
                        <Edit3 className="h-4 w-4" />
                      </Button>

                      {/* Delete */}
                      <Button
                        variant="ghost"
                        size="icon"
                        className="text-red-400 hover:text-red-300 hover:bg-red-500/10"
                        onClick={() => {
                          if (confirm(isRTL ? 'هل أنت متأكد من حذف هذا التصنيف؟' : 'Are you sure you want to delete this category?')) {
                            deleteMutation.mutate(category.id);
                          }
                        }}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {/* Category Form Modal */}
        {showModal && (
          <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
            <Card className="bg-slate-900 border-slate-800 w-full max-w-lg max-h-[90vh] overflow-y-auto">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="text-white">
                    {editingCategory
                      ? (isRTL ? 'تعديل التصنيف' : 'Edit Category')
                      : (isRTL ? 'إضافة تصنيف جديد' : 'Add New Category')
                    }
                  </CardTitle>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => {
                      setShowModal(false);
                      setEditingCategory(null);
                    }}
                    className="text-gray-400 hover:text-white"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label className="text-gray-300">الاسم (عربي) *</Label>
                      <Input
                        name="nameAr"
                        defaultValue={editingCategory?.nameAr || ''}
                        placeholder="التصنيف"
                        className="bg-slate-800 border-slate-700 text-white"
                        dir="rtl"
                        required
                      />
                    </div>
                    <div className="space-y-2">
                      <Label className="text-gray-300">Name (English)</Label>
                      <Input
                        name="nameEn"
                        defaultValue={editingCategory?.nameEn || ''}
                        placeholder="Category"
                        className="bg-slate-800 border-slate-700 text-white"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label className="text-gray-300">Slug ({isRTL ? 'اختياري' : 'optional'})</Label>
                    <Input
                      name="slug"
                      defaultValue={editingCategory?.slug || ''}
                      placeholder="category-slug"
                      className="bg-slate-800 border-slate-700 text-white font-mono"
                    />
                    <p className="text-xs text-gray-500">
                      {isRTL ? 'سيتم إنشاؤه تلقائياً إذا تُرك فارغاً' : 'Will be auto-generated if left empty'}
                    </p>
                  </div>

                  <div className="space-y-2">
                    <Label className="text-gray-300">{isRTL ? 'الأيقونة (Emoji)' : 'Icon (Emoji)'}</Label>
                    <Input
                      name="icon"
                      defaultValue={editingCategory?.icon || ''}
                      placeholder="📦"
                      className="bg-slate-800 border-slate-700 text-white text-center text-2xl"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label className="text-gray-300">الوصف (عربي)</Label>
                      <Textarea
                        name="descriptionAr"
                        defaultValue={editingCategory?.descriptionAr || ''}
                        placeholder="وصف التصنيف"
                        className="bg-slate-800 border-slate-700 text-white"
                        dir="rtl"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label className="text-gray-300">Description (English)</Label>
                      <Textarea
                        name="descriptionEn"
                        defaultValue={editingCategory?.descriptionEn || ''}
                        placeholder="Category description"
                        className="bg-slate-800 border-slate-700 text-white"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between p-4 bg-slate-800/50 rounded-xl">
                    <div>
                      <Label className="text-gray-300">{isRTL ? 'عرض في الموقع' : 'Show on Website'}</Label>
                      <p className="text-xs text-gray-500">
                        {isRTL ? 'عرض هذا التصنيف في موقعك الإلكتروني' : 'Display this category on your website'}
                      </p>
                    </div>
                    <Switch
                      name="showOnWebsite"
                      defaultChecked={editingCategory?.showOnWebsite ?? true}
                    />
                  </div>

                  <div className="flex gap-3 justify-end pt-4">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        setShowModal(false);
                        setEditingCategory(null);
                      }}
                      className="border-slate-600"
                    >
                      {isRTL ? 'إلغاء' : 'Cancel'}
                    </Button>
                    <Button
                      type="submit"
                      disabled={createMutation.isPending || updateMutation.isPending}
                      className="bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500"
                    >
                      {(createMutation.isPending || updateMutation.isPending) && (
                        <Loader2 className={`h-4 w-4 animate-spin ${isRTL ? 'ml-2' : 'mr-2'}`} />
                      )}
                      {editingCategory
                        ? (isRTL ? 'تحديث' : 'Update')
                        : (isRTL ? 'إنشاء' : 'Create')
                      }
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}



