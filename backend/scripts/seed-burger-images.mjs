/**
 * Copy burger product images to uploads and update demo-burger products in DB.
 * Run: node scripts/seed-burger-images.mjs (from backend/)
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { PrismaClient } from '@prisma/client';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const prisma = new PrismaClient();

const BURGER_IMAGES = [
  'brg-001.svg',
  'brg-002.svg',
  'brg-003.svg',
  'brg-004.svg',
  'brg-005.svg',
];

const EXTERNAL_IDS = ['BRG-001', 'BRG-002', 'BRG-003', 'BRG-004', 'BRG-005'];

async function main() {
  const uploadsDir = path.join(__dirname, '../uploads/products');
  fs.mkdirSync(uploadsDir, { recursive: true });

  const sourceCandidates = [
    path.join(__dirname, '../../frontend/public/burger-demo.svg'),
    path.join(__dirname, '../uploads/products/burger-demo.svg'),
  ];
  const source = sourceCandidates.find((p) => fs.existsSync(p));
  if (!source) {
    throw new Error('burger-demo.svg not found');
  }

  for (const filename of BURGER_IMAGES) {
    fs.copyFileSync(source, path.join(uploadsDir, filename));
  }

  const company = await prisma.company.findUnique({ where: { slug: 'demo-burger' } });
  if (!company) {
    console.log('demo-burger company not found — skip DB update');
    return;
  }

  for (let i = 0; i < EXTERNAL_IDS.length; i++) {
    const externalId = EXTERNAL_IDS[i];
    const image = `/uploads/products/${BURGER_IMAGES[i]}`;
    const result = await prisma.product.updateMany({
      where: { companyId: company.id, externalId },
      data: { image },
    });
    console.log(`Updated ${externalId} → ${image} (${result.count} row(s))`);
  }

  console.log('Done.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
