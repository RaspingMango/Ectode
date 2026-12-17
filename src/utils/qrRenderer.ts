import QRCode from 'qrcode';
import JsBarcode from 'jsbarcode';
import {
  CodeFormat,
  DownloadImageFormat,
  getDownloadFileExtension,
  getJsBarcodeFormat,
  is1DBarcodeFormat,
  is2DBwippFormat,
  validateBarcodePayload,
} from './qrLogic';
import {
  DEFAULT_GRADIENT_COLOR,
  QrCustomStyle,
  applyGradientToBarcodeSvg,
  buildStyledQrGeometry,
  buildStyledQrSvgString,
  hasAdvancedQrCustomization,
  normalizeQrCustomStyle,
} from './qrStyle';
import { normalizeHexColor } from './color';
import {
  copyImageToDeviceClipboard,
  sanitizeDownloadFileName,
  saveFileToDevice,
} from './nativeFiles';
import { Bwipp2dFormat, build2dSvgString, generate2dDataUrl } from './pdf417Renderer';

export interface QrRenderOptions extends QrCustomStyle {
  width?: number;
  codeFormat?: CodeFormat;
  displayValue?: boolean;
  imageFormat?: 'png' | 'jpeg';
}

export const DEFAULT_QR_OPTIONS: Required<
  Pick<QrRenderOptions, 'fgColor' | 'bgColor' | 'ecc' | 'margin' | 'width' | 'codeFormat' | 'displayValue' | 'imageFormat'>
> = {
  fgColor: '#000000',
  bgColor: '#ffffff',
  ecc: 'M',
  margin: 2,
  width: 512,
  codeFormat: 'QR_CODE',
  displayValue: true,
  imageFormat: 'png',
};

function getBarcodeDimensions(targetWidth: number, margin: number) {
  const isThumb = targetWidth <= 200;
  const barWidth = isThumb ? 2 : targetWidth >= 850 ? 4 : 3;
  const barHeight = isThumb ? 72 : targetWidth >= 850 ? 180 : 130;
  const fontSize = isThumb ? 14 : targetWidth >= 850 ? 24 : 18;
  const pixelMargin = Math.max(8, margin * (isThumb ? 5 : 8));
  return { barWidth, barHeight, fontSize, pixelMargin };
}

function renderStyledQrDataUrlToCanvas(
  text: string,
  options: QrRenderOptions
): string {
  const style = normalizeQrCustomStyle(options);
  const sizePx = options.width || DEFAULT_QR_OPTIONS.width;
  const imageFormat = options.imageFormat || 'png';
  const geom = buildStyledQrGeometry(text, style);

  const canvas = document.createElement('canvas');
  canvas.width = sizePx;
  canvas.height = sizePx;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context is unavailable');
  }

  if (imageFormat === 'jpeg' || !style.transparentBg) {
    ctx.fillStyle = style.bgColor;
    ctx.fillRect(0, 0, sizePx, sizePx);
  } else {
    ctx.clearRect(0, 0, sizePx, sizePx);
  }

  const scale = sizePx / geom.totalUnits;
  ctx.save();
  ctx.scale(scale, scale);

  if (geom.dataPath) {
    if (style.useGradient) {
      const grad = ctx.createLinearGradient(0, 0, geom.totalUnits, geom.totalUnits);
      grad.addColorStop(0, style.fgColor);
      grad.addColorStop(1, style.gradientColor);
      ctx.fillStyle = grad;
    } else {
      ctx.fillStyle = style.fgColor;
    }
    ctx.fill(new Path2D(geom.dataPath), 'evenodd');
  }

  if (geom.bordersPath) {
    ctx.fillStyle = style.borderColor;
    ctx.fill(new Path2D(geom.bordersPath), 'evenodd');
  }

  if (geom.centersPath) {
    ctx.fillStyle = style.centerColor;
    ctx.fill(new Path2D(geom.centersPath), 'evenodd');
  }

  ctx.restore();

  return imageFormat === 'jpeg'
    ? canvas.toDataURL('image/jpeg', 0.95)
    : canvas.toDataURL('image/png');
}

/**
 * Generates a clean high-resolution data URL (PNG/JPEG) for QR codes and 1D barcodes
 */
export async function generateQrDataUrl(
  text: string,
  options: QrRenderOptions = {}
): Promise<string> {
  const opts = { ...DEFAULT_QR_OPTIONS, ...options };

  if (is2DBwippFormat(opts.codeFormat)) {
    const fmt = opts.codeFormat as Bwipp2dFormat;
    const validation = validateBarcodePayload(text, fmt);
    if (!validation.valid) {
      throw new Error(`Invalid ${fmt} barcode payload: ${validation.errorKey}`);
    }
    return generate2dDataUrl(validation.normalizedValue, opts, fmt);
  }

  if (is1DBarcodeFormat(opts.codeFormat)) {
    const validation = validateBarcodePayload(text, opts.codeFormat);
    if (!validation.valid) {
      throw new Error(`Invalid ${opts.codeFormat} barcode payload: ${validation.errorKey}`);
    }

    const { barWidth, barHeight, fontSize, pixelMargin } = getBarcodeDimensions(opts.width, opts.margin);
    const useTransparent = Boolean(opts.transparentBg) && opts.imageFormat !== 'jpeg';
    const showBarcodeText =
      options.displayValue !== undefined ? options.displayValue : !opts.hideBarcodeText;

    if (opts.useGradient) {
      const gradStart = normalizeHexColor(opts.fgColor, '#000000');
      const gradEnd = normalizeHexColor(opts.gradientColor || DEFAULT_GRADIENT_COLOR, DEFAULT_GRADIENT_COLOR);

      const maskCanvas = document.createElement('canvas');
      JsBarcode(maskCanvas, validation.normalizedValue, {
        format: getJsBarcodeFormat(opts.codeFormat),
        lineColor: '#000000',
        background: 'transparent',
        width: barWidth,
        height: barHeight,
        margin: pixelMargin,
        displayValue: showBarcodeText,
        font: 'monospace',
        fontOptions: 'bold',
        fontSize,
        textMargin: 6,
      });

      const maskCtx = maskCanvas.getContext('2d');
      if (maskCtx) {
        maskCtx.setTransform(1, 0, 0, 1, 0, 0);
        maskCtx.globalCompositeOperation = 'source-in';
        const grad = maskCtx.createLinearGradient(0, 0, maskCanvas.width, 0);
        grad.addColorStop(0, gradStart);
        grad.addColorStop(1, gradEnd);
        maskCtx.fillStyle = grad;
        maskCtx.fillRect(0, 0, maskCanvas.width, maskCanvas.height);
      }

      const outCanvas = document.createElement('canvas');
      outCanvas.width = maskCanvas.width;
      outCanvas.height = maskCanvas.height;
      const outCtx = outCanvas.getContext('2d');
      if (!outCtx) {
        throw new Error('Canvas 2D context is unavailable');
      }
      if (!useTransparent) {
        outCtx.fillStyle = opts.bgColor;
        outCtx.fillRect(0, 0, outCanvas.width, outCanvas.height);
      }
      outCtx.drawImage(maskCanvas, 0, 0);

      return opts.imageFormat === 'jpeg'
        ? outCanvas.toDataURL('image/jpeg', 0.95)
        : outCanvas.toDataURL('image/png');
    }

    const canvas = document.createElement('canvas');
    JsBarcode(canvas, validation.normalizedValue, {
      format: getJsBarcodeFormat(opts.codeFormat),
      lineColor: opts.fgColor,
      background: useTransparent ? 'transparent' : opts.bgColor,
      width: barWidth,
      height: barHeight,
      margin: pixelMargin,
      displayValue: showBarcodeText,
      font: 'monospace',
      fontOptions: 'bold',
      fontSize,
      textMargin: 6,
    });
    return opts.imageFormat === 'jpeg'
      ? canvas.toDataURL('image/jpeg', 0.95)
      : canvas.toDataURL('image/png');
  }

  try {
    if (hasAdvancedQrCustomization(opts)) {
      return renderStyledQrDataUrlToCanvas(text, opts);
    }

    if (opts.imageFormat === 'jpeg') {
      return await QRCode.toDataURL(text, {
        type: 'image/jpeg',
        rendererOpts: { quality: 0.95 },
        errorCorrectionLevel: opts.ecc,
        margin: opts.margin,
        width: opts.width,
        color: {
          dark: opts.fgColor,
          light: opts.bgColor,
        },
      });
    }

    return await QRCode.toDataURL(text, {
      errorCorrectionLevel: opts.ecc,
      margin: opts.margin,
      width: opts.width,
      color: {
        dark: opts.fgColor,
        light: opts.bgColor,
      },
    });
  } catch (err) {
    console.error('Error generating QR code data URL:', err);
    throw err;
  }
}

/**
 * Generates pristine vector SVG string for QR codes and 1D barcodes
 */
export async function generateQrSvg(
  text: string,
  options: QrRenderOptions = {}
): Promise<string> {
  const opts = { ...DEFAULT_QR_OPTIONS, ...options };

  if (is2DBwippFormat(opts.codeFormat)) {
    const fmt = opts.codeFormat as Bwipp2dFormat;
    const validation = validateBarcodePayload(text, fmt);
    if (!validation.valid) {
      throw new Error(`Invalid ${fmt} barcode payload: ${validation.errorKey}`);
    }
    return build2dSvgString(validation.normalizedValue, opts, fmt);
  }

  if (is1DBarcodeFormat(opts.codeFormat)) {
    const validation = validateBarcodePayload(text, opts.codeFormat);
    if (!validation.valid) {
      throw new Error(`Invalid ${opts.codeFormat} barcode payload: ${validation.errorKey}`);
    }

    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const { barWidth, barHeight, fontSize, pixelMargin } = getBarcodeDimensions(opts.width, opts.margin);
    const showBarcodeText =
      options.displayValue !== undefined ? options.displayValue : !opts.hideBarcodeText;
    JsBarcode(svg, validation.normalizedValue, {
      format: getJsBarcodeFormat(opts.codeFormat),
      lineColor: opts.fgColor,
      background: opts.transparentBg ? 'transparent' : opts.bgColor,
      width: barWidth,
      height: barHeight,
      margin: pixelMargin,
      displayValue: showBarcodeText,
      font: 'monospace',
      fontOptions: 'bold',
      fontSize,
      textMargin: 6,
    });
    const rawSvg = new XMLSerializer().serializeToString(svg);
    if (opts.useGradient) {
      return applyGradientToBarcodeSvg(rawSvg, opts.fgColor, opts.gradientColor);
    }
    return rawSvg;
  }

  try {
    if (hasAdvancedQrCustomization(opts)) {
      return buildStyledQrSvgString(text, opts);
    }

    return await QRCode.toString(text, {
      type: 'svg',
      errorCorrectionLevel: opts.ecc,
      margin: opts.margin,
      width: opts.width,
      color: {
        dark: opts.fgColor,
        light: opts.bgColor,
      },
    });
  } catch (err) {
    console.error('Error generating QR SVG:', err);
    throw err;
  }
}

/**
 * Download pristine QR or barcode as PNG, SVG, or JPEG file
 */
export async function downloadQr(
  text: string,
  fileName: string = 'ectode-code',
  format: DownloadImageFormat = 'png',
  options: QrRenderOptions = {}
): Promise<{ saved: boolean; fileName: string }> {
  const fullFileName = sanitizeDownloadFileName(fileName, getDownloadFileExtension(format));

  if (format === 'svg') {
    const svgStr = await generateQrSvg(text, options);
    return saveFileToDevice({
      fileName: fullFileName,
      mimeType: 'image/svg+xml',
      textContent: svgStr,
    });
  }

  const imageFormat = format === 'jpeg' ? 'jpeg' : 'png';
  const mimeType = imageFormat === 'jpeg' ? 'image/jpeg' : 'image/png';
  const dataUrl = await generateQrDataUrl(text, {
    ...options,
    width: 1024,
    imageFormat,
  });
  return saveFileToDevice({
    fileName: fullFileName,
    mimeType,
    dataUrl,
  });
}

/**
 * Copies the pristine QR or barcode image directly to clipboard
 */
export async function copyQrToClipboard(
  text: string,
  options: QrRenderOptions = {}
): Promise<boolean> {
  try {
    const dataUrl = await generateQrDataUrl(text, { ...options, width: 768 });
    return await copyImageToDeviceClipboard(dataUrl, 'Ectode');
  } catch (e) {
    console.warn('Clipboard write failed:', e);
    return false;
  }
}
