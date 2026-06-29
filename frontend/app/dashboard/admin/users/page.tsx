'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Header } from '@/components/dashboard/header';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Checkbox } from '@/components/ui/checkbox';
import { Textarea } from '@/components/ui/textarea';
import { adminApi } from '@/lib/api';
import api from '@/lib/api';
import { useToast } from '@/components/ui/use-toast';
import { useAuthStore } from '@/stores/auth.store';
import { useLanguageStore } from '@/stores/language.store';
import { useRouter } from 'next/navigation';
import { t, getDirection } from '@/lib/i18n';
import { getInitials, formatCurrency } from '@/lib/utils';
import {
  Loader2,
  Search,
  Users,
  Building2,
  Mail,
  Shield,
  LogIn,
  Edit,
  Trash2,
  ChevronLeft,
  ChevronRight,
  UserCheck,
  UserX,
  Phone,
  Crown,
  Clock,
  XCircle,
  Globe,
  GlobeIcon,
  Send,
  MessageSquare,
  Coins,
  Package,
  X,
  Save,
  Filter,
  FileSpreadsheet,
  Download,
  Bot,
  CheckCircle,
  AlertCircle,
} from 'lucide-react';

export default function AdminUsersPage() {
  const { toast } = useToast();
  const { login } = useAuthStore();
  const { language } = useLanguageStore();
  const router = useRouter();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [roleFilter, setRoleFilter] = useState('');
  const [hasWebsiteFilter, setHasWebsiteFilter] = useState('');
  const [subscriptionFilter, setSubscriptionFilter] = useState('');
  const [planFilter, setPlanFilter] = useState('');
  const [businessTypeFilter, setBusinessTypeFilter] = useState(''); // 'ai' or 'store' or ''

  // Multi-select state
  const [selectedUsers, setSelectedUsers] = useState<string[]>([]);
  const [showMessageModal, setShowMessageModal] = useState(false);
  const [messageType, setMessageType] = useState<'email' | 'sms' | 'both'>('email');
  const [messageSubject, setMessageSubject] = useState('');
  const [messageContent, setMessageContent] = useState('');

  // Edit subscription modal
  const [showEditModal, setShowEditModal] = useState(false);
  const [editingUser, setEditingUser] = useState<any>(null);
  const [selectedPlanId, setSelectedPlanId] = useState('');
  
  // Export state
  const [isExporting, setIsExporting] = useState(false);

  // Fetch users
  const { data: usersData, isLoading } = useQuery({
    queryKey: ['admin-users', page, search, roleFilter, hasWebsiteFilter, subscriptionFilter, planFilter, businessTypeFilter],
    queryFn: async () => {
      const params: any = { page, limit: 20 };
      if (search) params.search = search;
      if (roleFilter) params.role = roleFilter;
      if (hasWebsiteFilter) params.hasWebsite = hasWebsiteFilter;
      if (subscriptionFilter) params.subscriptionStatus = subscriptionFilter;
      if (planFilter) params.plan = planFilter;
      if (businessTypeFilter) params.businessType = businessTypeFilter;
      const response = await adminApi.listUsers(params);
      return response.data;
    },
  });

  // Fetch available plans
  const { data: plansData } = useQuery({
    queryKey: ['admin-plans'],
    queryFn: async () => {
      const response = await api.get('/auth/admin/plans');
      return response.data.data;
    },
  });

  // Login as user mutation
  const loginAsMutation = useMutation({
    mutationFn: (userId: string) => adminApi.loginAsUser(userId),
    onSuccess: (response) => {
      const { user, accessToken, refreshToken } = response.data.data;
      login(user, accessToken, refreshToken);
      toast({
        title: language === 'ar' ? 'تم الدخول كمستخدم' : 'Logged in as user',
        description: user.email,
      });
      router.push('/dashboard/overview');
    },
    onError: (error: any) => {
      toast({
        variant: 'destructive',
        title: language === 'ar' ? 'فشل الدخول' : 'Login failed',
        description: error.response?.data?.error?.message,
      });
    },
  });

  // Delete user mutation
  const deleteMutation = useMutation({
    mutationFn: (userId: string) => adminApi.deleteUser(userId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      toast({
        title: language === 'ar' ? 'تم حذف المستخدم' : 'User deleted',
      });
    },
    onError: (error: any) => {
      toast({
        variant: 'destructive',
        title: language === 'ar' ? 'فشل الحذف' : 'Delete failed',
        description: error.response?.data?.error?.message,
      });
    },
  });

  // Send message mutation
  const sendMessageMutation = useMutation({
    mutationFn: async () => {
      const response = await api.post('/auth/users/send-message', {
        userIds: selectedUsers,
        type: messageType,
        subject: messageSubject,
        message: messageContent,
      });
      return response.data;
    },
    onSuccess: (data) => {
      toast({
        title: language === 'ar' ? 'تم إرسال الرسائل' : 'Messages sent',
        description: `${data.data.emailsSent} ${language === 'ar' ? 'بريد' : 'emails'}, ${data.data.smsSent} SMS`,
      });
      setShowMessageModal(false);
      setSelectedUsers([]);
      setMessageContent('');
      setMessageSubject('');
    },
    onError: (error: any) => {
      toast({
        variant: 'destructive',
        title: language === 'ar' ? 'فشل الإرسال' : 'Send failed',
        description: error.response?.data?.error?.message,
      });
    },
  });

  // Update subscription mutation
  const updateSubscriptionMutation = useMutation({
    mutationFn: async () => {
      const response = await api.post(`/auth/users/${editingUser.id}/update-subscription`, {
        planId: selectedPlanId,
        resetMessages: true,
      });
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      toast({
        title: language === 'ar' ? 'تم تحديث الاشتراك' : 'Subscription updated',
      });
      setShowEditModal(false);
      setEditingUser(null);
      setSelectedPlanId('');
    },
    onError: (error: any) => {
      toast({
        variant: 'destructive',
        title: language === 'ar' ? 'فشل التحديث' : 'Update failed',
        description: error.response?.data?.error?.message,
      });
    },
  });

  // Export users to Excel
  const handleExportUsers = async () => {
    try {
      setIsExporting(true);
      const response = await adminApi.exportUsers();
      
      // Create blob and download
      const blob = new Blob([response.data], { 
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' 
      });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `users-export-${new Date().toISOString().split('T')[0]}.xlsx`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
      
      toast({
        title: language === 'ar' ? 'تم التصدير بنجاح' : 'Export successful',
        description: language === 'ar' ? 'تم تحميل ملف Excel' : 'Excel file downloaded',
      });
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: language === 'ar' ? 'فشل التصدير' : 'Export failed',
        description: error.response?.data?.error?.message || error.message,
      });
    } finally {
      setIsExporting(false);
    }
  };

  const getRoleBadge = (role: string) => {
    switch (role) {
      case 'SUPER_ADMIN':
        return <Badge className="bg-purple-500">{language === 'ar' ? 'مدير عام' : 'Super Admin'}</Badge>;
      case 'ADMIN':
        return <Badge className="bg-blue-500">{language === 'ar' ? 'مدير' : 'Admin'}</Badge>;
      default:
        return <Badge variant="secondary">{language === 'ar' ? 'مستخدم' : 'User'}</Badge>;
    }
  };

  const getSubscriptionBadge = (status: string) => {
    switch (status) {
      case 'subscribed':
        return (
          <Badge className="bg-green-500/20 text-green-400 border-green-500/30 flex items-center gap-1 w-fit">
            <Crown className="h-3 w-3" />
            {language === 'ar' ? 'مشترك' : 'Subscribed'}
          </Badge>
        );
      case 'trial':
        return (
          <Badge className="bg-blue-500/20 text-blue-400 border-blue-500/30 flex items-center gap-1 w-fit">
            <Clock className="h-3 w-3" />
            {language === 'ar' ? 'تجريبي' : 'Trial'}
          </Badge>
        );
      case 'expired':
        return (
          <Badge className="bg-orange-500/20 text-orange-400 border-orange-500/30 flex items-center gap-1 w-fit">
            <XCircle className="h-3 w-3" />
            {language === 'ar' ? 'منتهي' : 'Expired'}
          </Badge>
        );
      default:
        return (
          <Badge className="bg-gray-500/20 text-gray-400 border-gray-500/30 flex items-center gap-1 w-fit">
            <XCircle className="h-3 w-3" />
            {language === 'ar' ? 'غير مشترك' : 'Inactive'}
          </Badge>
        );
    }
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
  };

  const handleSelectAll = () => {
    if (selectedUsers.length === users.length) {
      setSelectedUsers([]);
    } else {
      setSelectedUsers(users.map((u: any) => u.id));
    }
  };

  const handleSelectUser = (userId: string) => {
    if (selectedUsers.includes(userId)) {
      setSelectedUsers(selectedUsers.filter(id => id !== userId));
    } else {
      setSelectedUsers([...selectedUsers, userId]);
    }
  };

  const users = usersData?.data || [];
  const pagination = usersData?.pagination || { page: 1, totalPages: 1, total: 0 };

  return (
    <div className="min-h-screen" dir={getDirection(language)}>
      <Header
        title={t('admin.userList', language)}
        description={t('admin.desc', language)}
      />

      <div className="p-6 space-y-6">
        {/* Search and Filters */}
        <Card className="bg-slate-900/50 border-slate-800">
          <CardContent className="pt-6">
            <form onSubmit={handleSearch} className="space-y-4">
              <div className="flex flex-wrap gap-4">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-500" />
                  <Input
                    placeholder={language === 'ar' ? 'بحث بالاسم أو البريد أو الهاتف...' : 'Search by name, email, or phone...'}
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="pl-10 bg-slate-800 border-slate-700 text-white"
                  />
                </div>
                <Button type="submit" className="bg-blue-600 hover:bg-blue-500">
                  <Search className="h-4 w-4 mr-2" />
                  {t('common.search', language)}
                </Button>
                <Button 
                  type="button" 
                  onClick={handleExportUsers}
                  disabled={isExporting}
                  className="bg-green-600 hover:bg-green-500"
                >
                  {isExporting ? (
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  ) : (
                    <FileSpreadsheet className="h-4 w-4 mr-2" />
                  )}
                  {language === 'ar' ? 'تصدير Excel' : 'Export Excel'}
                </Button>
              </div>
              
              <div className="flex flex-wrap gap-4">
                <select
                  value={roleFilter}
                  onChange={(e) => { setRoleFilter(e.target.value); setPage(1); }}
                  className="h-10 rounded-md bg-slate-800 border border-slate-700 text-white px-3 min-w-[150px]"
                >
                  <option value="">{language === 'ar' ? 'كل الأدوار' : 'All Roles'}</option>
                  <option value="SUPER_ADMIN">{language === 'ar' ? 'مدير عام' : 'Super Admin'}</option>
                  <option value="ADMIN">{language === 'ar' ? 'مدير' : 'Admin'}</option>
                  <option value="USER">{language === 'ar' ? 'مستخدم' : 'User'}</option>
                </select>

                <select
                  value={hasWebsiteFilter}
                  onChange={(e) => { setHasWebsiteFilter(e.target.value); setPage(1); }}
                  className="h-10 rounded-md bg-slate-800 border border-slate-700 text-white px-3 min-w-[150px]"
                >
                  <option value="">{language === 'ar' ? 'الموقع الإلكتروني' : 'Website'}</option>
                  <option value="true">{language === 'ar' ? 'لديه موقع' : 'Has Website'}</option>
                  <option value="false">{language === 'ar' ? 'بدون موقع' : 'No Website'}</option>
                </select>

                <select
                  value={subscriptionFilter}
                  onChange={(e) => { setSubscriptionFilter(e.target.value); setPage(1); }}
                  className="h-10 rounded-md bg-slate-800 border border-slate-700 text-white px-3 min-w-[150px]"
                >
                  <option value="">{language === 'ar' ? 'حالة الاشتراك' : 'Subscription Status'}</option>
                  <option value="subscribed">{language === 'ar' ? 'مشترك' : 'Subscribed'}</option>
                  <option value="trial">{language === 'ar' ? 'تجريبي' : 'Trial'}</option>
                  <option value="expired">{language === 'ar' ? 'منتهي' : 'Expired'}</option>
                  <option value="inactive">{language === 'ar' ? 'غير نشط' : 'Inactive'}</option>
                </select>

                <select
                  value={planFilter}
                  onChange={(e) => { setPlanFilter(e.target.value); setPage(1); }}
                  className="h-10 rounded-md bg-slate-800 border border-slate-700 text-white px-3 min-w-[150px]"
                >
                  <option value="">{language === 'ar' ? 'الباقة' : 'Plan'}</option>
                  <option value="TRIAL">{language === 'ar' ? 'تجريبي' : 'Trial'}</option>
                  <option value="BASIC">{language === 'ar' ? 'أساسي' : 'Basic'}</option>
                  <option value="PRO">{language === 'ar' ? 'احترافي' : 'Pro'}</option>
                  <option value="ENTERPRISE">{language === 'ar' ? 'مؤسسات' : 'Enterprise'}</option>
                </select>

                <select
                  value={businessTypeFilter}
                  onChange={(e) => { setBusinessTypeFilter(e.target.value); setPage(1); }}
                  className="h-10 rounded-md bg-slate-800 border border-slate-700 text-white px-3 min-w-[150px]"
                >
                  <option value="">{language === 'ar' ? 'نوع الخدمة' : 'Service Type'}</option>
                  <option value="ai">{language === 'ar' ? 'مستخدمي AI' : 'AI Users'}</option>
                  <option value="ecommerce">{language === 'ar' ? 'مستخدمي المتاجر' : 'Store Users'}</option>
                </select>
              </div>
            </form>
          </CardContent>
        </Card>

        {/* Multi-select Actions */}
        {selectedUsers.length > 0 && (
          <Card className="bg-blue-900/30 border-blue-500/30">
            <CardContent className="py-4">
              <div className="flex items-center justify-between flex-wrap gap-4">
                <span className="text-white">
                  {selectedUsers.length} {language === 'ar' ? 'مستخدم محدد' : 'users selected'}
                </span>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    className="border-green-500/30 text-green-400 hover:bg-green-500/20"
                    onClick={() => setShowMessageModal(true)}
                  >
                    <Send className="h-4 w-4 mr-2" />
                    {language === 'ar' ? 'إرسال رسالة' : 'Send Message'}
                  </Button>
                  <Button
                    variant="outline"
                    className="border-slate-500/30 text-gray-400"
                    onClick={() => setSelectedUsers([])}
                  >
                    {language === 'ar' ? 'إلغاء التحديد' : 'Clear Selection'}
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Stats */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Card className="bg-slate-900/50 border-slate-800">
            <CardContent className="pt-6">
              <div className="flex items-center gap-4">
                <div className="p-3 rounded-lg bg-blue-500/20">
                  <Users className="h-6 w-6 text-blue-400" />
                </div>
                <div>
                  <p className="text-sm text-gray-400">{t('admin.totalUsers', language)}</p>
                  <p className="text-2xl font-bold text-white">{pagination.total}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Users Table */}
        <Card className="bg-slate-900/50 border-slate-800">
          <CardHeader>
            <CardTitle className="text-white flex items-center gap-2">
              <Users className="h-5 w-5 text-blue-400" />
              {t('admin.userList', language)}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="h-8 w-8 text-blue-400 animate-spin" />
              </div>
            ) : users.length === 0 ? (
              <div className="text-center py-8 text-gray-400">
                {language === 'ar' ? 'لا يوجد مستخدمون' : 'No users found'}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-slate-700">
                      <th className="text-left py-3 px-4">
                        <Checkbox 
                          checked={selectedUsers.length === users.length && users.length > 0}
                          onCheckedChange={handleSelectAll}
                        />
                      </th>
                      <th className="text-left py-3 px-4 text-gray-400 font-medium">{t('common.name', language)}</th>
                      <th className="text-left py-3 px-4 text-gray-400 font-medium">{t('common.email', language)}</th>
                      <th className="text-left py-3 px-4 text-gray-400 font-medium">{language === 'ar' ? 'الهاتف' : 'Phone'}</th>
                      <th className="text-left py-3 px-4 text-gray-400 font-medium">{language === 'ar' ? 'موقع' : 'Website'}</th>
                      <th className="text-left py-3 px-4 text-gray-400 font-medium">{language === 'ar' ? 'البوت' : 'Bot Setup'}</th>
                      <th className="text-left py-3 px-4 text-gray-400 font-medium">{t('common.role', language)}</th>
                      <th className="text-left py-3 px-4 text-gray-400 font-medium">{language === 'ar' ? 'الاشتراك' : 'Subscription'}</th>
                      <th className="text-left py-3 px-4 text-gray-400 font-medium">{language === 'ar' ? 'الرسائل' : 'Messages'}</th>
                      <th className="text-left py-3 px-4 text-gray-400 font-medium">{language === 'ar' ? 'تكلفة التوكنز' : 'Token Cost'}</th>
                      <th className="text-left py-3 px-4 text-gray-400 font-medium">{t('common.actions', language)}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.map((user: any) => (
                      <tr key={user.id} className="border-b border-slate-800 hover:bg-slate-800/50">
                        <td className="py-3 px-4">
                          <Checkbox 
                            checked={selectedUsers.includes(user.id)}
                            onCheckedChange={() => handleSelectUser(user.id)}
                          />
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3">
                            <Avatar className="h-8 w-8">
                              <AvatarImage src={user.avatar} />
                              <AvatarFallback className="bg-blue-600 text-white text-xs">
                                {getInitials(user.name)}
                              </AvatarFallback>
                            </Avatar>
                            <span className="text-white">{user.name}</span>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-gray-400">{user.email}</td>
                        <td className="py-3 px-4">
                          {user.phone ? (
                            <div className="flex items-center gap-2 text-gray-400">
                              <Phone className="h-3 w-3" />
                              <span dir="ltr">{user.phone}</span>
                            </div>
                          ) : (
                            <span className="text-gray-500">-</span>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          {user.hasWebsite ? (
                            <div className="flex items-center gap-2">
                              <div className="flex items-center gap-1">
                                <Globe className="h-4 w-4 text-green-400" />
                                <span className="text-green-400 text-xs">{language === 'ar' ? 'نعم' : 'Yes'}</span>
                              </div>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-6 px-2 text-xs text-blue-400 hover:text-blue-300"
                                onClick={() => router.push(`/dashboard/admin/stores?userId=${user.id}`)}
                              >
                                {language === 'ar' ? 'التفاصيل' : 'Details'}
                              </Button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-1">
                              <GlobeIcon className="h-4 w-4 text-gray-500" />
                              <span className="text-gray-500 text-xs">{language === 'ar' ? 'لا' : 'No'}</span>
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          {user.botSetup?.isSetup ? (
                            <div className="flex items-center gap-1" title={
                              language === 'ar' 
                                ? `قاعدة المعرفة: ${user.botSetup.knowledgeBaseCount}, القنوات: ${user.botSetup.channelCount}`
                                : `Knowledge Base: ${user.botSetup.knowledgeBaseCount}, Channels: ${user.botSetup.channelCount}`
                            }>
                              <CheckCircle className="h-4 w-4 text-green-400" />
                              <span className="text-green-400 text-xs">{language === 'ar' ? 'مُعَد' : 'Setup'}</span>
                            </div>
                          ) : (
                            <div className="flex items-center gap-1">
                              <AlertCircle className="h-4 w-4 text-yellow-500" />
                              <span className="text-yellow-500 text-xs">{language === 'ar' ? 'غير مُعَد' : 'Not Setup'}</span>
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4">{getRoleBadge(user.role)}</td>
                        <td className="py-3 px-4">
                          <div className="flex flex-col gap-1">
                            {getSubscriptionBadge(user.subscriptionStatus)}
                            {user.company?.plan && (
                              <span className="text-xs text-gray-500">{user.company.plan}</span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          {user.company ? (
                            <div className="flex flex-col">
                              <span className="text-white text-sm">
                                {user.company.messagesUsed?.toLocaleString() || 0} / {user.company.messageLimit?.toLocaleString() || 0}
                              </span>
                              <div className="w-20 h-1.5 bg-slate-700 rounded-full mt-1">
                                <div 
                                  className="h-full bg-blue-500 rounded-full"
                                  style={{ 
                                    width: `${Math.min(100, ((user.company.messagesUsed || 0) / (user.company.messageLimit || 1)) * 100)}%` 
                                  }}
                                />
                              </div>
                            </div>
                          ) : (
                            <span className="text-gray-500">-</span>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          {user.tokenUsage ? (
                            <div className="flex flex-col">
                              <span className="text-amber-400 font-medium text-sm">
                                {formatCurrency(parseFloat(user.tokenUsage.costEGP || 0), 'EGP')}
                              </span>
                              <span className="text-gray-500 text-xs">
                                ${user.tokenUsage.costUSD || '0.00'}
                              </span>
                            </div>
                          ) : (
                            <span className="text-gray-500">-</span>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2">
                            {user.role !== 'SUPER_ADMIN' && (
                              <>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8 text-blue-400 hover:text-blue-300 hover:bg-blue-500/20"
                                  onClick={() => {
                                    setEditingUser(user);
                                    setSelectedPlanId(user.currentPlan?.id || '');
                                    setShowEditModal(true);
                                  }}
                                  title={language === 'ar' ? 'تعديل الباقة' : 'Edit Plan'}
                                >
                                  <Package className="h-4 w-4" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8 text-green-400 hover:text-green-300 hover:bg-green-500/20"
                                  onClick={() => loginAsMutation.mutate(user.id)}
                                  disabled={loginAsMutation.isPending}
                                  title={t('admin.loginAsUser', language)}
                                >
                                  <LogIn className="h-4 w-4" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8 text-red-400 hover:text-red-300 hover:bg-red-500/20"
                                  onClick={() => {
                                    if (confirm(language === 'ar' ? 'هل أنت متأكد من حذف هذا المستخدم؟' : 'Are you sure you want to delete this user?')) {
                                      deleteMutation.mutate(user.id);
                                    }
                                  }}
                                  disabled={deleteMutation.isPending}
                                  title={t('admin.deleteUser', language)}
                                >
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Pagination */}
            {pagination.totalPages > 1 && (
              <div className="flex items-center justify-between mt-4 pt-4 border-t border-slate-800">
                <span className="text-sm text-gray-400">
                  {language === 'ar'
                    ? `صفحة ${page} من ${pagination.totalPages}`
                    : `Page ${page} of ${pagination.totalPages}`}
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setPage(page - 1)}
                    disabled={page === 1}
                    className="border-slate-700"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setPage(page + 1)}
                    disabled={page === pagination.totalPages}
                    className="border-slate-700"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Send Message Modal */}
      {showMessageModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
          <Card className="w-full max-w-lg mx-4 bg-slate-900 border-slate-700">
            <CardHeader className="flex flex-row items-center justify-between border-b border-slate-800">
              <div>
                <CardTitle className="text-white">
                  {language === 'ar' ? 'إرسال رسالة' : 'Send Message'}
                </CardTitle>
                <CardDescription>
                  {selectedUsers.length} {language === 'ar' ? 'مستخدم' : 'users'}
                </CardDescription>
              </div>
              <Button variant="ghost" size="icon" onClick={() => setShowMessageModal(false)}>
                <X className="h-4 w-4" />
              </Button>
            </CardHeader>
            <CardContent className="space-y-4 pt-6">
              <div className="space-y-2">
                <Label className="text-gray-300">{language === 'ar' ? 'نوع الرسالة' : 'Message Type'}</Label>
                <select
                  value={messageType}
                  onChange={(e) => setMessageType(e.target.value as any)}
                  className="w-full h-10 rounded-md bg-slate-800 border border-slate-700 text-white px-3"
                >
                  <option value="email">{language === 'ar' ? 'بريد إلكتروني' : 'Email'}</option>
                  <option value="sms">SMS</option>
                  <option value="both">{language === 'ar' ? 'كلاهما' : 'Both'}</option>
                </select>
              </div>

              {(messageType === 'email' || messageType === 'both') && (
                <div className="space-y-2">
                  <Label className="text-gray-300">{language === 'ar' ? 'الموضوع' : 'Subject'}</Label>
                  <Input
                    value={messageSubject}
                    onChange={(e) => setMessageSubject(e.target.value)}
                    className="bg-slate-800 border-slate-700 text-white"
                    placeholder={language === 'ar' ? 'موضوع الرسالة...' : 'Message subject...'}
                  />
                </div>
              )}

              <div className="space-y-2">
                <Label className="text-gray-300">{language === 'ar' ? 'المحتوى' : 'Content'}</Label>
                <Textarea
                  value={messageContent}
                  onChange={(e) => setMessageContent(e.target.value)}
                  className="bg-slate-800 border-slate-700 text-white min-h-[120px]"
                  placeholder={language === 'ar' ? 'محتوى الرسالة...' : 'Message content...'}
                  dir="auto"
                />
              </div>

              <div className="flex gap-2 pt-4">
                <Button
                  variant="outline"
                  onClick={() => setShowMessageModal(false)}
                  className="flex-1 border-slate-700"
                >
                  {language === 'ar' ? 'إلغاء' : 'Cancel'}
                </Button>
                <Button
                  onClick={() => sendMessageMutation.mutate()}
                  disabled={sendMessageMutation.isPending || !messageContent}
                  className="flex-1 bg-blue-600 hover:bg-blue-500"
                >
                  {sendMessageMutation.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <>
                      <Send className="h-4 w-4 mr-2" />
                      {language === 'ar' ? 'إرسال' : 'Send'}
                    </>
                  )}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Edit Subscription Modal */}
      {showEditModal && editingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
          <Card className="w-full max-w-lg mx-4 bg-slate-900 border-slate-700">
            <CardHeader className="flex flex-row items-center justify-between border-b border-slate-800">
              <div>
                <CardTitle className="text-white">
                  {language === 'ar' ? 'تعديل الباقة' : 'Edit Subscription'}
                </CardTitle>
                <CardDescription>
                  {editingUser.name} - {editingUser.email}
                </CardDescription>
              </div>
              <Button variant="ghost" size="icon" onClick={() => setShowEditModal(false)}>
                <X className="h-4 w-4" />
              </Button>
            </CardHeader>
            <CardContent className="space-y-4 pt-6">
              <div className="p-4 rounded-lg bg-slate-800/50 space-y-2">
                <p className="text-sm text-gray-400">{language === 'ar' ? 'الباقة الحالية' : 'Current Plan'}</p>
                <p className="text-white font-medium">
                  {editingUser.company?.plan || 'N/A'} - {editingUser.company?.messagesUsed || 0} / {editingUser.company?.messageLimit || 0} {language === 'ar' ? 'رسالة' : 'messages'}
                </p>
              </div>

              <div className="space-y-2">
                <Label className="text-gray-300">{language === 'ar' ? 'الباقة الجديدة' : 'New Plan'}</Label>
                <select
                  value={selectedPlanId}
                  onChange={(e) => setSelectedPlanId(e.target.value)}
                  className="w-full h-10 rounded-md bg-slate-800 border border-slate-700 text-white px-3"
                >
                  <option value="">{language === 'ar' ? 'اختر باقة' : 'Select a plan'}</option>
                  {plansData?.map((plan: any) => (
                    <option key={plan.id} value={plan.id}>
                      {language === 'ar' ? plan.nameAr : plan.name} - {plan.messageLimit.toLocaleString()} {language === 'ar' ? 'رسالة' : 'messages'} - {formatCurrency(parseFloat(plan.price), plan.currency)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30">
                <p className="text-sm text-amber-400">
                  {language === 'ar' 
                    ? 'سيتم إعادة ضبط عداد الرسائل إلى صفر عند تغيير الباقة'
                    : 'Message count will be reset to zero when changing the plan'}
                </p>
              </div>

              <div className="flex gap-2 pt-4">
                <Button
                  variant="outline"
                  onClick={() => setShowEditModal(false)}
                  className="flex-1 border-slate-700"
                >
                  {language === 'ar' ? 'إلغاء' : 'Cancel'}
                </Button>
                <Button
                  onClick={() => updateSubscriptionMutation.mutate()}
                  disabled={updateSubscriptionMutation.isPending || !selectedPlanId}
                  className="flex-1 bg-blue-600 hover:bg-blue-500"
                >
                  {updateSubscriptionMutation.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <>
                      <Save className="h-4 w-4 mr-2" />
                      {language === 'ar' ? 'حفظ' : 'Save'}
                    </>
                  )}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
