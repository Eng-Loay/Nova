'use client';

import { useState, useEffect, useCallback } from 'react';

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{
    outcome: 'accepted' | 'dismissed';
    platform: string;
  }>;
  prompt(): Promise<void>;
}

declare global {
  interface WindowEventMap {
    beforeinstallprompt: BeforeInstallPromptEvent;
  }
  interface Window {
    deferredPrompt?: BeforeInstallPromptEvent;
  }
}

interface PWAInstallState {
  isInstallable: boolean;
  isInstalled: boolean;
  isIOS: boolean;
  isAndroid: boolean;
  isStandalone: boolean;
  isSafari: boolean;
  isChrome: boolean;
  isFirefox: boolean;
}

// Store the deferred prompt globally so it persists across component remounts
let globalDeferredPrompt: BeforeInstallPromptEvent | null = null;

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(globalDeferredPrompt);
  const [state, setState] = useState<PWAInstallState>({
    isInstallable: !!globalDeferredPrompt,
    isInstalled: false,
    isIOS: false,
    isAndroid: false,
    isStandalone: false,
    isSafari: false,
    isChrome: false,
    isFirefox: false,
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;

    // Detect platform and browser
    const userAgent = window.navigator.userAgent.toLowerCase();
    const isIOS = /iphone|ipad|ipod/.test(userAgent);
    const isAndroid = /android/.test(userAgent);
    const isSafari = /safari/.test(userAgent) && !/chrome/.test(userAgent);
    const isChrome = /chrome/.test(userAgent) && !/edge/.test(userAgent);
    const isFirefox = /firefox/.test(userAgent);
    
    // Check if already installed (standalone mode)
    const isStandalone = 
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as any).standalone === true ||
      document.referrer.includes('android-app://');

    setState(prev => ({
      ...prev,
      isIOS,
      isAndroid,
      isStandalone,
      isInstalled: isStandalone,
      isSafari,
      isChrome,
      isFirefox,
      isInstallable: !!globalDeferredPrompt,
    }));

    // If we already have a deferred prompt, use it
    if (globalDeferredPrompt) {
      setDeferredPrompt(globalDeferredPrompt);
      setState(prev => ({ ...prev, isInstallable: true }));
    }

    // Also check window.deferredPrompt (sometimes stored there by other scripts)
    if (window.deferredPrompt) {
      globalDeferredPrompt = window.deferredPrompt;
      setDeferredPrompt(window.deferredPrompt);
      setState(prev => ({ ...prev, isInstallable: true }));
    }

    // Listen for install prompt - DISABLED: prevent PWA install prompt
    const handleBeforeInstallPrompt = (e: BeforeInstallPromptEvent) => {
      console.log('[PWA] beforeinstallprompt event fired - preventing default');
      e.preventDefault();
      e.stopImmediatePropagation();
      // Don't store the prompt - we don't want to show install prompts
      globalDeferredPrompt = null;
      window.deferredPrompt = undefined;
      setDeferredPrompt(null);
      setState(prev => ({ ...prev, isInstallable: false }));
      return false;
    };

    // Listen for app installed
    const handleAppInstalled = () => {
      console.log('[PWA] App installed successfully');
      globalDeferredPrompt = null;
      window.deferredPrompt = undefined;
      setDeferredPrompt(null);
      setState(prev => ({ 
        ...prev, 
        isInstallable: false, 
        isInstalled: true,
        isStandalone: true,
      }));
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    // Debug: Log current state
    console.log('[PWA] Install state:', {
      isIOS,
      isAndroid,
      isStandalone,
      isSafari,
      isChrome,
      hasGlobalPrompt: !!globalDeferredPrompt,
    });

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  // Prompt to install PWA
  const promptInstall = useCallback(async () => {
    const prompt = deferredPrompt || globalDeferredPrompt || window.deferredPrompt;
    
    console.log('[PWA] promptInstall called, prompt:', !!prompt);
    
    if (!prompt) {
      console.warn('[PWA] No install prompt available');
      // For iOS, we show the manual instructions
      if (state.isIOS) {
        return { outcome: 'ios-manual' as const, platform: 'ios' };
      }
      // For other browsers that don't support beforeinstallprompt
      return { outcome: 'dismissed' as const, platform: '' };
    }

    try {
      console.log('[PWA] Triggering install prompt...');
      await prompt.prompt();
      const choiceResult = await prompt.userChoice;
      console.log('[PWA] User choice:', choiceResult);
      
      if (choiceResult.outcome === 'accepted') {
        setState(prev => ({ ...prev, isInstallable: false }));
        globalDeferredPrompt = null;
        window.deferredPrompt = undefined;
      }
      
      setDeferredPrompt(null);
      return choiceResult;
    } catch (error) {
      console.error('[PWA] Error prompting install:', error);
      return { outcome: 'dismissed' as const, platform: '' };
    }
  }, [deferredPrompt, state.isIOS]);

  // Check if we can show the install prompt
  const canPrompt = !!(deferredPrompt || globalDeferredPrompt || window?.deferredPrompt);

  return {
    ...state,
    promptInstall,
    canPrompt,
  };
}
