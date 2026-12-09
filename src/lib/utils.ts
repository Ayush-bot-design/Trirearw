import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDate(dateInput: any): string {
  if (!dateInput) return "";
  try {
    // If it's a string, try parsing it
    // Handle string inputs like '2024-03-22' specifically to avoid timezone shifts
    if (typeof dateInput === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateInput)) {
      const [year, month, day] = dateInput.split('-');
      return `${day.padStart(2, '0')}/${month.padStart(2, '0')}/${year}`;
    }
    const date = new Date(dateInput);
    if (isNaN(date.getTime())) return "";
    
    const day = String(date.getDate()).padStart(2, '0');
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const year = date.getFullYear();
    
    return `${day}/${month}/${year}`;
  } catch (error) {
    return "";
  }
}

/**
 * Checks if an EMI (invoice) is due within 3 days.
 * @param dueDateStr Date string of the due date (e.g. '2024-03-22')
 * @param status Current status of the invoice
 * @returns boolean true if due within 3 days (inclusive of today, tomorrow, etc.) and unpaid
 */
export function isEmiDueWithin3Days(dueDateStr: string, status: string): boolean {
  if (status === 'Paid') return false;
  if (!dueDateStr) return false;
  
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  
  const dueDate = new Date(dueDateStr);
  dueDate.setHours(0, 0, 0, 0);
  
  const diffTime = dueDate.getTime() - today.getTime();
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  
  // Return true if due within 3 days (e.g. 0 = today, 1 = tomorrow, 2 = day after, 3 = three days from now)
  return diffDays >= 0 && diffDays <= 3;
}


