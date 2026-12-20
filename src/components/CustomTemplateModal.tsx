import { useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  Plus,
  Upload,
  Sparkles,
  AlertCircle,
  Check,
  Braces,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { Folder } from '../utils/qrLogic';
import {
  CUSTOM_TEMPLATE_FIELD_TRANSFORMS,
  CUSTOM_TEMPLATE_FIELD_TYPES,
  CustomQrTemplate,
  CustomTemplateFieldConfig,
  CustomTemplateFieldTransform,
  CustomTemplateFieldType,
  buildInitialFieldValues,
  createCustomTemplateId,
  getStarterTemplatePresets,
  parseSharedTemplate,
  renderCustomTemplate,
  syncTemplateFields,
  validateCustomTemplate,
} from '../utils/customTemplates';
import { Language, TRANSLATIONS, getLocalizedFolderIconLabel } from '../utils/i18n';
import { ThemeMode } from '../utils/theme';
import { playTapSound, triggerHaptic } from '../utils/audio';
import { FOLDER_ICON_OPTIONS, FolderSelect, getFolderIconByName } from './FolderSelect';
import { CustomSelect } from './CustomSelect';
import { TemplatePatternInput } from './TemplatePatternInput';

interface CustomTemplateModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (template: CustomQrTemplate) => void;
  existingTemplate?: CustomQrTemplate | null;
  folders: Folder[];
  lang?: Language;
  theme?: ThemeMode;
}

export function CustomTemplateModal({
  isOpen,
  onClose,
  onSave,
  existingTemplate = null,
  folders,
  lang = 'ru',
  theme = 'dark',
}: CustomTemplateModalProps) {
  const isDark = theme === 'dark';
  const t = TRANSLATIONS[lang];

  const [mode, setMode] = useState<'editor' | 'import'>('editor');
  const [name, setName] = useState('');
  const [icon, setIcon] = useState('Bookmark');
  const [defaultFolderId, setDefaultFolderId] = useState<string>('');
  const [titlePattern, setTitlePattern] = useState('');
  const [pattern, setPattern] = useState('');
  const [urlEncodeAll, setUrlEncodeAll] = useState(false);
  const [fields, setFields] = useState<CustomTemplateFieldConfig[]>([]);
  const [expandedFieldKey, setExpandedFieldKey] = useState<string | null>(null);
  const [optionsDrafts, setOptionsDrafts] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  const [importText, setImportText] = useState('');
  const [importError, setImportError] = useState<string | null>(null);

  const patternRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);

  const starterPresets = useMemo(() => getStarterTemplatePresets(lang), [lang]);

  useEffect(() => {
    if (!isOpen) return;
    setMode('editor');
    setError(null);
    setImportText('');
    setImportError(null);

    if (existingTemplate) {
      setName(existingTemplate.name);
      setIcon(existingTemplate.icon || 'Bookmark');
      setDefaultFolderId(existingTemplate.defaultFolderId || '');
      setTitlePattern(existingTemplate.titlePattern || '');
      setPattern(existingTemplate.pattern);
      setUrlEncodeAll(Boolean(existingTemplate.urlEncodeAll));
      const synced = syncTemplateFields(existingTemplate.pattern, existingTemplate.fields);
      setFields(synced);
      const drafts: Record<string, string> = {};
      for (const f of synced) {
        drafts[f.key] = (f.options || []).join(', ');
      }
      setOptionsDrafts(drafts);
      setExpandedFieldKey(synced[0]?.key ?? null);
    } else {
      setName('');
      setIcon('Bookmark');
      setDefaultFolderId('');
      setTitlePattern('');
      setPattern('');
      setUrlEncodeAll(false);
      setFields([]);
      setOptionsDrafts({});
      setExpandedFieldKey(null);
    }
  }, [isOpen, existingTemplate]);

  useEffect(() => {
    if (!isOpen || mode !== 'editor') return;
    const timer = setTimeout(() => {
      nameInputRef.current?.focus();
    }, 60);
    return () => clearTimeout(timer);
  }, [isOpen, mode]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const draftTemplate = useMemo<CustomQrTemplate>(() => {
    const now = Date.now();
    return {
      id: existingTemplate?.id || 'preview',
      name: name.trim() || t.customTemplateAddBtn,
      icon,
      pattern,
      titlePattern,
      defaultFolderId: defaultFolderId || undefined,
      urlEncodeAll,
      fields,
      createdAt: existingTemplate?.createdAt ?? now,
      updatedAt: now,
    };
  }, [existingTemplate, name, icon, pattern, titlePattern, defaultFolderId, urlEncodeAll, fields, t.customTemplateAddBtn]);

  const previewRender = useMemo(() => {
    if (!pattern.trim()) return null;
    return renderCustomTemplate(draftTemplate, buildInitialFieldValues(draftTemplate));
  }, [draftTemplate, pattern]);

  if (!isOpen) return null;

  const handlePatternChange = (nextPattern: string) => {
    setPattern(nextPattern);
    if (error) setError(null);
    setFields((prev) => {
      const next = syncTemplateFields(nextPattern, prev);
      setOptionsDrafts((prevDrafts) => {
        const updated = { ...prevDrafts };
        for (const f of next) {
          if (!(f.key in updated)) {
            updated[f.key] = (f.options || []).join(', ');
          }
        }
        return updated;
      });
      if (next.length > 0 && (!expandedFieldKey || !next.some((f) => f.key === expandedFieldKey))) {
        setExpandedFieldKey(next[0].key);
      }
      return next;
    });
  };

  const insertSnippet = (snippet: string, selectFrom?: number, selectTo?: number) => {
    playTapSound();
    const el = patternRef.current;
    if (!el) {
      handlePatternChange(`${pattern}${snippet}`);
      return;
    }
    const start = el.selectionStart ?? pattern.length;
    const end = el.selectionEnd ?? pattern.length;
    const nextValue = `${pattern.slice(0, start)}${snippet}${pattern.slice(end)}`;
    handlePatternChange(nextValue);
    requestAnimationFrame(() => {
      el.focus();
      const s = selectFrom !== undefined ? start + selectFrom : start + snippet.length;
      const e = selectTo !== undefined ? start + selectTo : s;
      el.setSelectionRange(s, e);
    });
  };

  const updateField = (key: string, patch: Partial<CustomTemplateFieldConfig>) => {
    setFields((prev) =>
      prev.map((field) => (field.key === key ? { ...field, ...patch } : field))
    );
  };

  const applyStarterPreset = (preset: Omit<CustomQrTemplate, 'id' | 'createdAt' | 'updatedAt'>) => {
    playTapSound();
    triggerHaptic(15);
    setName(preset.name);
    setIcon(preset.icon);
    setDefaultFolderId(preset.defaultFolderId || '');
    setTitlePattern(preset.titlePattern || '');
    setPattern(preset.pattern);
    setUrlEncodeAll(Boolean(preset.urlEncodeAll));
    const clonedFields = preset.fields.map((f) => ({
      ...f,
      options: f.options ? [...f.options] : [],
    }));
    setFields(clonedFields);
    const drafts: Record<string, string> = {};
    for (const f of clonedFields) {
      drafts[f.key] = (f.options || []).join(', ');
    }
    setOptionsDrafts(drafts);
    setExpandedFieldKey(clonedFields[0]?.key ?? null);
    setError(null);
  };

  const getFieldTypeLabel = (type: CustomTemplateFieldType): string => {
    switch (type) {
      case 'number': return t.tplTypeNumber;
      case 'url': return t.tplTypeUrl;
      case 'tel': return t.tplTypeTel;
      case 'email': return t.tplTypeEmail;
      case 'textarea': return t.tplTypeTextarea;
      case 'select': return t.tplTypeSelect;
      case 'text':
      default:
        return t.tplTypeText;
    }
  };

  const getTransformLabel = (transform: CustomTemplateFieldTransform): string => {
    switch (transform) {
      case 'trim': return t.tplTransformTrim;
      case 'upper': return t.tplTransformUpper;
      case 'lower': return t.tplTransformLower;
      case 'none':
      default:
        return t.tplTransformNone;
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    playTapSound();
    const validation = validateCustomTemplate({ name, pattern });
    if (!validation.valid) {
      if (validation.errorKey === 'nameEmpty') setError(t.customTplErrName);
      else if (validation.errorKey === 'patternEmpty') setError(t.customTplErrPattern);
      else setError(t.customTplErrPatternTooLong);
      return;
    }

    const now = Date.now();
    const saved: CustomQrTemplate = {
      id: existingTemplate?.id || createCustomTemplateId(),
      name: name.trim(),
      icon: icon || 'Bookmark',
      pattern,
      titlePattern: titlePattern.trim() || undefined,
      defaultFolderId: defaultFolderId || undefined,
      urlEncodeAll,
      fields: syncTemplateFields(pattern, fields).map((f) => ({
        ...f,
        label: f.label.trim() || f.key,
        options:
          f.type === 'select'
            ? (optionsDrafts[f.key] ?? (f.options || []).join(', '))
                .split(',')
                .map((opt) => opt.trim())
                .filter(Boolean)
            : [],
      })),
      createdAt: existingTemplate?.createdAt ?? now,
      updatedAt: now,
    };

    triggerHaptic(20);
    onSave(saved);
    onClose();
  };

  const handleImportSubmit = () => {
    playTapSound();
    const parsed = parseSharedTemplate(importText);
    if (!parsed) {
      setImportError(t.customTplImportError);
      return;
    }
    triggerHaptic(20);
    onSave(parsed);
    onClose();
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (evt) => {
      const content = String(evt.target?.result || '');
      setImportText(content);
      setImportError(null);
      const parsed = parseSharedTemplate(content);
      if (parsed) {
        triggerHaptic(20);
        onSave(parsed);
        onClose();
      } else {
        setImportError(t.customTplImportError);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const inputClass = `w-full px-3.5 py-2.5 rounded-2xl text-xs focus:outline-none focus:ring-2 border transition-colors ${
    isDark
      ? 'bg-[#282a2f] text-[#e3e2e6] placeholder:text-[#8e918f] border-white/[0.04] focus:ring-[#a8f09b]'
      : 'bg-[#f4f6f2] text-[#191c19] placeholder:text-[#6f746d] border-black/[0.06] focus:ring-[#2e6c31]'
  }`;

  const labelClass = `text-xs font-semibold block mb-1.5 ${
    isDark ? 'text-[#c4c7c5]' : 'text-[#404943]'
  }`;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      aria-label={existingTemplate ? t.customTplEditTitle : t.customTplNewTitle}
      onClick={onClose}
    >
      <div
        className={`w-full max-w-2xl rounded-[28px] shadow-2xl border flex flex-col max-h-[92vh] overflow-hidden ${
          isDark
            ? 'bg-[#1e1f23] text-[#e3e2e6] border-white/[0.06]'
            : 'bg-white text-[#191c19] border-black/[0.08]'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className={`flex items-center justify-between px-5 sm:px-6 pt-5 pb-3.5 border-b shrink-0 ${
            isDark ? 'border-white/[0.06]' : 'border-black/[0.06]'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-9 h-9 rounded-2xl flex items-center justify-center shrink-0 ${
                isDark ? 'bg-[#244927] text-[#a8f09b]' : 'bg-[#e8f5e9] text-[#2e6c31]'
              }`}
            >
              {getFolderIconByName(icon, 'w-4 h-4')}
            </div>
            <h3 className="font-bold text-base sm:text-lg truncate">
              {existingTemplate ? t.customTplEditTitle : t.customTplNewTitle}
            </h3>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-colors ${
              isDark
                ? 'bg-white/[0.05] hover:bg-white/[0.12] text-[#c4c7c5] hover:text-white'
                : 'bg-black/[0.04] hover:bg-black/[0.09] text-[#575a56] hover:text-[#191c19]'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Switcher (Editor / Import JSON) when creating */}
        {!existingTemplate && (
          <div
            className={`px-5 sm:px-6 pt-3 pb-2 shrink-0 border-b ${
              isDark ? 'border-white/[0.04]' : 'border-black/[0.04]'
            }`}
          >
            <div
              className={`inline-flex p-1 rounded-full border ${
                isDark ? 'bg-[#121316] border-white/[0.06]' : 'bg-[#eef1ec] border-black/[0.06]'
              }`}
            >
              <button
                type="button"
                data-testid="custom-tpl-tab-editor"
                onClick={() => {
                  playTapSound();
                  setMode('editor');
                }}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors flex items-center gap-1.5 ${
                  mode === 'editor'
                    ? isDark
                      ? 'bg-[#a8f09b] text-[#0b3810]'
                      : 'bg-[#2e6c31] text-white'
                    : isDark
                      ? 'text-[#c4c7c5] hover:text-white'
                      : 'text-[#404943] hover:text-[#191c19]'
                }`}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t.customTplTabEditor}</span>
              </button>
              <button
                type="button"
                data-testid="custom-tpl-tab-import"
                onClick={() => {
                  playTapSound();
                  setMode('import');
                }}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors flex items-center gap-1.5 ${
                  mode === 'import'
                    ? isDark
                      ? 'bg-[#a8f09b] text-[#0b3810]'
                      : 'bg-[#2e6c31] text-white'
                    : isDark
                      ? 'text-[#c4c7c5] hover:text-white'
                      : 'text-[#404943] hover:text-[#191c19]'
                }`}
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{t.customTplTabImport}</span>
              </button>
            </div>
          </div>
        )}

        {/* Body */}
        {mode === 'import' ? (
          <div className="p-5 sm:p-6 overflow-y-auto space-y-4 flex-1">
            <div>
              <div className="text-sm font-bold mb-1">{t.customTplImportTitle}</div>
              <p className={`text-xs ${isDark ? 'text-[#9aa0a6]' : 'text-[#575a56]'}`}>
                {t.customTplImportDesc}
              </p>
            </div>

            <textarea
              rows={7}
              data-testid="custom-tpl-import-textarea"
              value={importText}
              onChange={(e) => {
                setImportText(e.target.value);
                if (importError) setImportError(null);
              }}
              placeholder={t.customTplImportPlaceholder}
              className={`${inputClass} font-mono resize-y`}
            />

            {importError && (
              <div
                className={`p-3 rounded-2xl text-xs flex items-center gap-2 border ${
                  isDark
                    ? 'bg-[#371e1d] text-[#ffdad6] border-[#ffb4ab]/20'
                    : 'bg-[#fde8e8] text-[#690005] border-[#b3261e]/20'
                }`}
              >
                <AlertCircle className={`w-4 h-4 shrink-0 ${isDark ? 'text-[#ffb4ab]' : 'text-[#b3261e]'}`} />
                <span>{importError}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json,text/plain"
                className="hidden"
                onChange={handleImportFile}
              />
              <button
                type="button"
                onClick={() => {
                  playTapSound();
                  fileInputRef.current?.click();
                }}
                className={`px-4 py-2.5 rounded-full text-xs font-semibold flex items-center gap-2 border transition-colors ${
                  isDark
                    ? 'bg-[#282a2f] hover:bg-[#33353a] text-[#e3e2e6] border-white/[0.06]'
                    : 'bg-[#eef1ec] hover:bg-[#e2e6df] text-[#191c19] border-black/[0.08]'
                }`}
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{t.customTplImportFileBtn}</span>
              </button>

              <button
                type="button"
                data-testid="custom-tpl-import-apply-btn"
                onClick={handleImportSubmit}
                className={`ml-auto px-5 py-2.5 rounded-full text-xs font-bold flex items-center gap-2 transition-all active:scale-95 ${
                  isDark
                    ? 'bg-[#a8f09b] hover:brightness-105 text-[#0b3810]'
                    : 'bg-[#2e6c31] hover:bg-[#235726] text-white'
                }`}
              >
                <Check className="w-4 h-4" />
                <span>{t.customTplImportApplyBtn}</span>
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSave} className="flex flex-col flex-1 min-h-0">
            <div className="p-5 sm:p-6 overflow-y-auto space-y-5 flex-1">
              {/* Quick Starter Presets (only when creating new) */}
              {!existingTemplate && (
                <div className="space-y-2">
                  <div className={`text-[11px] font-semibold flex items-center gap-1.5 ${isDark ? 'text-[#9aa0a6]' : 'text-[#575a56]'}`}>
                    <Sparkles className={`w-3.5 h-3.5 ${isDark ? 'text-[#a8f09b]' : 'text-[#2e6c31]'}`} />
                    <span>{t.customTplPresetsLabel}</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {starterPresets.map((preset) => (
                      <button
                        key={preset.name}
                        type="button"
                        data-testid={`custom-tpl-preset-${preset.icon.toLowerCase()}`}
                        onClick={() => applyStarterPreset(preset)}
                        className={`px-3 py-1.5 rounded-full text-[11px] font-semibold flex items-center gap-1.5 border transition-colors ${
                          isDark
                            ? 'bg-[#282a2f] hover:bg-[#33353a] text-[#e3e2e6] border-white/[0.06]'
                            : 'bg-[#f4f6f2] hover:bg-[#e5ebe1] text-[#191c19] border-black/[0.06]'
                        }`}
                      >
                        {getFolderIconByName(preset.icon, 'w-3 h-3')}
                        <span>{preset.name}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Basic Info: Name + Default Folder */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor="custom-tpl-name" className={labelClass}>
                    {t.customTplNameLabel}
                  </label>
                  <input
                    id="custom-tpl-name"
                    ref={nameInputRef}
                    type="text"
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder={t.customTplNamePlaceholder}
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className={labelClass}>{t.customTplDefaultFolderLabel}</label>
                  <FolderSelect
                    folders={folders}
                    selectedFolderId={defaultFolderId || folders[0]?.id || 'docs'}
                    onSelectFolder={(nextId) => setDefaultFolderId(nextId)}
                    lang={lang}
                    theme={theme}
                    ariaLabel={t.customTplDefaultFolderLabel}
                  />
                </div>
              </div>

              {/* Icon Selector */}
              <div>
                <label className={labelClass}>{t.customTplIconLabel}</label>
                <div className="grid grid-cols-6 sm:grid-cols-9 gap-1.5">
                  {FOLDER_ICON_OPTIONS.map((opt) => {
                    const selected = icon === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          playTapSound();
                          setIcon(opt.id);
                        }}
                        title={getLocalizedFolderIconLabel(opt.id, opt.labelEn, lang)}
                        aria-label={getLocalizedFolderIconLabel(opt.id, opt.labelEn, lang)}
                        className={`h-9 rounded-xl flex items-center justify-center border transition-all ${
                          selected
                            ? isDark
                              ? 'bg-[#a8f09b] text-[#0b3810] border-[#a8f09b]'
                              : 'bg-[#2e6c31] text-white border-[#2e6c31]'
                            : isDark
                              ? 'bg-[#282a2f] text-[#c4c7c5] border-white/[0.04] hover:bg-[#33353a]'
                              : 'bg-[#f4f6f2] text-[#404943] border-black/[0.05] hover:bg-[#e5ebe1]'
                        }`}
                      >
                        {getFolderIconByName(opt.id, 'w-4 h-4')}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Payload Pattern */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label htmlFor="custom-tpl-pattern" className={`${labelClass} mb-0`}>
                    {t.customTplPatternLabel}
                  </label>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => insertSnippet('{{field}}', 2, 7)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition-colors ${
                        isDark
                          ? 'bg-[#244927] text-[#a8f09b] hover:bg-[#2d5a31]'
                          : 'bg-[#e8f5e9] text-[#2e6c31] hover:bg-[#d7eed9]'
                      }`}
                    >
                      {t.customTplInsertFieldBtn}
                    </button>
                    <button
                      type="button"
                      onClick={() => insertSnippet('[[&key={{value}}]]', 2, 16)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition-colors ${
                        isDark
                          ? 'bg-[#282a2f] text-[#c4c7c5] hover:bg-[#33353a]'
                          : 'bg-[#eef1ec] text-[#404943] hover:bg-[#e2e6df]'
                      }`}
                    >
                      {t.customTplInsertOptionalBtn}
                    </button>
                  </div>
                </div>

                <TemplatePatternInput
                  id="custom-tpl-pattern"
                  testId="custom-tpl-pattern-input"
                  inputRef={patternRef}
                  multiline
                  rows={3}
                  value={pattern}
                  onChange={handlePatternChange}
                  placeholder={t.customTplPatternPlaceholder}
                  theme={theme}
                />
                <p className={`text-[11px] ${isDark ? 'text-[#8e918f]' : 'text-[#575a56]'}`}>
                  {t.customTplPatternHint}
                </p>

                <label className="flex items-center gap-2 pt-1 cursor-pointer text-xs">
                  <input
                    type="checkbox"
                    checked={urlEncodeAll}
                    onChange={(e) => setUrlEncodeAll(e.target.checked)}
                    className={`w-4 h-4 rounded ${isDark ? 'accent-[#a8f09b]' : 'accent-[#2e6c31]'}`}
                  />
                  <span className={isDark ? 'text-[#c4c7c5]' : 'text-[#404943]'}>
                    {t.customTplUrlEncodeAllLabel}
                  </span>
                </label>
              </div>

              {/* Gallery Auto-title pattern */}
              <div>
                <label htmlFor="custom-tpl-title-pattern" className={labelClass}>
                  {t.customTplAutoTitleLabel}
                </label>
                <TemplatePatternInput
                  id="custom-tpl-title-pattern"
                  testId="custom-tpl-title-pattern-input"
                  value={titlePattern}
                  onChange={setTitlePattern}
                  placeholder={t.customTplAutoTitlePlaceholder}
                  theme={theme}
                />
              </div>

              {/* Dynamic Fields Configurator */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className={`text-xs font-bold flex items-center gap-1.5 ${isDark ? 'text-[#e3e2e6]' : 'text-[#191c19]'}`}>
                    <Braces className={`w-3.5 h-3.5 ${isDark ? 'text-[#a8f09b]' : 'text-[#2e6c31]'}`} />
                    <span>
                      {t.customTplFieldsTitle} ({fields.length})
                    </span>
                  </span>
                </div>

                {fields.length === 0 ? (
                  <div
                    className={`p-3.5 rounded-2xl border text-xs ${
                      isDark
                        ? 'bg-[#1a1b1f] border-white/[0.04] text-[#8e918f]'
                        : 'bg-[#f7f9f5] border-black/[0.06] text-[#575a56]'
                    }`}
                  >
                    {t.customTplNoFieldsHint}
                  </div>
                ) : (
                  <div className="space-y-2">
                    {fields.map((field) => {
                      const isExpanded = expandedFieldKey === field.key;
                      return (
                        <div
                          key={field.key}
                          className={`rounded-2xl border overflow-hidden transition-colors ${
                            isDark
                              ? 'bg-[#1a1b1f] border-white/[0.06]'
                              : 'bg-[#f7f9f5] border-black/[0.07]'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              playTapSound();
                              setExpandedFieldKey(isExpanded ? null : field.key);
                            }}
                            className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 text-left"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className={`px-2 py-0.5 rounded-lg text-[11px] font-mono font-bold shrink-0 ${
                                  isDark
                                    ? 'bg-[#244927] text-[#a8f09b]'
                                    : 'bg-[#e8f5e9] text-[#2e6c31]'
                                }`}
                              >
                                {`{{${field.key}}}`}
                              </span>
                              <span className="text-xs font-semibold truncate">
                                {field.label || field.key}
                              </span>
                              {field.required && (
                                <span
                                  className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md shrink-0 ${
                                    isDark
                                      ? 'bg-[#371e1d] text-[#ffb4ab]'
                                      : 'bg-[#fde8e8] text-[#b3261e]'
                                  }`}
                                >
                                  {t.customTplFieldRequiredTag}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className={`text-[11px] ${isDark ? 'text-[#8e918f]' : 'text-[#575a56]'}`}>
                                {getFieldTypeLabel(field.type)}
                              </span>
                              {isExpanded ? (
                                <ChevronUp className="w-4 h-4 text-[#8e918f]" />
                              ) : (
                                <ChevronDown className="w-4 h-4 text-[#8e918f]" />
                              )}
                            </div>
                          </button>

                          {isExpanded && (
                            <div
                              className={`px-3.5 pb-3.5 pt-2.5 border-t space-y-2.5 ${
                                isDark ? 'border-white/[0.05]' : 'border-black/[0.06]'
                              }`}
                            >
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                <div>
                                  <label className="text-[11px] font-medium text-[#8e918f] block mb-1">
                                    {t.customTplFieldLabelInput}
                                  </label>
                                  <input
                                    type="text"
                                    value={field.label}
                                    onChange={(e) => updateField(field.key, { label: e.target.value })}
                                    className={inputClass}
                                  />
                                </div>
                                <div>
                                  <label className="text-[11px] font-medium text-[#8e918f] block mb-1">
                                    {t.customTplFieldTypeLabel}
                                  </label>
                                  <CustomSelect<CustomTemplateFieldType>
                                    value={field.type}
                                    ariaLabel={t.customTplFieldTypeLabel}
                                    theme={theme}
                                    size="sm"
                                    testId={`custom-tpl-field-type-${field.key}`}
                                    options={CUSTOM_TEMPLATE_FIELD_TYPES.map((ft) => ({
                                      value: ft,
                                      label: getFieldTypeLabel(ft),
                                    }))}
                                    onChange={(nextType) =>
                                      updateField(field.key, { type: nextType })
                                    }
                                  />
                                </div>
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                <div>
                                  <label className="text-[11px] font-medium text-[#8e918f] block mb-1">
                                    {t.customTplFieldDefaultLabel}
                                  </label>
                                  <input
                                    type="text"
                                    value={field.defaultValue || ''}
                                    onChange={(e) =>
                                      updateField(field.key, { defaultValue: e.target.value })
                                    }
                                    className={inputClass}
                                  />
                                </div>
                                <div>
                                  <label className="text-[11px] font-medium text-[#8e918f] block mb-1">
                                    {t.customTplFieldHintLabel}
                                  </label>
                                  <input
                                    type="text"
                                    value={field.placeholder || ''}
                                    onChange={(e) =>
                                      updateField(field.key, { placeholder: e.target.value })
                                    }
                                    className={inputClass}
                                  />
                                </div>
                              </div>

                              {field.type === 'select' && (
                                <div>
                                  <label className="text-[11px] font-medium text-[#8e918f] block mb-1">
                                    {t.customTplFieldOptionsLabel}
                                  </label>
                                  <input
                                    type="text"
                                    value={optionsDrafts[field.key] ?? (field.options || []).join(', ')}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      setOptionsDrafts((prev) => ({ ...prev, [field.key]: val }));
                                      updateField(field.key, {
                                        options: val
                                          .split(',')
                                          .map((opt) => opt.trim())
                                          .filter(Boolean),
                                      });
                                    }}
                                    placeholder={t.customTplFieldOptionsPlaceholder}
                                    className={inputClass}
                                  />
                                </div>
                              )}

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-center">
                                <div>
                                  <label className="text-[11px] font-medium text-[#8e918f] block mb-1">
                                    {t.customTplFieldTransformLabel}
                                  </label>
                                  <CustomSelect<CustomTemplateFieldTransform>
                                    value={field.transform || 'none'}
                                    ariaLabel={t.customTplFieldTransformLabel}
                                    theme={theme}
                                    size="sm"
                                    testId={`custom-tpl-field-transform-${field.key}`}
                                    options={CUSTOM_TEMPLATE_FIELD_TRANSFORMS.map((tr) => ({
                                      value: tr,
                                      label: getTransformLabel(tr),
                                    }))}
                                    onChange={(nextTransform) =>
                                      updateField(field.key, { transform: nextTransform })
                                    }
                                  />
                                </div>

                                <div className="flex items-center gap-4 sm:pt-4">
                                  <label className="flex items-center gap-1.5 cursor-pointer text-xs">
                                    <input
                                      type="checkbox"
                                      checked={Boolean(field.urlEncode)}
                                      onChange={(e) =>
                                        updateField(field.key, { urlEncode: e.target.checked })
                                      }
                                      className={`w-4 h-4 rounded ${
                                        isDark ? 'accent-[#a8f09b]' : 'accent-[#2e6c31]'
                                      }`}
                                    />
                                    <span>{t.customTplFieldUrlEncodeLabel}</span>
                                  </label>
                                  <label className="flex items-center gap-1.5 cursor-pointer text-xs">
                                    <input
                                      type="checkbox"
                                      checked={Boolean(field.required)}
                                      onChange={(e) =>
                                        updateField(field.key, { required: e.target.checked })
                                      }
                                      className={`w-4 h-4 rounded ${
                                        isDark ? 'accent-[#a8f09b]' : 'accent-[#2e6c31]'
                                      }`}
                                    />
                                    <span>{t.customTplFieldRequiredLabel}</span>
                                  </label>
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Live Output Preview */}
              {previewRender && (
                <div
                  className={`p-3.5 rounded-2xl border space-y-1 ${
                    isDark
                      ? 'bg-[#121316] border-white/[0.06]'
                      : 'bg-[#eef1ec] border-black/[0.06]'
                  }`}
                >
                  <div className="text-[11px] font-semibold text-[#8e918f]">
                    {t.customTplPreviewTitle}
                  </div>
                  <div
                    className={`text-xs font-mono break-all select-text ${
                      isDark ? 'text-[#c4fbb8]' : 'text-[#1b5e20]'
                    }`}
                  >
                    {previewRender.output || '—'}
                  </div>
                </div>
              )}

              {error && (
                <div
                  className={`p-3 rounded-2xl text-xs flex items-center gap-2 border ${
                    isDark
                      ? 'bg-[#371e1d] text-[#ffdad6] border-[#ffb4ab]/20'
                      : 'bg-[#fde8e8] text-[#690005] border-[#b3261e]/20'
                  }`}
                >
                  <AlertCircle className={`w-4 h-4 shrink-0 ${isDark ? 'text-[#ffb4ab]' : 'text-[#b3261e]'}`} />
                  <span>{error}</span>
                </div>
              )}
            </div>

            {/* Footer */}
            <div
              className={`px-5 sm:px-6 py-4 border-t flex items-center justify-end gap-2.5 shrink-0 ${
                isDark ? 'border-white/[0.06] bg-[#1e1f23]' : 'border-black/[0.06] bg-white'
              }`}
            >
              <button
                type="button"
                onClick={onClose}
                className={`px-4 py-2.5 rounded-full text-xs font-semibold transition-colors ${
                  isDark
                    ? 'bg-[#282a2f] hover:bg-[#33353a] text-[#e3e2e6]'
                    : 'bg-[#eef1ec] hover:bg-[#e2e6df] text-[#191c19]'
                }`}
              >
                {t.cancelBtn}
              </button>
              <button
                type="submit"
                data-testid="custom-tpl-save-btn"
                className={`px-5 py-2.5 rounded-full text-xs font-bold flex items-center gap-2 transition-all active:scale-95 ${
                  isDark
                    ? 'bg-[#a8f09b] hover:brightness-105 text-[#0b3810]'
                    : 'bg-[#2e6c31] hover:bg-[#235726] text-white'
                }`}
              >
                <Check className="w-4 h-4" />
                <span>{t.customTplSaveBtn}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
