import apiClient, { API_BASE_URL, getSessionId } from './client';
import { ChatMessage, ChatResponse } from '../../../types/api';
import { useAppStore } from '../../../store/useAppStore';

export const chatService = {
  sendMessage: async (message: string, documentIds?: string[]): Promise<ChatResponse> => {
    const language = useAppStore.getState().language;
    const response = await apiClient.post<ChatResponse>('/chat', {
      query: message,
      documentIds,
      language,
    });
    return response.data;
  },

  /**
   * Stream a message via SSE.
   * Parses SSE lines like: data: {"chunk": "..."} or data: [DONE]
   */
  sendMessageStream: async (
    message: string,
    documentIds?: string[],
    collection?: string,
    onChunk?: (chunk: string) => void,
    onCitations?: (citations: any[]) => void,
  ): Promise<void> => {
    // Use absolute URL and include X-Session-ID header and Auth Bearer
    const url = `${API_BASE_URL}/chat/stream`;
    const token = localStorage.getItem('scholarai_auth_token');
    const language = useAppStore.getState().language;
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'Accept': 'text/event-stream',
      'X-Session-ID': getSessionId(),
      'X-App-Language': language || 'English (US)',
    };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const response = await fetch(url, {
      method: 'POST',
      headers,
      credentials: 'include',
      body: JSON.stringify({
        query: message,
        documentIds,
        collection,
        language,
      }),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.detail || `HTTP ${response.status}: ${response.statusText}`);
    }

    if (!response.body) {
      throw new Error('No response body');
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });

        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith('data: ')) continue;

          const dataStr = trimmed.slice(6).trim();

          if (dataStr === '[DONE]') {
            return;
          }

          try {
            const parsed = JSON.parse(dataStr);
            if (parsed.chunk) {
              onChunk?.(parsed.chunk);
            }
            if (parsed.citations) {
              onCitations?.(parsed.citations);
            }
            if (parsed.error) {
              throw new Error(parsed.error);
            }
          } catch (e: any) {
            if (!dataStr.startsWith('{')) {
              onChunk?.(dataStr);
            } else if (e.message !== 'Unexpected end of JSON input') {
              console.warn('SSE parse error:', e);
            }
          }
        }
      }
    } finally {
      reader.releaseLock();
    }
  },

  getHistory: async (id: string): Promise<ChatMessage[]> => {
    const response = await apiClient.get(`/chat/history/${id}`);
    return response.data.chats || [];
  },

  clearHistory: async (sessionId?: string): Promise<void> => {
    const id = sessionId || getSessionId();
    await apiClient.delete(`/chat/history/${id}`);
  },

  query: async (message: string, documentId?: string): Promise<ChatResponse> => {
    const language = useAppStore.getState().language;
    const response = await apiClient.post<ChatResponse>('/chat/query', {
      query: message,
      document_id: documentId,
      language,
    });
    return response.data;
  }
};
