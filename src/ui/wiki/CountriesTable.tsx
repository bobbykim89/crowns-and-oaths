import { countryRows } from '../../wiki/placeholders'
import { useContent } from '../content-context'
import { UI_TEXT } from '../text-keys'

/** Every country with its map color, capital, land provinces and whether it can be played, from the data. */
export function CountriesTable() {
  const content = useContent()
  const { t } = content.text
  return (
    <table className="countries-table">
      <thead>
        <tr>
          <th>{t(UI_TEXT.countriesCountry)}</th>
          <th>{t(UI_TEXT.countriesCapital)}</th>
          <th>{t(UI_TEXT.countriesProvinces)}</th>
          <th>{t(UI_TEXT.countriesPlayable)}</th>
        </tr>
      </thead>
      <tbody>
        {countryRows(content).map((row) => (
          <tr key={row.id}>
            <td>
              <span className="country-swatch" style={{ backgroundColor: row.color }} />
              {row.name}
            </td>
            <td>{row.capital ?? ''}</td>
            <td>{row.provinces}</td>
            <td>{t(row.playable ? UI_TEXT.countriesYes : UI_TEXT.countriesNo)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
