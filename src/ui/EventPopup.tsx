import type { Command } from '../sim'
import { BreakdownView } from './Breakdown'
import { useText } from './content-context'
import type { EventPopupView } from './event-view'
import { GameButton } from './GameButton'
import { UI_TEXT } from './text-keys'
import { Tooltip } from './Tooltip'
import { useDrag } from './use-drag'

interface EventPopupProps {
  view: EventPopupView
  /** Answers the event, or dismisses a result. */
  onCommand: (command: Command) => void
  /** Selects the event's province on the map. */
  onSelectProvince: (key: string) => void
}

/**
 * The oldest event waiting for the player, in the middle of the map. It isn't modal: the map, the panels and
 * the wiki stay usable while the player weighs the choice. Esc doesn't close it; only an answer does. It drags by
 * its title; keyed by its instance, each opens centered.
 */
export function EventPopup({ view, onCommand, onSelectProvince }: EventPopupProps) {
  const { t } = useText()
  const { offset, handle } = useDrag()
  const province = view.province
  const command = (option: string): Command =>
    view.kind === 'event'
      ? { type: 'answerEvent', instance: view.instance, option }
      : view.kind === 'ask'
        ? { type: 'answerAsk', instance: view.instance, accept: option === 'accept' }
        : { type: 'dismissEvent', instance: view.instance }
  return (
    <section
      className="panel event-popup"
      data-testid="event-popup"
      aria-label={view.title}
      style={{ translate: `${offset.x}px ${offset.y}px` }}
    >
      <h2 className="drag-handle" {...handle}>
        {province === null ? (
          view.title
        ) : (
          <button
            type="button"
            className="event-title-link"
            data-testid="event-province"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onSelectProvince(province)}
          >
            {view.title}
          </button>
        )}
      </h2>
      <p className="event-body">{view.body}</p>
      <div className="event-options">
        {view.options.map((option) => (
          <div key={option.id} className="event-option">
            <GameButton
              label={option.label}
              tooltip={
                option.disabled === null
                  ? option.label
                  : t(UI_TEXT.tooltipNote, { text: option.label, note: option.disabled })
              }
              disabled={option.disabled !== null}
              testId={`event-option-${option.id}`}
              onPress={() => onCommand(command(option.id))}
            />
            {option.lines.length > 0 && (
              <ul className="event-effects">
                {option.lines.map((line, i) => (
                  <li key={i}>
                    <Tooltip
                      content={
                        <BreakdownView
                          breakdown={{
                            title: line.text,
                            rows: [],
                            notes: [line.note],
                            article: line.article,
                          }}
                        />
                      }
                    >
                      <span>{line.text}</span>
                    </Tooltip>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>
      {view.waiting > 0 && (
        <p className="event-more">{t(UI_TEXT.eventMore, { count: view.waiting })}</p>
      )}
    </section>
  )
}
