'use client';

import { useQuery } from '@tanstack/react-query';
import { companyApi, knowledgeBaseApi } from '@/lib/api';

export interface SetupStatus {
  isAIConfigured: boolean;
  hasKnowledgeBase: boolean;
  isFullySetup: boolean;
  isLoading: boolean;
}

export function useSetupCheck(): SetupStatus {
  // Fetch company data
  const { data: company, isLoading: companyLoading } = useQuery({
    queryKey: ['company', 'current'],
    queryFn: async () => {
      const response = await companyApi.getCurrent();
      return response.data.data;
    },
  });

  // Fetch knowledge base count
  const { data: knowledgeBaseData, isLoading: kbLoading } = useQuery({
    queryKey: ['knowledge-base-check'],
    queryFn: async () => {
      const response = await knowledgeBaseApi.list({ limit: 1 });
      return response.data.data;
    },
  });

  const isAIConfigured = company?.isAIConfigured || false;
  const hasKnowledgeBase = knowledgeBaseData && knowledgeBaseData.length > 0;
  const isFullySetup = isAIConfigured && hasKnowledgeBase;
  const isLoading = companyLoading || kbLoading;

  return {
    isAIConfigured,
    hasKnowledgeBase,
    isFullySetup,
    isLoading,
  };
}






