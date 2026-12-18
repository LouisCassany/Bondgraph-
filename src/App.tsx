import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Minus, Plus, Redo2, Undo2 } from 'lucide-react';
import { assignCausality } from './bondgraph/causality';
import { cloneModel, PRESETS } from './bondgraph/presets';
import { resolveSchematicDomain } from './bondgraph/schematic';
import {
  BGModel,
  BGNode,
  ELEMENT_META,
  ELEMENT_NATURE_OPTIONS,
  ELEMENT_ORDER,
  ElementType,
  ToolMode,
  ViewMode,
} from './bondgraph/types';
import { Canvas, ViewTransform } from './components/Canvas';
import { FitToScreenIcon, MenuIcon } from './components/Icons';
import { Inspector } from './components/Inspector';
import { MenuPopover } from './components/MenuPopover';
import { SchematicView } from './components/SchematicView';
import { Toolbar } from './components/Toolbar';

const STORAGE_KEY = 'bondline-model-v4';
const PREFS_KEY = 'bondline-prefs-v2';

interface HistoryState {
  past: BGModel[];
  present: BGModel;
  future: BGModel[];
}

function loadInitialModel(): { model: BGModel; presetId: string | null } {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as BGModel;
      if (parsed && Array.isArray(parsed.nodes) && Array.isArray(parsed.bonds)) {
        const match = PRESETS.find((p) => p.name === parsed.name);
        return {
          model: parsed,
          presetId: match?.id ?? null,
        };
      }
    }
  } catch {
    // Retour à l'exemple par défaut
  }
  return {
    model: cloneModel(PRESETS[0].model),
    presetId: PRESETS[0].id,
  };
}

function loadPrefs(): { snapToGrid: boolean; showValues: boolean } {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (raw) {
      const p = JSON.parse(raw) as Record<string, unknown>;
      return {
        snapToGrid: typeof p.snapToGrid === 'boolean' ? p.snapToGrid : true,
        showValues: typeof p.showValues === 'boolean' ? p.showValues : false,
      };
    }
  } catch {
    // Ignorer
  }
  return { snapToGrid: true, showValues: false };
}

let idCounter = Date.now();
function nextId(prefix: string): string {
  idCounter += 1;
  return `${prefix}_${idCounter.toString(36)}`;
}

export default function App() {
  const initial = useMemo(() => loadInitialModel(), []);
  const initialPrefs = useMemo(() => loadPrefs(), []);

  const [history, setHistory] = useState<HistoryState>({
    past: [],
    present: initial.model,
    future: [],
  });
  const [activePresetId, setActivePresetId] = useState<string | null>(initial.presetId);
  const [viewMode, setViewMode] = useState<ViewMode>('bondgraph');
  const [tool, setTool] = useState<ToolMode>('select');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedBondId, setSelectedBondId] = useState<string | null>(null);
  const [pendingBondFromId, setPendingBondFromId] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [snapToGrid, setSnapToGrid] = useState(initialPrefs.snapToGrid);
  const [showValues, setShowValues] = useState(initialPrefs.showValues);
  const [view, setView] = useState<ViewTransform>({ x: 0, y: 0, scale: 1 });
  const [toast, setToast] = useState<string | null>(null);

  const bgSvgRef = useRef<SVGSVGElement | null>(null);
  const schSvgRef = useRef<SVGSVGElement | null>(null);
  const preDragModelRef = useRef<BGModel | null>(null);

  const model = history.present;
  const causality = useMemo(() => assignCausality(model), [model]);
  const schematicDomain = useMemo(() => resolveSchematicDomain(model), [model]);
  const modelRef = useRef(model);
  modelRef.current = model;

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(model));
    } catch {
      // Ignorer
    }
  }, [model]);

  useEffect(() => {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify({ snapToGrid, showValues }));
    } catch {
      // Ignorer
    }
  }, [snapToGrid, showValues]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2000);
  }, []);

  const commitModel = useCallback((updater: (prev: BGModel) => BGModel) => {
    setHistory((h) => {
      const next = updater(h.present);
      if (next === h.present) return h;
      return {
        past: [...h.past.slice(-49), h.present],
        present: next,
        future: [],
      };
    });
  }, []);

  const handleUndo = useCallback(() => {
    setHistory((h) => {
      if (h.past.length === 0) return h;
      const previous = h.past[h.past.length - 1];
      return {
        past: h.past.slice(0, -1),
        present: previous,
        future: [h.present, ...h.future.slice(0, 49)],
      };
    });
    setSelectedNodeId(null);
    setSelectedBondId(null);
    setPendingBondFromId(null);
  }, []);

  const handleRedo = useCallback(() => {
    setHistory((h) => {
      if (h.future.length === 0) return h;
      const next = h.future[0];
      return {
        past: [...h.past.slice(-49), h.present],
        present: next,
        future: h.future.slice(1),
      };
    });
    setSelectedNodeId(null);
    setSelectedBondId(null);
    setPendingBondFromId(null);
  }, []);

  const fitViewToModel = useCallback((target: BGModel) => {
    if (target.nodes.length === 0) {
      setView({ x: 0, y: 0, scale: 1 });
      return;
    }
    const isMobile = window.innerWidth < 768;
    const availW = isMobile ? window.innerWidth - 48 : window.innerWidth - 140;
    const availH = isMobile ? window.innerHeight - 190 : window.innerHeight - 180;

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const n of target.nodes) {
      minX = Math.min(minX, n.x - 56);
      maxX = Math.max(maxX, n.x + 56);
      minY = Math.min(minY, n.y - 40);
      maxY = Math.max(maxY, n.y + 40);
    }
    const bw = Math.max(maxX - minX, 120);
    const bh = Math.max(maxY - minY, 120);
    const scale = Math.max(0.45, Math.min(1.15, Math.min(availW / bw, availH / bh)));
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    setView({
      scale: Number(scale.toFixed(2)),
      x: -cx * scale,
      y: -cy * scale,
    });
  }, []);

  useEffect(() => {
    fitViewToModel(initial.model);
    let wasMobile = window.innerWidth < 768;
    const onResize = () => {
      const isMobile = window.innerWidth < 768;
      if (isMobile !== wasMobile) {
        wasMobile = isMobile;
        fitViewToModel(modelRef.current);
      }
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleLoadPreset = useCallback(
    (presetId: string) => {
      const preset = PRESETS.find((p) => p.id === presetId);
      if (!preset) return;
      const cloned = cloneModel(preset.model);
      commitModel(() => cloned);
      setActivePresetId(preset.id);
      setSelectedNodeId(null);
      setSelectedBondId(null);
      setPendingBondFromId(null);
      setTool('select');
      fitViewToModel(cloned);
    },
    [commitModel, fitViewToModel]
  );

  const handlePlaceElement = useCallback(
    (type: ElementType, x: number, y: number) => {
      const meta = ELEMENT_META[type];
      const existingCount = model.nodes.filter((n) => n.type === type).length;
      const label =
        meta.isJunction
          ? type
          : existingCount === 0
          ? meta.defaultLabel
          : `${meta.defaultLabel}${existingCount + 1}`;
      const natureOpts = ELEMENT_NATURE_OPTIONS[type];
      const defaultOpt = natureOpts?.[0];
      const node: BGNode = {
        id: nextId(type.toLowerCase()),
        type,
        ...(defaultOpt ? { domain: defaultOpt.domain } : {}),
        label,
        x,
        y,
        value: meta.defaultValue,
        unit: defaultOpt?.defaultUnit ?? meta.defaultUnit,
      };
      commitModel((prev) => ({
        ...prev,
        nodes: [...prev.nodes, node],
      }));
      setActivePresetId(null);
      setSelectedNodeId(node.id);
      setSelectedBondId(null);
      setTool('select');
    },
    [commitModel, model.nodes]
  );

  const handleQuickAddElement = useCallback(
    (type: ElementType) => {
      const jitter = (model.nodes.length % 5) * 24 - 48;
      const wx = Math.round((-view.x / view.scale + jitter) / 20) * 20;
      const wy =
        Math.round((-view.y / view.scale + (model.nodes.length % 2 === 0 ? -20 : 40)) / 20) * 20;
      handlePlaceElement(type, wx, wy);
    },
    [handlePlaceElement, model.nodes.length, view]
  );

  const handleMoveNode = useCallback(
    (id: string, x: number, y: number, commit: boolean) => {
      if (!commit) {
        if (!preDragModelRef.current) {
          preDragModelRef.current = model;
        }
        setHistory((h) => ({
          ...h,
          present: {
            ...h.present,
            nodes: h.present.nodes.map((n) => (n.id === id ? { ...n, x, y } : n)),
          },
        }));
      } else {
        const before = preDragModelRef.current;
        preDragModelRef.current = null;
        setHistory((h) => {
          const updated: BGModel = {
            ...h.present,
            nodes: h.present.nodes.map((n) => (n.id === id ? { ...n, x, y } : n)),
          };
          if (!before) return { ...h, present: updated };
          return {
            past: [...h.past.slice(-49), before],
            present: updated,
            future: [],
          };
        });
      }
    },
    [model]
  );

  const handleCreateBond = useCallback(
    (fromId: string, toId: string) => {
      if (fromId === toId) return;
      const duplicate = model.bonds.some(
        (b) => (b.from === fromId && b.to === toId) || (b.from === toId && b.to === fromId)
      );
      if (duplicate) {
        showToast('Ces éléments sont déjà reliés');
        return;
      }
      const maxIndex = model.bonds.reduce((m, b) => Math.max(m, b.index), 0);
      const bond = {
        id: nextId('b'),
        index: maxIndex + 1,
        from: fromId,
        to: toId,
      };
      commitModel((prev) => ({
        ...prev,
        bonds: [...prev.bonds, bond],
      }));
      setActivePresetId(null);
      setSelectedBondId(bond.id);
      setSelectedNodeId(null);
    },
    [commitModel, model.bonds, showToast]
  );

  const handleUpdateNode = useCallback(
    (id: string, patch: Partial<BGNode>) => {
      commitModel((prev) => ({
        ...prev,
        nodes: prev.nodes.map((n) => (n.id === id ? { ...n, ...patch } : n)),
      }));
    },
    [commitModel]
  );

  const handleDeleteNode = useCallback(
    (id: string) => {
      commitModel((prev) => {
        const remainingBonds = prev.bonds
          .filter((b) => b.from !== id && b.to !== id)
          .sort((a, b) => a.index - b.index)
          .map((b, i) => ({ ...b, index: i + 1 }));
        return {
          ...prev,
          nodes: prev.nodes.filter((n) => n.id !== id),
          bonds: remainingBonds,
        };
      });
      setSelectedNodeId(null);
      setPendingBondFromId((cur) => (cur === id ? null : cur));
    },
    [commitModel]
  );

  const handleDeleteBond = useCallback(
    (bondId: string) => {
      commitModel((prev) => {
        const remainingBonds = prev.bonds
          .filter((b) => b.id !== bondId)
          .sort((a, b) => a.index - b.index)
          .map((b, i) => ({ ...b, index: i + 1 }));
        return { ...prev, bonds: remainingBonds };
      });
      setSelectedBondId(null);
    },
    [commitModel]
  );

  const handleFlipBondDirection = useCallback(
    (bondId: string) => {
      commitModel((prev) => ({
        ...prev,
        bonds: prev.bonds.map((b) =>
          b.id === bondId
            ? {
                ...b,
                from: b.to,
                to: b.from,
                manualCausal:
                  b.manualCausal === 'from'
                    ? 'to'
                    : b.manualCausal === 'to'
                    ? 'from'
                    : undefined,
              }
            : b
        ),
      }));
    },
    [commitModel]
  );

  const handleToggleBondCausal = useCallback(
    (bondId: string) => {
      const currentAssigned = causality.assigned[bondId];
      const nextEnd = currentAssigned === 'to' ? 'from' : 'to';
      commitModel((prev) => ({
        ...prev,
        bonds: prev.bonds.map((b) =>
          b.id === bondId ? { ...b, manualCausal: nextEnd } : b
        ),
      }));
    },
    [commitModel, causality.assigned]
  );

  const handleClear = useCallback(() => {
    commitModel(() => ({ name: 'Sans titre', nodes: [], bonds: [] }));
    setActivePresetId(null);
    setSelectedNodeId(null);
    setSelectedBondId(null);
    setPendingBondFromId(null);
    setView({ x: 0, y: 0, scale: 1 });
  }, [commitModel]);

  const handleExportSvg = useCallback(() => {
    const svgEl = viewMode === 'schematic' ? schSvgRef.current : bgSvgRef.current;
    if (!svgEl || model.nodes.length === 0) {
      showToast('Rien à exporter');
      return;
    }
    const clone = svgEl.cloneNode(true) as SVGSVGElement;
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    clone.style.background = '#FBFBF9';

    if (viewMode === 'bondgraph') {
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      for (const n of model.nodes) {
        minX = Math.min(minX, n.x - 80);
        maxX = Math.max(maxX, n.x + 80);
        minY = Math.min(minY, n.y - 55);
        maxY = Math.max(maxY, n.y + 60);
      }
      clone.setAttribute('viewBox', `${minX} ${minY} ${maxX - minX} ${maxY - minY}`);
      clone.setAttribute('width', String(Math.ceil(maxX - minX)));
      clone.setAttribute('height', String(Math.ceil(maxY - minY)));
      const g = clone.querySelector('g');
      if (g) g.removeAttribute('transform');
    }

    const serializer = new XMLSerializer();
    const str = serializer.serializeToString(clone);
    const blob = new Blob([str], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const suffix = viewMode === 'schematic' ? `schema-${schematicDomain}` : 'bondgraph';
    a.download = `${model.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'modele'}-${suffix}.svg`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('SVG exporté');
  }, [model, schematicDomain, showToast, viewMode]);

  const handleExportJson = useCallback(() => {
    const blob = new Blob([JSON.stringify(model, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${model.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'bond-graph'}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Modèle JSON enregistré');
  }, [model, showToast]);

  const handleImportJson = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const parsed = JSON.parse(text) as BGModel;
        if (!parsed || !Array.isArray(parsed.nodes) || !Array.isArray(parsed.bonds)) {
          showToast('Fichier invalide');
          return;
        }
        commitModel(() => parsed);
        setActivePresetId(null);
        setSelectedNodeId(null);
        setSelectedBondId(null);
        fitViewToModel(parsed);
        showToast(`Ouvert : ${parsed.name || 'modèle'}`);
      } catch {
        showToast('Impossible de lire le fichier');
      }
    },
    [commitModel, fitViewToModel, showToast]
  );

  const handleDragStartElement = (type: ElementType, e: React.DragEvent) => {
    e.dataTransfer.setData('application/x-bondgraph-element', type);
    e.dataTransfer.effectAllowed = 'copy';
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }

      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (viewMode === 'bondgraph') {
          if (selectedNodeId) {
            e.preventDefault();
            handleDeleteNode(selectedNodeId);
          } else if (selectedBondId) {
            e.preventDefault();
            handleDeleteBond(selectedBondId);
          }
        }
        return;
      }

      if (e.key === 'Escape') {
        setTool('select');
        setPendingBondFromId(null);
        setSelectedNodeId(null);
        setSelectedBondId(null);
        setMenuOpen(false);
        return;
      }

      const lower = e.key.toLowerCase();
      if (lower === 's') {
        setViewMode((v) => (v === 'bondgraph' ? 'schematic' : 'bondgraph'));
        return;
      }
      if (viewMode !== 'bondgraph') return;
      if (lower === 'v') setTool('select');
      else if (lower === 'b') setTool('bond');
      else if (lower === 'h') setTool('pan');
      else if (['1', '2', '3', '4', '5', '6', '7', '8', '9'].includes(e.key)) {
        const idx = Number(e.key) - 1;
        const el = ELEMENT_ORDER[idx];
        if (el) setTool(el);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleDeleteBond, handleDeleteNode, handleRedo, handleUndo, selectedBondId, selectedNodeId, viewMode]);

  const selectedNode = useMemo(
    () => model.nodes.find((n) => n.id === selectedNodeId) ?? null,
    [model.nodes, selectedNodeId]
  );
  const selectedBond = useMemo(
    () => model.bonds.find((b) => b.id === selectedBondId) ?? null,
    [model.bonds, selectedBondId]
  );

  const zoomPercent = Math.round(view.scale * 100);
  const hasConflict = causality.status === 'conflict';

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#FBFBF9]">
      {/* Vue principale : Bond graph OU Schéma équivalent */}
      {viewMode === 'bondgraph' ? (
        <Canvas
          model={model}
          causality={causality}
          tool={tool}
          view={view}
          selectedNodeId={selectedNodeId}
          selectedBondId={selectedBondId}
          snapToGrid={snapToGrid}
          showValues={showValues}
          pendingBondFromId={pendingBondFromId}
          svgRef={bgSvgRef}
          onChangeView={setView}
          onSelectNode={setSelectedNodeId}
          onSelectBond={setSelectedBondId}
          onMoveNode={handleMoveNode}
          onPlaceElement={handlePlaceElement}
          onCreateBond={handleCreateBond}
          onSetPendingBondFrom={setPendingBondFromId}
          onLoadDefaultPreset={() => handleLoadPreset(PRESETS[0].id)}
        />
      ) : (
        <SchematicView
          model={model}
          domain={schematicDomain}
          selectedNodeId={selectedNodeId}
          showValues={showValues}
          snapToGrid={snapToGrid}
          svgRef={schSvgRef}
          onSelectNode={setSelectedNodeId}
        />
      )}

      {/* Haut gauche : Menu + nom */}
      <div className="fixed top-3 left-3 md:left-4 z-30 flex items-center gap-2">
        <div className="floating-surface rounded-xl h-11 px-1.5 flex items-center gap-1.5">
          <button
            type="button"
            aria-label="Ouvrir le menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((v) => !v)}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[#1A1A1E] hover:bg-[#F4F3EF] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
          >
            <MenuIcon />
          </button>
          <span className="pr-2.5 text-[15px] font-semibold tracking-tight text-[#1A1A1E] whitespace-nowrap shrink-0 select-none">
            Fluxo
          </span>
        </div>
      </div>

      {/* Barre d'outils (uniquement en mode Bond graph) */}
      {viewMode === 'bondgraph' && (
        <Toolbar
          tool={tool}
          onSelectTool={(t) => {
            setTool(t);
            if (t !== 'bond') setPendingBondFromId(null);
          }}
          onDragStartElement={handleDragStartElement}
          onQuickAddElement={handleQuickAddElement}
          canUndo={history.past.length > 0}
          onUndo={handleUndo}
        />
      )}

      {/* Haut droite : Sélecteur Bond graph / Schéma */}
      <div className="fixed top-3 right-3 md:right-4 z-30">
        <div
          role="group"
          aria-label="Mode d’affichage"
          className="floating-surface rounded-xl p-1 h-11 flex items-center gap-0.5"
        >
          <button
            type="button"
            aria-pressed={viewMode === 'bondgraph'}
            onClick={() => {
              setViewMode('bondgraph');
              setSelectedBondId(null);
            }}
            className={`h-9 px-2.5 md:px-3 rounded-lg text-[13px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              viewMode === 'bondgraph'
                ? 'bg-[#1A1A1E] text-white'
                : 'text-[#5B5B64] hover:text-[#1A1A1E] hover:bg-[#F4F3EF]'
            }`}
          >
            Bond graph
          </button>
          <button
            type="button"
            aria-pressed={viewMode === 'schematic'}
            onClick={() => {
              setViewMode('schematic');
              setSelectedBondId(null);
              setPendingBondFromId(null);
            }}
            className={`h-9 px-2.5 md:px-3 rounded-lg text-[13px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              viewMode === 'schematic'
                ? 'bg-[#1A1A1E] text-white'
                : 'text-[#5B5B64] hover:text-[#1A1A1E] hover:bg-[#F4F3EF]'
            }`}
          >
            Schéma
          </button>
        </div>
      </div>

      {/* Indication discrète en cas de conflit causal */}
      {viewMode === 'bondgraph' && hasConflict && (
        <div className="fixed bottom-[76px] md:bottom-3 left-3 md:left-auto md:right-4 z-20 pointer-events-none">
          <div className="rounded-xl bg-[#DC2626] text-white px-3 py-1.5 text-[12px] font-medium shadow-sm whitespace-nowrap">
            Conflit causal détecté
          </div>
        </div>
      )}

      {/* Bouton Ajuster à la vue (mobile, mode Bond graph) */}
      {viewMode === 'bondgraph' && model.nodes.length > 0 && !selectedNode && !selectedBond && (
        <div className="md:hidden fixed bottom-[76px] right-3 z-20">
          <button
            type="button"
            onClick={() => fitViewToModel(model)}
            className="floating-surface-sm h-9 px-3 rounded-xl flex items-center gap-1.5 text-[12.5px] font-medium text-[#1A1A1E] active:bg-[#F4F3EF] cursor-pointer whitespace-nowrap"
          >
            <FitToScreenIcon />
            <span>Ajuster à la vue</span>
          </button>
        </div>
      )}

      {/* Bas gauche (bureau, mode Bond graph) : Zoom, Ajuster à la vue et Annuler / Rétablir */}
      {viewMode === 'bondgraph' && (
        <div className="hidden md:flex fixed bottom-3 left-4 z-30 items-center gap-2">
          <div className="floating-surface-sm rounded-xl h-9 px-1 flex items-center gap-0.5">
            <button
              type="button"
              aria-label="Zoom arrière"
              onClick={() =>
                setView((v) => ({ ...v, scale: Math.max(0.35, Number((v.scale - 0.15).toFixed(2))) }))
              }
              className="w-7 h-7 rounded-lg flex items-center justify-center text-[#1A1A1E] hover:bg-[#F4F3EF] transition-colors cursor-pointer"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              aria-label="Réinitialiser à 100 %"
              onClick={() => setView({ x: 0, y: 0, scale: 1 })}
              className="min-w-[44px] h-7 rounded-lg text-[11.5px] font-mono tabular-nums text-[#5B5B64] hover:text-[#1A1A1E] hover:bg-[#F4F3EF] transition-colors cursor-pointer"
            >
              {zoomPercent}%
            </button>
            <button
              type="button"
              aria-label="Zoom avant"
              onClick={() =>
                setView((v) => ({ ...v, scale: Math.min(2.8, Number((v.scale + 0.15).toFixed(2))) }))
              }
              className="w-7 h-7 rounded-lg flex items-center justify-center text-[#1A1A1E] hover:bg-[#F4F3EF] transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
            <div className="w-px h-4 bg-[#18181B]/10 mx-0.5" aria-hidden="true" />
            <button
              type="button"
              onClick={() => fitViewToModel(model)}
              className="h-7 px-2 rounded-lg flex items-center gap-1.5 text-[12px] font-medium text-[#1A1A1E] hover:bg-[#F4F3EF] transition-colors cursor-pointer whitespace-nowrap"
            >
              <FitToScreenIcon />
              <span>Ajuster à la vue</span>
            </button>
          </div>

          <div className="floating-surface-sm rounded-xl h-9 px-1 flex items-center gap-0.5">
            <button
              type="button"
              aria-label="Annuler (Ctrl+Z)"
              disabled={history.past.length === 0}
              onClick={handleUndo}
              className="w-7 h-7 rounded-lg flex items-center justify-center text-[#1A1A1E] hover:bg-[#F4F3EF] disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              aria-label="Rétablir (Ctrl+Maj+Z)"
              disabled={history.future.length === 0}
              onClick={handleRedo}
              className="w-7 h-7 rounded-lg flex items-center justify-center text-[#1A1A1E] hover:bg-[#F4F3EF] disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Menu principal */}
      <MenuPopover
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        activePresetId={activePresetId}
        snapToGrid={snapToGrid}
        showValues={showValues}
        onLoadPreset={handleLoadPreset}
        onToggleSnap={() => setSnapToGrid((v) => !v)}
        onToggleShowValues={() => setShowValues((v) => !v)}
        onExportSvg={handleExportSvg}
        onExportJson={handleExportJson}
        onImportJson={handleImportJson}
        onClear={handleClear}
      />

      {/* Inspecteur contextuel */}
      {(selectedNode || (viewMode === 'bondgraph' && selectedBond)) && (
        <Inspector
          selectedNode={selectedNode}
          selectedBond={viewMode === 'bondgraph' ? selectedBond : null}
          nodes={model.nodes}
          causality={causality}
          viewMode={viewMode}
          onUpdateNode={handleUpdateNode}
          onDeleteNode={handleDeleteNode}
          onStartBondFromNode={(nodeId) => {
            setPendingBondFromId(nodeId);
            setTool('bond');
            setSelectedNodeId(null);
          }}
          onFlipBondDirection={handleFlipBondDirection}
          onToggleBondCausal={handleToggleBondCausal}
          onDeleteBond={handleDeleteBond}
          onClose={() => {
            setSelectedNodeId(null);
            setSelectedBondId(null);
          }}
        />
      )}

      {/* Notification brève */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 md:bottom-4 left-1/2 -translate-x-1/2 z-50 pointer-events-none"
        >
          <div className="rounded-xl bg-[#1A1A1E] text-white px-3.5 py-2 text-[12.5px] font-medium shadow-lg animate-pop-in whitespace-nowrap">
            {toast}
          </div>
        </div>
      )}
    </div>
  );
}
