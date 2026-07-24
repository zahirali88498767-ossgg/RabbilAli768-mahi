/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type AssistantState = "idle" | "connecting" | "listening" | "speaking" | "error";

export type LofiStyle = "rainy" | "cyber" | "study";

export interface ToolCallPayload {
  functionCalls: Array<{
    name: string;
    args: any;
    id: string;
  }>;
}

export interface WebSocketMessage {
  type: "connected" | "audio" | "interrupted" | "toolCall" | "error";
  audio?: string;
  toolCall?: ToolCallPayload;
  message?: string;
}
