import { memo } from 'react'

/** Seeded paper-cut landscape. No network assets or random layout shifts. */
export const Landscape = memo(function Landscape() {
  let seed = 684
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  function pine(x: number, y: number, h: number, fill: string, i: number) {
    let path = 'M0 0'
    for (let k = 1; k < 9; k++) {
      const w = k * 1.8 + rand() * 2
      path += ' L' + -w + ' ' + (k * 10 + 4) + ' l' + w * 0.61 + ' -2'
    }
    path += ' l13 -2'
    for (let k = 8; k > 0; k--) {
      const w = k * 1.7 + rand() * 2
      path += ' L' + w + ' ' + (k * 10 + 3) + ' l' + -w * 0.6 + ' -4'
    }
    return (
      <g
        key={i}
        transform={'translate(' + x + ' ' + y + ') scale(' + h / 100 + ') translate(0 -100)'}
        fill={fill}
      >
        <rect x="-1.3" y="56" width="2.6" height="44" />
        <path d={path + 'Z'} />
      </g>
    )
  }
  const trees = (
    from: number,
    to: number,
    count: number,
    ground: (x: number) => number,
    size: number,
    fill: string,
  ) =>
    Array.from({ length: count }, (_, i) => {
      const x = from + ((to - from) * (i + rand())) / count
      return pine(x, ground(x), size * (0.32 + rand() * 0.73), fill, i)
    })
  const ridge = (base: number, amp: number, shift: number, spread: number) => {
    let path = 'M0 290'
    for (let x = 0; x < 765; x += 3)
      path +=
        ' L' +
        x +
        ' ' +
        (base + Math.sin((x + shift) / spread) * amp + Math.cos((x + shift) / 17) * 4 + rand() * 3)
    return path + ' L765 290Z'
  }
  return (
    <svg viewBox="0 0 760 270" preserveAspectRatio="none" className="scenery" aria-hidden="true">
      <defs>
        <linearGradient id="sky" x2="0" y2="1">
          <stop stopColor="#d4e4d9" />
          <stop offset=".53" stopColor="#f7edd2" />
          <stop offset="1" stopColor="#dde8d6" />
        </linearGradient>
        <linearGradient id="fade">
          <stop stopColor="#eaf0e4" />
          <stop offset=".39" stopColor="#eaf0e4" stopOpacity=".67" />
          <stop offset=".76" stopColor="#eaf0e4" stopOpacity="0" />
        </linearGradient>
        <filter id="grain">
          <feTurbulence type="fractalNoise" baseFrequency=".69" numOctaves="3" stitchTiles="stitch" />
        </filter>
      </defs>
      <path fill="url(#sky)" d="M0 0h760v270H0z" />
      <circle cx="526" cy="77" r="33" fill="#efa271" />
      <path
        d="M226 54q24-2 30-7q27-11 47-3q11 5 40 7l43 4H226 M555 69q40-5 46-10q16-4 26 2l73 8Z M409 91q35-8 46-4l53 4Z"
        fill="#fff8e3"
        opacity=".84"
      />
      <path fill="#bccfb9" d={ridge(121, 26, 52, 45)} />
      <path fill="#99b8a4" d={ridge(154, 32, 28, 58)} />
      <path d="M0 141Q170 72 307 136T563 190L0 234Z" fill="#81a794" />
      {trees(40, 395, 140, (x) => 138 + (x - 300) * 0.32 + Math.cos(x / 26) * 7, 25, '#81a794')}
      <path fill="#618f7e" d="M435 200Q523 162 595 157T760 86V245H456Z" />
      {trees(470, 760, 120, (x) => 183 - (x - 487) * 0.14 - Math.max(0, x - 622) * 0.34, 29, '#618f7e')}
      <path fill="#c1d8c9" d="M0 181q325 11 760-1v90H0z" />
      <path
        fill="#f6e9c6"
        d="M455 181l119 1-60 4 35 1-62 5 48 2-34 1 37 4-118-2 57-5-67-1 80-4-64-2 70-2z"
        opacity=".9"
      />
      {Array.from({ length: 62 }, (_, i) => (
        <path
          key={i}
          d={'M' + (180 + rand() * 510) + ' ' + (185 + rand() * 80) + 'h' + (rand() * 66 + 4)}
          stroke={i % 3 ? '#f3f1d9' : '#689585'}
          opacity=".66"
        />
      ))}
      <path d="M455 228Q598 206 632 187L760 155V270H590Z" fill="#628f71" />
      <path d="M444 228Q549 200 612 201L760 196V240L504 231Z" fill="#9db580" />
      {trees(615, 760, 35, (x) => 208 - (x - 615) * 0.16, 72, '#396f5c')}
      <g transform="translate(509 143)">
        <path d="M0 62l64-8 42 4-16 5z" fill="#648e68" />
        <path d="M24 58V36l15-18 16 19v21Z" fill="#ffe7bb" />
        <path d="M55 58H90V37H55Z" fill="#d88352" />
        <path d="M70 12h5v14h-5z" fill="#634b39" />
        <path d="M18 39l21-25h37l20 25H54L39 21 25 39Z" fill="#384f40" />
        <path d="M34 58V42h9v16M60 43h7v8h-7zm17 0h7v8h-7z" fill="#533f36" />
        <path d="M62 44h4v6h-4zm16 0h5v6h-5z" fill="#ffd595" />
        <path
          d="M74 7c-9-9 9-10-3-19q-7-4-4-14"
          stroke="#fffaed"
          strokeWidth="3"
          fill="none"
          opacity=".76"
        />
      </g>
      {trees(588, 646, 6, () => 207, 78, '#215747')}
      {trees(490, 524, 4, () => 206, 49, '#46755d')}
      <path d="M517 270Q633 232 700 199L760 174V270Z" fill="#265744" />
      {trees(605, 760, 31, (x) => 275 - (x - 605) * 0.38, 106, '#245747')}
      {trees(688, 776, 12, (x) => 265 + (x - 730) * 0.12, 173, '#153f35')}
      <path d="M0 175Q236 184 451 270H0Z" fill="#4d8066" />
      {trees(25, 422, 78, (x) => 171 + x * 0.22, 74, '#4d8066')}
      <g stroke="#294f43" strokeWidth="1.8" fill="none" strokeLinecap="round">
        <path d="M389 65q8 0 13 6 2-7 12-10m19-17q6 1 10 5 3-6 9-7m-25 33 7 3 5-5" />
      </g>
      <rect width="760" height="270" fill="url(#fade)" />
      <rect
        width="760"
        height="270"
        filter="url(#grain)"
        opacity=".13"
        style={{ mixBlendMode: 'multiply' }}
      />
    </svg>
  )
})
export function Papers() {
  return (
    <svg viewBox="0 0 80 74" className="papers" aria-hidden="true">
      <g transform="rotate(-13 35 40)">
        <rect x="13" y="10" width="39" height="50" rx="5" fill="#bdd4bf" stroke="#6f9b81" />
        <path d="M21 23h18m-18 6h23" stroke="#719e82" strokeWidth="2" />
      </g>
      <g transform="rotate(10 47 40)">
        <rect x="29" y="12" width="38" height="50" rx="5" fill="#fcfdf7" stroke="#63927b" />
        <path d="M37 25h21m-21 6h21m-21 6h14" stroke="#91ae9b" strokeWidth="2" strokeLinecap="round" />
      </g>
      <circle cx="55" cy="53" r="13" fill="#22634e" />
      <path d="M55 47v12m-6-6h12" fill="none" stroke="#fffefa" strokeWidth="2" strokeLinecap="round" />
    </svg>
  )
}
