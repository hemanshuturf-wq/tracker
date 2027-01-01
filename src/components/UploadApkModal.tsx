import { useEffect, useState } from 'react';
import {
  X,
  ExternalLink,
  Loader2,
  RefreshCw,
  Download,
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
}

interface GitHubRelease {
  tag_name: string;
  name: string;
  body: string;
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
      if (!res.ok) throw new Error(`GitHub returned HTTP ${res.status}`);
      setRelease(await res.json());
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load release.');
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
      window.setTimeout(() => setCopied(false), 1800);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="animate-panel-in relative w-full max-w-lg rounded-xl border border-zinc-800 bg-[#111113] shadow-2xl overflow-hidden my-8">
        <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-4">
          <div>
            <h2 className="text-sm font-semibold text-white">APK release</h2>
            <p className="mt-0.5 text-xs text-zinc-500">Served directly from GitHub Releases</p>
          </div>
          <button
            onClick={onClose}
            className="rounded-md p-1.5 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200"
            title="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[80vh] overflow-y-auto">
          {loading ? (
            <div className="flex items-center justify-center py-10 gap-2 text-xs text-zinc-400">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading release…
            </div>
          ) : error ? (
            <div className="space-y-3">
              <p className="text-xs text-red-400">{error}</p>
              <button onClick={() => void fetchLatestRelease()} className="btn-secondary text-xs">
                <RefreshCw className="h-3.5 w-3.5" />
                Retry
              </button>
            </div>
          ) : release ? (
            <>
              <div className="flex items-baseline justify-between gap-2">
                <div>
                  <h3 className="text-base font-semibold text-white">{release.name}</h3>
                  <p className="mt-0.5 font-mono text-xs text-zinc-500">{release.tag_name}</p>
                </div>
                <button
                  onClick={() => void fetchLatestRelease()}
                  className="rounded-md p-1.5 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200"
                  title="Refresh"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                </button>
              </div>

              {apkAsset && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-zinc-800 bg-[#0c0c0e] p-3.5">
                  <div className="min-w-0">
                    <p className="truncate font-mono text-xs text-zinc-200">{apkAsset.name}</p>
                    <p className="mt-0.5 font-mono text-[11px] text-zinc-500">
                      {formatBytes(apkAsset.size)} · {apkAsset.download_count} downloads
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCopyApkUrl}
                      className="btn-secondary py-1.5 px-2.5 text-xs"
                    >
                      {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      {copied ? 'Copied' : 'Copy link'}
                    </button>
                    <a href={apkAsset.browser_download_url} className="btn-primary py-1.5 px-3 text-xs">
                      <Download className="h-3.5 w-3.5" />
                      Download
                    </a>
                  </div>
                </div>
              )}

              {release.body && (
                <pre className="whitespace-pre-wrap rounded-lg border border-zinc-800 bg-[#0c0c0e] p-3.5 font-mono text-[11px] leading-relaxed text-zinc-400">
                  {release.body}
                </pre>
              )}

              <div className="flex items-center justify-between pt-2 border-t border-zinc-800/80">
                <a
                  href={release.html_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-zinc-100"
                >
                  View on GitHub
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
