import React, { useMemo } from 'react';
import {
  analyzeForSchematic,
  resolveNodeDomain,
  SchematicStage,
  schematicSymbolLabel,
} from '../bondgraph/schematic';
import { BGModel, BGNode, SchematicDomain } from '../bondgraph/types';

interface SchematicViewProps {
  model: BGModel;
  domain: SchematicDomain;
  selectedNodeId: string | null;
  showValues: boolean;
  snapToGrid: boolean;
  svgRef?: React.RefObject<SVGSVGElement | null>;
  onSelectNode: (id: string | null) => void;
}

const INK = '#1A1A1E';
const MUTED = '#5B5B64';
const ACCENT = '#2563EB';
const BG = '#FBFBF9';

function fmtLabel(node: BGNode, domain: SchematicDomain, showValues: boolean): { primary: string; value?: string } {
  const sym = schematicSymbolLabel(node, domain);
  const val = showValues && node.value ? `${node.value}${node.unit ? ` ${node.unit}` : ''}` : undefined;
  return { primary: sym, value: val };
}

/**
 * European IEC Resistor (rectangle) centered at (x, y).
 * Horizontal if orient='h', vertical if orient='v'. Span = 64px.
 */
function ElecResistor({
  x,
  y,
  orient,
  label,
  value,
  selected,
  onClick,
}: {
  x: number;
  y: number;
  orient: 'h' | 'v';
  label: string;
  value?: string;
  selected: boolean;
  onClick: () => void;
}) {
  const c = selected ? ACCENT : INK;
  const w = orient === 'h' ? 52 : 20;
  const h = orient === 'h' ? 20 : 52;
  return (
    <g
      transform={`translate(${x}, ${y})`}
      className="cursor-pointer"
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
    >
      <rect x={-w / 2 - 8} y={-h / 2 - 8} width={w + 16} height={h + 16} fill="transparent" />
      <rect x={-w / 2} y={-h / 2} width={w} height={h} fill={BG} rx={1} />
      <rect
        x={-w / 2}
        y={-h / 2}
        width={w}
        height={h}
        fill={selected ? 'rgba(37,99,235,0.08)' : BG}
        stroke={c}
        strokeWidth={selected ? 2.4 : 2}
        rx={1}
      />
      <text
        x={orient === 'h' ? 0 : 20}
        y={orient === 'h' ? -22 : value ? -5 : 0}
        textAnchor={orient === 'h' ? 'middle' : 'start'}
        dominantBaseline="central"
        fontSize={14}
        fontStyle="italic"
        fontWeight={600}
        fontFamily="Lora, serif"
        fill={c}
      >
        {label}
      </text>
      {value && (
        <text
          x={orient === 'h' ? 0 : 20}
          y={orient === 'h' ? 22 : 11}
          textAnchor={orient === 'h' ? 'middle' : 'start'}
          dominantBaseline="central"
          fontSize={10.5}
          fontFamily="IBM Plex Mono, monospace"
          fill={MUTED}
        >
          {value}
        </text>
      )}
    </g>
  );
}

/**
 * Inductor coil centered at (x, y). Total span = 56px.
 */
function ElecInductor({
  x,
  y,
  orient,
  label,
  value,
  selected,
  onClick,
}: {
  x: number;
  y: number;
  orient: 'h' | 'v';
  label: string;
  value?: string;
  selected: boolean;
  onClick: () => void;
}) {
  const c = selected ? ACCENT : INK;
  const pathH = 'M -28 0 Q -21 -14 -14 0 Q -7 -14 0 0 Q 7 -14 14 0 Q 21 -14 28 0';
  const pathV = 'M 0 -28 Q 14 -21 0 -14 Q 14 -7 0 0 Q 14 7 0 14 Q 14 21 0 28';
  return (
    <g
      transform={`translate(${x}, ${y})`}
      className="cursor-pointer"
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
    >
      <rect x={-34} y={-24} width={68} height={48} fill="transparent" />
      <rect
        x={orient === 'h' ? -28 : -4}
        y={orient === 'h' ? -4 : -28}
        width={orient === 'h' ? 56 : 8}
        height={orient === 'h' ? 8 : 56}
        fill={BG}
      />
      <path
        d={orient === 'h' ? pathH : pathV}
        fill="none"
        stroke={c}
        strokeWidth={selected ? 2.4 : 2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <text
        x={orient === 'h' ? 0 : 22}
        y={orient === 'h' ? -20 : value ? -5 : 0}
        textAnchor={orient === 'h' ? 'middle' : 'start'}
        dominantBaseline="central"
        fontSize={14}
        fontStyle="italic"
        fontWeight={600}
        fontFamily="Lora, serif"
        fill={c}
      >
        {label}
      </text>
      {value && (
        <text
          x={orient === 'h' ? 0 : 22}
          y={orient === 'h' ? 16 : 11}
          textAnchor={orient === 'h' ? 'middle' : 'start'}
          dominantBaseline="central"
          fontSize={10.5}
          fontFamily="IBM Plex Mono, monospace"
          fill={MUTED}
        >
          {value}
        </text>
      )}
    </g>
  );
}

/**
 * Capacitor parallel plates centered at (x, y). Gap = 10px.
 */
function ElecCapacitor({
  x,
  y,
  orient,
  label,
  value,
  selected,
  onClick,
}: {
  x: number;
  y: number;
  orient: 'h' | 'v';
  label: string;
  value?: string;
  selected: boolean;
  onClick: () => void;
}) {
  const c = selected ? ACCENT : INK;
  return (
    <g
      transform={`translate(${x}, ${y})`}
      className="cursor-pointer"
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
    >
      <rect x={-26} y={-26} width={52} height={52} fill="transparent" />
      {orient === 'h' ? (
        <>
          <rect x={-6} y={-18} width={12} height={36} fill={BG} />
          <line x1={-5} y1={-16} x2={-5} y2={16} stroke={c} strokeWidth={selected ? 2.6 : 2.2} strokeLinecap="round" />
          <line x1={5} y1={-16} x2={5} y2={16} stroke={c} strokeWidth={selected ? 2.6 : 2.2} strokeLinecap="round" />
          <text x={0} y={-29} textAnchor="middle" dominantBaseline="central" fontSize={14} fontStyle="italic" fontWeight={600} fontFamily="Lora, serif" fill={c}>
            {label}
          </text>
          {value && (
            <text x={0} y={28} textAnchor="middle" dominantBaseline="central" fontSize={10.5} fontFamily="IBM Plex Mono, monospace" fill={MUTED}>
              {value}
            </text>
          )}
        </>
      ) : (
        <>
          <rect x={-18} y={-6} width={36} height={12} fill={BG} />
          <line x1={-16} y1={-5} x2={16} y2={-5} stroke={c} strokeWidth={selected ? 2.6 : 2.2} strokeLinecap="round" />
          <line x1={-16} y1={5} x2={16} y2={5} stroke={c} strokeWidth={selected ? 2.6 : 2.2} strokeLinecap="round" />
          <text x={24} y={value ? -6 : 0} textAnchor="start" dominantBaseline="central" fontSize={14} fontStyle="italic" fontWeight={600} fontFamily="Lora, serif" fill={c}>
            {label}
          </text>
          {value && (
            <text x={24} y={10} textAnchor="start" dominantBaseline="central" fontSize={10.5} fontFamily="IBM Plex Mono, monospace" fill={MUTED}>
              {value}
            </text>
          )}
        </>
      )}
    </g>
  );
}

/**
 * Ideal voltage (Se) or current (Sf) source circle centered at (x, y).
 */
function ElecSource({
  x,
  y,
  kind,
  label,
  value,
  selected,
  onClick,
}: {
  x: number;
  y: number;
  kind: 'Se' | 'Sf';
  label: string;
  value?: string;
  selected: boolean;
  onClick: () => void;
}) {
  const c = selected ? ACCENT : INK;
  return (
    <g
      transform={`translate(${x}, ${y})`}
      className="cursor-pointer"
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
    >
      <circle r={24} fill={selected ? 'rgba(37,99,235,0.08)' : BG} stroke={c} strokeWidth={selected ? 2.4 : 2} />
      {kind === 'Se' ? (
        <>
          <line x1={0} y1={-24} x2={0} y2={24} stroke={c} strokeWidth={1.6} />
          <text x={-11} y={-9} textAnchor="middle" dominantBaseline="central" fontSize={11} fontWeight={600} fill={c}>+</text>
          <text x={-11} y={11} textAnchor="middle" dominantBaseline="central" fontSize={11} fontWeight={600} fill={c}>−</text>
        </>
      ) : (
        <>
          <line x1={0} y1={13} x2={0} y2={-11} stroke={c} strokeWidth={2} strokeLinecap="round" />
          <polyline points="-5,-5 0,-12 5,-5" fill="none" stroke={c} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
        </>
      )}
      <text
        x={-34}
        y={value ? -6 : 0}
        textAnchor="end"
        dominantBaseline="central"
        fontSize={14}
        fontStyle="italic"
        fontWeight={600}
        fontFamily="Lora, serif"
        fill={c}
      >
        {label}
      </text>
      {value && (
        <text
          x={-34}
          y={10}
          textAnchor="end"
          dominantBaseline="central"
          fontSize={10.5}
          fontFamily="IBM Plex Mono, monospace"
          fill={MUTED}
        >
          {value}
        </text>
      )}
    </g>
  );
}

/**
 * Mechanical fixed hatched wall (bâti).
 */
function MechWall({ x, y, height }: { x: number; y: number; height: number }) {
  const half = height / 2;
  const hatches: number[] = [];
  for (let yy = -half + 6; yy <= half - 4; yy += 12) hatches.push(yy);
  return (
    <g transform={`translate(${x}, ${y})`}>
      <line x1={0} y1={-half} x2={0} y2={half} stroke={INK} strokeWidth={2.5} strokeLinecap="round" />
      {hatches.map((hy) => (
        <line key={hy} x1={0} y1={hy} x2={-12} y2={hy + 10} stroke={INK} strokeWidth={1.5} strokeLinecap="round" />
      ))}
    </g>
  );
}

/**
 * Horizontal mechanical spring from x1 to x2 at y.
 */
function MechSpring({
  x1,
  x2,
  y,
  label,
  value,
  selected,
  onClick,
}: {
  x1: number;
  x2: number;
  y: number;
  label: string;
  value?: string;
  selected: boolean;
  onClick: () => void;
}) {
  const c = selected ? ACCENT : INK;
  const mid = (x1 + x2) / 2;
  const span = Math.max(x2 - x1, 80);
  const coilW = Math.min(span * 0.56, 86);
  const cx1 = mid - coilW / 2;
  const cx2 = mid + coilW / 2;
  const peaks = 6;
  const step = coilW / peaks;
  const pts: string[] = [`M ${x1} ${y}`, `L ${cx1} ${y}`];
  for (let i = 0; i < peaks; i++) {
    const px = cx1 + step * (i + 0.5);
    const py = y + (i % 2 === 0 ? -11 : 11);
    pts.push(`L ${px.toFixed(1)} ${py}`);
  }
  pts.push(`L ${cx2} ${y}`, `L ${x2} ${y}`);

  return (
    <g
      className="cursor-pointer"
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
    >
      <rect x={x1} y={y - 24} width={span} height={48} fill="transparent" />
      <path d={pts.join(' ')} fill="none" stroke={c} strokeWidth={selected ? 2.4 : 2} strokeLinecap="round" strokeLinejoin="round" />
      <text x={mid} y={y - 23} textAnchor="middle" dominantBaseline="central" fontSize={14} fontStyle="italic" fontWeight={600} fontFamily="Lora, serif" fill={c}>
        {label}
      </text>
      {value && (
        <text x={mid} y={y + 22} textAnchor="middle" dominantBaseline="central" fontSize={10.5} fontFamily="IBM Plex Mono, monospace" fill={MUTED}>
          {value}
        </text>
      )}
    </g>
  );
}

/**
 * Horizontal mechanical hydraulic damper (amortisseur) from x1 to x2 at y.
 */
function MechDamper({
  x1,
  x2,
  y,
  label,
  value,
  selected,
  onClick,
}: {
  x1: number;
  x2: number;
  y: number;
  label: string;
  value?: string;
  selected: boolean;
  onClick: () => void;
}) {
  const c = selected ? ACCENT : INK;
  const mid = (x1 + x2) / 2;
  const span = Math.max(x2 - x1, 80);
  const cylLeft = mid - 18;
  const cylRight = mid + 18;
  return (
    <g
      className="cursor-pointer"
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
    >
      <rect x={x1} y={y - 24} width={span} height={48} fill="transparent" />
      {/* Left rod into cylinder housing */}
      <line x1={x1} y1={y} x2={cylLeft} y2={y} stroke={c} strokeWidth={selected ? 2.4 : 2} />
      <path
        d={`M ${cylRight} ${y - 12} L ${cylLeft} ${y - 12} L ${cylLeft} ${y + 12} L ${cylRight} ${y + 12}`}
        fill="none"
        stroke={c}
        strokeWidth={selected ? 2.4 : 2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Piston head + right rod */}
      <line x1={mid + 4} y1={y - 8} x2={mid + 4} y2={y + 8} stroke={c} strokeWidth={selected ? 2.6 : 2.2} strokeLinecap="round" />
      <line x1={mid + 4} y1={y} x2={x2} y2={y} stroke={c} strokeWidth={selected ? 2.4 : 2} />
      <text x={mid} y={y - 25} textAnchor="middle" dominantBaseline="central" fontSize={14} fontStyle="italic" fontWeight={600} fontFamily="Lora, serif" fill={c}>
        {label}
      </text>
      {value && (
        <text x={mid} y={y + 22} textAnchor="middle" dominantBaseline="central" fontSize={10.5} fontFamily="IBM Plex Mono, monospace" fill={MUTED}>
          {value}
        </text>
      )}
    </g>
  );
}

/**
 * Horizontal mechanical mass block (I : m).
 */
function MechMass({
  x,
  y,
  w,
  h,
  label,
  value,
  selected,
  onClick,
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
  value?: string;
  selected: boolean;
  onClick: () => void;
}) {
  const c = selected ? ACCENT : INK;
  return (
    <g
      transform={`translate(${x}, ${y})`}
      className="cursor-pointer"
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
    >
      <rect
        x={-w / 2}
        y={-h / 2}
        width={w}
        height={h}
        rx={4}
        fill={selected ? 'rgba(37,99,235,0.08)' : '#FFFFFF'}
        stroke={c}
        strokeWidth={selected ? 2.4 : 2}
      />
      <text x={0} y={value ? -6 : 0} textAnchor="middle" dominantBaseline="central" fontSize={16} fontStyle="italic" fontWeight={600} fontFamily="Lora, serif" fill={c}>
        {label}
      </text>
      {value && (
        <text x={0} y={11} textAnchor="middle" dominantBaseline="central" fontSize={10.5} fontFamily="IBM Plex Mono, monospace" fill={MUTED}>
          {value}
        </text>
      )}
      {/* Subtle sliding rollers */}
      <circle cx={-w * 0.28} cy={h / 2 + 7} r={5} fill={BG} stroke={INK} strokeWidth={1.6} />
      <circle cx={w * 0.28} cy={h / 2 + 7} r={5} fill={BG} stroke={INK} strokeWidth={1.6} />
    </g>
  );
}

/**
 * Horizontal force/velocity arrow extending right from a mass block.
 */
function MechArrow({
  x,
  y,
  kind,
  label,
  value,
  selected,
  onClick,
}: {
  x: number;
  y: number;
  kind: 'Se' | 'Sf';
  label: string;
  value?: string;
  selected: boolean;
  onClick: () => void;
}) {
  const c = selected ? ACCENT : INK;
  const len = 72;
  return (
    <g
      className="cursor-pointer"
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
    >
      <rect x={x} y={y - 24} width={len + 16} height={48} fill="transparent" />
      <line x1={x} y1={y} x2={x + len} y2={y} stroke={c} strokeWidth={selected ? 2.6 : 2.2} strokeLinecap="round" />
      <polyline points={`${x + len - 10},${y - 6} ${x + len},${y} ${x + len - 10},${y + 6}`} fill="none" stroke={c} strokeWidth={selected ? 2.6 : 2.2} strokeLinecap="round" strokeLinejoin="round" />
      {kind === 'Sf' && (
        <polyline points={`${x + len - 18},${y - 6} ${x + len - 8},${y} ${x + len - 18},${y + 6}`} fill="none" stroke={c} strokeWidth={selected ? 2.2 : 1.8} strokeLinecap="round" strokeLinejoin="round" />
      )}
      <text x={x + len / 2} y={y - 16} textAnchor="middle" dominantBaseline="central" fontSize={14} fontStyle="italic" fontWeight={600} fontFamily="Lora, serif" fill={c}>
        {kind === 'Se' ? `${label}(t)` : label}
      </text>
      {value && (
        <text x={x + len / 2} y={y + 18} textAnchor="middle" dominantBaseline="central" fontSize={10.5} fontFamily="IBM Plex Mono, monospace" fill={MUTED}>
          {value}
        </text>
      )}
    </g>
  );
}

/**
 * Renders a single 1-junction star as a classic Mass–Spring–Damper schematic.
 */
function SingleMechanicalOneJunction({
  stage,
  selectedNodeId,
  showValues,
  onSelectNode,
}: {
  stage: SchematicStage;
  selectedNodeId: string | null;
  showValues: boolean;
  onSelectNode: (id: string | null) => void;
}) {
  const branches: { kind: 'C' | 'R'; node: BGNode }[] = [
    ...stage.capacitors.map((n) => ({ kind: 'C' as const, node: n })),
    ...stage.resistors.map((n) => ({ kind: 'R' as const, node: n })),
  ];
  const rowGap = 64;
  const wallX = -210;
  const blockX = 56;
  const blockW = 88;
  const blockH = Math.max(76, branches.length * rowGap);
  const wallH = Math.max(120, blockH + 28);

  const primaryMass = stage.inertias[0];
  const extraInertias = stage.inertias.slice(1);
  const groundY = blockH / 2 + 13;

  return (
    <g>
      <MechWall x={wallX} y={0} height={wallH} />
      <line x1={wallX - 18} y1={groundY} x2={blockX + blockW / 2 + 115} y2={groundY} stroke={INK} strokeOpacity={0.22} strokeWidth={1.2} strokeDasharray="5 5" />

      {/* Parallel springs & dampers between wall and mass */}
      {branches.length === 0 ? (
        <line x1={wallX} y1={0} x2={blockX - blockW / 2} y2={0} stroke={INK} strokeWidth={1.8} strokeDasharray="4 4" />
      ) : (
        branches.map((br, i) => {
          const y = (i - (branches.length - 1) / 2) * rowGap;
          const lbl = fmtLabel(br.node, 'mechanical', showValues);
          const nodeDom = resolveNodeDomain(br.node);
          const xStart = wallX;
          const xEnd = blockX - blockW / 2;
          const midX = (xStart + xEnd) / 2;
          if (br.kind === 'C') {
            if (nodeDom === 'electrical') {
              return (
                <g key={br.node.id}>
                  <line x1={xStart} y1={y} x2={xEnd} y2={y} stroke={INK} strokeWidth={2} />
                  <ElecCapacitor
                    x={midX}
                    y={y}
                    orient="h"
                    label={fmtLabel(br.node, 'electrical', showValues).primary}
                    value={lbl.value}
                    selected={selectedNodeId === br.node.id}
                    onClick={() => onSelectNode(br.node.id)}
                  />
                </g>
              );
            }
            return (
              <MechSpring
                key={br.node.id}
                x1={xStart}
                x2={xEnd}
                y={y}
                label={lbl.primary}
                value={lbl.value}
                selected={selectedNodeId === br.node.id}
                onClick={() => onSelectNode(br.node.id)}
              />
            );
          }
          if (nodeDom === 'electrical') {
            return (
              <g key={br.node.id}>
                <line x1={xStart} y1={y} x2={xEnd} y2={y} stroke={INK} strokeWidth={2} />
                <ElecResistor
                  x={midX}
                  y={y}
                  orient="h"
                  label={fmtLabel(br.node, 'electrical', showValues).primary}
                  value={lbl.value}
                  selected={selectedNodeId === br.node.id}
                  onClick={() => onSelectNode(br.node.id)}
                />
              </g>
            );
          }
          return (
            <MechDamper
              key={br.node.id}
              x1={xStart}
              x2={xEnd}
              y={y}
              label={lbl.primary}
              value={lbl.value}
              selected={selectedNodeId === br.node.id}
              onClick={() => onSelectNode(br.node.id)}
            />
          );
        })
      )}

      {/* Primary mass (or rigid frame if no I element) */}
      {primaryMass ? (
        <MechMass
          x={blockX}
          y={0}
          w={blockW}
          h={blockH}
          label={fmtLabel(primaryMass, 'mechanical', showValues).primary}
          value={fmtLabel(primaryMass, 'mechanical', showValues).value}
          selected={selectedNodeId === primaryMass.id}
          onClick={() => onSelectNode(primaryMass.id)}
        />
      ) : (
        <g>
          <rect x={blockX - 10} y={-blockH / 2} width={16} height={blockH} rx={3} fill="#FFFFFF" stroke={INK} strokeWidth={2} />
        </g>
      )}

      {/* Extra inertia blocks if user added more than one I */}
      {extraInertias.length > 0 && (
        <text x={blockX} y={-blockH / 2 - 22} textAnchor="middle" fontSize={11.5} fill={MUTED} fontFamily="IBM Plex Mono, monospace">
          + {extraInertias.map((n) => fmtLabel(n, 'mechanical', false).primary).join(' + ')}
        </text>
      )}

      {/* Effort/Flow arrows pulling right */}
      {stage.sources.map((src, i) => {
        const sy = (i - (stage.sources.length - 1) / 2) * 38;
        const lbl = fmtLabel(src, 'mechanical', showValues);
        return (
          <MechArrow
            key={src.id}
            x={blockX + (primaryMass ? blockW / 2 : 6)}
            y={sy}
            kind={src.type === 'Sf' ? 'Sf' : 'Se'}
            label={lbl.primary}
            value={lbl.value}
            selected={selectedNodeId === src.id}
            onClick={() => onSelectNode(src.id)}
          />
        );
      })}
    </g>
  );
}

/**
 * Renders a single 0-junction star as a mechanical series chain (common force, summed velocities).
 */
function SingleMechanicalZeroJunction({
  stage,
  selectedNodeId,
  showValues,
  onSelectNode,
}: {
  stage: SchematicStage;
  selectedNodeId: string | null;
  showValues: boolean;
  onSelectNode: (id: string | null) => void;
}) {
  const elems: BGNode[] = [...stage.resistors, ...stage.capacitors, ...stage.inertias];
  const segW = 112;
  const totalW = Math.max(elems.length * segW, 140);
  const startX = -totalW / 2 - 30;

  return (
    <g>
      <MechWall x={startX} y={0} height={96} />
      {elems.map((n, i) => {
        const x1 = startX + i * segW;
        const x2 = x1 + segW;
        const lbl = fmtLabel(n, 'mechanical', showValues);
        if (n.type === 'C') {
          return (
            <MechSpring
              key={n.id}
              x1={x1}
              x2={x2}
              y={0}
              label={lbl.primary}
              value={lbl.value}
              selected={selectedNodeId === n.id}
              onClick={() => onSelectNode(n.id)}
            />
          );
        }
        if (n.type === 'R') {
          return (
            <MechDamper
              key={n.id}
              x1={x1}
              x2={x2}
              y={0}
              label={lbl.primary}
              value={lbl.value}
              selected={selectedNodeId === n.id}
              onClick={() => onSelectNode(n.id)}
            />
          );
        }
        return (
          <g key={n.id}>
            <line x1={x1} y1={0} x2={x1 + 26} y2={0} stroke={INK} strokeWidth={2} />
            <MechMass x={(x1 + x2) / 2} y={0} w={60} h={48} label={lbl.primary} value={lbl.value} selected={selectedNodeId === n.id} onClick={() => onSelectNode(n.id)} />
            <line x1={x2 - 26} y1={0} x2={x2} y2={0} stroke={INK} strokeWidth={2} />
          </g>
        );
      })}
      {stage.sources.map((src, i) => {
        const lbl = fmtLabel(src, 'mechanical', showValues);
        return (
          <MechArrow
            key={src.id}
            x={startX + elems.length * segW}
            y={i * 34}
            kind={src.type === 'Sf' ? 'Sf' : 'Se'}
            label={lbl.primary}
            value={lbl.value}
            selected={selectedNodeId === src.id}
            onClick={() => onSelectNode(src.id)}
          />
        );
      })}
    </g>
  );
}

/**
 * Renders a single 1-junction star as a clean closed electrical series loop (RLC).
 */
function SingleElectricalSeriesLoop({
  stage,
  selectedNodeId,
  showValues,
  onSelectNode,
}: {
  stage: SchematicStage;
  selectedNodeId: string | null;
  showValues: boolean;
  onSelectNode: (id: string | null) => void;
}) {
  const passives: BGNode[] = [...stage.resistors, ...stage.inertias, ...stage.capacitors];
  const src = stage.sources[0];

  // Place passive components cleanly along top, right, and bottom of a crisp rectangle
  const loopW = 360;
  const loopH = 180;
  const left = -loopW / 2;
  const right = loopW / 2;
  const top = -loopH / 2;
  const bottom = loopH / 2;

  const renderElec = (n: BGNode, x: number, y: number, orient: 'h' | 'v') => {
    const nodeDom = resolveNodeDomain(n);
    const lbl = fmtLabel(n, nodeDom, showValues);
    const sel = selectedNodeId === n.id;
    const onClick = () => onSelectNode(n.id);
    if (n.type === 'R') {
      if (nodeDom === 'mechanical') {
        return (
          <g key={n.id} transform={orient === 'v' ? `translate(${x},${y}) rotate(90)` : `translate(${x},${y})`}>
            <rect x={-42} y={-14} width={84} height={28} fill={BG} />
            <MechDamper x1={-42} x2={42} y={0} label={lbl.primary} value={lbl.value} selected={sel} onClick={onClick} />
          </g>
        );
      }
      return <ElecResistor key={n.id} x={x} y={y} orient={orient} label={lbl.primary} value={lbl.value} selected={sel} onClick={onClick} />;
    }
    if (n.type === 'I') {
      if (nodeDom === 'mechanical') {
        return (
          <g key={n.id} transform={`translate(${x},${y})`}>
            <MechMass x={0} y={0} w={54} h={38} label={lbl.primary} value={lbl.value} selected={sel} onClick={onClick} />
          </g>
        );
      }
      return <ElecInductor key={n.id} x={x} y={y} orient={orient} label={lbl.primary} value={lbl.value} selected={sel} onClick={onClick} />;
    }
    if (nodeDom === 'mechanical') {
      return (
        <g key={n.id} transform={orient === 'v' ? `translate(${x},${y}) rotate(90)` : `translate(${x},${y})`}>
          <rect x={-44} y={-14} width={88} height={28} fill={BG} />
          <MechSpring x1={-44} x2={44} y={0} label={lbl.primary} value={lbl.value} selected={sel} onClick={onClick} />
        </g>
      );
    }
    return <ElecCapacitor key={n.id} x={x} y={y} orient={orient} label={lbl.primary} value={lbl.value} selected={sel} onClick={onClick} />;
  };

  // Distribute passives evenly on top/right/bottom slots
  const slots: { x: number; y: number; orient: 'h' | 'v' }[] = [];
  if (passives.length === 1) {
    slots.push({ x: right, y: 0, orient: 'v' });
  } else if (passives.length === 2) {
    slots.push({ x: 0, y: top, orient: 'h' });
    slots.push({ x: right, y: 0, orient: 'v' });
  } else if (passives.length === 3) {
    slots.push({ x: 0, y: top, orient: 'h' });
    slots.push({ x: right, y: 0, orient: 'v' });
    slots.push({ x: 0, y: bottom, orient: 'h' });
  } else {
    // 4+ passives: distribute neatly across top and bottom rails + right branch
    const topCount = Math.ceil((passives.length - 1) / 2);
    const botCount = passives.length - 1 - topCount;
    for (let i = 0; i < topCount; i++) {
      slots.push({ x: left + ((i + 1) * loopW) / (topCount + 1), y: top, orient: 'h' });
    }
    slots.push({ x: right, y: 0, orient: 'v' });
    for (let i = 0; i < botCount; i++) {
      slots.push({ x: right - ((i + 1) * loopW) / (botCount + 1), y: bottom, orient: 'h' });
    }
  }

  return (
    <g>
      {/* Closed loop wire */}
      <rect x={left} y={top} width={loopW} height={loopH} fill="none" stroke={INK} strokeWidth={2} strokeLinejoin="round" />

      {/* Current direction indicator arrow */}
      <g transform={`translate(${left + 44}, ${top})`}>
        <polygon points="-4,-4.5 5,0 -4,4.5" fill={INK} />
        <text x={0} y={-14} textAnchor="middle" fontSize={12} fontStyle="italic" fontFamily="Lora, serif" fill={MUTED}>
          i(t)
        </text>
      </g>

      {/* Source on left branch */}
      {src && (
        <ElecSource
          x={left}
          y={0}
          kind={src.type === 'Sf' ? 'Sf' : 'Se'}
          label={fmtLabel(src, 'electrical', showValues).primary}
          value={fmtLabel(src, 'electrical', showValues).value}
          selected={selectedNodeId === src.id}
          onClick={() => onSelectNode(src.id)}
        />
      )}

      {/* Passive elements */}
      {passives.map((n, i) => renderElec(n, slots[i].x, slots[i].y, slots[i].orient))}
    </g>
  );
}

/**
 * Renders a single 0-junction star as a parallel electrical ladder.
 */
function SingleElectricalParallel({
  stage,
  selectedNodeId,
  showValues,
  onSelectNode,
}: {
  stage: SchematicStage;
  selectedNodeId: string | null;
  showValues: boolean;
  onSelectNode: (id: string | null) => void;
}) {
  const cols: BGNode[] = [...stage.sources, ...stage.resistors, ...stage.capacitors, ...stage.inertias];
  const colGap = 136;
  const totalW = Math.max((cols.length - 1) * colGap, 180);
  const startX = -totalW / 2;
  const top = -86;
  const bottom = 86;

  return (
    <g>
      <line x1={startX} y1={top} x2={startX + totalW} y2={top} stroke={INK} strokeWidth={2.2} strokeLinecap="round" />
      <line x1={startX} y1={bottom} x2={startX + totalW} y2={bottom} stroke={INK} strokeWidth={2.2} strokeLinecap="round" />

      {cols.map((n, i) => {
        const x = startX + i * colGap;
        const lbl = fmtLabel(n, 'electrical', showValues);
        const sel = selectedNodeId === n.id;
        const onClick = () => onSelectNode(n.id);
        return (
          <g key={n.id}>
            <line x1={x} y1={top} x2={x} y2={bottom} stroke={INK} strokeWidth={2} />
            {i > 0 && i < cols.length - 1 && (
              <>
                <circle cx={x} cy={top} r={3.5} fill={INK} />
                <circle cx={x} cy={bottom} r={3.5} fill={INK} />
              </>
            )}
            {(n.type === 'Se' || n.type === 'Sf') && (
              <ElecSource x={x} y={0} kind={n.type} label={lbl.primary} value={lbl.value} selected={sel} onClick={onClick} />
            )}
            {n.type === 'R' && (
              <ElecResistor x={x} y={0} orient="v" label={lbl.primary} value={lbl.value} selected={sel} onClick={onClick} />
            )}
            {n.type === 'C' && (
              <ElecCapacitor x={x} y={0} orient="v" label={lbl.primary} value={lbl.value} selected={sel} onClick={onClick} />
            )}
            {n.type === 'I' && (
              <ElecInductor x={x} y={0} orient="v" label={lbl.primary} value={lbl.value} selected={sel} onClick={onClick} />
            )}
          </g>
        );
      })}
    </g>
  );
}

/**
 * Renders coupled 2-port systems:
 * - GY (DC Motor): Electrical loop feeding motor symbol M + rotating inertia/friction shaft!
 * - TF (Gear train / Transformer): Two meshing gears (mechanical) or coupled transformer coils (electrical)!
 */
function CoupledTwoPortSchematic({
  leftStage,
  rightStage,
  transducer,
  domain,
  selectedNodeId,
  showValues,
  onSelectNode,
}: {
  leftStage: SchematicStage;
  rightStage: SchematicStage;
  transducer: BGNode;
  domain: SchematicDomain;
  selectedNodeId: string | null;
  showValues: boolean;
  onSelectNode: (id: string | null) => void;
}) {
  const isGY = transducer.type === 'GY';
  const tpLbl = fmtLabel(transducer, domain, showValues);
  const tpSel = selectedNodeId === transducer.id;

  // DC Motor canonical view (GY)
  if (isGY) {
    const src = leftStage.sources[0];
    const rLeft = leftStage.resistors[0];
    const iLeft = leftStage.inertias[0];
    const cLeft = leftStage.capacitors[0];
    const jRight = rightStage.inertias[0];
    const bRight = rightStage.resistors[0];
    const cRight = rightStage.capacitors[0];
    const hasLeftBottomExtras = Boolean(cLeft);

    return (
      <g>
        {/* Left electrical armature circuit */}
        <rect x={-300} y={-80} width={290} height={160} fill="none" stroke={INK} strokeWidth={2} strokeLinejoin="round" />
        {src && (
          <ElecSource
            x={-300}
            y={0}
            kind={src.type === 'Sf' ? 'Sf' : 'Se'}
            label={fmtLabel(src, 'electrical', showValues).primary}
            value={fmtLabel(src, 'electrical', showValues).value}
            selected={selectedNodeId === src.id}
            onClick={() => onSelectNode(src.id)}
          />
        )}
        {rLeft && (
          <ElecResistor
            x={-200}
            y={-80}
            orient="h"
            label={fmtLabel(rLeft, 'electrical', showValues).primary}
            value={fmtLabel(rLeft, 'electrical', showValues).value}
            selected={selectedNodeId === rLeft.id}
            onClick={() => onSelectNode(rLeft.id)}
          />
        )}
        {iLeft && (
          <ElecInductor
            x={-96}
            y={-80}
            orient="h"
            label={fmtLabel(iLeft, 'electrical', showValues).primary}
            value={fmtLabel(iLeft, 'electrical', showValues).value}
            selected={selectedNodeId === iLeft.id}
            onClick={() => onSelectNode(iLeft.id)}
          />
        )}
        {cLeft && (
          resolveNodeDomain(cLeft) === 'mechanical' ? (
            <g>
              <rect x={-202} y={66} width={94} height={28} fill={BG} />
              <MechSpring
                x1={-202}
                x2={-108}
                y={80}
                label={fmtLabel(cLeft, 'mechanical', showValues).primary}
                value={fmtLabel(cLeft, 'mechanical', showValues).value}
                selected={selectedNodeId === cLeft.id}
                onClick={() => onSelectNode(cLeft.id)}
              />
            </g>
          ) : (
            <ElecCapacitor
              x={-155}
              y={80}
              orient="h"
              label={fmtLabel(cLeft, 'electrical', showValues).primary}
              value={fmtLabel(cLeft, 'electrical', showValues).value}
              selected={selectedNodeId === cLeft.id}
              onClick={() => onSelectNode(cLeft.id)}
            />
          )
        )}

        {/* Motor symbol (M) */}
        <g
          transform="translate(-10, 0)"
          className="cursor-pointer"
          onClick={(e) => {
            e.stopPropagation();
            onSelectNode(transducer.id);
          }}
        >
          <rect x={-16} y={-40} width={32} height={80} fill={BG} />
          <line x1={0} y1={-40} x2={0} y2={-30} stroke={INK} strokeWidth={2} />
          <line x1={0} y1={30} x2={0} y2={40} stroke={INK} strokeWidth={2} />
          <rect x={-7} y={-34} width={14} height={6} fill={INK} rx={1} />
          <rect x={-7} y={28} width={14} height={6} fill={INK} rx={1} />
          <circle r={28} fill={tpSel ? 'rgba(37,99,235,0.08)' : '#FFFFFF'} stroke={tpSel ? ACCENT : INK} strokeWidth={tpSel ? 2.4 : 2.2} />
          <text textAnchor="middle" dominantBaseline="central" fontSize={20} fontWeight={600} fontFamily="Lora, serif" fill={tpSel ? ACCENT : INK}>
            M
          </text>
          <text y={hasLeftBottomExtras ? 114 : 98} textAnchor="middle" dominantBaseline="central" fontSize={12} fontFamily="IBM Plex Mono, monospace" fill={MUTED}>
            GY : {tpLbl.primary}
          </text>
        </g>

        {/* Mechanical rotating shaft extending right */}
        <line x1={18} y1={-4} x2={250} y2={-4} stroke={INK} strokeWidth={1.8} />
        <line x1={18} y1={4} x2={250} y2={4} stroke={INK} strokeWidth={1.8} />

        {/* Viscous friction bearing (b) or resistor if switched */}
        {bRight && (
          resolveNodeDomain(bRight) === 'electrical' ? (
            <ElecResistor
              x={110}
              y={0}
              orient="h"
              label={fmtLabel(bRight, 'electrical', showValues).primary}
              value={fmtLabel(bRight, 'electrical', showValues).value}
              selected={selectedNodeId === bRight.id}
              onClick={() => onSelectNode(bRight.id)}
            />
          ) : (
            <g
              transform="translate(110, 0)"
              className="cursor-pointer"
              onClick={(e) => {
                e.stopPropagation();
                onSelectNode(bRight.id);
              }}
            >
              <rect x={-18} y={-22} width={36} height={44} fill="transparent" />
              <rect x={-10} y={-18} width={20} height={11} fill="#FFFFFF" stroke={selectedNodeId === bRight.id ? ACCENT : INK} strokeWidth={1.8} />
              <rect x={-10} y={7} width={20} height={11} fill="#FFFFFF" stroke={selectedNodeId === bRight.id ? ACCENT : INK} strokeWidth={1.8} />
              <text y={34} textAnchor="middle" fontSize={14} fontStyle="italic" fontWeight={600} fontFamily="Lora, serif" fill={selectedNodeId === bRight.id ? ACCENT : INK}>
                {fmtLabel(bRight, domain, showValues).primary}
              </text>
            </g>
          )
        )}

        {/* Rotating inertia drum (J) */}
        {jRight && (
          <g
            transform="translate(215, 0)"
            className="cursor-pointer"
            onClick={(e) => {
              e.stopPropagation();
              onSelectNode(jRight.id);
            }}
          >
            <rect
              x={-26}
              y={-48}
              width={52}
              height={96}
              rx={8}
              fill={selectedNodeId === jRight.id ? 'rgba(37,99,235,0.08)' : '#FFFFFF'}
              stroke={selectedNodeId === jRight.id ? ACCENT : INK}
              strokeWidth={selectedNodeId === jRight.id ? 2.4 : 2}
            />
            <text textAnchor="middle" dominantBaseline="central" fontSize={16} fontStyle="italic" fontWeight={600} fontFamily="Lora, serif" fill={selectedNodeId === jRight.id ? ACCENT : INK}>
              {fmtLabel(jRight, domain, showValues).primary}
            </text>
          </g>
        )}

        {/* Angular velocity arrow Ω (shifted above drum when spring cRight is attached on the right) */}
        {!cRight ? (
          <g transform="translate(268, 0)">
            <path d="M -6 -22 A 14 22 0 1 1 -6 22" fill="none" stroke={MUTED} strokeWidth={1.6} />
            <polygon points="-8,18 -4,26 -11,25" fill={MUTED} />
            <text x={18} y={0} textAnchor="start" dominantBaseline="central" fontSize={12.5} fontStyle="italic" fontFamily="Lora, serif" fill={MUTED}>
              ω
            </text>
          </g>
        ) : (
          <g transform={`translate(${jRight ? 215 : 140}, -72)`}>
            <path d="M -18 8 A 20 12 0 0 1 18 8" fill="none" stroke={MUTED} strokeWidth={1.5} />
            <polygon points="15,4 20,10 12,10" fill={MUTED} />
            <text x={0} y={-10} textAnchor="middle" dominantBaseline="central" fontSize={12.5} fontStyle="italic" fontFamily="Lora, serif" fill={MUTED}>
              ω
            </text>
          </g>
        )}

        {/* Real spring (or capacitor) attached to the MCC output shaft */}
        {cRight && (
          resolveNodeDomain(cRight) === 'electrical' ? (
            <g>
              <line x1={jRight ? 241 : 200} y1={0} x2={342} y2={0} stroke={INK} strokeWidth={2} />
              <ElecCapacitor
                x={jRight ? 292 : 270}
                y={0}
                orient="h"
                label={fmtLabel(cRight, 'electrical', showValues).primary}
                value={fmtLabel(cRight, 'electrical', showValues).value}
                selected={selectedNodeId === cRight.id}
                onClick={() => onSelectNode(cRight.id)}
              />
              <MechWall x={342} y={0} height={68} />
            </g>
          ) : (
            <g>
              <MechSpring
                x1={jRight ? 241 : 200}
                x2={346}
                y={0}
                label={fmtLabel(cRight, 'mechanical', showValues).primary}
                value={fmtLabel(cRight, 'mechanical', showValues).value}
                selected={selectedNodeId === cRight.id}
                onClick={() => onSelectNode(cRight.id)}
              />
              <MechWall x={346} y={0} height={68} />
            </g>
          )
        )}
      </g>
    );
  }

  // TF (Transformer / Gear Train)
  if (domain === 'electrical') {
    const leftSrc = leftStage.sources[0];
    const leftI = leftStage.inertias[0];
    const leftR = leftStage.resistors[0];
    const rightC = rightStage.capacitors[0];
    const rightR = rightStage.resistors[0];
    const rightI = rightStage.inertias[0];

    return (
      <g>
        {/* Primary coil loop */}
        <rect x={-300} y={-80} width={250} height={160} fill="none" stroke={INK} strokeWidth={2} />
        {leftSrc && (
          <ElecSource
            x={-300}
            y={0}
            kind={leftSrc.type === 'Sf' ? 'Sf' : 'Se'}
            label={fmtLabel(leftSrc, 'electrical', showValues).primary}
            value={fmtLabel(leftSrc, 'electrical', showValues).value}
            selected={selectedNodeId === leftSrc.id}
            onClick={() => onSelectNode(leftSrc.id)}
          />
        )}
        {leftI && (
          <ElecInductor
            x={-175}
            y={-80}
            orient="h"
            label={fmtLabel(leftI, 'electrical', showValues).primary}
            value={fmtLabel(leftI, 'electrical', showValues).value}
            selected={selectedNodeId === leftI.id}
            onClick={() => onSelectNode(leftI.id)}
          />
        )}
        {leftR && (
          <ElecResistor
            x={-175}
            y={80}
            orient="h"
            label={fmtLabel(leftR, 'electrical', showValues).primary}
            value={fmtLabel(leftR, 'electrical', showValues).value}
            selected={selectedNodeId === leftR.id}
            onClick={() => onSelectNode(leftR.id)}
          />
        )}

        {/* Ideal Transformer core + coupled coils */}
        <g
          className="cursor-pointer"
          onClick={(e) => {
            e.stopPropagation();
            onSelectNode(transducer.id);
          }}
        >
          <rect x={-58} y={-40} width={116} height={80} fill={BG} />
          {/* Left winding */}
          <path d="M -50 -40 L -24 -40 Q -12 -30 -24 -20 Q -12 -10 -24 0 Q -12 10 -24 20 Q -12 30 -24 40 L -50 40" fill="none" stroke={tpSel ? ACCENT : INK} strokeWidth={2} />
          {/* Magnetic core lines */}
          <line x1={-4} y1={-44} x2={-4} y2={44} stroke={INK} strokeWidth={2} />
          <line x1={4} y1={-44} x2={4} y2={44} stroke={INK} strokeWidth={2} />
          {/* Right winding */}
          <path d="M 50 -40 L 24 -40 Q 12 -30 24 -20 Q 12 -10 24 0 Q 12 10 24 20 Q 12 30 24 40 L 50 40" fill="none" stroke={tpSel ? ACCENT : INK} strokeWidth={2} />
          <text x={0} y={-62} textAnchor="middle" fontSize={12.5} fontFamily="IBM Plex Mono, monospace" fill={tpSel ? ACCENT : INK}>
            1 : {tpLbl.primary}
          </text>
        </g>

        {/* Secondary loop */}
        <rect x={50} y={-80} width={250} height={160} fill="none" stroke={INK} strokeWidth={2} />
        {rightC && (
          <ElecCapacitor
            x={175}
            y={0}
            orient="v"
            label={fmtLabel(rightC, 'electrical', showValues).primary}
            value={fmtLabel(rightC, 'electrical', showValues).value}
            selected={selectedNodeId === rightC.id}
            onClick={() => onSelectNode(rightC.id)}
          />
        )}
        {rightC && (
          <>
            <line x1={175} y1={-80} x2={175} y2={80} stroke={INK} strokeWidth={1.8} />
            <circle cx={175} cy={-80} r={3.5} fill={INK} />
            <circle cx={175} cy={80} r={3.5} fill={INK} />
          </>
        )}
        {rightR && (
          <ElecResistor
            x={300}
            y={0}
            orient="v"
            label={fmtLabel(rightR, 'electrical', showValues).primary}
            value={fmtLabel(rightR, 'electrical', showValues).value}
            selected={selectedNodeId === rightR.id}
            onClick={() => onSelectNode(rightR.id)}
          />
        )}
        {rightI && (
          <ElecInductor
            x={175}
            y={-80}
            orient="h"
            label={fmtLabel(rightI, 'electrical', showValues).primary}
            value={fmtLabel(rightI, 'electrical', showValues).value}
            selected={selectedNodeId === rightI.id}
            onClick={() => onSelectNode(rightI.id)}
          />
        )}
      </g>
    );
  }

  // Mechanical Gear Train (TF)
  const src = leftStage.sources[0];
  const j1 = leftStage.inertias[0];
  const c2 = rightStage.capacitors[0];
  const b2 = rightStage.resistors[0];
  const j2 = rightStage.inertias[0];

  return (
    <g>
      {/* Input shaft */}
      <line x1={-275} y1={-36} x2={-18} y2={-36} stroke={INK} strokeWidth={2} />
      <line x1={-275} y1={-28} x2={-18} y2={-28} stroke={INK} strokeWidth={2} />
      {src && (
        <MechArrow
          x={-340}
          y={-32}
          kind={src.type === 'Sf' ? 'Sf' : 'Se'}
          label={fmtLabel(src, 'mechanical', showValues).primary}
          value={fmtLabel(src, 'mechanical', showValues).value}
          selected={selectedNodeId === src.id}
          onClick={() => onSelectNode(src.id)}
        />
      )}
      {j1 && (
        <g
          transform="translate(-155, -32)"
          className="cursor-pointer"
          onClick={(e) => {
            e.stopPropagation();
            onSelectNode(j1.id);
          }}
        >
          <rect x={-26} y={-40} width={52} height={80} rx={6} fill={selectedNodeId === j1.id ? 'rgba(37,99,235,0.08)' : '#FFFFFF'} stroke={selectedNodeId === j1.id ? ACCENT : INK} strokeWidth={2} />
          <text textAnchor="middle" dominantBaseline="central" fontSize={15} fontStyle="italic" fontWeight={600} fontFamily="Lora, serif" fill={selectedNodeId === j1.id ? ACCENT : INK}>
            {fmtLabel(j1, 'mechanical', showValues).primary}
          </text>
        </g>
      )}

      {/* Meshing gears (TF : n) */}
      <g
        className="cursor-pointer"
        onClick={(e) => {
          e.stopPropagation();
          onSelectNode(transducer.id);
        }}
      >
        <circle cx={-18} cy={-32} r={26} fill={tpSel ? 'rgba(37,99,235,0.08)' : '#FFFFFF'} stroke={tpSel ? ACCENT : INK} strokeWidth={2} strokeDasharray="5 3" />
        <circle cx={-18} cy={-32} r={5} fill={INK} />
        <circle cx={18} cy={32} r={42} fill={tpSel ? 'rgba(37,99,235,0.08)' : '#FFFFFF'} stroke={tpSel ? ACCENT : INK} strokeWidth={2} strokeDasharray="6 3" />
        <circle cx={18} cy={32} r={6} fill={INK} />
        <text x={0} y={-76} textAnchor="middle" fontSize={12.5} fontFamily="IBM Plex Mono, monospace" fill={tpSel ? ACCENT : INK}>
          TF : {tpLbl.primary}
        </text>
      </g>

      {/* Output shaft terminates cleanly at the first load element */}
      {(() => {
        const shaftEnd = c2 ? 92 : j2 ? 122 : b2 ? 210 : 265;
        return (
          <>
            <line x1={18} y1={28} x2={shaftEnd} y2={28} stroke={INK} strokeWidth={2} />
            <line x1={18} y1={36} x2={shaftEnd} y2={36} stroke={INK} strokeWidth={2} />
            {(c2 || b2) && (
              <line x1={shaftEnd} y1={22} x2={shaftEnd} y2={42} stroke={INK} strokeWidth={2.2} strokeLinecap="round" />
            )}
          </>
        );
      })()}

      {c2 && (
        <MechSpring
          x1={92}
          x2={210}
          y={32}
          label={fmtLabel(c2, 'mechanical', showValues).primary}
          value={fmtLabel(c2, 'mechanical', showValues).value}
          selected={selectedNodeId === c2.id}
          onClick={() => onSelectNode(c2.id)}
        />
      )}
      {b2 && (
        <MechDamper
          x1={210}
          x2={310}
          y={32}
          label={fmtLabel(b2, 'mechanical', showValues).primary}
          value={fmtLabel(b2, 'mechanical', showValues).value}
          selected={selectedNodeId === b2.id}
          onClick={() => onSelectNode(b2.id)}
        />
      )}
      {j2 && (
        <MechMass x={150} y={32} w={56} h={52} label={fmtLabel(j2, 'mechanical', showValues).primary} value={fmtLabel(j2, 'mechanical', showValues).value} selected={selectedNodeId === j2.id} onClick={() => onSelectNode(j2.id)} />
      )}
      <MechWall x={310} y={32} height={74} />
    </g>
  );
}

/**
 * Fallback clean structural schematic for arbitrary multi-junction user bond graphs.
 */
function GeneralSchematic({
  stages,
  looseNodes,
  domain,
  selectedNodeId,
  showValues,
  onSelectNode,
}: {
  stages: SchematicStage[];
  looseNodes: BGNode[];
  domain: SchematicDomain;
  selectedNodeId: string | null;
  showValues: boolean;
  onSelectNode: (id: string | null) => void;
}) {
  if (stages.length === 0 && looseNodes.length > 0) {
    const gap = 110;
    const startX = -((looseNodes.length - 1) * gap) / 2;
    return (
      <g>
        {looseNodes.map((n, i) => {
          const x = startX + i * gap;
          const lbl = fmtLabel(n, domain, showValues);
          const sel = selectedNodeId === n.id;
          const onClick = () => onSelectNode(n.id);
          if (domain === 'electrical') {
            if (n.type === 'R') return <ElecResistor key={n.id} x={x} y={0} orient="h" label={lbl.primary} value={lbl.value} selected={sel} onClick={onClick} />;
            if (n.type === 'C') return <ElecCapacitor key={n.id} x={x} y={0} orient="h" label={lbl.primary} value={lbl.value} selected={sel} onClick={onClick} />;
            if (n.type === 'I') return <ElecInductor key={n.id} x={x} y={0} orient="h" label={lbl.primary} value={lbl.value} selected={sel} onClick={onClick} />;
            if (n.type === 'Se' || n.type === 'Sf') return <ElecSource key={n.id} x={x} y={0} kind={n.type} label={lbl.primary} value={lbl.value} selected={sel} onClick={onClick} />;
          } else {
            if (n.type === 'C') return <MechSpring key={n.id} x1={x - 42} x2={x + 42} y={0} label={lbl.primary} value={lbl.value} selected={sel} onClick={onClick} />;
            if (n.type === 'R') return <MechDamper key={n.id} x1={x - 42} x2={x + 42} y={0} label={lbl.primary} value={lbl.value} selected={sel} onClick={onClick} />;
            if (n.type === 'I') return <MechMass key={n.id} x={x} y={0} w={64} h={50} label={lbl.primary} value={lbl.value} selected={sel} onClick={onClick} />;
            if (n.type === 'Se' || n.type === 'Sf') return <MechArrow key={n.id} x={x - 36} y={0} kind={n.type} label={lbl.primary} value={lbl.value} selected={sel} onClick={onClick} />;
          }
          const text = `${n.type} : ${lbl.primary}`;
          const boxW = Math.max(66, text.length * 8 + 20);
          return (
            <g key={n.id} transform={`translate(${x}, 0)`} className="cursor-pointer" onClick={(e) => { e.stopPropagation(); onClick(); }}>
              <rect x={-boxW / 2} y={-20} width={boxW} height={40} rx={8} fill="#FFFFFF" stroke={sel ? ACCENT : INK} strokeWidth={1.8} />
              <text textAnchor="middle" dominantBaseline="central" fontSize={13} fontFamily="IBM Plex Mono, monospace" fill={INK}>
                {text}
              </text>
            </g>
          );
        })}
      </g>
    );
  }

  const gap = 360;
  const startX = -((stages.length - 1) * gap) / 2;
  return (
    <g>
      {stages.map((st, idx) => {
        const stageDomain: 'mechanical' | 'electrical' =
          domain === 'mixed' ? (idx === 0 ? 'electrical' : 'mechanical') : domain;
        return (
          <g key={st.junction.id} transform={`translate(${startX + idx * gap}, 0) scale(0.76)`}>
            {stageDomain === 'mechanical' ? (
              st.junction.type === '1' ? (
                <SingleMechanicalOneJunction stage={st} selectedNodeId={selectedNodeId} showValues={showValues} onSelectNode={onSelectNode} />
              ) : (
                <SingleMechanicalZeroJunction stage={st} selectedNodeId={selectedNodeId} showValues={showValues} onSelectNode={onSelectNode} />
              )
            ) : st.junction.type === '1' ? (
              <SingleElectricalSeriesLoop stage={st} selectedNodeId={selectedNodeId} showValues={showValues} onSelectNode={onSelectNode} />
            ) : (
              <SingleElectricalParallel stage={st} selectedNodeId={selectedNodeId} showValues={showValues} onSelectNode={onSelectNode} />
            )}
          </g>
        );
      })}
    </g>
  );
}

export function SchematicView({
  model,
  domain,
  selectedNodeId,
  showValues,
  snapToGrid,
  svgRef,
  onSelectNode,
}: SchematicViewProps) {
  const analysis = useMemo(() => analyzeForSchematic(model), [model]);
  const singleDomain: 'mechanical' | 'electrical' =
    domain === 'mixed' ? 'mechanical' : domain;
  const ariaLabel =
    domain === 'mixed'
      ? 'Schéma équivalent mixte électrique et mécanique'
      : domain === 'electrical'
      ? 'Schéma équivalent électrique'
      : 'Schéma équivalent mécanique';

  return (
    <div
      data-testid="schematic-view"
      className="relative w-full h-full overflow-hidden bg-[#FBFBF9] flex items-center justify-center"
      onClick={() => onSelectNode(null)}
    >
      {/* Subtle architectural dot grid matching Bond Graph view */}
      {snapToGrid && (
        <div
          aria-hidden="true"
          className="absolute inset-0 z-0 pointer-events-none opacity-85"
          style={{
            backgroundImage: 'radial-gradient(circle, #D4D2C9 1px, transparent 1px)',
            backgroundSize: '20px 20px',
            backgroundPosition: '50% 50%',
          }}
        />
      )}

      {analysis.kind === 'empty' ? (
        <div className="relative z-10 text-center px-6 max-w-xs">
          <h2 className="font-serif text-[22px] text-[#1A1A1E] font-medium">
            Aucun élément à représenter
          </h2>
          <p className="text-[13.5px] text-[#5B5B64] mt-1.5 leading-relaxed">
            Revenez à la vue Bond graph pour placer des éléments ou charger un exemple.
          </p>
        </div>
      ) : (
        <svg
          ref={svgRef}
          viewBox={
            analysis.looseNodes.length > 0
              ? '-420 -205 840 465'
              : '-420 -205 840 410'
          }
          className="relative z-10 w-full h-full max-w-[1060px] max-h-[640px] px-4 md:px-10 select-none"
          role="img"
          aria-label={ariaLabel}
        >
          {analysis.kind === 'single-1' && singleDomain === 'mechanical' && (
            <SingleMechanicalOneJunction
              stage={analysis.stages[0]}
              selectedNodeId={selectedNodeId}
              showValues={showValues}
              onSelectNode={onSelectNode}
            />
          )}
          {analysis.kind === 'single-0' && singleDomain === 'mechanical' && (
            <SingleMechanicalZeroJunction
              stage={analysis.stages[0]}
              selectedNodeId={selectedNodeId}
              showValues={showValues}
              onSelectNode={onSelectNode}
            />
          )}
          {analysis.kind === 'single-1' && singleDomain === 'electrical' && (
            <SingleElectricalSeriesLoop
              stage={analysis.stages[0]}
              selectedNodeId={selectedNodeId}
              showValues={showValues}
              onSelectNode={onSelectNode}
            />
          )}
          {analysis.kind === 'single-0' && singleDomain === 'electrical' && (
            <SingleElectricalParallel
              stage={analysis.stages[0]}
              selectedNodeId={selectedNodeId}
              showValues={showValues}
              onSelectNode={onSelectNode}
            />
          )}
          {analysis.kind === 'coupled-two-port' && analysis.transducer && (
            <CoupledTwoPortSchematic
              leftStage={analysis.stages[0]}
              rightStage={analysis.stages[1]}
              transducer={analysis.transducer}
              domain={domain}
              selectedNodeId={selectedNodeId}
              showValues={showValues}
              onSelectNode={onSelectNode}
            />
          )}
          {analysis.kind === 'general' && (
            <GeneralSchematic
              stages={analysis.stages}
              looseNodes={analysis.looseNodes}
              domain={domain}
              selectedNodeId={selectedNodeId}
              showValues={showValues}
              onSelectNode={onSelectNode}
            />
          )}

          {/* Éléments non reliés ajoutés par l’utilisateur : toujours visibles immédiatement */}
          {analysis.kind !== 'general' && analysis.looseNodes.length > 0 && (
            <g transform="translate(0, 178)">
              <text
                x={0}
                y={-36}
                textAnchor="middle"
                fontSize={10.5}
                fontFamily="IBM Plex Mono, monospace"
                fill={MUTED}
                opacity={0.75}
              >
                Non reliés
              </text>
              {analysis.looseNodes.map((n, i) => {
                const gap = 128;
                const x = (i - (analysis.looseNodes.length - 1) / 2) * gap;
                const nodeDom = resolveNodeDomain(n);
                const lbl = fmtLabel(n, nodeDom, showValues);
                const sel = selectedNodeId === n.id;
                const onClick = () => onSelectNode(n.id);
                if (n.type === 'C') {
                  return nodeDom === 'electrical' ? (
                    <ElecCapacitor key={n.id} x={x} y={0} orient="h" label={lbl.primary} selected={sel} onClick={onClick} />
                  ) : (
                    <MechSpring key={n.id} x1={x - 42} x2={x + 42} y={0} label={lbl.primary} selected={sel} onClick={onClick} />
                  );
                }
                if (n.type === 'R') {
                  return nodeDom === 'electrical' ? (
                    <ElecResistor key={n.id} x={x} y={0} orient="h" label={lbl.primary} selected={sel} onClick={onClick} />
                  ) : (
                    <MechDamper key={n.id} x1={x - 42} x2={x + 42} y={0} label={lbl.primary} selected={sel} onClick={onClick} />
                  );
                }
                if (n.type === 'I') {
                  return nodeDom === 'electrical' ? (
                    <ElecInductor key={n.id} x={x} y={0} orient="h" label={lbl.primary} selected={sel} onClick={onClick} />
                  ) : (
                    <MechMass key={n.id} x={x} y={0} w={58} h={42} label={lbl.primary} selected={sel} onClick={onClick} />
                  );
                }
                if (n.type === 'Se' || n.type === 'Sf') {
                  return nodeDom === 'electrical' ? (
                    <ElecSource key={n.id} x={x} y={0} kind={n.type} label={lbl.primary} selected={sel} onClick={onClick} />
                  ) : (
                    <MechArrow key={n.id} x={x - 36} y={0} kind={n.type} label={lbl.primary} selected={sel} onClick={onClick} />
                  );
                }
                const text = n.type === '0' || n.type === '1' ? n.type : `${n.type} : ${lbl.primary}`;
                const boxW = Math.max(54, text.length * 8 + 20);
                return (
                  <g key={n.id} transform={`translate(${x}, 0)`} className="cursor-pointer" onClick={(e) => { e.stopPropagation(); onClick(); }}>
                    <rect x={-boxW / 2} y={-18} width={boxW} height={36} rx={8} fill="#FFFFFF" stroke={sel ? ACCENT : INK} strokeWidth={1.6} strokeDasharray="4 3" />
                    <text textAnchor="middle" dominantBaseline="central" fontSize={13} fontFamily="IBM Plex Mono, monospace" fill={INK}>
                      {text}
                    </text>
                  </g>
                );
              })}
            </g>
          )}
        </svg>
      )}
    </div>
  );
}
