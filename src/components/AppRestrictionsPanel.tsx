import { useEffect, useMemo, useState } from 'react';
import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import {
  Check,
  Eye,
  EyeOff,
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
  preventUninstall: false,
  uninstallPassword: '',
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
      hidden: Boolean(rule.hidden),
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
  const [uninstallPwInput, setUninstallPwInput] = useState('');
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
            preventUninstall: Boolean(data.preventUninstall),
            uninstallPassword: typeof data.uninstallPassword === 'string' ? data.uninstallPassword : '',
            rules: data.rules && typeof data.rules === 'object' ? data.rules : {},
            updatedAt: typeof data.updatedAt === 'number' ? data.updatedAt : undefined,
            updatedBy: typeof data.updatedBy === 'string' ? data.updatedBy : undefined,
          };
          setConfig(loaded);
          setPhoneInput(loaded.whatsappNumber);
          setTemplateInput(loaded.messageTemplate);
          setUninstallPwInput(loaded.uninstallPassword ?? '');
        } else {
          setConfig(EMPTY_CONFIG);
          setPhoneInput('');
          setTemplateInput(DEFAULT_TEMPLATE);
          setUninstallPwInput('');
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
        preventUninstall: Boolean(next.preventUninstall),
        uninstallPassword: typeof next.uninstallPassword === 'string' ? next.uninstallPassword : '',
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

  const handleTogglePreventUninstall = () => {
    const nextVal = !config.preventUninstall;
    void persistConfig(
      { ...config, preventUninstall: nextVal },
      nextVal ? 'Uninstall protection enabled' : 'Uninstall protection disabled',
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
        uninstallPassword: uninstallPwInput.trim(),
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
      hidden: Boolean(existing?.hidden),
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

  const handleToggleHidden = (pkg: string, label: string) => {
    const existing = config.rules[pkg];
    const nextHidden = !existing?.hidden;
    const nextRule: AppRestrictionRule = {
      enabled: nextHidden ? true : Boolean(existing?.enabled),
      appLabel: existing?.appLabel || label || pkg,
      redirectToWhatsApp: existing?.redirectToWhatsApp ?? true,
      hidden: nextHidden,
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
      nextHidden ? `Hidden / disabled ${label}` : `Restored ${label}`,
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
      hidden: Boolean(existing?.hidden),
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

  return (
    <section
      id="app-locks"
      className="mt-8 scroll-mt-24 w-full max-w-full min-w-0"
    >
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="font-display text-2xl tracking-tight text-[#1d1b18] flex items-center gap-2">
            App Locks & WhatsApp Redirect
          </h2>
          <p className="text-xs text-[#6e6a63]">
            Toggle any app on {partnerName}&apos;s phone to close it and redirect to your WhatsApp with a dynamic message.
          </p>
        </div>
        {savedNotice && (
          <span className="inline-flex items-center gap-1 rounded-full bg-[#e8f5e9] px-3 py-1 text-xs font-medium text-[#1b5e20]">
            <Check className="h-3.5 w-3.5" />
            {savedNotice}
          </span>
        )}
      </div>

      <div className="surface-card rounded-[22px] border border-[#f0e7eb] bg-white p-4 sm:p-6 shadow-xs space-y-5">
        {error && (
          <div className="rounded-xl border border-[#fecdca] bg-[#fef3f2] px-3.5 py-2.5 text-xs text-[#b42318]">
            {error}
          </div>
        )}

        {/* Top master controls */}
        <div className="grid gap-3 md:grid-cols-2">
          <button
            type="button"
            onClick={handleToggleMaster}
            disabled={saving || loading}
            className={`flex items-center justify-between rounded-2xl border p-4 text-left transition-colors ${
              config.enabled
                ? 'border-[#ff80ab] bg-[#fff0f5]'
                : 'border-[#efede7] bg-[#faf9f7]'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <span
                className={`flex h-10 w-10 items-center justify-center rounded-xl shrink-0 ${
                  config.enabled
                    ? 'bg-[#c2185b] text-white'
                    : 'bg-[#e7e3db] text-[#6e6a63]'
                }`}
              >
                {config.enabled ? <Lock className="h-5 w-5" /> : <Unlock className="h-5 w-5" />}
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#1d1b18]">
                  App locks {config.enabled ? 'active' : 'paused'}
                </p>
                <p className="text-[11px] text-[#6e6a63]">
                  {lockedCount} app{lockedCount === 1 ? '' : 's'} toggled ON
                </p>
              </div>
            </div>
            <span
              className={`inline-flex h-6 w-11 items-center rounded-full p-0.5 transition-colors shrink-0 ${
                config.enabled ? 'bg-[#c2185b] justify-end' : 'bg-[#d0cbc1] justify-start'
              }`}
            >
              <span className="h-5 w-5 rounded-full bg-white shadow-sm" />
            </span>
          </button>

          <button
            type="button"
            onClick={handleToggleAutoSend}
            disabled={saving || loading}
            className={`flex items-center justify-between rounded-2xl border p-4 text-left transition-colors ${
              config.autoSendEnabled
                ? 'border-[#86efac] bg-[#f0fdf4]'
                : 'border-[#efede7] bg-[#faf9f7]'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <span
                className={`flex h-10 w-10 items-center justify-center rounded-xl shrink-0 ${
                  config.autoSendEnabled
                    ? 'bg-[#15803d] text-white'
                    : 'bg-[#e7e3db] text-[#6e6a63]'
                }`}
              >
                {config.autoSendEnabled ? (
                  <ShieldAlert className="h-5 w-5" />
                ) : (
                  <ShieldCheck className="h-5 w-5" />
                )}
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#1d1b18]">
                  Auto-send in WhatsApp
                </p>
                <p className="text-[11px] text-[#6e6a63]">
                  {config.autoSendEnabled
                    ? 'Needs Accessibility ON (turn off in Settings for UPI apps)'
                    : 'Pre-fill only · payment/UPI apps stay unblocked'}
                </p>
              </div>
            </div>
            <span
              className={`inline-flex h-6 w-11 items-center rounded-full p-0.5 transition-colors shrink-0 ${
                config.autoSendEnabled ? 'bg-[#15803d] justify-end' : 'bg-[#d0cbc1] justify-start'
              }`}
            >
              <span className="h-5 w-5 rounded-full bg-white shadow-sm" />
            </span>
          </button>
        </div>

        {/* Dynamic WhatsApp number & message template */}
        <div className="grid gap-3 md:grid-cols-[0.9fr_1.4fr_auto] items-end rounded-2xl border border-[#f2e8ec] bg-[#fff9fb] p-4">
          <label className="block">
            <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[#6e6a63]">
              Target WhatsApp Number
            </span>
            <input
              type="tel"
              value={phoneInput}
              onChange={(e) => setPhoneInput(e.target.value)}
              placeholder="Country code + digits (e.g. 91XXXXXXXXXX)"
              className="w-full rounded-xl border border-[#e7dce1] bg-white px-3 py-2 text-sm text-[#1d1b18] outline-none focus:border-[#c2185b]"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[#6e6a63]">
              Message Template <span className="font-normal lowercase text-[#96918a]">({`{appName}`} auto-fills)</span>
            </span>
            <input
              type="text"
              value={templateInput}
              onChange={(e) => setTemplateInput(e.target.value)}
              placeholder="sorry i opened {appName}"
              className="w-full rounded-xl border border-[#e7dce1] bg-white px-3 py-2 text-sm text-[#1d1b18] outline-none focus:border-[#c2185b]"
            />
          </label>
          <button
            type="button"
            onClick={handleSaveDefaults}
            disabled={saving || loading}
            className="inline-flex h-[38px] items-center justify-center gap-1.5 rounded-xl bg-[#c2185b] px-4 text-sm font-medium text-white transition-colors hover:bg-[#ad1457] disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            Save
          </button>
          <p className="md:col-span-3 text-[11px] text-[#6e6a63]">
            Preview: <span className="font-medium text-[#1d1b18]">&ldquo;{previewText}&rdquo;</span>
          </p>
          {normalizeDigits(phoneInput).length > 0 && normalizeDigits(phoneInput).length <= 10 && (
            <p className="md:col-span-3 text-[11px] font-medium text-[#b54708]">
              Include country code (for example <span className="font-mono">91{normalizeDigits(phoneInput)}</span>) so WhatsApp opens your chat directly instead of showing &ldquo;Send to… Searching…&rdquo;.
            </p>
          )}
        </div>

        {/* Device Owner Uninstall Protection */}
        <div className="grid gap-3 md:grid-cols-[1fr_1fr] items-center rounded-2xl border border-[#efede7] bg-[#faf9f7] p-4">
          <button
            type="button"
            onClick={handleTogglePreventUninstall}
            disabled={saving || loading}
            className="flex items-center justify-between gap-3 text-left"
          >
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#1d1b18]">
                Block app uninstall (Device Owner)
              </p>
              <p className="text-[11px] text-[#6e6a63]">
                {config.preventUninstall
                  ? 'AmiChan cannot be deleted without disabling here or entering password.'
                  : 'Uninstall allowed normally.'}
              </p>
            </div>
            <span
              className={`inline-flex h-6 w-11 items-center rounded-full p-0.5 transition-colors shrink-0 ${
                config.preventUninstall ? 'bg-[#1d1b18] justify-end' : 'bg-[#d0cbc1] justify-start'
              }`}
            >
              <span className="h-5 w-5 rounded-full bg-white shadow-sm" />
            </span>
          </button>

          <label className="block">
            <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[#6e6a63]">
              Admin Uninstall Password
            </span>
            <input
              type="text"
              value={uninstallPwInput}
              onChange={(e) => setUninstallPwInput(e.target.value)}
              placeholder="Set password required to unlock uninstall"
              className="w-full rounded-xl border border-[#e7e3db] bg-white px-3 py-2 text-sm text-[#1d1b18] outline-none focus:border-[#c2185b]"
            />
          </label>
        </div>

        {/* Add custom package + search */}
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#96918a]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search apps or package name..."
              className="w-full rounded-xl border border-[#e7e3db] bg-[#faf9f7] py-2 pl-9 pr-3 text-sm text-[#1d1b18] outline-none focus:border-[#c2185b] focus:bg-white"
            />
          </div>

          <form onSubmit={handleAddCustomPackage} className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={customPkg}
              onChange={(e) => setCustomPkg(e.target.value)}
              placeholder="com.package.name"
              className="w-48 rounded-xl border border-[#e7e3db] bg-white px-3 py-2 text-xs font-mono text-[#1d1b18] outline-none focus:border-[#c2185b]"
            />
            <input
              type="text"
              value={customLabel}
              onChange={(e) => setCustomLabel(e.target.value)}
              placeholder="Label (optional)"
              className="w-36 rounded-xl border border-[#e7e3db] bg-white px-3 py-2 text-xs text-[#1d1b18] outline-none focus:border-[#c2185b]"
            />
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1 rounded-xl border border-[#e7dce1] bg-[#fff0f5] px-3 py-2 text-xs font-semibold text-[#c2185b] transition-colors hover:bg-[#ffe0eb]"
            >
              <Plus className="h-3.5 w-3.5" />
              Lock Package
            </button>
          </form>
        </div>

        {/* Dynamic app rows */}
        <div className="max-h-96 overflow-y-auto divide-y divide-[#f7eef2] rounded-2xl border border-[#f2e8ec]">
          {loading ? (
            <p className="p-5 text-center text-xs text-[#96918a]">Loading app lock rules…</p>
          ) : mergedApps.length === 0 ? (
            <p className="p-5 text-center text-xs text-[#96918a]">
              No synced apps yet. Add any package name above to lock it immediately.
            </p>
          ) : (
            mergedApps.map((item) => {
              const isLocked = Boolean(item.rule?.enabled);
              const isEditing = editingPkg === item.packageName;
              const hasCustomRule = Boolean(config.rules[item.packageName]);
              return (
                <div key={item.packageName} className="px-3.5 py-2.5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <AppIcon
                        packageName={item.packageName}
                        appLabel={item.label}
                        size={34}
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-[#1d1b18]">
                          {item.label}
                        </p>
                        <p className="truncate font-mono text-[11px] text-[#96918a]">
                          {item.packageName}
                        </p>
                        {item.rule?.customMessage && !isEditing && (
                          <p className="truncate text-[11px] text-[#c2185b]">
                            Custom msg: &ldquo;{item.rule.customMessage}&rdquo;
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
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
                        className="rounded-lg p-1.5 text-[#96918a] hover:bg-[#fff0f5] hover:text-[#c2185b]"
                      >
                        <MessageSquare className="h-4 w-4" />
                      </button>

                      {hasCustomRule && (
                        <button
                          type="button"
                          onClick={() => handleRemoveRule(item.packageName)}
                          title="Remove rule"
                          className="rounded-lg p-1.5 text-[#96918a] hover:bg-[#fef3f2] hover:text-[#b42318]"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => handleToggleHidden(item.packageName, item.label)}
                        disabled={saving}
                        title="Hide/Disable app completely from phone (requires Device Owner mode)"
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                          item.rule?.hidden
                            ? 'bg-[#b42318] text-white hover:bg-[#912018]'
                            : 'bg-[#f3f1ec] text-[#6e6a63] hover:bg-[#e7e3db]'
                        }`}
                      >
                        {item.rule?.hidden ? (
                          <>
                            <EyeOff className="h-3.5 w-3.5" />
                            Hidden
                          </>
                        ) : (
                          <>
                            <Eye className="h-3.5 w-3.5" />
                            Visible
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleToggleApp(item.packageName, item.label)}
                        disabled={saving}
                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                          isLocked
                            ? 'bg-[#c2185b] text-white hover:bg-[#ad1457]'
                            : 'bg-[#f3f1ec] text-[#6e6a63] hover:bg-[#e7e3db]'
                        }`}
                      >
                        {isLocked ? (
                          <>
                            <Lock className="h-3.5 w-3.5" />
                            Locked
                          </>
                        ) : (
                          <>
                            <Unlock className="h-3.5 w-3.5" />
                            Allowed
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
                        placeholder={`Leave blank to use "${templateInput || DEFAULT_TEMPLATE}"`}
                        className="flex-1 min-w-[200px] rounded-lg border border-[#e7dce1] bg-white px-2.5 py-1.5 text-xs text-[#1d1b18] outline-none focus:border-[#c2185b]"
                      />
                      <button
                        type="button"
                        onClick={() => handleSaveCustomMessage(item.packageName, item.label)}
                        className="rounded-lg bg-[#c2185b] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#ad1457]"
                      >
                        Save message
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
