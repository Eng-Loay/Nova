'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import Link from 'next/link';
import { useAuthStore } from '@/stores/auth.store';
import api, { authApi } from '@/lib/api';
import { PhoneOff, Mic, MicOff, Loader2, LogIn, ShoppingBag } from 'lucide-react';
import { VoiceOrbVisual } from '@/components/ai-call/voice-orb-visual';
import {
  VoiceOrderConfirmModal,
  type VoiceOrderPreview,
} from '@/components/ai-call/voice-order-confirm-modal';
import { cn } from '@/lib/utils';

const BASE_PATH = '/saas-chatbot';
const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5055';

interface VoiceOrderSummary {
  orderNumber: string;
  total: number;
  messageAr: string;
}

interface RealtimeEvent {
  type: string;
  error?: { message?: string };
  call_id?: string;
  name?: string;
  arguments?: string;
  transcript?: string;
  item?: {
    type?: string;
    call_id?: string;
    name?: string;
    arguments?: string;
  };
}

function resolveProductImage(image?: string | null): string | null {
  if (!image) return null;
  if (image.startsWith('http')) return image;
  if (image.startsWith('/uploads') || image.startsWith('/api')) {
    return `${API_URL}${image}`;
  }
  return `${API_URL}/uploads/products/${image}`;
}

function resolveCompanyLogo(logo?: string | null): string | null {
  if (!logo) return null;
  if (logo.startsWith('http')) return logo;
  if (logo.startsWith('/uploads') || logo.startsWith('/api')) {
    return `${API_URL}${logo}`;
  }
  if (logo.startsWith('/')) {
    return `${BASE_PATH}${logo}`;
  }
  return logo;
}

function sendFunctionResult(dc: RTCDataChannel, callId: string, output: unknown) {
  dc.send(
    JSON.stringify({
      type: 'conversation.item.create',
      item: {
        type: 'function_call_output',
        call_id: callId,
        output: typeof output === 'string' ? output : JSON.stringify(output),
      },
    })
  );
  dc.send(JSON.stringify({ type: 'response.create' }));
}

type CallStatus =
  | 'idle'
  | 'listening-wake'
  | 'requesting-mic'
  | 'connecting'
  | 'connected'
  | 'ai-speaking'
  | 'user-speaking'
  | 'ended'
  | 'error';

const NOVA_WAKE_PATTERN =
  /(?:يا\s*)?(?:نوفا|nova|nouva|nufa|nufah)|(?:hey\s*)?nova|(?:call\s*)?nova/i;

/** تأكيد/إلغاء الطلب من الشاشة صوتياً أثناء ظهور الـ popup */
const ORDER_VOICE_CONFIRM_PATTERN =
  /(?:أ?كد|اكد|تاكيد|تأكيد|تاكد|تأكد|نأكد|نعم|موافق|تمام|أ?يو[ah]?|ايو[ah]?|yes|confirm|okay|ok)/i;
const ORDER_VOICE_CANCEL_PATTERN =
  /(?:إ?لغ(?:ي|اء)?|الغ(?:ي|اء)?|لا\s*شكر|cancel|no\b)/i;

function transcriptMatchesOrderConfirm(transcript: string): boolean {
  const normalized = normalizeTranscript(transcript);
  if (!normalized || normalized.length > 80) return false;
  return ORDER_VOICE_CONFIRM_PATTERN.test(normalized);
}

function transcriptMatchesOrderCancel(transcript: string): boolean {
  const normalized = normalizeTranscript(transcript);
  if (!normalized || normalized.length > 80) return false;
  return ORDER_VOICE_CANCEL_PATTERN.test(normalized);
}

function normalizeTranscript(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[^\w\s\u0600-\u06FF]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function transcriptMatchesWakeWord(transcript: string): boolean {
  const normalized = normalizeTranscript(transcript);
  if (NOVA_WAKE_PATTERN.test(normalized)) return true;
  // Google Speech often returns partial / latinized forms
  if (/نوف|nova|nouva|nufa|no+va|نوfa/i.test(normalized)) return true;
  if (normalized.includes('نوف') && normalized.length <= 40) return true;
  return false;
}

function sanitizeClientError(message: string): string {
  if (!message) return 'حدث خطأ غير متوقع';
  if (/network error|err_connection_refused|failed to fetch/i.test(message)) {
    return 'الخادم غير شغّال. من مجلد backend شغّل: npm run dev:embedded';
  }
  if (/incorrect api key|invalid api key|invalid_api_key/i.test(message)) {
    return 'مفتاح OpenAI API غير صحيح. حدّث المفتاح في backend/.env أو إعدادات الشركة.';
  }
  if (/failed to fetch|typeerror.*fetch/i.test(message)) {
    return 'تعذّر الاتصال. حدّث الصفحة (Ctrl+Shift+R) وتأكد أن الـ backend يعمل على المنفذ 5055.';
  }
  if (/authentication required|invalid or expired token|unauthorized/i.test(message)) {
    return 'انتهت جلسة تسجيل الدخول. سجّل الدخول مرة أخرى.';
  }
  if (/timeout|504|timed out|مهلة/i.test(message)) {
    return 'انتهت مهلة الاتصال بـ OpenAI. تحقق من الإنترنت أو VPN وحاول مرة أخرى.';
  }
  if (/failed to parse offer|unmarshal sdp/i.test(message)) {
    return 'فشل تجهيز اتصال الصوت. حدّث الصفحة (Ctrl+Shift+R) وجرّب مرة أخرى.';
  }
  return message.replace(/sk-[a-zA-Z0-9_-]+/g, '[API_KEY]');
}

function isNetworkFailure(err: unknown): boolean {
  const axiosErr = err as { code?: string; message?: string; response?: unknown };
  return !axiosErr.response || axiosErr.code === 'ERR_NETWORK';
}

function extractCallErrorMessage(err: unknown): string {
  const axiosErr = err as { response?: { data?: { error?: { message?: string } } } };
  if (axiosErr.response?.data?.error?.message) {
    return axiosErr.response.data.error.message;
  }
  if (err instanceof Error && err.message.trim()) {
    return err.message;
  }
  return 'فشل الاتصال بخادم الذكاء الاصطناعي.';
}

function isValidSdpOffer(sdp: string): boolean {
  return sdp.includes('v=0') && sdp.includes('m=audio') && sdp.length >= 100;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<{ 0: { transcript: string } }>;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives?: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onstart?: (() => void) | null;
  onaudiostart?: (() => void) | null;
  onsoundstart?: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60).toString().padStart(2, '0');
  const s = (seconds % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

function getOrbMode(
  user: unknown,
  status: CallStatus,
  isAISpeaking: boolean,
  wakeListening: boolean
): 'idle' | 'active' | 'speaking' | 'listening' {
  if (!user) return 'idle';
  if (isAISpeaking || status === 'ai-speaking') return 'speaking';
  if (status === 'user-speaking') return 'listening';
  if (
    status === 'connected' ||
    status === 'connecting' ||
    status === 'requesting-mic' ||
    status === 'listening-wake' ||
    wakeListening
  ) {
    return status === 'listening-wake' || wakeListening ? 'listening' : 'active';
  }
  return 'idle';
}

export default function AICallPage() {
  const { user, logout, setUser, setToken } = useAuthStore();
  const [mounted, setMounted] = useState(false);
  const [authReady, setAuthReady] = useState(false);

  const [status, setStatus] = useState<CallStatus>('idle');
  const [isMuted, setIsMuted] = useState(false);
  const [duration, setDuration] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');
  const [botName] = useState('Nova');
  const [isAISpeaking, setIsAISpeaking] = useState(false);
  const [wakeSupported, setWakeSupported] = useState(true);
  const [wakeListening, setWakeListening] = useState(false);
  const [micArmed, setMicArmed] = useState(false);
  const [speechActive, setSpeechActive] = useState(false);
  const [heardPreview, setHeardPreview] = useState('');
  const [wakeHint, setWakeHint] = useState('');
  const [soundDetected, setSoundDetected] = useState(false);
  const [lastOrder, setLastOrder] = useState<VoiceOrderSummary | null>(null);
  const [pendingOrderPreview, setPendingOrderPreview] = useState<VoiceOrderPreview | null>(null);
  const [orderConfirming, setOrderConfirming] = useState(false);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const micTrackRef = useRef<MediaStreamTrack | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const dcRef = useRef<RTCDataChannel | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const wakeListeningRef = useRef(false);
  const startingCallRef = useRef(false);
  const connectInProgressRef = useRef(false);
  const startCallRef = useRef<(() => Promise<void>) | null>(null);
  const wakeListenStartedAtRef = useRef<number | null>(null);
  const noSpeechHintTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const processedCallsRef = useRef<Set<string>>(new Set());
  const pendingOrderRef = useRef<{ callId: string; args: Record<string, unknown> } | null>(null);
  const pendingOrderPreviewRef = useRef<VoiceOrderPreview | null>(null);
  const orderConfirmingRef = useRef(false);
  const statusRef = useRef<CallStatus>('idle');
  const popupShownAtRef = useRef(0);
  const inflightFunctionCallsRef = useRef<Set<string>>(new Set());
  const handleOrderConfirmRef = useRef<() => void>(() => {});
  const handleOrderCancelRef = useRef<() => void>(() => {});

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!mounted) return;

    const verifyAuth = async () => {
      const storedToken = localStorage.getItem('accessToken');

      if (!storedToken) {
        logout();
        setAuthReady(true);
        return;
      }

      try {
        const response = await authApi.getProfile();
        setUser(response.data.data);
        setToken(storedToken);
      } catch (err) {
        if (isNetworkFailure(err)) {
          setErrorMsg(
            'الخادم غير شغّال. من مجلد backend شغّل: npm run dev:embedded'
          );
        }
        // Keep cached session on network blip — do not force logout
      } finally {
        setAuthReady(true);
      }
    };

    void verifyAuth();
  }, [mounted, logout, setUser, setToken]);

  useEffect(() => {
    if (status === 'connected' || status === 'ai-speaking' || status === 'user-speaking') {
      timerRef.current = setInterval(() => setDuration((d) => d + 1), 1000);
    } else {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      if (status === 'idle' || status === 'ended' || status === 'error') {
        setDuration(0);
      }
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [status]);

  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  const closeOrderModal = useCallback(() => {
    setPendingOrderPreview(null);
    setOrderConfirming(false);
    pendingOrderRef.current = null;
  }, []);

  const notifyAiInCall = useCallback((text: string) => {
    const dc = dcRef.current;
    if (!dc || dc.readyState !== 'open') return;
    dc.send(
      JSON.stringify({
        type: 'conversation.item.create',
        item: {
          type: 'message',
          role: 'user',
          content: [{ type: 'input_text', text }],
        },
      })
    );
    dc.send(JSON.stringify({ type: 'response.create' }));
  }, []);

  const handleOrderCancel = useCallback(() => {
    notifyAiInCall('العميل ألغى الطلب من الشاشة. اسأله إن كان يريد تعديل الطلب أو إلغاءه.');
    closeOrderModal();
  }, [notifyAiInCall, closeOrderModal]);

  const handleOrderConfirm = useCallback(async () => {
    const pending = pendingOrderRef.current;
    const preview = pendingOrderPreviewRef.current;
    if (!pending || !preview || orderConfirmingRef.current) return;

    orderConfirmingRef.current = true;
    setOrderConfirming(true);

    const orderPayload = {
      ...pending.args,
      orderNumber: preview.orderNumber,
    };

    // إغلاق الـ popup فوراً عند التأكيد (صوت أو زر)
    closeOrderModal();

    try {
      const res = await api.post('/voice-call/order', orderPayload);
      const data = res.data.data as VoiceOrderSummary & {
        total: number;
        items: VoiceOrderPreview['items'];
      };

      setLastOrder({
        orderNumber: data.orderNumber,
        total: data.total,
        messageAr: data.messageAr,
      });

      notifyAiInCall(
        `تم تأكيد الطلب على الشاشة. رقم الطلب: ${data.orderNumber}. الإجمالي: ${data.total} جنيه. أبلغ العميل باختصار برقم الطلب.`
      );
    } catch (err: unknown) {
      notifyAiInCall(
        `فشل تسجيل الطلب على الشاشة: ${sanitizeClientError(extractCallErrorMessage(err))}. اطلب من العميل المحاولة مرة أخرى.`
      );
    } finally {
      orderConfirmingRef.current = false;
      setOrderConfirming(false);
    }
  }, [closeOrderModal, notifyAiInCall]);

  useEffect(() => {
    pendingOrderPreviewRef.current = pendingOrderPreview;
  }, [pendingOrderPreview]);

  useEffect(() => {
    orderConfirmingRef.current = orderConfirming;
  }, [orderConfirming]);

  useEffect(() => {
    handleOrderConfirmRef.current = () => {
      void handleOrderConfirm();
    };
    handleOrderCancelRef.current = handleOrderCancel;
  }, [handleOrderConfirm, handleOrderCancel]);

  const tryVoiceOrderAction = useCallback((transcript: string) => {
    if (!pendingOrderPreviewRef.current || orderConfirmingRef.current) {
      return;
    }
    // تجنّب تأكيد وهمي من صوت Nova (مثلاً لما تقول «قول أكد»)
    if (statusRef.current === 'ai-speaking') {
      return;
    }
    if (Date.now() - popupShownAtRef.current < 1000) {
      return;
    }
    if (transcriptMatchesOrderConfirm(transcript)) {
      handleOrderConfirmRef.current();
    } else if (transcriptMatchesOrderCancel(transcript)) {
      handleOrderCancelRef.current();
    }
  }, []);

  const fulfillFunctionCall = useCallback(async (callId: string, name: string, argsJson: string) => {
    if (
      !callId ||
      processedCallsRef.current.has(callId) ||
      inflightFunctionCallsRef.current.has(callId)
    ) {
      return;
    }

    const dc = dcRef.current;
    if (!dc || dc.readyState !== 'open') return;

    inflightFunctionCallsRef.current.add(callId);

    try {
      if (name !== 'create_voice_order') {
        processedCallsRef.current.add(callId);
        sendFunctionResult(dc, callId, { success: false, error: 'أداة غير معروفة' });
        return;
      }

      const args = JSON.parse(argsJson || '{}') as Record<string, unknown>;
      const previewRes = await api.post('/voice-call/order/preview', args);
      const preview = previewRes.data.data as VoiceOrderPreview;

      pendingOrderRef.current = {
        callId,
        args: { ...args, orderNumber: preview.orderNumber },
      };
      popupShownAtRef.current = Date.now();
      setPendingOrderPreview(preview);
      processedCallsRef.current.add(callId);

      sendFunctionResult(dc, callId, {
        success: true,
        previewOnly: true,
        orderNumber: preview.orderNumber,
        total: preview.total,
        customerName: preview.customerName,
        messageAr:
          'اتعرض الطلب على الشاشة. قولي للعميل: راجع البيانات على الشاشة وقول أكد للتسجيل أو إلغاء للإلغاء.',
      });
    } catch (err: unknown) {
      processedCallsRef.current.add(callId);
      sendFunctionResult(dc, callId, {
        success: false,
        error: sanitizeClientError(extractCallErrorMessage(err)),
      });
    } finally {
      inflightFunctionCallsRef.current.delete(callId);
    }
  }, []);

  const handleRealtimeEvent = useCallback(
    (event: RealtimeEvent) => {
      switch (event.type) {
        case 'response.audio.delta':
        case 'response.output_audio.delta':
        case 'response.audio_transcript.delta':
        case 'response.output_audio_transcript.delta':
          setIsAISpeaking(true);
          setStatus('ai-speaking');
          break;
        case 'response.audio.done':
        case 'response.output_audio.done':
        case 'response.done':
          setIsAISpeaking(false);
          setStatus('connected');
          break;
        case 'input_audio_buffer.speech_started':
          setStatus('user-speaking');
          break;
        case 'input_audio_buffer.speech_stopped':
          setStatus('connected');
          break;
        case 'conversation.item.input_audio_transcription.completed':
        case 'conversation.item.input_audio_transcription.done':
          if (event.transcript) {
            tryVoiceOrderAction(event.transcript);
          }
          break;
        case 'response.function_call_arguments.done':
          if (event.call_id && event.name && event.arguments) {
            void fulfillFunctionCall(event.call_id, event.name, event.arguments);
          }
          break;
        case 'error':
          setErrorMsg(sanitizeClientError(event.error?.message || 'خطأ في جلسة الذكاء الاصطناعي'));
          setStatus('error');
          break;
      }
    },
    [fulfillFunctionCall, tryVoiceOrderAction]
  );

  const stopWakeWordListener = useCallback(() => {
    wakeListeningRef.current = false;
    setWakeListening(false);
    setHeardPreview('');
    setSoundDetected(false);
    wakeListenStartedAtRef.current = null;

    if (noSpeechHintTimerRef.current) {
      clearTimeout(noSpeechHintTimerRef.current);
      noSpeechHintTimerRef.current = null;
    }

    const recognition = recognitionRef.current;
    recognitionRef.current = null;
    if (recognition) {
      recognition.onend = null;
      recognition.stop();
    }
  }, []);

  const startWakeWordListener = useCallback(() => {
    if (typeof window === 'undefined') return;

    const SpeechRecognitionCtor =
      (window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognitionLike })
        .webkitSpeechRecognition;

    if (!SpeechRecognitionCtor) {
      setWakeSupported(false);
      return;
    }

    stopWakeWordListener();

    const recognition = new SpeechRecognitionCtor();
    // ar-EG tends to work better on Windows Chrome than ar-SA for Egyptian Arabic
    recognition.lang = 'ar-EG';
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.maxAlternatives = 3;

    recognition.onstart = () => {
      setSpeechActive(true);
      setWakeHint('');
      wakeListenStartedAtRef.current = Date.now();

      if (noSpeechHintTimerRef.current) {
        clearTimeout(noSpeechHintTimerRef.current);
      }
      noSpeechHintTimerRef.current = setTimeout(() => {
        if (!wakeListeningRef.current) return;
        setWakeHint('لم أسمع «يا نوفا» بعد — حاول مرة أخرى.');
      }, 12000);
    };

    recognition.onaudiostart = () => setSoundDetected(true);
    recognition.onsoundstart = () => setSoundDetected(true);

    recognition.onresult = (event) => {
      let chunk = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        chunk += `${event.results[i][0].transcript} `;
      }

      if (chunk.trim()) {
        setHeardPreview(normalizeTranscript(chunk).slice(-48));
        setWakeHint('');
        if (noSpeechHintTimerRef.current) {
          clearTimeout(noSpeechHintTimerRef.current);
          noSpeechHintTimerRef.current = null;
        }
      }

      let fullTranscript = '';
      for (let i = 0; i < event.results.length; i++) {
        fullTranscript += `${event.results[i][0].transcript} `;
      }

      if (transcriptMatchesWakeWord(fullTranscript) || transcriptMatchesWakeWord(chunk)) {
        stopWakeWordListener();
        setMicArmed(false);
        setWakeHint('');
        if (!startingCallRef.current && !connectInProgressRef.current) {
          startingCallRef.current = true;
          void startCallRef.current?.();
        }
      }
    };

    recognition.onerror = (event) => {
      setSpeechActive(false);
      const code = event.error || '';

      if (code === 'not-allowed' || code === 'service-not-allowed') {
        setWakeSupported(false);
        setMicArmed(false);
        setWakeHint('المتصفح منع الميكروفون. اسمح بالوصول من إعدادات Chrome.');
        stopWakeWordListener();
      } else if (code === 'network') {
        setWakeHint('التعرف على الصوت يحتاج إنترنت.');
      } else if (code === 'audio-capture') {
        setWakeHint('لم يُعثر على ميكروفون. تحقق من إعدادات الجهاز.');
      } else if (code !== 'no-speech' && code !== 'aborted') {
        setWakeHint(`تعذّر الاستماع (${code}).`);
      }
    };

    recognition.onend = () => {
      setSpeechActive(false);
      if (wakeListeningRef.current && recognitionRef.current === recognition) {
        try {
          recognition.start();
        } catch {
          /* ignore restart race */
        }
      }
    };

    recognitionRef.current = recognition;
    wakeListeningRef.current = true;
    setWakeListening(true);

    try {
      recognition.start();
    } catch {
      setWakeSupported(false);
      setWakeListening(false);
      setMicArmed(false);
      setWakeHint('تعذّر تفعيل الاستماع. حدّث الصفحة واسمح بالميكروفون.');
    }
  }, [stopWakeWordListener]);

  const resumeWakeListening = useCallback(() => {
    if (!user || startingCallRef.current || connectInProgressRef.current) return;
    if (wakeListeningRef.current) return;
    setMicArmed(true);
    setWakeHint('');
    startWakeWordListener();
  }, [user, startWakeWordListener]);

  const hangUp = useCallback(
    (showEnded = true) => {
      if (connectInProgressRef.current) return;
      stopWakeWordListener();
      startingCallRef.current = false;
      setMicArmed(false);
      if (pcRef.current) {
        pcRef.current.close();
        pcRef.current = null;
      }
      if (micTrackRef.current) {
        micTrackRef.current.stop();
        micTrackRef.current = null;
      }
      if (audioElRef.current) {
        audioElRef.current.srcObject = null;
        audioElRef.current = null;
      }
      dcRef.current = null;
      processedCallsRef.current.clear();
      pendingOrderRef.current = null;
      setPendingOrderPreview(null);
      setOrderConfirming(false);
      setIsMuted(false);
      setIsAISpeaking(false);
      if (showEnded) {
        setStatus('ended');
      } else {
        setStatus('idle');
      }
    },
    [stopWakeWordListener]
  );

  const startCall = useCallback(async () => {
    if (connectInProgressRef.current) return;

    connectInProgressRef.current = true;
    stopWakeWordListener();
    setErrorMsg('');
    setLastOrder(null);
    closeOrderModal();
    processedCallsRef.current.clear();
    setStatus('requesting-mic');

    let micStream: MediaStream;
    try {
      micStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
    } catch {
      setErrorMsg('يرجى السماح بالوصول للميكروفون.');
      setStatus('error');
      startingCallRef.current = false;
      connectInProgressRef.current = false;
      return;
    }

    setStatus('connecting');

    const pc = new RTCPeerConnection();
    pcRef.current = pc;

    const micTrack = micStream.getAudioTracks()[0];
    micTrackRef.current = micTrack;
    pc.addTrack(micTrack, micStream);

    const audioEl = new Audio();
    audioEl.autoplay = true;
    audioElRef.current = audioEl;
    pc.ontrack = (event) => {
      audioEl.srcObject = event.streams[0];
    };

    const dc = pc.createDataChannel('oai-events');
    dcRef.current = dc;

    dc.onmessage = (e) => {
      try {
        handleRealtimeEvent(JSON.parse(e.data));
      } catch {
        /* ignore */
      }
    };

    dc.onopen = () => {
      setStatus('connected');
      startingCallRef.current = false;
      connectInProgressRef.current = false;
    };

    pc.oniceconnectionstatechange = () => {
      if (pc.iceConnectionState === 'failed') {
        setErrorMsg('انقطع الاتصال.');
        setStatus('error');
        startingCallRef.current = false;
        connectInProgressRef.current = false;
      }
    };

    try {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);

      await new Promise<void>((resolve) => {
        if (pc.iceGatheringState === 'complete') {
          resolve();
          return;
        }
        const timer = setTimeout(resolve, 4000);
        pc.onicegatheringstatechange = () => {
          if (pc.iceGatheringState === 'complete') {
            clearTimeout(timer);
            resolve();
          }
        };
      });

      const localSdp = pc.localDescription?.sdp;
      if (!localSdp || !isValidSdpOffer(localSdp)) {
        throw new Error('تعذّر تجهيز اتصال WebRTC. جرّب مرة أخرى.');
      }

      const res = await api.post('/voice-call/connect', { sdp: localSdp }, { timeout: 90000 });
      const answerSdp = res.data.data?.answerSdp;
      if (!answerSdp) throw new Error('لم يُرجع الخادم رد WebRTC.');

      await pc.setRemoteDescription({ type: 'answer', sdp: answerSdp });
      setStatus('connected');
      startingCallRef.current = false;
      connectInProgressRef.current = false;
    } catch (err: unknown) {
      const axiosErr = err as { response?: { status?: number } };

      if (isNetworkFailure(err)) {
        setErrorMsg(
          'الخادم غير شغّال. من مجلد backend شغّل: npm run dev:embedded'
        );
      } else if (axiosErr.response?.status === 401) {
        logout();
        setErrorMsg('انتهت جلسة تسجيل الدخول. سجّل الدخول مرة أخرى.');
      } else if (axiosErr.response?.status === 504 || axiosErr.response?.status === 500) {
        setErrorMsg(sanitizeClientError(extractCallErrorMessage(err)));
      } else if (axiosErr.response?.status === 426) {
        setErrorMsg(
          sanitizeClientError(extractCallErrorMessage(err)) + ' (Ctrl+Shift+R)'
        );
      } else {
        setErrorMsg(sanitizeClientError(extractCallErrorMessage(err)));
      }

      setStatus('error');
      startingCallRef.current = false;
      connectInProgressRef.current = false;
      pc.close();
      micStream.getTracks().forEach((t) => t.stop());
    }
  }, [handleRealtimeEvent, stopWakeWordListener, logout, closeOrderModal]);

  startCallRef.current = startCall;

  useEffect(() => {
    return () => {
      if (!connectInProgressRef.current) {
        hangUp(false);
      }
    };
  }, [hangUp]);

  useEffect(() => {
    if (!mounted || !authReady || !user || !wakeSupported) return;
    if (connectInProgressRef.current || startingCallRef.current) return;
    if (wakeListeningRef.current) return;

    if (status === 'idle' || status === 'ended' || status === 'error') {
      resumeWakeListening();
    } else {
      stopWakeWordListener();
    }
  }, [mounted, authReady, user, wakeSupported, status, resumeWakeListening, stopWakeWordListener]);

  const toggleMute = useCallback(() => {
    if (micTrackRef.current) {
      const newMuted = !isMuted;
      micTrackRef.current.enabled = !newMuted;
      setIsMuted(newMuted);
    }
  }, [isMuted]);

  if (!mounted || !authReady) {
    return (
      <div className="ai-call-root flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-indigo-300" />
      </div>
    );
  }

  const isCallActive =
    status === 'connected' || status === 'ai-speaking' || status === 'user-speaking';

  const isWaitingForWake =
    !!user &&
    !isCallActive &&
    status !== 'connecting' &&
    status !== 'requesting-mic' &&
    (status === 'idle' || status === 'ended' || status === 'error') &&
    (wakeListening || micArmed);

  const statusLabel: Record<CallStatus, string> = {
    idle: isWaitingForWake
      ? speechActive
        ? 'أنا أسمع… قل يا نوفا'
        : 'جاري تفعيل الاستماع…'
      : 'قل «يا نوفا» للاتصال',
    'listening-wake': 'أنا أسمع… قل يا نوفا',
    'requesting-mic': 'جاري الوصول للميكروفون…',
    connecting: 'جاري الاتصال…',
    connected: 'متصل',
    'ai-speaking': 'تتحدث الآن…',
    'user-speaking': 'تسمعك…',
    ended: 'انتهت المكالمة — قل «يا نوفا» للاتصال مجدداً',
    error: 'خطأ',
  };

  const companyName = user?.company?.name || '';
  const companyLogoUrl = resolveCompanyLogo(user?.company?.logo);
  const companyInitial = companyName.trim().charAt(0) || '?';

  return (
    <div
      className={cn('ai-call-root text-white', pendingOrderPreview && 'ai-call-order-modal-open')}
      dir="rtl"
    >
      <VoiceOrbVisual mode={getOrbMode(user, status, isAISpeaking, wakeListening)} />

      <div className="pointer-events-none absolute inset-0 ai-call-grid" />
      <div className="pointer-events-none absolute inset-0 ai-call-vignette" />
      <div className="pointer-events-none absolute inset-0 ai-call-screen-glow" />

      {user?.company && !pendingOrderPreview && (
        <div className="ai-call-brand">
          <div className="ai-call-brand-logo-wrap">
            {companyLogoUrl ? (
              <img
                src={companyLogoUrl}
                alt={companyName}
                className="ai-call-brand-logo"
              />
            ) : (
              <div className="ai-call-brand-fallback" aria-hidden>
                {companyInitial}
              </div>
            )}
          </div>
          <p className="ai-call-brand-name">{companyName}</p>
        </div>
      )}

      <div className="ai-call-ui">
        {user ? (
          <div className="text-center space-y-2 -mt-2">
            <p className="text-2xl font-semibold tracking-tight bg-gradient-to-b from-white to-white/60 bg-clip-text text-transparent">
              {botName}
            </p>
            <p className="text-sm text-indigo-200/50 font-medium tracking-wide">
              {status === 'idle' || status === 'ended'
                ? statusLabel.idle
                : statusLabel[status]}
            </p>
            {isWaitingForWake && (
              <div className="flex flex-col items-center gap-1.5 pt-1">
                <div className="h-1.5 w-32 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className={cn(
                      'h-full rounded-full transition-[width] duration-300',
                      soundDetected || speechActive ? 'w-full bg-indigo-400/80' : 'w-1/4 bg-indigo-400/30'
                    )}
                  />
                </div>
                {heardPreview ? (
                  <p className="text-xs text-indigo-300/60 font-light">سمعت: {heardPreview}</p>
                ) : (
                  <p className="text-xs text-indigo-300/40 font-light">
                    {soundDetected ? 'يسمع صوتك… قل يا نوفا' : 'جاري تفعيل الاستماع…'}
                  </p>
                )}
              </div>
            )}
            {wakeHint && (status === 'idle' || status === 'ended') && (
              <p className="text-xs text-amber-300/80 font-light max-w-xs mx-auto">{wakeHint}</p>
            )}
            {isCallActive && (
              <p className="text-4xl font-light font-mono tracking-[0.25em] text-white/80 tabular-nums pt-1">
                {formatDuration(duration)}
              </p>
            )}
          </div>
        ) : (
          <div className="text-center space-y-1 -mt-2">
            <p className="text-xs font-semibold tracking-[0.35em] uppercase text-indigo-300/40">
              Nova
            </p>
            <p className="text-sm text-white/30 font-light">مساعدك الذكي بالصوت</p>
          </div>
        )}

        {status === 'error' && errorMsg && (
          <p className="text-center text-sm text-red-300/90 bg-red-500/10 border border-red-500/20 rounded-2xl px-5 py-3 backdrop-blur-sm">
            {errorMsg}
          </p>
        )}

        {lastOrder && isCallActive && !pendingOrderPreview && (
          <div className="ai-call-order-toast">
            <p className="flex items-center justify-center gap-2">
              <ShoppingBag className="h-4 w-4 shrink-0" aria-hidden />
              {lastOrder.messageAr}
            </p>
          </div>
        )}

        {!user && (
          <Link
            href="/auth/login-ai"
            className="group relative flex items-center gap-3 px-12 py-4 rounded-full overflow-hidden transition-all active:scale-95"
          >
            <span className="absolute inset-0 bg-white/5 backdrop-blur-xl border border-white/10 rounded-full group-hover:bg-white/10 group-hover:border-white/20 transition-all" />
            <span className="absolute inset-0 rounded-full opacity-0 group-hover:opacity-100 transition-opacity bg-gradient-to-r from-indigo-500/20 to-violet-500/20" />
            <LogIn className="relative h-5 w-5 text-indigo-200 group-hover:text-white transition-colors" />
            <span className="relative text-base font-medium tracking-wide">تسجيل الدخول</span>
          </Link>
        )}

        {user && (
          <div className="flex flex-col items-center gap-4">
            <div className="flex items-center gap-4 flex-wrap justify-center">
            {(status === 'connecting' || status === 'requesting-mic') && (
              <div className="w-14 h-14 rounded-full border border-white/10 bg-white/5 backdrop-blur flex items-center justify-center">
                <Loader2 className="h-6 w-6 animate-spin text-indigo-300" />
              </div>
            )}

            {isCallActive && (
              <>
                <button
                  onClick={toggleMute}
                  className={cn(
                    'w-14 h-14 rounded-full flex items-center justify-center transition-all active:scale-95 backdrop-blur-xl border',
                    isMuted
                      ? 'bg-red-500/80 border-red-400/30 hover:bg-red-400'
                      : 'bg-white/5 border-white/10 hover:bg-white/10 hover:border-white/20'
                  )}
                  aria-label={isMuted ? 'إلغاء كتم' : 'كتم'}
                >
                  {isMuted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
                </button>

                <button
                  onClick={() => {
                    startingCallRef.current = false;
                    hangUp(true);
                  }}
                  className="w-[4.5rem] h-[4.5rem] rounded-full bg-red-500/90 hover:bg-red-400 border border-red-400/30 active:scale-95 transition-all flex items-center justify-center shadow-[0_0_40px_rgba(239,68,68,0.25)]"
                  aria-label="إنهاء المكالمة"
                >
                  <PhoneOff className="h-6 w-6" />
                </button>
              </>
            )}

            </div>
          </div>
        )}
      </div>

      {pendingOrderPreview && (
        <VoiceOrderConfirmModal
          preview={pendingOrderPreview}
          confirming={orderConfirming}
          onConfirm={() => void handleOrderConfirm()}
          onCancel={handleOrderCancel}
          resolveImageUrl={resolveProductImage}
        />
      )}
    </div>
  );
}
