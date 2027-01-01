import { useAuth } from '../context/AuthContext';
import {
  ChevronDown,
  LogOut,
  User as UserIcon,
  UploadCloud,
} from 'lucide-react';
import { useState, useEffect, useRef } from 'react';
import { BrandMark } from './BrandMark';

interface HeaderProps {
  partnerName?: string;
  connectionStatus?: 'connected' | 'connecting' | 'error';
  onOpenUploadApk?: () => void;
}

export default function Header({
  partnerName = 'Device',
  connectionStatus = 'connected',
  onOpenUploadApk,
}: HeaderProps) {
  const { user, signOut } = useAuth();
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 8);
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const statusLabel =
    connectionStatus === 'connected'
      ? `LIVE · ${partnerName.toUpperCase()}`
      : connectionStatus === 'connecting'
        ? 'SYNCING'
        : 'OFFLINE';

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 transition-all duration-200 ${
        scrolled
          ? 'border-b border-slate-800/90 bg-[#07090d]/92 shadow-[0_12px_40px_-24px_rgba(0,0,0,0.9)] backdrop-blur-xl'
          : 'border-b border-slate-800/50 bg-[#07090d]/72 backdrop-blur-lg'
      }`}
      style={{ height: '64px' }}
    >
      <div className="mx-auto h-full max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex h-full items-center justify-between gap-4">
          <a href="/" className="group flex items-center gap-2.5 min-w-0">
            <BrandMark
              size={32}
              className="transition-transform duration-200 group-hover:scale-105"
            />
            <div className="leading-tight min-w-0">
              <span className="font-display text-[15px] sm:text-[17px] font-semibold tracking-tight text-white truncate block">
                TRACKER
              </span>
              <span className="hidden font-mono text-[9px] uppercase tracking-[0.2em] text-cyan-400/80 sm:block">
                Command Console
              </span>
            </div>
          </a>

          <nav className="hidden items-center gap-1 md:flex rounded-xl border border-slate-800/70 bg-[#0d1119]/75 p-1">
            {[
              { label: 'Overview', href: '#overview' },
              { label: 'Usage', href: '#usage' },
              { label: 'App Locks', href: '#app-locks' },
              { label: 'Camera', href: '#camera' },
              { label: 'Activity', href: '#activity' },
            ].map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="rounded-lg px-3 py-1 font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-slate-400 transition-colors hover:bg-cyan-500/10 hover:text-cyan-300"
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-2.5">
            {onOpenUploadApk && (
              <button
                type="button"
                onClick={onOpenUploadApk}
                className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-3 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-cyan-300 transition-all hover:border-cyan-400/60 hover:bg-cyan-500/20 active:scale-95"
                title="View latest GitHub APK release"
              >
                <UploadCloud className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Release</span>
              </button>
            )}

            <div className="hidden items-center gap-2 rounded-lg border border-slate-800/80 bg-[#0d1119] px-3 py-1.5 sm:flex">
              <span className="relative flex h-2 w-2">
                {connectionStatus === 'connected' && (
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-50" />
                )}
                <span
                  className={`relative inline-flex h-2 w-2 rounded-full ${
                    connectionStatus === 'connected'
                      ? 'bg-emerald-400'
                      : connectionStatus === 'connecting'
                        ? 'bg-amber-400'
                        : 'bg-red-400'
                  }`}
                />
              </span>
              <span className="font-mono text-[10px] font-medium tracking-[0.12em] text-slate-300">
                {statusLabel}
              </span>
            </div>

            {user && (
              <div className="relative" ref={userMenuRef}>
                <button
                  onClick={() => setUserMenuOpen(!userMenuOpen)}
                  className="flex items-center gap-2 rounded-lg border border-slate-800/80 bg-[#0d1119] py-1.5 pl-1.5 pr-2.5 transition-colors hover:border-slate-700 hover:bg-[#131926]"
                  aria-expanded={userMenuOpen}
                  aria-haspopup="true"
                >
                  <div className="flex h-6 w-6 items-center justify-center rounded-md bg-cyan-500/15 font-mono text-[11px] font-semibold text-cyan-300">
                    {user.email?.charAt(0).toUpperCase() || (
                      <UserIcon className="h-3.5 w-3.5" />
                    )}
                  </div>
                  <div className="hidden text-left md:block">
                    <p className="max-w-[130px] truncate font-mono text-[11px] font-medium text-slate-200">
                      {user.email}
                    </p>
                  </div>
                  <ChevronDown
                    className={`h-3.5 w-3.5 text-slate-500 transition-transform ${
                      userMenuOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {userMenuOpen && (
                  <div className="absolute right-0 mt-2 w-60 animate-slide-down-fade rounded-xl border border-slate-800 bg-[#0d1119]/98 p-1.5 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.9)] backdrop-blur-xl">
                    <div className="mb-1 border-b border-slate-800/80 px-3 py-2.5">
                      <p className="font-mono text-[9px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                        Operator
                      </p>
                      <p className="mt-0.5 truncate font-mono text-xs font-medium text-slate-200">
                        {user.email}
                      </p>
                      <p className="mt-1 flex items-center gap-1.5 font-mono text-[10px] text-emerald-400">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                        Authorized session
                      </p>
                    </div>

                    {onOpenUploadApk && (
                      <button
                        onClick={() => {
                          setUserMenuOpen(false);
                          onOpenUploadApk();
                        }}
                        className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs text-slate-200 transition-colors hover:bg-slate-800/70 hover:text-cyan-300"
                      >
                        <UploadCloud className="h-3.5 w-3.5 text-cyan-400" />
                        <span>Latest APK Release</span>
                      </button>
                    )}

                    <button
                      onClick={() => {
                        setUserMenuOpen(false);
                        signOut();
                      }}
                      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs text-red-400 transition-colors hover:bg-red-500/10"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      <span>Sign out</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
