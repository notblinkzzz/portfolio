/**
 * Reads a CSS duration custom property in milliseconds. The CSS build rewrites "1000ms" as "1s" and
 * "900ms" as ".9s", so the unit has to be read too (parseFloat alone turns "1s" into 1ms).
 */
export function readCssMs(styles: CSSStyleDeclaration, name: string, fallback: number) {
  const value = styles.getPropertyValue(name).trim();
  const amount = parseFloat(value);
  if (!Number.isFinite(amount)) return fallback;
  return value.endsWith("ms") ? amount : amount * 1000;
}
