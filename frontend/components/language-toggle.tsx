/**
 * ===========================================
 * Language Toggle Component
 * Switch between Arabic and English
 * ===========================================
 */

'use client';

import { useLanguageStore } from '@/stores/language.store';
import { Button } from '@/components/ui/button';
import { Languages } from 'lucide-react';

interface LanguageToggleProps {
  variant?: 'default' | 'ghost' | 'outline';
  size?: 'default' | 'sm' | 'lg' | 'icon';
  showIcon?: boolean;
  className?: string;
}

export function LanguageToggle({
  variant = 'ghost',
  size = 'default',
  showIcon = true,
  className = '',
}: LanguageToggleProps) {
  // Temporarily disabled - Arabic only
  return null;
  
  // const { language, toggleLanguage } = useLanguageStore();

  // return (
  //   <Button
  //     variant={variant}
  //     size={size}
  //     onClick={toggleLanguage}
  //     className={`font-semibold ${className}`}
  //     title={language === 'en' ? 'Switch to Arabic' : 'التبديل للإنجليزية'}
  //   >
  //     {showIcon && <Languages className="h-4 w-4 mr-1" />}
  //     {language === 'en' ? 'AR' : 'EN'}
  //   </Button>
  // );
}







