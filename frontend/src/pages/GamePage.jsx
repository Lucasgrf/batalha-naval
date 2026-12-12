import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useSocket } from '../context/SocketContext.jsx';
import { gamesApi, usersApi } from '../lib/api.js';
import { playShot, sounds } from '../lib/audio.js';
import {
  CELL,
  FLEET,
  cellIndex,
  cellKey,
  deriveOwnCells,
  deriveRadarCells,
  evaluatePlacement,
  fleetIntegrity,
  inBounds,
  placeShip,
  randomFleet,
  removeShip,
  shipAt,
  shipCells,
  toFleetPayload,
} from '../lib/board.js';
import {
  PHASE,
  canFire,
  enemyHitsTaken,
  enemySunk,
  enemySunkTypes,
  gameReducer,
  initialGameState,
  myHitsTaken,
} from '../lib/gameReducer.js';
import { emitAck } from '../lib/socket.js';
import Panel from '../components/Panel.jsx';
import ShipyardDock from '../components/ShipyardDock.jsx';
import TacticalGrid from '../components/TacticalGrid.jsx';
import TelemetryPanel from '../components/TelemetryPanel.jsx';

const nextUnplaced = (ships, fallback = null) => {
  const placed = new Set(ships.map((s) => s.type));
  return FLEET.find((d) => !placed.has(d.type))?.type ?? fallback;
};

const lastKey = (shots) => {
  const last = shots[shots.length - 1];
  return last ? cellKey(last.x, last.y) : null;
};

function phaseBanner(state) {
  switch (state.phase) {
    case PHASE.LOADING:
      return { tone: 'idle', text: 'Sincronizando com o comando…' };
    case PHASE.PLACEMENT:
      return { tone: 'go', text: 'Posicione sua frota e confirme' };
    case PHASE.WAITING:
      return {
        tone: 'idle',
        text: state.opponentReady
          ? 'Frota transmitida · iniciando operação…'
          : 'Frota transmitida · aguardando adversário',
      };
    case PHASE.PLAYER_TURN:
      return { tone: 'go', text: 'Seu turno · selecione uma coordenada no radar' };
    case PHASE.ENEMY_TURN:
      return { tone: 'wait', text: 'Turno inimigo · aguarde o disparo' };
    default:
      return { tone: 'idle', text: 'Operação encerrada' };
  }
}

const OUTCOME_COPY = {
  WIN: { title: 'Vitória', sub: 'Frota inimiga destruída.', subAbandon: 'O adversário abandonou a operação.' },
  LOSS: { title: 'Derrota', sub: 'Sua frota foi destruída.', subAbandon: 'Você abandonou a operação.' },
  DRAW: { title: 'Empate', sub: 'Limite de turnos atingido sem vencedor.', subAbandon: '' },
};

function GameOverOverlay({ over, totalTurns, hitsDealt, hitsTaken, onClose }) {
  const copy = OUTCOME_COPY[over?.outcome] || OUTCOME_COPY.DRAW;
  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label="Fim de partida">
      <div className="overlay__card" data-outcome={over.outcome}>
        <i className="reg reg--tl" />
        <i className="reg reg--tr" />
        <i className="reg reg--bl" />
        <i className="reg reg--br" />
        <span className="tag">Fim de operação</span>
        <h2 className="overlay__title">{copy.title}</h2>
        <p className="muted">{over.abandoned ? copy.subAbandon : copy.sub}</p>
        <dl className="stats">
          <div>
            <dt>Turnos</dt>
            <dd className="num">{totalTurns}</dd>
          </div>
          <div>
            <dt>Acertos</dt>
            <dd className="num">{hitsDealt}</dd>
          </div>
          <div>
            <dt>Danos</dt>
            <dd className="num">{hitsTaken}</dd>
          </div>
        </dl>
        <div className="overlay__actions">
          <button type="button" className="btn btn--ghost" onClick={onClose}>
            Ver tabuleiros
          </button>
          <Link to="/" className="btn btn--solid">
            Voltar ao lobby
          </Link>
        </div>
      </div>
    </div>
  );
}

function GameScreen({ gameId }) {
  const { user, refreshUser } = useAuth();
  const { socket, connected, notify } = useSocket();
  const navigate = useNavigate();

  const [state, dispatch] = useReducer(gameReducer, undefined, () => initialGameState(gameId, user.id));
  const stateRef = useRef(state);
  stateRef.current = state;

  const [loadError, setLoadError] = useState(null);
  const [opponent, setOpponent] = useState(null);
  const [showOver, setShowOver] = useState(true);
  const [confirmAbandon, setConfirmAbandon] = useState(false);
  const [firing, setFiring] = useState(false);
  const firingRef = useRef(false);
  const turnAdvancedRef = useRef(false);

  // Posicionamento
  const [draft, setDraft] = useState([]);
  const [selectedType, setSelectedType] = useState(FLEET[0].type);
  const [vertical, setVertical] = useState(false);
  const [hover, setHover] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const placementRef = useRef({});
  placementRef.current = { draft, selectedType, vertical };

  const me = user.id;
  const placing = state.phase === PHASE.PLACEMENT;

  // ── Sincronização com o servidor (game:reconnect → game:state) ───────────
  const hydrate = useCallback(async () => {
    try {
      const view = await emitAck(socket, 'game:reconnect', { gameId });
      dispatch({ type: 'HYDRATE', view });
      setLoadError(null);
    } catch (err) {
      setLoadError(err.message);
    }
  }, [socket, gameId]);

  useEffect(() => {
    if (socket && connected) hydrate();
  }, [socket, connected, hydrate]);

  // ── Eventos em tempo real ─────────────────────────────────────────────────
  // Os eventos de disparo/turno não trazem gameId; só aceitamos os que
  // envolvem o adversário desta partida (e ignoramos tudo antes da hidratação,
  // pois o snapshot do servidor já inclui o que ocorreu antes dele).
  useEffect(() => {
    if (!socket) return undefined;
    const opp = () => stateRef.current.opponentId;

    const onStart = ({ game, turnUserId }) => {
      if (game?.id === gameId) dispatch({ type: 'START', turnUserId });
    };
    const onOpponentReady = ({ userId }) => {
      if (opp() && userId === opp()) dispatch({ type: 'OPPONENT_READY' });
    };
    const onShot = (payload) => {
      const o = opp();
      if (!o) return;
      const belongs = payload.shooterId === me ? payload.targetUserId === o : payload.shooterId === o && payload.targetUserId === me;
      if (!belongs) return;
      dispatch({ type: 'SHOT_RESULT', payload });
      playShot(payload.result);
    };
    const onTurn = ({ turnUserId }) => {
      const o = opp();
      if (!o || (turnUserId !== me && turnUserId !== o)) return;
      turnAdvancedRef.current = true;
      dispatch({ type: 'TURN', turnUserId });
      if (turnUserId === me) sounds.ping();
    };
    const onOver = (payload) => {
      if (payload.game?.id !== gameId) return;
      turnAdvancedRef.current = true;
      dispatch({ type: 'OVER', payload });
      if (payload.result === 'DRAW') sounds.ping();
      else if (payload.winnerId === me) sounds.win();
      else sounds.lose();
    };
    const onOpponentLeft = ({ userId }) => {
      if (opp() && userId === opp()) dispatch({ type: 'OPPONENT_LEFT' });
    };

    socket.on('game:start', onStart);
    socket.on('game:opponentReady', onOpponentReady);
    socket.on('game:shotResult', onShot);
    socket.on('game:turn', onTurn);
    socket.on('game:over', onOver);
    socket.on('game:opponentLeft', onOpponentLeft);
    return () => {
      socket.off('game:start', onStart);
      socket.off('game:opponentReady', onOpponentReady);
      socket.off('game:shotResult', onShot);
      socket.off('game:turn', onTurn);
      socket.off('game:over', onOver);
      socket.off('game:opponentLeft', onOpponentLeft);
    };
  }, [socket, gameId, me]);

  // ── Dados auxiliares ──────────────────────────────────────────────────────
  useEffect(() => {
    if (!state.opponentId) return;
    let cancelled = false;
    usersApi
      .byId(state.opponentId)
      .then((u) => !cancelled && setOpponent(u))
      .catch(() => !cancelled && setOpponent({ id: state.opponentId, username: 'ADVERSÁRIO' }));
    return () => {
      cancelled = true;
    };
  }, [state.opponentId]);

  // Fim de jogo: revela a frota inimiga (o servidor só envia após o fim) e
  // atualiza vitórias/derrotas do usuário.
  const finishedRef = useRef(false);
  useEffect(() => {
    if (state.phase !== PHASE.GAME_OVER || finishedRef.current) return;
    finishedRef.current = true;
    refreshUser();
    gamesApi
      .state(gameId)
      .then((view) => dispatch({ type: 'REVEAL', ships: view.opponent.ships ?? [] }))
      .catch(() => {});
  }, [state.phase, gameId, refreshUser]);

  // ── Posicionamento da frota ───────────────────────────────────────────────
  useEffect(() => {
    if (!placing) return undefined;
    const onKey = (e) => {
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === 'r' || e.key === 'R' || e.key === ' ') {
        e.preventDefault();
        setVertical((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [placing]);

  const onPlacementClick = useCallback((x, y) => {
    const { draft: ships, selectedType: type, vertical: vert } = placementRef.current;
    const occupant = shipAt(ships, x, y);
    if (occupant) {
      // Pega o casco de volta para reposicionar.
      setDraft(removeShip(ships, occupant.type));
      setSelectedType(occupant.type);
      setVertical(Boolean(occupant.vertical));
      return;
    }
    if (!type) return;
    const def = FLEET.find((d) => d.type === type);
    const next = placeShip(ships, def, x, y, vert);
    if (!next) {
      dispatch({ type: 'LOG', kind: 'SYS', text: `POSIÇÃO INVÁLIDA PARA ${def.label}` });
      return;
    }
    setDraft(next);
    setSelectedType(nextUnplaced(next, type));
  }, []);

  const onPlacementHover = useCallback((x, y) => setHover(x == null ? null : { x, y }), []);

  const onSelectShip = useCallback((type) => {
    const ships = placementRef.current.draft;
    const placed = ships.find((s) => s.type === type);
    if (placed) {
      setDraft(removeShip(ships, type));
      setVertical(Boolean(placed.vertical));
    }
    setSelectedType(type);
  }, []);

  const onRandomFleet = useCallback(() => {
    const ships = randomFleet();
    setDraft(ships);
    setSelectedType(null);
  }, []);

  const onClearFleet = useCallback(() => {
    setDraft([]);
    setSelectedType(FLEET[0].type);
  }, []);

  const onRotate = useCallback(() => setVertical((v) => !v), []);

  const onConfirmFleet = useCallback(async () => {
    setSubmitting(true);
    try {
      const res = await emitAck(socket, 'game:placeFleet', {
        gameId,
        ships: toFleetPayload(placementRef.current.draft),
      });
      dispatch({ type: 'FLEET_SUBMITTED', ships: placementRef.current.draft });
      if (res.status === 'IN_PROGRESS') dispatch({ type: 'START', turnUserId: res.turnUserId });
    } catch (err) {
      notify(err.message.toUpperCase(), 'error');
      if (err.code === 'INVALID_MOVE') hydrate();
    } finally {
      setSubmitting(false);
    }
  }, [socket, gameId, notify, hydrate]);

  const preview = useMemo(() => {
    if (!placing || !hover || !selectedType) return null;
    if (shipAt(draft, hover.x, hover.y)) return null;
    const def = FLEET.find((d) => d.type === selectedType);
    const cells = shipCells(hover.x, hover.y, def.size, vertical);
    const { valid } = evaluatePlacement(draft, cells, selectedType);
    return { cells: cells.filter((c) => inBounds(c.x, c.y)), valid };
  }, [placing, hover, selectedType, vertical, draft]);

  // ── Disparo ───────────────────────────────────────────────────────────────
  const radarCells = useMemo(() => deriveRadarCells(state.myShots, state.enemyShips), [state.myShots, state.enemyShips]);
  const radarCellsRef = useRef(radarCells);
  radarCellsRef.current = radarCells;

  const onFire = useCallback(
    async (x, y) => {
      if (!canFire(stateRef.current) || firingRef.current) return;
      if (radarCellsRef.current[cellIndex(x, y)] !== CELL.EMPTY) return;
      firingRef.current = true;
      setFiring(true);
      turnAdvancedRef.current = false;
      try {
        const res = await emitAck(socket, 'game:fire', { gameId, x, y });
        // Idempotente com o broadcast game:shotResult (o reducer ignora duplicado).
        dispatch({ type: 'SHOT_RESULT', payload: res });
        // Rede de segurança: se o game:turn/game:over não chegar, ressincroniza.
        setTimeout(() => {
          if (!turnAdvancedRef.current && stateRef.current.phase === PHASE.PLAYER_TURN) hydrate();
        }, 2500);
      } catch (err) {
        notify(err.message.toUpperCase(), 'error');
        if (err.code === 'NOT_YOUR_TURN' || err.code === 'GAME_ALREADY_OVER') hydrate();
      } finally {
        firingRef.current = false;
        setFiring(false);
      }
    },
    [socket, gameId, notify, hydrate],
  );

  const onAbandon = useCallback(async () => {
    setConfirmAbandon(false);
    try {
      await emitAck(socket, 'game:abandon', { gameId });
      setTimeout(() => {
        if (stateRef.current.phase !== PHASE.GAME_OVER) hydrate();
      }, 2500);
    } catch (err) {
      notify(err.message.toUpperCase(), 'error');
    }
  }, [socket, gameId, notify, hydrate]);

  // ── Derivados para renderização ───────────────────────────────────────────
  const ownShips = placing ? draft : state.myShips;
  const ownCells = useMemo(
    () => deriveOwnCells(ownShips, placing ? [] : state.shotsOnMe),
    [ownShips, placing, state.shotsOnMe],
  );
  const ownFresh = useMemo(() => lastKey(state.shotsOnMe), [state.shotsOnMe]);
  const radarFresh = useMemo(() => lastKey(state.myShots), [state.myShots]);

  const banner = phaseBanner(state);
  const over = state.over;
  const opponentName = opponent?.username ?? '···';
  const myTurn = state.phase === PHASE.PLAYER_TURN;
  const sunkList = enemySunk(state);

  if (loadError && state.phase === PHASE.LOADING) {
    return (
      <Panel title="Partida indisponível">
        <p className="alert" role="alert">
          {loadError}
        </p>
        <div className="overlay__actions" style={{ marginTop: 14 }}>
          <button type="button" className="btn btn--ghost" onClick={hydrate}>
            Tentar novamente
          </button>
          <button type="button" className="btn" onClick={() => navigate('/')}>
            Voltar ao lobby
          </button>
        </div>
      </Panel>
    );
  }

  return (
    <div className="game">
      <header className="game__bar">
        <div className="game__title">
          <span className="faint">Operação</span> <span className="num">#{gameId.slice(0, 8).toUpperCase()}</span>
          <span className="faint"> · </span>
          <span className="faint">vs</span> <strong>{opponentName}</strong>
        </div>

        <div className="game__phase" data-tone={banner.tone} role="status">
          <span className={`led ${banner.tone === 'go' ? 'led--on led--blink' : banner.tone === 'wait' ? 'led--alert' : ''}`} />
          {banner.text}
        </div>

        <div className="game__actions">
          {state.opponentLeft && !over && <span className="tag tag--crimson">Adversário desconectou</span>}
          {!over &&
            (confirmAbandon ? (
              <>
                <span className="muted">Confirmar abandono?</span>
                <button type="button" className="btn btn--danger btn--small" onClick={onAbandon}>
                  Sim, abandonar
                </button>
                <button type="button" className="btn btn--ghost btn--small" onClick={() => setConfirmAbandon(false)}>
                  Cancelar
                </button>
              </>
            ) : (
              <button
                type="button"
                className="btn btn--danger btn--small"
                onClick={() => setConfirmAbandon(true)}
                disabled={state.phase === PHASE.LOADING}
              >
                Abandonar
              </button>
            ))}
          {over && !showOver && (
            <button type="button" className="btn btn--small" onClick={() => setShowOver(true)}>
              Ver resultado
            </button>
          )}
        </div>
      </header>

      <div className="game__boards">
        <Panel
          title="Frota própria"
          meta={placing ? 'Posicionamento' : 'Defesa'}
          onContextMenu={
            placing && !submitting
              ? (e) => {
                  e.preventDefault();
                  onRotate();
                }
              : undefined
          }
        >
          <TacticalGrid
            mode="own"
            label="Tabuleiro da sua frota"
            cells={ownCells}
            ships={ownShips}
            preview={preview}
            interactive={placing && !submitting}
            canPickup={placing}
            freshKey={ownFresh}
            onCellClick={onPlacementClick}
            onCellHover={onPlacementHover}
          />
        </Panel>

        {placing ? (
          <ShipyardDock
            mode="placement"
            draft={draft}
            selectedType={selectedType}
            vertical={vertical}
            submitting={submitting}
            onSelect={onSelectShip}
            onRotate={onRotate}
            onRandom={onRandomFleet}
            onClear={onClearFleet}
            onConfirm={onConfirmFleet}
          />
        ) : (
          <Panel title="Radar inimigo" meta={myTurn ? 'Armado' : over ? 'Revelado' : 'Em espera'}>
            <TacticalGrid
              mode="radar"
              label="Radar do tabuleiro inimigo"
              cells={radarCells}
              revealed={state.enemyShips}
              interactive={myTurn && !firing}
              armed={myTurn}
              scan={state.phase !== PHASE.GAME_OVER}
              freshKey={radarFresh}
              onCellClick={onFire}
            />
          </Panel>
        )}
      </div>

      <div className="game__info">
        {!placing && state.phase !== PHASE.LOADING && (
          <ShipyardDock
            mode="battle"
            ships={state.myShips}
            shotsOnMe={state.shotsOnMe}
            enemySunkCount={sunkList.length}
            enemySunkTypes={enemySunkTypes(state)}
          />
        )}
        <TelemetryPanel
          log={state.log}
          totalTurns={state.totalTurns}
          myIntegrity={fleetIntegrity(myHitsTaken(state))}
          enemyIntegrity={fleetIntegrity(enemyHitsTaken(state))}
        />
      </div>

      {over && showOver && (
        <GameOverOverlay
          over={over}
          totalTurns={state.totalTurns}
          hitsDealt={enemyHitsTaken(state)}
          hitsTaken={myHitsTaken(state)}
          onClose={() => setShowOver(false)}
        />
      )}
    </div>
  );
}

export default function GamePage() {
  const { gameId } = useParams();
  return <GameScreen key={gameId} gameId={gameId} />;
}
