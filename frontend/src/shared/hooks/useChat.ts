import { useState, useCallback, useRef, useEffect } from "react";
import { chatService } from "../services/api/chatService";
import { ChatMessage } from "../../types/api";
import { useAppStore } from "../../store/useAppStore";

interface UseChatReturn {
  messages: ChatMessage[];
  loading: boolean;
  isTyping: boolean;
  sendMessageStream: (content: string) => Promise<void>;
  clearHistory: () => void;
}

export function useChat(documentId?: string): UseChatReturn {
  const { activeCollectionName } = useAppStore();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  // Load previously saved chat history from MongoDB when focusing on a specific document
  useEffect(() => {
    let cancelled = false;
    if (!documentId) {
      setMessages([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    chatService
      .getHistory(documentId)
      .then((historyItems: any[]) => {
        if (cancelled) return;
        const expanded: ChatMessage[] = [];
        historyItems.forEach((item, idx) => {
          const ts = item.timestamp || new Date().toISOString();
          const baseId = item._id || `hist_${idx}`;
          if (item.query) {
            expanded.push({
              id: `${baseId}_u`,
              role: "user",
              content: item.query,
              timestamp: ts,
            });
          }
          if (item.answer) {
            expanded.push({
              id: `${baseId}_a`,
              role: "assistant",
              content: item.answer,
              timestamp: ts,
              citations: Array.isArray(item.sources) ? item.sources : [],
            });
          }
        });
        setMessages(expanded);
      })
      .catch(() => {
        // Keep current messages empty on fetch failure without breaking chat
        if (!cancelled) setMessages([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [documentId]);

  const sendMessageStream = useCallback(async (content: string) => {
    if (!content.trim() || isTyping) return;

    // Cancel any in-progress stream
    if (abortRef.current) {
      abortRef.current.abort();
    }

    const userMessage: ChatMessage = {
      id: `u_${Date.now()}`,
      role: "user",
      content,
      timestamp: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, userMessage]);
    setIsTyping(true);
    setLoading(true);

    const assistantId = `a_${Date.now()}`;
    const assistantMessage: ChatMessage = {
      id: assistantId,
      role: "assistant",
      content: "",
      timestamp: new Date().toISOString(),
      citations: []
    };
    setMessages((prev) => [...prev, assistantMessage]);

    try {
      await chatService.sendMessageStream(
        content,
        documentId ? [documentId] : undefined,
        activeCollectionName || undefined,
        (chunk) => {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId ? { ...m, content: m.content + chunk } : m
            )
          );
        },
        (citations) => {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId ? { ...m, citations: citations } : m
            )
          );
        }
      );
    } catch (error: any) {
      const errMsg = error.message?.includes("abort")
        ? ""
        : `AI service error: ${error.message || "Unknown error"}`;
      if (errMsg) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId ? { ...m, content: m.content + "\n\n" + errMsg } : m
          )
        );
      }
    } finally {
      setIsTyping(false);
      setLoading(false);
      abortRef.current = null;
    }
  }, [documentId, isTyping, activeCollectionName]);

  const clearHistory = useCallback(() => {
    abortRef.current?.abort();
    setMessages([]);
    setIsTyping(false);
    setLoading(false);
  }, []);

  return {
    messages,
    loading,
    isTyping,
    sendMessageStream,
    clearHistory,
  };
}
