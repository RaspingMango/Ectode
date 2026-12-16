import QRCode from 'qrcode';
import { normalizeHexColor } from './color';

export type QrShapeStyle =
  | 'square'
  | 'rounded'
  | 'horizontal'
  | 'classy'
  | 'extra-rounded'
  | 'organic'
  | 'diamond'
  | 'dots';

export type QrBorderStyle =
  | 'square'
  | 'rounded'
  | 'circle'
  | 'leaf-tl'
  | 'leaf-diag'
  | 'leaf-diag-alt'
  | 'squircle-dot'
  | 'leaf-br';

export type QrCenterStyle =
  | 'square'
  | 'rounded'
  | 'circle'
  | 'leaf'
  | 'starburst'
  | 'star'
  | 'diamond'
  | 'plus';

export type QrErrorCorrectionLevel = 'L' | 'M' | 'Q' | 'H';

export function normalizeOptionalQrEcc(raw?: unknown): QrErrorCorrectionLevel | undefined {
  if (typeof raw !== 'string') return undefined;
  const upper = raw.trim().toUpperCase();
  if (upper === 'L' || upper === 'M' || upper === 'Q' || upper === 'H') {
    return upper;
  }
  return undefined;
}

export function normalizeQrEcc(
  raw?: unknown,
  fallback: QrErrorCorrectionLevel = 'M'
): QrErrorCorrectionLevel {
  return normalizeOptionalQrEcc(raw) ?? fallback;
}

export interface QrCustomStyle {
  fgColor?: string;
  bgColor?: string;
  ecc?: QrErrorCorrectionLevel;
  margin?: number;
  shapeStyle?: QrShapeStyle;
  transparentBg?: boolean;
  useGradient?: boolean;
  gradientColor?: string;
  hideBarcodeText?: boolean;
  borderStyle?: QrBorderStyle;
  borderColor?: string;
  centerStyle?: QrCenterStyle;
  centerColor?: string;
}

export interface ResolvedQrCustomStyle {
  fgColor: string;
  bgColor: string;
  ecc: QrErrorCorrectionLevel;
  margin: number;
  shapeStyle: QrShapeStyle;
  transparentBg: boolean;
  useGradient: boolean;
  gradientColor: string;
  hideBarcodeText: boolean;
  borderStyle: QrBorderStyle;
  borderColor: string;
  centerStyle: QrCenterStyle;
  centerColor: string;
}

export const QR_SHAPE_STYLES: readonly QrShapeStyle[] = [
  'square',
  'rounded',
  'horizontal',
  'classy',
  'extra-rounded',
  'organic',
  'diamond',
  'dots',
] as const;

export const QR_BORDER_STYLES: readonly QrBorderStyle[] = [
  'square',
  'rounded',
  'circle',
  'leaf-tl',
  'leaf-diag',
  'leaf-diag-alt',
  'squircle-dot',
  'leaf-br',
] as const;

export const QR_CENTER_STYLES: readonly QrCenterStyle[] = [
  'square',
  'rounded',
  'circle',
  'leaf',
  'starburst',
  'star',
  'diamond',
  'plus',
] as const;

export const DEFAULT_GRADIENT_COLOR = '#2e6c31';

export function normalizeQrCustomStyle(style?: QrCustomStyle | null): ResolvedQrCustomStyle {
  const fgColor = style?.fgColor || '#000000';
  return {
    fgColor,
    bgColor: style?.bgColor || '#ffffff',
    ecc: normalizeQrEcc(style?.ecc, 'M'),
    margin: typeof style?.margin === 'number' && style.margin >= 0 ? style.margin : 2,
    shapeStyle: style?.shapeStyle || 'square',
    transparentBg: Boolean(style?.transparentBg),
    useGradient: Boolean(style?.useGradient),
    gradientColor: style?.gradientColor || DEFAULT_GRADIENT_COLOR,
    hideBarcodeText: Boolean(style?.hideBarcodeText),
    borderStyle: style?.borderStyle || 'square',
    borderColor: style?.borderColor || fgColor,
    centerStyle: style?.centerStyle || 'square',
    centerColor: style?.centerColor || fgColor,
  };
}

export function hasAdvancedQrCustomization(style?: QrCustomStyle | null): boolean {
  const s = normalizeQrCustomStyle(style);
  return (
    s.shapeStyle !== 'square' ||
    s.transparentBg ||
    s.useGradient ||
    s.hideBarcodeText ||
    s.borderStyle !== 'square' ||
    s.centerStyle !== 'square' ||
    s.borderColor.toLowerCase() !== s.fgColor.toLowerCase() ||
    s.centerColor.toLowerCase() !== s.fgColor.toLowerCase()
  );
}

export function getQrStyleCacheKey(style?: QrCustomStyle | null): string {
  const s = normalizeQrCustomStyle(style);
  return [
    s.fgColor.toLowerCase(),
    s.bgColor.toLowerCase(),
    s.ecc,
    s.margin,
    s.shapeStyle,
    s.transparentBg ? '1' : '0',
    s.useGradient ? `g:${s.gradientColor.toLowerCase()}` : '0',
    s.hideBarcodeText ? 'nt' : 't',
    s.borderStyle,
    s.borderColor.toLowerCase(),
    s.centerStyle,
    s.centerColor.toLowerCase(),
  ].join('|');
}

export function isFinderModule(row: number, col: number, size: number): boolean {
  if (row < 7 && col < 7) return true;
  if (row < 7 && col >= size - 7) return true;
  if (row >= size - 7 && col < 7) return true;
  return false;
}

function fmt(n: number): string {
  return Number(n.toFixed(4)).toString();
}

export function buildRoundedRectPath(
  x: number,
  y: number,
  w: number,
  h: number,
  tl: number,
  tr: number,
  br: number,
  bl: number
): string {
  const maxR = Math.min(w, h) / 2;
  const rTL = Math.max(0, Math.min(tl, maxR));
  const rTR = Math.max(0, Math.min(tr, maxR));
  const rBR = Math.max(0, Math.min(br, maxR));
  const rBL = Math.max(0, Math.min(bl, maxR));

  const parts: string[] = [`M ${fmt(x + rTL)} ${fmt(y)}`];

  parts.push(`L ${fmt(x + w - rTR)} ${fmt(y)}`);
  if (rTR > 0) {
    parts.push(`A ${fmt(rTR)} ${fmt(rTR)} 0 0 1 ${fmt(x + w)} ${fmt(y + rTR)}`);
  }

  parts.push(`L ${fmt(x + w)} ${fmt(y + h - rBR)}`);
  if (rBR > 0) {
    parts.push(`A ${fmt(rBR)} ${fmt(rBR)} 0 0 1 ${fmt(x + w - rBR)} ${fmt(y + h)}`);
  }

  parts.push(`L ${fmt(x + rBL)} ${fmt(y + h)}`);
  if (rBL > 0) {
    parts.push(`A ${fmt(rBL)} ${fmt(rBL)} 0 0 1 ${fmt(x)} ${fmt(y + h - rBL)}`);
  }

  parts.push(`L ${fmt(x)} ${fmt(y + rTL)}`);
  if (rTL > 0) {
    parts.push(`A ${fmt(rTL)} ${fmt(rTL)} 0 0 1 ${fmt(x + rTL)} ${fmt(y)}`);
  }

  parts.push('Z');
  return parts.join(' ');
}

export function buildCirclePath(cx: number, cy: number, r: number): string {
  return [
    `M ${fmt(cx + r)} ${fmt(cy)}`,
    `A ${fmt(r)} ${fmt(r)} 0 1 0 ${fmt(cx - r)} ${fmt(cy)}`,
    `A ${fmt(r)} ${fmt(r)} 0 1 0 ${fmt(cx + r)} ${fmt(cy)}`,
    'Z',
  ].join(' ');
}

export function buildStarPolygonPath(
  cx: number,
  cy: number,
  points: number,
  outerR: number,
  innerR: number,
  startAngleRad = -Math.PI / 2
): string {
  const total = points * 2;
  const coords: string[] = [];
  for (let i = 0; i < total; i += 1) {
    const angle = startAngleRad + (i * Math.PI) / points;
    const r = i % 2 === 0 ? outerR : innerR;
    const x = cx + Math.cos(angle) * r;
    const y = cy + Math.sin(angle) * r;
    coords.push(`${i === 0 ? 'M' : 'L'} ${fmt(x)} ${fmt(y)}`);
  }
  coords.push('Z');
  return coords.join(' ');
}

export function buildChamferedModulePath(
  x: number,
  y: number,
  w: number,
  h: number,
  tl: number,
  tr: number,
  br: number,
  bl: number
): string {
  return [
    `M ${fmt(x + tl)} ${fmt(y)}`,
    `L ${fmt(x + w - tr)} ${fmt(y)}`,
    `L ${fmt(x + w)} ${fmt(y + tr)}`,
    `L ${fmt(x + w)} ${fmt(y + h - br)}`,
    `L ${fmt(x + w - br)} ${fmt(y + h)}`,
    `L ${fmt(x + bl)} ${fmt(y + h)}`,
    `L ${fmt(x)} ${fmt(y + h - bl)}`,
    `L ${fmt(x)} ${fmt(y + tl)}`,
    'Z',
  ].join(' ');
}

export function buildSingleModulePath(
  x: number,
  y: number,
  shape: QrShapeStyle,
  neighbors: { top: boolean; right: boolean; bottom: boolean; left: boolean }
): string {
  const { top, right, bottom, left } = neighbors;
  const overlapW = right ? 1.015 : 1;
  const overlapH = bottom ? 1.015 : 1;
  const isolated = !top && !right && !bottom && !left;

  switch (shape) {
    case 'dots':
      return buildCirclePath(x + 0.5, y + 0.5, 0.43);

    case 'rounded': {
      const r = 0.26;
      return buildRoundedRectPath(
        x,
        y,
        overlapW,
        overlapH,
        !top && !left ? r : 0,
        !top && !right ? r : 0,
        !bottom && !right ? r : 0,
        !bottom && !left ? r : 0
      );
    }

    case 'horizontal': {
      const insetY = 0.1;
      const barH = 0.8;
      const barW = right ? 1.015 : 1;
      return buildRoundedRectPath(
        x,
        y + insetY,
        barW,
        barH,
        !left ? 0.4 : 0,
        !right ? 0.4 : 0,
        !right ? 0.4 : 0,
        !left ? 0.4 : 0
      );
    }

    case 'classy': {
      return buildRoundedRectPath(
        x,
        y,
        overlapW,
        overlapH,
        0,
        !top && !right ? 0.48 : 0,
        0,
        !bottom && !left ? 0.48 : 0
      );
    }

    case 'extra-rounded': {
      const r = 0.49;
      return buildRoundedRectPath(
        x,
        y,
        overlapW,
        overlapH,
        !top && !left ? r : 0,
        !top && !right ? r : 0,
        !bottom && !right ? r : 0,
        !bottom && !left ? r : 0
      );
    }

    case 'organic': {
      if (isolated) {
        return buildCirclePath(x + 0.5, y + 0.5, 0.43);
      }
      const r = 0.47;
      return buildRoundedRectPath(
        x,
        y,
        overlapW,
        overlapH,
        !top && !left ? r : 0,
        !top && !right ? r : 0,
        !bottom && !right ? r : 0,
        !bottom && !left ? r : 0
      );
    }

    case 'diamond': {
      if (isolated) {
        return buildStarPolygonPath(x + 0.5, y + 0.5, 2, 0.48, 0.48, 0);
      }
      const cut = 0.3;
      return buildChamferedModulePath(
        x,
        y,
        overlapW,
        overlapH,
        !top && !left ? cut : 0,
        !top && !right ? cut : 0,
        !bottom && !right ? cut : 0,
        !bottom && !left ? cut : 0
      );
    }

    case 'square':
    default:
      return `M ${fmt(x)} ${fmt(y)} h ${fmt(overlapW)} v ${fmt(overlapH)} h -${fmt(overlapW)} Z`;
  }
}

export function buildFinderBorderPath(ox: number, oy: number, style: QrBorderStyle): string {
  switch (style) {
    case 'rounded':
      return [
        buildRoundedRectPath(ox, oy, 7, 7, 1.85, 1.85, 1.85, 1.85),
        buildRoundedRectPath(ox + 1, oy + 1, 5, 5, 1.1, 1.1, 1.1, 1.1),
      ].join(' ');

    case 'circle':
      return [
        buildCirclePath(ox + 3.5, oy + 3.5, 3.5),
        buildCirclePath(ox + 3.5, oy + 3.5, 2.5),
      ].join(' ');

    case 'leaf-tl':
      return [
        buildRoundedRectPath(ox, oy, 7, 7, 0, 2.25, 2.25, 2.25),
        buildRoundedRectPath(ox + 1, oy + 1, 5, 5, 0, 1.45, 1.45, 1.45),
      ].join(' ');

    case 'leaf-diag':
      return [
        buildRoundedRectPath(ox, oy, 7, 7, 2.35, 0, 2.35, 0),
        buildRoundedRectPath(ox + 1, oy + 1, 5, 5, 1.5, 0, 1.5, 0),
      ].join(' ');

    case 'leaf-diag-alt':
      return [
        buildRoundedRectPath(ox, oy, 7, 7, 0, 2.35, 0, 2.35),
        buildRoundedRectPath(ox + 1, oy + 1, 5, 5, 0, 1.5, 0, 1.5),
      ].join(' ');

    case 'squircle-dot':
      return [
        buildRoundedRectPath(ox, oy, 7, 7, 1.85, 1.85, 1.85, 1.85),
        buildCirclePath(ox + 3.5, oy + 3.5, 2.4),
      ].join(' ');

    case 'leaf-br':
      return [
        buildRoundedRectPath(ox, oy, 7, 7, 2.25, 2.25, 0, 2.25),
        buildRoundedRectPath(ox + 1, oy + 1, 5, 5, 1.45, 1.45, 0, 1.45),
      ].join(' ');

    case 'square':
    default:
      return [
        `M ${fmt(ox)} ${fmt(oy)} h 7 v 7 h -7 Z`,
        `M ${fmt(ox + 1)} ${fmt(oy + 1)} h 5 v 5 h -5 Z`,
      ].join(' ');
  }
}

export function buildFinderCenterPath(ox: number, oy: number, style: QrCenterStyle): string {
  const cx = ox + 3.5;
  const cy = oy + 3.5;
  switch (style) {
    case 'rounded':
      return buildRoundedRectPath(ox + 2, oy + 2, 3, 3, 0.85, 0.85, 0.85, 0.85);

    case 'circle':
      return buildCirclePath(cx, cy, 1.5);

    case 'leaf':
      return buildRoundedRectPath(ox + 2, oy + 2, 3, 3, 0, 1.25, 1.25, 1.25);

    case 'starburst':
      return buildStarPolygonPath(cx, cy, 12, 1.62, 1.26, -Math.PI / 2);

    case 'star':
      return buildStarPolygonPath(cx, cy, 5, 1.68, 0.74, -Math.PI / 2);

    case 'diamond':
      return [
        `M ${fmt(cx)} ${fmt(cy - 1.65)}`,
        `L ${fmt(cx + 1.65)} ${fmt(cy)}`,
        `L ${fmt(cx)} ${fmt(cy + 1.65)}`,
        `L ${fmt(cx - 1.65)} ${fmt(cy)}`,
        'Z',
      ].join(' ');

    case 'plus': {
      const a = 0.58; // half thickness
      const b = 1.5; // half extent
      return [
        `M ${fmt(cx - a)} ${fmt(cy - b)}`,
        `L ${fmt(cx + a)} ${fmt(cy - b)}`,
        `L ${fmt(cx + a)} ${fmt(cy - a)}`,
        `L ${fmt(cx + b)} ${fmt(cy - a)}`,
        `L ${fmt(cx + b)} ${fmt(cy + a)}`,
        `L ${fmt(cx + a)} ${fmt(cy + a)}`,
        `L ${fmt(cx + a)} ${fmt(cy + b)}`,
        `L ${fmt(cx - a)} ${fmt(cy + b)}`,
        `L ${fmt(cx - a)} ${fmt(cy + a)}`,
        `L ${fmt(cx - b)} ${fmt(cy + a)}`,
        `L ${fmt(cx - b)} ${fmt(cy - a)}`,
        `L ${fmt(cx - a)} ${fmt(cy - a)}`,
        'Z',
      ].join(' ');
    }

    case 'square':
    default:
      return `M ${fmt(ox + 2)} ${fmt(oy + 2)} h 3 v 3 h -3 Z`;
  }
}

export interface StyledQrGeometry {
  matrixSize: number;
  margin: number;
  totalUnits: number;
  dataPath: string;
  bordersPath: string;
  centersPath: string;
}

export function buildStyledQrGeometry(
  text: string,
  style: ResolvedQrCustomStyle
): StyledQrGeometry {
  const qr = QRCode.create(text, { errorCorrectionLevel: style.ecc });
  const size = qr.modules.size;
  const margin = style.margin;
  const isDark = (r: number, c: number) =>
    r >= 0 && c >= 0 && r < size && c < size ? Boolean(qr.modules.get(r, c)) : false;

  const dataSegments: string[] = [];
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (!isDark(r, c) || isFinderModule(r, c, size)) continue;
      dataSegments.push(
        buildSingleModulePath(margin + c, margin + r, style.shapeStyle, {
          top: isDark(r - 1, c),
          right: isDark(r, c + 1),
          bottom: isDark(r + 1, c),
          left: isDark(r, c - 1),
        })
      );
    }
  }

  const finderOrigins: Array<[number, number]> = [
    [margin, margin],
    [margin + size - 7, margin],
    [margin, margin + size - 7],
  ];

  const bordersPath = finderOrigins
    .map(([ox, oy]) => buildFinderBorderPath(ox, oy, style.borderStyle))
    .join(' ');
  const centersPath = finderOrigins
    .map(([ox, oy]) => buildFinderCenterPath(ox, oy, style.centerStyle))
    .join(' ');

  return {
    matrixSize: size,
    margin,
    totalUnits: size + margin * 2,
    dataPath: dataSegments.join(' '),
    bordersPath,
    centersPath,
  };
}

export function buildStyledQrSvgString(
  text: string,
  options: QrCustomStyle & { width?: number } = {}
): string {
  const style = normalizeQrCustomStyle(options);
  const pixelWidth = options.width || 512;
  const geom = buildStyledQrGeometry(text, style);

  const defs = style.useGradient
    ? `<defs><linearGradient id="ectode-qr-grad" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="${style.fgColor}"/><stop offset="100%" stop-color="${style.gradientColor}"/></linearGradient></defs>`
    : '';

  const bgRect = style.transparentBg
    ? ''
    : `<rect width="${geom.totalUnits}" height="${geom.totalUnits}" fill="${style.bgColor}"/>`;

  const dataFill = style.useGradient ? 'url(#ectode-qr-grad)' : style.fgColor;

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${geom.totalUnits} ${geom.totalUnits}" width="${pixelWidth}" height="${pixelWidth}" shape-rendering="geometricPrecision">`,
    defs,
    bgRect,
    geom.dataPath ? `<path d="${geom.dataPath}" fill="${dataFill}" fill-rule="evenodd"/>` : '',
    `<path d="${geom.bordersPath}" fill="${style.borderColor}" fill-rule="evenodd"/>`,
    `<path d="${geom.centersPath}" fill="${style.centerColor}" fill-rule="evenodd"/>`,
    `</svg>`,
  ]
    .filter(Boolean)
    .join('');
}

export function applyGradientToBarcodeSvg(
  svgMarkup: string,
  fgColor: string,
  gradientColor: string = DEFAULT_GRADIENT_COLOR
): string {
  const gradStart = normalizeHexColor(fgColor, '#000000');
  const gradEnd = normalizeHexColor(gradientColor || DEFAULT_GRADIENT_COLOR, DEFAULT_GRADIENT_COLOR);

  const viewBoxMatch = svgMarkup.match(/viewBox=["']0\s+0\s+([\d.]+)\s+([\d.]+)["']/i);
  const widthAttrMatch = svgMarkup.match(/<svg[^>]*\swidth=["']([\d.]+)(?:px)?["']/i);
  const gradEndX = viewBoxMatch?.[1] || widthAttrMatch?.[1] || '300';

  const defsMarkup = `<defs><linearGradient id="ectode-barcode-grad" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${gradEndX}" y2="0"><stop offset="0%" stop-color="${gradStart}"/><stop offset="100%" stop-color="${gradEnd}"/></linearGradient></defs>`;

  const withDefs = svgMarkup.replace(/(<svg\b[^>]*>)/i, `$1${defsMarkup}`);

  return withDefs.replace(/<g\b([^>]*)>/gi, (_full, attrs: string) => {
    let nextAttrs = attrs.replace(/\sfill=["'][^"']*["']/gi, '');
    nextAttrs = nextAttrs.replace(/\sstyle=["'][^"']*["']/gi, (styleAttr: string) => {
      const cleaned = styleAttr
        .replace(/^(\s*style=["'])/i, '')
        .replace(/["']$/, '')
        .replace(/fill\s*:[^;]+;?/gi, '')
        .trim();
      return cleaned ? ` style="${cleaned}"` : '';
    });
    return `<g${nextAttrs} fill="url(#ectode-barcode-grad)">`;
  });
}
