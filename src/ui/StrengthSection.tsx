import { useText } from './content-context'
import type { StrengthView } from './military-view'
import { UI_TEXT } from './text-keys'
import { WikiLink } from './wiki-link'

interface StrengthSectionProps {
  attack: StrengthView
  defense: StrengthView
  /** The wiki article that explains the lines. */
  article: string
  testId: string
}

/** An army's or a fleet's standing attack and defense, each total over the lines that make it. */
export function StrengthSection({ attack, defense, article, testId }: StrengthSectionProps) {
  const { t } = useText()
  return (
    <section className="province-section" data-testid={testId}>
      <h3>
        {t(UI_TEXT.militaryStrengthHeading)} <WikiLink article={article} />
      </h3>
      {[attack, defense].map((s) => (
        <div key={s.text} className="strength-stat">
          <p>{s.text}</p>
          <ul className="strength-lines muted">
            {s.lines.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  )
}
