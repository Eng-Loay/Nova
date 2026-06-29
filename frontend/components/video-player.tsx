'use client';

import { useState, useEffect } from 'react';
import { Play, X, Loader2 } from 'lucide-react';

interface VideoPlayerProps {
  videoId: string;
  title?: string;
  thumbnail?: string;
  className?: string;
  autoPlay?: boolean;
}

export function VideoPlayer({ 
  videoId, 
  title, 
  thumbnail,
  className = '',
  autoPlay = false,
}: VideoPlayerProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [showModal, setShowModal] = useState(false);

  // Extract video ID from YouTube URL if needed
  const getVideoUrl = () => {
    // If it's already a video ID, use it directly
    if (!videoId.includes('http')) {
      return `https://www.youtube.com/embed/${videoId}?autoplay=1&rel=0&modestbranding=1&showinfo=0&controls=1`;
    }
    
    // Extract ID from YouTube URL
    const match = videoId.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([^&\n?#]+)/);
    const id = match ? match[1] : videoId;
    return `https://www.youtube.com/embed/${id}?autoplay=1&rel=0&modestbranding=1&showinfo=0&controls=1`;
  };

  const getThumbnailUrl = () => {
    if (thumbnail) return thumbnail;
    
    // Extract ID for thumbnail
    let id = videoId;
    if (videoId.includes('http')) {
      const match = videoId.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([^&\n?#]+)/);
      id = match ? match[1] : videoId;
    }
    return `https://img.youtube.com/vi/${id}/maxresdefault.jpg`;
  };

  const handlePlay = () => {
    setShowModal(true);
    setIsLoading(true);
  };

  const handleClose = () => {
    setShowModal(false);
  };

  // Handle iframe load
  const handleIframeLoad = () => {
    setIsLoading(false);
  };

  // Close on escape key
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowModal(false);
      }
    };

    if (showModal) {
      document.addEventListener('keydown', handleEscape);
      document.body.style.overflow = 'hidden';
    }

    return () => {
      document.removeEventListener('keydown', handleEscape);
      document.body.style.overflow = 'unset';
    };
  }, [showModal]);

  return (
    <>
      {/* Thumbnail with Play Button */}
      <div 
        className={`relative group cursor-pointer rounded-xl sm:rounded-2xl overflow-hidden shadow-xl hover:shadow-2xl transition-all duration-300 ${className}`}
        onClick={handlePlay}
      >
        <div className="relative aspect-video bg-gradient-to-br from-slate-900 via-blue-900/50 to-slate-900">
          <img 
            src={getThumbnailUrl()}
            alt={title || 'فيديو'}
            className="w-full h-full object-cover opacity-90 group-hover:opacity-100 group-hover:scale-105 transition-all duration-700"
            onError={(e) => {
              (e.target as HTMLImageElement).src = '/logo.png';
            }}
          />
          
          {/* Overlay */}
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
          
          {/* Play Button */}
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="relative">
              <div className="absolute inset-0 animate-ping bg-cyan-500/30 rounded-full scale-150" />
              <div className="absolute inset-0 animate-pulse bg-blue-500/20 rounded-full scale-125" style={{ animationDelay: '0.5s' }} />
              
              <div className="relative h-14 w-14 sm:h-16 sm:w-16 md:h-20 md:w-20 bg-gradient-to-br from-cyan-500 to-blue-600 rounded-full flex items-center justify-center shadow-xl shadow-cyan-500/50 group-hover:scale-110 transition-transform duration-300">
                <Play className="h-7 w-7 sm:h-8 sm:w-8 md:h-10 md:w-10 text-white fill-white ml-1" />
              </div>
            </div>
          </div>

          {/* Title Overlay */}
          {title && (
            <div className="absolute bottom-0 left-0 right-0 p-3 sm:p-4 md:p-6">
              <h3 className="text-white text-sm sm:text-base md:text-lg lg:text-xl font-bold line-clamp-2">{title}</h3>
            </div>
          )}
        </div>
      </div>

      {/* Video Modal */}
      {showModal && (
        <div 
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/95 backdrop-blur-lg"
          onClick={handleClose}
        >
          {/* Close Button */}
          <button 
            className="absolute top-4 right-4 sm:top-6 sm:right-6 z-10 h-10 w-10 sm:h-12 sm:w-12 bg-white/10 hover:bg-white/20 rounded-full flex items-center justify-center text-white transition-all duration-300"
            onClick={handleClose}
          >
            <X className="h-5 w-5 sm:h-6 sm:w-6" />
          </button>

          {/* Video Container */}
          <div 
            className="relative w-full max-w-6xl mx-4 aspect-video rounded-xl sm:rounded-2xl overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {isLoading && (
              <div className="absolute inset-0 flex items-center justify-center bg-black/80 z-10">
                <Loader2 className="h-12 w-12 text-blue-400 animate-spin" />
              </div>
            )}
            
            <iframe
              src={getVideoUrl()}
              title={title || 'فيديو'}
              frameBorder="0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
              className="w-full h-full"
              onLoad={handleIframeLoad}
            />
          </div>

          {/* Modal Info */}
          <div className="absolute bottom-4 sm:bottom-8 left-1/2 -translate-x-1/2 text-center">
            <p className="text-gray-400 text-xs sm:text-sm">
              اضغط ESC أو خارج الفيديو للإغلاق
            </p>
          </div>
        </div>
      )}
    </>
  );
}

