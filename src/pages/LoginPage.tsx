import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import gsap from 'gsap';
import { useAuth } from '../context/AuthContext';
import {
  Lock,
  Mail,
  Eye,
  EyeOff,
  AlertCircle,
  CheckCircle2,
  ArrowRight,
  Terminal,
  Activity,
  Shield,
} from 'lucide-react';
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
      gsap.from('.login-reveal', {
        y: 18,
        opacity: 0,
        duration: 0.65,
        stagger: 0.07,
        ease: 'power3.out',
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
      setError(
        err instanceof Error
          ? err.message
          : 'Authentication failed. Check your credentials.',
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      ref={rootRef}
      className="relative min-h-screen w-full overflow-hidden bg-[#07090d] text-slate-100 bg-grid-pattern"
    >
      {/* Full-viewport subtle cyan depth glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0"
        style={{
          background:
            'radial-gradient(circle at 22% 50%, rgba(34,211,238,0.09), transparent 45%), radial-gradient(circle at 80% 25%, rgba(16,185,129,0.06), transparent 42%)',
        }}
      />

      <div className="relative z-10 mx-auto grid min-h-screen max-w-7xl lg:grid-cols-[1.15fr_0.85fr]">
        {/* Left: Live Three.js telemetry hero */}
        <div className="relative hidden flex-col justify-between border-r border-slate-800/70 p-12 lg:flex">
          <AmbientSignalCanvas
            variant="login"
            className="absolute inset-0 h-full w-full"
          />

          <div className="login-reveal relative z-10 flex items-center gap-3">
            <BrandMark size={38} />
            <div>
              <p className="font-display text-lg font-semibold tracking-tight text-white">
                TRACKER
              </p>
              <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-cyan-400">
                Telemetry Command
              </p>
            </div>
          </div>

          <div className="relative z-10 max-w-md space-y-6">
            <div className="login-reveal inline-flex items-center gap-2 rounded-full border border-cyan-500/25 bg-cyan-500/10 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.18em] text-cyan-300">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
              Encrypted channel active
            </div>

            <h1 className="login-reveal font-display text-5xl font-semibold leading-[1.03] tracking-tight text-white">
              Real-time control, zero noise.
            </h1>

            <p className="login-reveal text-sm leading-relaxed text-slate-400">
              Monitor app telemetry, enforce live package restrictions, trigger remote
              captures, and inspect device logs from one unified console.
            </p>

            <div className="login-reveal grid grid-cols-3 gap-3 pt-2">
              {[
                { icon: Activity, label: 'Live Sync', value: 'RTDB' },
                { icon: Shield, label: 'App Locks', value: 'Dynamic' },
                { icon: Terminal, label: 'Access', value: '2 Keys' },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-xl border border-slate-800/80 bg-[#0b0f17]/80 p-3 backdrop-blur"
                >
                  <stat.icon className="h-4 w-4 text-cyan-400" />
                  <p className="mt-2 font-mono text-xs font-semibold text-white">
                    {stat.value}
                  </p>
                  <p className="font-mono text-[10px] uppercase tracking-wider text-slate-500">
                    {stat.label}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="login-reveal relative z-10 flex items-center justify-between border-t border-slate-800/70 pt-5 font-mono text-[10px] uppercase tracking-[0.2em] text-slate-500">
            <span>Authorized access only</span>
            <span>TLS · Firestore Rules</span>
          </div>
        </div>

        {/* Right: Auth form */}
        <div className="flex items-center justify-center p-6 sm:p-10 lg:p-14">
          <div className="w-full max-w-sm">
            <div className="login-reveal mb-10 flex items-center gap-3 lg:hidden">
              <BrandMark size={36} />
              <div>
                <p className="font-display text-lg font-semibold tracking-tight text-white">
                  TRACKER
                </p>
                <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-cyan-400">
                  Telemetry Command
                </p>
              </div>
            </div>

            <div className="login-reveal">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.22em] text-cyan-400">
                Authentication
              </p>
              <h2 className="font-display mt-1.5 text-3xl font-semibold tracking-tight text-white">
                Sign in to console
              </h2>
              <p className="mt-1.5 text-sm text-slate-400">
                Enter your authorized operator credentials.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="mt-8 space-y-4">
              <div className="login-reveal">
                <label
                  htmlFor="email"
                  className="mb-1.5 block font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400"
                >
                  Email
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                  <input
                    id="email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    disabled={loading}
                    required
                    autoComplete="email"
                    className="input-field pl-10 pr-10 font-mono text-xs"
                    placeholder="operator@domain.com"
                  />
                  {email && (
                    <span className="absolute right-3.5 top-1/2 -translate-y-1/2">
                      {emailValid ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                      ) : (
                        <AlertCircle className="h-4 w-4 text-red-400" />
                      )}
                    </span>
                  )}
                </div>
              </div>

              <div className="login-reveal">
                <label
                  htmlFor="password"
                  className="mb-1.5 block font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400"
                >
                  Password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    disabled={loading}
                    required
                    autoComplete="current-password"
                    className="input-field pl-10 pr-10 font-mono text-xs"
                    placeholder="••••••••••••"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 text-slate-500 hover:text-slate-200 transition-colors"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              {error && (
                <div className="login-reveal flex items-start gap-2.5 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-300">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={loading || !emailValid || !password}
                className="login-reveal btn-primary mt-2 w-full py-2.5 text-sm font-semibold"
              >
                {loading ? (
                  <span className="font-mono text-xs uppercase tracking-widest">
                    Authenticating...
                  </span>
                ) : (
                  <>
                    <span>Enter Console</span>
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </form>

            <div className="login-reveal mt-8 border-t border-slate-800/70 pt-5 flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.16em] text-slate-500">
              <span>Firebase Auth</span>
              <span className="text-emerald-400/80">Online</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
