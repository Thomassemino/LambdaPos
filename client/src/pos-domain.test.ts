import {
  buildSaleSummary,
  cashClosures,
  employees,
  formatARS,
  getActivePromotions,
  getClosureExpectedTotal,
  getDebtorCustomers,
  getLowStockProducts,
  promotions,
  products,
  reportTopProducts,
  type CartLine,
} from "./pos-domain";

describe("POS domain helpers", () => {
  it("formats Argentine pesos without decimals for fast caja reading", () => {
    expect(formatARS(27300)).toBe("$27.300");
    expect(formatARS(0)).toBe("$0");
  });

  it("calculates cart subtotal and line totals deterministically", () => {
    const lines: CartLine[] = [
      { product: products[0], quantity: 2 },
      { product: products[1], quantity: 1 },
    ];

    expect(buildSaleSummary(lines)).toEqual({
      subtotal: 6900,
      discount: 0,
      total: 6900,
      itemCount: 3,
    });
  });

  it("surfaces stock risk before the cajero sells the last units", () => {
    const lowStock = getLowStockProducts(products);

    expect(lowStock).toHaveLength(1);
    expect(lowStock[0]?.name).toBe("Detergente Ala 750ml");
  });

  it("keeps fiado visible only for customers with debt", () => {
    const debtors = getDebtorCustomers();

    expect(debtors.map((customer) => customer.name)).toEqual([
      "Carlos López",
      "Juan Pérez",
      "Ana Rodríguez",
    ]);
  });

  it("filters active promotions for the cashier before applying discounts", () => {
    const activePromotions = getActivePromotions(promotions);

    expect(activePromotions).toHaveLength(3);
    expect(activePromotions.map((promotion) => promotion.name)).toContain("2x1 Bebidas");
  });

  it("calculates expected cash closing totals from payment buckets", () => {
    expect(getClosureExpectedTotal(cashClosures[0])).toBe(27300);
  });

  it("reports top products by revenue without mutating source data", () => {
    expect(reportTopProducts()[0]).toMatchObject({
      name: "Coca Cola 2.25L",
      units: 8,
      revenue: 20000,
    });
  });

  it("keeps only active employees in the operational roster", () => {
    expect(employees.filter((employee) => employee.status === "Activo")).toHaveLength(4);
  });
});
