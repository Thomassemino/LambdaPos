import ExcelJS from "exceljs";
import PDFDocument from "pdfkit";
import { Router } from "express";
import { requireAuth, requirePermission } from "../../middlewares/auth";
import { SaleModel } from "../../models";
import { audit } from "../audit/audit.service";
import { buildTenantFilter } from "../tenancy/tenant-scope";
import { asyncHandler } from "../../utils/async-handler";

const router = Router();
router.use(requireAuth);

router.get(
  "/exports/sales.xlsx",
  requirePermission("exports:create"),
  asyncHandler(async (req, res) => {
    const sales = await SaleModel.find(buildTenantFilter(req.auth!, {})).sort({ createdAt: -1 }).limit(1000).lean();
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Ventas");
    sheet.columns = [
      { header: "Venta", key: "saleNumber", width: 18 },
      { header: "Fecha", key: "createdAt", width: 24 },
      { header: "Total", key: "total", width: 14 },
      { header: "Estado", key: "status", width: 16 },
    ];
    sales.forEach((sale) => sheet.addRow({ saleNumber: sale.saleNumber, createdAt: sale.createdAt, total: sale.total, status: sale.status }));
    res.setHeader("content-type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("content-disposition", "attachment; filename=lambdapos-sales.xlsx");
    await audit(req, { action: "export.sales.xlsx", entity: "Sale" });
    await workbook.xlsx.write(res);
    res.end();
  }),
);

router.get(
  "/exports/sales.pdf",
  requirePermission("exports:create"),
  asyncHandler(async (req, res) => {
    const sales = await SaleModel.find(buildTenantFilter(req.auth!, {})).sort({ createdAt: -1 }).limit(100).lean();
    res.setHeader("content-type", "application/pdf");
    res.setHeader("content-disposition", "attachment; filename=lambdapos-sales.pdf");
    const doc = new PDFDocument({ margin: 48 });
    doc.pipe(res);
    doc.fontSize(18).text("LambdaPOS - Reporte de ventas");
    doc.moveDown().fontSize(10).text("Comprobante interno no fiscal / reporte operativo");
    doc.moveDown();
    for (const sale of sales) {
      doc.text(`${sale.saleNumber}  ${new Date(sale.createdAt).toLocaleString("es-AR")}  $${sale.total}`);
    }
    await audit(req, { action: "export.sales.pdf", entity: "Sale" });
    doc.end();
  }),
);

export { router as exportsRouter };
