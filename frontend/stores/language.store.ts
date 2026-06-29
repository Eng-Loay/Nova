/**
 * ===========================================
 * Language Store (Zustand)
 * Manages language state and RTL direction
 * ===========================================
 */

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { Language, getDirection } from '@/lib/i18n';

interface LanguageState {
  language: Language;
  direction: 'ltr' | 'rtl';
  setLanguage: (lang: Language) => void;
  toggleLanguage: () => void;
}

export const useLanguageStore = create<LanguageState>()(
  persist(
    (set) => ({
      language: 'ar',
      direction: 'rtl',
      setLanguage: (lang: Language) =>
        set({
          language: lang,
          direction: getDirection(lang),
        }),
      toggleLanguage: () =>
        set((state) => {
          const newLang = state.language === 'en' ? 'ar' : 'en';
          return {
            language: newLang,
            direction: getDirection(newLang),
          };
        }),
    }),
    {
      name: 'anmka-language',
    }
  )
);







