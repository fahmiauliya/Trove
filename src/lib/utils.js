import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

// shadcn/ui's class helper: joins class names and lets later Tailwind classes win.
export function cn(...inputs) {
  return twMerge(clsx(inputs));
}
