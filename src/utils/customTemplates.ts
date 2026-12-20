import type { FolderIconId, Language } from './locales/types';
import type { StoredQrItem } from './qrLogic';
import type { KeyValueStorageLike } from './storage';

export type CustomTemplateFieldType =
  | 'text'
  | 'number'
  | 'url'
  | 'tel'
  | 'email'
  | 'textarea'
  | 'select';

export type CustomTemplateFieldTransform = 'none' | 'trim' | 'upper' | 'lower';

export const CUSTOM_TEMPLATE_FIELD_TYPES: readonly CustomTemplateFieldType[] = [
  'text',
  'number',
  'url',
  'tel',
  'email',
  'textarea',
  'select',
] as const;

export const CUSTOM_TEMPLATE_FIELD_TRANSFORMS: readonly CustomTemplateFieldTransform[] = [
  'none',
  'trim',
  'upper',
  'lower',
] as const;

export interface CustomTemplateFieldConfig {
  key: string;
  label: string;
  type: CustomTemplateFieldType;
  placeholder?: string;
  defaultValue?: string;
  required?: boolean;
  transform?: CustomTemplateFieldTransform;
  urlEncode?: boolean;
  options?: string[];
}

export interface CustomQrTemplate {
  id: string;
  name: string;
  icon: FolderIconId | string;
  pattern: string;
  titlePattern?: string;
  defaultFolderId?: string;
  urlEncodeAll?: boolean;
  fields: CustomTemplateFieldConfig[];
  createdAt: number;
  updatedAt: number;
}

export interface RenderedCustomTemplate {
  output: string;
  title: string;
  missingRequired: string[];
}

export interface CustomTemplateValidationResult {
  valid: boolean;
  errorKey?: 'nameEmpty' | 'patternEmpty' | 'patternTooLong';
}

export const STORAGE_CUSTOM_TEMPLATES_KEY = 'ectode_custom_qr_templates_v1';
export const CUSTOM_TEMPLATE_SHARE_PREFIX = 'ECTODE-TPL:1:';
export const CUSTOM_TEMPLATE_MAX_PATTERN_LENGTH = 2000;
export const CUSTOM_TEMPLATE_QR_MAX_BYTES = 2200;

const PLACEHOLDER_REGEX = /\{\{([^{}]+?)\}\}/g;
const OPTIONAL_BLOCK_REGEX = /\[\[([\s\S]*?)\]\]/g;

const VALID_FIELD_TYPES = new Set<string>(CUSTOM_TEMPLATE_FIELD_TYPES);
const VALID_TRANSFORMS = new Set<string>(CUSTOM_TEMPLATE_FIELD_TRANSFORMS);

export function normalizePlaceholderKey(raw: string): string {
  return raw.trim();
}

/**
 * Extracts unique placeholder keys from a pattern string in order of first appearance.
 */
export function extractTemplatePlaceholders(pattern: string): string[] {
  if (!pattern) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  const regex = new RegExp(PLACEHOLDER_REGEX.source, 'g');
  let match: RegExpExecArray | null;
  while ((match = regex.exec(pattern)) !== null) {
    const key = normalizePlaceholderKey(match[1]);
    if (key && !seen.has(key)) {
      seen.add(key);
      result.push(key);
    }
  }
  return result;
}

export type TemplatePatternTokenType =
  | 'text'
  | 'placeholderBracket'
  | 'placeholderName'
  | 'optionalBracket'
  | 'unmatchedBracket';

export interface TemplatePatternToken {
  type: TemplatePatternTokenType;
  value: string;
}

/**
 * Tokenizes a custom template pattern string into syntax-highlightable chunks:
 * - `{{key}}` -> placeholderBracket + placeholderName + placeholderBracket
 * - `[[...]]` -> optionalBracket + recursively tokenized body + optionalBracket
 * - unmatched `{{`, `}}`, `[[`, `]]` -> unmatchedBracket
 */
export function tokenizeTemplatePattern(input: string): TemplatePatternToken[] {
  if (!input) return [];
  const tokens: TemplatePatternToken[] = [];

  const pushToken = (type: TemplatePatternTokenType, value: string) => {
    if (!value) return;
    const prev = tokens[tokens.length - 1];
    if (prev && prev.type === 'text' && type === 'text') {
      prev.value += value;
    } else {
      tokens.push({ type, value });
    }
  };

  const scan = (str: string) => {
    let i = 0;
    while (i < str.length) {
      if (str.startsWith('[[', i)) {
        // Find matching closing ]] allowing nested [[ ]] and skipping {{ }}
        let depth = 1;
        let j = i + 2;
        while (j < str.length && depth > 0) {
          if (str.startsWith('[[', j)) {
            depth += 1;
            j += 2;
          } else if (str.startsWith(']]', j)) {
            depth -= 1;
            if (depth === 0) break;
            j += 2;
          } else {
            j += 1;
          }
        }
        if (depth === 0) {
          pushToken('optionalBracket', '[[');
          scan(str.slice(i + 2, j));
          pushToken('optionalBracket', ']]');
          i = j + 2;
          continue;
        }
        pushToken('unmatchedBracket', '[[');
        i += 2;
        continue;
      }

      if (str.startsWith('{{', i)) {
        const closeIdx = str.indexOf('}}', i + 2);
        const nextOpenIdx = str.indexOf('{{', i + 2);
        if (closeIdx !== -1 && (nextOpenIdx === -1 || closeIdx < nextOpenIdx)) {
          const inner = str.slice(i + 2, closeIdx);
          const hasInvalidInner =
            inner.includes('{') ||
            inner.includes('}') ||
            inner.includes('[[') ||
            inner.includes(']]');
          if (!hasInvalidInner) {
            pushToken('placeholderBracket', '{{');
            if (inner) {
              pushToken(inner.trim().length > 0 ? 'placeholderName' : 'text', inner);
            }
            pushToken('placeholderBracket', '}}');
            i = closeIdx + 2;
            continue;
          }
        }
        pushToken('unmatchedBracket', '{{');
        i += 2;
        continue;
      }

      if (str.startsWith(']]', i) || str.startsWith('}}', i)) {
        pushToken('unmatchedBracket', str.slice(i, i + 2));
        i += 2;
        continue;
      }

      pushToken('text', str[i]);
      i += 1;
    }
  };

  scan(input);
  return tokens;
}

export function createDefaultFieldConfig(key: string): CustomTemplateFieldConfig {
  return {
    key,
    label: key,
    type: 'text',
    placeholder: '',
    defaultValue: '',
    required: false,
    transform: 'none',
    urlEncode: false,
    options: [],
  };
}

function sanitizeFieldConfig(raw: unknown, fallbackKey?: string): CustomTemplateFieldConfig | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const key = normalizePlaceholderKey(typeof obj.key === 'string' ? obj.key : fallbackKey || '');
  if (!key) return null;

  const rawType = typeof obj.type === 'string' ? obj.type : 'text';
  const type: CustomTemplateFieldType = VALID_FIELD_TYPES.has(rawType)
    ? (rawType as CustomTemplateFieldType)
    : 'text';

  const rawTransform = typeof obj.transform === 'string' ? obj.transform : 'none';
  const transform: CustomTemplateFieldTransform = VALID_TRANSFORMS.has(rawTransform)
    ? (rawTransform as CustomTemplateFieldTransform)
    : 'none';

  const options = Array.isArray(obj.options)
    ? obj.options
        .filter((item): item is string => typeof item === 'string')
        .map((item) => item.trim())
        .filter(Boolean)
    : [];

  return {
    key,
    label: typeof obj.label === 'string' && obj.label.trim() ? obj.label.trim() : key,
    type,
    placeholder: typeof obj.placeholder === 'string' ? obj.placeholder : '',
    defaultValue: typeof obj.defaultValue === 'string' ? obj.defaultValue : '',
    required: Boolean(obj.required),
    transform,
    urlEncode: Boolean(obj.urlEncode),
    options,
  };
}

/**
 * Synchronizes field config entries with the placeholders found in `pattern`,
 * preserving user customizations for keys that still exist.
 */
export function syncTemplateFields(
  pattern: string,
  existingFields: CustomTemplateFieldConfig[]
): CustomTemplateFieldConfig[] {
  const keys = extractTemplatePlaceholders(pattern);
  const existingMap = new Map<string, CustomTemplateFieldConfig>();
  for (const field of existingFields) {
    const normalized = normalizePlaceholderKey(field.key);
    if (normalized) {
      existingMap.set(normalized, { ...field, key: normalized });
    }
  }

  return keys.map((key) => existingMap.get(key) ?? createDefaultFieldConfig(key));
}

export function buildInitialFieldValues(template: CustomQrTemplate): Record<string, string> {
  const values: Record<string, string> = {};
  for (const field of template.fields) {
    values[field.key] = field.defaultValue ?? '';
  }
  return values;
}

export function applyFieldTransform(
  rawValue: string,
  field: CustomTemplateFieldConfig | undefined,
  urlEncodeAll: boolean = false,
  skipUrlEncode: boolean = false
): string {
  let result = rawValue ?? '';
  const transform = field?.transform ?? 'none';

  if (transform === 'trim') {
    result = result.trim();
  } else if (transform === 'upper') {
    result = result.toUpperCase();
  } else if (transform === 'lower') {
    result = result.toLowerCase();
  }

  if (!skipUrlEncode && (urlEncodeAll || field?.urlEncode)) {
    result = encodeURIComponent(result);
  }

  return result;
}

function interpolateTemplateString(
  pattern: string,
  fieldMap: Map<string, CustomTemplateFieldConfig>,
  values: Record<string, string>,
  urlEncodeAll: boolean,
  skipUrlEncode: boolean
): string {
  const getRawEffective = (key: string): string => {
    const val = Object.prototype.hasOwnProperty.call(values, key)
      ? values[key]
      : (fieldMap.get(key)?.defaultValue ?? '');
    return val ?? '';
  };

  // First process optional blocks [[ ... ]] — drop block if every placeholder inside is empty
  const withOptionals = pattern.replace(OPTIONAL_BLOCK_REGEX, (_full, inner: string) => {
    const keys = extractTemplatePlaceholders(inner);
    if (keys.length === 0) {
      return inner;
    }
    const hasAnyValue = keys.some((key) => getRawEffective(key).trim().length > 0);
    if (!hasAnyValue) {
      return '';
    }
    return inner.replace(PLACEHOLDER_REGEX, (_m, rawKey: string) => {
      const key = normalizePlaceholderKey(rawKey);
      return applyFieldTransform(getRawEffective(key), fieldMap.get(key), urlEncodeAll, skipUrlEncode);
    });
  });

  // Then replace any remaining top-level placeholders
  return withOptionals.replace(PLACEHOLDER_REGEX, (_m, rawKey: string) => {
    const key = normalizePlaceholderKey(rawKey);
    return applyFieldTransform(getRawEffective(key), fieldMap.get(key), urlEncodeAll, skipUrlEncode);
  });
}

export function renderCustomTemplate(
  template: CustomQrTemplate,
  values: Record<string, string>
): RenderedCustomTemplate {
  const fieldMap = new Map<string, CustomTemplateFieldConfig>();
  for (const field of template.fields) {
    fieldMap.set(normalizePlaceholderKey(field.key), field);
  }

  const missingRequired: string[] = [];
  for (const field of template.fields) {
    if (!field.required) continue;
    const rawVal = Object.prototype.hasOwnProperty.call(values, field.key)
      ? values[field.key]
      : (field.defaultValue ?? '');
    if (!rawVal || rawVal.trim().length === 0) {
      missingRequired.push(field.key);
    }
  }

  const output = interpolateTemplateString(
    template.pattern,
    fieldMap,
    values,
    Boolean(template.urlEncodeAll),
    false
  );

  let title = template.name.trim() || 'Custom QR';
  if (template.titlePattern && template.titlePattern.trim()) {
    const renderedTitle = interpolateTemplateString(
      template.titlePattern,
      fieldMap,
      values,
      false,
      true
    )
      .replace(/\s+/g, ' ')
      .trim();
    if (renderedTitle) {
      title = renderedTitle;
    }
  } else {
    const firstNonEmpty = template.fields
      .map((field) => {
        const rawVal = Object.prototype.hasOwnProperty.call(values, field.key)
          ? values[field.key]
          : (field.defaultValue ?? '');
        return rawVal.trim();
      })
      .find(Boolean);
    if (firstNonEmpty) {
      title = `${template.name}: ${firstNonEmpty.slice(0, 32)}`;
    }
  }

  return { output, title, missingRequired };
}

export function validateCustomTemplate(
  template: Pick<CustomQrTemplate, 'name' | 'pattern'>
): CustomTemplateValidationResult {
  if (!template.name || !template.name.trim()) {
    return { valid: false, errorKey: 'nameEmpty' };
  }
  if (!template.pattern || !template.pattern.trim()) {
    return { valid: false, errorKey: 'patternEmpty' };
  }
  if (new TextEncoder().encode(template.pattern).length > CUSTOM_TEMPLATE_MAX_PATTERN_LENGTH) {
    return { valid: false, errorKey: 'patternTooLong' };
  }
  return { valid: true };
}

export function createCustomTemplateId(prefix: string = 'tpl'): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

interface CompactSharePayload {
  v: 1;
  name: string;
  icon: string;
  pattern: string;
  titlePattern?: string;
  defaultFolderId?: string;
  urlEncodeAll?: boolean;
  fields: Array<Record<string, unknown>>;
}

function buildShareObject(template: CustomQrTemplate): CompactSharePayload {
  const payload: CompactSharePayload = {
    v: 1,
    name: template.name.trim(),
    icon: template.icon || 'Bookmark',
    pattern: template.pattern,
    fields: template.fields.map((field) => {
      const compact: Record<string, unknown> = { key: field.key };
      if (field.label && field.label !== field.key) compact.label = field.label;
      if (field.type && field.type !== 'text') compact.type = field.type;
      if (field.placeholder) compact.placeholder = field.placeholder;
      if (field.defaultValue) compact.defaultValue = field.defaultValue;
      if (field.required) compact.required = true;
      if (field.transform && field.transform !== 'none') compact.transform = field.transform;
      if (field.urlEncode) compact.urlEncode = true;
      if (field.type === 'select' && field.options && field.options.length > 0) {
        compact.options = field.options;
      }
      return compact;
    }),
  };

  if (template.titlePattern?.trim()) payload.titlePattern = template.titlePattern.trim();
  if (template.defaultFolderId?.trim()) payload.defaultFolderId = template.defaultFolderId.trim();
  if (template.urlEncodeAll) payload.urlEncodeAll = true;

  return payload;
}

export function serializeTemplateForShare(template: CustomQrTemplate): string {
  return `${CUSTOM_TEMPLATE_SHARE_PREFIX}${JSON.stringify(buildShareObject(template))}`;
}

export function serializeTemplateJson(template: CustomQrTemplate): string {
  return JSON.stringify(buildShareObject(template), null, 2);
}

export function canFitTemplateInQr(template: CustomQrTemplate): boolean {
  const serialized = serializeTemplateForShare(template);
  return new TextEncoder().encode(serialized).length <= CUSTOM_TEMPLATE_QR_MAX_BYTES;
}

export function isSharedTemplatePayload(raw?: string | null): boolean {
  return Boolean(raw && raw.trim().startsWith(CUSTOM_TEMPLATE_SHARE_PREFIX));
}

export function normalizeStoredTemplate(raw: unknown): CustomQrTemplate | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const name = typeof obj.name === 'string' ? obj.name.trim() : '';
  const pattern = typeof obj.pattern === 'string' ? obj.pattern : '';
  if (!name || !pattern.trim()) return null;

  const rawFields = Array.isArray(obj.fields) ? obj.fields : [];
  const parsedFields = rawFields
    .map((item) => sanitizeFieldConfig(item))
    .filter((f): f is CustomTemplateFieldConfig => f !== null);

  const syncedFields = syncTemplateFields(pattern, parsedFields);
  const now = Date.now();

  return {
    id: typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : createCustomTemplateId(),
    name,
    icon: typeof obj.icon === 'string' && obj.icon.trim() ? obj.icon.trim() : 'Bookmark',
    pattern,
    titlePattern: typeof obj.titlePattern === 'string' ? obj.titlePattern : '',
    defaultFolderId:
      typeof obj.defaultFolderId === 'string' && obj.defaultFolderId.trim()
        ? obj.defaultFolderId.trim()
        : undefined,
    urlEncodeAll: Boolean(obj.urlEncodeAll),
    fields: syncedFields,
    createdAt: typeof obj.createdAt === 'number' && Number.isFinite(obj.createdAt) ? obj.createdAt : now,
    updatedAt: typeof obj.updatedAt === 'number' && Number.isFinite(obj.updatedAt) ? obj.updatedAt : now,
  };
}

export function parseSharedTemplate(input: string): CustomQrTemplate | null {
  const trimmed = (input || '').trim();
  if (!trimmed) return null;

  const jsonPart = trimmed.startsWith(CUSTOM_TEMPLATE_SHARE_PREFIX)
    ? trimmed.slice(CUSTOM_TEMPLATE_SHARE_PREFIX.length)
    : trimmed;

  try {
    const parsed = JSON.parse(jsonPart);
    const normalized = normalizeStoredTemplate(parsed);
    if (!normalized) return null;
    const now = Date.now();
    return {
      ...normalized,
      id: createCustomTemplateId(),
      createdAt: now,
      updatedAt: now,
    };
  } catch {
    return null;
  }
}

export function duplicateCustomTemplate(template: CustomQrTemplate): CustomQrTemplate {
  const now = Date.now();
  return {
    ...template,
    id: createCustomTemplateId(),
    name: `${template.name} (Copy)`,
    fields: template.fields.map((field) => ({
      ...field,
      options: field.options ? [...field.options] : [],
    })),
    createdAt: now,
    updatedAt: now,
  };
}

export function reorderCustomTemplates(
  templates: CustomQrTemplate[],
  fromIndex: number,
  toIndex: number
): CustomQrTemplate[] {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= templates.length ||
    toIndex >= templates.length ||
    fromIndex === toIndex
  ) {
    return templates;
  }
  const next = [...templates];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

function resolveDefaultStorage(storage?: KeyValueStorageLike): KeyValueStorageLike | null {
  if (storage) return storage;
  if (typeof localStorage !== 'undefined') return localStorage;
  return null;
}

export function loadCustomTemplates(storage?: KeyValueStorageLike): CustomQrTemplate[] {
  try {
    const store = resolveDefaultStorage(storage);
    if (!store) return [];
    const raw = store.getItem(STORAGE_CUSTOM_TEMPLATES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => normalizeStoredTemplate(item))
      .filter((item): item is CustomQrTemplate => item !== null);
  } catch {
    return [];
  }
}

export function saveCustomTemplates(
  templates: CustomQrTemplate[],
  storage?: KeyValueStorageLike
): void {
  try {
    const store = resolveDefaultStorage(storage);
    if (!store) return;
    store.setItem(STORAGE_CUSTOM_TEMPLATES_KEY, JSON.stringify(templates));
  } catch (e) {
    console.error('Failed to save custom templates to localStorage:', e);
  }
}

export interface BackupPayload {
  version: 2;
  exportedAt: string;
  items: StoredQrItem[];
  customTemplates: CustomQrTemplate[];
}

export function serializeBackupPayload(
  items: StoredQrItem[],
  customTemplates: CustomQrTemplate[]
): string {
  const payload: BackupPayload = {
    version: 2,
    exportedAt: new Date().toISOString(),
    items,
    customTemplates,
  };
  return JSON.stringify(payload, null, 2);
}

export function parseBackupPayload(raw: unknown): {
  items: StoredQrItem[];
  customTemplates?: CustomQrTemplate[];
} | null {
  if (Array.isArray(raw)) {
    return { items: raw as StoredQrItem[] };
  }
  if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    if (Array.isArray(obj.items)) {
      const customTemplates = Array.isArray(obj.customTemplates)
        ? obj.customTemplates
            .map((tpl) => normalizeStoredTemplate(tpl))
            .filter((tpl): tpl is CustomQrTemplate => tpl !== null)
        : undefined;
      return {
        items: obj.items as StoredQrItem[],
        customTemplates,
      };
    }
  }
  return null;
}

export function getStarterTemplatePresets(lang: Language): Array<Omit<CustomQrTemplate, 'id' | 'createdAt' | 'updatedAt'>> {
  const isRu = lang === 'ru';
  return [
    {
      name: isRu ? 'UPI-платёж' : 'UPI Payment',
      icon: 'CreditCard',
      pattern: 'upi://pay?pa={{vpa}}&pn={{name}}[[&am={{amount}}]]&cu={{currency}}[[&tn={{note}}]]',
      titlePattern: 'UPI: {{name}}[[ · {{amount}}]]',
      defaultFolderId: 'loyalty',
      urlEncodeAll: false,
      fields: [
        {
          key: 'vpa',
          label: isRu ? 'ID получателя (VPA)' : 'Payee VPA',
          type: 'text',
          placeholder: 'merchant@upi',
          defaultValue: '',
          required: true,
          transform: 'trim',
          urlEncode: false,
          options: [],
        },
        {
          key: 'name',
          label: isRu ? 'Имя получателя' : 'Payee Name',
          type: 'text',
          placeholder: isRu ? 'Кафе Эктод' : 'Ectode Cafe',
          defaultValue: '',
          required: true,
          transform: 'trim',
          urlEncode: true,
          options: [],
        },
        {
          key: 'amount',
          label: isRu ? 'Сумма' : 'Amount',
          type: 'number',
          placeholder: '250.00',
          defaultValue: '',
          required: false,
          transform: 'trim',
          urlEncode: false,
          options: [],
        },
        {
          key: 'currency',
          label: isRu ? 'Валюта' : 'Currency',
          type: 'select',
          placeholder: '',
          defaultValue: 'INR',
          required: true,
          transform: 'upper',
          urlEncode: false,
          options: ['INR', 'USD', 'EUR'],
        },
        {
          key: 'note',
          label: isRu ? 'Комментарий' : 'Note',
          type: 'text',
          placeholder: isRu ? 'Оплата заказа #42' : 'Order #42',
          defaultValue: '',
          required: false,
          transform: 'trim',
          urlEncode: true,
          options: [],
        },
      ],
    },
    {
      name: isRu ? 'UTM-ссылка' : 'UTM Link',
      icon: 'Globe',
      pattern: '{{url}}?utm_source={{source}}[[&utm_medium={{medium}}]][[&utm_campaign={{campaign}}]]',
      titlePattern: 'UTM: {{source}}[[ / {{campaign}}]]',
      defaultFolderId: 'links',
      urlEncodeAll: false,
      fields: [
        {
          key: 'url',
          label: 'URL',
          type: 'url',
          placeholder: 'https://example.com',
          defaultValue: 'https://example.com',
          required: true,
          transform: 'trim',
          urlEncode: false,
          options: [],
        },
        {
          key: 'source',
          label: isRu ? 'Источник (source)' : 'Source',
          type: 'text',
          placeholder: 'telegram',
          defaultValue: 'qr',
          required: true,
          transform: 'lower',
          urlEncode: true,
          options: [],
        },
        {
          key: 'medium',
          label: isRu ? 'Канал (medium)' : 'Medium',
          type: 'select',
          placeholder: '',
          defaultValue: 'print',
          required: false,
          transform: 'lower',
          urlEncode: true,
          options: ['print', 'flyer', 'badge', 'poster'],
        },
        {
          key: 'campaign',
          label: isRu ? 'Кампания' : 'Campaign',
          type: 'text',
          placeholder: 'spring-2026',
          defaultValue: '',
          required: false,
          transform: 'trim',
          urlEncode: true,
          options: [],
        },
      ],
    },
    {
      name: isRu ? 'Инвентарный тег' : 'Asset Tag',
      icon: 'Tag',
      pattern: 'ASSET:{{code}}[[|DEPT:{{dept}}]][[|OWNER:{{owner}}]]',
      titlePattern: '{{code}}[[ · {{owner}}]]',
      defaultFolderId: 'docs',
      urlEncodeAll: false,
      fields: [
        {
          key: 'code',
          label: isRu ? 'Инвентарный номер' : 'Asset ID',
          type: 'text',
          placeholder: 'EQ-2026-0042',
          defaultValue: '',
          required: true,
          transform: 'upper',
          urlEncode: false,
          options: [],
        },
        {
          key: 'dept',
          label: isRu ? 'Отдел' : 'Department',
          type: 'text',
          placeholder: isRu ? 'Склад А' : 'Warehouse A',
          defaultValue: '',
          required: false,
          transform: 'trim',
          urlEncode: false,
          options: [],
        },
        {
          key: 'owner',
          label: isRu ? 'Ответственный' : 'Owner',
          type: 'text',
          placeholder: isRu ? 'Алексей' : 'Alex',
          defaultValue: '',
          required: false,
          transform: 'trim',
          urlEncode: false,
          options: [],
        },
      ],
    },
  ];
}
