export const LAMBDAPOS_ROLES = ["system_owner", "admin", "supervisor", "cajero"] as const;
export type LambdaPosRole = (typeof LAMBDAPOS_ROLES)[number];

export const LAMBDAPOS_PAYMENT_METHODS = [
  "cash",
  "transfer",
  "qr_manual",
  "mercado_pago_manual",
  "debit_credit_manual",
  "current_account",
] as const;
export type LambdaPosPaymentMethod = (typeof LAMBDAPOS_PAYMENT_METHODS)[number];

export const LAMBDAPOS_FISCAL_CONDITIONS = [
  "monotributista",
  "responsable_inscripto",
  "exento",
  "consumidor_final",
] as const;
export type LambdaPosFiscalCondition = (typeof LAMBDAPOS_FISCAL_CONDITIONS)[number];
