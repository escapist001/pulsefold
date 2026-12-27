import { padAngle, radius, pitch, type WheelState } from './radial.ts'
import { Play, Square } from 'lucide-react'

function arc(r: number, a: number) {
  const p = (radius: number, angle: number) =>
    [300 + radius * Math.cos(angle), 300 - radius * Math.sin(angle)].join(' ')
  const angle = pitch / 2 - 3 / r
  const ro = r + 15,
    ri = r - 15
  return (
    'M' +
    p(ro, a - angle) +
    ' A' +
    ro +
    ' ' +
    ro +
    ' 0 0 0 ' +
    p(ro, a + angle) +
    ' L' +
    p(ri, a + angle) +
    ' A' +
    ri +
    ' ' +
    ri +
    ' 0 0 1 ' +
    p(ri, a - angle) +
    ' Z'
  )
}
export function Flat({ state }: { state: WheelState }) {
  const Transport = state.playing ? Square : Play
  return (
    <svg className="flat" viewBox="0 0 600 600" aria-hidden="true">
      <circle r="297" cx="300" cy="300" fill="#cdcdca" stroke="#aaa" strokeWidth="2" />
      <circle r="263" cx="300" cy="300" fill="#17181a" />
      {state.pads.map(({ strength, color, level }, i) => {
        const a = padAngle(i % 16),
          r = radius(i >> 4)
        return (
          <g key={i}>
            <path
              d={arc(r, a)}
              fill={state.over === i ? '#65696c' : Math.floor(state.step) === i % 16 ? '#7b8082' : '#414348'}
            />
            <path
              d={arc(r, a)}
              fill={color}
              fillOpacity={Math.pow(strength, 0.65)}
              stroke={state.over === i ? 'white' : 'none'}
              strokeWidth="2"
            />
            {level === 2 && (
              <circle cx={300 + Math.cos(a) * r} cy={300 - Math.sin(a) * r} r="3" fill="white" />
            )}
            {i < 16 && (
              <text
                x={300 + Math.cos(a) * 281}
                y={305 - Math.sin(a) * 281}
                textAnchor="middle"
                fontSize="15"
                fontWeight="700"
              >
                {String(i + 1).padStart(2, '0')}
              </text>
            )}
          </g>
        )
      })}
      <circle r="62" cx="300" cy="300" fill="#d2d3d5" stroke="#ff4d1f" strokeWidth="5" />
      <Transport x="279" y="279" size="42" fill="#222" />
    </svg>
  )
}
