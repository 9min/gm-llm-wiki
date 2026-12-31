export function PaperArt() {
  return (
    <svg className="art" viewBox="0 0 238 156" aria-hidden="true">
      <defs>
        <pattern id="dot" width="12" height="12" patternUnits="userSpaceOnUse">
          <circle cx="4" cy="4" r="1" fill="#93a2e5" opacity=".5" />
        </pattern>
        <linearGradient id="page" x2=".75" y2="1">
          <stop stopColor="#fbfdff" />
          <stop offset="1" stopColor="#e3e9ff" />
        </linearGradient>
        <linearGradient id="book" x1="0" y1="0" x2=".8" y2="1">
          <stop stopColor="#8290f6" />
          <stop offset="1" stopColor="#4654cd" />
        </linearGradient>
        <filter id="drop" width="145%" height="145%" x="-20%" y="-15%">
          <feDropShadow dx="0" dy="6" stdDeviation="5" floodColor="#293e9b" floodOpacity=".18" />
        </filter>
      </defs>
      <path fill="url(#dot)" d="M5 0h233v156H5z" />
      <g transform="translate(52 45) rotate(-15)" filter="url(#drop)">
        <rect width="75" height="91" rx="7" fill="#d7e0ff" stroke="#adbaec" />
        <path d="M12 18h19m-19 7h36m-36 7h44" stroke="#8399d7" strokeWidth="3" strokeLinecap="round" />
        <rect x="12" y="43" width="53" height="32" rx="3" fill="#e9effe" />
        <path d="m14 72 14-16 10 10 15-14 11 20" fill="#91a7e7" />
      </g>
      <g transform="translate(123 22) rotate(12)" filter="url(#drop)">
        <rect width="74" height="94" rx="7" fill="url(#page)" stroke="#bfc9ec" />
        <path
          d="M38 21h19M36 29h24M15 62h41M15 70h36M15 78h45"
          stroke="#aab9e7"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <path d="M32 51v-9m11 9V33m11 18V39" stroke="#7186e0" strokeWidth="6" />
      </g>
      <g transform="translate(84 26) rotate(-3.5)" filter="url(#drop)">
        <rect x="1" y="3" width="77" height="104" rx="8" fill="#3548ba" />
        <rect x="4" y="2" width="73" height="102" rx="6" fill="#f6f8ff" />
        <rect width="77" height="100" rx="7" fill="url(#book)" />
        <path d="M10 1v98" stroke="#2d409e" opacity=".35" />
        <path d="M59 0v24l5-4 5 4V0" fill="#ffcf8a" />
        <path
          d="M44 30c0 12 4 17 17 17-13 0-17 5-17 18 0-13-5-18-17-18 12 0 17-5 17-17"
          fill="#f1f2ff"
        />
        <path d="M26 76h35m-31 7h27" stroke="#cbd2ff" strokeWidth="3" strokeLinecap="round" />
      </g>
      <path
        d="M42 12q0 11 11 11-11 0-11 11 0-11-11-11 11 0 11-11M204 103q0 9 9 9-9 0-9 9 0-9-9-9 9 0 9-9"
        fill="#687ae7"
      />
    </svg>
  )
}
