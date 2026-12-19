import { describe, expect, it } from 'vitest';
import { generateQrMatrix, generateQrSvgString } from '../utils/qrCode';

describe('qrCode offline generator', () => {
  it('builds a valid boolean QR matrix and standalone SVG string', () => {
    const matrix = generateQrMatrix('https://hidooch980.github.io/shajareh-negar/');
    expect(matrix.size).toBeGreaterThan(20);
    expect(matrix.modules).toHaveLength(matrix.size);
    expect(matrix.modules[0]).toHaveLength(matrix.size);

    const svg = generateQrSvgString('https://hidooch980.github.io/shajareh-negar/');
    expect(svg.startsWith('<svg')).toBe(true);
    expect(svg.includes('<rect')).toBe(true);
  });
});
