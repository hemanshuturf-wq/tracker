import { useEffect, useMemo, useState } from 'react';
import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import {
  Check,
  Lock,
  MessageSquare,
  Plus,
  Save,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Unlock,
} from 'lucide-react';
import { db } from '../firebase';
import type { AppRestrictionConfig, AppRestrictionRule, AppUsageEntry } from '../types';
import { useAuth } from '../context/AuthContext';
import AppIcon from './AppIcon';

interface AppRestrictionsPanelProps {
  targetUid: string | null;
  partnerName: string;
  knownApps: AppUsageEntry[];
}

const DEFAULT_TEMPLATE = 'sorry i opened {appName}';

const EMPTY_CONFIG: AppRestrictionConfig = {
  enabled: false,
  whatsappNumber: '',
  messageTemplate: DEFAULT_TEMPLATE,
  autoSendEnabled: false,
  rules: {},
};

function normalizeDigits(raw: string): string {
  return raw.replace(/\D+/g, '');
}

function sanitizeRules(
  rules: Record<string, AppRestrictionRule>,
): Record<string, AppRestrictionRule> {
  const clean: Record<string, AppRestrictionRule> = {};
  for (const [pkg, rule] of Object.entries(rules)) {
    const trimmedPkg = pkg.trim();
    if (!trimmedPkg) continue;
    const entry: AppRestrictionRule = {
      enabled: Boolean(rule.enabled),
      appLabel: rule.appLabel || trimmedPkg,
      redirectToWhatsApp: rule.redirectToWhatsApp ?? true,
    };
    if (typeof rule.customMessage === 'string' && rule.customMessage.trim().length > 0) {
      entry.customMessage = rule.customMessage.trim();
    }
    clean[trimmedPkg] = entry;
  }
  return clean;
}

export function AppRestrictionsPanel({
  targetUid,
  partnerName,
  knownApps,
}: AppRestrictionsPanelProps) {
  const { user } = useAuth();
  const [config, setConfig] = useState<AppRestrictionConfig>(EMPTY_CONFIG);
  const [phoneInput, setPhoneInput] = useState('');
  const [templateInput, setTemplateInput] = useState(DEFAULT_TEMPLATE);
  const [search, setSearch] = useState('');
  const [customPkg, setCustomPkg] = useState('');
  const [customLabel, setCustomLabel] = useState('');
  const [editingPkg, setEditingPkg] = useState<string | null>(null);
  const [customMsgDraft, setCustomMsgDraft] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!targetUid) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    const ref = doc(db, 'app_restrictions', targetUid);
    const unsub = onSnapshot(
      ref,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as Partial<AppRestrictionConfig>;
          const loaded: AppRestrictionConfig = {
            enabled: Boolean(data.enabled),
            whatsappNumber: typeof data.whatsappNumber === 'string' ? data.whatsappNumber : '',
            messageTemplate:
              typeof data.messageTemplate === 'string' && data.messageTemplate.trim()
                ? data.messageTemplate
                : DEFAULT_TEMPLATE,
            autoSendEnabled: Boolean(data.autoSendEnabled),
            rules: data.rules && typeof data.rules === 'object' ? data.rules : {},
            updatedAt: typeof data.updatedAt === 'number' ? data.updatedAt : undefined,
            updatedBy: typeof data.updatedBy === 'string' ? data.updatedBy : undefined,
          };
          setConfig(loaded);
          setPhoneInput(loaded.whatsappNumber);
          setTemplateInput(loaded.messageTemplate);
        } else {
          setConfig(EMPTY_CONFIG);
          setPhoneInput('');
          setTemplateInput(DEFAULT_TEMPLATE);
        }
        setLoading(false);
      },
      (err) => {
        setError(err.message || 'Could not load app restriction rules.');
        setLoading(false);
      },
    );
    return () => unsub();
  }, [targetUid]);

  const persistConfig = async (next: AppRestrictionConfig, notice: string) => {
    if (!targetUid) return;
    setSaving(true);
    setError(null);
    try {
      const payload: AppRestrictionConfig = {
        enabled: Boolean(next.enabled),
        whatsappNumber: typeof next.whatsappNumber === 'string' ? next.whatsappNumber : '',
        messageTemplate: next.messageTemplate?.trim() || DEFAULT_TEMPLATE,
        autoSendEnabled: Boolean(next.autoSendEnabled),
        rules: sanitizeRules(next.rules ?? {}),
        updatedAt: Date.now(),
        updatedBy: user?.uid ?? 'admin',
      };
      await setDoc(doc(db, 'app_restrictions', targetUid), payload);
      setConfig(payload);
      setSavedNotice(notice);
      window.setTimeout(() => setSavedNotice(null), 2200);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save app restrictions.');
    } finally {
      setSaving(false);
    }
  };

  const mergedApps = useMemo(() => {
    const map = new Map<string, { packageName: string; label: string; rule?: AppRestrictionRule }>();
    for (const app of knownApps) {
      if (!app.packageName) continue;
      map.set(app.packageName, {
        packageName: app.packageName,
        label: app.label || app.packageName,
        rule: config.rules[app.packageName],
      });
    }
    for (const [pkg, rule] of Object.entries(config.rules)) {
      if (!map.has(pkg)) {
        map.set(pkg, {
          packageName: pkg,
          label: rule.appLabel || pkg,
          rule,
        });
      }
    }
    const q = search.trim().toLowerCase();
    return Array.from(map.values())
      .filter((item) => {
        if (!q) return true;
        return (
          item.label.toLowerCase().includes(q) ||
          item.packageName.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const aLocked = a.rule?.enabled ? 1 : 0;
        const bLocked = b.rule?.enabled ? 1 : 0;
        if (aLocked !== bLocked) return bLocked - aLocked;
        return a.label.localeCompare(b.label);
      });
  }, [knownApps, config.rules, search]);

  const lockedCount = useMemo(
    () => Object.values(config.rules).filter((r) => r.enabled).length,
    [config.rules],
  );

  const handleToggleMaster = () => {
    void persistConfig(
      { ...config, enabled: !config.enabled },
      !config.enabled ? 'App locks enabled' : 'App locks paused',
    );
  };

  const handleToggleAutoSend = () => {
    void persistConfig(
      { ...config, autoSendEnabled: !config.autoSendEnabled },
      !config.autoSendEnabled ? 'Auto-send enabled' : 'Auto-send disabled (pre-fill only)',
    );
  };

  const handleSaveDefaults = () => {
    const cleanPhone = normalizeDigits(phoneInput);
    const cleanTemplate = templateInput.trim() || DEFAULT_TEMPLATE;
    setPhoneInput(cleanPhone);
    setTemplateInput(cleanTemplate);
    void persistConfig(
      {
        ...config,
        whatsappNumber: cleanPhone,
        messageTemplate: cleanTemplate,
      },
      'WhatsApp redirect settings saved',
    );
  };

  const handleToggleApp = (pkg: string, label: string) => {
    const existing = config.rules[pkg];
    const nextEnabled = !existing?.enabled;
    const nextRule: AppRestrictionRule = {
      enabled: nextEnabled,
      appLabel: existing?.appLabel || label || pkg,
      redirectToWhatsApp: existing?.redirectToWhatsApp ?? true,
    };
    if (existing?.customMessage && existing.customMessage.trim().length > 0) {
      nextRule.customMessage = existing.customMessage.trim();
    }
    const nextRules: Record<string, AppRestrictionRule> = {
      ...config.rules,
      [pkg]: nextRule,
    };
    void persistConfig(
      { ...config, rules: nextRules },
      nextEnabled ? `Locked ${label}` : `Unlocked ${label}`,
    );
  };

  const handleRemoveRule = (pkg: string) => {
    const nextRules = { ...config.rules };
    delete nextRules[pkg];
    void persistConfig({ ...config, rules: nextRules }, 'Removed rule');
  };

  const handleAddCustomPackage = (e: React.FormEvent) => {
    e.preventDefault();
    const pkg = customPkg.trim();
    if (!pkg || !pkg.includes('.')) {
      setError('Enter a valid Android package name (e.g. com.example.app).');
      return;
    }
    const label = customLabel.trim() || pkg;
    const nextRules: Record<string, AppRestrictionRule> = {
      ...config.rules,
      [pkg]: {
        enabled: true,
        appLabel: label,
        redirectToWhatsApp: true,
      },
    };
    setCustomPkg('');
    setCustomLabel('');
    void persistConfig({ ...config, rules: nextRules }, `Locked ${label}`);
  };

  const handleSaveCustomMessage = (pkg: string, label: string) => {
    const existing = config.rules[pkg];
    const nextRule: AppRestrictionRule = {
      enabled: existing?.enabled ?? true,
      appLabel: existing?.appLabel || label || pkg,
      redirectToWhatsApp: existing?.redirectToWhatsApp ?? true,
    };
    const trimmed = customMsgDraft.trim();
    if (trimmed.length > 0) {
      nextRule.customMessage = trimmed;
    }
    const nextRules: Record<string, AppRestrictionRule> = {
      ...config.rules,
      [pkg]: nextRule,
    };
    setEditingPkg(null);
    setCustomMsgDraft('');
    void persistConfig({ ...config, rules: nextRules }, `Updated message for ${label}`);
  };

  if (!targetUid) return null;

  const previewApp = mergedApps[0]?.label || 'App';
  const previewText = (templateInput.trim() || DEFAULT_TEMPLATE).replace(
    /\{appName\}/gi,
    previewApp,
  );
  const phoneDigits = normalizeDigits(phoneInput);

  return (
    <section id="app-locks" className="mt-8 scroll-mt-24 w-full max-w-full min-w-0">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-cyan-400">
            Enforcement Engine
          </p>
          <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
            App Locks &amp; WhatsApp Redirect
          </h2>
          <p className="text-xs text-slate-400">
            Dynamic package rules synced live to {partnerName}&apos;s device.
          </p>
        </div>
        {savedNotice && (
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 font-mono text-[11px] font-medium text-emerald-300">
            <Check className="h-3.5 w-3.5" />
            {savedNotice}
          </span>
        )}
      </div>

      <div className="surface-card p-5 sm:p-6 space-y-5">
        {error && (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 font-mono text-xs text-red-300">
            {error}
          </div>
        )}

        {/* Master toggles */}
        <div className="grid gap-3 md:grid-cols-2">
          <button
            type="button"
            onClick={handleToggleMaster}
            disabled={saving || loading}
            className={`flex items-center justify-between rounded-xl border p-4 text-left transition-all ${
              config.enabled
                ? 'border-red-500/40 bg-red-500/10'
                : 'border-slate-800 bg-[#0a0e15] hover:border-slate-700'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <span
                className={`flex h-9 w-9 items-center justify-center rounded-lg shrink-0 ${
                  config.enabled
                    ? 'bg-red-500/20 text-red-400 border border-red-500/30'
                    : 'bg-slate-800 text-slate-400'
                }`}
              >
                {config.enabled ? <Lock className="h-4 w-4" /> : <Unlock className="h-4 w-4" />}
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-white">
                  App locks {config.enabled ? 'active' : 'paused'}
                </p>
                <p className="font-mono text-[11px] text-slate-400">
                  {lockedCount} package{lockedCount === 1 ? '' : 's'} restricted
                </p>
              </div>
            </div>
            <span
              className={`inline-flex h-6 w-11 items-center rounded-full p-0.5 transition-colors shrink-0 ${
                config.enabled ? 'bg-red-500 justify-end' : 'bg-slate-700 justify-start'
              }`}
            >
              <span className="h-5 w-5 rounded-full bg-white shadow-sm" />
            </span>
          </button>

          <button
            type="button"
            onClick={handleToggleAutoSend}
            disabled={saving || loading}
            className={`flex items-center justify-between rounded-xl border p-4 text-left transition-all ${
              config.autoSendEnabled
                ? 'border-cyan-500/40 bg-cyan-500/10'
                : 'border-slate-800 bg-[#0a0e15] hover:border-slate-700'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <span
                className={`flex h-9 w-9 items-center justify-center rounded-lg shrink-0 ${
                  config.autoSendEnabled
                    ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                    : 'bg-slate-800 text-slate-400'
                }`}
              >
                {config.autoSendEnabled ? (
                  <ShieldAlert className="h-4 w-4" />
                ) : (
                  <ShieldCheck className="h-4 w-4" />
                )}
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-white">
                  Auto-send in WhatsApp
                </p>
                <p className="text-[11px] text-slate-400">
                  {config.autoSendEnabled
                    ? 'Requires Accessibility ON on device'
                    : 'Pre-fill only · payment apps stay unblocked'}
                </p>
              </div>
            </div>
            <span
              className={`inline-flex h-6 w-11 items-center rounded-full p-0.5 transition-colors shrink-0 ${
                config.autoSendEnabled ? 'bg-cyan-500 justify-end' : 'bg-slate-700 justify-start'
              }`}
            >
              <span className="h-5 w-5 rounded-full bg-white shadow-sm" />
            </span>
          </button>
        </div>

        {/* WhatsApp target & template */}
        <div className="grid gap-3 md:grid-cols-[0.9fr_1.4fr_auto] items-end rounded-xl border border-slate-800/90 bg-[#0a0e15] p-4">
          <label className="block">
            <span className="mb-1.5 block font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">
              Target WhatsApp Number
            </span>
            <input
              type="tel"
              value={phoneInput}
              onChange={(e) => setPhoneInput(e.target.value)}
              placeholder="91XXXXXXXXXX"
              className="input-field font-mono text-xs"
            />
          </label>
          <label className="block">
            <span className="mb-1.5 block font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">
              Message Template <span className="font-normal text-slate-500">({`{appName}`})</span>
            </span>
            <input
              type="text"
              value={templateInput}
              onChange={(e) => setTemplateInput(e.target.value)}
              placeholder="sorry i opened {appName}"
              className="input-field text-xs"
            />
          </label>
          <button
            type="button"
            onClick={handleSaveDefaults}
            disabled={saving || loading}
            className="btn-primary h-[40px] px-4"
          >
            <Save className="h-3.5 w-3.5" />
            Save
          </button>
          <p className="md:col-span-3 font-mono text-[11px] text-slate-500">
            PREVIEW: <span className="text-slate-200">&ldquo;{previewText}&rdquo;</span>
          </p>
          {phoneDigits.length > 0 && phoneDigits.length <= 10 && (
            <p className="md:col-span-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 font-mono text-[11px] text-amber-300">
              Include country code (e.g. 91{phoneDigits}) so WhatsApp opens the chat directly instead of &ldquo;Send to… Searching…&rdquo;.
            </p>
          )}
        </div>

        {/* Search + add custom package */}
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter apps or package ID..."
              className="input-field py-2 pl-9 pr-3 text-xs"
            />
          </div>

          <form onSubmit={handleAddCustomPackage} className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={customPkg}
              onChange={(e) => setCustomPkg(e.target.value)}
              placeholder="com.package.name"
              className="input-field w-48 py-2 font-mono text-xs"
            />
            <input
              type="text"
              value={customLabel}
              onChange={(e) => setCustomLabel(e.target.value)}
              placeholder="Label (optional)"
              className="input-field w-36 py-2 text-xs"
            />
            <button
              type="submit"
              disabled={saving}
              className="btn-secondary py-2 font-mono text-[11px] uppercase tracking-wider text-cyan-300 border-cyan-500/30 hover:bg-cyan-500/10"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Lock
            </button>
          </form>
        </div>

        {/* App rows */}
        <div className="max-h-96 overflow-y-auto divide-y divide-slate-800/70 rounded-xl border border-slate-800/80 bg-[#0a0e15]/80">
          {loading ? (
            <p className="p-6 text-center font-mono text-xs text-slate-500">
              Loading restriction rules…
            </p>
          ) : mergedApps.length === 0 ? (
            <p className="p-6 text-center text-xs text-slate-500">
              No synced apps yet. Add any package ID above to lock it immediately.
            </p>
          ) : (
            mergedApps.map((item) => {
              const isLocked = Boolean(item.rule?.enabled);
              const isEditing = editingPkg === item.packageName;
              const hasCustomRule = Boolean(config.rules[item.packageName]);
              return (
                <div
                  key={item.packageName}
                  className="px-4 py-2.5 transition-colors hover:bg-slate-800/35"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <AppIcon
                        packageName={item.packageName}
                        appLabel={item.label}
                        size={32}
                      />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium text-slate-100">
                          {item.label}
                        </p>
                        <p className="truncate font-mono text-[10px] text-slate-500">
                          {item.packageName}
                        </p>
                        {item.rule?.customMessage && !isEditing && (
                          <p className="truncate font-mono text-[10px] text-cyan-400">
                            override: &ldquo;{item.rule.customMessage}&rdquo;
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          if (isEditing) {
                            setEditingPkg(null);
                            setCustomMsgDraft('');
                          } else {
                            setEditingPkg(item.packageName);
                            setCustomMsgDraft(item.rule?.customMessage ?? '');
                          }
                        }}
                        title="Custom message override"
                        className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-800 hover:text-cyan-300"
                      >
                        <MessageSquare className="h-3.5 w-3.5" />
                      </button>

                      {hasCustomRule && (
                        <button
                          type="button"
                          onClick={() => handleRemoveRule(item.packageName)}
                          title="Remove rule"
                          className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-red-500/10 hover:text-red-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => handleToggleApp(item.packageName, item.label)}
                        disabled={saving}
                        className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider transition-all active:scale-95 ${
                          isLocked
                            ? 'border border-red-500/40 bg-red-500/15 text-red-300 hover:bg-red-500/25'
                            : 'border border-slate-700 bg-slate-800/70 text-slate-400 hover:border-slate-600 hover:text-slate-200'
                        }`}
                      >
                        {isLocked ? (
                          <>
                            <Lock className="h-3 w-3" />
                            Locked
                          </>
                        ) : (
                          <>
                            <Unlock className="h-3 w-3" />
                            Open
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {isEditing && (
                    <div className="mt-2.5 flex flex-wrap items-center gap-2 pl-11">
                      <input
                        type="text"
                        value={customMsgDraft}
                        onChange={(e) => setCustomMsgDraft(e.target.value)}
                        placeholder={`Default: "${templateInput || DEFAULT_TEMPLATE}"`}
                        className="input-field flex-1 min-w-[200px] py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => handleSaveCustomMessage(item.packageName, item.label)}
                        className="btn-primary py-1.5 px-3 text-xs"
                      >
                        Save
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </section>
  );
}
