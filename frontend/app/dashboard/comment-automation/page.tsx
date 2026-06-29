'use client';

import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { useToast } from '@/components/ui/use-toast';
import { useLanguageStore } from '@/stores/language.store';
import { commentAutomationApi, channelApi } from '@/lib/api';
import {
  MessageSquare,
  Send,
  Clock,
  BarChart3,
  Settings,
  History,
  CheckCircle,
  XCircle,
  RefreshCw,
  Loader2,
  Facebook,
  MessageCircle,
  Users,
  TrendingUp,
  AlertCircle,
  Eye,
  Trash2,
} from 'lucide-react';

interface CommentSettings {
  id: string;
  companyId: string;
  isEnabled: boolean;
  publicReplyEnabled: boolean;
  publicReplyText: string;
  privateMessageEnabled: boolean;
  privateMessageText: string;
  replyDelay: number;
  messageDelay: number;
  onlyTopLevelComments: boolean;
  ignorePageComments: boolean;
  webhookSubscribed: boolean;
}

interface ProcessedComment {
  id: string;
  commentId: string;
  postId: string;
  commenterName: string;
  commentText: string;
  publicReplied: boolean;
  privateMessaged: boolean;
  publicReplyError: string | null;
  privateMessageError: string | null;
  createdAt: string;
}

interface Statistics {
  period: string;
  totalComments: number;
  repliedComments: number;
  messagedComments: number;
  failedReplies: number;
  failedMessages: number;
  replyRate: string;
  messageRate: string;
}

interface PostReply {
  id: string;
  postId: string;
  postUrl?: string;
  postTitle?: string;
  publicReplyText: string;
  privateMessageText: string;
  keywords?: string;
  isActive: boolean;
  createdAt: string;
}

interface FacebookPost {
  id: string;
  message?: string;
  created_time: string;
  permalink_url: string;
  full_picture?: string;
}

export default function CommentAutomationPage() {
  const { toast } = useToast();
  const { language } = useLanguageStore();
  const queryClient = useQueryClient();
  const isArabic = language === 'ar';

  const [settings, setSettings] = useState<CommentSettings | null>(null);
  const [hasChanges, setHasChanges] = useState(false);
  
  // Post-specific replies state
  const [selectedPost, setSelectedPost] = useState<FacebookPost | null>(null);
  const [newPostReply, setNewPostReply] = useState({
    publicReplyText: '',
    privateMessageText: '',
    postTitle: '',
  });
  const [showPostSelector, setShowPostSelector] = useState(false);

  // Check if Facebook is connected
  const { data: fbStatus } = useQuery({
    queryKey: ['facebook-status'],
    queryFn: async () => {
      const response = await channelApi.facebookStatus();
      return response.data.data;
    },
  });

  const isFacebookConnected = fbStatus?.connected;

  // Fetch settings
  const { data: settingsData, isLoading: settingsLoading } = useQuery({
    queryKey: ['comment-automation-settings'],
    queryFn: async () => {
      const response = await commentAutomationApi.getSettings();
      return response.data.data;
    },
  });

  // Fetch statistics
  const { data: statsData } = useQuery({
    queryKey: ['comment-automation-stats'],
    queryFn: async () => {
      const response = await commentAutomationApi.getStatistics(30);
      return response.data.data as Statistics;
    },
  });

  // Fetch history
  const { data: historyData, isLoading: historyLoading } = useQuery({
    queryKey: ['comment-automation-history'],
    queryFn: async () => {
      const response = await commentAutomationApi.getHistory({ limit: 50 });
      return response.data.data as ProcessedComment[];
    },
  });

  // Update settings mutation
  const updateSettingsMutation = useMutation({
    mutationFn: (data: Partial<CommentSettings>) => commentAutomationApi.updateSettings(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['comment-automation-settings'] });
      setHasChanges(false);
      toast({
        title: isArabic ? 'تم الحفظ' : 'Saved',
        description: isArabic ? 'تم حفظ الإعدادات بنجاح' : 'Settings saved successfully',
      });
    },
    onError: () => {
      toast({
        variant: 'destructive',
        title: isArabic ? 'خطأ' : 'Error',
        description: isArabic ? 'فشل حفظ الإعدادات' : 'Failed to save settings',
      });
    },
  });

  // Toggle automation mutation
  const toggleMutation = useMutation({
    mutationFn: (enabled: boolean) => commentAutomationApi.toggle(enabled),
    onSuccess: (_, enabled) => {
      queryClient.invalidateQueries({ queryKey: ['comment-automation-settings'] });
      toast({
        title: enabled 
          ? (isArabic ? 'تم التفعيل' : 'Enabled') 
          : (isArabic ? 'تم الإيقاف' : 'Disabled'),
        description: enabled
          ? (isArabic ? 'تم تفعيل الرد التلقائي على الكومنتات' : 'Comment automation enabled')
          : (isArabic ? 'تم إيقاف الرد التلقائي على الكومنتات' : 'Comment automation disabled'),
      });
    },
    onError: (error: any) => {
      toast({
        variant: 'destructive',
        title: isArabic ? 'خطأ' : 'Error',
        description: error.response?.data?.error?.message || (isArabic ? 'حدث خطأ' : 'An error occurred'),
      });
    },
  });

  // Subscribe webhook mutation
  const subscribeMutation = useMutation({
    mutationFn: () => commentAutomationApi.subscribeWebhook(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['comment-automation-settings'] });
      toast({
        title: isArabic ? 'تم الاشتراك' : 'Subscribed',
        description: isArabic ? 'تم الاشتراك في تحديثات الكومنتات' : 'Subscribed to comment updates',
      });
    },
    onError: () => {
      toast({
        variant: 'destructive',
        title: isArabic ? 'خطأ' : 'Error',
        description: isArabic ? 'فشل الاشتراك' : 'Failed to subscribe',
      });
    },
  });

  // Delete history item mutation
  const deleteHistoryMutation = useMutation({
    mutationFn: (id: string) => commentAutomationApi.deleteHistoryItem(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['comment-automation-history'] });
      toast({ title: isArabic ? 'تم الحذف' : 'Deleted' });
    },
  });

  // Fetch post-specific replies
  const { data: postReplies, isLoading: postRepliesLoading } = useQuery({
    queryKey: ['post-replies'],
    queryFn: async () => {
      const response = await commentAutomationApi.getPostReplies();
      return response.data.data as PostReply[];
    },
  });

  // Fetch Facebook posts
  const { data: facebookPosts, isLoading: postsLoading, refetch: refetchPosts } = useQuery({
    queryKey: ['facebook-posts'],
    queryFn: async () => {
      const response = await commentAutomationApi.getFacebookPosts();
      return response.data.data as FacebookPost[];
    },
    enabled: showPostSelector,
  });

  // Create post reply mutation
  const createPostReplyMutation = useMutation({
    mutationFn: (data: {
      postId: string;
      postUrl?: string;
      postTitle?: string;
      publicReplyText: string;
      privateMessageText: string;
    }) => commentAutomationApi.createPostReply(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['post-replies'] });
      setSelectedPost(null);
      setNewPostReply({ publicReplyText: '', privateMessageText: '', postTitle: '' });
      setShowPostSelector(false);
      toast({
        title: isArabic ? 'تم الحفظ' : 'Saved',
        description: isArabic ? 'تم حفظ الرد المخصص للبوست' : 'Post-specific reply saved',
      });
    },
    onError: () => {
      toast({
        variant: 'destructive',
        title: isArabic ? 'خطأ' : 'Error',
        description: isArabic ? 'فشل حفظ الرد المخصص' : 'Failed to save post reply',
      });
    },
  });

  // Delete post reply mutation
  const deletePostReplyMutation = useMutation({
    mutationFn: (postId: string) => commentAutomationApi.deletePostReply(postId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['post-replies'] });
      toast({
        title: isArabic ? 'تم الحذف' : 'Deleted',
        description: isArabic ? 'تم حذف الرد المخصص' : 'Post reply deleted',
      });
    },
  });

  useEffect(() => {
    if (settingsData) {
      setSettings(settingsData);
    }
  }, [settingsData]);

  const handleSettingChange = (key: keyof CommentSettings, value: any) => {
    if (settings) {
      setSettings({ ...settings, [key]: value });
      setHasChanges(true);
    }
  };

  const handleSave = () => {
    if (settings) {
      updateSettingsMutation.mutate({
        publicReplyEnabled: settings.publicReplyEnabled,
        publicReplyText: settings.publicReplyText,
        privateMessageEnabled: settings.privateMessageEnabled,
        privateMessageText: settings.privateMessageText,
        replyDelay: settings.replyDelay,
        messageDelay: settings.messageDelay,
        onlyTopLevelComments: settings.onlyTopLevelComments,
        ignorePageComments: settings.ignorePageComments,
      });
    }
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString(isArabic ? 'ar-EG' : 'en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  if (settingsLoading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Loader2 className="h-8 w-8 animate-spin text-blue-500" />
      </div>
    );
  }

  return (
    <div className="p-4 md:p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <MessageSquare className="h-7 w-7 text-blue-400" />
            {isArabic ? 'الرد التلقائي على الكومنتات' : 'Comment Auto-Reply'}
          </h1>
          <p className="text-gray-400 mt-1">
            {isArabic
              ? 'رد تلقائي على كومنتات الفيسبوك وأرسل رسالة خاصة للعملاء'
              : 'Automatically reply to Facebook comments and send private messages'}
          </p>
        </div>

        {/* Main Toggle */}
        <div className="flex items-center gap-4">
          {!isFacebookConnected ? (
            <Badge variant="outline" className="bg-yellow-500/20 text-yellow-400 border-yellow-500/30">
              <AlertCircle className="h-3 w-3 mr-1" />
              {isArabic ? 'يجب ربط الفيسبوك أولاً' : 'Connect Facebook First'}
            </Badge>
          ) : (
            <>
              <span className="text-sm text-gray-400">
                {settings?.isEnabled 
                  ? (isArabic ? 'مفعل' : 'Enabled') 
                  : (isArabic ? 'متوقف' : 'Disabled')}
              </span>
              <Switch
                checked={settings?.isEnabled || false}
                onCheckedChange={(checked) => toggleMutation.mutate(checked)}
                disabled={toggleMutation.isPending || !isFacebookConnected}
              />
            </>
          )}
        </div>
      </div>

      {/* Statistics Cards */}
      {statsData && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <Card className="bg-slate-900/50 border-slate-800">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-400">{isArabic ? 'إجمالي الكومنتات' : 'Total Comments'}</p>
                  <p className="text-2xl font-bold text-white">{statsData.totalComments}</p>
                </div>
                <MessageSquare className="h-8 w-8 text-blue-400 opacity-50" />
              </div>
            </CardContent>
          </Card>

          <Card className="bg-slate-900/50 border-slate-800">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-400">{isArabic ? 'تم الرد' : 'Replied'}</p>
                  <p className="text-2xl font-bold text-green-400">{statsData.repliedComments}</p>
                  <p className="text-xs text-gray-500">{statsData.replyRate}%</p>
                </div>
                <CheckCircle className="h-8 w-8 text-green-400 opacity-50" />
              </div>
            </CardContent>
          </Card>

          <Card className="bg-slate-900/50 border-slate-800">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-400">{isArabic ? 'رسائل خاصة' : 'Private Messages'}</p>
                  <p className="text-2xl font-bold text-purple-400">{statsData.messagedComments}</p>
                  <p className="text-xs text-gray-500">{statsData.messageRate}%</p>
                </div>
                <Send className="h-8 w-8 text-purple-400 opacity-50" />
              </div>
            </CardContent>
          </Card>

          <Card className="bg-slate-900/50 border-slate-800">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-400">{isArabic ? 'فشل' : 'Failed'}</p>
                  <p className="text-2xl font-bold text-red-400">
                    {statsData.failedReplies + statsData.failedMessages}
                  </p>
                </div>
                <XCircle className="h-8 w-8 text-red-400 opacity-50" />
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      <div className="grid md:grid-cols-2 gap-6">
        {/* Settings */}
        <Card className="bg-slate-900/50 border-slate-800">
          <CardHeader>
            <CardTitle className="text-white flex items-center gap-2">
              <Settings className="h-5 w-5" />
              {isArabic ? 'إعدادات الرد' : 'Reply Settings'}
            </CardTitle>
            <CardDescription>
              {isArabic ? 'تخصيص الرد على الكومنتات والرسائل الخاصة' : 'Customize comment replies and private messages'}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* Public Reply */}
            <div className="space-y-4 p-4 rounded-lg bg-slate-800/50">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <MessageCircle className="h-5 w-5 text-blue-400" />
                  <Label className="text-white font-medium">
                    {isArabic ? 'الرد العلني على الكومنت' : 'Public Comment Reply'}
                  </Label>
                </div>
                <Switch
                  checked={settings?.publicReplyEnabled || false}
                  onCheckedChange={(checked) => handleSettingChange('publicReplyEnabled', checked)}
                />
              </div>
              
              {settings?.publicReplyEnabled && (
                <div className="space-y-2">
                  <Label className="text-gray-400 text-sm">
                    {isArabic ? 'نص الرد الثابت' : 'Fixed Reply Text'}
                  </Label>
                  <Textarea
                    value={settings?.publicReplyText || ''}
                    onChange={(e) => handleSettingChange('publicReplyText', e.target.value)}
                    placeholder={isArabic ? 'شكراً لتعليقك! 💙 راسلنا في الخاص' : 'Thanks for your comment! 💙 DM us'}
                    className="bg-slate-900 border-slate-700 text-white min-h-[100px]"
                    dir={isArabic ? 'rtl' : 'ltr'}
                  />
                  <p className="text-xs text-gray-500">
                    {isArabic ? 'هذا الرد سيظهر علنياً تحت الكومنت' : 'This reply will appear publicly under the comment'}
                  </p>
                </div>
              )}

              {settings?.publicReplyEnabled && (
                <div className="space-y-2">
                  <Label className="text-gray-400 text-sm flex items-center gap-2">
                    <Clock className="h-4 w-4" />
                    {isArabic ? 'التأخير قبل الرد (ثواني)' : 'Reply Delay (seconds)'}
                  </Label>
                  <Input
                    type="number"
                    value={settings?.replyDelay || 5}
                    onChange={(e) => handleSettingChange('replyDelay', parseInt(e.target.value) || 5)}
                    min={0}
                    max={60}
                    className="bg-slate-900 border-slate-700 text-white w-24"
                  />
                </div>
              )}
            </div>

            <Separator className="bg-slate-700" />

            {/* Private Message */}
            <div className="space-y-4 p-4 rounded-lg bg-slate-800/50">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Send className="h-5 w-5 text-purple-400" />
                  <Label className="text-white font-medium">
                    {isArabic ? 'رسالة خاصة للعميل' : 'Private Message to Customer'}
                  </Label>
                </div>
                <Switch
                  checked={settings?.privateMessageEnabled || false}
                  onCheckedChange={(checked) => handleSettingChange('privateMessageEnabled', checked)}
                />
              </div>
              
              {settings?.privateMessageEnabled && (
                <div className="space-y-2">
                  <Label className="text-gray-400 text-sm">
                    {isArabic ? 'نص الرسالة الخاصة' : 'Private Message Text'}
                  </Label>
                  <Textarea
                    value={settings?.privateMessageText || ''}
                    onChange={(e) => handleSettingChange('privateMessageText', e.target.value)}
                    placeholder={isArabic ? 'أهلاً! 👋 شكراً لتعليقك على منشورنا. كيف يمكنني مساعدتك؟' : 'Hi! 👋 Thanks for commenting. How can I help you?'}
                    className="bg-slate-900 border-slate-700 text-white min-h-[100px]"
                    dir={isArabic ? 'rtl' : 'ltr'}
                  />
                  <p className="text-xs text-gray-500">
                    {isArabic 
                      ? 'هذه الرسالة ستصل للعميل في الماسنجر بعد ما يعمل كومنت' 
                      : 'This message will be sent to the customer in Messenger after they comment'}
                  </p>
                </div>
              )}

              {settings?.privateMessageEnabled && (
                <div className="space-y-2">
                  <Label className="text-gray-400 text-sm flex items-center gap-2">
                    <Clock className="h-4 w-4" />
                    {isArabic ? 'التأخير قبل الرسالة (ثواني)' : 'Message Delay (seconds)'}
                  </Label>
                  <Input
                    type="number"
                    value={settings?.messageDelay || 10}
                    onChange={(e) => handleSettingChange('messageDelay', parseInt(e.target.value) || 10)}
                    min={0}
                    max={120}
                    className="bg-slate-900 border-slate-700 text-white w-24"
                  />
                </div>
              )}
            </div>

            <Separator className="bg-slate-700" />

            {/* Advanced Options */}
            <div className="space-y-4">
              <Label className="text-white font-medium">{isArabic ? 'خيارات متقدمة' : 'Advanced Options'}</Label>
              
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-white">{isArabic ? 'الكومنتات الرئيسية فقط' : 'Top-level comments only'}</p>
                  <p className="text-xs text-gray-500">
                    {isArabic ? 'تجاهل الردود على الكومنتات' : 'Ignore replies to comments'}
                  </p>
                </div>
                <Switch
                  checked={settings?.onlyTopLevelComments || false}
                  onCheckedChange={(checked) => handleSettingChange('onlyTopLevelComments', checked)}
                />
              </div>

              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-white">{isArabic ? 'تجاهل كومنتات الصفحة' : 'Ignore page comments'}</p>
                  <p className="text-xs text-gray-500">
                    {isArabic ? 'لا ترد على كومنتات الصفحة نفسها' : "Don't reply to the page's own comments"}
                  </p>
                </div>
                <Switch
                  checked={settings?.ignorePageComments || false}
                  onCheckedChange={(checked) => handleSettingChange('ignorePageComments', checked)}
                />
              </div>
            </div>

            {/* Save Button */}
            {hasChanges && (
              <Button
                onClick={handleSave}
                disabled={updateSettingsMutation.isPending}
                className="w-full bg-blue-600 hover:bg-blue-700"
              >
                {updateSettingsMutation.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                ) : null}
                {isArabic ? 'حفظ التغييرات' : 'Save Changes'}
              </Button>
            )}

            {/* Subscribe Button */}
            {isFacebookConnected && !settings?.webhookSubscribed && (
              <Button
                variant="outline"
                onClick={() => subscribeMutation.mutate()}
                disabled={subscribeMutation.isPending}
                className="w-full border-slate-700"
              >
                {subscribeMutation.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                ) : (
                  <RefreshCw className="h-4 w-4 mr-2" />
                )}
                {isArabic ? 'تفعيل استقبال الكومنتات' : 'Activate Comment Reception'}
              </Button>
            )}
          </CardContent>
        </Card>

        {/* Post-Specific Replies */}
        <Card className="bg-slate-900/50 border-slate-800">
          <CardHeader>
            <CardTitle className="text-white flex items-center gap-2">
              <MessageCircle className="h-5 w-5 text-purple-400" />
              {isArabic ? 'ردود مخصصة لكل بوست' : 'Post-Specific Replies'}
            </CardTitle>
            <CardDescription>
              {isArabic 
                ? 'حدد رد مختلف لكل بوست حسب نوع الخدمة أو المنتج'
                : 'Set different replies for each post based on service or product type'}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Add New Post Reply Button */}
            {!showPostSelector && (
              <Button
                onClick={() => {
                  setShowPostSelector(true);
                  refetchPosts();
                }}
                variant="outline"
                className="w-full border-dashed border-slate-600 hover:border-purple-500"
                disabled={!isFacebookConnected}
              >
                <MessageSquare className="h-4 w-4 mr-2" />
                {isArabic ? 'إضافة رد مخصص لبوست معين' : 'Add Custom Reply for Specific Post'}
              </Button>
            )}

            {/* Post Selector */}
            {showPostSelector && (
              <div className="space-y-4 p-4 rounded-lg bg-slate-800/50 border border-slate-700">
                <div className="flex items-center justify-between">
                  <Label className="text-white">
                    {isArabic ? 'اختر البوست' : 'Select Post'}
                  </Label>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setShowPostSelector(false);
                      setSelectedPost(null);
                      setNewPostReply({ publicReplyText: '', privateMessageText: '', postTitle: '' });
                    }}
                    className="text-gray-400 hover:text-white"
                  >
                    <XCircle className="h-4 w-4" />
                  </Button>
                </div>

                {postsLoading ? (
                  <div className="flex items-center justify-center py-8">
                    <Loader2 className="h-6 w-6 animate-spin text-purple-400" />
                  </div>
                ) : (
                  <ScrollArea className="h-[250px]">
                    <div className="space-y-2">
                      {facebookPosts?.map((post) => (
                        <div
                          key={post.id}
                          onClick={() => setSelectedPost(post)}
                          className={`p-3 rounded-lg cursor-pointer transition-colors border ${
                            selectedPost?.id === post.id
                              ? 'bg-purple-500/20 border-purple-500/50'
                              : 'bg-slate-800 border-slate-700 hover:border-purple-500/30'
                          }`}
                        >
                          <div className="flex gap-3">
                            {post.full_picture && (
                              <img
                                src={post.full_picture}
                                alt=""
                                className="w-16 h-16 object-cover rounded"
                              />
                            )}
                            <div className="flex-1 min-w-0">
                              <p className="text-sm text-white line-clamp-2">
                                {post.message || '(no text)'}
                              </p>
                              <p className="text-xs text-gray-500 mt-1">
                                {new Date(post.created_time).toLocaleDateString(isArabic ? 'ar-EG' : 'en-US')}
                              </p>
                            </div>
                          </div>
                        </div>
                      ))}
                      {(!facebookPosts || facebookPosts.length === 0) && (
                        <p className="text-center text-gray-500 py-4">
                          {isArabic ? 'لا يوجد بوستات' : 'No posts found'}
                        </p>
                      )}
                    </div>
                  </ScrollArea>
                )}

                {/* Reply Form */}
                {selectedPost && (
                  <div className="space-y-4 pt-4 border-t border-slate-700">
                    <div>
                      <Label className="text-gray-300">
                        {isArabic ? 'عنوان للتعريف (اختياري)' : 'Title for reference (optional)'}
                      </Label>
                      <Input
                        value={newPostReply.postTitle}
                        onChange={(e) => setNewPostReply({ ...newPostReply, postTitle: e.target.value })}
                        placeholder={isArabic ? 'مثال: بوست العرض الجديد' : 'Example: New offer post'}
                        className="bg-slate-900 border-slate-700 text-white mt-1"
                      />
                    </div>
                    
                    <div>
                      <Label className="text-gray-300">
                        {isArabic ? 'الرد العلني على الكومنت' : 'Public Reply to Comment'}
                      </Label>
                      <Textarea
                        value={newPostReply.publicReplyText}
                        onChange={(e) => setNewPostReply({ ...newPostReply, publicReplyText: e.target.value })}
                        placeholder={isArabic ? 'شكراً لاهتمامك! راسلنا للتفاصيل...' : 'Thanks for your interest! Message us for details...'}
                        className="bg-slate-900 border-slate-700 text-white mt-1"
                        rows={2}
                      />
                    </div>
                    
                    <div>
                      <Label className="text-gray-300">
                        {isArabic ? 'الرسالة الخاصة في الماسنجر' : 'Private Message in Messenger'}
                      </Label>
                      <Textarea
                        value={newPostReply.privateMessageText}
                        onChange={(e) => setNewPostReply({ ...newPostReply, privateMessageText: e.target.value })}
                        placeholder={isArabic ? 'أهلاً! شفت اهتمامك بالعرض ده. عايز تعرف تفاصيل أكتر؟' : "Hi! I saw your interest in this offer. Want to know more details?"}
                        className="bg-slate-900 border-slate-700 text-white mt-1"
                        rows={3}
                      />
                    </div>
                    
                    <Button
                      onClick={() => {
                        if (selectedPost && newPostReply.publicReplyText && newPostReply.privateMessageText) {
                          createPostReplyMutation.mutate({
                            postId: selectedPost.id,
                            postUrl: selectedPost.permalink_url,
                            postTitle: newPostReply.postTitle,
                            publicReplyText: newPostReply.publicReplyText,
                            privateMessageText: newPostReply.privateMessageText,
                          });
                        }
                      }}
                      disabled={!newPostReply.publicReplyText || !newPostReply.privateMessageText || createPostReplyMutation.isPending}
                      className="w-full bg-purple-600 hover:bg-purple-700"
                    >
                      {createPostReplyMutation.isPending ? (
                        <Loader2 className="h-4 w-4 animate-spin mr-2" />
                      ) : (
                        <CheckCircle className="h-4 w-4 mr-2" />
                      )}
                      {isArabic ? 'حفظ الرد المخصص' : 'Save Custom Reply'}
                    </Button>
                  </div>
                )}
              </div>
            )}

            {/* Existing Post Replies List */}
            {postRepliesLoading ? (
              <div className="flex items-center justify-center py-4">
                <Loader2 className="h-5 w-5 animate-spin text-purple-400" />
              </div>
            ) : postReplies && postReplies.length > 0 ? (
              <div className="space-y-3">
                <Label className="text-white">
                  {isArabic ? 'الردود المخصصة الحالية' : 'Current Custom Replies'}
                </Label>
                {postReplies.map((reply) => (
                  <div
                    key={reply.id}
                    className="p-3 rounded-lg bg-slate-800/50 border border-slate-700"
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <Badge className="bg-purple-500/20 text-purple-400 border-purple-500/30">
                            {reply.postTitle || `Post: ${reply.postId.slice(-8)}`}
                          </Badge>
                          {reply.isActive ? (
                            <Badge className="bg-green-500/20 text-green-400 border-green-500/30">
                              {isArabic ? 'مفعّل' : 'Active'}
                            </Badge>
                          ) : (
                            <Badge className="bg-gray-500/20 text-gray-400 border-gray-500/30">
                              {isArabic ? 'معطّل' : 'Inactive'}
                            </Badge>
                          )}
                        </div>
                        <p className="text-sm text-gray-400 mt-2 truncate">
                          <span className="text-gray-500">{isArabic ? 'رد علني:' : 'Public:'}</span> {reply.publicReplyText}
                        </p>
                        <p className="text-sm text-gray-400 truncate">
                          <span className="text-gray-500">{isArabic ? 'رسالة خاصة:' : 'Private:'}</span> {reply.privateMessageText}
                        </p>
                        {reply.postUrl && (
                          <a
                            href={reply.postUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-xs text-blue-400 hover:underline mt-1 inline-flex items-center gap-1"
                          >
                            <Eye className="h-3 w-3" />
                            {isArabic ? 'عرض البوست' : 'View Post'}
                          </a>
                        )}
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-gray-500 hover:text-red-400"
                        onClick={() => deletePostReplyMutation.mutate(reply.postId)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            ) : null}

            {/* Info */}
            <div className="p-3 rounded-lg bg-purple-900/20 border border-purple-800/30">
              <p className="text-sm text-purple-300">
                💡 {isArabic 
                  ? 'لو مفيش رد مخصص للبوست، هيستخدم الرد الافتراضي اللي فوق'
                  : 'If no custom reply exists for a post, the default reply above will be used'}
              </p>
            </div>
          </CardContent>
        </Card>

        {/* History */}
        <Card className="bg-slate-900/50 border-slate-800">
          <CardHeader>
            <CardTitle className="text-white flex items-center gap-2">
              <History className="h-5 w-5" />
              {isArabic ? 'سجل الكومنتات' : 'Comment History'}
            </CardTitle>
            <CardDescription>
              {isArabic ? 'آخر الكومنتات التي تم الرد عليها' : 'Recent comments that were replied to'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {historyLoading ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="h-6 w-6 animate-spin text-blue-400" />
              </div>
            ) : !historyData || historyData.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-gray-400">
                <MessageSquare className="h-12 w-12 mb-3 opacity-50" />
                <p>{isArabic ? 'لا يوجد كومنتات بعد' : 'No comments yet'}</p>
                <p className="text-sm mt-1">
                  {isArabic 
                    ? 'ستظهر هنا الكومنتات التي يتم الرد عليها'
                    : 'Comments that are replied to will appear here'}
                </p>
              </div>
            ) : (
              <ScrollArea className="h-[500px]">
                <div className="space-y-3">
                  {historyData.map((comment) => (
                    <div
                      key={comment.id}
                      className="p-3 rounded-lg bg-slate-800/50 border border-slate-700"
                    >
                      <div className="flex items-start justify-between">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-medium text-white">
                              {comment.commenterName || 'Unknown'}
                            </span>
                            <span className="text-xs text-gray-500">
                              {formatDate(comment.createdAt)}
                            </span>
                          </div>
                          <p className="text-sm text-gray-400 mt-1 truncate">
                            {comment.commentText || '(no text)'}
                          </p>
                          <div className="flex items-center gap-2 mt-2">
                            {comment.publicReplied ? (
                              <Badge className="bg-green-500/20 text-green-400 border-green-500/30">
                                <CheckCircle className="h-3 w-3 mr-1" />
                                {isArabic ? 'تم الرد' : 'Replied'}
                              </Badge>
                            ) : comment.publicReplyError ? (
                              <Badge className="bg-red-500/20 text-red-400 border-red-500/30">
                                <XCircle className="h-3 w-3 mr-1" />
                                {isArabic ? 'فشل الرد' : 'Reply Failed'}
                              </Badge>
                            ) : null}
                            
                            {comment.privateMessaged ? (
                              <Badge className="bg-purple-500/20 text-purple-400 border-purple-500/30">
                                <Send className="h-3 w-3 mr-1" />
                                {isArabic ? 'تم الإرسال' : 'Sent'}
                              </Badge>
                            ) : comment.privateMessageError ? (
                              <Badge className="bg-yellow-500/20 text-yellow-400 border-yellow-500/30">
                                <AlertCircle className="h-3 w-3 mr-1" />
                                {isArabic ? 'فشل الإرسال' : 'Send Failed'}
                              </Badge>
                            ) : null}
                          </div>
                        </div>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-gray-500 hover:text-red-400"
                          onClick={() => deleteHistoryMutation.mutate(comment.id)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </ScrollArea>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Info Card */}
      <Card className="bg-blue-900/20 border-blue-800/50">
        <CardContent className="p-4">
          <div className="flex items-start gap-3">
            <Facebook className="h-6 w-6 text-blue-400 mt-1" />
            <div>
              <h3 className="text-white font-medium">
                {isArabic ? 'كيف يعمل الرد التلقائي؟' : 'How does auto-reply work?'}
              </h3>
              <ul className="text-sm text-gray-400 mt-2 space-y-1">
                <li>
                  {isArabic 
                    ? '1. عندما يعمل أي شخص كومنت على أي بوست في صفحتك'
                    : '1. When someone comments on any post on your page'}
                </li>
                <li>
                  {isArabic 
                    ? '2. البوت يرد تلقائياً بالرد الثابت اللي حددته'
                    : '2. The bot automatically replies with your fixed reply'}
                </li>
                <li>
                  {isArabic 
                    ? '3. بعدها يبعت رسالة خاصة للعميل في الماسنجر'
                    : '3. Then sends a private message to the customer in Messenger'}
                </li>
                <li>
                  {isArabic 
                    ? '4. لو العميل رد على الرسالة الخاصة، البوت الذكي هيكمل معاه'
                    : '4. If the customer replies to the private message, the AI bot continues'}
                </li>
              </ul>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
