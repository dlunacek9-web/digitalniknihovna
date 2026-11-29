import React, { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router';
import { useAuth } from '../lib/AuthContext';
import { useAction } from '../lib/useAsync';
import { createLibrary, leaveLibrary, redeemInvite } from '../services/publicLibraryApi';
import { ConfirmButton, NotConfigured, PageLoading } from './PlainParts';
import PasswordForm from './PasswordForm';
import '../styles/plain.css';

function CreateLibraryForm({ onDone }) {
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const { busy, error, run } = useAction();

  return (
    <form
      className="plain-form"
      onSubmit={(e) => {
        e.preventDefault();
        run(async () => {
          await createLibrary({ name, address, city });
          await onDone();
        });
      }}
    >
      <h2>Založit školní knihovnu</h2>
      <label>
        Název knihovny
        <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={200} />
      </label>
      <label>
        Adresa
        <input value={address} onChange={(e) => setAddress(e.target.value)} maxLength={300} />
      </label>
      <label>
        Město
        <input value={city} onChange={(e) => setCity(e.target.value)} maxLength={100} />
      </label>
      {error && <p className="plain-error" role="alert">{error}</p>}
      <button type="submit" className="plain-btn plain-btn--primary" disabled={busy}>
        {busy ? 'Zakládám…' : 'Založit knihovnu'}
      </button>
    </form>
  );
}

function RedeemInviteForm({ onDone }) {
  const [code, setCode] = useState('');
  const { busy, error, run } = useAction();

  return (
    <form
      className="plain-form"
      onSubmit={(e) => {
        e.preventDefault();
        run(async () => {
          await redeemInvite(code);
          await onDone();
        });
      }}
    >
      <h2>Zadat pozvánkový kód</h2>
      <label>
        Kód od správce knihovny
        <input value={code} onChange={(e) => setCode(e.target.value)} required placeholder="XXXX-XXXX-XXXX" autoComplete="off" />
      </label>
      {error && <p className="plain-error" role="alert">{error}</p>}
      <button type="submit" className="plain-btn" disabled={busy}>
        {busy ? 'Ověřuji…' : 'Uplatnit kód'}
      </button>
    </form>
  );
}

function ProfileForm() {
  const { user, displayName, updateName, updateEmail } = useAuth();
  const [name, setName] = useState(user.user_metadata?.name || '');
  const [email, setEmail] = useState(user.email || '');
  const [message, setMessage] = useState('');
  const { busy, error, run } = useAction();

  return (
    <form
      className="plain-form"
      onSubmit={(e) => {
        e.preventDefault();
        setMessage('');
        run(async () => {
          const notes = [];
          if (name.trim() !== (user.user_metadata?.name || '')) {
            await updateName(name);
            notes.push('Jméno je uloženo.');
          }
          if (email.trim() && email.trim() !== user.email) {
            await updateEmail(email);
            notes.push('Na nový email jsme poslali potvrzovací odkaz. Do potvrzení platí starý.');
          }
          setMessage(notes.join(' ') || `Beze změny (${displayName}).`);
        });
      }}
    >
      <h2>Moje údaje</h2>
      <label>
        Jméno
        <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={100} autoComplete="name" />
      </label>
      <label>
        Email
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
      </label>
      {error && <p className="plain-error" role="alert">{error}</p>}
      {message && <p className="plain-muted" role="status">{message}</p>}
      <button type="submit" className="plain-btn plain-btn--primary" disabled={busy}>
        {busy ? 'Ukládám…' : 'Uložit údaje'}
      </button>
    </form>
  );
}

function DeleteAccount() {
  const { user, deleteAccount } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState('');
  const { busy, error, run } = useAction();
  const matches = confirm.trim().toLowerCase() === (user.email || '').toLowerCase();

  if (!open) {
    return (
      <div className="plain-form">
        <h2>Smazat účet</h2>
        <p className="plain-muted">Účet se nadobro smaže i s tvými chatami, knihami v nich a historií výpůjček. Když máš doma nevrácenou knihu z knihovny, nejdřív ji vrať.</p>
        <button type="button" className="plain-btn plain-btn--danger" onClick={() => setOpen(true)}>
          Smazat účet…
        </button>
      </div>
    );
  }

  return (
    <form
      className="plain-form"
      onSubmit={(e) => {
        e.preventDefault();
        run(async () => {
          await deleteAccount();
          navigate('/', { replace: true });
        });
      }}
    >
      <h2>Smazat účet nadobro</h2>
      <p className="plain-muted">Tohle nejde vrátit. Pro potvrzení napiš svůj email ({user.email}).</p>
      <label>
        Email
        <input value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" />
      </label>
      {error && <p className="plain-error" role="alert">{error}</p>}
      <div className="plain-actions">
        <button type="button" className="plain-btn" disabled={busy} onClick={() => { setOpen(false); setConfirm(''); }}>
          Zrušit
        </button>
        <button type="submit" className="plain-btn plain-btn--danger" disabled={busy || !matches}>
          {busy ? 'Mažu…' : 'Smazat účet nadobro'}
        </button>
      </div>
    </form>
  );
}

export default function AccountPage() {
  const { configured, loading, user, displayName, memberships, membershipsError, refreshMemberships, signOut } = useAuth();
  const navigate = useNavigate();
  const { busy, error, run } = useAction();
  const leave = useAction();
  const [staffOpen, setStaffOpen] = useState(false);

  if (!configured) return <NotConfigured />;
  if (loading) return <PageLoading />;
  if (!user) return <Navigate to="/prihlaseni" replace />;

  const openStaff = async () => {
    await refreshMemberships();
    navigate('/knihovnik');
  };

  return (
    <main className="plain plain--center">
      <section className="plain-card">
        <h1>{displayName}</h1>
        <p className="plain-muted">{user.email}</p>

        {membershipsError && <p className="plain-error" role="alert">{membershipsError}</p>}

        {memberships.length > 0 ? (
          <>
            <h2>Moje knihovny</h2>
            <ul className="plain-rows">
              {memberships.map((m) => (
                <li key={m.library_id}>
                  <span>
                    {m.libraries?.name} ({m.role === 'admin' ? 'správce' : 'zaměstnanec'})
                  </span>
                  <ConfirmButton
                    disabled={leave.busy}
                    confirmLabel="Opravdu odejít?"
                    onConfirm={() =>
                      leave.run(async () => {
                        await leaveLibrary(m.library_id);
                        await refreshMemberships();
                      })
                    }
                  >
                    Odejít z knihovny
                  </ConfirmButton>
                </li>
              ))}
            </ul>
            {leave.error && <p className="plain-error" role="alert">{leave.error}</p>}
            <Link className="plain-btn plain-btn--primary" to="/knihovnik">Do knihovnické části</Link>
          </>
        ) : (
          !membershipsError &&
          (staffOpen ? (
            <>
              <h2>Pro knihovníky</h2>
              <p className="plain-muted">
                Školní knihovnu zakládá jen její správce. Ostatní kolegové dostanou od správce pozvánkový kód.
              </p>
              <div className="plain-columns">
                <CreateLibraryForm onDone={openStaff} />
                <RedeemInviteForm onDone={openStaff} />
              </div>
              <button type="button" className="plain-link" onClick={() => setStaffOpen(false)}>
                Nejsem knihovník, skrýt
              </button>
            </>
          ) : (
            <button type="button" className="plain-link" onClick={() => setStaffOpen(true)}>
              Jsem knihovník: založit knihovnu nebo zadat pozvánkový kód
            </button>
          ))
        )}

        <ProfileForm />
        <PasswordForm />
        <DeleteAccount />

        {error && <p className="plain-error" role="alert">{error}</p>}
        <div className="plain-actions">
          <Link className="plain-btn" to="/">Moje chata</Link>
          <Link className="plain-btn" to="/knihovny">Knihovny</Link>
          <button type="button" className="plain-btn" disabled={busy} onClick={() => run(signOut)}>
            Odhlásit se
          </button>
        </div>
      </section>
    </main>
  );
}
