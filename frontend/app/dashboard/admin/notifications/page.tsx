'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Header } from '@/components/dashboard/header';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useToast } from '@/components/ui/use-toast';
import { useLanguageStore } from '@/stores/language.store';
import api from '@/lib/api';
import {
  Loader2,
  Send,
  Bell,
  Mail,
  MessageSquare,
  Users,
  Settings,
  Check,
  X,
  RefreshCw,
  Smartphone,
  BarChart3,
  CheckCircle,
  XCircle,
  Clock,
} from 'lucide-react';

export default function AdminNotificationsPage() {
  const { toast } = useToast();
  const { language } = useLanguageStore();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState('push');
  
  // Send notification form
  const [sendForm, setSendForm] = useState({
    title: '',
    titleAr: '',
    message: '',
    messageAr: '',
    type: 'internal',
    broadcast: true,
    userIds: [] as string[]
  });
  
  // Push notification form
  const [pushForm, setPushForm] = useState({
    title: '',
    titleAr: '',
    body: '',
    bodyAr: '',
    url: '/dashboard/overview',
  });
  
  // Fetch users for selection
  const { data: users } = useQuery({
    queryKey: ['admin-users-list'],
    queryFn: async () => {
      const response = await api.get('/auth/users', { params: { limit: 1000 } });
      return response.data.data || [];
    }
  });
  
  // Fetch push notification stats
  const { data: pushStats, isLoading: loadingPushStats, refetch: refetchPushStats } = useQuery({
    queryKey: ['push-stats'],
    queryFn: async () => {
      const response = await api.get('/push/admin/stats');
      return response.data.data;
    }
  });
  
  // Fetch push notification logs
  const { data: pushLogs, isLoading: loadingPushLogs, refetch: refetchPushLogs } = useQuery({
    queryKey: ['push-logs'],
    queryFn: async () => {
      const response = await api.get('/push/admin/logs', { params: { limit: 50 } });
      return response.data.data;
    }
  });
  
  // Broadcast push notification mutation
  const broadcastPushMutation = useMutation({
    mutationFn: (data: any) => api.post('/push/admin/broadcast', data),
    onSuccess: (response) => {
      queryClient.invalidateQueries({ queryKey: ['push-stats'] });
      queryClient.invalidateQueries({ queryKey: ['push-logs'] });
      const result = response.data.data;
      toast({
        title: language === 'ar' ? '✅ تم الإرسال بنجاح' : '✅ Sent Successfully',
        description: language === 'ar' 
          ? `تم إرسال الإشعار إلى ${result.sent} من ${result.totalSubscribers} مشترك`
          : `Notification sent to ${result.sent} of ${result.totalSubscribers} subscribers`
      });
      setPushForm({
        title: '',
        titleAr: '',
        body: '',
        bodyAr: '',
        url: '/dashboard/overview',
      });
    },
    onError: (error: any) => {
      toast({
        variant: 'destructive',
        title: language === 'ar' ? 'فشل الإرسال' : 'Failed to send',
        description: error.response?.data?.error || 'An error occurred'
      });
    }
  });
  
  // Fetch notification history
  const { data: notifications, isLoading: loadingHistory } = useQuery({
    queryKey: ['admin-notifications-history'],
    queryFn: async () => {
      const response = await api.get('/admin/notifications');
      return response.data.data || [];
    }
  });
  
  // Fetch notification templates
  const { data: templates, isLoading: loadingTemplates } = useQuery({
    queryKey: ['notification-templates'],
    queryFn: async () => {
      const response = await api.get('/admin/notifications/templates');
      return response.data.data || [];
    }
  });
  
  // Send notification mutation
  const sendMutation = useMutation({
    mutationFn: (data: any) => api.post('/admin/notifications/send', data),
    onSuccess: (response) => {
      queryClient.invalidateQueries({ queryKey: ['admin-notifications-history'] });
      toast({
        title: language === 'ar' ? 'تم الإرسال' : 'Sent',
        description: `${response.data.data.recipients} ${language === 'ar' ? 'مستلم' : 'recipients'}`
      });
      setSendForm({
        title: '',
        titleAr: '',
        message: '',
        messageAr: '',
        type: 'internal',
        broadcast: true,
        userIds: []
      });
    },
    onError: (error: any) => {
      toast({
        variant: 'destructive',
        title: language === 'ar' ? 'فشل الإرسال' : 'Failed to send',
        description: error.response?.data?.error?.message
      });
    }
  });
  
  // Toggle template mutation
  const toggleTemplateMutation = useMutation({
    mutationFn: (id: string) => api.put(`/admin/notifications/templates/${id}/toggle`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notification-templates'] });
      toast({ title: language === 'ar' ? 'تم التحديث' : 'Updated' });
    }
  });
  
  const handleSend = () => {
    if (!sendForm.title || !sendForm.message) {
      toast({
        variant: 'destructive',
        title: language === 'ar' ? 'خطأ' : 'Error',
        description: language === 'ar' ? 'العنوان والرسالة مطلوبان' : 'Title and message are required'
      });
      return;
    }
    sendMutation.mutate(sendForm);
  };
  
  const handlePushBroadcast = () => {
    if (!pushForm.title || !pushForm.body) {
      toast({
        variant: 'destructive',
        title: language === 'ar' ? 'خطأ' : 'Error',
        description: language === 'ar' ? 'العنوان والرسالة مطلوبان' : 'Title and body are required'
      });
      return;
    }
    broadcastPushMutation.mutate(pushForm);
  };
  
  return (
    <div className="min-h-screen" dir={language === 'ar' ? 'rtl' : 'ltr'}>
      <Header
        title={language === 'ar' ? 'إدارة الإشعارات' : 'Notification Management'}
        description={language === 'ar' ? 'إرسال إشعارات للمستخدمين وإدارة القوالب' : 'Send notifications and manage templates'}
      />
      
      <div className="p-6 space-y-6">
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="bg-slate-800/50 flex-wrap h-auto gap-1 p-1">
            <TabsTrigger value="push" className="data-[state=active]:bg-gradient-to-r data-[state=active]:from-blue-600 data-[state=active]:to-cyan-600">
              <Smartphone className="h-4 w-4 mr-2" />
              {language === 'ar' ? 'إشعارات PWA' : 'Push Notifications'}
            </TabsTrigger>
            <TabsTrigger value="send" className="data-[state=active]:bg-blue-600">
              <Send className="h-4 w-4 mr-2" />
              {language === 'ar' ? 'إرسال إشعار' : 'Send Notification'}
            </TabsTrigger>
            <TabsTrigger value="history" className="data-[state=active]:bg-blue-600">
              <Bell className="h-4 w-4 mr-2" />
              {language === 'ar' ? 'السجل' : 'History'}
            </TabsTrigger>
            <TabsTrigger value="templates" className="data-[state=active]:bg-blue-600">
              <Settings className="h-4 w-4 mr-2" />
              {language === 'ar' ? 'القوالب' : 'Templates'}
            </TabsTrigger>
          </TabsList>
          
          {/* Push Notifications Tab */}
          <TabsContent value="push" className="space-y-6">
            {/* Stats Cards */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <Card className="bg-gradient-to-br from-blue-600/20 to-cyan-600/20 border-blue-500/30">
                <CardContent className="pt-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-gray-400 text-sm">
                        {language === 'ar' ? 'المشتركين النشطين' : 'Active Subscribers'}
                      </p>
                      <p className="text-3xl font-bold text-white mt-1">
                        {loadingPushStats ? '...' : pushStats?.subscribers?.active || 0}
                      </p>
                    </div>
                    <div className="h-12 w-12 rounded-full bg-blue-500/20 flex items-center justify-center">
                      <Users className="h-6 w-6 text-blue-400" />
                    </div>
                  </div>
                </CardContent>
              </Card>
              
              <Card className="bg-gradient-to-br from-green-600/20 to-emerald-600/20 border-green-500/30">
                <CardContent className="pt-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-gray-400 text-sm">
                        {language === 'ar' ? 'إجمالي المرسل' : 'Total Sent'}
                      </p>
                      <p className="text-3xl font-bold text-white mt-1">
                        {loadingPushStats ? '...' : pushStats?.notifications?.totalSent || 0}
                      </p>
                    </div>
                    <div className="h-12 w-12 rounded-full bg-green-500/20 flex items-center justify-center">
                      <CheckCircle className="h-6 w-6 text-green-400" />
                    </div>
                  </div>
                </CardContent>
              </Card>
              
              <Card className="bg-gradient-to-br from-red-600/20 to-rose-600/20 border-red-500/30">
                <CardContent className="pt-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-gray-400 text-sm">
                        {language === 'ar' ? 'إجمالي الفاشل' : 'Total Failed'}
                      </p>
                      <p className="text-3xl font-bold text-white mt-1">
                        {loadingPushStats ? '...' : pushStats?.notifications?.totalFailed || 0}
                      </p>
                    </div>
                    <div className="h-12 w-12 rounded-full bg-red-500/20 flex items-center justify-center">
                      <XCircle className="h-6 w-6 text-red-400" />
                    </div>
                  </div>
                </CardContent>
              </Card>
              
              <Card className="bg-gradient-to-br from-purple-600/20 to-violet-600/20 border-purple-500/30">
                <CardContent className="pt-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-gray-400 text-sm">
                        {language === 'ar' ? 'عدد الحملات' : 'Total Campaigns'}
                      </p>
                      <p className="text-3xl font-bold text-white mt-1">
                        {loadingPushStats ? '...' : pushStats?.notifications?.total || 0}
                      </p>
                    </div>
                    <div className="h-12 w-12 rounded-full bg-purple-500/20 flex items-center justify-center">
                      <BarChart3 className="h-6 w-6 text-purple-400" />
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
            
            {/* Send Push Notification */}
            <Card className="bg-slate-900/50 border-slate-800">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="text-white flex items-center gap-2">
                      <Smartphone className="h-5 w-5 text-blue-400" />
                      {language === 'ar' ? 'إرسال إشعار للتطبيق' : 'Send Push Notification'}
                    </CardTitle>
                    <CardDescription>
                      {language === 'ar' 
                        ? 'أرسل إشعار لجميع مستخدمي تطبيق PWA' 
                        : 'Send notification to all PWA app users'}
                    </CardDescription>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      refetchPushStats();
                      refetchPushLogs();
                    }}
                    className="border-slate-700"
                  >
                    <RefreshCw className="h-4 w-4" />
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* Title */}
                <div className="grid md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label className="text-gray-300">
                      {language === 'ar' ? 'العنوان (عربي)' : 'Title (Arabic)'}
                    </Label>
                    <Input
                      value={pushForm.titleAr || pushForm.title}
                      onChange={(e) => setPushForm({ ...pushForm, titleAr: e.target.value, title: e.target.value })}
                      placeholder={language === 'ar' ? '🔔 عنوان الإشعار' : '🔔 Notification title'}
                      className="bg-slate-800 border-slate-700 text-white"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-gray-300">
                      {language === 'ar' ? 'العنوان (إنجليزي)' : 'Title (English)'}
                    </Label>
                    <Input
                      value={pushForm.title}
                      onChange={(e) => setPushForm({ ...pushForm, title: e.target.value })}
                      placeholder="🔔 Notification title"
                      className="bg-slate-800 border-slate-700 text-white"
                    />
                  </div>
                </div>
                
                {/* Body */}
                <div className="space-y-2">
                  <Label className="text-gray-300">
                    {language === 'ar' ? 'محتوى الإشعار' : 'Notification Body'}
                  </Label>
                  <Textarea
                    value={pushForm.body}
                    onChange={(e) => setPushForm({ ...pushForm, body: e.target.value, bodyAr: e.target.value })}
                    placeholder={language === 'ar' ? 'محتوى الرسالة التي ستظهر للمستخدم...' : 'Message content that will be shown to the user...'}
                    rows={3}
                    className="bg-slate-800 border-slate-700 text-white"
                  />
                </div>
                
                {/* URL */}
                <div className="space-y-2">
                  <Label className="text-gray-300">
                    {language === 'ar' ? 'رابط عند الضغط (اختياري)' : 'Click URL (Optional)'}
                  </Label>
                  <Input
                    value={pushForm.url}
                    onChange={(e) => setPushForm({ ...pushForm, url: e.target.value })}
                    placeholder="/dashboard/overview"
                    className="bg-slate-800 border-slate-700 text-white"
                    dir="ltr"
                  />
                  <p className="text-xs text-gray-500">
                    {language === 'ar' 
                      ? 'الصفحة التي سيتم فتحها عند الضغط على الإشعار' 
                      : 'The page that will open when the notification is clicked'}
                  </p>
                </div>
                
                {/* Preview */}
                {(pushForm.title || pushForm.body) && (
                  <div className="bg-slate-800/50 rounded-lg p-4 border border-slate-700">
                    <p className="text-xs text-gray-500 mb-2">
                      {language === 'ar' ? 'معاينة الإشعار:' : 'Notification Preview:'}
                    </p>
                    <div className="flex items-start gap-3 bg-slate-900 rounded-lg p-3">
                      <div className="h-10 w-10 rounded-lg bg-blue-600 flex items-center justify-center shrink-0">
                        <Bell className="h-5 w-5 text-white" />
                      </div>
                      <div>
                        <p className="text-white font-medium">{pushForm.title || 'أنمكا'}</p>
                        <p className="text-gray-400 text-sm">{pushForm.body || '...'}</p>
                      </div>
                    </div>
                  </div>
                )}
                
                <div className="flex items-center justify-between pt-2">
                  <p className="text-sm text-gray-500">
                    {language === 'ar' 
                      ? `سيتم الإرسال إلى ${pushStats?.subscribers?.active || 0} مشترك نشط`
                      : `Will be sent to ${pushStats?.subscribers?.active || 0} active subscribers`}
                  </p>
                  <Button
                    onClick={handlePushBroadcast}
                    disabled={broadcastPushMutation.isPending || !pushForm.title || !pushForm.body}
                    className="bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-500 hover:to-cyan-500"
                  >
                    {broadcastPushMutation.isPending ? (
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    ) : (
                      <Send className="h-4 w-4 mr-2" />
                    )}
                    {language === 'ar' ? 'إرسال للجميع' : 'Broadcast to All'}
                  </Button>
                </div>
              </CardContent>
            </Card>
            
            {/* Push Notification Logs */}
            <Card className="bg-slate-900/50 border-slate-800">
              <CardHeader>
                <CardTitle className="text-white">
                  {language === 'ar' ? 'سجل الإشعارات المرسلة' : 'Sent Notifications Log'}
                </CardTitle>
              </CardHeader>
              <CardContent>
                {loadingPushLogs ? (
                  <div className="flex justify-center py-8">
                    <Loader2 className="h-8 w-8 text-blue-400 animate-spin" />
                  </div>
                ) : !pushLogs?.logs?.length ? (
                  <p className="text-center text-gray-500 py-8">
                    {language === 'ar' ? 'لا توجد إشعارات مرسلة' : 'No notifications sent yet'}
                  </p>
                ) : (
                  <div className="space-y-3">
                    {pushLogs.logs.map((log: any) => (
                      <div key={log.id} className="p-4 bg-slate-800/50 rounded-lg border border-slate-700">
                        <div className="flex items-center justify-between mb-2">
                          <h4 className="text-white font-medium">{log.titleAr || log.title}</h4>
                          <div className="flex items-center gap-2">
                            <Badge 
                              variant={log.status === 'completed' ? 'default' : 'secondary'}
                              className={log.status === 'completed' ? 'bg-green-600' : ''}
                            >
                              {log.status === 'completed' 
                                ? (language === 'ar' ? 'مكتمل' : 'Completed')
                                : log.status === 'sending'
                                ? (language === 'ar' ? 'جاري الإرسال' : 'Sending')
                                : log.status}
                            </Badge>
                          </div>
                        </div>
                        <p className="text-gray-400 text-sm line-clamp-2">{log.bodyAr || log.body}</p>
                        <div className="flex items-center justify-between mt-3 pt-3 border-t border-slate-700">
                          <div className="flex items-center gap-4 text-xs">
                            <span className="text-green-400 flex items-center gap-1">
                              <CheckCircle className="h-3 w-3" />
                              {log.totalSent} {language === 'ar' ? 'نجح' : 'sent'}
                            </span>
                            {log.totalFailed > 0 && (
                              <span className="text-red-400 flex items-center gap-1">
                                <XCircle className="h-3 w-3" />
                                {log.totalFailed} {language === 'ar' ? 'فشل' : 'failed'}
                              </span>
                            )}
                            <span className="text-gray-500 flex items-center gap-1">
                              <Users className="h-3 w-3" />
                              {log.totalSubscribers} {language === 'ar' ? 'مشترك' : 'subscribers'}
                            </span>
                          </div>
                          <span className="text-gray-500 text-xs flex items-center gap-1">
                            <Clock className="h-3 w-3" />
                            {new Date(log.createdAt).toLocaleString(language === 'ar' ? 'ar-EG' : 'en-US')}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
          
          {/* Send Notification Tab */}
          <TabsContent value="send" className="space-y-6">
            <Card className="bg-slate-900/50 border-slate-800">
              <CardHeader>
                <CardTitle className="text-white">
                  {language === 'ar' ? 'إرسال إشعار جديد' : 'Send New Notification'}
                </CardTitle>
                <CardDescription>
                  {language === 'ar' ? 'أرسل إشعار داخلي أو إيميل أو رسالة SMS' : 'Send internal notification, email, or SMS'}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* Notification Type */}
                <div className="space-y-2">
                  <Label className="text-gray-300">{language === 'ar' ? 'نوع الإشعار' : 'Notification Type'}</Label>
                  <div className="flex gap-2 flex-wrap">
                    {[
                      { value: 'internal', label: language === 'ar' ? 'داخلي' : 'Internal', icon: Bell },
                      { value: 'email', label: language === 'ar' ? 'إيميل' : 'Email', icon: Mail },
                      { value: 'sms', label: 'SMS', icon: MessageSquare },
                      { value: 'all', label: language === 'ar' ? 'الكل' : 'All', icon: Users },
                    ].map((opt) => (
                      <Button
                        key={opt.value}
                        type="button"
                        variant={sendForm.type === opt.value ? 'default' : 'outline'}
                        onClick={() => setSendForm({ ...sendForm, type: opt.value })}
                        className={sendForm.type === opt.value ? 'bg-blue-600' : 'border-slate-700'}
                      >
                        <opt.icon className="h-4 w-4 mr-2" />
                        {opt.label}
                      </Button>
                    ))}
                  </div>
                </div>
                
                {/* Recipients */}
                <div className="space-y-2">
                  <Label className="text-gray-300">{language === 'ar' ? 'المستلمين' : 'Recipients'}</Label>
                  <div className="flex items-center gap-4">
                    <Switch
                      checked={sendForm.broadcast}
                      onCheckedChange={(checked) => setSendForm({ ...sendForm, broadcast: checked })}
                    />
                    <span className="text-gray-400">
                      {sendForm.broadcast 
                        ? (language === 'ar' ? 'إرسال لجميع المستخدمين' : 'Send to all users')
                        : (language === 'ar' ? 'اختر مستخدمين محددين' : 'Select specific users')
                      }
                    </span>
                  </div>
                  
                  {!sendForm.broadcast && users && (
                    <div className="max-h-40 overflow-auto border border-slate-700 rounded-lg p-2 space-y-1">
                      {users.map((user: any) => (
                        <label key={user.id} className="flex items-center gap-2 p-2 hover:bg-slate-800 rounded cursor-pointer">
                          <input
                            type="checkbox"
                            checked={sendForm.userIds.includes(user.id)}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setSendForm({ ...sendForm, userIds: [...sendForm.userIds, user.id] });
                              } else {
                                setSendForm({ ...sendForm, userIds: sendForm.userIds.filter(id => id !== user.id) });
                              }
                            }}
                            className="rounded"
                          />
                          <span className="text-white">{user.name}</span>
                          <span className="text-gray-500 text-sm">{user.email}</span>
                        </label>
                      ))}
                    </div>
                  )}
                </div>
                
                {/* Title */}
                <div className="grid md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label className="text-gray-300">{language === 'ar' ? 'العنوان (عربي)' : 'Title (Arabic)'}</Label>
                    <Input
                      value={sendForm.titleAr || sendForm.title}
                      onChange={(e) => setSendForm({ ...sendForm, titleAr: e.target.value, title: e.target.value })}
                      placeholder={language === 'ar' ? 'عنوان الإشعار' : 'Notification title'}
                      className="bg-slate-800 border-slate-700 text-white"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-gray-300">{language === 'ar' ? 'العنوان (إنجليزي)' : 'Title (English)'}</Label>
                    <Input
                      value={sendForm.title}
                      onChange={(e) => setSendForm({ ...sendForm, title: e.target.value })}
                      placeholder="Notification title"
                      className="bg-slate-800 border-slate-700 text-white"
                    />
                  </div>
                </div>
                
                {/* Message */}
                <div className="space-y-2">
                  <Label className="text-gray-300">{language === 'ar' ? 'الرسالة' : 'Message'}</Label>
                  <Textarea
                    value={sendForm.message}
                    onChange={(e) => setSendForm({ ...sendForm, message: e.target.value, messageAr: e.target.value })}
                    placeholder={language === 'ar' ? 'محتوى الرسالة...' : 'Message content...'}
                    rows={4}
                    className="bg-slate-800 border-slate-700 text-white"
                  />
                </div>
                
                <Button
                  onClick={handleSend}
                  disabled={sendMutation.isPending}
                  className="bg-blue-600 hover:bg-blue-500"
                >
                  {sendMutation.isPending ? (
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4 mr-2" />
                  )}
                  {language === 'ar' ? 'إرسال' : 'Send'}
                </Button>
              </CardContent>
            </Card>
          </TabsContent>
          
          {/* History Tab */}
          <TabsContent value="history">
            <Card className="bg-slate-900/50 border-slate-800">
              <CardHeader>
                <CardTitle className="text-white">
                  {language === 'ar' ? 'سجل الإشعارات' : 'Notification History'}
                </CardTitle>
              </CardHeader>
              <CardContent>
                {loadingHistory ? (
                  <div className="flex justify-center py-8">
                    <Loader2 className="h-8 w-8 text-blue-400 animate-spin" />
                  </div>
                ) : notifications?.length === 0 ? (
                  <p className="text-center text-gray-500 py-8">
                    {language === 'ar' ? 'لا توجد إشعارات' : 'No notifications yet'}
                  </p>
                ) : (
                  <div className="space-y-4">
                    {notifications?.map((notif: any) => (
                      <div key={notif.id} className="p-4 bg-slate-800/50 rounded-lg border border-slate-700">
                        <div className="flex items-center justify-between mb-2">
                          <h4 className="text-white font-medium">{notif.titleAr || notif.title}</h4>
                          <div className="flex items-center gap-2">
                            <Badge variant={notif.status === 'SENT' ? 'success' : 'secondary'}>
                              {notif.status}
                            </Badge>
                            <Badge variant="outline">{notif.type}</Badge>
                          </div>
                        </div>
                        <p className="text-gray-400 text-sm">{notif.messageAr || notif.message}</p>
                        <p className="text-gray-500 text-xs mt-2">
                          {new Date(notif.createdAt).toLocaleString()}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
          
          {/* Templates Tab */}
          <TabsContent value="templates">
            <Card className="bg-slate-900/50 border-slate-800">
              <CardHeader>
                <CardTitle className="text-white">
                  {language === 'ar' ? 'قوالب الإشعارات' : 'Notification Templates'}
                </CardTitle>
                <CardDescription>
                  {language === 'ar' ? 'إدارة الرسائل التلقائية' : 'Manage automatic messages'}
                </CardDescription>
              </CardHeader>
              <CardContent>
                {loadingTemplates ? (
                  <div className="flex justify-center py-8">
                    <Loader2 className="h-8 w-8 text-blue-400 animate-spin" />
                  </div>
                ) : templates?.length === 0 ? (
                  <p className="text-center text-gray-500 py-8">
                    {language === 'ar' ? 'لا توجد قوالب' : 'No templates yet'}
                  </p>
                ) : (
                  <div className="space-y-4">
                    {templates?.map((template: any) => (
                      <div key={template.id} className="p-4 bg-slate-800/50 rounded-lg border border-slate-700">
                        <div className="flex items-center justify-between mb-2">
                          <div>
                            <h4 className="text-white font-medium">{template.nameAr || template.name}</h4>
                            <p className="text-gray-500 text-sm">{template.key}</p>
                          </div>
                          <div className="flex items-center gap-4">
                            <Badge variant="outline">{template.channel}</Badge>
                            <div className="flex items-center gap-2">
                              <span className="text-gray-400 text-sm">
                                {template.isActive 
                                  ? (language === 'ar' ? 'مفعل' : 'Active')
                                  : (language === 'ar' ? 'معطل' : 'Disabled')
                                }
                              </span>
                              <Switch
                                checked={template.isActive}
                                onCheckedChange={() => toggleTemplateMutation.mutate(template.id)}
                              />
                            </div>
                          </div>
                        </div>
                        <p className="text-gray-400 text-sm line-clamp-2">{template.contentAr || template.content}</p>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}

