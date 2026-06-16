import bcrypt from "bcryptjs";
import { connectDatabase, disconnectDatabase } from "../config/database";
import { env } from "../config/env";
import {
  CashSessionModel,
  CategoryModel,
  CustomerModel,
  ProductModel,
  PromotionModel,
  SettingsModel,
  SupplierModel,
  TenantModel,
  UserModel,
} from "../models";

const categories = ["Bebidas", "Panificados", "Lácteos", "Cigarrillos", "Golosinas", "Almacén", "Limpieza", "Fiambre", "Verdulería"];
const products = [
  ["Coca Cola 2.25L", "Coca Cola", "7790895000829", "Bebidas", 1800, 2500, 24, 6, true],
  ["Pepsi 1.5L", "Pepsi", "7791813421122", "Bebidas", 1350, 1900, 18, 6, true],
  ["Pan Lactal Bimbo", "Bimbo", "7790040003002", "Panificados", 1200, 1800, 12, 4, false],
  ["Leche La Serenísima 1L", "La Serenísima", "7790742001012", "Lácteos", 850, 1200, 30, 10, false],
  ["Marlboro Box 20", "Marlboro", "7791500002018", "Cigarrillos", 2700, 3200, 15, 5, true],
  ["Alfajor Havanna", "Havanna", "7792290001234", "Golosinas", 950, 1500, 20, 5, true],
  ["Cerveza Quilmes 1L", "Quilmes", "7792798000123", "Bebidas", 1200, 1800, 36, 12, true],
  ["Yerba Taragüí 1kg", "Taragüí", "7790150000012", "Almacén", 2100, 2800, 8, 3, false],
  ["Agua Villavicencio 1.5L", "Villavicencio", "7792222000555", "Bebidas", 550, 900, 40, 10, false],
  ["Jabón Líquido Skip 3L", "Skip", "7791290007789", "Limpieza", 3200, 4500, 6, 3, false],
  ["Queso Cremoso x kg", "La Paulina", undefined, "Fiambre", 6200, 8500, 5, 2, false],
  ["Banana x kg", "Mercado Central", undefined, "Verdulería", 900, 1500, 28, 8, true],
  ["Detergente Ala 750ml", "Ala", "7791293001015", "Limpieza", 880, 1350, 2, 5, false],
  ["Arroz Gallo Oro 1kg", "Gallo", "7790070412003", "Almacén", 980, 1450, 22, 8, false],
  ["Medialunas x docena", "Panadería", undefined, "Panificados", 2200, 3600, 14, 4, false],
] as const;

async function run() {
  await connectDatabase();
  const passwordHash = await bcrypt.hash(env.DEMO_PASSWORD, 12);

  await UserModel.updateOne(
    { email: "owner@lambdapos.dev" },
    { $setOnInsert: { name: "System Owner", email: "owner@lambdapos.dev", passwordHash, role: "system_owner", status: "active" } },
    { upsert: true },
  );

  const tenant = await TenantModel.findOneAndUpdate(
    { name: "LambdaPOS Demo" },
    {
      name: "LambdaPOS Demo",
      legalName: "Lambda Code Studio POS Demo",
      cuit: "30-00000000-0",
      fiscalCondition: "monotributista",
      status: "active",
      plan: "demo",
      settings: { market: "AR", fiscalIntegration: "TODO_ARCA_AFIP" },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );

  await SettingsModel.updateOne(
    { tenantId: tenant._id },
    {
      businessName: "LambdaPOS",
      legalName: "Lambda Code Studio POS Demo",
      cuit: "30-00000000-0",
      fiscalCondition: "monotributista",
      operationalMode: "kiosco",
      allowNegativeStock: false,
      allowDiscounts: true,
      offlineModeEnabled: true,
      enabledPaymentMethods: ["cash", "transfer", "qr_manual", "mercado_pago_manual", "debit_credit_manual", "current_account"],
      futureFiscalConfig: { enabled: false, todo: "ARCA/AFIP, factura A/B/C, ticket fiscal, cierre Z fiscal" },
    },
    { upsert: true },
  );

  for (const [email, name, role] of [
    ["admin@demo.lambdapos.dev", "Tomas Admin", "admin"],
    ["supervisor@demo.lambdapos.dev", "Diego Supervisor", "supervisor"],
    ["cajero@demo.lambdapos.dev", "Lucia Cajera", "cajero"],
  ] as const) {
    await UserModel.updateOne(
      { email },
      { $setOnInsert: { tenantId: tenant._id, name, email, passwordHash, role, status: "active", pinEnabled: false } },
      { upsert: true },
    );
  }

  const categoryDocs = new Map<string, any>();
  for (const name of categories) {
    const category = await CategoryModel.findOneAndUpdate(
      { tenantId: tenant._id, slug: slugify(name) },
      { tenantId: tenant._id, name, slug: slugify(name), active: true },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );
    categoryDocs.set(name, category);
  }

  for (const [name, brand, barcode, category, cost, price, stock, minStock, favorite] of products) {
    await ProductModel.updateOne(
      { tenantId: tenant._id, name },
      { tenantId: tenant._id, name, brand, barcode, categoryId: categoryDocs.get(category)!._id, cost, price, stock, minStock, favorite, active: true },
      { upsert: true },
    );
  }

  for (const supplier of [
    { name: "Distribuidora Norte", category: "Bebidas", cuit: "30-12345678-9", phone: "11-4455-6677", email: "ventas@disnorte.com", paymentTerms: "30 días" },
    { name: "Mayorista Central", category: "Almacén", cuit: "30-98765432-1", phone: "11-8899-0011", email: "pedidos@mayorcentral.com", paymentTerms: "Contado" },
    { name: "Tabacalera del Sur", category: "Cigarrillos", cuit: "30-55667788-3", phone: "11-2233-4455", paymentTerms: "15 días" },
  ]) {
    await SupplierModel.updateOne({ tenantId: tenant._id, name: supplier.name }, { tenantId: tenant._id, ...supplier, active: true }, { upsert: true });
  }

  for (const customer of [
    { name: "Juan Pérez", phone: "11-4567-8901", currentBalance: 4500, creditLimit: 15000 },
    { name: "María García", phone: "11-2345-6789", email: "maria@gmail.com", currentBalance: 0, creditLimit: 10000 },
    { name: "Carlos López", phone: "11-9876-5432", document: "20-33445566-7", currentBalance: 12800, creditLimit: 50000, tags: ["Mayorista"] },
    { name: "Ana Rodríguez", phone: "11-5544-3322", currentBalance: 2200, creditLimit: 8000 },
  ]) {
    await CustomerModel.updateOne({ tenantId: tenant._id, name: customer.name }, { tenantId: tenant._id, ...customer, active: true }, { upsert: true });
  }

  await PromotionModel.updateOne(
    { tenantId: tenant._id, name: "Efectivo 10%" },
    { tenantId: tenant._id, name: "Efectivo 10%", type: "payment_method", discountValue: 10, paymentMethods: ["cash"], active: true, priority: 3, stackable: false, description: "Descuento manual por pago efectivo" },
    { upsert: true },
  );

  const admin = await UserModel.findOne({ email: "admin@demo.lambdapos.dev" });
  if (admin) {
    await CashSessionModel.updateOne(
      { tenantId: tenant._id, status: "open" },
      { $setOnInsert: { tenantId: tenant._id, openedBy: admin._id, openingAmount: 15000, status: "open", expectedByPaymentMethod: { cash: 15000 } } },
      { upsert: true },
    );
  }

  console.log("Seed listo. Password demo:", env.DEMO_PASSWORD);
  await disconnectDatabase();
}

function slugify(value: string) {
  return value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

void run().catch(async (error) => {
  console.error(error);
  await disconnectDatabase();
  process.exit(1);
});
