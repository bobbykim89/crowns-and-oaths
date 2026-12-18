import type { WarBoxView } from './war-view'

interface WarPointsBoxProps {
  view: WarBoxView
  /** Opens the peace dialog for a war the player leads their side in. */
  onOpenPeace: (war: string) => void
  /** Opens the Military panel, whose war section lists every war. */
  onOpenMilitary: () => void
}

const hex = (color: number) => `#${color.toString(16).padStart(6, '0')}`

const TREND_CLASS = { up: 'positive', down: 'negative', even: '' } as const

/**
 * The war-points box under the date, top right, while the player is at war: one line per war with the enemy
 * leader's color and name, the player's side's points and both leaders' war support. Clicking a line opens
 * the peace dialog, or the Military panel where the player doesn't lead.
 */
export function WarPointsBox({ view, onOpenPeace, onOpenMilitary }: WarPointsBoxProps) {
  return (
    <div className="panel war-points-box" data-testid="war-points-box">
      {view.lines.map((line) => (
        <div
          key={line.war}
          className="war-points-line"
          role="button"
          data-testid="war-points-line"
          onClick={() => (line.opensPeace ? onOpenPeace(line.war) : onOpenMilitary())}
        >
          <span className="war-points-swatch" style={{ background: hex(line.color) }} />
          <span className="war-points-name">{line.name}</span>
          <span className={`number ${TREND_CLASS[line.trend]}`}>{line.pointsText}</span>
          <span className="number muted">{line.supportText}</span>
        </div>
      ))}
      {view.moreText !== null && <p className="muted">{view.moreText}</p>}
    </div>
  )
}
