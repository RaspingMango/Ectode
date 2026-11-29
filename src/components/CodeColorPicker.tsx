import { useState } from 'react';
import { AlertTriangle, ArrowLeftRight, Palette } from 'lucide-react';
import {
  MATERIAL_COLOR_PRESETS,
  getColorContrastRatio,
  hexToRgb,
} from '../utils/color';
import { playTapSound } from '../utils/audio';
import { Language, TRANSLATIONS, getLocalizedColorPresetName } from '../utils/i18n';
import { ThemeMode } from '../utils/theme';
import { RgbPalettePanel } from './RgbPalettePanel';

interface CodeColorPickerProps {
  fgColor: string;
  bgColor: string;
  onChange: (next: { fgColor: string; bgColor: string }) => void;
  lang: Language;
  theme: ThemeMode;
  compactPresets?: boolean;
  label?: string;
}

type ColorTarget = 'fg' | 'bg';

export function CodeColorPicker({
  fgColor,
  bgColor,
  onChange,
  lang,
  theme,
  compactPresets = false,
  label,
}: CodeColorPickerProps) {
  const isDark = theme === 'dark';
  const t = TRANSLATIONS[lang];
  const [activeTarget, setActiveTarget] = useState<ColorTarget>('fg');
  const [paletteExpanded, setPaletteExpanded] = useState(false);

  const currentHex = activeTarget === 'fg' ? fgColor : bgColor;
  const contrastRatio = getColorContrastRatio(fgColor, bgColor);
  const isLowContrast = contrastRatio < 2.4;

  const matchingPreset = MATERIAL_COLOR_PRESETS.find(
    (p) => p.fg.toLowerCase() === fgColor.toLowerCase() && p.bg.toLowerCase() === bgColor.toLowerCase()
  );

  const updateTargetColor = (target: ColorTarget, nextHex: string) => {
    if (target === 'fg') {
      onChange({ fgColor: nextHex, bgColor });
    } else {
      onChange({ fgColor, bgColor: nextHex });
    }
  };

  const activeLabel = activeTarget === 'fg' ? t.codeColorLabel : t.bgColorLabel;

  return (
    <div className="space-y-3">
      {/* Material You Presets Header & Swatches */}
      <div>
        <div className="flex items-center justify-between text-xs font-semibold text-[#c4c7c5] mb-2">
          <div className="flex items-center gap-1.5">
            <Palette className={`w-3.5 h-3.5 ${isDark ? 'text-[#a8f09b]' : 'text-[#2e6c31]'}`} />
            <span>{label || t.styleLabel}</span>
          </div>
          <span className="text-[11px] text-[#8e918f]">
            {matchingPreset
              ? getLocalizedColorPresetName(matchingPreset.id, matchingPreset.nameEn, lang)
              : t.customRgbBadge}
          </span>
        </div>

        <div className={compactPresets ? 'flex gap-2' : 'flex flex-wrap gap-2'}>
          {MATERIAL_COLOR_PRESETS.map((p) => {
            const isSelected = matchingPreset?.id === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  playTapSound();
                  onChange({ fgColor: p.fg, bgColor: p.bg });
                }}
                title={getLocalizedColorPresetName(p.id, p.nameEn, lang)}
                className={
                  compactPresets
                    ? `flex-1 py-1.5 rounded-full border flex items-center justify-center transition-all ${
                        isSelected
                          ? isDark
                            ? 'border-[#a8f09b] bg-[#394738]'
                            : 'border-[#2e6c31] bg-[#d8f3d2]'
                          : isDark
                            ? 'border-white/[0.06] bg-[#282a2f]'
                            : 'border-black/[0.08] bg-[#eef1ec]'
                      }`
                    : `px-3 py-1.5 rounded-full text-xs font-semibold transition-all flex items-center gap-2 ${
                        isSelected
                          ? isDark
                            ? 'bg-[#394738] text-[#a8f09b] ring-1 ring-[#a8f09b]'
                            : 'bg-[#e8f5e9] text-[#1b5e20] ring-1 ring-[#2e6c31]'
                          : isDark
                            ? 'bg-[#282a2f] text-[#c4c7c5] hover:text-[#e3e2e6]'
                            : 'bg-[#eef1ec] text-[#404943] hover:text-[#191c19]'
                      }`
                }
              >
                <span
                  className="w-3.5 h-3.5 rounded-full border border-black/20 shrink-0"
                  style={{ background: `linear-gradient(135deg, ${p.fg} 50%, ${p.bg} 50%)` }}
                />
                {!compactPresets && <span>{getLocalizedColorPresetName(p.id, p.nameEn, lang)}</span>}
              </button>
            );
          })}
        </div>
      </div>

      {/* Custom RGB Palette (Separate Code Foreground & Background) */}
      <div className={`pt-2.5 border-t space-y-2.5 ${isDark ? 'border-white/[0.06]' : 'border-black/[0.08]'}`}>
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium text-[#8e918f]">
            {t.rgbPaletteTitle}
          </span>
          <button
            type="button"
            onClick={() => {
              playTapSound();
              onChange({ fgColor: bgColor, bgColor: fgColor });
            }}
            className={`text-[11px] font-semibold flex items-center gap-1 px-2 py-0.5 rounded-full transition-colors ${
              isDark
                ? 'bg-[#282a2f] text-[#c4c7c5] hover:text-white'
                : 'bg-[#e8ece4] text-[#404943] hover:text-[#191c19]'
            }`}
            title={t.swapColors}
            aria-label={t.swapColors}
          >
            <ArrowLeftRight className="w-3 h-3" />
            <span>{t.swapColors}</span>
          </button>
        </div>

        {/* Target Switcher Cards: Code Foreground & Background */}
        <div className="grid grid-cols-2 gap-2">
          {([
            { key: 'fg' as const, title: t.codeColorLabel, color: fgColor },
            { key: 'bg' as const, title: t.bgColorLabel, color: bgColor },
          ]).map((targetItem) => {
            const isActive = activeTarget === targetItem.key;
            const rgb = hexToRgb(targetItem.color);
            return (
              <div
                key={targetItem.key}
                className={`rounded-2xl p-2 flex items-center gap-2 transition-all border ${
                  isActive
                    ? isDark
                      ? 'bg-[#282a2f] border-[#a8f09b] ring-1 ring-[#a8f09b]/50'
                      : 'bg-[#e8f5e9] border-[#2e6c31] ring-1 ring-[#2e6c31]/30'
                    : isDark
                      ? 'bg-[#282a2f]/70 border-white/[0.06]'
                      : 'bg-[#eef1ec] border-black/[0.06]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    playTapSound();
                    if (activeTarget === targetItem.key) {
                      setPaletteExpanded((prev) => !prev);
                    } else {
                      setActiveTarget(targetItem.key);
                      setPaletteExpanded(true);
                    }
                  }}
                  aria-label={`${targetItem.title} picker`}
                  aria-expanded={isActive && paletteExpanded}
                  data-testid={`code-color-swatch-${targetItem.key}`}
                  className={`relative w-8 h-8 rounded-full border shrink-0 cursor-pointer shadow-inner transition-transform active:scale-95 ${
                    isActive && paletteExpanded
                      ? isDark
                        ? 'ring-2 ring-[#a8f09b] border-[#a8f09b]'
                        : 'ring-2 ring-[#2e6c31] border-[#2e6c31]'
                      : 'border-black/25'
                  }`}
                  style={{ backgroundColor: targetItem.color }}
                  title={targetItem.title}
                />

                <button
                  type="button"
                  onClick={() => {
                    playTapSound();
                    if (activeTarget === targetItem.key) {
                      setPaletteExpanded((prev) => !prev);
                    } else {
                      setActiveTarget(targetItem.key);
                      setPaletteExpanded(true);
                    }
                  }}
                  className="flex-1 min-w-0 text-left"
                  aria-label={targetItem.title}
                >
                  <div className={`text-[11px] font-bold truncate ${isDark ? 'text-[#e3e2e6]' : 'text-[#191c19]'}`}>
                    {targetItem.title}
                  </div>
                  <div className="text-[10px] font-mono text-[#8e918f] truncate">
                    {targetItem.color.toUpperCase()} • {rgb.r},{rgb.g},{rgb.b}
                  </div>
                </button>
              </div>
            );
          })}
        </div>

        {/* Expanded Custom RGB Palette (R/G/B Sliders + Numeric Inputs + HEX) */}
        {paletteExpanded && (
          <RgbPalettePanel
            color={currentHex}
            onChange={(nextHex) => updateTargetColor(activeTarget, nextHex)}
            lang={lang}
            theme={theme}
            label={activeLabel}
            testId="code-color-custom-palette"
          />
        )}

        {isLowContrast && (
          <div className={`px-3 py-2 rounded-2xl border text-[11px] flex items-center gap-2 ${
            isDark
              ? 'bg-amber-500/15 text-amber-200 border-amber-500/25'
              : 'bg-amber-100 text-amber-900 border-amber-300'
          }`}>
            <AlertTriangle className={`w-3.5 h-3.5 shrink-0 ${isDark ? 'text-amber-400' : 'text-amber-700'}`} />
            <span>
              {t.lowContrastWarning}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
