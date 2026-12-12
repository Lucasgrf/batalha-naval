import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useSocket } from '../context/SocketContext.jsx';
import { gamesApi, usersApi } from '../lib/api.js';
import Panel from '../components/Panel.jsx';

function OperatorPanel() {
  const { user } = useAuth();
  const { startBotGame } = useSocket();
  const [busy, setBusy] = useState(false);

  async function onBot() {
    setBusy(true);
    await startBotGame();
    setBusy(false);
  }

  return (
    <Panel title="Operador" meta="Ficha">
      <p className="lobby__callsign">{user?.username}</p>
      <dl className="stats">
        <div>
          <dt>Vitórias</dt>
          <dd className="num">{user?.wins ?? 0}</dd>
        </div>
        <div>
          <dt>Derrotas</dt>
          <dd className="num">{user?.losses ?? 0}</dd>
        </div>
        <div>
          <dt>Empates</dt>
          <dd className="num">{user?.draws ?? 0}</dd>
        </div>
      </dl>
      <button type="button" className="btn btn--block" onClick={onBot} disabled={busy}>
        {busy ? 'Preparando…' : 'Treino contra a CPU'}
      </button>
      <p className="field__hint" style={{ marginTop: 8 }}>
        A CPU posiciona a frota sozinha. Você só posiciona a sua e atira.
      </p>
    </Panel>
  );
}

function ActiveGames() {
  const { connected } = useSocket();
  const [games, setGames] = useState(null);

  useEffect(() => {
    let cancelled = false;
    gamesApi
      .list('?limit=20')
      .then((list) => {
        if (!cancelled) setGames(list.filter((g) => g.status === 'SETUP' || g.status === 'IN_PROGRESS'));
      })
      .catch(() => {
        if (!cancelled) setGames([]);
      });
    return () => {
      cancelled = true;
    };
  }, [connected]);

  if (!games || games.length === 0) return null;

  return (
    <Panel title="Operações em curso" meta={`${games.length}`}>
      <ul className="rows">
        {games.map((g) => (
          <li key={g.id} className="rows__item">
            <span>
              vs <strong>{g.opponent?.username ?? '—'}</strong>
              <small className="faint"> · {g.status === 'SETUP' ? 'posicionamento' : `turno ${g.totalTurns}`}</small>
            </span>
            <Link className="btn btn--small" to={`/game/${g.id}`}>
              Retomar
            </Link>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

function OnlinePanel() {
  const { peers, connected, sendInvite, outgoing } = useSocket();

  return (
    <Panel title="Operadores online" meta={connected ? `${peers.length} disponível(is)` : 'sem conexão'}>
      {peers.length === 0 ? (
        <p className="empty">
          {connected ? 'Nenhum outro operador online. Abra outra aba e registre um segundo usuário.' : 'Conectando ao servidor…'}
        </p>
      ) : (
        <ul className="rows">
          {peers.map((peer) => (
            <li key={peer.id} className="rows__item">
              <span>
                <span className="led led--on" /> <strong>{peer.username}</strong>
              </span>
              <button
                type="button"
                className="btn btn--small"
                onClick={() => sendInvite(peer)}
                disabled={Boolean(outgoing)}
              >
                {outgoing?.inviteeId === peer.id ? 'Aguardando…' : 'Convidar'}
              </button>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function Scoreboard() {
  const { user } = useAuth();
  const [rows, setRows] = useState(null);

  const load = useCallback(() => {
    usersApi
      .scoreboard(10)
      .then(setRows)
      .catch(() => setRows([]));
  }, []);

  // Recarrega quando as estatísticas do usuário mudam (fim de partida).
  useEffect(load, [load, user?.wins, user?.losses, user?.draws]);

  return (
    <Panel title="Placar" meta="Top 10">
      {!rows || rows.length === 0 ? (
        <p className="empty">Nenhuma partida concluída</p>
      ) : (
        <table className="board-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Operador</th>
              <th>V</th>
              <th>E</th>
              <th>D</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.userId} data-me={r.userId === user?.id ? 'true' : undefined}>
                <td className="num">{String(r.rank).padStart(2, '0')}</td>
                <td>{r.username}</td>
                <td className="num">{r.wins}</td>
                <td className="num">{r.draws}</td>
                <td className="num">{r.losses}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Panel>
  );
}

export default function LobbyPage() {
  return (
    <div className="lobby">
      <div className="lobby__col">
        <OperatorPanel />
        <ActiveGames />
      </div>
      <div className="lobby__col">
        <OnlinePanel />
      </div>
      <div className="lobby__col">
        <Scoreboard />
      </div>
    </div>
  );
}
