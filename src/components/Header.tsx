import { useAuth } from '../context/AuthContext';
import { ChevronDown, LogOut, User as UserIcon, UploadCloud } from 'lucide-react';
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
    const handleScroll = () => setScrolled(window.scrollY > 4);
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

  const statusText =
    connectionStatus === 'connected'
      ? partnerName
      : connectionStatus === 'connecting'
        ? 'Syncing'
        : 'Offline';

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 border-b border-zinc-800/80 transition-colors duration-150 ${
        scrolled ? 'bg-[#09090b]/95 backdrop-blur-md' : 'bg-[#09090b]/85 backdrop-blur-sm'
      }`}
      style={{ height: '56px' }}
    >
      <div className="mx-auto flex h-full max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex items-center gap-6 min-w-0">
          <a href="/" className="flex items-center gap-2.5 shrink-0">
            <BrandMark size={26} />
            <span className="text-sm font-semibold tracking-tight text-zinc-100">
              Tracker
            </span>
          </a>

          <nav className="hidden items-center gap-1 md:flex">
            {[
              { label: 'Overview', href: '#overview' },
              { label: 'Usage', href: '#usage' },
              { label: 'Locks', href: '#app-locks' },
              { label: 'Camera', href: '#camera' },
              { label: 'Activity', href: '#activity' },
            ].map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="rounded-md px-2.5 py-1 text-[13px] font-medium text-zinc-400 transition-colors hover:bg-zinc-900 hover:text-zinc-100"
              >
                {item.label}
              </a>
            ))}
          </nav>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="hidden items-center gap-2 text-xs text-zinc-400 sm:flex pr-1">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                connectionStatus === 'connected'
                  ? 'bg-emerald-500'
                  : connectionStatus === 'connecting'
                    ? 'bg-amber-500'
                    : 'bg-red-500'
              }`}
            />
            <span>{statusText}</span>
          </div>

          {onOpenUploadApk && (
            <button
              type="button"
              onClick={onOpenUploadApk}
              className="btn-secondary py-1.5 px-2.5 text-xs"
            >
              <UploadCloud className="h-3.5 w-3.5 text-zinc-400" />
              <span className="hidden sm:inline">Release</span>
            </button>
          )}

          {user && (
            <div className="relative" ref={userMenuRef}>
              <button
                onClick={() => setUserMenuOpen(!userMenuOpen)}
                className="flex items-center gap-2 rounded-md border border-zinc-800 bg-zinc-900/90 py-1 pl-1.5 pr-2 transition-colors hover:border-zinc-700 hover:bg-zinc-800/80"
                aria-expanded={userMenuOpen}
                aria-haspopup="true"
              >
                <div className="flex h-5 w-5 items-center justify-center rounded bg-zinc-800 text-[10px] font-medium text-zinc-200">
                  {user.email?.charAt(0).toUpperCase() || (
                    <UserIcon className="h-3 w-3" />
                  )}
                </div>
                <span className="hidden max-w-[130px] truncate text-xs text-zinc-300 md:inline">
                  {user.email}
                </span>
                <ChevronDown
                  className={`h-3 w-3 text-zinc-500 transition-transform ${
                    userMenuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {userMenuOpen && (
                <div className="animate-panel-in absolute right-0 mt-1.5 w-56 rounded-lg border border-zinc-800 bg-[#111113] p-1 shadow-xl">
                  <div className="border-b border-zinc-800/80 px-2.5 py-2">
                    <p className="text-[11px] text-zinc-500">Signed in as</p>
                    <p className="mt-0.5 truncate text-xs font-medium text-zinc-200">
                      {user.email}
                    </p>
                  </div>

                  {onOpenUploadApk && (
                    <button
                      onClick={() => {
                        setUserMenuOpen(false);
                        onOpenUploadApk();
                      }}
                      className="mt-1 flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs text-zinc-300 hover:bg-zinc-800 hover:text-zinc-100"
                    >
                      <UploadCloud className="h-3.5 w-3.5 text-zinc-400" />
                      <span>Latest APK release</span>
                    </button>
                  )}

                  <button
                    onClick={() => {
                      setUserMenuOpen(false);
                      signOut();
                    }}
                    className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs text-zinc-300 hover:bg-zinc-800 hover:text-red-400"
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
    </header>
  );
}
