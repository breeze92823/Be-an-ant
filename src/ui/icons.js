// Icons drawn for this game: thick dark outline, flat bright fills. All 48 x 48 SVG strings.
const O = '#17131c'
const svg = (body, extra = '') => `<svg viewBox="0 0 48 48" aria-hidden="true" ${extra}><g stroke="${O}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">${body}</g></svg>`

export const ICON = {
  cookie: svg(`<path d="M42 25a18 18 0 1 1-17-19c-1 4 2 6 5 5 0 4 3 6 6 5 0 4 3 6 6 5z" fill="#d9923f"/><g fill="#5b2f18" stroke="none"><circle cx="17" cy="17" r="3.4"/><circle cx="26" cy="22" r="3"/><circle cx="15" cy="28" r="3"/><circle cx="25" cy="33" r="3.600"/><circle cx="34" cy="29" r="2.700"/></g>`),
  weight: svg('<path d="M17 17a7 7 0 1 1 14 0" fill="none" stroke-width="5"/><path d="M14 17h20c5 5 8 11 8 17 0 5-3 8-8 8H14c-5 0-8-3-8-8 0-6 3-12 8-17z" fill="#6f7a8c"/><path d="M13 23c-2 3-3 6-3 9" stroke="#b9c3d4" fill="none"/>'),
  ant: svg('<path d="M14 26 7 20M14 29H5M15 32l-7 6M24 25l-2-8M26 32l1 9M33 26l5-8" fill="none"/><ellipse cx="13" cy="29" rx="8" ry="6.500" fill="#c4532a"/><ellipse cx="25" cy="28" rx="5" ry="4.500" fill="#d9683a"/><circle cx="36" cy="25" r="7" fill="#c4532a"/><path d="M38 18c0-4 2-7 5-8M34 18c-1-4 0-7 2-9" fill="none"/><circle cx="38.500" cy="24" r="1.800" fill="#fff" stroke-width="1.500"/>'),
  shop: svg('<path d="M13 21C13 9 35 9 35 21" fill="none" stroke-width="4"/><path d="M5 20h38l-4 20c-.4 2-2 3-4 3H13c-2 0-3.600-1-4-3z" fill="#ef3f4a"/><path d="M17 27v9M24 27v9M31 27v9" stroke="#fff" fill="none"/>'),
  index: svg('<path d="M10 8c0-2 1.500-3 3-3h25v32H14c-2 0-4 1-4 3z" fill="#3d9bff"/><path d="M10 40c0-2 2-3 4-3h24v6H14c-2 0-4-1-4-3z" fill="#fff6df"/><path d="M24 12c-6 2-8 8-5 14 6 0 10-6 5-14zM19 26l7-9" fill="#7be04a" stroke-width="2.500"/>'),
  gift: svg('<path d="M8 22h32v18c0 2-1 3-3 3H11c-2 0-3-1-3-3z" fill="#b06bff"/><path d="M5 14h38v9H5z" fill="#c992ff"/><path d="M20 14h8v29h-8z" fill="#ffd23f"/><path d="M24 14C14 14 12 5 17 5c4 0 7 5 7 9 0-4 3-9 7-9 5 0 3 9-7 9z" fill="#ffd23f"/>'),
  nest: svg('<path d="M5 40C7 22 16 12 24 12s17 10 19 28z" fill="#a5683a"/><path d="M18 40c0-8 3-11 6-11s6 3 6 11z" fill="#2a1409"/><path d="M13 27l3-3M32 22l3 3" stroke="#6b3d20" fill="none"/>'),
  egg: svg('<path d="M24 5c9 0 15 14 15 23a15 15 0 0 1-30 0C9 19 15 5 24 5z" fill="#fff"/><path d="M15 27c0-6 3-12 6-14" stroke="#cfd6e8" fill="none"/>'),
  hand: svg('<path d="M15 24V11a3 3 0 0 1 6 0v9V8a3 3 0 0 1 6 0v12V10a3 3 0 0 1 6 0v12-7a3 3 0 0 1 6 0v14c0 8-5 14-13 14-7 0-10-4-13-9l-5-9c-2-4 3-6 5-3z" fill="#ffd9a8"/>'),
  strength: svg('<path d="M6 40V24c0-3 2-5 5-5h2l1-8c.3-3 7-4 8 0l1 9c8-3 18 1 18 10 0 6-5 10-12 10z" fill="#ff9a5a"/><path d="M23 20c-3 2-4 5-3 8" fill="none"/>'),
  speed: svg('<path d="M27 4 9 27h12l-3 17 20-25H26z" fill="#ffd23f"/>'),
  loads: svg('<circle cx="16" cy="31" r="10" fill="#f59a35"/><circle cx="33" cy="31" r="10" fill="#ef3f4a"/><circle cx="24" cy="15" r="10" fill="#7be04a"/>'),
  star: svg('<path d="m24 4 6 13 14 2-10 10 2 14-12-7-12 7 2-14L4 19l14-2z" fill="#ffd23f"/>'),
  lock: svg('<path d="M15 21v-6a9 9 0 0 1 18 0v6" fill="none" stroke-width="4"/><rect x="9" y="20" width="30" height="23" rx="5" fill="#b9c3d4"/><circle cx="24" cy="31" r="3" fill="#17131c"/>'),
  check: svg('<path d="m8 25 11 12L41 12" fill="none" stroke-width="13"/><path d="m8 25 11 12L41 12" fill="none" stroke="#62d63a" stroke-width="7"/>'),
  close: '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M13 13l22 22M35 13 13 35" stroke="#17131c" stroke-width="7" stroke-linecap="round"/></svg>',
  video: svg('<rect x="4" y="10" width="30" height="28" rx="6" fill="#ff5a6e"/><path d="m34 21 10-6v18l-10-6z" fill="#ff5a6e"/><path d="m15 18 10 6-10 6z" fill="#fff"/>'),
  spin: svg('<circle cx="24" cy="25" r="18" fill="#ffd23f"/><path d="M24 25V7a18 18 0 0 1 15.600 9zM24 25l15.600 9A18 18 0 0 1 24 43zM24 25 8.400 34a18 18 0 0 1 0-18z" fill="#ff5a6e"/><circle cx="24" cy="25" r="4" fill="#fff"/><path d="m19 3 5 8 5-8z" fill="#3d9bff"/>'),
  day: svg('<rect x="6" y="9" width="36" height="33" rx="5" fill="#fffdf4"/><path d="M6 14c0-3 2-5 5-5h26c3 0 5 2 5 5v5H6z" fill="#ff5a6e"/><path d="M15 5v8M33 5v8" stroke-width="4"/><path d="m16 30 6 6 11-11" stroke="#62d63a" stroke-width="5" fill="none"/>'),
  treat: svg('<path d="M10 25h28l-4 16c-.5 2-2 2-3 2H17c-1 0-2.500 0-3-2z" fill="#39b7ff"/><path d="M8 25c-3-5 1-9 5-9 0-5 5-8 11-8s11 3 11 8c4 0 8 4 5 9z" fill="#ffd9ec"/><circle cx="24" cy="7" r="4" fill="#ef3f4a"/>'),
  body: svg('<ellipse cx="17" cy="28" rx="11" ry="9" fill="#5a6cff"/><circle cx="34" cy="22" r="8" fill="#7d8bff"/><path d="M9 34l-3 7M17 37v6M26 33l4 8M36 14c0-4 2-6 5-7M31 14c0-3 0-6 2-8" fill="none"/>'),
  trail: svg('<path d="M6 38c8 2 10-6 17-8s9-8 9-14" fill="none" stroke="#17131c" stroke-width="7"/><path d="M6 38c8 2 10-6 17-8s9-8 9-14" fill="none" stroke="#ff9ad5" stroke-width="3"/><path d="m35 4 2 6 6 2-6 2-2 6-2-6-6-2 6-2z" fill="#ffe066"/>'),
  deco: svg('<path d="M13 44V6" stroke-width="4"/><path d="M13 7c9-5 14 5 25 0v17c-11 5-16-5-25 0z" fill="#ff5a6e"/>'),
  secret: svg('<path d="M6 22h36v18c0 2-1 3-3 3H9c-2 0-3-1-3-3z" fill="#e08430"/><path d="M6 22c0-9 6-14 18-14s18 5 18 14z" fill="#f59a35"/><rect x="19" y="18" width="10" height="11" rx="2" fill="#ffd23f"/>'),
}
export const icon = (name, cls = '') => `<i class="ico ${cls}">${ICON[name] ?? ''}</i>`
// 1234 -> 1,234; 12345 -> 12.3K; 1.2M ...
export function short(n) {
  const v = Math.floor(n)
  if (v < 10000) return v.toLocaleString('en-US')
  for (const [k, s] of [[1e12, 'T'], [1e9, 'B'], [1e6, 'M'], [1e3, 'K']]) if (v >= k) return `${(v / k).toFixed(v / k < 100 ? 1 : 0).replace(/\.0$/, '')}${s}`
  return String(v)
}
export const kg = (n) => (n < 10 ? String(Math.round(n * 10) / 10) : String(Math.round(n)))
