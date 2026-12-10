// Original vector art. Physical layout is shared by the art and the hit targets.
// Theme changes are visual only: slot and keyboard mappings never change.
export const THEMES = [
  { id: 'studio', he: 'אולפן טבעי', en: 'Natural studio', room: '#54473c', floor: '#261b15', rug: '#39322e', thread: '#8b7560', shell: '#b26835', dark: '#492412', head: '#e8dfcb', brass: '#d9ae60', shade: '#795025', glow: '#e2ac70' },
  { id: 'stage', he: 'במה כהה', en: 'Dark stage', room: '#343157', floor: '#110e20', rug: '#242231', thread: '#675883', shell: '#4a3964', dark: '#1b122d', head: '#a8a5b1', brass: '#d6b882', shade: '#66505e', glow: '#ae86ff' },
];

// Bounds are view-box units, not screen pixels. Order defines overlap.
export const PIECES = [
  { slot: 'kick', x: 500, y: 490, rx: 87, ry: 86, kind: 'kick', code: 'KeyZ', key: 'Z' },
  { slot: 'tom-low', x: 800, y: 451, rx: 122, ry: 99, kind: 'drum', code: 'KeyS', key: 'S' },
  { slot: 'tom-hi', x: 350, y: 242, rx: 94, ry: 68, kind: 'drum', code: 'KeyF', key: 'F' },
  { slot: 'tom-mid', x: 650, y: 248, rx: 94, ry: 70, kind: 'drum', code: 'KeyD', key: 'D' },
  { slot: 'snare', x: 500, y: 343, rx: 108, ry: 60, kind: 'snare', code: 'KeyX', key: 'X' },
  { slot: 'hi-hat', x: 174, y: 213, rx: 128, ry: 85, kind: 'cymbal', key: 'A / V' },
  { slot: 'cymbal', x: 790, y: 136, rx: 163, ry: 94, kind: 'cymbal', code: 'KeyQ', key: 'Q' },
  { slot: 'cowbell', x: 481, y: 131, rx: 50, ry: 35, kind: 'bell', code: 'KeyE', key: 'E' },
];

const ellipse = (x, y, rx, ry, attrs = '') => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" ${attrs}/>`;
const ring = (x, y, rx, ry, color, width, opacity = 1) => ellipse(x, y, rx, ry, `fill="none" stroke="${color}" stroke-width="${width}" opacity="${opacity}"`);

function stand(x, y, bottom) {
  return `<path d="M${x} ${y}v${bottom - y}m0 0 ${-42} 19m42 -19 44 17m-44 -17 7 30" fill="none" stroke="#161519" stroke-width="10" stroke-linecap="round"/>
    <path d="M${x - 1} ${y}v${bottom - y}m0 0 -42 19m42 -19 44 17m-44 -17 7 30" fill="none" stroke="url(#kit-chrome)" stroke-width="5" stroke-linecap="round"/>`;
}

function drum({ x, y, rx, ry, kind }) {
  const body = kind === 'snare' ? 18 : 32;
  const lugs = Array.from({ length: 9 }, (_, i) => i); // stable lug positions
  return `<g>
    ${ellipse(x + 9, y + body + 9, rx + 11, ry + 6, 'fill="#0d0c10" opacity=".66" filter="url(#kit-shadow)"')}
    ${ellipse(x, y + body, rx, ry, 'fill="url(#kit-shell)" stroke="#171316" stroke-width="4"')}
    <path d="M${x - rx} ${y}v${body}a${rx} ${ry} 0 0 0 ${2 * rx} 0v${-body}z" fill="url(#kit-shell)"/>
    ${ring(x, y + body - 2, rx - 2, ry - 2, '#222126', 4, .85)}
    ${ellipse(x, y, rx, ry, 'fill="url(#kit-chrome)" stroke="#29252a" stroke-width="4"')}
    ${ellipse(x, y + 1, rx - 8, ry - 9, 'fill="url(#kit-head)" stroke="#262329" stroke-width="2"')}
    ${ring(x, y, rx - 13, ry - 13, '#fff9e6', 1.4, .48)}
    ${ellipse(x - rx * .14, y - ry * .03, rx * .49, ry * .47, 'fill="url(#kit-scuff)"')}
    ${lugs.map(i => {
      const a = (i / lugs.length) * 2 * Math.PI;
      const px = x + Math.cos(a) * (rx - 3), py = y + Math.sin(a) * (ry - 3);
      return `<circle cx="${px}" cy="${py}" r="3.8" fill="#312d35" stroke="#e9e4ea" stroke-width="1.3"/>`;
    }).join('')}
    <path d="M${x - rx * .72} ${y + ry * .64}q${rx * .71} ${ry * .51} ${rx * 1.45} 0" fill="none" stroke="#fff" opacity=".26" stroke-width="2"/>
  </g>`;
}

function bassDrum({ x, y, rx, ry }) {
  return `<g transform="translate(${x} ${y})">
    ${ellipse(0, 82, 112, 19, 'fill="#0d0c10" opacity=".8" filter="url(#kit-shadow)"')}
    <path d="M-65 36l-31 49m161-49 31 49" fill="none" stroke="url(#kit-chrome)" stroke-width="6" stroke-linecap="round"/>
    ${ellipse(0, -15, rx, ry - 4, 'fill="url(#kit-shell)" stroke="#211c21" stroke-width="4"')}
    ${ellipse(0, 0, rx, ry, 'fill="url(#kit-shell)" stroke="#1b151a" stroke-width="5"')}
    ${ring(0, 0, rx - 6, ry - 5, '#e6b185', 2, .62)}
    ${ellipse(0, 0, rx - 11, ry - 10, 'fill="url(#kit-kick-head)" stroke="#18161c" stroke-width="3"')}
    ${ring(0, 0, rx - 15, ry - 14, '#c6bdaa', 1.4, .47)}
    ${Array.from({ length: 10 }, (_, i) => {
      const a = (i + .5) * Math.PI / 5;
      const px = Math.sin(a) * (rx - 4), py = Math.cos(a) * (ry - 4);
      return `<rect x="-2.5" y="-6" width="5" height="12" rx="2" fill="url(#kit-chrome)" stroke="#514b50" transform="translate(${px} ${py}) rotate(${-a * 180 / Math.PI})"/>`;
    }).join('')}
    <path d="M-15 72h30l10 48h-50z" fill="#211d24" stroke="url(#kit-chrome)" stroke-width="3.5"/>
    <path d="M-12 84h24m-26 8h28m-30 8h32m-34 8h36" stroke="#777078" stroke-width="2.5"/>
    <path d="M0 76V22" stroke="url(#kit-chrome)" stroke-width="4"/>
    <rect x="-7" y="11" width="14" height="14" rx="4" fill="#e6dccb" stroke="#343039" stroke-width="2"/>
  </g>`;
}

function cymbal({ x, y, rx, ry, slot }) {
  return `<g>
    ${ellipse(x + 6, y + 12, rx, ry, 'fill="#0b0910" opacity=".55" filter="url(#kit-shadow)"')}
    ${slot === 'hi-hat' ? ellipse(x, y + 9, rx, ry, 'class="kit-hat-bottom" fill="#483625" stroke="#ab8350" stroke-width="3"') : ''}
    ${ellipse(x, y, rx, ry, 'fill="url(#kit-brass)" stroke="#4c3728" stroke-width="3"')}
    ${Array.from({ length: 23 }, (_, i) => {
      const n = .30 + i * .029;
      return ring(x, y, rx * n, ry * n, i % 2 ? '#ffedaa' : '#4e321b', .7, i % 2 ? .28 : .21);
    }).join('')}
    ${ellipse(x, y - 2, rx * .21, ry * .22, 'fill="url(#kit-bell)" stroke="#977345" stroke-width="1.6"')}
    ${ellipse(x, y - 5, 8, 5, 'fill="#322b2d" stroke="#e2cea4" stroke-width="1.5"')}
    <path d="M${x - rx * .85} ${y + ry * .43}q${rx * .72} ${ry * .8} ${rx * 1.5} ${-ry * .06}" fill="none" stroke="#fff4c0" stroke-width="2" opacity=".42"/>
  </g>`;
}

export function renderKit(themeId) {
  const theme = THEMES.find(t => t.id === themeId) ?? THEMES[0];
  return `<svg class="kit-art" aria-hidden="true" viewBox="0 0 1000 625" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <radialGradient id="kit-bg" cx="50%" cy="22%" r="85%"><stop stop-color="${theme.room}"/><stop offset="1" stop-color="${theme.floor}"/></radialGradient>
      <radialGradient id="kit-lit"><stop stop-color="${theme.glow}" stop-opacity=".28"/><stop offset="1" stop-color="${theme.glow}" stop-opacity="0"/></radialGradient>
      <linearGradient id="kit-shell"><stop stop-color="${theme.dark}"/><stop offset=".32" stop-color="${theme.shell}"/><stop offset=".54" stop-color="${theme.shell}"/><stop offset="1" stop-color="${theme.dark}"/></linearGradient>
      <radialGradient id="kit-head" cx="40%" cy="26%" r="73%"><stop stop-color="${theme.head}"/><stop offset=".77" stop-color="${theme.head}"/><stop offset="1" stop-color="#5a505a"/></radialGradient>
      <radialGradient id="kit-kick-head" cx="46%" cy="34%" r="68%"><stop stop-color="#514954"/><stop offset=".72" stop-color="#2b262d"/><stop offset="1" stop-color="#151318"/></radialGradient>
      <radialGradient id="kit-scuff"><stop stop-color="#6b554b" stop-opacity=".14"/><stop offset="1" stop-color="#827064" stop-opacity="0"/></radialGradient>
      <linearGradient id="kit-chrome" x2="28%" y2="100%"><stop stop-color="#f3ebde"/><stop offset=".25" stop-color="#6c6871"/><stop offset=".45" stop-color="#eae5e9"/><stop offset=".68" stop-color="#59535e"/><stop offset=".88" stop-color="#c4b8b5"/><stop offset="1" stop-color="#3a343d"/></linearGradient>
      <linearGradient id="kit-brass" x2="89%" y2="100%"><stop stop-color="${theme.shade}"/><stop offset=".21" stop-color="${theme.brass}"/><stop offset=".4" stop-color="#ffe6a5"/><stop offset=".56" stop-color="${theme.brass}"/><stop offset="1" stop-color="${theme.shade}"/></linearGradient>
      <radialGradient id="kit-bell" cx="35%" cy="24%"><stop stop-color="#fff0b0"/><stop offset=".67" stop-color="${theme.brass}"/><stop offset="1" stop-color="${theme.shade}"/></radialGradient>
      <pattern id="kit-weave" patternUnits="userSpaceOnUse" width="8" height="8"><path d="M0 0h8M0 4h8M0 0v8M4 0v8" stroke="${theme.thread}" opacity=".14" stroke-width=".8"/></pattern>
      <filter id="kit-shadow" x="-25%" width="150%" y="-25%" height="150%"><feGaussianBlur stdDeviation="8"/></filter>
    </defs>
    <rect width="1000" height="625" fill="url(#kit-bg)"/>
    <path d="M124 60H877L976 594H25z" fill="${theme.rug}" stroke="${theme.thread}" stroke-width="3"/>
    <path d="M125 62H876L973 592H28z" fill="url(#kit-weave)"/>
    ${ellipse(280, 156, 450, 220, 'fill="url(#kit-lit)"')}
    ${ellipse(880, 445, 420, 250, 'fill="url(#kit-lit)"')}
    ${stand(174, 213, 348)}${stand(790, 136, 304)}${stand(500, 343, 421)}${stand(804, 444, 555)}${stand(481, 134, 328)}
    ${PIECES.map(p => p.kind === 'kick' ? bassDrum(p) : p.kind === 'cymbal' ? cymbal(p) : p.kind === 'bell'
      ? `<g><path d="M443 106h76l12 49-16 9h-72l-13-10z" fill="url(#kit-chrome)" stroke="#22202a" stroke-width="4"/><path d="M440 147h81l-6 11h-72z" fill="#211b24"/><path d="M448 111h67" fill="none" stroke="#dfd4cb" stroke-width="2"/></g>` : drum(p)).join('')}
  </svg>`;
}
