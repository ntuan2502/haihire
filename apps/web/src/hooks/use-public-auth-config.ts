"use client";

import { useContext } from "react";
import {
  QueryClient,
  QueryClientContext,
  useQuery,
} from "@tanstack/react-query";
import { authApi } from "@/lib/api";
import type { PublicAuthConfig } from "@haihire/shared";

export const PUBLIC_AUTH_CONFIG_QUERY_KEY = ["auth", "public-config"] as const;

let fallbackQueryClient: QueryClient | null = null;
function getFallbackQueryClient(): QueryClient {
  if (!fallbackQueryClient) {
    fallbackQueryClient = new QueryClient();
  }
  return fallbackQueryClient;
}

export function usePublicAuthConfig() {
  const contextClient = useContext(QueryClientContext);
  return useQuery<PublicAuthConfig>(
    {
      queryKey: PUBLIC_AUTH_CONFIG_QUERY_KEY,
      queryFn: () => authApi.getPublicConfig(),
      staleTime: 5 * 60 * 1000,
      retry: 1,
      enabled: Boolean(contextClient),
    },
    contextClient ?? getFallbackQueryClient(),
  );
}
