export const APP_TIMEZONE = 'Asia/Kolkata';

const istDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: APP_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const istDateTimeFormatter = new Intl.DateTimeFormat('en-IN', {
  timeZone: APP_TIMEZONE,
  day: '2-digit',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hour12: true,
});

const istTimeOnlyFormatter = new Intl.DateTimeFormat('en-IN', {
  timeZone: APP_TIMEZONE,
  hour: '2-digit',
  minute: '2-digit',
  hour12: true,
});

export function getIstDateKey(isoOrMs: string | number): string {
  const d = new Date(isoOrMs);
  if (Number.isNaN(d.getTime())) return '';
  return istDateFormatter.format(d); // YYYY-MM-DD in Asia/Kolkata
}

export function formatIstDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Invalid date';
  return `${istDateTimeFormatter.format(d)} IST`;
}

export function formatIstTimeOnly(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Invalid';
  return `${istTimeOnlyFormatter.format(d)} IST`;
}

export function formatCountdown(
  targetIso: string,
  nowMs: number,
): {
  label: string;
  urgency: 'normal' | 'soon' | 'critical' | 'expired';
  msLeft: number;
} {
  const msLeft = new Date(targetIso).getTime() - nowMs;
  if (msLeft <= 0) {
    return { label: 'Expired', urgency: 'expired', msLeft: 0 };
  }
  const totalMins = Math.ceil(msLeft / 60_000);
  const hours = Math.floor(totalMins / 60);
  const mins = totalMins % 60;

  let label = '';
  if (hours >= 24) {
    const days = Math.floor(hours / 24);
    const remH = hours % 24;
    label = `${days}d ${remH}h`;
  } else if (hours > 0) {
    label = `${hours}h ${mins}m`;
  } else {
    label = `${mins}m`;
  }

  let urgency: 'normal' | 'soon' | 'critical' = 'normal';
  if (totalMins <= 30) urgency = 'critical';
  else if (totalMins <= 75) urgency = 'soon';

  return { label, urgency, msLeft };
}

export function toIstDateTimeLocalInput(ms: number): string {
  // Format a timestamp into YYYY-MM-DDTHH:mm in Asia/Kolkata
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: APP_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date(ms));

  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '00';
  const hour = get('hour') === '24' ? '00' : get('hour');
  return `${get('year')}-${get('month')}-${get('day')}T${hour}:${get('minute')}`;
}

export function parseIstDateTimeLocalInput(value: string): number {
  if (!value) return Number.NaN;
  // Interpret YYYY-MM-DDTHH:mm explicitly as +05:30 (Asia/Kolkata)
  const withOffset = `${value}:00+05:30`;
  return new Date(withOffset).getTime();
}
