import { useState } from 'react';
import { documentService } from '../services/api/documentService';
import { Document } from '../../types/api';
import { toast } from 'sonner';

export function useUpload() {
  const [loading, setLoading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadStage, setUploadStage] = useState('');
  const [error, setError] = useState<string | null>(null);

  const performUpload = async (file: File, metadata?: any): Promise<Document | null> => {
    setLoading(true);
    setUploadProgress(0);
    setUploadStage('uploading');
    setError(null);

    try {
      const doc = await documentService.uploadDocument(
        file,
        metadata?.title,
        metadata?.author,
        metadata?.collection,
        (progress, stage) => {
          setUploadProgress(progress);
          if (stage) setUploadStage(stage);
        }
      );

      toast.success('Document uploaded successfully!');
      return doc;
    } catch (err: any) {
      const msg = err?.response?.data?.detail || err?.message || 'Upload failed. Please try again.';
      setError(msg);
      return null;
    } finally {
      setLoading(false);
      setUploadProgress(0);
      setUploadStage('');
    }
  };

  return {
    data: null,
    loading,
    error,
    uploadProgress,
    uploadStage,
    actions: {
      performUpload
    }
  };
}
