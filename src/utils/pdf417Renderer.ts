import bwipjs from 'bwip-js';
import { normalizeHexColor } from './color';
import { DEFAULT_GRADIENT_COLOR, QrCustomStyle, normalizeQrCustomStyle } from './qrStyle';

export interface Pdf417Matrix {
  cols: number;
  rows: number;
  rowAspect: number;
  modules: Uint8Array;
}

export interface Pdf417RenderOptions extends QrCustomStyle {
  width?: number;
  imageFormat?: 'png' | 'jpeg';
}

export function buildPdf417Matrix(text: string): Pdf417Matrix {
  const payload = text.trim();
  if (!payload) {
    throw new Error('Cannot generate PDF417 for empty payload');
  }

  const hasNonAscii = /[^\x00-\x7F]/.test(payload);
  const bwipOptions = hasNonAscii
    ? {
        bcid: 'pdf417',
        text: `^ECI000026${payload.replace(/\^/g, '^^')}`,
        parsefnc: true,
      }
    : {
        bcid: 'pdf417',
        text: payload,
      };

  const symbols = bwipjs.raw(bwipOptions);
  const sym = symbols?.[0];
  if (!sym || !('pixx' in sym) || !sym.pixx || !sym.pixs?.length) {
    throw new Error('PDF417 symbol generation returned an empty matrix');
  }

  const cols = sym.pixx;
  const rows = Math.max(1, Math.floor(sym.pixs.length / cols));
  const rowAspect = Math.max(1, Math.round(sym.pixy / rows) || 3);

  return {
    cols,
    rows,
    rowAspect,
    modules: Uint8Array.from(sym.pixs),
  };
}

export function buildPdf417Runs(matrix: Pdf417Matrix): Array<{ row: number; colStart: number; span: number }> {
  const runs: Array<{ row: number; colStart: number; span: number }> = [];
  const { cols, rows, modules } = matrix;

  for (let r = 0; r < rows; r += 1) {
    const rowOffset = r * cols;
    let c = 0;
    while (c < cols) {
      if (!modules[rowOffset + c]) {
        c += 1;
        continue;
      }
      const start = c;
      while (c < cols && modules[rowOffset + c]) {
        c += 1;
      }
      runs.push({ row: r, colStart: start, span: c - start });
    }
  }

  return runs;
}

export function buildPdf417SvgString(
  text: string,
  options: Pdf417RenderOptions = {}
): string {
  const style = normalizeQrCustomStyle(options);
  const matrix = buildPdf417Matrix(text);
  const runs = buildPdf417Runs(matrix);

  const quietModules = Math.max(2, style.margin * 2);
  const unitW = matrix.cols + quietModules * 2;
  const unitH = matrix.rows * matrix.rowAspect + quietModules * 2;

  const targetWidth = options.width || 512;
  const scale = Math.max(1, targetWidth / unitW);
  const svgW = Math.round(unitW * scale);
  const svgH = Math.round(unitH * scale);

  const pathData = runs
    .map(
      ({ row, colStart, span }) =>
        `M${quietModules + colStart} ${quietModules + row * matrix.rowAspect}h${span}v${matrix.rowAspect}h-${span}Z`
    )
    .join('');

  const fg = normalizeHexColor(style.fgColor, '#000000');
  const bg = normalizeHexColor(style.bgColor, '#ffffff');
  const gradEnd = normalizeHexColor(style.gradientColor || DEFAULT_GRADIENT_COLOR, DEFAULT_GRADIENT_COLOR);

  const defs = style.useGradient
    ? `<defs><linearGradient id="ectode-pdf417-grad" x1="0%" y1="0%" x2="100%" y2="0%"><stop offset="0%" stop-color="${fg}"/><stop offset="100%" stop-color="${gradEnd}"/></linearGradient></defs>`
    : '';

  const bgRect = style.transparentBg
    ? ''
    : `<rect width="${unitW}" height="${unitH}" fill="${bg}"/>`;

  const fillAttr = style.useGradient ? 'url(#ectode-pdf417-grad)' : fg;

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${unitW} ${unitH}" width="${svgW}" height="${svgH}" shape-rendering="crispEdges">`,
    defs,
    bgRect,
    pathData ? `<path d="${pathData}" fill="${fillAttr}"/>` : '',
    '</svg>',
  ]
    .filter(Boolean)
    .join('');
}

export function generatePdf417DataUrl(
  text: string,
  options: Pdf417RenderOptions = {}
): string {
  const style = normalizeQrCustomStyle(options);
  const matrix = buildPdf417Matrix(text);
  const runs = buildPdf417Runs(matrix);

  const targetWidth = options.width || 512;
  const imageFormat = options.imageFormat || 'png';
  const useTransparent = style.transparentBg && imageFormat !== 'jpeg';

  const quietModules = Math.max(2, style.margin * 2);
  const totalUnitW = matrix.cols + quietModules * 2;
  const scaleX = Math.max(2, Math.min(8, Math.round(targetWidth / totalUnitW)));
  const scaleY = scaleX * matrix.rowAspect;
  const padPx = quietModules * scaleX;

  const canvas = document.createElement('canvas');
  canvas.width = matrix.cols * scaleX + padPx * 2;
  canvas.height = matrix.rows * scaleY + padPx * 2;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context is unavailable');
  }

  if (!useTransparent) {
    ctx.fillStyle = normalizeHexColor(style.bgColor, '#ffffff');
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  } else {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  }

  const fg = normalizeHexColor(style.fgColor, '#000000');
  if (style.useGradient) {
    const gradEnd = normalizeHexColor(
      style.gradientColor || DEFAULT_GRADIENT_COLOR,
      DEFAULT_GRADIENT_COLOR
    );
    const grad = ctx.createLinearGradient(padPx, 0, canvas.width - padPx, 0);
    grad.addColorStop(0, fg);
    grad.addColorStop(1, gradEnd);
    ctx.fillStyle = grad;
  } else {
    ctx.fillStyle = fg;
  }

  for (const { row, colStart, span } of runs) {
    ctx.fillRect(
      padPx + colStart * scaleX,
      padPx + row * scaleY,
      span * scaleX,
      scaleY
    );
  }

  return imageFormat === 'jpeg'
    ? canvas.toDataURL('image/jpeg', 0.95)
    : canvas.toDataURL('image/png');
}

export function renderPdf417MatrixToLuminance(
  matrix: Pdf417Matrix,
  scaleX: number = 3,
  padModules: number = 4
): { luminances: Uint8ClampedArray; width: number; height: number } {
  const scaleY = scaleX * matrix.rowAspect;
  const padX = padModules * scaleX;
  const padY = padModules * scaleX;
  const width = matrix.cols * scaleX + padX * 2;
  const height = matrix.rows * scaleY + padY * 2;
  const luminances = new Uint8ClampedArray(width * height);
  luminances.fill(255);

  for (let r = 0; r < matrix.rows; r += 1) {
    const rowOffset = r * matrix.cols;
    for (let c = 0; c < matrix.cols; c += 1) {
      if (!matrix.modules[rowOffset + c]) continue;
      for (let dy = 0; dy < scaleY; dy += 1) {
        const y = padY + r * scaleY + dy;
        for (let dx = 0; dx < scaleX; dx += 1) {
          luminances[y * width + padX + c * scaleX + dx] = 0;
        }
      }
    }
  }

  return { luminances, width, height };
}
