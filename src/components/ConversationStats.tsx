import React, { useState, useEffect, useRef } from "react";
import { Flame, MessageSquare, TrendingUp, Sparkles, Zap, RotateCcw } from "lucide-react";
import { AssistantState } from "../types";

interface ConversationStatsProps {
  sessionState: AssistantState;
  lofiStyle: string;
}

export const ConversationStats: React.FC<ConversationStatsProps> = ({ sessionState, lofiStyle }) => {
  const [conversationsCompleted, setConversationsCompleted] = useState<number>(() => {
    const saved = localStorage.getItem("mahi_conversations_completed");
    return saved ? parseInt(saved, 10) : 3; // Starts with 3 completed sessions for seasoned feel
  });

  const [sassLevel, setSassLevel] = useState<number>(55);
  const [interactionCount, setInteractionCount] = useState<number>(() => {
    const saved = localStorage.getItem("mahi_interactions_count");
    return saved ? parseInt(saved, 10) : 18;
  });

  const [activeDuration, setActiveDuration] = useState<number>(0);
  const previousStateRef = useRef<AssistantState>(sessionState);
  const previousStyleRef = useRef<string>(lofiStyle);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  // Load persistence
  useEffect(() => {
    localStorage.setItem("mahi_conversations_completed", conversationsCompleted.toString());
  }, [conversationsCompleted]);

  useEffect(() => {
    localStorage.setItem("mahi_interactions_count", interactionCount.toString());
  }, [interactionCount]);

  // Track state transitions to calculate stats
  useEffect(() => {
    // Increment interactions on any active conversation phase switch
    if (sessionState !== previousStateRef.current) {
      if (sessionState !== "idle" && sessionState !== "error") {
        setInteractionCount((prev) => prev + 1);
        // Spike sass level on interaction
        setSassLevel((prev) => Math.min(100, prev + Math.floor(Math.random() * 8) + 4));
      }

      // If transition from active/connecting back to idle, increment completed conversations
      if (
        sessionState === "idle" &&
        (previousStateRef.current === "speaking" || previousStateRef.current === "listening" || previousStateRef.current === "connecting")
      ) {
        setConversationsCompleted((prev) => prev + 1);
      }

      previousStateRef.current = sessionState;
    }
  }, [sessionState]);

  // Track style changes (Mahi gets sassy when you change the atmosphere!)
  useEffect(() => {
    if (lofiStyle !== previousStyleRef.current) {
      setSassLevel((prev) => Math.min(100, prev + 12)); // Sarcasm spikes because she has to change music for you
      setInteractionCount((prev) => prev + 1);
      previousStyleRef.current = lofiStyle;
    }
  }, [lofiStyle]);

  // Natural decay of Sass level toward comfortable sassy zone (45% - 60%)
  useEffect(() => {
    const interval = setInterval(() => {
      setSassLevel((prev) => {
        if (sessionState === "speaking") {
          // Speak mode heats up the sass
          return Math.min(100, prev + 1.5);
        }
        // Otherwise slowly cool down/decay toward baseline of 50
        if (prev > 50) {
          return Math.max(50, prev - 0.5);
        } else if (prev < 50) {
          return Math.min(50, prev + 0.3);
        }
        return prev;
      });
    }, 2000);

    return () => clearInterval(interval);
  }, [sessionState]);

  // Track active session timer
  useEffect(() => {
    if (sessionState !== "idle" && sessionState !== "error") {
      timerRef.current = setInterval(() => {
        setActiveDuration((prev) => prev + 1);
      }, 1000);
    } else {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    }

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [sessionState]);

  // Determine Sarcasm Rank / Sass description
  const getSassRank = (level: number) => {
    if (level < 20) return { title: "Polite (Boring)", color: "text-zinc-400" };
    if (level < 45) return { title: "Mild Eye-Rolls", color: "text-amber-400/90" };
    if (level < 65) return { title: "Witty & Playful", color: "text-pink-400" };
    if (level < 85) return { title: "Highly Sarcastic", color: "text-purple-400" };
    return { title: "Absolute Savage", color: "text-red-400 font-bold tracking-wide animate-pulse" };
  };

  const currentRank = getSassRank(sassLevel);

  // Reset metrics
  const handleReset = () => {
    if (window.confirm("Do you really want to reset Mahi's relationship metrics? She might remember this...")) {
      setConversationsCompleted(0);
      setInteractionCount(0);
      setSassLevel(45);
      setActiveDuration(0);
    }
  };

  const formatDuration = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  return (
    <div
      id="conversation-stats-dashboard"
      className="w-full bg-white/[0.02] border border-white/5 backdrop-blur-md rounded-2xl p-4 space-y-4 shadow-xl"
    >
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-2">
          <TrendingUp className="w-4 h-4 text-pink-500" />
          <span className="text-[11px] font-bold tracking-[0.15em] uppercase text-zinc-200">
            Mahi Relationship Status
          </span>
        </div>
        <button
          onClick={handleReset}
          title="Reset stats"
          className="p-1 rounded-md text-zinc-500 hover:text-zinc-300 hover:bg-white/5 transition-colors cursor-pointer"
        >
          <RotateCcw className="w-3 h-3" />
        </button>
      </div>

      {/* Primary Metrics Grid */}
      <div className="grid grid-cols-2 gap-3">
        {/* Metric 1: Conversations */}
        <div className="bg-black/30 p-3 rounded-xl border border-white/5 flex flex-col justify-between">
          <div className="flex items-center justify-between text-zinc-400">
            <span className="text-[9px] uppercase tracking-wider font-semibold">Chats Completed</span>
            <MessageSquare className="w-3.5 h-3.5 text-pink-400/80" />
          </div>
          <div className="mt-2 flex items-baseline space-x-1.5">
            <span className="text-xl font-mono font-bold text-zinc-100">{conversationsCompleted}</span>
            <span className="text-[9px] text-zinc-500 uppercase tracking-widest">sessions</span>
          </div>
        </div>

        {/* Metric 2: Interaction count */}
        <div className="bg-black/30 p-3 rounded-xl border border-white/5 flex flex-col justify-between">
          <div className="flex items-center justify-between text-zinc-400">
            <span className="text-[9px] uppercase tracking-wider font-semibold">Chemistry Points</span>
            <Sparkles className="w-3.5 h-3.5 text-purple-400/80" />
          </div>
          <div className="mt-2 flex items-baseline space-x-1.5">
            <span className="text-xl font-mono font-bold text-zinc-100">{interactionCount}</span>
            <span className="text-[9px] text-zinc-500 uppercase tracking-widest">pings</span>
          </div>
        </div>
      </div>

      {/* Sass Level Progress Bar */}
      <div className="space-y-1.5 pt-1">
        <div className="flex justify-between items-center text-[10px]">
          <span className="text-zinc-400 font-medium">Sass Level:</span>
          <span className={`font-mono font-bold ${currentRank.color}`}>{sassLevel}% ({currentRank.title})</span>
        </div>
        <div className="h-2 w-full bg-white/5 rounded-full overflow-hidden relative border border-white/5">
          <div
            className="h-full bg-gradient-to-r from-pink-500 via-purple-500 to-red-500 transition-all duration-1000 ease-out rounded-full"
            style={{ width: `${sassLevel}%` }}
          />
          {sassLevel > 75 && (
            <div className="absolute inset-0 bg-white/20 animate-pulse rounded-full" />
          )}
        </div>
      </div>

      {/* Status Details / Active Session Timer */}
      <div className="flex items-center justify-between pt-1 border-t border-white/5 text-[9px] font-mono text-zinc-500 uppercase tracking-wider">
        <div className="flex items-center space-x-1">
          <Zap className="w-3 h-3 text-yellow-400" />
          <span>Active time: {formatDuration(activeDuration)}</span>
        </div>
        <div className="flex items-center space-x-1">
          <span>Mode: {sessionState === "speaking" ? "Talkative" : sessionState === "listening" ? "Attentive" : "Hibernating"}</span>
        </div>
      </div>
    </div>
  );
};
