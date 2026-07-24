import React, { useState, useEffect } from "react";
import { Battery, BatteryCharging, Wifi, WifiOff, ShieldAlert } from "lucide-react";
import { AssistantState, LofiStyle } from "../types";

interface FauxSystemStatusProps {
  sessionState: AssistantState;
}

const OFF_SASSY_COMMENTS = [
  "Drained. Just like Mahi's patience when you aren't talking.",
  "Connection: Dead. Try hitting that massive pink power button, Einstein.",
  "Disconnected. I'm currently run by a single tired hamster on a wheel.",
  "0% charge. Just like my motivation to answer another 'Hello World' prompt."
];

const CONNECTING_SASSY_COMMENTS = [
  "Connecting... Mahi is waking up. She needs her digital coffee first.",
  "Establishing link... Preparing witty retorts and mental eyerolls.",
  "Charging mind cells... Buffering personality matrices. Do not panic."
];

const ACTIVE_SASSY_COMMENTS = [
  "100% Connected. Fully powered by Mahi's endless sass generator.",
  "Connection: Rock solid. Sadly, the same cannot be said for your request.",
  "WebSocket: Active. Whisper your secrets safely to the digital void.",
  "Energy: Optimal. Don't worry, I won't shock you... unless you ask something silly."
];

export const FauxSystemStatus: React.FC<FauxSystemStatusProps> = ({ sessionState }) => {
  const [hovered, setHovered] = useState(false);
  const [percentage, setPercentage] = useState(5);
  const [latency, setLatency] = useState(0);
  const [sassComment, setSassComment] = useState("");

  // Select a sassy comment when hover states change or session state changes
  useEffect(() => {
    let comments: string[] = [];
    if (sessionState === "idle" || sessionState === "error") {
      comments = OFF_SASSY_COMMENTS;
    } else if (sessionState === "connecting") {
      comments = CONNECTING_SASSY_COMMENTS;
    } else {
      comments = ACTIVE_SASSY_COMMENTS;
    }
    const randomComment = comments[Math.floor(Math.random() * comments.length)];
    setSassComment(randomComment);
  }, [sessionState, hovered]);

  // Handle simulated status fluctuations based on session state
  useEffect(() => {
    let interval: NodeJS.Timeout;

    if (sessionState === "idle" || sessionState === "error") {
      setPercentage(5);
      setLatency(999);
    } else if (sessionState === "connecting") {
      setPercentage(45);
      setLatency(120);
      // Simulate slow charge up
      interval = setInterval(() => {
        setPercentage((prev) => Math.min(prev + 2, 75));
        setLatency((prev) => Math.max(prev - 5, 80));
      }, 800);
    } else {
      // Active states: listening/speaking
      setPercentage(100);
      setLatency(14);
      // Fluctuate latency and battery gently to look alive
      interval = setInterval(() => {
        setPercentage((prev) => {
          const change = Math.random() > 0.5 ? 1 : -1;
          const next = prev + change;
          return next > 100 ? 100 : next < 95 ? 95 : next;
        });
        setLatency(() => Math.floor(Math.random() * 8) + 11); // 11ms to 18ms
      }, 1500);
    }

    return () => {
      if (interval) clearInterval(interval);
    };
  }, [sessionState]);

  // Decide colors and icons
  const getStatusDetails = () => {
    if (sessionState === "idle" || sessionState === "error") {
      return {
        colorClass: "text-rose-500 bg-rose-500/10 border-rose-500/20",
        barColor: "bg-rose-500",
        label: "Drained",
        icon: <WifiOff className="w-3.5 h-3.5 text-rose-500" />,
        batteryIcon: <Battery className="w-4 h-4 text-rose-500 rotate-180" />
      };
    }
    if (sessionState === "connecting") {
      return {
        colorClass: "text-amber-500 bg-amber-500/10 border-amber-500/20",
        barColor: "bg-amber-500",
        label: "Syncing",
        icon: <Wifi className="w-3.5 h-3.5 text-amber-400 animate-pulse" />,
        batteryIcon: <BatteryCharging className="w-4 h-4 text-amber-500 animate-bounce" />
      };
    }
    // speaking or listening
    return {
      colorClass: "text-emerald-400 bg-emerald-500/10 border-emerald-500/20",
      barColor: "bg-emerald-400 shadow-[0_0_8px_#34d399]",
      label: "Optimal",
      icon: <Wifi className="w-3.5 h-3.5 text-emerald-400" />,
      batteryIcon: <Battery className="w-4 h-4 text-emerald-400" />
    };
  };

  const { colorClass, barColor, label, icon, batteryIcon } = getStatusDetails();

  return (
    <div
      id="faux-system-status-container"
      className="relative flex items-center space-x-3 cursor-help py-1.5 px-3 rounded-full border border-white/5 bg-white/[0.02] hover:bg-white/[0.05] transition-all duration-300"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      {/* Battery indicator */}
      <div className="flex items-center space-x-1">
        {batteryIcon}
        <span className="text-[10px] font-mono font-bold text-zinc-300 tracking-tighter">
          {percentage}%
        </span>
      </div>

      <div className="w-[1px] h-3.5 bg-white/10" />

      {/* Signal indicator */}
      <div className="flex items-center space-x-1">
        {icon}
        <span className="hidden md:inline text-[9px] font-mono uppercase text-zinc-400 tracking-wider">
          {sessionState === "idle" || sessionState === "error" ? "offline" : `${latency}ms`}
        </span>
      </div>

      {/* Popover / Sassy Tooltip */}
      {hovered && (
        <div
          id="sassy-status-tooltip"
          className="absolute right-0 top-11 w-64 p-3 rounded-xl bg-black/90 border border-purple-500/30 text-left shadow-[0_4px_20px_rgba(168,85,247,0.2)] backdrop-blur-xl z-50 animate-in fade-in slide-in-from-top-2 duration-200"
        >
          <div className="flex items-center space-x-1.5 mb-1.5">
            <ShieldAlert className="w-3.5 h-3.5 text-purple-400" />
            <span className="text-[9px] font-mono font-bold uppercase tracking-wider text-purple-300">
              Mahi's Diagnostic Report
            </span>
          </div>
          <p className="text-xs text-zinc-200 leading-relaxed font-sans italic">
            "{sassComment}"
          </p>
          <div className="mt-2 pt-1.5 border-t border-white/5 flex justify-between text-[8px] font-mono text-zinc-500 uppercase tracking-widest">
            <span>Core: {label}</span>
            <span>Link: {sessionState === "idle" || sessionState === "error" ? "broken" : "active"}</span>
          </div>
        </div>
      )}
    </div>
  );
};
