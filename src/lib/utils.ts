import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

/**
 * Merges Tailwind CSS classes with clsx, resolving conflicts via tailwind-merge.
 */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

/**
 * Formats a number as currency (USD by default).
 */
export function formatCurrency(
  value: number,
  currency: string = 'USD',
  locale: string = 'en-US'
): string {
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

/**
 * Formats a number with locale-appropriate grouping separators.
 */
export function formatNumber(
  value: number,
  maximumFractionDigits: number = 0,
  locale: string = 'en-US'
): string {
  return new Intl.NumberFormat(locale, {
    maximumFractionDigits,
  }).format(value);
}

/**
 * Formats a decimal as a percentage string (e.g. 0.156 -> "15.6%").
 */
export function formatPercent(
  value: number,
  decimals: number = 1,
  locale: string = 'en-US'
): string {
  return new Intl.NumberFormat(locale, {
    style: 'percent',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}

/**
 * Formats ROAS as a multiplier string (e.g. 3.45 -> "3.45x").
 */
export function formatRoas(value: number, decimals: number = 2): string {
  return `${value.toFixed(decimals)}x`;
}
