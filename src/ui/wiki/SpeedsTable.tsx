import { speedRows } from '../../wiki/placeholders'
import { useContent } from '../content-context'
import { UI_TEXT } from '../text-keys'

/** Each game speed and how fast it runs, straight from speeds.json, so tuning can't leave it stale. */
export function SpeedsTable() {
  const { speeds, text } = useContent()
  return (
    <table className="speeds-table">
      <thead>
        <tr>
          <th>{text.t(UI_TEXT.speedsSpeed)}</th>
          <th>{text.t(UI_TEXT.speedsDaysPerSecond)}</th>
          <th>{text.t(UI_TEXT.speedsTimePerDay)}</th>
        </tr>
      </thead>
      <tbody>
        {speedRows(speeds, text).map((row) => (
          <tr key={row.speed}>
            <td>{text.t(UI_TEXT.speed, { speed: row.speed })}</td>
            <td>{row.daysPerSecond}</td>
            <td>{row.perDay}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
