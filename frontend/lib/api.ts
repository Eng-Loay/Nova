import axios from 'axios';
import { normalizeAppRoute, withBasePath } from '@/lib/base-path';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5055';

export const api = axios.create({
  baseURL: `${API_URL}/api/v1`,
  headers: {
    'Content-Type': 'application/json',
  },
  withCredentials: true,
});

// Add auth token to requests
api.interceptors.request.use((config) => {
  if (typeof window !== 'undefined') {
    const token = localStorage.getItem('accessToken');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  }
  // Remove Content-Type header for FormData to let axios set it automatically with boundary
  if (config.data instanceof FormData) {
    delete config.headers['Content-Type'];
  }
  return config;
});

// Handle token refresh
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    // Don't retry refresh for login/register endpoints or if already retried
    const isAuthEndpoint = originalRequest?.url?.includes('/auth/login') || 
                          originalRequest?.url?.includes('/auth/register') ||
                          originalRequest?.url?.includes('/auth/refresh');
    
    if (error.response?.status === 401 && !originalRequest._retry && !isAuthEndpoint) {
      originalRequest._retry = true;

      try {
        const rt = typeof window !== 'undefined' ? localStorage.getItem('refreshToken') : null;
        const { data } = await api.post('/auth/refresh', rt ? { refreshToken: rt } : {});
        localStorage.setItem('accessToken', data.data.accessToken);
        if (data.data.refreshToken) {
          localStorage.setItem('refreshToken', data.data.refreshToken);
        }
        originalRequest.headers.Authorization = `Bearer ${data.data.accessToken}`;
        return api(originalRequest);
      } catch (refreshError) {
        localStorage.removeItem('accessToken');
        localStorage.removeItem('refreshToken');
        if (typeof window !== 'undefined') {
          const returnTo = encodeURIComponent(
            normalizeAppRoute(`${window.location.pathname}${window.location.search}`)
          );
          window.location.href = `${withBasePath('/auth/login')}?redirect=${returnTo}`;
        }
        return Promise.reject(refreshError);
      }
    }

    return Promise.reject(error);
  }
);

// Auth API
export const authApi = {
  login: (data: { email: string; password: string }) =>
    api.post('/auth/login', data),
  register: (data: { 
    email?: string; 
    password: string; 
    name: string; 
    phone?: string;
    companyName?: string;
    subdomain?: string;
    hasWebsite?: boolean;
    website?: string;
    websiteUrl?: string;
    registrationType?: string;
    facebookPage?: {
      pageId: string;
      accessToken: string;
      name: string;
    };
    instagramAccount?: {
      accountId: string;
      accessToken: string;
      username: string;
    };
  }) => api.post('/auth/register', data),
  logout: () => {
    const rt = typeof window !== 'undefined' ? localStorage.getItem('refreshToken') : null;
    return api.post('/auth/logout', rt ? { refreshToken: rt } : {});
  },
  getProfile: () => api.get('/auth/me'),
  updateProfile: (data: { name?: string; phone?: string; avatar?: string }) => api.put('/auth/profile', data),
  uploadAvatar: (file: File) => {
    const formData = new FormData();
    formData.append('avatar', file);
    return api.post('/auth/avatar', formData);
  },
  changePassword: (data: { currentPassword: string; newPassword: string }) =>
    api.put('/auth/password', data),
  changeEmail: (data: { newEmail: string; password: string }) =>
    api.put('/auth/email', data),
  refresh: () => {
    const rt = typeof window !== 'undefined' ? localStorage.getItem('refreshToken') : null;
    return api.post('/auth/refresh', rt ? { refreshToken: rt } : {});
  },
};

// Company API
export const companyApi = {
  getCurrent: () => api.get('/companies/current'),
  getById: (id: string) => api.get(`/companies/${id}`),
  list: (params?: any) => api.get('/companies', { params }),
  update: (id: string, data: any) => api.put(`/companies/${id}`, data),
  updateAISettings: (id: string, data: any) => api.put(`/companies/${id}/ai-settings`, data),
  getStats: (id: string) => api.get(`/companies/${id}/stats`),
  uploadLogo: (id: string, file: File) => {
    const formData = new FormData();
    formData.append('logo', file);
    return api.post(`/companies/${id}/logo`, formData);
  },
  // Subdomain
  checkSubdomain: (subdomain: string) => api.get(`/companies/check-subdomain/${subdomain}`),
  // WooCommerce
  updateWooCommerce: (id: string, data: any) => api.put(`/companies/${id}/woocommerce`, data),
  testWooCommerce: (id: string) => api.post(`/companies/${id}/woocommerce/test`),
  syncWooCommerce: (id: string) => api.post(`/companies/${id}/woocommerce/sync`),
  // Shipping
  getShipping: (id: string) => api.get(`/companies/${id}/shipping`),
  updateShipping: (id: string, data: any) => api.put(`/companies/${id}/shipping`, data),
  // Paymob
  getPaymob: (id: string) => api.get(`/companies/${id}/paymob`),
  updatePaymob: (id: string, data: any) => api.put(`/companies/${id}/paymob`, data),
  getFawaterak: (id: string) => api.get(`/companies/${id}/fawaterak`),
  updateFawaterak: (id: string, data: any) => api.put(`/companies/${id}/fawaterak`, data),
  getPaymentGateway: (id: string) => api.get(`/companies/${id}/payment-gateway`),
  updatePaymentGateway: (id: string, data: { gateway: 'paymob' | 'fawaterak' }) => api.put(`/companies/${id}/payment-gateway`, data),
};

// Admin API (Super Admin only)
export const adminApi = {
  listUsers: (params?: any) => api.get('/auth/users', { params }),
  getUser: (id: string) => api.get(`/auth/users/${id}`),
  updateUser: (id: string, data: any) => api.put(`/auth/users/${id}`, data),
  deleteUser: (id: string) => api.delete(`/auth/users/${id}`),
  exportUsers: (params?: any) => api.get('/auth/users/export', { params, responseType: 'blob' }),
  listCompanies: (params?: any) => api.get('/companies/admin/all', { params }),
  getStats: () => api.get('/dashboard/admin/stats'),
  loginAsUser: (userId: string) => api.post(`/auth/login-as/${userId}`),
  sendNotification: (data: any) => api.post('/admin/notifications/send', data),
};

// Knowledge Base API
export const knowledgeBaseApi = {
  list: (params?: any) => api.get('/knowledge-base', { params }),
  get: (id: string) => api.get(`/knowledge-base/${id}`),
  create: (data: any) => api.post('/knowledge-base', data),
  update: (id: string, data: any) => api.put(`/knowledge-base/${id}`, data),
  delete: (id: string) => api.delete(`/knowledge-base/${id}`),
  toggle: (id: string) => api.put(`/knowledge-base/${id}/toggle`),
  getCategories: () => api.get('/knowledge-base/categories'),
  bulkImport: (entries: any[]) => api.post('/knowledge-base/bulk', { entries }),
  export: () => api.get('/knowledge-base/export'),
  organizeWithAI: (id: string) => api.post(`/knowledge-base/${id}/organize`),
  uploadImage: (file: File) => {
    const formData = new FormData();
    formData.append('image', file);
    return api.post('/knowledge-base/upload-image', formData);
  },
};

// Welcome Message API
export const welcomeMessageApi = {
  get: () => api.get('/welcome-message'),
  update: (data: any) => api.put('/welcome-message', data),
  toggle: () => api.put('/welcome-message/toggle'),
  uploadImage: (file: File) => {
    const formData = new FormData();
    formData.append('image', file);
    return api.post('/welcome-message/upload-image', formData);
  },
};

// Conversation API
export const conversationApi = {
  list: (params?: any) => api.get('/conversations', { params }),
  get: (id: string) => api.get(`/conversations/${id}`),
  getMessages: (id: string, params?: any) => api.get(`/conversations/${id}/messages`, { params }),
  updateStatus: (id: string, status: string) => api.put(`/conversations/${id}/status`, { status }),
  resolve: (id: string) => api.put(`/conversations/${id}/resolve`),
  delete: (id: string) => api.delete(`/conversations/${id}`),
  getStats: (days?: number) => api.get('/conversations/stats', { params: { days } }),
  search: (q: string) => api.get('/conversations/search', { params: { q } }),
};

// Channel API
export const channelApi = {
  list: () => api.get('/channels'),
  get: (id: string) => api.get(`/channels/${id}`),
  create: (data: any) => api.post('/channels', data),
  delete: (id: string) => api.delete(`/channels/${id}`),
  // WhatsApp
  whatsappStatus: () => api.get('/channels/whatsapp/status'),
  whatsappConnect: () => api.post('/channels/whatsapp/connect'),
  whatsappDisconnect: () => api.post('/channels/whatsapp/disconnect'),
  whatsappQR: () => api.get('/channels/whatsapp/qr'),
  // Facebook
  facebookStatus: () => api.get('/channels/facebook/status'),
  facebookConnect: (data: { accessToken: string; pageId: string; appId?: string; appSecret?: string }) =>
    api.post('/channels/facebook/connect', data),
  facebookDisconnect: () => api.post('/channels/facebook/disconnect'),
  // Facebook Auto OAuth
  facebookOAuth: () => api.get('/channels/facebook/oauth'),
  facebookPendingPages: () => api.get('/channels/facebook/pending-pages'),
  facebookSelectPage: (pageId: string) => api.post('/channels/facebook/select-page', { pageId }),
  // Instagram
  instagramStatus: () => api.get('/channels/instagram/status'),
  instagramConnect: (data: { accessToken: string; instagramAccountId: string }) =>
    api.post('/channels/instagram/connect', data),
  instagramDisconnect: () => api.post('/channels/instagram/disconnect'),
  // Telegram
  telegramStatus: () => api.get('/channels/telegram/status'),
  telegramConnect: (data: { botToken: string }) =>
    api.post('/channels/telegram/connect', data),
  telegramDisconnect: () => api.post('/channels/telegram/disconnect'),
};

// Product API
export const productApi = {
  list: (params?: any) => api.get('/products', { params }),
  get: (id: string) => api.get(`/products/${id}`),
  create: (data: any) => api.post('/products', data),
  update: (id: string, data: any) => api.put(`/products/${id}`, data),
  delete: (id: string) => api.delete(`/products/${id}`),
  getCategories: () => api.get('/products/categories'),
  bulkImport: (products: any[]) => api.post('/products/bulk', { products }),
  sync: (apiUrl: string, apiKey?: string) => api.post('/products/sync', { apiUrl, apiKey }),
  uploadImage: (file: File) => {
    const formData = new FormData();
    formData.append('image', file);
    return api.post('/products/upload-image', formData);
  },
};

// Order API
export const orderApi = {
  list: (params?: any) => api.get('/orders', { params }),
  get: (id: string) => api.get(`/orders/${id}`),
  create: (data: any) => api.post('/orders', data),
  update: (id: string, data: any) => api.put(`/orders/${id}`, data),
  updateStatus: (id: string, status: string, sendNotification?: boolean) => 
    api.put(`/orders/${id}/status`, { status, sendNotification }),
  delete: (id: string) => api.delete(`/orders/${id}`),
  deleteBatch: (orderIds: string[]) => api.post('/orders/delete-batch', { orderIds }),
  import: (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return api.post('/orders/import', formData);
  },
  getStats: () => api.get('/orders/stats/summary'),
  getChat: (id: string) => api.get(`/orders/${id}/chat`),
  linkConversation: (id: string, conversationId: string) =>
    api.post(`/orders/${id}/conversation`, { conversationId }),
  sendStatusNotification: (id: string) => api.post(`/orders/${id}/send-status-notification`),
};

// Leads API (for service-based companies)
export const leadApi = {
  list: (params?: any) => api.get('/leads', { params }),
  get: (id: string) => api.get(`/leads/${id}`),
  getStats: (channel?: string) => api.get('/leads/stats', { params: channel ? { channel } : undefined }),
  updateStatus: (id: string, status: string, notes?: string) => 
    api.put(`/leads/${id}/status`, { status, notes }),
  addNote: (id: string, note: string) => api.post(`/leads/${id}/notes`, { note }),
  delete: (id: string) => api.delete(`/leads/${id}`),
  deleteBatch: (leadIds: string[]) => api.post('/leads/delete-batch', { leadIds }),
  exportCsv: (params?: any) => api.get('/leads/export/csv', { params, responseType: 'blob' }),
};

// Subscription API
export const subscriptionApi = {
  getPlans: () => api.get('/subscriptions/plans'),
  getCurrent: () => api.get('/subscriptions/current'),
  getHistory: () => api.get('/subscriptions/history'),
  getInvoices: () => api.get('/subscriptions/invoices'),
  getFeatures: () => api.get('/subscriptions/features'),
  getPaymentConfig: (planId: string) => api.post('/subscriptions/payment/config', { planId }),
  createPayment: (planId: string) => api.post('/subscriptions/payment/create', { planId }),
  verifyPayment: (invoiceId: string, params?: { payment_status?: string; status?: string; fawaterak_id?: string; invoice_id?: string; invoice_number?: string }) => 
    api.get(`/subscriptions/payment/verify/${invoiceId}`, { params }),
  cancel: (reason?: string) => api.post('/subscriptions/cancel', { reason }),
  // Bot Control
  getBotStatus: () => api.get('/subscriptions/bot/status'),
  toggleBot: () => api.post('/subscriptions/bot/toggle'),
  // Admin
  adminGetAll: (params?: any) => api.get('/subscriptions/admin/all', { params }),
  adminUpdate: (companyId: string, data: any) => api.put(`/subscriptions/admin/${companyId}`, data),
  adminToggle: (companyId: string) => api.post(`/subscriptions/admin/${companyId}/toggle`),
  adminGetPlans: () => api.get('/subscriptions/admin/plans'),
  adminCreatePlan: (data: any) => api.post('/subscriptions/admin/plans', data),
  adminUpdatePlan: (id: string, data: any) => api.put(`/subscriptions/admin/plans/${id}`, data),
  adminDeletePlan: (id: string) => api.delete(`/subscriptions/admin/plans/${id}`),
};

// AI API
export const aiApi = {
  respond: (data: { companyId?: string; message: string; conversationId?: string }) =>
    api.post('/ai/respond', data),
  preview: (data: { message: string; history?: any[] }) =>
    api.post('/ai/preview', data),
  getModels: () => api.get('/ai/models'),
  testKey: (apiKey: string) => api.post('/ai/test-key', { apiKey }),
  generatePrompt: () => api.post('/ai/generate-prompt'),
  generateWebsiteContent: (data: { businessDescription?: string }) =>
    api.post('/ai/generate-website-content', data),
  generatePersonality: (data: {
    botName?: string;
    botCountry?: string;
    botLanguages?: string[];
    botLanguageStyle?: string;
    botPurpose?: string;
  }) => api.post('/ai/generate-personality', data),
  transcribeVoice: (audioFile: File) => {
    const formData = new FormData();
    formData.append('audio', audioFile);
    return api.post('/ai/transcribe', formData);
  },
  // Widget endpoint - supports text, audio, and images
  widgetMessage: (companySlug: string, data: { message?: string; sessionId?: string; media?: File }) => {
    const formData = new FormData();
    if (data.message) {
      formData.append('message', data.message);
    }
    if (data.sessionId) {
      formData.append('sessionId', data.sessionId);
    }
    if (data.media) {
      formData.append('media', data.media);
    }
    return api.post(`/ai/widget/${companySlug}`, formData);
  },
};

// Dashboard API
export const dashboardApi = {
  getOverview: () => api.get('/dashboard/overview'),
  getStoreStats: () => api.get('/dashboard/store-stats'),
  getAnalytics: (days?: number) => api.get('/dashboard/analytics', { params: { days } }),
  getRecentConversations: (limit?: number) =>
    api.get('/dashboard/recent-conversations', { params: { limit } }),
  getActivityLog: (limit?: number) =>
    api.get('/dashboard/activity-log', { params: { limit } }),
  getNotifications: () => api.get('/dashboard/notifications'),
  markNotificationRead: (id: string) => api.put(`/dashboard/notifications/${id}/read`),
};

// Notification API
export const notificationApi = {
  list: () => api.get('/dashboard/notifications'),
  markRead: (id: string) => api.put(`/dashboard/notifications/${id}/read`),
  markAllRead: () => api.put('/dashboard/notifications/read-all'),
};

// Website API
export const websiteApi = {
  // Check if website exists
  checkWebsiteExists: () => api.get('/website/check'),
  
  // Create website (first time)
  createWebsite: (data: any) => api.post('/website/create', data),
  
  // Settings
  getSettings: () => api.get('/website/settings'),
  updateSettings: (data: any) => api.put('/website/settings', data),
  
  // Slug (subdomain)
  checkSlug: (slug: string) => api.get(`/website/slug/check/${slug}`),
  updateSlug: (slug: string) => api.put('/website/slug', { slug }),
  
  // Images
  uploadImage: (file: File, type: 'hero' | 'about' = 'hero') => {
    const formData = new FormData();
    formData.append('image', file);
    return api.post(`/website/upload-image?type=${type}`, formData);
  },
  
  // Publish
  publish: (published: boolean = true) => api.post('/website/publish', { published }),
  
  // Categories
  getCategories: () => api.get('/website/categories'),
  createCategory: (data: any) => api.post('/website/categories', data),
  updateCategory: (id: string, data: any) => api.put(`/website/categories/${id}`, data),
  deleteCategory: (id: string) => api.delete(`/website/categories/${id}`),
  reorderCategories: (categoryIds: string[]) => api.put('/website/categories/reorder', { categoryIds }),
  
  // Public
  getPublicSettings: (slug: string) => api.get(`/website/public/${slug}`),
  getPublicCategories: (slug: string) => api.get(`/website/public/${slug}/categories`),
};

// Comment Automation API
export const commentAutomationApi = {
  // Settings
  getSettings: () => api.get('/comment-automation/settings'),
  updateSettings: (data: {
    isEnabled?: boolean;
    publicReplyEnabled?: boolean;
    publicReplyText?: string;
    privateMessageEnabled?: boolean;
    privateMessageText?: string;
    replyDelay?: number;
    messageDelay?: number;
    onlyTopLevelComments?: boolean;
    ignorePageComments?: boolean;
  }) => api.put('/comment-automation/settings', data),
  
  // Toggle on/off
  toggle: (enabled: boolean) => api.post('/comment-automation/toggle', { enabled }),
  
  // Webhook subscription
  subscribeWebhook: () => api.post('/comment-automation/subscribe-webhook'),
  
  // History
  getHistory: (params?: { page?: number; limit?: number; startDate?: string; endDate?: string }) => 
    api.get('/comment-automation/history', { params }),
  deleteHistoryItem: (id: string) => api.delete(`/comment-automation/history/${id}`),
  
  // Statistics
  getStatistics: (days?: number) => api.get('/comment-automation/statistics', { params: { days } }),
  
  // Test
  testReply: (commentId: string, replyText: string) => 
    api.post('/comment-automation/test-reply', { commentId, replyText }),
    
  // Post-specific replies
  getPostReplies: () => api.get('/comment-automation/post-replies'),
  createPostReply: (data: {
    postId: string;
    postUrl?: string;
    postTitle?: string;
    publicReplyText: string;
    privateMessageText: string;
    keywords?: string[];
    isActive?: boolean;
  }) => api.post('/comment-automation/post-replies', data),
  deletePostReply: (postId: string) => api.delete(`/comment-automation/post-replies/${postId}`),
  
  // Facebook posts
  getFacebookPosts: () => api.get('/comment-automation/facebook-posts'),
};

export default api;
