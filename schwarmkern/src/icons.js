// Strichsymbole der Karten, 24 x 24
const P = {
  gun: '<path d="M3 9h11v6H3zM14 10.5h7M14 13.5h7M6 15l-1.5 4.5h4L9.5 15"/>',
  rate: '<path d="M13 2.5 5 13.5h6l-1 8 8.5-11.5h-6z"/>',
  multi: '<path d="M4 12h9M4 6l9 0M4 18h9M16 9l4 3-4 3M16 3l4 3-4 3M16 15l4 3-4 3"/>',
  pierce: '<path d="M2.5 12H21M17 8l4 4-4 4M8 5.5v13M12.5 5.5v13"/>',
  saw: '<circle cx="12" cy="12" r="2.5"/><path d="m12 2.5 2.2 3.3 3.9-.8-.1 4 3.5 2-3.5 2 .1 4-3.9-.8L12 19.5l-2.2-3.3-3.9.8.1-4-3.5-2 3.5-2-.1-4 3.9.8z"/>',
  laser: '<circle cx="12" cy="12" r="3"/><path d="M14.5 9.5 21 3M9.5 14.5 3 21"/><path d="M20 12a8 8 0 0 1-8 8M4 12a8 8 0 0 1 8-8"/>',
  chain: '<path d="m3 5 5.5 4L6 13l7 .5-2 4.5 10 2.5"/><circle cx="3.5" cy="4.5" r="1.5"/><circle cx="20.5" cy="20.5" r="1.5"/>',
  nova: '<circle cx="12" cy="12" r="3"/><path d="M12 5.5V2M12 22v-3.5M5.5 12H2M22 12h-3.5M7.4 7.4 5 5M19 19l-2.4-2.4M7.4 16.6 5 19M19 5l-2.4 2.4"/>',
  shield: '<path d="M12 2.5 20 5.5v6c0 5-3.4 8.2-8 10-4.6-1.8-8-5-8-10v-6z"/><path d="M12 7.5v9"/>',
  emp: '<circle cx="12" cy="12" r="9.5"/><path d="M13 5.5 8.5 13h3.2L11 18.5l4.5-7.5h-3.2z"/>',
  gravity: '<circle cx="12" cy="12" r="2"/><path d="M12 6.5a5.5 5.5 0 1 0 5.5 5.5M12 2.5A9.5 9.5 0 1 0 21.5 12"/>',
  crush: '<path d="M3 3l6 6M9 4.5V9H4.5M21 21l-6-6M15 19.5V15h4.5M21 3l-6 6M19.5 9H15V4.5M3 21l6-6M4.5 15H9v4.5"/>',
  hp: '<path d="M12 20.5C6 16.5 2.5 13 2.5 8.8A4.8 4.8 0 0 1 12 7a4.8 4.8 0 0 1 9.5 1.8c0 4.2-3.5 7.7-9.5 11.7z"/>',
  speed: '<path d="m4 5 7 7-7 7M12.5 5l7 7-7 7"/>',
  pickup: '<path d="M5 3v8a7 7 0 0 0 14 0V3h-4.5v8a2.5 2.5 0 0 1-5 0V3zM5 7h4.5M14.5 7H19"/>',
  repair: '<path d="M12 4v16M4 12h16"/><circle cx="12" cy="12" r="10"/>',
};
export const icon = (name) => `<svg viewBox="0 0 24 24" aria-hidden="true">${P[name] || P.gun}</svg>`;
