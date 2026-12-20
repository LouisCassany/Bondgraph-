import React, { useEffect, useState } from 'react';
import { ArrowUpRight, Hand, Lock, MousePointer2, Plus, Undo2, X } from 'lucide-react';
import { ELEMENT_META, ELEMENT_ORDER, ElementType, ToolMode, ViewMode } from '../bondgraph/types';

interface ToolbarProps {
  tool: ToolMode;
  viewMode: ViewMode;
  isEmpty?: boolean;
  onSelectTool: (tool: ToolMode) => void;
  onDragStartElement: (type: ElementType, e: React.DragEvent) => void;
  onQuickAddElement: (type: ElementType) => void;
  onPaletteOpenChange?: (open: boolean) => void;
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
  viewMode,
  isEmpty = false,
  onSelectTool,
  onDragStartElement,
  onQuickAddElement,
  onPaletteOpenChange,
  canUndo,
  onUndo,
}: ToolbarProps) {
  const [mobilePaletteOpen, setMobilePaletteOpen] = useState(false);
  const isSchematic = viewMode === 'schematic';

  useEffect(() => {
    if (isSchematic) {
      setMobilePaletteOpen(false);
    }
  }, [isSchematic]);

  useEffect(() => {
    onPaletteOpenChange?.(mobilePaletteOpen);
  }, [mobilePaletteOpen, onPaletteOpenChange]);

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
          active={!isSchematic && tool === 'select'}
          disabled={isSchematic}
          label={isSchematic ? 'Sélectionner (verrouillé en vue Schéma)' : 'Sélectionner (V)'}
          onClick={() => onSelectTool('select')}
        >
          <MousePointer2 className="w-[17px] h-[17px]" strokeWidth={1.85} />
        </ToolButton>
        <ToolButton
          active={!isSchematic && tool === 'bond'}
          disabled={isSchematic}
          label={
            isSchematic
              ? 'Liaison de puissance (verrouillée en vue Schéma)'
              : 'Liaison de puissance (B)'
          }
          onClick={() => onSelectTool('bond')}
        >
          <ArrowUpRight className="w-[18px] h-[18px]" strokeWidth={1.9} />
        </ToolButton>
        <ToolButton
          active={isSchematic || tool === 'pan'}
          label="Déplacer le canevas (H)"
          onClick={() => {
            if (!isSchematic) onSelectTool('pan');
          }}
        >
          <Hand className="w-[17px] h-[17px]" strokeWidth={1.8} />
        </ToolButton>

        <div className="w-px h-6 bg-[#18181B]/10 mx-1" aria-hidden="true" />

        <div
          className={`flex items-center gap-0.5 rounded-lg transition-all ${
            isEmpty && !isSchematic && !isElementTool
              ? 'bg-[#2563EB]/[0.08] ring-1 ring-[#2563EB]/35 px-0.5'
              : ''
          }`}
        >
          {ELEMENT_ORDER.map((type) => {
            const meta = ELEMENT_META[type];
            const active = !isSchematic && tool === type;
            return (
              <button
                key={type}
                type="button"
                draggable={!isSchematic}
                disabled={isSchematic}
                aria-label={`Placer ${meta.name} (${ELEMENT_SHORTCUTS[type]})`}
                aria-pressed={active}
                title={
                  isSchematic
                    ? `${meta.name} — Verrouillé en vue Schéma`
                    : `${meta.name} — ${meta.shortDesc} (glisser ou cliquer, touche ${ELEMENT_SHORTCUTS[type]})`
                }
                onClick={() => onSelectTool(active ? 'select' : type)}
                onDragStart={(e) => {
                  if (!isSchematic) onDragStartElement(type, e);
                }}
                className={`h-9 min-w-[36px] px-2 rounded-lg flex items-center justify-center font-serif font-semibold text-[14px] transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
                  isSchematic
                    ? 'text-[#1A1A1E]/25 cursor-not-allowed'
                    : active
                    ? 'bg-[#2563EB]/12 text-[#1D4ED8] cursor-grab active:cursor-grabbing'
                    : isEmpty
                    ? 'text-[#1D4ED8] hover:bg-[#2563EB]/15 cursor-grab active:cursor-grabbing'
                    : 'text-[#1A1A1E] hover:bg-[#F4F3EF] cursor-grab active:cursor-grabbing'
                }`}
              >
                {type}
              </button>
            );
          })}
        </div>
      </div>

      {/* Mobile : dock inférieur ergonomique (reste visible en vue Schéma avec outils d'édition verrouillés) */}
      <div className="md:hidden fixed bottom-2.5 left-3 right-3 z-30 flex flex-col items-center gap-1.5 pointer-events-none">
        {!isSchematic && mobilePaletteOpen && (
          <div
            role="group"
            aria-label="Ajouter un élément bond graph"
            className="w-full max-w-[380px] floating-surface rounded-2xl p-1.5 pointer-events-auto animate-sheet-up flex items-center gap-1"
          >
            <div className="flex items-center justify-between gap-1 overflow-x-auto flex-1 min-w-0">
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
                    className={`h-9 min-w-[32px] flex-1 px-1 rounded-lg flex items-center justify-center border transition-colors active:scale-95 shrink-0 ${
                      active
                        ? 'bg-[#2563EB]/12 border-[#2563EB]/40 text-[#1D4ED8]'
                        : 'bg-[#FBFBF9] border-[#18181B]/10 text-[#1A1A1E] active:bg-[#F4F3EF]'
                    }`}
                  >
                    <span className="font-serif font-semibold text-[13px] leading-none">
                      {type}
                    </span>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              aria-label="Fermer la palette"
              onClick={() => setMobilePaletteOpen(false)}
              className="w-7 h-9 shrink-0 flex items-center justify-center rounded-lg text-[#5B5B64] active:bg-[#F4F3EF]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <div
          role="toolbar"
          aria-label="Outils mobiles"
          className="floating-surface rounded-2xl p-1 flex items-center justify-between gap-1 pointer-events-auto w-full max-w-[360px]"
        >
          <MobileToolButton
            active={!isSchematic && !mobilePaletteOpen && tool === 'select'}
            disabled={isSchematic}
            locked={isSchematic}
            label="Sélect."
            onClick={() => {
              onSelectTool('select');
              setMobilePaletteOpen(false);
            }}
          >
            <MousePointer2 className="w-[18px] h-[18px]" strokeWidth={1.85} />
          </MobileToolButton>
          <MobileToolButton
            active={!isSchematic && !mobilePaletteOpen && tool === 'bond'}
            disabled={isSchematic}
            locked={isSchematic}
            label="Liaison"
            onClick={() => {
              onSelectTool(mobilePaletteOpen ? 'bond' : tool === 'bond' ? 'select' : 'bond');
              setMobilePaletteOpen(false);
            }}
          >
            <ArrowUpRight className="w-[19px] h-[19px]" strokeWidth={1.9} />
          </MobileToolButton>
          <MobileToolButton
            active={!isSchematic && (mobilePaletteOpen || isElementTool)}
            disabled={isSchematic}
            locked={isSchematic}
            highlighted={isEmpty && !isSchematic && !mobilePaletteOpen && !isElementTool}
            label="Ajouter"
            onClick={() => setMobilePaletteOpen((v) => !v)}
          >
            <Plus className="w-[19px] h-[19px]" strokeWidth={2} />
          </MobileToolButton>
          <MobileToolButton
            active={isSchematic || (!mobilePaletteOpen && tool === 'pan')}
            label="Main"
            onClick={() => {
              if (!isSchematic) {
                onSelectTool(mobilePaletteOpen ? 'pan' : tool === 'pan' ? 'select' : 'pan');
                setMobilePaletteOpen(false);
              }
            }}
          >
            <Hand className="w-[18px] h-[18px]" strokeWidth={1.8} />
          </MobileToolButton>
          <MobileToolButton
            active={false}
            label="Annuler"
            disabled={isSchematic || !canUndo}
            locked={isSchematic}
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
  disabled,
  label,
  onClick,
  children,
}: {
  active: boolean;
  disabled?: boolean;
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      title={label}
      onClick={onClick}
      className={`w-9 h-9 rounded-lg flex items-center justify-center transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
        disabled
          ? 'text-[#1A1A1E]/25 cursor-not-allowed'
          : active
          ? 'bg-[#2563EB]/12 text-[#1D4ED8] cursor-pointer'
          : 'text-[#1A1A1E] hover:bg-[#F4F3EF] cursor-pointer'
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
  locked,
  highlighted,
  onClick,
  children,
}: {
  active: boolean;
  label: string;
  disabled?: boolean;
  locked?: boolean;
  highlighted?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={locked ? `${label} (verrouillé)` : label}
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      className={`relative flex-1 min-h-[44px] rounded-xl flex flex-col items-center justify-center gap-0.5 transition-all ${
        disabled
          ? 'text-[#1A1A1E]/25 cursor-not-allowed'
          : highlighted
          ? 'bg-[#2563EB] text-white shadow-sm ring-4 ring-[#2563EB]/20 active:scale-95'
          : active
          ? 'bg-[#2563EB]/12 text-[#1D4ED8] active:scale-95'
          : 'text-[#1A1A1E] active:bg-[#F4F3EF] active:scale-95'
      }`}
    >
      {children}
      {locked && (
        <Lock className="w-2.5 h-2.5 absolute top-1.5 right-2 text-[#1A1A1E]/35" aria-hidden="true" />
      )}
      <span className="text-[10px] font-medium leading-none">{label}</span>
    </button>
  );
}
