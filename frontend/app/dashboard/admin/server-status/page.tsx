'use client';

import { useQuery } from '@tanstack/react-query';
import { Header } from '@/components/dashboard/header';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { useLanguageStore } from '@/stores/language.store';
import api from '@/lib/api';
import {
  Loader2,
  Server,
  Cpu,
  HardDrive,
  MessageSquare,
  AlertTriangle,
  CheckCircle,
  XCircle,
  Clock,
  RefreshCw,
} from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function ServerStatusPage() {
  const { language } = useLanguageStore();
  
  const { data, isLoading, refetch, isRefetching } = useQuery({
    queryKey: ['server-status'],
    queryFn: async () => {
      const response = await api.get('/admin/server-status');
      return response.data.data;
    },
    refetchInterval: 30000 // Refresh every 30 seconds
  });
  
  const getStatusColor = (status: string) => {
    switch (status) {
      case 'CONNECTED': return 'bg-green-500';
      case 'CONNECTING': return 'bg-yellow-500';
      case 'DISCONNECTED': return 'bg-gray-500';
      case 'ERROR': return 'bg-red-500';
      default: return 'bg-gray-500';
    }
  };
  
  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'CONNECTED': return CheckCircle;
      case 'CONNECTING': return Clock;
      case 'DISCONNECTED': return XCircle;
      case 'ERROR': return AlertTriangle;
      default: return XCircle;
    }
  };
  
  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 text-blue-400 animate-spin" />
      </div>
    );
  }
  
  return (
    <div className="min-h-screen" dir={language === 'ar' ? 'rtl' : 'ltr'}>
      <Header
        title={language === 'ar' ? 'حالة الخادم' : 'Server Status'}
        description={language === 'ar' ? 'مراقبة حالة النظام وجلسات الواتساب' : 'Monitor system status and WhatsApp sessions'}
      />
      
      <div className="p-6 space-y-6">
        {/* Refresh Button */}
        <div className="flex justify-end">
          <Button
            onClick={() => refetch()}
            disabled={isRefetching}
            variant="outline"
            className="border-slate-700"
          >
            <RefreshCw className={`h-4 w-4 mr-2 ${isRefetching ? 'animate-spin' : ''}`} />
            {language === 'ar' ? 'تحديث' : 'Refresh'}
          </Button>
        </div>
        
        {/* System Stats */}
        <div className="grid md:grid-cols-3 gap-6">
          {/* CPU */}
          <Card className="bg-slate-900/50 border-slate-800">
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-400">{language === 'ar' ? 'المعالج' : 'CPU'}</p>
                  <p className="text-2xl font-bold text-white">{data?.system?.cpu?.loadAverage || '0'}%</p>
                  <p className="text-xs text-gray-500">{data?.system?.cpu?.cores} cores</p>
                </div>
                <div className="p-3 bg-blue-500/20 rounded-lg">
                  <Cpu className="h-6 w-6 text-blue-400" />
                </div>
              </div>
            </CardContent>
          </Card>
          
          {/* Memory */}
          <Card className="bg-slate-900/50 border-slate-800">
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-400">{language === 'ar' ? 'الذاكرة' : 'Memory'}</p>
                  <p className="text-2xl font-bold text-white">{data?.system?.memory?.usagePercent || '0%'}</p>
                  <p className="text-xs text-gray-500">
                    {data?.system?.memory?.used} / {data?.system?.memory?.total}
                  </p>
                </div>
                <div className="p-3 bg-green-500/20 rounded-lg">
                  <HardDrive className="h-6 w-6 text-green-400" />
                </div>
              </div>
            </CardContent>
          </Card>
          
          {/* Uptime */}
          <Card className="bg-slate-900/50 border-slate-800">
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-400">{language === 'ar' ? 'وقت التشغيل' : 'Uptime'}</p>
                  <p className="text-2xl font-bold text-white">{data?.system?.uptime || '0'}</p>
                  <p className="text-xs text-gray-500">Node {data?.system?.nodeVersion}</p>
                </div>
                <div className="p-3 bg-purple-500/20 rounded-lg">
                  <Server className="h-6 w-6 text-purple-400" />
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
        
        {/* WhatsApp Sessions */}
        <Card className="bg-slate-900/50 border-slate-800">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-white flex items-center gap-2">
                  <MessageSquare className="h-5 w-5 text-green-400" />
                  {language === 'ar' ? 'جلسات الواتساب' : 'WhatsApp Sessions'}
                </CardTitle>
                <CardDescription>
                  {language === 'ar' 
                    ? `${data?.whatsapp?.activeSessions || 0} نشطة من ${data?.whatsapp?.totalSessions || 0}`
                    : `${data?.whatsapp?.activeSessions || 0} active of ${data?.whatsapp?.totalSessions || 0} total`
                  }
                </CardDescription>
              </div>
              <div className="flex gap-2">
                <Badge className="bg-green-500/20 text-green-400 border-green-500/30">
                  {data?.whatsapp?.activeSessions || 0} {language === 'ar' ? 'متصل' : 'Connected'}
                </Badge>
                <Badge className="bg-gray-500/20 text-gray-400 border-gray-500/30">
                  {data?.whatsapp?.inactiveSessions || 0} {language === 'ar' ? 'غير متصل' : 'Disconnected'}
                </Badge>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {data?.whatsapp?.sessions?.length === 0 ? (
              <p className="text-center text-gray-500 py-8">
                {language === 'ar' ? 'لا توجد جلسات' : 'No sessions found'}
              </p>
            ) : (
              <div className="space-y-3">
                {data?.whatsapp?.sessions?.map((session: any) => {
                  const StatusIcon = getStatusIcon(session.status);
                  return (
                    <div
                      key={session.id}
                      className="flex items-center justify-between p-4 bg-slate-800/50 rounded-lg border border-slate-700"
                    >
                      <div className="flex items-center gap-4">
                        <div className={`w-3 h-3 rounded-full ${getStatusColor(session.status)}`} />
                        <div>
                          <p className="text-white font-medium">{session.companyName || 'Unknown'}</p>
                          <p className="text-gray-500 text-sm">{session.phoneNumber || 'No phone'}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-4">
                        <Badge variant="outline" className={`${getStatusColor(session.status)} bg-opacity-20`}>
                          <StatusIcon className="h-3 w-3 mr-1" />
                          {session.status}
                        </Badge>
                        {session.lastActiveAt && (
                          <span className="text-gray-500 text-xs">
                            {new Date(session.lastActiveAt).toLocaleString()}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
        
        {/* Recent Errors */}
        <Card className="bg-slate-900/50 border-slate-800">
          <CardHeader>
            <CardTitle className="text-white flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-red-400" />
              {language === 'ar' ? 'الأخطاء الأخيرة' : 'Recent Errors'}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {!data?.recentErrors || data.recentErrors.length === 0 ? (
              <div className="flex items-center justify-center gap-2 text-green-400 py-8">
                <CheckCircle className="h-5 w-5" />
                {language === 'ar' ? 'لا توجد أخطاء حديثة' : 'No recent errors'}
              </div>
            ) : (
              <div className="space-y-2 max-h-64 overflow-auto">
                {data.recentErrors.map((error: any) => (
                  <div
                    key={error.id}
                    className="p-3 bg-red-500/10 border border-red-500/20 rounded-lg"
                  >
                    <div className="flex items-center justify-between">
                      <p className="text-red-400 text-sm font-medium">{error.action}</p>
                      <span className="text-gray-500 text-xs">
                        {new Date(error.createdAt).toLocaleString()}
                      </span>
                    </div>
                    {error.details && (
                      <p className="text-gray-400 text-xs mt-1 line-clamp-2">
                        {typeof error.details === 'string' ? error.details : JSON.stringify(error.details)}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

