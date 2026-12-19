import { ArrowLeftRight, ArrowUpRight, Check, RotateCw, Trash2, X } from 'lucide-react';
import { canToggleCausalityForBond, canToggleCausalityForNode } from '../bondgraph/causality';
import { formatElementNotation, resolveNodeDomain } from '../bondgraph/schematic';
import {
  BGBond,
  BGModel,
  BGNode,
  CausalityResult,
  ELEMENT_META,
  ELEMENT_NATURE_OPTIONS,
  ViewMode,
} from '../bondgraph/types';

interface InspectorProps {
  model: BGModel;
  selectedNode: BGNode | null;
  selectedBond: BGBond | null;
  causality: CausalityResult;
  viewMode: ViewMode;
  onUpdateNode: (id: string, patch: Partial<BGNode>) => void;
  onDeleteNode: (id: string) => void;
  onStartBondFromNode: (nodeId: string) => void;
  onToggleNodeCausal: (nodeId: string) => void;
  onFlipBondDirection: (bondId: string) => void;
  onToggleBondCausal: (bondId: string) => void;
  onDeleteBond: (bondId: string) => void;
  onClose: () => void;
}

export function Inspector({
  model,
  selectedNode,
  selectedBond,
  causality,
  viewMode,
  onUpdateNode,
  onDeleteNode,
  onStartBondFromNode,
  onToggleNodeCausal,
  onFlipBondDirection,
  onToggleBondCausal,
  onDeleteBond,
  onClose,
}: InspectorProps) {
  if (!selectedNode && !selectedBond) return null;

  if (selectedNode) {
    const meta = ELEMENT_META[selectedNode.type];
    const isJunction = selectedNode.type === '0' || selectedNode.type === '1';
    const natureOptions = ELEMENT_NATURE_OPTIONS[selectedNode.type];
    const currentDomain = resolveNodeDomain(selectedNode);
    const supportsManualCausal =
      selectedNode.type === 'R' || selectedNode.type === 'TF' || selectedNode.type === 'GY';
    const hasIncidentBonds = model.bonds.some(
      (b) => b.from === selectedNode.id || b.to === selectedNode.id
    );
    const canToggleNode =
      supportsManualCausal && canToggleCausalityForNode(model, selectedNode.id);

    return (
      <div
        role="region"
        aria-label="Inspecteur d’élément"
        className="fixed bottom-[72px] md:bottom-auto md:top-[64px] left-3 right-3 md:right-auto md:left-4 z-30 md:w-[252px] floating-surface rounded-2xl p-2.5 md:p-3 animate-pop-in"
      >
        <div className="flex items-center justify-between gap-2 pb-1.5 md:pb-2 border-b border-[#18181B]/10">
          <div className="flex items-baseline gap-2 min-w-0">
            <span className="font-serif font-semibold text-[15px] md:text-[15.5px] text-[#1A1A1E] truncate">
              {formatElementNotation(selectedNode)}
            </span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {viewMode === 'bondgraph' && (
              <div className="flex md:hidden items-center gap-1">
                {canToggleNode && (
                  <button
                    type="button"
                    aria-label="Inverser la causalité"
                    onClick={() => onToggleNodeCausal(selectedNode.id)}
                    className="h-7 px-2 rounded-lg bg-[#F4F3EF] text-[#1A1A1E] text-[12px] font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    <RotateCw className="w-3 h-3" />
                    Causalité
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onStartBondFromNode(selectedNode.id)}
                  className="h-7 px-2 rounded-lg bg-[#2563EB]/10 text-[#1D4ED8] text-[12px] font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <ArrowUpRight className="w-3.5 h-3.5" />
                  Relier
                </button>
                <button
                  type="button"
                  aria-label={`Supprimer ${formatElementNotation(selectedNode)}`}
                  onClick={() => onDeleteNode(selectedNode.id)}
                  className="w-7 h-7 rounded-lg text-[#DC2626] hover:bg-[#DC2626]/10 flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
            <button
              type="button"
              aria-label="Fermer l’inspecteur"
              onClick={onClose}
              className="w-7 h-7 rounded-lg flex items-center justify-center text-[#5B5B64] hover:bg-[#F4F3EF] shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="mt-2 md:mt-2.5 flex flex-col gap-2 md:gap-2.5">
          {natureOptions && (
            <div className="flex flex-col gap-1 md:gap-1.5">
              <span className="hidden md:inline text-[11px] font-medium text-[#5B5B64]">Nature</span>
              <div className="flex flex-row flex-wrap md:flex-col gap-1.5">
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
                      className={`h-8 px-2.5 rounded-lg border text-[12px] font-medium flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap flex-1 md:flex-none justify-center md:justify-start ${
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
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {!isJunction && (
            <label className="flex flex-row md:flex-col items-center md:items-stretch gap-2 md:gap-1">
              <span className="text-[11px] font-medium text-[#5B5B64] whitespace-nowrap shrink-0">
                Symbole ({selectedNode.type} : …)
              </span>
              <input
                type="text"
                value={selectedNode.label}
                maxLength={10}
                placeholder={meta.defaultLabel}
                onChange={(e) => onUpdateNode(selectedNode.id, { label: e.target.value })}
                className="h-8 flex-1 md:flex-none min-w-0 px-2.5 rounded-lg bg-[#F4F3EF]/80 border border-[#18181B]/10 text-[13px] font-mono text-[#1A1A1E] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/40 focus:border-[#2563EB]"
              />
            </label>
          )}

          {isJunction && (
            <p className="text-[12px] text-[#5B5B64] leading-snug">{meta.shortDesc}</p>
          )}

          {viewMode === 'bondgraph' && supportsManualCausal && hasIncidentBonds && (
            canToggleNode ? (
              <button
                type="button"
                onClick={() => onToggleNodeCausal(selectedNode.id)}
                className="hidden md:flex w-full h-9 px-3 rounded-xl bg-[#F4F3EF] hover:bg-[#E9E7E0] text-[#1A1A1E] text-[12.5px] font-medium items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <RotateCw className="w-3.5 h-3.5" />
                Inverser la causalité
              </button>
            ) : (
              <p className="hidden md:block text-[11px] text-[#5B5B64] leading-snug">
                Causalité fixée par C, I ou une source.
              </p>
            )
          )}

          {viewMode === 'bondgraph' && (
            <div className="hidden md:flex items-center gap-1.5 pt-1">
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
  const fromNode = model.nodes.find((n) => n.id === bond.from);
  const toNode = model.nodes.find((n) => n.id === bond.to);
  const causalAt = causality.assigned[bond.id];
  const causalNode = causalAt === 'from' ? fromNode : causalAt === 'to' ? toNode : null;
  const isConflict = causality.conflictBondIds.includes(bond.id);
  const isCausalityEditableTarget =
    fromNode?.type === 'R' ||
    toNode?.type === 'R' ||
    fromNode?.type === 'TF' ||
    toNode?.type === 'TF' ||
    fromNode?.type === 'GY' ||
    toNode?.type === 'GY';
  const canOverride =
    isCausalityEditableTarget && !isConflict && canToggleCausalityForBond(model, bond.id);

  return (
    <div
      role="region"
      aria-label="Inspecteur de liaison"
      className="fixed bottom-[72px] md:bottom-auto md:top-[64px] left-3 right-3 md:right-auto md:left-4 z-30 md:w-[244px] floating-surface rounded-2xl p-2.5 md:p-3 animate-pop-in"
    >
      <div className="flex items-center justify-between gap-2 pb-1.5 md:pb-2 border-b border-[#18181B]/10">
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

      <div className="mt-2 md:mt-2.5 flex flex-col gap-2">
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

        {canOverride ? (
          <button
            type="button"
            onClick={() => onToggleBondCausal(bond.id)}
            className="w-full h-9 px-3 rounded-xl bg-[#2563EB]/10 hover:bg-[#2563EB]/16 text-[#1D4ED8] text-[12.5px] font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <RotateCw className="w-3.5 h-3.5" />
            Inverser le trait causal
          </button>
        ) : isCausalityEditableTarget && !isConflict ? (
          <p className="text-[11px] text-[#5B5B64] text-center leading-snug">
            Causalité fixée par C, I ou une source.
          </p>
        ) : null}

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

