import apiClient from '../shared/services/api/client';
import { AuthResponse, LoginCredentials, RegisterData, User } from '../types/auth';

export const authService = {
  async register(data: RegisterData): Promise<AuthResponse> {
    const response = await apiClient.post<AuthResponse>('/auth/register', data);
    return response.data;
  },

  async login(credentials: LoginCredentials): Promise<AuthResponse> {
    const response = await apiClient.post<AuthResponse>('/auth/login', credentials);
    return response.data;
  },

  async getMe(): Promise<User> {
    const response = await apiClient.get<User>('/auth/me');
    return response.data;
  },

  async updatePreferences(language: string): Promise<User> {
    const response = await apiClient.patch<User>('/auth/preferences', { language });
    return response.data;
  }
};
