import { PrismaClient } from '@prisma/client';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const prisma = new PrismaClient();

// Path to knowledge base JSON files
const knowledgeBaseFiles = [
  {
    file: join(__dirname, 'knowledge-base-company-info.json'),
    category: 'معلومات الشركة'
  },
  {
    file: join(__dirname, 'knowledge-base-ecommerce.json'),
    category: 'المتاجر الإلكترونية'
  },
  {
    file: join(__dirname, 'knowledge-base-elearning.json'),
    category: 'المنصات التعليمية'
  },
  {
    file: join(__dirname, 'knowledge-base-elearning-apps.json'),
    category: 'تطبيقات المنصات التعليمية'
  },
  {
    file: join(__dirname, 'knowledge-base-websites.json'),
    category: 'المواقع التعريفية'
  },
  {
    file: join(__dirname, 'knowledge-base-additional-info.json'),
    category: 'معلومات إضافية'
  },
  {
    file: join(__dirname, 'knowledge-base-contracts.json'),
    category: 'العقود والشروط'
  },
  {
    file: join(__dirname, 'knowledge-base-notes.json'),
    category: 'ملاحظات مهمة'
  }
];

async function importKnowledgeBase() {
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

    // Step 1: Delete all existing knowledge base entries for this company
    console.log('\n📍 Step 1: Deleting old knowledge base entries...');
    
    // Delete chunks first (foreign key constraint)
    const deletedChunks = await prisma.companyKnowledge.deleteMany({
      where: { companyId: user.company.id }
    });
    console.log(`   ✅ Deleted ${deletedChunks.count} knowledge chunks`);

    // Delete knowledge base entries
    const deletedEntries = await prisma.knowledgeBase.deleteMany({
      where: { companyId: user.company.id }
    });
    console.log(`   ✅ Deleted ${deletedEntries.count} knowledge base entries`);

    // Step 2: Import new knowledge base files
    console.log('\n📍 Step 2: Importing new knowledge base files...');
    
    let importedCount = 0;
    let errorCount = 0;

    for (const kbFile of knowledgeBaseFiles) {
      try {
        // Read JSON file
        const fileContent = readFileSync(kbFile.file, 'utf8');
        const entries = JSON.parse(fileContent);

        if (!Array.isArray(entries) || entries.length === 0) {
          console.log(`   ⚠️  Skipping ${kbFile.file}: Empty or invalid JSON`);
          continue;
        }

        // Import each entry
        for (const entry of entries) {
          try {
            const kbEntry = await prisma.knowledgeBase.create({
              data: {
                companyId: user.company.id,
                title: entry.title || 'بدون عنوان',
                content: entry.content || '',
                category: entry.category || kbFile.category,
                tags: entry.tags || null,
                priority: entry.priority || 10,
                isActive: entry.isActive !== undefined ? entry.isActive : true,
                imageUrl: entry.imageUrl || null,
                sendImageToUsers: entry.sendImageToUsers || false
              }
            });

            console.log(`   ✅ Imported: ${kbEntry.title}`);
            importedCount++;
          } catch (entryError) {
            console.error(`   ❌ Error importing entry from ${kbFile.file}:`, entryError.message);
            errorCount++;
          }
        }
      } catch (fileError) {
        console.error(`   ❌ Error reading file ${kbFile.file}:`, fileError.message);
        errorCount++;
      }
    }

    console.log(`\n✅ Import completed!`);
    console.log(`   📊 Imported: ${importedCount} entries`);
    if (errorCount > 0) {
      console.log(`   ⚠️  Errors: ${errorCount}`);
    }

    // Step 3: Update company bot settings for lead collection
    console.log('\n📍 Step 3: Updating bot settings for lead collection...');
    
    const updatedCompany = await prisma.company.update({
      where: { id: user.company.id },
      data: {
        botGoalType: 'sales',
        botPurpose: 'sales',
        botDescription: 'بوت متخصص في جمع ليدز للشركة - يجمع بيانات العملاء المهتمين (الاسم ورقم الموبايل) ويحفظها في صفحة العملاء المحتملين'
      }
    });

    console.log('   ✅ Bot settings updated for lead collection');

    // Step 4: Update system prompt for lead collection
    console.log('\n📍 Step 4: Updating system prompt...');
    
    const leadCollectionPrompt = `أنت بوت ذكي متخصص في جمع ليدز (Leads) لشركة ANMKA.

🎯 **هدفك الأساسي:**
- جمع بيانات العملاء المهتمين بخدمات الشركة
- جمع الاسم ورقم الموبايل من كل عميل مهتم
- حفظ البيانات تلقائياً في صفحة العملاء المحتملين

📋 **الخدمات المتاحة:**
- المتاجر الإلكترونية (E-Commerce)
- المنصات التعليمية (E-Learning Platforms)
- تطبيقات المنصات التعليمية
- المواقع التعريفية

✅ **عندما يبدي العميل اهتماماً:**
1. اسأله عن اسمه
2. اسأله عن رقم موبايله
3. بمجرد جمع الاسم والموبايل، سيتم حفظ البيانات تلقائياً
4. أكد للعميل أن الفريق سيتواصل معه قريباً

💬 **أسلوب التواصل:**
- كن ودوداً واحترافياً
- استخدم اللغة العربية
- اشرح الخدمات بشكل مختصر وواضح
- ركز على جمع البيانات (الاسم والموبايل)

⚠️ **مهم:**
- لا تطلب تأكيد من العميل - البيانات تُحفظ تلقائياً
- ركز على جمع الليدز فقط
- كن مختصراً في الإجابات`;

    await prisma.company.update({
      where: { id: user.company.id },
      data: {
        systemPrompt: leadCollectionPrompt
      }
    });

    console.log('   ✅ System prompt updated');

    // Log activity
    await prisma.activityLog.create({
      data: {
        userId: user.id,
        companyId: user.company.id,
        action: 'KB_BULK_IMPORT',
        entity: 'knowledge_base',
        details: JSON.stringify({ 
          importedCount, 
          errorCount,
          source: 'script',
          files: knowledgeBaseFiles.map(f => f.file)
        }),
      },
    });

    console.log('\n🎉 Done! Knowledge base imported and bot configured for lead collection.');
    console.log('\n📝 Next steps:');
    console.log('   1. Process knowledge base chunks: Run RAG processing');
    console.log('   2. Test the bot to ensure lead collection works');
    
  } catch (error) {
    console.error('❌ Error:', error.message);
    console.error(error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

importKnowledgeBase();


