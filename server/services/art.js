// Generated landscape used whenever a real photo is unavailable.
const palettes = {
  beach: ['#ffb26b', '#ff6f61', '#0f8b8d', '#0a5c70'],
  mountain: ['#9fd3ff', '#5b8def', '#34508c', '#14254a'],
  city: ['#ff9ec4', '#7b5cd6', '#352a6e', '#151238'],
  heritage: ['#ffd98a', '#f08a4b', '#a3452f', '#4e1f2b'],
  nature: ['#c8f2d0', '#4fbf9f', '#1d7a6b', '#0c3d3f'],
};

export function art(category, seed = 1) {
  const [a, b, c, d] = palettes[category] || palettes.nature;
  const r = (n) => Math.abs(Math.sin(seed * 97 + n * 13));
  const ridge = (base, height, n) => {
    let path = `M0 800 L0 ${base}`;
    for (let x = 0; x <= 1200; x += 150) path += ` L${x} ${Math.round(base - r(n + x) * height)}`;
    return `${path} L1200 800Z`;
  };
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 800" preserveAspectRatio="xMidYMid slice">
<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${b}"/><stop offset="1" stop-color="${a}"/></linearGradient></defs>
<rect width="1200" height="800" fill="url(#s)"/>
<circle cx="${250 + Math.round(r(1) * 700)}" cy="${220 + Math.round(r(2) * 100)}" r="90" fill="#fff6d8" opacity=".9"/>
<path d="${ridge(520, 220, 3)}" fill="${c}" opacity=".75"/>
<path d="${ridge(640, 170, 7)}" fill="${c}"/>
<path d="${ridge(730, 90, 11)}" fill="${d}"/>
</svg>`;
}
