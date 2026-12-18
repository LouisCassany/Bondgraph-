import React, { useCallback, useEffect, useRef, useState } from 'react';
import { formatElementNotation } from '../bondgraph/schematic';
import {
  BGBond,
  BGModel,
  BGNode,
  CausalityResult,
  ElementType,
  ToolMode,
} from '../bondgraph/types';

export interface ViewTransform {
  x: number;
  y: number;
  scale: number;
}

interface CanvasProps {
  model: BGModel;
  causality: CausalityResult;
  tool: ToolMode;
  view: ViewTransform;
  selectedNodeId: string | null;
  selectedBondId: string | null;
  snapToGrid: boolean;
  showValues: boolean;
  pendingBondFromId: string | null;
  svgRef: React.RefObject<SVGSVGElement | null>;
  onChangeView: (next: ViewTransform) => void;
  onSelectNode: (id: string | null) => void;
  onSelectBond: (id: string | null) => void;
  onMoveNode: (id: string, x: number, y: number, commit: boolean) => void;
  onPlaceElement: (type: ElementType, x: number, y: number) => void;
  onCreateBond: (fromId: string, toId: string) => void;
  onSetPendingBondFrom: (id: string | null) => void;
  onLoadDefaultPreset: () => void;
}

const GRID_SIZE = 20;
const SNAP_CONNECT_DIST = 60;

function snap(v: number, enabled: boolean): number {
  return enabled ? Math.round(v / GRID_SIZE) * GRID_SIZE : v;
}

/**
 * Estimates horizontal & vertical half-extents of a node's inline label ("C : 1/k", "Se : F", "1")
 * so bonds terminate precisely around the bounding box with crisp breathing room.
 */
function getNodeBox(node: BGNode): { rx: number; ry: number; text: string } {
  const isJunction = node.type === '0' || node.type === '1';
  if (isJunction) {
    return { rx: 17, ry: 17, text: node.type };
  }
  const text = formatElementNotation(node);
  // Tight horizontal/vertical bounds around serif inline notation ("Se : F", "C : 1/k", "I : m")
  const rx = Math.max(24, text.length * 4.8 + 10);
  const ry = 17;
  return { rx, ry, text };
}

/**
 * Exact ray-rectangle intersection distance along unit direction (ux, uy) from center.
 * Prevents diagonal bonds from terminating inside rectangular node halos or text boxes.
 */
function rectPad(rx: number, ry: number, ux: number, uy: number): number {
  const tx = Math.abs(ux) > 1e-6 ? rx / Math.abs(ux) : Infinity;
  const ty = Math.abs(uy) > 1e-6 ? ry / Math.abs(uy) : Infinity;
  return Math.min(tx, ty);
}

/**
 * Compute trimmed bond endpoints so shafts and arrowheads terminate cleanly outside every node box.
 */
function computeBondGeometry(from: BGNode, to: BGNode) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;

  const boxFrom = getNodeBox(from);
  const boxTo = getNodeBox(to);

  const rFrom = rectPad(boxFrom.rx + 4, boxFrom.ry + 4, ux, uy);
  const rTo = rectPad(boxTo.rx + 4, boxTo.ry + 4, -ux, -uy);

  const usable = Math.max(len - rFrom - rTo, 8);
  const startPad = len <= rFrom + rTo + 8 ? len * 0.25 : rFrom;
  const endPad = len <= rFrom + rTo + 8 ? len * 0.25 : rTo;

  const x1 = from.x + ux * startPad;
  const y1 = from.y + uy * startPad;
  const x2 = to.x - ux * endPad;
  const y2 = to.y - uy * endPad;

  const arrowLen = Math.min(13, usable * 0.45);
  const arrowOffset = 6.5;
  const harpoonSign = Math.abs(ux) >= Math.abs(uy) ? (ux >= 0 ? -1 : 1) : uy >= 0 ? 1 : -1;
  const hx = x2 - ux * arrowLen + nx * arrowOffset * harpoonSign;
  const hy = y2 - uy * arrowLen + ny * arrowOffset * harpoonSign;

  const strokeHalf = 9.5;
  const causalFromX = x1 + ux * 1.5;
  const causalFromY = y1 + uy * 1.5;
  const causalToX = x2 - ux * 1.5;
  const causalToY = y2 - uy * 1.5;

  const midX = (x1 + x2) / 2;
  const midY = (y1 + y2) / 2;
  const labelSide = -harpoonSign;
  const labelX = midX + nx * 16 * labelSide;
  const labelY = midY + ny * 16 * labelSide;

  return {
    x1,
    y1,
    x2,
    y2,
    ux,
    uy,
    nx,
    ny,
    hx,
    hy,
    strokeHalf,
    causalFromX,
    causalFromY,
    causalToX,
    causalToY,
    labelX,
    labelY,
  };
}

/**
 * Picks the clearest side around a node for its optional numeric value caption (e.g. "0.5 m/N").
 */
function getCaptionPlacement(
  node: BGNode,
  incidentOthers: BGNode[]
): { x: number; y: number; anchor: 'middle' | 'start' | 'end' } {
  const defaultOffsetY = 25;
  const candidates: {
    x: number;
    y: number;
    anchor: 'middle' | 'start' | 'end';
    angle: number;
    prefPenalty: number;
  }[] = [
    { x: 0, y: defaultOffsetY, anchor: 'middle', angle: Math.PI / 2, prefPenalty: 0 },
    { x: 0, y: -defaultOffsetY + 2, anchor: 'middle', angle: -Math.PI / 2, prefPenalty: 0.08 },
    { x: getNodeBox(node).rx + 6, y: 0, anchor: 'start', angle: 0, prefPenalty: 0.25 },
    { x: -(getNodeBox(node).rx + 6), y: 0, anchor: 'end', angle: Math.PI, prefPenalty: 0.3 },
  ];

  if (incidentOthers.length === 0) {
    return { x: 0, y: defaultOffsetY, anchor: 'middle' };
  }

  const bondAngles = incidentOthers.map((o) => Math.atan2(o.y - node.y, o.x - node.x));

  const bottom = candidates[0];
  let bottomMinDiff = Math.PI;
  for (const ba of bondAngles) {
    let diff = Math.abs(bottom.angle - ba);
    if (diff > Math.PI) diff = 2 * Math.PI - diff;
    if (diff < bottomMinDiff) bottomMinDiff = diff;
  }
  if (bottomMinDiff >= (Math.PI * 80) / 180) {
    return { x: bottom.x, y: bottom.y, anchor: bottom.anchor };
  }

  let best = candidates[0];
  let bestScore = -Infinity;

  for (const c of candidates) {
    let minDiff = Math.PI;
    for (const ba of bondAngles) {
      let diff = Math.abs(c.angle - ba);
      if (diff > Math.PI) diff = 2 * Math.PI - diff;
      if (diff < minDiff) minDiff = diff;
    }
    const score = minDiff - c.prefPenalty;
    if (score > bestScore) {
      bestScore = score;
      best = c;
    }
  }

  return { x: best.x, y: best.y, anchor: best.anchor };
}

export function Canvas({
  model,
  causality,
  tool,
  view,
  selectedNodeId,
  selectedBondId,
  snapToGrid,
  showValues,
  pendingBondFromId,
  svgRef,
  onChangeView,
  onSelectNode,
  onSelectBond,
  onMoveNode,
  onPlaceElement,
  onCreateBond,
  onSetPendingBondFrom,
  onLoadDefaultPreset,
}: CanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 1440, height: 900 });
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [hoveredBondId, setHoveredBondId] = useState<string | null>(null);
  const [dragState, setDragState] = useState<
    | { kind: 'pan'; startClientX: number; startClientY: number; startViewX: number; startViewY: number }
    | { kind: 'node'; nodeId: string; startClientX: number; startClientY: number; origX: number; origY: number; moved: boolean }
    | { kind: 'bond'; fromId: string; curX: number; curY: number; snapToId: string | null }
    | null
  >(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        setSize({ width: r.width, height: r.height });
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchRef = useRef<{ dist: number; midX: number; midY: number; view: ViewTransform } | null>(null);

  const clientToWorld = useCallback(
    (clientX: number, clientY: number) => {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return { x: 0, y: 0 };
      const sx = clientX - rect.left;
      const sy = clientY - rect.top;
      return {
        x: (sx - rect.width / 2 - view.x) / view.scale,
        y: (sy - rect.height / 2 - view.y) / view.scale,
      };
    },
    [view]
  );

  const findSnapTarget = useCallback(
    (wx: number, wy: number, excludeId: string): string | null => {
      let bestId: string | null = null;
      let bestDist = SNAP_CONNECT_DIST;
      for (const n of model.nodes) {
        if (n.id === excludeId) continue;
        const d = Math.hypot(n.x - wx, n.y - wy);
        if (d < bestDist) {
          bestDist = d;
          bestId = n.id;
        }
      }
      return bestId;
    },
    [model.nodes]
  );

  const handleWheel = useCallback(
    (e: WheelEvent) => {
      e.preventDefault();
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return;
      if (e.ctrlKey || e.metaKey) {
        const factor = Math.exp(-e.deltaY * 0.0022);
        const nextScale = Math.max(0.35, Math.min(2.8, view.scale * factor));
        const cx = e.clientX - rect.left - rect.width / 2;
        const cy = e.clientY - rect.top - rect.height / 2;
        const ratio = nextScale / view.scale;
        onChangeView({
          scale: nextScale,
          x: cx - (cx - view.x) * ratio,
          y: cy - (cy - view.y) * ratio,
        });
      } else {
        onChangeView({
          ...view,
          x: view.x - e.deltaX,
          y: view.y - e.deltaY,
        });
      }
    },
    [view, onChangeView]
  );

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, [handleWheel]);

  const isElementTool = tool !== 'select' && tool !== 'bond' && tool !== 'pan';

  const handleCanvasPointerDown = (e: React.PointerEvent) => {
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 2) {
      const pts = [...pointersRef.current.values()];
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1;
      const midX = (pts[0].x + pts[1].x) / 2;
      const midY = (pts[0].y + pts[1].y) / 2;
      pinchRef.current = { dist, midX, midY, view: { ...view } };
      setDragState(null);
      return;
    }

    if (e.button === 1 || tool === 'pan') {
      (e.currentTarget as Element).setPointerCapture(e.pointerId);
      setDragState({
        kind: 'pan',
        startClientX: e.clientX,
        startClientY: e.clientY,
        startViewX: view.x,
        startViewY: view.y,
      });
      return;
    }

    if (isElementTool) {
      const pt = clientToWorld(e.clientX, e.clientY);
      onPlaceElement(tool as ElementType, snap(pt.x, snapToGrid), snap(pt.y, snapToGrid));
      return;
    }

    if (pendingBondFromId) {
      onSetPendingBondFrom(null);
    }

    onSelectNode(null);
    onSelectBond(null);

    if (e.button === 0) {
      (e.currentTarget as Element).setPointerCapture(e.pointerId);
      setDragState({
        kind: 'pan',
        startClientX: e.clientX,
        startClientY: e.clientY,
        startViewX: view.x,
        startViewY: view.y,
      });
    }
  };

  const handleNodePointerDown = (node: BGNode, e: React.PointerEvent) => {
    e.stopPropagation();
    if (pointersRef.current.size >= 1 && e.pointerType === 'touch') {
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointersRef.current.size === 2) {
        const pts = [...pointersRef.current.values()];
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1;
        pinchRef.current = {
          dist,
          midX: (pts[0].x + pts[1].x) / 2,
          midY: (pts[0].y + pts[1].y) / 2,
          view: { ...view },
        };
        setDragState(null);
        return;
      }
    }

    if (tool === 'pan') {
      containerRef.current?.setPointerCapture(e.pointerId);
      setDragState({
        kind: 'pan',
        startClientX: e.clientX,
        startClientY: e.clientY,
        startViewX: view.x,
        startViewY: view.y,
      });
      return;
    }

    if (tool === 'bond') {
      if (pendingBondFromId && pendingBondFromId !== node.id) {
        onCreateBond(pendingBondFromId, node.id);
        onSetPendingBondFrom(null);
        return;
      }
      const pt = clientToWorld(e.clientX, e.clientY);
      containerRef.current?.setPointerCapture(e.pointerId);
      setDragState({ kind: 'bond', fromId: node.id, curX: pt.x, curY: pt.y, snapToId: null });
      onSetPendingBondFrom(node.id);
      return;
    }

    if (pendingBondFromId && pendingBondFromId !== node.id) {
      onCreateBond(pendingBondFromId, node.id);
      onSetPendingBondFrom(null);
      return;
    }

    onSelectNode(node.id);
    onSelectBond(null);
    containerRef.current?.setPointerCapture(e.pointerId);
    setDragState({
      kind: 'node',
      nodeId: node.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: node.x,
      origY: node.y,
      moved: false,
    });
  };

  const handleBondPointerDown = (bond: BGBond, e: React.PointerEvent) => {
    e.stopPropagation();
    if (tool === 'pan' || tool === 'bond') return;
    onSelectBond(bond.id);
    onSelectNode(null);
    onSetPendingBondFrom(null);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (pointersRef.current.has(e.pointerId)) {
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    if (pointersRef.current.size === 2 && pinchRef.current) {
      const pts = [...pointersRef.current.values()];
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1;
      const midX = (pts[0].x + pts[1].x) / 2;
      const midY = (pts[0].y + pts[1].y) / 2;
      const ratio = dist / pinchRef.current.dist;
      const nextScale = Math.max(0.35, Math.min(2.8, pinchRef.current.view.scale * ratio));
      const panDx = midX - pinchRef.current.midX;
      const panDy = midY - pinchRef.current.midY;
      onChangeView({
        scale: nextScale,
        x: pinchRef.current.view.x + panDx,
        y: pinchRef.current.view.y + panDy,
      });
      return;
    }

    if (!dragState) return;

    if (dragState.kind === 'pan') {
      onChangeView({
        ...view,
        x: dragState.startViewX + (e.clientX - dragState.startClientX),
        y: dragState.startViewY + (e.clientY - dragState.startClientY),
      });
    } else if (dragState.kind === 'node') {
      const dx = (e.clientX - dragState.startClientX) / view.scale;
      const dy = (e.clientY - dragState.startClientY) / view.scale;
      const moved = dragState.moved || Math.hypot(dx, dy) > 2;
      const nx = snap(dragState.origX + dx, snapToGrid);
      const ny = snap(dragState.origY + dy, snapToGrid);
      if (moved) {
        onMoveNode(dragState.nodeId, nx, ny, false);
        if (!dragState.moved) {
          setDragState({ ...dragState, moved: true });
        }
      }
    } else if (dragState.kind === 'bond') {
      const pt = clientToWorld(e.clientX, e.clientY);
      const snapToId = findSnapTarget(pt.x, pt.y, dragState.fromId);
      setDragState({ ...dragState, curX: pt.x, curY: pt.y, snapToId });
    }
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) {
      pinchRef.current = null;
    }

    if (!dragState) return;
    if (dragState.kind === 'node' && dragState.moved) {
      const dx = (e.clientX - dragState.startClientX) / view.scale;
      const dy = (e.clientY - dragState.startClientY) / view.scale;
      onMoveNode(
        dragState.nodeId,
        snap(dragState.origX + dx, snapToGrid),
        snap(dragState.origY + dy, snapToGrid),
        true
      );
    } else if (dragState.kind === 'bond') {
      const pt = clientToWorld(e.clientX, e.clientY);
      const targetId = findSnapTarget(pt.x, pt.y, dragState.fromId);
      if (targetId) {
        onCreateBond(dragState.fromId, targetId);
        onSetPendingBondFrom(null);
      }
    }
    setDragState(null);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const type = e.dataTransfer.getData('application/x-bondgraph-element') as ElementType;
    if (!type) return;
    const pt = clientToWorld(e.clientX, e.clientY);
    onPlaceElement(type, snap(pt.x, snapToGrid), snap(pt.y, snapToGrid));
  };

  const nodeMap = new Map<string, BGNode>(model.nodes.map((n) => [n.id, n]));
  const conflictBondSet = new Set(causality.conflictBondIds);
  const conflictNodeSet = new Set(causality.conflictNodeIds);

  const gridStep = GRID_SIZE * view.scale;
  const gridOffsetX = ((view.x % gridStep) + gridStep) % gridStep;
  const gridOffsetY = ((view.y % gridStep) + gridStep) % gridStep;

  const cursorClass =
    dragState?.kind === 'pan'
      ? 'cursor-grabbing'
      : tool === 'pan'
      ? 'cursor-grab'
      : tool === 'bond'
      ? 'cursor-crosshair'
      : isElementTool
      ? 'cursor-copy'
      : 'cursor-default';

  const pendingSourceNode = pendingBondFromId ? nodeMap.get(pendingBondFromId) : null;

  return (
    <div
      ref={containerRef}
      data-testid="bondgraph-canvas"
      className={`relative w-full h-full select-none touch-none overflow-hidden bg-[#FBFBF9] ${cursorClass}`}
      onPointerDown={handleCanvasPointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
    >
      {/* Grille discrète en arrière-plan (z-0 pour que les traits SVG restent pleins) */}
      {snapToGrid && (
        <div
          aria-hidden="true"
          className="absolute inset-0 z-0 pointer-events-none opacity-85"
          style={{
            backgroundImage: 'radial-gradient(circle, #D4D2C9 1px, transparent 1px)',
            backgroundSize: `${gridStep}px ${gridStep}px`,
            backgroundPosition: `calc(50% + ${gridOffsetX}px) calc(50% + ${gridOffsetY}px)`,
          }}
        />
      )}

      {/* État vide */}
      {model.nodes.length === 0 && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center px-6 pointer-events-none">
          <div className="text-center max-w-xs pointer-events-auto">
            <h2 className="font-serif text-[22px] text-[#1A1A1E] font-medium tracking-tight">
              Construisez votre bond graph
            </h2>
            <p className="text-[13.5px] text-[#5B5B64] mt-1.5 leading-relaxed">
              Glissez ou touchez les éléments dans la barre d’outils, puis reliez-les par des liaisons de puissance.
            </p>
            <div className="mt-5 flex items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={onLoadDefaultPreset}
                className="px-4 py-2 text-[13px] font-medium rounded-xl bg-[#1A1A1E] text-white hover:bg-[#2F2F36] transition-colors cursor-pointer"
              >
                Charger un exemple
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Couche SVG principale */}
      <svg
        ref={svgRef}
        className="relative z-10 w-full h-full block"
        role="img"
        aria-label={`Canevas bond graph contenant ${model.nodes.length} éléments et ${model.bonds.length} liaisons`}
        data-node-count={model.nodes.length}
        data-bond-count={model.bonds.length}
        data-causality={causality.status}
      >
        <g
          transform={`translate(${size.width / 2 + view.x}, ${size.height / 2 + view.y}) scale(${view.scale})`}
        >
          {/* Couche 1 : halos de sélection / survol / bordures sous les liaisons */}
          {model.nodes.map((node) => {
            const isSelected = selectedNodeId === node.id;
            const isHovered = hoveredNodeId === node.id;
            const isPendingFrom = pendingBondFromId === node.id;
            const isSnapTarget = dragState?.kind === 'bond' && dragState.snapToId === node.id;
            const isConflict = conflictNodeSet.has(node.id);
            const isDerivative = causality.storage[node.id] === 'derivative';
            const isJunction = node.type === '0' || node.type === '1';
            const box = getNodeBox(node);
            return (
              <g key={`bg-${node.id}`} transform={`translate(${node.x}, ${node.y})`} pointerEvents="none">
                {(isSelected || isPendingFrom || isSnapTarget || isConflict || (isHovered && tool === 'bond')) && (
                  <rect
                    x={-box.rx - 2}
                    y={-box.ry - 2}
                    width={(box.rx + 2) * 2}
                    height={(box.ry + 2) * 2}
                    rx={isJunction ? 999 : 10}
                    fill={
                      isConflict
                        ? 'rgba(220, 38, 38, 0.08)'
                        : isSnapTarget || isPendingFrom
                        ? 'rgba(37, 99, 235, 0.12)'
                        : 'rgba(37, 99, 235, 0.07)'
                    }
                    stroke={isConflict ? '#DC2626' : '#2563EB'}
                    strokeWidth={isSnapTarget || isSelected || isPendingFrom ? 1.8 : 1.2}
                    strokeDasharray={isHovered && tool === 'bond' && !isPendingFrom ? '3 3' : undefined}
                  />
                )}
                {(isDerivative || (isHovered && !isSelected)) && (
                  <rect
                    x={-box.rx}
                    y={-box.ry}
                    width={box.rx * 2}
                    height={box.ry * 2}
                    rx={isJunction ? 999 : 8}
                    fill="none"
                    stroke={isDerivative ? '#D97706' : 'rgba(24,24,27,0.16)'}
                    strokeWidth={isDerivative ? 1.3 : 1}
                    strokeDasharray={isDerivative ? '3 3' : undefined}
                  />
                )}
              </g>
            );
          })}

          {/* Couche 2 : liaisons (flèches et traits causaux toujours visibles) */}
          {model.bonds.map((bond) => {
            const from = nodeMap.get(bond.from);
            const to = nodeMap.get(bond.to);
            if (!from || !to) return null;
            const g = computeBondGeometry(from, to);
            const causalAt = causality.assigned[bond.id];
            const isSelected = selectedBondId === bond.id;
            const isHovered = hoveredBondId === bond.id;
            const isConflict = conflictBondSet.has(bond.id);

            const shaftColor = isConflict
              ? '#DC2626'
              : isSelected
              ? '#2563EB'
              : isHovered
              ? '#111827'
              : '#1A1A1E';
            const causalColor = isConflict ? '#DC2626' : '#2563EB';

            return (
              <g
                key={bond.id}
                data-testid={`bond-${bond.index}`}
                className={tool === 'pan' || tool === 'bond' ? 'pointer-events-none' : 'cursor-pointer'}
                onPointerDown={(e) => handleBondPointerDown(bond, e)}
                onPointerEnter={() => setHoveredBondId(bond.id)}
                onPointerLeave={() => setHoveredBondId((cur) => (cur === bond.id ? null : cur))}
              >
                <line
                  x1={g.x1}
                  y1={g.y1}
                  x2={g.x2}
                  y2={g.y2}
                  stroke="transparent"
                  strokeWidth={22}
                />

                {isSelected && (
                  <line
                    x1={g.x1}
                    y1={g.y1}
                    x2={g.x2}
                    y2={g.y2}
                    stroke="#2563EB"
                    strokeOpacity={0.18}
                    strokeWidth={8}
                    strokeLinecap="round"
                  />
                )}

                <line
                  x1={g.x1}
                  y1={g.y1}
                  x2={g.x2}
                  y2={g.y2}
                  stroke={shaftColor}
                  strokeWidth={isSelected || isHovered ? 2.4 : 2}
                  strokeLinecap="round"
                />

                <line
                  x1={g.x2}
                  y1={g.y2}
                  x2={g.hx}
                  y2={g.hy}
                  stroke={shaftColor}
                  strokeWidth={isSelected || isHovered ? 2.4 : 2}
                  strokeLinecap="round"
                />

                {causalAt === 'from' && (
                  <line
                    x1={g.causalFromX - g.nx * g.strokeHalf}
                    y1={g.causalFromY - g.ny * g.strokeHalf}
                    x2={g.causalFromX + g.nx * g.strokeHalf}
                    y2={g.causalFromY + g.ny * g.strokeHalf}
                    stroke={causalColor}
                    strokeWidth={2.8}
                    strokeLinecap="round"
                  />
                )}
                {causalAt === 'to' && (
                  <line
                    x1={g.causalToX - g.nx * g.strokeHalf}
                    y1={g.causalToY - g.ny * g.strokeHalf}
                    x2={g.causalToX + g.nx * g.strokeHalf}
                    y2={g.causalToY + g.ny * g.strokeHalf}
                    stroke={causalColor}
                    strokeWidth={2.8}
                    strokeLinecap="round"
                  />
                )}

                <text
                  x={g.labelX}
                  y={g.labelY}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill={isConflict ? '#DC2626' : isSelected ? '#1D4ED8' : '#5B5B64'}
                  fontSize={11.5}
                  fontWeight={600}
                  fontFamily="IBM Plex Mono, monospace"
                  style={{
                    paintOrder: 'stroke',
                    stroke: '#FBFBF9',
                    strokeWidth: 4.5,
                    strokeLinejoin: 'round',
                  }}
                >
                  {bond.index}
                </text>
              </g>
            );
          })}

          {/* Liaison en cours de tracé */}
          {dragState?.kind === 'bond' && (() => {
            const from = nodeMap.get(dragState.fromId);
            if (!from) return null;
            const snapTarget = dragState.snapToId ? nodeMap.get(dragState.snapToId) : null;
            const tx = snapTarget ? snapTarget.x : dragState.curX;
            const ty = snapTarget ? snapTarget.y : dragState.curY;
            const dx = tx - from.x;
            const dy = ty - from.y;
            const len = Math.hypot(dx, dy) || 1;
            const ux = dx / len;
            const uy = dy / len;
            const nx = -uy;
            const ny = ux;
            const endX = snapTarget ? tx - ux * 26 : tx;
            const endY = snapTarget ? ty - uy * 26 : ty;
            return (
              <g pointerEvents="none">
                <line
                  x1={from.x + ux * 22}
                  y1={from.y + uy * 22}
                  x2={endX}
                  y2={endY}
                  stroke="#2563EB"
                  strokeWidth={2}
                  strokeDasharray={snapTarget ? undefined : '5 5'}
                  strokeLinecap="round"
                />
                <line
                  x1={endX}
                  y1={endY}
                  x2={endX - ux * 11 - nx * 6}
                  y2={endY - uy * 11 - ny * 6}
                  stroke="#2563EB"
                  strokeWidth={2}
                  strokeLinecap="round"
                />
              </g>
            );
          })()}

          {/* Éléments */}
          {model.nodes.map((node) => {
            const isSelected = selectedNodeId === node.id;
            const isHovered = hoveredNodeId === node.id;
            const isPendingFrom = pendingBondFromId === node.id;
            const isSnapTarget = dragState?.kind === 'bond' && dragState.snapToId === node.id;
            const isConflict = conflictNodeSet.has(node.id);
            const storCaus = causality.storage[node.id];
            const isDerivative = storCaus === 'derivative';
            const isJunction = node.type === '0' || node.type === '1';
            const box = getNodeBox(node);

            const incidentOthers: BGNode[] = [];
            for (const b of model.bonds) {
              if (b.from === node.id) {
                const o = nodeMap.get(b.to);
                if (o) incidentOthers.push(o);
              } else if (b.to === node.id) {
                const o = nodeMap.get(b.from);
                if (o) incidentOthers.push(o);
              }
            }
            const captionPos = getCaptionPlacement(node, incidentOthers);
            const valText =
              !isJunction && showValues
                ? `${node.value}${node.unit ? ` ${node.unit}` : ''}`
                : '';

            return (
              <g
                key={node.id}
                transform={`translate(${node.x}, ${node.y})`}
                data-testid={`node-${node.id}`}
                className={
                  tool === 'pan'
                    ? 'cursor-grab'
                    : tool === 'bond'
                    ? 'cursor-crosshair'
                    : 'cursor-grab active:cursor-grabbing'
                }
                onPointerDown={(e) => handleNodePointerDown(node, e)}
                onPointerEnter={() => setHoveredNodeId(node.id)}
                onPointerLeave={() => setHoveredNodeId((cur) => (cur === node.id ? null : cur))}
              >
                {/* Zone tactile élargie (transparente : ne masque jamais les flèches) */}
                <rect
                  x={-box.rx - 8}
                  y={-box.ry - 8}
                  width={(box.rx + 8) * 2}
                  height={(box.ry + 8) * 2}
                  rx={14}
                  fill="transparent"
                />

                {/* Notation inline authentique : "Se : F", "C : 1/k", "I : m", "1", "0" */}
                <text
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill={isConflict ? '#DC2626' : '#1A1A1E'}
                  fontSize={isJunction ? 23 : 17.5}
                  fontWeight={isJunction ? 700 : 600}
                  fontFamily={isJunction ? 'DM Sans, sans-serif' : 'Lora, serif'}
                >
                  {isJunction ? (
                    node.type
                  ) : (
                    <>
                      {node.type === 'Se' || node.type === 'Sf' ? (
                        <>
                          <tspan>{node.type[0]}</tspan>
                          <tspan fontSize={12.5} dy={4} fontStyle="italic">
                            {node.type[1]}
                          </tspan>
                          <tspan dy={-4} fontWeight={400} fill="#5B5B64">
                            {' : '}
                          </tspan>
                        </>
                      ) : (
                        <>
                          <tspan>{node.type}</tspan>
                          <tspan fontWeight={400} fill="#5B5B64">
                            {' : '}
                          </tspan>
                        </>
                      )}
                      <tspan fontStyle="italic" fontWeight={500} fontSize={16.5}>
                        {node.label.trim() || node.type}
                      </tspan>
                    </>
                  )}
                </text>

                {/* Valeur numérique optionnelle (masquée par défaut) */}
                {valText && (
                  <text
                    x={captionPos.x}
                    y={captionPos.y}
                    textAnchor={captionPos.anchor}
                    dominantBaseline="central"
                    fill="#5B5B64"
                    fontSize={10.5}
                    fontFamily="IBM Plex Mono, monospace"
                    style={{
                      paintOrder: 'stroke',
                      stroke: '#FBFBF9',
                      strokeWidth: 4,
                      strokeLinejoin: 'round',
                    }}
                  >
                    {valText}
                  </text>
                )}

                {isDerivative && (
                  <text
                    y={captionPos.y < 0 ? 25 : -25}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill="#B45309"
                    fontSize={9.5}
                    fontWeight={600}
                    fontFamily="IBM Plex Mono, monospace"
                  >
                    dériv.
                  </text>
                )}
              </g>
            );
          })}
        </g>
      </svg>

      {/* Indication discrète en mode liaison tactile */}
      {pendingSourceNode && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-20 pointer-events-none">
          <div className="floating-surface-sm rounded-xl px-3 py-1.5 text-[12px] text-[#1A1A1E] flex items-center gap-2 whitespace-nowrap animate-pop-in">
            <span>
              Touchez l’élément cible pour relier{' '}
              <strong className="font-serif font-semibold">
                {formatElementNotation(pendingSourceNode)}
              </strong>
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
