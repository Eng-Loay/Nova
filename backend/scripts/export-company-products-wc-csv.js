/**
 * Export products for a company (by email) as WooCommerce CSV
 * Same format as WordPress/WooCommerce product export.
 *
 * Usage: node scripts/export-company-products-wc-csv.js [company-email]
 * Example: node scripts/export-company-products-wc-csv.js karim.samir.m.h.m@gmail.com
 *
 * Output: wc-product-export-{company-slug}-{timestamp}.csv in public_html
 */

import { PrismaClient } from '@prisma/client';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '..', '.env') });

const prisma = new PrismaClient();

// Path to reference WooCommerce export (to copy exact header)
const REFERENCE_CSV = path.join(__dirname, '..', '..', '..', 'wc-product-export-2-2-2026-1770038494195.csv');

function getWcCsvHeader() {
  if (fs.existsSync(REFERENCE_CSV)) {
    const firstLine = fs.readFileSync(REFERENCE_CSV, 'utf8').split('\n')[0];
    return firstLine;
  }
  // Fallback: minimal WooCommerce header
  return 'ID,Type,SKU,Name,Published,"Is featured?","Visibility in catalog","Short description",Description,"Tax status","In stock?",Stock,"Regular price",Categories,Images';
}

function countCsvColumns(line) {
  let n = 0;
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') inQuotes = !inQuotes;
    else if (c === ',' && !inQuotes) n++;
  }
  return n + 1;
}

function escapeCsvField(val) {
  if (val === null || val === undefined) return '';
  const s = String(val);
  if (s.includes(',') || s.includes('"') || s.includes('\n') || s.includes('\r')) {
    return '"' + s.replace(/"/g, '""') + '"';
  }
  return s;
}

function toFullImageUrl(imageUrl) {
  if (!imageUrl || !imageUrl.trim()) return '';
  const s = imageUrl.trim();
  if (s.startsWith('http://') || s.startsWith('https://')) return s;
  const base = (process.env.BACKEND_URL || process.env.API_URL || 'https://workflow.anmka.com/chatbot-api').replace(/\/$/, '');
  return s.startsWith('/') ? base + s : base + '/' + s;
}

function productToWcRow(p, totalColumns) {
  let metadata = {};
  if (p.metadata) {
    try {
      metadata = typeof p.metadata === 'string' ? JSON.parse(p.metadata) : p.metadata;
    } catch (_) {}
  }
  const sku = metadata.sku || '';
  const shortDesc = metadata.short_description || (p.description ? p.description.substring(0, 200) : '');
  const price = Number(p.price) || 0;
  const imageLink = toFullImageUrl(p.image || '');

  const row = [
    p.externalId,
    'simple',
    escapeCsvField(sku),
    '',
    escapeCsvField(p.title),
    '1',
    '0',
    'visible',
    escapeCsvField(shortDesc),
    escapeCsvField(p.description || ''),
    '',
    '',
    'taxable',
    '',
    p.inStock ? '1' : '0',
    '',
    '',
    '0',
    '0',
    '',
    '',
    '',
    '',
    '',
    '1',
    '',
    '',
    String(price),
    String(price),
    escapeCsvField(p.category || ''),
    '',   // Tags
    '',   // Shipping class
    escapeCsvField(imageLink),  // Images - رابط صورة المنتج (كامل)
  ];
  while (row.length < totalColumns) row.push('');
  return row.slice(0, totalColumns).join(',');
}

async function main() {
  const email = process.argv[2] || 'karim.samir.m.h.m@gmail.com';

  const company = await prisma.company.findFirst({
    where: { email: email.trim() },
    include: {
      products: {
        orderBy: { createdAt: 'asc' },
      },
    },
  });

  if (!company) {
    console.error('Company not found for email:', email);
    process.exit(1);
  }

  console.log('Company:', company.name, '| Slug:', company.slug);
  console.log('Products count:', company.products.length);

  if (company.products.length === 0) {
    console.log('No products to export.');
    process.exit(0);
  }

  const slug = (company.slug || company.id).replace(/[^a-z0-9-_]/gi, '-');
  const timestamp = Date.now();
  const outDir = path.resolve(__dirname, '..', '..', '..'); // public_html
  const outFile = path.join(outDir, `wc-product-export-${slug}-${timestamp}.csv`);

  const wcHeader = getWcCsvHeader();
  const totalColumns = countCsvColumns(wcHeader);
  const lines = [wcHeader];
  for (const p of company.products) {
    lines.push(productToWcRow(p, totalColumns));
  }

  fs.writeFileSync(outFile, lines.join('\n'), 'utf8');
  console.log('Exported:', outFile);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
