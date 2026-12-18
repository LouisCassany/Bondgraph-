import { ArrowLeftRight, ArrowUpRight, Check, RotateCw, Trash2, X } from 'lucide-react';
import { formatElementNotation, resolveNodeDomain } from '../bondgraph/schematic';
import {
  BGBond,
  BGNode,
  CausalityResult,
  ELEMENT_META,
  ELEMENT_NATURE_OPTIONS,
  ViewMode,
} from '../bondgraph/types';

interface InspectorProps {
  selectedNode: BGNode | null;
  selectedBond: BGBond | null;
  nodes: BGNode[];
  causality: CausalityResult;
  viewMode: ViewMode;
  onUpdateNode: (id: string, patch: Partial<BGNode>) => void;
  onDeleteNode: (id: string) => void;
  onStartBondFromNode: (nodeId: string) => void;
  onFlipBondDirection: (bondId: string) => void;
  onToggleBondCausal: (bondId: string) => void;
  onDeleteBond: (bondId: string) => void;
  onClose: () => void;
}

export function Inspector({
  selectedNode,
  selectedBond,
  nodes,
  causality,
  viewMode,
  onUpdateNode,
  onDeleteNode,
  onStartBondFromNode,
  onFlipBondDirection,
  onToggleBondCausal,
  onDeleteBond,
  onClose,
}: InspectorProps) {
  if (!selectedNode && !selectedBond) return null;

  if (selectedNode) {
    const meta = ELEMENT_META[selectedNode.type];
    const storCaus = causality.storage[selectedNode.id];
    const isJunction = selectedNode.type === '0' || selectedNode.type === '1';
    const natureOptions = ELEMENT_NATURE_OPTIONS[selectedNode.type];
    const currentDomain = resolveNodeDomain(selectedNode);

    return (
      <div
        role="region"
        aria-label="Inspecteur d’élément"
        className="fixed bottom-[76px] md:bottom-auto md:top-[64px] left-3 right-3 md:right-auto md:left-4 z-30 md:w-[252px] floating-surface rounded-2xl p-3 animate-pop-in"
      >
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#18181B]/10">
          <div className="flex items-baseline gap-2 min-w-0">
            <span className="font-serif font-semibold text-[15.5px] text-[#1A1A1E] truncate">
              {formatElementNotation(selectedNode)}
            </span>
          </div>
          <button
            type="button"
            aria-label="Fermer l’inspecteur"
            onClick={onClose}
            className="w-7 h-7 rounded-lg flex items-center justify-center text-[#5B5B64] hover:bg-[#F4F3EF] shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="mt-2.5 flex flex-col gap-2.5">
          {natureOptions && (
            <div className="flex flex-col gap-1.5">
              <span className="text-[11px] font-medium text-[#5B5B64]">Nature</span>
              <div className="grid grid-cols-2 gap-1.5">
                {natureOptions.map((opt) => {
                  const checked = currentDomain === opt.domain;
                  const otherOpt = natureOptions.find((o) => o.domain !== opt.domain);
                  return (
                    <button
                      key={opt.domain}
                      type="button"
                      role="checkbox"
                      aria-checked={checked}
                      onClick={() => {
                        if (checked) return;
                        const curLbl = selectedNode.label.trim();
                        const shouldUpdateLabel =
                          !curLbl ||
                          curLbl === otherOpt?.defaultSymbol ||
                          curLbl === meta.defaultLabel;
                        onUpdateNode(selectedNode.id, {
                          domain: opt.domain,
                          ...(shouldUpdateLabel ? { label: opt.defaultSymbol } : {}),
                          unit: opt.defaultUnit,
                        });
                      }}
                      className={`h-8 px-2 rounded-lg border text-[12px] font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                        checked
                          ? 'bg-[#2563EB]/10 border-[#2563EB]/40 text-[#1D4ED8]'
                          : 'bg-[#FBFBF9] border-[#18181B]/12 text-[#5B5B64] hover:text-[#1A1A1E] hover:bg-[#F4F3EF]'
                      }`}
                    >
                      <span
                        className={`w-3.5 h-3.5 rounded-[4px] border flex items-center justify-center shrink-0 transition-colors ${
                          checked
                            ? 'bg-[#2563EB] border-[#2563EB] text-white'
                            : 'bg-white border-[#18181B]/25'
                        }`}
                      >
                        {checked && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                      </span>
                      <span className="truncate">{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {!isJunction && (
            <div className="grid grid-cols-2 md:grid-cols-1 gap-2">
              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-medium text-[#5B5B64]">
                  Symbole ({selectedNode.type} : …)
                </span>
                <input
                  type="text"
                  value={selectedNode.label}
                  maxLength={10}
                  placeholder={meta.defaultLabel}
                  onChange={(e) => onUpdateNode(selectedNode.id, { label: e.target.value })}
                  className="h-8 px-2.5 rounded-lg bg-[#F4F3EF]/80 border border-[#18181B]/10 text-[13px] font-mono text-[#1A1A1E] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/40 focus:border-[#2563EB]"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-medium text-[#5B5B64]">
                  {meta.paramName}
                  {selectedNode.unit ? ` (${selectedNode.unit})` : ''}
                </span>
                <input
                  type="number"
                  step="any"
                  value={Number.isFinite(selectedNode.value) ? selectedNode.value : ''}
                  onChange={(e) => {
                    const v = parseFloat(e.target.value);
                    onUpdateNode(selectedNode.id, { value: Number.isFinite(v) ? v : 0 });
                  }}
                  className="h-8 px-2.5 rounded-lg bg-[#F4F3EF]/80 border border-[#18181B]/10 text-[13px] font-mono tabular-nums text-[#1A1A1E] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/40 focus:border-[#2563EB]"
                />
              </label>
            </div>
          )}

          {isJunction && (
            <p className="text-[12px] text-[#5B5B64] leading-snug">{meta.shortDesc}</p>
          )}

          {meta.isStorage && storCaus && storCaus !== 'unassigned' && (
            <div className="text-[11.5px] text-[#5B5B64] flex items-center justify-between">
              <span>Causalité</span>
              <span
                className={`font-medium ${
                  storCaus === 'integral' ? 'text-[#15803D]' : 'text-[#B45309]'
                }`}
              >
                {storCaus === 'integral' ? 'Intégrale' : 'Dérivée'}
              </span>
            </div>
          )}

          {viewMode === 'bondgraph' && (
            <div className="flex items-center gap-1.5 pt-1">
              <button
                type="button"
                onClick={() => onStartBondFromNode(selectedNode.id)}
                className="flex-1 h-9 px-2.5 rounded-xl bg-[#2563EB]/10 text-[#1D4ED8] hover:bg-[#2563EB]/16 text-[12.5px] font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <ArrowUpRight className="w-3.5 h-3.5" />
                Connecter
              </button>
              <button
                type="button"
                aria-label={`Supprimer ${formatElementNotation(selectedNode)}`}
                onClick={() => onDeleteNode(selectedNode.id)}
                className="h-9 w-9 rounded-xl text-[#DC2626] hover:bg-[#DC2626]/10 flex items-center justify-center transition-colors shrink-0 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  // Inspecteur de liaison
  const bond = selectedBond!;
  const fromNode = nodes.find((n) => n.id === bond.from);
  const toNode = nodes.find((n) => n.id === bond.to);
  const causalAt = causality.assigned[bond.id];
  const causalNode = causalAt === 'from' ? fromNode : causalAt === 'to' ? toNode : null;
  const isConflict = causality.conflictBondIds.includes(bond.id);
  const canOverride =
    (fromNode?.type === 'R' ||
      toNode?.type === 'R' ||
      fromNode?.type === 'TF' ||
      toNode?.type === 'TF' ||
      fromNode?.type === 'GY' ||
      toNode?.type === 'GY') &&
    !isConflict;

  return (
    <div
      role="region"
      aria-label="Inspecteur de liaison"
      className="fixed bottom-[76px] md:bottom-auto md:top-[64px] left-3 right-3 md:right-auto md:left-4 z-30 md:w-[244px] floating-surface rounded-2xl p-3 animate-pop-in"
    >
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#18181B]/10">
        <div className="flex items-baseline gap-2">
          <span className="font-mono font-semibold text-[14px] text-[#1A1A1E]">
            Liaison {bond.index}
          </span>
          <span className="text-[12px] text-[#5B5B64] font-serif">
            {fromNode?.type ?? '?'} → {toNode?.type ?? '?'}
          </span>
        </div>
        <button
          type="button"
          aria-label="Fermer l’inspecteur"
          onClick={onClose}
          className="w-7 h-7 rounded-lg flex items-center justify-center text-[#5B5B64] hover:bg-[#F4F3EF] shrink-0 cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="mt-2.5 flex flex-col gap-2">
        <div className="text-[12px] text-[#5B5B64] flex items-center justify-between">
          <span>Trait causal</span>
          <span className={`font-medium ${isConflict ? 'text-[#DC2626]' : 'text-[#1D4ED8]'}`}>
            {isConflict ? 'Conflit' : causalNode ? `Côté ${causalNode.type}` : 'Non affecté'}
          </span>
        </div>

        <button
          type="button"
          onClick={() => onFlipBondDirection(bond.id)}
          className="w-full h-9 px-3 rounded-xl bg-[#F4F3EF] hover:bg-[#E9E7E0] text-[#1A1A1E] text-[12.5px] font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
        >
          <ArrowLeftRight className="w-3.5 h-3.5" />
          Inverser la flèche
        </button>

        {canOverride && (
          <button
            type="button"
            onClick={() => onToggleBondCausal(bond.id)}
            className="w-full h-9 px-3 rounded-xl bg-[#2563EB]/10 hover:bg-[#2563EB]/16 text-[#1D4ED8] text-[12.5px] font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <RotateCw className="w-3.5 h-3.5" />
            Inverser le trait causal
          </button>
        )}

        <button
          type="button"
          onClick={() => onDeleteBond(bond.id)}
          className="w-full h-9 px-3 rounded-xl text-[#DC2626] hover:bg-[#DC2626]/10 text-[12.5px] font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
        >
          <Trash2 className="w-3.5 h-3.5" />
          Supprimer la liaison
        </button>
      </div>
    </div>
  );
}
