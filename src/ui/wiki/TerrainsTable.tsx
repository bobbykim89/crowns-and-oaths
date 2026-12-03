import { terrainRows } from '../../wiki/placeholders'
import { useContent } from '../content-context'
import { UI_TEXT } from '../text-keys'

/** Every terrain and its color in the terrain map mode, straight from common/terrain.json. */
export function TerrainsTable() {
  const content = useContent()
  const { t } = content.text
  return (
    <table className="terrains-table">
      <thead>
        <tr>
          <th>{t(UI_TEXT.terrainsColor)}</th>
          <th>{t(UI_TEXT.terrainsTerrain)}</th>
        </tr>
      </thead>
      <tbody>
        {terrainRows(content).map((row) => (
          <tr key={row.id}>
            <td>
              <span className="terrain-swatch" style={{ backgroundColor: row.color }} />
            </td>
            <td>{row.name}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
