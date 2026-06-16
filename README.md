# LambdaPOS

LambdaPOS es una webapp POS para kioscos/comercios argentinos. La base visual original era una SPA con datos mock; ahora el proyecto quedó organizado como monorepo full-stack con backend Express/TypeScript, MongoDB/Mongoose, autenticación real, multi-tenancy, seeds, Swagger, métricas, Docker y una primera capa offline-first en el cliente.

> Estado honesto, loco: esto ya no es “pantalla linda solamente”, pero todavía no es el producto final cerrado. Hay una base productiva seria; faltan terminar formularios ABM completos en todas las pantallas, integración API fina en cada módulo, más tests de integración y las integraciones reales fiscal/pagos.

## Arquitectura

```txt
/
  client/   React + TypeScript + Vite + Nginx para producción
  server/   Node.js + Express + TypeScript + MongoDB/Mongoose
  shared/   Tipos/constantes compartidas iniciales
  docker/   Scripts de infraestructura Mongo
  scripts/  Backups y automatizaciones operativas
```

Más detalle en [`ARCHITECTURE.md`](./ARCHITECTURE.md).

## Stack

- Frontend: React 19, TypeScript 6, Vite 8, Testing Library, Vitest, localForage.
- Backend: Node 22, Express, TypeScript, Mongoose, Zod, JWT, bcryptjs.
- Infra: Docker Compose, MongoDB 7 con replica set, Nginx, backup automático con `mongodump`.
- Observabilidad: Pino, request logger, `/api/health`, `/api/metrics` Prometheus.
- Docs API: Swagger UI en `/api/docs`.

## Scripts principales

```bash
npm install
npm run dev:client
npm run dev:server
npm test
npm run lint
npm run seed
```

También existen scripts `build`, `build:client` y `build:server` para empaquetado/Docker. En este proyecto la regla operativa es **no ejecutar build después de cambios** salvo que el dueño lo pida explícitamente.

## Desarrollo local sin Docker completo

1. Instalá dependencias:

   ```bash
   npm install
   ```

2. Levantá Mongo con replica set usando Compose:

   ```bash
   docker compose up mongo mongo-init
   ```

3. Copiá variables:

   ```bash
   copy server\.env.example server\.env
   copy client\.env.example client\.env
   ```

4. En terminales separadas:

   ```bash
   npm run dev:server
   npm run dev:client
   ```

   Si corrés la API desde Windows host contra el Mongo de Docker, la URI local recomendada es:

   ```txt
   mongodb://localhost:27017/lambdapos?directConnection=true
   ```

   ¿Por qué? Porque el replica set de Docker se anuncia como `mongo:27017` para los contenedores; ese hostname no existe en el host Windows.

5. Cargá datos demo:

   ```bash
   npm run seed
   ```

## Docker desarrollo

```bash
copy .env.example .env
docker compose up --build
```

Servicios:

- Frontend Vite: <http://localhost:5173>
- API: <http://localhost:4000/api>
- Swagger: <http://localhost:4000/api/docs>
- Health: <http://localhost:4000/api/health>
- Metrics: <http://localhost:4000/api/metrics>

## Docker producción local

```bash
copy .env.example .env
docker compose -f docker-compose.prod.yml up --build -d
docker compose -f docker-compose.prod.yml run --rm api npm run seed:prod
```

Por defecto:

- Web/Nginx: <http://localhost:8080>
- API proxyeada desde Nginx: <http://localhost:8080/api>
- Swagger: <http://localhost:8080/api/docs>

## Usuarios demo

Password por defecto: `Demo1234!` (`DEMO_PASSWORD`).

| Rol | Email |
|---|---|
| System owner | `owner@lambdapos.dev` |
| Admin tenant demo | `admin@demo.lambdapos.dev` |
| Supervisor | `supervisor@demo.lambdapos.dev` |
| Cajero | `cajero@demo.lambdapos.dev` |

## API y módulos backend

Endpoints principales:

- `POST /api/auth/login`
- `POST /api/auth/refresh`
- `POST /api/auth/logout`
- `GET /api/auth/me`
- `GET/POST/PATCH /api/tenants`
- `GET/POST/PATCH/DELETE /api/products`
- `GET/POST /api/categories`
- `GET/POST /api/suppliers`
- `GET/POST /api/customers`
- `GET/POST /api/sales`
- `POST /api/sales/:id/refund`
- `GET /api/sales/:id/ticket`
- `POST /api/cash-sessions/open`
- `GET /api/cash-sessions/current`
- `POST /api/cash-sessions/:id/close`
- `GET/POST /api/promotions`
- `POST /api/promotions/simulate`
- `GET /api/reports/summary`
- `GET /api/exports/sales.pdf`
- `GET /api/exports/sales.xlsx`
- `GET /api/sync/pending-state`
- `POST /api/sync/ack`

Swagger mantiene un índice navegable en `/api/docs`.

## Multi-tenant y seguridad

- Los modelos tenant-scoped tienen `tenantId`.
- El backend deriva `tenantId`, `userId`, `role` y permisos desde JWT; no confía en `tenantId` enviado por body.
- Roles base:
  - `system_owner`
  - `admin`
  - `supervisor`
  - `cajero`
- Mutaciones relevantes validan permisos en backend.
- Auth usa password hash con bcrypt, access token JWT y refresh token hasheado con rotación.
- Helmet, CORS por entorno, rate limiting en auth, validación Zod y manejo centralizado de errores.

## Offline-first

Implementado en primera capa:

- Carrito persiste en `localStorage`.
- Operaciones pendientes se guardan con localForage.
- Cada venta usa `clientRequestId` para idempotencia.
- Indicador visual online/offline y cantidad de operaciones pendientes.
- El backend soporta idempotencia por venta.

Limitación actual: la reconciliación automática completa de la cola y los conflictos finos de stock/caja todavía deben profundizarse. La arquitectura ya está preparada; falta endurecer el flujo operativo.

## Backups

Producción incluye servicio perfil `backup`:

```bash
docker compose -f docker-compose.prod.yml --profile backup up mongo-backup
```

Variables:

- `BACKUP_INTERVAL_SECONDS=86400`
- `BACKUP_RETENTION_DAYS=14`

Los backups quedan en `./backups` como archivos `lambdapos-YYYYMMDDTHHMMSSZ.archive.gz`.

## Tests

```bash
npm test -w server
npm test -w client
npm test
npm run lint
```

Cobertura actual:

- Reglas de venta, stock, pagos, fiado y promociones.
- Permisos por rol.
- Tenant scope.
- Navegación protegida/login básico en frontend.
- Render de módulos principales.
- Helpers de dominio del POS.

## Limitaciones actuales

- Frontend todavía conserva fallback a seeds/mock si la API no está levantada.
- No todos los botones visuales de ABM tienen formulario/mutación conectada todavía.
- Dashboard/reportes frontend todavía mezclan datos reales cargados con datos demo en algunas secciones.
- No hay integración real ARCA/AFIP.
- No hay Mercado Pago real ni conciliación bancaria/tarjetas.
- No hay vencimientos por lote.
- No hay app escritorio Windows.
- Faltan tests de integración API end-to-end con base Mongo real.

## TODOs futuros

1. Completar ABM real en frontend para productos, categorías, proveedores, clientes, usuarios, promos y configuración.
2. Implementar sync automático robusto: reintentos, resolución de conflictos, caja offline cacheada y reconciliación.
3. Reemplazar todos los reportes visuales del frontend por queries reales del backend.
4. Agregar testcontainers o Mongo de integración para flujos API completos.
5. Integrar fiscal ARCA/AFIP mediante proveedor fiscal externo.
6. Integrar Mercado Pago/terminales reales y conciliación.
7. Agregar vencimientos por lote y trazabilidad avanzada de stock.
8. Preparar distribución desktop Windows sin meter Electron prematuramente.
