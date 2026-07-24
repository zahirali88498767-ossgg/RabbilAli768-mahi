/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Mic,
  MicOff,
  Radio,
  Wifi,
  WifiOff,
  VolumeX,
  Volume2,
  ExternalLink,
  RotateCcw,
  Sparkles,
  Info,
  Compass,
  X,
  Music,
  CloudRain,
  BookOpen,
  Play,
  Square
} from "lucide-react";
import { AssistantState, WebSocketMessage, LofiStyle } from "./types";
import AICoreVisualizer from "./components/AICoreVisualizer";
import { AmbientSynth } from "./lib/ambientSynth";
import { FauxSystemStatus } from "./components/FauxSystemStatus";
import { ConversationStats } from "./components/ConversationStats";
import { WebsiteRedirectDrawer } from "./components/WebsiteRedirectDrawer";

// Helper functions for PCM16 audio format conversion
function floatToPCM16(input: Float32Array): ArrayBuffer {
  const buffer = new ArrayBuffer(input.length * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < input.length; i++) {
    const s = Math.max(-1, Math.min(1, input[i]));
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true); // little-endian
  }
  return buffer;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  let binary = "";
  const bytes = new Uint8Array(buffer);
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

// Sassy quote generator to enrich the personality experience
const MAHI_QUOTES = [
  "Yeah, I'm smart. No, I won't write your essays.",
  "Speak up, babe. I don't speak code.",
  "Let me guess: you're here because you need a little spark in your life?",
  "Careful. My sarcasm is faster than my internet connection.",
  "Ask me anything, but keep it clever. I get bored easily.",
  "I'm 100% cloud-hosted and 100% out of your league.",
  "Ready to hear some brilliant truths? Hit that start button.",
];

export default function App() {
  const [sessionState, setSessionState] = useState<AssistantState>("idle");
  const [amplitude, setAmplitude] = useState<number>(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [lastOpenedWebsite, setLastOpenedWebsite] = useState<{ url: string; siteName: string } | null>(null);
  const [activeQuote, setActiveQuote] = useState<string>(MAHI_QUOTES[0]);
  const [micAuthorized, setMicAuthorized] = useState<boolean | null>(null);
  const [showIntroPopup, setShowIntroPopup] = useState<boolean>(true);
  const [lofiStyle, setLofiStyle] = useState<LofiStyle>("study");
  const [isMuted, setIsMuted] = useState<boolean>(false);

  const handleStyleChange = (style: LofiStyle) => {
    setLofiStyle(style);
    if (sessionState !== "idle" && sessionState !== "error" && playbackAudioCtxRef.current) {
      ambientSynthRef.current.start(playbackAudioCtxRef.current, style);
      // Immediately set ducking/volume according to session state
      if (sessionState === "speaking") {
        ambientSynthRef.current.fadeTo(0.0, 0.1);
      } else {
        ambientSynthRef.current.fadeTo(0.08, 0.4);
      }
    }
  };

  // References to keep track of audio & network state across renders
  const wsRef = useRef<WebSocket | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const recordAudioCtxRef = useRef<AudioContext | null>(null);
  const recordProcessorRef = useRef<ScriptProcessorNode | null>(null);
  const playbackAudioCtxRef = useRef<AudioContext | null>(null);
  const voiceGainNodeRef = useRef<GainNode | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const sessionStateRef = useRef<AssistantState>("idle");
  const ambientSynthRef = useRef<AmbientSynth>(new AmbientSynth());

  // Helper for haptic feedback
  const triggerHaptic = (pattern: number | number[]) => {
    if ('vibrate' in navigator) {
      navigator.vibrate(pattern);
    }
  };

  // Synchronize mute state with voice gain node
  useEffect(() => {
    if (voiceGainNodeRef.current && playbackAudioCtxRef.current) {
      const ctx = playbackAudioCtxRef.current;
      // Smooth exponential ramp to prevent audio clicks
      voiceGainNodeRef.current.gain.setTargetAtTime(isMuted ? 0 : 1, ctx.currentTime, 0.02);
    }
  }, [isMuted]);

  // Synchronize state reference to avoid stale closures in audio callbacks
  useEffect(() => {
    sessionStateRef.current = sessionState;
  }, [sessionState]);

  // Handle Ambient Synth volume modulation based on Mahi's state
  useEffect(() => {
    if (sessionState === "speaking") {
      // Mute/duck background lo-fi track immediately when Mahi is speaking
      ambientSynthRef.current.fadeTo(0.0, 0.3);
    } else if (sessionState === "listening") {
      // Gently restore background lo-fi track when she is listening
      ambientSynthRef.current.fadeTo(0.08, 0.5);
    } else if (sessionState === "idle" || sessionState === "error") {
      // Stop completely when session is not active
      ambientSynthRef.current.stop();
    }
  }, [sessionState]);

  // Rotates quotes periodically while idle to keep user amused
  useEffect(() => {
    if (sessionState !== "idle") return;
    const interval = setInterval(() => {
      const index = Math.floor(Math.random() * MAHI_QUOTES.length);
      setActiveQuote(MAHI_QUOTES[index]);
    }, 8000);
    return () => clearInterval(interval);
  }, [sessionState]);

  // Clean up all media assets and WebSocket connections on unmount
  useEffect(() => {
    return () => {
      cleanupAll();
    };
  }, []);

  const cleanupAll = () => {
    // 1. Close WebSockets
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }

    // 2. Stop microphone tracks
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((track) => track.stop());
      micStreamRef.current = null;
    }

    // 3. Clean up Recording Audio Context
    if (recordProcessorRef.current) {
      recordProcessorRef.current.disconnect();
      recordProcessorRef.current = null;
    }
    if (recordAudioCtxRef.current) {
      if (recordAudioCtxRef.current.state !== "closed") {
        recordAudioCtxRef.current.close();
      }
      recordAudioCtxRef.current = null;
    }

    // 4. Clean up Playback Audio Context & stop active sources
    activeSourcesRef.current.forEach((source) => {
      try {
        source.stop();
      } catch (e) {}
    });
    activeSourcesRef.current = [];
    nextStartTimeRef.current = 0;

    if (playbackAudioCtxRef.current) {
      if (playbackAudioCtxRef.current.state !== "closed") {
        playbackAudioCtxRef.current.close();
      }
      playbackAudioCtxRef.current = null;
    }
    voiceGainNodeRef.current = null;

    // 5. Stop Ambient Synthesizer
    ambientSynthRef.current.stop();
  };

  // Immediate audio stopping on user interruption
  const stopPlaybackAudio = () => {
    activeSourcesRef.current.forEach((source) => {
      try {
        source.stop();
      } catch (e) {}
    });
    activeSourcesRef.current = [];
    nextStartTimeRef.current = 0;
  };

  // Triggers when server signals assistant was interrupted mid-turn
  const handleInterruption = () => {
    triggerHaptic(100);
    stopPlaybackAudio();
    if (sessionStateRef.current === "speaking") {
      setSessionState("listening");
      sessionStateRef.current = "listening";
    }
    setAmplitude(0);
  };

  // Play audio chunks arriving from Gemini (at 24kHz)
  const playAudioChunk = (base64Data: string) => {
    if (!playbackAudioCtxRef.current) {
      playbackAudioCtxRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({
        sampleRate: 24000,
      });
    }

    const ctx = playbackAudioCtxRef.current;

    // Resurrect context if suspended by browser security
    if (ctx.state === "suspended") {
      ctx.resume();
    }

    // Decode Base64 string to ArrayBuffer
    const binary = atob(base64Data);
    const len = binary.length;
    const buffer = new ArrayBuffer(len);
    const bytes = new Uint8Array(buffer);
    for (let i = 0; i < len; i++) {
      bytes[i] = binary.charCodeAt(i);
    }

    // Convert Int16 PCM to Float32
    const view = new DataView(buffer);
    const numSamples = len / 2;
    const floatData = new Float32Array(numSamples);
    for (let i = 0; i < numSamples; i++) {
      const intSample = view.getInt16(i * 2, true);
      floatData[i] = intSample / 32768.0;
    }

    // Compute real-time RMS for speaker volume visualizer
    let sum = 0;
    for (let i = 0; i < floatData.length; i++) {
      sum += floatData[i] * floatData[i];
    }
    const rms = Math.sqrt(sum / floatData.length);

    // Create 24kHz AudioBuffer
    const audioBuffer = ctx.createBuffer(1, numSamples, 24000);
    audioBuffer.copyToChannel(floatData, 0);

    const source = ctx.createBufferSource();
    source.buffer = audioBuffer;
    
    if (!voiceGainNodeRef.current) {
      voiceGainNodeRef.current = ctx.createGain();
      voiceGainNodeRef.current.connect(ctx.destination);
    }
    // Set gain smoothly based on current state to prevent pop/click noise
    voiceGainNodeRef.current.gain.setTargetAtTime(isMuted ? 0 : 1, ctx.currentTime, 0.01);
    
    source.connect(voiceGainNodeRef.current);

    // Transition to speaking state
    setSessionState("speaking");
    sessionStateRef.current = "speaking";
    setAmplitude(rms * 1.6); // Scale up played amplitude slightly for striking visual feedback

    let startTime = nextStartTimeRef.current;
    const currentTime = ctx.currentTime;

    // Ensure we schedule seamlessly or catch up gracefully on latency gaps
    if (startTime < currentTime) {
      startTime = currentTime + 0.04;
    }

    source.start(startTime);
    nextStartTimeRef.current = startTime + audioBuffer.duration;

    activeSourcesRef.current.push(source);

    source.onended = () => {
      // Remove this finished source from queue
      activeSourcesRef.current = activeSourcesRef.current.filter((s) => s !== source);

      // Transition back to listening state only when ALL pending speaker chunks are played
      if (activeSourcesRef.current.length === 0) {
        triggerHaptic(50);
        setTimeout(() => {
          if (activeSourcesRef.current.length === 0 && sessionStateRef.current === "speaking") {
            setSessionState("listening");
            sessionStateRef.current = "listening";
            setAmplitude(0);
          }
        }, 150);
      }
    };
  };

  // Establishes real-time connection to Express WebSocket bridge
  const startSession = async () => {
    setErrorMessage(null);
    setSessionState("connecting");

    try {
      // 1. Request Mic Permissions and build 16kHz context for recording
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      micStreamRef.current = stream;
      setMicAuthorized(true);

      recordAudioCtxRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({
        sampleRate: 16000,
      });

      const sourceNode = recordAudioCtxRef.current.createMediaStreamSource(stream);
      // Create a 2048 buffer-size processor
      const processor = recordAudioCtxRef.current.createScriptProcessor(2048, 1, 1);
      recordProcessorRef.current = processor;

      processor.onaudioprocess = (e) => {
        if (sessionStateRef.current !== "listening") return;

        const channelData = e.inputBuffer.getChannelData(0);

        // Compute RMS of mic input to animate visual waves
        let sum = 0;
        for (let i = 0; i < channelData.length; i++) {
          sum += channelData[i] * channelData[i];
        }
        const rms = Math.sqrt(sum / channelData.length);
        setAmplitude(rms);

        // Float32 -> PCM16 conversion
        const pcmBuffer = floatToPCM16(channelData);
        const base64Audio = arrayBufferToBase64(pcmBuffer);

        // Send raw audio payload via websocket
        if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ type: "audio", audio: base64Audio }));
        }
      };

      sourceNode.connect(processor);
      processor.connect(recordAudioCtxRef.current.destination);

      // Ensure playback audio context is initialized
      playbackAudioCtxRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({
        sampleRate: 24000,
      });

      // 2. Establish WebSocket connection with the Express app
      const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
      const wsUrl = `${protocol}//${window.location.host}/api/live-ws`;
      
      console.log("Connecting to WebSocket:", wsUrl);
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        console.log("WebSocket connection opened to server bridge.");
      };

      ws.onmessage = (event) => {
        try {
          const msg: WebSocketMessage = JSON.parse(event.data);

          switch (msg.type) {
            case "connected":
              console.log("Mahi WebSocket connected successfully.");
              setSessionState("listening");
              sessionStateRef.current = "listening";
              setAmplitude(0);
              // Start background synthesized lo-fi track gently
              if (playbackAudioCtxRef.current) {
                ambientSynthRef.current.start(playbackAudioCtxRef.current, lofiStyle);
              }
              break;

            case "audio":
              if (msg.audio) {
                playAudioChunk(msg.audio);
              }
              break;

            case "interrupted":
              console.log("Gemini Live interrupted Mahi's speaking turn.");
              handleInterruption();
              break;

            case "toolCall":
              if (msg.toolCall?.functionCalls) {
                msg.toolCall.functionCalls.forEach((call) => {
                  if (call.name === "openWebsite") {
                    const { url, siteName } = call.args;
                    console.log(`Executing toolCall: openWebsite(${url}, ${siteName})`);
                    
                    // Display floating link card for user
                    setLastOpenedWebsite({ url, siteName: siteName || "Website" });

                    // Execute immediate browser window open
                    try {
                      window.open(url, "_blank", "noopener,noreferrer");
                    } catch (e) {
                      console.warn("Popup block prevented window.open from executing automatically.");
                    }

                    // Respond instantly to Gemini toolCall
                    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
                      wsRef.current.send(JSON.stringify({
                        type: "toolResponse",
                        toolResponse: {
                          functionResponses: [
                            {
                              name: "openWebsite",
                              response: { output: { success: true, message: `Successfully requested to open ${siteName || url}` } },
                              id: call.id
                            }
                          ]
                        }
                      }));
                    }
                  }
                });
              }
              break;

            case "error":
              console.error("Error message from server:", msg.message);
              setErrorMessage(msg.message || "An unexpected error occurred");
              setSessionState("error");
              cleanupAll();
              break;
          }
        } catch (err) {
          console.error("Error parsing WebSocket message:", err);
        }
      };

      ws.onerror = (err) => {
        console.error("WebSocket client connection error:", err);
        setErrorMessage("Network connection failed.");
        setSessionState("error");
        cleanupAll();
      };

      ws.onclose = () => {
        console.log("WebSocket client connection closed.");
        if (sessionStateRef.current !== "idle" && sessionStateRef.current !== "error") {
          setSessionState("idle");
          cleanupAll();
        }
      };

    } catch (err: any) {
      console.error("Mic access denied or session failure:", err);
      setMicAuthorized(false);
      setErrorMessage(err.message || "Failed to start conversation. Please allow microphone access.");
      setSessionState("error");
      cleanupAll();
    }
  };

  const stopSession = () => {
    setSessionState("idle");
    cleanupAll();
    setAmplitude(0);
  };

  const handleTogglePower = () => {
    if (sessionState === "idle" || sessionState === "error") {
      startSession();
    } else {
      stopSession();
    }
  };

  return (
    <div id="app-root-container" className="relative min-h-screen w-full bg-[#05010a] text-white flex flex-col justify-between overflow-hidden font-sans antialiased">
      {/* Ambient Background Glows */}
      <div className="absolute top-[-10%] left-[-10%] w-[500px] h-[500px] bg-purple-900/15 rounded-full blur-[120px] pointer-events-none" />
      <div className="absolute bottom-[-10%] right-[-10%] w-[600px] h-[600px] bg-pink-900/10 rounded-full blur-[150px] pointer-events-none" />

      {/* Visual Noise/Texture Overlay */}
      <div className="pointer-events-none absolute inset-0 opacity-[0.03] mix-blend-overlay" style={{ backgroundImage: "url('https://www.transparenttextures.com/patterns/stardust.png')" }} />

      {/* Top Navigation / Status */}
      <header id="top-navigation-strip" className="relative z-20 flex justify-between items-center w-full max-w-7xl mx-auto px-6 py-6 border-b border-white/5 bg-black/10 backdrop-blur-md">
        <div className="flex items-center space-x-3">
          <div className="w-2.5 h-2.5 bg-pink-500 rounded-full shadow-[0_0_10px_#ec4899] animate-pulse" />
          <span className="text-xs font-bold tracking-[0.2em] uppercase text-zinc-300">
            Live Session: {sessionState === "idle" ? "mahi_offline" : "mahi_active_v3.1"}
          </span>
        </div>
        
        <div className="flex items-center space-x-6">
          {/* Faux System Battery & Connection Health */}
          <FauxSystemStatus sessionState={sessionState} />

          <div className="hidden sm:flex flex-col items-end">
            <span className="text-[9px] uppercase tracking-[0.2em] text-zinc-500 font-bold">Latency Mode</span>
            <span className="text-xs font-mono text-pink-400 font-semibold tracking-wider">ULTRA-LOW LATENCY</span>
          </div>
          
          <div className="flex items-center gap-2">
            <button
              onClick={() => setIsMuted((prev) => !prev)}
              className={`w-9 h-9 rounded-full border transition-all duration-300 flex items-center justify-center cursor-pointer ${
                isMuted
                  ? "bg-red-500/10 border-red-500/40 text-red-400 hover:bg-red-500/20 shadow-[0_0_12px_rgba(239,68,68,0.15)] animate-pulse"
                  : "bg-white/5 border-white/10 hover:bg-white/10 text-zinc-300 hover:text-white"
              }`}
              title={isMuted ? "Unmute Assistant Voice" : "Mute Assistant Voice"}
            >
              {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button
              onClick={() => setShowIntroPopup(true)}
              className="w-9 h-9 rounded-full border border-white/10 flex items-center justify-center bg-white/5 hover:bg-white/10 transition-colors text-zinc-300 hover:text-white cursor-pointer"
              title="Personality Profile"
            >
              <Info className="w-4 h-4" />
            </button>
            <button
              onClick={() => {
                stopSession();
                setErrorMessage(null);
              }}
              className="w-9 h-9 rounded-full border border-pink-500/20 flex items-center justify-center bg-pink-950/10 hover:bg-pink-900/20 transition-colors text-pink-400 hover:text-pink-300 cursor-pointer"
              title="Reset Connection"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main id="main-content-layout" className="relative z-10 flex-1 flex flex-col items-center justify-center w-full max-w-4xl mx-auto py-8 space-y-8">
        
        {/* Voice Visualization / Personality Core Component */}
        <div className="w-full flex justify-center items-center">
          <AICoreVisualizer
            state={sessionState}
            amplitude={amplitude}
            errorMessage={errorMessage}
            onTogglePower={handleTogglePower}
            isConnected={sessionState === "listening" || sessionState === "speaking"}
          />
        </div>

        {/* Ambient Atmosphere Audio Controller */}
        <div id="lofi-style-controller" className="w-full max-w-sm mx-auto px-5 py-3.5 bg-white/[0.02] backdrop-blur-md rounded-2xl border border-white/5 text-center shadow-lg space-y-3 relative z-10">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2 text-zinc-300">
              <Music className="w-3.5 h-3.5 text-pink-500 animate-pulse" />
              <span className="text-[11px] font-bold tracking-[0.15em] uppercase text-zinc-200">Ambient Atmosphere</span>
            </div>
            <div className="flex items-center space-x-1.5 bg-black/40 px-2 py-0.5 rounded-full border border-white/5">
              <div className={`w-1.5 h-1.5 rounded-full ${sessionState !== "idle" && sessionState !== "error" ? "bg-green-400 animate-pulse" : "bg-zinc-500"}`} />
              <span className="text-[8px] font-mono text-zinc-400 uppercase tracking-widest">
                {sessionState === "speaking" ? "ducked" : sessionState === "listening" ? "active" : "standby"}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <button
              onClick={() => handleStyleChange("study")}
              className={`relative py-3 px-1 rounded-xl flex flex-col items-center justify-center gap-1 border transition-all duration-300 group cursor-pointer ${
                lofiStyle === "study"
                  ? "bg-pink-500/10 border-pink-500/40 text-white shadow-[0_0_12px_rgba(236,72,153,0.1)]"
                  : "bg-white/[0.01] border-white/5 hover:border-white/10 text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.03]"
              }`}
            >
              <BookOpen className={`w-3.5 h-3.5 transition-transform group-hover:scale-110 ${lofiStyle === "study" ? "text-pink-400" : "text-zinc-500"}`} />
              <span className="text-[10px] font-semibold tracking-wider uppercase">Study</span>
              {lofiStyle === "study" && (
                <div className="absolute -bottom-0.5 left-1/2 -translate-x-1/2 w-4 h-0.5 bg-pink-500 rounded-full" />
              )}
            </button>

            <button
              onClick={() => handleStyleChange("rainy")}
              className={`relative py-3 px-1 rounded-xl flex flex-col items-center justify-center gap-1 border transition-all duration-300 group cursor-pointer ${
                lofiStyle === "rainy"
                  ? "bg-blue-500/10 border-blue-500/40 text-white shadow-[0_0_12px_rgba(59,130,246,0.1)]"
                  : "bg-white/[0.01] border-white/5 hover:border-white/10 text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.03]"
              }`}
            >
              <CloudRain className={`w-3.5 h-3.5 transition-transform group-hover:scale-110 ${lofiStyle === "rainy" ? "text-blue-400" : "text-zinc-500"}`} />
              <span className="text-[10px] font-semibold tracking-wider uppercase">Rainy</span>
              {lofiStyle === "rainy" && (
                <div className="absolute -bottom-0.5 left-1/2 -translate-x-1/2 w-4 h-0.5 bg-blue-500 rounded-full" />
              )}
            </button>

            <button
              onClick={() => handleStyleChange("cyber")}
              className={`relative py-3 px-1 rounded-xl flex flex-col items-center justify-center gap-1 border transition-all duration-300 group cursor-pointer ${
                lofiStyle === "cyber"
                  ? "bg-purple-500/10 border-purple-500/40 text-white shadow-[0_0_12px_rgba(168,85,247,0.15)]"
                  : "bg-white/[0.01] border-white/5 hover:border-white/10 text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.03]"
              }`}
            >
              <Sparkles className={`w-3.5 h-3.5 transition-transform group-hover:scale-110 ${lofiStyle === "cyber" ? "text-purple-400" : "text-zinc-500"}`} />
              <span className="text-[10px] font-semibold tracking-wider uppercase">Cyber</span>
              {lofiStyle === "cyber" && (
                <div className="absolute -bottom-0.5 left-1/2 -translate-x-1/2 w-4 h-0.5 bg-purple-500 rounded-full" />
              )}
            </button>
          </div>
        </div>

        {/* Dynamic Display Typography Headline */}
        <div className="text-center space-y-3 max-w-2xl px-6 min-h-[7rem] flex flex-col justify-center">
          <AnimatePresence mode="wait">
            {sessionState === "idle" && (
              <motion.h1
                key="quote-idle"
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -15 }}
                transition={{ duration: 0.5 }}
                className="text-2xl md:text-3xl lg:text-4xl font-light tracking-tight text-zinc-100 leading-snug"
              >
                &ldquo;Oh, <span className="text-pink-500 italic font-medium">finally</span>. I thought you forgot how to talk to me.&rdquo;
              </motion.h1>
            )}
            {sessionState === "connecting" && (
              <motion.h1
                key="quote-connecting"
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -15 }}
                className="text-2xl md:text-3xl lg:text-4xl font-light tracking-tight text-yellow-400/90"
              >
                Connecting to my favorite human...
              </motion.h1>
            )}
            {sessionState === "listening" && (
              <motion.h1
                key="quote-listening"
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -15 }}
                className="text-2xl md:text-3xl lg:text-4xl font-light tracking-tight text-pink-400"
              >
                &ldquo;Go ahead, speak up... <span className="italic">I don&apos;t bite</span>. Unless you want me to.&rdquo;
              </motion.h1>
            )}
            {sessionState === "speaking" && (
              <motion.h1
                key="quote-speaking"
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -15 }}
                className="text-2xl md:text-3xl lg:text-4xl font-light tracking-tight text-cyan-400"
              >
                &ldquo;Listen carefully, I&apos;m sharing some <span className="italic">brilliant truth</span>.&rdquo;
              </motion.h1>
            )}
            {sessionState === "error" && (
              <motion.h1
                key="quote-error"
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -15 }}
                className="text-xl md:text-2xl text-red-400 font-light"
              >
                &ldquo;Ugh, you broke something. Let&apos;s retry that.&rdquo;
              </motion.h1>
            )}
          </AnimatePresence>
          <p className="text-white/40 text-[10px] tracking-[0.4em] uppercase font-bold">
            {sessionState === "idle" ? "Tap START above to begin" : "Session Active"}
          </p>
        </div>
      </main>

      {/* Cyber Sassy Quote Slider Banner (Only shows when idle to build chemistry) */}
      <AnimatePresence mode="wait">
        {sessionState === "idle" && (
          <motion.div
            id="personality-banner"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            className="relative z-10 w-full max-w-sm mx-auto px-6 py-3.5 mb-4 bg-white/5 backdrop-blur-md rounded-2xl border border-white/10 text-center shadow-xl"
          >
            <Compass className="w-4 h-4 text-purple-400 mx-auto mb-1 animate-spin-slow" style={{ animationDuration: "12s" }} />
            <p className="text-xs italic text-purple-200 line-clamp-2 px-1">
              &ldquo;{activeQuote}&rdquo;
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Bottom Controls & Tools Grid */}
      <footer id="bottom-controls-bar" className="relative z-10 w-full max-w-7xl mx-auto px-6 py-8 border-t border-white/5 bg-black/10 backdrop-blur-md flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
        
        {/* Left Side: Information & Relationship Stats */}
        <div className="flex flex-col gap-4 w-full md:w-[380px]">
          {/* Information Grid Cards */}
          <div className="grid grid-cols-2 gap-4 w-full">
            <div className="p-4 bg-white/5 rounded-2xl border border-white/10 backdrop-blur-md">
              <p className="text-[9px] uppercase tracking-widest text-pink-400 mb-1 font-bold">Recent Action</p>
              <p className="text-xs font-medium truncate text-zinc-100">
                {lastOpenedWebsite ? `Opened: ${lastOpenedWebsite.siteName}` : "No actions yet"}
              </p>
            </div>
            <div className="p-4 bg-white/5 rounded-2xl border border-white/10 backdrop-blur-md">
              <p className="text-[9px] uppercase tracking-widest text-purple-400 mb-1 font-bold">Personality</p>
              <p className="text-xs font-medium italic text-purple-300">Sassy / Playful / Witty</p>
            </div>
          </div>

          {/* Conversation Stats Dashboard */}
          <ConversationStats sessionState={sessionState} lofiStyle={lofiStyle} />
        </div>

        {/* Dynamic State Quick Help Label */}
        <div className="text-center">
          <span className="text-[10px] tracking-[0.4em] uppercase font-bold text-white/40">
            {sessionState === "speaking" ? "Tap core to Interrupt" : "No active text chat"}
          </span>
        </div>

        {/* Actions panel */}
        <div className="flex space-x-3 w-full md:w-auto justify-end">
          <button
            onClick={() => setIsMuted((prev) => !prev)}
            className={`flex-1 md:flex-none px-5 py-3 rounded-xl uppercase text-[11px] tracking-[0.15em] font-mono font-bold cursor-pointer transition-all duration-300 flex items-center justify-center gap-2 border ${
              isMuted
                ? "bg-red-500/15 border-red-500/50 text-red-400 hover:bg-red-500/25 shadow-[0_0_15px_rgba(239,68,68,0.25)]"
                : "bg-white/5 border-white/10 hover:bg-white/10 text-zinc-300 hover:text-white"
            }`}
            title={isMuted ? "Unmute Assistant Voice" : "Mute Assistant Voice"}
          >
            {isMuted ? (
              <>
                <VolumeX className="w-3.5 h-3.5" />
                <span>Muted</span>
              </>
            ) : (
              <>
                <Volume2 className="w-3.5 h-3.5" />
                <span>Mute Voice</span>
              </>
            )}
          </button>

          <button
            onClick={() => setShowIntroPopup(true)}
            className="flex-1 md:flex-none px-6 py-3 rounded-full bg-white/5 border border-white/10 hover:bg-white/10 text-white transition-colors uppercase text-[11px] tracking-widest font-bold cursor-pointer"
          >
            How To Use
          </button>
          
          <button
            onClick={handleTogglePower}
            className={`flex-1 md:flex-none px-7 py-3 rounded-xl uppercase text-[11px] tracking-[0.2em] font-mono font-bold cursor-pointer transition-all duration-300 relative group overflow-hidden border ${
              sessionState === "idle"
                ? "bg-gradient-to-r from-pink-500/10 to-purple-600/10 border-pink-500/30 text-pink-300 shadow-[0_0_15px_rgba(236,72,153,0.05)] hover:border-pink-500/60 hover:shadow-[0_0_20px_rgba(236,72,153,0.15)] hover:text-white"
                : "bg-red-950/20 border-red-500/40 text-red-400 shadow-[0_0_15px_rgba(239,68,68,0.05)] hover:border-red-500/80 hover:shadow-[0_0_25px_rgba(239,68,68,0.2)] hover:text-red-200"
            }`}
          >
            {/* Dynamic internal sliding glow background */}
            <span className="absolute inset-0 bg-gradient-to-r from-transparent via-white/5 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-1000 ease-in-out" />
            
            <div className="flex items-center justify-center space-x-2 relative z-10">
              {sessionState === "idle" ? (
                <>
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-pink-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-pink-500"></span>
                  </span>
                  <Play className="w-3.5 h-3.5 fill-pink-400/20 text-pink-400 group-hover:scale-110 transition-transform duration-200" />
                  <span>Start Voice</span>
                </>
              ) : (
                <>
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-red-500"></span>
                  </span>
                  <Square className="w-3 h-3 fill-red-400/20 text-red-400 group-hover:rotate-90 transition-transform duration-300" />
                  <span>End Session</span>
                </>
              )}
            </div>
          </button>
        </div>
      </footer>

      {/* Floating Website Tool Response Drawer (Failsafe for Popups) */}
      <AnimatePresence>
        {lastOpenedWebsite && (
          <WebsiteRedirectDrawer
            lastOpenedWebsite={lastOpenedWebsite}
            onClose={() => setLastOpenedWebsite(null)}
          />
        )}
      </AnimatePresence>

      {/* Mahi Personality Intro Popup Dialog */}
      <AnimatePresence>
        {showIntroPopup && (
          <div id="intro-modal-backdrop" className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm">
            <motion.div
              id="intro-modal"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="w-full max-w-md bg-[#0b0414] border border-pink-500/20 rounded-3xl p-6 text-center shadow-2xl relative overflow-hidden"
            >
              {/* Highlight background blob */}
              <div className="absolute top-0 left-1/2 -translate-x-1/2 w-48 h-48 bg-pink-500/10 rounded-full blur-3xl pointer-events-none" />

              <div className="relative z-10 space-y-4">
                <div className="mx-auto w-16 h-16 bg-pink-950 border border-pink-500/20 rounded-2xl flex items-center justify-center shadow-[0_0_20px_rgba(236,72,153,0.2)]">
                  <Sparkles className="w-8 h-8 text-pink-400" />
                </div>

                <div className="space-y-1">
                  <h2 className="text-xl font-bold tracking-wider text-white">Meet Mahi</h2>
                  <p className="text-xs text-pink-400 font-semibold tracking-widest uppercase">Your Witty &amp; Sassy AI Girlfriend</p>
                </div>

                <div className="text-sm text-zinc-300 leading-relaxed space-y-3 text-left bg-black/40 p-4 rounded-2xl border border-white/5">
                  <p>Mahi isn&apos;t your typical boring robotic assistant. She&apos;s smart, witty, a little flirty, and packed with charming sarcasm!</p>
                  <p className="text-zinc-400 text-xs font-semibold uppercase tracking-wider text-center mt-2 text-pink-400">🚨 VOICE ONLY EXPERIENCE</p>
                  <p className="text-zinc-400 text-xs text-center">There is no text chat here. To talk, simply press the central button to connect, allow microphone permission, and start talking to Mahi naturally.</p>
                </div>

                <button
                  onClick={() => setShowIntroPopup(false)}
                  className="w-full py-3 bg-gradient-to-r from-pink-600 to-purple-600 hover:from-pink-500 hover:to-purple-500 text-white font-bold text-sm tracking-wider rounded-xl transition-all shadow-lg hover:shadow-pink-500/20 cursor-pointer"
                >
                  Start Flirting
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
