'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { 
  Card, 
  CardContent, 
  CardDescription, 
  CardHeader, 
  CardTitle 
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Checkbox } from '@/components/ui/checkbox';
import { useToast } from '@/components/ui/use-toast';
import { useLanguageStore } from '@/stores/language.store';
import { conversationApi } from '@/lib/api';
import {
  MessageSquare,
  MessagesSquare,
  Phone,
  Search,
  Download,
  PhoneCall,
  Clock,
  UserPlus,
  Calendar,
  TrendingUp,
  Loader2,
  Copy,
  Check,
  ExternalLink,
} from 'lucide-react';

interface WhatsAppConversation {
  id: string;
  userIdentifier: string;
  userPhone: string | null;
  userName: string | null;
  channelType: string;
  status: string;
  lastMessageAt: string;
  createdAt: string;
  messageCount?: number;
  _count?: {
    messages: number;
  };
}

interface WhatsAppStats {
  total: number;
  today: number;
  thisWeek: number;
  thisMonth: number;
  active: number;
}

export default function WhatsAppLeadsPage() {
  const { toast } = useToast();
  const { language } = useLanguageStore();
  const queryClient = useQueryClient();
  const router = useRouter();
  
  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [copiedPhone, setCopiedPhone] = useState<string | null>(null);

  // Fetch WhatsApp conversations
  const { data: conversationsData, isLoading } = useQuery({
    queryKey: ['whatsapp-conversations', search],
    queryFn: async () => {
      const response = await conversationApi.list({ 
        channelType: 'WHATSAPP',
        search,
        limit: 200 
      });
      return response.data;
    },
  });

  // Calculate stats from conversations
  const calculateStats = (conversations: WhatsAppConversation[]): WhatsAppStats => {
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const weekStart = new Date(todayStart);
    weekStart.setDate(weekStart.getDate() - weekStart.getDay());
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

    return {
      total: conversations.length,
      today: conversations.filter(c => new Date(c.createdAt) >= todayStart).length,
      thisWeek: conversations.filter(c => new Date(c.createdAt) >= weekStart).length,
      thisMonth: conversations.filter(c => new Date(c.createdAt) >= monthStart).length,
      active: conversations.filter(c => c.status === 'ACTIVE').length,
    };
  };

  const conversations: WhatsAppConversation[] = conversationsData?.data || [];
  const stats = calculateStats(conversations);

  // Toggle selection
  const toggleSelection = (id: string) => {
    setSelectedIds(prev => {
      const newSet = new Set(prev);
      if (newSet.has(id)) {
        newSet.delete(id);
      } else {
        newSet.add(id);
      }
      return newSet;
    });
  };

  // Toggle select all
  const toggleSelectAll = () => {
    if (selectedIds.size === conversations.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(conversations.map(c => c.id)));
    }
  };

  // Format date
  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('ar-EG', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  // Format phone for display
  const formatPhone = (phone: string | null, identifier: string) => {
    if (phone) return phone;
    // Extract phone from userIdentifier (e.g., "201234567890@c.us" -> "201234567890")
    if (identifier && identifier.includes('@')) {
      return identifier.split('@')[0];
    }
    return identifier || 'N/A';
  };

  // Open WhatsApp
  const openWhatsApp = (phone: string) => {
    const cleanPhone = phone.replace(/[^\d+]/g, '');
    window.open(`https://wa.me/${cleanPhone}`, '_blank');
  };

  // Call phone
  const callPhone = (phone: string) => {
    const cleanPhone = phone.replace(/[^\d+]/g, '');
    window.location.href = `tel:${cleanPhone}`;
  };

  // Copy phone to clipboard
  const copyPhone = async (phone: string) => {
    const cleanPhone = phone.replace(/[^\d+]/g, '');
    await navigator.clipboard.writeText(cleanPhone);
    setCopiedPhone(cleanPhone);
    setTimeout(() => setCopiedPhone(null), 2000);
    toast({ title: language === 'ar' ? 'تم نسخ الرقم' : 'Phone copied' });
  };

  // Export to CSV
  const handleExport = () => {
    try {
      const headers = ['Phone', 'Name', 'Status', 'Messages', 'First Contact', 'Last Message'];
      const rows = conversations.map(c => [
        formatPhone(c.userPhone, c.userIdentifier),
        c.userName || '',
        c.status,
        c._count?.messages || 0,
        formatDate(c.createdAt),
        formatDate(c.lastMessageAt),
      ]);
      
      const csvContent = [
        headers.join(','),
        ...rows.map(row => row.map(cell => `"${cell}"`).join(','))
      ].join('\n');
      
      const blob = new Blob(['\ufeff' + csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `whatsapp-leads-${Date.now()}.csv`;
      link.click();
      window.URL.revokeObjectURL(url);
      
      toast({ title: language === 'ar' ? 'تم التصدير بنجاح' : 'Export successful' });
    } catch {
      toast({ variant: 'destructive', title: language === 'ar' ? 'فشل التصدير' : 'Export failed' });
    }
  };

  // Export selected phones
  const handleExportSelected = () => {
    if (selectedIds.size === 0) return;
    
    const selectedPhones = conversations
      .filter(c => selectedIds.has(c.id))
      .map(c => formatPhone(c.userPhone, c.userIdentifier))
      .join('\n');
    
    const blob = new Blob([selectedPhones], { type: 'text/plain;charset=utf-8;' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `whatsapp-phones-${Date.now()}.txt`;
    link.click();
    window.URL.revokeObjectURL(url);
    
    toast({ title: language === 'ar' ? 'تم تصدير الأرقام' : 'Phones exported' });
  };

  return (
    <div className="p-3 sm:p-4 md:p-6 space-y-4 sm:space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <MessageSquare className="h-7 w-7 text-green-400" />
            {language === 'ar' ? 'أرقام ليدز الواتساب' : 'WhatsApp Leads'}
          </h1>
          <p className="text-gray-400 mt-1">
            {language === 'ar' 
              ? 'جميع الأرقام التي تواصلت مع البوت عبر الواتساب' 
              : 'All phone numbers that contacted the bot via WhatsApp'}
          </p>
        </div>
        
        <div className="flex gap-2 flex-wrap">
          {selectedIds.size > 0 && (
            <Button 
              variant="outline" 
              size="sm"
              onClick={handleExportSelected}
              className="border-green-700 text-green-400 hover:bg-green-400/10"
            >
              <Download className="h-4 w-4 ml-2" />
              {language === 'ar' ? `تصدير أرقام (${selectedIds.size})` : `Export Phones (${selectedIds.size})`}
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={handleExport} className="border-slate-700">
            <Download className="h-4 w-4 ml-2" />
            {language === 'ar' ? 'تصدير CSV' : 'Export CSV'}
          </Button>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <Card className="bg-slate-900/50 border-slate-800">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-400">{language === 'ar' ? 'إجمالي الأرقام' : 'Total Numbers'}</p>
                <p className="text-2xl font-bold text-white">{stats.total}</p>
              </div>
              <Phone className="h-8 w-8 text-green-400 opacity-50" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-slate-900/50 border-slate-800">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-400">{language === 'ar' ? 'اليوم' : 'Today'}</p>
                <p className="text-2xl font-bold text-emerald-400">{stats.today}</p>
              </div>
              <UserPlus className="h-8 w-8 text-emerald-400 opacity-50" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-slate-900/50 border-slate-800">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-400">{language === 'ar' ? 'هذا الأسبوع' : 'This Week'}</p>
                <p className="text-2xl font-bold text-yellow-400">{stats.thisWeek}</p>
              </div>
              <Calendar className="h-8 w-8 text-yellow-400 opacity-50" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-slate-900/50 border-slate-800">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-400">{language === 'ar' ? 'هذا الشهر' : 'This Month'}</p>
                <p className="text-2xl font-bold text-blue-400">{stats.thisMonth}</p>
              </div>
              <TrendingUp className="h-8 w-8 text-blue-400 opacity-50" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-slate-900/50 border-slate-800">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-400">{language === 'ar' ? 'نشط' : 'Active'}</p>
                <p className="text-2xl font-bold text-purple-400">{stats.active}</p>
              </div>
              <MessageSquare className="h-8 w-8 text-purple-400 opacity-50" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Search */}
      <Card className="bg-slate-900/50 border-slate-800">
        <CardContent className="p-4">
          <div className="relative">
            <Search className="absolute right-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-500" />
            <Input
              placeholder={language === 'ar' ? 'بحث برقم الهاتف...' : 'Search by phone number...'}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="bg-slate-800 border-slate-700 text-white pr-10"
            />
          </div>
        </CardContent>
      </Card>

      {/* Conversations Table */}
      <Card className="bg-slate-900/50 border-slate-800">
        <CardHeader className="border-b border-slate-800">
          <div className="flex items-center justify-between">
            <CardTitle className="text-white flex items-center gap-2">
              <MessageSquare className="h-5 w-5 text-green-400" />
              {language === 'ar' ? 'قائمة الأرقام' : 'Phone Numbers List'}
              <span className="text-gray-400 text-sm font-normal">({conversations.length})</span>
            </CardTitle>
            {conversations.length > 0 && (
              <div className="flex items-center gap-2">
                <Checkbox 
                  checked={selectedIds.size === conversations.length && conversations.length > 0}
                  onCheckedChange={toggleSelectAll}
                />
                <span className="text-sm text-gray-400">
                  {language === 'ar' ? 'تحديد الكل' : 'Select All'}
                </span>
              </div>
            )}
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-8 w-8 text-green-400 animate-spin" />
            </div>
          ) : conversations.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-gray-400">
              <MessageSquare className="h-12 w-12 mb-3 opacity-50" />
              <p>{language === 'ar' ? 'لا توجد محادثات واتساب بعد' : 'No WhatsApp conversations yet'}</p>
              <p className="text-sm mt-1">
                {language === 'ar' 
                  ? 'ستظهر هنا الأرقام التي تواصلت مع البوت عبر الواتساب'
                  : 'Phone numbers will appear here when they contact the bot via WhatsApp'}
              </p>
            </div>
          ) : (
            <ScrollArea className="max-h-[60vh]">
              <div className="divide-y divide-slate-800">
                {conversations.map((conversation) => {
                  const phone = formatPhone(conversation.userPhone, conversation.userIdentifier);
                  const isCopied = copiedPhone === phone.replace(/[^\d+]/g, '');
                  
                  return (
                    <div 
                      key={conversation.id} 
                      className="p-4 hover:bg-slate-800/50 transition-colors"
                    >
                      <div className="flex items-center gap-4">
                        <Checkbox 
                          checked={selectedIds.has(conversation.id)}
                          onCheckedChange={() => toggleSelection(conversation.id)}
                        />
                        
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="text-white font-medium font-mono text-lg" dir="ltr">
                              {phone}
                            </h3>
                            <Badge 
                              variant="outline" 
                              className={conversation.status === 'ACTIVE' 
                                ? 'bg-green-500/20 text-green-400 border-green-500/30' 
                                : 'bg-gray-500/20 text-gray-400 border-gray-500/30'}
                            >
                              {conversation.status === 'ACTIVE' 
                                ? (language === 'ar' ? 'نشط' : 'Active')
                                : (language === 'ar' ? 'مغلق' : 'Closed')}
                            </Badge>
                            {conversation._count?.messages && (
                              <Badge variant="outline" className="bg-blue-500/20 text-blue-400 border-blue-500/30">
                                {conversation._count.messages} {language === 'ar' ? 'رسالة' : 'messages'}
                              </Badge>
                            )}
                          </div>
                          
                          <div className="flex items-center gap-4 mt-1 text-sm text-gray-400">
                            {conversation.userName && (
                              <span className="flex items-center gap-1">
                                👤 {conversation.userName}
                              </span>
                            )}
                            <span className="flex items-center gap-1">
                              <Clock className="h-3 w-3" />
                              {language === 'ar' ? 'أول تواصل:' : 'First:'} {formatDate(conversation.createdAt)}
                            </span>
                            {conversation.lastMessageAt && (
                              <span className="flex items-center gap-1">
                                <MessageSquare className="h-3 w-3" />
                                {language === 'ar' ? 'آخر رسالة:' : 'Last:'} {formatDate(conversation.lastMessageAt)}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Actions */}
                        <div className="flex items-center gap-2">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-gray-400 hover:text-white hover:bg-slate-700"
                            onClick={() => copyPhone(phone)}
                            title={language === 'ar' ? 'نسخ الرقم' : 'Copy Phone'}
                          >
                            {isCopied ? <Check className="h-4 w-4 text-green-400" /> : <Copy className="h-4 w-4" />}
                          </Button>
                          
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-green-400 hover:text-green-300 hover:bg-green-400/10"
                            onClick={() => openWhatsApp(phone)}
                            title={language === 'ar' ? 'فتح واتساب' : 'Open WhatsApp'}
                          >
                            <ExternalLink className="h-4 w-4" />
                          </Button>
                          
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-blue-400 hover:text-blue-300 hover:bg-blue-400/10"
                            onClick={() => callPhone(phone)}
                            title={language === 'ar' ? 'اتصال' : 'Call'}
                          >
                            <PhoneCall className="h-4 w-4" />
                          </Button>
                          
                          {/* Open Chat Button */}
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-purple-400 hover:text-purple-300 hover:bg-purple-400/10"
                            onClick={() => router.push(`/dashboard/conversations?id=${conversation.id}`)}
                            title={language === 'ar' ? 'فتح المحادثة' : 'Open Chat'}
                          >
                            <MessagesSquare className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </ScrollArea>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

