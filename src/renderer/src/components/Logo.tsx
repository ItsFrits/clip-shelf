import { LOGO_LIFT, LOGO_VIEWBOX, logoParts, type LogoShape, type LogoTheme } from '@shared/logo'

function Shape({ shape }: { shape: LogoShape }): React.JSX.Element {
  if (shape.type === 'rect') {
    const { x, y, width, height, radius, fill } = shape
    return <rect x={x} y={y} width={width} height={height} rx={radius} fill={fill} />
  }
  const { d, fill, stroke } = shape
  return <path d={d} fill={fill} stroke={fill} strokeWidth={stroke} strokeLinejoin="round" />
}

/** The logo without its tile, for inside the app. Decoration: the name is written next to it. */
export function Logo({
  size,
  theme = 'orange'
}: {
  size: number
  theme?: LogoTheme
}): React.JSX.Element {
  return (
    <svg
      className="logo-art"
      width={size}
      height={size}
      viewBox={LOGO_VIEWBOX}
      aria-hidden="true"
      focusable="false"
    >
      <g transform={LOGO_LIFT}>
        {logoParts(theme, 'full').map((part) => (
          <g key={part.id} transform={part.transform}>
            {part.shapes.map((shape, i) => (
              <Shape key={i} shape={shape} />
            ))}
          </g>
        ))}
      </g>
    </svg>
  )
}
