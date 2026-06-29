-- Add iframeId to Paymob config (for iframe payment flow).
-- Run once: mysql -u USER -p DATABASE < add-paymob-iframe-id.sql
-- If column already exists, you will get an error; that is OK.

ALTER TABLE paymob_payment_configs ADD COLUMN iframeId VARCHAR(50) NULL COMMENT 'PayMob iframe ID e.g. 830559';
