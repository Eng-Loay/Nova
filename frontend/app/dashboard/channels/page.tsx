'use client';

import { useEffect, useState, useCallback } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Header } from '@/components/dashboard/header';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { channelApi, subscriptionApi } from '@/lib/api';
import { useToast } from '@/components/ui/use-toast';
import { socketService } from '@/lib/socket';
import { useAuthStore } from '@/stores/auth.store';
import { useLanguageStore } from '@/stores/language.store';
import { QRCodeSVG } from 'qrcode.react';
import { SetupBlocker } from '@/components/dashboard/setup-blocker';
import { SubscriptionPopup } from '@/components/dashboard/subscription-popup';
import {
  MessageSquare,
  Facebook,
  Instagram,
  Send,
  Loader2,
  Power,
  PowerOff,
  RefreshCw,
  CheckCircle2,
  XCircle,
  Clock,
  Smartphone,
  ExternalLink,
  Settings,
  Copy,
  Check,
  Info,
  AlertCircle,
} from 'lucide-react';

// Facebook App Configuration
const FB_APP_ID = process.env.NEXT_PUBLIC_FACEBOOK_APP_ID || '';
// Instagram App Configuration
const IG_APP_ID = process.env.NEXT_PUBLIC_INSTAGRAM_APP_ID || '1397352175439907';

function ChannelsContent() {
  const { toast } = useToast();
  const { user } = useAuthStore();
  const { language } = useLanguageStore();
  const queryClient = useQueryClient();
  const [whatsappQR, setWhatsappQR] = useState<string | null>(null);
  const [whatsappStatus, setWhatsappStatus] = useState<string>('disconnected');
  const [showFbSettings, setShowFbSettings] = useState(false);
  const [fbAccessToken, setFbAccessToken] = useState('');
  const [fbPageId, setFbPageId] = useState('');
  const [fbPages, setFbPages] = useState<any[]>([]);
  const [fbConnecting, setFbConnecting] = useState(false);
  
  // Instagram state
  const [showIgSettings, setShowIgSettings] = useState(false);
  const [igAccessToken, setIgAccessToken] = useState('');
  const [igAccountId, setIgAccountId] = useState('');
  const [igConnecting, setIgConnecting] = useState(false);
  const [autoIgConnecting, setAutoIgConnecting] = useState(false);
  const [showIgWebhookSettings, setShowIgWebhookSettings] = useState(false);
  const [copiedIgWebhook, setCopiedIgWebhook] = useState(false);
  const [copiedIgVerifyToken, setCopiedIgVerifyToken] = useState(false);
  
  // Telegram state
  const [showTgSettings, setShowTgSettings] = useState(false);
  const [tgBotToken, setTgBotToken] = useState('');
  
  // Custom App Settings state
  const [showCustomAppSettings, setShowCustomAppSettings] = useState(false);
  const [customAppId, setCustomAppId] = useState('');
  const [customAppSecret, setCustomAppSecret] = useState('');
  const [customVerifyToken, setCustomVerifyToken] = useState('');
  const [copiedWebhook, setCopiedWebhook] = useState(false);
  const [copiedVerifyToken, setCopiedVerifyToken] = useState(false);
  
  // Auto OAuth connection state
  const [autoConnecting, setAutoConnecting] = useState(false);
  const [pendingPages, setPendingPages] = useState<any[]>([]);
  const [showPageSelection, setShowPageSelection] = useState(false);
  
  // Subscription popup state
  const [showSubscriptionPopup, setShowSubscriptionPopup] = useState(false);
  const [subscriptionTrigger, setSubscriptionTrigger] = useState<'whatsapp' | 'facebook' | 'upgrade'>('upgrade');

  // Check subscription status for channel connection
  const { data: subscriptionData } = useQuery({
    queryKey: ['subscription', 'current'],
    queryFn: async () => {
      const response = await subscriptionApi.getCurrent();
      return response.data.data;
    },
  });

  // Check if user needs to subscribe to connect channels (WhatsApp/Facebook)
  // User MUST have an active PAID subscription to connect channels
  // TRIAL users without paid subscription cannot connect channels
  const needsSubscription = !subscriptionData?.subscription || subscriptionData?.subscriptionExpired;
  
  // استثناء: حسابات الشركات المسموح لها الربط بدون اشتراك (من الباك إند)
  const isExemptAccount = subscriptionData?.channelsExempt === true;
  // استثناء: السوبر أدمن لا يظهر له بوب اب الاشتراك (مقارنة إيميل بدون حساسية لحالة الأحرف)
  const isSuperAdmin =
    (user?.email && user.email.toLowerCase() === 'admin@workflow.anmka.com') ||
    user?.role === 'SUPER_ADMIN';

  const checkSubscriptionForChannel = (channel: 'whatsapp' | 'facebook') => {
    if (isSuperAdmin) return true; // السوبر أدمن بدون بوب اب
    if (isExemptAccount) return true; // السماح بالربط مباشرة للحسابات المستثناة
    if (needsSubscription) {
      setSubscriptionTrigger(channel);
      setShowSubscriptionPopup(true);
      return false;
    }
    return true;
  };
  
  // Webhook URLs & App Settings
  const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://workflow.anmka.com/chatbot-api';
  const SITE_URL = 'https://workflow.anmka.com';
  const WEBHOOK_URL = `${API_URL}/webhook/facebook`;
  const INSTAGRAM_WEBHOOK_URL = `${API_URL}/webhook/facebook`; // Instagram uses same webhook as Facebook
  const DEFAULT_VERIFY_TOKEN = 'anmka_fb_verify_2024';
  const INSTAGRAM_VERIFY_TOKEN = 'anmka_instagram_verify_2024';
  
  // Facebook App Required URLs
  const APP_DOMAIN = 'workflow.anmka.com';
  const PRIVACY_POLICY_URL = `${SITE_URL}/privacy-policy`;
  const TERMS_OF_SERVICE_URL = `${SITE_URL}/terms-of-service`;
  const DATA_DELETION_URL = `${API_URL}/api/v1/auth/data-deletion`;
  
  // Copy states for app settings
  const [copiedField, setCopiedField] = useState<string | null>(null);
  
  const copyField = async (text: string, fieldName: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(fieldName);
      setTimeout(() => setCopiedField(null), 2000);
      toast({ title: 'تم النسخ بنجاح' });
    } catch (err) {
      toast({ variant: 'destructive', title: 'فشل النسخ' });
    }
  };

  // QR code timeout tracking
  const [qrTimestamp, setQrTimestamp] = useState<number | null>(null);
  const [qrExpired, setQrExpired] = useState(false);
  const QR_TIMEOUT = 60000; // QR codes typically expire in ~60 seconds

  // Fetch WhatsApp status - faster polling when waiting for QR
  const { data: waStatus, isLoading: waLoading, refetch: refetchWA } = useQuery({
    queryKey: ['whatsapp-status'],
    queryFn: async () => {
      const response = await channelApi.whatsappStatus();
      console.log('WhatsApp status API response:', response.data.data);
      return response.data.data;
    },
    // Use function to dynamically calculate interval based on query data
    refetchInterval: (query) => {
      const data = query.state.data;
      const status = data?.status?.toLowerCase();
      // Poll faster when waiting for QR or connecting
      if (status === 'waiting_qr' || data?.qr) {
        return 3000; // 3 seconds for QR refresh
      }
      if (status === 'connecting') {
        return 2000; // 2 seconds during connection
      }
      return 10000; // 10 seconds for other states
    },
    // Always keep polling active
    refetchIntervalInBackground: true,
    // Don't use stale data - always refetch
    staleTime: 0,
  });

  // Fetch Facebook status
  const { data: fbStatus, isLoading: fbLoading } = useQuery({
    queryKey: ['facebook-status'],
    queryFn: async () => {
      const response = await channelApi.facebookStatus();
      return response.data.data;
    },
  });

  // Fetch Instagram status
  const { data: igStatus, isLoading: igLoading, refetch: refetchIG } = useQuery({
    queryKey: ['instagram-status'],
    queryFn: async () => {
      const response = await channelApi.instagramStatus();
      return response.data.data;
    },
  });

  // Fetch Telegram status
  const { data: tgStatus, isLoading: tgLoading, refetch: refetchTG } = useQuery({
    queryKey: ['telegram-status'],
    queryFn: async () => {
      const response = await channelApi.telegramStatus();
      return response.data.data;
    },
  });

  // Fetch Bot Status
  const { data: botStatus, isLoading: botLoading, refetch: refetchBotStatus } = useQuery({
    queryKey: ['bot-status'],
    queryFn: async () => {
      const response = await subscriptionApi.getBotStatus();
      return response.data.data;
    },
  });

  // Toggle Bot
  const toggleBotMutation = useMutation({
    mutationFn: () => subscriptionApi.toggleBot(),
    onSuccess: (response) => {
      refetchBotStatus();
      const enabled = response.data.data?.botEnabled;
      toast({
        title: enabled ? 'تم تشغيل البوت' : 'تم إيقاف البوت',
        description: enabled 
          ? 'البوت سيرد على الرسائل الآن' 
          : 'البوت لن يرد على الرسائل حتى يتم تشغيله مجدداً'
      });
    },
    onError: (error: any) => {
      toast({
        variant: 'destructive',
        title: 'فشل تغيير حالة البوت',
        description: error.response?.data?.error?.message,
      });
    },
  });

  // Connect WhatsApp
  const connectWAMutation = useMutation({
    mutationFn: () => channelApi.whatsappConnect(),
    onSuccess: () => {
      toast({ title: 'تم بدء اتصال واتساب' });
      refetchWA();
    },
    onError: (error: any) => {
      toast({
        variant: 'destructive',
        title: 'فشل الاتصال بواتساب',
        description: error.response?.data?.error?.message,
      });
    },
  });

  // Disconnect WhatsApp
  const disconnectWAMutation = useMutation({
    mutationFn: () => channelApi.whatsappDisconnect(),
    onSuccess: () => {
      toast({ title: 'تم قطع اتصال واتساب' });
      setWhatsappQR(null);
      refetchWA();
    },
    onError: (error: any) => {
      toast({
        variant: 'destructive',
        title: 'فشل قطع اتصال واتساب',
        description: error.response?.data?.error?.message,
      });
    },
  });

  // Ensure socket is connected and joined to company room
  useEffect(() => {
    const companyId = user?.companyId;
    if (companyId) {
      // Re-join company room to ensure we receive events
      socketService.joinCompany(companyId);
      console.log('Joined company room for WhatsApp events:', companyId);
      
      // Periodically re-join to ensure we stay connected
      // This helps if socket reconnects in the background
      const rejoinInterval = setInterval(() => {
        if (whatsappStatus === 'waiting_qr' || whatsappStatus === 'connecting') {
          socketService.joinCompany(companyId);
          console.log('Re-joined company room for QR updates');
        }
      }, 10000); // Re-join every 10 seconds while waiting for connection
      
      return () => clearInterval(rejoinInterval);
    }
  }, [user?.companyId, whatsappStatus]);

  // Socket events for WhatsApp
  useEffect(() => {
    const handleQR = (data: { qr: string }) => {
      console.log('WhatsApp QR received via socket');
      setWhatsappQR(data.qr);
      setWhatsappStatus('waiting_qr');
      // Update QR timestamp for expiration tracking
      setQrTimestamp(Date.now());
      setQrExpired(false);
    };

    const handleAuthenticated = () => {
      console.log('WhatsApp authenticated');
      setWhatsappQR(null);
      setWhatsappStatus('connecting');
      setQrTimestamp(null);
      setQrExpired(false);
      toast({ 
        title: 'جاري الاتصال...', 
        description: 'تم مسح الرمز بنجاح، جاري إكمال الاتصال'
      });
    };

    const handleLoading = (data: { percent: number; message: string }) => {
      console.log(`WhatsApp loading: ${data.percent}%`);
      setWhatsappStatus('connecting');
      // Keep QR null during loading
      setWhatsappQR(null);
      setQrTimestamp(null);
    };

    const handleReady = (data?: { phoneNumber?: string }) => {
      console.log('WhatsApp ready!', data);
      setWhatsappQR(null);
      setWhatsappStatus('connected');
      setQrTimestamp(null);
      setQrExpired(false);
      refetchWA();
      toast({ 
        title: '✅ تم الاتصال بنجاح!', 
        description: data?.phoneNumber ? `رقم الهاتف: ${data.phoneNumber}` : 'واتساب متصل الآن'
      });
    };

    const handleDisconnected = () => {
      console.log('WhatsApp disconnected');
      setWhatsappQR(null);
      setWhatsappStatus('disconnected');
      setQrTimestamp(null);
      setQrExpired(false);
      refetchWA();
      toast({ 
        variant: 'destructive',
        title: 'انقطع الاتصال', 
        description: 'تم قطع اتصال واتساب'
      });
    };

    socketService.on('whatsapp:qr', handleQR);
    socketService.on('whatsapp:authenticated', handleAuthenticated);
    socketService.on('whatsapp:loading', handleLoading);
    socketService.on('whatsapp:ready', handleReady);
    socketService.on('whatsapp:disconnected', handleDisconnected);

    return () => {
      socketService.off('whatsapp:qr', handleQR);
      socketService.off('whatsapp:authenticated', handleAuthenticated);
      socketService.off('whatsapp:loading', handleLoading);
      socketService.off('whatsapp:ready', handleReady);
      socketService.off('whatsapp:disconnected', handleDisconnected);
    };
  }, [refetchWA, toast]);

  // Update status from API - always sync QR from API as fallback
  useEffect(() => {
    if (waStatus) {
      console.log('Processing waStatus:', waStatus);
      // Map API status to frontend status
      const apiStatus = waStatus.status?.toLowerCase();
      
      if (apiStatus === 'connected') {
        console.log('Status: connected');
        setWhatsappStatus('connected');
        setWhatsappQR(null);
        setQrTimestamp(null);
        setQrExpired(false);
      } else if (apiStatus === 'waiting_qr' || waStatus.qr) {
        console.log('Status: waiting_qr, QR present:', !!waStatus.qr, 'QR length:', waStatus.qr?.length);
        // ALWAYS update QR from API if available
        if (waStatus.qr) {
          // Force update the QR code - compare with current state
          setWhatsappQR(currentQR => {
            if (currentQR !== waStatus.qr) {
              console.log('🔄 New QR code detected! Updating...');
              // Reset timestamp for new QR
              setQrTimestamp(Date.now());
              setQrExpired(false);
            }
            return waStatus.qr;
          });
        }
        setWhatsappStatus('waiting_qr');
      } else if (apiStatus === 'connecting') {
        console.log('Status: connecting');
        setWhatsappStatus('connecting');
        setQrExpired(false);
      } else if (apiStatus === 'disconnected') {
        console.log('Status: disconnected');
        setWhatsappStatus('disconnected');
        setWhatsappQR(null);
        setQrTimestamp(null);
      } else {
        console.log('Status: other -', apiStatus);
        setWhatsappStatus(apiStatus || 'disconnected');
        setQrTimestamp(null);
      }
    }
  }, [waStatus]);
  
  // Track QR code expiration
  useEffect(() => {
    if (!qrTimestamp || !whatsappQR) return;
    
    const checkExpiry = () => {
      const elapsed = Date.now() - qrTimestamp;
      if (elapsed >= QR_TIMEOUT) {
        setQrExpired(true);
      }
    };
    
    // Check every second
    const interval = setInterval(checkExpiry, 1000);
    
    return () => clearInterval(interval);
  }, [qrTimestamp, whatsappQR]);

  // Facebook SDK initialization
  const [fbReady, setFbReady] = useState(false);
  const [fbInitialized, setFbInitialized] = useState(false);
  
  useEffect(() => {
    // Load Facebook SDK
    if (typeof window !== 'undefined') {
      // Check if already loaded and initialized
      if ((window as any).FB && fbInitialized) {
        setFbReady(true);
        return;
      }

      // Check if script already exists
      if (document.getElementById('facebook-jssdk')) {
        // Script exists, check if FB is ready
        if ((window as any).FB) {
          try {
            (window as any).FB.getLoginStatus((response: any) => {
              setFbReady(true);
              setFbInitialized(true);
              console.log('Facebook SDK already initialized');
            });
          } catch {
            // FB exists but not initialized, wait for fbAsyncInit
          }
        }
        return;
      }

      // Define the async init function that FB SDK will call
      (window as any).fbAsyncInit = function() {
        if (!FB_APP_ID) {
          console.error('Facebook App ID is missing!');
          return;
        }
        
        (window as any).FB.init({
          appId: FB_APP_ID,
          cookie: true,
          xfbml: true,
          version: 'v18.0'
        });
        
        // Verify initialization
        (window as any).FB.getLoginStatus((response: any) => {
          setFbReady(true);
          setFbInitialized(true);
          console.log('Facebook SDK initialized successfully with App ID:', FB_APP_ID);
        });
      };

      // Load the SDK script
      const script = document.createElement('script');
      script.id = 'facebook-jssdk';
      script.src = 'https://connect.facebook.net/en_US/sdk.js';
      script.async = true;
      script.defer = true;
      script.crossOrigin = 'anonymous';
      
      script.onload = () => {
        console.log('Facebook SDK script loaded');
      };
      
      script.onerror = () => {
        console.error('Failed to load Facebook SDK');
      };
      
      // Insert before the first script element
      const firstScript = document.getElementsByTagName('script')[0];
      if (firstScript && firstScript.parentNode) {
        firstScript.parentNode.insertBefore(script, firstScript);
      } else {
        document.body.appendChild(script);
      }
    }
  }, [fbInitialized]);

  // Handle Facebook Login
  const handleFacebookLogin = useCallback(() => {
    const FB = (window as any).FB;
    
    // Check if FB SDK is loaded
    if (!FB) {
      toast({
        variant: 'destructive',
        title: 'خطأ',
        description: 'جاري تحميل Facebook SDK، يرجى الانتظار...'
      });
      return;
    }

    // Check if FB is initialized
    if (!fbReady) {
      // Try to initialize FB manually
      try {
        FB.init({
          appId: FB_APP_ID,
          cookie: true,
          xfbml: true,
          version: 'v18.0'
        });
        setFbReady(true);
        console.log('Facebook SDK initialized manually');
      } catch (initError) {
        console.error('Failed to initialize FB:', initError);
        toast({
          variant: 'destructive',
          title: 'خطأ',
          description: 'فشل تهيئة Facebook SDK'
        });
        return;
      }
    }

    setFbConnecting(true);

    try {
      FB.login((response: any) => {
        if (response.authResponse) {
          const accessToken = response.authResponse.accessToken;
          
          // Get user's pages
          FB.api('/me/accounts', { access_token: accessToken }, (pagesResponse: any) => {
            if (pagesResponse && pagesResponse.data && pagesResponse.data.length > 0) {
              setFbPages(pagesResponse.data);
              setShowFbSettings(true);
            } else {
              toast({
                variant: 'destructive',
                title: 'لا توجد صفحات',
                description: 'لم يتم العثور على صفحات فيسبوك مرتبطة بحسابك'
              });
            }
            setFbConnecting(false);
          });
        } else {
          toast({
            variant: 'destructive',
            title: 'فشل تسجيل الدخول',
            description: 'فشل تسجيل الدخول إلى فيسبوك'
          });
          setFbConnecting(false);
        }
      }, { 
        scope: 'pages_messaging,pages_show_list,pages_manage_metadata,pages_read_engagement,instagram_basic,instagram_manage_messages',
        return_scopes: true
      });
    } catch (error) {
      console.error('Facebook login error:', error);
      toast({
        variant: 'destructive',
        title: 'خطأ',
        description: 'حدث خطأ أثناء تسجيل الدخول'
      });
      setFbConnecting(false);
    }
  }, [toast, fbReady]);

  // Copy to clipboard helper
  const copyToClipboard = async (text: string, type: 'webhook' | 'verifyToken') => {
    try {
      await navigator.clipboard.writeText(text);
      if (type === 'webhook') {
        setCopiedWebhook(true);
        setTimeout(() => setCopiedWebhook(false), 2000);
      } else {
        setCopiedVerifyToken(true);
        setTimeout(() => setCopiedVerifyToken(false), 2000);
      }
      toast({ title: 'تم النسخ بنجاح' });
    } catch (err) {
      toast({ variant: 'destructive', title: 'فشل النسخ' });
    }
  };

  // Connect Facebook Page with custom app settings
  const connectFbMutation = useMutation({
    mutationFn: (data: { accessToken: string; pageId: string; appId?: string; appSecret?: string }) => 
      channelApi.facebookConnect(data),
    onSuccess: () => {
      toast({ 
        title: 'تم الربط بنجاح',
        description: 'تم ربط صفحة فيسبوك بنجاح'
      });
      setShowFbSettings(false);
      setShowCustomAppSettings(false);
      setFbPages([]);
      setCustomAppId('');
      setCustomAppSecret('');
      queryClient.invalidateQueries({ queryKey: ['facebook-status'] });
    },
    onError: (error: any) => {
      toast({
        variant: 'destructive',
        title: 'فشل الربط',
        description: error.response?.data?.error?.message || 'حدث خطأ أثناء الربط',
      });
    },
  });

  // Disconnect Facebook
  const disconnectFbMutation = useMutation({
    mutationFn: () => channelApi.facebookDisconnect(),
    onSuccess: () => {
      toast({ title: 'تم إلغاء الربط' });
      queryClient.invalidateQueries({ queryKey: ['facebook-status'] });
    },
    onError: (error: any) => {
      toast({
        variant: 'destructive',
        title: 'فشل إلغاء الربط',
        description: error.response?.data?.error?.message,
      });
    },
  });

  // Connect Instagram
  const connectIgMutation = useMutation({
    mutationFn: (data: { accessToken: string; instagramAccountId: string }) => 
      channelApi.instagramConnect(data),
    onSuccess: () => {
      toast({ 
        title: 'تم الربط بنجاح',
        description: 'تم ربط حساب انستجرام بنجاح'
      });
      setShowIgSettings(false);
      setIgAccessToken('');
      setIgAccountId('');
      queryClient.invalidateQueries({ queryKey: ['instagram-status'] });
    },
    onError: (error: any) => {
      toast({
        variant: 'destructive',
        title: 'فشل الربط',
        description: error.response?.data?.error?.message || 'حدث خطأ أثناء الربط',
      });
    },
  });

  // Disconnect Instagram
  const disconnectIgMutation = useMutation({
    mutationFn: () => channelApi.instagramDisconnect(),
    onSuccess: () => {
      toast({ title: 'تم إلغاء ربط انستجرام' });
      queryClient.invalidateQueries({ queryKey: ['instagram-status'] });
    },
    onError: (error: any) => {
      toast({
        variant: 'destructive',
        title: 'فشل إلغاء الربط',
        description: error.response?.data?.error?.message,
      });
    },
  });

  // Connect Telegram
  const connectTgMutation = useMutation({
    mutationFn: (data: { botToken: string }) => channelApi.telegramConnect(data),
    onSuccess: () => {
      toast({ 
        title: 'تم الربط بنجاح',
        description: 'تم ربط بوت Telegram بنجاح'
      });
      setShowTgSettings(false);
      setTgBotToken('');
      queryClient.invalidateQueries({ queryKey: ['telegram-status'] });
    },
    onError: (error: any) => {
      toast({
        variant: 'destructive',
        title: 'فشل الربط',
        description: error.response?.data?.error?.message || 'حدث خطأ أثناء الربط',
      });
    },
  });

  // Disconnect Telegram
  const disconnectTgMutation = useMutation({
    mutationFn: () => channelApi.telegramDisconnect(),
    onSuccess: () => {
      toast({ title: 'تم إلغاء ربط Telegram' });
      queryClient.invalidateQueries({ queryKey: ['telegram-status'] });
    },
    onError: (error: any) => {
      toast({
        variant: 'destructive',
        title: 'فشل إلغاء الربط',
        description: error.response?.data?.error?.message,
      });
    },
  });

  // Auto Facebook connection using OAuth flow from backend (supports Instagram permissions)
  const handleAutoFacebookConnect = async () => {
    // Check subscription before connecting
    if (!checkSubscriptionForChannel('facebook')) {
      return;
    }

    setAutoConnecting(true);

    try {
      // Get OAuth URL from backend (includes Instagram permissions)
      const response = await channelApi.facebookOAuth();
      
      if (!response.data.success || !response.data.data?.oauthUrl) {
        const errorMessage = response.data.error?.message || 'فشل في الحصول على رابط تسجيل الدخول';
        toast({
          variant: 'destructive',
          title: 'خطأ',
          description: errorMessage
        });
        setAutoConnecting(false);
        return;
      }

      const oauthUrl = response.data.data.oauthUrl;
      
      // Open OAuth popup
      const width = 600;
      const height = 700;
      const left = (window.screen.width - width) / 2;
      const top = (window.screen.height - height) / 2;
      
      const popup = window.open(
        oauthUrl,
        'Facebook OAuth',
        `width=${width},height=${height},left=${left},top=${top},toolbar=no,menubar=no,scrollbars=yes,resizable=yes`
      );

      if (!popup) {
        toast({
          variant: 'destructive',
          title: 'خطأ',
          description: 'تم حظر النافذة المنبثقة. يرجى السماح بالنوافذ المنبثقة لهذا الموقع.'
        });
        setAutoConnecting(false);
        return;
      }

      // The OAuth callback will send a message to the parent window
      // This is handled by the useEffect listener below
    } catch (error: any) {
      console.error('Facebook OAuth error:', error);
      toast({
        variant: 'destructive',
        title: 'خطأ',
        description: error?.response?.data?.error?.message || error?.message || 'حدث خطأ أثناء بدء عملية تسجيل الدخول'
      });
      setAutoConnecting(false);
    }
  };

  // Listen for messages from OAuth popup
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      // Accept messages from any origin (since callback is from backend)
      if (event.data.type === 'FACEBOOK_OAUTH_SUCCESS') {
        toast({
          title: 'تم الربط بنجاح!',
          description: event.data.pageName ? `تم ربط صفحة ${event.data.pageName}` : 'تم ربط صفحة فيسبوك بنجاح'
        });
        queryClient.invalidateQueries({ queryKey: ['facebook-status'] });
        setAutoConnecting(false);
      } else if (event.data.type === 'FACEBOOK_OAUTH_PAGES') {
        // Fetch pending pages for selection
        fetchPendingPages();
        setAutoConnecting(false);
      } else if (event.data.type === 'FACEBOOK_OAUTH_ERROR') {
        const errorMessages: Record<string, string> = {
          'missing_params': 'معاملات مفقودة في الرد',
          'invalid_state': 'حالة غير صالحة',
          'state_expired': 'انتهت صلاحية الجلسة',
          'state_mismatch': 'عدم تطابق الحالة',
          'token_exchange_failed': 'فشل استبدال الرمز',
          'pages_fetch_failed': 'فشل جلب الصفحات',
          'no_pages': 'لا توجد صفحات مرتبطة بحسابك',
          'connection_failed': 'فشل ربط الصفحة',
          'unknown': 'حدث خطأ غير متوقع'
        };
        
        // Check if error is related to redirect URI
        const errorDesc = event.data.description || '';
        const isRedirectUriError = errorDesc.toLowerCase().includes('redirect') || 
                                  errorDesc.toLowerCase().includes('redirect_uri') ||
                                  errorDesc.toLowerCase().includes('whitelist') ||
                                  errorDesc.toLowerCase().includes('invalid redirect');
        
        let description = errorMessages[event.data.error] || event.data.error || 'حدث خطأ غير متوقع';
        
        if (isRedirectUriError) {
          description = 'عنوان URL لإعادة التوجيه غير مدرج في إعدادات OAuth. يجب إضافة: https://workflow.anmka.com/chatbot-api/api/v1/channels/facebook/oauth/callback في Meta Developers > Settings > Basic > Valid OAuth Redirect URIs';
        }
        
        toast({
          variant: 'destructive',
          title: 'فشل الربط',
          description: description,
          duration: isRedirectUriError ? 10000 : 5000 // Show longer for redirect URI errors
        });
        setAutoConnecting(false);
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [toast, queryClient]);

  // Check for OAuth callback results on mount (for direct redirects - legacy support)
  useEffect(() => {
    const searchParams = new URLSearchParams(window.location.search);
    const success = searchParams.get('success');
    const error = searchParams.get('error');
    const selectPage = searchParams.get('selectPage');
    const pageName = searchParams.get('page');

    if (success === 'facebook_connected') {
      toast({
        title: 'تم الربط بنجاح!',
        description: pageName ? `تم ربط صفحة ${pageName}` : 'تم ربط صفحة فيسبوك بنجاح'
      });
      // Clear URL params
      window.history.replaceState({}, '', '/dashboard/channels');
      queryClient.invalidateQueries({ queryKey: ['facebook-status'] });
    }

    if (error) {
      const errorMessages: Record<string, string> = {
        'missing_params': 'معاملات مفقودة في الرد',
        'invalid_state': 'حالة غير صالحة',
        'state_expired': 'انتهت صلاحية الجلسة',
        'state_mismatch': 'عدم تطابق الحالة',
        'token_exchange_failed': 'فشل استبدال الرمز',
        'pages_fetch_failed': 'فشل جلب الصفحات',
        'no_pages': 'لا توجد صفحات مرتبطة بحسابك',
        'connection_failed': 'فشل ربط الصفحة',
        'redirect_uri': 'عنوان URL لإعادة التوجيه غير مدرج في إعدادات OAuth. يجب إضافة: https://workflow.anmka.com/chatbot-api/api/v1/channels/facebook/oauth/callback في Meta Developers > Settings > Basic > Valid OAuth Redirect URIs',
        'unknown': 'حدث خطأ غير متوقع'
      };
      
      toast({
        variant: 'destructive',
        title: 'فشل الربط',
        description: errorMessages[error] || error,
        duration: error === 'redirect_uri' ? 10000 : 5000
      });
      // Clear URL params
      window.history.replaceState({}, '', '/dashboard/channels');
    }

    if (selectPage === 'true') {
      // Fetch pending pages
      fetchPendingPages();
      window.history.replaceState({}, '', '/dashboard/channels');
    }
  }, []);

  // Auto-check for pending pages when Facebook is disconnected
  // This is a fallback in case the OAuth popup postMessage doesn't work
  useEffect(() => {
    // Only check if Facebook is disconnected and no pending pages shown
    if (fbStatus?.status !== 'connected' && !showPageSelection && !autoConnecting && !fbLoading) {
      // Small delay to avoid race condition with OAuth popup
      const timer = setTimeout(() => {
        fetchPendingPages();
      }, 500);
      return () => clearTimeout(timer);
    }
  }, [fbStatus?.status, showPageSelection, autoConnecting, fbLoading]);

  // Fetch pending pages for selection
  const fetchPendingPages = async () => {
    try {
      const response = await channelApi.facebookPendingPages();
      if (response.data.success && response.data.data.pages?.length > 0) {
        setPendingPages(response.data.data.pages);
        setShowPageSelection(true);
      } else if (response.data.data.expired) {
        toast({
          variant: 'destructive',
          title: 'انتهت الصلاحية',
          description: 'انتهت صلاحية الصفحات المعلقة. يرجى بدء عملية الربط مرة أخرى.'
        });
      }
    } catch (error) {
      console.error('Failed to fetch pending pages:', error);
    }
  };

  // Select a page from pending pages
  const selectPageMutation = useMutation({
    mutationFn: (pageId: string) => channelApi.facebookSelectPage(pageId),
    onSuccess: () => {
      toast({ title: 'تم ربط الصفحة بنجاح!' });
      setShowPageSelection(false);
      setPendingPages([]);
      queryClient.invalidateQueries({ queryKey: ['facebook-status'] });
    },
    onError: (error: any) => {
      toast({
        variant: 'destructive',
        title: 'فشل الربط',
        description: error.response?.data?.error?.message || 'حدث خطأ أثناء الربط'
      });
    }
  });

  const handleConnectPage = (page: any) => {
    connectFbMutation.mutate({
      accessToken: page.access_token,
      pageId: page.id
    });
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'connected':
        return <Badge className="bg-green-500">متصل</Badge>;
      case 'connecting':
      case 'waiting_qr':
        return <Badge className="bg-yellow-500">جاري الاتصال</Badge>;
      case 'error':
        return <Badge className="bg-red-500">خطأ</Badge>;
      default:
        return <Badge variant="secondary">غير متصل</Badge>;
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'connected':
        return <CheckCircle2 className="h-5 w-5 text-green-400" />;
      case 'connecting':
      case 'waiting_qr':
        return <Clock className="h-5 w-5 text-yellow-400" />;
      case 'error':
        return <XCircle className="h-5 w-5 text-red-400" />;
      default:
        return <PowerOff className="h-5 w-5 text-gray-400" />;
    }
  };

  return (
    <div className="min-h-screen" dir="rtl">
      <Header
        title="ربط السوشيال ميديا"
        description="اربط الشات بوت بالواتساب والفيسبوك وانستجرام"
      />

      <div className="p-3 sm:p-4 md:p-6 space-y-4 sm:space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
          {/* WhatsApp Card */}
          <Card className="bg-slate-900/50 border-slate-800">
            <CardHeader className="flex flex-row items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-green-500/20">
                  <MessageSquare className="h-6 w-6 text-green-400" />
                </div>
                <div>
                  <CardTitle className="text-white">واتساب</CardTitle>
                  <CardDescription>الاتصال عبر واتساب ويب</CardDescription>
                </div>
              </div>
              {getStatusBadge(whatsappStatus)}
            </CardHeader>
            <CardContent className="space-y-4">
              {waLoading ? (
                <div className="flex items-center justify-center py-8">
                  <Loader2 className="h-8 w-8 text-green-400 animate-spin" />
                </div>
              ) : whatsappStatus === 'connecting' ? (
                <div className="flex flex-col items-center py-8 space-y-4">
                  <div className="relative">
                    <Loader2 className="h-12 w-12 text-green-400 animate-spin" />
                    <div className="absolute inset-0 flex items-center justify-center">
                      <MessageSquare className="h-5 w-5 text-green-400" />
                    </div>
                  </div>
                  <div className="text-center">
                    <p className="text-lg font-medium text-white">جاري الاتصال...</p>
                    <p className="text-sm text-gray-400 mt-1">
                      تم مسح الرمز بنجاح، يرجى الانتظار
                    </p>
                  </div>
                </div>
              ) : whatsappStatus === 'connected' ? (
                <div className="space-y-4">
                  <div className="flex items-center gap-3 p-4 rounded-lg bg-green-500/10">
                    <Smartphone className="h-6 w-6 text-green-400" />
                    <div>
                      <p className="text-sm font-medium text-white">متصل</p>
                      <p className="text-xs text-gray-400">
                        الهاتف: {waStatus?.phoneNumber || 'غير متوفر'}
                      </p>
                    </div>
                  </div>
                  
                  {/* Bot Toggle Button */}
                  <div className="flex items-center justify-between p-4 rounded-lg bg-slate-800/50 border border-slate-700">
                    <div className="flex items-center gap-3">
                      {botStatus?.botEnabled ? (
                        <Power className="h-5 w-5 text-green-400" />
                      ) : (
                        <PowerOff className="h-5 w-5 text-gray-400" />
                      )}
                      <div>
                        <p className="text-sm font-medium text-white">
                          {botStatus?.botEnabled ? 'البوت يعمل' : 'البوت متوقف'}
                        </p>
                        <p className="text-xs text-gray-400">
                          {botStatus?.botEnabled 
                            ? 'سيرد على الرسائل تلقائياً' 
                            : 'لن يرد على الرسائل حتى يتم تشغيله'}
                        </p>
                      </div>
                    </div>
                    <Button
                      variant={botStatus?.botEnabled ? 'outline' : 'default'}
                      size="sm"
                      onClick={() => toggleBotMutation.mutate()}
                      disabled={toggleBotMutation.isPending || botLoading}
                      className={botStatus?.botEnabled 
                        ? 'border-orange-500/50 text-orange-400 hover:bg-orange-500/10' 
                        : 'bg-green-600 hover:bg-green-500'}
                    >
                      {toggleBotMutation.isPending ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : botStatus?.botEnabled ? (
                        <>
                          <PowerOff className="h-4 w-4 ml-1" />
                          إيقاف
                        </>
                      ) : (
                        <>
                          <Power className="h-4 w-4 ml-1" />
                          تشغيل
                        </>
                      )}
                    </Button>
                  </div>
                  
                  <Button
                    variant="destructive"
                    className="w-full"
                    onClick={() => disconnectWAMutation.mutate()}
                    disabled={disconnectWAMutation.isPending}
                  >
                    {disconnectWAMutation.isPending ? (
                      <Loader2 className="h-4 w-4 ml-2 animate-spin" />
                    ) : (
                      <PowerOff className="h-4 w-4 ml-2" />
                    )}
                    قطع الاتصال
                  </Button>
                </div>
              ) : whatsappQR ? (
                <div className="flex flex-col items-center py-4">
                  <p className="text-sm text-gray-400 mb-4">
                    امسح رمز QR هذا بواتساب
                  </p>
                  <div className={`p-4 bg-white rounded-lg relative ${qrExpired ? 'opacity-50' : ''}`}>
                    <QRCodeSVG value={whatsappQR} size={200} />
                    {qrExpired && (
                      <div className="absolute inset-0 flex items-center justify-center bg-black/50 rounded-lg">
                        <div className="text-center text-white">
                          <Clock className="h-8 w-8 mx-auto mb-2" />
                          <p className="text-sm font-medium">انتهت صلاحية الرمز</p>
                  </div>
                      </div>
                    )}
                  </div>
                  {qrExpired ? (
                    <div className="mt-4 text-center">
                      <p className="text-sm text-amber-400 mb-2">
                        انتهت صلاحية رمز QR. يتم التحديث تلقائياً...
                      </p>
                      <Button
                        size="sm"
                        variant="outline"
                        className="border-green-500/50 text-green-400 hover:bg-green-500/10"
                        onClick={() => {
                          refetchWA();
                          setQrExpired(false);
                        }}
                      >
                        <RefreshCw className="h-4 w-4 ml-1" />
                        تحديث الرمز
                      </Button>
                    </div>
                  ) : (
                    <>
                  <p className="text-xs text-gray-500 mt-4 text-center">
                    افتح واتساب &gt; الإعدادات &gt; الأجهزة المرتبطة &gt; ربط جهاز
                  </p>
                      {qrTimestamp && (
                        <div className="flex items-center gap-1 mt-2 text-xs text-gray-500">
                          <Clock className="h-3 w-3" />
                          <span>يتم تحديث الرمز تلقائياً</span>
                        </div>
                      )}
                    </>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  <p className="text-sm text-gray-400">
                    اربط واتساب الخاص بك لبدء استقبال والرد على الرسائل تلقائياً.
                  </p>
                  <Button
                    className="w-full bg-green-600 hover:bg-green-500"
                    onClick={() => {
                      if (checkSubscriptionForChannel('whatsapp')) {
                        connectWAMutation.mutate();
                      }
                    }}
                    disabled={connectWAMutation.isPending}
                  >
                    {connectWAMutation.isPending ? (
                      <Loader2 className="h-4 w-4 ml-2 animate-spin" />
                    ) : (
                      <Power className="h-4 w-4 ml-2" />
                    )}
                    ربط واتساب
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Facebook Card */}
          <Card className="bg-slate-900/50 border-slate-800">
            <CardHeader className="flex flex-row items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-blue-500/20">
                  <Facebook className="h-6 w-6 text-blue-400" />
                </div>
                <div>
                  <CardTitle className="text-white">فيسبوك ماسنجر</CardTitle>
                  <CardDescription>
                    اربط صفحة فيسبوك الخاصة بك
                  </CardDescription>
                </div>
              </div>
              {fbStatus?.status === 'connected' ? (
                <Badge className="bg-green-500">متصل</Badge>
              ) : (
                <Badge variant="secondary">غير متصل</Badge>
              )}
            </CardHeader>
            <CardContent className="space-y-4">
              {fbLoading ? (
                <div className="flex items-center justify-center py-8">
                  <Loader2 className="h-8 w-8 text-blue-400 animate-spin" />
                </div>
              ) : showPageSelection && pendingPages.length > 0 ? (
                // Page selection after OAuth
                <div className="space-y-4">
                  <div className="p-3 rounded-lg bg-blue-500/10 border border-blue-500/30">
                    <p className="text-sm text-blue-300">
                      تم تسجيل الدخول بنجاح! اختر الصفحة التي تريد ربطها:
                    </p>
                  </div>
                  <div className="space-y-2 max-h-60 overflow-y-auto">
                    {pendingPages.map((page) => (
                      <div 
                        key={page.id} 
                        className="flex flex-col gap-2 p-3 rounded-lg bg-slate-800 hover:bg-slate-700 transition-colors"
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-3">
                            <Facebook className="h-5 w-5 text-blue-400" />
                            <div>
                              <p className="text-sm font-medium text-white">{page.name}</p>
                              <p className="text-xs text-gray-400">المعرف: {page.id}</p>
                            </div>
                          </div>
                          <Button
                            size="sm"
                            className="bg-blue-600 hover:bg-blue-500"
                            onClick={() => selectPageMutation.mutate(page.id)}
                            disabled={selectPageMutation.isPending}
                          >
                            {selectPageMutation.isPending ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              'ربط'
                            )}
                          </Button>
                        </div>
                        {/* Instagram Account Info */}
                        {page.instagram && (
                          <div className={`flex items-center gap-2 p-2 rounded-md ${
                            page.instagram.linked 
                              ? 'bg-gradient-to-r from-purple-500/20 to-pink-500/20 border border-purple-500/30' 
                              : 'bg-slate-700/50 border border-slate-600'
                          }`}>
                            {page.instagram.linked ? (
                              <>
                                <div className="flex items-center gap-2 flex-1">
                                  <div className="w-6 h-6 rounded-full bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center">
                                    <span className="text-white text-xs font-bold">IG</span>
                                  </div>
                                  <div className="flex-1">
                                    <p className="text-xs font-medium text-white">
                                      Instagram: @{page.instagram.username || 'متصل'}
                                    </p>
                                    {page.instagram.name && (
                                      <p className="text-xs text-gray-400">{page.instagram.name}</p>
                                    )}
                                  </div>
                                </div>
                                <Badge className="bg-purple-500/20 text-purple-300 border-purple-500/30 text-xs">
                                  متصل
                                </Badge>
                              </>
                            ) : (
                              <div className="flex items-center gap-2 flex-1">
                                <div className="w-6 h-6 rounded-full bg-slate-600 flex items-center justify-center">
                                  <span className="text-gray-400 text-xs">IG</span>
                                </div>
                                <p className="text-xs text-gray-400">لا يوجد حساب Instagram مرتبط</p>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                  <Button 
                    variant="outline" 
                    className="w-full border-slate-700"
                    onClick={() => { setShowPageSelection(false); setPendingPages([]); }}
                  >
                    إلغاء
                  </Button>
                </div>
              ) : showFbSettings && fbPages.length > 0 ? (
                <div className="space-y-4">
                  <p className="text-sm text-gray-400">
                    اختر الصفحة التي تريد ربطها:
                  </p>
                  <div className="space-y-2 max-h-60 overflow-y-auto">
                    {fbPages.map((page) => (
                      <div 
                        key={page.id} 
                        className="flex items-center justify-between p-3 rounded-lg bg-slate-800 hover:bg-slate-700 transition-colors"
                      >
                        <div className="flex items-center gap-3">
                          <Facebook className="h-5 w-5 text-blue-400" />
                          <div>
                            <p className="text-sm font-medium text-white">{page.name}</p>
                            <p className="text-xs text-gray-400">المعرف: {page.id}</p>
                          </div>
                        </div>
                        <Button
                          size="sm"
                          className="bg-blue-600 hover:bg-blue-500"
                          onClick={() => handleConnectPage(page)}
                          disabled={connectFbMutation.isPending}
                        >
                          {connectFbMutation.isPending ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            'ربط'
                          )}
                        </Button>
                      </div>
                    ))}
                  </div>
                  <Button 
                    variant="outline" 
                    className="w-full border-slate-700"
                    onClick={() => { setShowFbSettings(false); setFbPages([]); }}
                  >
                    إلغاء
                  </Button>
                </div>
              ) : fbStatus?.status === 'connected' ? (
                <div className="space-y-4">
                  <div className="flex items-center gap-3 p-4 rounded-lg bg-blue-500/10">
                    <CheckCircle2 className="h-6 w-6 text-blue-400" />
                    <div>
                      <p className="text-sm font-medium text-white">
                        {fbStatus.name || 'الصفحة متصلة'}
                      </p>
                      <p className="text-xs text-gray-400">
                        معرف الصفحة: {fbStatus.pageId}
                      </p>
                    </div>
                  </div>
                  
                  {/* Bot Toggle Button for Facebook */}
                  <div className="flex items-center justify-between p-4 rounded-lg bg-slate-800/50 border border-slate-700">
                    <div className="flex items-center gap-3">
                      {botStatus?.botEnabled ? (
                        <Power className="h-5 w-5 text-green-400" />
                      ) : (
                        <PowerOff className="h-5 w-5 text-gray-400" />
                      )}
                      <div>
                        <p className="text-sm font-medium text-white">
                          {botStatus?.botEnabled ? 'البوت يعمل' : 'البوت متوقف'}
                        </p>
                        <p className="text-xs text-gray-400">
                          {botStatus?.botEnabled 
                            ? 'سيرد على الرسائل تلقائياً' 
                            : 'لن يرد على الرسائل حتى يتم تشغيله'}
                        </p>
                      </div>
                    </div>
                    <Button
                      variant={botStatus?.botEnabled ? 'outline' : 'default'}
                      size="sm"
                      onClick={() => toggleBotMutation.mutate()}
                      disabled={toggleBotMutation.isPending || botLoading}
                      className={botStatus?.botEnabled 
                        ? 'border-orange-500/50 text-orange-400 hover:bg-orange-500/10' 
                        : 'bg-green-600 hover:bg-green-500'}
                    >
                      {toggleBotMutation.isPending ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : botStatus?.botEnabled ? (
                        <>
                          <PowerOff className="h-4 w-4 ml-1" />
                          إيقاف
                        </>
                      ) : (
                        <>
                          <Power className="h-4 w-4 ml-1" />
                          تشغيل
                        </>
                      )}
                    </Button>
                  </div>
                  
                  <Button 
                    variant="destructive" 
                    className="w-full"
                    onClick={() => disconnectFbMutation.mutate()}
                    disabled={disconnectFbMutation.isPending}
                  >
                    {disconnectFbMutation.isPending ? (
                      <Loader2 className="h-4 w-4 ml-2 animate-spin" />
                    ) : (
                      <PowerOff className="h-4 w-4 ml-2" />
                    )}
                    إلغاء الربط
                  </Button>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Contact Note for Facebook Connection */}
                  <div className="p-4 rounded-lg bg-amber-500/10 border border-amber-500/30">
                    <div className="flex items-start gap-3">
                      <AlertCircle className="h-5 w-5 text-amber-400 mt-0.5 flex-shrink-0" />
                      <div className="flex-1">
                        <p className="text-sm font-medium text-amber-200 mb-1">
                          ملاحظة مهمة: لربط فيسبوك
                        </p>
                        <p className="text-xs text-amber-200/80">
                          يرجى التواصل معنا على رقم <a href="https://wa.me/20120151582" target="_blank" rel="noopener noreferrer" className="text-amber-300 hover:text-amber-200 underline font-medium">+20 120 151 1582</a> عبر واتساب أو اتصال لنقوم بربط فيسبوك لك.
                        </p>
                      </div>
                    </div>
                  </div>

                  <p className="text-sm text-gray-400">
                    اربط صفحة فيسبوك لاستقبال والرد على رسائل Messenger تلقائياً.
                  </p>

                  {/* Auto Connect Button - Primary Option */}
                  <div className="p-4 rounded-lg bg-gradient-to-r from-blue-600/20 to-blue-400/20 border border-blue-500/30 space-y-3">
                    <div className="flex items-center gap-2 text-blue-400">
                      <CheckCircle2 className="h-5 w-5" />
                      <span className="font-medium">ربط سريع (موصى به)</span>
                    </div>
                    <p className="text-sm text-gray-400">
                      اربط صفحتك تلقائياً من خلال تطبيق المنصة الأساسي بضغطة واحدة.
                    </p>
                    <Button
                      className="w-full bg-blue-600 hover:bg-blue-500 text-white"
                      onClick={handleAutoFacebookConnect}
                      disabled={autoConnecting}
                    >
                      {autoConnecting ? (
                        <Loader2 className="h-4 w-4 ml-2 animate-spin" />
                      ) : (
                        <Facebook className="h-4 w-4 ml-2" />
                      )}
                      ربط فيسبوك أوتوماتيك
                    </Button>
                    <p className="text-xs text-gray-500 text-center">
                      سيتم فتح نافذة منبثقة لتسجيل الدخول واختيار الصفحة
                    </p>
                  </div>

                  {/* Important: OAuth Redirect URI Note */}
                  <div className="p-3 rounded-lg bg-blue-500/10 border border-blue-500/30">
                    <p className="text-sm font-medium text-blue-300 mb-2">
                      ⚠️ ملاحظة مهمة قبل الربط:
                    </p>
                    <p className="text-xs text-blue-200/80 mb-2">
                      تأكد من إضافة عنوان URL التالي في إعدادات تطبيق Facebook:
                    </p>
                    <code className="block text-xs bg-slate-800/50 p-2 rounded border border-blue-500/30 text-blue-200 break-all mb-2">
                      https://workflow.anmka.com/chatbot-api/api/v1/channels/facebook/oauth/callback
                    </code>
                    <p className="text-xs text-blue-200/70">
                      📍 <strong>المكان:</strong> Meta Developers → Settings → Basic → Valid OAuth Redirect URIs
                    </p>
                  </div>

                  <div className="relative">
                    <div className="absolute inset-0 flex items-center">
                      <span className="w-full border-t border-slate-700" />
                    </div>
                    <div className="relative flex justify-center text-xs uppercase">
                      <span className="bg-slate-900 px-2 text-gray-500">أو</span>
                    </div>
                  </div>
                  
                  {/* Webhook Settings Card */}
                  <div className="p-4 rounded-lg bg-slate-800/50 border border-slate-700 space-y-4">
                    <div className="flex items-center gap-2 text-blue-400">
                      <Info className="h-4 w-4" />
                      <span className="text-sm font-medium">إعدادات Webhook لتطبيقك</span>
                    </div>
                    
                    <div className="space-y-3">
                      <div className="space-y-2">
                        <Label className="text-gray-400 text-xs">Callback URL (Webhook URL)</Label>
                        <div className="flex items-center gap-2">
                          <Input
                            value={WEBHOOK_URL}
                            readOnly
                            className="bg-slate-900 border-slate-600 text-white text-xs font-mono"
                          />
                  <Button 
                            size="sm"
                            variant="outline"
                            className="border-slate-600 shrink-0"
                            onClick={() => copyToClipboard(WEBHOOK_URL, 'webhook')}
                          >
                            {copiedWebhook ? <Check className="h-4 w-4 text-green-400" /> : <Copy className="h-4 w-4" />}
                  </Button>
                        </div>
                      </div>
                      
                      <div className="space-y-2">
                        <Label className="text-gray-400 text-xs">Verify Token</Label>
                        <div className="flex items-center gap-2">
                          <Input
                            value={DEFAULT_VERIFY_TOKEN}
                            readOnly
                            className="bg-slate-900 border-slate-600 text-white text-xs font-mono"
                          />
                          <Button
                            size="sm"
                            variant="outline"
                            className="border-slate-600 shrink-0"
                            onClick={() => copyToClipboard(DEFAULT_VERIFY_TOKEN, 'verifyToken')}
                          >
                            {copiedVerifyToken ? <Check className="h-4 w-4 text-green-400" /> : <Copy className="h-4 w-4" />}
                          </Button>
                        </div>
                      </div>
                    </div>
                    
                    <div className="text-xs text-gray-500 space-y-1 pt-2 border-t border-slate-700">
                      <p className="font-medium text-gray-400">خطوات الإعداد:</p>
                      <ol className="list-decimal list-inside space-y-1 mr-2">
                        <li>اذهب إلى <a href="https://developers.facebook.com/apps" target="_blank" rel="noopener noreferrer" className="text-blue-400 hover:underline">Meta Developers</a></li>
                        <li>افتح تطبيقك أو أنشئ تطبيق جديد</li>
                        <li>اذهب إلى Messenger &gt; Settings</li>
                        <li>في قسم Webhooks، اضغط "Add Callback URL"</li>
                        <li>الصق الـ Callback URL و Verify Token أعلاه</li>
                        <li>اختر الأحداث: messages, messaging_postbacks</li>
                        <li>اربط الصفحة بالتطبيق وأعطه صلاحيات</li>
                      </ol>
                    </div>
                  </div>

                  {/* App Settings Required for Live Mode */}
                  <div className="p-4 rounded-lg bg-purple-500/10 border border-purple-500/30 space-y-4">
                    <div className="flex items-center gap-2 text-purple-400">
                      <Settings className="h-4 w-4" />
                      <span className="text-sm font-medium">إعدادات التطبيق المطلوبة (App Settings)</span>
                    </div>
                    
                    <p className="text-xs text-gray-400">
                      هذه الإعدادات مطلوبة في صفحة Settings &gt; Basic لتفعيل التطبيق (Live Mode)
                    </p>
                    
                    <div className="space-y-3">
                      {/* App Domains */}
                      <div className="space-y-1">
                        <Label className="text-gray-400 text-xs">App Domains</Label>
                        <div className="flex items-center gap-2">
                          <Input
                            value={APP_DOMAIN}
                            readOnly
                            className="bg-slate-900 border-slate-600 text-white text-xs font-mono"
                          />
                          <Button
                            size="sm"
                            variant="outline"
                            className="border-slate-600 shrink-0"
                            onClick={() => copyField(APP_DOMAIN, 'domain')}
                          >
                            {copiedField === 'domain' ? <Check className="h-4 w-4 text-green-400" /> : <Copy className="h-4 w-4" />}
                          </Button>
                        </div>
                      </div>

                      {/* Privacy Policy URL */}
                      <div className="space-y-1">
                        <Label className="text-gray-400 text-xs">Privacy Policy URL</Label>
                        <div className="flex items-center gap-2">
                          <Input
                            value={PRIVACY_POLICY_URL}
                            readOnly
                            className="bg-slate-900 border-slate-600 text-white text-xs font-mono"
                          />
                          <Button
                            size="sm"
                            variant="outline"
                            className="border-slate-600 shrink-0"
                            onClick={() => copyField(PRIVACY_POLICY_URL, 'privacy')}
                          >
                            {copiedField === 'privacy' ? <Check className="h-4 w-4 text-green-400" /> : <Copy className="h-4 w-4" />}
                          </Button>
                        </div>
                      </div>

                      {/* Terms of Service URL */}
                      <div className="space-y-1">
                        <Label className="text-gray-400 text-xs">Terms of Service URL</Label>
                        <div className="flex items-center gap-2">
                          <Input
                            value={TERMS_OF_SERVICE_URL}
                            readOnly
                            className="bg-slate-900 border-slate-600 text-white text-xs font-mono"
                          />
                          <Button
                            size="sm"
                            variant="outline"
                            className="border-slate-600 shrink-0"
                            onClick={() => copyField(TERMS_OF_SERVICE_URL, 'terms')}
                          >
                            {copiedField === 'terms' ? <Check className="h-4 w-4 text-green-400" /> : <Copy className="h-4 w-4" />}
                          </Button>
                        </div>
                      </div>

                      {/* Data Deletion URL */}
                      <div className="space-y-1">
                        <Label className="text-gray-400 text-xs">User Data Deletion Instructions URL</Label>
                        <div className="flex items-center gap-2">
                          <Input
                            value={DATA_DELETION_URL}
                            readOnly
                            className="bg-slate-900 border-slate-600 text-white text-xs font-mono"
                          />
                          <Button
                            size="sm"
                            variant="outline"
                            className="border-slate-600 shrink-0"
                            onClick={() => copyField(DATA_DELETION_URL, 'deletion')}
                          >
                            {copiedField === 'deletion' ? <Check className="h-4 w-4 text-green-400" /> : <Copy className="h-4 w-4" />}
                          </Button>
                        </div>
                      </div>
                    </div>

                    <div className="text-xs text-gray-500 pt-2 border-t border-slate-700">
                      <p className="font-medium text-gray-400 mb-1">أين تضع هذه الإعدادات:</p>
                      <ol className="list-decimal list-inside space-y-1 mr-2">
                        <li>اذهب إلى تطبيقك في Meta Developers</li>
                        <li>اذهب إلى <span className="text-purple-400">Settings &gt; Basic</span></li>
                        <li>أضف App Domains في الحقل المخصص</li>
                        <li>أضف Privacy Policy URL</li>
                        <li>أضف Terms of Service URL</li>
                        <li>في قسم <span className="text-purple-400">Data Deletion</span>، اختر "Data Deletion Instructions URL" والصق الرابط</li>
                        <li>اضغط Save Changes</li>
                      </ol>
                    </div>
                  </div>

                  {/* Custom App Settings Toggle */}
                  <Button 
                    variant="ghost" 
                    size="sm"
                    className="w-full text-gray-400 hover:text-white border border-dashed border-slate-700"
                    onClick={() => setShowCustomAppSettings(!showCustomAppSettings)}
                  >
                    <Settings className="h-4 w-4 ml-2" />
                    {showCustomAppSettings ? 'إخفاء' : 'إعدادات تطبيقك المخصص (اختياري)'}
                  </Button>

                  {showCustomAppSettings && (
                    <div className="p-4 rounded-lg bg-amber-500/10 border border-amber-500/30 space-y-3">
                      <div className="flex items-start gap-2">
                        <AlertCircle className="h-4 w-4 text-amber-400 mt-0.5 shrink-0" />
                        <p className="text-xs text-amber-300">
                          إذا كنت تريد استخدام تطبيق فيسبوك خاص بك، أدخل بياناته هنا. هذا يتيح لك التحكم الكامل في التطبيق.
                        </p>
                      </div>
                      
                      <div className="space-y-2">
                        <Label className="text-gray-400 text-xs">App ID</Label>
                        <Input
                          value={customAppId}
                          onChange={(e) => setCustomAppId(e.target.value)}
                          placeholder="123456789012345"
                          className="bg-slate-800 border-slate-700 text-white text-sm"
                        />
                      </div>
                      
                      <div className="space-y-2">
                        <Label className="text-gray-400 text-xs">App Secret</Label>
                        <Input
                          type="password"
                          value={customAppSecret}
                          onChange={(e) => setCustomAppSecret(e.target.value)}
                          placeholder="••••••••••••••••"
                          className="bg-slate-800 border-slate-700 text-white text-sm"
                        />
                      </div>
                    </div>
                  )}
                  
                  {/* Manual Token Input */}
                  <div className="pt-4 border-t border-slate-700">
                    <Button 
                      variant="ghost" 
                      size="sm"
                      className="w-full text-gray-400 hover:text-white"
                      onClick={() => setShowFbSettings(!showFbSettings)}
                    >
                      <Settings className="h-4 w-4 ml-2" />
                      {showFbSettings ? 'إخفاء الإعداد اليدوي' : 'إعداد يدوي (Page Access Token)'}
                    </Button>
                    
                    {showFbSettings && fbPages.length === 0 && (
                      <div className="mt-4 space-y-3">
                        <div className="space-y-2">
                          <Label className="text-gray-400">رمز الوصول للصفحة (Page Access Token)</Label>
                          <Input
                            value={fbAccessToken}
                            onChange={(e) => setFbAccessToken(e.target.value)}
                            placeholder="EAAxxxxxxx..."
                            className="bg-slate-800 border-slate-700 text-white"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label className="text-gray-400">معرف الصفحة (Page ID)</Label>
                          <Input
                            value={fbPageId}
                            onChange={(e) => setFbPageId(e.target.value)}
                            placeholder="123456789..."
                            className="bg-slate-800 border-slate-700 text-white"
                          />
                        </div>
                        <Button
                          className="w-full bg-blue-600 hover:bg-blue-500"
                          onClick={() => connectFbMutation.mutate({ 
                            accessToken: fbAccessToken, 
                            pageId: fbPageId,
                            appId: customAppId || undefined,
                            appSecret: customAppSecret || undefined
                          })}
                          disabled={!fbAccessToken || !fbPageId || connectFbMutation.isPending}
                        >
                          {connectFbMutation.isPending ? (
                            <Loader2 className="h-4 w-4 ml-2 animate-spin" />
                          ) : null}
                          ربط الصفحة
                        </Button>
                        <div className="flex flex-col gap-2 text-xs text-gray-500">
                        <a 
                          href="https://developers.facebook.com/tools/explorer/"
                          target="_blank"
                          rel="noopener noreferrer"
                            className="flex items-center justify-center gap-1 text-blue-400 hover:text-blue-300"
                        >
                            Graph API Explorer (للحصول على الرمز)
                          <ExternalLink className="h-3 w-3" />
                        </a>
                          <p className="text-center">
                            اختر صلاحيات: pages_messaging, pages_show_list, pages_manage_metadata
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Instagram Card - قريباً */}
          <Card className="bg-slate-900/50 border-slate-800">
            <CardHeader className="flex flex-row items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-gradient-to-br from-purple-500/20 to-pink-500/20">
                  <Instagram className="h-6 w-6 text-pink-400" />
                </div>
                <div>
                  <CardTitle className="text-white">انستجرام</CardTitle>
                  <CardDescription>
                    قريباً
                  </CardDescription>
                </div>
              </div>
              <Badge variant="secondary" className="bg-amber-500/20 text-amber-400 border-amber-500/40">
                قريباً
              </Badge>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-gray-400 text-center py-6">
                اربط حساب انستجرام Business الخاص بك — قريباً
              </p>
            </CardContent>
          </Card>

          {/* Telegram Card */}
          <Card className="bg-slate-900/50 border-slate-800">
            <CardHeader className="flex flex-row items-center justify-between">
              <div className="flex items-center gap-4">
                <div className="p-2 rounded-lg bg-gradient-to-br from-blue-500/20 to-cyan-500/20">
                  <Send className="h-6 w-6 text-blue-400" />
                </div>
                <div>
                  <CardTitle className="text-white">Telegram</CardTitle>
                  <CardDescription>
                    اربط بوت Telegram الخاص بك
                  </CardDescription>
                </div>
              </div>
              {tgStatus?.connected ? (
                <Badge className="bg-green-500">متصل</Badge>
              ) : (
                <Badge variant="secondary">غير متصل</Badge>
              )}
            </CardHeader>
            <CardContent className="space-y-4">
              {tgLoading ? (
                <div className="flex items-center justify-center py-8">
                  <Loader2 className="h-8 w-8 text-blue-400 animate-spin" />
                </div>
              ) : tgStatus?.connected ? (
                <div className="space-y-4">
                  <div className="flex items-center gap-3 p-4 rounded-lg bg-gradient-to-r from-blue-500/10 to-cyan-500/10">
                    <CheckCircle2 className="h-6 w-6 text-blue-400" />
                    <div>
                      <p className="text-sm font-medium text-white">
                        @{tgStatus.botUsername || 'البوت متصل'}
                      </p>
                      <p className="text-xs text-gray-400">
                        البوت جاهز لاستقبال الرسائل
                      </p>
                    </div>
                  </div>
                  <Button 
                    variant="destructive" 
                    className="w-full"
                    onClick={() => disconnectTgMutation.mutate()}
                    disabled={disconnectTgMutation.isPending}
                  >
                    {disconnectTgMutation.isPending ? (
                      <Loader2 className="h-4 w-4 ml-2 animate-spin" />
                    ) : (
                      <PowerOff className="h-4 w-4 ml-2" />
                    )}
                    إلغاء الربط
                  </Button>
                </div>
              ) : (
                <div className="space-y-4">
                  <p className="text-sm text-gray-400">
                    اربط بوت Telegram لاستقبال والرد على الرسائل تلقائياً. يدعم الصور والصوت والوسائط.
                  </p>
                  
                  <div className="space-y-3">
                    <Button 
                      variant="ghost" 
                      size="sm"
                      className="w-full text-gray-400 hover:text-white border border-slate-700"
                      onClick={() => setShowTgSettings(!showTgSettings)}
                    >
                      <Settings className="h-4 w-4 ml-2" />
                      {showTgSettings ? 'إخفاء الإعدادات' : 'إعداد الربط'}
                    </Button>
                    
                    {showTgSettings && (
                      <div className="mt-4 space-y-3 p-4 rounded-lg bg-slate-800/50">
                        <div className="space-y-2">
                          <Label className="text-gray-400">Bot Token</Label>
                          <Input
                            value={tgBotToken}
                            onChange={(e) => setTgBotToken(e.target.value)}
                            placeholder="1234567890:ABCdefGHIjklMNOpqrsTUVwxyz"
                            className="bg-slate-800 border-slate-700 text-white"
                          />
                          <p className="text-xs text-gray-500">
                            احصل على Bot Token من @BotFather في Telegram
                          </p>
                        </div>
                        <Button
                          className="w-full bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-500 hover:to-cyan-500"
                          onClick={() => connectTgMutation.mutate({ botToken: tgBotToken })}
                          disabled={!tgBotToken || connectTgMutation.isPending}
                        >
                          {connectTgMutation.isPending ? (
                            <Loader2 className="h-4 w-4 ml-2 animate-spin" />
                          ) : (
                            <Power className="h-4 w-4 ml-2" />
                          )}
                          ربط Telegram
                        </Button>
                        <div className="text-xs text-gray-500 space-y-1 pt-2 border-t border-slate-700">
                          <p className="font-medium text-gray-400">خطوات الربط:</p>
                          <ol className="list-decimal list-inside space-y-1 mr-2">
                            <li>افتح Telegram وابحث عن @BotFather</li>
                            <li>أرسل /newbot لإنشاء بوت جديد</li>
                            <li>اتبع التعليمات لإعطاء البوت اسم</li>
                            <li>انسخ Bot Token الذي سيعطيه لك BotFather</li>
                            <li>الصق Token في الحقل أعلاه واضغط ربط</li>
                          </ol>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Integration Tips */}
        <Card className="bg-slate-900/50 border-slate-800">
          <CardHeader>
            <CardTitle className="text-white">نصائح التكامل</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid md:grid-cols-3 gap-6">
              <div className="space-y-2">
                <h4 className="font-medium text-white">واتساب</h4>
                <ul className="text-sm text-gray-400 space-y-1 list-disc list-inside">
                  <li>أبقِ هاتفك متصلاً بالإنترنت</li>
                  <li>يجب أن يبقى واتساب نشطاً على هاتفك</li>
                  <li>قد ينقطع الاتصال إذا تم إيقاف الهاتف</li>
                  <li>أعد الاتصال بمسح رمز QR مرة أخرى</li>
                </ul>
              </div>
              <div className="space-y-2">
                <h4 className="font-medium text-white">فيسبوك ماسنجر</h4>
                <ul className="text-sm text-gray-400 space-y-1 list-disc list-inside">
                  <li>يتطلب صفحة فيسبوك تجارية</li>
                  <li>يجب أن تكون مديراً للصفحة</li>
                  <li>الاتصال دائم بمجرد الإعداد</li>
                  <li>راجع سياسات المراسلة في فيسبوك</li>
                </ul>
              </div>
              <div className="space-y-2">
                <h4 className="font-medium text-white">انستجرام</h4>
                <ul className="text-sm text-gray-400 space-y-1 list-disc list-inside">
                  <li>يتطلب حساب انستجرام Business</li>
                  <li>يجب ربطه بصفحة فيسبوك</li>
                  <li>يدعم الرد على رسائل DM</li>
                  <li>يتطلب Facebook Graph API</li>
                </ul>
              </div>
              <div className="space-y-2">
                <h4 className="font-medium text-white">Telegram</h4>
                <ul className="text-sm text-gray-400 space-y-1 list-disc list-inside">
                  <li>يدعم الصور والصوت والفيديو</li>
                  <li>تحليل الصور والصوت تلقائياً</li>
                  <li>إرسال الصور والوسائط</li>
                  <li>اتصال دائم عبر Webhook</li>
                </ul>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Subscription Popup - لا يظهر للسوبر أدمن */}
      {!isSuperAdmin && (
        <SubscriptionPopup 
          isOpen={showSubscriptionPopup} 
          onClose={() => setShowSubscriptionPopup(false)}
          trigger={subscriptionTrigger}
        />
      )}
    </div>
  );
}

export default function ChannelsPage() {
  return (
    <SetupBlocker requireKnowledgeBase={true}>
      <ChannelsContent />
    </SetupBlocker>
  );
}
