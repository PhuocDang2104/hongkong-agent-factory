// Fixed at build time. Never use an origin supplied by the input record or request.
export const studioOrigin = 'https://' + (import.meta.env.VITE_ATOMS_STUDIO_HOST || 'studio.example.invalid')
export const alternateOrigin = 'https://' + (import.meta.env.VITE_ATOMS_ALT_HOST || 'alternate.example.invalid')
export const sheetOrigin = 'https://' + (import.meta.env.VITE_ATOMS_SHEET_HOST || 'sheets.example.invalid')

// Keep relative fixture paths. Strip only our exact origin at the final source field.
export function localTenderSource(line: string) {
  const field = line.lastIndexOf(' | ') + 3
  if (field < 3 || !line.startsWith(studioOrigin + '/tenders.html#', field)) return line
  return line.slice(0, field) + line.slice(field + studioOrigin.length)
}
