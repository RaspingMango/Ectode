import {
  BARCODE_FORMATS,
  CodeFormat,
  StoredQrItem,
  is1DBarcodeFormat,
  parseQrContent,
  resolveSafeCodeFormat,
  suggestFolderForType,
} from './qrLogic';
import {
  DEFAULT_GRADIENT_COLOR,
  QrBorderStyle,
  QrCenterStyle,
  QrShapeStyle,
} from './qrStyle';

export type GeneratorTemplate =
  | 'text'
  | 'url'
  | 'wifi'
  | 'ticket'
  | 'loyalty'
  | 'barcode'
  | 'vcard'
  | 'phone'
  | 'email'
  | 'custom';

export type QrFormatTemplate = Exclude<GeneratorTemplate, 'barcode' | 'custom'>;

export const QR_FORMAT_TEMPLATES: readonly QrFormatTemplate[] = [
  'text',
  'url',
  'wifi',
  'ticket',
  'loyalty',
  'vcard',
  'phone',
  'email',
];

export function getOrderedCodeStandards(): CodeFormat[] {
  return ['QR_CODE', ...BARCODE_FORMATS];
}

export interface CodeEditorDraft {
  existingId?: string;
  isFavorite?: boolean;
  source?: 'camera' | 'screen' | 'file' | 'generated';
  template: GeneratorTemplate;
  textContent: string;
  urlContent: string;
  wifiSsid: string;
  wifiPass: string;
  wifiAuth: 'WPA' | 'WEP' | 'nopass';
  wifiHidden: boolean;
  ticketEvent: string;
  ticketSeat: string;
  ticketCode: string;
  loyaltyStore: string;
  loyaltyNumber: string;
  barcodeFormat: CodeFormat;
  barcodeValue: string;
  vcardName: string;
  vcardPhone: string;
  vcardEmail: string;
  vcardOrg: string;
  phoneNumber: string;
  emailAddress: string;
  title: string;
  folderId: string;
  notes: string;
  fgColor: string;
  bgColor: string;
  ecc: 'L' | 'M' | 'Q' | 'H';
  shapeStyle: QrShapeStyle;
  transparentBg: boolean;
  useGradient: boolean;
  gradientColor: string;
  hideBarcodeText: boolean;
  borderStyle: QrBorderStyle;
  borderColor?: string;
  centerStyle: QrCenterStyle;
  centerColor?: string;
}

export function unescapeWifiField(value: string): string {
  return value.replace(/\\([\\;,:"])/g, '$1');
}

function splitUnescapedSemicolons(input: string): string[] {
  const parts: string[] = [];
  let current = '';
  let escaped = false;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    if (escaped) {
      current += `\\${ch}`;
      escaped = false;
      continue;
    }
    if (ch === '\\') {
      escaped = true;
      continue;
    }
    if (ch === ';') {
      parts.push(current);
      current = '';
      continue;
    }
    current += ch;
  }
  if (escaped) {
    current += '\\';
  }
  if (current) {
    parts.push(current);
  }
  return parts;
}

export function parseWifiPayload(raw: string): {
  ssid: string;
  pass: string;
  auth: 'WPA' | 'WEP' | 'nopass';
  hidden: boolean;
} {
  const trimmed = raw.trim();
  const body = trimmed.replace(/^wifi:/i, '').replace(/;;$/, '');
  const tokens = splitUnescapedSemicolons(body);

  let ssid = '';
  let pass = '';
  let auth: 'WPA' | 'WEP' | 'nopass' = 'WPA';
  let hidden = false;

  for (const token of tokens) {
    const colonIdx = token.indexOf(':');
    if (colonIdx <= 0) continue;
    const key = token.slice(0, colonIdx).trim().toUpperCase();
    const val = unescapeWifiField(token.slice(colonIdx + 1));

    if (key === 'S') {
      ssid = val;
    } else if (key === 'P') {
      pass = val;
    } else if (key === 'T') {
      const normalized = val.trim().toUpperCase();
      if (normalized === 'WEP') auth = 'WEP';
      else if (normalized === 'NOPASS' || normalized === 'NONE' || normalized === '') auth = 'nopass';
      else auth = 'WPA';
    } else if (key === 'H') {
      hidden = val.trim().toLowerCase() === 'true';
    }
  }

  return { ssid, pass, auth, hidden };
}

export function parseContactPayload(raw: string): {
  name: string;
  phone: string;
  email: string;
  org: string;
} {
  const trimmed = raw.trim();
  if (/^MECARD:/i.test(trimmed)) {
    const body = trimmed.replace(/^MECARD:/i, '').replace(/;;$/, '');
    const tokens = splitUnescapedSemicolons(body);
    let name = '';
    let phone = '';
    let email = '';
    let org = '';
    for (const token of tokens) {
      const idx = token.indexOf(':');
      if (idx <= 0) continue;
      const key = token.slice(0, idx).trim().toUpperCase();
      const val = unescapeWifiField(token.slice(idx + 1).trim());
      if (key === 'N' && !name) name = val.replace(/,/g, ' ').replace(/\s+/g, ' ').trim();
      else if (key === 'TEL' && !phone) phone = val;
      else if (key === 'EMAIL' && !email) email = val;
      else if (key === 'ORG' && !org) org = val;
    }
    return { name, phone, email, org };
  }

  const fnMatch = trimmed.match(/(?:^|\r?\n)FN(?:;[^:]*)?:([^\r\n]+)/i);
  const nMatch = trimmed.match(/(?:^|\r?\n)N(?:;[^:]*)?:([^\r\n]+)/i);
  const telMatch = trimmed.match(/(?:^|\r?\n)TEL(?:;[^:]*)?:([^\r\n]+)/i);
  const emailMatch = trimmed.match(/(?:^|\r?\n)EMAIL(?:;[^:]*)?:([^\r\n]+)/i);
  const orgMatch = trimmed.match(/(?:^|\r?\n)ORG(?:;[^:]*)?:([^\r\n]+)/i);

  let name = fnMatch ? fnMatch[1].trim() : '';
  if (!name && nMatch) {
    name = nMatch[1]
      .split(';')
      .map((part) => part.trim())
      .filter(Boolean)
      .reverse()
      .join(' ');
  }

  return {
    name,
    phone: telMatch ? telMatch[1].trim() : '',
    email: emailMatch ? emailMatch[1].trim() : '',
    org: orgMatch ? orgMatch[1].replace(/;/g, ' ').replace(/\s+/g, ' ').trim() : '',
  };
}

export function buildCodeEditorDraft(params: {
  rawContent: string;
  codeFormat?: CodeFormat;
  existingItem?: StoredQrItem | null;
  title?: string;
  folderId?: string;
  notes?: string;
  isFavorite?: boolean;
  source?: 'camera' | 'screen' | 'file' | 'generated';
  fgColor?: string;
  bgColor?: string;
  ecc?: 'L' | 'M' | 'Q' | 'H';
}): CodeEditorDraft {
  const rawContent = params.rawContent || '';
  const trimmed = rawContent.trim();
  const safeFormat = resolveSafeCodeFormat(
    rawContent,
    params.existingItem?.codeFormat || params.codeFormat || 'QR_CODE'
  );
  const parsed = parseQrContent(rawContent, safeFormat);

  const draft: CodeEditorDraft = {
    existingId: params.existingItem?.id,
    isFavorite: params.isFavorite ?? params.existingItem?.isFavorite ?? false,
    source: params.existingItem?.source || params.source || 'generated',
    template: 'text',
    textContent: rawContent,
    urlContent: 'https://',
    wifiSsid: '',
    wifiPass: '',
    wifiAuth: 'WPA',
    wifiHidden: false,
    ticketEvent: '',
    ticketSeat: '',
    ticketCode: '',
    loyaltyStore: '',
    loyaltyNumber: '',
    barcodeFormat: is1DBarcodeFormat(safeFormat) ? safeFormat : 'CODE_128',
    barcodeValue: is1DBarcodeFormat(safeFormat) ? trimmed : '',
    vcardName: '',
    vcardPhone: '',
    vcardEmail: '',
    vcardOrg: '',
    phoneNumber: '',
    emailAddress: '',
    title: params.title ?? params.existingItem?.title ?? parsed.displayTitle,
    folderId: params.folderId ?? params.existingItem?.folderId ?? suggestFolderForType(parsed.type),
    notes: params.notes ?? params.existingItem?.notes ?? '',
    fgColor: params.fgColor ?? params.existingItem?.style?.fgColor ?? '#000000',
    bgColor: params.bgColor ?? params.existingItem?.style?.bgColor ?? '#ffffff',
    ecc: params.ecc ?? params.existingItem?.style?.ecc ?? 'M',
    shapeStyle: params.existingItem?.style?.shapeStyle ?? 'square',
    transparentBg: Boolean(params.existingItem?.style?.transparentBg),
    useGradient: Boolean(params.existingItem?.style?.useGradient),
    gradientColor: params.existingItem?.style?.gradientColor ?? DEFAULT_GRADIENT_COLOR,
    hideBarcodeText: Boolean(params.existingItem?.style?.hideBarcodeText),
    borderStyle: params.existingItem?.style?.borderStyle ?? 'square',
    borderColor: params.existingItem?.style?.borderColor,
    centerStyle: params.existingItem?.style?.centerStyle ?? 'square',
    centerColor: params.existingItem?.style?.centerColor,
  };

  if (is1DBarcodeFormat(safeFormat)) {
    draft.template = 'barcode';
    draft.barcodeFormat = safeFormat;
    draft.barcodeValue = trimmed;
    return draft;
  }

  if (parsed.type === 'wifi') {
    const wifi = parseWifiPayload(trimmed);
    draft.template = 'wifi';
    draft.wifiSsid = wifi.ssid;
    draft.wifiPass = wifi.pass;
    draft.wifiAuth = wifi.auth;
    draft.wifiHidden = wifi.hidden;
    return draft;
  }

  if (parsed.type === 'vcard') {
    const contact = parseContactPayload(trimmed);
    draft.template = 'vcard';
    draft.vcardName = contact.name;
    draft.vcardPhone = contact.phone;
    draft.vcardEmail = contact.email;
    draft.vcardOrg = contact.org;
    return draft;
  }

  if (parsed.type === 'phone') {
    draft.template = 'phone';
    draft.phoneNumber = trimmed.replace(/^tel:/i, '').trim();
    return draft;
  }

  if (parsed.type === 'email') {
    draft.template = 'email';
    draft.emailAddress = trimmed.replace(/^mailto:/i, '').split('?')[0].trim();
    return draft;
  }

  if (parsed.type === 'url' && /^https?:\/\//i.test(trimmed)) {
    draft.template = 'url';
    draft.urlContent = trimmed;
    return draft;
  }

  if (/^TICKET:/i.test(trimmed)) {
    const parts = trimmed.split(':');
    draft.template = 'ticket';
    draft.ticketEvent = parts[1] || '';
    draft.ticketSeat = parts[2] || '';
    draft.ticketCode = parts.slice(3).join(':') || '';
    return draft;
  }

  if (/^LOYALTY:/i.test(trimmed)) {
    const parts = trimmed.split(':');
    draft.template = 'loyalty';
    draft.loyaltyStore = parts[1] || '';
    draft.loyaltyNumber = parts.slice(2).join(':') || '';
    return draft;
  }

  draft.template = 'text';
  draft.textContent = rawContent;
  return draft;
}

export interface GeneratorDirtyCheckState {
  template: GeneratorTemplate;
  textContent: string;
  urlContent: string;
  wifiSsid: string;
  wifiPass: string;
  wifiAuth: 'WPA' | 'WEP' | 'nopass';
  wifiHidden: boolean;
  ticketEvent: string;
  ticketSeat: string;
  ticketCode: string;
  loyaltyStore: string;
  loyaltyNumber: string;
  barcodeFormat: CodeFormat;
  barcodeValue: string;
  vcardName: string;
  vcardPhone: string;
  vcardEmail: string;
  vcardOrg: string;
  phoneNumber: string;
  emailAddress: string;
  title: string;
  titleManuallyEdited: boolean;
  folderId: string;
  folderManuallyEdited: boolean;
  notes: string;
  fgColor: string;
  bgColor: string;
  ecc: 'L' | 'M' | 'Q' | 'H';
  shapeStyle: QrShapeStyle;
  transparentBg: boolean;
  useGradient: boolean;
  gradientColor: string;
  hideBarcodeText: boolean;
  borderStyle: QrBorderStyle;
  borderColor?: string;
  centerStyle: QrCenterStyle;
  centerColor?: string;
  customTemplateId?: string;
  customFieldValues?: Record<string, string>;
  customTemplateDefaults?: Record<string, string>;
}

function normHex(value: string | undefined, fallback: string): string {
  return (value || fallback).trim().toLowerCase();
}

function normOptHex(value: string | undefined): string {
  return value ? value.trim().toLowerCase() : '';
}

export function computeGeneratorDirtyState(params: {
  current: GeneratorDirtyCheckState;
  editDraft?: CodeEditorDraft | null;
  defaultBarcodeSample: string;
  savedSuccess?: boolean;
}): boolean {
  if (params.savedSuccess) return false;
  const { current, editDraft, defaultBarcodeSample } = params;

  if (editDraft) {
    if (current.template !== editDraft.template) return true;
    if (current.textContent !== editDraft.textContent) return true;
    if (current.urlContent !== editDraft.urlContent) return true;
    if (current.wifiSsid !== editDraft.wifiSsid) return true;
    if (current.wifiPass !== editDraft.wifiPass) return true;
    if (current.wifiAuth !== editDraft.wifiAuth) return true;
    if (current.wifiHidden !== editDraft.wifiHidden) return true;
    if (current.ticketEvent !== editDraft.ticketEvent) return true;
    if (current.ticketSeat !== editDraft.ticketSeat) return true;
    if (current.ticketCode !== editDraft.ticketCode) return true;
    if (current.loyaltyStore !== editDraft.loyaltyStore) return true;
    if (current.loyaltyNumber !== editDraft.loyaltyNumber) return true;
    if (current.barcodeFormat !== editDraft.barcodeFormat) return true;
    if (current.barcodeValue !== editDraft.barcodeValue) return true;
    if (current.vcardName !== editDraft.vcardName) return true;
    if (current.vcardPhone !== editDraft.vcardPhone) return true;
    if (current.vcardEmail !== editDraft.vcardEmail) return true;
    if (current.vcardOrg !== editDraft.vcardOrg) return true;
    if (current.phoneNumber !== editDraft.phoneNumber) return true;
    if (current.emailAddress !== editDraft.emailAddress) return true;
    if (current.title.trim() !== editDraft.title.trim()) return true;
    if (current.folderId !== editDraft.folderId) return true;
    if (current.notes.trim() !== (editDraft.notes ?? '').trim()) return true;
    if (normHex(current.fgColor, '#000000') !== normHex(editDraft.fgColor, '#000000')) return true;
    if (normHex(current.bgColor, '#ffffff') !== normHex(editDraft.bgColor, '#ffffff')) return true;
    if (current.ecc !== editDraft.ecc) return true;
    if (current.shapeStyle !== editDraft.shapeStyle) return true;
    if (current.transparentBg !== Boolean(editDraft.transparentBg)) return true;
    if (current.useGradient !== Boolean(editDraft.useGradient)) return true;
    if (
      normHex(current.gradientColor, DEFAULT_GRADIENT_COLOR) !==
      normHex(editDraft.gradientColor, DEFAULT_GRADIENT_COLOR)
    ) {
      return true;
    }
    if (current.hideBarcodeText !== Boolean(editDraft.hideBarcodeText)) return true;
    if (current.borderStyle !== editDraft.borderStyle) return true;
    if (normOptHex(current.borderColor) !== normOptHex(editDraft.borderColor)) return true;
    if (current.centerStyle !== editDraft.centerStyle) return true;
    if (normOptHex(current.centerColor) !== normOptHex(editDraft.centerColor)) return true;
    return false;
  }

  // Create mode: detect any entered payload, manual metadata, notes, or style customizations
  if (current.textContent.trim().length > 0) return true;
  if (current.urlContent.trim().length > 0 && current.urlContent.trim() !== 'https://') return true;
  if (
    current.wifiSsid.trim().length > 0 ||
    current.wifiPass.trim().length > 0 ||
    current.wifiAuth !== 'WPA' ||
    current.wifiHidden
  ) {
    return true;
  }
  if (
    current.ticketEvent.trim().length > 0 ||
    current.ticketSeat.trim().length > 0 ||
    current.ticketCode.trim().length > 0
  ) {
    return true;
  }
  if (current.loyaltyStore.trim().length > 0 || current.loyaltyNumber.trim().length > 0) {
    return true;
  }
  if (
    current.template === 'barcode' &&
    (current.barcodeFormat !== 'CODE_128' || current.barcodeValue.trim() !== defaultBarcodeSample.trim())
  ) {
    return true;
  }
  if (
    current.vcardName.trim().length > 0 ||
    current.vcardPhone.trim().length > 0 ||
    current.vcardEmail.trim().length > 0 ||
    current.vcardOrg.trim().length > 0
  ) {
    return true;
  }
  if (current.phoneNumber.trim().length > 0) return true;
  if (current.emailAddress.trim().length > 0) return true;
  if (current.template === 'custom' && current.customFieldValues) {
    const defaults = current.customTemplateDefaults ?? {};
    for (const [key, val] of Object.entries(current.customFieldValues)) {
      if ((val ?? '') !== (defaults[key] ?? '')) {
        return true;
      }
    }
  }
  if (current.titleManuallyEdited || current.folderManuallyEdited) return true;
  if (current.notes.trim().length > 0) return true;
  if (normHex(current.fgColor, '#000000') !== '#000000') return true;
  if (normHex(current.bgColor, '#ffffff') !== '#ffffff') return true;
  if (current.ecc !== 'M') return true;
  if (current.useGradient) return true;
  if (
    normHex(current.gradientColor, DEFAULT_GRADIENT_COLOR) !== normHex(DEFAULT_GRADIENT_COLOR, '#31949b')
  ) {
    return true;
  }
  if (current.shapeStyle !== 'square') return true;
  if (current.transparentBg) return true;
  if (current.hideBarcodeText) return true;
  if (current.borderStyle !== 'square' || Boolean(current.borderColor)) return true;
  if (current.centerStyle !== 'square' || Boolean(current.centerColor)) return true;

  return false;
}
