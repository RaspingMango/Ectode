import jsQR from 'jsqr';
import * as ZXingNS from '@zxing/library';
import type { BarcodeFormat as ZXingBarcodeFormat, Result as ZXingResult } from '@zxing/library';
import { is2DBwippFormat, type CodeFormat } from './qrLogic';
import { normalizeOptionalQrEcc, type QrErrorCorrectionLevel } from './qrStyle';

export const ZXing: typeof ZXingNS =
  (ZXingNS as unknown as { BarcodeFormat?: unknown; default?: typeof ZXingNS }).BarcodeFormat
    ? ZXingNS
    : ((ZXingNS as unknown as { default: typeof ZXingNS }).default ?? ZXingNS);

export interface ScanLocation {
  topLeftCorner: { x: number; y: number };
  topRightCorner: { x: number; y: number };
  bottomRightCorner: { x: number; y: number };
  bottomLeftCorner: { x: number; y: number };
}

export interface ScanResult {
  data: string;
  format: CodeFormat;
  ecc?: QrErrorCorrectionLevel;
  location?: ScanLocation;
}

let cachedReader: ZXingNS.MultiFormatReader | null = null;
let cachedQrReader: ZXingNS.QRCodeReader | null = null;
let cachedQrHints: Map<ZXingNS.DecodeHintType, unknown> | null = null;

function getZxingReader(): ZXingNS.MultiFormatReader {
  if (cachedReader) return cachedReader;

  const reader = new ZXing.MultiFormatReader();
  const hints = new Map();
  hints.set(ZXing.DecodeHintType.POSSIBLE_FORMATS, [
    ZXing.BarcodeFormat.CODE_128,
    ZXing.BarcodeFormat.CODE_93,
    ZXing.BarcodeFormat.CODE_39,
    ZXing.BarcodeFormat.EAN_13,
    ZXing.BarcodeFormat.EAN_8,
    ZXing.BarcodeFormat.UPC_A,
    ZXing.BarcodeFormat.UPC_E,
    ZXing.BarcodeFormat.ITF,
    ZXing.BarcodeFormat.CODABAR,
    ZXing.BarcodeFormat.PDF_417,
    ZXing.BarcodeFormat.AZTEC,
    ZXing.BarcodeFormat.DATA_MATRIX,
  ]);
  hints.set(ZXing.DecodeHintType.TRY_HARDER, true);
  reader.setHints(hints);
  cachedReader = reader;
  return reader;
}

function getZxingQrReader(): {
  reader: ZXingNS.QRCodeReader;
  hints: Map<ZXingNS.DecodeHintType, unknown>;
} {
  if (!cachedQrReader) {
    cachedQrReader = new ZXing.QRCodeReader();
  }
  if (!cachedQrHints) {
    cachedQrHints = new Map<ZXingNS.DecodeHintType, unknown>([
      [ZXing.DecodeHintType.TRY_HARDER, true],
    ]);
  }
  return { reader: cachedQrReader, hints: cachedQrHints };
}

export function mapZxingFormatToCodeFormat(zxingFormat: ZXingBarcodeFormat): CodeFormat {
  switch (zxingFormat) {
    case ZXing.BarcodeFormat.CODE_128:
      return 'CODE_128';
    case ZXing.BarcodeFormat.CODE_93:
      return 'CODE_93';
    case ZXing.BarcodeFormat.CODE_39:
      return 'CODE_39';
    case ZXing.BarcodeFormat.EAN_13:
      return 'EAN_13';
    case ZXing.BarcodeFormat.EAN_8:
      return 'EAN_8';
    case ZXing.BarcodeFormat.UPC_A:
      return 'UPC_A';
    case ZXing.BarcodeFormat.UPC_E:
      return 'UPC_E';
    case ZXing.BarcodeFormat.ITF:
      return 'ITF';
    case ZXing.BarcodeFormat.CODABAR:
      return 'CODABAR';
    case ZXing.BarcodeFormat.PDF_417:
      return 'PDF_417';
    case ZXing.BarcodeFormat.DATA_MATRIX:
      return 'DATA_MATRIX';
    case ZXing.BarcodeFormat.AZTEC:
      return 'AZTEC';
    case ZXing.BarcodeFormat.QR_CODE:
    default:
      return 'QR_CODE';
  }
}

const WIN1252_REVERSE_BYTE: Record<number, number> = {
  0x20ac: 0x80,
  0x201a: 0x82,
  0x0192: 0x83,
  0x201e: 0x84,
  0x2026: 0x85,
  0x2020: 0x86,
  0x2021: 0x87,
  0x02c6: 0x88,
  0x2030: 0x89,
  0x0160: 0x8a,
  0x2039: 0x8b,
  0x0152: 0x8c,
  0x017d: 0x8e,
  0x2018: 0x91,
  0x2019: 0x92,
  0x201c: 0x93,
  0x201d: 0x94,
  0x2022: 0x95,
  0x2013: 0x96,
  0x2014: 0x97,
  0x02dc: 0x98,
  0x2122: 0x99,
  0x0161: 0x9a,
  0x203a: 0x9b,
  0x0153: 0x9c,
  0x017e: 0x9e,
  0x0178: 0x9f,
};

export function decodePdf417Text(raw: string): string {
  if (!raw) return raw;
  let hasHighByte = false;
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) {
    const code = raw.charCodeAt(i);
    if (code <= 0xff) {
      if (code >= 0x80) {
        hasHighByte = true;
      }
      bytes[i] = code;
      continue;
    }
    const win1252Byte = WIN1252_REVERSE_BYTE[code];
    if (win1252Byte !== undefined) {
      hasHighByte = true;
      bytes[i] = win1252Byte;
      continue;
    }
    return raw;
  }
  if (!hasHighByte) {
    return raw;
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return raw;
  }
}

export function normalizeScannedPayloadText(raw: string, format: CodeFormat): string {
  return is2DBwippFormat(format) ? decodePdf417Text(raw) : raw;
}

export function extractQrEccFromZxingResult(result: ZXingResult | null | undefined): QrErrorCorrectionLevel | undefined {
  if (!result) return undefined;
  const metadata = result.getResultMetadata?.();
  if (!metadata || typeof metadata.get !== 'function') return undefined;
  const rawEcc = metadata.get(ZXing.ResultMetadataType.ERROR_CORRECTION_LEVEL);
  return normalizeOptionalQrEcc(typeof rawEcc === 'string' ? rawEcc : rawEcc != null ? String(rawEcc) : undefined);
}

/**
 * Converts RGBA pixel buffer to 1-channel grayscale luminance array for ZXing
 */
export function rgbaToLuminance(
  rgba: Uint8ClampedArray,
  width: number,
  height: number
): Uint8ClampedArray {
  const len = width * height;
  const luminances = new Uint8ClampedArray(len);
  for (let i = 0; i < len; i++) {
    const offset = i * 4;
    const a = rgba[offset + 3];
    if (a === 0) {
      luminances[i] = 255;
    } else {
      const r = rgba[offset];
      const g = rgba[offset + 1];
      const b = rgba[offset + 2];
      luminances[i] = (r + 2 * g + b) >> 2;
    }
  }
  return luminances;
}

function cropLuminance(
  luminances: Uint8ClampedArray,
  srcWidth: number,
  srcHeight: number,
  location: ScanLocation
): { luminances: Uint8ClampedArray; width: number; height: number } | null {
  const xs = [
    location.topLeftCorner.x,
    location.topRightCorner.x,
    location.bottomRightCorner.x,
    location.bottomLeftCorner.x,
  ];
  const ys = [
    location.topLeftCorner.y,
    location.topRightCorner.y,
    location.bottomRightCorner.y,
    location.bottomLeftCorner.y,
  ];

  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);

  const boxW = maxX - minX;
  const boxH = maxY - minY;
  if (!Number.isFinite(boxW) || !Number.isFinite(boxH) || boxW <= 8 || boxH <= 8) {
    return null;
  }

  const pad = Math.max(12, Math.round(Math.max(boxW, boxH) * 0.25));
  const x0 = Math.max(0, Math.floor(minX) - pad);
  const y0 = Math.max(0, Math.floor(minY) - pad);
  const x1 = Math.min(srcWidth, Math.ceil(maxX) + pad);
  const y1 = Math.min(srcHeight, Math.ceil(maxY) + pad);

  const width = x1 - x0;
  const height = y1 - y0;
  if (width <= 0 || height <= 0 || (x0 === 0 && y0 === 0 && width === srcWidth && height === srcHeight)) {
    return null;
  }

  const out = new Uint8ClampedArray(width * height);
  for (let row = 0; row < height; row++) {
    const srcOffset = (y0 + row) * srcWidth + x0;
    out.set(luminances.subarray(srcOffset, srcOffset + width), row * width);
  }
  return { luminances: out, width, height };
}

function decodeQrWithZxingLuminance(
  luminances: Uint8ClampedArray,
  width: number,
  height: number
): ZXingResult | null {
  const { reader, hints } = getZxingQrReader();
  const source = new ZXing.RGBLuminanceSource(luminances, width, height);

  const attempts: ZXingNS.LuminanceSource[] = [source, source.invert()];
  for (const lumSource of attempts) {
    for (const Binarizer of [ZXing.HybridBinarizer, ZXing.GlobalHistogramBinarizer]) {
      try {
        const bitmap = new ZXing.BinaryBitmap(new Binarizer(lumSource));
        const res = reader.decode(bitmap, hints);
        if (res && res.getText()) {
          return res;
        }
      } catch {
        // Continue trying next binarizer or inverted contrast
      } finally {
        reader.reset();
      }
    }
  }

  return null;
}

export function extractQrEccFromImageData(
  imageData: ImageData,
  location?: ScanLocation
): QrErrorCorrectionLevel | undefined {
  const luminances = rgbaToLuminance(imageData.data, imageData.width, imageData.height);

  if (location) {
    const cropped = cropLuminance(luminances, imageData.width, imageData.height, location);
    if (cropped) {
      const croppedRes = decodeQrWithZxingLuminance(cropped.luminances, cropped.width, cropped.height);
      const croppedEcc = extractQrEccFromZxingResult(croppedRes);
      if (croppedEcc) return croppedEcc;
    }
  }

  const fullRes = decodeQrWithZxingLuminance(luminances, imageData.width, imageData.height);
  return extractQrEccFromZxingResult(fullRes);
}

/**
 * Scan RGBA ImageData using ZXing MultiFormatReader (1D barcodes)
 */
export function scanBarcodeWithZxing(imageData: ImageData): ScanResult | null {
  try {
    const reader = getZxingReader();
    const luminances = rgbaToLuminance(imageData.data, imageData.width, imageData.height);
    const source = new ZXing.RGBLuminanceSource(luminances, imageData.width, imageData.height);

    const sources: ZXingNS.LuminanceSource[] = [source, source.invert()];
    for (const lumSource of sources) {
      for (const Binarizer of [ZXing.HybridBinarizer, ZXing.GlobalHistogramBinarizer]) {
        try {
          const bitmap = new ZXing.BinaryBitmap(new Binarizer(lumSource));
          const result = reader.decodeWithState(bitmap);
          if (result && result.getText()) {
            const format = mapZxingFormatToCodeFormat(result.getBarcodeFormat());
            const rawText = result.getText();
            const data = normalizeScannedPayloadText(rawText, format);
            return {
              data,
              format,
              ...(format === 'QR_CODE' ? { ecc: extractQrEccFromZxingResult(result) } : {}),
            };
          }
        } catch {
          // Continue trying next binarizer or inverted contrast
        } finally {
          reader.reset();
        }
      }
    }

    return null;
  } catch {
    return null;
  }
}

/**
 * Scan raw ImageData for QR codes (via jsQR fast path + ZXing ECC/fallback) and 1D barcodes (via ZXing)
 */
export function scanImageData(imageData: ImageData): ScanResult | null {
  try {
    const code = jsQR(imageData.data, imageData.width, imageData.height, {
      inversionAttempts: 'attemptBoth',
    });
    if (code && code.data) {
      const ecc = extractQrEccFromImageData(imageData, code.location);
      return {
        data: code.data,
        format: 'QR_CODE',
        ...(ecc ? { ecc } : {}),
        location: code.location,
      };
    }
  } catch (err) {
    console.error('jsQR scanning error:', err);
  }

  const barcodeResult = scanBarcodeWithZxing(imageData);
  if (barcodeResult) return barcodeResult;

  // Fallback to ZXing QRCodeReader in case jsQR missed a dense or inverted QR code
  const luminances = rgbaToLuminance(imageData.data, imageData.width, imageData.height);
  const qrRes = decodeQrWithZxingLuminance(luminances, imageData.width, imageData.height);
  if (qrRes && qrRes.getText()) {
    const ecc = extractQrEccFromZxingResult(qrRes);
    return {
      data: qrRes.getText(),
      format: 'QR_CODE',
      ...(ecc ? { ecc } : {}),
    };
  }

  return null;
}

/**
 * Scan an HTML Image, Video, or Canvas element (with 90° fallback for vertical barcodes on static images)
 */
export async function scanImageSource(
  imageSource: HTMLImageElement | HTMLVideoElement | HTMLCanvasElement
): Promise<ScanResult | null> {
  const canvas = document.createElement('canvas');
  let width = 0;
  let height = 0;

  if (imageSource instanceof HTMLVideoElement) {
    width = imageSource.videoWidth;
    height = imageSource.videoHeight;
  } else if (imageSource instanceof HTMLImageElement) {
    width = imageSource.naturalWidth || imageSource.width;
    height = imageSource.naturalHeight || imageSource.height;
  } else {
    width = imageSource.width;
    height = imageSource.height;
  }

  if (!width || !height) return null;

  // Scale down if extremely large while maintaining crisp bar edges
  const maxDim = 1200;
  let scale = 1;
  if (width > maxDim || height > maxDim) {
    scale = Math.min(maxDim / width, maxDim / height);
  }

  canvas.width = Math.floor(width * scale);
  canvas.height = Math.floor(height * scale);

  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  ctx.drawImage(imageSource, 0, 0, canvas.width, canvas.height);
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const firstPass = scanImageData(imageData);
  if (firstPass) return firstPass;

  // For static images, retry rotated 90 degrees so vertical 1D barcodes also decode
  if (!(imageSource instanceof HTMLVideoElement)) {
    const rotCanvas = document.createElement('canvas');
    rotCanvas.width = canvas.height;
    rotCanvas.height = canvas.width;
    const rotCtx = rotCanvas.getContext('2d', { willReadFrequently: true });
    if (rotCtx) {
      rotCtx.translate(rotCanvas.width / 2, rotCanvas.height / 2);
      rotCtx.rotate(Math.PI / 2);
      rotCtx.drawImage(canvas, -canvas.width / 2, -canvas.height / 2);
      const rotData = rotCtx.getImageData(0, 0, rotCanvas.width, rotCanvas.height);
      const rotPass = scanImageData(rotData);
      if (rotPass) return rotPass;
    }
  }

  return null;
}

/**
 * Scan an image file (e.g. from file picker, screenshot upload, or drag-and-drop)
 */
export async function scanImageFile(file: File | Blob): Promise<ScanResult | null> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);

    img.onload = async () => {
      try {
        const result = await scanImageSource(img);
        URL.revokeObjectURL(url);
        resolve(result);
      } catch (err) {
        URL.revokeObjectURL(url);
        reject(err);
      }
    };

    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(new Error('Failed to load image for scanning: ' + err));
    };

    img.src = url;
  });
}
