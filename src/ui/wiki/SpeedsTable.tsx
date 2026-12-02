import { gameData } from '../../data/game/game-data'
import { speedRows } from '../../wiki/placeholders'

/** Each game speed and how fast it runs, straight from speeds.json, so tuning can't leave it stale. */
export function SpeedsTable() {
  return (
    <table className="speeds-table">
      <thead>
        <tr>
          <th>Speed</th>
          <th>Days per second</th>
          <th>Time per day</th>
        </tr>
      </thead>
      <tbody>
        {speedRows(gameData.speeds).map((row) => (
          <tr key={row.speed}>
            <td>x{row.speed}</td>
            <td>{row.daysPerSecond}</td>
            <td>{row.perDay}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
