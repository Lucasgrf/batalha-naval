import { FLEET, cellKey } from '../lib/board.js';
import Panel from './Panel.jsx';

function Pips({ size, damaged = 0, sunk = false }) {
  return (
    <span className="pips" aria-hidden="true">
      {Array.from({ length: size }, (_, i) => (
        <i key={i} className={`pip${sunk ? ' pip--sunk' : i < damaged ? ' pip--hit' : ''}`} />
      ))}
    </span>
  );
}

export default function ShipyardDock({
  mode,
  // posicionamento
  draft = [],
  selectedType = null,
  vertical = false,
  submitting = false,
  onSelect,
  onRotate,
  onRandom,
  onClear,
  onConfirm,
  // batalha
  ships = [],
  shotsOnMe = [],
  enemySunkCount = 0,
  enemySunkTypes = [],
}) {
  if (mode === 'placement') {
    const placed = new Set(draft.map((s) => s.type));
    const complete = placed.size === FLEET.length;
    return (
      <Panel title="Estaleiro" meta={`${placed.size}/${FLEET.length} posicionados`}>
        <ul className="dock">
          {FLEET.map((def) => {
            const isPlaced = placed.has(def.type);
            const isSelected = selectedType === def.type;
            return (
              <li key={def.type}>
                <button
                  type="button"
                  className="dock__row"
                  data-selected={isSelected ? 'true' : undefined}
                  data-placed={isPlaced ? 'true' : undefined}
                  onClick={() => onSelect(def.type)}
                >
                  <span className="dock__name">{def.label}</span>
                  <Pips size={def.size} />
                  <span className={`tag ${isSelected ? 'tag--cyan' : ''}`}>
                    {isSelected ? 'Selecionado' : isPlaced ? 'Em posição' : 'Pendente'}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>

        <p className="dock__hint">
          Clique em uma coordenada para fixar o casco. Clique em um casco já posicionado para movê-lo.
        </p>

        <div className="dock__actions">
          <button type="button" className="btn btn--ghost btn--small" onClick={onRotate} disabled={!selectedType}>
            Girar [R] · {vertical ? 'Vertical' : 'Horizontal'}
          </button>
          <button type="button" className="btn btn--ghost btn--small" onClick={onRandom} disabled={submitting}>
            Aleatória
          </button>
          <button
            type="button"
            className="btn btn--ghost btn--small"
            onClick={onClear}
            disabled={submitting || draft.length === 0}
          >
            Limpar
          </button>
        </div>
        <button
          type="button"
          className="btn btn--solid btn--block"
          onClick={onConfirm}
          disabled={!complete || submitting}
        >
          {submitting ? 'Transmitindo…' : complete ? 'Confirmar frota' : `Faltam ${FLEET.length - placed.size} navio(s)`}
        </button>
      </Panel>
    );
  }

  const hitKeys = new Set(shotsOnMe.filter((s) => s.result !== 'MISS').map((s) => cellKey(s.x, s.y)));
  const unknownTypes = Math.max(0, enemySunkCount - enemySunkTypes.length);

  return (
    <Panel title="Frota" meta="Integridade dos cascos">
      <h3 className="dock__subtitle">Própria</h3>
      <ul className="dock">
        {FLEET.map((def) => {
          const ship = ships.find((s) => s.type === def.type);
          if (!ship) return null;
          const damaged = ship.positions.filter((p) => hitKeys.has(cellKey(p.x, p.y))).length;
          const sunk = damaged === ship.positions.length;
          return (
            <li key={def.type} className="dock__row dock__row--static">
              <span className="dock__name">{def.label}</span>
              <Pips size={def.size} damaged={damaged} sunk={sunk} />
              <span className={`tag ${sunk ? 'tag--crimson' : damaged ? 'tag--crimson' : 'tag--cyan'}`}>
                {sunk ? 'Afundado' : damaged ? 'Avariado' : 'Operante'}
              </span>
            </li>
          );
        })}
      </ul>

      <h3 className="dock__subtitle">
        Inimiga <span className="faint">· {enemySunkCount}/{FLEET.length} afundados</span>
      </h3>
      <ul className="dock">
        {FLEET.map((def) => {
          const sunk = enemySunkTypes.includes(def.type);
          return (
            <li key={def.type} className="dock__row dock__row--static">
              <span className="dock__name">{def.label}</span>
              <Pips size={def.size} sunk={sunk} />
              <span className={`tag ${sunk ? 'tag--crimson' : ''}`}>{sunk ? 'Afundado' : 'Desconhecido'}</span>
            </li>
          );
        })}
      </ul>
      {unknownTypes > 0 && (
        <p className="dock__hint">
          {unknownTypes} afundamento(s) anterior(es) sem identificação do casco (sessão restaurada).
        </p>
      )}
    </Panel>
  );
}
