export interface OneClientCursorOptions {
  isLight: boolean
  accentColor: string
  pixel?: boolean
}

export interface OneClientCursorPair {
  defaultCursor: string
  pointerCursor: string
}

const DEFAULT_ACCENT = '#2B4BFF'

function sanitizeHexColor(hex: string): string {
  const clean = hex.trim()
  if (/^#[0-9a-fA-F]{6}$/.test(clean)) return clean.toUpperCase()
  if (/^#[0-9a-fA-F]{8}$/.test(clean)) return clean.slice(0, 7).toUpperCase()
  return DEFAULT_ACCENT
}

function encodeSvgCursor(svg: string, hotspotX: number, hotspotY: number, fallback: 'auto' | 'pointer'): string {
  const encoded = encodeURIComponent(svg)
    .replace(/%20/g, ' ')
    .replace(/%3D/g, '=')
    .replace(/%3A/g, ':')
    .replace(/%2F/g, '/')
  return `url("data:image/svg+xml,${encoded}") ${hotspotX} ${hotspotY}, ${fallback}`
}

function buildSmoothArrowSvg(isLight: boolean, accent: string): string {
  const fillTop = isLight ? '#1C2430' : '#FFFFFF'
  const fillBottom = isLight ? '#111722' : '#E6ECFF'
  const stroke = isLight ? '#FFFFFF' : '#0B1018'
  const shadowOpacity = isLight ? '0.24' : '0.36'
  const shadowStrokeWidth = isLight ? '1.85' : '1.5'
  const arrowPath = 'M3 2.2V17.9L7.0 14.3L9.9 20.1C10.1 20.5 10.6 20.65 11.0 20.45L12.1 19.9C12.5 19.7 12.65 19.2 12.45 18.8L9.65 13.15L15.1 12.75L3 2.2Z'

  return `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="ocArrowFill" x1="3" y1="2" x2="15" y2="20" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="${fillTop}"/><stop offset="100%" stop-color="${fillBottom}"/></linearGradient></defs><g opacity="${shadowOpacity}"><path transform="translate(0.85 1.25)" d="${arrowPath}" fill="#060A14" stroke="#060A14" stroke-width="${shadowStrokeWidth}" stroke-linejoin="round" stroke-linecap="round"/></g><path d="${arrowPath}" fill="url(#ocArrowFill)" stroke="${stroke}" stroke-width="1.45" stroke-linejoin="round" stroke-linecap="round"/><line x1="9.6" y1="15.7" x2="10.85" y2="18.25" stroke="${accent}" stroke-width="1.45" stroke-linecap="round"/></svg>`
}

function buildSmoothPointerSvg(isLight: boolean, accent: string): string {
  const fillTop = isLight ? '#1C2430' : '#FFFFFF'
  const fillBottom = isLight ? '#111722' : '#E6ECFF'
  const stroke = isLight ? '#FFFFFF' : '#0B1018'
  const shadowOpacity = isLight ? '0.24' : '0.36'
  const shadowStrokeWidth = isLight ? '1.85' : '1.45'
  const creaseColor = isLight ? 'rgba(255,255,255,0.22)' : 'rgba(11,16,24,0.22)'

  const handPath = 'M7.5 11.4V3.9C7.5 2.9 8.15 2.2 9 2.2C9.85 2.2 10.5 2.9 10.5 3.9V9.6C10.9 8.95 11.55 8.55 12.2 8.65C12.85 8.75 13.3 9.25 13.4 9.9C13.8 9.35 14.4 9.1 15.05 9.25C15.65 9.4 16.1 9.9 16.15 10.55C16.55 10.15 17.15 10.05 17.7 10.3C18.25 10.55 18.55 11.1 18.55 11.8V15.4C18.55 17.45 17.45 19.2 15.7 19.8H8.6C7.15 18.45 5.65 16.25 4.45 14.25C3.95 13.45 4.15 12.4 4.9 11.95C5.6 11.55 6.45 11.75 6.95 12.45L7.5 13.15V11.4Z'

  return `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="ocHandFill" x1="6" y1="2" x2="18" y2="21" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="${fillTop}"/><stop offset="100%" stop-color="${fillBottom}"/></linearGradient></defs><g opacity="${shadowOpacity}"><path transform="translate(0.8 1.25)" d="${handPath}" fill="#060A14" stroke="#060A14" stroke-width="${shadowStrokeWidth}" stroke-linejoin="round" stroke-linecap="round"/><rect x="8.8" y="20.1" width="7.6" height="2.4" rx="1.1" fill="#060A14" stroke="#060A14" stroke-width="1.2"/></g><path d="${handPath}" fill="url(#ocHandFill)" stroke="${stroke}" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round"/><path d="M10.5 9.8V11.5M13.4 10.1V11.7M16.15 10.8V12.1" stroke="${creaseColor}" stroke-width="0.9" stroke-linecap="round"/><rect x="8.3" y="19.1" width="7.6" height="2.4" rx="1.1" fill="${accent}" stroke="${stroke}" stroke-width="1.15"/></svg>`
}

const PIXEL_ARROW_GRID: readonly string[] = [
  '........................',
  '........................',
  '........................',
  '...X....................',
  '...XX...................',
  '...XXX..................',
  '...XXXX.................',
  '...XXXXX................',
  '...XXXXXX...............',
  '...XXXXXXX..............',
  '...XXXXXXXX.............',
  '...XXXXXXXXX............',
  '...XXXXXXXXXX...........',
  '...XXXXXX...............',
  '...XX..XX...............',
  '...X...XX...............',
  '........XX..............',
  '........XX..............',
  '.........AA.............',
  '.........AA.............',
  '........................',
  '........................',
  '........................',
  '........................',
]

const PIXEL_POINTER_GRID: readonly string[] = [
  '........................',
  '........................',
  '........................',
  '........XX..............',
  '........XX..............',
  '........XX..............',
  '........XX..............',
  '........XX..............',
  '........XX.XX...........',
  '........XX.XX.XX........',
  '........XX.XX.XX.XX.....',
  '........XXXXXXXXXXX.....',
  '.....XX.XXXXXXXXXXX.....',
  '....XXXXXXXXXXXXXXX.....',
  '.....XXXXXXXXXXXXXX.....',
  '......XXXXXXXXXXXXX.....',
  '.......XXXXXXXXXXX......',
  '........XXXXXXXXX.......',
  '.........AAAAAAA........',
  '.........AAAAAAA........',
  '........................',
  '........................',
  '........................',
  '........................',
]

function scanGridRuns(grid: boolean[][]): string {
  let d = ''
  for (let y = 0; y < grid.length; y++) {
    const row = grid[y]
    let x = 0
    while (x < row.length) {
      if (!row[x]) {
        x++
        continue
      }
      const start = x
      while (x < row.length && row[x]) x++
      d += `M${start} ${y}h${x - start}v1h-${x - start}z`
    }
  }
  return d
}

function buildPixelCursorSvg(grid: readonly string[], isLight: boolean, accent: string): string {
  const height = grid.length
  const width = grid[0].length
  const makeBoolGrid = () => Array.from({ length: height }, () => Array<boolean>(width).fill(false))

  const fillGrid = makeBoolGrid()
  const accentGrid = makeBoolGrid()
  const borderGrid = makeBoolGrid()
  const shadowGrid = makeBoolGrid()

  const isForeground = (y: number, x: number): boolean => {
    if (y < 0 || y >= height || x < 0 || x >= width) return false
    const ch = grid[y][x]
    return ch === 'X' || ch === 'A'
  }

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const ch = grid[y][x]
      if (ch === 'X') {
        fillGrid[y][x] = true
      } else if (ch === 'A') {
        accentGrid[y][x] = true
      } else {
        let touchesFg = false
        for (let dy = -1; dy <= 1 && !touchesFg; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (isForeground(y + dy, x + dx)) {
              touchesFg = true
              break
            }
          }
        }
        if (touchesFg) borderGrid[y][x] = true
      }
    }
  }

  for (let y = 1; y < height; y++) {
    for (let x = 1; x < width; x++) {
      const isOccupied = fillGrid[y][x] || accentGrid[y][x] || borderGrid[y][x]
      if (!isOccupied && (borderGrid[y - 1][x - 1] || fillGrid[y - 1][x - 1] || accentGrid[y - 1][x - 1])) {
        shadowGrid[y][x] = true
      }
    }
  }

  const fill = isLight ? '#18202C' : '#F8FAFF'
  const stroke = isLight ? '#FFFFFF' : '#0B1018'
  const shadow = isLight ? 'rgba(15,23,42,0.28)' : 'rgba(0,0,0,0.34)'

  const shadowD = scanGridRuns(shadowGrid)
  const borderD = scanGridRuns(borderGrid)
  const fillD = scanGridRuns(fillGrid)
  const accentD = scanGridRuns(accentGrid)

  return `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg">${shadowD ? `<path d="${shadowD}" fill="${shadow}"/>` : ''}<path d="${borderD}" fill="${stroke}"/><path d="${fillD}" fill="${fill}"/><path d="${accentD}" fill="${accent}"/></svg>`
}

function buildPixelArrowSvg(isLight: boolean, accent: string): string {
  return buildPixelCursorSvg(PIXEL_ARROW_GRID, isLight, accent)
}

function buildPixelPointerSvg(isLight: boolean, accent: string): string {
  return buildPixelCursorSvg(PIXEL_POINTER_GRID, isLight, accent)
}

/**
 * Generates OneClient-aligned SVG data-URI cursors that adapt to theme polarity,
 * accent color, and Minecraft pixel-art mode.
 */
export function buildOneClientCursors(options: OneClientCursorOptions): OneClientCursorPair {
  const accent = sanitizeHexColor(options.accentColor)
  if (options.pixel) {
    return {
      defaultCursor: encodeSvgCursor(buildPixelArrowSvg(options.isLight, accent), 2, 2, 'auto'),
      pointerCursor: encodeSvgCursor(buildPixelPointerSvg(options.isLight, accent), 8, 2, 'pointer'),
    }
  }
  return {
    defaultCursor: encodeSvgCursor(buildSmoothArrowSvg(options.isLight, accent), 3, 2, 'auto'),
    pointerCursor: encodeSvgCursor(buildSmoothPointerSvg(options.isLight, accent), 9, 2, 'pointer'),
  }
}
