import type { Breakdown } from './economy-view'
import { WikiLink } from './wiki-link'

/** A tooltip's breakdown: its title, lines that add up, notes, and a link to its wiki article. */
export function BreakdownView({ breakdown }: { breakdown: Breakdown }) {
  return (
    <div className="breakdown">
      <div className="breakdown-title">{breakdown.title}</div>
      {breakdown.rows.length > 0 && (
        <table>
          <tbody>
            {breakdown.rows.map((row) => (
              <tr key={row.label}>
                <td>{row.label}</td>
                <td className="breakdown-value">{row.value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {breakdown.notes.map((note) => (
        <p key={note}>{note}</p>
      ))}
      {breakdown.mutedNotes?.map((note) => (
        <p key={note} className="muted">
          {note}
        </p>
      ))}
      {breakdown.article && (
        <p>
          <WikiLink article={breakdown.article} />
        </p>
      )}
    </div>
  )
}
