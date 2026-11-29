import { useEffect, useState } from 'react';
import { clampByte, hexToRgb, normalizeHexColor, rgbToHex } from '../utils/color';
import { Language, TRANSLATIONS } from '../utils/i18n';
import { ThemeMode } from '../utils/theme';

interface RgbPalettePanelProps {
  color: string;
  onChange: (nextHex: string) => void;
  lang: Language;
  theme: ThemeMode;
  label: string;
  showHeader?: boolean;
  showHexInput?: boolean;
  className?: string;
  testId?: string;
}

export function RgbPalettePanel({
  color,
  onChange,
  lang,
  theme,
  label,
  showHeader = true,
  showHexInput = true,
  className,
  testId,
}: RgbPalettePanelProps) {
  const isDark = theme === 'dark';
  const t = TRANSLATIONS[lang];
  const normalized = normalizeHexColor(color, '#000000');
  const [hexDraft, setHexDraft] = useState(normalized);

  useEffect(() => {
    setHexDraft(normalized);
  }, [normalized]);

  const activeRgb = hexToRgb(normalized);

  const updateChannel = (channel: 'r' | 'g' | 'b', rawVal: number) => {
    const clamped = clampByte(rawVal);
    const nextRgb = { ...activeRgb, [channel]: clamped };
    onChange(rgbToHex(nextRgb.r, nextRgb.g, nextRgb.b));
  };

  const handleHexInput = (val: string) => {
    setHexDraft(val);
    const cleaned = val.trim().replace(/^#/, '');
    if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
      onChange(normalizeHexColor(val, normalized));
    }
  };

  const handleHexBlur = () => {
    const fixed = normalizeHexColor(hexDraft, normalized);
    setHexDraft(fixed);
    onChange(fixed);
  };

  const containerClass =
    className ||
    `rounded-2xl p-3 space-y-2 ${isDark ? 'bg-[#282a2f]/80' : 'bg-[#eef1ec]'}`;

  return (
    <div data-testid={testId} className={containerClass}>
      {showHeader && (
        <div className="flex items-center justify-between gap-2 pb-1">
          <span className={`text-[11px] font-bold truncate ${isDark ? 'text-[#e3e2e6]' : 'text-[#191c19]'}`}>
            {label} (RGB)
          </span>
          {showHexInput && (
            <input
              type="text"
              value={hexDraft}
              onChange={(e) => handleHexInput(e.target.value)}
              onBlur={handleHexBlur}
              maxLength={7}
              aria-label={`${label} HEX`}
              data-testid={testId ? `${testId}-hex` : undefined}
              className={`w-22 px-2.5 py-1 rounded-xl text-[11px] font-mono font-bold text-center border focus:outline-none focus:ring-2 ${
                isDark
                  ? 'bg-[#1a1b1f] text-[#e3e2e6] border-white/[0.08] focus:ring-[#a8f09b]'
                  : 'bg-white text-[#191c19] border-black/[0.1] focus:ring-[#2e6c31]'
              }`}
            />
          )}
        </div>
      )}

      {([
        { key: 'r' as const, label: t.redLabel, val: activeRgb.r, sliderClass: 'rgb-range-r', badge: 'text-red-400' },
        { key: 'g' as const, label: t.greenLabel, val: activeRgb.g, sliderClass: 'rgb-range-g', badge: 'text-emerald-400' },
        { key: 'b' as const, label: t.blueLabel, val: activeRgb.b, sliderClass: 'rgb-range-b', badge: 'text-blue-400' },
      ]).map((ch) => (
        <div key={ch.key} className="flex items-center gap-2">
          <span className={`w-4 text-[11px] font-extrabold font-mono ${isDark ? ch.badge : 'text-[#191c19]'}`}>
            {ch.label}
          </span>
          <input
            type="range"
            min={0}
            max={255}
            value={ch.val}
            onChange={(e) => updateChannel(ch.key, Number(e.target.value))}
            aria-label={`${label} ${ch.label}`}
            data-testid={testId ? `${testId}-range-${ch.key}` : undefined}
            style={{ '--rgb-track-pct': `${(ch.val / 255) * 100}%` } as React.CSSProperties}
            className={`flex-1 cursor-pointer rgb-range ${ch.sliderClass}`}
          />
          <input
            type="number"
            min={0}
            max={255}
            value={ch.val}
            onChange={(e) => updateChannel(ch.key, Number(e.target.value))}
            aria-label={`${label} ${ch.label} value`}
            data-testid={testId ? `${testId}-num-${ch.key}` : undefined}
            className={`w-13 px-1.5 py-0.5 rounded-lg text-[11px] font-mono text-center border focus:outline-none ${
              isDark
                ? 'bg-[#1a1b1f] text-[#e3e2e6] border-white/[0.08]'
                : 'bg-white text-[#191c19] border-black/[0.1]'
            }`}
          />
        </div>
      ))}
    </div>
  );
}
