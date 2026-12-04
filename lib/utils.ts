/**
 * Joins class names, skipping falsy ones. There is no tailwind-merge here, so
 * callers add classes rather than override ones the component already sets.
 */
export function cn(...classes: (string | false | null | undefined)[]): string {
  return classes.filter(Boolean).join(" ");
}
