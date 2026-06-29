import { PrismaClient } from '@prisma/client';
import { ragService } from '../src/services/rag.service.js';

const prisma = new PrismaClient();

async function processRAG() {
  try {
    // Find admin user and company
    const user = await prisma.user.findUnique({
      where: { email: 'admin@workflow.anmka.com' },
      include: { company: true }
    });

    if (!user || !user.company) {
      console.error('❌ User or company not found');
      process.exit(1);
    }

    console.log('✅ Found company:', user.company.name);
    console.log('📋 Company ID:', user.company.id);
    console.log('\n📍 Processing knowledge base with RAG...');

    const result = await ragService.processKnowledgeBase(user.company.id);

    console.log(`\n✅ RAG processing completed!`);
    console.log(`   📊 Entries processed: ${result.processed}`);
    console.log(`   📊 Chunks created: ${result.chunks}`);
    console.log('\n🎉 Done!');
    
  } catch (error) {
    console.error('❌ Error:', error.message);
    console.error(error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

processRAG();


