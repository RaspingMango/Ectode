import test from 'node:test';
import assert from 'node:assert/strict';
import JsBarcode from 'jsbarcode';
import {
  parseQrContent,
  suggestFolderForType,
  filterAndSortQrItems,
  buildWifiQrString,
  buildVCardQrString,
  validateBarcodePayload,
  computeGs1CheckDigit,
  is1DBarcodeFormat,
  is2DBwippFormat,
  isSquareCodeFormat,
  getBarcodeFormatLabel,
  getJsBarcodeFormat,
  getSampleBarcodeValue,
  resolveSafeCodeFormat,
  supportsBarcodeValueText,
  supportsCustomTemplates,
  mergeDemoItems,
  stripDemoItems,
  reorderFolders,
  BARCODE_FORMATS,
  DOWNLOAD_IMAGE_FORMATS,
  normalizeDownloadImageFormat,
  getDownloadFileExtension,
  Folder,
  StoredQrItem,
} from './qrLogic';
import {
  CUSTOM_TEMPLATE_SHARE_PREFIX,
  STORAGE_CUSTOM_TEMPLATES_KEY,
  applyFieldTransform,
  buildInitialFieldValues,
  canFitTemplateInQr,
  duplicateCustomTemplate,
  extractTemplatePlaceholders,
  getStarterTemplatePresets,
  isSharedTemplatePayload,
  loadCustomTemplates,
  parseBackupPayload,
  parseSharedTemplate,
  renderCustomTemplate,
  reorderCustomTemplates,
  saveCustomTemplates,
  serializeBackupPayload,
  serializeTemplateForShare,
  serializeTemplateJson,
  syncTemplateFields,
  tokenizeTemplatePattern,
  validateCustomTemplate,
} from './customTemplates';
import QRCode from 'qrcode';
import {
  decodePdf417Text,
  normalizeScannedPayloadText,
  scanBarcodeWithZxing,
  scanImageData,
  mapZxingFormatToCodeFormat,
  ZXing,
} from './qrScanner';
import {
  build2dMatrix,
  build2dSvgString,
  buildPdf417Matrix,
  buildPdf417SvgString,
  renderPdf417MatrixToLuminance,
} from './pdf417Renderer';
import {
  DEFAULT_GRADIENT_COLOR,
  QR_BORDER_STYLES,
  QR_CENTER_STYLES,
  QR_SHAPE_STYLES,
  QrErrorCorrectionLevel,
  applyGradientToBarcodeSvg,
  buildStyledQrGeometry,
  buildStyledQrSvgString,
  getQrStyleCacheKey,
  hasAdvancedQrCustomization,
  normalizeOptionalQrEcc,
  normalizeQrCustomStyle,
  normalizeQrEcc,
} from './qrStyle';
import { mapNativeErrorCorrectionLevel } from './screenCapture';
import { clampByte, hexToRgb, rgbToHex, normalizeHexColor, getColorContrastRatio } from './color';
import {
  getIntlLocale,
  getLocalizedColorPresetName,
  getLocalizedDetailKey,
  getLocalizedDetailValue,
  getLocalizedFolderIconLabel,
  getLocalizedFolderName,
  formatCodeCount,
  normalizeStoredLanguage,
  resolveDeviceLanguage,
  LANGUAGE_OPTIONS,
  GITHUB_REPO_URL,
  GITHUB_ISSUES_URL,
  shouldShowAiTranslationNotice,
  TRANSLATIONS,
  en_us,
  ru_ru,
  fr_fr,
  de_de,
  es_es,
  pt_pt,
  it_it,
  zh_cn,
  ko_kr,
  ja_jp,
} from './i18n';
import { sanitizeShareFileName, extractPngBase64 } from './share';
import { sanitizeDownloadFileName, utf8ToBase64 } from './nativeFiles';
import {
  mapNativeCodeFormat,
  shouldAcceptDetectedCode,
  shouldUseNativeScreenCapture,
} from './screenCapture';
import {
  normalizeQuickAction,
  resolveQuickActionFromSearch,
  resolveScannerModeFromQuickAction,
  resolveTabFromQuickAction,
  shouldAutoStartScreenFromQuickAction,
  buildTilePinOutcomeMessage,
} from './quickActions';
import {
  shouldUseNativeCamera,
  computeCameraBackdropColor,
  normalizeViewportBounds,
  detectWebTrackTorchSupport,
  shouldSuspendCamera,
} from './nativeCamera';
import {
  SlotRect,
  clampDragOffset,
  computeDragBounds,
  computeDragTargetIndex,
  computeSiblingShiftY,
} from './folderDrag';
import {
  isCustomDeepLink,
  isWebHttpUrl,
  resolveLinkActionPresentation,
  sanitizeExternalUrl,
  shouldUseNativeLinks,
} from './nativeLinks';
import {
  PREVIEW_PANEL_MAX_HEIGHT,
  PREVIEW_PANEL_MIN_HEIGHT,
  STORAGE_HAPTIC_ENABLED_KEY,
  STORAGE_PREVIEW_PANEL_HEIGHT_KEY,
  STORAGE_SOUND_ENABLED_KEY,
  clampPreviewPanelHeight,
  computeResizedPreviewHeight,
  loadHapticEnabled,
  loadPreviewPanelHeight,
  loadSoundEnabled,
  parseBooleanSetting,
  parsePreviewPanelHeight,
  saveHapticEnabled,
  savePreviewPanelHeight,
  saveSoundEnabled,
} from './storage';
import {
  getAudioPreferences,
  playScanSuccessSound,
  playTapSound,
  setAudioPreferences,
  shouldShowHapticSetting,
  triggerHaptic,
} from './audio';
import {
  computeDragScrollStep,
  computeHorizontalWheelScroll,
  normalizeWheelDeltaPx,
} from './horizontalScroll';
import {
  detectIosUserAgent,
  isStandaloneDisplayMode,
  shouldRegisterServiceWorker,
  shouldShowPwaInstallControl,
} from './pwa';
import {
  QR_FORMAT_TEMPLATES,
  buildCodeEditorDraft,
  computeGeneratorDirtyState,
  getOrderedCodeStandards,
  parseContactPayload,
  parseWifiPayload,
  unescapeWifiField,
} from './codeEditor';
import {
  buildContactVcfContent,
  buildMailtoUri,
  buildSmsUri,
  buildTelUri,
  buildWebSearchUrl,
  extractCleanEmail,
  extractCleanPhoneNumber,
  extractContactDraft,
  extractWifiQuickInfo,
  getPlannedQuickActionKinds,
} from './scannedActions';

test('parseQrContent parses Wi-Fi payload correctly', () => {
  const raw = 'WIFI:S:Home_Network_5G;T:WPA;P:SuperSecret123;H:false;;';
  const parsed = parseQrContent(raw);
  assert.equal(parsed.type, 'wifi');
  assert.equal(parsed.codeFormat, 'QR_CODE');
  assert.equal(parsed.displayTitle, 'Wi-Fi: Home_Network_5G');
  assert.equal(parsed.details?.['Сеть (SSID)'], 'Home_Network_5G');
  assert.equal(parsed.details?.['Пароль'], 'SuperSecret123');
  assert.equal(suggestFolderForType(parsed.type), 'wifi');
});

test('parseQrContent parses URLs with clean title and actionUrl', () => {
  const raw = 'https://example.com/events/concert-2026';
  const parsed = parseQrContent(raw);
  assert.equal(parsed.type, 'url');
  assert.equal(parsed.actionUrl, 'https://example.com/events/concert-2026');
  assert.equal(suggestFolderForType(parsed.type), 'links');
});

test('parseQrContent parses vCard contacts correctly', () => {
  const vcard = 'BEGIN:VCARD\nVERSION:3.0\nFN:Иван Иванов\nTEL;TYPE=CELL:+79991234567\nEMAIL:ivan@test.ru\nEND:VCARD';
  const parsed = parseQrContent(vcard);
  assert.equal(parsed.type, 'vcard');
  assert.equal(parsed.displayTitle, 'Иван Иванов');
  assert.equal(parsed.details?.['Телефон'], '+79991234567');
  assert.equal(parsed.actionUrl, 'tel:+79991234567');
  assert.equal(suggestFolderForType(parsed.type), 'contacts');
});

test('parseQrContent classifies 1D barcodes cleanly', () => {
  const retail = parseQrContent('4607004650932', 'EAN_13');
  assert.equal(retail.type, 'loyalty');
  assert.equal(retail.codeFormat, 'EAN_13');
  assert.equal(retail.displayTitle, 'EAN-13: 4607004650932');
  assert.equal(suggestFolderForType(retail.type), 'loyalty');

  const code128 = parseQrContent('ECTODE-8849201', 'CODE_128');
  assert.equal(code128.type, 'barcode');
  assert.equal(code128.codeFormat, 'CODE_128');
  assert.equal(code128.displayTitle, 'Code 128: ECTODE-8849201');
  assert.equal(suggestFolderForType(code128.type), 'loyalty');
});

test('buildWifiQrString properly escapes special characters', () => {
  const str = buildWifiQrString('My;Wifi:SSID', 'pass123;word', 'WPA', false);
  assert.match(str, /WIFI:S:My\\;Wifi\\:SSID;T:WPA;P:pass123\\;word;/);
});

test('buildVCardQrString produces valid vCard 3.0 lines', () => {
  const card = buildVCardQrString('Алексей Смирнов', '+79001112233', 'alex@mail.ru', 'TechCorp');
  assert.match(card, /BEGIN:VCARD/);
  assert.match(card, /FN:Алексей Смирнов/);
  assert.match(card, /TEL;TYPE=CELL:\+79001112233/);
  assert.match(card, /ORG:TechCorp/);
  assert.match(card, /END:VCARD/);
});

test('GS1 check digit calculation and EAN/UPC validation', () => {
  assert.equal(computeGs1CheckDigit('460700465093'), 2);
  assert.equal(computeGs1CheckDigit('4601234'), 0);
  assert.equal(computeGs1CheckDigit('03600029145'), 2);

  // Valid 13-digit EAN-13 and 12-digit auto-completion
  assert.deepEqual(validateBarcodePayload('4607004650932', 'EAN_13'), {
    valid: true,
    normalizedValue: '4607004650932',
  });
  assert.deepEqual(validateBarcodePayload('460700465093', 'EAN_13'), {
    valid: true,
    normalizedValue: '4607004650932',
  });

  // Invalid EAN-13 check digit and wrong length
  assert.equal(validateBarcodePayload('4607004650939', 'EAN_13').errorKey, 'ean13CheckDigit');
  assert.equal(validateBarcodePayload('12345', 'EAN_13').errorKey, 'ean13Digits');

  // EAN-8 & UPC-A
  assert.equal(validateBarcodePayload('46012340', 'EAN_8').valid, true);
  assert.equal(validateBarcodePayload('036000291452', 'UPC_A').valid, true);

  // Code 128, Code 39, ITF, Codabar
  assert.equal(validateBarcodePayload('ECTODE-8849201', 'CODE_128').valid, true);
  assert.equal(validateBarcodePayload('Кириллица', 'CODE_128').errorKey, 'code128Ascii');
  assert.equal(validateBarcodePayload('ectode-2026', 'CODE_39').normalizedValue, 'ECTODE-2026');
  assert.equal(validateBarcodePayload('12345', 'ITF').errorKey, 'itfDigits');
  assert.equal(validateBarcodePayload('123456', 'ITF').valid, true);
  assert.equal(validateBarcodePayload('A40156B', 'CODABAR').valid, true);
});

test('barcode format helpers and all sample values validate & encode cleanly', () => {
  assert.equal(is1DBarcodeFormat('QR_CODE'), false);
  assert.equal(is1DBarcodeFormat('EAN_13'), true);
  assert.equal(is1DBarcodeFormat('CODE_93'), true);
  assert.equal(is1DBarcodeFormat('PDF_417'), true);
  assert.equal(is1DBarcodeFormat('DATA_MATRIX'), true);
  assert.equal(is1DBarcodeFormat('AZTEC'), true);

  assert.equal(is2DBwippFormat('QR_CODE'), false);
  assert.equal(is2DBwippFormat('CODE_93'), false);
  assert.equal(is2DBwippFormat('PDF_417'), true);
  assert.equal(is2DBwippFormat('DATA_MATRIX'), true);
  assert.equal(is2DBwippFormat('AZTEC'), true);

  assert.equal(isSquareCodeFormat('QR_CODE'), true);
  assert.equal(isSquareCodeFormat('DATA_MATRIX'), true);
  assert.equal(isSquareCodeFormat('AZTEC'), true);
  assert.equal(isSquareCodeFormat('PDF_417'), false);
  assert.equal(isSquareCodeFormat('CODE_93'), false);
  assert.equal(isSquareCodeFormat('CODE_128'), false);

  assert.equal(supportsBarcodeValueText('CODE_128'), true);
  assert.equal(supportsBarcodeValueText('CODE_93'), true);
  assert.equal(supportsBarcodeValueText('PDF_417'), false);
  assert.equal(supportsBarcodeValueText('DATA_MATRIX'), false);
  assert.equal(supportsBarcodeValueText('AZTEC'), false);

  assert.equal(getBarcodeFormatLabel('EAN_13'), 'EAN-13');
  assert.equal(getBarcodeFormatLabel('CODE_93'), 'Code 93');
  assert.equal(getBarcodeFormatLabel('PDF_417'), 'PDF417');
  assert.equal(getBarcodeFormatLabel('DATA_MATRIX'), 'Data Matrix');
  assert.equal(getBarcodeFormatLabel('AZTEC'), 'Aztec');
  assert.equal(getJsBarcodeFormat('UPC_A'), 'UPC');
  assert.equal(getJsBarcodeFormat('CODE_93'), 'CODE93FullASCII');

  assert.equal(mapZxingFormatToCodeFormat(ZXing.BarcodeFormat.EAN_13), 'EAN_13');
  assert.equal(mapZxingFormatToCodeFormat(ZXing.BarcodeFormat.CODE_93), 'CODE_93');
  assert.equal(mapZxingFormatToCodeFormat(ZXing.BarcodeFormat.PDF_417), 'PDF_417');
  assert.equal(mapZxingFormatToCodeFormat(ZXing.BarcodeFormat.DATA_MATRIX), 'DATA_MATRIX');
  assert.equal(mapZxingFormatToCodeFormat(ZXing.BarcodeFormat.AZTEC), 'AZTEC');

  for (const fmt of BARCODE_FORMATS) {
    const sample = getSampleBarcodeValue(fmt);
    assert.equal(validateBarcodePayload(sample, fmt).valid, true, `Sample for ${fmt} should be valid`);
    if (is2DBwippFormat(fmt)) {
      const svg = build2dSvgString(sample, {}, fmt as 'PDF_417' | 'DATA_MATRIX' | 'AZTEC');
      assert.match(svg, /<svg\b/i);
      assert.match(svg, /<path\b/i);
      continue;
    }
    const out: { encodings?: Array<{ data: string }> } = {};
    JsBarcode(out as any, sample, { format: getJsBarcodeFormat(fmt) });
    assert.ok(out.encodings && out.encodings.length > 0 && out.encodings[0].data.length > 0, `JsBarcode should encode ${fmt}`);
  }
});

test('scanBarcodeWithZxing decodes generated EAN-13, CODE_128, and CODE_93 barcode pixels round-trip', () => {
  const cases: Array<{ value: string; jsFmt: string; expected: string }> = [
    { value: '4607004650932', jsFmt: 'EAN13', expected: 'EAN_13' },
    { value: 'ECTODE-8849201', jsFmt: 'CODE128', expected: 'CODE_128' },
    { value: 'ECTODE-93', jsFmt: 'CODE93FullASCII', expected: 'CODE_93' },
    { value: 'Ectode-93', jsFmt: 'CODE93FullASCII', expected: 'CODE_93' },
  ];

  for (const c of cases) {
    const container: { encodings?: Array<{ data: string }> } = {};
    JsBarcode(container as any, c.value, { format: c.jsFmt });
    const bits = (container.encodings || []).map((e) => e.data).join('');
    assert.ok(bits && bits.length > 0, `JsBarcode should emit binary bar data for ${c.jsFmt}`);

    const scaleX = 3;
    const margin = 24;
    const width = bits.length * scaleX + margin * 2;
    const height = 80;
    const rgba = new Uint8ClampedArray(width * height * 4);
    rgba.fill(255); // White background

    for (let y = 12; y < height - 12; y++) {
      for (let i = 0; i < bits.length; i++) {
        if (bits[i] === '1') {
          for (let sx = 0; sx < scaleX; sx++) {
            const x = margin + i * scaleX + sx;
            const idx = (y * width + x) * 4;
            rgba[idx] = 0;
            rgba[idx + 1] = 0;
            rgba[idx + 2] = 0;
            rgba[idx + 3] = 255;
          }
        }
      }
    }

    const fakeImageData = { data: rgba, width, height } as ImageData;
    const decoded = scanBarcodeWithZxing(fakeImageData);
    assert.ok(decoded, `ZXing should decode ${c.jsFmt} barcode`);
    assert.equal(decoded.data, c.value);
    assert.equal(decoded.format, c.expected);
  }
});

test('filterAndSortQrItems filters by folder, query, and sorts correctly', () => {
  const items: StoredQrItem[] = [
    {
      id: '1',
      title: 'Билет на поезд Сапсан',
      rawContent: 'TICKET-SPB-MOSCOW-8899',
      folderId: 'tickets',
      dataType: 'ticket',
      createdAt: 1000,
      isFavorite: false,
      source: 'camera',
    },
    {
      id: '2',
      title: 'Карта ВкусВилл',
      rawContent: 'LOYALTY-9922883',
      folderId: 'loyalty',
      dataType: 'loyalty',
      createdAt: 2000,
      isFavorite: true,
      source: 'screen',
    },
    {
      id: '3',
      title: 'Wi-Fi в коворкинге',
      rawContent: 'WIFI:S:Coworking;T:WPA;P:1234;;',
      folderId: 'wifi',
      dataType: 'wifi',
      createdAt: 3000,
      isFavorite: false,
      source: 'generated',
    },
  ];

  // Filter by folder 'tickets'
  const ticketsOnly = filterAndSortQrItems(items, 'tickets', '', 'newest');
  assert.equal(ticketsOnly.length, 1);
  assert.equal(ticketsOnly[0].id, '1');

  // Filter by search query
  const searchResult = filterAndSortQrItems(items, 'all', 'Сапсан', 'newest');
  assert.equal(searchResult.length, 1);
  assert.equal(searchResult[0].title, 'Билет на поезд Сапсан');

  // Sort favoritesFirst
  const sortedFavs = filterAndSortQrItems(items, 'all', '', 'favoritesFirst');
  assert.equal(sortedFavs[0].id, '2'); // Favorite item is first
});

test('RGB/HEX color conversion and contrast ratio helpers work accurately', () => {
  assert.deepEqual(hexToRgb('#ff8000'), { r: 255, g: 128, b: 0 });
  assert.equal(rgbToHex(18, 52, 86), '#123456');
  assert.equal(rgbToHex(300, -10, 127.6), '#ff0080');
  assert.equal(normalizeHexColor('abc', '#000000'), '#aabbcc');
  assert.equal(normalizeHexColor('invalid', '#123456'), '#123456');

  const bwContrast = getColorContrastRatio('#000000', '#ffffff');
  assert.ok(bwContrast > 20.9);
  const lowContrast = getColorContrastRatio('#eeeeee', '#ffffff');
  assert.ok(lowContrast < 1.3);
});

test('detail key and value localization translates metadata cleanly across all 10 languages', () => {
  assert.equal(getLocalizedDetailKey('Формат', 'en'), 'Format');
  assert.equal(getLocalizedDetailKey('Формат', 'fr'), 'Format');
  assert.equal(getLocalizedDetailKey('Значение', 'de'), 'Wert');
  assert.equal(getLocalizedDetailKey('Сеть (SSID)', 'es'), 'Red (SSID)');
  assert.equal(getLocalizedDetailKey('Пароль', 'pt'), 'Palavra-passe');
  assert.equal(getLocalizedDetailKey('Пароль', 'it'), 'Password');
  assert.equal(getLocalizedDetailKey('Имя', 'zh'), '姓名');
  assert.equal(getLocalizedDetailKey('Телефон', 'ko'), '전화번호');
  assert.equal(getLocalizedDetailKey('Организация', 'ja'), '組織');
  assert.equal(getLocalizedDetailValue('(Без пароля)', 'en'), '(No password)');
  assert.equal(getLocalizedDetailValue('(Без пароля)', 'fr'), '(Sans mot de passe)');
  assert.equal(getLocalizedDetailValue('Да', 'de'), 'Ja');
  assert.equal(getLocalizedDetailValue('Да', 'it'), 'Sì');
  assert.equal(getLocalizedDetailValue('Да', 'ja'), 'はい');
  assert.equal(getLocalizedDetailKey('Формат', 'ru'), 'Формат');
});

test('getLocalizedFolderName translates stock names across all 10 languages and preserves custom renames', () => {
  assert.equal(getLocalizedFolderName('tickets', 'Билеты', 'en'), 'Tickets');
  assert.equal(getLocalizedFolderName('tickets', 'Tickets', 'ru'), 'Билеты');
  assert.equal(getLocalizedFolderName('tickets', 'Билеты', 'fr'), 'Billets');
  assert.equal(getLocalizedFolderName('loyalty', 'Loyalty Cards', 'de'), 'Kundenkarten');
  assert.equal(getLocalizedFolderName('links', 'Ссылки', 'es'), 'Enlaces');
  assert.equal(getLocalizedFolderName('contacts', 'Contacts', 'pt'), 'Contactos');
  assert.equal(getLocalizedFolderName('tickets', 'Tickets', 'it'), 'Biglietti');
  assert.equal(getLocalizedFolderName('wifi', 'Wi-Fi Networks', 'zh'), 'Wi-Fi 网络');
  assert.equal(getLocalizedFolderName('contacts', 'Контакты', 'ko'), '연락처');
  assert.equal(getLocalizedFolderName('tickets', 'Билеты', 'ja'), 'チケット');
  assert.equal(getLocalizedFolderName('tickets', 'Авиаперелёты', 'en'), 'Авиаперелёты');
  assert.equal(getLocalizedFolderName('folder-123', 'Путешествия', 'fr'), 'Путешествия');
});

test('formatCodeCount handles plural forms across all 10 languages', () => {
  assert.equal(formatCodeCount(0, 'ru'), '0 кодов');
  assert.equal(formatCodeCount(1, 'ru'), '1 код');
  assert.equal(formatCodeCount(2, 'ru'), '2 кода');
  assert.equal(formatCodeCount(5, 'ru'), '5 кодов');
  assert.equal(formatCodeCount(11, 'ru'), '11 кодов');
  assert.equal(formatCodeCount(21, 'ru'), '21 код');
  assert.equal(formatCodeCount(1, 'en'), '1 code');
  assert.equal(formatCodeCount(3, 'en'), '3 codes');
  assert.equal(formatCodeCount(1, 'fr'), '1 code');
  assert.equal(formatCodeCount(4, 'fr'), '4 codes');
  assert.equal(formatCodeCount(1, 'de'), '1 Code');
  assert.equal(formatCodeCount(2, 'de'), '2 Codes');
  assert.equal(formatCodeCount(1, 'es'), '1 código');
  assert.equal(formatCodeCount(5, 'es'), '5 códigos');
  assert.equal(formatCodeCount(1, 'pt'), '1 código');
  assert.equal(formatCodeCount(7, 'pt'), '7 códigos');
  assert.equal(formatCodeCount(1, 'it'), '1 codice');
  assert.equal(formatCodeCount(4, 'it'), '4 codici');
  assert.equal(formatCodeCount(3, 'zh'), '3 项');
  assert.equal(formatCodeCount(3, 'ko'), '3개');
  assert.equal(formatCodeCount(3, 'ja'), '3 件');
});

test('all 10 separate locale files stay in complete key parity with AI remarks', () => {
  assert.equal(LANGUAGE_OPTIONS.length, 10);
  assert.equal(LANGUAGE_OPTIONS[0].id, 'en');
  assert.equal(LANGUAGE_OPTIONS[1].id, 'ru');
  assert.equal(TRANSLATIONS.en, en_us);
  assert.equal(TRANSLATIONS.ru, ru_ru);
  assert.equal(TRANSLATIONS.fr, fr_fr);
  assert.equal(TRANSLATIONS.de, de_de);
  assert.equal(TRANSLATIONS.es, es_es);
  assert.equal(TRANSLATIONS.pt, pt_pt);
  assert.equal(TRANSLATIONS.it, it_it);
  assert.equal(TRANSLATIONS.zh, zh_cn);
  assert.equal(TRANSLATIONS.ko, ko_kr);
  assert.equal(TRANSLATIONS.ja, ja_jp);

  const baseKeys = Object.keys(en_us).sort();
  for (const option of LANGUAGE_OPTIONS) {
    const dict = TRANSLATIONS[option.id];
    assert.deepEqual(Object.keys(dict).sort(), baseKeys, `Key mismatch in ${option.fileLocale}`);
    assert.ok(dict.aiTranslationNoticeTitle.trim().length > 0);
    assert.ok(dict.aiTranslationNoticeDesc.trim().length > 0);
    assert.match(dict.aiTranslationRepoCta, /GitHub/i);
    assert.ok(dict.unsavedCodeTitle.trim().length > 0);
    assert.ok(dict.unsavedChangesTitle.trim().length > 0);
    assert.ok(dict.unsavedLeaveSaveBtn.trim().length > 0);
    assert.ok(dict.unsavedLeaveDiscardBtn.trim().length > 0);
    assert.ok(getLocalizedColorPresetName('mint', 'Mint M3', option.id).length > 0);
    assert.ok(getLocalizedFolderIconLabel('Ticket', 'Ticket', option.id).length > 0);
    assert.ok(getIntlLocale(option.id).includes('-'));
  }

  assert.equal(normalizeStoredLanguage('en_us'), 'en');
  assert.equal(normalizeStoredLanguage('ru_ru'), 'ru');
  assert.equal(normalizeStoredLanguage('pt_BR'), 'pt');
  assert.equal(normalizeStoredLanguage('fr'), 'fr');
  assert.equal(normalizeStoredLanguage('it_IT'), 'it');
  assert.equal(normalizeStoredLanguage('zh_CN'), 'zh');
  assert.equal(normalizeStoredLanguage('ko_KR'), 'ko');
  assert.equal(normalizeStoredLanguage('ja_JP'), 'ja');
  assert.equal(normalizeStoredLanguage('unknown'), null);
});

test('resolveSafeCodeFormat preserves valid barcode formats and falls back to QR_CODE on mismatch', () => {
  assert.equal(resolveSafeCodeFormat('4607004650932', 'EAN_13'), 'EAN_13');
  assert.equal(resolveSafeCodeFormat('TICKET:SU-2026-VIP', 'EAN_13'), 'QR_CODE');
  assert.equal(resolveSafeCodeFormat('ECTODE-8849201', 'CODE_128'), 'CODE_128');
  assert.equal(resolveSafeCodeFormat('https://example.com', undefined), 'QR_CODE');
});

test('mergeDemoItems and stripDemoItems preserve user items while toggling demo data', () => {
  const userItem: StoredQrItem = {
    id: 'qr-user-1',
    title: 'My Pass',
    rawContent: 'USER-PASS-1',
    folderId: 'tickets',
    dataType: 'ticket',
    createdAt: 1000,
    isFavorite: true,
    source: 'generated',
  };
  const demoItems: StoredQrItem[] = [
    {
      id: 'seed-1',
      title: 'Demo 1',
      rawContent: 'DEMO-1',
      folderId: 'tickets',
      dataType: 'ticket',
      createdAt: 500,
      isFavorite: false,
      source: 'camera',
    },
    {
      id: 'seed-2',
      title: 'Demo 2',
      rawContent: 'DEMO-2',
      folderId: 'wifi',
      dataType: 'wifi',
      createdAt: 600,
      isFavorite: false,
      source: 'generated',
    },
  ];

  const mergedOnce = mergeDemoItems([userItem], demoItems);
  assert.equal(mergedOnce.length, 3);
  assert.equal(mergedOnce[0].id, 'qr-user-1');

  // Calling mergeDemoItems again does not duplicate existing demo items
  const mergedTwice = mergeDemoItems(mergedOnce, demoItems);
  assert.equal(mergedTwice.length, 3);

  // Stripping demo items restores only the user item
  const stripped = stripDemoItems(mergedTwice, demoItems.map((d) => d.id));
  assert.equal(stripped.length, 1);
  assert.equal(stripped[0].id, 'qr-user-1');
});

test('share helpers sanitize file names and extract PNG base64 payloads safely', () => {
  assert.equal(sanitizeShareFileName('My Ticket 2026!'), 'My_Ticket_2026');
  assert.equal(sanitizeShareFileName('Билет: Концерт'), 'ectode-code');
  assert.equal(sanitizeShareFileName('   '), 'ectode-code');

  assert.equal(extractPngBase64('data:image/png;base64,iVBORw0KGgo='), 'iVBORw0KGgo=');
  assert.equal(extractPngBase64('data:text/plain;base64,abc'), null);
  assert.equal(extractPngBase64(null), null);
});

test('download helpers sanitize filenames and encode UTF-8 SVG/JSON cleanly to base64', () => {
  assert.equal(sanitizeDownloadFileName('Билет: Концерт / VIP', 'png'), 'Билет_ Концерт _ VIP.png');
  assert.equal(sanitizeDownloadFileName('   ', 'svg'), 'ectode-code.svg');

  const svg = '<svg xmlns="http://www.w3.org/2000/svg"><text>Привет</text></svg>';
  const encoded = utf8ToBase64(svg);
  assert.equal(Buffer.from(encoded, 'base64').toString('utf8'), svg);
});

test('screen capture helpers map native ZXing formats, route platform cleanly, and deduplicate detections', () => {
  assert.equal(shouldUseNativeScreenCapture(true), true);
  assert.equal(shouldUseNativeScreenCapture(false), false);

  assert.equal(mapNativeCodeFormat('QR_CODE'), 'QR_CODE');
  assert.equal(mapNativeCodeFormat('ean_13'), 'EAN_13');
  assert.equal(mapNativeCodeFormat('CODE_128'), 'CODE_128');
  assert.equal(mapNativeCodeFormat('CODE_93'), 'CODE_93');
  assert.equal(mapNativeCodeFormat('code93'), 'CODE_93');
  assert.equal(mapNativeCodeFormat('DATA_MATRIX'), 'DATA_MATRIX');
  assert.equal(mapNativeCodeFormat('datamatrix'), 'DATA_MATRIX');
  assert.equal(mapNativeCodeFormat('AZTEC'), 'AZTEC');
  assert.equal(mapNativeCodeFormat('MAXI_CODE'), 'QR_CODE');
  assert.equal(mapNativeCodeFormat(undefined), 'QR_CODE');

  const first = shouldAcceptDetectedCode({ data: 'https://ectode.app', format: 'QR_CODE' }, null, 0, 1000);
  assert.equal(first.accept, true);
  assert.equal(first.key, 'QR_CODE::https://ectode.app');

  const dup = shouldAcceptDetectedCode({ data: 'https://ectode.app', format: 'QR_CODE' }, first.key, 1000, 1500);
  assert.equal(dup.accept, false);

  const afterWindow = shouldAcceptDetectedCode({ data: 'https://ectode.app', format: 'QR_CODE' }, first.key, 1000, 3500);
  assert.equal(afterWindow.accept, true);

  const empty = shouldAcceptDetectedCode({ data: '   ', format: 'QR_CODE' }, first.key, 1000, 1500);
  assert.equal(empty.accept, false);
});

test('quick action helpers normalize intents, map scanner modes, and format tile pin outcomes', () => {
  assert.equal(normalizeQuickAction('camera'), 'camera');
  assert.equal(normalizeQuickAction('scanner'), 'camera');
  assert.equal(normalizeQuickAction('com.raspingmango.ectode.action.QUICK_SCAN_CAMERA'), 'camera');
  assert.equal(normalizeQuickAction('screen'), 'screen');
  assert.equal(normalizeQuickAction('com.raspingmango.ectode.action.QUICK_SCAN_SCREEN'), 'screen');
  assert.equal(normalizeQuickAction('gallery'), 'gallery');
  assert.equal(normalizeQuickAction('com.raspingmango.ectode.action.OPEN_GALLERY'), 'gallery');
  assert.equal(normalizeQuickAction('generator'), 'generator');
  assert.equal(normalizeQuickAction('create'), 'generator');
  assert.equal(normalizeQuickAction('com.raspingmango.ectode.action.OPEN_GENERATOR'), 'generator');
  assert.equal(normalizeQuickAction('unknown'), null);
  assert.equal(normalizeQuickAction(undefined), null);

  assert.equal(resolveTabFromQuickAction('camera'), 'scanner');
  assert.equal(resolveTabFromQuickAction('screen'), 'scanner');
  assert.equal(resolveTabFromQuickAction('gallery'), 'gallery');
  assert.equal(resolveTabFromQuickAction('generator'), 'generator');
  assert.equal(resolveTabFromQuickAction(null), 'scanner');

  assert.equal(resolveQuickActionFromSearch('?tab=scanner'), 'camera');
  assert.equal(resolveQuickActionFromSearch('?tab=gallery'), 'gallery');
  assert.equal(resolveQuickActionFromSearch('?tab=generator'), 'generator');
  assert.equal(resolveQuickActionFromSearch('?tab=create'), 'generator');
  assert.equal(resolveQuickActionFromSearch('?foo=bar'), null);
  assert.equal(resolveQuickActionFromSearch(''), null);

  assert.equal(resolveScannerModeFromQuickAction('camera'), 'camera');
  assert.equal(resolveScannerModeFromQuickAction('screen'), 'screen');
  assert.equal(resolveScannerModeFromQuickAction('gallery'), null);
  assert.equal(resolveScannerModeFromQuickAction('generator'), null);
  assert.equal(resolveScannerModeFromQuickAction(null), null);

  assert.equal(shouldAutoStartScreenFromQuickAction('screen'), true);
  assert.equal(shouldAutoStartScreenFromQuickAction('camera'), false);
  assert.equal(shouldAutoStartScreenFromQuickAction('gallery'), false);
  assert.equal(shouldAutoStartScreenFromQuickAction(null), false);

  assert.match(buildTilePinOutcomeMessage('added', 'ru'), /закреплена/i);
  assert.match(buildTilePinOutcomeMessage('already_added', 'en'), /already/i);
  assert.match(buildTilePinOutcomeMessage('unsupported', 'ru'), /шторку/i);
  assert.match(buildTilePinOutcomeMessage('dismissed', 'en'), /cancelled/i);
});

test('turnstileTitle omits brand prefix and matches clean brightness labels', () => {
  assert.equal(TRANSLATIONS.ru.turnstileTitle, 'Максимальная яркость');
  assert.equal(TRANSLATIONS.en.turnstileTitle, 'Max Brightness');
});

test('download format helpers support PNG, SVG, and JPEG normalization & extensions', () => {
  assert.deepEqual(DOWNLOAD_IMAGE_FORMATS, ['png', 'svg', 'jpeg']);
  assert.equal(normalizeDownloadImageFormat('png'), 'png');
  assert.equal(normalizeDownloadImageFormat('SVG'), 'svg');
  assert.equal(normalizeDownloadImageFormat('jpeg'), 'jpeg');
  assert.equal(normalizeDownloadImageFormat('jpg'), 'jpeg');
  assert.equal(normalizeDownloadImageFormat('webp'), 'png');
  assert.equal(normalizeDownloadImageFormat(undefined), 'png');

  assert.equal(getDownloadFileExtension('png'), 'png');
  assert.equal(getDownloadFileExtension('svg'), 'svg');
  assert.equal(getDownloadFileExtension('jpeg'), 'jpg');
  assert.equal(sanitizeDownloadFileName('My Code', getDownloadFileExtension('jpeg')), 'My Code.jpg');

  assert.equal(TRANSLATIONS.ru.downloadJpeg, 'JPEG');
  assert.equal(TRANSLATIONS.en.downloadJpeg, 'JPEG');
});

test('resolveDeviceLanguage detects ru/fr/de/es/pt/it/zh/ko/ja locales and falls back to en', () => {
  assert.equal(resolveDeviceLanguage('ru'), 'ru');
  assert.equal(resolveDeviceLanguage('ru-RU'), 'ru');
  assert.equal(resolveDeviceLanguage('RU_KZ'), 'ru');
  assert.equal(resolveDeviceLanguage('en-US'), 'en');
  assert.equal(resolveDeviceLanguage('fr-FR'), 'fr');
  assert.equal(resolveDeviceLanguage('de-DE'), 'de');
  assert.equal(resolveDeviceLanguage('es-MX'), 'es');
  assert.equal(resolveDeviceLanguage('pt-BR'), 'pt');
  assert.equal(resolveDeviceLanguage('it-IT'), 'it');
  assert.equal(resolveDeviceLanguage('zh-CN'), 'zh');
  assert.equal(resolveDeviceLanguage('ko-KR'), 'ko');
  assert.equal(resolveDeviceLanguage('ja-JP'), 'ja');
  assert.equal(resolveDeviceLanguage('uk-UA'), 'en');
  assert.equal(resolveDeviceLanguage('run'), 'en');
  assert.equal(resolveDeviceLanguage(''), 'en');
  assert.equal(resolveDeviceLanguage(undefined), 'en');
});

test('reorderFolders moves items cleanly without mutating original array', () => {
  const original: Folder[] = [
    { id: 'tickets', name: 'Tickets', icon: 'Ticket', color: '#a8f09b', isDefault: true },
    { id: 'loyalty', name: 'Loyalty', icon: 'CreditCard', color: '#f59e0b', isDefault: true },
    { id: 'wifi', name: 'Wi-Fi', icon: 'Wifi', color: '#10b981', isDefault: true },
    { id: 'docs', name: 'Docs', icon: 'FileText', color: '#80d5d5', isDefault: true },
  ];

  // Move first item down to index 2
  const movedDown = reorderFolders(original, 0, 2);
  assert.deepEqual(
    movedDown.map((f) => f.id),
    ['loyalty', 'wifi', 'tickets', 'docs']
  );
  // Original array must stay untouched
  assert.deepEqual(
    original.map((f) => f.id),
    ['tickets', 'loyalty', 'wifi', 'docs']
  );

  // Move last item up to index 1
  const movedUp = reorderFolders(movedDown, 3, 1);
  assert.deepEqual(
    movedUp.map((f) => f.id),
    ['loyalty', 'docs', 'wifi', 'tickets']
  );

  // No-op on equal or out-of-bounds indices
  assert.equal(reorderFolders(original, 1, 1), original);
  assert.equal(reorderFolders(original, -1, 2), original);
  assert.equal(reorderFolders(original, 0, 10), original);
});

test('nativeCamera helpers route Android platform, compute theme backdrop, normalize bounds, and probe torch support', () => {
  assert.equal(shouldUseNativeCamera(true, 'android'), true);
  assert.equal(shouldUseNativeCamera(true, 'ios'), false);
  assert.equal(shouldUseNativeCamera(false, 'android'), false);

  assert.equal(computeCameraBackdropColor('dark'), '#121316');
  assert.equal(computeCameraBackdropColor('light'), '#f7f9f5');

  assert.deepEqual(
    normalizeViewportBounds({ left: -5, top: 120.456, width: 0, height: 400.123 }, 28),
    { left: 0, top: 120.46, width: 1, height: 400.12, borderRadius: 28 }
  );

  assert.equal(detectWebTrackTorchSupport({ getCapabilities: () => ({ torch: true }) }), true);
  assert.equal(detectWebTrackTorchSupport({ getCapabilities: () => ({ torch: false }) }), false);
  assert.equal(
    detectWebTrackTorchSupport({ getCapabilities: () => ({}) }, { fillLightMode: ['off', 'torch'] }),
    true
  );
  assert.equal(
    detectWebTrackTorchSupport({ getCapabilities: () => ({}) }, { fillLightMode: ['off'] }),
    false
  );
  assert.equal(detectWebTrackTorchSupport(null, null), false);

  assert.equal(shouldSuspendCamera({}), false);
  assert.equal(shouldSuspendCamera({ cleanModalOpen: true }), true);
  assert.equal(shouldSuspendCamera({ aboutOpen: true }), true);
  assert.equal(shouldSuspendCamera({ turnstileModalOpen: true }), true);
  assert.equal(shouldSuspendCamera({ folderModalOpen: true }), true);
});

test('folderDrag bounds clamp dragged row strictly inside visible list boundaries', () => {
  const slots: SlotRect[] = [
    { top: 4, height: 60 },
    { top: 72, height: 60 },
    { top: 140, height: 60 },
    { top: 208, height: 60 },
  ];

  // Dragging index 1 (top=72, bottom=132) inside full list (firstTop=4, lastBottom=268)
  const bounds = computeDragBounds(slots, 1, 2, 270);
  assert.equal(bounds.minOffsetY, 4 - 72); // -68 (aligned with top of slot 0)
  assert.equal(bounds.maxOffsetY, 268 - 60 - 72); // +136 (aligned with bottom of slot 3)

  // Extreme pointer drags past top or bottom clamp cleanly and never go out of bounds
  assert.equal(clampDragOffset(-500, bounds), -68);
  assert.equal(clampDragOffset(500, bounds), 136);
  assert.equal(clampDragOffset(35, bounds), 35);
});

test('folderDrag computes exact slot index without cascading runaway on 1-slot drags', () => {
  const slots: SlotRect[] = [
    { top: 4, height: 60 },   // center 34
    { top: 72, height: 60 },  // center 102 (midpoint 0<->1 is 68)
    { top: 140, height: 60 }, // center 170 (midpoint 1<->2 is 136)
    { top: 208, height: 60 }, // center 238 (midpoint 2<->3 is 204)
  ];

  // Dragging index 1: small jitter stays at index 1
  assert.equal(computeDragTargetIndex(slots, 1, 0), 1);
  assert.equal(computeDragTargetIndex(slots, 1, 20), 1);
  assert.equal(computeDragTargetIndex(slots, 1, -20), 1);

  // Moving 1 slot down (~40..90px, across midpoint 136 but before 204) lands strictly on index 2
  assert.equal(computeDragTargetIndex(slots, 1, 35), 2);
  assert.equal(computeDragTargetIndex(slots, 1, 68), 2);
  assert.equal(computeDragTargetIndex(slots, 1, 95), 2);

  // Moving back into slot 1 zone restores index 1
  assert.equal(computeDragTargetIndex(slots, 1, 10), 1);

  // Moving 1 slot up (<= -35px) lands strictly on index 0
  assert.equal(computeDragTargetIndex(slots, 1, -35), 0);
  assert.equal(computeDragTargetIndex(slots, 1, -68), 0);
});

test('folderDrag computes accurate sibling translateY shifts when dragging up or down', () => {
  const slots: SlotRect[] = [
    { top: 0, height: 60 },
    { top: 68, height: 60 },
    { top: 136, height: 60 },
    { top: 204, height: 60 },
  ];

  // Dragging index 1 down to index 2: index 2 shifts up by -68, others stay 0
  assert.equal(computeSiblingShiftY(0, 1, 2, slots), 0);
  assert.equal(computeSiblingShiftY(1, 1, 2, slots), 0);
  assert.equal(computeSiblingShiftY(2, 1, 2, slots), -68);
  assert.equal(computeSiblingShiftY(3, 1, 2, slots), 0);

  // Dragging index 3 up to index 1: indices 1 and 2 shift down by +68, index 0 stays 0
  assert.equal(computeSiblingShiftY(0, 3, 1, slots), 0);
  assert.equal(computeSiblingShiftY(1, 3, 1, slots), 68);
  assert.equal(computeSiblingShiftY(2, 3, 1, slots), 68);
  assert.equal(computeSiblingShiftY(3, 3, 1, slots), 0);
});

test('parseQrContent and nativeLinks validate deep links cleanly while blocking unsafe schemes', () => {
  assert.equal(shouldUseNativeLinks(true, 'android'), true);
  assert.equal(shouldUseNativeLinks(false, 'android'), false);
  assert.equal(shouldUseNativeLinks(true, 'ios'), false);

  assert.equal(sanitizeExternalUrl('https://github.com/RaspingMango/Ectode'), 'https://github.com/RaspingMango/Ectode');
  assert.equal(sanitizeExternalUrl('tg://resolve?domain=ectode'), 'tg://resolve?domain=ectode');
  assert.equal(sanitizeExternalUrl('geo:55.7558,37.6173'), 'geo:55.7558,37.6173');
  assert.equal(sanitizeExternalUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeExternalUrl('data:text/html,<script>'), null);
  assert.equal(sanitizeExternalUrl('file:///etc/passwd'), null);
  assert.equal(sanitizeExternalUrl('content://media/external'), null);

  assert.equal(isWebHttpUrl('https://github.com/RaspingMango/Ectode'), true);
  assert.equal(isWebHttpUrl('tg://resolve?domain=ectode'), false);
  assert.equal(isCustomDeepLink('tg://resolve?domain=ectode'), true);
  assert.equal(isCustomDeepLink('geo:55.7558,37.6173'), true);
  assert.equal(isCustomDeepLink('https://github.com'), false);
  assert.equal(isCustomDeepLink('tel:+79991234567'), false);

  const tgParsed = parseQrContent('tg://resolve?domain=ectode');
  assert.equal(tgParsed.type, 'url');
  assert.equal(tgParsed.actionUrl, 'tg://resolve?domain=ectode');

  const ticketParsed = parseQrContent('TICKET:SU-2026-VIP');
  assert.equal(ticketParsed.type, 'ticket');
  assert.equal(ticketParsed.actionUrl, undefined);
});

test('resolveLinkActionPresentation prioritizes installed supported app with browser fallback', () => {
  // Single supported app (e.g. GitHub) -> "Открыть в GitHub" + secondary Browser button
  const githubSingle = resolveLinkActionPresentation({
    url: 'https://github.com/RaspingMango/Ectode',
    type: 'url',
    inspection: {
      isHttpUrl: true,
      hasSupportedApp: true,
      primaryApp: { packageName: 'com.github.android', label: 'GitHub' },
      apps: [{ packageName: 'com.github.android', label: 'GitHub' }],
    },
    lang: 'ru',
    defaultOpenInBrowserLabel: TRANSLATIONS.ru.openInBrowser,
    openInAppLabel: TRANSLATIONS.ru.openInApp,
    executeActionLabel: TRANSLATIONS.ru.executeAction,
  });
  assert.equal(githubSingle.mode, 'app');
  assert.equal(githubSingle.primaryLabel, 'Открыть в GitHub');
  assert.equal(githubSingle.showSecondaryBrowserButton, true);
  assert.equal(githubSingle.targetPackageName, 'com.github.android');

  // Multiple supported apps -> generic "Open in App" + secondary Browser button
  const multiApp = resolveLinkActionPresentation({
    url: 'https://t.me/ectode',
    type: 'url',
    inspection: {
      isHttpUrl: true,
      hasSupportedApp: true,
      primaryApp: { packageName: 'org.telegram.messenger', label: 'Telegram' },
      apps: [
        { packageName: 'org.telegram.messenger', label: 'Telegram' },
        { packageName: 'tw.nekomimi.nekogram', label: 'Nekogram' },
      ],
    },
    lang: 'en',
    defaultOpenInBrowserLabel: TRANSLATIONS.en.openInBrowser,
    openInAppLabel: TRANSLATIONS.en.openInApp,
    executeActionLabel: TRANSLATIONS.en.executeAction,
  });
  assert.equal(multiApp.mode, 'app');
  assert.equal(multiApp.primaryLabel, 'Open in App');
  assert.equal(multiApp.showSecondaryBrowserButton, true);
  assert.equal(multiApp.targetPackageName, undefined);

  // Regular URL with no dedicated app -> "Открыть в браузере"
  const browserOnly = resolveLinkActionPresentation({
    url: 'https://example.com',
    type: 'url',
    inspection: {
      isHttpUrl: true,
      hasSupportedApp: false,
      primaryApp: null,
      apps: [],
    },
    lang: 'ru',
    defaultOpenInBrowserLabel: TRANSLATIONS.ru.openInBrowser,
    openInAppLabel: TRANSLATIONS.ru.openInApp,
    executeActionLabel: TRANSLATIONS.ru.executeAction,
  });
  assert.equal(browserOnly.mode, 'system');
  assert.equal(browserOnly.primaryLabel, 'Открыть в браузере');
  assert.equal(browserOnly.showSecondaryBrowserButton, false);

  // Custom app deep link -> "Open in App" with no browser button
  const customDeepLink = resolveLinkActionPresentation({
    url: 'tg://resolve?domain=ectode',
    type: 'url',
    inspection: null,
    lang: 'en',
    defaultOpenInBrowserLabel: TRANSLATIONS.en.openInBrowser,
    openInAppLabel: TRANSLATIONS.en.openInApp,
    executeActionLabel: TRANSLATIONS.en.executeAction,
  });
  assert.equal(customDeepLink.mode, 'app');
  assert.equal(customDeepLink.primaryLabel, 'Open in App');
  assert.equal(customDeepLink.showSecondaryBrowserButton, false);
});

test('sound and haptic settings persist cleanly and default to true when unset or invalid', () => {
  const backing = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => (backing.has(k) ? backing.get(k)! : null),
    setItem: (k: string, v: string) => {
      backing.set(k, v);
    },
  };

  assert.equal(parseBooleanSetting(null, true), true);
  assert.equal(parseBooleanSetting('invalid', true), true);
  assert.equal(parseBooleanSetting('false', true), false);
  assert.equal(parseBooleanSetting('true', false), true);

  // Unset defaults to enabled
  assert.equal(loadSoundEnabled(mockStorage), true);
  assert.equal(loadHapticEnabled(mockStorage), true);

  // Saving false persists across fresh loads
  saveSoundEnabled(false, mockStorage);
  saveHapticEnabled(false, mockStorage);
  assert.equal(backing.get(STORAGE_SOUND_ENABLED_KEY), 'false');
  assert.equal(backing.get(STORAGE_HAPTIC_ENABLED_KEY), 'false');
  assert.equal(loadSoundEnabled(mockStorage), false);
  assert.equal(loadHapticEnabled(mockStorage), false);

  // Re-enabling sound leaves haptic disabled independently
  saveSoundEnabled(true, mockStorage);
  assert.equal(loadSoundEnabled(mockStorage), true);
  assert.equal(loadHapticEnabled(mockStorage), false);
});

test('audio preferences gate sound playback and navigator.vibrate calls independently', () => {
  const originalNavigatorDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  let vibrateCalls = 0;
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: {
      vibrate: () => {
        vibrateCalls += 1;
        return true;
      },
    },
  });

  try {
    setAudioPreferences({ soundEnabled: false, hapticEnabled: false });
    assert.deepEqual(getAudioPreferences(), { soundEnabled: false, hapticEnabled: false });
    playTapSound();
    playScanSuccessSound();
    triggerHaptic(20);
    assert.equal(vibrateCalls, 0);

    // Haptics enabled while sound muted still vibrates on scan/tap
    setAudioPreferences({ soundEnabled: false, hapticEnabled: true });
    triggerHaptic(15);
    playTapSound();
    playScanSuccessSound();
    assert.equal(vibrateCalls, 3);
  } finally {
    setAudioPreferences({ soundEnabled: true, hapticEnabled: true });
    if (originalNavigatorDescriptor) {
      Object.defineProperty(globalThis, 'navigator', originalNavigatorDescriptor);
    } else {
      delete (globalThis as Record<string, unknown>).navigator;
    }
  }
});

test('codeEditor draft builder maps scanned/stored codes cleanly across all formats and preserves metadata', () => {
  assert.equal(unescapeWifiField('My\\;Net\\:1\\,2\\\\'), 'My;Net:1,2\\');

  const wifi = parseWifiPayload('WIFI:S:Home\\;Net;T:WPA;P:pass\\:123;H:true;;');
  assert.deepEqual(wifi, {
    ssid: 'Home;Net',
    pass: 'pass:123',
    auth: 'WPA',
    hidden: true,
  });

  const phoneDraft = buildCodeEditorDraft({
    rawContent: 'tel:+7 999 111-22-33',
    codeFormat: 'QR_CODE',
    title: 'Support',
    folderId: 'work',
    fgColor: '#112233',
    bgColor: '#eeeeee',
    ecc: 'H',
  });
  assert.equal(phoneDraft.template, 'phone');
  assert.equal(phoneDraft.phoneNumber, '+7 999 111-22-33');
  assert.equal(phoneDraft.title, 'Support');
  assert.equal(phoneDraft.folderId, 'work');
  assert.equal(phoneDraft.fgColor, '#112233');
  assert.equal(phoneDraft.bgColor, '#eeeeee');
  assert.equal(phoneDraft.ecc, 'H');

  const barcodeDraft = buildCodeEditorDraft({
    rawContent: '4607004650932',
    codeFormat: 'EAN_13',
  });
  assert.equal(barcodeDraft.template, 'barcode');
  assert.equal(barcodeDraft.barcodeFormat, 'EAN_13');
  assert.equal(barcodeDraft.barcodeValue, '4607004650932');

  const vcardRaw = buildVCardQrString('Alexey Smirnov', '+7 999 000-11-22', 'alex@ectode.app', 'Ectode');
  const parsedContact = parseContactPayload(vcardRaw);
  assert.deepEqual(parsedContact, {
    name: 'Alexey Smirnov',
    phone: '+7 999 000-11-22',
    email: 'alex@ectode.app',
    org: 'Ectode',
  });

  const vcardDraft = buildCodeEditorDraft({
    rawContent: vcardRaw,
    codeFormat: 'QR_CODE',
    existingItem: {
      id: 'item-1',
      title: 'Alex Card',
      rawContent: vcardRaw,
      folderId: 'contacts',
      dataType: 'vcard',
      createdAt: 1000,
      isFavorite: true,
      source: 'camera',
    },
  });
  assert.equal(vcardDraft.existingId, 'item-1');
  assert.equal(vcardDraft.isFavorite, true);
  assert.equal(vcardDraft.template, 'vcard');
  assert.equal(vcardDraft.vcardName, 'Alexey Smirnov');
  assert.equal(vcardDraft.vcardPhone, '+7 999 000-11-22');

  const emailDraft = buildCodeEditorDraft({
    rawContent: 'mailto:hello@ectode.app?subject=Hi',
    codeFormat: 'QR_CODE',
  });
  assert.equal(emailDraft.template, 'email');
  assert.equal(emailDraft.emailAddress, 'hello@ectode.app');
});

test('scannedActions extracts contact drafts, builds URIs/vCard, and orders quick actions per code type', () => {
  const phoneParsed = parseQrContent('+7 999 123-45-67', 'QR_CODE');
  assert.equal(extractCleanPhoneNumber('+7 999 123-45-67', phoneParsed), '+7 999 123-45-67');
  assert.deepEqual(extractContactDraft('+7 999 123-45-67', phoneParsed), { phone: '+7 999 123-45-67' });
  assert.equal(buildTelUri('+7 (999) 123-45-67'), 'tel:+79991234567');
  assert.equal(buildSmsUri('+7 (999) 123-45-67'), 'sms:+79991234567');
  assert.deepEqual(
    getPlannedQuickActionKinds({
      rawContent: '+7 999 123-45-67',
      parsed: phoneParsed,
      hasSafeActionUrl: true,
      showSecondaryBrowserButton: false,
      isNativeAndroid: true,
    }),
    ['add_contact', 'call_phone', 'send_sms', 'copy_text']
  );

  const vcardStr = buildVCardQrString('Maria', '+79995554433', 'maria@example.com', 'Studio');
  const vcardParsed = parseQrContent(vcardStr, 'QR_CODE');
  assert.equal(extractCleanEmail(vcardStr, vcardParsed), 'maria@example.com');
  const vcf = buildContactVcfContent(extractContactDraft(vcardStr, vcardParsed)!);
  assert.match(vcf, /FN:Maria/);
  assert.match(vcf, /TEL;TYPE=CELL:\+79995554433/);
  assert.match(vcf, /EMAIL:maria@example.com/);

  const wifiRaw = buildWifiQrString('CafeGuest', 'coffee2026', 'WPA', false);
  const wifiParsed = parseQrContent(wifiRaw, 'QR_CODE');
  assert.deepEqual(extractWifiQuickInfo(wifiRaw), {
    ssid: 'CafeGuest',
    password: 'coffee2026',
    hasPassword: true,
    auth: 'WPA',
    hidden: false,
  });
  assert.deepEqual(
    getPlannedQuickActionKinds({
      rawContent: wifiRaw,
      parsed: wifiParsed,
      hasSafeActionUrl: false,
      showSecondaryBrowserButton: false,
      isNativeAndroid: true,
    }),
    ['copy_wifi_password', 'copy_wifi_ssid', 'open_wifi_settings']
  );

  const urlParsed = parseQrContent('https://github.com/RaspingMango/Ectode', 'QR_CODE');
  assert.deepEqual(
    getPlannedQuickActionKinds({
      rawContent: 'https://github.com/RaspingMango/Ectode',
      parsed: urlParsed,
      hasSafeActionUrl: true,
      showSecondaryBrowserButton: true,
      isNativeAndroid: true,
    }),
    ['open_link_app', 'open_link_browser', 'copy_link']
  );

  const barcodeParsed = parseQrContent('4607004650932', 'EAN_13');
  assert.equal(buildMailtoUri(' user@test.com '), 'mailto:user@test.com');
  assert.equal(buildWebSearchUrl('4607004650932'), 'https://www.google.com/search?q=4607004650932');
  assert.deepEqual(
    getPlannedQuickActionKinds({
      rawContent: '4607004650932',
      parsed: barcodeParsed,
      hasSafeActionUrl: false,
      showSecondaryBrowserButton: false,
      isNativeAndroid: false,
    }),
    ['search_web', 'copy_text']
  );
});

test('qrStyle geometry generates all 8 shape, 8 border, and 8 center styles cleanly with SVG & draft parity', () => {
  assert.equal(QR_SHAPE_STYLES.length, 8);
  assert.equal(QR_BORDER_STYLES.length, 8);
  assert.equal(QR_CENTER_STYLES.length, 8);

  const baseNorm = normalizeQrCustomStyle();
  assert.equal(baseNorm.shapeStyle, 'square');
  assert.equal(baseNorm.borderStyle, 'square');
  assert.equal(baseNorm.centerStyle, 'square');
  assert.equal(hasAdvancedQrCustomization(baseNorm), false);

  for (const shapeStyle of QR_SHAPE_STYLES) {
    const geom = buildStyledQrGeometry('https://ectode.app/test', normalizeQrCustomStyle({ shapeStyle }));
    assert.ok(geom.dataPath.length > 20, `Missing dataPath for ${shapeStyle}`);
    assert.ok(geom.bordersPath.length > 20);
    assert.ok(geom.centersPath.length > 20);
  }

  for (const borderStyle of QR_BORDER_STYLES) {
    const svg = buildStyledQrSvgString('https://ectode.app/border', { borderStyle });
    assert.match(svg, /^<svg[^>]+>.*<\/svg>$/);
  }

  for (const centerStyle of QR_CENTER_STYLES) {
    const svg = buildStyledQrSvgString('https://ectode.app/center', { centerStyle });
    assert.match(svg, /^<svg[^>]+>.*<\/svg>$/);
  }

  const styledSvg = buildStyledQrSvgString('Ectode v1.5.0', {
    fgColor: '#a54a4a',
    bgColor: '#ffffff',
    shapeStyle: 'rounded',
    transparentBg: true,
    useGradient: true,
    gradientColor: '#31949b',
    borderStyle: 'leaf-tl',
    borderColor: '#000000',
    centerStyle: 'star',
    centerColor: '#31949b',
  });

  assert.doesNotMatch(styledSvg, /<rect /);
  assert.match(styledSvg, /<linearGradient id="ectode-qr-grad"/);
  assert.match(styledSvg, /fill="url\(#ectode-qr-grad\)"/);
  assert.match(styledSvg, /fill="#000000"/);
  assert.match(styledSvg, /fill="#31949b"/);

  const opaqueSvg = buildStyledQrSvgString('Ectode v1.5.0', {
    fgColor: '#111111',
    bgColor: '#f7f9f5',
    transparentBg: false,
  });
  assert.match(opaqueSvg, /<rect width="\d+" height="\d+" fill="#f7f9f5"\/>/);

  const customStyle = {
    fgColor: '#a54a4a',
    bgColor: '#ffffff',
    ecc: 'H' as const,
    shapeStyle: 'organic' as const,
    transparentBg: true,
    useGradient: true,
    gradientColor: '#1f7a8c',
    borderStyle: 'squircle-dot' as const,
    borderColor: '#102a43',
    centerStyle: 'diamond' as const,
    centerColor: '#d64545',
  };
  assert.equal(hasAdvancedQrCustomization(customStyle), true);
  assert.notEqual(
    getQrStyleCacheKey(customStyle),
    getQrStyleCacheKey({ ...customStyle, centerStyle: 'star' })
  );

  const editedDraft = buildCodeEditorDraft({
    rawContent: 'https://ectode.app',
    existingItem: {
      id: 'styled-1',
      title: 'Styled QR',
      rawContent: 'https://ectode.app',
      folderId: 'links',
      dataType: 'url',
      codeFormat: 'QR_CODE',
      createdAt: 1000,
      isFavorite: false,
      source: 'generated',
      style: customStyle,
    },
  });
  assert.equal(editedDraft.shapeStyle, 'organic');
  assert.equal(editedDraft.transparentBg, true);
  assert.equal(editedDraft.useGradient, true);
  assert.equal(editedDraft.gradientColor, '#1f7a8c');
  assert.equal(editedDraft.borderStyle, 'squircle-dot');
  assert.equal(editedDraft.borderColor, '#102a43');
  assert.equal(editedDraft.centerStyle, 'diamond');
  assert.equal(editedDraft.centerColor, '#d64545');
});

test('clampByte and RGB channel updates stay strictly within 0..255 bounds', () => {
  assert.equal(clampByte(-25), 0);
  assert.equal(clampByte(300), 255);
  assert.equal(clampByte(Number.NaN), 0);
  assert.equal(clampByte(127.6), 128);
  assert.equal(rgbToHex(clampByte(42), clampByte(149), clampByte(191)), '#2a95bf');
});

test('applyGradientToBarcodeSvg applies continuous horizontal gradient across multi-group barcodes and preserves draft', () => {
  const sampleBarcodeSvg = [
    '<svg width="312px" height="156px" x="0px" y="0px" viewBox="0 0 312 156" xmlns="http://www.w3.org/2000/svg" version="1.1">',
    '<rect x="0" y="0" width="312" height="156" fill="#ffffff"/>',
    '<g transform="translate(16, 10)" fill="#000000"><text>4</text></g>',
    '<g transform="translate(38, 10)" fill="#000000"><rect x="0" y="0" width="3" height="120"/><text>607004</text></g>',
    '<g transform="translate(180, 10)" fill="#000000"><rect x="0" y="0" width="3" height="120"/><text>650932</text></g>',
    '</svg>',
  ].join('');

  const gradientSvg = applyGradientToBarcodeSvg(sampleBarcodeSvg, '#2a95bf', '#a54a4a');
  assert.match(gradientSvg, /<linearGradient id="ectode-barcode-grad" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="312" y2="0">/);
  assert.match(gradientSvg, /<stop offset="0%" stop-color="#2a95bf"\/>/);
  assert.match(gradientSvg, /<stop offset="100%" stop-color="#a54a4a"\/>/);
  assert.match(gradientSvg, /<rect x="0" y="0" width="312" height="156" fill="#ffffff"\/>/);
  const groupFills = gradientSvg.match(/fill="url\(#ectode-barcode-grad\)"/g) || [];
  assert.equal(groupFills.length, 3);

  const sampleTransparentBarcodeSvg = [
    '<svg width="312px" height="156px" x="0px" y="0px" viewBox="0 0 312 156" xmlns="http://www.w3.org/2000/svg" version="1.1">',
    '<rect x="0" y="0" width="312" height="156" style="fill:transparent;"/>',
    '<g transform="translate(16, 10)" style="fill:#000000;"><rect x="0" y="0" width="3" height="120"/></g>',
    '</svg>',
  ].join('');
  const transparentGradSvg = applyGradientToBarcodeSvg(sampleTransparentBarcodeSvg, '#2a95bf', '#a54a4a');
  assert.match(transparentGradSvg, /<rect x="0" y="0" width="312" height="156" style="fill:transparent;"\/>/);
  assert.match(transparentGradSvg, /<g transform="translate\(16, 10\)"\s+fill="url\(#ectode-barcode-grad\)">/);

  const solidKey = getQrStyleCacheKey({ fgColor: '#2a95bf', bgColor: '#ffffff', transparentBg: false, useGradient: false });
  const gradKey = getQrStyleCacheKey({ fgColor: '#2a95bf', bgColor: '#ffffff', transparentBg: true, useGradient: true, gradientColor: '#a54a4a' });
  assert.notEqual(solidKey, gradKey);

  const editedBarcodeDraft = buildCodeEditorDraft({
    rawContent: '4607004650932',
    existingItem: {
      id: 'bc-grad-1',
      title: 'Gradient EAN-13',
      rawContent: '4607004650932',
      folderId: 'loyalty',
      dataType: 'loyalty',
      codeFormat: 'EAN_13',
      createdAt: 2000,
      isFavorite: false,
      source: 'generated',
      style: {
        fgColor: '#2a95bf',
        bgColor: '#ffffff',
        transparentBg: true,
        useGradient: true,
        gradientColor: '#a54a4a',
      },
    },
  });
  assert.equal(editedBarcodeDraft.template, 'barcode');
  assert.equal(editedBarcodeDraft.barcodeFormat, 'EAN_13');
  assert.equal(editedBarcodeDraft.transparentBg, true);
  assert.equal(editedBarcodeDraft.useGradient, true);
  assert.equal(editedBarcodeDraft.gradientColor, '#a54a4a');
});

test('computeGeneratorDirtyState detects unsaved edits accurately across Create and Edit modes', () => {
  const defaultSample = getSampleBarcodeValue('CODE_128');
  const baseCreateState = {
    template: 'text' as const,
    textContent: '',
    urlContent: 'https://',
    wifiSsid: '',
    wifiPass: '',
    wifiAuth: 'WPA' as const,
    wifiHidden: false,
    ticketEvent: '',
    ticketSeat: '',
    ticketCode: '',
    loyaltyStore: '',
    loyaltyNumber: '',
    barcodeFormat: 'CODE_128' as const,
    barcodeValue: defaultSample,
    vcardName: '',
    vcardPhone: '',
    vcardEmail: '',
    vcardOrg: '',
    phoneNumber: '',
    emailAddress: '',
    title: 'Текстовый QR',
    titleManuallyEdited: false,
    folderId: 'docs',
    folderManuallyEdited: false,
    notes: '',
    fgColor: '#000000',
    bgColor: '#ffffff',
    ecc: 'M' as const,
    shapeStyle: 'square' as const,
    transparentBg: false,
    useGradient: false,
    gradientColor: DEFAULT_GRADIENT_COLOR,
    hideBarcodeText: false,
    borderStyle: 'square' as const,
    borderColor: undefined,
    centerStyle: 'square' as const,
    centerColor: undefined,
  };

  // Untouched create screen or right after save -> clean
  assert.equal(
    computeGeneratorDirtyState({ current: baseCreateState, defaultBarcodeSample: defaultSample }),
    false
  );
  assert.equal(
    computeGeneratorDirtyState({
      current: { ...baseCreateState, textContent: 'Promo code' },
      defaultBarcodeSample: defaultSample,
      savedSuccess: true,
    }),
    false
  );

  // Typed text, style tweaks, or manual metadata -> dirty
  assert.equal(
    computeGeneratorDirtyState({
      current: { ...baseCreateState, textContent: 'Hello Ectode' },
      defaultBarcodeSample: defaultSample,
    }),
    true
  );
  assert.equal(
    computeGeneratorDirtyState({
      current: { ...baseCreateState, template: 'barcode', useGradient: true },
      defaultBarcodeSample: defaultSample,
    }),
    true
  );
  assert.equal(
    computeGeneratorDirtyState({
      current: { ...baseCreateState, titleManuallyEdited: true },
      defaultBarcodeSample: defaultSample,
    }),
    true
  );

  // Edit mode matches initial draft cleanly until something changes
  const draft = buildCodeEditorDraft({
    rawContent: '4607004650932',
    existingItem: {
      id: 'item-edit-1',
      title: 'Store Card',
      rawContent: '4607004650932',
      folderId: 'loyalty',
      dataType: 'loyalty',
      codeFormat: 'EAN_13',
      createdAt: 1000,
      isFavorite: false,
      source: 'generated',
      style: {
        fgColor: '#000000',
        bgColor: '#ffffff',
        useGradient: false,
        gradientColor: DEFAULT_GRADIENT_COLOR,
      },
    },
  });

  const matchingEditState = {
    ...baseCreateState,
    template: draft.template,
    textContent: draft.textContent,
    barcodeFormat: draft.barcodeFormat,
    barcodeValue: draft.barcodeValue,
    title: draft.title,
    titleManuallyEdited: true,
    folderId: draft.folderId,
    folderManuallyEdited: true,
    fgColor: draft.fgColor,
    bgColor: draft.bgColor,
    ecc: draft.ecc,
    useGradient: draft.useGradient,
    gradientColor: draft.gradientColor,
  };

  assert.equal(
    computeGeneratorDirtyState({
      current: matchingEditState,
      editDraft: draft,
      defaultBarcodeSample: defaultSample,
    }),
    false
  );
  assert.equal(
    computeGeneratorDirtyState({
      current: { ...matchingEditState, useGradient: true },
      editDraft: draft,
      defaultBarcodeSample: defaultSample,
    }),
    true
  );
});

test('AI translation notice shows only for AI-translated languages, avoids multi-language lists, and targets GitHub Issues', () => {
  assert.equal(GITHUB_REPO_URL, 'https://github.com/RaspingMango/Ectode');
  assert.equal(GITHUB_ISSUES_URL, 'https://github.com/RaspingMango/Ectode/issues');

  assert.equal(shouldShowAiTranslationNotice('en'), false);
  assert.equal(shouldShowAiTranslationNotice('ru'), false);
  for (const aiLang of ['fr', 'de', 'es', 'pt', 'it', 'zh', 'ko', 'ja'] as const) {
    assert.equal(shouldShowAiTranslationNotice(aiLang), true);
  }

  assert.equal(TRANSLATIONS.ru.unsavedLeaveSaveBtn, 'Сохранить в галерею');
  assert.equal(TRANSLATIONS.en.unsavedLeaveSaveBtn, 'Save to Gallery');

  // Verify none of the AI notices enumerate multiple unrelated languages
  assert.equal(/allemand|espagnol|portugais/i.test(TRANSLATIONS.fr.aiTranslationNoticeDesc), false);
  assert.equal(/Französisch|Spanisch|Portugiesisch/i.test(TRANSLATIONS.de.aiTranslationNoticeDesc), false);
  assert.equal(/francés|alemán|portugués/i.test(TRANSLATIONS.es.aiTranslationNoticeDesc), false);
  assert.equal(/francês|alemão|espanhol/i.test(TRANSLATIONS.pt.aiTranslationNoticeDesc), false);
  assert.equal(/francese|tedesco|spagnolo/i.test(TRANSLATIONS.it.aiTranslationNoticeDesc), false);
  assert.equal(/法语|德语|西班牙语/.test(TRANSLATIONS.zh.aiTranslationNoticeDesc), false);
  assert.equal(/프랑스어|독일어|스페인어/.test(TRANSLATIONS.ko.aiTranslationNoticeDesc), false);
  assert.equal(/フランス語|ドイツ語|スペイン語/.test(TRANSLATIONS.ja.aiTranslationNoticeDesc), false);
});

test('hideBarcodeText updates cache key, preserves editor draft, triggers dirty state, and is localized', () => {
  const keyWithText = getQrStyleCacheKey({ fgColor: '#000000', bgColor: '#ffffff', hideBarcodeText: false });
  const keyWithoutText = getQrStyleCacheKey({ fgColor: '#000000', bgColor: '#ffffff', hideBarcodeText: true });
  assert.notEqual(keyWithText, keyWithoutText);
  assert.equal(hasAdvancedQrCustomization({ hideBarcodeText: true }), true);

  const editedDraft = buildCodeEditorDraft({
    rawContent: '4607004650932',
    existingItem: {
      id: 'bc-notext-1',
      title: 'No Text EAN-13',
      rawContent: '4607004650932',
      folderId: 'loyalty',
      dataType: 'loyalty',
      codeFormat: 'EAN_13',
      createdAt: 2000,
      isFavorite: false,
      source: 'generated',
      style: {
        fgColor: '#000000',
        bgColor: '#ffffff',
        hideBarcodeText: true,
      },
    },
  });
  assert.equal(editedDraft.hideBarcodeText, true);

  const defaultSample = getSampleBarcodeValue('CODE_128');
  const matchingEditState = {
    template: editedDraft.template,
    textContent: editedDraft.textContent,
    urlContent: editedDraft.urlContent,
    wifiSsid: editedDraft.wifiSsid,
    wifiPass: editedDraft.wifiPass,
    wifiAuth: editedDraft.wifiAuth,
    wifiHidden: editedDraft.wifiHidden,
    ticketEvent: editedDraft.ticketEvent,
    ticketSeat: editedDraft.ticketSeat,
    ticketCode: editedDraft.ticketCode,
    loyaltyStore: editedDraft.loyaltyStore,
    loyaltyNumber: editedDraft.loyaltyNumber,
    barcodeFormat: editedDraft.barcodeFormat,
    barcodeValue: editedDraft.barcodeValue,
    vcardName: editedDraft.vcardName,
    vcardPhone: editedDraft.vcardPhone,
    vcardEmail: editedDraft.vcardEmail,
    vcardOrg: editedDraft.vcardOrg,
    phoneNumber: editedDraft.phoneNumber,
    emailAddress: editedDraft.emailAddress,
    title: editedDraft.title,
    titleManuallyEdited: true,
    folderId: editedDraft.folderId,
    folderManuallyEdited: true,
    notes: editedDraft.notes,
    fgColor: editedDraft.fgColor,
    bgColor: editedDraft.bgColor,
    ecc: editedDraft.ecc,
    shapeStyle: editedDraft.shapeStyle,
    transparentBg: editedDraft.transparentBg,
    useGradient: editedDraft.useGradient,
    gradientColor: editedDraft.gradientColor,
    hideBarcodeText: editedDraft.hideBarcodeText,
    borderStyle: editedDraft.borderStyle,
    borderColor: editedDraft.borderColor,
    centerStyle: editedDraft.centerStyle,
    centerColor: editedDraft.centerColor,
  };

  assert.equal(
    computeGeneratorDirtyState({
      current: matchingEditState,
      editDraft: editedDraft,
      defaultBarcodeSample: defaultSample,
    }),
    false
  );
  assert.equal(
    computeGeneratorDirtyState({
      current: { ...matchingEditState, hideBarcodeText: false },
      editDraft: editedDraft,
      defaultBarcodeSample: defaultSample,
    }),
    true
  );

  for (const lang of ['ru', 'en', 'fr', 'de', 'es', 'pt', 'it', 'zh', 'ko', 'ja'] as const) {
    assert.ok(TRANSLATIONS[lang].hideBarcodeTextLabel.trim().length > 0);
  }
});

test('horizontal mouse wheel and drag scroll helpers compute clamped offsets and preserve edges', () => {
  // Non-overflowing containers do not intercept wheel events
  assert.deepEqual(
    computeHorizontalWheelScroll({
      scrollLeft: 0,
      scrollWidth: 600,
      clientWidth: 600,
      deltaX: 0,
      deltaY: 120,
    }),
    { consume: false, nextScrollLeft: 0 }
  );

  // Vertical wheel scrolls overflowing horizontal strip right and clamps to maxScroll
  const stepRight = computeHorizontalWheelScroll({
    scrollLeft: 0,
    scrollWidth: 960,
    clientWidth: 600,
    deltaX: 0,
    deltaY: 120,
  });
  assert.deepEqual(stepRight, { consume: true, nextScrollLeft: 120 });

  // Line-mode wheel delta (e.g. Firefox deltaMode=1) scales cleanly
  assert.equal(normalizeWheelDeltaPx(3, 1, 600), 48);
  const firefoxWheel = computeHorizontalWheelScroll({
    scrollLeft: 100,
    scrollWidth: 960,
    clientWidth: 600,
    deltaX: 0,
    deltaY: 3,
    deltaMode: 1,
  });
  assert.deepEqual(firefoxWheel, { consume: true, nextScrollLeft: 148 });

  // Reaching right edge stops consuming outward wheel so outer page isn't trapped
  assert.deepEqual(
    computeHorizontalWheelScroll({
      scrollLeft: 360,
      scrollWidth: 960,
      clientWidth: 600,
      deltaX: 0,
      deltaY: 100,
    }),
    { consume: false, nextScrollLeft: 360 }
  );

  // Scrolling up from right edge moves strip back left
  assert.deepEqual(
    computeHorizontalWheelScroll({
      scrollLeft: 360,
      scrollWidth: 960,
      clientWidth: 600,
      deltaX: 0,
      deltaY: -100,
    }),
    { consume: true, nextScrollLeft: 260 }
  );

  // Drag-to-scroll threshold differentiates click vs drag and clamps at 0
  assert.deepEqual(computeDragScrollStep(40, 200, 197), { moved: false, nextScrollLeft: 43 });
  assert.deepEqual(computeDragScrollStep(40, 200, 130), { moved: true, nextScrollLeft: 110 });
  assert.deepEqual(computeDragScrollStep(10, 200, 260), { moved: true, nextScrollLeft: 0 });
});

test('shouldShowHapticSetting hides haptic control in web browser and shows it on native platform', () => {
  assert.equal(shouldShowHapticSetting(false), false);
  assert.equal(shouldShowHapticSetting(true), true);
});

test('PWA helpers gate service worker registration, standalone/iOS detection, and install UI across all locales', () => {
  assert.equal(shouldRegisterServiceWorker(false, true), true);
  assert.equal(shouldRegisterServiceWorker(false, false), false);
  assert.equal(shouldRegisterServiceWorker(true, true), false);

  assert.equal(detectIosUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X)'), true);
  assert.equal(detectIosUserAgent('Mozilla/5.0 (Linux; Android 14; Pixel 8)'), false);

  assert.equal(isStandaloneDisplayMode({ matchMediaStandalone: true, navigatorStandalone: false }), true);
  assert.equal(isStandaloneDisplayMode({ matchMediaStandalone: false, navigatorStandalone: true }), true);
  assert.equal(isStandaloneDisplayMode({ matchMediaStandalone: false, navigatorStandalone: false }), false);

  // Never show web install UI inside Capacitor native APK or already-installed standalone PWA
  assert.equal(
    shouldShowPwaInstallControl({
      isNativePlatform: true,
      isInstalled: false,
      hasDeferredPrompt: true,
      isIOS: false,
    }),
    false
  );
  assert.equal(
    shouldShowPwaInstallControl({
      isNativePlatform: false,
      isInstalled: true,
      hasDeferredPrompt: true,
      isIOS: true,
    }),
    false
  );
  // Show when browser offers deferred install prompt or on iOS Safari
  assert.equal(
    shouldShowPwaInstallControl({
      isNativePlatform: false,
      isInstalled: false,
      hasDeferredPrompt: true,
      isIOS: false,
    }),
    true
  );
  assert.equal(
    shouldShowPwaInstallControl({
      isNativePlatform: false,
      isInstalled: false,
      hasDeferredPrompt: false,
      isIOS: true,
    }),
    true
  );
  assert.equal(
    shouldShowPwaInstallControl({
      isNativePlatform: false,
      isInstalled: false,
      hasDeferredPrompt: false,
      isIOS: false,
    }),
    false
  );

  for (const lang of ['ru', 'en', 'fr', 'de', 'es', 'pt', 'it', 'zh', 'ko', 'ja'] as const) {
    assert.ok(TRANSLATIONS[lang].pwaInstallBtn.trim().length > 0);
    assert.ok(TRANSLATIONS[lang].pwaOfflineBadge.trim().length > 0);
    assert.ok(TRANSLATIONS[lang].pwaOfflineReadyToast.trim().length > 0);
  }
});

import { shouldShowTurnstileMode } from './brightness';

test('shouldShowTurnstileMode hides turnstile mode in browser builds and enables it in native builds', () => {
  assert.equal(shouldShowTurnstileMode(false), false);
  assert.equal(shouldShowTurnstileMode(true), true);

  for (const lang of ['ru', 'en', 'fr', 'de', 'es', 'pt', 'it', 'zh', 'ko', 'ja'] as const) {
    assert.ok(TRANSLATIONS[lang].moveBtn.trim().length > 0);
    assert.ok(TRANSLATIONS[lang].deleteBtn.trim().length > 0);
  }
});

import {
  STORAGE_SHOW_WARNINGS_KEY,
  loadShowWarnings,
  saveShowWarnings,
  shouldPromptDeleteWarning,
  shouldPromptLeaveWarning,
} from './storage';

test('showWarnings persistence, prompt guards, and translations work across all 10 languages', () => {
  const store = new Map<string, string>();
  const mockStorage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
  };

  // Defaults to true when unset
  assert.equal(loadShowWarnings(mockStorage), true);

  // Persists false / true cleanly
  saveShowWarnings(false, mockStorage);
  assert.equal(store.get(STORAGE_SHOW_WARNINGS_KEY), 'false');
  assert.equal(loadShowWarnings(mockStorage), false);

  saveShowWarnings(true, mockStorage);
  assert.equal(store.get(STORAGE_SHOW_WARNINGS_KEY), 'true');
  assert.equal(loadShowWarnings(mockStorage), true);

  // Prompt guards respect showWarnings flag
  assert.equal(shouldPromptDeleteWarning(true), true);
  assert.equal(shouldPromptDeleteWarning(false), false);

  assert.equal(
    shouldPromptLeaveWarning({ activeTab: 'generator', isGeneratorDirty: true, showWarnings: true }),
    true
  );
  assert.equal(
    shouldPromptLeaveWarning({ activeTab: 'generator', isGeneratorDirty: true, showWarnings: false }),
    false
  );
  assert.equal(
    shouldPromptLeaveWarning({ activeTab: 'generator', isGeneratorDirty: false, showWarnings: true }),
    false
  );
  assert.equal(
    shouldPromptLeaveWarning({ activeTab: 'gallery', isGeneratorDirty: true, showWarnings: true }),
    false
  );

  for (const lang of ['ru', 'en', 'fr', 'de', 'es', 'pt', 'it', 'zh', 'ko', 'ja'] as const) {
    assert.ok(TRANSLATIONS[lang].showWarningsTitle.trim().length > 0);
    assert.ok(TRANSLATIONS[lang].showWarningsDesc.trim().length > 0);
    assert.ok(TRANSLATIONS[lang].dontShowAgainLabel.trim().length > 0);
  }
});

function buildQrRgbaImageData(
  text: string,
  ecc: QrErrorCorrectionLevel,
  options: { invert?: boolean; scale?: number; margin?: number; canvasW?: number; canvasH?: number; offsetX?: number; offsetY?: number } = {}
): ImageData {
  const qr = QRCode.create(text, { errorCorrectionLevel: ecc });
  const size = qr.modules.size;
  const margin = options.margin ?? 4;
  const scale = options.scale ?? 5;
  const qrDim = (size + margin * 2) * scale;
  const width = options.canvasW ?? qrDim;
  const height = options.canvasH ?? qrDim;
  const offsetX = options.offsetX ?? 0;
  const offsetY = options.offsetY ?? 0;

  const data = new Uint8ClampedArray(width * height * 4);
  const invert = Boolean(options.invert);
  // Fill background with light gray/white (or dark if inverted)
  for (let i = 0; i < width * height; i++) {
    const bg = invert ? 24 : 245;
    data[i * 4] = bg;
    data[i * 4 + 1] = bg;
    data[i * 4 + 2] = bg;
    data[i * 4 + 3] = 255;
  }

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const isDark = Boolean(qr.modules.get(r, c));
      const pxVal = invert ? (isDark ? 255 : 0) : (isDark ? 0 : 255);
      const baseX = offsetX + (c + margin) * scale;
      const baseY = offsetY + (r + margin) * scale;
      for (let dy = 0; dy < scale; dy++) {
        for (let dx = 0; dx < scale; dx++) {
          const x = baseX + dx;
          const y = baseY + dy;
          if (x < 0 || y < 0 || x >= width || y >= height) continue;
          const idx = (y * width + x) * 4;
          data[idx] = pxVal;
          data[idx + 1] = pxVal;
          data[idx + 2] = pxVal;
          data[idx + 3] = 255;
        }
      }
    }
  }

  return { data, width, height, colorSpace: 'srgb' } as unknown as ImageData;
}

test('QR error correction level normalization and native mapping handle valid and invalid inputs', () => {
  assert.equal(normalizeOptionalQrEcc('L'), 'L');
  assert.equal(normalizeOptionalQrEcc(' m '), 'M');
  assert.equal(normalizeOptionalQrEcc('q'), 'Q');
  assert.equal(normalizeOptionalQrEcc('H'), 'H');
  assert.equal(normalizeOptionalQrEcc('X'), undefined);
  assert.equal(normalizeOptionalQrEcc(null), undefined);
  assert.equal(normalizeOptionalQrEcc(undefined), undefined);

  assert.equal(normalizeQrEcc('h', 'M'), 'H');
  assert.equal(normalizeQrEcc(undefined, 'M'), 'M');
  assert.equal(normalizeQrEcc(undefined, 'H'), 'H');

  assert.equal(mapNativeErrorCorrectionLevel('Q'), 'Q');
  assert.equal(mapNativeErrorCorrectionLevel('invalid'), undefined);
});

test('scanImageData extracts exact original QR ECC (L, M, Q, H) across normal, inverted, and embedded images', () => {
  const levels: QrErrorCorrectionLevel[] = ['L', 'M', 'Q', 'H'];

  for (const ecc of levels) {
    const payload = `https://ectode.app/qr?level=${ecc}`;

    // 1. Standard QR image
    const normalImg = buildQrRgbaImageData(payload, ecc);
    const normalRes = scanImageData(normalImg);
    assert.ok(normalRes, `Expected scan result for ECC ${ecc}`);
    assert.equal(normalRes.data, payload);
    assert.equal(normalRes.format, 'QR_CODE');
    assert.equal(normalRes.ecc, ecc);

    // 2. Inverted contrast QR image (white modules on dark background)
    const invertedImg = buildQrRgbaImageData(payload, ecc, { invert: true });
    const invertedRes = scanImageData(invertedImg);
    assert.ok(invertedRes, `Expected inverted scan result for ECC ${ecc}`);
    assert.equal(invertedRes.data, payload);
    assert.equal(invertedRes.format, 'QR_CODE');
    assert.equal(invertedRes.ecc, ecc);
  }

  // 3. Embedded off-center QR inside a larger screenshot frame (exercises ROI crop path)
  const embeddedPayload = 'WIFI:S:EctodeHighEcc;T:WPA;P:Secret2026;;';
  const embeddedImg = buildQrRgbaImageData(embeddedPayload, 'H', {
    scale: 4,
    margin: 4,
    canvasW: 800,
    canvasH: 600,
    offsetX: 460,
    offsetY: 310,
  });
  const embeddedRes = scanImageData(embeddedImg);
  assert.ok(embeddedRes);
  assert.equal(embeddedRes.data, embeddedPayload);
  assert.equal(embeddedRes.format, 'QR_CODE');
  assert.equal(embeddedRes.ecc, 'H');
});

test('buildCodeEditorDraft preserves scanned QR ECC levels L, Q, H', () => {
  for (const ecc of ['L', 'M', 'Q', 'H'] as const) {
    const draft = buildCodeEditorDraft({
      rawContent: 'https://example.com/ectode',
      codeFormat: 'QR_CODE',
      source: 'file',
      ecc,
    });
    assert.equal(draft.ecc, ecc);
  }
});

test('getOrderedCodeStandards places QR_CODE first and keeps requested Code 128 -> Code 93 -> Code 39 ... Data Matrix -> Aztec order', () => {
  const standards = getOrderedCodeStandards();
  assert.equal(standards[0], 'QR_CODE');
  assert.deepEqual(standards.slice(1), BARCODE_FORMATS);
  assert.deepEqual(standards, [
    'QR_CODE',
    'CODE_128',
    'CODE_93',
    'CODE_39',
    'EAN_13',
    'EAN_8',
    'UPC_A',
    'UPC_E',
    'ITF',
    'CODABAR',
    'PDF_417',
    'DATA_MATRIX',
    'AZTEC',
  ]);

  assert.deepEqual(QR_FORMAT_TEMPLATES, [
    'text',
    'url',
    'wifi',
    'ticket',
    'loyalty',
    'vcard',
    'phone',
    'email',
  ]);
  assert.equal((QR_FORMAT_TEMPLATES as readonly string[]).includes('barcode'), false);

  for (const lang of ['ru', 'en', 'fr', 'de', 'es', 'pt', 'it', 'zh', 'ko', 'ja'] as const) {
    assert.ok(TRANSLATIONS[lang].codeKindQr.trim().length > 0);
    assert.ok(TRANSLATIONS[lang].qrFormatSelectLabel.trim().length > 0);
    assert.ok(TRANSLATIONS[lang].modeScreenshot.trim().length > 0);
  }
  assert.equal(TRANSLATIONS.ru.modeScreenshot, 'Изображение');
  assert.equal(TRANSLATIONS.en.modeScreenshot, 'Image');
});

test('preview panel height helpers clamp drag deltas, persist custom heights, and localize resize hints', () => {
  assert.equal(clampPreviewPanelHeight(200), PREVIEW_PANEL_MIN_HEIGHT);
  assert.equal(clampPreviewPanelHeight(2000), PREVIEW_PANEL_MAX_HEIGHT);
  assert.equal(clampPreviewPanelHeight(642.4), 642);
  assert.equal(clampPreviewPanelHeight(Number.NaN), PREVIEW_PANEL_MIN_HEIGHT);

  assert.equal(
    computeResizedPreviewHeight({ startHeight: 620, deltaY: 160 }),
    780
  );
  assert.equal(
    computeResizedPreviewHeight({ startHeight: 440, deltaY: -200 }),
    PREVIEW_PANEL_MIN_HEIGHT
  );
  assert.equal(
    computeResizedPreviewHeight({ startHeight: 1100, deltaY: 400 }),
    PREVIEW_PANEL_MAX_HEIGHT
  );

  assert.equal(parsePreviewPanelHeight(null), null);
  assert.equal(parsePreviewPanelHeight(''), null);
  assert.equal(parsePreviewPanelHeight('0'), null);
  assert.equal(parsePreviewPanelHeight('abc'), null);
  assert.equal(parsePreviewPanelHeight('750'), 750);

  const mem = new Map<string, string>();
  const mockStorage = {
    getItem: (key: string) => mem.get(key) ?? null,
    setItem: (key: string, val: string) => {
      mem.set(key, val);
    },
    removeItem: (key: string) => {
      mem.delete(key);
    },
  };

  assert.equal(loadPreviewPanelHeight(mockStorage), null);
  savePreviewPanelHeight(812.6, mockStorage);
  assert.equal(mem.get(STORAGE_PREVIEW_PANEL_HEIGHT_KEY), '813');
  assert.equal(loadPreviewPanelHeight(mockStorage), 813);

  savePreviewPanelHeight(null, mockStorage);
  assert.equal(mem.has(STORAGE_PREVIEW_PANEL_HEIGHT_KEY), false);
  assert.equal(loadPreviewPanelHeight(mockStorage), null);

  for (const lang of ['ru', 'en', 'fr', 'de', 'es', 'pt', 'it', 'zh', 'ko', 'ja'] as const) {
    assert.ok(TRANSLATIONS[lang].resizePreviewHint.trim().length > 0);
  }
});

test('PDF417 validation, SVG styling, UTF-8 recovery, and ZXing scan round-trip work end-to-end', () => {
  assert.ok(BARCODE_FORMATS.includes('PDF_417'));
  assert.ok(getOrderedCodeStandards().includes('PDF_417'));
  assert.equal(mapNativeCodeFormat('PDF_417'), 'PDF_417');
  assert.equal(mapNativeCodeFormat('pdf417'), 'PDF_417');
  assert.equal(resolveSafeCodeFormat('ECTODE-PDF417-2026', 'PDF_417'), 'PDF_417');

  assert.equal(validateBarcodePayload('', 'PDF_417').errorKey, 'empty');
  assert.equal(validateBarcodePayload('A'.repeat(1001), 'PDF_417').errorKey, 'pdf417Length');
  assert.equal(validateBarcodePayload('Привет Ectode 2026!\nGate 14', 'PDF_417').valid, true);

  const styledSvg = buildPdf417SvgString('ECTODE-PDF417-2026', {
    fgColor: '#1b5e20',
    bgColor: '#ffffff',
    transparentBg: true,
    useGradient: true,
    gradientColor: '#6d28d9',
  });
  assert.match(styledSvg, /linearGradient id="ectode-pdf_417-grad"/);
  assert.match(styledSvg, /url\(#ectode-pdf_417-grad\)/);
  assert.equal(/<rect\b/i.test(styledSvg), false);

  for (const payload of [
    'ECTODE-PDF417-2026',
    'Line1\nLine2\nGate-A12',
    'Привет Ectode 2026!',
    '東京 Gate 42 ✓',
  ]) {
    const matrix = buildPdf417Matrix(payload);
    const { luminances, width, height } = renderPdf417MatrixToLuminance(matrix, 3, 4);
    const rgba = new Uint8ClampedArray(width * height * 4);
    for (let i = 0; i < width * height; i += 1) {
      const v = luminances[i];
      rgba[i * 4] = v;
      rgba[i * 4 + 1] = v;
      rgba[i * 4 + 2] = v;
      rgba[i * 4 + 3] = 255;
    }

    const scanned = scanBarcodeWithZxing({ data: rgba, width, height } as ImageData);
    assert.ok(scanned, `Expected ZXing to decode PDF417 payload: ${payload}`);
    assert.equal(scanned.format, 'PDF_417');
    assert.equal(scanned.data, payload);

    const parsed = parseQrContent(scanned.data, scanned.format);
    assert.equal(parsed.codeFormat, 'PDF_417');
    assert.equal(parsed.type, 'barcode');

    const draft = buildCodeEditorDraft({ rawContent: scanned.data, codeFormat: scanned.format });
    assert.equal(draft.template, 'barcode');
    assert.equal(draft.barcodeFormat, 'PDF_417');
    assert.equal(draft.barcodeValue, payload.trim());
  }

  // decodePdf417Text recovers UTF-8 bytes from ISO-8859-1 / Windows-1252 without corrupting genuine ISO-8859-1 or ASCII
  assert.equal(decodePdf417Text('Plain ASCII 123'), 'Plain ASCII 123');
  assert.equal(decodePdf417Text('caf\u00e9'), 'caf\u00e9');
  assert.equal(decodePdf417Text('\u00d0\u0178\u00d1\u20ac\u00d0\u00b8\u00d0\u00b2\u00d0\u00b5\u00d1\u201a'), 'Привет');

  for (const lang of ['ru', 'en', 'fr', 'de', 'es', 'pt', 'it', 'zh', 'ko', 'ja'] as const) {
    assert.ok(TRANSLATIONS[lang].barcodeErrPdf417Length.trim().length > 0);
  }
});

test('Code 93 validation, formatting, and draft creation work cleanly', () => {
  assert.equal(validateBarcodePayload('', 'CODE_93').errorKey, 'empty');
  assert.equal(validateBarcodePayload('Привет', 'CODE_93').errorKey, 'code93Ascii');
  assert.deepEqual(validateBarcodePayload('Ectode-93 / Gate A!', 'CODE_93'), {
    valid: true,
    normalizedValue: 'Ectode-93 / Gate A!',
  });
  assert.equal(resolveSafeCodeFormat('ECTODE-93', 'CODE_93'), 'CODE_93');
  assert.equal(resolveSafeCodeFormat('Кириллица', 'CODE_93'), 'QR_CODE');

  const draft = buildCodeEditorDraft({ rawContent: 'ECTODE-93', codeFormat: 'CODE_93' });
  assert.equal(draft.template, 'barcode');
  assert.equal(draft.barcodeFormat, 'CODE_93');
  assert.equal(draft.barcodeValue, 'ECTODE-93');

  for (const lang of ['ru', 'en', 'fr', 'de', 'es', 'pt', 'it', 'zh', 'ko', 'ja'] as const) {
    assert.ok(TRANSLATIONS[lang].barcodeErrCode93.trim().length > 0);
  }
});

test('Data Matrix and Aztec validation, diagonal SVG gradient, UTF-8 round-trip, and native payload normalization work end-to-end', () => {
  for (const fmt of ['DATA_MATRIX', 'AZTEC'] as const) {
    assert.ok(BARCODE_FORMATS.includes(fmt));
    assert.ok(getOrderedCodeStandards().includes(fmt));
    assert.equal(resolveSafeCodeFormat(`ECTODE-${fmt}-2026`, fmt), fmt);
    assert.equal(validateBarcodePayload('', fmt).errorKey, 'empty');
  }

  assert.equal(validateBarcodePayload('A'.repeat(1501), 'DATA_MATRIX').errorKey, 'dataMatrixLength');
  assert.equal(validateBarcodePayload('A'.repeat(1901), 'AZTEC').errorKey, 'aztecLength');
  assert.equal(validateBarcodePayload('Привет Ectode 2026!\nGate 14', 'DATA_MATRIX').valid, true);
  assert.equal(validateBarcodePayload('Привет Ectode 2026!\nGate 14', 'AZTEC').valid, true);

  for (const fmt of ['DATA_MATRIX', 'AZTEC'] as const) {
    const styledSvg = build2dSvgString(
      `ECTODE-${fmt}-2026`,
      {
        fgColor: '#1b5e20',
        bgColor: '#ffffff',
        transparentBg: true,
        useGradient: true,
        gradientColor: '#6d28d9',
      },
      fmt
    );
    const expectedId = `ectode-${fmt.toLowerCase()}-grad`;
    assert.match(styledSvg, new RegExp(`linearGradient id="${expectedId}"`));
    assert.match(styledSvg, new RegExp(`url\\(#${expectedId}\\)`));
    assert.equal(/<rect\b/i.test(styledSvg), false);

    for (const payload of [
      `ECTODE-${fmt}-2026`,
      'Line1\nLine2\nGate-A12',
      'Привет Ectode 2026!',
      '東京 Gate 42 ✓',
    ]) {
      const matrix = build2dMatrix(payload, fmt);
      assert.equal(matrix.rowAspect, 1);
      const { luminances, width, height } = renderPdf417MatrixToLuminance(matrix, 6, 4);
      const rgba = new Uint8ClampedArray(width * height * 4);
      for (let i = 0; i < width * height; i += 1) {
        const v = luminances[i];
        rgba[i * 4] = v;
        rgba[i * 4 + 1] = v;
        rgba[i * 4 + 2] = v;
        rgba[i * 4 + 3] = 255;
      }

      const scanned = scanBarcodeWithZxing({ data: rgba, width, height } as ImageData);
      assert.ok(scanned, `Expected ZXing to decode ${fmt} payload: ${payload}`);
      assert.equal(scanned.format, fmt);
      assert.equal(scanned.data, payload);

      const parsed = parseQrContent(scanned.data, scanned.format);
      assert.equal(parsed.codeFormat, fmt);
      assert.equal(parsed.type, 'barcode');

      const draft = buildCodeEditorDraft({ rawContent: scanned.data, codeFormat: scanned.format });
      assert.equal(draft.template, 'barcode');
      assert.equal(draft.barcodeFormat, fmt);
      assert.equal(draft.barcodeValue, payload.trim());
    }
  }

  assert.equal(
    normalizeScannedPayloadText('\u00d0\u0178\u00d1\u20ac\u00d0\u00b8\u00d0\u00b2\u00d0\u00b5\u00d1\u201a', 'DATA_MATRIX'),
    'Привет'
  );
  assert.equal(
    normalizeScannedPayloadText('\u00d0\u0178\u00d1\u20ac\u00d0\u00b8\u00d0\u00b2\u00d0\u00b5\u00d1\u201a', 'AZTEC'),
    'Привет'
  );
  assert.equal(normalizeScannedPayloadText('caf\u00e9', 'CODE_93'), 'caf\u00e9');

  for (const lang of ['ru', 'en', 'fr', 'de', 'es', 'pt', 'it', 'zh', 'ko', 'ja'] as const) {
    assert.ok(TRANSLATIONS[lang].barcodeErrDataMatrixLength.trim().length > 0);
    assert.ok(TRANSLATIONS[lang].barcodeErrAztecLength.trim().length > 0);
  }
});

test('custom QR templates extract placeholders, sync fields, transform values, omit empty optional blocks, and round-trip share/backup payloads', () => {
  assert.deepEqual(
    extractTemplatePlaceholders('upi://pay?pa={{vpa}}&pn={{ name }}[[&am={{amount}}]]&ref={{vpa}}&note={{комм}}'),
    ['vpa', 'name', 'amount', 'комм']
  );

  const synced = syncTemplateFields('A:{{a}} B:{{b}}', [
    {
      key: 'a',
      label: 'Alpha',
      type: 'text',
      defaultValue: 'hello',
      required: true,
      transform: 'upper',
      urlEncode: false,
      options: [],
    },
    {
      key: 'removed',
      label: 'Old',
      type: 'text',
      defaultValue: '',
      required: false,
      transform: 'none',
      urlEncode: false,
      options: [],
    },
  ]);
  assert.equal(synced.length, 2);
  assert.equal(synced[0].label, 'Alpha');
  assert.equal(synced[0].required, true);
  assert.equal(synced[0].transform, 'upper');
  assert.equal(synced[1].key, 'b');
  assert.equal(synced[1].label, 'b');

  assert.equal(
    applyFieldTransform('  привет мир  ', { key: 'x', label: 'x', type: 'text', transform: 'trim', urlEncode: true }),
    encodeURIComponent('привет мир')
  );
  assert.equal(
    applyFieldTransform('  ab  ', { key: 'x', label: 'x', type: 'text', transform: 'upper' }, true, true),
    '  AB  '
  );
  assert.equal(
    applyFieldTransform('Hello World', { key: 'x', label: 'x', type: 'text', transform: 'lower' }, true, false),
    'hello%20world'
  );

  // UPI starter preset: optional amount & note omitted when empty, Cyrillic name URL-encoded, title NOT URL-encoded
  const upiPreset = getStarterTemplatePresets('ru')[0];
  const upiTemplate = {
    ...upiPreset,
    id: 'tpl-upi-test',
    createdAt: 1000,
    updatedAt: 1000,
  };
  const initialVals = buildInitialFieldValues(upiTemplate);
  assert.equal(initialVals.currency, 'INR');

  const missingCheck = renderCustomTemplate(upiTemplate, { vpa: '', name: 'Иван', currency: 'INR' });
  assert.deepEqual(missingCheck.missingRequired, ['vpa']);

  const renderedEmptyOpt = renderCustomTemplate(upiTemplate, {
    vpa: ' shop@upi ',
    name: 'Иван Иванов',
    amount: '',
    currency: 'inr',
    note: '   ',
  });
  assert.deepEqual(renderedEmptyOpt.missingRequired, []);
  assert.equal(
    renderedEmptyOpt.output,
    `upi://pay?pa=shop@upi&pn=${encodeURIComponent('Иван Иванов')}&cu=INR`
  );
  assert.equal(renderedEmptyOpt.title, 'UPI: Иван Иванов');

  const renderedWithOpt = renderCustomTemplate(upiTemplate, {
    vpa: 'shop@upi',
    name: 'Иван Иванов',
    amount: '250.50',
    currency: 'USD',
    note: 'Заказ #7',
  });
  assert.equal(
    renderedWithOpt.output,
    `upi://pay?pa=shop@upi&pn=${encodeURIComponent('Иван Иванов')}&am=250.50&cu=USD&tn=${encodeURIComponent('Заказ #7')}`
  );
  assert.equal(renderedWithOpt.title, 'UPI: Иван Иванов · 250.50');

  // Validation
  assert.equal(validateCustomTemplate({ name: '   ', pattern: 'hello' }).errorKey, 'nameEmpty');
  assert.equal(validateCustomTemplate({ name: 'Test', pattern: '   ' }).errorKey, 'patternEmpty');
  assert.equal(validateCustomTemplate({ name: 'Test', pattern: 'a'.repeat(2005) }).errorKey, 'patternTooLong');
  assert.equal(validateCustomTemplate({ name: 'Test', pattern: 'OK:{{x}}' }).valid, true);

  // Share QR & JSON round-trip
  const sharePayload = serializeTemplateForShare(upiTemplate);
  assert.ok(sharePayload.startsWith(CUSTOM_TEMPLATE_SHARE_PREFIX));
  assert.equal(isSharedTemplatePayload(sharePayload), true);
  assert.equal(isSharedTemplatePayload('https://example.com'), false);
  assert.equal(canFitTemplateInQr(upiTemplate), true);

  const importedFromQr = parseSharedTemplate(sharePayload);
  assert.ok(importedFromQr);
  assert.notEqual(importedFromQr.id, upiTemplate.id);
  assert.equal(importedFromQr.name, upiTemplate.name);
  assert.equal(importedFromQr.pattern, upiTemplate.pattern);
  assert.equal(importedFromQr.fields.length, upiTemplate.fields.length);

  const jsonPayload = serializeTemplateJson(upiTemplate);
  const importedFromJson = parseSharedTemplate(jsonPayload);
  assert.ok(importedFromJson);
  assert.equal(importedFromJson.defaultFolderId, upiTemplate.defaultFolderId);

  assert.equal(parseSharedTemplate('not-json'), null);
  assert.equal(parseSharedTemplate('{"name":"","pattern":"x"}'), null);

  const duplicated = duplicateCustomTemplate(upiTemplate);
  assert.notEqual(duplicated.id, upiTemplate.id);
  assert.equal(duplicated.name, `${upiTemplate.name} (Copy)`);
  assert.notEqual(duplicated.fields[3].options, upiTemplate.fields[3].options);

  // Storage round-trip
  const mem = new Map<string, string>();
  const mockStorage = {
    getItem: (key: string) => mem.get(key) ?? null,
    setItem: (key: string, value: string) => {
      mem.set(key, value);
    },
    removeItem: (key: string) => {
      mem.delete(key);
    },
  };
  saveCustomTemplates([upiTemplate], mockStorage);
  assert.ok(mem.get(STORAGE_CUSTOM_TEMPLATES_KEY));
  const loaded = loadCustomTemplates(mockStorage);
  assert.equal(loaded.length, 1);
  assert.equal(loaded[0].id, upiTemplate.id);

  // Backup v2 + legacy array compatibility
  const sampleItems: StoredQrItem[] = [
    {
      id: 'item-1',
      title: 'Test QR',
      rawContent: 'Hello',
      folderId: 'docs',
      dataType: 'text',
      createdAt: 1,
      isFavorite: false,
      source: 'generated',
    },
  ];
  const backupStr = serializeBackupPayload(sampleItems, [upiTemplate]);
  const parsedV2 = parseBackupPayload(JSON.parse(backupStr));
  assert.ok(parsedV2);
  assert.equal(parsedV2.items.length, 1);
  assert.equal(parsedV2.customTemplates?.length, 1);

  const parsedLegacy = parseBackupPayload(sampleItems);
  assert.ok(parsedLegacy);
  assert.equal(parsedLegacy.items.length, 1);
  assert.equal(parsedLegacy.customTemplates, undefined);

  assert.equal(parseBackupPayload({ invalid: true }), null);

  // Reorder helper
  const t1 = { ...upiTemplate, id: 'tpl-1', name: 'One' };
  const t2 = { ...upiTemplate, id: 'tpl-2', name: 'Two' };
  const t3 = { ...upiTemplate, id: 'tpl-3', name: 'Three' };
  const reordered = reorderCustomTemplates([t1, t2, t3], 2, 0);
  assert.deepEqual(
    reordered.map((tpl) => tpl.id),
    ['tpl-3', 'tpl-1', 'tpl-2']
  );
  assert.deepEqual(reorderCustomTemplates([t1, t2], 0, 5), [t1, t2]);
  assert.deepEqual(reorderCustomTemplates([t1, t2], 1, 1), [t1, t2]);

  for (const lang of ['ru', 'en', 'fr', 'de', 'es', 'pt', 'it', 'zh', 'ko', 'ja'] as const) {
    assert.ok(TRANSLATIONS[lang].customTemplateAddBtn.trim().length > 0);
    assert.ok(TRANSLATIONS[lang].customTplScanImportBtn.trim().length > 0);
    assert.ok(TRANSLATIONS[lang].customTplManageTitle.trim().length > 0);
    assert.ok(TRANSLATIONS[lang].customTplManageDesc.trim().length > 0);
    assert.ok(TRANSLATIONS[lang].customTplFieldsCount.trim().length > 0);
    assert.ok(TRANSLATIONS[lang].customTplNewBtn.trim().length > 0);
    assert.ok(TRANSLATIONS[lang].customTplFormatSelectLabel.trim().length > 0);
  }
  assert.equal(TRANSLATIONS.ru.customTemplateAddBtn, 'Свой шаблон');
  assert.equal(TRANSLATIONS.ru.customTplNewBtn, 'Новый шаблон');
  assert.equal(TRANSLATIONS.ru.customTplNewTitle, 'Новый шаблон');

  // Custom templates support matrix: QR + 2D bwipp formats only
  assert.equal(supportsCustomTemplates('QR_CODE'), true);
  assert.equal(supportsCustomTemplates('PDF_417'), true);
  assert.equal(supportsCustomTemplates('DATA_MATRIX'), true);
  assert.equal(supportsCustomTemplates('AZTEC'), true);
  assert.equal(supportsCustomTemplates('CODE_128'), false);
  assert.equal(supportsCustomTemplates('CODE_93'), false);
  assert.equal(supportsCustomTemplates('CODE_39'), false);
  assert.equal(supportsCustomTemplates('EAN_13'), false);
  assert.equal(supportsCustomTemplates('ITF'), false);

  // Bracket syntax highlighting tokenizer
  assert.deepEqual(
    tokenizeTemplatePattern('upi://pay?pa={{vpa}}[[&am={{amount}}]]'),
    [
      { type: 'text', value: 'upi://pay?pa=' },
      { type: 'placeholderBracket', value: '{{' },
      { type: 'placeholderName', value: 'vpa' },
      { type: 'placeholderBracket', value: '}}' },
      { type: 'optionalBracket', value: '[[' },
      { type: 'text', value: '&am=' },
      { type: 'placeholderBracket', value: '{{' },
      { type: 'placeholderName', value: 'amount' },
      { type: 'placeholderBracket', value: '}}' },
      { type: 'optionalBracket', value: ']]' },
    ]
  );
  assert.deepEqual(
    tokenizeTemplatePattern('{{open [[bad]] end}}'),
    [
      { type: 'unmatchedBracket', value: '{{' },
      { type: 'text', value: 'open ' },
      { type: 'optionalBracket', value: '[[' },
      { type: 'text', value: 'bad' },
      { type: 'optionalBracket', value: ']]' },
      { type: 'text', value: ' end' },
      { type: 'unmatchedBracket', value: '}}' },
    ]
  );
  assert.deepEqual(
    tokenizeTemplatePattern('[[unclosed {{name}}'),
    [
      { type: 'unmatchedBracket', value: '[[' },
      { type: 'text', value: 'unclosed ' },
      { type: 'placeholderBracket', value: '{{' },
      { type: 'placeholderName', value: 'name' },
      { type: 'placeholderBracket', value: '}}' },
    ]
  );
  assert.deepEqual(tokenizeTemplatePattern(''), []);
});















