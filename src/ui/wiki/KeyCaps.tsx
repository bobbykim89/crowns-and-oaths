import { Fragment } from 'react'

/** Keys drawn as key caps, joined by "or": "[Up] or [W]". */
export function KeyCaps({ labels }: { labels: readonly string[] }) {
  return labels.map((label, i) => (
    <Fragment key={label}>
      {i > 0 && ' or '}
      <kbd>{label}</kbd>
    </Fragment>
  ))
}
