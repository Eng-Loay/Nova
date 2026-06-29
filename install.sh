#!/bin/bash

# ===========================================
# SaaS AI Chatbot Platform - Installation Script
# ===========================================

set -e

echo "🚀 SaaS AI Chatbot Platform - Installation"
echo "==========================================="

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Check Node.js version
if ! command -v node &> /dev/null; then
    echo -e "${RED}❌ Node.js is not installed. Please install Node.js 18+${NC}"
    exit 1
fi

NODE_VERSION=$(node -v | cut -d'v' -f2 | cut -d'.' -f1)
if [ "$NODE_VERSION" -lt 18 ]; then
    echo -e "${RED}❌ Node.js version must be 18 or higher. Current: $(node -v)${NC}"
    exit 1
fi

echo -e "${GREEN}✅ Node.js version: $(node -v)${NC}"

# Check MySQL
echo ""
echo "📦 Checking prerequisites..."

# Install Backend Dependencies
echo ""
echo "📦 Installing Backend Dependencies..."
cd backend
if [ ! -f ".env" ]; then
    cp .env.example .env
    echo -e "${YELLOW}⚠️  Created backend/.env - Please edit with your database credentials${NC}"
fi
npm install

# Generate Prisma Client
echo ""
echo "🗃️ Generating Prisma Client..."
npm run db:generate

# Install Frontend Dependencies
echo ""
echo "📦 Installing Frontend Dependencies..."
cd ../frontend
if [ ! -f ".env" ]; then
    cp .env.example .env
fi
npm install

# Return to root
cd ..

# Create necessary directories
echo ""
echo "📁 Creating directories..."
mkdir -p backend/uploads/logos
mkdir -p backend/sessions/whatsapp
mkdir -p backend/logs

echo ""
echo -e "${GREEN}✅ Installation Complete!${NC}"
echo ""
echo "==========================================="
echo "📋 Next Steps:"
echo "==========================================="
echo ""
echo "1. Configure your database:"
echo "   Edit backend/.env and set DATABASE_URL"
echo ""
echo "2. Push database schema:"
echo "   cd backend && npm run db:push"
echo ""
echo "3. Seed demo data (optional):"
echo "   cd backend && npm run db:seed"
echo ""
echo "4. Start the backend:"
echo "   cd backend && npm run dev"
echo ""
echo "5. Start the frontend (new terminal):"
echo "   cd frontend && npm run dev"
echo ""
echo "6. Access the application:"
echo "   Frontend: http://localhost:3000"
echo "   Backend:  http://localhost:5000"
echo ""
echo "Default credentials (after seeding):"
echo "   Admin: admin@example.com / Admin@123456"
echo "   Demo:  demo@example.com / Demo@123456"
echo ""
echo "==========================================="








