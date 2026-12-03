import { Fragment } from 'react'
import { useText } from '../content-context'
import { UI_TEXT } from '../text-keys'

/** Keys drawn as key caps, joined by the language's "or": "[Up] or [W]". */
export function KeyCaps({ labels }: { labels: readonly string[] }) {
  const or = useText().t(UI_TEXT.wikiKeyOr)
  return labels.map((label, i) => (
    <Fragment key={label}>
      {i > 0 && or}
      <kbd>{label}</kbd>
    </Fragment>
  ))
}
