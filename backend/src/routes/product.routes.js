/**
 * ===========================================
 * Product Routes
 * ===========================================
 */

import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import fs from 'fs';
import xlsx from 'xlsx';
import { productService } from '../services/product.service.js';
import { authenticate } from '../middleware/auth.js';
import { validate, productValidation, idParam, paginationQuery, body } from '../middleware/validate.js';
import { prisma } from '../config/database.js';
import { logger } from '../config/logger.js';

const router = Router();

// Ensure uploads/products directory exists
const uploadsDir = './uploads/products';
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

// Configure multer for product image uploads
const storage = multer.diskStorage({
  destination: uploadsDir,
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `${uuidv4()}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
  fileFilter: (req, file, cb) => {
    const allowed = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
    if (allowed.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Invalid file type. Only images are allowed.'), false);
    }
  },
});

/**
 * GET /api/v1/products
 * List products
 */
router.get('/', authenticate, paginationQuery, validate, async (req, res, next) => {
  try {
    const result = await productService.list(req.user.companyId, req.query);

    res.json({
      success: true,
      ...result,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/products/categories
 * Get product categories
 */
router.get('/categories', authenticate, async (req, res, next) => {
  try {
    const categories = await productService.getCategories(req.user.companyId);

    res.json({
      success: true,
      data: categories,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/products/upload-image
 * Upload product image
 */
router.post('/upload-image', authenticate, upload.single('image'), async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        error: { message: 'No image file provided' },
      });
    }

    const imageUrl = `/uploads/products/${req.file.filename}`;

    res.json({
      success: true,
      data: { imageUrl },
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/products
 * Create product
 */
router.post('/', authenticate, productValidation, validate, async (req, res, next) => {
  try {
    const product = await productService.create(req.body, req.user.companyId);

    res.status(201).json({
      success: true,
      message: 'Product created',
      data: product,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/products/bulk
 * Bulk import products
 */
router.post('/bulk', authenticate, [
  body('products').isArray().withMessage('Products must be an array'),
], validate, async (req, res, next) => {
  try {
    const result = await productService.bulkImport(
      req.user.companyId,
      req.body.products
    );

    res.status(201).json({
      success: true,
      message: `${result.created} products imported`,
      data: result,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/products/sync
 * Sync products from external API
 */
router.post('/sync', authenticate, [
  body('apiUrl').isURL().withMessage('Valid API URL is required'),
], validate, async (req, res, next) => {
  try {
    const result = await productService.syncFromAPI(
      req.user.companyId,
      req.body.apiUrl,
      req.body.apiKey
    );

    res.json({
      success: true,
      message: `Synced ${result.total} products`,
      data: result,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/products/:id
 * Get product by ID
 */
router.get('/:id', authenticate, idParam, validate, async (req, res, next) => {
  try {
    const product = await productService.getById(req.params.id, req.user.companyId);

    res.json({
      success: true,
      data: product,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * PUT /api/v1/products/:id
 * Update product
 */
router.put('/:id', authenticate, idParam, validate, async (req, res, next) => {
  try {
    const product = await productService.update(
      req.params.id,
      req.user.companyId,
      req.body
    );

    res.json({
      success: true,
      message: 'Product updated',
      data: product,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * DELETE /api/v1/products/:id
 * Delete product
 */
router.delete('/:id', authenticate, idParam, validate, async (req, res, next) => {
  try {
    await productService.delete(req.params.id, req.user.companyId);

    res.json({
      success: true,
      message: 'Product deleted',
    });
  } catch (error) {
    next(error);
  }
});

// Configure multer for Excel uploads
const excelStorage = multer.diskStorage({
  destination: './uploads/temp',
  filename: (req, file, cb) => {
    cb(null, `${uuidv4()}-${file.originalname}`);
  },
});

const excelUpload = multer({
  storage: excelStorage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
  fileFilter: (req, file, cb) => {
    const allowed = [
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.ms-excel',
      'text/csv'
    ];
    if (allowed.includes(file.mimetype) || file.originalname.endsWith('.xlsx') || file.originalname.endsWith('.xls') || file.originalname.endsWith('.csv')) {
      cb(null, true);
    } else {
      cb(new Error('Invalid file type. Only Excel files are allowed.'), false);
    }
  },
});

// Ensure uploads/temp directory exists
const tempDir = './uploads/temp';
if (!fs.existsSync(tempDir)) {
  fs.mkdirSync(tempDir, { recursive: true });
}

/**
 * POST /api/v1/products/import-excel
 * Import products from Excel file
 */
router.post('/import-excel', authenticate, excelUpload.single('file'), async (req, res, next) => {
  let filePath = null;
  
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        error: { message: 'No Excel file provided' }
      });
    }
    
    filePath = req.file.path;
    const companyId = req.user.companyId;
    
    // Read Excel file
    const workbook = xlsx.readFile(filePath);
    const sheetName = workbook.SheetNames[0];
    const sheet = workbook.Sheets[sheetName];
    const data = xlsx.utils.sheet_to_json(sheet);
    
    if (!data || data.length === 0) {
      return res.status(400).json({
        success: false,
        error: { message: 'Excel file is empty' }
      });
    }
    
    const results = {
      total: data.length,
      imported: 0,
      skipped: 0,
      errors: [],
      categoriesCreated: 0
    };
    
    // Process each row
    for (let i = 0; i < data.length; i++) {
      const row = data[i];
      
      try {
        // Map Excel columns to product fields
        // Support both Arabic and English column names
        const name = row['name'] || row['اسم'] || row['الاسم'] || row['title'] || row['العنوان'];
        const price = parseFloat(row['price'] || row['السعر'] || row['سعر'] || 0);
        const category = row['category'] || row['التصنيف'] || row['تصنيف'];
        const description = row['description'] || row['الوصف'] || row['وصف'];
        const sizes = row['sizes'] || row['المقاسات'] || row['مقاسات'];
        const imageUrl = row['image_url'] || row['image'] || row['الصورة'] || row['رابط_الصورة'];
        
        if (!name) {
          results.errors.push({ row: i + 2, error: 'Missing product name' });
          results.skipped++;
          continue;
        }
        
        // Check/Create category
        if (category) {
          const existingCategory = await prisma.productCategory.findFirst({
            where: {
              companyId,
              name: category
            }
          });
          
          if (!existingCategory) {
            await prisma.productCategory.create({
              data: {
                companyId,
                name: category,
                slug: category.toLowerCase().replace(/\s+/g, '-').replace(/[^\w\-أ-ي]/g, '')
              }
            });
            results.categoriesCreated++;
          }
        }
        
        // Parse sizes (can be comma-separated or JSON)
        let sizesArray = [];
        if (sizes) {
          if (typeof sizes === 'string') {
            try {
              sizesArray = JSON.parse(sizes);
            } catch {
              sizesArray = sizes.split(',').map(s => s.trim());
            }
          } else if (Array.isArray(sizes)) {
            sizesArray = sizes;
          }
        }
        
        // Create product
        const externalId = `excel-${Date.now()}-${i}`;
        
        await prisma.product.create({
          data: {
            companyId,
            externalId,
            title: name,
            description: description || null,
            price: price || 0,
            currency: 'EGP',
            category: category || null,
            sizes: sizesArray.length > 0 ? JSON.stringify(sizesArray) : null,
            image: imageUrl || null,
            inStock: true,
            metadata: JSON.stringify({ importedFrom: 'excel', importedAt: new Date() })
          }
        });
        
        results.imported++;
      } catch (error) {
        results.errors.push({ row: i + 2, error: error.message });
        results.skipped++;
        logger.error(`Excel import error at row ${i + 2}:`, error.message);
      }
    }
    
    // Clean up temp file
    if (filePath && fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
    
    res.json({
      success: true,
      message: `تم استيراد ${results.imported} منتج من ${results.total}`,
      data: results
    });
  } catch (error) {
    // Clean up temp file on error
    if (filePath && fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
    next(error);
  }
});

/**
 * POST /api/v1/products/categories
 * Create a new category
 */
router.post('/categories', authenticate, [
  body('name').notEmpty().withMessage('Category name is required'),
], validate, async (req, res, next) => {
  try {
    const { name, nameAr } = req.body;
    const companyId = req.user.companyId;
    
    const slug = name.toLowerCase().replace(/\s+/g, '-').replace(/[^\w\-أ-ي]/g, '');
    
    // Check if category exists
    const existing = await prisma.productCategory.findFirst({
      where: { companyId, slug }
    });
    
    if (existing) {
      return res.status(400).json({
        success: false,
        error: { message: 'Category already exists' }
      });
    }
    
    const category = await prisma.productCategory.create({
      data: {
        companyId,
        name,
        nameAr,
        slug
      }
    });
    
    res.status(201).json({
      success: true,
      message: 'Category created',
      data: category
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/products/public/:slug
 * Get public products for a client store
 */
router.get('/public/:slug', async (req, res, next) => {
  try {
    const { slug } = req.params;
    
    // Find company by slug
    const company = await prisma.company.findUnique({
      where: { slug },
      select: { id: true, name: true, logo: true, phone: true, address: true, email: true, website: true }
    });
    
    if (!company) {
      return res.status(404).json({
        success: false,
        error: { message: 'Store not found' }
      });
    }
    
    // Get WhatsApp channel for chat link
    const whatsappChannel = await prisma.channel.findFirst({
      where: { 
        companyId: company.id,
        type: 'WHATSAPP',
        status: 'CONNECTED'
      },
      select: { phoneNumber: true }
    });
    
    // Get all products; sort so 116 is first, then 115, 114, ... 1
    const productsRaw = await prisma.product.findMany({
      where: {
        companyId: company.id,
        inStock: true
      }
    });

    // دعم الصيغتين: "منتج 1 Knots" و "منتج Knots 116"
    const getKnotsNum = (title) => {
      const s = title || '';
      const m1 = s.match(/منتج\s*(\d+)\s*Knots/i);
      if (m1) return parseInt(m1[1], 10);
      const m2 = s.match(/منتج\s*Knots\s*(\d+)/i);
      return m2 ? parseInt(m2[1], 10) : null;
    };
    const products = [...productsRaw].sort((a, b) => {
      const numA = getKnotsNum(a.title);
      const numB = getKnotsNum(b.title);
      if (numA != null && numB != null) return numB - numA;
      if (numA != null) return -1;
      if (numB != null) return 1;
      return (a.updatedAt > b.updatedAt ? -1 : 1);
    });
    
    // Get categories
    const categories = await prisma.product.findMany({
      where: { 
        companyId: company.id,
        inStock: true,
        category: { not: null }
      },
      select: { category: true },
      distinct: ['category']
    });

    // Store-level: hide COD when any add-ons (company email or user email)
    // karim.samir.m.h.m@gmail.com: Allow COD even with add-ons (set to false)
    let hideCodWhenAddOns = false;
    // For other companies, check if they should hide COD when add-ons are selected
    // Currently no companies need this feature, but keeping the structure for future use

    // Product-level: hideCodWhenAddOns from each product's metadata (hide COD when this product has add-ons selected)
    const productsWithFlags = products.map(p => {
      let productHideCodWhenAddOns = false;
      if (p.metadata) {
        try {
          const meta = typeof p.metadata === 'string' ? JSON.parse(p.metadata) : p.metadata;
          productHideCodWhenAddOns = !!meta.hideCodWhenAddOns;
        } catch (e) {}
      }
      return { ...p, hideCodWhenAddOns: productHideCodWhenAddOns };
    });

    res.json({
      success: true,
      data: {
        store: {
          name: company.name,
          logo: company.logo,
          phone: company.phone,
          address: company.address,
          email: company.email,
          website: company.website,
          whatsappNumber: whatsappChannel?.phoneNumber || company.phone,
          slug: slug,
          hideCodWhenAddOns
        },
        products: productsWithFlags,
        categories: categories.map(c => c.category).filter(Boolean)
      }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/products/public/:slug/shipping
 * Get shipping settings for a store (public)
 */
router.get('/public/:slug/shipping', async (req, res, next) => {
  try {
    const { slug } = req.params;
    
    // Find company by slug
    const company = await prisma.company.findUnique({
      where: { slug },
      select: { id: true, shippingSettings: true }
    });
    
    if (!company) {
      return res.status(404).json({
        success: false,
        error: { message: 'Store not found' }
      });
    }
    
    // Parse shipping settings
    let shippingSettings = {
      type: 'fixed',
      fixedPrice: 0,
      defaultPrice: 0,
      governorates: []
    };
    
    if (company.shippingSettings) {
      try {
        shippingSettings = typeof company.shippingSettings === 'string' 
          ? JSON.parse(company.shippingSettings) 
          : company.shippingSettings;
      } catch (e) {
        // Use defaults
      }
    }
    
    res.json({
      success: true,
      data: shippingSettings
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/products/public/:slug/payment-status
 * Get payment gateway status for a store (public)
 */
router.get('/public/:slug/payment-status', async (req, res, next) => {
  try {
    const { slug } = req.params;
    
    // Find company by slug
    const company = await prisma.company.findUnique({
      where: { slug },
      select: { id: true }
    });
    
    if (!company) {
      return res.status(404).json({
        success: false,
        error: { message: 'Store not found' }
      });
    }
    
    // Get Paymob configuration
    const paymobConfig = await prisma.paymobPaymentConfig.findUnique({
      where: { companyId: company.id },
      select: { isActive: true }
    });
    
    res.json({
      success: true,
      data: {
        paymobEnabled: paymobConfig?.isActive || false
      }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/products/public/:slug/payment-gateway
 * Get active payment gateway for a store (public - no authentication required)
 * NOTE: This route must come before /public/:slug/:productId to avoid route conflicts
 */
router.get('/public/:slug/payment-gateway', async (req, res, next) => {
  try {
    const { slug } = req.params;
    
    // Find company by slug
    const company = await prisma.company.findUnique({
      where: { slug },
      select: { id: true }
    });
    
    if (!company) {
      return res.status(404).json({
        success: false,
        error: { message: 'Store not found' }
      });
    }

    // Get payment gateway configuration
    const paymobConfig = await prisma.paymobPaymentConfig.findUnique({
      where: { companyId: company.id },
    });

    const fawaterakConfig = await prisma.fawaterakPaymentConfig.findUnique({
      where: { companyId: company.id },
    });

    // Determine active gateway (first active one, or null if none)
    let activeGateway = null;
    if (paymobConfig?.isActive) {
      activeGateway = 'paymob';
    } else if (fawaterakConfig?.isActive) {
      activeGateway = 'fawaterak';
    }

    res.json({
      success: true,
      data: {
        activeGateway,
        paymob: {
          isConfigured: !!paymobConfig,
          isActive: paymobConfig?.isActive || false,
        },
        fawaterak: {
          isConfigured: !!fawaterakConfig,
          isActive: fawaterakConfig?.isActive || false,
        },
      },
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/products/public/:slug/:productId
 * Get single product details for public view
 */
router.get('/public/:slug/:productId', async (req, res, next) => {
  try {
    const { slug, productId } = req.params;
    
    // Find company by slug
    const company = await prisma.company.findUnique({
      where: { slug },
      select: { id: true, name: true, logo: true, phone: true, address: true, email: true, website: true }
    });
    
    if (!company) {
      return res.status(404).json({
        success: false,
        error: { message: 'Store not found' }
      });
    }
    
    // Get WhatsApp channel for chat link
    const whatsappChannel = await prisma.channel.findFirst({
      where: { 
        companyId: company.id,
        type: 'WHATSAPP',
        status: 'CONNECTED'
      },
      select: { phoneNumber: true }
    });
    
    // Get product
    const product = await prisma.product.findFirst({
      where: { 
        id: productId,
        companyId: company.id
      }
    });
    
    if (!product) {
      return res.status(404).json({
        success: false,
        error: { message: 'Product not found' }
      });
    }

    // Store-level: hide COD when any add-ons
    let hideCodWhenAddOns = company.email === 'karim.samir.m.h.m@gmail.com';
    if (!hideCodWhenAddOns) {
      const karimUser = await prisma.user.findFirst({ where: { companyId: company.id, email: 'karim.samir.m.h.m@gmail.com' } });
      hideCodWhenAddOns = !!karimUser;
    }

    // Product-level: hideCodWhenAddOns from product metadata (hide COD when this product has add-ons selected)
    let productHideCodWhenAddOns = false;
    if (product.metadata) {
      try {
        const meta = typeof product.metadata === 'string' ? JSON.parse(product.metadata) : product.metadata;
        productHideCodWhenAddOns = !!meta.hideCodWhenAddOns;
      } catch (e) {}
    }
    const productWithFlag = { ...product, hideCodWhenAddOns: productHideCodWhenAddOns };

    res.json({
      success: true,
      data: {
        store: {
          name: company.name,
          logo: company.logo,
          phone: company.phone,
          address: company.address,
          email: company.email,
          website: company.website,
          whatsappNumber: whatsappChannel?.phoneNumber || company.phone,
          slug: slug,
          hideCodWhenAddOns
        },
        product: productWithFlag
      }
    });
  } catch (error) {
    next(error);
  }
});

export default router;







