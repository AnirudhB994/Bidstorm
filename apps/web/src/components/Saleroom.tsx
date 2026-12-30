type Person = { x: number; y: number; r: number; hair?: 'bun' | 'bob' }

// Seen from the back row: each row is larger, lower and darker than the one behind it
const farRow: Person[] = [
  { x: 40, y: 612, r: 24 },
  { x: 128, y: 604, r: 25, hair: 'bun' },
  { x: 222, y: 614, r: 24 },
  { x: 312, y: 606, r: 25, hair: 'bob' },
  { x: 404, y: 612, r: 24 },
  { x: 496, y: 604, r: 25 },
  { x: 588, y: 614, r: 24, hair: 'bun' },
  { x: 680, y: 606, r: 25 },
  { x: 770, y: 612, r: 24, hair: 'bob' },
  { x: 862, y: 606, r: 25 },
]
const middleRow: Person[] = [
  { x: 78, y: 690, r: 36, hair: 'bob' },
  { x: 214, y: 702, r: 35 },
  { x: 350, y: 690, r: 36, hair: 'bun' },
  { x: 486, y: 700, r: 35 },
  { x: 622, y: 692, r: 36 },
  { x: 758, y: 700, r: 35, hair: 'bob' },
  { x: 890, y: 692, r: 36 },
]
const nearRow: Person[] = [
  { x: 120, y: 800, r: 54 },
  { x: 334, y: 812, r: 52, hair: 'bun' },
  { x: 548, y: 802, r: 54, hair: 'bob' },
  { x: 800, y: 812, r: 53 },
]

// A square that always covers the panel. Phones keep the top of the room, larger screens keep the crowd
const view = {
  viewBox: '0 0 900 900',
  'aria-hidden': true,
  className: 'absolute top-0 left-1/2 size-[100cqmax] max-w-none -translate-x-1/2 lg:top-auto lg:bottom-0',
} as const

/** The room behind the visitor's paddle: the auctioneer, the item on sale and the other bidders. */
export function Saleroom() {
  return (
    <svg {...view}>
      <rect width="900" height="900" fill="#0f4c5c" />
      <g fill="none" stroke="#0c4250" strokeWidth="4">
        <rect x="-60" y="130" width="200" height="380" />
        <rect x="176" y="130" width="390" height="380" />
        <rect x="602" y="130" width="360" height="380" />
      </g>
      <path d="M371 96 L590 560 H152 Z" fill="#1b6475" />
      <rect y="540" width="900" height="360" fill="#0c4250" />

      <Painting />
      <Auctioneer />

      <Row people={farRow} fill="#0b3c49" />
      <RaisedPaddle x={164} y={486} number={214} fill="#d9e4e4" tilt={-7} />
      <RaisedPaddle x={392} y={500} number={87} fill="#a9c3c7" tilt={6} />
      <Row people={middleRow} fill="#09313c" />
    </svg>
  )
}

/** Drawn over the paddle's handle, so the paddle rises out of the crowd. */
export function SaleroomFront() {
  return (
    <svg {...view}>
      <Row people={nearRow} fill="#06232b" />
    </svg>
  )
}

function Painting() {
  return (
    <g>
      <rect x="326" y="190" width="90" height="10" rx="5" fill="#c9933d" />
      <rect x="236" y="218" width="270" height="206" fill="#8a5a1f" />
      <rect x="236" y="218" width="270" height="198" fill="#c9933d" />
      <rect x="252" y="234" width="238" height="166" fill="#f3b78f" />
      <circle cx="420" cy="296" r="24" fill="#fbe6c6" />
      <path d="M252 330 L308 276 L352 318 L396 290 L490 344 V400 H252 Z" fill="#d2674a" />
      <path d="M252 356 L300 334 L372 364 L432 340 L490 366 V400 H252 Z" fill="#8c3340" />
      <path d="M252 382 Q330 362 400 380 T490 378 V400 H252 Z" fill="#4c2036" />
    </g>
  )
}

function Auctioneer() {
  return (
    <g>
      <circle cx="84" cy="352" r="25" fill="#c98b66" />
      <path d="M58 348 a26 26 0 0 1 52 0 q-6 -13 -24 -13 q-20 0 -28 13 Z" fill="#06232b" />
      <path d="M36 470 Q34 388 84 384 Q134 388 134 470 Z" fill="#06232b" />
      <path d="M74 385 L84 412 L95 385 Z" fill="#d9e4e4" />
      <path d="M122 408 L166 372" stroke="#06232b" strokeWidth="20" strokeLinecap="round" />
      <circle cx="171" cy="367" r="9" fill="#c98b66" />
      <g transform="rotate(24 171 360)">
        <rect x="168" y="322" width="6" height="42" rx="3" fill="#8a5a1f" />
        <rect x="153" y="308" width="36" height="19" rx="4" fill="#c9933d" />
      </g>
      <path d="M20 450 H150 L140 600 H30 Z" fill="#8a5a1f" />
      <rect x="12" y="440" width="146" height="14" rx="3" fill="#c9933d" />
    </g>
  )
}

type RaisedPaddleProps = { x: number; y: number; number: number; fill: string; tilt: number }

function RaisedPaddle({ x, y, number, fill, tilt }: RaisedPaddleProps) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${tilt})`}>
      <rect x="-5" y="24" width="10" height="150" fill="#8a5a1f" />
      <rect x="-37" y="-36" width="74" height="70" rx="22" fill={fill} />
      <text y="10" textAnchor="middle" fill="#10262e" fontSize="30" className="display">
        {number}
      </text>
    </g>
  )
}

function Row({ people, fill }: { people: Person[]; fill: string }) {
  return (
    <g fill={fill}>
      {people.map(({ x, y, r, hair }) => (
        <g key={x} transform={`translate(${x} ${y}) scale(${r})`}>
          <ellipse rx="0.86" ry="1.05" />
          {hair === 'bun' && <circle cy="-1.15" r="0.42" />}
          {hair === 'bob' && <path d="M-1.02 0.9 V-0.1 A1.02 1.1 0 0 1 1.02 -0.1 V0.9 Z" />}
          <path d="M-0.36 0.7 H0.36 V1.25 Q1.75 1.4 1.85 2.9 V9 H-1.85 V2.9 Q-1.75 1.4 -0.36 1.25 Z" />
        </g>
      ))}
    </g>
  )
}
