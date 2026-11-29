import { useEffect, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { playTapSound } from '../utils/audio';
import { normalizeHexColor } from '../utils/color';
import { Language, TRANSLATIONS } from '../utils/i18n';
import { ThemeMode } from '../utils/theme';
import { RgbPalettePanel } from './RgbPalettePanel';
import {
  DEFAULT_GRADIENT_COLOR,
  QR_BORDER_STYLES,
  QR_CENTER_STYLES,
  QR_SHAPE_STYLES,
  QrBorderStyle,
  QrCenterStyle,
  QrShapeStyle,
  buildFinderBorderPath,
  buildFinderCenterPath,
  buildSingleModulePath,
} from '../utils/qrStyle';

export interface QrStyleCustomizerValue {
  fgColor: string;
  bgColor: string;
  shapeStyle: QrShapeStyle;
  transparentBg: boolean;
  useGradient: boolean;
  gradientColor: string;
  borderStyle: QrBorderStyle;
  borderColor?: string;
  centerStyle: QrCenterStyle;
  centerColor?: string;
}

interface QrStyleCustomizerProps {
  value: QrStyleCustomizerValue;
  onChange: (next: QrStyleCustomizerValue) => void;
  onReset: () => void;
  hasCustomizations: boolean;
  lang: Language;
  theme: ThemeMode;
}

const MINI_SHAPE_MATRIX: readonly number[][] = [
  [1, 1, 0, 1],
  [0, 1, 1, 0],
  [1, 1, 0, 1],
  [1, 0, 1, 1],
];

function buildMiniShapePreviewPath(shape: QrShapeStyle): string {
  const rows = MINI_SHAPE_MATRIX.length;
  const cols = MINI_SHAPE_MATRIX[0].length;
  const isDark = (r: number, c: number) =>
    r >= 0 && c >= 0 && r < rows && c < cols && MINI_SHAPE_MATRIX[r][c] === 1;

  const paths: string[] = [];
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      if (!isDark(r, c)) continue;
      paths.push(
        buildSingleModulePath(c, r, shape, {
          top: isDark(r - 1, c),
          right: isDark(r, c + 1),
          bottom: isDark(r + 1, c),
          left: isDark(r, c - 1),
        })
      );
    }
  }
  return paths.join(' ');
}

interface ColorHexRowProps {
  label: string;
  color: string;
  onChange: (hex: string) => void;
  lang: Language;
  theme: ThemeMode;
  disabled?: boolean;
  wideSwatch?: boolean;
  paletteOpen: boolean;
  onTogglePalette: () => void;
  testId?: string;
}

export function ColorHexInput({
  label,
  color,
  onChange,
  lang,
  theme,
  disabled = false,
  wideSwatch = false,
  paletteOpen,
  onTogglePalette,
  testId,
}: ColorHexRowProps) {
  const isDark = theme === 'dark';
  const normalized = normalizeHexColor(color, '#000000');
  const [draft, setDraft] = useState(normalized.toUpperCase());

  useEffect(() => {
    setDraft(normalized.toUpperCase());
  }, [normalized]);

  const handleText = (val: string) => {
    setDraft(val);
    const cleaned = val.trim().replace(/^#/, '');
    if (/^[0-9a-fA-F]{3}$|^[0-9a-fA-F]{6}$/.test(cleaned)) {
      onChange(normalizeHexColor(val, normalized));
    }
  };

  const handleBlur = () => {
    const fixed = normalizeHexColor(draft, normalized);
    setDraft(fixed.toUpperCase());
    onChange(fixed);
  };

  return (
    <div className="space-y-2">
      <div className="space-y-1.5">
        <label className={`text-[11px] font-semibold block ${isDark ? 'text-[#c4c7c5]' : 'text-[#404943]'}`}>
          {label}
        </label>
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={draft}
            onChange={(e) => handleText(e.target.value)}
            onBlur={handleBlur}
            disabled={disabled}
            maxLength={7}
            aria-label={`${label} HEX`}
            data-testid={testId ? `${testId}-hex` : undefined}
            className={`flex-1 min-w-0 px-3 py-2 rounded-xl text-xs font-mono font-bold border focus:outline-none focus:ring-2 transition-opacity ${
              disabled ? 'opacity-45 cursor-not-allowed' : ''
            } ${
              isDark
                ? 'bg-[#1a1b1f] text-[#e3e2e6] border-white/[0.08] focus:ring-[#a8f09b]'
                : 'bg-white text-[#191c19] border-black/[0.1] focus:ring-[#2e6c31]'
            }`}
          />
          <button
            type="button"
            disabled={disabled}
            onClick={() => {
              playTapSound();
              onTogglePalette();
            }}
            aria-label={label}
            aria-expanded={!disabled && paletteOpen}
            data-testid={testId ? `${testId}-picker` : undefined}
            className={`relative h-9 rounded-xl border shrink-0 overflow-hidden shadow-inner transition-all active:scale-95 ${
              wideSwatch ? 'w-24 sm:w-28' : 'w-11'
            } ${disabled ? 'opacity-45 pointer-events-none bg-checkerboard' : 'cursor-pointer'} ${
              !disabled && paletteOpen
                ? isDark
                  ? 'ring-2 ring-[#a8f09b] border-[#a8f09b]'
                  : 'ring-2 ring-[#2e6c31] border-[#2e6c31]'
                : isDark
                  ? 'border-white/[0.18]'
                  : 'border-black/[0.18]'
            }`}
            style={disabled ? undefined : { backgroundColor: normalized }}
            title={label}
          />
        </div>
      </div>

      {!disabled && paletteOpen && (
        <RgbPalettePanel
          color={normalized}
          onChange={onChange}
          lang={lang}
          theme={theme}
          label={label}
          showHexInput={false}
          className={`rounded-2xl p-3 space-y-2 border animate-in fade-in duration-150 ${
            isDark
              ? 'bg-[#1a1b1f]/90 border-white/[0.06]'
              : 'bg-white border-black/[0.08]'
          }`}
          testId={testId ? `${testId}-palette` : undefined}
        />
      )}
    </div>
  );
}

interface ToggleSwitchProps {
  label: string;
  checked: boolean;
  onToggle: () => void;
  isDark: boolean;
  testId?: string;
}

export function CompactToggle({ label, checked, onToggle, isDark, testId }: ToggleSwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      data-testid={testId}
      onClick={() => {
        playTapSound();
        onToggle();
      }}
      className="flex items-center gap-2 text-left group pt-0.5"
    >
      <span
        className={`w-9 h-5 rounded-full p-0.5 transition-colors flex items-center shrink-0 ${
          checked
            ? isDark
              ? 'bg-[#a8f09b]'
              : 'bg-[#2e6c31]'
            : isDark
              ? 'bg-[#33353a]'
              : 'bg-[#cfd5cc]'
        }`}
      >
        <span
          className={`w-4 h-4 rounded-full transition-transform shadow-sm ${
            checked
              ? isDark
                ? 'translate-x-4 bg-[#0b3810]'
                : 'translate-x-4 bg-white'
              : 'translate-x-0 bg-white'
          }`}
        />
      </span>
      <span className={`text-[11px] font-semibold leading-tight ${isDark ? 'text-[#e3e2e6]' : 'text-[#191c19]'}`}>
        {label}
      </span>
    </button>
  );
}

export function QrStyleCustomizer({
  value,
  onChange,
  onReset,
  hasCustomizations,
  lang,
  theme,
}: QrStyleCustomizerProps) {
  const isDark = theme === 'dark';
  const t = TRANSLATIONS[lang];
  const [openPaletteId, setOpenPaletteId] = useState<'bg' | 'fg' | 'gradient' | 'border' | 'center' | null>(null);

  const togglePalette = (id: 'bg' | 'fg' | 'gradient' | 'border' | 'center') => {
    setOpenPaletteId((prev) => (prev === id ? null : id));
  };

  const effectiveBorderColor = value.borderColor || value.fgColor;
  const effectiveCenterColor = value.centerColor || value.fgColor;

  const tileBtnClass = (selected: boolean) =>
    `h-11 rounded-xl border flex items-center justify-center transition-all active:scale-95 ${
      selected
        ? isDark
          ? 'bg-[#394738] border-[#a8f09b] text-[#a8f09b] ring-1 ring-[#a8f09b]/60 shadow-sm'
          : 'bg-[#e8f5e9] border-[#2e6c31] text-[#1b5e20] ring-1 ring-[#2e6c31]/40 shadow-sm'
        : isDark
          ? 'bg-[#282a2f] border-white/[0.06] text-[#e3e2e6] hover:bg-[#33353a]'
          : 'bg-white border-black/[0.08] text-[#191c19] hover:bg-[#eef1ec]'
    }`;

  const subCardClass = `rounded-2xl p-3 border space-y-3 ${
    isDark
      ? 'bg-[#282a2f]/65 border-white/[0.05]'
      : 'bg-[#f4f6f2] border-black/[0.06]'
  }`;

  return (
    <div
      data-testid="qr-advanced-customizer"
      className={`pt-3 border-t space-y-4 ${isDark ? 'border-white/[0.06]' : 'border-black/[0.08]'}`}
    >
      {/* 1. Shape Style Section */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className={`text-xs font-bold ${isDark ? 'text-[#e3e2e6]' : 'text-[#191c19]'}`}>
            {t.shapeStyleLabel}
          </span>
          {hasCustomizations && (
            <button
              type="button"
              onClick={() => {
                playTapSound();
                onReset();
              }}
              data-testid="reset-custom-qr-style"
              className={`text-[11px] font-semibold flex items-center gap-1 px-2.5 py-1 rounded-full transition-colors ${
                isDark
                  ? 'bg-[#282a2f] text-[#c4c7c5] hover:text-white'
                  : 'bg-[#e8ece4] text-[#404943] hover:text-[#191c19]'
              }`}
            >
              <RotateCcw className="w-3 h-3" />
              <span>{t.resetCustomStyleBtn}</span>
            </button>
          )}
        </div>

        <div
          role="radiogroup"
          aria-label={t.shapeStyleLabel}
          className="grid grid-cols-4 gap-2"
        >
          {QR_SHAPE_STYLES.map((shape) => {
            const isSelected = value.shapeStyle === shape;
            const pathD = buildMiniShapePreviewPath(shape);
            return (
              <button
                key={shape}
                type="button"
                role="radio"
                aria-checked={isSelected}
                aria-label={`${t.shapeStyleLabel}: ${shape}`}
                data-testid={`qr-shape-${shape}`}
                onClick={() => {
                  playTapSound();
                  onChange({ ...value, shapeStyle: shape });
                }}
                className={tileBtnClass(isSelected)}
              >
                <svg viewBox="-0.3 -0.3 4.6 4.6" className="w-6 h-6" aria-hidden="true">
                  <path d={pathD} fill="currentColor" fillRule="evenodd" />
                </svg>
              </button>
            );
          })}
        </div>

        {/* Background Color + Shape Color + Toggles */}
        <div className={subCardClass}>
          <div className="space-y-3">
            <div className="space-y-2">
              <ColorHexInput
                label={t.backgroundColorInputLabel}
                color={value.bgColor}
                disabled={value.transparentBg}
                lang={lang}
                theme={theme}
                wideSwatch
                paletteOpen={openPaletteId === 'bg'}
                onTogglePalette={() => togglePalette('bg')}
                testId="qr-custom-bg"
                onChange={(nextBg) => onChange({ ...value, bgColor: nextBg, transparentBg: false })}
              />
              <CompactToggle
                label={t.transparentBgLabel}
                checked={value.transparentBg}
                isDark={isDark}
                testId="qr-toggle-transparent"
                onToggle={() => {
                  if (!value.transparentBg && openPaletteId === 'bg') {
                    setOpenPaletteId(null);
                  }
                  onChange({ ...value, transparentBg: !value.transparentBg });
                }}
              />
            </div>

            <div className={`pt-2.5 border-t space-y-2 ${isDark ? 'border-white/[0.06]' : 'border-black/[0.06]'}`}>
              <ColorHexInput
                label={t.shapeColorInputLabel}
                color={value.fgColor}
                lang={lang}
                theme={theme}
                wideSwatch
                paletteOpen={openPaletteId === 'fg'}
                onTogglePalette={() => togglePalette('fg')}
                testId="qr-custom-shape-color"
                onChange={(nextFg) => onChange({ ...value, fgColor: nextFg })}
              />
              <CompactToggle
                label={t.gradientLabel}
                checked={value.useGradient}
                isDark={isDark}
                testId="qr-toggle-gradient"
                onToggle={() => {
                  if (value.useGradient && openPaletteId === 'gradient') {
                    setOpenPaletteId(null);
                  }
                  onChange({
                    ...value,
                    useGradient: !value.useGradient,
                    gradientColor: value.gradientColor || DEFAULT_GRADIENT_COLOR,
                  });
                }}
              />
            </div>
          </div>

          {value.useGradient && (
            <div className={`pt-2 border-t ${isDark ? 'border-white/[0.06]' : 'border-black/[0.06]'}`}>
              <ColorHexInput
                label={t.gradientEndColorLabel}
                color={value.gradientColor || DEFAULT_GRADIENT_COLOR}
                lang={lang}
                theme={theme}
                wideSwatch
                paletteOpen={openPaletteId === 'gradient'}
                onTogglePalette={() => togglePalette('gradient')}
                testId="qr-custom-gradient-color"
                onChange={(nextGrad) => onChange({ ...value, gradientColor: nextGrad })}
              />
            </div>
          )}
        </div>
      </div>

      {/* 2. Border Style Section */}
      <div className="space-y-2.5">
        <span className={`text-xs font-bold block ${isDark ? 'text-[#e3e2e6]' : 'text-[#191c19]'}`}>
          {t.borderStyleLabel}
        </span>

        <div
          role="radiogroup"
          aria-label={t.borderStyleLabel}
          className="grid grid-cols-4 gap-2"
        >
          {QR_BORDER_STYLES.map((borderStyle) => {
            const isSelected = value.borderStyle === borderStyle;
            const borderD = buildFinderBorderPath(0, 0, borderStyle);
            return (
              <button
                key={borderStyle}
                type="button"
                role="radio"
                aria-checked={isSelected}
                aria-label={`${t.borderStyleLabel}: ${borderStyle}`}
                data-testid={`qr-border-${borderStyle}`}
                onClick={() => {
                  playTapSound();
                  onChange({ ...value, borderStyle });
                }}
                className={tileBtnClass(isSelected)}
              >
                <svg viewBox="-0.5 -0.5 8 8" className="w-6 h-6" aria-hidden="true">
                  <path d={borderD} fill="currentColor" fillRule="evenodd" />
                </svg>
              </button>
            );
          })}
        </div>

        <div className={subCardClass}>
          <ColorHexInput
            label={t.borderColorLabel}
            color={effectiveBorderColor}
            lang={lang}
            theme={theme}
            wideSwatch
            paletteOpen={openPaletteId === 'border'}
            onTogglePalette={() => togglePalette('border')}
            testId="qr-custom-border-color"
            onChange={(nextBorder) => onChange({ ...value, borderColor: nextBorder })}
          />
        </div>
      </div>

      {/* 3. Center Style Section */}
      <div className="space-y-2.5">
        <span className={`text-xs font-bold block ${isDark ? 'text-[#e3e2e6]' : 'text-[#191c19]'}`}>
          {t.centerStyleLabel}
        </span>

        <div
          role="radiogroup"
          aria-label={t.centerStyleLabel}
          className="grid grid-cols-4 gap-2"
        >
          {QR_CENTER_STYLES.map((centerStyle) => {
            const isSelected = value.centerStyle === centerStyle;
            const centerD = buildFinderCenterPath(0, 0, centerStyle);
            return (
              <button
                key={centerStyle}
                type="button"
                role="radio"
                aria-checked={isSelected}
                aria-label={`${t.centerStyleLabel}: ${centerStyle}`}
                data-testid={`qr-center-${centerStyle}`}
                onClick={() => {
                  playTapSound();
                  onChange({ ...value, centerStyle });
                }}
                className={tileBtnClass(isSelected)}
              >
                <svg viewBox="1.5 1.5 4 4" className="w-5 h-5" aria-hidden="true">
                  <path d={centerD} fill="currentColor" fillRule="evenodd" />
                </svg>
              </button>
            );
          })}
        </div>

        <div className={subCardClass}>
          <ColorHexInput
            label={t.centerColorLabel}
            color={effectiveCenterColor}
            lang={lang}
            theme={theme}
            wideSwatch
            paletteOpen={openPaletteId === 'center'}
            onTogglePalette={() => togglePalette('center')}
            testId="qr-custom-center-color"
            onChange={(nextCenter) => onChange({ ...value, centerColor: nextCenter })}
          />
        </div>
      </div>
    </div>
  );
}
