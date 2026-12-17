import type { GameSnapshot } from '../game/types';

interface DestinyUpgradeCardsProps {
  snapshot: GameSnapshot;
  onChoose: (id: string) => void;
}

export function DestinyUpgradeCards({ snapshot, onChoose }: DestinyUpgradeCardsProps) {
  const destiny = snapshot.destiny;
  if (!destiny || destiny.stage !== 'levelClear' || !destiny.cards) return null;
  return (
    <div
      className="ui-overlay ui-overlay--destiny destiny-upgrade-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Choose an upgrade"
    >
      <div className="ui-panel destiny-panel">
        <header className="destiny-panel-head">
          <span className="destiny-eyebrow">{'LEVEL ' + destiny.level + ' CLEARED'}</span>
          <h2 className="destiny-title">CHOOSE AN UPGRADE</h2>
          <p className="destiny-sub">
            One card for this run. Upgrades stack and carry through every level — choose wisely.
          </p>
        </header>
        <div className="destiny-card-grid">
          {destiny.cards.map((card, index) => (
            <button
              key={card.id}
              type="button"
              className="destiny-card"
              onClick={() => onChoose(card.id)}
              aria-label={`${card.name}: ${card.description}`}
            >
              <span className="destiny-card-rune" aria-hidden="true">
                {['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'][index] ?? '✦'}
              </span>
              <strong className="destiny-card-name">{card.name}</strong>
              <span className="destiny-card-desc">{card.description}</span>
              <span className="destiny-card-stack">
                {card.stacks > 0 ? `OWNED ${card.stacks}/${card.maxStacks}` : `STACK 0/${card.maxStacks}`}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
