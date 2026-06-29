/**
 * ===========================================
 * Product Service
 * ===========================================
 */

import { prisma } from '../config/database.js';
import { AppError } from '../middleware/errorHandler.js';
import { parsePagination, paginatedResponse } from '../utils/helpers.js';

class ProductService {
  /**
   * Create product
   */
  async create(data, companyId) {
    // Auto-generate externalId if not provided
    let externalId = data.externalId;
    if (!externalId) {
      const timestamp = Date.now();
      const random = Math.random().toString(36).substring(2, 8).toUpperCase();
      externalId = `PROD-${timestamp}-${random}`;
    }

    // Prepare metadata with quantity, variations, and hideCodWhenAddOns (product-level: hide COD when add-ons selected)
    const metadata = {
      quantity: data.quantity || 0,
      variations: data.variations || {},
      ...(data.metadata && typeof data.metadata === 'string' ? JSON.parse(data.metadata) : data.metadata || {}),
      ...(data.hideCodWhenAddOns !== undefined && { hideCodWhenAddOns: !!data.hideCodWhenAddOns }),
    };

    // Prepare extra features (extra fees)
    let extraFeatures = null;
    if (data.extraFeatures) {
      extraFeatures = typeof data.extraFeatures === 'string' 
        ? data.extraFeatures 
        : JSON.stringify(data.extraFeatures);
    }

    const product = await prisma.product.create({
      data: {
        companyId,
        externalId,
        title: data.title,
        description: data.description,
        price: data.price,
        currency: data.currency || 'EGP',
        image: data.image,
        category: data.category,
        inStock: data.inStock !== false && (data.quantity === undefined || data.quantity > 0),
        freeShipping: data.freeShipping === true,
        metadata: JSON.stringify(metadata),
        extraFeatures,
      },
    });

    return product;
  }

  /**
   * Get product by ID
   */
  async getById(id, companyId) {
    const product = await prisma.product.findFirst({
      where: { id, companyId },
    });

    if (!product) {
      throw new AppError('Product not found', 404, 'NOT_FOUND');
    }

    return product;
  }

  /**
   * List products
   */
  async list(companyId, query) {
    const { page, limit, skip } = parsePagination(query);
    const { search, category, inStock, minPrice, maxPrice } = query;

    const where = { companyId };

    if (search) {
      where.OR = [
        { title: { contains: search } },
        { description: { contains: search } },
      ];
    }

    if (category) {
      where.category = category;
    }

    if (inStock !== undefined) {
      where.inStock = inStock === 'true';
    }

    if (minPrice || maxPrice) {
      where.price = {};
      if (minPrice) where.price.gte = parseFloat(minPrice);
      if (maxPrice) where.price.lte = parseFloat(maxPrice);
    }

    const [products, total] = await prisma.$transaction([
      prisma.product.findMany({
        where,
        skip,
        take: limit,
        // Order by createdAt desc so newly added products appear first in dashboard
        orderBy: { createdAt: 'desc' },
      }),
      prisma.product.count({ where }),
    ]);

    return paginatedResponse(products, total, { page, limit });
  }

  /**
   * Get categories
   */
  async getCategories(companyId) {
    const categories = await prisma.product.findMany({
      where: { companyId },
      select: { category: true },
      distinct: ['category'],
    });

    return categories.map((c) => c.category).filter(Boolean).sort();
  }

  /**
   * Update product
   */
  async update(id, companyId, data) {
    await this.getById(id, companyId);

    // Handle metadata updates (quantity, variations, hideCodWhenAddOns)
    let metadataUpdate = {};
    if (data.quantity !== undefined || data.variations !== undefined || data.hideCodWhenAddOns !== undefined || data.metadata !== undefined) {
      const existingProduct = await prisma.product.findFirst({
        where: { id, companyId },
      });
      
      let existingMetadata = {};
      if (existingProduct.metadata) {
        try {
          existingMetadata = JSON.parse(existingProduct.metadata);
        } catch (e) {
          existingMetadata = {};
        }
      }

      const updatedMetadata = {
        ...existingMetadata,
        ...(data.quantity !== undefined && { quantity: data.quantity }),
        ...(data.variations !== undefined && { variations: data.variations }),
        ...(data.hideCodWhenAddOns !== undefined && { hideCodWhenAddOns: !!data.hideCodWhenAddOns }),
        ...(data.metadata && typeof data.metadata === 'string' ? JSON.parse(data.metadata) : data.metadata || {}),
      };
      metadataUpdate.metadata = JSON.stringify(updatedMetadata);
    }

    // Handle extra features update
    let extraFeaturesUpdate = {};
    if (data.extraFeatures !== undefined) {
      if (data.extraFeatures === null) {
        extraFeaturesUpdate.extraFeatures = null;
      } else {
        extraFeaturesUpdate.extraFeatures = typeof data.extraFeatures === 'string' 
          ? data.extraFeatures 
          : JSON.stringify(data.extraFeatures);
      }
    }

    // Update inStock based on quantity if provided
    let inStockUpdate = {};
    if (data.quantity !== undefined) {
      inStockUpdate.inStock = data.quantity > 0;
    } else if (data.inStock !== undefined) {
      inStockUpdate.inStock = data.inStock;
    }

    const product = await prisma.product.update({
      where: { id },
      data: {
        ...(data.title !== undefined && { title: data.title }),
        ...(data.description !== undefined && { description: data.description }),
        ...(data.price !== undefined && { price: data.price }),
        ...(data.currency !== undefined && { currency: data.currency }),
        ...(data.image !== undefined && { image: data.image }),
        ...(data.category !== undefined && { category: data.category }),
        ...(data.freeShipping !== undefined && { freeShipping: data.freeShipping === true }),
        ...inStockUpdate,
        ...metadataUpdate,
        ...extraFeaturesUpdate,
      },
    });

    return product;
  }

  /**
   * Delete product
   */
  async delete(id, companyId) {
    await this.getById(id, companyId);

    await prisma.product.delete({
      where: { id },
    });
  }

  /**
   * Sync products from external API
   */
  async syncFromAPI(companyId, apiUrl, apiKey) {
    try {
      const response = await fetch(apiUrl, {
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error('Failed to fetch products from API');
      }

      const products = await response.json();
      let created = 0;
      let updated = 0;

      for (const product of products) {
        const result = await prisma.product.upsert({
          where: {
            companyId_externalId: {
              companyId,
              externalId: product.id?.toString() || product.externalId,
            },
          },
          create: {
            companyId,
            externalId: product.id?.toString() || product.externalId,
            title: product.title || product.name,
            description: product.description,
            price: parseFloat(product.price) || 0,
            currency: product.currency || 'USD',
            image: product.image || product.images?.[0],
            category: product.category,
            inStock: product.inStock !== false && product.stock !== 0,
          },
          update: {
            title: product.title || product.name,
            description: product.description,
            price: parseFloat(product.price) || 0,
            image: product.image || product.images?.[0],
            category: product.category,
            inStock: product.inStock !== false && product.stock !== 0,
          },
        });

        if (result) updated++;
        else created++;
      }

      return { created, updated, total: products.length };
    } catch (error) {
      throw new AppError(`Sync failed: ${error.message}`, 400, 'SYNC_FAILED');
    }
  }

  /**
   * Bulk import products
   */
  async bulkImport(companyId, products) {
    const results = {
      created: 0,
      updated: 0,
      errors: [],
    };

    for (const product of products) {
      try {
        await prisma.product.upsert({
          where: {
            companyId_externalId: {
              companyId,
              externalId: product.externalId || product.id?.toString(),
            },
          },
          create: {
            companyId,
            externalId: product.externalId || product.id?.toString(),
            title: product.title,
            description: product.description,
            price: parseFloat(product.price) || 0,
            currency: product.currency || 'USD',
            image: product.image,
            category: product.category,
            inStock: product.inStock !== false,
          },
          update: {
            title: product.title,
            description: product.description,
            price: parseFloat(product.price) || 0,
            image: product.image,
            category: product.category,
            inStock: product.inStock !== false,
          },
        });
        results.created++;
      } catch (error) {
        results.errors.push({
          externalId: product.externalId,
          error: error.message,
        });
      }
    }

    return results;
  }

  /**
   * Search products (for AI context)
   */
  async search(companyId, query, limit = 10) {
    const products = await prisma.product.findMany({
      where: {
        companyId,
        inStock: true,
        OR: [
          { title: { contains: query } },
          { description: { contains: query } },
          { category: { contains: query } },
        ],
      },
      take: limit,
      orderBy: { updatedAt: 'desc' },
    });

    return products;
  }
}

export const productService = new ProductService();







