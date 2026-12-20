import { useText } from './content-context'
import type { HeritageView } from './heritage-view'
import { UI_TEXT } from './text-keys'

/** A country's heritage: its name, its description and a line per effect. */
export function HeritageSection({ view, testId }: { view: HeritageView; testId: string }) {
  const { t } = useText()
  return (
    <div className="heritage" data-testid={testId}>
      <h4>{t(UI_TEXT.heritageTitle, { name: view.name })}</h4>
      <p className="muted">{view.description}</p>
      {view.effects.length > 0 && (
        <ul className="heritage-effects">
          {view.effects.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      )}
    </div>
  )
}
