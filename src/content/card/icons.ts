export type IconKind = 'audio' | 'star' | 'close' | 'copy' | 'check' | 'translate';

export function createSvgIcon(kind: IconKind): SVGSVGElement {
  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('viewBox', '0 0 20 20');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.7');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');

  const addPath = (d: string): void => {
    const path = document.createElementNS(svgNS, 'path');
    path.setAttribute('d', d);
    svg.append(path);
  };

  if (kind === 'audio') {
    addPath('M9.5 5.2L5.8 8.2H3.5v3.6h2.3l3.7 3V5.2z');
    addPath('M12.8 7.5a3.5 3.5 0 0 1 0 5');
    addPath('M15 5.5a6.2 6.2 0 0 1 0 9');
  } else if (kind === 'star') {
    addPath('M10 3.2l2.1 4.3 4.7.7-3.4 3.3.8 4.7L10 13.9l-4.2 2.3.8-4.7-3.4-3.3 4.7-.7L10 3.2z');
  } else if (kind === 'copy') {
    addPath('M7.5 7.5h7.5v8.5H7.5z');
    addPath('M5 12.5H4.5A1.5 1.5 0 0 1 3 11V4.5A1.5 1.5 0 0 1 4.5 3H11a1.5 1.5 0 0 1 1.5 1.5V5');
  } else if (kind === 'check') {
    addPath('M4.5 10.5l3.5 3.5 7.5-8');
  } else if (kind === 'translate') {
    addPath('M3.5 5.5h8');
    addPath('M7.5 3.5v2');
    addPath('M5 5.5c.4 2.6 2 4.8 4.5 6');
    addPath('M9.8 5.5c-.5 2.5-2.1 4.7-4.8 6');
    addPath('M11 16.5l2.7-7 2.8 7');
    addPath('M11.9 14.3h3.7');
  } else {
    addPath('M5.5 5.5l9 9');
    addPath('M14.5 5.5l-9 9');
  }

  return svg;
}
