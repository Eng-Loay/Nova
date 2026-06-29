'use client';

import { useState, useRef, useEffect } from 'react';
import {
  MessageCircle,
  X,
  Send,
  Loader2,
  Bot,
  User,
  HelpCircle,
  Minimize2,
  Sparkles,
} from 'lucide-react';
import { useLanguageStore } from '@/stores/language.store';
import { useAuthStore } from '@/stores/auth.store';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
}

export function SupportChatbot() {
  const { language } = useLanguageStore();
  const { user } = useAuthStore();
  const isRTL = language === 'ar';

  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [conversationHistory, setConversationHistory] = useState<{ role: string; content: string }[]>([]);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://workflow.anmka.com/chatbot-api';

  // System prompt for support chatbot
  const systemPrompt = `أنت مساعد دعم فني ذكي لمنصة "أنمكا" للأعمال. مهمتك هي مساعدة المستخدمين في فهم واستخدام المنصة.

## عن المنصة:
- منصة أنمكا هي منصة SaaS متكاملة تقدم:
  1. شات بوت ذكي بالذكاء الاصطناعي يدعم العربية والإنجليزية
  2. تكامل مع واتساب لإدارة المحادثات
  3. متجر إلكتروني متكامل مع دومين فرعي مخصص
  4. نظام إدارة الطلبات والمنتجات
  5. قاعدة معرفة لتدريب البوت

## الميزات الرئيسية:
- إنشاء متجر إلكتروني: يمكن للمستخدم إنشاء متجر من قائمة "إدارة المتجر" > "إنشاء موقع"
- إضافة المنتجات: من قائمة "إدارة المتجر" > "المنتجات"
- إعداد الشات بوت: من "إعدادات الذكاء الاصطناعي"
- ربط واتساب: من قائمة "القنوات"
- إدارة قاعدة المعرفة: لتدريب البوت على معلومات المنتجات والخدمات

## قواعد الرد:
1. كن ودوداً ومحترفاً
2. استخدم العربية إذا سأل المستخدم بالعربية، والإنجليزية إذا سأل بالإنجليزية
3. أعطِ إجابات مختصرة ومفيدة
4. إذا لم تعرف الإجابة، اقترح التواصل مع فريق الدعم على support@anmka.com
5. ساعد في حل المشاكل خطوة بخطوة`;

  // Welcome message
  useEffect(() => {
    if (isOpen && messages.length === 0) {
      const welcomeMessage = isRTL
        ? `مرحباً${user?.name ? ` ${user.name}` : ''}! 👋

أنا مساعدك الذكي في منصة أنمكا. كيف يمكنني مساعدتك اليوم؟

يمكنني مساعدتك في:
• إعداد المتجر الإلكتروني
• إدارة المنتجات والطلبات
• إعدادات الشات بوت
• ربط قنوات التواصل`
        : `Hello${user?.name ? ` ${user.name}` : ''}! 👋

I'm your smart assistant at Anmka. How can I help you today?

I can help you with:
• Setting up your online store
• Managing products and orders
• Chatbot settings
• Connecting communication channels`;

      setMessages([{
        id: 'welcome',
        role: 'assistant',
        content: welcomeMessage,
        timestamp: new Date()
      }]);
    }
  }, [isOpen, messages.length, user?.name, isRTL]);

  // Scroll to bottom on new messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Focus input when chat opens
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 300);
    }
  }, [isOpen]);

  const sendMessage = async () => {
    if (!input.trim() || isLoading) return;

    const userMessage: Message = {
      id: Date.now().toString(),
      role: 'user',
      content: input.trim(),
      timestamp: new Date()
    };

    setMessages(prev => [...prev, userMessage]);
    setInput('');
    setIsLoading(true);

    // Build user context
    const userContext = `
اسم المستخدم: ${user?.name || 'غير معروف'}
البريد الإلكتروني: ${user?.email || 'غير معروف'}
الشركة: ${(user?.company as any)?.name || 'غير معروف'}
الباقة: ${(user?.company as any)?.plan || 'غير معروف'}
`;

    // Update conversation history
    const newHistory = [...conversationHistory, { role: 'user', content: userMessage.content }];

    try {
      const token = localStorage.getItem('accessToken');
      const response = await fetch(`${API_URL}/api/v1/ai/support-chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          message: userMessage.content,
          systemPrompt,
          userContext,
          conversationHistory: newHistory.slice(-10) // Keep last 10 messages for context
        })
      });

      const data = await response.json();

      if (data.success && data.data?.response) {
        const assistantMessage: Message = {
          id: (Date.now() + 1).toString(),
          role: 'assistant',
          content: data.data.response,
          timestamp: new Date()
        };
        setMessages(prev => [...prev, assistantMessage]);
        setConversationHistory([...newHistory, { role: 'assistant', content: data.data.response }]);
      } else {
        throw new Error('Invalid response');
      }
    } catch (error) {
      console.error('Support chat error:', error);
      const errorMessage: Message = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: isRTL
          ? 'عذراً، حدث خطأ. يرجى المحاولة مرة أخرى أو التواصل معنا على support@anmka.com'
          : 'Sorry, an error occurred. Please try again or contact us at support@anmka.com',
        timestamp: new Date()
      };
      setMessages(prev => [...prev, errorMessage]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  // Quick replies
  const quickReplies = isRTL
    ? [
        { text: 'كيف أنشئ متجر؟' },
        { text: 'كيف أربط واتساب؟' },
        { text: 'مشكلة في الطلبات' },
      ]
    : [
        { text: 'How to create a store?' },
        { text: 'How to connect WhatsApp?' },
        { text: 'Orders issue' },
      ];

  return (
    <>
      {/* Chat Button with floating message */}
      <div className={`fixed bottom-6 ${isRTL ? 'left-6' : 'right-6'} z-50 hidden md:flex flex-col items-end`}>
        {/* Floating help message */}
        {!isOpen && (
          <div 
            className="mb-3 relative animate-bounce-slow"
            style={{ animationDuration: '2s' }}
          >
            <div className="bg-gradient-to-r from-blue-600 to-purple-600 text-white px-4 py-2 rounded-2xl rounded-br-sm shadow-lg text-sm font-cairo">
              {isRTL ? '👋 محتاج مساعدة؟ أنا هنا!' : '👋 Need help? I\'m here!'}
            </div>
            {/* Arrow pointing to button */}
            <div className="absolute -bottom-2 right-4 w-3 h-3 bg-purple-600 rotate-45" />
          </div>
        )}
        
        {/* Main button */}
        <button
          onClick={() => setIsOpen(!isOpen)}
          className={`group relative p-4 rounded-full shadow-2xl transition-all duration-300 hover:scale-110 ${
            isOpen 
              ? 'bg-slate-700 hover:bg-slate-600' 
              : 'bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500'
          }`}
          style={{
            boxShadow: isOpen 
              ? '0 10px 40px rgba(0,0,0,0.3)' 
              : '0 10px 40px rgba(79, 70, 229, 0.4)'
          }}
        >
          {isOpen ? (
            <X className="h-6 w-6 text-white" />
          ) : (
            <>
              <HelpCircle className="h-6 w-6 text-white" />
              {/* Pulsing ring */}
              <span className="absolute inset-0 rounded-full bg-blue-400 animate-ping opacity-30" />
            </>
          )}
        </button>
      </div>

      {/* Chat Window */}
      <div
        className={`fixed z-50 rounded-2xl shadow-2xl transition-all duration-300 transform hidden md:block ${
          isOpen ? 'opacity-100 scale-100' : 'opacity-0 scale-95 pointer-events-none'
        } ${isRTL ? 'left-6' : 'right-6'} bottom-24`}
        style={{
          width: '380px',
          maxWidth: 'calc(100vw - 48px)',
          height: '520px',
          maxHeight: 'calc(100vh - 150px)',
          background: 'linear-gradient(180deg, #1e1b4b 0%, #0f172a 100%)',
          border: '1px solid rgba(255,255,255,0.1)',
        }}
        dir={isRTL ? 'rtl' : 'ltr'}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-4 rounded-t-2xl bg-gradient-to-r from-blue-600 to-purple-600">
          <div className="flex items-center gap-3">
            <div className="relative">
              <div className="w-11 h-11 rounded-full bg-white/20 flex items-center justify-center backdrop-blur-sm ring-2 ring-white/30">
                <Bot className="h-6 w-6 text-white" />
              </div>
              {/* Online indicator */}
              <span className="absolute bottom-0 right-0 w-3 h-3 bg-green-400 rounded-full border-2 border-purple-600" />
            </div>
            <div>
              <h3 className="font-bold text-white text-sm font-cairo">
                {isRTL ? 'مساعد أنمكا' : 'Anmka Assistant'}
              </h3>
              <div className="flex items-center gap-1.5">
                <Sparkles className="h-3 w-3 text-yellow-300" />
                <span className="text-white/80 text-xs font-cairo">
                  {isRTL ? 'مدعوم بالذكاء الاصطناعي' : 'AI Powered'}
                </span>
              </div>
            </div>
          </div>
          <button
            onClick={() => setIsOpen(false)}
            className="p-2 hover:bg-white/10 rounded-lg transition-colors"
          >
            <Minimize2 className="h-5 w-5 text-white" />
          </button>
        </div>

        {/* Messages */}
        <div 
          className="overflow-y-auto p-4 space-y-4" 
          style={{ height: 'calc(100% - 140px)' }}
        >
          {messages.map((message) => (
            <div
              key={message.id}
              className={`flex items-start gap-2 ${message.role === 'user' ? 'flex-row-reverse' : ''}`}
            >
              {/* Avatar */}
              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${
                  message.role === 'user' ? 'bg-blue-600' : 'bg-purple-600/30'
                }`}
              >
                {message.role === 'user' ? (
                  <User className="h-4 w-4 text-white" />
                ) : (
                  <Bot className="h-4 w-4 text-purple-400" />
                )}
              </div>

              {/* Message Bubble */}
              <div
                className={`max-w-[80%] px-4 py-3 rounded-2xl ${
                  message.role === 'user'
                    ? 'bg-blue-600 text-white rounded-tr-sm'
                    : 'bg-slate-800/80 text-gray-200 rounded-tl-sm border border-slate-700/50'
                }`}
              >
                <p className="text-sm whitespace-pre-wrap font-cairo leading-relaxed">
                  {message.content}
                </p>
                <span className="text-[10px] opacity-60 mt-1 block">
                  {message.timestamp.toLocaleTimeString(isRTL ? 'ar-EG' : 'en-US', { 
                    hour: '2-digit', 
                    minute: '2-digit' 
                  })}
                </span>
              </div>
            </div>
          ))}

          {/* Loading indicator */}
          {isLoading && (
            <div className="flex items-start gap-2">
              <div className="w-8 h-8 rounded-full flex items-center justify-center bg-purple-600/30">
                <Bot className="h-4 w-4 text-purple-400" />
              </div>
              <div className="px-4 py-3 rounded-2xl rounded-tl-sm bg-slate-800/80 border border-slate-700/50">
                <div className="flex gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-purple-400 animate-bounce" style={{ animationDelay: '0ms' }} />
                  <span className="w-2 h-2 rounded-full bg-purple-400 animate-bounce" style={{ animationDelay: '150ms' }} />
                  <span className="w-2 h-2 rounded-full bg-purple-400 animate-bounce" style={{ animationDelay: '300ms' }} />
                </div>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Quick Replies (show only at start) */}
        {messages.length === 1 && !isLoading && (
          <div className="px-4 pb-2 flex flex-wrap gap-2">
            {quickReplies.map((reply, i) => (
              <button
                key={i}
                onClick={() => {
                  setInput(reply.text);
                  setTimeout(() => sendMessage(), 100);
                }}
                className="px-3 py-1.5 rounded-full text-xs font-cairo transition-all bg-slate-800 hover:bg-slate-700 text-gray-300 border border-slate-700 hover:border-purple-500/50"
              >
                {reply.text}
              </button>
            ))}
          </div>
        )}

        {/* Input */}
        <div className="absolute bottom-0 left-0 right-0 p-4 border-t border-slate-800 bg-slate-900/50 backdrop-blur-sm rounded-b-2xl">
          <div className="flex items-center gap-2">
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyPress={handleKeyPress}
              placeholder={isRTL ? 'اكتب سؤالك...' : 'Type your question...'}
              className="flex-1 bg-slate-800 border border-slate-700 rounded-xl px-4 py-3 text-white text-sm font-cairo placeholder:text-gray-500 focus:outline-none focus:border-purple-500/50 focus:ring-1 focus:ring-purple-500/30 transition-all"
              disabled={isLoading}
            />
            <button
              onClick={sendMessage}
              disabled={!input.trim() || isLoading}
              className="p-3 rounded-xl text-white transition-all disabled:opacity-50 disabled:cursor-not-allowed bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 shadow-lg"
            >
              {isLoading ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <Send className="h-5 w-5" />
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Custom animation styles */}
      <style jsx>{`
        @keyframes bounce-slow {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-5px); }
        }
        .animate-bounce-slow {
          animation: bounce-slow 2s ease-in-out infinite;
        }
      `}</style>
    </>
  );
}

export default SupportChatbot;
