import { ChevronDown, ChevronUp } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  extractSchematicLegend,
  LegendDomainGroup,
  SchematicLegendItem,
} from '../bondgraph/schematic';
import { BGModel } from '../bondgraph/types';

interface SchematicLegendProps {
  model: BGModel;
  onExpandedChange?: (expanded: boolean) => void;
}

const INK = '#1A1A1E';

function LegendGlyph({ item }: { item: SchematicLegendItem }) {
  if (item.elementType === 'GY') {
    return (
      <svg width="26" height="18" viewBox="-13 -9 26 18" className="shrink-0" aria-hidden="true">
        <circle cx={0} cy={0} r={7.5} fill="#FFFFFF" stroke={INK} strokeWidth={1.4} />
        <text
          x={0}
          y={0.5}
          textAnchor="middle"
          dominantBaseline="central"
          fontSize={8.5}
          fontWeight={700}
          fontFamily="Lora, serif"
          fill={INK}
        >
          M
        </text>
      </svg>
    );
  }

  if (item.elementType === 'TF') {
    return (
      <svg width="26" height="18" viewBox="-13 -9 26 18" className="shrink-0" aria-hidden="true">
        <circle cx={-3.5} cy={-1.5} r={4.5} fill="#FFFFFF" stroke={INK} strokeWidth={1.3} strokeDasharray="2.5 1.5" />
        <circle cx={3.5} cy={2} r={5.5} fill="#FFFFFF" stroke={INK} strokeWidth={1.3} strokeDasharray="2.5 1.5" />
      </svg>
    );
  }

  if (item.group === 'electrical') {
    if (item.elementType === 'R') {
      return (
        <svg width="26" height="18" viewBox="-13 -9 26 18" className="shrink-0" aria-hidden="true">
          <line x1={-12} y1={0} x2={-7} y2={0} stroke={INK} strokeWidth={1.4} />
          <rect x={-7} y={-4} width={14} height={8} fill="#FFFFFF" stroke={INK} strokeWidth={1.4} rx={0.8} />
          <line x1={7} y1={0} x2={12} y2={0} stroke={INK} strokeWidth={1.4} />
        </svg>
      );
    }
    if (item.elementType === 'C') {
      return (
        <svg width="26" height="18" viewBox="-13 -9 26 18" className="shrink-0" aria-hidden="true">
          <line x1={-11} y1={0} x2={-2.5} y2={0} stroke={INK} strokeWidth={1.4} />
          <line x1={-2.5} y1={-6} x2={-2.5} y2={6} stroke={INK} strokeWidth={1.7} strokeLinecap="round" />
          <line x1={2.5} y1={-6} x2={2.5} y2={6} stroke={INK} strokeWidth={1.7} strokeLinecap="round" />
          <line x1={2.5} y1={0} x2={11} y2={0} stroke={INK} strokeWidth={1.4} />
        </svg>
      );
    }
    if (item.elementType === 'I') {
      return (
        <svg width="26" height="18" viewBox="-13 -9 26 18" className="shrink-0" aria-hidden="true">
          <path
            d="M -11 1 L -8 1 Q -5.5 -6 -3 1 Q -0.5 -6 2 1 Q 4.5 -6 7 1 L 11 1"
            fill="none"
            stroke={INK}
            strokeWidth={1.4}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    }
    return (
      <svg width="26" height="18" viewBox="-13 -9 26 18" className="shrink-0" aria-hidden="true">
        <circle cx={0} cy={0} r={7.2} fill="#FFFFFF" stroke={INK} strokeWidth={1.4} />
        {item.elementType === 'Se' ? (
          <>
            <line x1={0} y1={-7.2} x2={0} y2={7.2} stroke={INK} strokeWidth={1.1} />
            <text x={-3.5} y={-2} textAnchor="middle" dominantBaseline="central" fontSize={7} fontWeight={700} fill={INK}>
              +
            </text>
          </>
        ) : (
          <polyline
            points="-2.5,2 0,-3.5 2.5,2"
            fill="none"
            stroke={INK}
            strokeWidth={1.3}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
      </svg>
    );
  }

  // Mechanical symbols
  if (item.elementType === 'C') {
    return (
      <svg width="26" height="18" viewBox="-13 -9 26 18" className="shrink-0" aria-hidden="true">
        <path
          d="M -11 0 L -7 0 L -5 -4.5 L -2 4.5 L 1 -4.5 L 4 4.5 L 7 0 L 11 0"
          fill="none"
          stroke={INK}
          strokeWidth={1.4}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (item.elementType === 'R') {
    return (
      <svg width="26" height="18" viewBox="-13 -9 26 18" className="shrink-0" aria-hidden="true">
        <line x1={-11} y1={0} x2={-5} y2={0} stroke={INK} strokeWidth={1.4} />
        <path d="M 4 -4.5 L -5 -4.5 L -5 4.5 L 4 4.5" fill="none" stroke={INK} strokeWidth={1.4} strokeLinecap="round" />
        <line x1={1} y1={-3} x2={1} y2={3} stroke={INK} strokeWidth={1.6} strokeLinecap="round" />
        <line x1={1} y1={0} x2={11} y2={0} stroke={INK} strokeWidth={1.4} />
      </svg>
    );
  }
  if (item.elementType === 'I') {
    return (
      <svg width="26" height="18" viewBox="-13 -9 26 18" className="shrink-0" aria-hidden="true">
        <rect x={-7} y={-5.5} width={14} height={11} rx={1.8} fill="#FFFFFF" stroke={INK} strokeWidth={1.4} />
      </svg>
    );
  }
  return (
    <svg width="26" height="18" viewBox="-13 -9 26 18" className="shrink-0" aria-hidden="true">
      <line x1={-10} y1={0} x2={8} y2={0} stroke={INK} strokeWidth={1.5} strokeLinecap="round" />
      <polyline points="4,-3.5 9,0 4,3.5" fill="none" stroke={INK} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const GROUP_TITLES: Record<LegendDomainGroup, string> = {
  electrical: 'Électrique',
  mechanical: 'Mécanique',
  transducer: 'Couplage',
};

const GROUP_DOT_COLORS: Record<LegendDomainGroup, string> = {
  electrical: 'bg-[#2563EB]',
  mechanical: 'bg-[#D97706]',
  transducer: 'bg-[#1A1A1E]',
};

export function SchematicLegend({ model, onExpandedChange }: SchematicLegendProps) {
  const [expanded, setExpanded] = useState(true);
  const items = useMemo(() => extractSchematicLegend(model), [model]);

  if (items.length === 0) return null;

  const groups: { key: LegendDomainGroup; entries: SchematicLegendItem[] }[] = (
    ['electrical', 'mechanical', 'transducer'] as LegendDomainGroup[]
  )
    .map((key) => ({
      key,
      entries: items.filter((item) => item.group === key),
    }))
    .filter((g) => g.entries.length > 0);

  const toggle = () => {
    const next = !expanded;
    setExpanded(next);
    onExpandedChange?.(next);
  };

  return (
    <section
      aria-label="Légende du schéma"
      className="fixed bottom-[120px] md:bottom-3 left-3 right-3 md:left-auto md:right-4 md:w-[272px] z-20 pointer-events-auto"
    >
      <div className="floating-surface-sm rounded-2xl overflow-hidden">
        <button
          type="button"
          onClick={toggle}
          aria-expanded={expanded}
          className="w-full h-8 px-3 flex items-center justify-between text-[11.5px] font-semibold text-[#1A1A1E] hover:bg-[#F4F3EF]/70 transition-colors cursor-pointer"
        >
          <span>Légende ({items.length})</span>
          {expanded ? (
            <ChevronDown className="w-3.5 h-3.5 text-[#5B5B64]" />
          ) : (
            <ChevronUp className="w-3.5 h-3.5 text-[#5B5B64]" />
          )}
        </button>

        {expanded && (
          <div className="px-2.5 pb-2 pt-1 border-t border-[#18181B]/8 max-h-[186px] md:max-h-[340px] overflow-y-auto space-y-1.5">
            {groups.map((grp) => (
              <div key={grp.key}>
                {groups.length > 1 && (
                  <div className="flex items-center gap-1.5 px-1 pb-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#5B5B64]">
                    <span className={`w-1.5 h-1.5 rounded-full ${GROUP_DOT_COLORS[grp.key]}`} />
                    <span>{GROUP_TITLES[grp.key]}</span>
                  </div>
                )}
                <div className="grid grid-cols-2 md:grid-cols-1 gap-x-2 gap-y-0.5">
                  {grp.entries.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center gap-1.5 px-1 py-0.5 rounded-md text-[11.5px] leading-tight min-w-0"
                    >
                      <LegendGlyph item={item} />
                      <span className="font-serif italic font-semibold text-[#1A1A1E] shrink-0">
                        {item.symbol}
                      </span>
                      <span className="text-[#5B5B64] truncate">
                        · {item.natureLabel}
                        {item.isLoose ? ' (non relié)' : ''}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
