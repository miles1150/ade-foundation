export function replaceProductBrand(copy: string, productName: string): string {
  return productName === 'Orca' ? copy : copy.replace(/\b(?:Orca|ORCA)\b/g, () => productName)
}
