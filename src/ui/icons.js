// MusicBox — inline SVG icons (no icon-font dependency, works offline).

const svg = (paths, viewBox = "0 0 24 24") =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;

export const ICONS = {
  piano: svg(
    '<rect x="2" y="4" width="20" height="16" rx="2"/>' +
      '<path d="M6 4v9M10 4v9M14 4v9M18 4v9"/>' +
      '<path d="M6 13h4v7H6zM14 13h4v7h-4z" fill="currentColor" stroke="none" opacity="0.35"/>' +
      '<path d="M2 13h20"/>'
  ),
  pads: svg(
    '<rect x="3" y="3" width="8" height="8" rx="1.5"/>' +
      '<rect x="13" y="3" width="8" height="8" rx="1.5"/>' +
      '<rect x="3" y="13" width="8" height="8" rx="1.5"/>' +
      '<rect x="13" y="13" width="8" height="8" rx="1.5" fill="currentColor" stroke="none" opacity="0.35"/>'
  ),
  drums: svg(
    '<ellipse cx="12" cy="6" rx="9" ry="3"/>' +
      '<path d="M3 6v6c0 1.7 4 3 9 3s9-1.3 9-3V6"/>' +
      '<path d="M3 12v4c0 1.7 4 3 9 3s9-1.3 9-3v-4"/>' +
      '<path d="M9 2.5 4.5 8M15 2.5 19.5 8"/>'
  ),
  expand: svg('<path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"/>'),
  collapse: svg('<path d="M3 8h5V3m13 5h-5V3M8 21v-5H3m13 5v-5h5"/>'),
  volume: svg(
    '<path d="M11 5 6 9H2v6h4l5 4z"/>' +
      '<path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/>'
  ),
  sustain: svg(
    '<rect x="4" y="14" width="16" height="6" rx="3"/>' +
      '<path d="M12 14V4M8 8l4-4 4 4"/>'
  ),
  back: svg('<path d="M9 6l6 6-6 6"/>'),
  learn: svg('<path d="M3 5h5a4 4 0 0 1 4 4v12a4 4 0 0 0-4-4H3zm18 0h-5a4 4 0 0 0-4 4v12a4 4 0 0 1 4-4h5z"/>'),
  song: svg(
    '<path d="M9 18V5l12-2v13"/>' +
      '<circle cx="6" cy="18" r="3"/>' +
      '<circle cx="18" cy="16" r="3"/>'
  ),
  metronome: svg(
    '<path d="M8 3h8l4 18H4z"/>' +
      '<path d="M12 7l4 9"/>' +
      '<circle cx="16" cy="16" r="1.4" fill="currentColor" stroke="none"/>'
  ),
  record: svg('<circle cx="12" cy="12" r="7" fill="currentColor" stroke="none"/>'),
  stop: svg('<rect x="6" y="6" width="12" height="12" rx="1.5" fill="currentColor" stroke="none"/>'),
  play: svg('<path d="M8 5v14l11-7z" fill="currentColor" stroke="none"/>'),
  lock: svg('<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>'),
  unlock: svg('<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 7.7-1.5"/>'),
  settings: svg(
    '<circle cx="12" cy="12" r="3"/>' +
      '<path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>'
  ),
};
