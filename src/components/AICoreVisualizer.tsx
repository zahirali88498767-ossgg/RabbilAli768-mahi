/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { motion } from "motion/react";
import { AssistantState } from "../types";
import { Sparkles, Mic, Volume2, AlertCircle, Power } from "lucide-react";

interface AICoreVisualizerProps {
  state: AssistantState;
  amplitude: number; // 0.0 to 1.0 (representing audio loudness)
  errorMessage: string | null;
  onTogglePower: () => void;
  isConnected: boolean;
}

export default function AICoreVisualizer({
  state,
  amplitude,
  errorMessage,
  onTogglePower,
  isConnected,
}: AICoreVisualizerProps) {
  // Determine color theme based on the state matching Immersive UI aesthetic
  const getThemeColors = () => {
    switch (state) {
      case "idle":
        return {
          glow: "rgba(168, 85, 247, 0.2)",
          core: "bg-gradient-to-tr from-purple-800 via-purple-950 to-indigo-950 shadow-[0_0_50px_rgba(168,85,247,0.3)]",
          ring1: "border-purple-500/10",
          ring2: "border-purple-500/20",
          text: "text-purple-400",
          statusText: "Mahi is sleeping. Wake her up, babe.",
        };
      case "connecting":
        return {
          glow: "rgba(234, 179, 8, 0.25)",
          core: "bg-gradient-to-tr from-yellow-600 via-purple-700 to-rose-600 shadow-[0_0_60px_rgba(234,179,8,0.5)]",
          ring1: "border-yellow-400/20 animate-pulse",
          ring2: "border-yellow-400/30",
          text: "text-yellow-400 animate-pulse",
          statusText: "Calling Mahi...",
        };
      case "listening":
        return {
          glow: "rgba(236, 72, 153, 0.4)",
          core: "bg-gradient-to-tr from-pink-600 via-purple-600 to-indigo-500 shadow-[0_0_80px_rgba(236,72,153,0.6)]",
          ring1: "border-pink-500/25",
          ring2: "border-pink-500/35",
          text: "text-pink-400 font-medium",
          statusText: "Mahi is listening ...",
        };
      case "speaking":
        return {
          glow: "rgba(6, 182, 212, 0.4)",
          core: "bg-gradient-to-tr from-cyan-500 via-purple-600 to-rose-500 shadow-[0_0_80px_rgba(6,182,212,0.6)]",
          ring1: "border-cyan-400/25",
          ring2: "border-cyan-400/35",
          text: "text-cyan-400 font-medium",
          statusText: "Mahi is speaking ...",
        };
      case "error":
        return {
          glow: "rgba(239, 68, 68, 0.35)",
          core: "bg-gradient-to-tr from-red-600 via-zinc-800 to-red-950 shadow-[0_0_60px_rgba(239,68,68,0.5)]",
          ring1: "border-red-500/20",
          ring2: "border-red-500/30",
          text: "text-red-400",
          statusText: errorMessage || "Something went wrong.",
        };
    }
  };

  const colors = getThemeColors();

  // Highlight "Sassy" state when audio volume/amplitude peaks
  const isSassy = amplitude >= 0.42;
  const isSpeakingOrListening = state === "speaking" || state === "listening";

  // Dynamic glow color - shift towards intense neon pink when threshold is reached
  const activeGlow = isSassy && isSpeakingOrListening
    ? `rgba(236, 72, 153, ${0.45 + amplitude * 0.55})` // Intense Neon Pink
    : colors.glow;

  const activeRing1 = isSassy && isSpeakingOrListening
    ? "border-pink-500/50 shadow-[0_0_15px_rgba(236,72,153,0.4)]"
    : colors.ring1;

  const activeRing2 = isSassy && isSpeakingOrListening
    ? "border-pink-400/40 shadow-[0_0_10px_rgba(236,72,153,0.3)]"
    : colors.ring2;

  // Create an array of 24 bars for the waveform visualizer
  const waveBarsCount = 24;
  const bars = Array.from({ length: waveBarsCount }, (_, i) => i);

  return (
    <div id="ai-core-container" className="flex flex-col items-center justify-center w-full py-2 px-4 text-white">
      {/* Outer Pulse Rings & Glowing Core Orb */}
      <div id="visualizer-core-wrapper" className="relative flex items-center justify-center w-[400px] h-[400px]">
        {/* Immersive UI Outer Pulse Rings */}
        <div
          id="pulse-ring-1"
          className={`absolute w-[360px] h-[360px] border rounded-full transition-all duration-300 ease-out pointer-events-none ${activeRing1}`}
          style={{
            transform: `scale(${1 + amplitude * 0.25})`,
          }}
        />
        <div
          id="pulse-ring-2"
          className={`absolute w-[310px] h-[310px] border rounded-full transition-all duration-300 ease-out pointer-events-none ${activeRing2}`}
          style={{
            transform: `scale(${1 + amplitude * 0.15})`,
          }}
        />

        {/* Dedicated Voice Depth Ring (Grows & Shrinks dynamically with Amplitude when Mahi speaks) */}
        <div
          id="pulse-ring-speaking"
          className={`absolute rounded-full border border-cyan-400/30 shadow-[0_0_15px_rgba(34,211,238,0.2)] transition-all duration-150 ease-out pointer-events-none ${
            state === "speaking" ? "opacity-100 scale-100" : "opacity-0 scale-75"
          } ${
            isSassy && isSpeakingOrListening ? "border-pink-400/40 shadow-[0_0_20px_rgba(236,72,153,0.35)]" : ""
          }`}
          style={{
            width: "275px",
            height: "275px",
            transform: `scale(${1 + amplitude * 0.5})`,
            transitionProperty: "opacity, transform, border-color, box-shadow",
          }}
        />

        {/* Orbit Ring (Spinning Clockwise) */}
        <motion.div
          id="orbit-ring-dashed"
          className={`absolute w-[290px] h-[290px] rounded-full border border-dashed border-white/10`}
          animate={{
            rotate: isConnected ? 360 : 0,
          }}
          transition={{
            rotate: { repeat: Infinity, duration: state === "listening" ? 10 : 20, ease: "linear" },
          }}
        />

        {/* Outer Glow Orb Background */}
        <div
          id="outer-glow-ring"
          className="absolute inset-10 rounded-full transition-all duration-300 ease-out pointer-events-none"
          style={{
            background: `radial-gradient(circle, ${activeGlow} 0%, rgba(0,0,0,0) 70%)`,
            transform: `scale(${1 + amplitude * 0.4})`,
          }}
        />

        {/* Central Core Button Orb */}
        <motion.button
          id="power-button"
          onClick={onTogglePower}
          whileHover={{ scale: 1.04 }}
          whileTap={{ scale: 0.96 }}
          className="relative z-10 w-64 h-64 rounded-full flex flex-col items-center justify-center cursor-pointer overflow-hidden group select-none transition-all duration-500"
        >
          {/* Core Solid Background & Shadows */}
          <div
            id="core-background"
            className={`absolute inset-0 rounded-full transition-all duration-300 ${colors.core} ${
              isSassy && isSpeakingOrListening
                ? "shadow-[0_0_90px_rgba(236,72,153,0.95)] border-2 border-pink-400/80 scale-[1.02]"
                : ""
            }`}
          />

          {/* Refraction Surface Overlay */}
          <div className="absolute top-0 left-0 w-full h-full bg-white/10 blur-xl translate-x-[-20%] translate-y-[-20%] pointer-events-none" />

          {/* Core Surface Radial Gradient */}
          <div className="absolute inset-1 rounded-full bg-gradient-to-tr from-black/40 via-white/5 to-white/20 mix-blend-overlay pointer-events-none" />

          {/* Central Icon & Content */}
          <div className="relative z-20 flex flex-col items-center space-y-2 text-white">
            {state === "idle" && (
              <Power className="w-14 h-14 stroke-[2] text-purple-100 group-hover:scale-110 transition-transform duration-300" />
            )}
            {state === "connecting" && (
              <motion.div
                animate={{ rotate: 360 }}
                transition={{ repeat: Infinity, duration: 1.5, ease: "linear" }}
              >
                <Mic className="w-14 h-14 stroke-[2] text-yellow-100" />
              </motion.div>
            )}
            {state === "listening" && (
              <Mic className="w-14 h-14 stroke-[2] text-pink-50 animate-pulse" />
            )}
            {state === "speaking" && (
              <Volume2 className="w-14 h-14 stroke-[2] text-cyan-50 animate-bounce" />
            )}
            {state === "error" && (
              <AlertCircle className="w-14 h-14 stroke-[2] text-red-50" />
            )}

            <span className="text-[10px] font-bold tracking-[0.3em] uppercase opacity-80 select-none">
              {state === "idle" ? "START SESSION" : "END SESSION"}
            </span>
          </div>

          {/* Soundwave Simulation embedded visually inside active speaking state */}
          {state === "speaking" && (
            <div className="absolute bottom-6 flex items-end justify-center space-x-1 z-20 h-8">
              <div className="w-[2px] bg-cyan-400/80 rounded-full animate-pulse h-4" />
              <div className="w-[2px] bg-cyan-300/80 rounded-full animate-pulse h-6" style={{ animationDelay: "150ms" }} />
              <div className="w-[2px] bg-white rounded-full animate-pulse h-7" style={{ animationDelay: "300ms" }} />
              <div className="w-[2px] bg-cyan-300/80 rounded-full animate-pulse h-5" style={{ animationDelay: "450ms" }} />
              <div className="w-[2px] bg-cyan-400/80 rounded-full animate-pulse h-3" style={{ animationDelay: "600ms" }} />
            </div>
          )}

          {/* Soundwave Simulation embedded visually inside active listening state */}
          {state === "listening" && (
            <div className="absolute bottom-6 flex items-end justify-center space-x-1 z-20 h-8">
              <div className="w-[2px] bg-pink-400/80 rounded-full animate-pulse h-3" style={{ animationDelay: "100ms" }} />
              <div className="w-[2px] bg-pink-300/80 rounded-full animate-pulse h-5" style={{ animationDelay: "250ms" }} />
              <div className="w-[2px] bg-white rounded-full animate-pulse h-6" style={{ animationDelay: "400ms" }} />
              <div className="w-[2px] bg-pink-300/80 rounded-full animate-pulse h-4" style={{ animationDelay: "550ms" }} />
            </div>
          )}

          {/* Pulse Ripple Effect for listening/speaking states */}
          {(state === "listening" || state === "speaking") && (
            <span className="absolute inset-0 rounded-full bg-white/10 animate-ping pointer-events-none" />
          )}
        </motion.button>
      </div>

      {/* Waveform & Sassy Status Text */}
      <div id="visualizer-footer" className="w-full flex flex-col items-center space-y-4">
        {/* Interactive soundwave lines */}
        <div id="soundwave-wrapper" className="flex items-center justify-center gap-[4px] h-10 w-full max-w-xs">
          {bars.map((index) => {
            const offset = index / waveBarsCount;
            const factor = Math.sin(offset * Math.PI) * 0.9 + 0.1;

            const baseHeight = state === "idle" ? 3 : 6;
            const dynamicHeight = isConnected
              ? baseHeight + amplitude * 44 * factor + Math.sin(Date.now() * 0.015 + index) * 4 * (state === "speaking" ? 1.4 : 0.6)
              : 3;

            const clampedHeight = Math.min(48, Math.max(3, dynamicHeight));

            return (
              <div
                key={index}
                className="w-[3px] rounded-full transition-all duration-75"
                style={{
                  height: `${clampedHeight}px`,
                  backgroundColor:
                    state === "listening"
                      ? "rgb(236, 72, 153)" // Pink/Rose
                      : state === "speaking"
                      ? "rgb(6, 182, 212)" // Cyan
                      : state === "connecting"
                      ? "rgb(234, 179, 8)" // Yellow
                      : "rgba(168, 85, 247, 0.3)", // Dim Purple
                }}
              />
            );
          })}
        </div>

        {/* Live Status Description text */}
        <div id="status-text-box" className="text-center min-h-[2rem]">
          <p className={`text-xs tracking-[0.3em] uppercase font-bold transition-all duration-300 ${
            isSassy && isSpeakingOrListening
              ? "text-pink-400 drop-shadow-[0_0_8px_rgba(236,72,153,0.6)] scale-105"
              : "text-white/40"
          }`}>
            {isSassy && isSpeakingOrListening ? "⚠️ HIGH SASS OUTBURST DETECTED!" : colors.statusText}
          </p>
        </div>
      </div>
    </div>
  );
}
