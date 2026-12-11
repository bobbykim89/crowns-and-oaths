import { useState } from 'react'
import type { Command, ResearchCategory } from '../sim'
import { BreakdownView } from './Breakdown'
import { CloseButton } from './CloseButton'
import { useText } from './content-context'
import { GameButton } from './GameButton'
import type { ResearchCell, ResearchPanelView } from './research-view'
import { panelTitleKey, UI_TEXT } from './text-keys'
import { Tooltip } from './Tooltip'
import { WikiLink } from './wiki-link'

interface ResearchPanelProps {
  view: ResearchPanelView
  /** Picks or stops a project, or switches the boost. */
  onCommand: (command: Command) => void
  onClose: () => void
}

/**
 * The Research panel (R): research a day with where it comes from, the gold boost and the pool, then a tab
 * per category with its active project and a row per line of projects, each level a cell.
 */
export function ResearchPanel({ view, onCommand, onClose }: ResearchPanelProps) {
  const { t } = useText()
  const [category, setCategory] = useState<ResearchCategory>(view.tabs[0]!.category)
  const tab = view.tabs.find((x) => x.category === category) ?? view.tabs[0]!

  /** A cell's text: its level and a mark for done, active (with its percent) or waiting. */
  const cellText = (cell: ResearchCell) => {
    const mark =
      cell.state === 'done'
        ? t(UI_TEXT.researchMarkDone)
        : cell.state === 'active'
          ? t(UI_TEXT.researchMarkActive, { percent: cell.percent ?? 0 })
          : cell.percent !== null
            ? t(UI_TEXT.researchMarkKept, { percent: cell.percent })
            : t(UI_TEXT.researchMarkWaiting)
    return cell.label === '' ? mark : `${cell.label} ${mark}`
  }

  return (
    <aside
      className="panel side-panel research-panel"
      data-testid="research-panel"
      data-map-cover="right"
    >
      <div className="panel-header">
        <h2>
          {t(panelTitleKey('research'))} <WikiLink article="research" />
        </h2>
        <Tooltip content={<BreakdownView breakdown={view.perDay.breakdown} />}>
          <span className="number" data-testid="research-per-day">
            {view.perDay.text}
          </span>
        </Tooltip>
        <CloseButton onClose={onClose} />
      </div>
      <section className="province-section research-boost">
        <GameButton
          label={t(view.boost.on ? UI_TEXT.researchBoostOn : UI_TEXT.researchBoostOff)}
          tooltip={view.boost.refusal ?? t(UI_TEXT.researchBoostTip)}
          disabled={view.boost.refusal !== null}
          pressed={view.boost.on}
          testId="research-boost"
          onPress={() => onCommand(view.boost.command)}
        />{' '}
        <span data-testid="research-boost-line">{view.boost.text}</span>{' '}
        <span className="research-pool" data-testid="research-pool">
          {view.pool}
        </span>
      </section>
      <div className="research-tabs" role="tablist">
        {view.tabs.map((x) => (
          <span key={x.category} className="research-tab">
            <button
              type="button"
              role="tab"
              className={x.greyed ? 'game-button greyed' : 'game-button'}
              aria-selected={x.category === tab.category}
              data-testid={`research-tab-${x.category}`}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setCategory(x.category)}
            >
              {x.title}
            </button>
            {x.article && x.category === tab.category && <WikiLink article={x.article} />}
          </span>
        ))}
      </div>
      <section className="province-section" role="tabpanel">
        {tab.greyed ? (
          <p className="muted" data-testid="research-greyed">
            {tab.greyed}
          </p>
        ) : (
          <>
            {tab.active ? (
              <p className="research-active" data-testid="research-active">
                <span>{t(UI_TEXT.researchActiveLabel)}</span> <span>{tab.active.name}</span>{' '}
                <progress max={100} value={tab.active.percent} />{' '}
                <span className="number">{tab.active.progress}</span>{' '}
                <span className="muted">{tab.active.days}</span>{' '}
                <GameButton
                  label={t(UI_TEXT.researchStop)}
                  tooltip={t(UI_TEXT.researchStopTip)}
                  testId="research-stop"
                  onPress={() => onCommand(tab.active!.stop)}
                />
              </p>
            ) : (
              <p className="muted" data-testid="research-idle">
                {t(UI_TEXT.researchIdle)}
              </p>
            )}
            <table className="research-lines">
              <tbody>
                {tab.lines.map((line) => (
                  <tr key={line.name}>
                    <td>{line.name}</td>
                    <td>
                      {line.cells.map((cell) => (
                        <span key={cell.project} className={`research-cell ${cell.state}`}>
                          <GameButton
                            label={cellText(cell)}
                            tooltip={cell.tooltip.join('\n')}
                            disabled={cell.command === null}
                            testId={`research-cell-${cell.project}`}
                            onPress={() => cell.command && onCommand(cell.command)}
                          />
                        </span>
                      ))}
                      {line.needs && <span className="muted"> {line.needs}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </section>
    </aside>
  )
}
