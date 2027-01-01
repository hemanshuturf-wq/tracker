import { useEffect, useState } from 'react';
import {
  X,
  ExternalLink,
  PackageCheck,
  Loader2,
  RefreshCw,
  Download,
  AlertTriangle,
  Copy,
  Check,
} from 'lucide-react';
import { formatBytes } from '../lib/format';

interface UploadApkModalProps {
  onClose: () => void;
}

interface ReleaseAsset {
  id: number;
  name: string;
  size: number;
  download_count: number;
  browser_download_url: string;
  created_at: string;
}

interface GitHubRelease {
  id: number;
  tag_name: string;
  name: string;
  body: string;
  published_at: string;
  html_url: string;
  assets: ReleaseAsset[];
}

const GITHUB_REPO = 'hemanshuturf-wq/tracker';

export function UploadApkModal({ onClose }: UploadApkModalProps) {
  const [release, setRelease] = useState<GitHubRelease | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const fetchLatestRelease = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases/latest`, {
        headers: { Accept: 'application/vnd.github+json' },
      });
      if (!res.ok) {
        throw new Error(`GitHub returned HTTP ${res.status} (${res.statusText})`);
      }
      const data: GitHubRelease = await res.json();
      setRelease(data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to fetch release from GitHub.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchLatestRelease();
  }, []);

  const apkAsset = release?.assets?.find((a) => a.name.endsWith('.apk'));

  const handleCopyApkUrl = () => {
    if (apkAsset?.browser_download_url) {
      void navigator.clipboard.writeText(apkAsset.browser_download_url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="animate-modal-enter relative w-full max-w-xl rounded-2xl border border-slate-800 bg-[#0d1119] shadow-[0_32px_90px_-24px_rgba(0,0,0,0.95)] overflow-hidden my-8">
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4 bg-[#0a0e15]">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-cyan-500/30 bg-cyan-500/10 text-cyan-400">
              <PackageCheck className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-white">APK Release Distribution</h2>
              <p className="font-mono text-[10px] uppercase tracking-wider text-slate-500">
                GitHub Releases · Direct OTA
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-800 hover:text-white transition-colors"
            title="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-12 gap-3 text-slate-400">
              <Loader2 className="h-6 w-6 animate-spin text-cyan-400" />
              <span className="font-mono text-xs">Fetching latest release…</span>
            </div>
          ) : error ? (
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 space-y-3">
              <div className="flex items-start gap-2 text-red-300 text-xs">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
              <button onClick={() => void fetchLatestRelease()} className="btn-secondary text-xs">
                <RefreshCw className="h-3.5 w-3.5" />
                Retry
              </button>
            </div>
          ) : release ? (
            <>
              <div className="rounded-xl border border-slate-800 bg-[#090d14] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="inline-flex items-center rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-emerald-300">
                      Latest · {release.tag_name}
                    </span>
                    <h3 className="mt-2 text-base font-semibold text-white">{release.name}</h3>
                  </div>
                  <button
                    onClick={() => void fetchLatestRelease()}
                    className="rounded-lg border border-slate-800 p-2 text-slate-400 hover:border-cyan-500/40 hover:text-cyan-300"
                    title="Refresh"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                  </button>
                </div>

                {apkAsset && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800/80 bg-[#0d1119] p-3">
                    <div className="min-w-0">
                      <p className="truncate font-mono text-xs text-slate-200">{apkAsset.name}</p>
                      <p className="font-mono text-[10px] text-slate-500">
                        {formatBytes(apkAsset.size)} · {apkAsset.download_count} downloads
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleCopyApkUrl}
                        className="btn-secondary py-1.5 px-2.5 text-xs"
                      >
                        {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                        {copied ? 'Copied' : 'Link'}
                      </button>
                      <a
                        href={apkAsset.browser_download_url}
                        className="btn-primary py-1.5 px-3 text-xs"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Download
                      </a>
                    </div>
                  </div>
                )}

                {release.body && (
                  <pre className="whitespace-pre-wrap rounded-lg border border-slate-800/80 bg-[#0d1119] p-3 font-mono text-[11px] leading-relaxed text-slate-400">
                    {release.body}
                  </pre>
                )}
              </div>

              <div className="flex items-center justify-between pt-1">
                <a
                  href={release.html_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 font-mono text-xs text-cyan-400 hover:text-cyan-300"
                >
                  Open on GitHub
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
                <button onClick={onClose} className="btn-secondary text-xs">
                  Close
                </button>
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
