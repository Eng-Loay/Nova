'use client';

import { Bell, Search, Menu, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuthStore } from '@/stores/auth.store';
import { LanguageToggle } from '@/components/language-toggle';
import { useMobileMenu } from '@/components/dashboard/mobile-menu-context';
import { useLanguageStore } from '@/stores/language.store';

interface HeaderProps {
  title: string;
  description?: string;
}

export function Header({ title, description }: HeaderProps) {
  const { user } = useAuthStore();
  const { language } = useLanguageStore();
  const { isOpen, setIsOpen } = useMobileMenu();

  return (
    <header className="sticky top-0 z-30 bg-slate-950/95 backdrop-blur-lg border-b border-slate-800 safe-area-top">
      <div className="flex items-center justify-between px-3 sm:px-4 md:px-6 py-2.5 sm:py-3 md:py-4">
        <div className="flex items-center gap-2 sm:gap-3 md:gap-4 flex-1 min-w-0">
          {/* Mobile Menu Button */}
          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden text-gray-400 hover:text-white active:bg-slate-800 h-9 w-9 sm:h-10 sm:w-10 flex-shrink-0"
            onClick={() => setIsOpen(!isOpen)}
          >
            {isOpen ? (
              <X className="h-5 w-5" />
            ) : (
              <Menu className="h-5 w-5" />
            )}
          </Button>
          
          <div className="min-w-0 flex-1">
            <h1 className="text-lg sm:text-xl md:text-2xl font-bold text-white truncate">{title}</h1>
            {description && (
              <p className="text-[10px] sm:text-xs md:text-sm text-gray-400 mt-0.5 sm:mt-1 truncate sm:whitespace-normal">{description}</p>
            )}
          </div>
        </div>
        
        <div className="flex items-center gap-1.5 sm:gap-2 md:gap-4 flex-shrink-0">
          {/* Search - Hidden on mobile, visible on tablet+ */}
          <div className="relative hidden md:block">
            <Search className={`absolute ${language === 'ar' ? 'right-3' : 'left-3'} top-1/2 -translate-y-1/2 h-4 w-4 text-gray-500`} />
            <Input
              placeholder={language === 'ar' ? 'بحث...' : 'Search...'}
              className={`w-40 lg:w-64 ${language === 'ar' ? 'pr-10' : 'pl-10'} bg-slate-800/50 border-slate-700 text-white placeholder:text-gray-500 h-9`}
            />
          </div>
          
          <LanguageToggle size="sm" showIcon={true} className="text-gray-400 hover:text-white h-9 w-9 sm:h-auto sm:w-auto" />
          
          <Button variant="ghost" size="icon" className="text-gray-400 hover:text-white hidden sm:flex h-9 w-9">
            <Bell className="h-4 w-4 sm:h-5 sm:w-5" />
          </Button>
          
          {/* Company name - Hidden on smaller screens */}
          <div className="text-xs text-gray-400 hidden xl:block truncate max-w-[150px]">
            {user?.company?.name || ''}
          </div>
        </div>
      </div>
    </header>
  );
}







