import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import gsap from 'gsap';
import { useAuth } from '../context/AuthContext';
import { Lock, Mail, Eye, EyeOff, AlertCircle, ArrowRight } from 'lucide-react';
import { AmbientSignalCanvas } from '../components/AmbientSignalCanvas';
import { BrandMark } from '../components/BrandMark';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [emailValid, setEmailValid] = useState(false);
  const { user, signIn } = useAuth();
  const navigate = useNavigate();
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (user) navigate('/', { replace: true });
  }, [user, navigate]);

  useEffect(() => {
    setEmailValid(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email));
  }, [email]);

  useEffect(() => {
    const ctx = gsap.context(() => {
      gsap.from('.login-in', {
        y: 10,
        opacity: 0,
        duration: 0.45,
        stagger: 0.05,
        ease: 'power2.out',
        clearProps: 'transform',
      });
    }, rootRef);
    return () => ctx.revert();
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!emailValid || !password) return;
    setError(null);
    setLoading(true);
    try {
      await signIn(email, password);
      navigate('/', { replace: true });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Invalid credentials.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      ref={rootRef}
      className="relative min-h-screen w-full overflow-hidden bg-[#09090b] text-zinc-100"
    >
      <div className="relative z-10 mx-auto grid min-h-screen max-w-[1440px] lg:grid-cols-[1.1fr_0.9fr]">
        {/* Left: Calm monochrome topographic Three.js surface */}
        <div className="relative hidden flex-col justify-between border-r border-zinc-800/80 p-12 lg:flex overflow-hidden">
          <AmbientSignalCanvas
            variant="login"
            className="absolute inset-0 h-full w-full"
          />

          <div className="login-in relative z-10 flex items-center gap-2.5">
            <BrandMark size={28} />
            <span className="text-sm font-semibold tracking-tight text-zinc-100">
              Tracker
            </span>
          </div>

          <div className="relative z-10 max-w-md space-y-4">
            <h1 className="login-in text-4xl font-semibold leading-[1.08] tracking-[-0.03em] text-white">
              Device activity &amp; controls, in one place.
            </h1>
            <p className="login-in text-sm leading-relaxed text-zinc-400">
              Screen time totals, network usage, app restrictions, remote captures,
              and chronological logs for your authorized accounts.
            </p>
          </div>

          <div className="login-in relative z-10 flex items-center justify-between border-t border-zinc-800/80 pt-5 text-xs text-zinc-500">
            <span>Private access</span>
            <span className="font-mono text-[11px]">Firebase Auth</span>
          </div>
        </div>

        {/* Right: Minimal sign-in form */}
        <div className="flex items-center justify-center p-6 sm:p-10">
          <div className="w-full max-w-[340px]">
            <div className="login-in mb-8 flex items-center gap-2.5 lg:hidden">
              <BrandMark size={28} />
              <span className="text-sm font-semibold tracking-tight text-zinc-100">
                Tracker
              </span>
            </div>

            <div className="login-in">
              <h2 className="text-2xl font-semibold tracking-[-0.025em] text-white">
                Sign in
              </h2>
              <p className="mt-1 text-sm text-zinc-400">
                Continue with your account credentials.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="mt-7 space-y-4">
              <div className="login-in">
                <label
                  htmlFor="email"
                  className="mb-1.5 block text-xs font-medium text-zinc-300"
                >
                  Email
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
                  <input
                    id="email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    disabled={loading}
                    required
                    autoComplete="email"
                    className="input-field pl-9 pr-3"
                    placeholder="you@example.com"
                  />
                </div>
              </div>

              <div className="login-in">
                <label
                  htmlFor="password"
                  className="mb-1.5 block text-xs font-medium text-zinc-300"
                >
                  Password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    disabled={loading}
                    required
                    autoComplete="current-password"
                    className="input-field pl-9 pr-9"
                    placeholder="Enter password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-zinc-500 hover:text-zinc-200 transition-colors"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? (
                      <EyeOff className="h-3.5 w-3.5" />
                    ) : (
                      <Eye className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              </div>

              {error && (
                <div className="login-in flex items-start gap-2 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2.5 text-xs text-red-400">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={loading || !emailValid || !password}
                className="login-in btn-primary w-full py-2.5 text-sm font-medium"
              >
                {loading ? (
                  <span>Signing in…</span>
                ) : (
                  <>
                    <span>Sign in</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </>
                )}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
