'use client';

import { useEffect, useRef } from 'react';
import api from '@/lib/api';

/**
 * AutoPushSubscribe - Automatically subscribes users to push notifications
 * This component runs silently in the background when user is authenticated
 */
export function AutoPushSubscribe() {
  const subscriptionAttempted = useRef(false);

  useEffect(() => {
    // Only run once per session
    if (subscriptionAttempted.current) return;
    subscriptionAttempted.current = true;

    const autoSubscribe = async () => {
      // Check if push notifications are supported
      if (typeof window === 'undefined') return;
      
      const isSupported = 
        'serviceWorker' in navigator && 
        'PushManager' in window && 
        'Notification' in window;

      if (!isSupported) {
        console.log('[AutoPush] Push notifications not supported');
        return;
      }

      try {
        // Wait for service worker to be ready
        const registration = await navigator.serviceWorker.ready;
        
        // Check if already subscribed
        const existingSubscription = await registration.pushManager.getSubscription();
        if (existingSubscription) {
          console.log('[AutoPush] Already subscribed to push notifications');
          // Still send to backend to ensure it's saved (in case of data loss)
          try {
            await api.post('/push/subscribe', {
              subscription: existingSubscription.toJSON(),
            });
            console.log('[AutoPush] Existing subscription synced with backend');
          } catch (e) {
            console.log('[AutoPush] Failed to sync existing subscription');
          }
          return;
        }

        // Check current permission status
        const currentPermission = Notification.permission;
        
        // If already denied, don't ask again
        if (currentPermission === 'denied') {
          console.log('[AutoPush] Notifications permission denied');
          return;
        }

        // Request permission (this will show browser prompt if not granted)
        const permission = await Notification.requestPermission();
        
        if (permission !== 'granted') {
          console.log('[AutoPush] Permission not granted:', permission);
          return;
        }

        // Get VAPID public key from backend
        let vapidKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || '';
        if (!vapidKey) {
          try {
            const response = await api.get('/push/vapid-public-key');
            vapidKey = response.data.publicKey;
          } catch (e) {
            console.error('[AutoPush] Could not get VAPID key:', e);
            return;
          }
        }

        if (!vapidKey) {
          console.error('[AutoPush] VAPID public key not available');
          return;
        }

        // Convert VAPID key to ArrayBuffer
        const urlBase64ToUint8Array = (base64String: string): ArrayBuffer => {
          const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
          const base64 = (base64String + padding)
            .replace(/-/g, '+')
            .replace(/_/g, '/');

          const rawData = window.atob(base64);
          const outputArray = new Uint8Array(rawData.length);

          for (let i = 0; i < rawData.length; ++i) {
            outputArray[i] = rawData.charCodeAt(i);
          }
          return outputArray.buffer;
        };

        // Subscribe to push notifications
        const subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(vapidKey),
        });

        // Send subscription to backend
        await api.post('/push/subscribe', {
          subscription: subscription.toJSON(),
        });

        console.log('[AutoPush] Successfully subscribed to push notifications');
      } catch (error) {
        console.error('[AutoPush] Error subscribing to push notifications:', error);
      }
    };

    // Small delay to ensure user is fully logged in
    const timer = setTimeout(autoSubscribe, 2000);

    return () => clearTimeout(timer);
  }, []);

  // This component doesn't render anything
  return null;
}

