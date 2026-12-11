/** Moves an element to <body>, out of editors whose animations trap fixed elements. */
export const portal = (node: HTMLElement) => {
  document.body.appendChild(node);
  return { destroy: () => node.remove() };
};

let canvas: CanvasRenderingContext2D | null = null;
/** Width of a search title in Google's own 20px Arial, or null on the server. */
export const titleWidth = (text: string): number | null => {
  if (typeof document === 'undefined') return null;
  canvas ??= document.createElement('canvas').getContext('2d');
  if (!canvas) return null;
  canvas.font = '20px Arial';
  return canvas.measureText(text).width;
};
