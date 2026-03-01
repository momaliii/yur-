import { X } from 'lucide-react';
import { useEffect } from 'react';

export default function Drawer({ 
  isOpen, 
  onClose, 
  title, 
  children,
  side = 'right',
  size = 'md',
}) {
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = 'unset';
    }
    return () => {
      document.body.style.overflow = 'unset';
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const sizes = {
    sm: 'w-full sm:w-96',
    md: 'w-full sm:w-[500px]',
    lg: 'w-full sm:w-[600px]',
    xl: 'w-full sm:w-[800px]',
  };

  const sideClasses = {
    right: 'right-0',
    left: 'left-0',
  };

  return (
    <>
      {/* Backdrop */}
      <div 
        className="fixed inset-0 bg-black/70 backdrop-blur-sm z-[100]"
        onClick={onClose}
      />
      
      {/* Drawer */}
      <div 
        className={`fixed inset-y-0 ${sideClasses[side]} h-[100dvh] ${sizes[size]} glass z-[101]
          flex flex-col overflow-hidden shadow-2xl ${side === 'right' ? 'animate-slide-in-right' : 'animate-slide-in-left'}`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-4 sm:p-6 border-b border-white/10 flex-shrink-0">
          <h2 className="text-lg sm:text-xl font-semibold text-white pr-2">{title}</h2>
          <button
            onClick={onClose}
            className="p-2 rounded-lg hover:bg-white/10 transition-colors flex-shrink-0"
          >
            <X size={20} className="text-slate-400" />
          </button>
        </div>
        
        {/* Content */}
        <div
          className="p-4 sm:p-6 overflow-y-auto flex-1 min-h-0 overscroll-contain"
          style={{
            WebkitOverflowScrolling: 'touch',
            // Ensure the last content isn't clipped by viewport/safe-area
            paddingBottom: 'calc(96px + env(safe-area-inset-bottom))',
          }}
          onWheel={(e) => e.stopPropagation()}
        >
          {children}
        </div>
      </div>
    </>
  );
}
