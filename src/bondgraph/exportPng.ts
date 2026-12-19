import { embedModelInPng } from './pngCodec';
import { analyzeForSchematic, resolveSchematicDomain } from './schematic';
import { BGModel } from './types';
import { getSchematicWorldBounds } from '../components/SchematicView';

interface RectBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

function measureSvgGroupBox(
  svgEl: SVGSVGElement,
  fallback: RectBox
): RectBox {
  const g = svgEl.querySelector('g');
  if (g && typeof g.getBBox === 'function') {
    try {
      const box = g.getBBox();
      if (box.width > 1 && box.height > 1) {
        return { x: box.x, y: box.y, width: box.width, height: box.height };
      }
    } catch {
      // Fallback to computed bounds
    }
  }
  return fallback;
}

function computeBondgraphFallbackBounds(model: BGModel): RectBox {
  if (model.nodes.length === 0) {
    return { x: -160, y: -100, width: 320, height: 200 };
  }
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const n of model.nodes) {
    minX = Math.min(minX, n.x - 80);
    maxX = Math.max(maxX, n.x + 80);
    minY = Math.min(minY, n.y - 55);
    maxY = Math.max(maxY, n.y + 55);
  }
  return {
    x: minX,
    y: minY,
    width: Math.max(maxX - minX, 160),
    height: Math.max(maxY - minY, 120),
  };
}

function collectInlineFontFacesCss(): string {
  const rules: string[] = [];
  for (const sheet of Array.from(document.styleSheets)) {
    try {
      for (const rule of Array.from(sheet.cssRules)) {
        if (
          typeof CSSFontFaceRule !== 'undefined' &&
          rule instanceof CSSFontFaceRule &&
          rule.cssText.includes('data:')
        ) {
          rules.push(rule.cssText);
        }
      }
    } catch {
      // Ignore cross-origin sheets if any
    }
  }
  return rules.join('\n');
}

function cloneSvgForTransparentExport(
  svgEl: SVGSVGElement,
  box: RectBox,
  pad: number,
  embeddedFontCss: string
): { dataUrl: string; width: number; height: number } {
  const clone = svgEl.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.removeAttribute('class');
  clone.removeAttribute('style');

  const vx = box.x - pad;
  const vy = box.y - pad;
  const vw = Math.ceil(box.width + pad * 2);
  const vh = Math.ceil(box.height + pad * 2);

  clone.setAttribute('viewBox', `${vx} ${vy} ${vw} ${vh}`);
  clone.setAttribute('width', String(vw));
  clone.setAttribute('height', String(vh));

  const rootG = clone.querySelector('g');
  if (rootG) {
    rootG.removeAttribute('transform');
  }

  // Ensure schematic component backgrounds stay crisp white on transparent export
  // and remove canvas cream halo strokes
  clone.querySelectorAll('[fill="#FBFBF9"]').forEach((el) => {
    el.setAttribute('fill', '#FFFFFF');
  });
  clone.querySelectorAll('text').forEach((el) => {
    const st = el.getAttribute('style');
    if (st && st.includes('#FBFBF9')) {
      el.removeAttribute('style');
    }
  });

  if (embeddedFontCss) {
    const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
    const style = document.createElementNS('http://www.w3.org/2000/svg', 'style');
    style.textContent = embeddedFontCss;
    defs.appendChild(style);
    clone.insertBefore(defs, clone.firstChild);
  }

  const serializer = new XMLSerializer();
  const svgStr = serializer.serializeToString(clone);
  const dataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgStr)}`;
  return { dataUrl, width: vw, height: vh };
}

function loadSvgImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to rasterize SVG'));
    img.src = src;
  });
}

/**
 * Renders both the Bond Graph (left) and equivalent Schéma (right) side-by-side
 * onto a single transparent PNG with the full BGModel JSON embedded in an `iTXt` chunk.
 */
export async function exportSideBySidePng(
  bgSvg: SVGSVGElement,
  schSvg: SVGSVGElement,
  model: BGModel
): Promise<Blob> {
  const domain = resolveSchematicDomain(model);
  const schWorld = getSchematicWorldBounds(analyzeForSchematic(model), domain);
  const schFallback: RectBox = {
    x: schWorld.minX,
    y: schWorld.minY,
    width: Math.max(schWorld.maxX - schWorld.minX, 160),
    height: Math.max(schWorld.maxY - schWorld.minY, 120),
  };

  const bgBox = measureSvgGroupBox(bgSvg, computeBondgraphFallbackBounds(model));
  const schBox = measureSvgGroupBox(schSvg, schFallback);

  const embeddedFontCss = collectInlineFontFacesCss();
  const bgExport = cloneSvgForTransparentExport(bgSvg, bgBox, 28, embeddedFontCss);
  const schExport = cloneSvgForTransparentExport(schSvg, schBox, 28, embeddedFontCss);

  const [bgImg, schImg] = await Promise.all([
    loadSvgImage(bgExport.dataUrl),
    loadSvgImage(schExport.dataUrl),
  ]);

  const outerPad = 32;
  const gap = 64;
  const contentH = Math.max(bgExport.height, schExport.height);
  const logicalW = outerPad * 2 + bgExport.width + gap + schExport.width;
  const logicalH = outerPad * 2 + contentH;

  const pixelRatio = Math.min(2, 3600 / Math.max(logicalW, 1), 2400 / Math.max(logicalH, 1));
  const scale = Math.max(1, pixelRatio);

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(logicalW * scale));
  canvas.height = Math.max(1, Math.round(logicalH * scale));

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable');
  }

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.scale(scale, scale);

  const bgY = outerPad + (contentH - bgExport.height) / 2;
  const schX = outerPad + bgExport.width + gap;
  const schY = outerPad + (contentH - schExport.height) / 2;

  ctx.drawImage(bgImg, outerPad, bgY, bgExport.width, bgExport.height);

  // Subtle vertical separator between Bond graph and Schéma
  const dividerX = outerPad + bgExport.width + gap / 2;
  ctx.save();
  ctx.strokeStyle = 'rgba(26, 26, 30, 0.14)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(dividerX, outerPad + 8);
  ctx.lineTo(dividerX, outerPad + contentH - 8);
  ctx.stroke();
  ctx.restore();

  ctx.drawImage(schImg, schX, schY, schExport.width, schExport.height);

  const rawBlob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('PNG encoding failed'));
    }, 'image/png');
  });

  const rawBytes = new Uint8Array(await rawBlob.arrayBuffer());
  const embeddedBytes = embedModelInPng(rawBytes, model);
  return new Blob([embeddedBytes.slice()], { type: 'image/png' });
}
