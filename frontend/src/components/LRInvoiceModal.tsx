'use client';

import { Printer, X, FileText, Receipt } from 'lucide-react';
import { formatDateTime, formatINR, formatWeight } from '@/lib/api';
import type { Booking, PlatformSettings } from '@/lib/types';

interface LRInvoiceModalProps {
  booking: Booking;
  company?: Partial<PlatformSettings>;
  mode: 'lr' | 'invoice';
  onClose: () => void;
}

export function LRInvoiceModal({ booking, company, mode, onClose }: LRInvoiceModalProps) {
  const brand = company?.brand_name || 'TruckBharat';
  const legalName = company?.company_legal_name || `${brand} Logistics Technologies Pvt. Ltd.`;
  const gstin = company?.company_gstin || '27AABCT1234F1Z5';
  const pan = company?.company_pan || 'AABCT1234F';
  const addr = company?.company_address || 'Navi Mumbai, Maharashtra - 400703';
  const sac = company?.sac_code || '996511';

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl max-w-3xl w-full shadow-2xl border border-slate-200 overflow-hidden printable-doc">
        {/* Toolbar */}
        <div className="flex items-center justify-between px-6 py-4 bg-navy-900 text-white no-print">
          <div className="flex items-center gap-2 font-bold">
            {mode === 'lr' ? <FileText className="w-5 h-5 text-brand-500" /> : <Receipt className="w-5 h-5 text-brand-500" />}
            {mode === 'lr' ? 'Digital LR (Lorry Receipt / Bilty)' : 'GST Tax Invoice (SAC ' + sac + ')'}
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-xs font-bold transition"
            >
              <Printer className="w-3.5 h-3.5" /> Print / Save PDF
            </button>
            <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/10">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Printable Document Body */}
        <div className="p-6 sm:p-8 text-slate-900 space-y-6 text-sm">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b-2 border-navy-900 pb-4">
            <div>
              <div className="text-2xl font-extrabold text-navy-900 tracking-tight">{brand}</div>
              <div className="font-semibold text-slate-700">{legalName}</div>
              <div className="text-xs text-slate-500 mt-0.5 max-w-md">{addr}</div>
              <div className="text-xs text-slate-700 mt-1 font-medium">
                GSTIN: <span className="font-bold">{gstin}</span> • PAN: <span className="font-bold">{pan}</span>
              </div>
            </div>
            <div className="sm:text-right bg-slate-50 border border-slate-200 rounded-xl p-3 min-w-[200px]">
              <div className="text-[11px] font-bold uppercase tracking-wider text-brand-600">
                {mode === 'lr' ? 'CONSIGNMENT NOTE / LR' : 'TAX INVOICE'}
              </div>
              <div className="font-extrabold text-navy-900 mt-1">
                {mode === 'lr' ? (booking.lr_number || booking.booking_code) : (booking.invoice_number || 'INV-' + booking.booking_code.slice(-4))}
              </div>
              <div className="text-xs text-slate-500 mt-1">Booking: {booking.booking_code}</div>
              <div className="text-xs text-slate-500">Date: {formatDateTime(booking.created_at)}</div>
            </div>
          </div>

          {/* Consignor & Consignee */}
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/70">
              <div className="text-[11px] font-bold uppercase text-slate-500 tracking-wider">Consignor (From / Pickup)</div>
              <div className="font-bold text-navy-900 mt-1">{booking.consignor_name || booking.customer_name || 'Shipper'}</div>
              <div className="text-xs text-slate-600 mt-0.5">{booking.pickup_address}, {booking.pickup_city}</div>
              <div className="text-xs text-slate-700 mt-1">Phone: {booking.consignor_phone || booking.customer_phone}</div>
              {booking.consignor_gstin && <div className="text-xs font-semibold mt-0.5">GSTIN: {booking.consignor_gstin}</div>}
            </div>
            <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/70">
              <div className="text-[11px] font-bold uppercase text-slate-500 tracking-wider">Consignee (To / Delivery)</div>
              <div className="font-bold text-navy-900 mt-1">{booking.consignee_name || 'Receiver'}</div>
              <div className="text-xs text-slate-600 mt-0.5">{booking.drop_address}, {booking.drop_city}</div>
              <div className="text-xs text-slate-700 mt-1">Phone: {booking.consignee_phone || '—'}</div>
              {booking.consignee_gstin && <div className="text-xs font-semibold mt-0.5">GSTIN: {booking.consignee_gstin}</div>}
            </div>
          </div>

          {/* Shipment & Vehicle Details */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 border border-slate-200 rounded-xl p-4">
            <div>
              <div className="text-[11px] text-slate-500 font-semibold">Vehicle Type</div>
              <div className="font-bold text-slate-900">{booking.vehicle_type_name}</div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500 font-semibold">Truck Reg No</div>
              <div className="font-bold text-slate-900">{booking.vehicle_reg_no || 'To be assigned'}</div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500 font-semibold">Cargo / Weight</div>
              <div className="font-bold text-slate-900">{booking.cargo_type} ({formatWeight(booking.cargo_weight_kg)})</div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500 font-semibold">E-Way Bill No</div>
              <div className="font-bold text-slate-900">{booking.eway_bill_no || 'N/A'}</div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500 font-semibold">Driver</div>
              <div className="font-semibold text-slate-800">{booking.driver_name || '—'}</div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500 font-semibold">Distance</div>
              <div className="font-semibold text-slate-800">{booking.distance_km} km</div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500 font-semibold">Declared Value</div>
              <div className="font-semibold text-slate-800">{formatINR(booking.cargo_value)}</div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500 font-semibold">SAC Code</div>
              <div className="font-semibold text-slate-800">{sac} (GTA Road)</div>
            </div>
          </div>

          {/* Freight Charges Table */}
          <table className="w-full border border-slate-200 rounded-xl overflow-hidden text-sm">
            <thead className="bg-slate-100 text-slate-700 text-xs uppercase">
              <tr>
                <th className="text-left px-4 py-2.5">Freight Description</th>
                <th className="text-right px-4 py-2.5">Amount (INR)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 tabular-nums">
              <tr><td className="px-4 py-2">Base Freight Charge</td><td className="px-4 py-2 text-right">{formatINR(booking.base_fare)}</td></tr>
              <tr><td className="px-4 py-2">Distance Charge ({booking.distance_km} km)</td><td className="px-4 py-2 text-right">{formatINR(booking.distance_charge)}</td></tr>
              {Number(booking.loading_charge) > 0 && (
                <tr><td className="px-4 py-2">Loading / Unloading Helpers ({booking.loading_helpers})</td><td className="px-4 py-2 text-right">{formatINR(booking.loading_charge)}</td></tr>
              )}
              {Number(booking.toll_estimate) > 0 && (
                <tr><td className="px-4 py-2">Estimated FASTag / Highway Tolls</td><td className="px-4 py-2 text-right">{formatINR(booking.toll_estimate)}</td></tr>
              )}
              {Number(booking.waiting_charge) > 0 && (
                <tr><td className="px-4 py-2">Detention / Waiting Charges</td><td className="px-4 py-2 text-right">{formatINR(booking.waiting_charge)}</td></tr>
              )}
              {Number(booking.discount_amount) > 0 && (
                <tr className="text-emerald-700"><td className="px-4 py-2">Promo Discount ({booking.promo_code})</td><td className="px-4 py-2 text-right">-{formatINR(booking.discount_amount)}</td></tr>
              )}
              <tr className="font-semibold bg-slate-50"><td className="px-4 py-2">Taxable Subtotal</td><td className="px-4 py-2 text-right">{formatINR(booking.subtotal)}</td></tr>
              <tr>
                <td className="px-4 py-2 text-xs text-slate-600">
                  GST ({booking.gst_rate}%) — {booking.gst_mode === 'rcm_5' ? 'Payable by Recipient under RCM' : booking.gst_mode === 'forward_18' ? 'Forward Charge (ITC Eligible)' : 'Exempt'}
                </td>
                <td className="px-4 py-2 text-right text-xs text-slate-600">
                  {booking.gst_mode === 'rcm_5' ? `(${formatINR(booking.gst_amount)} RCM)` : formatINR(booking.gst_amount)}
                </td>
              </tr>
              <tr className="bg-navy-900 text-white font-extrabold text-base">
                <td className="px-4 py-3">Total Payable</td>
                <td className="px-4 py-3 text-right">{formatINR(booking.total_fare)}</td>
              </tr>
            </tbody>
          </table>

          {/* RCM Compliance & Signatures */}
          <div className="text-[11px] text-slate-600 bg-amber-50 border border-amber-200 rounded-xl p-3">
            <strong>GST Notice:</strong>{' '}
            {booking.gst_mode === 'rcm_5'
              ? 'Tax is payable on Reverse Charge Basis (RCM @ 5%) by the registered consignor/consignee under Notification No. 13/2017-Central Tax (Rate).'
              : booking.gst_mode === 'forward_18'
              ? 'GST @ 18% charged under Forward Charge Mechanism. Eligible for Input Tax Credit (ITC) subject to GST Act rules.'
              : 'Exempt from GST as consignment freight falls under threshold limit.'}
          </div>

          <div className="grid grid-cols-3 gap-6 pt-4 text-center text-xs text-slate-600">
            <div className="border-t border-slate-300 pt-2">Consignor Signature</div>
            <div className="border-t border-slate-300 pt-2">Driver / Carrier ({booking.driver_name || '—'})</div>
            <div className="border-t border-slate-300 pt-2">
              Consignee POD {booking.pod_receiver_name ? `(${booking.pod_receiver_name})` : ''}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
