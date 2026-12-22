import { useState } from 'react';
import { Check, Download, Printer, X } from 'lucide-react';
import { BUSINESS_INFO } from '../data/seedData';
import type { OfflineSale, OrderItemSnapshot, OrderRecord } from '../types/jewellery';
import { formatGrams, formatINR } from '../utils/pricing';
import { downloadInvoicePdf } from '../utils/invoicePdf';

interface InvoiceModalProps {
  order?: OrderRecord | null;
  orderItems?: OrderItemSnapshot[];
  offlineSale?: OfflineSale | null;
  onClose: () => void;
}

export function InvoiceModal({
  order,
  orderItems = [],
  offlineSale,
  onClose,
}: InvoiceModalProps) {
  const [downloadStatus, setDownloadStatus] = useState<string>('');
  const [downloadError, setDownloadError] = useState<string>('');

  if (!order && !offlineSale) return null;

  const handleDownloadPdf = () => {
    setDownloadError('');
    setDownloadStatus('');
    try {
      const filename = downloadInvoicePdf({ order, orderItems, offlineSale });
      setDownloadStatus(`Downloaded ${filename} to your device's Downloads folder.`);
    } catch {
      setDownloadError('Could not generate the PDF file. Please try again.');
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div
      className="kh-invoice-overlay fixed inset-0 z-[70] flex items-center justify-center bg-[#0C0B09]/80 p-4 backdrop-blur-xs print:static print:bg-white print:p-0"
      role="dialog"
      aria-modal="true"
      aria-label="Printable Invoice"
      onClick={onClose}
    >
      <div
        className="kh-invoice-card max-h-[92vh] w-full max-w-3xl overflow-y-auto border border-[#D8CFC0] bg-white p-6 text-[#171410] sm:p-10 print:max-h-none print:border-0 print:p-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-[#DFD8CA] pb-4 print:hidden">
          <h2 className="font-display text-2xl font-semibold">
            {order ? 'Order Invoice' : 'Offline Sale Receipt'}
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadPdf}
              className="inline-flex min-h-[38px] items-center gap-2 bg-[#0C0B09] px-4 text-xs font-semibold text-[#F8F5EE] hover:bg-[#C5A059] hover:text-[#0C0B09]"
            >
              <Download className="h-3.5 w-3.5" />
              Download PDF
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex min-h-[38px] items-center gap-2 border border-[#171410] px-4 text-xs font-semibold text-[#171410] hover:bg-[#EFEAE0]"
            >
              <Printer className="h-3.5 w-3.5" />
              Print
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close invoice"
              className="flex h-9 w-9 items-center justify-center border border-[#DFD8CA] text-[#5C5449] hover:text-[#171410]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
        {downloadStatus && (
          <div
            role="status"
            className="mb-4 flex items-center gap-2 border border-[#2F6A42]/40 bg-[#EDF5EF] px-3.5 py-2.5 text-xs font-medium text-[#1F4B2D] print:hidden"
          >
            <Check className="h-3.5 w-3.5 shrink-0" />
            <span>{downloadStatus}</span>
          </div>
        )}
        {downloadError && (
          <div
            role="alert"
            className="mb-4 border border-[#8C2B2B]/40 bg-[#FBEFEF] px-3.5 py-2.5 text-xs font-medium text-[#7B2020] print:hidden"
          >
            {downloadError}
          </div>
        )}

        {/* Printable Document */}
        <div className="space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#171410] pb-5">
            <div>
              <p className="font-display text-3xl font-semibold tracking-[0.04em]">
                {BUSINESS_INFO.name}
              </p>
              <p className="mt-1 text-xs text-[#5C5449]">Owners: {BUSINESS_INFO.owner}</p>
              <p className="mt-0.5 font-mono text-xs text-[#5C5449] tabular-nums">
                Phone: {BUSINESS_INFO.primaryPhone} / {BUSINESS_INFO.secondaryPhone}
              </p>
            </div>
            <div className="text-right text-xs">
              <p className="font-semibold tracking-[0.06em] text-[#8E6A26]">
                {order ? 'ORDER CONFIRMATION INVOICE' : 'STORE SALE RECEIPT'}
              </p>
              <p className="mt-1 font-mono text-sm font-semibold tabular-nums">
                {order ? order.orderNumber : offlineSale?.receiptNumber}
              </p>
              <p className="mt-1 text-[#5C5449]">
                {order ? `Rate Date: ${order.rateEffectiveDate}` : `Date: ${offlineSale?.purchaseDate}`}
              </p>
              {order && (
                <p className="mt-1 font-medium text-[#171410]">
                  Status: {order.status} · Payment: {order.paymentStatus}
                </p>
              )}
            </div>
          </div>

          {order && (
            <>
              <div className="grid grid-cols-1 gap-4 text-xs sm:grid-cols-2">
                <div>
                  <p className="font-semibold text-[#6E6456]">Customer</p>
                  <p className="mt-1 text-sm font-medium">{order.customerName}</p>
                  <p className="font-mono tabular-nums">{order.customerPhone}</p>
                  <p className="text-[#5C5449]">{order.customerEmail}</p>
                </div>
                <div>
                  <p className="font-semibold text-[#6E6456]">Delivery / Collection</p>
                  <p className="mt-1 text-sm">{order.deliveryAddress}</p>
                  <p className="mt-1 text-[#5C5449]">Method: {order.paymentMethod}</p>
                </div>
              </div>

              <div className="border border-[#DFD8CA]">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#DFD8CA] bg-[#F8F5EE] text-[#5C5449]">
                    <tr>
                      <th className="p-3 font-medium">Item &amp; Purity</th>
                      <th className="p-3 text-right font-medium">Net Wt.</th>
                      <th className="p-3 text-right font-medium">Rate/g</th>
                      <th className="p-3 text-right font-medium">Making</th>
                      <th className="p-3 text-right font-medium">GST</th>
                      <th className="p-3 text-right font-medium">Qty</th>
                      <th className="p-3 text-right font-medium">Line Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECE6DA] font-mono tabular-nums">
                    {orderItems.map((item) => (
                      <tr key={item.id}>
                        <td className="p-3 font-sans">
                          <p className="font-medium text-[#171410]">{item.productName}</p>
                          <p className="text-[11px] text-[#6E6456]">
                            {item.sku} · {item.purity} · {item.selectedSize}
                          </p>
                        </td>
                        <td className="p-3 text-right">{formatGrams(item.netWeightGrams)}</td>
                        <td className="p-3 text-right">
                          {item.metalRateUsed > 0 ? formatINR(item.metalRateUsed) : 'Fixed'}
                        </td>
                        <td className="p-3 text-right">{formatINR(item.makingCharges)}</td>
                        <td className="p-3 text-right">{formatINR(item.gstAmount)}</td>
                        <td className="p-3 text-right">{item.quantity}</td>
                        <td className="p-3 text-right font-medium">{formatINR(item.lineTotal)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex justify-end">
                <dl className="w-full max-w-xs space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <dt className="text-[#5C5449]">Subtotal (Excl. GST)</dt>
                    <dd className="font-mono tabular-nums">{formatINR(order.subtotal)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-[#5C5449]">GST Amount</dt>
                    <dd className="font-mono tabular-nums">{formatINR(order.gstTotal)}</dd>
                  </div>
                  <div className="flex justify-between border-t border-[#171410] pt-2 text-sm font-semibold">
                    <dt>Total Snapshot Locked</dt>
                    <dd className="font-mono tabular-nums">{formatINR(order.grandTotal)}</dd>
                  </div>
                </dl>
              </div>
              <p className="border-t border-[#ECE6DA] pt-3 text-[11px] text-[#6E6456]">
                Locked Market Rate Snapshot: 24K {formatINR(order.rateSnapshot.gold24kPerGram)}/g ·
                22K {formatINR(order.rateSnapshot.gold22kPerGram)}/g · 18K{' '}
                {formatINR(order.rateSnapshot.gold18kPerGram)}/g · Silver{' '}
                {formatINR(order.rateSnapshot.silverPerGram)}/g. Future rate changes never alter this
                invoice.
              </p>
            </>
          )}

          {offlineSale && (
            <>
              <div className="grid grid-cols-2 gap-4 text-xs">
                <div>
                  <p className="font-semibold text-[#6E6456]">Customer</p>
                  <p className="mt-1 text-sm font-medium">{offlineSale.customerName}</p>
                  <p className="font-mono tabular-nums">{offlineSale.customerPhone}</p>
                </div>
                <div>
                  <p className="font-semibold text-[#6E6456]">Payment Method</p>
                  <p className="mt-1 text-sm font-medium">{offlineSale.paymentMethod}</p>
                  <p className="text-[#5C5449]">Recorded by: {offlineSale.recordedBy}</p>
                </div>
              </div>

              <dl className="space-y-2 border border-[#DFD8CA] p-5 text-xs">
                <div className="flex justify-between">
                  <dt>Jewellery Item</dt>
                  <dd className="font-medium">{offlineSale.productName}</dd>
                </div>
                <div className="flex justify-between">
                  <dt>Metal &amp; Purity</dt>
                  <dd>{offlineSale.metalType} · {offlineSale.purity}</dd>
                </div>
                <div className="flex justify-between">
                  <dt>Net Weight</dt>
                  <dd className="font-mono tabular-nums">{formatGrams(offlineSale.netWeightGrams)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt>Market Rate Used</dt>
                  <dd className="font-mono tabular-nums">
                    {offlineSale.metalRateUsed > 0 ? `${formatINR(offlineSale.metalRateUsed)}/g` : 'Fixed Design'}
                  </dd>
                </div>
                <div className="flex justify-between border-t border-[#ECE6DA] pt-2">
                  <dt>Metal / Base Value</dt>
                  <dd className="font-mono tabular-nums">{formatINR(offlineSale.metalValue)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt>Making Charges</dt>
                  <dd className="font-mono tabular-nums">{formatINR(offlineSale.makingCharges)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt>Stone &amp; Other Charges</dt>
                  <dd className="font-mono tabular-nums">
                    {formatINR(offlineSale.stoneCharges + offlineSale.otherCharges)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt>GST</dt>
                  <dd className="font-mono tabular-nums">{formatINR(offlineSale.taxAmount)}</dd>
                </div>
                <div className="flex justify-between border-t border-[#171410] pt-2 text-sm font-semibold">
                  <dt>Final Amount</dt>
                  <dd className="font-mono tabular-nums">{formatINR(offlineSale.finalAmount)}</dd>
                </div>
              </dl>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
