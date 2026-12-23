import { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { FiUser, FiLock, FiLogIn, FiMapPin, FiShield } from 'react-icons/fi';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import { InstallCard } from '../components/InstallPrompt';

/**
 * Sign-in for field staff. Accepts login ID or mobile (same as the native
 * app). The install card appears here too — this is the first screen staff
 * see, and the natural moment to offer "save to home screen".
 */
export default function LoginScreen() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (!identifier.trim() || !password) {
      toast.error('Enter your login ID and password');
      return;
    }
    setBusy(true);
    try {
      const trimmed = identifier.trim();
      const credentials = /^\d{6,}$/.test(trimmed)
        ? { mobile: trimmed, password }
        : { loginId: trimmed, password };
      const user = await login(credentials);
      toast.success(`Welcome, ${user.name?.split(' ')[0] || 'there'}`);
      navigate(location.state?.from?.pathname || '/', { replace: true });
    } catch (err) {
      toast.error(err.response?.data?.message || 'Login failed — check your details');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-navy-900">
      {/* Decorative background — static gradients, motion kept to the card */}
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        <div className="absolute -left-24 -top-24 h-72 w-72 rounded-full bg-navy-600/40 blur-3xl" />
        <div className="absolute -bottom-32 -right-20 h-80 w-80 rounded-full bg-saffron-600/20 blur-3xl" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(30,58,95,0.35),transparent_55%)]" />
      </div>

      <main id="main-content" className="relative mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-5 py-10">
        <div className="mb-8 text-center animate-fade-up">
          <span className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-saffron-500 text-2xl font-black text-white shadow-xl shadow-saffron-600/30">
            MS
          </span>
          <h1 className="text-2xl font-extrabold tracking-tight text-white">Mela Seva Staff</h1>
          <p className="mt-1.5 text-sm text-white/60">
            Field queue, stage logs & asset tagging — on your phone
          </p>
        </div>

        <form onSubmit={submit} className="card space-y-4 p-6 animate-fade-up" style={{ animationDelay: '80ms' }}>
          <label className="block">
            <span className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-500">
              Login ID or mobile
            </span>
            <span className="relative block">
              <FiUser className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={17} aria-hidden="true" />
              <input
                className="field pl-10"
                autoComplete="username"
                inputMode="text"
                placeholder="e.g. rahul.verma"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                required
              />
            </span>
          </label>

          <label className="block">
            <span className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-500">Password</span>
            <span className="relative block">
              <FiLock className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={17} aria-hidden="true" />
              <input
                className="field pl-10"
                type="password"
                autoComplete="current-password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </span>
          </label>

          <button type="submit" className="btn-primary w-full py-3.5" disabled={busy}>
            {busy ? (
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" aria-hidden="true" />
            ) : (
              <FiLogIn size={17} aria-hidden="true" />
            )}
            {busy ? 'Signing in…' : 'Sign in'}
          </button>
        </form>

        <div className="mt-5 animate-fade-up" style={{ animationDelay: '140ms' }}>
          <InstallCard />
        </div>

        <ul className="mt-6 flex items-center justify-center gap-5 text-[11px] font-medium text-white/40 animate-fade-up" style={{ animationDelay: '200ms' }}>
          <li className="flex items-center gap-1.5"><FiMapPin size={13} aria-hidden="true" /> Geo-stamped proof</li>
          <li className="flex items-center gap-1.5"><FiShield size={13} aria-hidden="true" /> Works offline</li>
        </ul>
      </main>
    </div>
  );
}
