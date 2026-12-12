import { useEffect, useRef } from 'react';
import { coordLabel, shipLabel } from '../lib/board.js';
import Panel from './Panel.jsx';

const RESULT_TEXT = {
  MISS: 'ÁGUA · RESPINGO',
  HIT: 'ACERTO · SETOR AVARIADO',
  SUNK: 'AFUNDADO',
};

export function describeEntry(entry) {
  if (entry.kind === 'SYS') return { coord: '', text: entry.text };
  const coord = coordLabel(entry.x, entry.y);
  let text = RESULT_TEXT[entry.result] ?? entry.result;
  if (entry.result === 'SUNK' && entry.sunkShip) text += ` · ${shipLabel(entry.sunkShip)}`;
  return { coord, text: `${entry.kind === 'OWN_SHOT' ? 'DISPARO' : 'ALVO ATINGIDO'} · ${text}` };
}

function Meter({ label, value, tone }) {
  const pct = Math.round(value * 100);
  return (
    <div className="meter" data-tone={tone}>
      <div className="meter__head">
        <span>{label}</span>
        <span className="num">{pct}%</span>
      </div>
      <div className="meter__track" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <span className="meter__fill" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export default function TelemetryPanel({ log, myIntegrity, enemyIntegrity, totalTurns }) {
  const listRef = useRef(null);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [log.length]);

  return (
    <Panel title="Telemetria" meta={`Turno ${String(totalTurns).padStart(3, '0')}`}>
      <div className="meters">
        <Meter label="Integridade própria" value={myIntegrity} tone="own" />
        <Meter label="Integridade inimiga" value={enemyIntegrity} tone="enemy" />
      </div>

      <ol className="log" ref={listRef} aria-live="polite" aria-label="Diário de missão">
        {log.length === 0 && <li className="empty">Sem registros</li>}
        {log.map((entry) => {
          const { coord, text } = describeEntry(entry);
          return (
            <li key={entry.id} className="log__row" data-kind={entry.kind} data-result={entry.result}>
              <span className="log__turn num">{entry.turn ? `T${String(entry.turn).padStart(3, '0')}` : '···'}</span>
              <span className="log__coord">{coord}</span>
              <span className="log__text">{text}</span>
            </li>
          );
        })}
      </ol>
    </Panel>
  );
}
