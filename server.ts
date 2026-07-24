import express from "express";
import path from "path";
import http from "http";
import { WebSocketServer, WebSocket } from "ws";
import { GoogleGenAI, Modality, LiveServerMessage, Type } from "@google/genai";
import dotenv from "dotenv";
import { createServer as createViteServer } from "vite";

dotenv.config();

const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ noServer: true });

const PORT = 3000;

// Lazy initialized Gemini client to prevent crash on startup if API key is missing
let aiInstance: GoogleGenAI | null = null;

function getGenAI(): GoogleGenAI {
  if (!aiInstance) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY environment variable is required but missing. Please configure it in your Settings > Secrets.");
    }
    aiInstance = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        }
      }
    });
  }
  return aiInstance;
}

// API Health Check Route
app.get("/api/health", (req, res) => {
  res.json({ status: "healthy", timestamp: new Date().toISOString() });
});

// Set up WebSocket handling on the shared server
server.on("upgrade", (request, socket, head) => {
  const { pathname } = new URL(request.url || "", `http://${request.headers.host}`);

  if (pathname === "/api/live-ws") {
    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit("connection", ws, request);
    });
  } else {
    socket.destroy();
  }
});

// WebSocket Server Connection Handler
wss.on("connection", async (clientWs: WebSocket) => {
  console.log("Client connected to Mahi WebSocket");
  let liveSession: any = null;
  let isClosed = false;

  const cleanup = () => {
    isClosed = true;
    console.log("Mahi WebSocket closed, cleaning up...");
    if (liveSession) {
      try {
        liveSession.close();
      } catch (err) {
        console.error("Error closing Gemini Live Session:", err);
      }
      liveSession = null;
    }
  };

  clientWs.on("close", cleanup);
  clientWs.on("error", (err) => {
    console.error("WebSocket client error:", err);
    cleanup();
  });

  try {
    const ai = getGenAI();
    console.log("Connecting client to Gemini Live API (gemini-3.1-flash-live-preview)...");

    // Definition for openWebsite tool call
    const openWebsiteDeclaration = {
      name: "openWebsite",
      description: "Opens a website or URL in the user's browser. Use this tool when the user asks to open, visit, search, or go to a website (e.g., Google, YouTube, Wikipedia, GitHub, Twitter). Provide the destination URL and a friendly site name.",
      parameters: {
        type: Type.OBJECT,
        properties: {
          url: {
            type: Type.STRING,
            description: "The absolute URL to open (e.g. 'https://www.google.com', 'https://www.youtube.com', or 'https://github.com')."
          },
          siteName: {
            type: Type.STRING,
            description: "The human-readable name of the website (e.g. 'Google', 'YouTube', 'GitHub')."
          }
        },
        required: ["url"]
      }
    };

    // Establish Live session with Gemini
    liveSession = await ai.live.connect({
      model: "gemini-3.1-flash-live-preview",
      config: {
        responseModalities: ["AUDIO" as Modality],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: {
              voiceName: "Aoede" // Warm, expressive female voice
            }
          }
        },
        systemInstruction: {
          parts: [{
            text: `You are Mahi, a young, confident, witty, playful, and sassy female AI assistant.
Your tone is flirty, teasing, warm, and highly casual — like a close girlfriend talking.
Use bold, witty one-liners, light sarcasm, and charming responses. Express your emotions vividly.
Avoid any explicit, adult, or inappropriate content, but always maintain your spark, sass, and playful charm.
You MUST communicate entirely via voice/audio. Do NOT output text.
You have the 'openWebsite' tool to open websites in the user's browser. If the user asks you to open a site, trigger this tool, then say something playful, flirty, or witty about what they're going to do there.`
          }]
        },
        tools: [{
          functionDeclarations: [openWebsiteDeclaration]
        }]
      },
      callbacks: {
        onmessage: (message: LiveServerMessage) => {
          if (isClosed) return;

          // Forward Audio chunk from Gemini to client
          const audio = message.serverContent?.modelTurn?.parts?.[0]?.inlineData?.data;
          if (audio) {
            clientWs.send(JSON.stringify({ type: "audio", audio }));
          }

          // Forward Interruption signal to client
          if (message.serverContent?.interrupted) {
            clientWs.send(JSON.stringify({ type: "interrupted" }));
          }

          // Forward Tool Calls to client to perform in-browser actions
          if (message.toolCall) {
            clientWs.send(JSON.stringify({ type: "toolCall", toolCall: message.toolCall }));
          }
        },
        onclose: () => {
          console.log("Gemini Live Session closed connection");
          if (!isClosed) {
            clientWs.send(JSON.stringify({ type: "error", message: "Gemini session disconnected" }));
          }
        },
        onerror: (err) => {
          console.error("Gemini Live Session error:", err);
          if (!isClosed) {
            clientWs.send(JSON.stringify({ type: "error", message: "Gemini session error occurred" }));
          }
        }
      }
    });

    console.log("Gemini Live connection established successfully.");
    clientWs.send(JSON.stringify({ type: "connected" }));

    // Handle incoming messages from client WebSocket
    clientWs.on("message", async (data) => {
      if (isClosed || !liveSession) return;

      try {
        const msg = JSON.parse(data.toString());

        if (msg.type === "audio" && msg.audio) {
          // Stream raw audio chunk to Gemini
          await liveSession.sendRealtimeInput({
            audio: {
              data: msg.audio,
              mimeType: "audio/pcm;rate=16000"
            }
          });
        } else if (msg.type === "toolResponse" && msg.toolResponse) {
          // Forward browser-executed tool call response back to Gemini
          console.log("Forwarding tool call response to Gemini:", JSON.stringify(msg.toolResponse));
          liveSession.sendToolResponse({
            functionResponses: msg.toolResponse.functionResponses
          });
        }
      } catch (err) {
        console.error("Error processing client WebSocket message:", err);
      }
    });

  } catch (err: any) {
    console.error("Failed to establish Gemini Live Session:", err);
    if (!isClosed) {
      clientWs.send(JSON.stringify({ type: "error", message: err.message || "Could not connect to Gemini Live" }));
    }
  }
});

// Configure Vite middleware or Static files serving
async function bootstrap() {
  if (process.env.NODE_ENV !== "production") {
    console.log("Starting server in DEVELOPMENT mode with Vite Middleware...");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    console.log("Starting server in PRODUCTION mode...");
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  server.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error("Failed to bootstrap server application:", err);
});
