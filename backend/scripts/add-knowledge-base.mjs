import { PrismaClient } from '@prisma/client';
import fs from 'fs';

const prisma = new PrismaClient();

async function addKnowledgeBase() {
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

    // Read the content file
    const filePath = '/home/adminanmkavps/web/workflow.anmka.com/public_html/ss.txt';
    const content = fs.readFileSync(filePath, 'utf8');

    if (!content || content.trim().length === 0) {
      console.error('❌ File is empty or could not be read');
      process.exit(1);
    }

    console.log('📄 File read successfully, content length:', content.length, 'characters');

    // Delete existing entry with same title if exists
    const existingEntry = await prisma.knowledgeBase.findFirst({
      where: {
        companyId: user.company.id,
        title: 'قاعدة المعرفة - ANMKA - برومبت للبوت الذكي'
      }
    });

    if (existingEntry) {
      console.log('🗑️  Deleting existing entry...');
      await prisma.knowledgeBase.delete({
        where: { id: existingEntry.id }
      });
    }

    // Create knowledge base entry
    const entry = await prisma.knowledgeBase.create({
      data: {
        companyId: user.company.id,
        title: 'قاعدة المعرفة - ANMKA - برومبت للبوت الذكي',
        content: content,
        category: 'إعدادات',
        priority: 100,
        isActive: true
      }
    });

    console.log('✅ Knowledge base entry created successfully!');
    console.log('📝 Entry ID:', entry.id);
    console.log('📌 Title:', entry.title);
    console.log('📊 Content length:', entry.content.length, 'characters');

    // Log activity
    await prisma.activityLog.create({
      data: {
        userId: user.id,
        companyId: user.company.id,
        action: 'KB_CREATED',
        entity: 'knowledge_base',
        entityId: entry.id,
        details: JSON.stringify({ title: entry.title, source: 'script' }),
      },
    });

    console.log('✅ Activity logged');
    console.log('🎉 Done!');
  } catch (error) {
    console.error('❌ Error:', error.message);
    console.error(error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

addKnowledgeBase();

