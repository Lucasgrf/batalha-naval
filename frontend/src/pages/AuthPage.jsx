import { useState } from 'react';
import { Navigate, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { toggleBgm, useBgm } from '../lib/audio.js';
import BlueprintWorkspace from '../components/BlueprintWorkspace.jsx';
import Panel from '../components/Panel.jsx';

export function validateCredentials({ username, password, confirm }, mode) {
  const errors = {};
  const cleanUsername = (username || '').trim();
  if (cleanUsername.length < 3 || cleanUsername.length > 20) {
    errors.username = 'Entre 3 e 20 caracteres.';
  }
  if (!password || password.length < 6) {
    errors.password = 'Mínimo de 6 caracteres.';
  }
  if (mode === 'register' && confirm !== password) {
    errors.confirm = 'As senhas não conferem.';
  }
  return errors;
}

export default function AuthPage({ mode }) {
  const { status, login, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const bgm = useBgm();
  const isRegister = mode === 'register';

  const [form, setForm] = useState({ username: '', password: '', confirm: '' });
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [serverError, setServerError] = useState('');

  if (status === 'authed') {
    return <Navigate to={location.state?.from?.pathname || '/'} replace />;
  }

  const errors = validateCredentials(form, mode);
  const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }));

  async function onSubmit(e) {
    e.preventDefault();
    setTouched(true);
    setServerError('');
    if (Object.keys(errors).length > 0) return;
    setBusy(true);
    try {
      if (isRegister) await register(form.username.trim(), form.password);
      else await login(form.username.trim(), form.password);
      navigate(location.state?.from?.pathname || '/', { replace: true });
    } catch (err) {
      setServerError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <BlueprintWorkspace>
      <main className="auth">
        <div className="auth__sheet">
          <header className="auth__hero">
            <div className="auth__hero-meta">
              <span className="tag tag--cyan">Folha 01 · Escala 1:1</span>
              <button
                type="button"
                className="btn btn--ghost btn--small"
                onClick={toggleBgm}
                aria-pressed={!bgm.muted}
                title="Ligar/desligar trilha sonora de fundo (Bom Dia & Cia)"
              >
                Trilha: {bgm.muted ? 'Off' : 'On'}
              </button>
            </div>
            <h1>
              Batalha
              <br />
              Naval
            </h1>
            <p className="muted">
              Carta tática multijogador em tempo real. Posicione a frota, localize o adversário no radar e afunde
              todos os cascos antes que ele afunde os seus.
            </p>
            <dl className="spec">
              <div>
                <dt>Grade</dt>
                <dd>10 × 10 · A-J / 1-10</dd>
              </div>
              <div>
                <dt>Frota</dt>
                <dd>5 embarcações · 17 setores</dd>
              </div>
              <div>
                <dt>Canal</dt>
                <dd>Socket.IO · JWT</dd>
              </div>
            </dl>
          </header>

          <Panel className="auth__panel">
            <nav className="auth__tabs" aria-label="Acesso">
              <NavLink to="/login">Entrar</NavLink>
              <NavLink to="/register">Registrar</NavLink>
            </nav>

            <form onSubmit={onSubmit} noValidate className="auth__form">
              <label className="field">
                <span className="field__label">Nome de operador</span>
                <input
                  className="field__input"
                  value={form.username}
                  onChange={set('username')}
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck="false"
                  autoComplete="username"
                  autoFocus
                  maxLength={20}
                  placeholder="capitao"
                />
                {touched && errors.username && <span className="field__hint field__error">{errors.username}</span>}
              </label>

              <label className="field">
                <span className="field__label">Senha</span>
                <input
                  className="field__input"
                  type="password"
                  value={form.password}
                  onChange={set('password')}
                  autoComplete={isRegister ? 'new-password' : 'current-password'}
                  placeholder="••••••"
                />
                {touched && errors.password && <span className="field__hint field__error">{errors.password}</span>}
              </label>

              {isRegister && (
                <label className="field">
                  <span className="field__label">Confirmar senha</span>
                  <input
                    className="field__input"
                    type="password"
                    value={form.confirm}
                    onChange={set('confirm')}
                    autoComplete="new-password"
                    placeholder="••••••"
                  />
                  {touched && errors.confirm && <span className="field__hint field__error">{errors.confirm}</span>}
                </label>
              )}

              {serverError && (
                <div className="alert" role="alert">
                  {serverError}
                </div>
              )}

              <button type="submit" className="btn btn--solid btn--block" disabled={busy}>
                {busy ? 'Processando…' : isRegister ? 'Criar conta e entrar' : 'Entrar'}
              </button>
            </form>
          </Panel>
        </div>
      </main>
    </BlueprintWorkspace>
  );
}
