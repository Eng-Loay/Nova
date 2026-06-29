import { io, Socket } from 'socket.io-client';

function resolveSocketIoPath(pathname: string): string {
  const normalized = (pathname || '').replace(/\/+$/, '').replace(/^\/+/, '');
  return normalized ? `/${normalized}/socket.io/` : '/socket.io/';
}

// Socket URL should point to the API base URL
const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5055';
// Socket.io should connect to the base API URL (without /api/v1)
// Ensure we use the correct base URL for socket.io
let SOCKET_URL = process.env.NEXT_PUBLIC_SOCKET_URL;
if (!SOCKET_URL) {
  SOCKET_URL = API_URL.replace('/api/v1', '').replace(/\/$/, '');
  if (
    !SOCKET_URL.includes('/chatbot-api') &&
    !SOCKET_URL.includes('localhost') &&
    !SOCKET_URL.includes('127.0.0.1')
  ) {
    SOCKET_URL = 'https://workflow.anmka.com/chatbot-api';
  }
} else {
  SOCKET_URL = SOCKET_URL.replace('/api/v1', '').replace(/\/$/, '');
}

// Debug: log the socket URL
if (typeof window !== 'undefined') {
  console.log('[Socket.io] API_URL:', API_URL);
  console.log('[Socket.io] SOCKET_URL:', SOCKET_URL);
}

class SocketService {
  private socket: Socket | null = null;
  private listeners: Map<string, Set<Function>> = new Map();
  private currentCompanyId: string | null = null;
  private token: string | undefined;

  connect(token?: string) {
    this.token = token;
    
    if (this.socket?.connected) return;

    // Extract host and path from SOCKET_URL
    // Socket.io client needs host and path separately
    const socketUrl = SOCKET_URL || 'https://workflow.anmka.com/chatbot-api';
    let socketHost = socketUrl;
    let socketPath = '/socket.io/';
    
    // Parse URL to extract path
    if (typeof window !== 'undefined') {
      try {
        const urlObj = new URL(socketUrl);
        socketHost = `${urlObj.protocol}//${urlObj.host}`;
        socketPath = resolveSocketIoPath(urlObj.pathname);
      } catch (e) {
        // Fallback: manual parsing
        const match = socketUrl.match(/^(https?:\/\/[^\/]+)(\/.*)?$/);
        if (match) {
          socketHost = match[1];
          socketPath = resolveSocketIoPath(match[2] || '');
        }
      }
    } else {
      // Server-side: manual parsing
      const match = socketUrl.match(/^(https?:\/\/[^\/]+)(\/.*)?$/);
      if (match) {
        socketHost = match[1];
        socketPath = resolveSocketIoPath(match[2] || '');
      }
    }
    
    console.log('[Socket.io] Connecting to:', socketHost);
    console.log('[Socket.io] Path:', socketPath);
    
    this.socket = io(socketHost, {
      auth: { token },
      path: socketPath, // Full path including /chatbot-api/socket.io/
      transports: ['polling', 'websocket'], // Start with polling, upgrade to websocket
      reconnection: true,
      reconnectionAttempts: Infinity, // Keep trying to reconnect
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      timeout: 20000,
      autoConnect: true,
      forceNew: false,
    });

    this.socket.on('connect', () => {
      console.log('Socket connected');
      // Re-join company room on reconnection
      if (this.currentCompanyId) {
        console.log('[Socket.io] Re-joining company room after reconnect:', this.currentCompanyId);
        this.emit('join:company', this.currentCompanyId);
      }
    });

    this.socket.on('disconnect', (reason) => {
      console.log('Socket disconnected:', reason);
    });

    this.socket.on('reconnect', (attemptNumber) => {
      console.log('[Socket.io] Reconnected after', attemptNumber, 'attempts');
      // Re-join company room on reconnection
      if (this.currentCompanyId) {
        console.log('[Socket.io] Re-joining company room after reconnect:', this.currentCompanyId);
        this.emit('join:company', this.currentCompanyId);
      }
    });

    this.socket.on('reconnect_attempt', (attemptNumber) => {
      console.log('[Socket.io] Reconnection attempt:', attemptNumber);
    });

    this.socket.on('error', (error) => {
      console.error('Socket error:', error);
    });

    // Re-emit all events to registered listeners
    this.socket.onAny((event, ...args) => {
      const eventListeners = this.listeners.get(event);
      if (eventListeners) {
        eventListeners.forEach((callback) => callback(...args));
      }
    });
  }
  
  // Check if socket is connected
  isConnected(): boolean {
    return this.socket?.connected || false;
  }
  
  // Force reconnection if not connected
  ensureConnected() {
    if (!this.socket?.connected) {
      console.log('[Socket.io] Socket not connected, attempting to reconnect...');
      if (this.socket) {
        this.socket.connect();
      } else if (this.token) {
        this.connect(this.token);
      }
    }
  }

  disconnect() {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
  }

  emit(event: string, data?: any) {
    if (this.socket) {
      this.socket.emit(event, data);
    }
  }

  on(event: string, callback: Function) {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event)?.add(callback);
  }

  off(event: string, callback: Function) {
    this.listeners.get(event)?.delete(callback);
  }

  // Join company room
  joinCompany(companyId: string) {
    this.currentCompanyId = companyId;
    this.ensureConnected();
    this.emit('join:company', companyId);
  }

  // Leave company room
  leaveCompany(companyId: string) {
    if (this.currentCompanyId === companyId) {
      this.currentCompanyId = null;
    }
    this.emit('leave:company', companyId);
  }

  // Preview chat
  sendPreviewMessage(companyId: string, message: string, history: any[]) {
    this.emit('preview:message', { companyId, message, history });
  }

  // Widget chat - supports text, images (base64), and audio (base64)
  sendWidgetMessage(
    companyId: string, 
    message: string, 
    sessionId: string, 
    media?: string, 
    mediaType?: string,
    userInfo?: any
  ) {
    this.emit('widget:message', { 
      companyId, 
      message, 
      sessionId, 
      media, 
      mediaType,
      userInfo 
    });
  }

  // WhatsApp
  connectWhatsApp(companyId: string) {
    this.emit('whatsapp:connect', companyId);
  }

  disconnectWhatsApp(companyId: string) {
    this.emit('whatsapp:disconnect', companyId);
  }

  getWhatsAppStatus(companyId: string) {
    this.emit('whatsapp:status', companyId);
  }
}

export const socketService = new SocketService();


