import { useState } from 'react'
import {
  sideIn,
  takeable,
  warById,
  type GameRules,
  type GameState,
  type PeaceOffer,
  type PeaceTermId,
} from '../sim'
import { useText } from './content-context'
import { useButtonTooltip } from './settings-context'
import { GameButton } from './GameButton'
import { UI_TEXT } from './text-keys'
import { peaceDialogView } from './war-view'
import { WikiLink } from './wiki-link'
import { useDrag } from './use-drag'

interface PeaceDialogProps {
  game: GameState
  rules: GameRules
  player: string
  /** The war's id. */
  war: string
  /** Signs the offer; the caller closes the dialog. */
  onOffer: (offer: PeaceOffer) => void
  onClose: () => void
  /** The enemy capitulated and the player owes terms: no close button. */
  locked?: boolean
  /** The provinces ticked, held by the caller so a map click can tick one too. */
  ticked: readonly string[]
  /** A province's row pressed: tick it or untick it. */
  onToggle: (province: string) => void
  /** The pointer entered a province's row, or left it (null), so the map can light it. */
  onHover: (province: string | null) => void
}

/** Adds `item` to `list`, or takes it off when it's there. */
const toggled = <T,>(list: readonly T[], item: T): T[] =>
  list.includes(item) ? list.filter((x) => x !== item) : [...list, item]

/**
 * The peace dialog: the provinces the war has taken and the terms, each ticked on and off with its cost; the
 * cost against the war points; Offer peace with the enemy's verdict and its factors in the tooltip; Peace with
 * no terms, which only a stalemate opens; and Close. Toggle buttons stand in for checkboxes, so Space stays
 * the pause key.
 */
export function PeaceDialog({
  game,
  rules,
  player,
  war,
  onOffer,
  onClose,
  locked = false,
  ticked,
  onToggle,
  onHover,
}: PeaceDialogProps) {
  const text = useText()
  const tooltipFor = useButtonTooltip()
  const { t } = text
  const [terms, setTerms] = useState<readonly PeaceTermId[]>([])
  const { offset, handle } = useDrag()
  // Only what is still takeable counts: a province retaken since it was ticked drops out.
  const current = warById(game, war)
  const side = current ? sideIn(current, player) : null
  const open = current && side ? takeable(game, rules, current, side) : []
  const offer: PeaceOffer = { war, provinces: ticked.filter((p) => open.includes(p)), terms }
  const shown = peaceDialogView(game, rules, player, offer, text)

  return (
    <div
      className="panel peace-dialog"
      role="dialog"
      data-testid="peace-dialog"
      style={{ translate: `${offset.x}px ${offset.y}px` }}
    >
      <div className="panel-header drag-handle" {...handle}>
        <h2>
          {t(UI_TEXT.warDialogTitle)} <WikiLink article="peace" />
        </h2>
        {!locked && (
          <GameButton
            label="×"
            tooltip={tooltipFor(t(UI_TEXT.close), 'menu.escape')}
            onPress={onClose}
            testId="peace-close"
          />
        )}
      </div>
      <p className="number">
        {shown.pointsText} <WikiLink article="war-points" />
      </p>
      <p className="number" data-testid="peace-their-support">
        {shown.supportText}
      </p>

      <section className="province-section">
        <h3>{t(UI_TEXT.warProvincesHeading)}</h3>
        {shown.provinces.length === 0 && <p className="muted">{t(UI_TEXT.warNoProvinces)}</p>}
        <ul className="peace-list">
          {shown.provinces.map((p) => (
            <li
              key={p.key}
              onPointerEnter={() => onHover(p.key)}
              onPointerLeave={() => onHover(null)}
            >
              <GameButton
                label={`${p.name} · ${p.costText}`}
                tooltip={p.costText}
                pressed={offer.provinces.includes(p.key)}
                testId={`peace-province-${p.key}`}
                onPress={() => onToggle(p.key)}
              />
            </li>
          ))}
        </ul>
      </section>

      <section className="province-section">
        <h3>{t(UI_TEXT.warTermsHeading)}</h3>
        <ul className="peace-list">
          {shown.terms.map((term) => (
            <li key={term.id}>
              <GameButton
                label={`${term.name} · ${term.costText}`}
                tooltip={term.refusal ?? term.costText}
                pressed={terms.includes(term.id)}
                disabled={term.refusal !== null}
                testId={`peace-term-${term.id}`}
                onPress={() => setTerms(toggled(terms, term.id))}
              />
            </li>
          ))}
        </ul>
      </section>

      <p className="number">{shown.costText}</p>
      <div className="peace-actions">
        <GameButton
          label={t(UI_TEXT.warOfferPeace)}
          tooltip={[...shown.verdictTooltip, ...(shown.refusal ? [shown.refusal] : [])].join('\n')}
          disabled={shown.refusal !== null}
          testId="peace-offer"
          onPress={() => onOffer(offer)}
        />
        <span className="peace-verdict" data-testid="peace-verdict">
          {shown.verdict}
        </span>
        <GameButton
          label={t(UI_TEXT.warNoTermsPeace)}
          tooltip={shown.noTermsRefusal ?? ''}
          disabled={shown.noTermsRefusal !== null}
          testId="peace-no-terms"
          onPress={() => onOffer({ war, provinces: [], terms: [] })}
        />
      </div>
    </div>
  )
}
