'use client';

import { useState, useRef, useEffect } from 'react';
import { 
  MessageCircle, 
  X, 
  Send, 
  Loader2, 
  Bot, 
  User,
  Minimize2,
  ShoppingBag
} from 'lucide-react';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
  imageUrl?: string | null; // Support for welcome message image
}

interface AIChatbotProps {
  companySlug: string;
  companyName?: string;
  companyLogo?: string;
  primaryColor?: string;
  secondaryColor?: string;
  botName?: string;
}

export function AIChatbot({
  companySlug,
  companyName = 'المتجر',
  companyLogo,
  primaryColor = '#3B82F6',
  secondaryColor = '#10B981',
  botName = 'مساعد المتجر'
}: AIChatbotProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [sessionId] = useState(() => `web_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://workflow.anmka.com/chatbot-api';
  const logoUrl = companyLogo ? (companyLogo.startsWith('http') ? companyLogo : `${API_URL}${companyLogo}`) : null;

  // Fetch welcome message from API when chat opens for the first time
  useEffect(() => {
    const fetchWelcomeMessage = async () => {
      if (isOpen && messages.length === 0) {
        try {
          // First, try to get custom welcome message from API
          const response = await fetch(`${API_URL}/api/v1/ai/chat/public`, {
            method: 'POST',
            headers: { 
              'Content-Type': 'application/json',
              'Accept': 'application/json'
            },
            body: JSON.stringify({
              companySlug,
              sessionId,
              message: 'مرحبا', // Initial message to trigger welcome
              channelType: 'WEB'
            }),
            credentials: 'omit',
            mode: 'cors'
          });

          if (response.ok) {
            const data = await response.json();
            if (data.success && data.data?.response) {
              setMessages([{
                id: 'welcome',
                role: 'assistant',
                content: data.data.response,
                timestamp: new Date(),
                imageUrl: data.data.imageUrl || null // Include image URL if present
              }]);
              return;
            }
          }
        } catch (error) {
          console.log('Failed to fetch welcome message, using default');
        }

        // Fallback to default welcome message
        setMessages([{
          id: 'welcome',
          role: 'assistant',
          content: `مرحباً بك في ${companyName}! 👋\n\nأنا ${botName}، كيف يمكنني مساعدتك اليوم؟\n\n• استفسار عن المنتجات\n• مساعدة في إتمام الطلب\n• أي أسئلة أخرى`,
          timestamp: new Date()
        }]);
      }
    };

    fetchWelcomeMessage();
  }, [isOpen, messages.length, companyName, botName, companySlug, sessionId, API_URL]);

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

    try {
      const response = await fetch(`${API_URL}/api/v1/ai/chat/public`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: JSON.stringify({
          companySlug,
          sessionId,
          message: userMessage.content,
          channelType: 'WEB'
        }),
        credentials: 'omit',
        mode: 'cors'
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();

      if (data.success && data.data?.response) {
        const assistantMessage: Message = {
          id: (Date.now() + 1).toString(),
          role: 'assistant',
          content: data.data.response,
          timestamp: new Date()
        };
        setMessages(prev => [...prev, assistantMessage]);
      } else {
        // Error message
        const errorMessage: Message = {
          id: (Date.now() + 1).toString(),
          role: 'assistant',
          content: 'عذراً، حدث خطأ. يرجى المحاولة مرة أخرى.',
          timestamp: new Date()
        };
        setMessages(prev => [...prev, errorMessage]);
      }
    } catch (error) {
      const errorMessage: Message = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: 'عذراً، لا يمكن الاتصال بالخادم حالياً. يرجى المحاولة لاحقاً.',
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
  const quickReplies = [
    { text: 'أريد طلب منتج', icon: ShoppingBag },
    { text: 'ما هي طرق الدفع؟', icon: null },
    { text: 'كم تكلفة الشحن؟', icon: null },
  ];

  return (
    <>
      {/* Chat Button */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-50 p-3 sm:p-4 rounded-full shadow-2xl transition-all duration-300 hover:scale-110 w-14 h-14 sm:w-16 sm:h-16 flex items-center justify-center"
        style={{ 
          background: `linear-gradient(135deg, ${primaryColor} 0%, ${secondaryColor} 100%)`,
          boxShadow: `0 10px 40px ${primaryColor}50`
        }}
      >
        {isOpen ? (
          <X className="h-5 w-5 sm:h-6 sm:w-6 text-white" />
        ) : (
          <MessageCircle className="h-5 w-5 sm:h-6 sm:w-6 text-white" />
        )}
        
        {/* Notification Dot */}
        {!isOpen && messages.length === 0 && (
          <span className="absolute top-0 right-0 w-3 h-3 sm:w-4 sm:h-4 bg-red-500 rounded-full animate-pulse" />
        )}
      </button>

      {/* Chat Window */}
      <div
        className={`fixed z-50 rounded-2xl shadow-2xl transition-all duration-300 transform ${
          isOpen ? 'opacity-100 scale-100' : 'opacity-0 scale-95 pointer-events-none'
        } bottom-0 right-0 left-0 sm:bottom-20 sm:right-4 sm:left-auto w-full sm:w-[380px] sm:max-w-[calc(100vw-32px)] sm:rounded-2xl rounded-t-2xl rounded-b-none`}
        style={{
          background: 'linear-gradient(180deg, #0f172a 0%, #1e1b4b 100%)',
          border: '1px solid rgba(255,255,255,0.1)',
          height: isOpen ? '500px' : '0px',
          maxHeight: '500px',
        }}
        dir="rtl"
      >
        {/* Header */}
        <div 
          className="flex items-center justify-between p-4 rounded-t-2xl"
          style={{ 
            background: `linear-gradient(135deg, ${primaryColor} 0%, ${secondaryColor} 100%)`
          }}
        >
          <div className="flex items-center gap-3">
            {logoUrl ? (
              <div className="w-10 h-10 rounded-full overflow-hidden bg-white/20 ring-2 ring-white/30">
                <img src={logoUrl} alt={companyName} className="w-full h-full object-cover" />
              </div>
            ) : (
              <div className="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center">
                <Bot className="h-5 w-5 text-white" />
              </div>
            )}
            <div>
              <h3 className="font-bold text-white text-sm font-cairo">{botName}</h3>
              <div className="flex items-center gap-1">
                <span className="w-2 h-2 bg-green-400 rounded-full animate-pulse" />
                <span className="text-white/80 text-xs font-cairo">متصل الآن</span>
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
        <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-3 sm:space-y-4" style={{ 
          height: 'calc(100% - 140px)', 
          maxHeight: 'calc(100vh - 220px)',
          WebkitOverflowScrolling: 'touch'
        }}>
          {messages.map((message) => (
            <div
              key={message.id}
              className={`flex items-start gap-2 ${message.role === 'user' ? 'flex-row-reverse' : ''}`}
            >
              {/* Avatar */}
              <div 
                className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${
                  message.role === 'user' ? 'bg-slate-700' : ''
                }`}
                style={message.role === 'assistant' ? { backgroundColor: `${primaryColor}30` } : {}}
              >
                {message.role === 'user' ? (
                  <User className="h-4 w-4 text-gray-400" />
                ) : logoUrl ? (
                  <img src={logoUrl} alt="" className="w-full h-full rounded-full object-cover" />
                ) : (
                  <Bot className="h-4 w-4" style={{ color: primaryColor }} />
                )}
              </div>

              {/* Message Bubble */}
              <div
                className={`max-w-[75%] px-4 py-3 rounded-2xl ${
                  message.role === 'user'
                    ? 'bg-slate-700 text-white rounded-tr-sm'
                    : 'rounded-tl-sm'
                }`}
                style={message.role === 'assistant' ? { 
                  backgroundColor: `${primaryColor}15`,
                  borderColor: `${primaryColor}30`,
                  border: '1px solid'
                } : {}}
              >
                {/* Show image if present (for welcome message) */}
                {message.imageUrl && (
                  <div className="mb-2 rounded-lg overflow-hidden">
                    <img 
                      src={message.imageUrl.startsWith('http') ? message.imageUrl : `${API_URL}${message.imageUrl}`}
                      alt="Welcome"
                      className="w-full max-h-40 object-cover rounded-lg"
                      onError={(e) => {
                        // Hide image on error
                        (e.target as HTMLImageElement).style.display = 'none';
                      }}
                    />
                  </div>
                )}
                <p className="text-sm whitespace-pre-wrap font-cairo text-gray-200">
                  {message.content}
                </p>
                <span className="text-[10px] text-gray-500 mt-1 block">
                  {message.timestamp.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
            </div>
          ))}

          {/* Loading indicator */}
          {isLoading && (
            <div className="flex items-start gap-2">
              <div 
                className="w-8 h-8 rounded-full flex items-center justify-center"
                style={{ backgroundColor: `${primaryColor}30` }}
              >
                <Bot className="h-4 w-4" style={{ color: primaryColor }} />
              </div>
              <div 
                className="px-4 py-3 rounded-2xl rounded-tl-sm"
                style={{ 
                  backgroundColor: `${primaryColor}15`,
                  border: `1px solid ${primaryColor}30`
                }}
              >
                <div className="flex gap-1">
                  <span className="w-2 h-2 rounded-full animate-bounce" style={{ backgroundColor: primaryColor, animationDelay: '0ms' }} />
                  <span className="w-2 h-2 rounded-full animate-bounce" style={{ backgroundColor: primaryColor, animationDelay: '150ms' }} />
                  <span className="w-2 h-2 rounded-full animate-bounce" style={{ backgroundColor: primaryColor, animationDelay: '300ms' }} />
                </div>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Quick Replies (show only at start) */}
        {messages.length === 1 && (
          <div className="px-4 pb-2 flex flex-wrap gap-2">
            {quickReplies.map((reply, i) => (
              <button
                key={i}
                onClick={() => {
                  setInput(reply.text);
                  sendMessage();
                }}
                className="px-3 py-1.5 rounded-full text-xs font-cairo transition-colors"
                style={{
                  backgroundColor: `${primaryColor}20`,
                  color: primaryColor,
                  border: `1px solid ${primaryColor}30`
                }}
              >
                {reply.text}
              </button>
            ))}
          </div>
        )}

        {/* Input */}
        <div className="p-4 border-t border-slate-800">
          <div className="flex items-center gap-2">
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyPress={handleKeyPress}
              placeholder="اكتب رسالتك..."
              className="flex-1 bg-slate-800 border border-slate-700 rounded-xl px-4 py-3 text-white text-sm font-cairo placeholder:text-gray-500 focus:outline-none focus:border-opacity-50 transition-colors"
              style={{ '--tw-ring-color': primaryColor } as any}
              disabled={isLoading}
            />
            <button
              onClick={sendMessage}
              disabled={!input.trim() || isLoading}
              className="p-3 rounded-xl text-white transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              style={{ 
                background: `linear-gradient(135deg, ${primaryColor} 0%, ${secondaryColor} 100%)`
              }}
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
    </>
  );
}

export default AIChatbot;


