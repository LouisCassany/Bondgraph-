import React, { useState } from 'react';
import { ArrowUpRight, Hand, MousePointer2, Plus, Undo2, X } from 'lucide-react';
import { ELEMENT_META, ELEMENT_ORDER, ElementType, ToolMode } from '../bondgraph/types';

interface ToolbarProps {
  tool: ToolMode;
  onSelectTool: (tool: ToolMode) => void;
  onDragStartElement: (type: ElementType, e: React.DragEvent) => void;
  onQuickAddElement: (type: ElementType) => void;
  canUndo: boolean;
  onUndo: () => void;
}

const ELEMENT_SHORTCUTS: Record<ElementType, string> = {
  Se: '1',
  Sf: '2',
  C: '3',
  I: '4',
  R: '5',
  '0': '6',
  '1': '7',
  TF: '8',
  GY: '9',
};

export function Toolbar({
  tool,
  onSelectTool,
  onDragStartElement,
  onQuickAddElement,
  canUndo,
  onUndo,
}: ToolbarProps) {
  const [mobilePaletteOpen, setMobilePaletteOpen] = useState(false);

  const isElementTool = ELEMENT_ORDER.includes(tool as ElementType);

  return (
    <>
      {/* Bureau : barre d'outils flottante centrée */}
      <div
        role="toolbar"
        aria-label="Outils bond graph"
        className="hidden md:flex items-center gap-0.5 floating-surface rounded-xl p-1 fixed top-3 left-1/2 -translate-x-1/2 z-30"
      >
        <ToolButton
          active={tool === 'select'}
          label="Sélectionner (V)"
          onClick={() => onSelectTool('select')}
        >
          <MousePointer2 className="w-[17px] h-[17px]" strokeWidth={1.85} />
        </ToolButton>
        <ToolButton
          active={tool === 'bond'}
          label="Liaison de puissance (B)"
          onClick={() => onSelectTool('bond')}
        >
          <ArrowUpRight className="w-[18px] h-[18px]" strokeWidth={1.9} />
        </ToolButton>
        <ToolButton
          active={tool === 'pan'}
          label="Déplacer le canevas (H)"
          onClick={() => onSelectTool('pan')}
        >
          <Hand className="w-[17px] h-[17px]" strokeWidth={1.8} />
        </ToolButton>

        <div className="w-px h-6 bg-[#18181B]/10 mx-1" aria-hidden="true" />

        {ELEMENT_ORDER.map((type) => {
          const meta = ELEMENT_META[type];
          const active = tool === type;
          return (
            <button
              key={type}
              type="button"
              draggable
              aria-label={`Placer ${meta.name} (${ELEMENT_SHORTCUTS[type]})`}
              aria-pressed={active}
              title={`${meta.name} — ${meta.shortDesc} (glisser ou cliquer, touche ${ELEMENT_SHORTCUTS[type]})`}
              onClick={() => onSelectTool(active ? 'select' : type)}
              onDragStart={(e) => onDragStartElement(type, e)}
              className={`h-9 min-w-[36px] px-2 rounded-lg flex items-center justify-center font-serif font-semibold text-[14px] transition-all cursor-grab active:cursor-grabbing whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
                active
                  ? 'bg-[#2563EB]/12 text-[#1D4ED8]'
                  : 'text-[#1A1A1E] hover:bg-[#F4F3EF]'
              }`}
            >
              {type}
            </button>
          );
        })}
      </div>

      {/* Mobile : dock inférieur ergonomique */}
      <div className="md:hidden fixed bottom-2.5 left-3 right-3 z-30 flex flex-col items-center gap-2 pointer-events-none">
        {mobilePaletteOpen && (
          <div
            role="group"
            aria-label="Ajouter un élément bond graph"
            className="w-full max-w-md floating-surface rounded-2xl p-2 pointer-events-auto animate-sheet-up"
          >
            <div className="flex items-center justify-between px-1.5 pb-1.5">
              <span className="text-[12px] font-medium text-[#5B5B64]">
                Toucher un élément pour l’ajouter
              </span>
              <button
                type="button"
                aria-label="Fermer la palette"
                onClick={() => setMobilePaletteOpen(false)}
                className="w-7 h-7 flex items-center justify-center rounded-lg text-[#5B5B64] hover:bg-[#F4F3EF]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {ELEMENT_ORDER.map((type) => {
                const meta = ELEMENT_META[type];
                const active = tool === type;
                return (
                  <button
                    key={type}
                    type="button"
                    aria-label={`Ajouter ${meta.name}`}
                    onClick={() => {
                      onQuickAddElement(type);
                      setMobilePaletteOpen(false);
                    }}
                    className={`min-h-[48px] rounded-xl flex flex-col items-center justify-center border transition-colors active:scale-95 ${
                      active
                        ? 'bg-[#2563EB]/12 border-[#2563EB]/40 text-[#1D4ED8]'
                        : 'bg-[#FBFBF9] border-[#18181B]/10 text-[#1A1A1E] active:bg-[#F4F3EF]'
                    }`}
                  >
                    <span className="font-serif font-semibold text-[16px] leading-none">
                      {type}
                    </span>
                    <span className="text-[10px] text-[#5B5B64] mt-1 leading-none">
                      {meta.shortName}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div
          role="toolbar"
          aria-label="Outils mobiles"
          className="floating-surface rounded-2xl p-1 flex items-center justify-between gap-1 pointer-events-auto w-full max-w-[360px]"
        >
          <MobileToolButton
            active={tool === 'select'}
            label="Sélect."
            onClick={() => {
              onSelectTool('select');
              setMobilePaletteOpen(false);
            }}
          >
            <MousePointer2 className="w-[18px] h-[18px]" strokeWidth={1.85} />
          </MobileToolButton>
          <MobileToolButton
            active={tool === 'bond'}
            label="Liaison"
            onClick={() => {
              onSelectTool(tool === 'bond' ? 'select' : 'bond');
              setMobilePaletteOpen(false);
            }}
          >
            <ArrowUpRight className="w-[19px] h-[19px]" strokeWidth={1.9} />
          </MobileToolButton>
          <MobileToolButton
            active={mobilePaletteOpen || isElementTool}
            label="Ajouter"
            onClick={() => setMobilePaletteOpen((v) => !v)}
          >
            <Plus className="w-[19px] h-[19px]" strokeWidth={2} />
          </MobileToolButton>
          <MobileToolButton
            active={tool === 'pan'}
            label="Main"
            onClick={() => {
              onSelectTool(tool === 'pan' ? 'select' : 'pan');
              setMobilePaletteOpen(false);
            }}
          >
            <Hand className="w-[18px] h-[18px]" strokeWidth={1.8} />
          </MobileToolButton>
          <MobileToolButton
            active={false}
            label="Annuler"
            disabled={!canUndo}
            onClick={onUndo}
          >
            <Undo2 className="w-[18px] h-[18px]" strokeWidth={1.8} />
          </MobileToolButton>
        </div>
      </div>
    </>
  );
}

function ToolButton({
  active,
  label,
  onClick,
  children,
}: {
  active: boolean;
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={active}
      title={label}
      onClick={onClick}
      className={`w-9 h-9 rounded-lg flex items-center justify-center transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
        active
          ? 'bg-[#2563EB]/12 text-[#1D4ED8]'
          : 'text-[#1A1A1E] hover:bg-[#F4F3EF]'
      }`}
    >
      {children}
    </button>
  );
}

function MobileToolButton({
  active,
  label,
  disabled,
  onClick,
  children,
}: {
  active: boolean;
  label: string;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      className={`flex-1 min-h-[44px] rounded-xl flex flex-col items-center justify-center gap-0.5 transition-colors active:scale-95 ${
        disabled
          ? 'text-[#1A1A1E]/25 cursor-not-allowed'
          : active
          ? 'bg-[#2563EB]/12 text-[#1D4ED8]'
          : 'text-[#1A1A1E] active:bg-[#F4F3EF]'
      }`}
    >
      {children}
      <span className="text-[10px] font-medium leading-none">{label}</span>
    </button>
  );
}
