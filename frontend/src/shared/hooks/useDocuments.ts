import { useState, useCallback, useRef } from 'react';
import { documentService } from '../services/api/documentService';
import { Document } from '../../types/api';
import { toast } from 'sonner';
import { useAppStore } from '../../store/useAppStore';

export function useDocuments() {
  const [data, setData] = useState<Document[]>([]);
  const [total, setTotal] = useState(0);
  const [completedCount, setCompletedCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const requestSeqRef = useRef(0);
  const bumpDocumentsVersion = useAppStore((s) => s.bumpDocumentsVersion);

  const fetchDocuments = useCallback(async (page: number = 1, limit: number = 20, silent: boolean = false) => {
    const reqId = ++requestSeqRef.current;
    if (!silent) {
      setLoading(true);
    }
    setError(null);
    try {
      const result = await documentService.getDocuments(page, limit);
      // Discard stale out-of-order responses
      if (reqId !== requestSeqRef.current) return;
      setData(result.documents);
      setTotal(result.total);
      setCompletedCount(result.completedCount);
      setHasLoaded(true);
    } catch (err: any) {
      if (reqId !== requestSeqRef.current) return;
      const msg =
        err?.response?.data?.detail ||
        (err?.code === 'ECONNABORTED' ? 'Request timed out while loading documents.' : null) ||
        err?.message ||
        'Failed to load documents. Please try again.';
      setError(msg);
    } finally {
      if (reqId === requestSeqRef.current) {
        setLoading(false);
      }
    }
  }, []);

  const uploadDocument = async (file: File) => {
    const lowerName = file.name.toLowerCase();
    if (!lowerName.endsWith('.pdf') && !lowerName.endsWith('.docx')) {
      toast.error('Only PDF and DOCX files are accepted');
      return;
    }
    if (file.size > 50 * 1024 * 1024) {
      toast.error('File size exceeds 50MB limit');
      return;
    }

    setLoading(true);
    setUploadProgress(0);
    try {
      const newDoc = await documentService.uploadDocument(file, undefined, undefined, undefined, (progress: number) => {
        setUploadProgress(progress);
      });
      setData(prev => [newDoc, ...prev.filter(d => d.id !== newDoc.id)]);
      setTotal(prev => prev + 1);
      if (newDoc.status === 'completed') {
        setCompletedCount(prev => prev + 1);
      }
      bumpDocumentsVersion();
      toast.success('Document uploaded successfully');
      return newDoc;
    } catch (err) {
      // Error handled by interceptor
    } finally {
      setLoading(false);
      setUploadProgress(0);
    }
  };

  const deleteDocument = async (id: string) => {
    try {
      await documentService.deleteDocument(id);
      setData(prev => prev.filter(doc => doc.id !== id));
      setTotal(prev => Math.max(0, prev - 1));
      bumpDocumentsVersion();
      toast.success('Document deleted successfully');
    } catch (err) {
      // Error handled by interceptor
    }
  };

  return {
    data,
    total,
    completedCount,
    loading,
    hasLoaded,
    uploadProgress,
    error,
    actions: {
      fetchDocuments,
      uploadDocument,
      deleteDocument,
      getDocument: documentService.getDocumentById,
      compareDocuments: documentService.compareDocuments
    }
  };
}
