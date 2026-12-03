import type { KeyBindings } from '../../data/key-bindings'
import { hotkeyRows } from '../../wiki/placeholders'
import { useText } from '../content-context'
import { UI_TEXT } from '../text-keys'
import { KeyCaps } from './KeyCaps'

/** Every action and its keys, straight from the bindings table, so it can never go out of date. */
export function HotkeysTable({ bindings }: { bindings: KeyBindings }) {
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
        {hotkeyRows(bindings, text).map((row) => (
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
