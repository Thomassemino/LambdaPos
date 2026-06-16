import { describe, expect, it } from "vitest";
import {
  calculateSaleTotals,
  validateCreditLimit,
  validatePaymentCoverage,
  validateStockAvailability,
  type CheckoutPayment,
  type SaleProductSnapshot,
  type SalePromotionRule,
} from "./sales.rules";

const products: SaleProductSnapshot[] = [
  {
    productId: "yerba",
    name: "Yerba 1kg",
    barcode: "7790001",
    categoryId: "almacen",
    quantity: 2,
    unitPrice: 2800,
    unitCost: 2100,
    stock: 8,
    minStock: 3,
  },
  {
    productId: "alfajor",
    name: "Alfajor",
    barcode: "7790002",
    categoryId: "golosinas",
    quantity: 3,
    unitPrice: 1500,
    unitCost: 950,
    stock: 20,
    minStock: 5,
  },
];

const promotions: SalePromotionRule[] = [
  {
    id: "cash-10",
    name: "Efectivo 10%",
    type: "payment_method",
    discountValue: 10,
    startsAt: new Date("2026-01-01"),
    active: true,
    priority: 3,
    stackable: false,
    paymentMethods: ["cash"],
  },
  {
    id: "golosinas-20",
    name: "Golosinas 20%",
    type: "category_percentage",
    discountValue: 20,
    startsAt: new Date("2026-01-01"),
    active: true,
    priority: 1,
    stackable: false,
    categoryIds: ["golosinas"],
  },
];

describe("sales domain rules", () => {
  it("calcula totales con snapshots y aplica una sola promoción por prioridad", () => {
    const result = calculateSaleTotals({
      products,
      manualDiscount: 300,
      promotions,
      paymentMethods: ["cash"],
      now: new Date("2026-06-15T12:00:00.000Z"),
    });

    expect(result.subtotal).toBe(10100);
    expect(result.promotionDiscountTotal).toBe(900);
    expect(result.manualDiscountTotal).toBe(300);
    expect(result.discountTotal).toBe(1200);
    expect(result.total).toBe(8900);
    expect(result.appliedPromotion?.id).toBe("golosinas-20");
    expect(result.items[0]).toMatchObject({ name: "Yerba 1kg", quantity: 2, unitCost: 2100 });
  });

  it("rechaza pagos combinados que no cubren exactamente el total", () => {
    const payments: CheckoutPayment[] = [
      { method: "cash", amount: 5000 },
      { method: "qr_manual", amount: 3000 },
    ];

    expect(() => validatePaymentCoverage(8900, payments)).toThrow(/pagos/i);
  });

  it("bloquea venta fiada cuando supera límite de crédito", () => {
    expect(() =>
      validateCreditLimit({ currentBalance: 12_000, creditLimit: 15_000 }, 4_000),
    ).toThrow(/limite/i);
  });

  it("bloquea stock negativo salvo configuración explícita", () => {
    expect(() =>
      validateStockAvailability(
        [{ ...products[0], quantity: 99 }],
        { allowNegativeStock: false },
      ),
    ).toThrow(/stock/i);
  });
});

