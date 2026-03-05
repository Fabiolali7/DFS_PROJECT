/**
 * Authentication Service
 * Handles all authentication-related API calls
 */

import { apiClient, setToken, removeToken } from '../lib/api-client';

export interface User {
  id: number;
  username: string;
  email: string;
  first_name: string | null;
  last_name: string | null;
  role: string;
  department: string | null;
  status: string;
  last_signin: string | null;
  created_at: string;
}

// Alias for backward compatibility
export type UserResponse = User;

export interface LoginRequest {
  username: string;
  password: string;
}

export interface LoginResponse {
  access_token: string;
  token_type: string;
  user: User;
  expires_in: number;
}

export interface UserUpdateRequest {
  first_name?: string | null;
  last_name?: string | null;
  role?: string;
  department?: string | null;
  status?: string;
}

/**
 * Login user
 */
export const login = async (username: string, password: string): Promise<LoginResponse> => {
  const response = await apiClient.post<LoginResponse>('/auth/login', {
    username,
    password,
  });
  
  setToken(response.access_token);
  return response;
};

/**
 * Logout user
 */
export const logout = async (): Promise<void> => {
  try {
    await apiClient.post('/auth/logout');
  } catch (error) {
    console.error('Logout request failed:', error);
  } finally {
    removeToken();
  }
};

/**
 * Get current user information
 */
export const getCurrentUser = async (): Promise<User> => {
  return apiClient.get<User>('/auth/me');
};

/**
 * Get all users (admin only)
 */
export const getUsers = async (skip = 0, limit = 100): Promise<User[]> => {
  return apiClient.get<User[]>('/auth/users', { skip, limit });
};

/**
 * Get user by ID
 */
export const getUserById = async (userId: number): Promise<User> => {
  return apiClient.get<User>(`/auth/users/${userId}`);
};

/**
 * Update user
 */
export const updateUser = async (userId: number, userData: UserUpdateRequest): Promise<User> => {
  return apiClient.put<User>(`/auth/users/${userId}`, userData);
};

/**
 * Delete user
 */
export const deleteUser = async (userId: number): Promise<void> => {
  return apiClient.delete(`/auth/users/${userId}`);
};

