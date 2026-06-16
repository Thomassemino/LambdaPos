import { ConflictError, ValidationError } from "../../utils/errors";

export const paymentMethods = [
  "cash",
  "transfer",
  "qr_manual",
  "mercado_pago_manual",
  "debit_credit_manual",
  "current_account",
] as const;

export type PaymentMethod = (typeof paymentMethods)[number];

export type CheckoutPayment = {
  method: PaymentMethod;
  amount: number;
  reference?: string;
};

export type SaleProductSnapshot = {
  productId: string;
  variantId?: string;
  name: string;
  barcode?: string;
  categoryId?: string;
  quantity: number;
  unitPrice: number;
  unitCost: number;
  stock: number;
  minStock: number;
};

export type SalePromotionRule = {
  id: string;
  name: string;
  type:
    | "percentage"
    | "fixed_amount"
    | "two_for_one"
    | "combo"
    | "category_percentage"
    | "payment_method";
  discountValue: number;
  startsAt?: Date;
  endsAt?: Date;
  active: boolean;
  priority: number;
  stackable?: boolean;
  productIds?: string[];
  categoryIds?: string[];
  paymentMethods?: PaymentMethod[];
  minMargin?: number;
};

export type CalculatedSaleItem = {
  productId: string;
  variantId?: string;
  name: string;
  barcode?: string;
  quantity: number;
  unitPrice: number;
  unitCost: number;
  discount: number;
  subtotal: number;
  total: number;
};

export type SaleTotals = {
  items: CalculatedSaleItem[];
  subtotal: number;
  promotionDiscountTotal: number;
  manualDiscountTotal: number;
  discountTotal: number;
  total: number;
  appliedPromotion?: Pick<SalePromotionRule, "id" | "name" | "type">;
};

export function calculateSaleTotals(input: {
  products: SaleProductSnapshot[];
  manualDiscount?: number;
  promotions?: SalePromotionRule[];
  paymentMethods?: PaymentMethod[];
  now?: Date;
}): SaleTotals {
  if (input.products.length === 0) {
    throw new ValidationError("La venta debe tener al menos un ítem");
  }

  const items: CalculatedSaleItem[] = input.products.map((product) => {
    if (product.quantity <= 0) throw new ValidationError("La cantidad debe ser mayor a cero");
    if (product.unitPrice < 0 || product.unitCost < 0) throw new ValidationError("Precio y costo no pueden ser negativos");

    const subtotal = roundMoney(product.unitPrice * product.quantity);
    return {
      productId: product.productId,
      variantId: product.variantId,
      name: product.name,
      barcode: product.barcode,
      quantity: product.quantity,
      unitPrice: product.unitPrice,
      unitCost: product.unitCost,
      discount: 0,
      subtotal,
      total: subtotal,
    };
  });

  const subtotal = roundMoney(items.reduce((sum, item) => sum + item.subtotal, 0));
  const bestPromotion = pickBestPromotion(
    input.promotions ?? [],
    input.products,
    input.paymentMethods ?? [],
    input.now ?? new Date(),
  );
  const promotionDiscountTotal = bestPromotion
    ? roundMoney(calculatePromotionDiscount(bestPromotion, input.products, subtotal))
    : 0;
  const manualDiscountTotal = roundMoney(input.manualDiscount ?? 0);

  if (manualDiscountTotal < 0) throw new ValidationError("El descuento manual no puede ser negativo");
  if (manualDiscountTotal + promotionDiscountTotal > subtotal) {
    throw new ValidationError("Los descuentos no pueden superar el subtotal");
  }

  const discountTotal = roundMoney(promotionDiscountTotal + manualDiscountTotal);
  const total = roundMoney(subtotal - discountTotal);

  return {
    items,
    subtotal,
    promotionDiscountTotal,
    manualDiscountTotal,
    discountTotal,
    total,
    appliedPromotion: bestPromotion
      ? { id: bestPromotion.id, name: bestPromotion.name, type: bestPromotion.type }
      : undefined,
  };
}

export function validatePaymentCoverage(total: number, payments: CheckoutPayment[]) {
  if (payments.length === 0) throw new ValidationError("La venta necesita al menos un medio de pago");
  const paidTotal = roundMoney(payments.reduce((sum, payment) => sum + payment.amount, 0));
  if (payments.some((payment) => payment.amount <= 0)) {
    throw new ValidationError("Todos los pagos deben ser mayores a cero");
  }
  if (paidTotal !== roundMoney(total)) {
    throw new ValidationError(`El total de pagos (${paidTotal}) debe coincidir con el total de venta (${total})`);
  }
}

export function validateCreditLimit(
  account: { currentBalance: number; creditLimit: number } | undefined,
  creditAmount: number,
) {
  if (creditAmount <= 0) return;
  if (!account) throw new ValidationError("La venta fiada requiere cliente con cuenta corriente");
  if (account.currentBalance + creditAmount > account.creditLimit) {
    throw new ConflictError("La venta supera el limite de credito del cliente");
  }
}

export function validateStockAvailability(
  products: SaleProductSnapshot[],
  settings: { allowNegativeStock: boolean },
) {
  if (settings.allowNegativeStock) return;
  const withoutStock = products.find((product) => product.quantity > product.stock);
  if (withoutStock) {
    throw new ConflictError(`Stock insuficiente para ${withoutStock.name}`);
  }
}

export function roundMoney(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function pickBestPromotion(
  promotions: SalePromotionRule[],
  products: SaleProductSnapshot[],
  paymentMethodsInSale: PaymentMethod[],
  now: Date,
) {
  return promotions
    .filter((promotion) => isPromotionActive(promotion, now))
    .filter((promotion) => promotionMatchesSale(promotion, products, paymentMethodsInSale))
    .sort((left, right) => left.priority - right.priority)[0];
}

function isPromotionActive(promotion: SalePromotionRule, now: Date) {
  if (!promotion.active) return false;
  if (promotion.startsAt && promotion.startsAt > now) return false;
  if (promotion.endsAt && promotion.endsAt < now) return false;
  return true;
}

function promotionMatchesSale(
  promotion: SalePromotionRule,
  products: SaleProductSnapshot[],
  paymentMethodsInSale: PaymentMethod[],
) {
  if (promotion.type === "payment_method") {
    return (promotion.paymentMethods ?? []).some((method) => paymentMethodsInSale.includes(method));
  }
  if (promotion.productIds?.length) {
    return products.some((product) => promotion.productIds?.includes(product.productId));
  }
  if (promotion.categoryIds?.length) {
    return products.some((product) => product.categoryId && promotion.categoryIds?.includes(product.categoryId));
  }
  return true;
}

function calculatePromotionDiscount(
  promotion: SalePromotionRule,
  products: SaleProductSnapshot[],
  subtotal: number,
): number {
  const eligibleSubtotal = products
    .filter((product) => {
      if (promotion.productIds?.length) return promotion.productIds.includes(product.productId);
      if (promotion.categoryIds?.length) return !!product.categoryId && promotion.categoryIds.includes(product.categoryId);
      return true;
    })
    .reduce((sum, product) => sum + product.unitPrice * product.quantity, 0);

  switch (promotion.type) {
    case "percentage":
    case "payment_method":
    case "category_percentage":
      return roundMoney((eligibleSubtotal * promotion.discountValue) / 100);
    case "fixed_amount":
    case "combo":
      return Math.min(promotion.discountValue, subtotal);
    case "two_for_one":
      return products.reduce((sum, product) => {
        if (promotion.productIds?.length && !promotion.productIds.includes(product.productId)) return sum;
        const freeUnits = Math.floor(product.quantity / 2);
        return sum + freeUnits * product.unitPrice;
      }, 0);
    default:
      return 0;
  }
}


