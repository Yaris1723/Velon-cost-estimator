import { clsx, type ClassValue } from "clsx"
import { format, isValid } from "date-fns"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}


/** Indian digit grouping, e.g. 2640000 -> 26,40,000 */
export function formatNumber(value: number, maximumFractionDigits = 0) {
  return (value || 0).toLocaleString("en-IN", { maximumFractionDigits })
}

/** Shows a saved yyyy-MM-dd date, or "No date" when it is empty or damaged. */
export function formatDate(value: string, pattern: string) {
  const date = new Date(value)
  return isValid(date) ? format(date, pattern) : "No date"
}

export function formatINR(value: number) {
  const rounded = Math.round(value || 0)
  return `${rounded < 0 ? "-" : ""}₹${formatNumber(Math.abs(rounded))}`
}
