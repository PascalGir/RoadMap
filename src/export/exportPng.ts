/** Export PNG : le SVG exporté, dessiné sur un canvas à l'échelle ×2 ou ×3. */
export function svgSize(svg: string): { width: number; height: number } {
  const m = /<svg[^>]*\swidth="([\d.]+)"[^>]*\sheight="([\d.]+)"/.exec(svg);
  return m ? { width: Number(m[1]), height: Number(m[2]) } : { width: 800, height: 600 };
}

/** Limites de canvas sûres pour Chrome, Edge et Firefox. */
export const MAX_CANVAS_PIXELS = 16_000_000;
export const MAX_CANVAS_SIDE = 16384;

/** Échelle effective : celle demandée, réduite si l'image dépasserait les limites du navigateur. */
export function pngScaleFor(width: number, height: number, requested: number): number {
  const s = Math.min(requested, Math.sqrt(MAX_CANVAS_PIXELS / (width * height)), MAX_CANVAS_SIDE / width, MAX_CANVAS_SIDE / height);
  return Math.floor(s * 1000) / 1000;
}

export function svgToPngBlob(svg: string, requested: 2 | 3, background: string): Promise<{ blob: Blob; scale: number }> {
  const { width, height } = svgSize(svg);
  const scale = pngScaleFor(width, height, requested);
  if (scale < 0.2) return Promise.reject(new Error('le diagramme est trop grand pour une image PNG ; exportez-le en SVG'));
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      const ctx = canvas.getContext('2d');
      if (!ctx) return reject(new Error('Canvas indisponible'));
      if (background !== 'transparent') {
        ctx.fillStyle = background;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      ctx.scale(scale, scale);
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(b => (b ? resolve({ blob: b, scale }) : reject(new Error('conversion PNG impossible ; exportez en SVG'))), 'image/png');
    };
    img.onerror = () => reject(new Error('Image SVG illisible'));
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  });
}

export function downloadBlob(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
