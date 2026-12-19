import QRCode from 'qrcode';

export interface QrMatrix {
  size: number;
  modules: boolean[][];
}

export function generateQrMatrix(text: string): QrMatrix {
  const safeText = text.trim() || 'https://hidooch980.github.io/shajareh-negar/';
  const qr = QRCode.create(safeText, { errorCorrectionLevel: 'M' });
  const size = qr.modules.size;
  const modules: boolean[][] = [];
  for (let row = 0; row < size; row++) {
    const line: boolean[] = [];
    for (let col = 0; col < size; col++) {
      line.push(Boolean(qr.modules.get(row, col)));
    }
    modules.push(line);
  }
  return { size, modules };
}

export function generateQrSvgString(text: string, fg = '#042A22', bg = '#FFFFFF'): string {
  const { size, modules } = generateQrMatrix(text);
  const quiet = 2;
  const viewSize = size + quiet * 2;
  const rects: string[] = [];

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (modules[r][c]) {
        rects.push(`<rect x="${c + quiet}" y="${r + quiet}" width="1" height="1" fill="${fg}" />`);
      }
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${viewSize} ${viewSize}" shape-rendering="crispEdges"><rect width="${viewSize}" height="${viewSize}" fill="${bg}" />${rects.join('')}</svg>`;
}
