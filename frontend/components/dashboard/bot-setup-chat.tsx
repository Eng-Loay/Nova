'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useToast } from '@/components/ui/use-toast';
import { knowledgeBaseApi, companyApi } from '@/lib/api';
import { useQueryClient } from '@tanstack/react-query';
import {
  Send,
  Bot,
  User,
  Loader2,
  MessageCircle,
  PartyPopper,
} from 'lucide-react';

interface Message {
  id: string;
  role: 'bot' | 'user';
  content: string;
  options?: string[];
  type?: 'text' | 'options' | 'success';
}

interface ProductItem {
  name: string;
  price: string;
  description?: string;
}

interface CollectedData {
  projectName: string;
  targetAudience: string;
  businessType: 'products' | 'services' | 'both' | '';
  items: ProductItem[];
  contactMethods: {
    whatsapp?: string;
    phone?: string;
    instagram?: string;
    facebook?: string;
    website?: string;
  };
  shippingZones: string;
  returnPolicy: string;
}

const CONVERSATION_STEPS = [
  'project_name',
  'target_audience', 
  'business_type',
  'contact_methods',
  'shipping',
  'return_policy',
  'complete',
] as const;

type Step = typeof CONVERSATION_STEPS[number];

interface BotSetupChatProps {
  onComplete: () => void;
  existingData?: any;
}

export function BotSetupChat({ onComplete, existingData }: BotSetupChatProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const [messages, setMessages] = useState<Message[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [currentStep, setCurrentStep] = useState<Step>('project_name');
  const [isSaving, setIsSaving] = useState(false);
  const [isComplete, setIsComplete] = useState(false);

  const [collectedData, setCollectedData] = useState<CollectedData>({
    projectName: '',
    targetAudience: '',
    businessType: '',
    items: [],
    contactMethods: {},
    shippingZones: '',
    returnPolicy: '',
  });

  const scrollToBottom = useCallback(() => {
    setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 100);
  }, []);

  const addBotMessage = useCallback((content: string, options?: string[], type?: Message['type']) => {
    const message: Message = {
      id: Date.now().toString(),
      role: 'bot',
      content,
      options,
      type: type || (options ? 'options' : 'text'),
    };
    
    setIsTyping(true);
    setTimeout(() => {
      setMessages(prev => [...prev, message]);
      setIsTyping(false);
      scrollToBottom();
    }, 500);
  }, [scrollToBottom]);

  const addUserMessage = useCallback((content: string) => {
    const message: Message = {
      id: Date.now().toString(),
      role: 'user',
      content,
    };
    setMessages(prev => [...prev, message]);
    scrollToBottom();
  }, [scrollToBottom]);

  // Initialize conversation
  useEffect(() => {
    const timer = setTimeout(() => {
      addBotMessage('أهلاً بيك! 👋 أنا هنا أساعدك تجهز البوت بتاعك.');
      setTimeout(() => {
        addBotMessage('إيه اسم المشروع أو البيزنس بتاعك؟');
      }, 800);
    }, 300);
    return () => clearTimeout(timer);
  }, [addBotMessage]);

  const generateReturnPolicy = () => {
    return 'الاسترجاع متاح خلال 14 يوم من تاريخ الاستلام بشرط أن المنتج يكون بحالته الأصلية. رسوم الشحن على المشتري في حالة تغيير الرأي.';
  };

  const generateFAQs = (data: CollectedData): Array<{title: string, content: string}> => {
    const faqs: Array<{title: string, content: string}> = [];
    
    faqs.push({
      title: 'طرق التواصل',
      content: `تقدر تتواصل معانا عن طريق: ${Object.entries(data.contactMethods)
        .filter(([_, v]) => v)
        .map(([k, v]) => `${k}: ${v}`)
        .join(' - ')}`,
    });

    if (data.shippingZones) {
      faqs.push({
        title: 'مناطق التوصيل',
        content: `بنوصل لـ: ${data.shippingZones}`,
      });
    }

    if (data.returnPolicy) {
      faqs.push({
        title: 'سياسة الاسترجاع والاستبدال',
        content: data.returnPolicy,
      });
    }

    if (data.businessType === 'products' || data.businessType === 'both') {
      faqs.push({
        title: 'طريقة الطلب',
        content: 'تقدر تطلب من خلال المحادثة مباشرة أو من خلال الكتالوج. ابعتلنا اسم المنتج والكمية وهنتواصل معاك نأكد الطلب.',
      });
    }

    return faqs;
  };

  const saveToKnowledgeBase = async (data: CollectedData) => {
    setIsSaving(true);
    try {
      const entries: Array<{title: string, content: string, category: string, priority: number}> = [];

      // Company info entry
      entries.push({
        title: 'معلومات الشركة',
        content: `اسم المشروع: ${data.projectName}\nالجمهور المستهدف: ${data.targetAudience}\nنوع النشاط: ${data.businessType === 'products' ? 'منتجات' : data.businessType === 'services' ? 'خدمات' : 'منتجات وخدمات'}`,
        category: 'company',
        priority: 10,
      });

      // Products/Services entries
      if (data.items.length > 0) {
        const itemsContent = data.items.map((item, idx) => 
          `${idx + 1}. ${item.name} - ${item.price} جنيه${item.description ? `\n   ${item.description}` : ''}`
        ).join('\n');
        
        entries.push({
          title: data.businessType === 'services' ? 'الخدمات المتاحة' : 'المنتجات المتاحة',
          content: itemsContent,
          category: data.businessType === 'services' ? 'services' : 'products',
          priority: 9,
        });
      }

      // Contact info entry
      const contactLines: string[] = [];
      if (data.contactMethods.whatsapp) contactLines.push(`واتساب: ${data.contactMethods.whatsapp}`);
      if (data.contactMethods.phone) contactLines.push(`تليفون: ${data.contactMethods.phone}`);
      if (data.contactMethods.instagram) contactLines.push(`انستجرام: ${data.contactMethods.instagram}`);
      if (data.contactMethods.facebook) contactLines.push(`فيسبوك: ${data.contactMethods.facebook}`);
      if (data.contactMethods.website) contactLines.push(`الموقع: ${data.contactMethods.website}`);
      
      if (contactLines.length > 0) {
        entries.push({
          title: 'طرق التواصل',
          content: contactLines.join('\n'),
          category: 'contact',
          priority: 8,
        });
      }

      // Shipping zones
      if (data.shippingZones) {
        entries.push({
          title: 'مناطق الشحن والتوصيل',
          content: `بنوصل لـ: ${data.shippingZones}\n\nلو عايز تعرف لو بنوصلك، ابعتلنا المنطقة بتاعتك وهنرد عليك.`,
          category: 'policies',
          priority: 7,
        });
      }

      // Return policy
      if (data.returnPolicy) {
        entries.push({
          title: 'سياسة الاسترجاع والاستبدال',
          content: data.returnPolicy,
          category: 'policies',
          priority: 6,
        });
      }

      // Auto-generated FAQs
      const faqs = generateFAQs(data);
      faqs.forEach((faq, idx) => {
        if (!entries.find(e => e.title === faq.title)) {
          entries.push({
            title: faq.title,
            content: faq.content,
            category: 'faq',
            priority: 5 - idx,
          });
        }
      });

      // Bulk import to knowledge base
      await knowledgeBaseApi.bulkImport(entries);

      // Update company name if different
      try {
        const companyRes = await companyApi.getCurrent();
        if (companyRes.data?.data?.id) {
          await companyApi.update(companyRes.data.data.id, {
            name: data.projectName,
            description: `${data.projectName} - ${data.businessType === 'products' ? 'متجر' : data.businessType === 'services' ? 'خدمات' : 'متجر وخدمات'}`,
          });
        }
      } catch (e) {
        console.log('Could not update company name');
      }

      queryClient.invalidateQueries({ queryKey: ['knowledge-base'] });
      toast({ title: 'تم حفظ بيانات البوت بنجاح! 🎉' });
      
      return true;
    } catch (error: any) {
      console.error('Save error:', error);
      toast({
        variant: 'destructive',
        title: 'حصل مشكلة في الحفظ',
        description: error.response?.data?.error?.message || 'حاول تاني',
      });
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  const processInput = async (userInput: string) => {
    // Process based on current step
    switch (currentStep) {
      case 'project_name':
        setCollectedData(prev => ({ ...prev, projectName: userInput }));
        setTimeout(() => {
          addBotMessage(`${userInput}! اسم حلو 💪`);
          setTimeout(() => {
            addBotMessage('مين الناس اللي بتستهدفهم؟ (مثلاً: الشباب، الأمهات، أصحاب البيزنس...)');
          }, 600);
        }, 400);
        setCurrentStep('target_audience');
        break;

      case 'target_audience':
        setCollectedData(prev => ({ ...prev, targetAudience: userInput }));
        setTimeout(() => {
          addBotMessage('تمام! البيزنس بتاعك بيقدم إيه؟', ['منتجات 🛍️', 'خدمات 🔧', 'الاتنين 📦'], 'options');
        }, 400);
        setCurrentStep('business_type');
        break;

      case 'business_type':
        const businessType = userInput.includes('منتجات') && userInput.includes('خدمات') || userInput.includes('الاتنين')
          ? 'both' 
          : userInput.includes('خدمات') 
            ? 'services' 
            : 'products';
        setCollectedData(prev => ({ ...prev, businessType }));
        setTimeout(() => {
          addBotMessage('ممتاز! دلوقتي محتاج طرق التواصل. ابعتلي رقم الواتساب 📱');
        }, 400);
        setCurrentStep('contact_methods');
        break;

      case 'contact_methods':
        const contacts = { ...collectedData.contactMethods };
        
        if (!contacts.whatsapp) {
          contacts.whatsapp = userInput;
          setCollectedData(prev => ({ ...prev, contactMethods: contacts }));
          setTimeout(() => {
            addBotMessage('تمام! فيه وسيلة تواصل تانية؟', ['انستجرام', 'فيسبوك', 'موقع إلكتروني', 'تليفون تاني', 'كده كفاية ✅'], 'options');
          }, 400);
        } else if (userInput.includes('كده كفاية') || userInput.includes('كفاية')) {
          setTimeout(() => {
            addBotMessage('ممتاز! فين بتوصلوا الطلبات؟ (مثلاً: القاهرة، الجيزة، كل مصر...)');
          }, 400);
          setCurrentStep('shipping');
        } else if (userInput.includes('انستجرام')) {
          setTimeout(() => {
            addBotMessage('اكتب اسم حساب الانستجرام:');
          }, 400);
        } else if (userInput.includes('فيسبوك')) {
          setTimeout(() => {
            addBotMessage('اكتب لينك صفحة الفيسبوك:');
          }, 400);
        } else if (userInput.includes('موقع')) {
          setTimeout(() => {
            addBotMessage('اكتب لينك الموقع:');
          }, 400);
        } else if (userInput.includes('تليفون')) {
          setTimeout(() => {
            addBotMessage('اكتب رقم التليفون:');
          }, 400);
        } else {
          // It's a value for one of the contact methods
          const lastBotMessage = messages.filter(m => m.role === 'bot').pop();
          if (lastBotMessage?.content.includes('انستجرام')) {
            contacts.instagram = userInput;
          } else if (lastBotMessage?.content.includes('فيسبوك')) {
            contacts.facebook = userInput;
          } else if (lastBotMessage?.content.includes('موقع')) {
            contacts.website = userInput;
          } else if (lastBotMessage?.content.includes('تليفون')) {
            contacts.phone = userInput;
          }
          setCollectedData(prev => ({ ...prev, contactMethods: contacts }));
          setTimeout(() => {
            addBotMessage('تم ✅ فيه وسيلة تانية؟', ['انستجرام', 'فيسبوك', 'موقع إلكتروني', 'تليفون تاني', 'كده كفاية ✅'], 'options');
          }, 400);
        }
        break;

      case 'shipping':
        setCollectedData(prev => ({ ...prev, shippingZones: userInput }));
        setTimeout(() => {
          addBotMessage('أخر سؤال! 📋 إيه سياسة الاسترجاع عندكم؟', ['عندنا سياسة محددة', 'ملناش سياسة - اعملها أنت 🤖'], 'options');
        }, 400);
        setCurrentStep('return_policy');
        break;

      case 'return_policy':
        if (userInput.includes('اعملها') || userInput.includes('ملناش')) {
          const generatedPolicy = generateReturnPolicy();
          setCollectedData(prev => ({ ...prev, returnPolicy: generatedPolicy }));
          setTimeout(() => {
            addBotMessage('عملتلك سياسة استرجاع احترافية ✨');
            setTimeout(() => {
              addBotMessage(`"${generatedPolicy}"`);
              completeSetup({ ...collectedData, returnPolicy: generatedPolicy });
            }, 800);
          }, 400);
        } else if (userInput.includes('عندنا')) {
          setTimeout(() => {
            addBotMessage('اكتبلي سياسة الاسترجاع بتاعتكم:');
          }, 400);
        } else {
          // User wrote their policy
          setCollectedData(prev => ({ ...prev, returnPolicy: userInput }));
          completeSetup({ ...collectedData, returnPolicy: userInput });
        }
        break;
    }
  };

  const handleSend = async () => {
    if (!inputValue.trim()) return;
    
    const userInput = inputValue.trim();
    if (userInput) {
      addUserMessage(userInput);
      setInputValue('');
    }

    await processInput(userInput);
  };

  const completeSetup = async (finalData: CollectedData) => {
    setCurrentStep('complete');
    
    setTimeout(() => {
      addBotMessage('جاري حفظ البيانات... ⏳');
    }, 400);

    const success = await saveToKnowledgeBase(finalData);
    
    if (success) {
      setTimeout(() => {
        setIsComplete(true);
        const successMessage: Message = {
          id: 'success',
          role: 'bot',
          content: '🎉 البوت جاهز يبيع!',
          type: 'success',
        };
        setMessages(prev => [...prev, successMessage]);
        scrollToBottom();
      }, 600);
    }
  };

  const handleOptionClick = (option: string) => {
    addUserMessage(option);
    setInputValue('');
    setTimeout(() => processInput(option), 100);
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="flex flex-col h-[calc(100vh-200px)] md:h-[calc(100vh-180px)] bg-gradient-to-b from-slate-900 via-slate-900 to-slate-950">
      {/* Chat Messages */}
      <ScrollArea className="flex-1 p-4">
        <div className="max-w-2xl mx-auto space-y-4 pb-4">
          {messages.map((message) => (
            <div
              key={message.id}
              className={`flex ${message.role === 'user' ? 'justify-start' : 'justify-end'} animate-in fade-in slide-in-from-bottom-2 duration-300`}
            >
              {message.type === 'success' ? (
                <div className="w-full">
                  <Card className="bg-gradient-to-r from-emerald-600 to-green-600 border-0 p-8 text-center">
                    <div className="animate-in zoom-in duration-500">
                      <PartyPopper className="h-16 w-16 text-white mx-auto mb-4" />
                    </div>
                    <h2 className="text-2xl font-bold text-white mb-2">
                      🎉 البوت جاهز يبيع!
                    </h2>
                    <p className="text-white/80 mb-4">
                      تم إعداد البوت بنجاح وجاهز يستقبل العملاء
                    </p>
                    <p className="text-white/90 text-sm mb-6">
                      تقدر تضيف منتجاتك من هنا:{' '}
                      <a
                        href="https://workflow.anmka.com/dashboard/products"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline font-medium hover:text-white"
                      >
                        workflow.anmka.com/dashboard/products
                      </a>
                    </p>
                    <Button
                      onClick={onComplete}
                      className="bg-white text-emerald-600 hover:bg-white/90 font-bold px-8 py-3"
                      size="lg"
                    >
                      <MessageCircle className="h-5 w-5 ml-2" />
                      جرّب تسأل البوت
                    </Button>
                  </Card>
                </div>
              ) : (
                <div
                  className={`flex items-end gap-2 max-w-[85%] ${
                    message.role === 'user' ? 'flex-row' : 'flex-row-reverse'
                  }`}
                >
                  <div
                    className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${
                      message.role === 'user'
                        ? 'bg-blue-600'
                        : 'bg-gradient-to-br from-purple-500 to-blue-500'
                    }`}
                  >
                    {message.role === 'user' ? (
                      <User className="h-4 w-4 text-white" />
                    ) : (
                      <Bot className="h-4 w-4 text-white" />
                    )}
                  </div>
                  <div
                    className={`rounded-2xl px-4 py-3 ${
                      message.role === 'user'
                        ? 'bg-blue-600 text-white rounded-br-md'
                        : 'bg-slate-800 text-white rounded-bl-md'
                    }`}
                  >
                    <p className="text-sm leading-relaxed whitespace-pre-wrap">{message.content}</p>
                    
                    {/* Options buttons */}
                    {message.options && message.options.length > 0 && (
                      <div className="flex flex-wrap gap-2 mt-3">
                        {message.options.map((option, idx) => (
                          <Button
                            key={idx}
                            variant="outline"
                            size="sm"
                            onClick={() => handleOptionClick(option)}
                            className="border-white/30 text-white hover:bg-white/10 text-xs"
                          >
                            {option}
                          </Button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          ))}

          {/* Typing indicator */}
          {isTyping && (
            <div className="flex justify-end animate-in fade-in duration-300">
              <div className="flex items-end gap-2 flex-row-reverse">
                <div className="w-8 h-8 rounded-full bg-gradient-to-br from-purple-500 to-blue-500 flex items-center justify-center">
                  <Bot className="h-4 w-4 text-white" />
                </div>
                <div className="bg-slate-800 rounded-2xl rounded-bl-md px-4 py-3">
                  <div className="flex gap-1">
                    <span className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                    <span className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                    <span className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Saving indicator */}
          {isSaving && (
            <div className="flex justify-center animate-in fade-in duration-300">
              <div className="bg-slate-800 rounded-full px-6 py-3 flex items-center gap-3">
                <Loader2 className="h-5 w-5 text-blue-400 animate-spin" />
                <span className="text-gray-300">جاري حفظ البيانات...</span>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>
      </ScrollArea>

      {/* Input Area */}
      {!isComplete && (
        <div className="border-t border-slate-800 p-4 bg-slate-900/80 backdrop-blur">
          <div className="max-w-2xl mx-auto">
            <div className="flex gap-2">
              <Input
                ref={inputRef}
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyPress={handleKeyPress}
                placeholder="اكتب هنا..."
                className="flex-1 bg-slate-800 border-slate-700 text-white placeholder:text-gray-500 rounded-full px-5"
                disabled={isTyping || isSaving || isComplete}
                dir="rtl"
              />
              <Button
                onClick={handleSend}
                disabled={!inputValue.trim() || isTyping || isSaving || isComplete}
                className="rounded-full bg-blue-600 hover:bg-blue-500 h-10 w-10 p-0"
              >
                <Send className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
