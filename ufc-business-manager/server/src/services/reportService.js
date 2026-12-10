import fs from 'node:fs';
import path from 'node:path';
import PDFDocument from 'pdfkit';
import ExcelJS from 'exceljs';
import { SERVER_ROOT, getDb } from '../db/database.js';
import { hasPermission } from '../middleware/auth.js';
import { getInvoiceById, listInvoices } from './salesService.js';
import { listPurchases } from './purchaseService.js';
import { listProducts } from './productService.js';
import { getPartyStatement } from './ledgerService.js';
import { getProfitAndLoss, listExpenses } from './financeService.js';

const LOGO_PATH = path.join(SERVER_ROOT, 'assets', 'ufc-logo.jpg');
const GOLD = '#C9A227';
const BLACK = '#111114';
const IVORY = '#FAF7F0';
const CHARCOAL = '#333338';

function getSettingsMap() {
  const db = getDb();
  const rows = db.prepare('SELECT key, value FROM settings').all();
  return Object.fromEntries(rows.map((r) => [r.key, r.value]));
}

function fmtMoney(val, symbol = 'Rs.') {
  const num = Number(val || 0);
  return `${symbol} ${num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function drawPdfHeader(doc, settings, title, subtitle = '') {
  // Luxury black top bar + royal gold border
  doc.rect(36, 30, doc.page.width - 72, 86).fill(IVORY).strokeColor(GOLD).lineWidth(1.5).stroke();
  doc.rect(36, 30, doc.page.width - 72, 6).fill(BLACK);
  doc.rect(36, 36, doc.page.width - 72, 2).fill(GOLD);

  if (fs.existsSync(LOGO_PATH)) {
    doc.image(LOGO_PATH, 46, 42, { height: 68 });
  }

  doc
    .fillColor(BLACK)
    .font('Helvetica-Bold')
    .fontSize(16)
    .text(settings.company_name || 'UMAIR FOREIGN CROCKERY', 135, 44);
  doc
    .fillColor('#7A5C12')
    .font('Helvetica-Oblique')
    .fontSize(9.5)
    .text(settings.tagline || 'Elegance for Every Home', 135, 63);
  doc
    .fillColor(CHARCOAL)
    .font('Helvetica')
    .fontSize(8.5)
    .text(`${settings.address || ''} | Tel: ${settings.phone || ''}`, 135, 78, { width: 250 });

  doc
    .fillColor(BLACK)
    .font('Helvetica-Bold')
    .fontSize(13)
    .text(title, doc.page.width - 236, 46, { width: 190, align: 'right' });
  if (subtitle) {
    doc
      .fillColor('#7A5C12')
      .font('Helvetica')
      .fontSize(9)
      .text(subtitle, doc.page.width - 236, 66, { width: 190, align: 'right' });
  }
  doc.y = 130;
}

function drawPdfTable(doc, headers, rows, colWidths) {
  const startX = 36;
  const pageBottom = doc.page.height - 65;

  const drawHeaderRow = (y) => {
    doc.rect(startX, y, colWidths.reduce((a, b) => a + b, 0), 22).fill(BLACK);
    let x = startX;
    doc.fillColor(GOLD).font('Helvetica-Bold').fontSize(8.5);
    headers.forEach((h, idx) => {
      doc.text(String(h.label), x + 5, y + 6, {
        width: colWidths[idx] - 10,
        align: h.align || 'left',
      });
      x += colWidths[idx];
    });
    return y + 22;
  };

  let y = drawHeaderRow(doc.y);
  rows.forEach((row, rIdx) => {
    if (y > pageBottom) {
      doc.addPage();
      y = drawHeaderRow(45);
    }
    const rowHeight = 20;
    if (rIdx % 2 === 1) {
      doc.rect(startX, y, colWidths.reduce((a, b) => a + b, 0), rowHeight).fill('#FBF8F1');
    }
    doc
      .moveTo(startX, y + rowHeight)
      .lineTo(startX + colWidths.reduce((a, b) => a + b, 0), y + rowHeight)
      .strokeColor('#E6DEC8')
      .lineWidth(0.5)
      .stroke();

    let x = startX;
    doc.fillColor(CHARCOAL).font('Helvetica').fontSize(8.5);
    headers.forEach((h, idx) => {
      doc.text(String(row[idx] ?? ''), x + 5, y + 5, {
        width: colWidths[idx] - 10,
        align: h.align || 'left',
        ellipsis: true,
      });
      x += colWidths[idx];
    });
    y += rowHeight;
  });
  doc.y = y + 10;
}

export function generateInvoicePdfBuffer(invoiceId) {
  const invoice = getInvoiceById(invoiceId);
  if (!invoice) throw new Error('Invoice not found');
  const settings = getSettingsMap();
  const sym = settings.currency_symbol || 'Rs.';

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 36 });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    drawPdfHeader(
      doc,
      settings,
      'SALES INVOICE',
      `${invoice.invoice_number}\nDate: ${invoice.invoice_date}`
    );

    // Customer & Invoice Info Box
    const infoY = doc.y;
    doc.rect(36, infoY, 265, 68).strokeColor(GOLD).lineWidth(0.8).stroke();
    doc.rect(311, infoY, 248, 68).strokeColor(GOLD).lineWidth(0.8).stroke();

    doc.fillColor('#7A5C12').font('Helvetica-Bold').fontSize(8.5).text('BILLED TO', 44, infoY + 8);
    doc.fillColor(BLACK).font('Helvetica-Bold').fontSize(10).text(invoice.customer_name_snapshot, 44, infoY + 21);
    doc
      .fillColor(CHARCOAL)
      .font('Helvetica')
      .fontSize(8.5)
      .text(
        `Phone: ${invoice.customer_phone || 'N/A'}\nAddress: ${invoice.customer_address || 'Showroom'}`,
        44,
        infoY + 36,
        { width: 248 }
      );

    doc.fillColor('#7A5C12').font('Helvetica-Bold').fontSize(8.5).text('INVOICE DETAILS', 319, infoY + 8);
    doc
      .fillColor(CHARCOAL)
      .font('Helvetica')
      .fontSize(8.5)
      .text(
        `Sale Mode: ${invoice.sale_mode.toUpperCase()}\nPayment Status: ${invoice.payment_status.toUpperCase()}\nInvoice Status: ${invoice.status.toUpperCase()}\nPrepared By: ${invoice.created_by_name || 'Staff'}`,
        319,
        infoY + 21,
        { width: 230 }
      );

    doc.y = infoY + 82;

    const headers = [
      { label: '#', align: 'left' },
      { label: 'SKU', align: 'left' },
      { label: 'Crockery / Item Description', align: 'left' },
      { label: 'Qty', align: 'right' },
      { label: 'Unit Price', align: 'right' },
      { label: 'Line Total', align: 'right' },
    ];
    const widths = [28, 76, 224, 45, 72, 78];
    const rows = invoice.items.map((it, i) => [
      i + 1,
      it.sku_snapshot,
      it.product_name_snapshot,
      it.quantity,
      fmtMoney(it.unit_price_snapshot, sym),
      fmtMoney(it.line_total, sym),
    ]);

    drawPdfTable(doc, headers, rows, widths);

    // Totals summary box
    const sumY = doc.y + 4;
    if (invoice.notes) {
      doc.fillColor(CHARCOAL).font('Helvetica-Oblique').fontSize(8.5).text(`Notes: ${invoice.notes}`, 36, sumY, {
        width: 280,
      });
    }

    const boxX = 340;
    const boxW = 219;
    doc.rect(boxX, sumY, boxW, 118).fill(IVORY).strokeColor(GOLD).lineWidth(1).stroke();
    const lines = [
      ['Subtotal', fmtMoney(invoice.subtotal, sym)],
      ['Discount', `- ${fmtMoney(invoice.discount_amount, sym)}`],
      ['Tax', fmtMoney(invoice.tax_amount, sym)],
      ['Delivery Charges', fmtMoney(invoice.delivery_charges, sym)],
      ['Grand Total', fmtMoney(invoice.grand_total, sym), true],
      ['Paid Amount', fmtMoney(invoice.paid_amount, sym)],
      ['Balance Due', fmtMoney(invoice.balance_due, sym), true],
    ];
    let ly = sumY + 8;
    lines.forEach(([label, val, bold]) => {
      doc
        .fillColor(bold ? BLACK : CHARCOAL)
        .font(bold ? 'Helvetica-Bold' : 'Helvetica')
        .fontSize(bold ? 9.5 : 8.5)
        .text(label, boxX + 10, ly)
        .text(val, boxX + 10, ly, { width: boxW - 20, align: 'right' });
      ly += 15;
    });

    // Footer
    doc
      .moveTo(36, doc.page.height - 54)
      .lineTo(doc.page.width - 36, doc.page.height - 54)
      .strokeColor(GOLD)
      .lineWidth(1)
      .stroke();
    doc
      .fillColor('#7A5C12')
      .font('Helvetica-Oblique')
      .fontSize(8.5)
      .text(settings.invoice_footer || '', 36, doc.page.height - 44, {
        width: doc.page.width - 72,
        align: 'center',
      });

    doc.end();
  });
}

export function getReportData(reportType, { fromDate, toDate, partyId } = {}, user) {
  const db = getDb();
  const canCosts = hasPermission(user, 'view_costs');
  const canProfit = hasPermission(user, 'view_profit');

  switch (reportType) {
    case 'sales': {
      let rows = listInvoices();
      if (fromDate) rows = rows.filter((r) => r.invoice_date >= fromDate);
      if (toDate) rows = rows.filter((r) => r.invoice_date <= toDate);
      return {
        title: 'Sales Report',
        columns: [
          { key: 'invoice_number', label: 'Invoice #' },
          { key: 'invoice_date', label: 'Date' },
          { key: 'customer_name_snapshot', label: 'Customer / Retailer' },
          { key: 'sale_mode', label: 'Mode' },
          { key: 'grand_total', label: 'Grand Total', isCurrency: true },
          { key: 'paid_amount', label: 'Paid', isCurrency: true },
          { key: 'balance_due', label: 'Balance Due', isCurrency: true },
          { key: 'payment_status', label: 'Status' },
          ...(canProfit ? [{ key: 'total_profit_snapshot', label: 'Profit', isCurrency: true }] : []),
        ],
        rows,
      };
    }
    case 'purchases': {
      let rows = listPurchases();
      if (fromDate) rows = rows.filter((r) => r.purchase_date >= fromDate);
      if (toDate) rows = rows.filter((r) => r.purchase_date <= toDate);
      return {
        title: 'Purchase Report',
        columns: [
          { key: 'purchase_number', label: 'Purchase #' },
          { key: 'purchase_date', label: 'Date' },
          { key: 'supplier_name', label: 'Supplier' },
          ...(canCosts
            ? [
                { key: 'subtotal', label: 'Goods Subtotal', isCurrency: true },
                { key: 'additional_expenses_total', label: 'Add. Expenses', isCurrency: true },
                { key: 'grand_total', label: 'Grand Total', isCurrency: true },
                { key: 'paid_amount', label: 'Paid', isCurrency: true },
                { key: 'balance_due', label: 'Payable Due', isCurrency: true },
              ]
            : []),
          { key: 'payment_status', label: 'Status' },
        ],
        rows,
      };
    }
    case 'inventory': {
      const rows = listProducts();
      return {
        title: 'Inventory & Fragile Stock Report',
        columns: [
          { key: 'sku', label: 'SKU' },
          { key: 'barcode', label: 'Barcode' },
          { key: 'name', label: 'Product Name' },
          { key: 'category_name', label: 'Category' },
          { key: 'saleable_stock', label: 'Saleable Qty', isNumber: true },
          { key: 'damaged_stock', label: 'Damaged Qty', isNumber: true },
          ...(canCosts
            ? [
                { key: 'landed_cost', label: 'Landed Cost', isCurrency: true },
                { key: 'stock_cost_value', label: 'Stock Cost Value', isCurrency: true },
              ]
            : []),
          { key: 'wholesale_price', label: 'Wholesale Price', isCurrency: true },
          { key: 'retail_price', label: 'Retail Price', isCurrency: true },
        ],
        rows,
      };
    }
    case 'customer_statement': {
      if (!partyId) throw new Error('Customer ID is required for Customer Statement');
      const stmt = getPartyStatement('customer', Number(partyId), { fromDate, toDate });
      return {
        title: `Customer Account Statement — ${stmt.party.name}`,
        meta: stmt,
        columns: [
          { key: 'entry_date', label: 'Date' },
          { key: 'entry_type', label: 'Type' },
          { key: 'reference_no', label: 'Reference #' },
          { key: 'description', label: 'Description' },
          { key: 'debit', label: 'Debit (Billed)', isCurrency: true },
          { key: 'credit', label: 'Credit (Paid/Ret)', isCurrency: true },
          { key: 'running_balance', label: 'Balance', isCurrency: true },
        ],
        rows: stmt.entries,
      };
    }
    case 'supplier_statement': {
      if (!partyId) throw new Error('Supplier ID is required for Supplier Statement');
      const stmt = getPartyStatement('supplier', Number(partyId), { fromDate, toDate });
      return {
        title: `Supplier Account Statement — ${stmt.party.name}`,
        meta: stmt,
        columns: [
          { key: 'entry_date', label: 'Date' },
          { key: 'entry_type', label: 'Type' },
          { key: 'reference_no', label: 'Reference #' },
          { key: 'description', label: 'Description' },
          { key: 'credit', label: 'Credit (Billed)', isCurrency: true },
          { key: 'debit', label: 'Debit (Paid)', isCurrency: true },
          { key: 'running_balance', label: 'Payable Balance', isCurrency: true },
        ],
        rows: stmt.entries,
      };
    }
    case 'payments': {
      let sql = `
        SELECT p.*, COALESCE(c.name, s.name) as party_name
        FROM payments p
        LEFT JOIN customers c ON c.id = p.customer_id
        LEFT JOIN suppliers s ON s.id = p.supplier_id
        WHERE 1=1
      `;
      const params = [];
      if (fromDate) {
        sql += ' AND p.payment_date >= ?';
        params.push(fromDate);
      }
      if (toDate) {
        sql += ' AND p.payment_date <= ?';
        params.push(toDate);
      }
      sql += ' ORDER BY p.payment_date DESC, p.id DESC';
      const rows = db.prepare(sql).all(...params);
      return {
        title: 'Payments Report',
        columns: [
          { key: 'payment_number', label: 'Payment #' },
          { key: 'payment_date', label: 'Date' },
          { key: 'party_type', label: 'Party Type' },
          { key: 'party_name', label: 'Customer / Supplier' },
          { key: 'payment_method', label: 'Method' },
          { key: 'reference_no', label: 'Reference' },
          { key: 'amount', label: 'Amount', isCurrency: true },
        ],
        rows,
      };
    }
    case 'expenses': {
      const rows = listExpenses({ fromDate, toDate });
      return {
        title: 'Expenses Report',
        columns: [
          { key: 'expense_number', label: 'Expense #' },
          { key: 'expense_date', label: 'Date' },
          { key: 'category', label: 'Category' },
          { key: 'title', label: 'Description' },
          { key: 'payment_method', label: 'Method' },
          { key: 'amount', label: 'Amount', isCurrency: true },
        ],
        rows,
      };
    }
    case 'profit_loss': {
      if (!canProfit) throw new Error('Permission denied for Profit & Loss report');
      const pnl = getProfitAndLoss({ fromDate, toDate });
      const rows = [
        { item: 'Gross Sales (Net of Discounts)', amount: pnl.grossSales },
        { item: 'Less: Customer Returns', amount: -pnl.returnedSales },
        { item: 'Net Sales Revenue', amount: pnl.netSales },
        { item: 'Less: Net Cost of Goods Sold (Landed Cost)', amount: -pnl.netCogs },
        { item: 'Gross Profit', amount: pnl.grossProfit },
        { item: 'Less: Damaged / Broken Crockery Write-Offs', amount: -pnl.breakageLoss },
        { item: 'Less: Operating Expenses', amount: -pnl.totalExpenses },
        { item: 'Net Operating Profit', amount: pnl.netProfit },
      ];
      return {
        title: 'Profit & Loss Statement (Admin Confidential)',
        meta: pnl,
        columns: [
          { key: 'item', label: 'Financial Line Item' },
          { key: 'amount', label: 'Amount', isCurrency: true },
        ],
        rows,
      };
    }
    default:
      throw new Error(`Unknown report type: ${reportType}`);
  }
}

export function generateReportPdfBuffer(reportType, filters, user) {
  const settings = getSettingsMap();
  const sym = settings.currency_symbol || 'Rs.';
  const report = getReportData(reportType, filters, user);

  return new Promise((resolve, reject) => {
    const landscape = report.columns.length > 6;
    const doc = new PDFDocument({
      size: 'A4',
      layout: landscape ? 'landscape' : 'portrait',
      margin: 36,
    });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const periodLabel =
      filters?.fromDate || filters?.toDate
        ? `Period: ${filters.fromDate || 'Start'} to ${filters.toDate || 'Present'}`
        : `Generated: ${new Date().toISOString().slice(0, 10)}`;
    drawPdfHeader(doc, settings, report.title.toUpperCase(), periodLabel);

    const usableWidth = doc.page.width - 72;
    const colWidth = Math.floor(usableWidth / report.columns.length);
    const colWidths = report.columns.map(() => colWidth);

    const headers = report.columns.map((c) => ({
      label: c.label,
      align: c.isCurrency || c.isNumber ? 'right' : 'left',
    }));
    const rows = report.rows.map((r) =>
      report.columns.map((c) => {
        const v = r[c.key];
        if (c.isCurrency) return fmtMoney(v, sym);
        return v ?? '';
      })
    );

    drawPdfTable(doc, headers, rows, colWidths);
    doc.end();
  });
}

export async function generateReportExcelBuffer(reportType, filters, user) {
  const settings = getSettingsMap();
  const report = getReportData(reportType, filters, user);

  const workbook = new ExcelJS.Workbook();
  workbook.creator = settings.company_name || 'UMAIR FOREIGN CROCKERY';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet(report.title.slice(0, 31));

  // Title banner
  sheet.mergeCells(1, 1, 1, report.columns.length);
  const titleCell = sheet.getCell(1, 1);
  titleCell.value = `${settings.company_name || 'UMAIR FOREIGN CROCKERY'} — ${report.title}`;
  titleCell.font = { bold: true, size: 14, color: { argb: 'FFD4AF37' } };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0B0B0D' } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  sheet.getRow(1).height = 28;

  // Subtitle row
  sheet.mergeCells(2, 1, 2, report.columns.length);
  const subCell = sheet.getCell(2, 1);
  subCell.value = `Generated: ${new Date().toLocaleString()} | ${settings.tagline || 'Elegance for Every Home'}`;
  subCell.font = { italic: true, size: 10, color: { argb: 'FF5A4510' } };
  subCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFAF7F0' } };
  sheet.getRow(2).height = 20;

  // Headers
  const headerRow = sheet.getRow(4);
  report.columns.forEach((col, i) => {
    const cell = headerRow.getCell(i + 1);
    cell.value = col.label;
    cell.font = { bold: true, size: 11, color: { argb: 'FFD4AF37' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF141418' } };
    cell.alignment = { horizontal: col.isCurrency || col.isNumber ? 'right' : 'left' };
    cell.border = {
      bottom: { style: 'medium', color: { argb: 'FFC9A227' } },
    };
  });
  headerRow.height = 22;

  // Data rows
  report.rows.forEach((row, idx) => {
    const xlRow = sheet.getRow(5 + idx);
    report.columns.forEach((col, cIdx) => {
      const cell = xlRow.getCell(cIdx + 1);
      const val = row[col.key];
      cell.value = col.isCurrency || col.isNumber ? Number(val || 0) : (val ?? '');
      if (col.isCurrency) {
        cell.numFmt = '#,##0.00';
        cell.alignment = { horizontal: 'right' };
      } else if (col.isNumber) {
        cell.alignment = { horizontal: 'right' };
      }
      if (idx % 2 === 1) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFAF7F0' } };
      }
    });
  });

  // Auto column widths
  report.columns.forEach((col, idx) => {
    const maxLen = Math.max(
      col.label.length,
      ...report.rows.map((r) => String(r[col.key] ?? '').length)
    );
    sheet.getColumn(idx + 1).width = Math.min(42, Math.max(14, maxLen + 4));
  });

  return workbook.xlsx.writeBuffer();
}
