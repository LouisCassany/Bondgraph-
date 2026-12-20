import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  analyzeForSchematic,
  resolveNodeDomain,
  resolveStageDomain,
  SchematicAnalysis,
  SchematicStage,
  schematicSymbolLabel,
} from '../bondgraph/schematic';
import { BGModel, BGNode, ElementDomain, SchematicDomain } from '../bondgraph/types';
import { ViewTransform } from './Canvas';

interface SchematicViewProps {
  model: BGModel;
  domain: SchematicDomain;
  view: ViewTransform;
  selectedNodeId: string | null;
  showValues: boolean;
  snapToGrid: boolean;
  svgRef?: React.RefObject<SVGSVGElement | null>;
  onChangeView: (view: ViewTransform) => void;
  onSelectNode: (id: string | null) => void;
}

const INK = '#1A1A1E';
const MUTED = '#5B5B64';
const ACCENT = '#2563EB';
const BG = '#FBFBF9';

function fmtLabel(
  node: BGNode,
  domain: SchematicDomain,
  showValues: boolean
): { primary: string; value?: string } {
  const sym = schematicSymbolLabel(node, domain);
  const val =
    showValues && node.value ? `${node.value}${node.unit ? ` ${node.unit}` : ''}` : undefined;
  return { primary: sym, value: val };
}

/**
 * Estimates world-space bounding box of the schematic so Fit-to-View frames it cleanly.
 */
export function getSchematicWorldBounds(
  analysis: SchematicAnalysis,
  domain: SchematicDomain
): { minX: number; maxX: number; minY: number; maxY: number } {
  if (analysis.kind === 'empty') {
    return { minX: -200, maxX: 200, minY: -120, maxY: 120 };
  }

  let minX = -320;
  let maxX = 320;
  let minY = -170;
  let maxY = 170;

  if (analysis.kind === 'single-1' || analysis.kind === 'single-0') {
    const st = analysis.stages[0];
    const singleDom = domain === 'mixed' ? resolveStageDomain(st, 'mechanical') : domain;
    if (singleDom === 'mechanical') {
      const branches = st.capacitors.length + st.resistors.length;
      const halfH = Math.max(105, branches * 32 + 35);
      minX = -255;
      maxX = 240 + Math.max(0, st.inertias.length - 1) * 86;
      minY = -halfH;
      maxY = halfH;
    } else if (analysis.kind === 'single-0') {
      const cols =
        st.sources.length + st.resistors.length + st.capacitors.length + st.inertias.length;
      const halfW = Math.max(180, ((cols - 1) * 136) / 2 + 80);
      minX = -halfW;
      maxX = halfW;
      minY = -140;
      maxY = 140;
    } else {
      minX = -270;
      maxX = 255;
      minY = -145;
      maxY = 145;
    }
  } else if (analysis.kind === 'coupled-two-port' && analysis.transducer) {
    const right = analysis.stages[1];
    const extraRight =
      Math.max(0, right.resistors.length - 1) * 90 +
      Math.max(0, right.inertias.length - 1) * 84 +
      right.capacitors.length * 105 +
      right.sources.length * 90;
    minX = -375;
    maxX = 285 + extraRight;
    minY = -155;
    maxY = 155;
  } else if (analysis.kind === 'general') {
    if (analysis.stages.length === 0) {
      const halfW = Math.max(180, (analysis.looseNodes.length * 116) / 2 + 40);
      minX = -halfW;
      maxX = halfW;
      minY = -110;
      maxY = 110;
    } else if (getMechanicalOneZeroPair(analysis, domain)) {
      const { oneStage, zeroStage } = getMechanicalOneZeroPair(analysis, domain)!;
      const branches = oneStage.capacitors.length + oneStage.resistors.length;
      const blockH = Math.max(78, branches * 64);
      const inertiaSpan = Math.max(1, oneStage.inertias.length) * 88 + Math.max(0, oneStage.inertias.length - 1) * 8;
      const seriesCount = zeroStage.resistors.length + zeroStage.capacitors.length + zeroStage.inertias.length;
      const seriesSpan = Math.max(seriesCount * 112, 112);
      const sourceTail = zeroStage.sources.length > 0 ? 84 : 24;
      const totalW = 178 + inertiaSpan + 42 + seriesSpan + sourceTail;
      const topExtra = oneStage.sources.length > 0 ? 44 + (oneStage.sources.length - 1) * 42 + 24 : 28;
      minX = -totalW / 2 - 28;
      maxX = totalW / 2 + 28;
      minY = -blockH / 2 - topExtra;
      maxY = blockH / 2 + 34;
    } else {
      const gap = 410;
      const halfSpan = ((analysis.stages.length - 1) * gap) / 2 + 230;
      minX = -halfSpan;
      maxX = halfSpan;
      minY = -175;
      maxY = 175;
    }
  }

  if (analysis.looseNodes.length > 0 && analysis.stages.length > 0) {
    const looseHalfW = (analysis.looseNodes.length * 132) / 2 + 40;
    minX = Math.min(minX, -looseHalfW);
    maxX = Math.max(maxX, looseHalfW);
    maxY = Math.max(maxY, 245);
  }

  return { minX, maxX, minY, maxY };
}

/**
 * Detects a direct bond between one mechanical 1-junction and one mechanical 0-junction
 * (no TF/GY transducer between them) so it renders as a single physically unified mechanism.
 */
function getMechanicalOneZeroPair(
  analysis: SchematicAnalysis,
  domain: SchematicDomain
): { oneStage: SchematicStage; zeroStage: SchematicStage } | null {
  if (analysis.stages.length !== 2 || analysis.stageConnections.length !== 1) return null;
  const conn = analysis.stageConnections[0];
  if (conn.via) return null;

  const a = analysis.stages[conn.fromStageIndex];
  const b = analysis.stages[conn.toStageIndex];
  if (!a || !b || a.junction.type === b.junction.type) return null;

  const fallback: ElementDomain = domain === 'electrical' ? 'electrical' : 'mechanical';
  if (resolveStageDomain(a, fallback) !== 'mechanical' || resolveStageDomain(b, fallback) !== 'mechanical') {
    return null;
  }

  return a.junction.type === '1'
    ? { oneStage: a, zeroStage: b }
    : { oneStage: b, zeroStage: a };
}

/**
 * European IEC Resistor (rectangle) centered at (x, y).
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
  onClick?: () => void;
}) {
  const c = selected ? ACCENT : INK;
  const w = orient === 'h' ? 52 : 20;
  const h = orient === 'h' ? 20 : 52;
  return (
    <g
      transform={`translate(${x}, ${y})`}
      className={onClick ? 'cursor-pointer' : undefined}
      onClick={
        onClick
          ? (e) => {
              e.stopPropagation();
              onClick();
            }
          : undefined
      }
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
  onClick?: () => void;
}) {
  const c = selected ? ACCENT : INK;
  const pathH = 'M -28 0 Q -21 -14 -14 0 Q -7 -14 0 0 Q 7 -14 14 0 Q 21 -14 28 0';
  const pathV = 'M 0 -28 Q 14 -21 0 -14 Q 14 -7 0 0 Q 14 7 0 14 Q 14 21 0 28';
  return (
    <g
      transform={`translate(${x}, ${y})`}
      className={onClick ? 'cursor-pointer' : undefined}
      onClick={
        onClick
          ? (e) => {
              e.stopPropagation();
              onClick();
            }
          : undefined
      }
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
  onClick?: () => void;
}) {
  const c = selected ? ACCENT : INK;
  return (
    <g
      transform={`translate(${x}, ${y})`}
      className={onClick ? 'cursor-pointer' : undefined}
      onClick={
        onClick
          ? (e) => {
              e.stopPropagation();
              onClick();
            }
          : undefined
      }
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
  labelSide = 'left',
  onClick,
}: {
  x: number;
  y: number;
  kind: 'Se' | 'Sf';
  label: string;
  value?: string;
  selected: boolean;
  labelSide?: 'left' | 'right';
  onClick?: () => void;
}) {
  const c = selected ? ACCENT : INK;
  const tx = labelSide === 'left' ? -34 : 34;
  const anchor = labelSide === 'left' ? 'end' : 'start';
  return (
    <g
      transform={`translate(${x}, ${y})`}
      className={onClick ? 'cursor-pointer' : undefined}
      onClick={
        onClick
          ? (e) => {
              e.stopPropagation();
              onClick();
            }
          : undefined
      }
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
        x={tx}
        y={value ? -6 : 0}
        textAnchor={anchor}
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
          x={tx}
          y={10}
          textAnchor={anchor}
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
 * Mechanical fixed hatched wall (bâti). Supports left- or right-hand grounding.
 */
function MechWall({
  x,
  y,
  height,
  side = 'left',
}: {
  x: number;
  y: number;
  height: number;
  side?: 'left' | 'right';
}) {
  const half = height / 2;
  const hatches: number[] = [];
  for (let yy = -half + 6; yy <= half - 4; yy += 12) hatches.push(yy);
  const dx = side === 'right' ? 12 : -12;
  return (
    <g transform={`translate(${x}, ${y})`}>
      <line x1={0} y1={-half} x2={0} y2={half} stroke={INK} strokeWidth={2.5} strokeLinecap="round" />
      {hatches.map((hy) => (
        <line
          key={hy}
          x1={0}
          y1={hy}
          x2={dx}
          y2={side === 'right' ? hy - 10 : hy + 10}
          stroke={INK}
          strokeWidth={1.5}
          strokeLinecap="round"
        />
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
  onClick?: () => void;
}) {
  const c = selected ? ACCENT : INK;
  const mid = (x1 + x2) / 2;
  const span = Math.max(x2 - x1, 72);
  const coilW = Math.min(span * 0.56, 82);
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
      className={onClick ? 'cursor-pointer' : undefined}
      onClick={
        onClick
          ? (e) => {
              e.stopPropagation();
              onClick();
            }
          : undefined
      }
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
  onClick?: () => void;
}) {
  const c = selected ? ACCENT : INK;
  const mid = (x1 + x2) / 2;
  const span = Math.max(x2 - x1, 72);
  const cylLeft = mid - 18;
  const cylRight = mid + 18;
  return (
    <g
      className={onClick ? 'cursor-pointer' : undefined}
      onClick={
        onClick
          ? (e) => {
              e.stopPropagation();
              onClick();
            }
          : undefined
      }
    >
      <rect x={x1} y={y - 24} width={span} height={48} fill="transparent" />
      <line x1={x1} y1={y} x2={cylLeft} y2={y} stroke={c} strokeWidth={selected ? 2.4 : 2} />
      <path
        d={`M ${cylRight} ${y - 12} L ${cylLeft} ${y - 12} L ${cylLeft} ${y + 12} L ${cylRight} ${y + 12}`}
        fill="none"
        stroke={c}
        strokeWidth={selected ? 2.4 : 2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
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
  rollers = true,
  onClick,
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
  value?: string;
  selected: boolean;
  rollers?: boolean;
  onClick?: () => void;
}) {
  const c = selected ? ACCENT : INK;
  return (
    <g
      transform={`translate(${x}, ${y})`}
      className={onClick ? 'cursor-pointer' : undefined}
      onClick={
        onClick
          ? (e) => {
              e.stopPropagation();
              onClick();
            }
          : undefined
      }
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
      {rollers && (
        <>
          <circle cx={-w * 0.28} cy={h / 2 + 7} r={5} fill={BG} stroke={INK} strokeWidth={1.6} />
          <circle cx={w * 0.28} cy={h / 2 + 7} r={5} fill={BG} stroke={INK} strokeWidth={1.6} />
        </>
      )}
    </g>
  );
}

/**
 * Horizontal force/velocity arrow extending right from a mass block or shaft.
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
  onClick?: () => void;
}) {
  const c = selected ? ACCENT : INK;
  const len = 70;
  return (
    <g
      className={onClick ? 'cursor-pointer' : undefined}
      onClick={
        onClick
          ? (e) => {
              e.stopPropagation();
              onClick();
            }
          : undefined
      }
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
 * Renders any 1-port element (R, C, I, Se, Sf) strictly according to its own resolved domain!
 */
function RenderDomainElement({
  node,
  x,
  y,
  orient = 'h',
  span = 84,
  showValues,
  selected,
  onClick,
}: {
  node: BGNode;
  x: number;
  y: number;
  orient?: 'h' | 'v';
  span?: number;
  showValues: boolean;
  selected: boolean;
  onClick?: () => void;
}) {
  const nodeDom = resolveNodeDomain(node);
  const lbl = fmtLabel(node, nodeDom, showValues);

  if (nodeDom === 'electrical') {
    if (node.type === 'R') {
      return <ElecResistor x={x} y={y} orient={orient} label={lbl.primary} value={lbl.value} selected={selected} onClick={onClick} />;
    }
    if (node.type === 'C') {
      return <ElecCapacitor x={x} y={y} orient={orient} label={lbl.primary} value={lbl.value} selected={selected} onClick={onClick} />;
    }
    if (node.type === 'I') {
      return <ElecInductor x={x} y={y} orient={orient} label={lbl.primary} value={lbl.value} selected={selected} onClick={onClick} />;
    }
    if (node.type === 'Se' || node.type === 'Sf') {
      return <ElecSource x={x} y={y} kind={node.type} label={lbl.primary} value={lbl.value} selected={selected} onClick={onClick} />;
    }
  }

  // Mechanical element (rotate 90deg when placed on a vertical wire branch)
  const half = span / 2;
  if (node.type === 'C') {
    return (
      <g transform={orient === 'v' ? `translate(${x},${y}) rotate(90)` : `translate(${x},${y})`}>
        <rect x={-half} y={-14} width={span} height={28} fill={BG} />
        <MechSpring x1={-half} x2={half} y={0} label={lbl.primary} value={lbl.value} selected={selected} onClick={onClick} />
      </g>
    );
  }
  if (node.type === 'R') {
    return (
      <g transform={orient === 'v' ? `translate(${x},${y}) rotate(90)` : `translate(${x},${y})`}>
        <rect x={-half} y={-14} width={span} height={28} fill={BG} />
        <MechDamper x1={-half} x2={half} y={0} label={lbl.primary} value={lbl.value} selected={selected} onClick={onClick} />
      </g>
    );
  }
  if (node.type === 'I') {
    return <MechMass x={x} y={y} w={54} h={38} rollers={false} label={lbl.primary} value={lbl.value} selected={selected} onClick={onClick} />;
  }
  if (node.type === 'Se' || node.type === 'Sf') {
    return (
      <g transform={orient === 'v' ? `translate(${x},${y})` : `translate(${x},${y})`}>
        <rect x={-35} y={-8} width={70} height={16} fill={BG} />
        <MechArrow x={-35} y={0} kind={node.type} label={lbl.primary} value={lbl.value} selected={selected} onClick={onClick} />
      </g>
    );
  }
  return null;
}

/**
 * Renders a single 1-junction star as a classic Mass–Spring–Damper schematic.
 * Respects per-element domain if any element was explicitly switched to electrical.
 */
function SingleMechanicalOneJunction({
  stage,
  selectedNodeId,
  showValues,
}: {
  stage: SchematicStage;
  selectedNodeId: string | null;
  showValues: boolean;
}) {
  const branches: { kind: 'C' | 'R'; node: BGNode }[] = [
    ...stage.capacitors.map((n) => ({ kind: 'C' as const, node: n })),
    ...stage.resistors.map((n) => ({ kind: 'R' as const, node: n })),
  ];
  const rowGap = 64;
  const wallX = -210;
  const blockStartX = 56;
  const blockW = 88;
  const blockH = Math.max(76, branches.length * rowGap);
  const wallH = Math.max(120, blockH + 28);

  const inertias = stage.inertias;
  const inertiaSpacing = 96;
  const lastInertiaX =
    inertias.length > 0 ? blockStartX + (inertias.length - 1) * inertiaSpacing : blockStartX;
  const rightEdgeX = inertias.length > 0 ? lastInertiaX + blockW / 2 : blockStartX + 6;
  const groundY = blockH / 2 + 13;

  return (
    <g>
      <MechWall x={wallX} y={0} height={wallH} />
      <line
        x1={wallX - 18}
        y1={groundY}
        x2={rightEdgeX + 115}
        y2={groundY}
        stroke={INK}
        strokeOpacity={0.22}
        strokeWidth={1.2}
        strokeDasharray="5 5"
      />

      {/* Parallel springs & dampers between wall and mass */}
      {branches.length === 0 ? (
        <line
          x1={wallX}
          y1={0}
          x2={blockStartX - blockW / 2}
          y2={0}
          stroke={INK}
          strokeWidth={1.8}
          strokeDasharray="4 4"
        />
      ) : (
        branches.map((br, i) => {
          const y = (i - (branches.length - 1) / 2) * rowGap;
          const nodeDom = resolveNodeDomain(br.node);
          const lbl = fmtLabel(br.node, nodeDom, showValues);
          const xStart = wallX;
          const xEnd = blockStartX - blockW / 2;
          const midX = (xStart + xEnd) / 2;
          if (nodeDom === 'electrical') {
            return (
              <g key={br.node.id}>
                <line x1={xStart} y1={y} x2={xEnd} y2={y} stroke={INK} strokeWidth={2} />
                {br.kind === 'C' ? (
                  <ElecCapacitor
                    x={midX}
                    y={y}
                    orient="h"
                    label={lbl.primary}
                    value={lbl.value}
                    selected={selectedNodeId === br.node.id}
                  />
                ) : (
                  <ElecResistor
                    x={midX}
                    y={y}
                    orient="h"
                    label={lbl.primary}
                    value={lbl.value}
                    selected={selectedNodeId === br.node.id}
                  />
                )}
              </g>
            );
          }
          if (br.kind === 'C') {
            return (
              <MechSpring
                key={br.node.id}
                x1={xStart}
                x2={xEnd}
                y={y}
                label={lbl.primary}
                value={lbl.value}
                selected={selectedNodeId === br.node.id}
              />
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
            />
          );
        })
      )}

      {/* Inertias (masses or inductors if explicitly marked electrical) */}
      {inertias.length === 0 ? (
        <rect
          x={blockStartX - 10}
          y={-blockH / 2}
          width={16}
          height={blockH}
          rx={3}
          fill="#FFFFFF"
          stroke={INK}
          strokeWidth={2}
        />
      ) : (
        inertias.map((mNode, idx) => {
          const mx = blockStartX + idx * inertiaSpacing;
          const mDom = resolveNodeDomain(mNode);
          const lbl = fmtLabel(mNode, mDom, showValues);
          return (
            <g key={mNode.id}>
              {idx > 0 && (
                <line
                  x1={mx - inertiaSpacing + blockW / 2}
                  y1={0}
                  x2={mx - blockW / 2}
                  y2={0}
                  stroke={INK}
                  strokeWidth={2.2}
                />
              )}
              {mDom === 'electrical' ? (
                <g>
                  <line x1={mx - blockW / 2} y1={0} x2={mx + blockW / 2} y2={0} stroke={INK} strokeWidth={2} />
                  <ElecInductor
                    x={mx}
                    y={0}
                    orient="h"
                    label={lbl.primary}
                    value={lbl.value}
                    selected={selectedNodeId === mNode.id}
                  />
                </g>
              ) : (
                <MechMass
                  x={mx}
                  y={0}
                  w={blockW}
                  h={blockH}
                  label={lbl.primary}
                  value={lbl.value}
                  selected={selectedNodeId === mNode.id}
                />
              )}
            </g>
          );
        })
      )}

      {/* Effort/Flow sources pulling right (or ElecSource if marked electrical) */}
      {stage.sources.map((src, i) => {
        const sy = (i - (stage.sources.length - 1) / 2) * 52;
        const sDom = resolveNodeDomain(src);
        const lbl = fmtLabel(src, sDom, showValues);
        if (sDom === 'electrical') {
          return (
            <g key={src.id}>
              <line x1={rightEdgeX} y1={sy} x2={rightEdgeX + 46} y2={sy} stroke={INK} strokeWidth={2} />
              <ElecSource
                x={rightEdgeX + 46}
                y={sy}
                kind={src.type === 'Sf' ? 'Sf' : 'Se'}
                label={lbl.primary}
                value={lbl.value}
                labelSide="right"
                selected={selectedNodeId === src.id}
              />
            </g>
          );
        }
        return (
          <MechArrow
            key={src.id}
            x={rightEdgeX}
            y={sy}
            kind={src.type === 'Sf' ? 'Sf' : 'Se'}
            label={lbl.primary}
            value={lbl.value}
            selected={selectedNodeId === src.id}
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
  showLeftWall = true,
  showRightWall = false,
}: {
  stage: SchematicStage;
  selectedNodeId: string | null;
  showValues: boolean;
  showLeftWall?: boolean;
  showRightWall?: boolean;
}) {
  const elems: BGNode[] = [...stage.resistors, ...stage.capacitors, ...stage.inertias];
  const segW = 112;
  const totalW = Math.max(elems.length * segW, 140);
  const startX = -totalW / 2;
  const endX = startX + (elems.length > 0 ? elems.length * segW : totalW);

  return (
    <g>
      {showLeftWall && <MechWall x={startX} y={0} height={96} side="left" />}
      {elems.length === 0 && (
        <line x1={startX} y1={0} x2={endX} y2={0} stroke={INK} strokeWidth={2} />
      )}
      {elems.map((n, i) => {
        const x1 = startX + i * segW;
        const x2 = x1 + segW;
        const midX = (x1 + x2) / 2;
        const nodeDom = resolveNodeDomain(n);
        const lbl = fmtLabel(n, nodeDom, showValues);
        const sel = selectedNodeId === n.id;

        if (nodeDom === 'electrical') {
          return (
            <g key={n.id}>
              <line x1={x1} y1={0} x2={x2} y2={0} stroke={INK} strokeWidth={2} />
              <RenderDomainElement node={n} x={midX} y={0} orient="h" showValues={showValues} selected={sel} />
            </g>
          );
        }

        if (n.type === 'C') {
          return <MechSpring key={n.id} x1={x1} x2={x2} y={0} label={lbl.primary} value={lbl.value} selected={sel} />;
        }
        if (n.type === 'R') {
          return <MechDamper key={n.id} x1={x1} x2={x2} y={0} label={lbl.primary} value={lbl.value} selected={sel} />;
        }
        return (
          <g key={n.id}>
            <line x1={x1} y1={0} x2={x1 + 26} y2={0} stroke={INK} strokeWidth={2} />
            <MechMass x={midX} y={0} w={60} h={48} label={lbl.primary} value={lbl.value} selected={sel} />
            <line x1={x2 - 26} y1={0} x2={x2} y2={0} stroke={INK} strokeWidth={2} />
          </g>
        );
      })}
      {stage.sources.map((src, i) => {
        const sDom = resolveNodeDomain(src);
        const lbl = fmtLabel(src, sDom, showValues);
        if (sDom === 'electrical') {
          return (
            <g key={src.id}>
              <line x1={endX} y1={i * 54} x2={endX + 44} y2={i * 54} stroke={INK} strokeWidth={2} />
              <ElecSource
                x={endX + 44}
                y={i * 54}
                kind={src.type === 'Sf' ? 'Sf' : 'Se'}
                label={lbl.primary}
                value={lbl.value}
                labelSide="right"
                selected={selectedNodeId === src.id}
              />
            </g>
          );
        }
        return (
          <MechArrow
            key={src.id}
            x={endX}
            y={i * 38}
            kind={src.type === 'Sf' ? 'Sf' : 'Se'}
            label={lbl.primary}
            value={lbl.value}
            selected={selectedNodeId === src.id}
          />
        );
      })}
      {showRightWall && stage.sources.length === 0 && (
        <MechWall x={endX} y={0} height={96} side="right" />
      )}
    </g>
  );
}

/**
 * Renders a directly connected mechanical 1-junction + 0-junction pair as one continuous mechanism:
 *   Left wall — [parallel 1-junction branches] — mass(es) — [series 0-junction chain] — right wall (or source).
 */
function MechanicalOneZeroSchematic({
  oneStage,
  zeroStage,
  selectedNodeId,
  showValues,
}: {
  oneStage: SchematicStage;
  zeroStage: SchematicStage;
  selectedNodeId: string | null;
  showValues: boolean;
}) {
  const branches: { kind: 'C' | 'R'; node: BGNode }[] = [
    ...oneStage.capacitors.map((n) => ({ kind: 'C' as const, node: n })),
    ...oneStage.resistors.map((n) => ({ kind: 'R' as const, node: n })),
  ];
  const inertias = oneStage.inertias;
  const seriesElems: BGNode[] = [
    ...zeroStage.resistors,
    ...zeroStage.capacitors,
    ...zeroStage.inertias,
  ];

  const rowGap = 64;
  const branchSpan = 178;
  const blockW = 88;
  const inertiaSpacing = 96;
  const seriesGap = 42;
  const segW = 112;

  const inertiaSpan =
    inertias.length > 0 ? blockW + (inertias.length - 1) * inertiaSpacing : 16;
  const seriesSpan = Math.max(seriesElems.length * segW, 112);
  const sourceTail = zeroStage.sources.length > 0 ? 78 : 0;
  const totalW = branchSpan + inertiaSpan + seriesGap + seriesSpan + sourceTail;

  const wallLeftX = -totalW / 2;
  const massLeftEdgeX = wallLeftX + branchSpan;
  const blockH = Math.max(78, branches.length * rowGap);
  const wallH = Math.max(114, blockH + 28);
  const groundY = blockH / 2 + 13;

  const rightEdgeX = massLeftEdgeX + inertiaSpan;
  const chainStartX = rightEdgeX + seriesGap;
  const chainEndX = chainStartX + (seriesElems.length > 0 ? seriesElems.length * segW : seriesSpan);
  const sourceAnchorX = inertias.length > 0 ? massLeftEdgeX + blockW / 2 : massLeftEdgeX + 8;

  return (
    <g>
      <MechWall x={wallLeftX} y={0} height={wallH} side="left" />

      {/* Unified floor reference line under rollers and between walls */}
      <line
        x1={wallLeftX - 16}
        y1={groundY}
        x2={chainEndX + (zeroStage.sources.length > 0 ? sourceTail + 16 : 16)}
        y2={groundY}
        stroke={INK}
        strokeOpacity={0.22}
        strokeWidth={1.2}
        strokeDasharray="5 5"
      />

      {/* Parallel 1-junction branches (springs / dampers) from left wall to mass */}
      {branches.length === 0 ? (
        <line
          x1={wallLeftX}
          y1={0}
          x2={massLeftEdgeX}
          y2={0}
          stroke={INK}
          strokeWidth={1.8}
          strokeDasharray="4 4"
        />
      ) : (
        branches.map((br, i) => {
          const y = (i - (branches.length - 1) / 2) * rowGap;
          const nodeDom = resolveNodeDomain(br.node);
          const lbl = fmtLabel(br.node, nodeDom, showValues);
          const midX = (wallLeftX + massLeftEdgeX) / 2;
          if (nodeDom === 'electrical') {
            return (
              <g key={br.node.id}>
                <line x1={wallLeftX} y1={y} x2={massLeftEdgeX} y2={y} stroke={INK} strokeWidth={2} />
                {br.kind === 'C' ? (
                  <ElecCapacitor
                    x={midX}
                    y={y}
                    orient="h"
                    label={lbl.primary}
                    value={lbl.value}
                    selected={selectedNodeId === br.node.id}
                  />
                ) : (
                  <ElecResistor
                    x={midX}
                    y={y}
                    orient="h"
                    label={lbl.primary}
                    value={lbl.value}
                    selected={selectedNodeId === br.node.id}
                  />
                )}
              </g>
            );
          }
          if (br.kind === 'C') {
            return (
              <MechSpring
                key={br.node.id}
                x1={wallLeftX}
                x2={massLeftEdgeX}
                y={y}
                label={lbl.primary}
                value={lbl.value}
                selected={selectedNodeId === br.node.id}
              />
            );
          }
          return (
            <MechDamper
              key={br.node.id}
              x1={wallLeftX}
              x2={massLeftEdgeX}
              y={y}
              label={lbl.primary}
              value={lbl.value}
              selected={selectedNodeId === br.node.id}
            />
          );
        })
      )}

      {/* Mass / inertia block(s) of the 1-junction */}
      {inertias.length === 0 ? (
        <rect
          x={massLeftEdgeX}
          y={-blockH / 2}
          width={inertiaSpan}
          height={blockH}
          rx={3}
          fill="#FFFFFF"
          stroke={INK}
          strokeWidth={2}
        />
      ) : (
        inertias.map((mNode, idx) => {
          const mx = massLeftEdgeX + blockW / 2 + idx * inertiaSpacing;
          const mDom = resolveNodeDomain(mNode);
          const lbl = fmtLabel(mNode, mDom, showValues);
          return (
            <g key={mNode.id}>
              {idx > 0 && (
                <line
                  x1={mx - inertiaSpacing + blockW / 2}
                  y1={0}
                  x2={mx - blockW / 2}
                  y2={0}
                  stroke={INK}
                  strokeWidth={2.2}
                />
              )}
              {mDom === 'electrical' ? (
                <g>
                  <line x1={mx - blockW / 2} y1={0} x2={mx + blockW / 2} y2={0} stroke={INK} strokeWidth={2} />
                  <ElecInductor
                    x={mx}
                    y={0}
                    orient="h"
                    label={lbl.primary}
                    value={lbl.value}
                    selected={selectedNodeId === mNode.id}
                  />
                </g>
              ) : (
                <MechMass
                  x={mx}
                  y={0}
                  w={blockW}
                  h={blockH}
                  label={lbl.primary}
                  value={lbl.value}
                  selected={selectedNodeId === mNode.id}
                />
              )}
            </g>
          );
        })
      )}

      {/* Forces/sources applied to the 1-junction stacked cleanly above mass so they never collide with the right rod */}
      {oneStage.sources.length > 0 && (
        <g>
          <line
            x1={sourceAnchorX}
            y1={-blockH / 2}
            x2={sourceAnchorX}
            y2={-blockH / 2 - 26 - (oneStage.sources.length - 1) * 44}
            stroke={INK}
            strokeWidth={1.8}
          />
          {oneStage.sources.map((src, i) => {
            const sy = -blockH / 2 - 26 - i * 44;
            const sDom = resolveNodeDomain(src);
            const lbl = fmtLabel(src, sDom, showValues);
            if (sDom === 'electrical') {
              return (
                <g key={src.id}>
                  <line x1={sourceAnchorX} y1={sy} x2={sourceAnchorX + 34} y2={sy} stroke={INK} strokeWidth={1.8} />
                  <ElecSource
                    x={sourceAnchorX + 34}
                    y={sy}
                    kind={src.type === 'Sf' ? 'Sf' : 'Se'}
                    label={lbl.primary}
                    value={lbl.value}
                    labelSide="right"
                    selected={selectedNodeId === src.id}
                  />
                </g>
              );
            }
            return (
              <MechArrow
                key={src.id}
                x={sourceAnchorX}
                y={sy}
                kind={src.type === 'Sf' ? 'Sf' : 'Se'}
                label={lbl.primary}
                value={lbl.value}
                selected={selectedNodeId === src.id}
              />
            );
          })}
        </g>
      )}

      {/* Direct solid mechanical rod linking the 1-junction mass to the 0-junction series chain (NO wall in between) */}
      <line x1={rightEdgeX} y1={0} x2={chainStartX} y2={0} stroke={INK} strokeWidth={2.2} />

      {/* Series 0-junction elements (common force, summed velocities) */}
      {seriesElems.length === 0 ? (
        <line x1={chainStartX} y1={0} x2={chainEndX} y2={0} stroke={INK} strokeWidth={2} />
      ) : (
        seriesElems.map((n, i) => {
          const x1 = chainStartX + i * segW;
          const x2 = x1 + segW;
          const midX = (x1 + x2) / 2;
          const nodeDom = resolveNodeDomain(n);
          const lbl = fmtLabel(n, nodeDom, showValues);
          const sel = selectedNodeId === n.id;
          if (nodeDom === 'electrical') {
            return (
              <g key={n.id}>
                <line x1={x1} y1={0} x2={x2} y2={0} stroke={INK} strokeWidth={2} />
                <RenderDomainElement node={n} x={midX} y={0} orient="h" showValues={showValues} selected={sel} />
              </g>
            );
          }
          if (n.type === 'C') {
            return <MechSpring key={n.id} x1={x1} x2={x2} y={0} label={lbl.primary} value={lbl.value} selected={sel} />;
          }
          if (n.type === 'R') {
            return <MechDamper key={n.id} x1={x1} x2={x2} y={0} label={lbl.primary} value={lbl.value} selected={sel} />;
          }
          return (
            <g key={n.id}>
              <line x1={x1} y1={0} x2={x1 + 26} y2={0} stroke={INK} strokeWidth={2} />
              <MechMass x={midX} y={0} w={60} h={48} label={lbl.primary} value={lbl.value} selected={sel} />
              <line x1={x2 - 26} y1={0} x2={x2} y2={0} stroke={INK} strokeWidth={2} />
            </g>
          );
        })
      )}

      {/* Ground the far right end of the 0-junction series chain (unless driven by a source) */}
      {zeroStage.sources.length === 0 ? (
        <MechWall x={chainEndX} y={0} height={wallH} side="right" />
      ) : (
        zeroStage.sources.map((src, i) => {
          const sy = (i - (zeroStage.sources.length - 1) / 2) * 44;
          const sDom = resolveNodeDomain(src);
          const lbl = fmtLabel(src, sDom, showValues);
          if (sDom === 'electrical') {
            return (
              <g key={src.id}>
                <line x1={chainEndX} y1={sy} x2={chainEndX + 44} y2={sy} stroke={INK} strokeWidth={2} />
                <ElecSource
                  x={chainEndX + 44}
                  y={sy}
                  kind={src.type === 'Sf' ? 'Sf' : 'Se'}
                  label={lbl.primary}
                  value={lbl.value}
                  labelSide="right"
                  selected={selectedNodeId === src.id}
                />
              </g>
            );
          }
          return (
            <MechArrow
              key={src.id}
              x={chainEndX}
              y={sy}
              kind={src.type === 'Sf' ? 'Sf' : 'Se'}
              label={lbl.primary}
              value={lbl.value}
              selected={selectedNodeId === src.id}
            />
          );
        })
      )}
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
}: {
  stage: SchematicStage;
  selectedNodeId: string | null;
  showValues: boolean;
}) {
  const passives: BGNode[] = [...stage.resistors, ...stage.inertias, ...stage.capacitors];
  const sources = stage.sources;

  const loopW = 360;
  const loopH = 180;
  const left = -loopW / 2;
  const right = loopW / 2;
  const top = -loopH / 2;
  const bottom = loopH / 2;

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
  } else if (passives.length > 3) {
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
      <rect x={left} y={top} width={loopW} height={loopH} fill="none" stroke={INK} strokeWidth={2} strokeLinejoin="round" />

      <g transform={`translate(${left + 44}, ${top})`}>
        <polygon points="-4,-4.5 5,0 -4,4.5" fill={INK} />
        <text x={0} y={-14} textAnchor="middle" fontSize={12} fontStyle="italic" fontFamily="Lora, serif" fill={MUTED}>
          i(t)
        </text>
      </g>

      {sources.map((src, idx) => {
        const sy = (idx - (sources.length - 1) / 2) * 58;
        return (
          <RenderDomainElement
            key={src.id}
            node={src}
            x={left}
            y={sy}
            orient="v"
            showValues={showValues}
            selected={selectedNodeId === src.id}
          />
        );
      })}

      {passives.map((n, i) => (
        <RenderDomainElement
          key={n.id}
          node={n}
          x={slots[i].x}
          y={slots[i].y}
          orient={slots[i].orient}
          showValues={showValues}
          selected={selectedNodeId === n.id}
        />
      ))}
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
}: {
  stage: SchematicStage;
  selectedNodeId: string | null;
  showValues: boolean;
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
        return (
          <g key={n.id}>
            <line x1={x} y1={top} x2={x} y2={bottom} stroke={INK} strokeWidth={2} />
            {i > 0 && i < cols.length - 1 && (
              <>
                <circle cx={x} cy={top} r={3.5} fill={INK} />
                <circle cx={x} cy={bottom} r={3.5} fill={INK} />
              </>
            )}
            <RenderDomainElement
              node={n}
              x={x}
              y={0}
              orient="v"
              showValues={showValues}
              selected={selectedNodeId === n.id}
            />
          </g>
        );
      })}
    </g>
  );
}

/**
 * Renders coupled 2-port systems (GY DC Motor or TF Gear Train / Transformer).
 * Renders ALL elements in both stages faithfully according to each element's own domain.
 */
function CoupledTwoPortSchematic({
  leftStage,
  rightStage,
  transducer,
  domain,
  selectedNodeId,
  showValues,
}: {
  leftStage: SchematicStage;
  rightStage: SchematicStage;
  transducer: BGNode;
  domain: SchematicDomain;
  selectedNodeId: string | null;
  showValues: boolean;
}) {
  const isGY = transducer.type === 'GY';
  const tpLbl = fmtLabel(transducer, domain, showValues);
  const tpSel = selectedNodeId === transducer.id;

  // DC Motor / GY canonical mixed view
  if (isGY) {
    const leftLoopW = 290;
    const leftX = -300;
    const motorX = -10;
    const topY = -80;
    const botY = 80;

    // Distribute ALL left passive elements along top & bottom wires of armature loop
    const leftPassives: BGNode[] = [
      ...leftStage.resistors,
      ...leftStage.inertias,
      ...leftStage.capacitors,
    ];
    const topCount = Math.ceil(leftPassives.length / 2);
    const leftTopPassives = leftPassives.slice(0, topCount);
    const leftBotPassives = leftPassives.slice(topCount);

    // Dynamic layout for ALL right-shaft mechanical/electrical elements
    let curX = 96;
    const rightLayout: { node: BGNode; x: number; kind: 'R' | 'I' | 'C' | 'S'; dom: ElementDomain }[] = [];
    for (const rNode of rightStage.resistors) {
      rightLayout.push({ node: rNode, x: curX, kind: 'R', dom: resolveNodeDomain(rNode) });
      curX += 92;
    }
    for (const iNode of rightStage.inertias) {
      rightLayout.push({ node: iNode, x: curX + 8, kind: 'I', dom: resolveNodeDomain(iNode) });
      curX += 86;
    }
    const shaftLoadEnd = rightLayout.length > 0 ? curX - 24 : 180;
    let springCursor = shaftLoadEnd + 10;
    const capPlacements: { node: BGNode; x1: number; x2: number; dom: ElementDomain }[] = [];
    for (const cNode of rightStage.capacitors) {
      capPlacements.push({
        node: cNode,
        x1: springCursor,
        x2: springCursor + 96,
        dom: resolveNodeDomain(cNode),
      });
      springCursor += 96;
    }
    const hasMechWall = capPlacements.some((c) => c.dom === 'mechanical');
    const shaftVisualEnd = Math.max(shaftLoadEnd, 220);

    return (
      <g>
        {/* Left circuit: supports both 1-junction series loop and 0-junction parallel rails */}
        {leftStage.junction.type === '0' ? (
          <g>
            <line x1={leftX} y1={topY} x2={motorX} y2={topY} stroke={INK} strokeWidth={2} />
            <line x1={leftX} y1={botY} x2={motorX} y2={botY} stroke={INK} strokeWidth={2} />
            <line x1={motorX} y1={topY} x2={motorX} y2={botY} stroke={INK} strokeWidth={2} />
            {[...leftStage.sources, ...leftPassives].map((n, idx, arr) => {
              const colX = leftX + ((idx + 0.5) * (motorX - leftX - 30)) / Math.max(arr.length, 1);
              return (
                <g key={n.id}>
                  <line x1={colX} y1={topY} x2={colX} y2={botY} stroke={INK} strokeWidth={2} />
                  <RenderDomainElement
                    node={n}
                    x={colX}
                    y={0}
                    orient="v"
                    showValues={showValues}
                    selected={selectedNodeId === n.id}
                  />
                </g>
              );
            })}
          </g>
        ) : (
          <g>
            <rect
              x={leftX}
              y={topY}
              width={leftLoopW}
              height={160}
              fill="none"
              stroke={INK}
              strokeWidth={2}
              strokeLinejoin="round"
            />
            {leftStage.sources.map((src, idx) => {
              const sy = (idx - (leftStage.sources.length - 1) / 2) * 56;
              return (
                <RenderDomainElement
                  key={src.id}
                  node={src}
                  x={leftX}
                  y={sy}
                  orient="v"
                  showValues={showValues}
                  selected={selectedNodeId === src.id}
                />
              );
            })}
            {leftTopPassives.map((n, idx) => {
              const px = leftX + ((idx + 1) * (leftLoopW - 24)) / (leftTopPassives.length + 1);
              return (
                <RenderDomainElement
                  key={n.id}
                  node={n}
                  x={px}
                  y={topY}
                  orient="h"
                  showValues={showValues}
                  selected={selectedNodeId === n.id}
                />
              );
            })}
            {leftBotPassives.map((n, idx) => {
              const px = leftX + ((idx + 1) * (leftLoopW - 24)) / (leftBotPassives.length + 1);
              return (
                <RenderDomainElement
                  key={n.id}
                  node={n}
                  x={px}
                  y={botY}
                  orient="h"
                  showValues={showValues}
                  selected={selectedNodeId === n.id}
                />
              );
            })}
          </g>
        )}

        {/* Motor symbol (M) */}
        <g transform={`translate(${motorX}, 0)`}>
          <rect x={-16} y={-40} width={32} height={80} fill={BG} />
          <line x1={0} y1={-40} x2={0} y2={-30} stroke={INK} strokeWidth={2} />
          <line x1={0} y1={30} x2={0} y2={40} stroke={INK} strokeWidth={2} />
          <rect x={-7} y={-34} width={14} height={6} fill={INK} rx={1} />
          <rect x={-7} y={28} width={14} height={6} fill={INK} rx={1} />
          <circle
            r={28}
            fill={tpSel ? 'rgba(37,99,235,0.08)' : '#FFFFFF'}
            stroke={tpSel ? ACCENT : INK}
            strokeWidth={tpSel ? 2.4 : 2.2}
          />
          <text
            textAnchor="middle"
            dominantBaseline="central"
            fontSize={20}
            fontWeight={600}
            fontFamily="Lora, serif"
            fill={tpSel ? ACCENT : INK}
          >
            M
          </text>
          <text
            y={leftBotPassives.length > 0 ? 116 : 98}
            textAnchor="middle"
            dominantBaseline="central"
            fontSize={12}
            fontFamily="IBM Plex Mono, monospace"
            fill={MUTED}
          >
            GY : {tpLbl.primary}
          </text>
        </g>

        {/* Mechanical rotating shaft extending right */}
        <line x1={18} y1={-4} x2={shaftVisualEnd} y2={-4} stroke={INK} strokeWidth={1.8} />
        <line x1={18} y1={4} x2={shaftVisualEnd} y2={4} stroke={INK} strokeWidth={1.8} />

        {/* Right R & I components along shaft */}
        {rightLayout.map((item) => {
          const lbl = fmtLabel(item.node, item.dom, showValues);
          const sel = selectedNodeId === item.node.id;
          if (item.kind === 'R') {
            if (item.dom === 'electrical') {
              return (
                <ElecResistor
                  key={item.node.id}
                  x={item.x}
                  y={0}
                  orient="h"
                  label={lbl.primary}
                  value={lbl.value}
                  selected={sel}
                />
              );
            }
            return (
              <g key={item.node.id} transform={`translate(${item.x}, 0)`}>
                <rect x={-10} y={-18} width={20} height={11} fill="#FFFFFF" stroke={sel ? ACCENT : INK} strokeWidth={1.8} />
                <rect x={-10} y={7} width={20} height={11} fill="#FFFFFF" stroke={sel ? ACCENT : INK} strokeWidth={1.8} />
                <text y={34} textAnchor="middle" fontSize={14} fontStyle="italic" fontWeight={600} fontFamily="Lora, serif" fill={sel ? ACCENT : INK}>
                  {lbl.primary}
                </text>
              </g>
            );
          }

          // Inertia (drum J or electrical inductor if switched)
          if (item.dom === 'electrical') {
            return (
              <ElecInductor
                key={item.node.id}
                x={item.x}
                y={0}
                orient="h"
                label={lbl.primary}
                value={lbl.value}
                selected={sel}
              />
            );
          }
          return (
            <g key={item.node.id} transform={`translate(${item.x}, 0)`}>
              <rect
                x={-26}
                y={-48}
                width={52}
                height={96}
                rx={8}
                fill={sel ? 'rgba(37,99,235,0.08)' : '#FFFFFF'}
                stroke={sel ? ACCENT : INK}
                strokeWidth={sel ? 2.4 : 2}
              />
              <text textAnchor="middle" dominantBaseline="central" fontSize={16} fontStyle="italic" fontWeight={600} fontFamily="Lora, serif" fill={sel ? ACCENT : INK}>
                {lbl.primary}
              </text>
            </g>
          );
        })}

        {/* Capacitors / springs attached to the output shaft */}
        {capPlacements.map((cp) => {
          const lbl = fmtLabel(cp.node, cp.dom, showValues);
          const sel = selectedNodeId === cp.node.id;
          if (cp.dom === 'electrical') {
            return (
              <g key={cp.node.id}>
                <line x1={cp.x1} y1={0} x2={cp.x2} y2={0} stroke={INK} strokeWidth={2} />
                <ElecCapacitor
                  x={(cp.x1 + cp.x2) / 2}
                  y={0}
                  orient="h"
                  label={lbl.primary}
                  value={lbl.value}
                  selected={sel}
                />
              </g>
            );
          }
          return (
            <MechSpring
              key={cp.node.id}
              x1={cp.x1}
              x2={cp.x2}
              y={0}
              label={lbl.primary}
              value={lbl.value}
              selected={sel}
            />
          );
        })}
        {hasMechWall && <MechWall x={springCursor} y={0} height={68} />}

        {/* External shaft sources (e.g. load torque Se : Cr) */}
        {rightStage.sources.map((src, idx) => {
          const srcX = capPlacements.length > 0 ? springCursor + 20 : shaftVisualEnd + 6;
          const srcY = capPlacements.length > 0 ? -52 - idx * 40 : (idx - (rightStage.sources.length - 1) / 2) * 44;
          const sDom = resolveNodeDomain(src);
          const lbl = fmtLabel(src, sDom, showValues);
          if (sDom === 'electrical') {
            return (
              <ElecSource
                key={src.id}
                x={srcX + 26}
                y={srcY}
                kind={src.type === 'Sf' ? 'Sf' : 'Se'}
                label={lbl.primary}
                value={lbl.value}
                labelSide="right"
                selected={selectedNodeId === src.id}
              />
            );
          }
          return (
            <MechArrow
              key={src.id}
              x={srcX}
              y={srcY}
              kind={src.type === 'Sf' ? 'Sf' : 'Se'}
              label={lbl.primary}
              value={lbl.value}
              selected={selectedNodeId === src.id}
            />
          );
        })}

        {/* Angular velocity arrow ω */}
        {capPlacements.length === 0 && rightStage.sources.length === 0 ? (
          <g transform={`translate(${shaftVisualEnd + 18}, 0)`}>
            <path d="M -6 -22 A 14 22 0 1 1 -6 22" fill="none" stroke={MUTED} strokeWidth={1.6} />
            <polygon points="-8,18 -4,26 -11,25" fill={MUTED} />
            <text x={18} y={0} textAnchor="start" dominantBaseline="central" fontSize={12.5} fontStyle="italic" fontFamily="Lora, serif" fill={MUTED}>
              ω
            </text>
          </g>
        ) : (
          <g transform="translate(150, -72)">
            <path d="M -18 8 A 20 12 0 0 1 18 8" fill="none" stroke={MUTED} strokeWidth={1.5} />
            <polygon points="15,4 20,10 12,10" fill={MUTED} />
            <text x={0} y={-10} textAnchor="middle" dominantBaseline="central" fontSize={12.5} fontStyle="italic" fontFamily="Lora, serif" fill={MUTED}>
              ω
            </text>
          </g>
        )}
      </g>
    );
  }

  // TF (Transformer / Gear Train) — supports electrical, mechanical, and mixed stages without overlap!
  const leftDom = resolveStageDomain(leftStage, domain === 'electrical' ? 'electrical' : 'mechanical');
  const rightDom = resolveStageDomain(rightStage, domain === 'electrical' ? 'electrical' : 'mechanical');

  if (leftDom === 'electrical' && rightDom === 'electrical') {
    const leftPassives = [...leftStage.inertias, ...leftStage.resistors, ...leftStage.capacitors];
    const rightPassives = [...rightStage.capacitors, ...rightStage.resistors, ...rightStage.inertias];

    return (
      <g>
        {/* Primary loop */}
        <rect x={-300} y={-80} width={250} height={160} fill="none" stroke={INK} strokeWidth={2} />
        {leftStage.sources.map((src, idx) => (
          <RenderDomainElement
            key={src.id}
            node={src}
            x={-300}
            y={(idx - (leftStage.sources.length - 1) / 2) * 56}
            orient="v"
            showValues={showValues}
            selected={selectedNodeId === src.id}
          />
        ))}
        {leftPassives.map((n, idx) => {
          const isTop = idx % 2 === 0;
          const slotIdx = Math.floor(idx / 2);
          const countOnSide = isTop ? Math.ceil(leftPassives.length / 2) : Math.floor(leftPassives.length / 2);
          const px = -300 + ((slotIdx + 1) * 230) / (countOnSide + 1);
          return (
            <RenderDomainElement
              key={n.id}
              node={n}
              x={px}
              y={isTop ? -80 : 80}
              orient="h"
              showValues={showValues}
              selected={selectedNodeId === n.id}
            />
          );
        })}

        {/* Ideal Transformer core + coupled coils */}
        <g>
          <rect x={-58} y={-40} width={116} height={80} fill={BG} />
          <path d="M -50 -40 L -24 -40 Q -12 -30 -24 -20 Q -12 -10 -24 0 Q -12 10 -24 20 Q -12 30 -24 40 L -50 40" fill="none" stroke={tpSel ? ACCENT : INK} strokeWidth={2} />
          <line x1={-4} y1={-44} x2={-4} y2={44} stroke={INK} strokeWidth={2} />
          <line x1={4} y1={-44} x2={4} y2={44} stroke={INK} strokeWidth={2} />
          <path d="M 50 -40 L 24 -40 Q 12 -30 24 -20 Q 12 -10 24 0 Q 12 10 24 20 Q 12 30 24 40 L 50 40" fill="none" stroke={tpSel ? ACCENT : INK} strokeWidth={2} />
          <text x={0} y={-62} textAnchor="middle" fontSize={12.5} fontFamily="IBM Plex Mono, monospace" fill={tpSel ? ACCENT : INK}>
            1 : {tpLbl.primary}
          </text>
        </g>

        {/* Secondary loop */}
        <rect x={50} y={-80} width={250} height={160} fill="none" stroke={INK} strokeWidth={2} />
        {rightPassives.map((n, idx) => {
          if (idx === 0) {
            return (
              <RenderDomainElement
                key={n.id}
                node={n}
                x={300}
                y={0}
                orient="v"
                showValues={showValues}
                selected={selectedNodeId === n.id}
              />
            );
          }
          const isTop = idx % 2 === 1;
          const px = 50 + (Math.ceil(idx / 2) * 230) / (Math.ceil(rightPassives.length / 2) + 1);
          return (
            <RenderDomainElement
              key={n.id}
              node={n}
              x={px}
              y={isTop ? -80 : 80}
              orient="h"
              showValues={showValues}
              selected={selectedNodeId === n.id}
            />
          );
        })}
        {rightStage.sources.map((src, idx) => (
          <RenderDomainElement
            key={src.id}
            node={src}
            x={175}
            y={80 + idx * 44}
            orient="h"
            showValues={showValues}
            selected={selectedNodeId === src.id}
          />
        ))}
      </g>
    );
  }

  // Mechanical Gear Train (TF) — dynamic cursor layout prevents any spring/mass overlap!
  let rightCursor = 76;
  const outInertias = rightStage.inertias.map((n) => {
    const x = rightCursor + 28;
    rightCursor += 86;
    return { node: n, x };
  });
  const outDampers = rightStage.resistors.map((n) => {
    const x1 = rightCursor;
    const x2 = rightCursor + 96;
    rightCursor = x2;
    return { node: n, x1, x2 };
  });
  const outSprings = rightStage.capacitors.map((n) => {
    const x1 = rightCursor;
    const x2 = rightCursor + 96;
    rightCursor = x2;
    return { node: n, x1, x2 };
  });
  const shaftEnd = outInertias.length > 0 ? outInertias[outInertias.length - 1].x + 28 : rightCursor;

  return (
    <g>
      <line x1={-275} y1={-36} x2={-18} y2={-36} stroke={INK} strokeWidth={2} />
      <line x1={-275} y1={-28} x2={-18} y2={-28} stroke={INK} strokeWidth={2} />
      {leftStage.sources.map((src, idx) => (
        <RenderDomainElement
          key={src.id}
          node={src}
          x={-305}
          y={-32 + idx * 44}
          orient="h"
          showValues={showValues}
          selected={selectedNodeId === src.id}
        />
      ))}
      {leftStage.inertias.map((j1, idx) => (
        <RenderDomainElement
          key={j1.id}
          node={j1}
          x={-155 - idx * 72}
          y={-32}
          orient="h"
          showValues={showValues}
          selected={selectedNodeId === j1.id}
        />
      ))}

      {/* Meshing gears (TF : n) */}
      <g>
        <circle cx={-18} cy={-32} r={26} fill={tpSel ? 'rgba(37,99,235,0.08)' : '#FFFFFF'} stroke={tpSel ? ACCENT : INK} strokeWidth={2} strokeDasharray="5 3" />
        <circle cx={-18} cy={-32} r={5} fill={INK} />
        <circle cx={18} cy={32} r={42} fill={tpSel ? 'rgba(37,99,235,0.08)' : '#FFFFFF'} stroke={tpSel ? ACCENT : INK} strokeWidth={2} strokeDasharray="6 3" />
        <circle cx={18} cy={32} r={6} fill={INK} />
        <text x={0} y={-76} textAnchor="middle" fontSize={12.5} fontFamily="IBM Plex Mono, monospace" fill={tpSel ? ACCENT : INK}>
          TF : {tpLbl.primary}
        </text>
      </g>

      <line x1={18} y1={28} x2={shaftEnd} y2={28} stroke={INK} strokeWidth={2} />
      <line x1={18} y1={36} x2={shaftEnd} y2={36} stroke={INK} strokeWidth={2} />

      {outInertias.map(({ node, x }) => (
        <RenderDomainElement key={node.id} node={node} x={x} y={32} orient="h" showValues={showValues} selected={selectedNodeId === node.id} />
      ))}
      {outDampers.map(({ node, x1, x2 }) => (
        <RenderDomainElement key={node.id} node={node} x={(x1 + x2) / 2} y={32} orient="h" span={x2 - x1} showValues={showValues} selected={selectedNodeId === node.id} />
      ))}
      {outSprings.map(({ node, x1, x2 }) => (
        <RenderDomainElement key={node.id} node={node} x={(x1 + x2) / 2} y={32} orient="h" span={x2 - x1} showValues={showValues} selected={selectedNodeId === node.id} />
      ))}
      <MechWall x={Math.max(rightCursor, 210)} y={32} height={74} />
    </g>
  );
}

/**
 * Fallback structural schematic for arbitrary multi-junction user bond graphs.
 * Preserves per-stage domain and draws real coupling bridges between stages.
 */
function GeneralSchematic({
  analysis,
  domain,
  selectedNodeId,
  showValues,
}: {
  analysis: SchematicAnalysis;
  domain: SchematicDomain;
  selectedNodeId: string | null;
  showValues: boolean;
}) {
  const { stages, stageConnections, looseNodes } = analysis;

  if (stages.length === 0 && looseNodes.length > 0) {
    const gap = 122;
    const startX = -((looseNodes.length - 1) * gap) / 2;
    return (
      <g>
        {looseNodes.map((n, i) => {
          const x = startX + i * gap;
          const sel = selectedNodeId === n.id;
          if (n.type === '0' || n.type === '1' || n.type === 'TF' || n.type === 'GY') {
            const lbl = fmtLabel(n, domain, showValues);
            const text = n.type === '0' || n.type === '1' ? n.type : `${n.type} : ${lbl.primary}`;
            const boxW = Math.max(66, text.length * 8 + 20);
            return (
              <g key={n.id} transform={`translate(${x}, 0)`}>
                <rect x={-boxW / 2} y={-20} width={boxW} height={40} rx={8} fill="#FFFFFF" stroke={sel ? ACCENT : INK} strokeWidth={1.8} />
                <text textAnchor="middle" dominantBaseline="central" fontSize={13} fontFamily="IBM Plex Mono, monospace" fill={INK}>
                  {text}
                </text>
              </g>
            );
          }
          return (
            <RenderDomainElement
              key={n.id}
              node={n}
              x={x}
              y={0}
              orient="h"
              showValues={showValues}
              selected={sel}
            />
          );
        })}
      </g>
    );
  }

  const mechOneZero = getMechanicalOneZeroPair(analysis, domain);
  if (mechOneZero) {
    return (
      <MechanicalOneZeroSchematic
        oneStage={mechOneZero.oneStage}
        zeroStage={mechOneZero.zeroStage}
        selectedNodeId={selectedNodeId}
        showValues={showValues}
      />
    );
  }

  const gap = 410;
  const startX = -((stages.length - 1) * gap) / 2;
  const stageCenter = (idx: number) => startX + idx * gap;

  return (
    <g>
      {/* Bridges between connected stages */}
      {stageConnections.map((conn, idx) => {
        const x1 = stageCenter(conn.fromStageIndex);
        const x2 = stageCenter(conn.toStageIndex);
        const midX = (x1 + x2) / 2;
        const y = idx % 2 === 0 ? 0 : 34;
        const isMechanicalDirect =
          !conn.via &&
          resolveStageDomain(stages[conn.fromStageIndex], domain === 'electrical' ? 'electrical' : 'mechanical') === 'mechanical' &&
          resolveStageDomain(stages[conn.toStageIndex], domain === 'electrical' ? 'electrical' : 'mechanical') === 'mechanical';
        return (
          <g key={`${conn.fromStageIndex}-${conn.toStageIndex}-${idx}`}>
            <line
              x1={x1}
              y1={y}
              x2={x2}
              y2={y}
              stroke={INK}
              strokeWidth={isMechanicalDirect ? 2 : 1.8}
              strokeDasharray={conn.via || isMechanicalDirect ? undefined : '5 4'}
            />
            {conn.via && (
              <g transform={`translate(${midX}, ${y})`}>
                <rect x={-34} y={-15} width={68} height={30} rx={8} fill="#FFFFFF" stroke={INK} strokeWidth={1.8} />
                <text textAnchor="middle" dominantBaseline="central" fontSize={12} fontWeight={600} fontFamily="IBM Plex Mono, monospace" fill={INK}>
                  {conn.via.type} : {fmtLabel(conn.via, domain, showValues).primary}
                </text>
              </g>
            )}
          </g>
        );
      })}

      {stages.map((st, idx) => {
        const fallback: ElementDomain =
          domain === 'electrical' ? 'electrical' : domain === 'mixed' && idx === 0 ? 'electrical' : 'mechanical';
        const stageDomain = resolveStageDomain(st, fallback);
        const hasLeftConn = stageConnections.some(
          (c) =>
            (c.toStageIndex === idx && c.fromStageIndex < idx) ||
            (c.fromStageIndex === idx && c.toStageIndex < idx)
        );
        const hasRightConn = stageConnections.some(
          (c) =>
            (c.fromStageIndex === idx && c.toStageIndex > idx) ||
            (c.toStageIndex === idx && c.fromStageIndex > idx)
        );
        return (
          <g key={st.junction.id} transform={`translate(${stageCenter(idx)}, 0) scale(0.76)`}>
            {stageDomain === 'mechanical' ? (
              st.junction.type === '1' ? (
                <SingleMechanicalOneJunction stage={st} selectedNodeId={selectedNodeId} showValues={showValues} />
              ) : (
                <SingleMechanicalZeroJunction
                  stage={st}
                  selectedNodeId={selectedNodeId}
                  showValues={showValues}
                  showLeftWall={!hasLeftConn}
                  showRightWall={hasLeftConn && !hasRightConn && st.sources.length === 0}
                />
              )
            ) : st.junction.type === '1' ? (
              <SingleElectricalSeriesLoop stage={st} selectedNodeId={selectedNodeId} showValues={showValues} />
            ) : (
              <SingleElectricalParallel stage={st} selectedNodeId={selectedNodeId} showValues={showValues} />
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
  view,
  selectedNodeId,
  showValues,
  snapToGrid,
  svgRef,
  onChangeView,
  onSelectNode,
}: SchematicViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 1440, height: 900 });
  const [panDrag, setPanDrag] = useState<{
    startClientX: number;
    startClientY: number;
    startViewX: number;
    startViewY: number;
  } | null>(null);
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchRef = useRef<{ dist: number; view: ViewTransform } | null>(null);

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

  const handlePointerDown = (e: React.PointerEvent) => {
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointersRef.current.size === 2) {
      const pts = [...pointersRef.current.values()];
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1;
      pinchRef.current = { dist, view: { ...view } };
      setPanDrag(null);
      return;
    }
    if (e.button === 0 || e.button === 1) {
      (e.currentTarget as Element).setPointerCapture(e.pointerId);
      setPanDrag({
        startClientX: e.clientX,
        startClientY: e.clientY,
        startViewX: view.x,
        startViewY: view.y,
      });
    }
    onSelectNode(null);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (pointersRef.current.has(e.pointerId)) {
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }
    if (pointersRef.current.size === 2 && pinchRef.current) {
      const pts = [...pointersRef.current.values()];
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1;
      const ratio = dist / pinchRef.current.dist;
      const nextScale = Math.max(0.35, Math.min(2.8, pinchRef.current.view.scale * ratio));
      onChangeView({
        ...pinchRef.current.view,
        scale: nextScale,
      });
      return;
    }
    if (!panDrag) return;
    onChangeView({
      ...view,
      x: panDrag.startViewX + (e.clientX - panDrag.startClientX),
      y: panDrag.startViewY + (e.clientY - panDrag.startClientY),
    });
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) {
      pinchRef.current = null;
    }
    setPanDrag(null);
  };

  const analysis = useMemo(() => analyzeForSchematic(model), [model]);
  const singleDomain: 'mechanical' | 'electrical' =
    domain === 'mixed' ? 'mechanical' : domain;
  const ariaLabel =
    domain === 'mixed'
      ? 'Schéma équivalent mixte électrique et mécanique'
      : domain === 'electrical'
      ? 'Schéma équivalent électrique'
      : 'Schéma équivalent mécanique';

  const gridStep = 20 * view.scale;
  const gridOffsetX = ((view.x % gridStep) + gridStep) % gridStep;
  const gridOffsetY = ((view.y % gridStep) + gridStep) % gridStep;

  return (
    <div
      ref={containerRef}
      data-testid="schematic-view"
      className={`relative w-full h-full overflow-hidden bg-[#FBFBF9] touch-none select-none flex items-center justify-center ${
        panDrag ? 'cursor-grabbing' : 'cursor-grab'
      }`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
    >
      {/* Subtle architectural dot grid matching Bond Graph view */}
      {snapToGrid && (
        <div
          aria-hidden="true"
          className="absolute inset-0 z-0 pointer-events-none opacity-85"
          style={{
            backgroundImage: 'radial-gradient(circle, #D4D2C9 1px, transparent 1px)',
            backgroundSize: `${gridStep}px ${gridStep}px`,
            backgroundPosition: `${size.width / 2 + gridOffsetX}px ${size.height / 2 + gridOffsetY}px`,
          }}
        />
      )}

      {analysis.kind === 'empty' ? (
        <div className="relative z-10 text-center px-6 max-w-xs pointer-events-none">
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
          className="relative z-10 w-full h-full block select-none"
          role="img"
          aria-label={ariaLabel}
        >
          <g transform={`translate(${size.width / 2 + view.x}, ${size.height / 2 + view.y}) scale(${view.scale})`}>
            {analysis.kind === 'single-1' && singleDomain === 'mechanical' && (
              <SingleMechanicalOneJunction
                stage={analysis.stages[0]}
                selectedNodeId={selectedNodeId}
                showValues={showValues}
              />
            )}
            {analysis.kind === 'single-0' && singleDomain === 'mechanical' && (
              <SingleMechanicalZeroJunction
                stage={analysis.stages[0]}
                selectedNodeId={selectedNodeId}
                showValues={showValues}
              />
            )}
            {analysis.kind === 'single-1' && singleDomain === 'electrical' && (
              <SingleElectricalSeriesLoop
                stage={analysis.stages[0]}
                selectedNodeId={selectedNodeId}
                showValues={showValues}
              />
            )}
            {analysis.kind === 'single-0' && singleDomain === 'electrical' && (
              <SingleElectricalParallel
                stage={analysis.stages[0]}
                selectedNodeId={selectedNodeId}
                showValues={showValues}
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
              />
            )}
            {analysis.kind === 'general' && (
              <GeneralSchematic
                analysis={analysis}
                domain={domain}
                selectedNodeId={selectedNodeId}
                showValues={showValues}
              />
            )}

            {/* Éléments non reliés ajoutés par l’utilisateur : toujours visibles immédiatement */}
            {analysis.kind !== 'general' && analysis.looseNodes.length > 0 && (
              <g transform="translate(0, 182)">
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
                  const sel = selectedNodeId === n.id;
                  if (n.type === '0' || n.type === '1' || n.type === 'TF' || n.type === 'GY') {
                    const lbl = fmtLabel(n, domain, showValues);
                    const text = n.type === '0' || n.type === '1' ? n.type : `${n.type} : ${lbl.primary}`;
                    const boxW = Math.max(54, text.length * 8 + 20);
                    return (
                      <g key={n.id} transform={`translate(${x}, 0)`}>
                        <rect x={-boxW / 2} y={-18} width={boxW} height={36} rx={8} fill="#FFFFFF" stroke={sel ? ACCENT : INK} strokeWidth={1.6} strokeDasharray="4 3" />
                        <text textAnchor="middle" dominantBaseline="central" fontSize={13} fontFamily="IBM Plex Mono, monospace" fill={INK}>
                          {text}
                        </text>
                      </g>
                    );
                  }
                  return (
                    <RenderDomainElement
                      key={n.id}
                      node={n}
                      x={x}
                      y={0}
                      orient="h"
                      showValues={showValues}
                      selected={sel}
                    />
                  );
                })}
              </g>
            )}
          </g>
        </svg>
      )}
    </div>
  );
}
