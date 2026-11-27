import { format } from 'date-fns';

export const formatMoney = (minorUnits: number, symbol = 'Rs') =>
  `${symbol} ${(minorUnits / 100).toLocaleString()}`;
export const formatDate = (d: Date | string) => format(new Date(d), 'dd MMM yyyy');
