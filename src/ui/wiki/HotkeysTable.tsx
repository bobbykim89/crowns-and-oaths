import type { KeyBindings } from '../../data/key-bindings'
import { hotkeyRows } from '../../wiki/placeholders'
import { KeyCaps } from './KeyCaps'

/** Every action and its keys, straight from the bindings table, so it can never go out of date. */
export function HotkeysTable({ bindings }: { bindings: KeyBindings }) {
  return (
    <table className="hotkeys-table">
      <thead>
        <tr>
          <th>Action</th>
          <th>Keys</th>
          <th>Notes</th>
        </tr>
      </thead>
      <tbody>
        {hotkeyRows(bindings).map((row) => (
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
