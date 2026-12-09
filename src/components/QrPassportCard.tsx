import { ExternalLink, Printer, QrCode } from 'lucide-react';
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import { useApp } from '../context/AppContext';
import type { Donation } from '../types/domain';
import {
  DIET_TYPE_LABELS,
  FOOD_CATEGORY_META,
  getAllergenChips,
} from '../utils/formatters';
import { formatIstDateTime } from '../utils/time';

interface QrPassportCardProps {
  donation: Donation;
  sourceName: string;
}

export function QrPassportCard({ donation, sourceName }: QrPassportCardProps) {
  const { navigateTo } = useApp();
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  const token = donation.qr_token ?? '';
  const passportPath = token ? `/passport/${token}` : '';
  const fullPassportUrl = passportPath
    ? `${window.location.origin}${passportPath}`
    : '';
  const allergens = getAllergenChips(donation);

  useEffect(() => {
    if (!fullPassportUrl) {
      setQrDataUrl('');
      return;
    }
    let active = true;
    QRCode.toDataURL(fullPassportUrl, {
      width: 180,
      margin: 2,
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [fullPassportUrl]);

  if (!token) {
    return null;
  }

  return (
    <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <QrCode className="w-5 h-5 text-green-700" />
          <h2 className="text-lg font-semibold text-slate-900">
            QR Food Passport
          </h2>
        </div>
        <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-semibold bg-green-50 text-green-900 border border-green-200">
          Donor-only tray label
        </span>
      </div>

      {/* Printable tray label area */}
      <div
        id="tray-label-print-area"
        className="flex flex-col sm:flex-row items-start gap-5 bg-slate-50 border border-slate-200 rounded-2xl p-4"
      >
        <div className="shrink-0 bg-white border border-slate-200 rounded-xl p-2 flex items-center justify-center w-[164px] h-[164px]">
          {qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt={`QR Food Passport for ${donation.food}`}
              className="w-[148px] h-[148px] object-contain"
            />
          ) : (
            <span className="text-xs text-slate-500 text-center">
              Generating QR...
            </span>
          )}
        </div>

        <div className="flex-1 space-y-2 text-xs sm:text-sm">
          <p className="font-bold text-slate-900 text-base">
            {FOOD_CATEGORY_META[donation.food_category].emoji} {donation.food}
          </p>
          <p className="text-slate-700">
            <span className="font-semibold">Source:</span> {sourceName} ·{' '}
            {DIET_TYPE_LABELS[donation.diet_type]}
          </p>
          <p className="text-slate-700 tabular-nums">
            <span className="font-semibold">Prepared:</span>{' '}
            {formatIstDateTime(donation.prepared_at)}
          </p>
          <p className="text-slate-700 tabular-nums">
            <span className="font-semibold">Pickup / Use before:</span>{' '}
            {formatIstDateTime(donation.pickup_end)}
          </p>
          <p className="text-slate-700">
            <span className="font-semibold">Allergens:</span> {allergens.summary}
          </p>
          <p className="text-[11px] text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
            General guidance, does not certify food safety. Read-only label; scanning never modifies any reservation or pickup status.
          </p>
        </div>
      </div>

      <p className="text-xs text-slate-500 break-all">
        Encoded passport URL: <span className="font-medium">{passportPath}</span>
      </p>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => window.print()}
          className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-slate-800 bg-slate-100 rounded-xl hover:bg-slate-200 transition-colors cursor-pointer"
        >
          <Printer className="w-4 h-4" />
          <span>Print tray label</span>
        </button>

        <button
          type="button"
          onClick={() => navigateTo('passport', token)}
          className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-green-700 rounded-xl hover:bg-green-800 transition-colors cursor-pointer"
        >
          <ExternalLink className="w-4 h-4" />
          <span>Open Public Passport Page</span>
        </button>
      </div>
    </section>
  );
}
