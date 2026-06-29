-- Manual setup when MySQL is installed locally (not using Docker env vars).
-- Run as root: mysql -u root -p < backend/prisma/local-setup.sql

CREATE DATABASE IF NOT EXISTS saas_chatbot
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

CREATE USER IF NOT EXISTS 'saas_local'@'localhost' IDENTIFIED BY 'saas_local_dev';
CREATE USER IF NOT EXISTS 'saas_local'@'%' IDENTIFIED BY 'saas_local_dev';

GRANT ALL PRIVILEGES ON saas_chatbot.* TO 'saas_local'@'localhost';
GRANT ALL PRIVILEGES ON saas_chatbot.* TO 'saas_local'@'%';
FLUSH PRIVILEGES;
