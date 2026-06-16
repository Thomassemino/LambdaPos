import mongoose, { Schema } from "mongoose";
import type { PaymentMethod } from "../modules/sales/sales.rules";
import type { Role } from "../modules/auth/permissions";

const objectId = Schema.Types.ObjectId;

function jsonTransform(_doc: unknown, ret: Record<string, unknown>) {
  ret.id = String(ret._id);
  delete ret._id;
  delete ret.__v;
  return ret;
}

const schemaOptions = {
  timestamps: true,
  toJSON: { virtuals: true, transform: jsonTransform },
  toObject: { virtuals: true, transform: jsonTransform },
} as const;

export const tenantStatus = ["active", "inactive", "suspended"] as const;
export const tenantPlans = ["demo", "starter", "pro"] as const;
export const userStatus = ["active", "inactive", "locked"] as const;

const tenantSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    legalName: { type: String, trim: true },
    cuit: { type: String, trim: true },
    fiscalCondition: { type: String, default: "monotributista" },
    address: { type: String, trim: true },
    phone: { type: String, trim: true },
    email: { type: String, trim: true, lowercase: true },
    status: { type: String, enum: tenantStatus, default: "active" },
    plan: { type: String, enum: tenantPlans, default: "demo" },
    settings: { type: Schema.Types.Mixed, default: {} },
  },
  schemaOptions,
);

tenantSchema.index({ name: 1 });
tenantSchema.index({ cuit: 1 }, { sparse: true });

const userSchema = new Schema(
  {
    tenantId: { type: objectId, ref: "Tenant", required: false, index: true },
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, trim: true, lowercase: true },
    passwordHash: { type: String, required: true },
    role: { type: String, required: true, enum: ["system_owner", "admin", "supervisor", "cajero"] satisfies Role[] },
    status: { type: String, enum: userStatus, default: "active" },
    shift: { type: String, default: "Flexible" },
    pinEnabled: { type: Boolean, default: false },
    permissions: [{ type: String }],
    lastLoginAt: { type: Date },
    deletedAt: { type: Date },
    createdBy: { type: objectId, ref: "User" },
    updatedBy: { type: objectId, ref: "User" },
  },
  schemaOptions,
);

userSchema.index({ email: 1 }, { unique: true });
userSchema.index({ tenantId: 1, role: 1 });

const refreshTokenSchema = new Schema(
  {
    userId: { type: objectId, ref: "User", required: true, index: true },
    tenantId: { type: objectId, ref: "Tenant", required: false, index: true },
    tokenHash: { type: String, required: true, unique: true },
    expiresAt: { type: Date, required: true, index: true },
    revokedAt: { type: Date },
    rotatedFrom: { type: objectId, ref: "RefreshToken" },
    ip: String,
    userAgent: String,
  },
  schemaOptions,
);

const categorySchema = new Schema(
  {
    tenantId: { type: objectId, ref: "Tenant", required: true, index: true },
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, trim: true },
    color: { type: String },
    icon: { type: String },
    active: { type: Boolean, default: true },
    deletedAt: { type: Date },
    createdBy: { type: objectId, ref: "User" },
    updatedBy: { type: objectId, ref: "User" },
  },
  schemaOptions,
);
categorySchema.index({ tenantId: 1, slug: 1 }, { unique: true, partialFilterExpression: { deletedAt: { $exists: false } } });

const productVariantSchema = new Schema(
  {
    name: { type: String, required: true },
    sku: { type: String },
    barcode: { type: String },
    price: { type: Number },
    cost: { type: Number },
    stock: { type: Number },
    minStock: { type: Number },
    attributes: { type: Map, of: String },
  },
  { _id: true },
);

const productSchema = new Schema(
  {
    tenantId: { type: objectId, ref: "Tenant", required: true, index: true },
    name: { type: String, required: true, trim: true },
    brand: { type: String, trim: true, default: "" },
    barcode: { type: String, trim: true },
    internalCode: { type: String, trim: true },
    categoryId: { type: objectId, ref: "Category", required: true, index: true },
    cost: { type: Number, required: true, min: 0 },
    price: { type: Number, required: true, min: 0 },
    stock: { type: Number, required: true, default: 0 },
    minStock: { type: Number, required: true, default: 0 },
    allowNegativeStockOverride: { type: Boolean },
    variants: [productVariantSchema],
    favorite: { type: Boolean, default: false },
    active: { type: Boolean, default: true },
    deletedAt: { type: Date },
    createdBy: { type: objectId, ref: "User" },
    updatedBy: { type: objectId, ref: "User" },
  },
  schemaOptions,
);
productSchema.index({ tenantId: 1, barcode: 1 }, { unique: true, sparse: true, partialFilterExpression: { deletedAt: { $exists: false } } });
productSchema.index({ tenantId: 1, name: "text", brand: "text", barcode: "text" });

const supplierSchema = new Schema(
  {
    tenantId: { type: objectId, ref: "Tenant", required: true, index: true },
    name: { type: String, required: true, trim: true },
    cuit: { type: String, trim: true },
    phone: { type: String, trim: true },
    email: { type: String, trim: true, lowercase: true },
    category: { type: String, trim: true },
    paymentTerms: { type: String, trim: true },
    notes: { type: String },
    active: { type: Boolean, default: true },
    deletedAt: { type: Date },
    createdBy: { type: objectId, ref: "User" },
    updatedBy: { type: objectId, ref: "User" },
  },
  schemaOptions,
);
supplierSchema.index({ tenantId: 1, name: 1 });

const customerSchema = new Schema(
  {
    tenantId: { type: objectId, ref: "Tenant", required: true, index: true },
    name: { type: String, required: true, trim: true },
    phone: { type: String, trim: true },
    email: { type: String, trim: true, lowercase: true },
    document: { type: String, trim: true },
    fiscalData: { type: Schema.Types.Mixed },
    creditLimit: { type: Number, default: 0, min: 0 },
    currentBalance: { type: Number, default: 0 },
    tags: [{ type: String }],
    active: { type: Boolean, default: true },
    deletedAt: { type: Date },
    createdBy: { type: objectId, ref: "User" },
    updatedBy: { type: objectId, ref: "User" },
  },
  schemaOptions,
);
customerSchema.index({ tenantId: 1, name: 1 });

const saleItemSchema = new Schema(
  {
    productId: { type: objectId, ref: "Product", required: true },
    variantId: { type: objectId },
    name: { type: String, required: true },
    barcode: { type: String },
    quantity: { type: Number, required: true },
    unitPrice: { type: Number, required: true },
    unitCost: { type: Number, required: true },
    discount: { type: Number, default: 0 },
    subtotal: { type: Number, required: true },
    total: { type: Number, required: true },
  },
  { _id: false },
);

const paymentSchema = new Schema(
  {
    method: { type: String, required: true },
    amount: { type: Number, required: true },
    reference: { type: String },
  },
  { _id: false },
);

const saleSchema = new Schema(
  {
    tenantId: { type: objectId, ref: "Tenant", required: true, index: true },
    saleNumber: { type: String, required: true },
    clientRequestId: { type: String, required: true },
    userId: { type: objectId, ref: "User", required: true, index: true },
    cashSessionId: { type: objectId, ref: "CashSession", required: true, index: true },
    customerId: { type: objectId, ref: "Customer" },
    items: [saleItemSchema],
    subtotal: { type: Number, required: true },
    discountTotal: { type: Number, default: 0 },
    promotionDiscountTotal: { type: Number, default: 0 },
    manualDiscountTotal: { type: Number, default: 0 },
    total: { type: Number, required: true },
    payments: [paymentSchema],
    status: { type: String, enum: ["completed", "refunded", "partially_refunded"], default: "completed" },
    type: { type: String, enum: ["sale", "refund"], default: "sale" },
    returnedAt: { type: Date },
    notes: { type: String },
    appliedPromotion: { type: Schema.Types.Mixed },
  },
  schemaOptions,
);
saleSchema.index({ tenantId: 1, saleNumber: 1 }, { unique: true });
saleSchema.index({ tenantId: 1, clientRequestId: 1 }, { unique: true });
saleSchema.index({ tenantId: 1, createdAt: -1 });

const customerAccountMovementSchema = new Schema(
  {
    tenantId: { type: objectId, ref: "Tenant", required: true, index: true },
    customerId: { type: objectId, ref: "Customer", required: true, index: true },
    type: { type: String, enum: ["sale_credit", "payment", "adjustment", "refund"], required: true },
    amount: { type: Number, required: true },
    balanceAfter: { type: Number, required: true },
    saleId: { type: objectId, ref: "Sale" },
    userId: { type: objectId, ref: "User", required: true },
    notes: { type: String },
  },
  schemaOptions,
);

const stockMovementSchema = new Schema(
  {
    tenantId: { type: objectId, ref: "Tenant", required: true, index: true },
    productId: { type: objectId, ref: "Product", required: true, index: true },
    variantId: { type: objectId },
    type: { type: String, enum: ["sale", "return", "manual_adjustment", "import", "correction"], required: true },
    quantityDelta: { type: Number, required: true },
    stockBefore: { type: Number, required: true },
    stockAfter: { type: Number, required: true },
    reason: { type: String },
    saleId: { type: objectId, ref: "Sale" },
    userId: { type: objectId, ref: "User", required: true },
  },
  schemaOptions,
);

const promotionSchema = new Schema(
  {
    tenantId: { type: objectId, ref: "Tenant", required: true, index: true },
    name: { type: String, required: true },
    description: { type: String },
    type: { type: String, enum: ["percentage", "fixed_amount", "two_for_one", "combo", "category", "category_percentage", "payment_method"], required: true },
    discountValue: { type: Number, required: true, default: 0 },
    scope: { type: String },
    productIds: [{ type: objectId, ref: "Product" }],
    categoryIds: [{ type: objectId, ref: "Category" }],
    paymentMethods: [{ type: String }],
    startsAt: { type: Date },
    endsAt: { type: Date },
    active: { type: Boolean, default: true },
    priority: { type: Number, default: 100 },
    minMargin: { type: Number },
    usageLimit: { type: Number },
    currentUses: { type: Number, default: 0 },
    stackable: { type: Boolean, default: false },
    deletedAt: { type: Date },
    createdBy: { type: objectId, ref: "User" },
    updatedBy: { type: objectId, ref: "User" },
  },
  schemaOptions,
);
promotionSchema.index({ tenantId: 1, active: 1, priority: 1 });

const cashSessionSchema = new Schema(
  {
    tenantId: { type: objectId, ref: "Tenant", required: true, index: true },
    openedBy: { type: objectId, ref: "User", required: true },
    openedAt: { type: Date, default: Date.now },
    openingAmount: { type: Number, required: true, default: 0 },
    status: { type: String, enum: ["open", "closed"], default: "open" },
    closedBy: { type: objectId, ref: "User" },
    closedAt: { type: Date },
    expectedByPaymentMethod: { type: Map, of: Number, default: {} },
    countedByPaymentMethod: { type: Map, of: Number, default: {} },
    cashDifference: { type: Number, default: 0 },
    notes: { type: String },
  },
  schemaOptions,
);
cashSessionSchema.index({ tenantId: 1, status: 1 });

const cashMovementSchema = new Schema(
  {
    tenantId: { type: objectId, ref: "Tenant", required: true, index: true },
    cashSessionId: { type: objectId, ref: "CashSession", required: true, index: true },
    type: { type: String, enum: ["withdrawal", "expense", "addition"], required: true },
    amount: { type: Number, required: true },
    paymentMethod: { type: String, default: "cash" satisfies PaymentMethod },
    reason: { type: String, required: true },
    userId: { type: objectId, ref: "User", required: true },
  },
  schemaOptions,
);

const settingsSchema = new Schema(
  {
    tenantId: { type: objectId, ref: "Tenant", required: true, unique: true, index: true },
    businessName: { type: String, required: true },
    legalName: { type: String },
    cuit: { type: String },
    fiscalCondition: { type: String, default: "monotributista" },
    operationalMode: { type: String, default: "kiosco" },
    allowNegativeStock: { type: Boolean, default: false },
    allowDiscounts: { type: Boolean, default: true },
    offlineModeEnabled: { type: Boolean, default: true },
    enabledPaymentMethods: [{ type: String }],
    ticketTemplate: { type: Schema.Types.Mixed, default: {} },
    futureFiscalConfig: { type: Schema.Types.Mixed, default: { provider: null, enabled: false } },
  },
  schemaOptions,
);

const auditLogSchema = new Schema(
  {
    tenantId: { type: objectId, ref: "Tenant", index: true },
    userId: { type: objectId, ref: "User", index: true },
    action: { type: String, required: true, index: true },
    entity: { type: String, required: true },
    entityId: { type: String },
    payload: { type: Schema.Types.Mixed },
    ip: { type: String },
    userAgent: { type: String },
  },
  schemaOptions,
);
auditLogSchema.index({ tenantId: 1, createdAt: -1 });

const syncOperationSchema = new Schema(
  {
    tenantId: { type: objectId, ref: "Tenant", required: true, index: true },
    userId: { type: objectId, ref: "User", required: true, index: true },
    clientRequestId: { type: String, required: true },
    operationType: { type: String, required: true },
    status: { type: String, enum: ["processed", "duplicate", "failed"], required: true },
    entity: { type: String },
    entityId: { type: String },
    error: { type: String },
  },
  schemaOptions,
);
syncOperationSchema.index({ tenantId: 1, clientRequestId: 1 }, { unique: true });

export const TenantModel = mongoose.model("Tenant", tenantSchema);
export const UserModel = mongoose.model("User", userSchema);
export const RefreshTokenModel = mongoose.model("RefreshToken", refreshTokenSchema);
export const CategoryModel = mongoose.model("Category", categorySchema);
export const ProductModel = mongoose.model("Product", productSchema);
export const SupplierModel = mongoose.model("Supplier", supplierSchema);
export const CustomerModel = mongoose.model("Customer", customerSchema);
export const SaleModel = mongoose.model("Sale", saleSchema);
export const CustomerAccountMovementModel = mongoose.model("CustomerAccountMovement", customerAccountMovementSchema);
export const StockMovementModel = mongoose.model("StockMovement", stockMovementSchema);
export const PromotionModel = mongoose.model("Promotion", promotionSchema);
export const CashSessionModel = mongoose.model("CashSession", cashSessionSchema);
export const CashMovementModel = mongoose.model("CashMovement", cashMovementSchema);
export const SettingsModel = mongoose.model("Settings", settingsSchema);
export const AuditLogModel = mongoose.model("AuditLog", auditLogSchema);
export const SyncOperationModel = mongoose.model("SyncOperation", syncOperationSchema);

export type UserRole = Role;
