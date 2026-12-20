import { buildingRows } from '../../wiki/placeholders'
import { useContent } from '../content-context'
import { UI_TEXT } from '../text-keys'

/**
 * Every building with its effect, where it stands, its costs and its jobs, from the data, then raising
 * infrastructure.
 */
export function BuildingsTable() {
  const content = useContent()
  const { t } = content.text
  const amount = (value: number) => content.text.number(value, { decimals: 0 })
  return (
    <table className="buildings-table">
      <thead>
        <tr>
          <th>{t(UI_TEXT.buildingsBuilding)}</th>
          <th>{t(UI_TEXT.buildingsEffect)}</th>
          <th>{t(UI_TEXT.buildingsWhere)}</th>
          <th>{t(UI_TEXT.buildingsGold)}</th>
          <th>{t(UI_TEXT.buildingsGoods)}</th>
          <th>{t(UI_TEXT.buildingsDays)}</th>
          <th>{t(UI_TEXT.buildingsUpkeep)}</th>
          <th>{t(UI_TEXT.buildingsJobs)}</th>
        </tr>
      </thead>
      <tbody>
        {buildingRows(content).map((row) => {
          // Raising infrastructure costs more at each level.
          const cost = (value: number) =>
            row.id === 'infrastructure'
              ? t(UI_TEXT.buildingsPerLevel, { value: amount(value) })
              : amount(value)
          return (
            <tr key={row.id}>
              <td>{row.name}</td>
              <td>{row.effect}</td>
              <td>{row.where}</td>
              <td>{cost(row.gold)}</td>
              <td>{cost(row.goods)}</td>
              <td>{row.days}</td>
              <td>
                {row.upkeep === 0
                  ? ''
                  : t(UI_TEXT.buildingsUpkeepValue, {
                      value: content.text.number(row.upkeep, { decimals: 1 }),
                    })}
              </td>
              <td>{row.jobs}</td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}
