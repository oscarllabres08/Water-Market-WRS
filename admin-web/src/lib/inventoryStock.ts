/** Alert when tracked stock is at or below this count (pieces). */
export const LOW_STOCK_THRESHOLD = 10;

export type CatalogCategory = 'water' | 'other' | 'ice' | 'bottled_water';

export type SaleUnit = 'pc' | 'case';

export function saleUnitOf(value: unknown): SaleUnit {
  return value === 'case' ? 'case' : 'pc';
}

/** Only bottled water can be sold per case. Everything else stays per piece. */
export function storedSaleUnit(category: CatalogCategory, unit: SaleUnit): SaleUnit {
  return category === 'bottled_water' ? unit : 'pc';
}

export function priceUnitWord(category: CatalogCategory, unit: SaleUnit | null | undefined): string {
  return category === 'bottled_water' && unit === 'case' ? 'case' : 'pc';
}

function stockWord(unit: SaleUnit, count: number): string {
  if (unit === 'case') return count === 1 ? 'case' : 'cases';
  return 'pcs';
}

export function tracksStock(category: CatalogCategory): boolean {
  return category === 'other' || category === 'ice' || category === 'bottled_water';
}

export function isLowStock(stockQuantity: number | null | undefined): boolean {
  if (stockQuantity == null) return false;
  return stockQuantity <= LOW_STOCK_THRESHOLD;
}

export function stockLabel(stockQuantity: number | null | undefined, unit: SaleUnit = 'pc'): string {
  if (stockQuantity == null) return '';
  if (stockQuantity <= 0) return 'Out of stock';
  const word = stockWord(unit, stockQuantity);
  if (isLowStock(stockQuantity)) return `Low stock · ${stockQuantity} ${word} left`;
  return `${stockQuantity} ${word} in stock`;
}
