import { useAuth } from '../context/AuthContext.jsx';

export default function BlueprintWorkspace({ children }) {
  const { user } = useAuth();
  return (
    <div className="workspace">
      <div className="ruler ruler--top" aria-hidden="true" />
      <div className="ruler ruler--left" aria-hidden="true" />
      {children}
      <div className="title-block" aria-hidden="true">
        <span>Batalha Naval</span>
        <span>Rev 01</span>
        <span>{user ? `Op: ${user.username}` : 'Folha 1/1'}</span>
      </div>
    </div>
  );
}
