import { useSocket } from '../context/SocketContext.jsx';
import { formatCountdown, useNow } from '../lib/useNow.js';

export default function InvitationCenter() {
  const { incoming, outgoing, notices, respondInvite, dismissNotice } = useSocket();
  const now = useNow(1000);

  return (
    <div className="comms" aria-live="polite">
      {incoming.map((entry) => (
        <div key={entry.invitation.id} className="comm comm--incoming" role="alertdialog" aria-label="Convite recebido">
          <div className="comm__head">
            <span className="led led--on led--blink" />
            <strong>Transmissão recebida</strong>
            <span className="num muted">{formatCountdown(entry.invitation.expiresAt, now)}</span>
          </div>
          <p className="comm__body">
            <strong>{entry.inviter.username}</strong> convida você para uma batalha.
          </p>
          <div className="comm__actions">
            <button type="button" className="btn btn--solid btn--small" onClick={() => respondInvite(entry, true)}>
              Aceitar
            </button>
            <button type="button" className="btn btn--danger btn--small" onClick={() => respondInvite(entry, false)}>
              Recusar
            </button>
          </div>
        </div>
      ))}

      {outgoing && (
        <div className="comm comm--outgoing">
          <div className="comm__head">
            <span className="led led--on led--blink" />
            <strong>Convite enviado</strong>
            <span className="num muted">{formatCountdown(outgoing.expiresAt, now)}</span>
          </div>
          <p className="comm__body">
            Aguardando resposta de <strong>{outgoing.inviteeName}</strong>…
          </p>
        </div>
      )}

      {notices.map((n) => (
        <button
          key={n.id}
          type="button"
          className="comm comm--notice"
          data-tone={n.tone}
          onClick={() => dismissNotice(n.id)}
        >
          {n.text}
        </button>
      ))}
    </div>
  );
}
