import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "./App";

const demoSession = {
  accessToken: "test-token",
  refreshToken: "test-refresh",
  user: { id: "user-1", name: "Admin Demo", email: "admin@demo.lambdapos.dev", role: "admin" },
  permissions: ["sales:create"],
};

describe("LambdaPOS shell", () => {
  beforeEach(() => {
    window.localStorage.setItem("lambdapos.session", JSON.stringify(demoSession));
    vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new Error("API offline in test"))));
  });

  afterEach(() => {
    window.localStorage.clear();
    vi.unstubAllGlobals();
  });

  it("requires login when there is no active session", () => {
    window.localStorage.clear();

    render(<App />);

    expect(screen.getByRole("heading", { name: "LambdaPOS" })).toBeInTheDocument();
    expect(screen.getByText("Ingresá con tu usuario para acceder al punto de venta.")).toBeInTheDocument();
    expect(screen.queryByText(/hermano|pantallita|demo dev/i)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Entrar" })).toBeInTheDocument();
  });

  it("starts in the dashboard with the main operational navigation", () => {
    render(<App />);

    expect(screen.getByRole("heading", { name: "Dashboard" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Abrir Caja" })).toBeInTheDocument();
    expect(screen.getByRole("navigation")).toBeInTheDocument();
  });

  it("lets the user move from dashboard to caja and shows the checkout rail", async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole("button", { name: "Caja" }));

    expect(screen.getByRole("heading", { name: "Caja" })).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/Buscar producto, escanear/)).toBeInTheDocument();
    expect(screen.getByText(/Carrito vac/)).toBeInTheDocument();
  });

  it("keeps products and fiado reachable from the sidebar", async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole("button", { name: "Productos" }));
    expect(screen.getByRole("heading", { name: "Productos" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Fiado" }));
    expect(screen.getByRole("heading", { name: "Fiado / Cuenta Corriente" })).toBeInTheDocument();
    expect(screen.getByText("$19.500")).toBeInTheDocument();
  });

  it("implements the promos module with active promotion cards", async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole("button", { name: "Promos" }));

    expect(screen.getByRole("heading", { name: "Promos" })).toBeInTheDocument();
    expect(screen.getByText("3 promociones activas")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Nueva Promo" })).toBeInTheDocument();
    expect(screen.getByText("2x1 Bebidas")).toBeInTheDocument();
    expect(screen.queryByText(/todavía no está implementado/i)).not.toBeInTheDocument();
  });

  it("implements cash closing and reporting modules", async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole("button", { name: "Cierres" }));
    expect(screen.getByRole("heading", { name: "Cierres de Caja" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cerrar Caja" })).toBeInTheDocument();
    expect(screen.getByText("Caja #1")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Reportes" }));
    expect(screen.getByRole("heading", { name: "Reportes" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Exportar PDF" })).toBeInTheDocument();
    expect(screen.getByText("Top productos")).toBeInTheDocument();
  });

  it("implements employees and settings modules", async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole("button", { name: "Empleados" }));
    expect(screen.getByRole("heading", { name: "Empleados" })).toBeInTheDocument();
    expect(screen.getByText("4 empleados activos")).toBeInTheDocument();
    expect(screen.getByText(/Luc.a Fern.ndez/)).toBeInTheDocument();
    expect(screen.getAllByText("PIN activo")[0]).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Configuraci/ }));
    expect(screen.getByRole("heading", { name: /Configuraci/ })).toBeInTheDocument();
    expect(screen.getAllByText("Lambda Code Studio").length).toBeGreaterThan(0);
    expect(screen.getByText("Modo kiosco")).toBeInTheDocument();
    expect(screen.getAllByText(/Offline/).length).toBeGreaterThan(0);
  });

  it("opens supplier modal and creates a supplier locally when API is offline", async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole("button", { name: "Proveedores" }));

    expect(screen.getByText("Distribuidora Norte")).toBeInTheDocument();
    expect(screen.getByText("Bebidas")).toBeInTheDocument();
    expect(screen.getByText("Tel: 11-4455-6677")).toBeInTheDocument();
    expect(screen.getByText("Email: ventas@disnorte.com")).toBeInTheDocument();
    expect(screen.queryByText(/Distribuidora NorteBebidas|^\?\?$/)).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /\+ Nuevo Proveedor/ }));

    expect(screen.getByRole("dialog", { name: /Nuevo proveedor/i })).toBeInTheDocument();

    await user.type(screen.getByLabelText("Nombre"), "Distribuidora Test");
    await user.clear(screen.getByLabelText(/Categoría/));
    await user.type(screen.getByLabelText(/Categoría/), "Bebidas");
    await user.type(screen.getByLabelText("CUIT"), "30-11111111-1");
    await user.type(screen.getByLabelText(/Teléfono/), "11-1111-1111");
    await user.type(screen.getByLabelText("Email"), "test@proveedor.com");
    await user.clear(screen.getByLabelText(/Condición de pago/));
    await user.type(screen.getByLabelText(/Condición de pago/), "7 días");
    await user.click(screen.getByRole("button", { name: "Crear proveedor" }));

    expect(await screen.findByText("Distribuidora Test")).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: /Nuevo proveedor/i })).not.toBeInTheDocument();
  });

  it("opens product modal and creates a product from the Productos page", async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole("button", { name: "Productos" }));
    await user.click(screen.getByRole("button", { name: /\+ Nuevo Producto/ }));

    expect(screen.getByRole("dialog", { name: /Nuevo producto/i })).toBeInTheDocument();

    await user.type(screen.getByLabelText("Nombre"), "Producto Test");
    await user.type(screen.getByLabelText("Marca"), "Marca Test");
    await user.type(screen.getByLabelText(/Código de barras/), "7790000000001");
    await user.clear(screen.getByLabelText("Costo"));
    await user.type(screen.getByLabelText("Costo"), "100");
    await user.clear(screen.getByLabelText("Precio"));
    await user.type(screen.getByLabelText("Precio"), "150");
    await user.clear(screen.getByLabelText("Stock"));
    await user.type(screen.getByLabelText("Stock"), "5");
    await user.clear(screen.getByLabelText(/Stock mínimo/));
    await user.type(screen.getByLabelText(/Stock mínimo/), "2");
    await user.click(screen.getByRole("button", { name: "Crear producto" }));

    expect(await screen.findByText("Producto Test")).toBeInTheDocument();
  });

  it("opens fiado payment modal and registers a partial payment locally", async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole("button", { name: "Fiado" }));
    await user.click(screen.getAllByRole("button", { name: "$ Cobrar" })[0]);

    expect(screen.getByRole("dialog", { name: /Cobrar fiado/i })).toBeInTheDocument();

    const amount = screen.getByLabelText("Importe a cobrar");
    await user.clear(amount);
    await user.type(amount, "500");
    await user.click(screen.getByRole("button", { name: "Registrar pago" }));

    expect(await screen.findByText(/Pago aplicado|Pago registrado/)).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: /Cobrar fiado/i })).not.toBeInTheDocument();
  });
});
