import { hotkeyRows } from '../../wiki/placeholders'
import { useText } from '../content-context'
import type { Keys } from '../hotkey-label'
import { UI_TEXT } from '../text-keys'
import { KeyCaps } from './KeyCaps'

/** Every action and the player's keys for it, straight from their bindings, so it can never go out of date. */
export function HotkeysTable({ keys }: { keys: Keys }) {
  const text = useText()
  return (
    <table className="hotkeys-table">
      <thead>
        <tr>
          <th>{text.t(UI_TEXT.hotkeysAction)}</th>
          <th>{text.t(UI_TEXT.hotkeysKeys)}</th>
          <th>{text.t(UI_TEXT.hotkeysNotes)}</th>
        </tr>
      </thead>
      <tbody>
        {hotkeyRows(keys, text).map((row) => (
          <tr key={row.action}>
            <td>{row.name}</td>
            <td>
              <KeyCaps labels={row.keys} />
            </td>
            <td>{row.note}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
