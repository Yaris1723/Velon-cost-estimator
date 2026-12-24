import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}


/** Indian digit grouping, e.g. 2640000 -> 26,40,000 */
export function formatNumber(value: number, maximumFractionDigits = 0) {
  return (value || 0).toLocaleString("en-IN", { maximumFractionDigits })
}

export function formatINR(value: number) {
  const rounded = Math.round(value || 0)
  return `${rounded < 0 ? "-" : ""}₹${formatNumber(Math.abs(rounded))}`
}
