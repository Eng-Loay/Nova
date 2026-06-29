/**
 * ===========================================
 * Website Settings Service
 * ===========================================
 * 
 * Handles all website-related operations for company websites
 */

import { prisma } from '../config/database.js';

class WebsiteService {
  /**
   * Get website settings for a company
   * Returns null if no website exists (user must create one first)
   */
  async getSettings(companyId) {
    const settings = await prisma.websiteSettings.findUnique({
      where: { companyId },
      include: {
        company: {
          select: {
            id: true,
            name: true,
            slug: true,
            logo: true,
            industry: true,
            phone: true,
            email: true,
            address: true,
          }
        }
      }
    });

    // Return null if no website exists - user must create one
    if (!settings) {
      return null;
    }

    return this.parseJsonFields(settings);
  }

  /**
   * Check if company has a website
   */
  async hasWebsite(companyId) {
    const settings = await prisma.websiteSettings.findUnique({
      where: { companyId },
      select: { id: true }
    });
    return !!settings;
  }

  /**
   * Create website settings for a company
   */
  async createWebsite(companyId, data = {}) {
    // Check if website already exists
    const existing = await prisma.websiteSettings.findUnique({
      where: { companyId },
      select: { id: true }
    });

    if (existing) {
      throw new Error('Website already exists for this company');
    }

    const company = await prisma.company.findUnique({
      where: { id: companyId },
      select: { name: true, phone: true, email: true, address: true }
    });

    const settings = await prisma.websiteSettings.create({
      data: {
        companyId,
        heroTitleAr: data.heroTitleAr || (company?.name ? `مرحباً بكم في ${company.name}` : 'مرحباً بكم'),
        heroTitleEn: data.heroTitleEn || (company?.name ? `Welcome to ${company.name}` : 'Welcome'),
        heroSubtitleAr: data.heroSubtitleAr || 'نقدم لكم أفضل المنتجات والخدمات',
        heroSubtitleEn: data.heroSubtitleEn || 'We offer the best products and services',
        heroButtonTextAr: data.heroButtonTextAr || 'تصفح المنتجات',
        heroButtonTextEn: data.heroButtonTextEn || 'Browse Products',
        contactPhone: data.contactPhone || company?.phone,
        contactEmail: data.contactEmail || company?.email,
        contactAddress: data.contactAddress || company?.address,
        primaryColor: data.primaryColor || '#3B82F6',
        secondaryColor: data.secondaryColor || '#10B981',
        accentColor: data.accentColor || '#F59E0B',
        template: data.template || 'modern',
        isEnabled: data.isEnabled !== undefined ? data.isEnabled : false,
        isPublished: data.isPublished !== undefined ? data.isPublished : false,
      },
      include: {
        company: {
          select: {
            id: true,
            name: true,
            slug: true,
            logo: true,
            industry: true,
            phone: true,
            email: true,
            address: true,
          }
        }
      }
    });

    return this.parseJsonFields(settings);
  }

  /**
   * Get public website settings by company slug
   */
  async getPublicSettings(slug) {
    const company = await prisma.company.findUnique({
      where: { slug },
      select: { 
        id: true, 
        isActive: true,
        plan: true,
        subscriptionEndDate: true,
        trialEndDate: true,
        name: true,
        logo: true,
      }
    });

    if (!company || !company.isActive) {
      return null;
    }

    const settings = await prisma.websiteSettings.findUnique({
      where: { companyId: company.id },
      include: {
        company: {
          select: {
            id: true,
            name: true,
            slug: true,
            logo: true,
            industry: true,
            phone: true,
            email: true,
            address: true,
          }
        }
      }
    });

    if (!settings || !settings.isEnabled) {
      return null;
    }

    return this.parseJsonFields(settings);
  }

  /**
   * Check if company subscription is active for website
   * Returns subscription status and company info
   */
  async checkSubscriptionStatus(slug) {
    const company = await prisma.company.findUnique({
      where: { slug },
      select: { 
        id: true, 
        isActive: true,
        plan: true,
        subscriptionEndDate: true,
        trialEndDate: true,
        name: true,
        logo: true,
        slug: true,
      }
    });

    if (!company) {
      return { status: 'not_found', company: null };
    }

    if (!company.isActive) {
      return { status: 'inactive', company };
    }

    const now = new Date();

    // Check if trial expired
    if (company.plan === 'TRIAL' && company.trialEndDate) {
      if (new Date(company.trialEndDate) < now) {
        return { status: 'trial_expired', company };
      }
    }

    // Check if subscription expired (for non-trial plans)
    if (company.plan !== 'TRIAL' && company.subscriptionEndDate) {
      if (new Date(company.subscriptionEndDate) < now) {
        return { status: 'subscription_expired', company };
      }
    }

    // Check for active subscription
    const activeSubscription = await prisma.subscription.findFirst({
      where: {
        companyId: company.id,
        status: 'ACTIVE',
        endDate: { gt: now }
      }
    });

    // If no active subscription and not on trial
    if (!activeSubscription && company.plan !== 'TRIAL') {
      // Check if they ever had a subscription
      if (company.subscriptionEndDate && new Date(company.subscriptionEndDate) < now) {
        return { status: 'subscription_expired', company };
      }
    }

    return { status: 'active', company };
  }

  /**
   * Create or update website settings
   */
  async updateSettings(companyId, data) {
    // Remove fields that shouldn't be in update/create
    const { id, companyId: _, createdAt, updatedAt, company, ...cleanData } = data;
    
    // Stringify JSON fields
    const preparedData = this.stringifyJsonFields(cleanData);

    const settings = await prisma.websiteSettings.upsert({
      where: { companyId },
      update: preparedData,
      create: {
        companyId,
        ...preparedData,
      },
      include: {
        company: {
          select: {
            id: true,
            name: true,
            slug: true,
            logo: true,
            industry: true,
          }
        }
      }
    });

    return this.parseJsonFields(settings);
  }

  /**
   * Update company slug (subdomain)
   */
  async updateSlug(companyId, newSlug) {
    // Validate slug format
    const slugRegex = /^[a-z0-9-]+$/;
    if (!slugRegex.test(newSlug)) {
      throw new Error('Slug must be lowercase alphanumeric with hyphens only');
    }

    // Check if slug is already taken
    const existing = await prisma.company.findUnique({
      where: { slug: newSlug }
    });

    if (existing && existing.id !== companyId) {
      throw new Error('This subdomain is already taken');
    }

    const company = await prisma.company.update({
      where: { id: companyId },
      data: { slug: newSlug }
    });

    return company;
  }

  /**
   * Check if slug is available
   */
  async checkSlugAvailability(slug, currentCompanyId = null) {
    const slugRegex = /^[a-z0-9-]+$/;
    if (!slugRegex.test(slug)) {
      return { available: false, reason: 'invalid_format' };
    }

    // Reserved slugs
    const reservedSlugs = [
      'admin', 'api', 'www', 'mail', 'ftp', 'dashboard', 
      'login', 'signup', 'register', 'auth', 'app', 'blog',
      'store', 'shop', 'catalog', 'help', 'support', 'docs'
    ];

    if (reservedSlugs.includes(slug.toLowerCase())) {
      return { available: false, reason: 'reserved' };
    }

    const existing = await prisma.company.findUnique({
      where: { slug }
    });

    if (existing && existing.id !== currentCompanyId) {
      return { available: false, reason: 'taken' };
    }

    return { available: true };
  }

  /**
   * Upload hero image
   */
  async uploadHeroImage(companyId, filename) {
    const settings = await prisma.websiteSettings.upsert({
      where: { companyId },
      update: { heroImage: `/uploads/website/${filename}` },
      create: {
        companyId,
        heroImage: `/uploads/website/${filename}`,
      }
    });

    return settings;
  }

  /**
   * Get categories for a company website
   */
  async getCategories(companyId) {
    return prisma.productCategory.findMany({
      where: { companyId, isActive: true },
      orderBy: { sortOrder: 'asc' },
    });
  }

  /**
   * Create a category
   */
  async createCategory(companyId, data) {
    // Generate slug from name if not provided
    let slug = data.slug || this.generateSlug(data.name || data.nameEn || data.nameAr);

    // Ensure unique slug for this company
    const existingSlug = await prisma.productCategory.findFirst({
      where: { companyId, slug }
    });

    if (existingSlug) {
      slug = `${slug}-${Date.now()}`;
    }

    // Get max sort order
    const maxOrder = await prisma.productCategory.findFirst({
      where: { companyId },
      orderBy: { sortOrder: 'desc' },
      select: { sortOrder: true }
    });

    return prisma.productCategory.create({
      data: {
        companyId,
        name: data.name || data.nameEn || data.nameAr || 'Category',
        nameAr: data.nameAr,
        nameEn: data.nameEn,
        slug,
        description: data.description,
        descriptionAr: data.descriptionAr,
        descriptionEn: data.descriptionEn,
        icon: data.icon,
        sortOrder: data.sortOrder ?? (maxOrder?.sortOrder ?? 0) + 1,
        isActive: data.isActive ?? true,
      }
    });
  }

  /**
   * Update a category
   */
  async updateCategory(categoryId, companyId, data) {
    // Verify ownership
    const category = await prisma.productCategory.findFirst({
      where: { id: categoryId, companyId }
    });

    if (!category) {
      throw new Error('Category not found');
    }

    // Check slug uniqueness if being updated
    if (data.slug && data.slug !== category.slug) {
      const existing = await prisma.productCategory.findFirst({
        where: { companyId, slug: data.slug, id: { not: categoryId } }
      });
      if (existing) {
        throw new Error('Category slug already exists');
      }
    }

    return prisma.productCategory.update({
      where: { id: categoryId },
      data: {
        name: data.name,
        nameAr: data.nameAr,
        nameEn: data.nameEn,
        slug: data.slug,
        description: data.description,
        descriptionAr: data.descriptionAr,
        descriptionEn: data.descriptionEn,
        icon: data.icon,
        sortOrder: data.sortOrder,
        isActive: data.isActive,
      }
    });
  }

  /**
   * Delete a category
   */
  async deleteCategory(categoryId, companyId) {
    // Verify ownership
    const category = await prisma.productCategory.findFirst({
      where: { id: categoryId, companyId }
    });

    if (!category) {
      throw new Error('Category not found');
    }

    return prisma.productCategory.delete({
      where: { id: categoryId }
    });
  }

  /**
   * Reorder categories
   */
  async reorderCategories(companyId, categoryIds) {
    const updates = categoryIds.map((id, index) =>
      prisma.productCategory.updateMany({
        where: { id, companyId },
        data: { sortOrder: index }
      })
    );

    await prisma.$transaction(updates);

    return this.getCategories(companyId);
  }

  /**
   * Publish/unpublish website
   */
  async togglePublish(companyId, published) {
    return prisma.websiteSettings.update({
      where: { companyId },
      data: { isPublished: published }
    });
  }

  /**
   * Helper: Parse JSON fields from database
   */
  parseJsonFields(settings) {
    if (!settings) return null;

    const jsonFields = ['features', 'aboutPageImages', 'businessHours', 'socialLinks'];
    const result = { ...settings };

    for (const field of jsonFields) {
      if (result[field]) {
        try {
          result[field] = typeof result[field] === 'string' 
            ? JSON.parse(result[field]) 
            : result[field];
        } catch (e) {
          result[field] = null;
        }
      }
    }

    return result;
  }

  /**
   * Helper: Stringify JSON fields for database
   */
  stringifyJsonFields(data) {
    const jsonFields = ['features', 'aboutPageImages', 'businessHours', 'socialLinks'];
    const result = { ...data };

    for (const field of jsonFields) {
      if (result[field] !== undefined && typeof result[field] === 'object') {
        result[field] = JSON.stringify(result[field]);
      }
    }

    return result;
  }

  /**
   * Helper: Generate slug from text
   */
  generateSlug(text) {
    if (!text) return 'category';
    return text
      .toLowerCase()
      .replace(/[^\w\s-]/g, '')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .trim() || 'category';
  }
}

export const websiteService = new WebsiteService();
export default websiteService;




