import { useEffect, useRef, useState, type ReactNode } from 'react'
import { defaultKeyBindings, type ActionId, type KeyBindings } from '../data/key-bindings'
import { overridesOf } from '../data/settings/settings'
import {
  ACTION_GROUPS,
  FIXED_ACTIONS,
  assignKey,
  chordFor,
  unboundActions,
} from '../input/rebinding'
import { useContent } from './content-context'
import { GameButton } from './GameButton'
import { chordLabel } from './hotkey-label'
import { usePlayerSettings } from './settings-context'
import { actionNameKey, settingsGroupKey, UI_TEXT } from './text-keys'

/** The slot waiting for its new key. */
type Waiting = { action: ActionId; slot: 0 | 1 }

/**
 * The player's settings: two key slots for every action, fullscreen, the autosave and the language. Keys are
 * a draft, written when the player goes back; the rest take effect, and are saved, at once. Esc is the
 * screen's own: it cancels a slot waiting for a key, does nothing while an action has no key, and otherwise
 * goes back to where Settings was opened from.
 */
export function SettingsScreen({ onBack }: { onBack: () => void }) {
  const content = useContent()
  const { t } = content.text
  const player = usePlayerSettings()
  const { layout } = player.keys
  const [draft, setDraft] = useState<KeyBindings>(player.keys.bindings)
  const [edited, setEdited] = useState(false)
  const [waiting, setWaiting] = useState<Waiting | null>(null)
  const unbound = unboundActions(draft)

  const leave = () => {
    if (unbound.length > 0) return
    if (edited) player.change({ keys: overridesOf(draft) })
    onBack()
  }

  // The window listener reads the screen as it is now, so it's added once.
  const live = useRef({ waiting, draft, leave })
  live.current = { waiting, draft, leave }
  useEffect(() => {
    // Capture phase, ahead of the hotkeys' listener: a key the screen takes never reaches them.
    const onKey = (e: KeyboardEvent) => {
      const { waiting, draft, leave } = live.current
      const escape = e.key === 'Escape' || e.code === 'Escape'
      if (waiting === null && !escape) return
      e.preventDefault()
      e.stopImmediatePropagation()
      if (waiting === null) return leave()
      if (escape) return setWaiting(null)
      const chord = chordFor(waiting.action, {
        code: e.code,
        key: e.key,
        ctrl: e.ctrlKey || e.metaKey,
        alt: e.altKey,
        shift: e.shiftKey,
      })
      // A modifier alone or an Alt combination isn't a key: the slot keeps waiting.
      if (chord === null) return
      setDraft(assignKey(draft, waiting.action, waiting.slot, chord, layout))
      setEdited(true)
      setWaiting(null)
    }
    window.addEventListener('keydown', onKey, { capture: true })
    return () => window.removeEventListener('keydown', onKey, { capture: true })
  }, [layout])

  const slotButton = (action: ActionId, slot: 0 | 1) => {
    const chord = draft[action][slot]
    const fixed = FIXED_ACTIONS.has(action)
    const label =
      waiting?.action === action && waiting.slot === slot
        ? t(UI_TEXT.settingsPressKey)
        : chord
          ? chordLabel(chord, layout)
          : slot === 0 && draft[action].length === 0
            ? t(UI_TEXT.settingsUnbound)
            : ''
    return (
      <GameButton
        key={slot}
        label={label}
        tooltip={fixed ? t(UI_TEXT.settingsEscFixed) : t(actionNameKey(action))}
        disabled={fixed}
        onPress={() => setWaiting({ action, slot })}
      />
    )
  }

  return (
    <div className="menu-backdrop">
      <div
        className="panel game-menu settings-screen"
        role="dialog"
        aria-modal="true"
        aria-label={t(UI_TEXT.settingsTitle)}
      >
        <h2>{t(UI_TEXT.settingsTitle)}</h2>
        <div className="settings-columns">
          <section className="settings-keys">
            <h3>{t(UI_TEXT.settingsKeys)}</h3>
            {ACTION_GROUPS.map((group) => (
              <div key={group.id} className="settings-group">
                <h4>{t(settingsGroupKey(group.id))}</h4>
                {group.actions.map((action) => (
                  <div
                    key={action}
                    className={draft[action].length === 0 ? 'key-row unbound' : 'key-row'}
                    data-testid={`keys-${action}`}
                  >
                    <span className="key-row-name">{t(actionNameKey(action))}</span>
                    {slotButton(action, 0)}
                    {slotButton(action, 1)}
                  </div>
                ))}
              </div>
            ))}
            <GameButton
              label={t(UI_TEXT.settingsReset)}
              tooltip={t(UI_TEXT.settingsReset)}
              onPress={() => {
                setDraft(defaultKeyBindings)
                setEdited(true)
                setWaiting(null)
              }}
            />
          </section>
          <div className="settings-options">
            <Option name={t(UI_TEXT.settingsFullscreen)}>
              <Toggle
                on={player.settings.fullscreen}
                name={t(UI_TEXT.settingsFullscreen)}
                onPress={() => player.setFullscreen(!player.settings.fullscreen)}
              />
            </Option>
            <Option name={t(UI_TEXT.settingsAutosave)}>
              <Toggle
                on={player.settings.autosave}
                name={t(UI_TEXT.settingsAutosave)}
                onPress={() => player.change({ autosave: !player.settings.autosave })}
              />
            </Option>
            <Option name={t(UI_TEXT.settingsLanguage)}>
              {content.languages.map((language) => (
                <GameButton
                  key={language.id}
                  label={language.name}
                  tooltip={language.name}
                  pressed={language.id === content.language}
                  onPress={() => player.change({ language: language.id })}
                />
              ))}
            </Option>
          </div>
        </div>
        {unbound.length > 0 && <p className="settings-warning">{t(UI_TEXT.settingsBindAll)}</p>}
        <GameButton
          label={t(UI_TEXT.settingsBack)}
          tooltip={unbound.length > 0 ? t(UI_TEXT.settingsBindAll) : t(UI_TEXT.settingsBack)}
          disabled={unbound.length > 0}
          onPress={leave}
        />
      </div>
    </div>
  )
}

/** One setting: its name over its buttons, read as a group. */
function Option({ name, children }: { name: string; children: ReactNode }) {
  return (
    <section className="settings-option" role="group" aria-label={name}>
      <h3>{name}</h3>
      {children}
    </section>
  )
}

/** An On/Off button for a setting. */
function Toggle({ on, name, onPress }: { on: boolean; name: string; onPress: () => void }) {
  const { t } = useContent().text
  const label = on ? t(UI_TEXT.settingsOn) : t(UI_TEXT.settingsOff)
  return <GameButton label={label} tooltip={name} pressed={on} onPress={onPress} />
}
