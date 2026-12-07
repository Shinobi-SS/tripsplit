export const CURRENCIES = [
  { code: 'INR', name: 'Indian Rupee', symbol: '₹', decimals: 2, locale: 'en-IN' },
  { code: 'USD', name: 'US Dollar', symbol: '$', decimals: 2, locale: 'en-US' },
  { code: 'EUR', name: 'Euro', symbol: '€', decimals: 2, locale: 'en-IE' },
  { code: 'GBP', name: 'British Pound', symbol: '£', decimals: 2, locale: 'en-GB' },
  { code: 'JPY', name: 'Japanese Yen', symbol: '¥', decimals: 0, locale: 'ja-JP' },
  { code: 'AUD', name: 'Australian Dollar', symbol: 'A$', decimals: 2, locale: 'en-AU' },
  { code: 'CAD', name: 'Canadian Dollar', symbol: 'C$', decimals: 2, locale: 'en-CA' },
  { code: 'SGD', name: 'Singapore Dollar', symbol: 'S$', decimals: 2, locale: 'en-SG' },
  { code: 'THB', name: 'Thai Baht', symbol: '฿', decimals: 2, locale: 'th-TH' },
  { code: 'AED', name: 'UAE Dirham', symbol: 'AED ', decimals: 2, locale: 'en-AE' },
];

export const TRAVEL_MODES = [
  { id: 'car/cab', label: 'Car / Cab', shortLabel: 'Cab' },
  { id: 'bus', label: 'Bus', shortLabel: 'Bus' },
  { id: 'train', label: 'Train', shortLabel: 'Train' },
  { id: 'flight', label: 'Flight', shortLabel: 'Flight' },
  { id: 'bike/two-wheeler', label: 'Bike / Two-Wheeler', shortLabel: 'Bike' },
  { id: 'walking', label: 'Walking', shortLabel: 'Walk' },
];

export const EXPENSE_CATEGORIES = [
  { id: 'stay', label: 'Stay & Lodging', color: '#0ea5e9', badgeClass: 'bg-sky-50 text-sky-700 border-sky-200' },
  { id: 'food', label: 'Food & Dining', color: '#f97316', badgeClass: 'bg-orange-50 text-orange-700 border-orange-200' },
  { id: 'transport', label: 'Transport', color: '#14b8a6', badgeClass: 'bg-teal-50 text-teal-700 border-teal-200' },
  { id: 'activities', label: 'Activities', color: '#8b5cf6', badgeClass: 'bg-violet-50 text-violet-700 border-violet-200' },
  { id: 'shopping', label: 'Shopping', color: '#ec4899', badgeClass: 'bg-pink-50 text-pink-700 border-pink-200' },
  { id: 'other', label: 'Other', color: '#64748b', badgeClass: 'bg-slate-100 text-slate-700 border-slate-200' },
];

export const CATEGORY_MAP = Object.fromEntries(
  EXPENSE_CATEGORIES.map((c) => [c.id, c])
);

export const TRAVEL_MODE_MAP = Object.fromEntries(
  TRAVEL_MODES.map((m) => [m.id, m])
);
