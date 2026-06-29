# SaaS AI Chatbot Platform

A production-grade, multi-tenant SaaS platform for creating AI-powered business chatbots with WhatsApp, Facebook, and web integrations.

## 🚀 Features

- **Multi-Tenant Architecture**: Each company has isolated data, settings, and AI configurations
- **AI-Powered Responses**: Uses OpenAI GPT-4 with dynamic system prompts
- **Real-Time Updates**: Changes take effect immediately without server restart
- **Multiple Channels**: WhatsApp, Facebook Messenger, Web Widget, and API
- **Knowledge Base**: Train your AI with custom business data
- **Product Integration**: Sync products from external APIs
- **Full Dashboard**: Modern React dashboard with real-time updates
- **Conversation Memory**: AI maintains context across conversations
- **JWT Authentication**: Secure authentication with refresh tokens

## 📁 Project Structure

```
saas-chatbot/
├── backend/                 # Express.js API Server
│   ├── src/
│   │   ├── config/         # Configuration files
│   │   ├── controllers/    # Route controllers
│   │   ├── middleware/     # Express middleware
│   │   ├── routes/         # API routes
│   │   ├── services/       # Business logic
│   │   ├── socket/         # Socket.io handlers
│   │   ├── utils/          # Helper functions
│   │   └── server.js       # Main entry point
│   ├── prisma/
│   │   ├── schema.prisma   # Database schema
│   │   └── seed.js         # Database seeder
│   ├── package.json
│   └── .env.example
│
├── frontend/               # Next.js 14 Dashboard
│   ├── app/               # App Router pages
│   ├── components/        # React components
│   ├── lib/              # Utilities and API
│   ├── stores/           # Zustand stores
│   ├── package.json
│   └── .env.example
│
├── database/              # SQL Schema
│   └── schema.sql        # Raw MySQL schema
│
└── docs/                  # Documentation
    ├── README.md
    └── API.md
```

## 🛠 Tech Stack

### Backend
- Node.js (Express.js)
- Prisma ORM
- MySQL / MariaDB
- Socket.io
- OpenAI API
- WhatsApp Web.js
- JWT Authentication

### Frontend
- Next.js 14 (App Router)
- TailwindCSS
- ShadCN UI Components
- React Query (TanStack)
- Zustand
- Socket.io Client

## 📋 Prerequisites

- Node.js 18+ 
- MySQL 8.0+ or MariaDB 10.5+
- OpenAI API Key
- (Optional) Puppeteer dependencies for WhatsApp

## 🚀 Quick Start

### 1. Clone and Setup

```bash
cd saas-chatbot
```

### 2. Backend Setup

```bash
cd backend

# Install dependencies
npm install

# Copy environment file
cp .env.example .env

# Edit .env with your database credentials
nano .env

# Generate Prisma client
npm run db:generate

# Push schema to database
npm run db:push

# Seed database with demo data
npm run db:seed

# Start development server
npm run dev
```

### 3. Frontend Setup

```bash
cd frontend

# Install dependencies
npm install

# Copy environment file
cp .env.example .env

# Start development server
npm run dev
```

### 4. Access the Application

- **Frontend**: http://localhost:3000
- **Backend API**: http://localhost:5000
- **Health Check**: http://localhost:5000/health

### 5. Default Credentials

After seeding, use these credentials:

| Role | Email | Password |
|------|-------|----------|
| Super Admin | admin@example.com | Admin@123456 |
| Demo User | demo@example.com | Demo@123456 |

## ⚙️ Environment Variables

### Backend (.env)

```env
# Server
NODE_ENV=development
PORT=5000
FRONTEND_URL=http://localhost:3000

# Database
DATABASE_URL="mysql://user:password@localhost:3306/saas_chatbot"

# JWT
JWT_SECRET=your-super-secret-jwt-key-min-32-chars
JWT_REFRESH_SECRET=your-refresh-secret-min-32-chars
JWT_EXPIRES_IN=15m
JWT_REFRESH_EXPIRES_IN=7d

# OpenAI
OPENAI_API_KEY=sk-your-openai-api-key
OPENAI_MODEL=gpt-4-turbo-preview

# Admin (First Run)
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=Admin@123456
```

### Frontend (.env)

```env
NEXT_PUBLIC_API_URL=http://localhost:5000
NEXT_PUBLIC_SITE_URL=http://localhost:3000
```

## 🔌 API Endpoints

### Authentication
- `POST /api/v1/auth/register` - Register new user
- `POST /api/v1/auth/login` - Login
- `POST /api/v1/auth/logout` - Logout
- `POST /api/v1/auth/refresh` - Refresh token
- `GET /api/v1/auth/me` - Get current user

### AI Engine
- `POST /api/v1/ai/respond` - Generate AI response
- `POST /api/v1/ai/preview` - Preview chat (dashboard)
- `GET /api/v1/ai/models` - List available models

### Knowledge Base
- `GET /api/v1/knowledge-base` - List entries
- `POST /api/v1/knowledge-base` - Create entry
- `PUT /api/v1/knowledge-base/:id` - Update entry
- `DELETE /api/v1/knowledge-base/:id` - Delete entry

### Conversations
- `GET /api/v1/conversations` - List conversations
- `GET /api/v1/conversations/:id` - Get conversation
- `PUT /api/v1/conversations/:id/resolve` - Mark resolved

### Channels
- `GET /api/v1/channels/whatsapp/status` - WhatsApp status
- `POST /api/v1/channels/whatsapp/connect` - Connect WhatsApp
- `POST /api/v1/channels/facebook/connect` - Connect Facebook

See `docs/API.md` for complete API documentation.

## 📱 Channel Integrations

### WhatsApp
1. Go to Channels in dashboard
2. Click "Connect WhatsApp"
3. Scan QR code with WhatsApp
4. Bot starts responding automatically

### Facebook Messenger
1. Create a Facebook App
2. Get Page Access Token
3. Enter credentials in dashboard
4. Set webhook URL: `https://your-domain.com/api/v1/channels/facebook/webhook`

### Web Widget
Embed the chat widget on any website:

```html
<script>
  window.CHATBOT_CONFIG = {
    companySlug: 'your-company-slug',
    apiUrl: 'https://your-api-domain.com'
  };
</script>
<script src="https://your-domain.com/widget.js"></script>
```

## 🏗 Deployment

### Docker

```bash
# Build and run with Docker Compose
docker-compose up -d
```

### Manual Deployment

1. Build frontend:
```bash
cd frontend && npm run build
```

2. Start backend in production:
```bash
cd backend && NODE_ENV=production npm start
```

3. Use PM2 for process management:
```bash
npm install -g pm2
pm2 start backend/src/server.js --name chatbot-api
```

## 🔒 Security

- All passwords are hashed with bcrypt
- JWT tokens with refresh rotation
- Rate limiting on API endpoints
- CORS configuration
- Helmet security headers
- Input validation on all routes
- SQL injection protection via Prisma

## 📄 License

MIT License - see LICENSE file for details.

## 🤝 Support

For issues and questions, please create a GitHub issue.








