/**
 * ===========================================
 * Application Constants
 * ===========================================
 */

export const ROLES = {
  SUPER_ADMIN: 'SUPER_ADMIN',
  ADMIN: 'ADMIN',
  SALES: 'SALES',
  USER: 'USER',
};

// Define allowed pages for each role
export const ROLE_PERMISSIONS = {
  SUPER_ADMIN: ['*'], // All access
  ADMIN: ['*'], // All access to own company
  SALES: ['leads', 'users', 'conversations', 'overview'], // Limited access
  USER: ['overview', 'settings'], // Basic access
};

export const CHANNEL_TYPES = {
  WEB: 'WEB',
  WHATSAPP: 'WHATSAPP',
  FACEBOOK: 'FACEBOOK',
  INSTAGRAM: 'INSTAGRAM',
  TELEGRAM: 'TELEGRAM',
  API: 'API',
};

export const CHANNEL_STATUS = {
  CONNECTED: 'CONNECTED',
  DISCONNECTED: 'DISCONNECTED',
  CONNECTING: 'CONNECTING',
  ERROR: 'ERROR',
};

export const MESSAGE_ROLES = {
  USER: 'USER',
  ASSISTANT: 'ASSISTANT',
  SYSTEM: 'SYSTEM',
};

export const CONVERSATION_STATUS = {
  ACTIVE: 'ACTIVE',
  CLOSED: 'CLOSED',
  ARCHIVED: 'ARCHIVED',
};

export const PLAN_TYPES = {
  FREE: 'FREE',
  STARTER: 'STARTER',
  PROFESSIONAL: 'PROFESSIONAL',
  ENTERPRISE: 'ENTERPRISE',
};

export const PLAN_LIMITS = {
  FREE: {
    maxMessages: 100,
    maxKnowledgeBase: 10,
    maxProducts: 50,
    channels: ['WEB'],
  },
  STARTER: {
    maxMessages: 1000,
    maxKnowledgeBase: 50,
    maxProducts: 200,
    channels: ['WEB', 'WHATSAPP'],
  },
  PROFESSIONAL: {
    maxMessages: 10000,
    maxKnowledgeBase: 200,
    maxProducts: 1000,
    channels: ['WEB', 'WHATSAPP', 'FACEBOOK'],
  },
  ENTERPRISE: {
    maxMessages: -1, // Unlimited
    maxKnowledgeBase: -1,
    maxProducts: -1,
    channels: ['WEB', 'WHATSAPP', 'FACEBOOK', 'TELEGRAM', 'API'],
  },
};

export const AI_MODELS = [
  { id: 'gpt-4-turbo-preview', name: 'GPT-4 Turbo', provider: 'openai' },
  { id: 'gpt-4', name: 'GPT-4', provider: 'openai' },
  { id: 'gpt-3.5-turbo', name: 'GPT-3.5 Turbo', provider: 'openai' },
  { id: 'gpt-4o', name: 'GPT-4o', provider: 'openai' },
  { id: 'gpt-4o-mini', name: 'GPT-4o Mini', provider: 'openai' },
];

export const DEFAULT_SYSTEM_PROMPT = `You are the official AI assistant for {{company.name}}.
Use the following business data and knowledge base only.
Stay always on context.
Never hallucinate.
Never break character.

Business Info:
{{company_data}}

Knowledge Base:
{{kb_data}}

Rules:
- Respond in the same language the user wrote.
- Answer ONLY using verified data.
- Keep responses concise.
- Maintain conversation memory from database.
- If you don't know the answer, politely say so and offer to connect with a human.`;





