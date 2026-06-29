'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from 'next-themes';
import { useState, useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { useLanguageStore } from '@/stores/language.store';

// Register Service Worker
function ServiceWorkerRegistration() {
  const pathname = usePathname();

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!('serviceWorker' in navigator)) return;
    if (process.env.NODE_ENV === 'development') return;
    if (pathname?.includes('/ai-call')) return;

    // Never register a service worker in production — an older kill-switch sw.js
    // unregistered itself and called client.navigate() on every activate, which
    // caused an infinite reload when providers re-registered it on each page load.
    void navigator.serviceWorker.getRegistrations().then((regs) => {
      regs.forEach((reg) => void reg.unregister());
    });
  }, [pathname]);

  return null;
}

function LanguageDirectionHandler({ children }: { children: React.ReactNode }) {
  const { language, direction } = useLanguageStore();
  const pathname = usePathname();

  useEffect(() => {
    // Clean up legacy Nova fullscreen class if it leaked onto other routes
    if (!pathname?.includes('/ai-call')) {
      document.documentElement.classList.remove('ai-call-page');
      document.body.classList.remove('ai-call-page');
      document.documentElement.style.background = '';
      document.body.style.background = '';
      document.documentElement.style.overflow = '';
      document.body.style.overflow = '';
    }

    if (pathname?.includes('/ai-call')) {
      document.documentElement.lang = language;
      document.documentElement.dir = 'rtl';
      return;
    }
    document.documentElement.lang = language;
    document.documentElement.dir = direction;
  }, [language, direction, pathname]);

  return <>{children}</>;
}

// Scroll position manager - saves and restores scroll position per page
function ScrollPositionManager({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [prevPathname, setPrevPathname] = useState<string | null>(null);

  useEffect(() => {
    // Always scroll to top when navigating to a new page
    if (prevPathname !== null && prevPathname !== pathname) {
      // Save scroll position of previous page before navigation
      const scrollY = window.scrollY;
      if (scrollY > 0) {
        sessionStorage.setItem(`scroll_${prevPathname}`, scrollY.toString());
      }
      
      // Always scroll to top for new pages
      window.scrollTo({ top: 0, behavior: 'instant' });
    } else if (prevPathname === null) {
      // First load - scroll to top
      window.scrollTo({ top: 0, behavior: 'instant' });
    }

    // Update previous pathname
    setPrevPathname(pathname);

    // Save scroll position while scrolling
    let scrollTimeout: NodeJS.Timeout;
    const handleScroll = () => {
      clearTimeout(scrollTimeout);
      scrollTimeout = setTimeout(() => {
        const scrollY = window.scrollY;
        if (scrollY > 0) {
          sessionStorage.setItem(`scroll_${pathname}`, scrollY.toString());
        }
      }, 150);
    };

    window.addEventListener('scroll', handleScroll, { passive: true });

    return () => {
      clearTimeout(scrollTimeout);
      window.removeEventListener('scroll', handleScroll);
    };
  }, [pathname, prevPathname]);

  // Handle link clicks - save scroll and prepare for scroll to top
  useEffect(() => {
    const handleLinkClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      const link = target.closest('a');
      
      if (link && link.href && !link.target) {
        try {
          const url = new URL(link.href);
          const currentUrl = new URL(window.location.href);
          
          // If navigating to different page
          if (url.pathname !== currentUrl.pathname) {
            // Save current scroll position
            const scrollY = window.scrollY;
            if (scrollY > 0) {
              sessionStorage.setItem(`scroll_${currentUrl.pathname}`, scrollY.toString());
            }
          }
        } catch (e) {
          // Invalid URL, ignore
        }
      }
    };

    document.addEventListener('click', handleLinkClick, true);
    return () => document.removeEventListener('click', handleLinkClick, true);
  }, []);

  return <>{children}</>;
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 60 * 1000, // 1 minute
            refetchOnWindowFocus: false,
          },
        },
      })
  );

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider
        attribute="class"
        defaultTheme="dark"
        enableSystem
        disableTransitionOnChange
      >
        <LanguageDirectionHandler>
          <ScrollPositionManager>
            <ServiceWorkerRegistration />
            {children}
          </ScrollPositionManager>
        </LanguageDirectionHandler>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

