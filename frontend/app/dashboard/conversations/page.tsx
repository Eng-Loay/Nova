'use client';

import { useState, useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { Header } from '@/components/dashboard/header';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { conversationApi } from '@/lib/api';
import { formatRelativeTime, cn } from '@/lib/utils';
import {
  Search,
  Loader2,
  MessageSquare,
  Users,
  CheckCircle2,
  Filter,
} from 'lucide-react';

interface Conversation {
  id: string;
  userIdentifier: string;
  userName: string | null;
  channelType: string;
  status: string;
  lastMessageAt: string;
  messages: { content: string; role: string }[];
  _count: { messages: number };
}

interface Message {
  id: string;
  role: string;
  content: string;
  createdAt: string;
}

export default function ConversationsPage() {
  const searchParams = useSearchParams();
  const conversationIdFromUrl = searchParams.get('id');
  
  const [search, setSearch] = useState('');
  const [selectedConversation, setSelectedConversation] = useState<string | null>(conversationIdFromUrl);

  // Set selected conversation from URL when available
  useEffect(() => {
    if (conversationIdFromUrl) {
      setSelectedConversation(conversationIdFromUrl);
    }
  }, [conversationIdFromUrl]);

  const { data: conversations, isLoading } = useQuery({
    queryKey: ['conversations', search],
    queryFn: async () => {
      const response = await conversationApi.list({ search, limit: 50 });
      return response.data.data;
    },
  });

  const { data: conversationDetails, isLoading: detailsLoading } = useQuery({
    queryKey: ['conversation', selectedConversation],
    queryFn: async () => {
      if (!selectedConversation) return null;
      const response = await conversationApi.get(selectedConversation);
      return response.data.data;
    },
    enabled: !!selectedConversation,
  });

  const getChannelColor = (channel: string) => {
    const colors: Record<string, string> = {
      WEB: 'bg-blue-500',
      WHATSAPP: 'bg-green-500',
      FACEBOOK: 'bg-indigo-500',
      TELEGRAM: 'bg-sky-500',
      API: 'bg-gray-500',
    };
    return colors[channel] || 'bg-gray-500';
  };

  return (
    <div className="min-h-screen" dir="rtl">
      <Header
        title="المحادثات"
        description="عرض وإدارة محادثات العملاء"
      />

      <div className="p-3 sm:p-4 md:p-6">
        <div className="grid lg:grid-cols-3 gap-3 sm:gap-4 md:gap-6 h-[calc(100vh-160px)] sm:h-[calc(100vh-180px)] md:h-[calc(100vh-200px)]">
          {/* Conversations List */}
          <Card className={cn(
            "lg:col-span-1 bg-slate-900/50 border-slate-800",
            selectedConversation ? "hidden lg:block" : "col-span-full lg:col-span-1"
          )}>
            <div className="p-3 sm:p-4 border-b border-slate-800">
              <div className="relative">
                <Search className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-500" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="بحث في المحادثات..."
                  className="pr-10 bg-slate-800 border-slate-700 text-white placeholder:text-gray-500 text-sm"
                />
              </div>
            </div>
            <CardContent className="p-0">
              {isLoading ? (
                <div className="flex items-center justify-center py-12">
                  <Loader2 className="h-8 w-8 text-blue-400 animate-spin" />
                </div>
              ) : conversations?.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-8 sm:py-12 text-center px-4">
                  <MessageSquare className="h-10 w-10 sm:h-12 sm:w-12 text-gray-600 mb-3 sm:mb-4" />
                  <p className="text-gray-400 text-sm sm:text-base">لا توجد محادثات</p>
                </div>
              ) : (
                <ScrollArea className="h-[calc(100vh-280px)] sm:h-[calc(100vh-320px)] lg:h-[calc(100vh-340px)]">
                  <div className="divide-y divide-slate-800">
                    {conversations?.map((conv: Conversation) => (
                      <button
                        key={conv.id}
                        onClick={() => setSelectedConversation(conv.id)}
                        className={cn(
                          'w-full p-3 sm:p-4 text-right hover:bg-slate-800/50 active:bg-slate-800 transition-colors',
                          selectedConversation === conv.id && 'bg-slate-800'
                        )}
                      >
                        <div className="flex items-start gap-2.5 sm:gap-3">
                          <div className="flex-shrink-0 w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-blue-500/20 flex items-center justify-center">
                            <Users className="h-4 w-4 sm:h-5 sm:w-5 text-blue-400" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <p className="text-xs sm:text-sm font-medium text-white truncate max-w-[150px] sm:max-w-none">
                                {conv.userName || conv.userIdentifier}
                              </p>
                              <Badge
                                variant="outline"
                                className={`${getChannelColor(conv.channelType)} text-white border-0 text-[10px] sm:text-xs`}
                              >
                                {conv.channelType}
                              </Badge>
                            </div>
                            <p className="text-[11px] sm:text-xs text-gray-400 truncate mt-1">
                              {conv.messages?.[0]?.content || 'لا توجد رسائل'}
                            </p>
                            <div className="flex items-center gap-1.5 sm:gap-2 mt-1.5 sm:mt-2">
                              <span className="text-[10px] sm:text-xs text-gray-500">
                                {formatRelativeTime(conv.lastMessageAt)}
                              </span>
                              <span className="text-[10px] sm:text-xs text-gray-600">•</span>
                              <span className="text-[10px] sm:text-xs text-gray-500">
                                {conv._count?.messages || 0} رسالة
                              </span>
                            </div>
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                </ScrollArea>
              )}
            </CardContent>
          </Card>

          {/* Conversation Details */}
          <Card className={cn(
            "lg:col-span-2 bg-slate-900/50 border-slate-800",
            selectedConversation ? "col-span-full lg:col-span-2" : "hidden lg:flex"
          )}>
            {!selectedConversation ? (
              <div className="flex flex-col items-center justify-center h-full text-center">
                <MessageSquare className="h-10 w-10 sm:h-12 sm:w-12 text-gray-600 mb-3 sm:mb-4" />
                <p className="text-gray-400 text-sm sm:text-base">اختر محادثة</p>
                <p className="text-xs sm:text-sm text-gray-500 mt-2">
                  اختر محادثة من القائمة لعرض الرسائل
                </p>
              </div>
            ) : detailsLoading ? (
              <div className="flex items-center justify-center h-full">
                <Loader2 className="h-8 w-8 text-blue-400 animate-spin" />
              </div>
            ) : (
              <>
                {/* Header */}
                <div className="p-3 sm:p-4 border-b border-slate-800 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
                    {/* Back button for mobile */}
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setSelectedConversation(null)}
                      className="lg:hidden h-8 w-8 flex-shrink-0 text-gray-400 hover:text-white"
                    >
                      <CheckCircle2 className="h-4 w-4 rotate-180" />
                    </Button>
                    <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-blue-500/20 flex items-center justify-center flex-shrink-0">
                      <Users className="h-4 w-4 sm:h-5 sm:w-5 text-blue-400" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-white text-sm sm:text-base truncate">
                        {conversationDetails?.userName || conversationDetails?.userIdentifier}
                      </p>
                      <div className="flex items-center gap-2">
                        <Badge
                          variant="outline"
                          className={`${getChannelColor(conversationDetails?.channelType)} text-white border-0 text-[10px] sm:text-xs`}
                        >
                          {conversationDetails?.channelType}
                        </Badge>
                        <span className="text-[10px] sm:text-xs text-gray-400">
                          {conversationDetails?.status === 'ACTIVE' ? 'نشطة' : conversationDetails?.status}
                        </span>
                      </div>
                    </div>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    className="border-slate-700 text-gray-400 hover:text-white text-xs sm:text-sm h-8 px-2 sm:px-3 flex-shrink-0 hidden sm:flex"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 sm:h-4 sm:w-4 ml-1 sm:ml-2" />
                    <span className="hidden sm:inline">تحديد كمحلولة</span>
                  </Button>
                </div>

                {/* Messages */}
                <ScrollArea className="h-[calc(100vh-280px)] sm:h-[calc(100vh-320px)] lg:h-[calc(100vh-340px)] p-3 sm:p-4">
                  <div className="space-y-3 sm:space-y-4">
                    {conversationDetails?.messages?.map((message: Message) => (
                      <div
                        key={message.id}
                        className={cn(
                          'flex gap-2 sm:gap-3',
                          message.role === 'USER' ? 'justify-start' : 'justify-end'
                        )}
                      >
                        {message.role === 'USER' && (
                          <div className="flex-shrink-0 w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-gray-700 flex items-center justify-center">
                            <Users className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-gray-300" />
                          </div>
                        )}
                        <div
                          className={cn(
                            'max-w-[85%] sm:max-w-[75%] lg:max-w-[70%] rounded-2xl px-3 py-2 sm:px-4 sm:py-2.5',
                            message.role === 'USER'
                              ? 'bg-slate-800 text-gray-200 rounded-br-md'
                              : 'bg-blue-600 text-white rounded-bl-md'
                          )}
                        >
                          <p className="text-xs sm:text-sm whitespace-pre-wrap">{message.content}</p>
                          <p className="text-[10px] sm:text-xs opacity-60 mt-1">
                            {formatRelativeTime(message.createdAt)}
                          </p>
                        </div>
                        {message.role === 'ASSISTANT' && (
                          <div className="flex-shrink-0 w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-blue-600 flex items-center justify-center">
                            <MessageSquare className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-white" />
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </ScrollArea>
              </>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
