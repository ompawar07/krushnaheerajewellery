import { jsPDF } from 'jspdf';
import { BUSINESS_INFO } from '../data/seedData';
import type { OfflineSale, OrderItemSnapshot, OrderRecord } from '../types/jewellery';
import { formatGrams } from './pricing';

function formatRs(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `Rs. ${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(safe)}`;
}

function sanitizeFilePart(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 60) || 'document';
}

export function buildInvoicePdfDoc(params: {
  order?: OrderRecord | null;
  orderItems?: OrderItemSnapshot[];
  offlineSale?: OfflineSale | null;
}): { doc: jsPDF; filename: string } {
  const { order, orderItems = [], offlineSale } = params;
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 42;
  const contentW = pageW - margin * 2;
  let y = 52;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageH - 54) {
      doc.addPage();
      y = 48;
    }
  };

  // Top Header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.setTextColor(23, 20, 16);
  doc.text(BUSINESS_INFO.name, margin, y);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(142, 106, 38);
  doc.text(
    order ? 'ORDER CONFIRMATION INVOICE' : 'STORE SALE RECEIPT',
    pageW - margin,
    y - 4,
    { align: 'right' }
  );

  y += 17;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(92, 84, 73);
  doc.text(`Owners: ${BUSINESS_INFO.owner}`, margin, y);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(23, 20, 16);
  const docRef = order ? order.orderNumber : offlineSale?.receiptNumber || 'RECEIPT';
  doc.text(docRef, pageW - margin, y, { align: 'right' });

  y += 14;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(92, 84, 73);
  doc.text(
    `Phone: ${BUSINESS_INFO.primaryPhone} / ${BUSINESS_INFO.secondaryPhone}`,
    margin,
    y
  );
  doc.text(
    order
      ? `Rate Date: ${order.rateEffectiveDate}`
      : `Date: ${offlineSale?.purchaseDate || ''}`,
    pageW - margin,
    y,
    { align: 'right' }
  );

  if (order) {
    y += 14;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(23, 20, 16);
    doc.text(
      `Status: ${order.status}  |  Payment: ${order.paymentStatus}`,
      pageW - margin,
      y,
      { align: 'right' }
    );
  }

  y += 14;
  doc.setDrawColor(23, 20, 16);
  doc.setLineWidth(1.2);
  doc.line(margin, y, pageW - margin, y);
  y += 22;

  if (order) {
    // Customer & Delivery two-column block
    const colMid = margin + contentW / 2 + 12;
    const blockStart = y;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(110, 100, 86);
    doc.text('CUSTOMER DETAILS', margin, y);
    doc.text('DELIVERY / COLLECTION', colMid, y);

    y += 14;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(23, 20, 16);
    doc.text(order.customerName || 'Customer', margin, y);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    const addrLines = doc.splitTextToSize(
      order.deliveryAddress || 'Pickup at Store',
      contentW / 2 - 14
    );
    doc.text(addrLines, colMid, y);

    let leftY = y + 13;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(92, 84, 73);
    doc.text(order.customerPhone || '', margin, leftY);
    if (order.customerEmail) {
      leftY += 12;
      doc.text(order.customerEmail, margin, leftY);
    }

    let rightY = y + addrLines.length * 12 + 4;
    doc.setFontSize(9);
    doc.setTextColor(92, 84, 73);
    doc.text(`Method: ${order.paymentMethod}`, colMid, rightY);
    if (order.notes) {
      rightY += 12;
      const noteLines = doc.splitTextToSize(`Note: ${order.notes}`, contentW / 2 - 14);
      doc.text(noteLines, colMid, rightY);
      rightY += noteLines.length * 11;
    }

    y = Math.max(leftY, rightY, blockStart + 50) + 18;

    // Table header
    const cols = {
      item: margin + 6,
      wt: margin + 225,
      rate: margin + 280,
      making: margin + 338,
      gst: margin + 394,
      qty: margin + 432,
      total: pageW - margin - 6,
    };

    doc.setFillColor(248, 245, 238);
    doc.setDrawColor(216, 207, 192);
    doc.setLineWidth(0.75);
    doc.rect(margin, y, contentW, 24, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(92, 84, 73);
    doc.text('ITEM & PURITY', cols.item, y + 15);
    doc.text('NET WT.', cols.wt, y + 15, { align: 'right' });
    doc.text('RATE/G', cols.rate, y + 15, { align: 'right' });
    doc.text('MAKING', cols.making, y + 15, { align: 'right' });
    doc.text('GST', cols.gst, y + 15, { align: 'right' });
    doc.text('QTY', cols.qty, y + 15, { align: 'right' });
    doc.text('LINE TOTAL', cols.total, y + 15, { align: 'right' });
    y += 24;

    if (orderItems.length === 0) {
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(9);
      doc.setTextColor(110, 100, 86);
      doc.text(
        `Summary invoice for ${order.itemCount} item(s).`,
        cols.item,
        y + 18
      );
      y += 28;
    } else {
      for (const item of orderItems) {
        const titleLines = doc.splitTextToSize(item.productName, 170);
        const rowH = Math.max(30, titleLines.length * 11 + 19);
        ensureSpace(rowH + 10);

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.8);
        doc.setTextColor(23, 20, 16);
        doc.text(titleLines, cols.item, y + 13);

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(110, 100, 86);
        doc.text(
          `${item.sku} | ${item.purity} | ${item.selectedSize}`,
          cols.item,
          y + 13 + titleLines.length * 10
        );

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.2);
        doc.setTextColor(23, 20, 16);
        doc.text(formatGrams(item.netWeightGrams), cols.wt, y + 14, { align: 'right' });
        doc.text(
          item.metalRateUsed > 0 ? formatRs(item.metalRateUsed) : 'Fixed',
          cols.rate,
          y + 14,
          { align: 'right' }
        );
        doc.text(formatRs(item.makingCharges), cols.making, y + 14, { align: 'right' });
        doc.text(formatRs(item.gstAmount), cols.gst, y + 14, { align: 'right' });
        doc.text(String(item.quantity), cols.qty, y + 14, { align: 'right' });
        doc.setFont('helvetica', 'bold');
        doc.text(formatRs(item.lineTotal), cols.total, y + 14, { align: 'right' });

        y += rowH;
        doc.setDrawColor(236, 230, 218);
        doc.setLineWidth(0.5);
        doc.line(margin, y, pageW - margin, y);
      }
    }

    // Totals Box
    ensureSpace(100);
    y += 18;
    const sumLabelX = pageW - margin - 210;
    const sumValX = pageW - margin;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(92, 84, 73);
    doc.text('Subtotal (Excl. GST)', sumLabelX, y);
    doc.setTextColor(23, 20, 16);
    doc.text(formatRs(order.subtotal), sumValX, y, { align: 'right' });

    y += 16;
    doc.setTextColor(92, 84, 73);
    doc.text('GST Amount', sumLabelX, y);
    doc.setTextColor(23, 20, 16);
    doc.text(formatRs(order.gstTotal), sumValX, y, { align: 'right' });

    y += 10;
    doc.setDrawColor(23, 20, 16);
    doc.setLineWidth(1);
    doc.line(sumLabelX, y, sumValX, y);

    y += 18;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11.5);
    doc.setTextColor(23, 20, 16);
    doc.text('Total Snapshot Locked', sumLabelX, y);
    doc.text(formatRs(order.grandTotal), sumValX, y, { align: 'right' });

    // Rate Snapshot Footer Note
    y += 28;
    doc.setDrawColor(223, 216, 202);
    doc.setLineWidth(0.6);
    doc.line(margin, y, pageW - margin, y);
    y += 14;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(110, 100, 86);
    const snapText =
      `Locked Market Rate Snapshot: 24K ${formatRs(order.rateSnapshot.gold24kPerGram)}/g | ` +
      `22K ${formatRs(order.rateSnapshot.gold22kPerGram)}/g | ` +
      `18K ${formatRs(order.rateSnapshot.gold18kPerGram)}/g | ` +
      `Silver ${formatRs(order.rateSnapshot.silverPerGram)}/g. ` +
      `Future market rate changes never alter this confirmed invoice.`;
    doc.text(doc.splitTextToSize(snapText, contentW), margin, y);

    return {
      doc,
      filename: `KrushnaHeera-Invoice-${sanitizeFilePart(order.orderNumber)}.pdf`,
    };
  }

  if (offlineSale) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(110, 100, 86);
    doc.text('CUSTOMER', margin, y);
    doc.text('PAYMENT METHOD', margin + contentW / 2 + 12, y);

    y += 14;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(23, 20, 16);
    doc.text(offlineSale.customerName || 'Walk-in Customer', margin, y);
    doc.text(offlineSale.paymentMethod || 'Cash', margin + contentW / 2 + 12, y);

    y += 13;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(92, 84, 73);
    doc.text(offlineSale.customerPhone || '', margin, y);
    doc.text(`Recorded by: ${offlineSale.recordedBy || BUSINESS_INFO.owner}`, margin + contentW / 2 + 12, y);

    y += 28;
    const rows: [string, string][] = [
      ['Jewellery Item', offlineSale.productName],
      ['Metal & Purity', `${offlineSale.metalType} | ${offlineSale.purity}`],
      ['Net Weight', formatGrams(offlineSale.netWeightGrams)],
      ['Market Rate Used', offlineSale.metalRateUsed > 0 ? `${formatRs(offlineSale.metalRateUsed)}/g` : 'Fixed Design'],
      ['Metal / Base Value', formatRs(offlineSale.metalValue)],
      ['Making Charges', formatRs(offlineSale.makingCharges)],
      ['Stone & Other Charges', formatRs(offlineSale.stoneCharges + offlineSale.otherCharges)],
      ['GST', formatRs(offlineSale.taxAmount)],
    ];

    doc.setDrawColor(216, 207, 192);
    doc.setLineWidth(0.75);
    const boxTop = y;
    let ry = y + 20;
    for (const [label, value] of rows) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(92, 84, 73);
      doc.text(label, margin + 14, ry);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(23, 20, 16);
      doc.text(value, pageW - margin - 14, ry, { align: 'right' });
      ry += 20;
    }

    doc.setDrawColor(23, 20, 16);
    doc.setLineWidth(1);
    doc.line(margin + 14, ry - 4, pageW - margin - 14, ry - 4);
    ry += 14;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(23, 20, 16);
    doc.text('Final Amount', margin + 14, ry);
    doc.text(formatRs(offlineSale.finalAmount), pageW - margin - 14, ry, { align: 'right' });

    doc.rect(margin, boxTop, contentW, ry - boxTop + 16);

    return {
      doc,
      filename: `KrushnaHeera-Receipt-${sanitizeFilePart(offlineSale.receiptNumber)}.pdf`,
    };
  }

  return { doc, filename: 'KrushnaHeera-Invoice.pdf' };
}

export function downloadInvoicePdf(params: {
  order?: OrderRecord | null;
  orderItems?: OrderItemSnapshot[];
  offlineSale?: OfflineSale | null;
}): string {
  const { doc, filename } = buildInvoicePdfDoc(params);
  doc.save(filename);
  return filename;
}
