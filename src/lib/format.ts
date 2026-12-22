const CURRENCY_SYMBOLS: Record<string, string> = {
  USD: '$',
  EUR: '€',
  GBP: '£',
  CAD: 'CA$',
};

export function formatDistance(miles: number, units: 'mi' | 'km' = 'mi'): string {
  if (units === 'km') {
    return `${(miles * 1.60934).toFixed(1)} km`;
  }
  return `${miles.toFixed(1)} mi`;
}

export function formatDuration(minutes: number): string {
  const rounded = Math.max(0, Math.round(minutes));
  const h = Math.floor(rounded / 60);
  const m = rounded % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export function formatMoney(amount: number, currency: 'USD' | 'EUR' | 'GBP' | 'CAD' = 'USD'): string {
  const sym = CURRENCY_SYMBOLS[currency] ?? '$';
  const sign = amount < 0 ? '-' : '';
  return `${sign}${sym}${Math.abs(amount).toFixed(2)}`;
}

export function formatMoneyCompact(amount: number, currency: 'USD' | 'EUR' | 'GBP' | 'CAD' = 'USD'): string {
  const sym = CURRENCY_SYMBOLS[currency] ?? '$';
  const sign = amount < 0 ? '-' : '';
  return `${sign}${sym}${Math.round(Math.abs(amount)).toLocaleString()}`;
}

export function formatElevation(feet: number, units: 'mi' | 'km' = 'mi'): string {
  if (units === 'km') {
    return `${Math.round(feet * 0.3048).toLocaleString()} m`;
  }
  return `${Math.round(feet).toLocaleString()} ft`;
}

export function categoryLabel(category: string): string {
  switch (category) {
    case 'scenic':
      return 'Scenic Overlook';
    case 'food':
      return 'Dining & Coffee';
    case 'fuel':
      return 'Fuel Stop';
    case 'ev_charge':
      return 'EV Fast Charge';
    case 'lodging':
      return 'Lodging';
    case 'activity':
      return 'Activity';
    case 'rest':
      return 'Rest / Start';
    default:
      return category;
  }
}

export function verificationLabel(status: string): string {
  switch (status) {
    case 'verified':
      return 'Places Verified';
    case 'hours_warning':
      return 'Check Window';
    default:
      return 'Unverified Flag';
  }
}
