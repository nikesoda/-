/**
 * Supabase 客户端 mock —— 本地开发模式
 * 原版本依赖 coze-coding-dev-sdk 和 Coze 平台环境变量，
 * 本地开发时提供无操作替代实现。
 */
import { createClient, SupabaseClient } from '@supabase/supabase-js';

// 使用本地 mock Supabase URL
const MOCK_URL = 'http://localhost:54321';
const MOCK_KEY = 'mock-anon-key';

export function loadEnv(): void {
  // 本地环境无需加载 Coze 环境变量
}

export function getSupabaseCredentials(): { url: string; anonKey: string } {
  return { url: MOCK_URL, anonKey: MOCK_KEY };
}

export function getSupabaseServiceRoleKey(): string | undefined {
  return MOCK_KEY;
}

export function getSupabaseClient(_token?: string): SupabaseClient {
  return createClient(MOCK_URL, MOCK_KEY, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
