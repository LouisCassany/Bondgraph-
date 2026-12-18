import { useEffect, useRef } from 'react';
import { Download, Eye, Grid3X3, Trash2, Upload } from 'lucide-react';
import { PRESETS } from '../bondgraph/presets';

interface MenuPopoverProps {
  open: boolean;
  onClose: () => void;
  activePresetId: string | null;
  snapToGrid: boolean;
  showValues: boolean;
  onLoadPreset: (presetId: string) => void;
  onToggleSnap: () => void;
  onToggleShowValues: () => void;
  onExportSvg: () => void;
  onExportJson: () => void;
  onImportJson: (file: File) => void;
  onClear: () => void;
}

export function MenuPopover({
  open,
  onClose,
  activePresetId,
  snapToGrid,
  showValues,
  onLoadPreset,
  onToggleSnap,
  onToggleShowValues,
  onExportSvg,
  onExportJson,
  onImportJson,
  onClear,
}: MenuPopoverProps) {
  const ref = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <>
      <div
        aria-hidden="true"
        data-testid="menu-backdrop"
        className="fixed inset-0 z-40"
        onPointerDown={(e) => {
          e.stopPropagation();
          onClose();
        }}
      />
      <div
        ref={ref}
        role="menu"
        aria-label="Menu principal"
        className="fixed top-14 left-3 md:left-4 z-50 w-68 floating-surface rounded-2xl p-2 animate-pop-in max-h-[calc(100vh-5rem)] overflow-y-auto no-scrollbar"
      >
      <div className="px-2.5 pt-1.5 pb-1 text-[11px] font-medium text-[#5B5B64]">
        Exemples
      </div>
      <div className="flex flex-col gap-0.5">
        {PRESETS.map((p) => {
          const active = activePresetId === p.id;
          return (
            <button
              key={p.id}
              type="button"
              role="menuitem"
              onClick={() => {
                onLoadPreset(p.id);
                onClose();
              }}
              className={`w-full text-left px-2.5 py-2 rounded-lg transition-colors flex flex-col cursor-pointer ${
                active
                  ? 'bg-[#2563EB]/10 text-[#1D4ED8]'
                  : 'text-[#1A1A1E] hover:bg-[#F4F3EF]'
              }`}
            >
              <span className="text-[13px] font-medium leading-tight">{p.name}</span>
              <span className="text-[11px] text-[#5B5B64] leading-snug mt-0.5">
                {p.description}
              </span>
            </button>
          );
        })}
      </div>

      <div className="my-2 border-t border-[#18181B]/10" />

      <div className="px-2.5 pb-1 text-[11px] font-medium text-[#5B5B64]">Affichage</div>
      <button
        type="button"
        role="menuitemcheckbox"
        aria-checked={snapToGrid}
        onClick={onToggleSnap}
        className="w-full px-2.5 py-2 rounded-lg text-[13px] flex items-center justify-between hover:bg-[#F4F3EF] transition-colors cursor-pointer"
      >
        <span className="flex items-center gap-2 text-[#1A1A1E]">
          <Grid3X3 className="w-4 h-4 text-[#5B5B64]" />
          Grille magnétique
        </span>
        <span className={`text-[11px] font-mono ${snapToGrid ? 'text-[#2563EB]' : 'text-[#5B5B64]'}`}>
          {snapToGrid ? 'Oui' : 'Non'}
        </span>
      </button>
      <button
        type="button"
        role="menuitemcheckbox"
        aria-checked={showValues}
        onClick={onToggleShowValues}
        className="w-full px-2.5 py-2 rounded-lg text-[13px] flex items-center justify-between hover:bg-[#F4F3EF] transition-colors cursor-pointer"
      >
        <span className="flex items-center gap-2 text-[#1A1A1E]">
          <Eye className="w-4 h-4 text-[#5B5B64]" />
          Valeurs numériques
        </span>
        <span className={`text-[11px] font-mono ${showValues ? 'text-[#2563EB]' : 'text-[#5B5B64]'}`}>
          {showValues ? 'Oui' : 'Non'}
        </span>
      </button>

      <div className="my-2 border-t border-[#18181B]/10" />

      <div className="px-2.5 pb-1 text-[11px] font-medium text-[#5B5B64]">Fichier</div>
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onExportSvg();
          onClose();
        }}
        className="w-full px-2.5 py-2 rounded-lg text-[13px] flex items-center gap-2 text-[#1A1A1E] hover:bg-[#F4F3EF] transition-colors cursor-pointer"
      >
        <Download className="w-4 h-4 text-[#5B5B64]" />
        Exporter en SVG
      </button>
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onExportJson();
          onClose();
        }}
        className="w-full px-2.5 py-2 rounded-lg text-[13px] flex items-center gap-2 text-[#1A1A1E] hover:bg-[#F4F3EF] transition-colors cursor-pointer"
      >
        <Download className="w-4 h-4 text-[#5B5B64]" />
        Enregistrer (JSON)
      </button>
      <button
        type="button"
        role="menuitem"
        onClick={() => fileRef.current?.click()}
        className="w-full px-2.5 py-2 rounded-lg text-[13px] flex items-center gap-2 text-[#1A1A1E] hover:bg-[#F4F3EF] transition-colors cursor-pointer"
      >
        <Upload className="w-4 h-4 text-[#5B5B64]" />
        Ouvrir (JSON)
      </button>
      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) {
            onImportJson(f);
            onClose();
          }
          e.target.value = '';
        }}
      />

      <div className="my-2 border-t border-[#18181B]/10" />

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onClear();
          onClose();
        }}
        className="w-full px-2.5 py-2 rounded-lg text-[13px] flex items-center gap-2 text-[#DC2626] hover:bg-[#DC2626]/8 transition-colors cursor-pointer"
      >
        <Trash2 className="w-4 h-4" />
        Effacer le canevas
      </button>
      </div>
    </>
  );
}
