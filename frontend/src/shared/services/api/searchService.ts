import apiClient from './client';
import { SearchResult, SearchFilters } from '../../../types/api';

function normalizeResults(payload: unknown): SearchResult[] {
  if (Array.isArray(payload)) {
    return payload as SearchResult[];
  }
  if (payload && typeof payload === 'object') {
    const obj = payload as Record<string, unknown>;
    if (Array.isArray(obj.results)) return obj.results as SearchResult[];
    if (Array.isArray(obj.data)) return obj.data as SearchResult[];
    if (Array.isArray(obj.items)) return obj.items as SearchResult[];
  }
  return [];
}

/**
 * Search API Service
 */
export const searchService = {
  search: async (
    query: string, 
    filters?: SearchFilters, 
    page: number = 1, 
    limit: number = 10,
    collection?: string
  ): Promise<SearchResult[]> => {
    const response = await apiClient.post('/search', { 
      query,
      filters,
      page,
      limit,
      collection: collection || undefined,
    });
    return normalizeResults(response.data);
  }
};
