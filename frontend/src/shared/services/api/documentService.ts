import apiClient, { getSessionId, API_BASE_URL } from './client';
import { Document, DocumentViewMetadata } from '../../../types/api';

/**
 * Documents API Service
 * Handles document uploads, retrieval, and management
 */

const normalizeDocument = (doc: any): Document => {
  // Backend returns Mongo documents with _id or documentId; frontend expects id
  const id = doc.id || doc._id || doc.documentId || doc.document_id;
  
  // Use existing fileUrl or construct one for reliability
  let fileUrl = doc.fileUrl || `/api/documents/${id}/download`;

  // 1. Ensure absolute URL pointing to the backend (if not using relative proxy)
  if (fileUrl.startsWith('/') && API_BASE_URL.startsWith('http')) {
    try {
      // Use URL origin to get the host part (e.g., http://127.0.0.1:2022)
      const apiHost = new URL(API_BASE_URL).origin;
      fileUrl = `${apiHost}${fileUrl}`;
    } catch (e) {
      // Fallback if API_BASE_URL is not a full URL
      const apiHost = API_BASE_URL.replace(/\/api\/?$/, '');
      if (apiHost) fileUrl = `${apiHost}${fileUrl}`;
    }
  }
  
  // 2. Inject sessionId into fileUrl for direct browser navigation (downloads/viewing)
  if (fileUrl && !fileUrl.includes('sessionId=')) {
    const sid = getSessionId();
    const separator = fileUrl.includes('?') ? '&' : '?';
    fileUrl = `${fileUrl}${separator}sessionId=${sid}`;
  }

  return {
    ...doc,
    id,
    fileUrl,
  };
};

export const documentService = {
  /**
   * Check status of a background ingestion job
   */
  getDocumentStatus: async (documentId: string): Promise<{
    documentId: string;
    status: string;
    progress: number;
    stage?: string;
    error?: string;
    document?: any;
  }> => {
    if (!documentId || documentId === 'undefined' || documentId.trim() === '') {
      throw new Error('Invalid document ID');
    }
    const response = await apiClient.get(`/documents/${documentId}/status`);
    return response.data;
  },

  /**
   * Poll status endpoint until the document is completed or failed
   */
  waitForProcessing: async (
    documentId: string,
    onProgress?: (progress: number, stage?: string) => void,
    maxWaitMs: number = 300_000,
    pollIntervalMs: number = 1500
  ): Promise<Document> => {
    const startTime = Date.now();
    let consecutiveErrors = 0;

    while (Date.now() - startTime < maxWaitMs) {
      let res: {
        documentId: string;
        status: string;
        progress: number;
        stage?: string;
        error?: string;
        document?: any;
      } | null = null;

      try {
        res = await documentService.getDocumentStatus(documentId);
        consecutiveErrors = 0;
      } catch (err: any) {
        const httpStatus = err?.response?.status;
        // Fail fast on non-transient client errors (400/401/403/404)
        if (httpStatus && httpStatus >= 400 && httpStatus < 500) {
          throw new Error(err?.response?.data?.detail || err.message || 'Document status check failed');
        }
        consecutiveErrors += 1;
        if (consecutiveErrors >= 5) {
          throw new Error(err?.message || 'Lost connection while checking document processing status.');
        }
      }

      if (res) {
        if (onProgress) {
          onProgress(res.progress || 0, res.stage);
        }

        if (res.status === 'completed' && res.document) {
          return normalizeDocument(res.document);
        }
        if (res.status === 'error') {
          throw new Error(res.error || 'Document ingestion failed');
        }
      }

      await new Promise((resolve) => setTimeout(resolve, pollIntervalMs));
    }
    throw new Error('Document processing timed out after 5 minutes.');
  },

  /**
   * Upload a new research document
   */
  uploadDocument: async (
    file: File, 
    title?: string, 
    author?: string, 
    collection?: string, 
    onProgress?: (progress: number, stage?: string) => void
  ): Promise<Document> => {
    const formData = new FormData();
    formData.append('file', file);
    if (title) {
      formData.append('title', title);
    }
    if (author) {
      formData.append('author', author);
    }
    if (collection) {
      formData.append('collection', collection);
    }

    const response = await apiClient.post('/documents/upload', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
      onUploadProgress: (progressEvent) => {
        if (progressEvent.total && onProgress) {
          const uploadPercent = Math.round((progressEvent.loaded * 100) / progressEvent.total);
          onProgress(Math.round(uploadPercent * 0.2), 'uploading');
        }
      },
    });

    // Backend wraps the document in { message, jobId, document }
    const doc = (response.data as any).document || response.data;
    const documentId = doc.documentId || doc.id || doc._id;

    if (doc.status === 'processing' && documentId) {
      return await documentService.waitForProcessing(documentId, onProgress);
    }

    return normalizeDocument(doc);
  },

  /**
   * Fetch all documents for the current user.
   * The backend returns a paginated envelope:
   *   { documents: Document[], page, limit, totalPages, total }
   * We unwrap it here so callers always receive a plain Document[].
   */
  getDocuments: async (page: number = 1, limit: number = 20): Promise<{ documents: Document[], total: number, completedCount: number }> => {
    const response = await apiClient.get<{ documents: Document[], total: number, completedCount: number }>(
      '/documents',
      { params: { page, limit } },
    );
    const data = response.data;
    const docs = (Array.isArray(data) ? data : (data.documents ?? [])) as any[];
    return {
      documents: docs.map(normalizeDocument),
      total: (data as any).total ?? docs.length,
      completedCount: (data as any).completedCount ?? docs.filter(d => d.status === 'completed').length
    };
  },

  /**
   * Get details for a specific document
   */
  getDocumentById: async (id: string): Promise<Document> => {
    if (!id || id === 'undefined' || id.trim() === '') {
      throw new Error('Invalid document ID');
    }
    const response = await apiClient.get(`/documents/${id}`);
    return normalizeDocument(response.data);
  },

  /**
   * Delete a document by ID
   */
  deleteDocument: async (id: string): Promise<void> => {
    await apiClient.delete(`/documents/${id}`);
  },

  /**
   * Fetch document as a Blob for secure viewing
   */
  getDocumentBlob: async (id: string): Promise<Blob> => {
    const response = await apiClient.get(`/documents/${id}/download`, {
      params: { inline: true },
      responseType: 'blob'
    });
    return response.data;
  },

  /**
   * Compare multiple documents using asynchronous job + status polling
   * so large multi-document comparisons never hit HTTP timeouts.
   */
  compareDocuments: async (
    documentIds: string[],
    language?: string,
    onProgress?: (progress: number, stageLabel?: string) => void
  ): Promise<any> => {
    // 1. Start async comparison job (validates IDs, ownership, and content immediately)
    let jobId: string | null = null;
    try {
      const startResp = await apiClient.post('/documents/compare/start', { documentIds, language });
      const startData = startResp.data;
      jobId = startData.jobId;
      onProgress?.(startData.progress ?? 15, startData.stageLabel || 'Preparing comparison...');
    } catch (err: any) {
      // If backend returned a validation/ownership/content error (400/404/422), rethrow immediately
      const status = err?.response?.status;
      if (status && status !== 404) {
        const errorObj: any = new Error(err?.response?.data?.detail || err?.message || 'Comparison failed');
        errorObj.retryable = status >= 500;
        errorObj.status = status;
        throw errorObj;
      }
      // If 404 came from missing documents (has detail mentioning "documents"), rethrow immediately
      if (status === 404 && String(err?.response?.data?.detail || '').toLowerCase().includes('document')) {
        const errorObj: any = new Error(err.response.data.detail);
        errorObj.retryable = false;
        errorObj.status = 404;
        throw errorObj;
      }
      // Fallback for older servers without /compare/start
      const direct = await apiClient.post('/documents/compare', { documentIds, language });
      return direct.data;
    }

    if (!jobId) {
      const err: any = new Error('Comparison job could not be started.');
      err.retryable = true;
      throw err;
    }

    // 2. Poll comparison job status until completed or error (up to 3 minutes)
    const maxWaitMs = 180_000;
    const pollIntervalMs = 1200;
    const startTime = Date.now();
    let consecutiveNetErrors = 0;

    while (Date.now() - startTime < maxWaitMs) {
      await new Promise((resolve) => setTimeout(resolve, pollIntervalMs));
      let st: any = null;
      try {
        const statusResp = await apiClient.get(`/documents/compare/status/${jobId}`);
        st = statusResp.data;
        consecutiveNetErrors = 0;
      } catch (pollErr: any) {
        const httpStatus = pollErr?.response?.status;
        if (httpStatus && httpStatus >= 400 && httpStatus < 500) {
          const e: any = new Error(pollErr?.response?.data?.detail || 'Comparison job could not be retrieved.');
          e.retryable = true;
          throw e;
        }
        consecutiveNetErrors += 1;
        if (consecutiveNetErrors >= 5) {
          const e: any = new Error('Lost connection to server while waiting for comparison result.');
          e.retryable = true;
          throw e;
        }
        continue;
      }

      if (st) {
        onProgress?.(st.progress ?? 50, st.stageLabel || 'Synthesizing comparison...');
        if (st.status === 'completed' && st.result) {
          return st.result;
        }
        if (st.status === 'error') {
          const e: any = new Error(st.error || 'Comparison failed.');
          e.retryable = st.retryable !== false;
          throw e;
        }
      }
    }

    const timeoutErr: any = new Error('Comparison is still taking longer than expected. Please click Retry.');
    timeoutErr.retryable = true;
    throw timeoutErr;
  },

  /**
   * Get formatting metadata and signed view URL for a document
   */
  getViewMetadata: async (id: string): Promise<DocumentViewMetadata> => {
    if (!id || id === 'undefined' || id.trim() === '') {
      throw new Error('Invalid document ID');
    }
    const response = await apiClient.get<DocumentViewMetadata>(`/documents/${id}/view`);
    const data = response.data;
    
    // Normalize the viewUrl to be relative (leveraging Vite proxy) and include sessionId
    if (data.viewUrl) {
      // Ensure /api prefix is present for relative document paths
      if (data.viewUrl.startsWith('/documents/')) {
        data.viewUrl = '/api' + data.viewUrl;
      }
      
      // If it's already absolute and points to our backend, make it relative to the proxy
      if (data.viewUrl.startsWith('http')) {
        try {
          const url = new URL(data.viewUrl);
          const apiUrl = new URL(API_BASE_URL.startsWith('http') ? API_BASE_URL : `http://localhost${API_BASE_URL}`);
          if (url.host === apiUrl.host) {
            data.viewUrl = url.pathname + url.search;
          }
        } catch (e) { /* ignore */ }
      }
      if (!data.viewUrl.includes('sessionId=')) {
        const sid = getSessionId();
        const separator = data.viewUrl.includes('?') ? '&' : '?';
        data.viewUrl = `${data.viewUrl}${separator}sessionId=${sid}`;
      }
    }
    
    return data;
  },

  /**
   * Upload a document from a URL
   */
  uploadFromUrl: async (
    url: string, 
    title?: string, 
    collection?: string,
    onProgress?: (progress: number, stage?: string) => void
  ): Promise<Document> => {
    const response = await apiClient.post('/documents/upload-url', { url, title, collection });
    const doc = (response.data as any).document || response.data;
    const documentId = doc.documentId || doc.id || doc._id;

    if (doc.status === 'processing' && documentId) {
      return await documentService.waitForProcessing(documentId, onProgress);
    }

    return normalizeDocument(doc);
  },

  /**
   * Upload a document from raw text
   */
  uploadFromText: async (
    text: string, 
    title?: string, 
    collection?: string,
    onProgress?: (progress: number, stage?: string) => void
  ): Promise<Document> => {
    const response = await apiClient.post('/documents/upload-text', { text, title, collection });
    const doc = (response.data as any).document || response.data;
    const documentId = doc.documentId || doc.id || doc._id;

    if (doc.status === 'processing' && documentId) {
      return await documentService.waitForProcessing(documentId, onProgress);
    }

    return normalizeDocument(doc);
  },

  /**
   * Run semantic analysis on a specific document
   */
  analyzeDocument: async (id: string): Promise<void> => {
    if (!id || id === 'undefined' || id.trim() === '') {
      throw new Error('Invalid document ID');
    }
    await apiClient.post(`/documents/${id}/analyze`);
  },

  /**
   * Clear all data for the current session
   */
  clearSession: async (): Promise<void> => {
    await apiClient.post('/documents/session/clear');
  },

  /**
   * Generate a full structured research report for a document.
   * The backend uses an LLM to produce a grounded, sectioned report saved to the document.
   */
  generateReport: async (documentId: string, language?: string): Promise<{ report: string; documentId: string }> => {
    if (!documentId || documentId === 'undefined' || documentId.trim() === '') {
      throw new Error('Invalid document ID');
    }
    const response = await apiClient.post(`/documents/${documentId}/report`, { language });
    return response.data;
  },

  /**
   * Retrieve a previously generated report for a document.
   * Returns 404 if no report has been generated yet.
   */
  getReport: async (documentId: string): Promise<{ report: string; documentId: string }> => {
    if (!documentId || documentId === 'undefined' || documentId.trim() === '') {
      throw new Error('Invalid document ID');
    }
    const response = await apiClient.get(`/documents/${documentId}/report`);
    return response.data;
  },
};
