import { useEffect, useMemo, useState } from 'react';
import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import {
  Check,
  Lock,
  MessageSquare,
  Plus,
  Search,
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
      !config.autoSendEnabled ? 'Auto-send enabled' : 'Auto-send disabled',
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
      'Settings saved',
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
    <section id="app-locks" className="mt-10 scroll-mt-24 w-full max-w-full min-w-0">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-white">
            App locks
          </h2>
          <p className="mt-0.5 text-xs text-zinc-500">
            Redirect restricted apps on {partnerName}&apos;s device to WhatsApp with a pre-filled message.
          </p>
        </div>
        {savedNotice && (
          <span className="inline-flex items-center gap-1.5 text-xs text-zinc-300">
            <Check className="h-3.5 w-3.5 text-zinc-400" />
            {savedNotice}
          </span>
        )}
      </div>

      <div className="surface-card divide-y divide-zinc-800/80 overflow-hidden">
        {error && (
          <div className="px-5 py-3 text-xs text-red-400 bg-zinc-900/50">
            {error}
          </div>
        )}

        {/* Master switches row */}
        <div className="grid divide-y divide-zinc-800/80 md:grid-cols-2 md:divide-x md:divide-y-0">
          <button
            type="button"
            onClick={handleToggleMaster}
            disabled={saving || loading}
            className="flex items-center justify-between px-5 py-4 text-left transition-colors hover:bg-zinc-900/50"
          >
            <div>
              <p className="text-sm font-medium text-zinc-100">Enable app locks</p>
              <p className="mt-0.5 text-xs text-zinc-500">
                {lockedCount} app{lockedCount === 1 ? '' : 's'} currently locked
              </p>
            </div>
            <span
              className={`inline-flex h-5 w-9 items-center rounded-full p-0.5 transition-colors shrink-0 ${
                config.enabled ? 'bg-zinc-100 justify-end' : 'bg-zinc-700 justify-start'
              }`}
            >
              <span
                className={`h-4 w-4 rounded-full transition-colors ${
                  config.enabled ? 'bg-zinc-950' : 'bg-zinc-400'
                }`}
              />
            </span>
          </button>

          <button
            type="button"
            onClick={handleToggleAutoSend}
            disabled={saving || loading}
            className="flex items-center justify-between px-5 py-4 text-left transition-colors hover:bg-zinc-900/50"
          >
            <div>
              <p className="text-sm font-medium text-zinc-100">Auto-send in WhatsApp</p>
              <p className="mt-0.5 text-xs text-zinc-500">
                {config.autoSendEnabled
                  ? 'Requires Accessibility enabled on device'
                  : 'Pre-fill only · payment apps stay unblocked'}
              </p>
            </div>
            <span
              className={`inline-flex h-5 w-9 items-center rounded-full p-0.5 transition-colors shrink-0 ${
                config.autoSendEnabled ? 'bg-zinc-100 justify-end' : 'bg-zinc-700 justify-start'
              }`}
            >
              <span
                className={`h-4 w-4 rounded-full transition-colors ${
                  config.autoSendEnabled ? 'bg-zinc-950' : 'bg-zinc-400'
                }`}
              />
            </span>
          </button>
        </div>

        {/* WhatsApp configuration */}
        <div className="p-5 space-y-3 bg-[#0d0d0f]">
          <div className="grid gap-3 md:grid-cols-[0.9fr_1.5fr_auto] items-end">
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-zinc-400">
                WhatsApp number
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
              <span className="mb-1.5 block text-xs font-medium text-zinc-400">
                Message template <span className="text-zinc-600">({`{appName}`})</span>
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
              className="btn-primary h-[36px] px-4"
            >
              Save
            </button>
          </div>
          <p className="text-xs text-zinc-500">
            Preview: <span className="text-zinc-300">&ldquo;{previewText}&rdquo;</span>
          </p>
          {phoneDigits.length > 0 && phoneDigits.length <= 10 && (
            <p className="text-xs text-amber-400">
              Include country code (e.g. <span className="font-mono">91{phoneDigits}</span>) so WhatsApp opens your chat directly instead of the search picker.
            </p>
          )}
        </div>

        {/* Search & custom package */}
        <div className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative flex-1 max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter apps or package ID..."
              className="input-field py-1.5 pl-8 pr-3 text-xs"
            />
          </div>

          <form onSubmit={handleAddCustomPackage} className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={customPkg}
              onChange={(e) => setCustomPkg(e.target.value)}
              placeholder="com.package.name"
              className="input-field w-44 py-1.5 font-mono text-xs"
            />
            <input
              type="text"
              value={customLabel}
              onChange={(e) => setCustomLabel(e.target.value)}
              placeholder="Label"
              className="input-field w-32 py-1.5 text-xs"
            />
            <button type="submit" disabled={saving} className="btn-secondary py-1.5 px-3 text-xs">
              <Plus className="h-3.5 w-3.5" />
              Add
            </button>
          </form>
        </div>

        {/* App rows */}
        <div className="max-h-96 overflow-y-auto divide-y divide-zinc-800/60">
          {loading ? (
            <p className="p-6 text-center text-xs text-zinc-500">Loading rules…</p>
          ) : mergedApps.length === 0 ? (
            <p className="p-6 text-center text-xs text-zinc-500">
              No synced apps yet. Add a package ID above to lock it immediately.
            </p>
          ) : (
            mergedApps.map((item) => {
              const isLocked = Boolean(item.rule?.enabled);
              const isEditing = editingPkg === item.packageName;
              const hasCustomRule = Boolean(config.rules[item.packageName]);
              return (
                <div
                  key={item.packageName}
                  className="px-5 py-2.5 transition-colors hover:bg-zinc-900/50"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <AppIcon
                        packageName={item.packageName}
                        appLabel={item.label}
                        size={30}
                      />
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-medium text-zinc-200">
                          {item.label}
                        </p>
                        <p className="truncate font-mono text-[11px] text-zinc-500">
                          {item.packageName}
                        </p>
                        {item.rule?.customMessage && !isEditing && (
                          <p className="truncate text-[11px] text-zinc-400">
                            Message: &ldquo;{item.rule.customMessage}&rdquo;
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
                        title="Custom message"
                        className="rounded-md p-1.5 text-zinc-500 transition-colors hover:bg-zinc-800 hover:text-zinc-200"
                      >
                        <MessageSquare className="h-3.5 w-3.5" />
                      </button>

                      {hasCustomRule && (
                        <button
                          type="button"
                          onClick={() => handleRemoveRule(item.packageName)}
                          title="Remove rule"
                          className="rounded-md p-1.5 text-zinc-500 transition-colors hover:bg-zinc-800 hover:text-red-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => handleToggleApp(item.packageName, item.label)}
                        disabled={saving}
                        className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                          isLocked
                            ? 'border-zinc-200 bg-zinc-100 text-zinc-950 hover:bg-zinc-300'
                            : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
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
                            Lock
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {isEditing && (
                    <div className="mt-2.5 flex flex-wrap items-center gap-2 pl-10">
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
