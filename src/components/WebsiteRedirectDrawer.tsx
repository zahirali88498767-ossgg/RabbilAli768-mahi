import React, { useState, useEffect, useRef } from "react";
import { motion } from "motion/react";
import { ExternalLink, X, Clock } from "lucide-react";

interface WebsiteRedirectDrawerProps {
  lastOpenedWebsite: { url: string; siteName: string } | null;
  onClose: () => void;
}

export const WebsiteRedirectDrawer: React.FC<WebsiteRedirectDrawerProps> = ({
  lastOpenedWebsite,
  onClose,
}) => {
  const [timeLeft, setTimeLeft] = useState(10); // 10 seconds auto-dismiss
  const [isPaused, setIsPaused] = useState(false);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    // Reset timer whenever a new website is triggered
    setTimeLeft(10);
    setIsPaused(false);
  }, [lastOpenedWebsite]);

  // Handle auto-dismiss side effect cleanly when timeLeft hits 0
  useEffect(() => {
    if (timeLeft <= 0) {
      onClose();
    }
  }, [timeLeft, onClose]);

  useEffect(() => {
    if (!lastOpenedWebsite) return;

    if (!isPaused) {
      timerRef.current = setInterval(() => {
        setTimeLeft((prev) => {
          if (prev <= 0.1) {
            return 0;
          }
          return prev - 0.1; // decrement in 100ms intervals for smooth progress bar
        });
      }, 100);
    } else {
      if (timerRef.current) clearInterval(timerRef.current);
    }

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [lastOpenedWebsite, isPaused]);

  if (!lastOpenedWebsite) return null;

  const progressPercentage = (timeLeft / 10) * 100;

  return (
    <motion.div
      id="tool-redirect-drawer"
      initial={{ opacity: 0, scale: 0.9, y: 50 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.9, y: 50 }}
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      className="absolute bottom-28 left-4 right-4 z-30 max-w-md mx-auto bg-zinc-900/95 border-2 border-pink-500/30 rounded-2xl shadow-[0_8px_32px_rgba(236,72,153,0.25)] backdrop-blur-xl overflow-hidden group/drawer"
    >
      <div className="p-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-pink-950/50 rounded-xl border border-pink-500/20 group-hover/drawer:border-pink-500/40 transition-colors duration-300">
            <ExternalLink className="w-5 h-5 text-pink-400 animate-pulse" />
          </div>
          <div className="text-left">
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] text-pink-400 font-bold tracking-widest uppercase">Mahi triggered a Tool</span>
              {isPaused && (
                <span className="text-[8px] font-mono font-bold bg-pink-500/20 text-pink-300 px-1.5 py-0.2 rounded-full uppercase tracking-wider animate-pulse">
                  Paused
                </span>
              )}
            </div>
            <p className="text-sm text-white font-medium">Opening {lastOpenedWebsite.siteName}</p>
          </div>
        </div>
        
        <div className="flex items-center gap-2">
          <a
            href={lastOpenedWebsite.url}
            target="_blank"
            rel="noopener noreferrer"
            className="px-3 py-1.5 bg-pink-500 hover:bg-pink-400 transition-colors text-black text-xs font-bold rounded-lg flex items-center gap-1 cursor-pointer"
            onClick={onClose}
          >
            Go <ExternalLink className="w-3 h-3" />
          </a>
          <button
            onClick={onClose}
            className="p-1.5 text-zinc-400 hover:text-white hover:bg-white/5 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Timer Progress Bar (Smooth & Sleek) */}
      <div className="w-full h-1 bg-white/5 relative">
        <div
          className="h-full bg-gradient-to-r from-pink-500 to-purple-500 transition-all duration-100 ease-linear"
          style={{ width: `${progressPercentage}%` }}
        />
        {/* Subtle timer label that shows up on hover */}
        <div className="absolute right-2 -top-5 opacity-0 group-hover/drawer:opacity-100 transition-opacity duration-300 flex items-center space-x-1 text-[9px] font-mono text-zinc-400 bg-black/80 px-1.5 py-0.5 rounded border border-white/5">
          <Clock className="w-2.5 h-2.5 text-pink-400" />
          <span>{Math.ceil(timeLeft)}s left</span>
        </div>
      </div>
    </motion.div>
  );
};
