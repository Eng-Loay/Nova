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
import { Label } from '@/components/ui/label';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useToast } from '@/components/ui/use-toast';
import { useLanguageStore } from '@/stores/language.store';
import { leadApi } from '@/lib/api';
import {
  Users,
  Phone,
  Search,
  Filter,
  Trash2,
  Download,
  MessageSquare,
  MessagesSquare,
  PhoneCall,
  Clock,
  CheckCircle,
  XCircle,
  UserPlus,
  Calendar,
  TrendingUp,
  X,
  MoreVertical,
  Eye,
  Edit,
  Send,
  Loader2,
} from 'lucide-react';

// Lead status configuration
const LEAD_STATUSES = {
  new: { label: 'جديد', labelEn: 'New', color: 'bg-blue-500/20 text-blue-400 border-blue-500/30' },
  contacted: { label: 'تم التواصل', labelEn: 'Contacted', color: 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30' },
  converted: { label: 'تم التحويل', labelEn: 'Converted', color: 'bg-green-500/20 text-green-400 border-green-500/30' },
  not_interested: { label: 'غير مهتم', labelEn: 'Not Interested', color: 'bg-red-500/20 text-red-400 border-red-500/30' },
  follow_up: { label: 'متابعة لاحقة', labelEn: 'Follow Up', color: 'bg-purple-500/20 text-purple-400 border-purple-500/30' },
};

const CHANNEL_TYPES = {
  WHATSAPP: { label: 'واتساب', color: 'bg-green-500/20 text-green-400' },
  FACEBOOK: { label: 'فيسبوك', color: 'bg-blue-500/20 text-blue-400' },
  WEB: { label: 'الموقع', color: 'bg-purple-500/20 text-purple-400' },
};

interface Lead {
  id: string;
  orderNumber: string;
  customerName: string | null;
  customerPhone: string | null;
  customerEmail: string | null;
  channelType: string | null;
  createdAt: string;
  notes: string | null;
  leadStatus: string;
  leadNotes: string;
  contactedAt: string | null;
  conversations?: { id: string; channelType: string; lastMessageAt: string }[];
}

interface LeadStats {
  total: number;
  today: number;
  thisWeek: number;
  thisMonth: number;
  byStatus: {
    new: number;
    contacted: number;
    converted: number;
    not_interested: number;
    follow_up: number;
  };
}

export default function LeadsPage() {
  const { toast } = useToast();
  const { language } = useLanguageStore();
  const queryClient = useQueryClient();
  const router = useRouter();
  
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [channelFilter, setChannelFilter] = useState('all');
  const [selectedLead, setSelectedLead] = useState<Lead | null>(null);
  const [selectedLeadIds, setSelectedLeadIds] = useState<Set<string>>(new Set());
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [showStatusDialog, setShowStatusDialog] = useState(false);
  const [newStatus, setNewStatus] = useState('');
  const [statusNote, setStatusNote] = useState('');

  // Fetch leads
  const { data: leadsData, isLoading } = useQuery({
    queryKey: ['leads', search, statusFilter, channelFilter],
    queryFn: async () => {
      const response = await leadApi.list({ 
        search, 
        status: statusFilter !== 'all' ? statusFilter : undefined,
        channel: channelFilter !== 'all' ? channelFilter : undefined,
        limit: 10000  // Fetch all leads
      });
      return response.data.data;
    },
  });

  // Fetch stats
  const { data: stats } = useQuery<LeadStats>({
    queryKey: ['leads', 'stats'],
    queryFn: async () => {
      const response = await leadApi.getStats();
      return response.data.data;
    },
  });

  // Update status mutation
  const updateStatusMutation = useMutation({
    mutationFn: async ({ id, status, notes }: { id: string; status: string; notes?: string }) => {
      return leadApi.updateStatus(id, status, notes);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['leads'] });
      toast({ title: language === 'ar' ? 'تم تحديث الحالة' : 'Status updated' });
      setShowStatusDialog(false);
      setSelectedLead(null);
    },
    onError: () => {
      toast({ variant: 'destructive', title: language === 'ar' ? 'فشل التحديث' : 'Update failed' });
    },
  });

  // Delete mutation
  const deleteMutation = useMutation({
    mutationFn: async (leadIds: string[]) => {
      if (leadIds.length === 1) {
        return leadApi.delete(leadIds[0]);
      }
      return leadApi.deleteBatch(leadIds);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['leads'] });
      toast({ title: language === 'ar' ? 'تم الحذف بنجاح' : 'Deleted successfully' });
      setShowDeleteDialog(false);
      setSelectedLeadIds(new Set());
    },
    onError: () => {
      toast({ variant: 'destructive', title: language === 'ar' ? 'فشل الحذف' : 'Delete failed' });
    },
  });

  // Toggle selection
  const toggleSelection = (leadId: string) => {
    setSelectedLeadIds(prev => {
      const newSet = new Set(prev);
      if (newSet.has(leadId)) {
        newSet.delete(leadId);
      } else {
        newSet.add(leadId);
      }
      return newSet;
    });
  };

  // Toggle select all
  const toggleSelectAll = () => {
    if (!leadsData || leadsData.length === 0) return;
    if (selectedLeadIds.size === leadsData.length) {
      setSelectedLeadIds(new Set());
    } else {
      setSelectedLeadIds(new Set(leadsData.map((l: Lead) => l.id)));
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

  // Get status badge
  const getStatusBadge = (status: string) => {
    const config = LEAD_STATUSES[status as keyof typeof LEAD_STATUSES] || LEAD_STATUSES.new;
    return (
      <Badge variant="outline" className={config.color}>
        {language === 'ar' ? config.label : config.labelEn}
      </Badge>
    );
  };

  // Get channel badge
  const getChannelBadge = (channelType: string | null) => {
    if (!channelType) return null;
    const config = CHANNEL_TYPES[channelType as keyof typeof CHANNEL_TYPES];
    if (!config) return <Badge variant="outline">{channelType}</Badge>;
    return (
      <Badge variant="outline" className={config.color}>
        {config.label}
      </Badge>
    );
  };

  // Open WhatsApp
  const openWhatsApp = (phone: string) => {
    const cleanPhone = phone.replace(/[^\d+]/g, '');
    window.open(`https://wa.me/${cleanPhone}`, '_blank');
  };

  // Call phone
  const callPhone = (phone: string) => {
    window.location.href = `tel:${phone}`;
  };

  // Export leads
  const handleExport = async () => {
    try {
      const response = await leadApi.exportCsv({ status: statusFilter, channel: channelFilter });
      const blob = new Blob([response.data], { type: 'text/csv;charset=utf-8;' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `leads-${Date.now()}.csv`;
      link.click();
      window.URL.revokeObjectURL(url);
      toast({ title: language === 'ar' ? 'تم التصدير بنجاح' : 'Export successful' });
    } catch {
      toast({ variant: 'destructive', title: language === 'ar' ? 'فشل التصدير' : 'Export failed' });
    }
  };

  const leads: Lead[] = leadsData || [];

  return (
    <div className="p-3 sm:p-4 md:p-6 space-y-4 sm:space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Users className="h-7 w-7 text-blue-400" />
            {language === 'ar' ? 'العملاء المحتملين' : 'Leads'}
          </h1>
          <p className="text-gray-400 mt-1">
            {language === 'ar' 
              ? 'إدارة بيانات العملاء المحتملين اللي تواصلوا مع البوت' 
              : 'Manage customer leads collected by the bot'}
          </p>
        </div>
        
        <div className="flex gap-2">
          {selectedLeadIds.size > 0 && (
            <Button 
              variant="destructive" 
              size="sm"
              onClick={() => setShowDeleteDialog(true)}
            >
              <Trash2 className="h-4 w-4 ml-2" />
              {language === 'ar' ? `حذف (${selectedLeadIds.size})` : `Delete (${selectedLeadIds.size})`}
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={handleExport} className="border-slate-700">
            <Download className="h-4 w-4 ml-2" />
            {language === 'ar' ? 'تصدير CSV' : 'Export CSV'}
          </Button>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card className="bg-slate-900/50 border-slate-800">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-400">{language === 'ar' ? 'إجمالي العملاء' : 'Total Leads'}</p>
                <p className="text-2xl font-bold text-white">{stats?.total || 0}</p>
              </div>
              <Users className="h-8 w-8 text-blue-400 opacity-50" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-slate-900/50 border-slate-800">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-400">{language === 'ar' ? 'اليوم' : 'Today'}</p>
                <p className="text-2xl font-bold text-green-400">{stats?.today || 0}</p>
              </div>
              <UserPlus className="h-8 w-8 text-green-400 opacity-50" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-slate-900/50 border-slate-800">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-400">{language === 'ar' ? 'هذا الأسبوع' : 'This Week'}</p>
                <p className="text-2xl font-bold text-yellow-400">{stats?.thisWeek || 0}</p>
              </div>
              <Calendar className="h-8 w-8 text-yellow-400 opacity-50" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-slate-900/50 border-slate-800">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-400">{language === 'ar' ? 'تم التحويل' : 'Converted'}</p>
                <p className="text-2xl font-bold text-purple-400">{stats?.byStatus?.converted || 0}</p>
              </div>
              <TrendingUp className="h-8 w-8 text-purple-400 opacity-50" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Status Summary */}
      <div className="flex flex-wrap gap-2">
        {Object.entries(LEAD_STATUSES).map(([key, config]) => (
          <Badge 
            key={key}
            variant="outline" 
            className={`${config.color} cursor-pointer ${statusFilter === key ? 'ring-2 ring-white' : ''}`}
            onClick={() => setStatusFilter(statusFilter === key ? 'all' : key)}
          >
            {language === 'ar' ? config.label : config.labelEn}: {stats?.byStatus?.[key as keyof typeof stats.byStatus] || 0}
          </Badge>
        ))}
      </div>

      {/* Filters */}
      <Card className="bg-slate-900/50 border-slate-800">
        <CardContent className="p-4">
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="flex-1 relative">
              <Search className="absolute right-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-500" />
              <Input
                placeholder={language === 'ar' ? 'بحث بالاسم أو رقم الهاتف...' : 'Search by name or phone...'}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="bg-slate-800 border-slate-700 text-white pr-10"
              />
            </div>
            
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-full sm:w-40 bg-slate-800 border-slate-700 text-white">
                <SelectValue placeholder={language === 'ar' ? 'الحالة' : 'Status'} />
              </SelectTrigger>
              <SelectContent className="bg-slate-800 border-slate-700">
                <SelectItem value="all">{language === 'ar' ? 'كل الحالات' : 'All Status'}</SelectItem>
                {Object.entries(LEAD_STATUSES).map(([key, config]) => (
                  <SelectItem key={key} value={key}>
                    {language === 'ar' ? config.label : config.labelEn}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={channelFilter} onValueChange={setChannelFilter}>
              <SelectTrigger className="w-full sm:w-40 bg-slate-800 border-slate-700 text-white">
                <SelectValue placeholder={language === 'ar' ? 'القناة' : 'Channel'} />
              </SelectTrigger>
              <SelectContent className="bg-slate-800 border-slate-700">
                <SelectItem value="all">{language === 'ar' ? 'كل القنوات' : 'All Channels'}</SelectItem>
                <SelectItem value="whatsapp">واتساب</SelectItem>
                <SelectItem value="facebook">فيسبوك</SelectItem>
                <SelectItem value="web">الموقع</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Leads Table */}
      <Card className="bg-slate-900/50 border-slate-800">
        <CardHeader className="border-b border-slate-800">
          <div className="flex items-center justify-between">
            <CardTitle className="text-white">
              {language === 'ar' ? 'قائمة العملاء' : 'Leads List'}
              <span className="text-gray-400 text-sm font-normal mr-2">({leads.length})</span>
            </CardTitle>
            {leads.length > 0 && (
              <div className="flex items-center gap-2">
                <Checkbox 
                  checked={selectedLeadIds.size === leads.length}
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
              <Loader2 className="h-8 w-8 text-blue-400 animate-spin" />
            </div>
          ) : leads.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-gray-400">
              <Users className="h-12 w-12 mb-3 opacity-50" />
              <p>{language === 'ar' ? 'لا يوجد عملاء محتملين بعد' : 'No leads yet'}</p>
              <p className="text-sm mt-1">
                {language === 'ar' 
                  ? 'سيظهر هنا العملاء اللي تواصلوا مع البوت'
                  : 'Leads will appear here when customers contact the bot'}
              </p>
            </div>
          ) : (
            <ScrollArea className="h-[calc(100vh-480px)] sm:h-[calc(100vh-500px)] md:h-[calc(100vh-520px)]">
              <div className="divide-y divide-slate-800">
                {leads.map((lead) => (
                  <div 
                    key={lead.id} 
                    className="p-4 hover:bg-slate-800/50 transition-colors"
                  >
                    <div className="flex items-center gap-4">
                      <Checkbox 
                        checked={selectedLeadIds.has(lead.id)}
                        onCheckedChange={() => toggleSelection(lead.id)}
                      />
                      
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-white font-medium truncate">
                            {lead.customerName || (language === 'ar' ? 'عميل بدون اسم' : 'Unnamed Lead')}
                          </h3>
                          {getStatusBadge(lead.leadStatus)}
                          {getChannelBadge(lead.channelType)}
                        </div>
                        
                        <div className="flex items-center gap-4 mt-1 text-sm text-gray-400">
                          {lead.customerPhone && (
                            <span className="flex items-center gap-1" dir="ltr">
                              <Phone className="h-3 w-3" />
                              {lead.customerPhone}
                            </span>
                          )}
                          <span className="flex items-center gap-1">
                            <Clock className="h-3 w-3" />
                            {formatDate(lead.createdAt)}
                          </span>
                        </div>
                        
                        {lead.notes && (
                          <p className="text-sm text-gray-500 mt-1 truncate">
                            📝 {lead.notes}
                          </p>
                        )}
                      </div>

                      {/* Actions */}
                      <div className="flex items-center gap-2">
                        {lead.customerPhone && (
                          <>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-green-400 hover:text-green-300 hover:bg-green-400/10"
                              onClick={() => openWhatsApp(lead.customerPhone!)}
                              title={language === 'ar' ? 'واتساب' : 'WhatsApp'}
                            >
                              <MessageSquare className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-blue-400 hover:text-blue-300 hover:bg-blue-400/10"
                              onClick={() => callPhone(lead.customerPhone!)}
                              title={language === 'ar' ? 'اتصال' : 'Call'}
                            >
                              <PhoneCall className="h-4 w-4" />
                            </Button>
                          </>
                        )}
                        
                        {/* Open Chat Button */}
                        {lead.conversations && lead.conversations.length > 0 && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-purple-400 hover:text-purple-300 hover:bg-purple-400/10"
                            onClick={() => router.push(`/dashboard/conversations?id=${lead.conversations![0].id}`)}
                            title={language === 'ar' ? 'فتح المحادثة' : 'Open Chat'}
                          >
                            <MessagesSquare className="h-4 w-4" />
                          </Button>
                        )}
                        
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-gray-400 hover:text-white"
                          onClick={() => {
                            setSelectedLead(lead);
                            setNewStatus(lead.leadStatus);
                            setShowStatusDialog(true);
                          }}
                          title={language === 'ar' ? 'تعديل الحالة' : 'Update Status'}
                        >
                          <Edit className="h-4 w-4" />
                        </Button>
                        
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-red-400 hover:text-red-300 hover:bg-red-400/10"
                          onClick={() => {
                            setSelectedLeadIds(new Set([lead.id]));
                            setShowDeleteDialog(true);
                          }}
                          title={language === 'ar' ? 'حذف' : 'Delete'}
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

      {/* Update Status Dialog */}
      {showStatusDialog && selectedLead && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
          <Card className="w-full max-w-md mx-4 bg-slate-900 border-slate-700">
            <CardHeader>
              <CardTitle className="text-white flex items-center gap-2">
                <Edit className="h-5 w-5 text-blue-400" />
                {language === 'ar' ? 'تحديث حالة العميل' : 'Update Lead Status'}
              </CardTitle>
              <CardDescription>
                {selectedLead.customerName || selectedLead.customerPhone}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label className="text-gray-300">{language === 'ar' ? 'الحالة الجديدة' : 'New Status'}</Label>
                <Select value={newStatus} onValueChange={setNewStatus}>
                  <SelectTrigger className="bg-slate-800 border-slate-700 text-white">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-slate-800 border-slate-700">
                    {Object.entries(LEAD_STATUSES).map(([key, config]) => (
                      <SelectItem key={key} value={key}>
                        {language === 'ar' ? config.label : config.labelEn}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label className="text-gray-300">{language === 'ar' ? 'ملاحظات' : 'Notes'}</Label>
                <Input
                  value={statusNote}
                  onChange={(e) => setStatusNote(e.target.value)}
                  placeholder={language === 'ar' ? 'ملاحظات اختيارية...' : 'Optional notes...'}
                  className="bg-slate-800 border-slate-700 text-white"
                />
              </div>

              <div className="flex gap-2 pt-4">
                <Button 
                  variant="outline" 
                  className="flex-1 border-slate-700"
                  onClick={() => {
                    setShowStatusDialog(false);
                    setSelectedLead(null);
                    setStatusNote('');
                  }}
                >
                  {language === 'ar' ? 'إلغاء' : 'Cancel'}
                </Button>
                <Button 
                  className="flex-1 bg-blue-600 hover:bg-blue-500"
                  onClick={() => {
                    updateStatusMutation.mutate({
                      id: selectedLead.id,
                      status: newStatus,
                      notes: statusNote || undefined
                    });
                  }}
                  disabled={updateStatusMutation.isPending}
                >
                  {updateStatusMutation.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    language === 'ar' ? 'حفظ' : 'Save'
                  )}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      {showDeleteDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
          <Card className="w-full max-w-md mx-4 bg-slate-900 border-slate-700">
            <CardHeader>
              <CardTitle className="text-white flex items-center gap-2">
                <Trash2 className="h-5 w-5 text-red-400" />
                {language === 'ar' ? 'تأكيد الحذف' : 'Confirm Delete'}
              </CardTitle>
              <CardDescription>
                {language === 'ar' 
                  ? `هل أنت متأكد من حذف ${selectedLeadIds.size} عميل؟ لا يمكن التراجع عن هذا الإجراء.`
                  : `Are you sure you want to delete ${selectedLeadIds.size} lead(s)? This action cannot be undone.`}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex gap-2">
                <Button 
                  variant="outline" 
                  className="flex-1 border-slate-700"
                  onClick={() => {
                    setShowDeleteDialog(false);
                    setSelectedLeadIds(new Set());
                  }}
                >
                  {language === 'ar' ? 'إلغاء' : 'Cancel'}
                </Button>
                <Button 
                  variant="destructive"
                  className="flex-1"
                  onClick={() => deleteMutation.mutate(Array.from(selectedLeadIds))}
                  disabled={deleteMutation.isPending}
                >
                  {deleteMutation.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    language === 'ar' ? 'حذف' : 'Delete'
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

