-- ===========================================
-- SaaS AI Chatbot Platform - MySQL Schema
-- ===========================================
-- Run this script to create the database structure
-- Compatible with MySQL 8.0+ and MariaDB 10.5+

CREATE DATABASE IF NOT EXISTS saas_chatbot
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE saas_chatbot;

-- ===========================================
-- Users Table
-- ===========================================
CREATE TABLE IF NOT EXISTS users (
  id VARCHAR(36) PRIMARY KEY,
  email VARCHAR(255) NOT NULL UNIQUE,
  password VARCHAR(255) NOT NULL,
  name VARCHAR(100) NOT NULL,
  role ENUM('SUPER_ADMIN', 'ADMIN', 'USER') DEFAULT 'USER',
  avatar VARCHAR(500),
  is_active BOOLEAN DEFAULT TRUE,
  last_login_at DATETIME,
  company_id VARCHAR(36),
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  
  INDEX idx_users_company (company_id),
  INDEX idx_users_email (email)
) ENGINE=InnoDB;

-- ===========================================
-- Refresh Tokens Table
-- ===========================================
CREATE TABLE IF NOT EXISTS refresh_tokens (
  id VARCHAR(36) PRIMARY KEY,
  token VARCHAR(500) NOT NULL UNIQUE,
  user_id VARCHAR(36) NOT NULL,
  expires_at DATETIME NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  
  INDEX idx_refresh_tokens_user (user_id),
  INDEX idx_refresh_tokens_token (token),
  
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ===========================================
-- Companies Table
-- ===========================================
CREATE TABLE IF NOT EXISTS companies (
  id VARCHAR(36) PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  slug VARCHAR(100) NOT NULL UNIQUE,
  industry VARCHAR(100),
  description TEXT,
  logo VARCHAR(500),
  website VARCHAR(255),
  email VARCHAR(255),
  phone VARCHAR(50),
  address TEXT,
  city VARCHAR(100),
  country VARCHAR(100),
  timezone VARCHAR(50) DEFAULT 'UTC',
  business_hours JSON,
  
  -- AI Configuration
  openai_api_key VARCHAR(500),
  ai_model VARCHAR(50) DEFAULT 'gpt-4-turbo-preview',
  ai_temperature DECIMAL(3,2) DEFAULT 0.70,
  ai_max_tokens INT DEFAULT 2048,
  ai_memory_enabled BOOLEAN DEFAULT TRUE,
  system_prompt TEXT,
  
  -- Settings
  is_active BOOLEAN DEFAULT TRUE,
  plan ENUM('FREE', 'STARTER', 'PROFESSIONAL', 'ENTERPRISE') DEFAULT 'FREE',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  
  INDEX idx_companies_slug (slug)
) ENGINE=InnoDB;

-- Add foreign key to users after companies table exists
ALTER TABLE users
ADD CONSTRAINT fk_users_company
FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;

-- ===========================================
-- Knowledge Base Table
-- ===========================================
CREATE TABLE IF NOT EXISTS knowledge_base (
  id VARCHAR(36) PRIMARY KEY,
  company_id VARCHAR(36) NOT NULL,
  title VARCHAR(200) NOT NULL,
  content LONGTEXT NOT NULL,
  category VARCHAR(100),
  tags TEXT,
  priority INT DEFAULT 0,
  is_active BOOLEAN DEFAULT TRUE,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  
  INDEX idx_kb_company (company_id),
  INDEX idx_kb_category (category),
  
  FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ===========================================
-- Conversations Table
-- ===========================================
CREATE TABLE IF NOT EXISTS conversations (
  id VARCHAR(36) PRIMARY KEY,
  company_id VARCHAR(36) NOT NULL,
  user_identifier VARCHAR(255) NOT NULL,
  user_name VARCHAR(100),
  user_email VARCHAR(255),
  user_phone VARCHAR(50),
  user_meta JSON,
  channel_type ENUM('WEB', 'WHATSAPP', 'FACEBOOK', 'TELEGRAM', 'API') DEFAULT 'WEB',
  channel_id VARCHAR(36),
  status ENUM('ACTIVE', 'CLOSED', 'ARCHIVED') DEFAULT 'ACTIVE',
  is_resolved BOOLEAN DEFAULT FALSE,
  last_message_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  
  INDEX idx_conversations_company (company_id),
  INDEX idx_conversations_user (user_identifier),
  INDEX idx_conversations_channel (channel_type),
  
  FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ===========================================
-- Messages Table
-- ===========================================
CREATE TABLE IF NOT EXISTS messages (
  id VARCHAR(36) PRIMARY KEY,
  conversation_id VARCHAR(36) NOT NULL,
  role ENUM('USER', 'ASSISTANT', 'SYSTEM') NOT NULL,
  content TEXT NOT NULL,
  metadata JSON,
  tokens INT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  
  INDEX idx_messages_conversation (conversation_id),
  INDEX idx_messages_created (created_at),
  
  FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ===========================================
-- Channels Table
-- ===========================================
CREATE TABLE IF NOT EXISTS channels (
  id VARCHAR(36) PRIMARY KEY,
  company_id VARCHAR(36) NOT NULL,
  type ENUM('WEB', 'WHATSAPP', 'FACEBOOK', 'TELEGRAM', 'API') NOT NULL,
  name VARCHAR(100) NOT NULL,
  access_token VARCHAR(1000),
  refresh_token VARCHAR(1000),
  phone_number VARCHAR(50),
  page_id VARCHAR(100),
  webhook_secret VARCHAR(255),
  qr_code TEXT,
  session_data JSON,
  status ENUM('CONNECTED', 'DISCONNECTED', 'CONNECTING', 'ERROR') DEFAULT 'DISCONNECTED',
  last_active_at DATETIME,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  
  UNIQUE KEY uk_channel_company_type (company_id, type),
  INDEX idx_channels_company (company_id),
  
  FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ===========================================
-- Products Table
-- ===========================================
CREATE TABLE IF NOT EXISTS products (
  id VARCHAR(36) PRIMARY KEY,
  company_id VARCHAR(36) NOT NULL,
  external_id VARCHAR(100) NOT NULL,
  title VARCHAR(200) NOT NULL,
  description TEXT,
  price DECIMAL(10,2) NOT NULL,
  currency VARCHAR(10) DEFAULT 'USD',
  image VARCHAR(500),
  category VARCHAR(100),
  in_stock BOOLEAN DEFAULT TRUE,
  metadata JSON,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  
  UNIQUE KEY uk_product_company_external (company_id, external_id),
  INDEX idx_products_company (company_id),
  INDEX idx_products_category (category),
  
  FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ===========================================
-- Webhooks Table
-- ===========================================
CREATE TABLE IF NOT EXISTS webhooks (
  id VARCHAR(36) PRIMARY KEY,
  company_id VARCHAR(36) NOT NULL,
  url VARCHAR(500) NOT NULL,
  events JSON NOT NULL,
  secret VARCHAR(255) NOT NULL,
  is_active BOOLEAN DEFAULT TRUE,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  
  INDEX idx_webhooks_company (company_id),
  
  FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ===========================================
-- Activity Logs Table
-- ===========================================
CREATE TABLE IF NOT EXISTS activity_logs (
  id VARCHAR(36) PRIMARY KEY,
  user_id VARCHAR(36),
  company_id VARCHAR(36),
  action VARCHAR(100) NOT NULL,
  entity VARCHAR(50) NOT NULL,
  entity_id VARCHAR(36),
  details JSON,
  ip_address VARCHAR(45),
  user_agent TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  
  INDEX idx_logs_user (user_id),
  INDEX idx_logs_company (company_id),
  INDEX idx_logs_action (action),
  INDEX idx_logs_created (created_at),
  
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
  FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ===========================================
-- Create Views for Reporting
-- ===========================================

-- Conversation Summary View
CREATE OR REPLACE VIEW v_conversation_summary AS
SELECT 
  c.id,
  c.company_id,
  c.user_identifier,
  c.channel_type,
  c.status,
  c.created_at,
  c.last_message_at,
  COUNT(m.id) as message_count,
  SUM(CASE WHEN m.role = 'USER' THEN 1 ELSE 0 END) as user_messages,
  SUM(CASE WHEN m.role = 'ASSISTANT' THEN 1 ELSE 0 END) as bot_messages
FROM conversations c
LEFT JOIN messages m ON c.id = m.conversation_id
GROUP BY c.id;

-- Company Stats View
CREATE OR REPLACE VIEW v_company_stats AS
SELECT
  co.id as company_id,
  co.name as company_name,
  co.plan,
  co.is_active,
  COUNT(DISTINCT u.id) as user_count,
  COUNT(DISTINCT cn.id) as conversation_count,
  COUNT(DISTINCT kb.id) as knowledge_base_count,
  COUNT(DISTINCT p.id) as product_count
FROM companies co
LEFT JOIN users u ON co.id = u.company_id
LEFT JOIN conversations cn ON co.id = cn.company_id
LEFT JOIN knowledge_base kb ON co.id = kb.company_id
LEFT JOIN products p ON co.id = p.company_id
GROUP BY co.id;

-- ===========================================
-- Insert Default Super Admin
-- ===========================================
-- Password: Admin@123456 (bcrypt hash)
INSERT INTO users (id, email, password, name, role, is_active) 
VALUES (
  UUID(),
  'admin@example.com',
  '$2a$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/X4.zj1G.5vD1pveO6',
  'Super Admin',
  'SUPER_ADMIN',
  TRUE
) ON DUPLICATE KEY UPDATE name = name;

-- ===========================================
-- Useful Stored Procedures
-- ===========================================

DELIMITER //

-- Cleanup expired refresh tokens
CREATE PROCEDURE IF NOT EXISTS cleanup_expired_tokens()
BEGIN
  DELETE FROM refresh_tokens WHERE expires_at < NOW();
END //

-- Archive old conversations
CREATE PROCEDURE IF NOT EXISTS archive_old_conversations(IN days_old INT)
BEGIN
  UPDATE conversations 
  SET status = 'ARCHIVED' 
  WHERE status = 'CLOSED' 
    AND last_message_at < DATE_SUB(NOW(), INTERVAL days_old DAY);
END //

-- Get company message stats
CREATE PROCEDURE IF NOT EXISTS get_company_stats(IN p_company_id VARCHAR(36), IN p_days INT)
BEGIN
  SELECT 
    DATE(created_at) as date,
    COUNT(*) as total_messages,
    SUM(CASE WHEN role = 'USER' THEN 1 ELSE 0 END) as user_messages,
    SUM(CASE WHEN role = 'ASSISTANT' THEN 1 ELSE 0 END) as bot_messages
  FROM messages m
  JOIN conversations c ON m.conversation_id = c.id
  WHERE c.company_id = p_company_id
    AND m.created_at >= DATE_SUB(CURDATE(), INTERVAL p_days DAY)
  GROUP BY DATE(created_at)
  ORDER BY date;
END //

DELIMITER ;

-- ===========================================
-- Grant Permissions (adjust as needed)
-- ===========================================
-- GRANT ALL PRIVILEGES ON saas_chatbot.* TO 'your_user'@'localhost';
-- FLUSH PRIVILEGES;








