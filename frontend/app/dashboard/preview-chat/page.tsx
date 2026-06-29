'use client';

import { useState, useRef, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Header } from '@/components/dashboard/header';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useAuthStore } from '@/stores/auth.store';
import { aiApi, orderApi } from '@/lib/api';
import { cn } from '@/lib/utils';
import { Send, Loader2, Trash2, Bot, User, Image as ImageIcon, Link as LinkIcon, ShoppingCart, MessageSquare, HelpCircle, X, Package, CheckCircle2, Share2 } from 'lucide-react';
import { SetupBlocker } from '@/components/dashboard/setup-blocker';
import { useQuery } from '@tanstack/react-query';

// Primary brand color
const PRIMARY_COLOR = '#2663EB';

interface Message {
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
  imageUrl?: string;
  links?: string[];
}

function PreviewChatContent() {
  const router = useRouter();
  const { user } = useAuthStore();
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [selectedImage, setSelectedImage] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [showOnboardingTips, setShowOnboardingTips] = useState(true);
  const [showOrderConfirmPopup, setShowOrderConfirmPopup] = useState(false);
  const [previousOrderCount, setPreviousOrderCount] = useState(0);
  const [lastOrderDetails, setLastOrderDetails] = useState<{orderNumber?: string; total?: string} | null>(null);
  const [conversationId, setConversationId] = useState<string | null>(null);

  // Check for new orders
  const { data: ordersData } = useQuery({
    queryKey: ['orders', 'stats'],
    queryFn: async () => {
      try {
        const response = await orderApi.getStats();
        return response.data.data;
      } catch {
        return null;
      }
    },
    refetchInterval: 5000, // Check every 5 seconds
  });

  // Show notification when a new order comes in
  useEffect(() => {
    if (ordersData?.totalOrders && ordersData.totalOrders > previousOrderCount && previousOrderCount > 0) {
      setShowOrderConfirmPopup(true);
    }
    if (ordersData?.totalOrders) {
      setPreviousOrderCount(ordersData.totalOrders);
    }
  }, [ordersData?.totalOrders, previousOrderCount]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  // Hide tips after first message
  useEffect(() => {
    if (messages.length > 0) {
      setShowOnboardingTips(false);
    }
  }, [messages.length]);

  // Extract links from text
  const extractLinks = (text: string): string[] => {
    const urlRegex = /(https?:\/\/[^\s]+)/g;
    return text.match(urlRegex) || [];
  };

  // Convert text with links to JSX
  const renderMessageContent = (content: string) => {
    const links = extractLinks(content);
    if (links.length === 0) {
      return <p className="text-xs sm:text-sm whitespace-pre-wrap break-words">{content}</p>;
    }

    let parts: (string | JSX.Element)[] = [];
    let lastIndex = 0;

    links.forEach((link, index) => {
      const linkIndex = content.indexOf(link, lastIndex);
      if (linkIndex > lastIndex) {
        parts.push(content.substring(lastIndex, linkIndex));
      }
      parts.push(
        <a
          key={index}
          href={link}
          target="_blank"
          rel="noopener noreferrer"
          className="text-blue-400 hover:text-blue-300 underline inline-flex items-center gap-1 break-all"
        >
          <LinkIcon className="h-3 w-3 shrink-0" />
          <span className="break-all">{link}</span>
        </a>
      );
      lastIndex = linkIndex + link.length;
    });

    if (lastIndex < content.length) {
      parts.push(content.substring(lastIndex));
    }

    return <p className="text-xs sm:text-sm whitespace-pre-wrap break-words">{parts}</p>;
  };

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && file.type.startsWith('image/')) {
      setSelectedImage(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setImagePreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSend = async () => {
    if ((!input.trim() && !selectedImage) || isLoading) return;

    let userContent = input.trim();
    let userImageUrl: string | undefined;

    // Handle image upload - convert to base64 and include in message
    if (selectedImage && imagePreview) {
      userImageUrl = imagePreview;
      // Include image in message for AI analysis
      if (!userContent) {
        userContent = 'ما هذه الصورة؟';
      }
    }

    const userMessage: Message = {
      role: 'user',
      content: userContent || '[صورة]',
      timestamp: new Date(),
      imageUrl: userImageUrl,
    };

    setMessages((prev) => [...prev, userMessage]);
    setInput('');
    setSelectedImage(null);
    setImagePreview(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    setIsLoading(true);

    try {
      // Use respond endpoint which creates real orders
      const response = await aiApi.respond({
        message: userContent || 'ما هذه الصورة؟',
        conversationId: conversationId || undefined,
      });

      const responseData = response.data.data;
      const responseMessage = responseData.message;
      const links = extractLinks(responseMessage);
      
      // Save conversation ID for continuity
      if (responseData.conversationId && !conversationId) {
        setConversationId(responseData.conversationId);
      }

      const assistantMessage: Message = {
        role: 'assistant',
        content: responseMessage,
        timestamp: new Date(),
        imageUrl: responseData.imageUrl || undefined,
        links: links.length > 0 ? links : undefined,
      };

      setMessages((prev) => [...prev, assistantMessage]);

      // Check if order was created in response (backend sends orderCreated flag)
      if (responseData.orderCreated) {
        setLastOrderDetails({ 
          orderNumber: responseData.orderNumber, 
          total: responseData.orderTotal ? `${responseData.orderTotal} جنيه` : undefined 
        });
        setShowOrderConfirmPopup(true);
      } else {
        // Fallback: Check if order was confirmed in response text
        const orderConfirmPhrases = ['الأوردر اتسجل', 'تم تسجيل الطلب', 'الطلب اتأكد', 'تم تأكيد الطلب', 'Order confirmed', 'order has been placed', 'تم استلام الطلب'];
        const isOrderConfirmed = orderConfirmPhrases.some(phrase => responseMessage.includes(phrase));
        
        if (isOrderConfirmed) {
          // Extract order number if available (format: #123 or رقم 123)
          const orderNumMatch = responseMessage.match(/#(\d+)|رقم\s*(\d+)|order\s*#?(\d+)/i);
          const orderNumber = orderNumMatch ? (orderNumMatch[1] || orderNumMatch[2] || orderNumMatch[3]) : undefined;
          
          // Extract total if available
          const totalMatch = responseMessage.match(/(\d+)\s*جنيه|EGP\s*(\d+)|(\d+)\s*EGP/i);
          const total = totalMatch ? (totalMatch[1] || totalMatch[2] || totalMatch[3]) : undefined;
          
          setLastOrderDetails({ orderNumber, total: total ? `${total} جنيه` : undefined });
          setShowOrderConfirmPopup(true);
        }
      }
    } catch (error: any) {
      const errorMessage: Message = {
        role: 'assistant',
        content: `خطأ: ${error.response?.data?.error?.message || 'فشل الحصول على الرد'}`,
        timestamp: new Date(),
      };
      setMessages((prev) => [...prev, errorMessage]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const clearChat = () => {
    setMessages([]);
    setConversationId(null);
    setShowOnboardingTips(true);
  };

  return (
    <div className="min-h-screen flex flex-col" dir="rtl">
      <Header
        title="معاينة الدردشة"
        description="اختبر الشات بوت الذكي مع ردود مباشرة"
      />

      <div className="flex-1 p-2 sm:p-4 md:p-6">
        <div className="max-w-4xl mx-auto h-full">
          {/* Order Confirmation Popup */}
          {showOrderConfirmPopup && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-2 sm:p-4" dir="rtl">
              <Card className="w-full max-w-md bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 border-slate-700 animate-in zoom-in-95 duration-300 max-h-[90vh] overflow-y-auto">
                <CardContent className="p-0 relative">
                  {/* Close button */}
                  <button
                    onClick={() => setShowOrderConfirmPopup(false)}
                    className="absolute top-3 left-3 sm:top-4 sm:left-4 text-gray-400 hover:text-white transition-colors z-10"
                  >
                    <X className="h-5 w-5" />
                  </button>

                  {/* Success header */}
                  <div 
                    className="px-4 py-6 sm:px-6 sm:py-8 text-center rounded-t-xl"
                    style={{ background: `linear-gradient(135deg, #10B98140, #10B98120)` }}
                  >
                    <div className="w-16 h-16 sm:w-20 sm:h-20 mx-auto mb-3 sm:mb-4 rounded-xl sm:rounded-2xl flex items-center justify-center bg-emerald-500/30">
                      <CheckCircle2 className="h-8 w-8 sm:h-10 sm:w-10 text-emerald-400" />
                    </div>
                    <h2 className="text-xl sm:text-2xl font-bold text-white mb-2">
                      🎉 مبروك! تم إنشاء الطلب
                    </h2>
                    <p className="text-gray-400 text-sm sm:text-base">
                      الأوردر اتعمل بنجاح وتقدر تشوفه في صفحة الطلبات
                    </p>
                  </div>

                  {/* Order Details */}
                  {(lastOrderDetails?.orderNumber || lastOrderDetails?.total) && (
                    <div className="px-4 py-3 sm:px-6 sm:py-4 border-b border-slate-700">
                      <div className="bg-slate-800/50 rounded-xl p-3 sm:p-4 space-y-2">
                        {lastOrderDetails?.orderNumber && (
                          <div className="flex justify-between items-center">
                            <span className="text-gray-400 text-sm sm:text-base">رقم الطلب:</span>
                            <span className="text-white font-bold text-sm sm:text-base">#{lastOrderDetails.orderNumber}</span>
                          </div>
                        )}
                        {lastOrderDetails?.total && (
                          <div className="flex justify-between items-center">
                            <span className="text-gray-400 text-sm sm:text-base">الإجمالي:</span>
                            <span className="text-emerald-400 font-bold text-sm sm:text-base">{lastOrderDetails.total}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Actions */}
                  <div className="px-4 py-4 sm:px-6 sm:py-6 space-y-2 sm:space-y-3">
                    <Button
                      onClick={() => {
                        setShowOrderConfirmPopup(false);
                        router.push('/dashboard/orders');
                      }}
                      className="w-full py-4 sm:py-5 text-sm sm:text-base font-bold rounded-xl"
                      style={{ background: `linear-gradient(135deg, ${PRIMARY_COLOR}, ${PRIMARY_COLOR}cc)` }}
                    >
                      <Package className="h-4 w-4 sm:h-5 sm:w-5 ml-2" />
                      عرض الطلبات
                    </Button>
                    <Button
                      onClick={() => {
                        setShowOrderConfirmPopup(false);
                        router.push('/dashboard/channels');
                      }}
                      variant="outline"
                      className="w-full py-4 sm:py-5 text-sm sm:text-base font-medium rounded-xl border-slate-600 text-white hover:bg-slate-800"
                    >
                      <Share2 className="h-4 w-4 sm:h-5 sm:w-5 ml-2" />
                      ربط البوت بالسوشيال ميديا
                    </Button>
                  </div>

                  {/* Footer note */}
                  <div className="px-4 pb-4 sm:px-6 sm:pb-6 text-center">
                    <p className="text-[10px] sm:text-xs text-gray-500">
                      اربط الواتساب والفيسبوك عشان تستقبل طلبات حقيقية من العملاء
                    </p>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}

          <Card className="bg-slate-900/50 border-slate-800 h-[calc(100vh-160px)] sm:h-[calc(100vh-180px)] md:h-[calc(100vh-220px)] flex flex-col">
            <CardHeader className="flex flex-col sm:flex-row items-start sm:items-center justify-between border-b border-slate-800 p-3 sm:p-4 md:p-6 gap-2 sm:gap-0 shrink-0">
              <div>
                <CardTitle className="text-white text-base sm:text-lg">معاينة الدردشة</CardTitle>
                <CardDescription className="text-xs sm:text-sm">
                  الاختبار كـ: {user?.company?.name || 'شركتك'}
                </CardDescription>
              </div>
              <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                {ordersData?.totalOrders > 0 && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => router.push('/dashboard/orders')}
                    className="border-slate-700 text-gray-300 hover:bg-slate-800 text-xs sm:text-sm"
                  >
                    <ShoppingCart className="h-3 w-3 sm:h-4 sm:w-4 ml-1 sm:ml-2" />
                    <span className="hidden xs:inline">الطلبات</span> ({ordersData.totalOrders})
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={clearChat}
                  className="text-gray-400 hover:text-white text-xs sm:text-sm"
                >
                  <Trash2 className="h-3 w-3 sm:h-4 sm:w-4 ml-1 sm:ml-2" />
                  مسح
                </Button>
              </div>
            </CardHeader>
            <CardContent className="p-0 flex flex-col flex-1 min-h-0">
              {/* Messages Area */}
              <ScrollArea className="flex-1 p-2 sm:p-4" ref={scrollRef}>
                {messages.length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-full text-center py-6 sm:py-12 px-2">
                    {showOnboardingTips ? (
                      <>
                        {/* Onboarding Tips */}
                        <div 
                          className="w-14 h-14 sm:w-20 sm:h-20 rounded-xl sm:rounded-2xl flex items-center justify-center mb-4 sm:mb-6"
                          style={{ background: `${PRIMARY_COLOR}30` }}
                        >
                          <Bot className="h-7 w-7 sm:h-10 sm:w-10" style={{ color: PRIMARY_COLOR }} />
                        </div>
                        <h3 className="text-base sm:text-xl font-bold text-white mb-2">
                          جرّب موظف المبيعات الذكي بتاعك! 🎉
                        </h3>
                        <p className="text-gray-400 mb-4 max-w-md text-xs sm:text-sm px-2">
                          ده هو البوت اللي هيرد على عملائك. جرّب تكلمه وشوف إزاي بيرد
                        </p>

                        {/* Social Media Connection Info */}
                        <div className="bg-gradient-to-r from-blue-500/10 to-green-500/10 border border-blue-500/30 rounded-xl p-3 sm:p-4 mb-4 sm:mb-6 max-w-lg mx-2">
                          <div className="flex items-center gap-2 sm:gap-3 mb-2">
                            <Share2 className="h-4 w-4 sm:h-5 sm:w-5 text-blue-400 shrink-0" />
                            <span className="text-white font-medium text-sm sm:text-base">اربط البوت بالسوشيال ميديا</span>
                          </div>
                          <p className="text-gray-400 text-xs sm:text-sm">
                            السيستم تقدر تربطه بـ <span className="text-green-400 font-medium">الواتساب</span> و<span className="text-blue-400 font-medium">الفيسبوك</span> عشان يبيعلك منتجاتك بكل سهولة ويستقبل الطلبات تلقائياً! 🚀
                          </p>
                        </div>
                        
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-3 max-w-2xl w-full px-2">
                          <div className="bg-slate-800/50 rounded-xl p-3 sm:p-4 text-right">
                            <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg bg-emerald-500/20 flex items-center justify-center mb-2 sm:mb-3">
                              <MessageSquare className="h-4 w-4 sm:h-5 sm:w-5 text-emerald-400" />
                            </div>
                            <h4 className="text-white font-medium mb-1 text-xs sm:text-sm">اسأل عن المنتجات</h4>
                            <p className="text-gray-500 text-[10px] sm:text-xs">جرّب تسأل "عايز أشوف المنتجات"</p>
                          </div>
                          <div className="bg-slate-800/50 rounded-xl p-3 sm:p-4 text-right">
                            <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg bg-blue-500/20 flex items-center justify-center mb-2 sm:mb-3">
                              <ShoppingCart className="h-4 w-4 sm:h-5 sm:w-5 text-blue-400" />
                            </div>
                            <h4 className="text-white font-medium mb-1 text-xs sm:text-sm">اعمل طلب</h4>
                            <p className="text-gray-500 text-[10px] sm:text-xs">جرّب تقول "عايز أطلب"</p>
                          </div>
                          <div className="bg-slate-800/50 rounded-xl p-3 sm:p-4 text-right">
                            <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg bg-purple-500/20 flex items-center justify-center mb-2 sm:mb-3">
                              <HelpCircle className="h-4 w-4 sm:h-5 sm:w-5 text-purple-400" />
                            </div>
                            <h4 className="text-white font-medium mb-1 text-xs sm:text-sm">اسأل أي سؤال</h4>
                            <p className="text-gray-500 text-[10px] sm:text-xs">البوت هيرد على أي استفسار</p>
                          </div>
                        </div>
                      </>
                    ) : (
                      <>
                        <Bot className="h-10 w-10 sm:h-12 sm:w-12 mb-3 sm:mb-4" style={{ color: PRIMARY_COLOR }} />
                        <p className="text-gray-400 text-sm sm:text-base">لا توجد رسائل بعد</p>
                        <p className="text-xs sm:text-sm text-gray-500 mt-1 sm:mt-2">
                          ابدأ محادثة لاختبار الشات بوت الخاص بك
                        </p>
                      </>
                    )}
                  </div>
                ) : (
                  <div className="space-y-3 sm:space-y-4">
                    {messages.map((message, index) => (
                      <div
                        key={index}
                        className={cn(
                          'flex gap-2 sm:gap-3',
                          message.role === 'user' ? 'justify-start' : 'justify-end'
                        )}
                      >
                        {message.role === 'user' && (
                          <div className="flex-shrink-0 w-6 h-6 sm:w-8 sm:h-8 rounded-full bg-blue-600 flex items-center justify-center">
                            <User className="h-3 w-3 sm:h-4 sm:w-4 text-white" />
                          </div>
                        )}
                        <div
                          className={cn(
                            'max-w-[85%] sm:max-w-[70%] rounded-xl sm:rounded-2xl px-3 py-2 sm:px-4 sm:py-2.5 space-y-2',
                            message.role === 'user'
                              ? 'bg-blue-600 text-white rounded-br-md'
                              : 'bg-slate-800 text-gray-200 rounded-bl-md'
                          )}
                        >
                          {message.imageUrl && (
                            <div className="rounded-lg overflow-hidden mb-2">
                              <img
                                src={message.imageUrl}
                                alt="Sent image"
                                className="max-w-full h-auto max-h-48 sm:max-h-64 object-contain"
                              />
                            </div>
                          )}
                          {renderMessageContent(message.content)}
                        </div>
                        {message.role === 'assistant' && (
                          <div className="flex-shrink-0 w-6 h-6 sm:w-8 sm:h-8 rounded-full bg-blue-500/20 flex items-center justify-center">
                            <Bot className="h-3 w-3 sm:h-4 sm:w-4 text-blue-400" />
                          </div>
                        )}
                      </div>
                    ))}
                    {isLoading && (
                      <div className="flex gap-2 sm:gap-3 justify-end">
                        <div className="bg-slate-800 rounded-xl sm:rounded-2xl rounded-bl-md px-3 py-2 sm:px-4 sm:py-2.5">
                          <div className="flex gap-1 loading-dots">
                            <span className="w-1.5 h-1.5 sm:w-2 sm:h-2 bg-gray-400 rounded-full"></span>
                            <span className="w-1.5 h-1.5 sm:w-2 sm:h-2 bg-gray-400 rounded-full"></span>
                            <span className="w-1.5 h-1.5 sm:w-2 sm:h-2 bg-gray-400 rounded-full"></span>
                          </div>
                        </div>
                        <div className="flex-shrink-0 w-6 h-6 sm:w-8 sm:h-8 rounded-full bg-blue-500/20 flex items-center justify-center">
                          <Bot className="h-3 w-3 sm:h-4 sm:w-4 text-blue-400" />
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </ScrollArea>

              {/* Input Area */}
              <div className="border-t border-slate-800 p-2 sm:p-4 shrink-0">
                {imagePreview && (
                  <div className="mb-2 sm:mb-3 relative inline-block">
                    <img
                      src={imagePreview}
                      alt="Preview"
                      className="max-w-24 max-h-24 sm:max-w-32 sm:max-h-32 rounded-lg object-cover"
                    />
                    <button
                      onClick={() => {
                        setSelectedImage(null);
                        setImagePreview(null);
                        if (fileInputRef.current) fileInputRef.current.value = '';
                      }}
                      className="absolute -top-1 -right-1 sm:-top-2 sm:-right-2 bg-red-500 text-white rounded-full w-5 h-5 sm:w-6 sm:h-6 flex items-center justify-center text-xs hover:bg-red-600"
                    >
                      ×
                    </button>
                  </div>
                )}
                <div className="flex gap-1.5 sm:gap-2">
                  <input
                    type="file"
                    ref={fileInputRef}
                    accept="image/*"
                    onChange={handleImageSelect}
                    className="hidden"
                    disabled={isLoading}
                  />
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isLoading}
                    className="text-gray-400 hover:text-white h-9 w-9 sm:h-10 sm:w-10 shrink-0"
                  >
                    <ImageIcon className="h-4 w-4" />
                  </Button>
                  <Input
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyPress={handleKeyPress}
                    placeholder="اكتب رسالتك..."
                    className="flex-1 bg-slate-800 border-slate-700 text-white placeholder:text-gray-500 h-9 sm:h-10 text-sm sm:text-base"
                    disabled={isLoading}
                  />
                  <Button
                    onClick={handleSend}
                    disabled={(!input.trim() && !selectedImage) || isLoading}
                    className="bg-blue-600 hover:bg-blue-500 h-9 w-9 sm:h-10 sm:w-10 p-0 shrink-0"
                  >
                    {isLoading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Send className="h-4 w-4" />
                    )}
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

export default function PreviewChatPage() {
  return (
    <SetupBlocker requireKnowledgeBase={true}>
      <PreviewChatContent />
    </SetupBlocker>
  );
}
