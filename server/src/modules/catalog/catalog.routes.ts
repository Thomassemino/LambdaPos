import { Router } from "express";
import { z } from "zod";
import { requireAuth, requirePermission } from "../../middlewares/auth";
import { validate } from "../../middlewares/validate";
import { CategoryModel, ProductModel, SupplierModel } from "../../models";
import { audit } from "../audit/audit.service";
import { buildTenantFilter } from "../tenancy/tenant-scope";
import { asyncHandler } from "../../utils/async-handler";
import { ConflictError, NotFoundError } from "../../utils/errors";
import { created, noContent, ok } from "../../utils/response";

const router = Router();
router.use(requireAuth);

const categoryBody = z.object({
  name: z.string().min(2),
  slug: z.string().min(2).regex(/^[a-z0-9-]+$/),
  color: z.string().optional(),
  icon: z.string().optional(),
  active: z.boolean().default(true),
});

router.get(
  "/categories",
  requirePermission("categories:read"),
  asyncHandler(async (req, res) => {
    const categories = await CategoryModel.find(buildTenantFilter(req.auth!, { deletedAt: { $exists: false } })).sort({ name: 1 });
    return ok(res, categories);
  }),
);

router.post(
  "/categories",
  requirePermission("categories:write"),
  validate(z.object({ body: categoryBody })),
  asyncHandler(async (req, res) => {
    const category = await CategoryModel.create({ ...req.body, tenantId: req.auth!.tenantId, createdBy: req.auth!.userId });
    await audit(req, { action: "category.create", entity: "Category", entityId: category.id, payload: req.body });
    return created(res, category);
  }),
);

router.patch(
  "/categories/:id",
  requirePermission("categories:write"),
  validate(z.object({ body: categoryBody.partial() })),
  asyncHandler(async (req, res) => {
    const category = await CategoryModel.findOneAndUpdate(buildTenantFilter(req.auth!, { _id: req.params.id }), { ...req.body, updatedBy: req.auth!.userId }, { new: true, runValidators: true });
    if (!category) throw new NotFoundError("Categoria no encontrada");
    await audit(req, { action: "category.update", entity: "Category", entityId: category.id, payload: req.body });
    return ok(res, category);
  }),
);

router.delete(
  "/categories/:id",
  requirePermission("categories:write"),
  asyncHandler(async (req, res) => {
    const category = await CategoryModel.findOneAndUpdate(buildTenantFilter(req.auth!, { _id: req.params.id }), { deletedAt: new Date(), updatedBy: req.auth!.userId });
    if (!category) throw new NotFoundError("Categoria no encontrada");
    await audit(req, { action: "category.soft_delete", entity: "Category", entityId: category.id });
    return noContent(res);
  }),
);

const productVariant = z.object({
  name: z.string().min(1),
  sku: z.string().optional(),
  barcode: z.string().optional(),
  price: z.number().nonnegative().optional(),
  cost: z.number().nonnegative().optional(),
  stock: z.number().optional(),
  minStock: z.number().optional(),
  attributes: z.record(z.string()).optional(),
});

const productBody = z.object({
  name: z.string().min(2),
  brand: z.string().default(""),
  barcode: z.string().optional(),
  internalCode: z.string().optional(),
  categoryId: z.string().min(1),
  cost: z.number().nonnegative(),
  price: z.number().nonnegative(),
  stock: z.number().default(0),
  minStock: z.number().default(0),
  allowNegativeStockOverride: z.boolean().optional(),
  variants: z.array(productVariant).default([]),
  favorite: z.boolean().default(false),
  active: z.boolean().default(true),
});

router.get(
  "/products",
  requirePermission("products:read"),
  asyncHandler(async (req, res) => {
    const query = String(req.query.q ?? "").trim();
    const categoryId = String(req.query.categoryId ?? "").trim();
    const filter: Record<string, unknown> = { deletedAt: { $exists: false }, active: true };
    if (categoryId) filter.categoryId = categoryId;
    if (query) {
      filter.$or = [
        { name: new RegExp(query, "i") },
        { brand: new RegExp(query, "i") },
        { barcode: new RegExp(query, "i") },
        { internalCode: new RegExp(query, "i") },
      ];
    }
    const products = await ProductModel.find(buildTenantFilter(req.auth!, filter)).populate("categoryId").sort({ name: 1 });
    return ok(res, products);
  }),
);

router.get(
  "/products/low-stock",
  requirePermission("products:read"),
  asyncHandler(async (req, res) => {
    const products = await ProductModel.find({
      ...buildTenantFilter(req.auth!, { deletedAt: { $exists: false }, active: true }),
      $expr: { $lte: ["$stock", "$minStock"] },
    }).sort({ stock: 1 });
    return ok(res, products);
  }),
);

router.get(
  "/products/import-template",
  requirePermission("products:read"),
  asyncHandler(async (_req, res) => {
    res.setHeader("content-type", "text/csv; charset=utf-8");
    res.setHeader("content-disposition", "attachment; filename=lambdapos-products-template.csv");
    return res.send("name,brand,barcode,categorySlug,cost,price,stock,minStock,favorite\n");
  }),
);

router.get(
  "/products/:id",
  requirePermission("products:read"),
  asyncHandler(async (req, res) => {
    const product = await ProductModel.findOne(buildTenantFilter(req.auth!, { _id: req.params.id, deletedAt: { $exists: false } })).populate("categoryId");
    if (!product) throw new NotFoundError("Producto no encontrado");
    return ok(res, product);
  }),
);

router.post(
  "/products",
  requirePermission("products:write"),
  validate(z.object({ body: productBody })),
  asyncHandler(async (req, res) => {
    if (req.body.barcode) {
      const exists = await ProductModel.findOne(buildTenantFilter(req.auth!, { barcode: req.body.barcode, deletedAt: { $exists: false } }));
      if (exists) throw new ConflictError("El codigo de barras ya existe en este tenant");
    }
    const product = await ProductModel.create({ ...req.body, tenantId: req.auth!.tenantId, createdBy: req.auth!.userId });
    await audit(req, { action: "product.create", entity: "Product", entityId: product.id, payload: req.body });
    return created(res, product);
  }),
);

router.patch(
  "/products/:id",
  requirePermission("products:write"),
  validate(z.object({ body: productBody.partial() })),
  asyncHandler(async (req, res) => {
    if (req.body.barcode) {
      const exists = await ProductModel.findOne(buildTenantFilter(req.auth!, { barcode: req.body.barcode, _id: { $ne: req.params.id }, deletedAt: { $exists: false } }));
      if (exists) throw new ConflictError("El codigo de barras ya existe en este tenant");
    }
    const product = await ProductModel.findOneAndUpdate(buildTenantFilter(req.auth!, { _id: req.params.id }), { ...req.body, updatedBy: req.auth!.userId }, { new: true, runValidators: true });
    if (!product) throw new NotFoundError("Producto no encontrado");
    await audit(req, { action: "product.update", entity: "Product", entityId: product.id, payload: req.body });
    return ok(res, product);
  }),
);

router.delete(
  "/products/:id",
  requirePermission("products:write"),
  asyncHandler(async (req, res) => {
    const product = await ProductModel.findOneAndUpdate(buildTenantFilter(req.auth!, { _id: req.params.id }), { deletedAt: new Date(), updatedBy: req.auth!.userId });
    if (!product) throw new NotFoundError("Producto no encontrado");
    await audit(req, { action: "product.soft_delete", entity: "Product", entityId: product.id });
    return noContent(res);
  }),
);

router.post(
  "/products/import",
  requirePermission("products:write"),
  asyncHandler(async (_req, res) => ok(res, { accepted: true, todo: "Import CSV/XLSX parser wired in exports/import worker next iteration." })),
);

const supplierBody = z.object({
  name: z.string().min(2),
  cuit: z.string().optional(),
  phone: z.string().optional(),
  email: z.string().email().optional(),
  category: z.string().optional(),
  paymentTerms: z.string().optional(),
  notes: z.string().optional(),
  active: z.boolean().default(true),
});

router.get(
  "/suppliers",
  requirePermission("suppliers:read"),
  asyncHandler(async (req, res) => ok(res, await SupplierModel.find(buildTenantFilter(req.auth!, { deletedAt: { $exists: false } })).sort({ name: 1 }))),
);

router.post(
  "/suppliers",
  requirePermission("suppliers:write"),
  validate(z.object({ body: supplierBody })),
  asyncHandler(async (req, res) => {
    const supplier = await SupplierModel.create({ ...req.body, tenantId: req.auth!.tenantId, createdBy: req.auth!.userId });
    await audit(req, { action: "supplier.create", entity: "Supplier", entityId: supplier.id, payload: req.body });
    return created(res, supplier);
  }),
);

router.patch(
  "/suppliers/:id",
  requirePermission("suppliers:write"),
  validate(z.object({ body: supplierBody.partial() })),
  asyncHandler(async (req, res) => {
    const supplier = await SupplierModel.findOneAndUpdate(buildTenantFilter(req.auth!, { _id: req.params.id }), { ...req.body, updatedBy: req.auth!.userId }, { new: true, runValidators: true });
    if (!supplier) throw new NotFoundError("Proveedor no encontrado");
    await audit(req, { action: "supplier.update", entity: "Supplier", entityId: supplier.id, payload: req.body });
    return ok(res, supplier);
  }),
);

router.delete(
  "/suppliers/:id",
  requirePermission("suppliers:write"),
  asyncHandler(async (req, res) => {
    const supplier = await SupplierModel.findOneAndUpdate(buildTenantFilter(req.auth!, { _id: req.params.id }), { deletedAt: new Date(), updatedBy: req.auth!.userId });
    if (!supplier) throw new NotFoundError("Proveedor no encontrado");
    await audit(req, { action: "supplier.soft_delete", entity: "Supplier", entityId: supplier.id });
    return noContent(res);
  }),
);

export { router as catalogRouter };
