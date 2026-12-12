import { Link, NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { SocketProvider, useSocket } from '../context/SocketContext.jsx';
import { setBgmMuted, setBgmVolume, setMuted, toggleBgm, useBgm, useMuted } from '../lib/audio.js';
import BlueprintWorkspace from './BlueprintWorkspace.jsx';
import InvitationCenter from './InvitationCenter.jsx';

function Brand() {
  return (
    <Link to="/" className="brand" aria-label="Batalha Naval — início">
      <svg viewBox="0 0 32 32" width="26" height="26" aria-hidden="true">
        <g fill="none" stroke="currentColor" strokeWidth="1.5">
          <circle cx="16" cy="16" r="9" />
          <path d="M16 3v7M16 22v7M3 16h7M22 16h7" />
        </g>
        <circle cx="16" cy="16" r="1.6" fill="#ef4444" />
      </svg>
      <span className="brand__text">
        <strong>Batalha Naval</strong>
        <small>Carta tática</small>
      </span>
    </Link>
  );
}

function TopBar() {
  const { user, logout } = useAuth();
  const { connected } = useSocket();
  const muted = useMuted();
  const bgm = useBgm();

  const currentVol = bgm.muted ? 0 : Math.round(bgm.volume * 100);

  return (
    <header className="topbar">
      <Brand />
      <nav className="topbar__nav" aria-label="Principal">
        <NavLink to="/" end>
          Lobby
        </NavLink>
      </nav>
      <div className="topbar__right">
        <span className="topbar__status" title={connected ? 'Conectado ao servidor' : 'Sem conexão com o servidor'}>
          <span className={`led ${connected ? 'led--on' : 'led--alert led--blink'}`} />
          {connected ? 'Online' : 'Reconectando'}
        </span>
        <span className="topbar__user">
          {user?.username}
          <small className="num">
            {user ? `${user.wins}V · ${user.losses}D · ${user.draws}E` : ''}
          </small>
        </span>
        <div className="topbar__audio" role="group" aria-label="Sinais sonoros e música de fundo">
          <button
            type="button"
            className="btn btn--ghost btn--small"
            onClick={toggleBgm}
            aria-pressed={!bgm.muted}
            title="Ligar/desligar trilha sonora de fundo (Bom Dia & Cia)"
          >
            Trilha: {bgm.muted ? 'Off' : 'On'}
          </button>
          <label className="audio-slider" title={`Volume da trilha: ${currentVol}%`}>
            <span className="audio-slider__label num">{currentVol}%</span>
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={bgm.muted ? 0 : bgm.volume}
              onChange={(e) => {
                const val = parseFloat(e.target.value);
                if (bgm.muted && val > 0) setBgmMuted(false);
                setBgmVolume(val);
              }}
              aria-label="Volume da trilha sonora"
            />
          </label>
          <button
            type="button"
            className="btn btn--ghost btn--small"
            onClick={() => setMuted(!muted)}
            aria-pressed={muted}
            title="Ligar/desligar efeitos sonoros táteis"
          >
            SFX: {muted ? 'Off' : 'On'}
          </button>
        </div>
        <button type="button" className="btn btn--ghost btn--small" onClick={logout}>
          Sair
        </button>
      </div>
    </header>
  );
}

export default function AppLayout() {
  return (
    <SocketProvider>
      <BlueprintWorkspace>
        <TopBar />
        <main className="main">
          <Outlet />
        </main>
        <InvitationCenter />
      </BlueprintWorkspace>
    </SocketProvider>
  );
}
