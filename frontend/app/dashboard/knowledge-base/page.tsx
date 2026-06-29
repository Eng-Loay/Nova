'use client';

import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { Header } from '@/components/dashboard/header';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { knowledgeBaseApi, welcomeMessageApi, companyApi } from '@/lib/api';
import { useToast } from '@/components/ui/use-toast';
import { formatRelativeTime, truncate } from '@/lib/utils';
import { UnifiedOnboarding } from '@/components/dashboard/unified-onboarding';
import {
  Plus,
  Search,
  Loader2,
  Pencil,
  Trash2,
  X,
  Power,
  Download,
  Upload,
  Image as ImageIcon,
  MessageSquare,
  Bot,
  Sparkles,
  Settings2,
  ChevronDown,
  Zap,
  ArrowRight,
} from 'lucide-react';

interface KnowledgeEntry {
  id: string;
  title: string;
  content: string;
  category: string | null;
  tags: string | null;
  priority: number;
  isActive: boolean;
  imageUrl?: string | null;
  sendImageToUsers?: boolean;
  updatedAt: string;
}

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://workflow.anmka.com/chatbot-api';

export default function KnowledgeBasePage() {
  const { toast } = useToast();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<KnowledgeEntry | null>(null);
  const [formData, setFormData] = useState({
    title: '',
    content: '',
    category: '',
    tags: '',
    priority: 0,
    imageUrl: '',
    sendImageToUsers: false,
  });
  const [isImporting, setIsImporting] = useState(false);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  
  // Mode: 'unified-onboarding' (new smart flow) or 'onboarding' (chat-based) or 'advanced' (original knowledge base UI)
  const [mode, setMode] = useState<'unified-onboarding' | 'onboarding' | 'advanced'>('unified-onboarding');
  const [showModeSwitch, setShowModeSwitch] = useState(false);

  // Check if user is in onboarding or AI is not configured
  const { data: company, isLoading: companyLoading } = useQuery({
    queryKey: ['company', 'current'],
    queryFn: async () => {
      const response = await companyApi.getCurrent();
      return response.data.data;
    },
  });

  const isAIConfigured = company?.isAIConfigured;

  // Helper function to get full image URL
  const getImageUrl = (url: string | null | undefined) => {
    if (!url) return '';
    if (url.startsWith('http')) return url;
    return `${API_URL}${url.startsWith('/') ? '' : '/'}${url}`;
  };
  const [isWelcomeModalOpen, setIsWelcomeModalOpen] = useState(false);
  const [welcomeFormData, setWelcomeFormData] = useState({
    message: '',
    imageUrl: '',
    isActive: false,
  });
  const [isUploadingWelcomeImage, setIsUploadingWelcomeImage] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['knowledge-base', search],
    queryFn: async () => {
      const response = await knowledgeBaseApi.list({ search, limit: 50 });
      return response.data.data;
    },
  });

  // Check if user has existing data - if so, show "improve" mode instead of full onboarding
  const hasExistingData = data && data.length > 0;

  // Check for onboarding flag in URL or localStorage
  const isOnboardingFlow = typeof window !== 'undefined' && (
    window.location.search.includes('onboarding=true') || 
    localStorage.getItem('onboarding_step')
  );

  // Auto-switch modes based on state
  useEffect(() => {
    // If AI is not configured OR in onboarding flow, show unified onboarding
    if (!isAIConfigured || isOnboardingFlow) {
      setMode('unified-onboarding');
    } else if (hasExistingData && data && data.length >= 3) {
      // If AI is configured and has data, show advanced mode
      setMode('advanced');
    }
  }, [isAIConfigured, hasExistingData, data?.length, isOnboardingFlow]);

  const createMutation = useMutation({
    mutationFn: (data: any) => knowledgeBaseApi.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['knowledge-base'] });
      toast({ title: 'تم إنشاء المُدخل بنجاح' });
      closeModal();
    },
    onError: (error: any) => {
      toast({
        variant: 'destructive',
        title: 'فشل إنشاء المُدخل',
        description: error.response?.data?.error?.message,
      });
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: any }) =>
      knowledgeBaseApi.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['knowledge-base'] });
      toast({ title: 'تم تحديث المُدخل بنجاح' });
      closeModal();
    },
    onError: (error: any) => {
      toast({
        variant: 'destructive',
        title: 'فشل تحديث المُدخل',
        description: error.response?.data?.error?.message,
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => knowledgeBaseApi.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['knowledge-base'] });
      toast({ title: 'تم حذف المُدخل بنجاح' });
    },
    onError: (error: any) => {
      toast({
        variant: 'destructive',
        title: 'فشل حذف المُدخل',
        description: error.response?.data?.error?.message,
      });
    },
  });

  const toggleMutation = useMutation({
    mutationFn: (id: string) => knowledgeBaseApi.toggle(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['knowledge-base'] });
    },
  });

  const exportMutation = useMutation({
    mutationFn: async () => {
      const response = await knowledgeBaseApi.export();
      return response.data.data;
    },
    onSuccess: (entries) => {
      // Create JSON file and download
      const dataStr = JSON.stringify(entries, null, 2);
      const dataBlob = new Blob([dataStr], { type: 'application/json' });
      const url = URL.createObjectURL(dataBlob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `knowledge-base-export-${new Date().toISOString().split('T')[0]}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      toast({ title: `تم تصدير ${entries.length} مُدخل بنجاح` });
    },
    onError: (error: any) => {
      toast({
        variant: 'destructive',
        title: 'فشل التصدير',
        description: error.response?.data?.error?.message,
      });
    },
  });

  const importMutation = useMutation({
    mutationFn: (entries: any[]) => knowledgeBaseApi.bulkImport(entries),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['knowledge-base'] });
      toast({ title: `تم استيراد ${result.data.count} مُدخل بنجاح` });
      setIsImporting(false);
    },
    onError: (error: any) => {
      toast({
        variant: 'destructive',
        title: 'فشل الاستيراد',
        description: error.response?.data?.error?.message,
      });
      setIsImporting(false);
    },
  });

  // Welcome Message queries and mutations
  const { data: welcomeMessageData } = useQuery({
    queryKey: ['welcome-message'],
    queryFn: async () => {
      const response = await welcomeMessageApi.get();
      return response.data.data;
    },
  });

  const welcomeUpdateMutation = useMutation({
    mutationFn: (data: any) => welcomeMessageApi.update(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['welcome-message'] });
      toast({ title: 'تم تحديث رسالة الترحيب بنجاح' });
      setIsWelcomeModalOpen(false);
    },
    onError: (error: any) => {
      toast({
        variant: 'destructive',
        title: 'فشل تحديث رسالة الترحيب',
        description: error.response?.data?.error?.message,
      });
    },
  });

  const handleWelcomeImageUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setIsUploadingWelcomeImage(true);
    try {
      const response = await welcomeMessageApi.uploadImage(file);
      setWelcomeFormData({ ...welcomeFormData, imageUrl: response.data.data.imageUrl });
      toast({ title: 'تم رفع الصورة بنجاح' });
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'فشل رفع الصورة',
        description: error.response?.data?.error?.message,
      });
    } finally {
      setIsUploadingWelcomeImage(false);
      event.target.value = '';
    }
  };

  const openWelcomeModal = () => {
    if (welcomeMessageData) {
      setWelcomeFormData({
        message: welcomeMessageData.message || '',
        imageUrl: welcomeMessageData.imageUrl || '',
        isActive: welcomeMessageData.isActive || false,
      });
    }
    setIsWelcomeModalOpen(true);
  };

  const handleWelcomeSubmit = () => {
    if (!welcomeFormData.message.trim()) {
      toast({
        variant: 'destructive',
        title: 'الرسالة مطلوبة',
      });
      return;
    }
    welcomeUpdateMutation.mutate(welcomeFormData);
  };

  const handleExport = () => {
    exportMutation.mutate();
  };

  const handleImport = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!file.name.endsWith('.json')) {
      toast({
        variant: 'destructive',
        title: 'خطأ',
        description: 'يجب أن يكون الملف بصيغة JSON',
      });
      return;
    }

    setIsImporting(true);
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const content = e.target?.result as string;
        const entries = JSON.parse(content);
        
        if (!Array.isArray(entries)) {
          throw new Error('الملف يجب أن يحتوي على مصفوفة من المُدخلات');
        }

        // Validate entries structure
        const validEntries = entries.filter((entry: any) => {
          return entry.title && entry.content;
        });

        if (validEntries.length === 0) {
          throw new Error('لا توجد مُدخلات صحيحة في الملف');
        }

        importMutation.mutate(validEntries);
      } catch (error: any) {
        toast({
          variant: 'destructive',
          title: 'خطأ في قراءة الملف',
          description: error.message || 'تأكد من صحة تنسيق الملف',
        });
        setIsImporting(false);
      }
    };
    reader.readAsText(file);
    
    // Reset input
    event.target.value = '';
  };

  const handleImageUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setIsUploadingImage(true);
    try {
      const response = await knowledgeBaseApi.uploadImage(file);
      setFormData({ ...formData, imageUrl: response.data.data.imageUrl });
      toast({ title: 'تم رفع الصورة بنجاح' });
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'فشل رفع الصورة',
        description: error.response?.data?.error?.message,
      });
    } finally {
      setIsUploadingImage(false);
      event.target.value = '';
    }
  };

  const openCreateModal = () => {
    setEditingEntry(null);
    setFormData({
      title: '',
      content: '',
      category: '',
      tags: '',
      priority: 0,
      imageUrl: '',
      sendImageToUsers: false,
    });
    setIsModalOpen(true);
  };

  const openEditModal = (entry: KnowledgeEntry) => {
    setEditingEntry(entry);
    setFormData({
      title: entry.title,
      content: entry.content,
      category: entry.category || '',
      tags: entry.tags || '',
      priority: entry.priority,
      imageUrl: entry.imageUrl || '',
      sendImageToUsers: entry.sendImageToUsers || false,
    });
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingEntry(null);
    setFormData({
      title: '',
      content: '',
      category: '',
      tags: '',
      priority: 0,
      imageUrl: '',
      sendImageToUsers: false,
    });
  };

  const handleSubmit = () => {
    if (!formData.title || !formData.content) {
      toast({
        variant: 'destructive',
        title: 'العنوان والمحتوى مطلوبان',
      });
      return;
    }

    if (editingEntry) {
      updateMutation.mutate({ id: editingEntry.id, data: formData });
    } else {
      createMutation.mutate(formData);
    }
  };

  const handleOnboardingComplete = () => {
    queryClient.invalidateQueries({ queryKey: ['knowledge-base'] });
    queryClient.invalidateQueries({ queryKey: ['company'] });
    // Clear onboarding flags
    localStorage.removeItem('onboarding_step');
    router.push('/dashboard/preview-chat');
  };

  // Show loading while checking company status
  if (companyLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950">
        <div className="text-center">
          <Loader2 className="h-12 w-12 text-[#2663EB] animate-spin mx-auto mb-4" />
          <p className="text-gray-400">جاري التحميل...</p>
        </div>
      </div>
    );
  }

  // Unified Onboarding Mode (new smart flow with intro)
  if (mode === 'unified-onboarding') {
    return <UnifiedOnboarding onComplete={handleOnboardingComplete} />;
  }

  // Legacy Onboarding Mode View (kept for backwards compatibility)
  if (mode === 'onboarding') {
    return <UnifiedOnboarding onComplete={handleOnboardingComplete} />;
  }

  // Advanced Mode View (Original Knowledge Base UI)
  return (
    <div className="min-h-screen" dir="rtl">
      <Header
        title="إعدادات البوت"
        description="إدارة محتوى ومعرفة البوت"
      />

      <div className="p-6 space-y-6">
        {/* Improve Bot Entry Point for existing users */}
        {hasExistingData && (
          <Card className="bg-gradient-to-r from-purple-900/50 to-blue-900/50 border-purple-700/50">
            <CardContent className="p-4 md:p-6">
              <div className="flex flex-col md:flex-row items-start md:items-center gap-4">
                <div className="p-3 bg-purple-500/20 rounded-xl">
                  <Sparkles className="h-6 w-6 text-purple-400" />
                </div>
                <div className="flex-1">
                  <h3 className="text-white font-bold text-lg mb-1">خلّي البوت يفهم أكتر 🧠</h3>
                  <p className="text-gray-400 text-sm">
                    أضف معلومات جديدة أو حسّن ردود البوت من خلال المحادثة
                  </p>
                </div>
                <Button
                  onClick={() => setMode('onboarding')}
                  className="bg-purple-600 hover:bg-purple-500 w-full md:w-auto"
                >
                  <Zap className="h-4 w-4 ml-2" />
                  تحسين البوت
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Actions Bar */}
        <div className="flex flex-col sm:flex-row gap-4 justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-500" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="بحث في المحتوى..."
              className="pr-10 bg-slate-800/50 border-slate-700 text-white placeholder:text-gray-500"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              onClick={openWelcomeModal}
              variant="outline"
              size="sm"
              className="border-slate-700 text-white hover:bg-slate-800 text-xs md:text-sm"
            >
              <MessageSquare className="h-3 w-3 md:h-4 md:w-4 ml-1 md:ml-2" />
              <span className="hidden sm:inline">رسالة ترحيب</span>
              <span className="sm:hidden">ترحيب</span>
            </Button>
            <Button
              onClick={handleExport}
              disabled={exportMutation.isPending}
              variant="outline"
              size="sm"
              className="border-slate-700 text-white hover:bg-slate-800 text-xs md:text-sm"
            >
              {exportMutation.isPending ? (
                <Loader2 className="h-3 w-3 md:h-4 md:w-4 ml-1 md:ml-2 animate-spin" />
              ) : (
                <Download className="h-3 w-3 md:h-4 md:w-4 ml-1 md:ml-2" />
              )}
              <span className="hidden sm:inline">تصدير</span>
            </Button>
            <label className="cursor-pointer">
              <Button
                variant="outline"
                size="sm"
                className="border-slate-700 text-white hover:bg-slate-800 pointer-events-none text-xs md:text-sm"
                type="button"
                disabled={isImporting || importMutation.isPending}
              >
                {isImporting || importMutation.isPending ? (
                  <Loader2 className="h-3 w-3 md:h-4 md:w-4 ml-1 md:ml-2 animate-spin" />
                ) : (
                  <Upload className="h-3 w-3 md:h-4 md:w-4 ml-1 md:ml-2" />
                )}
                <span className="hidden sm:inline">استيراد</span>
              </Button>
              <input
                type="file"
                accept=".json"
                onChange={handleImport}
                className="hidden"
                disabled={isImporting || importMutation.isPending}
              />
            </label>
            <Button 
              onClick={openCreateModal} 
              className="bg-blue-600 hover:bg-blue-500 text-xs md:text-sm"
              size="sm"
            >
              <Plus className="h-3 w-3 md:h-4 md:w-4 ml-1 md:ml-2" />
              <span className="hidden sm:inline">إضافة محتوى</span>
              <span className="sm:hidden">إضافة</span>
            </Button>
          </div>
        </div>

        {/* Entries List */}
        <Card className="bg-slate-900/50 border-slate-800">
          <CardContent className="p-0">
            {isLoading ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="h-8 w-8 text-blue-400 animate-spin" />
              </div>
            ) : data?.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center">
                <Bot className="h-12 w-12 text-gray-600 mb-4" />
                <p className="text-gray-400">البوت جاهز يتعلم!</p>
                <p className="text-sm text-gray-500 mt-2">
                  ابدأ بإضافة معلومات عن منتجاتك أو خدماتك
                </p>
                <Button onClick={() => setMode('onboarding')} className="mt-4 bg-purple-600 hover:bg-purple-500">
                  <Sparkles className="h-4 w-4 ml-2" />
                  ابدأ الإعداد السريع
                </Button>
              </div>
            ) : (
              <ScrollArea className="h-[400px] md:h-[600px]">
                <div className="divide-y divide-slate-800">
                  {data?.map((entry: KnowledgeEntry) => (
                    <div
                      key={entry.id}
                      className="p-3 md:p-4 hover:bg-slate-800/50 transition-colors"
                    >
                      <div className="flex items-start gap-2 md:gap-4">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-1">
                            <h3 className="font-medium text-white truncate">
                              {entry.title}
                            </h3>
                            {entry.category && (
                              <Badge variant="secondary" className="text-xs">
                                {entry.category}
                              </Badge>
                            )}
                            {!entry.isActive && (
                              <Badge variant="outline" className="text-xs text-yellow-400 border-yellow-400">
                                غير نشط
                              </Badge>
                            )}
                          </div>
                          <p className="text-sm text-gray-400 line-clamp-2">
                            {truncate(entry.content, 150)}
                          </p>
                          {entry.imageUrl && (
                            <div className="flex items-center gap-2 mt-2">
                              <ImageIcon className="h-3 w-3 text-blue-400" />
                              <span className="text-xs text-blue-400">يحتوي على صورة</span>
                              {entry.sendImageToUsers && (
                                <span className="text-xs text-green-400">• يُرسل للمستخدمين</span>
                              )}
                            </div>
                          )}
                          <p className="text-xs text-gray-500 mt-2">
                            آخر تحديث {formatRelativeTime(entry.updatedAt)}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => toggleMutation.mutate(entry.id)}
                            className="text-gray-400 hover:text-white"
                          >
                            <Power className={`h-4 w-4 ${entry.isActive ? 'text-green-400' : ''}`} />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => openEditModal(entry)}
                            className="text-gray-400 hover:text-white"
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => {
                              if (confirm('هل تريد حذف هذا المحتوى؟')) {
                                deleteMutation.mutate(entry.id);
                              }
                            }}
                            className="text-gray-400 hover:text-red-400"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </ScrollArea>
            )}
          </CardContent>
        </Card>

        {/* Quick switch back to onboarding mode */}
        {hasExistingData && (
          <div className="text-center">
            <Button
              variant="ghost"
              onClick={() => setMode('onboarding')}
              className="text-gray-500 hover:text-gray-300 text-sm"
            >
              <Sparkles className="h-4 w-4 ml-2" />
              العودة للإعداد السريع
            </Button>
          </div>
        )}
      </div>

      {/* Modal - Mobile Friendly */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/50 backdrop-blur-sm p-0 md:p-4">
          <Card className="w-full max-w-2xl mx-0 md:mx-4 bg-slate-900 border-t md:border border-slate-700 rounded-t-2xl md:rounded-2xl max-h-[90vh] overflow-y-auto">
            <CardHeader className="flex flex-row items-center justify-between border-b border-slate-800">
              <div>
                <CardTitle className="text-white">
                  {editingEntry ? 'تعديل المحتوى' : 'محتوى جديد'}
                </CardTitle>
                <CardDescription>
                  {editingEntry ? 'تحديث محتوى البوت' : 'إضافة معلومات جديدة للبوت'}
                </CardDescription>
              </div>
              <Button variant="ghost" size="icon" onClick={closeModal}>
                <X className="h-4 w-4" />
              </Button>
            </CardHeader>
            <CardContent className="space-y-3 md:space-y-4 pt-4 md:pt-6 p-4 md:p-6">
              <div className="space-y-2">
                <Label className="text-gray-300">العنوان</Label>
                <Input
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  placeholder="مثال: سياسة الإرجاع"
                  className="bg-slate-800 border-slate-700 text-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className="text-gray-300">التصنيف</Label>
                  <Input
                    value={formData.category}
                    onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                    placeholder="مثال: السياسات"
                    className="bg-slate-800 border-slate-700 text-white"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-gray-300">الأولوية (0-10)</Label>
                  <Input
                    type="number"
                    min={0}
                    max={10}
                    value={formData.priority}
                    onChange={(e) => setFormData({ ...formData, priority: parseInt(e.target.value) || 0 })}
                    className="bg-slate-800 border-slate-700 text-white"
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label className="text-gray-300">المحتوى</Label>
                <Textarea
                  value={formData.content}
                  onChange={(e) => setFormData({ ...formData, content: e.target.value })}
                  placeholder="أدخل المحتوى..."
                  className="min-h-[200px] bg-slate-800 border-slate-700 text-white"
                />
              </div>
              <div className="space-y-2">
                <Label className="text-gray-300">الصورة (اختياري)</Label>
                <div className="flex gap-2">
                  <label htmlFor="knowledge-base-image-upload" className="cursor-pointer flex-1">
                    <Button
                      type="button"
                      variant="outline"
                      className="w-full border-slate-700 text-white hover:bg-slate-800"
                      disabled={isUploadingImage}
                      onClick={(e) => {
                        e.preventDefault();
                        document.getElementById('knowledge-base-image-upload')?.click();
                      }}
                    >
                      {isUploadingImage ? (
                        <Loader2 className="h-4 w-4 ml-2 animate-spin" />
                      ) : (
                        <ImageIcon className="h-4 w-4 ml-2" />
                      )}
                      {formData.imageUrl ? 'تغيير الصورة' : 'رفع صورة'}
                    </Button>
                    <input
                      id="knowledge-base-image-upload"
                      type="file"
                      accept="image/*"
                      onChange={handleImageUpload}
                      className="hidden"
                      disabled={isUploadingImage}
                    />
                  </label>
                  {formData.imageUrl && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => setFormData({ ...formData, imageUrl: '' })}
                      className="text-red-400 hover:text-red-300"
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  )}
                </div>
                {formData.imageUrl && (
                  <div className="mt-2">
                    <img
                      src={formData.imageUrl}
                      alt="Preview"
                      className="max-w-full h-32 object-cover rounded border border-slate-700"
                    />
                  </div>
                )}
                <div className="flex items-center gap-2 mt-2">
                  <input
                    type="checkbox"
                    id="sendImageToUsers"
                    checked={formData.sendImageToUsers}
                    onChange={(e) => setFormData({ ...formData, sendImageToUsers: e.target.checked })}
                    className="w-4 h-4 rounded border-slate-700 bg-slate-800 text-blue-600"
                  />
                  <Label htmlFor="sendImageToUsers" className="text-gray-300 cursor-pointer">
                    إرسال الصورة للمستخدمين عند استخدام هذا المحتوى
                  </Label>
                </div>
              </div>
              <div className="space-y-2">
                <Label className="text-gray-300">الوسوم (مفصولة بفاصلة)</Label>
                <Input
                  value={formData.tags}
                  onChange={(e) => setFormData({ ...formData, tags: e.target.value })}
                  placeholder="مثال: إرجاع، استرداد، سياسة"
                  className="bg-slate-800 border-slate-700 text-white"
                />
              </div>
              <div className="flex justify-end gap-2 pt-4">
                <Button variant="ghost" onClick={closeModal}>
                  إلغاء
                </Button>
                <Button
                  onClick={handleSubmit}
                  disabled={createMutation.isPending || updateMutation.isPending}
                  className="bg-blue-600 hover:bg-blue-500"
                >
                  {(createMutation.isPending || updateMutation.isPending) ? (
                    <Loader2 className="h-4 w-4 ml-2 animate-spin" />
                  ) : null}
                  {editingEntry ? 'تحديث' : 'إنشاء'}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Welcome Message Modal - Mobile Friendly */}
      {isWelcomeModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/50 backdrop-blur-sm p-0 md:p-4">
          <Card className="w-full max-w-2xl mx-0 md:mx-4 bg-slate-900 border-t md:border border-slate-700 rounded-t-2xl md:rounded-2xl max-h-[90vh] overflow-y-auto">
            <CardHeader className="flex flex-row items-center justify-between border-b border-slate-800">
              <div>
                <CardTitle className="text-white">رسالة الترحيب</CardTitle>
                <CardDescription>
                  رسالة ترحيبية تُرسل للعملاء في بداية المحادثة
                </CardDescription>
              </div>
              <Button variant="ghost" size="icon" onClick={() => setIsWelcomeModalOpen(false)}>
                <X className="h-4 w-4" />
              </Button>
            </CardHeader>
            <CardContent className="space-y-3 md:space-y-4 pt-4 md:pt-6 p-4 md:p-6">
              <div className="space-y-2">
                <Label className="text-gray-300">الرسالة</Label>
                <Textarea
                  value={welcomeFormData.message}
                  onChange={(e) => setWelcomeFormData({ ...welcomeFormData, message: e.target.value })}
                  placeholder="أهلاً بيك! 👋 كيف أقدر أساعدك النهاردة؟"
                  className="min-h-[150px] bg-slate-800 border-slate-700 text-white"
                />
              </div>
              <div className="space-y-2">
                <Label className="text-gray-300">الصورة (اختياري)</Label>
                <div className="flex gap-2">
                  <label htmlFor="welcome-message-image-upload" className="cursor-pointer flex-1">
                    <Button
                      type="button"
                      variant="outline"
                      className="w-full border-slate-700 text-white hover:bg-slate-800"
                      disabled={isUploadingWelcomeImage}
                      onClick={(e) => {
                        e.preventDefault();
                        document.getElementById('welcome-message-image-upload')?.click();
                      }}
                    >
                      {isUploadingWelcomeImage ? (
                        <Loader2 className="h-4 w-4 ml-2 animate-spin" />
                      ) : (
                        <ImageIcon className="h-4 w-4 ml-2" />
                      )}
                      {welcomeFormData.imageUrl ? 'تغيير الصورة' : 'رفع صورة'}
                    </Button>
                    <input
                      id="welcome-message-image-upload"
                      type="file"
                      accept="image/*"
                      onChange={handleWelcomeImageUpload}
                      className="hidden"
                      disabled={isUploadingWelcomeImage}
                    />
                  </label>
                  {welcomeFormData.imageUrl && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => setWelcomeFormData({ ...welcomeFormData, imageUrl: '' })}
                      className="text-red-400 hover:text-red-300"
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  )}
                </div>
                {welcomeFormData.imageUrl && (
                  <div className="mt-2">
                    <img
                      src={getImageUrl(welcomeFormData.imageUrl)}
                      alt="Preview"
                      className="max-w-full h-32 object-cover rounded border border-slate-700"
                      onError={(e) => {
                        console.error('Image load error:', welcomeFormData.imageUrl);
                        e.currentTarget.style.display = 'none';
                      }}
                    />
                  </div>
                )}
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="welcomeActive"
                  checked={welcomeFormData.isActive}
                  onChange={(e) => setWelcomeFormData({ ...welcomeFormData, isActive: e.target.checked })}
                  className="w-4 h-4 rounded border-slate-700 bg-slate-800 text-blue-600"
                />
                <Label htmlFor="welcomeActive" className="text-gray-300 cursor-pointer">
                  تفعيل رسالة الترحيب
                </Label>
              </div>
              <div className="flex justify-end gap-2 pt-4">
                <Button variant="ghost" onClick={() => setIsWelcomeModalOpen(false)}>
                  إلغاء
                </Button>
                <Button
                  onClick={handleWelcomeSubmit}
                  disabled={welcomeUpdateMutation.isPending}
                  className="bg-blue-600 hover:bg-blue-500"
                >
                  {welcomeUpdateMutation.isPending ? (
                    <Loader2 className="h-4 w-4 ml-2 animate-spin" />
                  ) : null}
                  حفظ
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
