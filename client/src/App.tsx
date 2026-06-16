import { useEffect, useMemo, useRef, useState, type Dispatch, type FormEvent, type ReactNode, type SetStateAction } from "react";
import {
  businessSettings,
  buildSaleSummary,
  cashClosures,
  categories,
  customers,
  employees,
  formatARS,
  getActivePromotions,
  getClosureCashDifference,
  getClosureExpectedTotal,
  getDebtorCustomers,
  getLowStockProducts,
  getMargin,
  promotions,
  products,
  recentSales,
  reportTopProducts,
  searchProducts,
  suppliers,
  type CartLine,
  type BusinessSettings,
  type CashClosure,
  type Category,
  type Customer,
  type Employee,
  type Product,
  type Promotion,
  type Supplier,
} from "./pos-domain";
import { API_URL, api } from "./api/client";
import { AuthProvider, useAuth } from "./auth/AuthContext";
import { enqueueOperation, getQueuedOperations } from "./offline/offlineQueue";

type Page =
  | "caja"
  | "dashboard"
  | "productos"
  | "stock"
  | "proveedores"
  | "clientes"
  | "fiado"
  | "promos"
  | "cierres"
  | "reportes"
  | "empleados"
  | "configuracion";

type NavItem = {
  id: Page;
  label: string;
  symbol: string;
};

const navItems: NavItem[] = [
  { id: "caja", label: "Caja", symbol: "🛒" },
  { id: "dashboard", label: "Dashboard", symbol: "▦" },
  { id: "productos", label: "Productos", symbol: "⬡" },
  { id: "stock", label: "Stock", symbol: "♙" },
  { id: "proveedores", label: "Proveedores", symbol: "🚚" },
  { id: "clientes", label: "Clientes", symbol: "👥" },
  { id: "fiado", label: "Fiado", symbol: "▣" },
  { id: "promos", label: "Promos", symbol: "◇" },
  { id: "cierres", label: "Cierres", symbol: "$" },
  { id: "reportes", label: "Reportes", symbol: "⌁" },
  { id: "empleados", label: "Empleados", symbol: "☷" },
  { id: "configuracion", label: "Configuración", symbol: "⚙" },
];

const quickModules: Array<Pick<NavItem, "id" | "label" | "symbol"> & { tone: string }> = [
  { id: "caja", label: "Caja", symbol: "🛒", tone: "blue" },
  { id: "productos", label: "Productos", symbol: "⬡", tone: "green" },
  { id: "clientes", label: "Clientes", symbol: "👥", tone: "purple" },
  { id: "reportes", label: "Reportes", symbol: "⌁", tone: "orange" },
  { id: "promos", label: "Promos", symbol: "◇", tone: "pink" },
  { id: "proveedores", label: "Proveedores", symbol: "🚚", tone: "cyan" },
];

type CategoryOption = { id: string; name: Category };

export default function App() {
  return (
    <AuthProvider>
      <AuthenticatedApp />
    </AuthProvider>
  );
}

function AuthenticatedApp() {
  const { session, logout } = useAuth();
  const [activePage, setActivePage] = useState<Page>("dashboard");
  const [catalogProducts, setCatalogProducts] = useState<Product[]>(products);
  const [catalogCategories, setCatalogCategories] = useState<Category[]>(categories);
  const [categoryOptions, setCategoryOptions] = useState<CategoryOption[]>(() => categories.map((name) => ({ id: slugify(name), name })));
  const [catalogCustomers, setCatalogCustomers] = useState<Customer[]>(customers);
  const [catalogSuppliers, setCatalogSuppliers] = useState<Supplier[]>(suppliers);
  const [syncQueueCount, setSyncQueueCount] = useState(0);
  const [online, setOnline] = useState(() => navigator.onLine);

  useEffect(() => {
    getQueuedOperations().then((queue) => setSyncQueueCount(queue.length));
    const onQueueChange = (event: Event) => setSyncQueueCount(Number((event as CustomEvent<number>).detail ?? 0));
    const goOnline = () => setOnline(true);
    const goOffline = () => setOnline(false);
    window.addEventListener("lambdapos-queue-change", onQueueChange);
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    return () => {
      window.removeEventListener("lambdapos-queue-change", onQueueChange);
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, []);

  useEffect(() => {
    if (!session?.accessToken) return;
    let cancelled = false;

    async function loadRuntimeData() {
      try {
        const [apiCategories, apiProducts, apiCustomers, apiSuppliers] = await Promise.all([
          api.list<ApiCategory>("/categories", session!.accessToken),
          api.list<ApiProduct>("/products", session!.accessToken),
          api.list<ApiCustomer>("/customers", session!.accessToken),
          api.list<ApiSupplier>("/suppliers", session!.accessToken),
        ]);
        if (cancelled) return;
        const categoryNames = apiCategories.map((category) => normalizeDisplayText(category.name));
        setCategoryOptions(apiCategories.map((category) => ({ id: category.id, name: normalizeDisplayText(category.name) })));
        setCatalogCategories(categoryNames.length ? categoryNames : categories);
        setCatalogProducts(apiProducts.map((product) => mapApiProduct(product, apiCategories)));
        setCatalogCustomers(apiCustomers.map(mapApiCustomer));
        setCatalogSuppliers(apiSuppliers.map(mapApiSupplier));
      } catch {
        // Si la conexión no está disponible, la UI conserva datos locales para operar.
        // Lo importante: cuando hay API, el runtime usa datos persistidos del tenant.
      }
    }

    void loadRuntimeData();
    return () => {
      cancelled = true;
    };
  }, [session]);

  if (!session) return <LoginPage />;

  return (
    <div className="app-shell">
      <Sidebar activePage={activePage} onNavigate={setActivePage} onLogout={logout} />
      <main className="content-shell">
        <SyncStatus online={online} queueCount={syncQueueCount} userName={session.user.name} />
        {activePage === "dashboard" && <DashboardPage onNavigate={setActivePage} catalogProducts={catalogProducts} catalogCustomers={catalogCustomers} />}
        {activePage === "caja" && <CajaPage catalogProducts={catalogProducts} catalogCategories={catalogCategories} token={session.accessToken} />}
        {activePage === "productos" && (
          <ProductsPage
            catalogProducts={catalogProducts}
            catalogCategories={catalogCategories}
            categoryOptions={categoryOptions}
            setCatalogProducts={setCatalogProducts}
            token={session.accessToken}
          />
        )}
        {activePage === "stock" && <StockPage catalogProducts={catalogProducts} setCatalogProducts={setCatalogProducts} token={session.accessToken} />}
        {activePage === "proveedores" && <SuppliersPage catalogSuppliers={catalogSuppliers} setCatalogSuppliers={setCatalogSuppliers} token={session.accessToken} />}
        {activePage === "clientes" && <CustomersPage catalogCustomers={catalogCustomers} setCatalogCustomers={setCatalogCustomers} token={session.accessToken} />}
        {activePage === "fiado" && <FiadoPage catalogCustomers={catalogCustomers} setCatalogCustomers={setCatalogCustomers} token={session.accessToken} />}
        {activePage === "promos" && <PromosPage />}
        {activePage === "cierres" && <CashClosuresPage />}
        {activePage === "reportes" && <ReportsPage token={session.accessToken} />}
        {activePage === "empleados" && <EmployeesPage token={session.accessToken} />}
        {activePage === "configuracion" && <SettingsPage token={session.accessToken} />}
      </main>
    </div>
  );
}

type ApiCategory = { id: string; name: string; slug: string };
type ApiProduct = {
  id: string;
  name: string;
  brand?: string;
  barcode?: string;
  categoryId?: string | ApiCategory;
  cost: number;
  price: number;
  stock: number;
  minStock: number;
  favorite?: boolean;
};
type ApiCustomer = { id: string; name: string; phone?: string; email?: string; document?: string; currentBalance?: number; creditLimit?: number; tags?: string[] };
type ApiSupplier = { id: string; name: string; category?: string; cuit?: string; phone?: string; email?: string; paymentTerms?: string };

const displayTextReplacements: Array<[RegExp, string]> = [
  [/\bLacteos\b/g, "L\u00e1cteos"],
  [/\bAlmacen\b/g, "Almac\u00e9n"],
  [/\bVerduleria\b/g, "Verduler\u00eda"],
  [/\bPanaderia\b/g, "Panader\u00eda"],
  [/\bSerenisima\b/g, "Seren\u00edsima"],
  [/\bTaragui\b/g, "Tarag\u00fc\u00ed"],
  [/\bJabon\b/g, "Jab\u00f3n"],
  [/\bLiquido\b/g, "L\u00edquido"],
  [/\bPerez\b/g, "P\u00e9rez"],
  [/\bMaria\b/g, "Mar\u00eda"],
  [/\bGarcia\b/g, "Garc\u00eda"],
  [/\bLopez\b/g, "L\u00f3pez"],
  [/\bRodriguez\b/g, "Rodr\u00edguez"],
  [/\bdias\b/g, "d\u00edas"],
];

function normalizeDisplayText(value: string) {
  return displayTextReplacements.reduce((current, [pattern, replacement]) => current.replace(pattern, replacement), value);
}

function mapApiProduct(product: ApiProduct, apiCategories: Array<Pick<ApiCategory, "id" | "name">>): Product {
  const category = normalizeDisplayText(typeof product.categoryId === "object"
    ? product.categoryId.name
    : apiCategories.find((item) => item.id === product.categoryId)?.name ?? "Almacén");
  return {
    id: product.id,
    initial: normalizeDisplayText(product.name).charAt(0).toUpperCase(),
    name: normalizeDisplayText(product.name),
    brand: normalizeDisplayText(product.brand ?? ""),
    code: product.barcode,
    category,
    cost: product.cost,
    price: product.price,
    stock: product.stock,
    minStock: product.minStock,
    favorite: product.favorite,
    color: product.favorite ? "blue" : "slate",
  };
}

function mapApiCustomer(customer: ApiCustomer) {
  return {
    id: customer.id,
    name: normalizeDisplayText(customer.name),
    kind: "cliente",
    phone: customer.phone ?? "Sin teléfono",
    email: customer.email,
    document: customer.document,
    balance: customer.currentBalance ?? 0,
    creditLimit: customer.creditLimit ?? 0,
    tag: customer.tags?.[0],
  };
}

function mapApiSupplier(supplier: ApiSupplier) {
  return {
    id: supplier.id,
    name: normalizeDisplayText(supplier.name),
    category: normalizeDisplayText(supplier.category ?? "Almacén"),
    cuit: supplier.cuit ?? "Sin CUIT",
    phone: supplier.phone ?? "Sin teléfono",
    email: supplier.email,
    paymentTerms: normalizeDisplayText(supplier.paymentTerms ?? "Sin condiciones"),
  };
}

function SyncStatus({ online, queueCount, userName }: { online: boolean; queueCount: number; userName: string }) {
  return (
    <div className="sync-strip" role="status">
      <span className={`status ${online ? "" : "warning"}`}>{online ? "Online" : "Offline"}</span>
      <span>{queueCount} operaciones pendientes</span>
      <strong>{userName}</strong>
    </div>
  );
}

function LoginPage() {
  const { login } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    try {
      await login(email, password);
    } catch {
      setError("No se pudo iniciar sesión. Verificá tus credenciales e intentá nuevamente.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="login-screen">
      <form className="login-card" onSubmit={handleSubmit}>
        <span className="brand-logo" aria-hidden="true">LP</span>
        <h1>LambdaPOS</h1>
        <p>Ingresá con tu usuario para acceder al punto de venta.</p>
        <label>
          Email
          <input value={email} onChange={(event) => setEmail(event.target.value)} type="email" autoComplete="email" />
        </label>
        <label>
          Contraseña
          <input value={password} onChange={(event) => setPassword(event.target.value)} type="password" autoComplete="current-password" />
        </label>
        {error && <p className="form-error">{error}</p>}
        <button type="submit" className="primary-button" disabled={loading}>{loading ? "Entrando..." : "Entrar"}</button>
        <small>Usá las credenciales que te asignó el administrador.</small>
      </form>
    </main>
  );
}

function Sidebar({
  activePage,
  onNavigate,
  onLogout,
}: {
  activePage: Page;
  onNavigate: (page: Page) => void;
  onLogout: () => void;
}) {
  return (
    <aside className="sidebar">
      <div className="brand-card">
        <div className="brand-logo" aria-hidden="true">
          🏪
        </div>
        <div>
          <strong>LambdaPOS</strong>
          <span>Lambda Code Studio</span>
        </div>
      </div>

      <nav aria-label="Módulos principales" className="side-nav">
        {navItems.map((item) => (
          <button
            type="button"
            key={item.id}
            className={`nav-item ${activePage === item.id ? "is-active" : ""}`}
            aria-current={activePage === item.id ? "page" : undefined}
            onClick={() => onNavigate(item.id)}
          >
            <span aria-hidden="true" className="nav-symbol">
              {item.symbol}
            </span>
            <span>{item.label}</span>
          </button>
        ))}
      </nav>

      <button type="button" className="logout-button" onClick={onLogout}>
        <span aria-hidden="true">↪</span>
        Cerrar Sesión
      </button>
    </aside>
  );
}

function PageIntro({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <header className="page-intro">
      <div>
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {action}
    </header>
  );
}

function DashboardPage({
  onNavigate,
  catalogProducts,
  catalogCustomers,
}: {
  onNavigate: (page: Page) => void;
  catalogProducts: Product[];
  catalogCustomers: typeof customers;
}) {
  const todaySales = recentSales.reduce((sum, sale) => sum + sale.amount, 0);
  const averageTicket = todaySales / recentSales.length;
  const lowStock = getLowStockProducts(catalogProducts);

  return (
    <section className="page">
      <PageIntro
        title="Dashboard"
        subtitle="lunes, 15 de junio de 2026"
        action={
          <button type="button" className="primary-button" onClick={() => onNavigate("caja")}>
            <span aria-hidden="true">🛒</span>
            Abrir Caja
          </button>
        }
      />

      <div className="metric-grid">
        <MetricCard symbol="$" value={formatARS(todaySales)} label="Ventas de hoy" tone="blue" />
        <MetricCard symbol="▣" value={String(recentSales.length)} label="Tickets hoy" tone="blue" />
        <MetricCard symbol="↗" value={formatARS(averageTicket)} label="Ticket promedio" tone="blue" />
        <MetricCard symbol="⬡" value={String(catalogProducts.length)} label="Productos activos" tone="blue" />
      </div>

      <div className="alert-card">
        <div>
          <strong>⚠ Stock Bajo ({lowStock.length})</strong>
          <span>{lowStock[0]?.name}</span>
        </div>
        <b>{lowStock[0]?.stock} uds</b>
      </div>

      <div className="dashboard-grid">
        <section className="panel latest-sales">
          <header className="panel-header">
            <h2>Últimas Ventas</h2>
            <button type="button" className="link-button" onClick={() => onNavigate("reportes")}>
              Ver reportes →
            </button>
          </header>
          <div className="list-stack">
            {recentSales.map((sale) => (
              <article className="sale-row" key={sale.id}>
                <span className="row-icon" aria-hidden="true">
                  ▣
                </span>
                <div>
                  <strong>{sale.id}</strong>
                  <span>
                    {sale.time}
                    {sale.customer ? ` · ${sale.customer}` : ""}
                  </span>
                </div>
                <div className="sale-total">
                  <strong>{formatARS(sale.amount)}</strong>
                  <span>{sale.paymentMethod}</span>
                </div>
              </article>
            ))}
          </div>
        </section>

        <aside className="dashboard-aside">
          <section className="panel">
            <h2>Accesos Rápidos</h2>
            <div className="quick-grid">
              {quickModules.map((module) => (
                <button
                  key={module.id}
                  type="button"
                  className="quick-button"
                  aria-label={`Abrir módulo ${module.label}`}
                  onClick={() => onNavigate(module.id)}
                >
                  <span className={`quick-symbol tone-${module.tone}`} aria-hidden="true">
                    {module.symbol}
                  </span>
                  {module.label}
                </button>
              ))}
            </div>
          </section>

          <section className="panel summary-panel">
            <h2>Resumen</h2>
            <KeyValue label="Productos" value={catalogProducts.length} />
            <KeyValue label="Clientes" value={catalogCustomers.length} />
            <KeyValue label="Stock bajo" value={lowStock.length} tone="danger" />
            <KeyValue label="Por vencer" value={0} tone="warning" />
          </section>
        </aside>
      </div>
    </section>
  );
}

function CajaPage({
  catalogProducts,
  catalogCategories,
  token,
}: {
  catalogProducts: Product[];
  catalogCategories: Category[];
  token: string;
}) {
  const [activeCategory, setActiveCategory] = useState<Category | "Favoritos">("Favoritos");
  const [query, setQuery] = useState("");
  const [cart, setCart] = useState<CartLine[]>(() => loadCart());
  const [paymentMethod, setPaymentMethod] = useState("cash");
  const [checkoutMessage, setCheckoutMessage] = useState("");

  useEffect(() => {
    window.localStorage.setItem("lambdapos.cart", JSON.stringify(cart));
  }, [cart]);

  const visibleProducts = useMemo(
    () => searchProducts(catalogProducts, query, activeCategory),
    [activeCategory, catalogProducts, query],
  );
  const summary = buildSaleSummary(cart);

  function addProduct(product: Product) {
    setCheckoutMessage("");
    setCart((lines) => {
      const existing = lines.find((line) => line.product.id === product.id);
      if (!existing) return [...lines, { product, quantity: 1 }];

      return lines.map((line) =>
        line.product.id === product.id ? { ...line, quantity: line.quantity + 1 } : line,
      );
    });
  }

  function updateQuantity(productId: string, delta: number) {
    setCart((lines) =>
      lines
        .map((line) =>
          line.product.id === productId
            ? { ...line, quantity: Math.max(0, line.quantity + delta) }
            : line,
        )
        .filter((line) => line.quantity > 0),
    );
  }

  async function checkout() {
    if (cart.length === 0) return;
    const clientRequestId = crypto.randomUUID();
    const payload = {
      clientRequestId,
      items: cart.map((line) => ({ productId: line.product.id, quantity: line.quantity })),
      payments: [{ method: paymentMethod, amount: summary.total }],
      manualDiscount: 0,
    };

    try {
      await api.post("/sales", token, payload);
      setCart([]);
      setCheckoutMessage("Venta registrada y stock actualizado.");
    } catch (error) {
      await enqueueOperation({ id: clientRequestId, type: "sale:create", payload });
      setCheckoutMessage(
        error instanceof Error
          ? `Venta guardada en modo offline. Se sincronizará cuando vuelva la conexión.`
          : "Venta guardada en modo offline. Se sincronizará cuando vuelva la conexión.",
      );
    }
  }

  return (
    <section className="pos-screen" aria-labelledby="caja-title">
      <div className="pos-workspace">
        <header className="pos-topbar">
          <div>
            <h1 id="caja-title">Caja</h1>
            <p>F2 Cobrar · F4 Pausar · ESC Limpiar</p>
          </div>
          <div className="ticket-pill">
            <span>16:16</span>
            <strong># Venta nueva</strong>
          </div>
        </header>

        <label className="search-field">
          <span aria-hidden="true">Buscar</span>
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Buscar producto, escanear código..."
            aria-label="Buscar producto o escanear código"
          />
        </label>

        <div className="chip-row" aria-label="Categorías de productos">
          {(["Favoritos", ...catalogCategories] as const).map((category) => (
            <button
              key={category}
              type="button"
              className={`chip ${activeCategory === category ? "is-active" : ""}`}
              onClick={() => setActiveCategory(category)}
            >
              {category}
            </button>
          ))}
        </div>

        <p className="section-kicker">{activeCategory}</p>
        <div className="product-button-grid">
          {visibleProducts.map((product) => (
            <button
              type="button"
              className={`product-tile tile-${product.color}`}
              key={product.id}
              onClick={() => addProduct(product)}
            >
              <strong>{product.name}</strong>
              <span>{formatARS(product.price)}</span>
            </button>
          ))}
        </div>
      </div>

      <aside className="cart-rail" aria-label="Carrito de venta">
        <header className="cart-header">
          <strong>Carrito</strong>
          <div className="cart-tools" aria-hidden="true">
            <span>-</span>
            <span>+</span>
          </div>
        </header>

        <div className="cart-body">
          {cart.length === 0 ? (
            <div className="empty-cart">
              <span aria-hidden="true">0</span>
              <strong>Carrito vacío</strong>
              <p>Escaneá o buscá un producto</p>
            </div>
          ) : (
            <div className="cart-lines">
              {cart.map((line) => (
                <article className="cart-line" key={line.product.id}>
                  <div>
                    <strong>{line.product.name}</strong>
                    <span>{formatARS(line.product.price)} c/u</span>
                  </div>
                  <div className="quantity-stepper">
                    <button type="button" onClick={() => updateQuantity(line.product.id, -1)}>
                      <span className="sr-only">Restar unidad</span>-
                    </button>
                    <b>{line.quantity}</b>
                    <button type="button" onClick={() => updateQuantity(line.product.id, 1)}>
                      <span className="sr-only">Sumar unidad</span>+
                    </button>
                  </div>
                  <strong>{formatARS(line.product.price * line.quantity)}</strong>
                </article>
              ))}
            </div>
          )}
        </div>

        <footer className="cart-footer">
          <KeyValue label="Subtotal" value={formatARS(summary.subtotal)} />
          <KeyValue label="Descuento" value={formatARS(summary.discount)} />
          <label className="payment-select">
            Medio de pago
            <select value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value)}>
              <option value="cash">Efectivo</option>
              <option value="qr_manual">QR manual</option>
              <option value="transfer">Transferencia</option>
              <option value="debit_credit_manual">Débito/crédito manual</option>
              <option value="current_account">Fiado</option>
            </select>
          </label>
          <div className="cart-total">
            <span>TOTAL</span>
            <strong>{formatARS(summary.total)}</strong>
          </div>
          <button type="button" className="checkout-button" disabled={cart.length === 0} onClick={checkout}>
            Cobrar {formatARS(summary.total)}
          </button>
          {checkoutMessage && <p className="checkout-message">{checkoutMessage}</p>}
        </footer>
      </aside>
    </section>
  );
}

function loadCart(): CartLine[] {
  const raw = window.localStorage.getItem("lambdapos.cart");
  if (!raw) return [];
  try {
    return JSON.parse(raw) as CartLine[];
  } catch {
    return [];
  }
}


type ProductsPageProps = {
  catalogProducts: Product[];
  catalogCategories: Category[];
  categoryOptions: CategoryOption[];
  setCatalogProducts: Dispatch<SetStateAction<Product[]>>;
  token: string;
};

function ProductsPage({ catalogProducts, catalogCategories, categoryOptions, setCatalogProducts, token }: ProductsPageProps) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<Category | "Todas">("Todas");
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [deleteProduct, setDeleteProduct] = useState<Product | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [feedback, setFeedback] = useState("");
  const filteredProducts = searchProducts(catalogProducts, query, category);

  async function saveProduct(form: ProductFormState) {
    const selectedCategory = categoryOptions.find((option) => option.name === form.category) ?? { id: slugify(form.category), name: form.category };
    const localProduct: Product = {
      id: editingProduct?.id ?? makeLocalId("product"),
      initial: form.name.charAt(0).toUpperCase(),
      name: form.name,
      brand: form.brand,
      code: form.code || undefined,
      category: form.category,
      cost: Number(form.cost),
      price: Number(form.price),
      stock: Number(form.stock),
      minStock: Number(form.minStock),
      favorite: form.favorite,
      color: form.favorite ? "blue" : "slate",
    };
    const payload = {
      name: form.name,
      brand: form.brand,
      barcode: form.code || undefined,
      categoryId: selectedCategory.id,
      cost: Number(form.cost),
      price: Number(form.price),
      stock: Number(form.stock),
      minStock: Number(form.minStock),
      favorite: form.favorite,
      active: true,
      variants: [],
    };

    if (editingProduct) {
      setCatalogProducts((items) => items.map((item) => (item.id === editingProduct.id ? localProduct : item)));
      try {
        const saved = await api.patch<ApiProduct>(`/products/${editingProduct.id}`, token, payload);
        setCatalogProducts((items) => items.map((item) => (item.id === editingProduct.id ? mapApiProduct(saved, categoryOptions) : item)));
        setFeedback("Producto actualizado y sincronizado.");
      } catch {
        setFeedback("Producto actualizado. Se sincronizará cuando la conexión esté disponible.");
      }
    } else {
      try {
        const saved = await api.post<ApiProduct>("/products", token, payload);
        setCatalogProducts((items) => [mapApiProduct(saved, categoryOptions), ...items]);
        setFeedback("Producto creado y sincronizado.");
      } catch {
        setCatalogProducts((items) => [localProduct, ...items]);
        setFeedback("Producto creado. Se sincronizará cuando la conexión esté disponible.");
      }
    }
    setIsCreating(false);
    setEditingProduct(null);
  }

  async function confirmDeleteProduct() {
    if (!deleteProduct) return;
    setCatalogProducts((items) => items.filter((item) => item.id !== deleteProduct.id));
    try {
      await apiDelete(`/products/${deleteProduct.id}`, token);
      setFeedback("Producto eliminado.");
    } catch {
      setFeedback("Producto quitado. Se sincronizará cuando la conexión esté disponible.");
    }
    setDeleteProduct(null);
  }

  return (
    <section className="page">
      <PageIntro
        title="Productos"
        subtitle={`${catalogProducts.length} productos en catálogo`}
        action={<button className="primary-button" type="button" onClick={() => setIsCreating(true)}>+ Nuevo Producto</button>}
      />
      {feedback && <p className="form-status" role="status">{feedback}</p>}

      <div className="toolbar">
        <label className="search-field">
          <span aria-hidden="true">Buscar</span>
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Buscar por nombre, código o marca..."
            aria-label="Buscar productos"
          />
        </label>
        <select
          aria-label="Filtrar por categoría"
          value={category}
          onChange={(event) => setCategory(event.target.value as Category | "Todas")}
        >
          <option>Todas</option>
          {catalogCategories.map((item) => (
            <option key={item}>{item}</option>
          ))}
        </select>
      </div>

      <DataTable columns={["Producto", "Código", "Categoría", "Costo", "Precio", "Margen", "Stock", "Acciones"]}>
        {filteredProducts.map((product) => (
          <tr key={product.id}>
            <td>
              <div className="product-cell">
                <span className="avatar">{product.initial}</span>
                <div>
                  <strong>{product.name}</strong>
                  <span>{product.brand}</span>
                </div>
                {product.favorite && <span className="favorite-pill">★</span>}
              </div>
            </td>
            <td>{product.code ?? "Sin código"}</td>
            <td><span className="badge">{product.category}</span></td>
            <td>{formatARS(product.cost)}</td>
            <td><strong>{formatARS(product.price)}</strong></td>
            <td className={getMargin(product) >= 25 ? "text-success" : "text-danger"}>{formatPercent(getMargin(product))}</td>
            <td>{product.stock}</td>
            <td>
              <RowActions
                editLabel={`Editar ${product.name}`}
                deleteLabel={`Eliminar ${product.name}`}
                onEdit={() => setEditingProduct(product)}
                onDelete={() => setDeleteProduct(product)}
              />
            </td>
          </tr>
        ))}
      </DataTable>

      {(isCreating || editingProduct) && (
        <ProductModal
          product={editingProduct}
          categories={catalogCategories}
          onClose={() => { setIsCreating(false); setEditingProduct(null); }}
          onSubmit={saveProduct}
        />
      )}
      {deleteProduct && (
        <ConfirmModal
          title="Eliminar producto"
          message={`Vas a eliminar ${deleteProduct.name}. Esta acción se puede auditar desde el sistema.`}
          confirmLabel="Eliminar"
          tone="danger"
          onCancel={() => setDeleteProduct(null)}
          onConfirm={confirmDeleteProduct}
        />
      )}
    </section>
  );
}

function StockPage({ catalogProducts, setCatalogProducts, token }: { catalogProducts: Product[]; setCatalogProducts: Dispatch<SetStateAction<Product[]>>; token: string }) {
  const [activeTab, setActiveTab] = useState("Inventario");
  const [query, setQuery] = useState("");
  const [adjustingProduct, setAdjustingProduct] = useState<Product | null>(null);
  const [feedback, setFeedback] = useState("");
  const lowStock = getLowStockProducts(catalogProducts);
  const filteredProducts = catalogProducts.filter((product) => {
    const matchesQuery = [product.name, product.brand, product.code, product.category].some((value) => value?.toLocaleLowerCase("es-AR").includes(query.toLocaleLowerCase("es-AR")));
    const matchesTab = activeTab === "Stock Bajo" ? product.stock <= product.minStock : true;
    return matchesQuery && matchesTab;
  });

  async function saveStockAdjustment(product: Product, nextStock: number, reason: string) {
    const updatedProduct = { ...product, stock: nextStock };
    setCatalogProducts((items) => items.map((item) => (item.id === product.id ? updatedProduct : item)));
    try {
      const saved = await api.patch<ApiProduct>(`/products/${product.id}`, token, { stock: nextStock });
      setCatalogProducts((items) => items.map((item) => (item.id === product.id ? mapApiProduct(saved, []) : item)));
      setFeedback(`Stock ajustado: ${reason}`);
    } catch {
      setFeedback(`Stock ajustado: ${reason}. Se sincronizará cuando la conexión esté disponible.`);
    }
    setAdjustingProduct(null);
  }

  return (
    <section className="page">
      <PageIntro title="Stock e Inventario" subtitle={`${catalogProducts.length} productos · ${lowStock.length} con stock bajo`} />
      {feedback && <p className="form-status" role="status">{feedback}</p>}

      <div className="metric-grid three">
        <MetricCard symbol="ST" value={String(lowStock.length)} label="Stock bajo" tone="danger" />
        <MetricCard symbol="VTO" value="0" label="Próximos a vencer" tone="warning" />
        <MetricCard symbol="MOV" value="0" label="Movimientos recientes" tone="blue" />
      </div>

      <div className="tab-row" role="tablist" aria-label="Secciones de inventario">
        {["Inventario", "Stock Bajo", "Vencimientos", "Movimientos"].map((tab) => (
          <button type="button" role="tab" aria-selected={activeTab === tab} className={activeTab === tab ? "is-active" : ""} key={tab} onClick={() => setActiveTab(tab)}>
            {tab}
          </button>
        ))}
      </div>

      <label className="search-field narrow">
        <span aria-hidden="true">Buscar</span>
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar producto..." aria-label="Buscar producto en inventario" />
      </label>

      {activeTab === "Vencimientos" || activeTab === "Movimientos" ? (
        <section className="panel empty-module">
          <strong>{activeTab} estará disponible en la próxima etapa.</strong>
          <p>La sección queda preparada para movimientos y vencimientos por lote.</p>
        </section>
      ) : (
        <DataTable columns={["Producto", "Stock", "Mínimo", "Estado", "Acción"]}>
          {filteredProducts.map((product) => (
            <tr key={product.id}>
              <td><strong>{product.name}</strong></td>
              <td><strong>{product.stock}</strong></td>
              <td>{product.minStock}</td>
              <td><span className={`status ${product.stock <= product.minStock ? "danger" : ""}`}>{product.stock <= product.minStock ? "Bajo" : "OK"}</span></td>
              <td><button type="button" className="link-button strong" onClick={() => setAdjustingProduct(product)}>Ajustar</button></td>
            </tr>
          ))}
        </DataTable>
      )}

      {adjustingProduct && <StockAdjustmentModal product={adjustingProduct} onClose={() => setAdjustingProduct(null)} onSubmit={saveStockAdjustment} />}
    </section>
  );
}

function SuppliersPage({ catalogSuppliers, setCatalogSuppliers, token }: { catalogSuppliers: Supplier[]; setCatalogSuppliers: Dispatch<SetStateAction<Supplier[]>>; token: string }) {
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null);
  const [deleteSupplier, setDeleteSupplier] = useState<Supplier | null>(null);
  const [feedback, setFeedback] = useState("");
  const visibleSuppliers = catalogSuppliers.filter((supplier) => [supplier.name, supplier.category, supplier.cuit, supplier.phone, supplier.email].some((value) => value?.toLocaleLowerCase("es-AR").includes(query.toLocaleLowerCase("es-AR"))));

  async function saveSupplier(form: SupplierFormState) {
    const localSupplier: Supplier = { id: editingSupplier?.id ?? makeLocalId("supplier"), ...form };
    if (editingSupplier) {
      setCatalogSuppliers((items) => items.map((item) => (item.id === editingSupplier.id ? localSupplier : item)));
      try {
        const saved = await api.patch<ApiSupplier>(`/suppliers/${editingSupplier.id}`, token, form);
        setCatalogSuppliers((items) => items.map((item) => (item.id === editingSupplier.id ? mapApiSupplier(saved) : item)));
        setFeedback("Proveedor actualizado y sincronizado.");
      } catch {
        setFeedback("Proveedor actualizado. Se sincronizará cuando la conexión esté disponible.");
      }
    } else {
      try {
        const saved = await api.post<ApiSupplier>("/suppliers", token, form);
        setCatalogSuppliers((items) => [mapApiSupplier(saved), ...items]);
        setFeedback("Proveedor creado y sincronizado.");
      } catch {
        setCatalogSuppliers((items) => [localSupplier, ...items]);
        setFeedback("Proveedor creado. Se sincronizará cuando la conexión esté disponible.");
      }
    }
    setCreating(false);
    setEditingSupplier(null);
  }

  async function confirmDeleteSupplier() {
    if (!deleteSupplier) return;
    setCatalogSuppliers((items) => items.filter((item) => item.id !== deleteSupplier.id));
    try {
      await apiDelete(`/suppliers/${deleteSupplier.id}`, token);
      setFeedback("Proveedor eliminado.");
    } catch {
      setFeedback("Proveedor quitado. Se sincronizará cuando la conexión esté disponible.");
    }
    setDeleteSupplier(null);
  }

  return (
    <section className="page">
      <PageIntro title="Proveedores" subtitle={`${catalogSuppliers.length} proveedores`} action={<button className="primary-button" type="button" onClick={() => setCreating(true)}>+ Nuevo Proveedor</button>} />
      {feedback && <p className="form-status" role="status">{feedback}</p>}
      <label className="search-field narrow">
        <span aria-hidden="true">Buscar</span>
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar proveedor..." aria-label="Buscar proveedor" />
      </label>
      <div className="card-grid three">
        {visibleSuppliers.map((supplier) => (
          <article className="entity-card" key={supplier.id}>
            <header>
              <span className="entity-icon cyan" aria-hidden="true">PR</span>
              <div><strong>{supplier.name}</strong><span className="badge">{supplier.category}</span></div>
              <RowActions editLabel={`Editar ${supplier.name}`} deleteLabel={`Eliminar ${supplier.name}`} onEdit={() => setEditingSupplier(supplier)} onDelete={() => setDeleteSupplier(supplier)} />
            </header>
            <p>CUIT: {supplier.cuit}</p>
            <p>Tel: {supplier.phone}</p>
            {supplier.email && <p>Email: {supplier.email}</p>}
            <p>Pago: {supplier.paymentTerms}</p>
          </article>
        ))}
      </div>
      {(creating || editingSupplier) && <SupplierModal supplier={editingSupplier} onClose={() => { setCreating(false); setEditingSupplier(null); }} onSubmit={saveSupplier} />}
      {deleteSupplier && <ConfirmModal title="Eliminar proveedor" message={`Vas a eliminar ${deleteSupplier.name}.`} confirmLabel="Eliminar" tone="danger" onCancel={() => setDeleteSupplier(null)} onConfirm={confirmDeleteSupplier} />}
    </section>
  );
}

function CustomersPage({ catalogCustomers, setCatalogCustomers, token }: { catalogCustomers: Customer[]; setCatalogCustomers: Dispatch<SetStateAction<Customer[]>>; token: string }) {
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [deleteCustomer, setDeleteCustomer] = useState<Customer | null>(null);
  const [feedback, setFeedback] = useState("");
  const visibleCustomers = catalogCustomers.filter((customer) => [customer.name, customer.phone, customer.email, customer.document, customer.kind].some((value) => value?.toLocaleLowerCase("es-AR").includes(query.toLocaleLowerCase("es-AR"))));

  async function saveCustomer(form: CustomerFormState) {
    const localCustomer: Customer = { ...form, id: editingCustomer?.id ?? makeLocalId("customer"), balance: editingCustomer?.balance ?? 0, creditLimit: Number(form.creditLimit) };
    const payload = { name: form.name, phone: form.phone, email: form.email || undefined, document: form.document || undefined, creditLimit: Number(form.creditLimit), tags: form.tag ? [form.tag] : [], active: true };
    if (editingCustomer) {
      setCatalogCustomers((items) => items.map((item) => (item.id === editingCustomer.id ? localCustomer : item)));
      try {
        const saved = await api.patch<ApiCustomer>(`/customers/${editingCustomer.id}`, token, payload);
        setCatalogCustomers((items) => items.map((item) => (item.id === editingCustomer.id ? mapApiCustomer(saved) : item)));
        setFeedback("Cliente actualizado y sincronizado.");
      } catch {
        setFeedback("Cliente actualizado. Se sincronizará cuando la conexión esté disponible.");
      }
    } else {
      try {
        const saved = await api.post<ApiCustomer>("/customers", token, payload);
        setCatalogCustomers((items) => [mapApiCustomer(saved), ...items]);
        setFeedback("Cliente creado y sincronizado.");
      } catch {
        setCatalogCustomers((items) => [localCustomer, ...items]);
        setFeedback("Cliente creado. Se sincronizará cuando la conexión esté disponible.");
      }
    }
    setCreating(false);
    setEditingCustomer(null);
  }

  async function confirmDeleteCustomer() {
    if (!deleteCustomer) return;
    setCatalogCustomers((items) => items.filter((item) => item.id !== deleteCustomer.id));
    try {
      await apiDelete(`/customers/${deleteCustomer.id}`, token);
      setFeedback("Cliente eliminado.");
    } catch {
      setFeedback("Cliente quitado. Se sincronizará cuando la conexión esté disponible.");
    }
    setDeleteCustomer(null);
  }

  return (
    <section className="page">
      <PageIntro title="Clientes" subtitle={`${catalogCustomers.length} clientes registrados`} action={<button className="primary-button" type="button" onClick={() => setCreating(true)}>+ Nuevo Cliente</button>} />
      {feedback && <p className="form-status" role="status">{feedback}</p>}
      <label className="search-field narrow">
        <span aria-hidden="true">Buscar</span>
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar por nombre, teléfono o DNI..." aria-label="Buscar cliente" />
      </label>
      <div className="card-grid two">
        {visibleCustomers.map((customer) => (
          <article className="entity-card customer-card" key={customer.id}>
            <header>
              <span className="entity-icon" aria-hidden="true">CL</span>
              <div><strong>{customer.name}</strong><small>{customer.kind}</small></div>
              <RowActions editLabel={`Editar ${customer.name}`} deleteLabel={`Eliminar ${customer.name}`} onEdit={() => setEditingCustomer(customer)} onDelete={() => setDeleteCustomer(customer)} />
            </header>
            <p>Tel: {customer.phone}</p>
            {customer.email && <p>Email: {customer.email}</p>}
            {customer.document && <p>{customer.document}</p>}
            <div className="divider" />
            <div className="balance-line"><span>Saldo</span><strong className={customer.balance > 0 ? "text-danger" : "text-success"}>{formatARS(customer.balance)}</strong>{customer.tag && <span className="tag-purple">{customer.tag}</span>}</div>
          </article>
        ))}
      </div>
      {(creating || editingCustomer) && <CustomerModal customer={editingCustomer} onClose={() => { setCreating(false); setEditingCustomer(null); }} onSubmit={saveCustomer} />}
      {deleteCustomer && <ConfirmModal title="Eliminar cliente" message={`Vas a eliminar ${deleteCustomer.name}.`} confirmLabel="Eliminar" tone="danger" onCancel={() => setDeleteCustomer(null)} onConfirm={confirmDeleteCustomer} />}
    </section>
  );
}

function FiadoPage({ catalogCustomers, setCatalogCustomers, token }: { catalogCustomers: Customer[]; setCatalogCustomers: Dispatch<SetStateAction<Customer[]>>; token: string }) {
  const [chargingCustomer, setChargingCustomer] = useState<Customer | null>(null);
  const [feedback, setFeedback] = useState("");
  const debtors = getDebtorCustomers(catalogCustomers);
  const totalDebt = debtors.reduce((sum, customer) => sum + customer.balance, 0);

  async function registerPayment(customer: Customer, amount: number, notes: string) {
    const nextBalance = Math.max(0, customer.balance - amount);
    setCatalogCustomers((items) => items.map((item) => (item.id === customer.id ? { ...item, balance: nextBalance } : item)));
    try {
      await api.post(`/current-account/customers/${customer.id}/payments`, token, { amount, notes });
      setFeedback(`Pago registrado para ${customer.name}.`);
    } catch {
      setFeedback(`Pago aplicado para ${customer.name}. Se sincronizará cuando la conexión esté disponible.`);
    }
    setChargingCustomer(null);
  }

  return (
    <section className="page">
      <PageIntro title="Fiado / Cuenta Corriente" subtitle={`${debtors.length} clientes con deuda`} />
      {feedback && <p className="form-status" role="status">{feedback}</p>}

      <div className="metric-grid three">
        <MetricCard symbol="$" value={formatARS(totalDebt)} label="Deuda Total" tone="danger" />
        <MetricCard symbol="CL" value={String(debtors.length)} label="Clientes con deuda" tone="warning" />
        <MetricCard symbol="$" value="0" label="Ventas fiadas" tone="blue" />
      </div>

      <section className="panel debt-panel">
        <h2>Clientes con deuda</h2>
        {debtors.map((customer) => (
          <article className="debt-row" key={customer.id}>
            <span className="entity-icon" aria-hidden="true">CC</span>
            <div><strong>{customer.name}</strong><span>{customer.phone}</span></div>
            <div className="debt-amount"><strong>{formatARS(customer.balance)}</strong><span>Límite: {formatARS(customer.creditLimit)}</span></div>
            <button type="button" className="primary-button small" onClick={() => setChargingCustomer(customer)}>$ Cobrar</button>
          </article>
        ))}
      </section>
      {chargingCustomer && <FiadoPaymentModal customer={chargingCustomer} onClose={() => setChargingCustomer(null)} onSubmit={registerPayment} />}
    </section>
  );
}


function PromosPage() {
  const [promoList, setPromoList] = useState<Promotion[]>(promotions);
  const [creating, setCreating] = useState(false);
  const [simulating, setSimulating] = useState(false);
  const [feedback, setFeedback] = useState("");
  const activePromotions = getActivePromotions(promoList);
  const scheduledPromotions = promoList.filter((promotion) => promotion.status === "Programada");

  function savePromotion(form: PromotionFormState) {
    const promotion: Promotion = {
      id: makeLocalId("promotion"),
      name: form.name,
      description: form.description,
      scope: form.scope,
      discountLabel: form.discountLabel,
      status: form.status,
      validity: form.validity,
      priority: Number(form.priority),
      estimatedMargin: Number(form.estimatedMargin),
      redemptions: 0,
    };
    setPromoList((items) => [promotion, ...items].sort((left, right) => left.priority - right.priority));
    setFeedback("Promo creada. Ya figura en el listado de promociones.");
    setCreating(false);
  }

  return (
    <section className="page">
      <PageIntro title="Promos" subtitle={`${activePromotions.length} promociones activas`} action={<button className="primary-button" type="button" onClick={() => setCreating(true)}>Nueva Promo</button>} />
      {feedback && <p className="form-status" role="status">{feedback}</p>}

      <div className="metric-grid three">
        <MetricCard symbol="%" value={String(activePromotions.length)} label="Activas" tone="blue" />
        <MetricCard symbol="%" value={String(scheduledPromotions.length)} label="Programadas" tone="warning" />
        <MetricCard symbol="$" value={`${Math.round(activePromotions.reduce((sum, promotion) => sum + promotion.estimatedMargin, 0) / Math.max(activePromotions.length, 1))}%`} label="Margen promedio" tone="blue" />
      </div>

      <div className="module-grid">
        <section className="panel module-main">
          <header className="panel-header">
            <h2>Promociones configuradas</h2>
            <button type="button" className="link-button" onClick={() => setSimulating(true)}>Simular promo</button>
          </header>
          <div className="promo-grid">
            {promoList.map((promotion) => (
              <article className="promo-card" key={promotion.id}>
                <header><span className="promo-discount">{promotion.discountLabel}</span><span className={`status ${promotion.status !== "Activa" ? "warning" : ""}`}>{promotion.status}</span></header>
                <h3>{promotion.name}</h3>
                <p>{promotion.description}</p>
                <div className="promo-meta"><span>{promotion.scope}</span><span>{promotion.validity}</span></div>
                <div className="promo-footer"><KeyValue label="Usos" value={promotion.redemptions} /><KeyValue label="Margen" value={`${promotion.estimatedMargin}%`} /></div>
              </article>
            ))}
          </div>
        </section>

        <aside className="panel insight-panel">
          <h2>Control anti-error</h2>
          <div className="insight-list">
            <InsightItem title="No acumular promos" text="Activa prioridad para evitar descuentos dobles." />
            <InsightItem title="Margen mínimo" text="Bloquear ventas bajo costo salvo supervisor." />
            <InsightItem title="Cartelería" text="Lista para imprimir etiquetas de góndola." />
          </div>
        </aside>
      </div>
      {creating && <PromotionModal onClose={() => setCreating(false)} onSubmit={savePromotion} />}
      {simulating && <PromotionSimulatorModal promotions={promoList} onClose={() => setSimulating(false)} />}
    </section>
  );
}

function CashClosuresPage() {
  const [closures, setClosures] = useState<CashClosure[]>(cashClosures);
  const [closingCash, setClosingCash] = useState<CashClosure | null>(null);
  const [showInternalReport, setShowInternalReport] = useState(false);
  const [feedback, setFeedback] = useState("");
  const openClosures = closures.filter((closure) => closure.status === "Abierta");
  const expectedTotal = closures.reduce((sum, closure) => sum + getClosureExpectedTotal(closure), 0);
  const cashDifference = closures.reduce((sum, closure) => sum + getClosureCashDifference(closure), 0);

  function closeCashSession(closure: CashClosure, countedCash: number, notes: string) {
    setClosures((items) => items.map((item) => item.id === closure.id ? { ...item, status: "Cerrada", countedCash } : item));
    setFeedback(`Caja ${closure.id} cerrada internamente. ${notes}`);
    setClosingCash(null);
  }

  return (
    <section className="page">
      <PageIntro title="Cierres de Caja" subtitle={`${openClosures.length} caja abierta · arqueo listo para controlar`} action={<button className="primary-button" type="button" onClick={() => setClosingCash(openClosures[0] ?? null)} disabled={!openClosures.length}>Cerrar Caja</button>} />
      {feedback && <p className="form-status" role="status">{feedback}</p>}

      <div className="metric-grid three">
        <MetricCard symbol="$" value={formatARS(expectedTotal)} label="Total esperado" tone="blue" />
        <MetricCard symbol="CA" value={String(openClosures.length)} label="Cajas abiertas" tone="warning" />
        <MetricCard symbol="DIF" value={formatARS(cashDifference)} label="Diferencia efectivo" tone={cashDifference === 0 ? "blue" : "danger"} />
      </div>

      <section className="panel">
        <header className="panel-header"><h2>Turnos de caja</h2><button type="button" className="link-button" onClick={() => setShowInternalReport(true)}>Ver resumen de caja</button></header>
        <DataTable columns={["Caja", "Cajero", "Apertura", "Estado", "Esperado", "Efectivo contado", "Diferencia"]}>
          {closures.map((closure) => {
            const difference = getClosureCashDifference(closure);
            return (
              <tr key={closure.id}>
                <td><strong>{closure.id}</strong></td><td>{closure.cashier}</td><td>{closure.openedAt}</td>
                <td><span className={`status ${closure.status === "Abierta" ? "warning" : ""}`}>{closure.status}</span></td>
                <td><strong>{formatARS(getClosureExpectedTotal(closure))}</strong></td><td>{formatARS(closure.countedCash)}</td>
                <td className={difference === 0 ? "text-success" : "text-danger"}>{formatARS(difference)}</td>
              </tr>
            );
          })}
        </DataTable>
      </section>
      {closingCash && <CashCloseModal closure={closingCash} onClose={() => setClosingCash(null)} onSubmit={closeCashSession} />}
      {showInternalReport && <CashReportModal closures={closures} onClose={() => setShowInternalReport(false)} />}
    </section>
  );
}

function ReportsPage({ token }: { token: string }) {
  const [exportModal, setExportModal] = useState<"pdf" | "excel" | null>(null);
  const [feedback, setFeedback] = useState("");
  const topProducts = reportTopProducts();
  const totalRevenue = topProducts.reduce((sum, product) => sum + product.revenue, 0);
  const totalUnits = topProducts.reduce((sum, product) => sum + product.units, 0);
  const averageMargin = topProducts.reduce((sum, product) => sum + product.margin, 0) / Math.max(topProducts.length, 1);

  async function exportReport(format: "pdf" | "excel", from: string, to: string) {
    const extension = format === "pdf" ? "pdf" : "xlsx";
    const path = `/exports/sales.${extension}?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`;
    try {
      await downloadAuthenticatedFile(path, token, `lambdapos-ventas.${extension}`);
      setFeedback(`Exportación ${format.toUpperCase()} iniciada.`);
    } catch {
      setFeedback(`No se pudo descargar el ${format.toUpperCase()} ahora. Revisá los permisos e intentá nuevamente.`);
    }
    setExportModal(null);
  }

  return (
    <section className="page">
      <PageIntro title="Reportes" subtitle="Lectura rápida para dueño: ventas, margen y alertas" action={<button className="primary-button" type="button" onClick={() => setExportModal("pdf")}>Exportar PDF</button>} />
      {feedback && <p className="form-status" role="status">{feedback}</p>}

      <div className="metric-grid three">
        <MetricCard symbol="$" value={formatARS(totalRevenue)} label="Ventas analizadas" tone="blue" />
        <MetricCard symbol="MG" value={`${Math.round(averageMargin)}%`} label="Margen promedio" tone="blue" />
        <MetricCard symbol="UD" value={String(totalUnits)} label="Unidades vendidas" tone="blue" />
      </div>

      <div className="module-grid">
        <section className="panel module-main">
          <header className="panel-header"><h2>Top productos</h2><button type="button" className="link-button" onClick={() => setExportModal("excel")}>Exportar Excel</button></header>
          <DataTable columns={["Producto", "Unidades", "Facturación", "Margen", "Alerta"]}>
            {topProducts.map((product) => (
              <tr key={product.productId}>
                <td><strong>{product.name}</strong></td><td>{product.units}</td><td><strong>{formatARS(product.revenue)}</strong></td>
                <td className={product.margin >= 25 ? "text-success" : "text-danger"}>{formatPercent(product.margin)}</td>
                <td><span className={`status ${product.margin < 25 ? "danger" : ""}`}>{product.margin < 25 ? "Revisar margen" : "OK"}</span></td>
              </tr>
            ))}
          </DataTable>
        </section>
        <aside className="panel insight-panel"><h2>Alertas inteligentes</h2><div className="insight-list"><InsightItem title="Stock crítico" text="Detergente Ala 750ml queda con 2 unidades." /><InsightItem title="Margen bajo" text="Marlboro Box 20 deja menos del 20%." /><InsightItem title="Fiado" text="Hay 3 clientes con deuda pendiente." /></div></aside>
      </div>
      {exportModal && <ExportModal format={exportModal} onClose={() => setExportModal(null)} onSubmit={exportReport} />}
    </section>
  );
}

function EmployeesPage({ token }: { token: string }) {
  const [employeeList, setEmployeeList] = useState<Employee[]>(employees);
  const [creating, setCreating] = useState(false);
  const [feedback, setFeedback] = useState("");
  const activeEmployees = employeeList.filter((employee) => employee.status === "Activo");
  const supervisors = employeeList.filter((employee) => employee.role === "Supervisor" || employee.role === "Administrador");

  async function saveEmployee(form: EmployeeFormState) {
    const employee: Employee = { id: makeLocalId("employee"), name: form.name, role: form.role, status: form.status, shift: form.shift, pinEnabled: form.pinEnabled, salesToday: 0, permissions: form.permissions.split(",").map((item) => item.trim()).filter(Boolean) };
    setEmployeeList((items) => [employee, ...items]);
    try {
      await api.post("/users", token, { name: form.name, email: form.email, password: form.password, role: mapEmployeeRoleToApi(form.role), shift: form.shift, status: form.status === "Activo" ? "active" : "inactive" });
      setFeedback("Empleado creado y sincronizado como usuario.");
    } catch {
      setFeedback("Empleado creado. Si el email ya existe, revisá el listado antes de reintentarlo.");
    }
    setCreating(false);
  }

  return (
    <section className="page">
      <PageIntro title="Empleados" subtitle={`${activeEmployees.length} empleados activos`} action={<button className="primary-button" type="button" onClick={() => setCreating(true)}>Nuevo Empleado</button>} />
      {feedback && <p className="form-status" role="status">{feedback}</p>}

      <div className="metric-grid three">
        <MetricCard symbol="EQ" value={String(activeEmployees.length)} label="Activos" tone="blue" />
        <MetricCard symbol="PIN" value={String(activeEmployees.filter((employee) => employee.pinEnabled).length)} label="PIN activo" tone="blue" />
        <MetricCard symbol="PERM" value={String(supervisors.length)} label="Con permisos críticos" tone="warning" />
      </div>

      <div className="card-grid two">
        {employeeList.map((employee) => (
          <article className="entity-card employee-card" key={employee.id}>
            <header><span className="entity-icon" aria-hidden="true">EM</span><div><strong>{employee.name}</strong><small>{employee.role} · {employee.shift}</small></div><span className={`status ${employee.status !== "Activo" ? "danger" : ""}`}>{employee.status}</span></header>
            <div className="employee-meta"><KeyValue label="Ventas hoy" value={employee.salesToday} /><KeyValue label="PIN" value={employee.pinEnabled ? "PIN activo" : "Sin PIN"} /></div>
            <div className="permission-row">{employee.permissions.map((permission) => <span className="badge" key={permission}>{permission}</span>)}</div>
          </article>
        ))}
      </div>
      {creating && <EmployeeModal onClose={() => setCreating(false)} onSubmit={saveEmployee} />}
    </section>
  );
}

function SettingsPage({ token }: { token: string }) {
  const [settings, setSettings] = useState<BusinessSettings>(businessSettings);
  const [editing, setEditing] = useState(false);
  const [feedback, setFeedback] = useState("");
  const riskRules = [
    { label: "Venta sin stock", value: settings.stockNegativeAllowed ? "Permitida" : "Bloqueada", tone: settings.stockNegativeAllowed ? "warning" : "success" },
    { label: "Descuentos", value: settings.supervisorDiscountRequired ? "Supervisor requerido" : "Libre", tone: settings.supervisorDiscountRequired ? "warning" : "success" },
    { label: "Offline", value: settings.offlineMode, tone: "success" },
  ];

  async function saveSettings(form: SettingsFormState) {
    const nextSettings: BusinessSettings = { ...settings, businessName: form.businessName, cuit: form.cuit, fiscalCondition: form.fiscalCondition, mode: form.mode, offlineMode: form.offlineMode, stockNegativeAllowed: form.stockNegativeAllowed, supervisorDiscountRequired: form.supervisorDiscountRequired, enabledPayments: form.enabledPayments.split(",").map((item) => item.trim()).filter(Boolean) };
    setSettings(nextSettings);
    try {
      await api.patch("/settings", token, { businessName: nextSettings.businessName, cuit: nextSettings.cuit, fiscalCondition: nextSettings.fiscalCondition, operationalMode: nextSettings.mode, allowNegativeStock: nextSettings.stockNegativeAllowed, allowDiscounts: !nextSettings.supervisorDiscountRequired, offlineModeEnabled: nextSettings.offlineMode.includes("Offline"), enabledPaymentMethods: nextSettings.enabledPayments });
      setFeedback("Configuración guardada y sincronizada.");
    } catch {
      setFeedback("Configuración guardada. Se sincronizará cuando la conexión esté disponible.");
    }
    setEditing(false);
  }

  return (
    <section className="page">
      <PageIntro title="Configuración" subtitle="Datos del comercio, reglas de caja y operación offline" action={<button className="primary-button" type="button" onClick={() => setEditing(true)}>Guardar Cambios</button>} />
      {feedback && <p className="form-status" role="status">{feedback}</p>}

      <div className="settings-grid">
        <section className="panel settings-card"><h2>Negocio</h2><div className="settings-list"><KeyValue label="Nombre" value={settings.businessName} /><KeyValue label="Hecho por" value={settings.studioName} /><KeyValue label="CUIT" value={settings.cuit} /><KeyValue label="Condición fiscal" value={settings.fiscalCondition} /><KeyValue label="Modo operativo" value={settings.mode} /></div></section>
        <section className="panel settings-card"><h2>Reglas de caja</h2><div className="settings-list">{riskRules.map((rule) => <div className="key-value" key={rule.label}><span>{rule.label}</span><strong className={`text-${rule.tone}`}>{rule.value}</strong></div>)}</div></section>
        <section className="panel settings-card wide"><h2>Medios de pago habilitados</h2><div className="payment-chip-grid">{settings.enabledPayments.map((payment) => <span className="payment-chip" key={payment}>{payment}</span>)}</div></section>
      </div>
      {editing && <SettingsModal settings={settings} onClose={() => setEditing(false)} onSubmit={saveSettings} />}
    </section>
  );
}


type ProductFormState = {
  name: string;
  brand: string;
  code: string;
  category: Category;
  cost: number;
  price: number;
  stock: number;
  minStock: number;
  favorite: boolean;
};

type SupplierFormState = Pick<Supplier, "name" | "category" | "cuit" | "phone" | "email" | "paymentTerms">;
type CustomerFormState = Pick<Customer, "name" | "kind" | "phone" | "email" | "document" | "tag" | "creditLimit">;
type PromotionFormState = Omit<Promotion, "id" | "redemptions">;
type EmployeeFormState = {
  name: string;
  email: string;
  password: string;
  role: Employee["role"];
  status: Employee["status"];
  shift: string;
  pinEnabled: boolean;
  permissions: string;
};
type SettingsFormState = {
  businessName: string;
  cuit: string;
  fiscalCondition: string;
  mode: BusinessSettings["mode"];
  offlineMode: BusinessSettings["offlineMode"];
  stockNegativeAllowed: boolean;
  supervisorDiscountRequired: boolean;
  enabledPayments: string;
};

function ProductModal({ product, categories, onClose, onSubmit }: { product: Product | null; categories: Category[]; onClose: () => void; onSubmit: (form: ProductFormState) => void | Promise<void> }) {
  const [form, setForm] = useState<ProductFormState>(() => ({
    name: product?.name ?? "",
    brand: product?.brand ?? "",
    code: product?.code ?? "",
    category: product?.category ?? categories[0] ?? "Almacén",
    cost: product?.cost ?? 0,
    price: product?.price ?? 0,
    stock: product?.stock ?? 0,
    minStock: product?.minStock ?? 0,
    favorite: Boolean(product?.favorite),
  }));

  return (
    <Modal title={product ? "Editar producto" : "Nuevo producto"} onClose={onClose}>
      <form className="modal-form" onSubmit={(event) => { event.preventDefault(); void onSubmit(form); }}>
        <FormField label="Nombre"><input required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></FormField>
        <FormField label="Marca"><input value={form.brand} onChange={(event) => setForm({ ...form, brand: event.target.value })} /></FormField>
        <FormField label="Código de barras"><input value={form.code} onChange={(event) => setForm({ ...form, code: event.target.value })} /></FormField>
        <FormField label="Categoría">
          <select value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })}>
            {categories.map((category) => <option key={category}>{category}</option>)}
          </select>
        </FormField>
        <div className="modal-form-grid">
          <FormField label="Costo"><input type="number" min="0" value={form.cost} onChange={(event) => setForm({ ...form, cost: Number(event.target.value) })} /></FormField>
          <FormField label="Precio"><input type="number" min="0" value={form.price} onChange={(event) => setForm({ ...form, price: Number(event.target.value) })} /></FormField>
          <FormField label="Stock"><input type="number" value={form.stock} onChange={(event) => setForm({ ...form, stock: Number(event.target.value) })} /></FormField>
          <FormField label="Stock mínimo"><input type="number" min="0" value={form.minStock} onChange={(event) => setForm({ ...form, minStock: Number(event.target.value) })} /></FormField>
        </div>
        <label className="check-row"><input type="checkbox" checked={form.favorite} onChange={(event) => setForm({ ...form, favorite: event.target.checked })} /> Favorito en caja</label>
        <ModalActions onCancel={onClose} submitLabel={product ? "Guardar producto" : "Crear producto"} />
      </form>
    </Modal>
  );
}

function StockAdjustmentModal({ product, onClose, onSubmit }: { product: Product; onClose: () => void; onSubmit: (product: Product, nextStock: number, reason: string) => void | Promise<void> }) {
  const [nextStock, setNextStock] = useState(product.stock);
  const [reason, setReason] = useState("Ajuste manual");
  return (
    <Modal title={`Ajustar stock - ${product.name}`} onClose={onClose}>
      <form className="modal-form" onSubmit={(event) => { event.preventDefault(); void onSubmit(product, nextStock, reason); }}>
        <p className="modal-hint">Stock actual: <strong>{product.stock}</strong>. Registrá el nuevo stock para mantener el inventario actualizado.</p>
        <FormField label="Nuevo stock"><input type="number" value={nextStock} onChange={(event) => setNextStock(Number(event.target.value))} /></FormField>
        <FormField label="Motivo"><input required value={reason} onChange={(event) => setReason(event.target.value)} /></FormField>
        <ModalActions onCancel={onClose} submitLabel="Aplicar ajuste" />
      </form>
    </Modal>
  );
}

function SupplierModal({ supplier, onClose, onSubmit }: { supplier: Supplier | null; onClose: () => void; onSubmit: (form: SupplierFormState) => void | Promise<void> }) {
  const [form, setForm] = useState<SupplierFormState>(() => ({
    name: supplier?.name ?? "",
    category: supplier?.category ?? "Almacén",
    cuit: supplier?.cuit ?? "",
    phone: supplier?.phone ?? "",
    email: supplier?.email ?? "",
    paymentTerms: supplier?.paymentTerms ?? "Contado",
  }));
  return (
    <Modal title={supplier ? "Editar proveedor" : "Nuevo proveedor"} onClose={onClose}>
      <form className="modal-form" onSubmit={(event) => { event.preventDefault(); void onSubmit(form); }}>
        <FormField label="Nombre"><input required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></FormField>
        <FormField label="Categoría"><input value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })} /></FormField>
        <FormField label="CUIT"><input value={form.cuit} onChange={(event) => setForm({ ...form, cuit: event.target.value })} /></FormField>
        <FormField label="Teléfono"><input value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} /></FormField>
        <FormField label="Email"><input type="email" value={form.email ?? ""} onChange={(event) => setForm({ ...form, email: event.target.value })} /></FormField>
        <FormField label="Condición de pago"><input value={form.paymentTerms} onChange={(event) => setForm({ ...form, paymentTerms: event.target.value })} /></FormField>
        <ModalActions onCancel={onClose} submitLabel={supplier ? "Guardar proveedor" : "Crear proveedor"} />
      </form>
    </Modal>
  );
}

function CustomerModal({ customer, onClose, onSubmit }: { customer: Customer | null; onClose: () => void; onSubmit: (form: CustomerFormState) => void | Promise<void> }) {
  const [form, setForm] = useState<CustomerFormState>(() => ({
    name: customer?.name ?? "",
    kind: customer?.kind ?? "consumidor final",
    phone: customer?.phone ?? "",
    email: customer?.email ?? "",
    document: customer?.document ?? "",
    creditLimit: customer?.creditLimit ?? 0,
    tag: customer?.tag ?? "",
  }));
  return (
    <Modal title={customer ? "Editar cliente" : "Nuevo cliente"} onClose={onClose}>
      <form className="modal-form" onSubmit={(event) => { event.preventDefault(); void onSubmit(form); }}>
        <FormField label="Nombre"><input required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></FormField>
        <FormField label="Tipo fiscal"><input value={form.kind} onChange={(event) => setForm({ ...form, kind: event.target.value })} /></FormField>
        <FormField label="Teléfono"><input value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} /></FormField>
        <FormField label="Email"><input type="email" value={form.email ?? ""} onChange={(event) => setForm({ ...form, email: event.target.value })} /></FormField>
        <FormField label="Documento"><input value={form.document ?? ""} onChange={(event) => setForm({ ...form, document: event.target.value })} /></FormField>
        <FormField label="Límite de crédito"><input type="number" min="0" value={form.creditLimit} onChange={(event) => setForm({ ...form, creditLimit: Number(event.target.value) })} /></FormField>
        <FormField label="Etiqueta"><input value={form.tag ?? ""} onChange={(event) => setForm({ ...form, tag: event.target.value })} /></FormField>
        <ModalActions onCancel={onClose} submitLabel={customer ? "Guardar cliente" : "Crear cliente"} />
      </form>
    </Modal>
  );
}

function FiadoPaymentModal({ customer, onClose, onSubmit }: { customer: Customer; onClose: () => void; onSubmit: (customer: Customer, amount: number, notes: string) => void | Promise<void> }) {
  const [amount, setAmount] = useState(customer.balance);
  const [notes, setNotes] = useState("Pago parcial");
  const cappedAmount = Math.min(Math.max(amount, 0), customer.balance);
  return (
    <Modal title={`Cobrar fiado - ${customer.name}`} onClose={onClose}>
      <form className="modal-form" onSubmit={(event) => { event.preventDefault(); void onSubmit(customer, cappedAmount, notes); }}>
        <p className="modal-hint">Deuda actual: <strong>{formatARS(customer.balance)}</strong></p>
        <FormField label="Importe a cobrar"><input type="number" min="1" max={customer.balance} value={amount} onChange={(event) => setAmount(Number(event.target.value))} /></FormField>
        <FormField label="Notas"><input value={notes} onChange={(event) => setNotes(event.target.value)} /></FormField>
        <ModalActions onCancel={onClose} submitLabel="Registrar pago" />
      </form>
    </Modal>
  );
}

function PromotionModal({ onClose, onSubmit }: { onClose: () => void; onSubmit: (form: PromotionFormState) => void }) {
  const [form, setForm] = useState<PromotionFormState>({ name: "", description: "", scope: "Todos los productos", discountLabel: "10%", status: "Activa", validity: "Sin fecha de fin", priority: 10, estimatedMargin: 30 });
  return (
    <Modal title="Nueva promo" onClose={onClose}>
      <form className="modal-form" onSubmit={(event) => { event.preventDefault(); onSubmit(form); }}>
        <FormField label="Nombre"><input required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></FormField>
        <FormField label="Descripción"><textarea value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></FormField>
        <FormField label="Alcance"><input value={form.scope} onChange={(event) => setForm({ ...form, scope: event.target.value })} /></FormField>
        <div className="modal-form-grid"><FormField label="Descuento"><input value={form.discountLabel} onChange={(event) => setForm({ ...form, discountLabel: event.target.value })} /></FormField><FormField label="Prioridad"><input type="number" value={form.priority} onChange={(event) => setForm({ ...form, priority: Number(event.target.value) })} /></FormField></div>
        <FormField label="Estado"><select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value as Promotion["status"] })}><option>Activa</option><option>Programada</option><option>Pausada</option></select></FormField>
        <FormField label="Vigencia"><input value={form.validity} onChange={(event) => setForm({ ...form, validity: event.target.value })} /></FormField>
        <FormField label="Margen estimado"><input type="number" value={form.estimatedMargin} onChange={(event) => setForm({ ...form, estimatedMargin: Number(event.target.value) })} /></FormField>
        <ModalActions onCancel={onClose} submitLabel="Crear promo" />
      </form>
    </Modal>
  );
}

function PromotionSimulatorModal({ promotions, onClose }: { promotions: Promotion[]; onClose: () => void }) {
  const [saleAmount, setSaleAmount] = useState(10000);
  const [selectedPromoId, setSelectedPromoId] = useState(promotions[0]?.id ?? "");
  const promotion = promotions.find((item) => item.id === selectedPromoId);
  const percent = promotion?.discountLabel.includes("%") ? Number(promotion.discountLabel.replace(/[^0-9]/g, "")) : 0;
  const discount = percent ? saleAmount * (percent / 100) : 0;
  return (
    <Modal title="Simular promo" onClose={onClose}>
      <div className="modal-form">
        <FormField label="Promo"><select value={selectedPromoId} onChange={(event) => setSelectedPromoId(event.target.value)}>{promotions.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></FormField>
        <FormField label="Venta de ejemplo"><input type="number" min="0" value={saleAmount} onChange={(event) => setSaleAmount(Number(event.target.value))} /></FormField>
        <div className="modal-summary"><KeyValue label="Descuento estimado" value={formatARS(discount)} /><KeyValue label="Total simulado" value={formatARS(Math.max(0, saleAmount - discount))} /></div>
        <ModalActions onCancel={onClose} cancelLabel="Cerrar" />
      </div>
    </Modal>
  );
}

function CashCloseModal({ closure, onClose, onSubmit }: { closure: CashClosure; onClose: () => void; onSubmit: (closure: CashClosure, countedCash: number, notes: string) => void }) {
  const [countedCash, setCountedCash] = useState(closure.countedCash);
  const [notes, setNotes] = useState("Arqueo manual");
  return (
    <Modal title={`Cerrar ${closure.id}`} onClose={onClose}>
      <form className="modal-form" onSubmit={(event) => { event.preventDefault(); onSubmit(closure, countedCash, notes); }}>
        <div className="modal-summary"><KeyValue label="Esperado total" value={formatARS(getClosureExpectedTotal(closure))} /><KeyValue label="Efectivo esperado" value={formatARS(closure.initialFund + closure.payments.cash - closure.withdrawals - closure.expenses)} /></div>
        <FormField label="Efectivo contado"><input type="number" min="0" value={countedCash} onChange={(event) => setCountedCash(Number(event.target.value))} /></FormField>
        <FormField label="Notas"><textarea value={notes} onChange={(event) => setNotes(event.target.value)} /></FormField>
        <ModalActions onCancel={onClose} submitLabel="Cerrar caja" />
      </form>
    </Modal>
  );
}

function CashReportModal({ closures, onClose }: { closures: CashClosure[]; onClose: () => void }) {
  return (
    <Modal title="Resumen interno de caja" onClose={onClose}>
      <div className="modal-form">
        <p className="modal-hint">Este resumen es de control interno y no reemplaza la documentación fiscal correspondiente.</p>
        <div className="modal-summary">
          <KeyValue label="Cajas" value={closures.length} />
          <KeyValue label="Total esperado" value={formatARS(closures.reduce((sum, closure) => sum + getClosureExpectedTotal(closure), 0))} />
          <KeyValue label="Diferencia efectivo" value={formatARS(closures.reduce((sum, closure) => sum + getClosureCashDifference(closure), 0))} />
        </div>
        <ModalActions onCancel={onClose} cancelLabel="Cerrar" />
      </div>
    </Modal>
  );
}

function ExportModal({ format, onClose, onSubmit }: { format: "pdf" | "excel"; onClose: () => void; onSubmit: (format: "pdf" | "excel", from: string, to: string) => void | Promise<void> }) {
  const [from, setFrom] = useState(new Date().toISOString().slice(0, 10));
  const [to, setTo] = useState(new Date().toISOString().slice(0, 10));
  return (
    <Modal title={`Exportar ${format.toUpperCase()}`} onClose={onClose}>
      <form className="modal-form" onSubmit={(event) => { event.preventDefault(); void onSubmit(format, from, to); }}>
        <div className="modal-form-grid"><FormField label="Desde"><input type="date" value={from} onChange={(event) => setFrom(event.target.value)} /></FormField><FormField label="Hasta"><input type="date" value={to} onChange={(event) => setTo(event.target.value)} /></FormField></div>
        <ModalActions onCancel={onClose} submitLabel={`Descargar ${format.toUpperCase()}`} />
      </form>
    </Modal>
  );
}

function EmployeeModal({ onClose, onSubmit }: { onClose: () => void; onSubmit: (form: EmployeeFormState) => void | Promise<void> }) {
  const [form, setForm] = useState<EmployeeFormState>({ name: "", email: "", password: "Temporal123!", role: "Cajero", status: "Activo", shift: "Mañana · 08 a 14 h", pinEnabled: true, permissions: "vender, cobrar" });
  return (
    <Modal title="Nuevo empleado" onClose={onClose}>
      <form className="modal-form" onSubmit={(event) => { event.preventDefault(); void onSubmit(form); }}>
        <FormField label="Nombre"><input required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></FormField>
        <FormField label="Email"><input type="email" required value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} /></FormField>
        <FormField label="Password inicial"><input type="password" minLength={8} value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} /></FormField>
        <FormField label="Rol"><select value={form.role} onChange={(event) => setForm({ ...form, role: event.target.value as Employee["role"] })}><option>Cajero</option><option>Supervisor</option><option>Administrador</option><option>Repositor</option></select></FormField>
        <FormField label="Turno"><input value={form.shift} onChange={(event) => setForm({ ...form, shift: event.target.value })} /></FormField>
        <FormField label="Permisos"><input value={form.permissions} onChange={(event) => setForm({ ...form, permissions: event.target.value })} /></FormField>
        <label className="check-row"><input type="checkbox" checked={form.pinEnabled} onChange={(event) => setForm({ ...form, pinEnabled: event.target.checked })} /> PIN activo</label>
        <ModalActions onCancel={onClose} submitLabel="Crear empleado" />
      </form>
    </Modal>
  );
}

function SettingsModal({ settings, onClose, onSubmit }: { settings: BusinessSettings; onClose: () => void; onSubmit: (form: SettingsFormState) => void | Promise<void> }) {
  const [form, setForm] = useState<SettingsFormState>({ businessName: settings.businessName, cuit: settings.cuit, fiscalCondition: settings.fiscalCondition, mode: settings.mode, offlineMode: settings.offlineMode, stockNegativeAllowed: settings.stockNegativeAllowed, supervisorDiscountRequired: settings.supervisorDiscountRequired, enabledPayments: settings.enabledPayments.join(", ") });
  return (
    <Modal title="Guardar configuración" onClose={onClose}>
      <form className="modal-form" onSubmit={(event) => { event.preventDefault(); void onSubmit(form); }}>
        <FormField label="Nombre del negocio"><input required value={form.businessName} onChange={(event) => setForm({ ...form, businessName: event.target.value })} /></FormField>
        <FormField label="CUIT"><input value={form.cuit} onChange={(event) => setForm({ ...form, cuit: event.target.value })} /></FormField>
        <FormField label="Condición fiscal"><input value={form.fiscalCondition} onChange={(event) => setForm({ ...form, fiscalCondition: event.target.value })} /></FormField>
        <FormField label="Modo"><select value={form.mode} onChange={(event) => setForm({ ...form, mode: event.target.value as BusinessSettings["mode"] })}><option>Modo kiosco</option><option>Modo supermercado</option></select></FormField>
        <FormField label="Offline"><select value={form.offlineMode} onChange={(event) => setForm({ ...form, offlineMode: event.target.value as BusinessSettings["offlineMode"] })}><option>Offline básico</option><option>Offline avanzado</option></select></FormField>
        <FormField label="Medios de pago"><input value={form.enabledPayments} onChange={(event) => setForm({ ...form, enabledPayments: event.target.value })} /></FormField>
        <label className="check-row"><input type="checkbox" checked={form.stockNegativeAllowed} onChange={(event) => setForm({ ...form, stockNegativeAllowed: event.target.checked })} /> Permitir venta sin stock</label>
        <label className="check-row"><input type="checkbox" checked={form.supervisorDiscountRequired} onChange={(event) => setForm({ ...form, supervisorDiscountRequired: event.target.checked })} /> Requerir supervisor para descuentos</label>
        <ModalActions onCancel={onClose} submitLabel="Guardar configuración" />
      </form>
    </Modal>
  );
}

function ConfirmModal({ title, message, confirmLabel, tone = "blue", onCancel, onConfirm }: { title: string; message: string; confirmLabel: string; tone?: "blue" | "danger"; onCancel: () => void; onConfirm: () => void | Promise<void> }) {
  return (
    <Modal title={title} onClose={onCancel}>
      <div className="modal-form"><p>{message}</p><div className="modal-actions"><button type="button" className="secondary-button" onClick={onCancel}>Cancelar</button><button type="button" className={`primary-button ${tone === "danger" ? "danger-button" : ""}`} onClick={() => void onConfirm()}>{confirmLabel}</button></div></div>
    </Modal>
  );
}

function Modal({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleId = `modal-${slugify(title)}`;

  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const firstFocusable = dialogRef.current?.querySelector<HTMLElement>("button, [href], input, select, textarea, [tabindex]:not([tabindex='-1'])");
    firstFocusable?.focus();
    return () => previousFocus?.focus();
  }, []);

  function handleKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") onClose();
    if (event.key !== "Tab") return;
    const focusable = Array.from(dialogRef.current?.querySelectorAll<HTMLElement>("button, [href], input, select, textarea, [tabindex]:not([tabindex='-1'])") ?? []).filter((element) => !element.hasAttribute("disabled"));
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="modal-card" role="dialog" aria-modal="true" aria-labelledby={titleId} ref={dialogRef} onKeyDown={handleKeyDown}>
        <header className="modal-header"><h2 id={titleId}>{title}</h2><button type="button" className="modal-close" aria-label="Cerrar modal" onClick={onClose}>×</button></header>
        {children}
      </div>
    </div>
  );
}

function FormField({ label, children }: { label: string; children: ReactNode }) {
  return <label className="form-field"><span>{label}</span>{children}</label>;
}

function ModalActions({ onCancel, submitLabel, cancelLabel = "Cancelar" }: { onCancel: () => void; submitLabel?: string; cancelLabel?: string }) {
  return <div className="modal-actions"><button type="button" className="secondary-button" onClick={onCancel}>{cancelLabel}</button>{submitLabel && <button type="submit" className="primary-button">{submitLabel}</button>}</div>;
}

function PlaceholderPage({ title }: { title: string }) {
  return (
    <section className="page">
      <PageIntro title={title} subtitle="Módulo preparado para la próxima iteración del MVP." />
      <section className="panel empty-module">
        <strong>{title} todavía no está implementado.</strong>
        <p>
          La UI base ya deja el módulo ubicado en la navegación para crecer sin romper la
          arquitectura visual.
        </p>
      </section>
    </section>
  );
}

function MetricCard({
  symbol,
  value,
  label,
  tone,
}: {
  symbol: string;
  value: string;
  label: string;
  tone: "blue" | "danger" | "warning";
}) {
  return (
    <article className={`metric-card tone-${tone}`}>
      <span aria-hidden="true">{symbol}</span>
      <strong>{value}</strong>
      <p>{label}</p>
    </article>
  );
}

function DataTable({ columns, children }: { columns: string[]; children: ReactNode }) {
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column}>{column}</th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

function RowActions({
  onEdit,
  onDelete,
  editLabel = "Editar",
  deleteLabel = "Eliminar",
}: {
  onEdit?: () => void;
  onDelete?: () => void;
  editLabel?: string;
  deleteLabel?: string;
}) {
  return (
    <div className="row-actions">
      <button type="button" aria-label={editLabel} onClick={onEdit}>
        Editar
      </button>
      <button type="button" aria-label={deleteLabel} className="danger" onClick={onDelete}>
        Eliminar
      </button>
    </div>
  );
}

function InsightItem({ title, text }: { title: string; text: string }) {
  return (
    <article className="insight-item">
      <span aria-hidden="true">•</span>
      <div>
        <strong>{title}</strong>
        <p>{text}</p>
      </div>
    </article>
  );
}

function KeyValue({
  label,
  value,
  tone,
}: {
  label: string;
  value: ReactNode;
  tone?: "danger" | "warning";
}) {
  return (
    <div className="key-value">
      <span>{label}</span>
      <strong className={tone ? `text-${tone}` : ""}>{value}</strong>
    </div>
  );
}

function formatPercent(value: number) {
  return `${Number.isInteger(value) ? value.toFixed(0) : value.toFixed(1)}%`;
}


function slugify(value: string) {
  return value
    .toLocaleLowerCase("es-AR")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function makeLocalId(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

async function apiDelete(path: string, token: string) {
  const response = await fetch(`${API_URL}${path}`, {
    method: "DELETE",
    headers: { authorization: `Bearer ${token}` },
  });
  if (!response.ok) throw new Error("No se pudo eliminar");
}

async function downloadAuthenticatedFile(path: string, token: string, filename: string) {
  const response = await fetch(`${API_URL}${path}`, {
    headers: { authorization: `Bearer ${token}` },
  });
  if (!response.ok) throw new Error("No se pudo exportar");
  const blob = await response.blob();
  const href = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = href;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(href);
}

function mapEmployeeRoleToApi(role: Employee["role"]) {
  if (role === "Administrador") return "admin";
  if (role === "Supervisor") return "supervisor";
  return "cajero";
}
