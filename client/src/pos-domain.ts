export type Category = string;

export type Product = {
  id: string;
  initial: string;
  name: string;
  brand: string;
  code?: string;
  category: Category;
  cost: number;
  price: number;
  stock: number;
  minStock: number;
  favorite?: boolean;
  color: "blue" | "green" | "orange" | "pink" | "slate";
};

export type CartLine = {
  product: Product;
  quantity: number;
};

export type Supplier = {
  id: string;
  name: string;
  category: Category;
  cuit: string;
  phone: string;
  email?: string;
  paymentTerms: string;
};

export type Customer = {
  id: string;
  name: string;
  kind: string;
  phone: string;
  email?: string;
  document?: string;
  balance: number;
  creditLimit: number;
  tag?: string;
};

export type RecentSale = {
  id: string;
  time: string;
  customer?: string;
  amount: number;
  paymentMethod: "Efectivo" | "QR" | "Transferencia";
};

export type Promotion = {
  id: string;
  name: string;
  description: string;
  scope: string;
  discountLabel: string;
  status: "Activa" | "Programada" | "Pausada";
  validity: string;
  priority: number;
  estimatedMargin: number;
  redemptions: number;
};

export type CashClosure = {
  id: string;
  cashier: string;
  openedAt: string;
  status: "Abierta" | "Cerrada";
  initialFund: number;
  payments: {
    cash: number;
    qr: number;
    debit: number;
    transfer: number;
  };
  withdrawals: number;
  expenses: number;
  countedCash: number;
};

export type ReportProductRow = {
  productId: string;
  name: string;
  units: number;
  revenue: number;
  margin: number;
};

export type Employee = {
  id: string;
  name: string;
  role: "Cajero" | "Supervisor" | "Administrador" | "Repositor";
  status: "Activo" | "Inactivo";
  shift: string;
  pinEnabled: boolean;
  salesToday: number;
  permissions: string[];
};

export type BusinessSettings = {
  businessName: string;
  studioName: string;
  cuit: string;
  fiscalCondition: string;
  mode: "Modo kiosco" | "Modo supermercado";
  offlineMode: "Offline básico" | "Offline avanzado";
  stockNegativeAllowed: boolean;
  supervisorDiscountRequired: boolean;
  enabledPayments: string[];
};

export const categories: Category[] = [
  "Bebidas",
  "Panificados",
  "Lácteos",
  "Cigarrillos",
  "Golosinas",
  "Almacén",
  "Limpieza",
  "Fiambre",
  "Verdulería",
];

export const products: Product[] = [
  {
    id: "coca-225",
    initial: "C",
    name: "Coca Cola 2.25L",
    brand: "Coca Cola",
    code: "7790895000829",
    category: "Bebidas",
    cost: 1800,
    price: 2500,
    stock: 24,
    minStock: 6,
    favorite: true,
    color: "blue",
  },
  {
    id: "pepsi-15",
    initial: "P",
    name: "Pepsi 1.5L",
    brand: "Pepsi",
    code: "7791813421122",
    category: "Bebidas",
    cost: 1350,
    price: 1900,
    stock: 18,
    minStock: 6,
    favorite: true,
    color: "blue",
  },
  {
    id: "pan-bimbo",
    initial: "P",
    name: "Pan Lactal Bimbo",
    brand: "Bimbo",
    code: "7790040003002",
    category: "Panificados",
    cost: 1200,
    price: 1800,
    stock: 12,
    minStock: 4,
    color: "slate",
  },
  {
    id: "leche-serenisima",
    initial: "L",
    name: "Leche La Serenísima 1L",
    brand: "La Serenísima",
    code: "7790742001012",
    category: "Lácteos",
    cost: 850,
    price: 1200,
    stock: 30,
    minStock: 10,
    color: "slate",
  },
  {
    id: "marlboro-box-20",
    initial: "M",
    name: "Marlboro Box 20",
    brand: "Marlboro",
    code: "7791500002018",
    category: "Cigarrillos",
    cost: 2700,
    price: 3200,
    stock: 15,
    minStock: 5,
    favorite: true,
    color: "orange",
  },
  {
    id: "alfajor-havanna",
    initial: "A",
    name: "Alfajor Havanna",
    brand: "Havanna",
    code: "7792290001234",
    category: "Golosinas",
    cost: 950,
    price: 1500,
    stock: 20,
    minStock: 5,
    favorite: true,
    color: "pink",
  },
  {
    id: "quilmes-1",
    initial: "C",
    name: "Cerveza Quilmes 1L",
    brand: "Quilmes",
    code: "7792798000123",
    category: "Bebidas",
    cost: 1200,
    price: 1800,
    stock: 36,
    minStock: 12,
    favorite: true,
    color: "blue",
  },
  {
    id: "yerba-taragui",
    initial: "Y",
    name: "Yerba Taragüí 1kg",
    brand: "Taragüí",
    code: "7790150000012",
    category: "Almacén",
    cost: 2100,
    price: 2800,
    stock: 8,
    minStock: 3,
    color: "slate",
  },
  {
    id: "agua-villavicencio",
    initial: "A",
    name: "Agua Villavicencio 1.5L",
    brand: "Villavicencio",
    code: "7792222000555",
    category: "Bebidas",
    cost: 550,
    price: 900,
    stock: 40,
    minStock: 10,
    color: "blue",
  },
  {
    id: "jabon-skip",
    initial: "J",
    name: "Jabón Líquido Skip 3L",
    brand: "Skip",
    code: "7791290007789",
    category: "Limpieza",
    cost: 3200,
    price: 4500,
    stock: 6,
    minStock: 3,
    color: "slate",
  },
  {
    id: "queso-cremoso",
    initial: "Q",
    name: "Queso Cremoso x kg",
    brand: "La Paulina",
    category: "Fiambre",
    cost: 6200,
    price: 8500,
    stock: 5,
    minStock: 2,
    color: "slate",
  },
  {
    id: "banana",
    initial: "B",
    name: "Banana x kg",
    brand: "Mercado Central",
    category: "Verdulería",
    cost: 900,
    price: 1500,
    stock: 28,
    minStock: 8,
    favorite: true,
    color: "green",
  },
  {
    id: "detergente-ala",
    initial: "D",
    name: "Detergente Ala 750ml",
    brand: "Ala",
    code: "7791293001015",
    category: "Limpieza",
    cost: 880,
    price: 1350,
    stock: 2,
    minStock: 5,
    color: "orange",
  },
  {
    id: "arroz-gallo",
    initial: "A",
    name: "Arroz Gallo Oro 1kg",
    brand: "Gallo",
    code: "7790070412003",
    category: "Almacén",
    cost: 980,
    price: 1450,
    stock: 22,
    minStock: 8,
    color: "slate",
  },
  {
    id: "media-lunas",
    initial: "M",
    name: "Medialunas x docena",
    brand: "Panadería",
    category: "Panificados",
    cost: 2200,
    price: 3600,
    stock: 14,
    minStock: 4,
    color: "slate",
  },
];

export const suppliers: Supplier[] = [
  {
    id: "distribuidora-norte",
    name: "Distribuidora Norte",
    category: "Bebidas",
    cuit: "30-12345678-9",
    phone: "11-4455-6677",
    email: "ventas@disnorte.com",
    paymentTerms: "30 días (30 días)",
  },
  {
    id: "mayorista-central",
    name: "Mayorista Central",
    category: "Almacén",
    cuit: "30-98765432-1",
    phone: "11-8899-0011",
    email: "pedidos@mayorcentral.com",
    paymentTerms: "Contado (0 días)",
  },
  {
    id: "tabacalera-sur",
    name: "Tabacalera del Sur",
    category: "Cigarrillos",
    cuit: "30-55667788-3",
    phone: "11-2233-4455",
    paymentTerms: "15 días (15 días)",
  },
];

export const customers: Customer[] = [
  {
    id: "juan-perez",
    name: "Juan Pérez",
    kind: "consumidor final",
    phone: "11-4567-8901",
    balance: 4500,
    creditLimit: 15000,
  },
  {
    id: "maria-garcia",
    name: "María García",
    kind: "consumidor final",
    phone: "11-2345-6789",
    email: "maria@gmail.com",
    balance: 0,
    creditLimit: 10000,
  },
  {
    id: "carlos-lopez",
    name: "Carlos López",
    kind: "responsable inscripto",
    phone: "11-9876-5432",
    document: "DNI/CUIT: 20-33445566-7",
    balance: 12800,
    creditLimit: 50000,
    tag: "Mayorista",
  },
  {
    id: "ana-rodriguez",
    name: "Ana Rodríguez",
    kind: "consumidor final",
    phone: "11-5544-3322",
    balance: 2200,
    creditLimit: 8000,
  },
  {
    id: "pedro-martinez",
    name: "Pedro Martínez",
    kind: "monotributista",
    phone: "11-6677-8899",
    balance: 0,
    creditLimit: 12000,
  },
];

export const recentSales: RecentSale[] = [
  {
    id: "Venta #1",
    time: "06:29 p. m.",
    amount: 9500,
    paymentMethod: "Efectivo",
  },
  {
    id: "Venta #2",
    time: "06:29 p. m.",
    amount: 4200,
    paymentMethod: "QR",
  },
  {
    id: "Venta #3",
    time: "06:29 p. m.",
    customer: "Carlos López",
    amount: 13600,
    paymentMethod: "Efectivo",
  },
];

export const promotions: Promotion[] = [
  {
    id: "promo-bebidas-2x1",
    name: "2x1 Bebidas",
    description: "Llevá 2 gaseosas seleccionadas y pagá 1.",
    scope: "Bebidas · Favoritos",
    discountLabel: "2x1",
    status: "Activa",
    validity: "Hoy hasta 23:59",
    priority: 1,
    estimatedMargin: 31,
    redemptions: 18,
  },
  {
    id: "promo-merienda",
    name: "Combo Merienda",
    description: "Café + alfajor con precio especial para mostrador.",
    scope: "Golosinas · Panificados",
    discountLabel: "$2.900",
    status: "Activa",
    validity: "Lun a Vie · 16 a 19 h",
    priority: 2,
    estimatedMargin: 42,
    redemptions: 9,
  },
  {
    id: "promo-efectivo",
    name: "Efectivo 10%",
    description: "Descuento configurable por pago en efectivo.",
    scope: "Todos los productos",
    discountLabel: "10%",
    status: "Activa",
    validity: "Sin fecha de fin",
    priority: 3,
    estimatedMargin: 26,
    redemptions: 6,
  },
  {
    id: "promo-lacteos-finde",
    name: "Lácteos finde",
    description: "Segunda unidad al 50% en lácteos seleccionados.",
    scope: "Lácteos",
    discountLabel: "2da 50%",
    status: "Programada",
    validity: "Sábado y domingo",
    priority: 4,
    estimatedMargin: 33,
    redemptions: 0,
  },
];

export const cashClosures: CashClosure[] = [
  {
    id: "Caja #1",
    cashier: "Lucía Fernández",
    openedAt: "09:00",
    status: "Abierta",
    initialFund: 15000,
    payments: {
      cash: 9500,
      qr: 4200,
      debit: 9600,
      transfer: 4000,
    },
    withdrawals: 3000,
    expenses: 1200,
    countedCash: 20200,
  },
  {
    id: "Caja #2",
    cashier: "Diego Ramos",
    openedAt: "10:30",
    status: "Cerrada",
    initialFund: 12000,
    payments: {
      cash: 7800,
      qr: 3600,
      debit: 2200,
      transfer: 0,
    },
    withdrawals: 2000,
    expenses: 0,
    countedCash: 17800,
  },
];

const topProductRows: ReportProductRow[] = [
  {
    productId: "coca-225",
    name: "Coca Cola 2.25L",
    units: 8,
    revenue: 20000,
    margin: 38.9,
  },
  {
    productId: "marlboro-box-20",
    name: "Marlboro Box 20",
    units: 3,
    revenue: 9600,
    margin: 18.5,
  },
  {
    productId: "alfajor-havanna",
    name: "Alfajor Havanna",
    units: 5,
    revenue: 7500,
    margin: 57.9,
  },
  {
    productId: "quilmes-1",
    name: "Cerveza Quilmes 1L",
    units: 4,
    revenue: 7200,
    margin: 50,
  },
];

export const employees: Employee[] = [
  {
    id: "lucia-fernandez",
    name: "Lucía Fernández",
    role: "Cajero",
    status: "Activo",
    shift: "Mañana · 08 a 14 h",
    pinEnabled: true,
    salesToday: 14,
    permissions: ["vender", "pausar venta", "cobrar QR"],
  },
  {
    id: "diego-ramos",
    name: "Diego Ramos",
    role: "Supervisor",
    status: "Activo",
    shift: "Tarde · 14 a 22 h",
    pinEnabled: true,
    salesToday: 9,
    permissions: ["descuentos", "devoluciones", "cierres"],
  },
  {
    id: "martina-sosa",
    name: "Martina Sosa",
    role: "Repositor",
    status: "Activo",
    shift: "Mañana · 09 a 15 h",
    pinEnabled: true,
    salesToday: 0,
    permissions: ["stock", "vencimientos", "recepción"],
  },
  {
    id: "tomas-nunez",
    name: "Tomás Núñez",
    role: "Administrador",
    status: "Activo",
    shift: "Flexible",
    pinEnabled: true,
    salesToday: 3,
    permissions: ["usuarios", "configuración", "reportes"],
  },
  {
    id: "paula-vega",
    name: "Paula Vega",
    role: "Cajero",
    status: "Inactivo",
    shift: "Franco",
    pinEnabled: false,
    salesToday: 0,
    permissions: ["vender"],
  },
];

export const businessSettings: BusinessSettings = {
  businessName: "LambdaPOS",
  studioName: "Lambda Code Studio",
  cuit: "30-00000000-0",
  fiscalCondition: "Monotributista",
  mode: "Modo kiosco",
  offlineMode: "Offline básico",
  stockNegativeAllowed: false,
  supervisorDiscountRequired: true,
  enabledPayments: ["Efectivo", "QR", "Transferencia", "Débito", "Fiado"],
};

export function formatARS(amount: number): string {
  return `$${Math.round(amount).toLocaleString("es-AR")}`;
}

export function getMargin(product: Product): number {
  if (product.price === 0) return 0;
  return ((product.price - product.cost) / product.price) * 100;
}

export function buildSaleSummary(lines: CartLine[]) {
  const subtotal = lines.reduce(
    (accumulator, line) => accumulator + line.product.price * line.quantity,
    0,
  );

  return {
    subtotal,
    discount: 0,
    total: subtotal,
    itemCount: lines.reduce((accumulator, line) => accumulator + line.quantity, 0),
  };
}

export function getLowStockProducts(catalog: Product[]) {
  return catalog.filter((product) => product.stock <= product.minStock);
}

export function getDebtorCustomers(source: Customer[] = customers) {
  return source
    .filter((customer) => customer.balance > 0)
    .sort((left, right) => right.balance - left.balance);
}

export function searchProducts(catalog: Product[], query: string, category?: Category | "Todas" | "Favoritos") {
  const normalizedQuery = query.trim().toLocaleLowerCase("es-AR");

  return catalog.filter((product) => {
    const matchesCategory =
      !category ||
      category === "Todas" ||
      (category === "Favoritos" ? product.favorite : product.category === category);

    if (!matchesCategory) return false;
    if (!normalizedQuery) return true;

    return [product.name, product.brand, product.code, product.category].some((value) =>
      value?.toLocaleLowerCase("es-AR").includes(normalizedQuery),
    );
  });
}

export function getActivePromotions(source: Promotion[]) {
  return source
    .filter((promotion) => promotion.status === "Activa")
    .sort((left, right) => left.priority - right.priority);
}

export function getClosureExpectedTotal(closure: CashClosure) {
  return Object.values(closure.payments).reduce((sum, amount) => sum + amount, 0);
}

export function getClosureCashDifference(closure: CashClosure) {
  const expectedCash = closure.initialFund + closure.payments.cash - closure.withdrawals - closure.expenses;
  return closure.countedCash - expectedCash;
}

export function reportTopProducts() {
  return [...topProductRows].sort((left, right) => right.revenue - left.revenue);
}
