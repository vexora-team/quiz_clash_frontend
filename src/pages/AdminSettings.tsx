import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Bell,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleDollarSign,
  Cpu,
  CreditCard,
  Download,
  Eye,
  EyeOff,
  FileText,
  Globe,
  HelpCircle,
  KeyRound,
  LayoutDashboard,
  Lock,
  LogOut,
  Mail,
  Menu,
  Moon,
  RefreshCw,
  RotateCcw,
  Save,
  Server,
  Settings,
  Shield,
  ShieldCheck,
  Sliders,
  Sparkles,
  Sun,
  Target,
  UserCheck,
  Users,
  X
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { UserAvatar } from '../components/common';
import { RollingNumber } from '../components/admin/AdminMotion';
import { adminPopStyle } from '../components/admin/adminMotionStyles';
import * as api from '../services/api';
import type { ApiAdminCoinPackage, ApiAdminStats, UserProfile } from '../types/quiz';

type AdminNavSection = 'dashboard' | 'users' | 'payments' | 'quizzes' | 'analytics' | 'settings';
type SettingsSectionId =
  | 'general'
  | 'quiz_engine'
  | 'billing'
  | 'security'
  | 'notifications'
  | 'admin_profile';

type EmailProvider = 'brevo' | 'smtp' | 'console';
type SameSiteMode = 'lax' | 'strict' | 'none';
type RuntimeEnvironment = 'development' | 'staging' | 'production';
type AllowedExtension = '.pdf' | '.docx' | '.txt' | '.csv';

interface AdminPlatformConfig {
  // General & Platform
  platformName: string;
  supportEmail: string;
  appBaseUrl: string;
  environment: RuntimeEnvironment;
  allowRegistration: boolean;
  requireEmailVerification: boolean;
  maintenanceMode: boolean;
  maintenanceBanner: string;

  // AI & Quiz Engine (matches app/core/config.py)
  maxUploadSizeMb: number;
  allowedFileTypes: AllowedExtension[];
  defaultQuestionsPerQuiz: number;
  minDefinitionsForGeneration: number;
  pdfFontName: 'Helvetica' | 'Times-Roman' | 'Courier';
  llmEnabled: boolean;
  llmModel: string;
  llmMaxTokens: number;
  llmMaxInputChars: number;
  llmTimeoutSeconds: number;
  llmMaxKeywords: number;
  llmRateLimitRequests: number;
  llmRateLimitWindowSeconds: number;

  // Coins & Plans
  welcomeBonusCoins: number;
  aiQuizCoinCost: number;
  ruleBasedQuizCoinCost: number;
  exportCoinCost: number;

  // Security & Auth (matches app/core/config.py & production.py)
  accessTokenExpireMinutes: number;
  refreshTokenExpireDays: number;
  emailTokenExpireHours: number;
  passwordResetExpireHours: number;
  cookieSecure: boolean;
  cookieSameSite: SameSiteMode;
  authRateLimitRequests: number;
  authRateLimitWindowSeconds: number;
  enforceStrongAdminPasswords: boolean;

  // Email & Notifications
  emailProvider: EmailProvider;
  emailFromName: string;
  emailFromAddress: string;
  smtpHost: string;
  smtpPort: number;
  smtpUseTls: boolean;
  alertOnAdminPromotion: boolean;
  alertOnUserSuspension: boolean;
  alertOnLlmSpike: boolean;
  dailyAdminDigest: boolean;

  // Console Preferences
  compactSidebarDefault: boolean;
  showHealthBanner: boolean;
}

const STORAGE_KEY = 'qc_admin_platform_settings_v1';

const DEFAULT_ADMIN_CONFIG: AdminPlatformConfig = {
  platformName: 'QuizClash',
  supportEmail: 'support@quizclash.app',
  appBaseUrl: 'http://localhost:5173',
  environment: 'development',
  allowRegistration: true,
  requireEmailVerification: true,
  maintenanceMode: false,
  maintenanceBanner: 'QuizClash is undergoing brief scheduled maintenance. Please check back in a few minutes.',

  maxUploadSizeMb: 10,
  allowedFileTypes: ['.pdf', '.docx', '.txt', '.csv'],
  defaultQuestionsPerQuiz: 10,
  minDefinitionsForGeneration: 8,
  pdfFontName: 'Helvetica',
  llmEnabled: true,
  llmModel: 'gemini-3.5-flash-lite',
  llmMaxTokens: 4096,
  llmMaxInputChars: 20000,
  llmTimeoutSeconds: 30,
  llmMaxKeywords: 6,
  llmRateLimitRequests: 5,
  llmRateLimitWindowSeconds: 60,

  welcomeBonusCoins: 100,
  aiQuizCoinCost: 15,
  ruleBasedQuizCoinCost: 0,
  exportCoinCost: 0,

  accessTokenExpireMinutes: 15,
  refreshTokenExpireDays: 7,
  emailTokenExpireHours: 24,
  passwordResetExpireHours: 1,
  cookieSecure: false,
  cookieSameSite: 'lax',
  authRateLimitRequests: 10,
  authRateLimitWindowSeconds: 60,
  enforceStrongAdminPasswords: true,

  emailProvider: 'console',
  emailFromName: 'QuizClash',
  emailFromAddress: 'no-reply@quizclash.local',
  smtpHost: 'smtp.mailprovider.com',
  smtpPort: 587,
  smtpUseTls: true,
  alertOnAdminPromotion: true,
  alertOnUserSuspension: true,
  alertOnLlmSpike: true,
  dailyAdminDigest: false,

  compactSidebarDefault: false,
  showHealthBanner: true
};

const ADMIN_NAV_ITEMS: {
  id: AdminNavSection;
  label: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
}[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'users', label: 'Users', icon: Users },
  { id: 'payments', label: 'Payments', icon: CreditCard },
  { id: 'quizzes', label: 'Quizzes', icon: Target },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: Settings }
];

const SETTINGS_TABS: {
  id: SettingsSectionId;
  label: string;
  subtitle: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
}[] = [
  {
    id: 'general',
    label: 'General & Platform',
    subtitle: 'Identity, access & maintenance',
    icon: Globe
  },
  {
    id: 'quiz_engine',
    label: 'AI & Quiz Engine',
    subtitle: 'File limits, Gemini LLM & exports',
    icon: Cpu
  },
  {
    id: 'billing',
    label: 'Coins & Plans',
    subtitle: 'Coin costs & Pro / Plus / Ultra',
    icon: CircleDollarSign
  },
  {
    id: 'security',
    label: 'Security & Auth',
    subtitle: 'Tokens, rate limits & password',
    icon: Shield
  },
  {
    id: 'notifications',
    label: 'Email & Alerts',
    subtitle: 'Brevo / SMTP & admin triggers',
    icon: Bell
  },
  {
    id: 'admin_profile',
    label: 'Admin Profile',
    subtitle: 'Your identity, theme & backup',
    icon: Sliders
  }
];

const ALL_FILE_EXTENSIONS: { ext: AllowedExtension; label: string; desc: string }[] = [
  { ext: '.pdf', label: 'PDF', desc: 'Lecture slides & textbooks' },
  { ext: '.docx', label: 'DOCX', desc: 'Word study guides' },
  { ext: '.txt', label: 'TXT', desc: 'Plain notes & outlines' },
  { ext: '.csv', label: 'CSV', desc: 'Term / definition tables' }
];

const LLM_MODELS = [
  { value: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash Lite (Fast & Low Cost)' },
  { value: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash (Balanced)' },
  { value: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro (Highest Quality)' }
];

function loadSavedConfig(): AdminPlatformConfig {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_ADMIN_CONFIG;
    const parsed = JSON.parse(raw) as Partial<AdminPlatformConfig>;
    return {
      ...DEFAULT_ADMIN_CONFIG,
      ...parsed,
      allowedFileTypes:
        Array.isArray(parsed.allowedFileTypes) && parsed.allowedFileTypes.length > 0
          ? parsed.allowedFileTypes
          : DEFAULT_ADMIN_CONFIG.allowedFileTypes
    };
  } catch {
    return DEFAULT_ADMIN_CONFIG;
  }
}

interface SoftSwitchProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  ariaLabel: string;
  isDark: boolean;
  tone?: 'violet' | 'rose';
}

const SoftSwitch: React.FC<SoftSwitchProps> = ({
  checked,
  onChange,
  ariaLabel,
  isDark,
  tone = 'violet'
}) => {
  const activeBg = tone === 'rose' ? 'bg-[#E55365]' : 'bg-[#8370F7]';
  const inactiveBg = isDark ? 'bg-[#2C2F45]' : 'bg-[#E3E2F0]';
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-[#8370F7]/30 ${
        checked ? activeBg : inactiveBg
      }`}
    >
      <span
        className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform duration-200 ${
          checked ? 'translate-x-5' : 'translate-x-0'
        }`}
      />
    </button>
  );
};

export const AdminSettings: React.FC = () => {
  const {
    user,
    logout,
    refreshUser,
    resolvedTheme,
    setTheme,
    uiLanguage,
    getErrorMessage,
    openModal,
    showToast
  } = useApp();
  const navigate = useNavigate();

  const isDark = resolvedTheme === 'dark';

  const [savedConfig, setSavedConfig] = useState<AdminPlatformConfig>(() => loadSavedConfig());
  const [config, setConfig] = useState<AdminPlatformConfig>(() => loadSavedConfig());
  const [activeTab, setActiveTab] = useState<SettingsSectionId>('general');
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(
    () => loadSavedConfig().compactSidebarDefault
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);

  // Live backend diagnostics
  const [healthStatus, setHealthStatus] = useState<'checking' | 'healthy' | 'unreachable'>(
    'checking'
  );
  const [healthService, setHealthService] = useState<string>('quizclash-api');
  const [stats, setStats] = useState<ApiAdminStats | null>(null);
  const [adminRoster, setAdminRoster] = useState<UserProfile[]>([]);
  const [dbPackages, setDbPackages] = useState<ApiAdminCoinPackage[]>([]);
  const [googleOAuthEnabled, setGoogleOAuthEnabled] = useState<boolean | null>(null);
  const [syncingLive, setSyncingLive] = useState<boolean>(true);

  // Live Admin Profile display name state (persisted via PATCH /settings)
  const [adminDisplayNameDraft, setAdminDisplayNameDraft] = useState<string | null>(null);
  const adminDisplayName = adminDisplayNameDraft ?? user?.display_name ?? 'Admin';
  const [savingProfile, setSavingProfile] = useState<boolean>(false);

  // Live Admin Password change state (persisted via POST /auth/change-password)
  const [currentPassword, setCurrentPassword] = useState<string>('');
  const [newPassword, setNewPassword] = useState<string>('');
  const [confirmPassword, setConfirmPassword] = useState<string>('');
  const [showCurrentPw, setShowCurrentPw] = useState<boolean>(false);
  const [showNewPw, setShowNewPw] = useState<boolean>(false);
  const [changingPassword, setChangingPassword] = useState<boolean>(false);
  const [passwordError, setPasswordError] = useState<string>('');

  const loadLiveDiagnostics = useCallback(async () => {
    setSyncingLive(true);
    try {
      const [healthRes, statsRes, usersRes, oauthRes, sysCfgRes, pkgRes] = await Promise.allSettled([
        api.checkHealth(),
        api.getAdminStats(uiLanguage),
        api.listAdminUsers(undefined, uiLanguage),
        api.getOAuthProviders(uiLanguage),
        api.getAdminSystemConfig(uiLanguage),
        api.listAdminCoinPackages(uiLanguage)
      ]);

      if (healthRes.status === 'fulfilled') {
        setHealthStatus('healthy');
        setHealthService(healthRes.value.service || 'quizclash-api');
      } else {
        setHealthStatus('unreachable');
      }

      if (statsRes.status === 'fulfilled') {
        setStats(statsRes.value);
      }

      if (usersRes.status === 'fulfilled') {
        setAdminRoster(usersRes.value.filter((u) => u.role === 'admin'));
      }

      if (oauthRes.status === 'fulfilled') {
        setGoogleOAuthEnabled(oauthRes.value.providers.includes('google'));
      } else {
        setGoogleOAuthEnabled(false);
      }

      if (pkgRes.status === 'fulfilled') {
        setDbPackages(pkgRes.value);
      }

      if (sysCfgRes.status === 'fulfilled') {
        const live = sysCfgRes.value;
        const allowedExts = live.allowed_file_types.filter((ext): ext is AllowedExtension =>
          ext === '.pdf' || ext === '.docx' || ext === '.txt' || ext === '.csv'
        );
        const envVal: RuntimeEnvironment =
          live.environment === 'production' || live.environment === 'staging'
            ? live.environment
            : 'development';
        const sameSiteVal: SameSiteMode =
          live.cookie_samesite === 'strict' || live.cookie_samesite === 'none'
            ? live.cookie_samesite
            : 'lax';
        const mailProvider: EmailProvider =
          live.email_provider === 'brevo' || live.email_provider === 'smtp'
            ? live.email_provider
            : 'console';
        const fontVal: AdminPlatformConfig['pdfFontName'] =
          live.pdf_font_name === 'Times-Roman' || live.pdf_font_name === 'Courier'
            ? live.pdf_font_name
            : 'Helvetica';

        setConfig((prev) => {
          const synced: AdminPlatformConfig = {
            ...prev,
            appBaseUrl: live.app_base_url,
            environment: envVal,
            maxUploadSizeMb: live.max_upload_size_mb,
            allowedFileTypes: allowedExts.length > 0 ? allowedExts : prev.allowedFileTypes,
            defaultQuestionsPerQuiz: live.default_questions_per_quiz,
            minDefinitionsForGeneration: live.min_definitions_for_generation,
            pdfFontName: fontVal,
            llmEnabled: live.llm_configured,
            llmModel: live.llm_model,
            llmMaxTokens: live.llm_max_tokens,
            llmMaxInputChars: live.llm_max_input_chars,
            llmTimeoutSeconds: live.llm_timeout_seconds,
            llmMaxKeywords: live.llm_max_keywords,
            llmRateLimitRequests: live.rate_limit_llm_max_requests,
            llmRateLimitWindowSeconds: live.rate_limit_llm_window_seconds,
            accessTokenExpireMinutes: live.access_token_expire_minutes,
            refreshTokenExpireDays: live.refresh_token_expire_days,
            emailTokenExpireHours: live.email_token_expire_hours,
            passwordResetExpireHours: live.password_reset_expire_hours,
            cookieSecure: live.cookie_secure,
            cookieSameSite: sameSiteVal,
            authRateLimitRequests: live.rate_limit_auth_max_requests,
            authRateLimitWindowSeconds: live.rate_limit_auth_window_seconds,
            emailProvider: mailProvider,
            emailFromName: live.email_from_name,
            emailFromAddress: live.email_from_address,
            smtpHost: live.smtp_host || '',
            smtpPort: live.smtp_port,
            smtpUseTls: live.smtp_use_tls
          };
          setSavedConfig(synced);
          return synced;
        });
      }
    } finally {
      setSyncingLive(false);
    }
  }, [uiLanguage]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadLiveDiagnostics();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadLiveDiagnostics]);

  const hasUnsavedChanges = useMemo(
    () => JSON.stringify(config) !== JSON.stringify(savedConfig),
    [config, savedConfig]
  );

  const productionWarnings = useMemo(() => {
    const warnings: string[] = [];
    if (config.environment === 'production' && !config.cookieSecure) {
      warnings.push('COOKIE_SECURE should be enabled in production.');
    }
    if (config.authRateLimitRequests <= 0 || config.authRateLimitWindowSeconds <= 0) {
      warnings.push('Auth rate limiting must use positive limits.');
    }
    if (config.allowedFileTypes.length === 0) {
      warnings.push('At least one study file type must be allowed for quiz generation.');
    }
    return warnings;
  }, [config]);

  const updateField = <K extends keyof AdminPlatformConfig>(
    key: K,
    value: AdminPlatformConfig[K]
  ) => {
    setConfig((prev) => ({ ...prev, [key]: value }));
  };

  const toggleFileExtension = (ext: AllowedExtension) => {
    setConfig((prev) => {
      const exists = prev.allowedFileTypes.includes(ext);
      if (exists && prev.allowedFileTypes.length === 1) {
        showToast('At least one file format must stay enabled.', 'warning');
        return prev;
      }
      const next = exists
        ? prev.allowedFileTypes.filter((item) => item !== ext)
        : [...prev.allowedFileTypes, ext];
      return { ...prev, allowedFileTypes: next };
    });
  };

  const handleSavePlatformConfig = () => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
      setSavedConfig(config);
      setSidebarCollapsed(config.compactSidebarDefault);
      showToast('Admin platform settings saved.', 'success');
    } catch {
      showToast('Unable to save settings to browser storage.', 'error');
    }
  };

  const handleDiscardChanges = () => {
    setConfig(savedConfig);
    showToast('Unsaved changes discarded.', 'info');
  };

  const handleResetDefaults = () => {
    openModal({
      title: 'Reset Admin Settings to Defaults?',
      message:
        'This will restore all QuizClash platform, AI engine, coin plan, and notification presets to their factory defaults.',
      confirmLabel: 'Reset defaults',
      onConfirm: () => {
        window.localStorage.removeItem(STORAGE_KEY);
        setConfig(DEFAULT_ADMIN_CONFIG);
        setSavedConfig(DEFAULT_ADMIN_CONFIG);
        showToast('Admin settings restored to defaults.', 'success');
      }
    });
  };

  const handleExportConfigJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      exportedBy: user?.email || 'admin',
      platformConfig: config,
      liveStats: stats
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8'
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'quizclash-admin-settings.json';
    a.click();
    URL.revokeObjectURL(url);
    showToast('Exported admin settings snapshot (JSON).', 'success');
  };

  const handleSaveAdminProfile = async () => {
    const cleaned = adminDisplayName.trim();
    if (!cleaned) {
      showToast('Display name cannot be empty.', 'warning');
      return;
    }
    setSavingProfile(true);
    try {
      await api.updateSettings({ display_name: cleaned }, uiLanguage);
      await refreshUser();
      setAdminDisplayNameDraft(null);
      showToast('Admin display name updated.', 'success');
    } catch (err) {
      showToast(getErrorMessage(err), 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangeAdminPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError('');
    if (newPassword.length < 8) {
      setPasswordError('New password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('New password and confirmation do not match.');
      return;
    }
    setChangingPassword(true);
    try {
      await api.changePassword({
        currentPassword: currentPassword || undefined,
        newPassword,
        language: uiLanguage
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      showToast('Admin password updated successfully.', 'success');
    } catch (err) {
      setPasswordError(getErrorMessage(err));
    } finally {
      setChangingPassword(false);
    }
  };

  const handleSignOut = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  // Soft visual theme tokens (100% consistent with AdminPage.tsx & AdminUser.tsx)
  const sidebarBg = isDark
    ? 'border-[#242636] bg-[#12131D] text-[#E6E8F4]'
    : 'border-[#EAEAF5] bg-[#F6F5FD] text-[#1C1E2E]';
  const surfaceCard = isDark
    ? 'border-[#27293B] bg-[#181A26] text-[#F2F3FA]'
    : 'border-[#ECECF6] bg-white text-[#1C1E2E] shadow-[0_8px_30px_rgba(124,106,245,0.04)]';
  const softInnerBox = isDark
    ? 'border-[#2A2D42] bg-[#131520]'
    : 'border-[#EEEBF9] bg-[#FAF9FF]';
  const mutedText = isDark ? 'text-[#969AB3]' : 'text-[#767A93]';
  const inputClass = `w-full rounded-2xl border px-3.5 py-2.5 text-[13.5px] outline-none transition-all ${
    isDark
      ? 'border-[#2B2E44] bg-[#131520] text-[#F2F3FA] placeholder:text-[#6E728D] focus:border-[#8370F7] focus:ring-2 focus:ring-[#8370F7]/20'
      : 'border-[#E6E5F4] bg-[#FCFBFD] text-[#1C1E2E] placeholder:text-[#989CB3] focus:border-[#8370F7] focus:bg-white focus:ring-2 focus:ring-[#8370F7]/15'
  }`;

  const renderSidebarContent = (isMobile: boolean) => (
    <div className="flex h-full flex-col justify-between px-3.5 py-5">
      <div>
        {/* Brand Row */}
        <div
          className={`mb-7 flex items-center ${
            !isMobile && sidebarCollapsed ? 'justify-center' : 'justify-between px-1.5'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#171825] text-white shadow-sm">
              <Sparkles size={17} aria-hidden="true" />
            </div>
            {(isMobile || !sidebarCollapsed) && (
              <div className="flex flex-col">
                <span className="text-[17px] font-bold leading-none tracking-tight">QuizClash</span>
                <span className={`mt-1 text-[10px] font-medium uppercase tracking-wider ${mutedText}`}>
                  Admin
                </span>
              </div>
            )}
          </div>
          {isMobile && (
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close navigation menu"
              className={`rounded-full p-1.5 transition-colors ${
                isDark ? 'hover:bg-[#232538]' : 'hover:bg-[#EAE8FA]'
              }`}
            >
              <X size={18} />
            </button>
          )}
        </div>

        {/* Nav Links */}
        <nav className="flex flex-col gap-1.5" aria-label="Admin navigation">
          {ADMIN_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = item.id === 'settings';
            return (
              <button
                key={item.id}
                type="button"
                title={!isMobile && sidebarCollapsed ? item.label : undefined}
                aria-current={isActive ? 'page' : undefined}
                onClick={() => {
                  if (item.id === 'dashboard' || item.id === 'analytics') {
                    navigate('/admin');
                    return;
                  }
                  if (item.id === 'users') {
                    navigate('/admin/users');
                    return;
                  }
                  if (item.id === 'payments') {
                    navigate('/admin/payments');
                    return;
                  }
                  if (item.id === 'settings') {
                    if (isMobile) setMobileMenuOpen(false);
                    return;
                  }
                  if (isMobile) setMobileMenuOpen(false);
                }}
                className={`flex w-full items-center gap-3 rounded-full px-3.5 py-2.5 text-[13.5px] font-medium transition-all ${
                  !isMobile && sidebarCollapsed ? 'justify-center px-0' : ''
                } ${
                  isActive
                    ? 'bg-[#8370F7] text-white shadow-[0_6px_18px_rgba(131,112,247,0.34)]'
                    : isDark
                    ? 'text-[#B4B7CE] hover:bg-[#1F2132] hover:text-white'
                    : 'text-[#474B63] hover:bg-[#ECEAFD] hover:text-[#1C1E2E]'
                }`}
              >
                <Icon size={18} className="shrink-0" />
                {(isMobile || !sidebarCollapsed) && <span>{item.label}</span>}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom Links + Theme Pill */}
      <div className="flex flex-col gap-4 pt-6">
        <div className="flex flex-col gap-1">
          <button
            type="button"
            title={!isMobile && sidebarCollapsed ? 'Help' : undefined}
            onClick={() => showToast('QuizClash Admin Settings Console', 'info')}
            className={`flex w-full items-center gap-3 rounded-full px-3.5 py-2.5 text-[13.5px] font-medium transition-colors ${
              !isMobile && sidebarCollapsed ? 'justify-center px-0' : ''
            } ${
              isDark
                ? 'text-[#B4B7CE] hover:bg-[#1F2132] hover:text-white'
                : 'text-[#474B63] hover:bg-[#ECEAFD] hover:text-[#1C1E2E]'
            }`}
          >
            <HelpCircle size={18} className="shrink-0" />
            {(isMobile || !sidebarCollapsed) && <span>Help</span>}
          </button>

          <button
            type="button"
            title={!isMobile && sidebarCollapsed ? 'Log out' : undefined}
            onClick={() => void handleSignOut()}
            className={`flex w-full items-center gap-3 rounded-full px-3.5 py-2.5 text-[13.5px] font-medium transition-colors ${
              !isMobile && sidebarCollapsed ? 'justify-center px-0' : ''
            } ${
              isDark
                ? 'text-[#B4B7CE] hover:bg-[#2C1B24] hover:text-[#FF8C94]'
                : 'text-[#474B63] hover:bg-[#FDECEF] hover:text-[#C8324B]'
            }`}
          >
            <LogOut size={18} className="shrink-0" />
            {(isMobile || !sidebarCollapsed) && <span>Log out</span>}
          </button>
        </div>

        {/* Circular Light / Dark Theme Pill */}
        <div
          className={`flex items-center ${
            !isMobile && sidebarCollapsed ? 'justify-center' : 'px-1.5'
          }`}
        >
          <div
            role="group"
            aria-label="Theme switcher"
            className={`inline-flex items-center gap-1 rounded-full border p-1 ${
              isDark ? 'border-[#2B2D40] bg-[#1B1D2B]' : 'border-[#E6E6F2] bg-white'
            }`}
          >
            <button
              type="button"
              aria-label="Switch to light mode"
              aria-pressed={!isDark}
              onClick={() => setTheme('light')}
              className={`flex h-7 w-7 items-center justify-center rounded-full transition-colors ${
                !isDark
                  ? 'bg-[#8370F7] text-white shadow-sm'
                  : 'text-[#8D91AA] hover:text-white'
              }`}
            >
              <Sun size={14} />
            </button>
            <button
              type="button"
              aria-label="Switch to dark mode"
              aria-pressed={isDark}
              onClick={() => setTheme('dark')}
              className={`flex h-7 w-7 items-center justify-center rounded-full transition-colors ${
                isDark
                  ? 'bg-[#8370F7] text-white shadow-sm'
                  : 'text-[#6E728A] hover:text-[#1C1E2E]'
              }`}
            >
              <Moon size={14} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  const renderSettingRow = (opts: {
    title: string;
    description: string;
    checked: boolean;
    onChange: (next: boolean) => void;
    tone?: 'violet' | 'rose';
    badge?: string;
  }) => (
    <div
      className={`flex items-center justify-between gap-4 rounded-2xl border px-4 py-3.5 transition-colors ${softInnerBox}`}
    >
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-[13.5px] font-semibold">{opts.title}</p>
          {opts.badge && (
            <span
              className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                opts.tone === 'rose'
                  ? isDark
                    ? 'bg-[#3A1E25] text-[#FF8D96]'
                    : 'bg-[#FDECEC] text-[#D13948]'
                  : isDark
                  ? 'bg-[#262146] text-[#B9AEFF]'
                  : 'bg-[#EFEBFF] text-[#6B58E8]'
              }`}
            >
              {opts.badge}
            </span>
          )}
        </div>
        <p className={`mt-0.5 text-[12px] leading-relaxed ${mutedText}`}>{opts.description}</p>
      </div>
      <SoftSwitch
        checked={opts.checked}
        onChange={opts.onChange}
        ariaLabel={opts.title}
        isDark={isDark}
        tone={opts.tone}
      />
    </div>
  );

  return (
    <div
      className={`fixed inset-0 z-[100] flex overflow-hidden transition-colors ${
        isDark ? 'bg-[#10111A] text-[#F2F3FA]' : 'bg-[#FCFCFF] text-[#1C1E2E]'
      }`}
    >
      {/* Desktop Collapsible Sidebar */}
      <aside
        className={`relative hidden shrink-0 border-r transition-all duration-200 lg:block ${sidebarBg} ${
          sidebarCollapsed ? 'w-[78px]' : 'w-[224px]'
        }`}
      >
        {renderSidebarContent(false)}
        <button
          type="button"
          onClick={() => setSidebarCollapsed((c) => !c)}
          aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className={`absolute -right-3.5 top-14 z-20 flex h-7 w-7 items-center justify-center rounded-full border shadow-sm transition-colors ${
            isDark
              ? 'border-[#2D3045] bg-[#1A1C2B] text-[#C6C9DE] hover:text-white'
              : 'border-[#E6E5F4] bg-white text-[#6C7088] hover:text-[#1C1E2E]'
          }`}
        >
          {sidebarCollapsed ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
        </button>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/35 backdrop-blur-[2px]"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className={`relative z-10 h-full w-[250px] border-r shadow-xl ${sidebarBg}`}>
            {renderSidebarContent(true)}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="admin-page-enter flex min-w-0 flex-1 flex-col overflow-hidden">
        <main className="flex-1 overflow-y-auto px-4 py-5 sm:px-7 sm:py-6 lg:px-8">
          <div className="mx-auto max-w-[1360px]">
            {/* Top Header */}
            <header
              style={adminPopStyle(0)}
              className="admin-pop-card mb-6 flex flex-wrap items-center justify-between gap-4"
            >
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(true)}
                  aria-label="Open navigation menu"
                  className={`flex h-10 w-10 items-center justify-center rounded-full border lg:hidden ${
                    isDark
                      ? 'border-[#2A2C40] bg-[#171926] text-[#E6E8F4]'
                      : 'border-[#E7E6F4] bg-white text-[#1C1E2E]'
                  }`}
                >
                  <Menu size={18} />
                </button>
                <div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h1 className="text-[24px] font-bold tracking-tight sm:text-[27px]">
                      Admin Settings
                    </h1>
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        isDark
                          ? 'bg-[#242044] text-[#BCB2FF]'
                          : 'bg-[#F1EEFF] text-[#6B58E8]'
                      }`}
                    >
                      <ShieldCheck size={12} />
                      Platform Console
                    </span>
                  </div>
                  <p className={`mt-0.5 text-[13px] ${mutedText}`}>
                    Manage QuizClash system controls, AI quiz generation rules, coin plans &amp; security policies
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => void loadLiveDiagnostics()}
                  disabled={syncingLive}
                  className={`inline-flex h-10 items-center gap-2 rounded-full border px-4 text-[13px] font-medium transition-colors ${
                    isDark
                      ? 'border-[#2A2C40] bg-[#181A26] text-[#D8DBF0] hover:border-[#8370F7]'
                      : 'border-[#E7E6F4] bg-white text-[#4A4E69] hover:border-[#8370F7] hover:text-[#6B58E8]'
                  }`}
                >
                  <RefreshCw size={14} className={syncingLive ? 'animate-spin' : ''} />
                  <span className="hidden sm:inline">Refresh Status</span>
                </button>

                <button
                  type="button"
                  onClick={handleExportConfigJson}
                  className={`inline-flex h-10 items-center gap-2 rounded-full border px-4 text-[13px] font-medium transition-colors ${
                    isDark
                      ? 'border-[#2A2C40] bg-[#181A26] text-[#D8DBF0] hover:border-[#8370F7]'
                      : 'border-[#E7E6F4] bg-white text-[#4A4E69] hover:border-[#8370F7] hover:text-[#6B58E8]'
                  }`}
                >
                  <Download size={14} />
                  <span className="hidden sm:inline">Export JSON</span>
                </button>

                <button
                  type="button"
                  onClick={handleSavePlatformConfig}
                  disabled={!hasUnsavedChanges}
                  className={`inline-flex h-10 items-center gap-2 rounded-full px-5 text-[13px] font-semibold transition-all ${
                    hasUnsavedChanges
                      ? 'bg-[#8370F7] text-white shadow-[0_6px_18px_rgba(131,112,247,0.34)] hover:bg-[#715CEB]'
                      : isDark
                      ? 'cursor-not-allowed bg-[#222436] text-[#6E728D]'
                      : 'cursor-not-allowed bg-[#ECEBF7] text-[#9A9EB5]'
                  }`}
                >
                  <Save size={14} />
                  <span>Save Changes</span>
                </button>

                {/* Admin Identity Pill */}
                <div
                  className={`hidden items-center gap-2.5 rounded-full border py-1 pl-1.5 pr-3.5 sm:flex ${
                    isDark ? 'border-[#2A2C40] bg-[#181A26]' : 'border-[#EAEAF5] bg-white'
                  }`}
                >
                  <UserAvatar
                    avatarUrl={user?.avatar_url}
                    alt={user?.display_name || user?.email || 'Admin'}
                    className="h-8 w-8 shrink-0 rounded-full object-cover"
                  />
                  <div className="leading-tight">
                    <p className="text-[12.5px] font-semibold">
                      {user?.display_name || 'Admin'}
                    </p>
                    <p className={`text-[11px] ${mutedText}`}>{user?.email || 'admin@quizclash.com'}</p>
                  </div>
                </div>
              </div>
            </header>

            {/* Live System Health Strip */}
            {config.showHealthBanner && (
              <section
                aria-label="Live platform diagnostics"
                style={adminPopStyle(1)}
                className={`admin-pop-card mb-6 rounded-3xl border p-4 sm:p-5 ${
                  isDark
                    ? 'border-[#282A40] bg-gradient-to-r from-[#1A1A2E] via-[#1B1D31] to-[#171928]'
                    : 'border-[#E9E6FA] bg-gradient-to-r from-[#F6F4FF] via-[#FBF9FF] to-[#F3F6FF]'
                }`}
              >
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="flex items-center gap-3">
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${
                        healthStatus === 'healthy'
                          ? isDark
                            ? 'bg-[#173028] text-[#4ADE80]'
                            : 'bg-[#E7F9EE] text-[#15803D]'
                          : healthStatus === 'unreachable'
                          ? isDark
                            ? 'bg-[#3A1E25] text-[#FF8D96]'
                            : 'bg-[#FDECEC] text-[#D13948]'
                          : isDark
                          ? 'bg-[#262344] text-[#B8AEFF]'
                          : 'bg-[#EFEBFF] text-[#7360F0]'
                      }`}
                    >
                      <Server size={18} />
                    </div>
                    <div className="min-w-0">
                      <p className={`text-[11px] font-medium uppercase tracking-wider ${mutedText}`}>
                        Backend API
                      </p>
                      <p className="truncate text-[14px] font-bold capitalize">
                        {healthStatus === 'healthy'
                          ? `Online · ${healthService}`
                          : healthStatus === 'checking'
                          ? 'Checking...'
                          : 'Unreachable'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${
                        isDark ? 'bg-[#252144] text-[#BCB2FF]' : 'bg-[#EFEBFF] text-[#7360F0]'
                      }`}
                    >
                      <Users size={18} />
                    </div>
                    <div>
                      <p className={`text-[11px] font-medium uppercase tracking-wider ${mutedText}`}>
                        Users / Admins
                      </p>
                      <p className="text-[14px] font-bold">
                        {stats ? (
                          <>
                            <RollingNumber value={stats.total_users} delayMs={220} /> total ·{' '}
                            <RollingNumber value={stats.admin_users} delayMs={300} /> admin
                          </>
                        ) : (
                          '—'
                        )}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${
                        isDark ? 'bg-[#1D2B45] text-[#7BB4FF]' : 'bg-[#EAF3FF] text-[#2563EB]'
                      }`}
                    >
                      <FileText size={18} />
                    </div>
                    <div>
                      <p className={`text-[11px] font-medium uppercase tracking-wider ${mutedText}`}>
                        Quizzes &amp; Plays
                      </p>
                      <p className="text-[14px] font-bold">
                        {stats ? (
                          <>
                            <RollingNumber value={stats.total_quizzes} delayMs={320} /> quizzes ·{' '}
                            <RollingNumber value={stats.total_attempts} delayMs={400} /> runs
                          </>
                        ) : (
                          '—'
                        )}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${
                        isDark ? 'bg-[#2A223A] text-[#D8B4FE]' : 'bg-[#F5ECFF] text-[#7E22CE]'
                      }`}
                    >
                      <Activity size={18} />
                    </div>
                    <div>
                      <p className={`text-[11px] font-medium uppercase tracking-wider ${mutedText}`}>
                        Runtime &amp; OAuth
                      </p>
                      <p className="text-[14px] font-bold capitalize">
                        {config.environment} ·{' '}
                        {googleOAuthEnabled === null
                          ? '...'
                          : googleOAuthEnabled
                          ? 'Google On'
                          : 'Email Only'}
                      </p>
                    </div>
                  </div>
                </div>
              </section>
            )}

            {/* Production Safety Warning Banner (mirrors app/core/production.py checks) */}
            {productionWarnings.length > 0 && (
              <div
                className={`mb-6 flex items-start gap-3 rounded-2xl border px-4 py-3.5 ${
                  isDark
                    ? 'border-[#4D3420] bg-[#281E17] text-[#FDBA74]'
                    : 'border-[#FDE3C7] bg-[#FFF8F0] text-[#9A4A10]'
                }`}
              >
                <AlertTriangle size={18} className="mt-0.5 shrink-0" />
                <div className="text-[13px]">
                  <p className="font-semibold">Configuration checklist notice</p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[12.5px] opacity-90">
                    {productionWarnings.map((w) => (
                      <li key={w}>{w}</li>
                    ))}
                  </ul>
                </div>
              </div>
            )}

            {/* Main Settings Body: Left Soft Navigation Rail + Right Settings Panel */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Settings Category Rail */}
              <div className="lg:col-span-3">
                <div
                  style={adminPopStyle(2)}
                  className={`admin-pop-card rounded-3xl border p-2.5 lg:sticky lg:top-6 ${surfaceCard}`}
                >
                  <div className="flex gap-1.5 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible lg:pb-0">
                    {SETTINGS_TABS.map((tab) => {
                      const Icon = tab.icon;
                      const active = activeTab === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setActiveTab(tab.id)}
                          className={`flex shrink-0 items-center gap-3 rounded-2xl px-3.5 py-3 text-left transition-all lg:w-full ${
                            active
                              ? isDark
                                ? 'bg-[#252144] text-white shadow-sm ring-1 ring-[#8370F7]/40'
                                : 'bg-[#F2EFFF] text-[#4C3CD9] shadow-[0_4px_14px_rgba(131,112,247,0.12)]'
                              : isDark
                              ? 'text-[#A6AAC4] hover:bg-[#1E2030] hover:text-white'
                              : 'text-[#555974] hover:bg-[#F8F7FE] hover:text-[#1C1E2E]'
                          }`}
                        >
                          <div
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors ${
                              active
                                ? 'bg-[#8370F7] text-white'
                                : isDark
                                ? 'bg-[#212336] text-[#9EA2BC]'
                                : 'bg-[#F3F2FA] text-[#6D718C]'
                            }`}
                          >
                            <Icon size={16} />
                          </div>
                          <div className="min-w-0">
                            <p className="text-[13.5px] font-semibold leading-tight">{tab.label}</p>
                            <p
                              className={`mt-0.5 hidden truncate text-[11.5px] lg:block ${
                                active
                                  ? isDark
                                    ? 'text-[#C8C0FF]'
                                    : 'text-[#6F62CF]'
                                  : mutedText
                              }`}
                            >
                              {tab.subtitle}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Subtle storage note */}
                  <div
                    className={`mt-3 hidden rounded-2xl border p-3 text-[11.5px] leading-relaxed lg:block ${softInnerBox} ${mutedText}`}
                  >
                    <span className="font-semibold text-[#8370F7]">Live vs. Preset:</span> Admin
                    profile name, password, health, OAuth &amp; admin roster sync directly with the
                    backend API. Platform presets are stored locally in this admin console until
                    wired to a server config store.
                  </div>
                </div>
              </div>

              {/* Active Settings Section Content */}
              <div key={activeTab} className="space-y-6 lg:col-span-9">
                {/* 1. GENERAL & PLATFORM */}
                {activeTab === 'general' && (
                  <>
                    <section
                      style={adminPopStyle(0, { baseMs: 90, stepMs: 100 })}
                      className={`admin-pop-card rounded-3xl border p-5 sm:p-6 ${surfaceCard}`}
                    >
                      <div className="mb-5 flex items-center justify-between gap-3">
                        <div>
                          <h2 className="text-[17px] font-bold">Platform Identity</h2>
                          <p className={`mt-0.5 text-[12.5px] ${mutedText}`}>
                            Core branding and base URL used for email verification links and exports
                          </p>
                        </div>
                        <span
                          className={`rounded-full px-3 py-1 text-[11px] font-semibold ${
                            isDark ? 'bg-[#242142] text-[#BCB2FF]' : 'bg-[#F2EFFF] text-[#6B58E8]'
                          }`}
                        >
                          General
                        </span>
                      </div>

                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                          <label className="mb-1.5 block text-[12.5px] font-semibold">
                            Platform Name
                          </label>
                          <input
                            type="text"
                            value={config.platformName}
                            onChange={(e) => updateField('platformName', e.target.value)}
                            className={inputClass}
                          />
                        </div>
                        <div>
                          <label className="mb-1.5 block text-[12.5px] font-semibold">
                            Support Email
                          </label>
                          <input
                            type="email"
                            value={config.supportEmail}
                            onChange={(e) => updateField('supportEmail', e.target.value)}
                            className={inputClass}
                          />
                        </div>
                        <div>
                          <label className="mb-1.5 block text-[12.5px] font-semibold">
                            App Base URL (`APP_BASE_URL`)
                          </label>
                          <input
                            type="url"
                            value={config.appBaseUrl}
                            onChange={(e) => updateField('appBaseUrl', e.target.value)}
                            className={inputClass}
                          />
                        </div>
                        <div>
                          <label className="mb-1.5 block text-[12.5px] font-semibold">
                            Runtime Environment
                          </label>
                          <div className="grid grid-cols-3 gap-2">
                            {(['development', 'staging', 'production'] as RuntimeEnvironment[]).map(
                              (env) => {
                                const selected = config.environment === env;
                                return (
                                  <button
                                    key={env}
                                    type="button"
                                    onClick={() => updateField('environment', env)}
                                    className={`rounded-2xl border py-2.5 text-[12.5px] font-semibold capitalize transition-all ${
                                      selected
                                        ? 'border-[#8370F7] bg-[#8370F7] text-white shadow-sm'
                                        : isDark
                                        ? 'border-[#2B2E44] bg-[#131520] text-[#B4B7CE] hover:border-[#8370F7]/50'
                                        : 'border-[#E6E5F4] bg-[#FAF9FF] text-[#555974] hover:border-[#8370F7]/50'
                                    }`}
                                  >
                                    {env}
                                  </button>
                                );
                              }
                            )}
                          </div>
                        </div>
                      </div>
                    </section>

                    <section
                      style={adminPopStyle(1, { baseMs: 90, stepMs: 100 })}
                      className={`admin-pop-card rounded-3xl border p-5 sm:p-6 ${surfaceCard}`}
                    >
                      <h2 className="text-[17px] font-bold">Registration &amp; Availability</h2>
                      <p className={`mb-5 mt-0.5 text-[12.5px] ${mutedText}`}>
                        Control how learners sign up and whether the platform is open to public traffic
                      </p>

                      <div className="space-y-3">
                        {renderSettingRow({
                          title: 'Allow Public Registration',
                          description:
                            'Enable new students and educators to create QuizClash accounts from /register.',
                          checked: config.allowRegistration,
                          onChange: (next) => updateField('allowRegistration', next)
                        })}
                        {renderSettingRow({
                          title: 'Require Email Verification',
                          description:
                            'Users must confirm their email token before signing in and generating quizzes.',
                          checked: config.requireEmailVerification,
                          onChange: (next) => updateField('requireEmailVerification', next),
                          badge: 'Recommended'
                        })}
                        {renderSettingRow({
                          title: 'Maintenance Mode',
                          description:
                            'Temporarily pause regular user access while keeping the Admin Console reachable.',
                          checked: config.maintenanceMode,
                          onChange: (next) => updateField('maintenanceMode', next),
                          tone: 'rose',
                          badge: config.maintenanceMode ? 'Active' : undefined
                        })}
                      </div>

                      {config.maintenanceMode && (
                        <div className="mt-4">
                          <label className="mb-1.5 block text-[12.5px] font-semibold">
                            Maintenance Notice Banner
                          </label>
                          <textarea
                            rows={2}
                            value={config.maintenanceBanner}
                            onChange={(e) => updateField('maintenanceBanner', e.target.value)}
                            className={inputClass}
                          />
                        </div>
                      )}
                    </section>
                  </>
                )}

                {/* 2. AI & QUIZ ENGINE */}
                {activeTab === 'quiz_engine' && (
                  <>
                    <section
                      style={adminPopStyle(0, { baseMs: 90, stepMs: 100 })}
                      className={`admin-pop-card rounded-3xl border p-5 sm:p-6 ${surfaceCard}`}
                    >
                      <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h2 className="text-[17px] font-bold">File Upload &amp; Parsing Limits</h2>
                          <p className={`mt-0.5 text-[12.5px] ${mutedText}`}>
                            Configure supported study materials for file-to-quiz generation
                          </p>
                        </div>
                        <span
                          className={`rounded-full px-3 py-1 text-[11px] font-semibold ${
                            isDark ? 'bg-[#1D2B45] text-[#7BB4FF]' : 'bg-[#EEF5FF] text-[#2563EB]'
                          }`}
                        >
                          Max {config.maxUploadSizeMb} MB
                        </span>
                      </div>

                      {/* Allowed File Types */}
                      <div className="mb-5">
                        <p className="mb-2.5 text-[12.5px] font-semibold">Allowed Study File Formats</p>
                        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                          {ALL_FILE_EXTENSIONS.map((item) => {
                            const active = config.allowedFileTypes.includes(item.ext);
                            return (
                              <button
                                key={item.ext}
                                type="button"
                                onClick={() => toggleFileExtension(item.ext)}
                                className={`flex flex-col items-start rounded-2xl border p-3.5 text-left transition-all ${
                                  active
                                    ? isDark
                                      ? 'border-[#8370F7] bg-[#242044] text-white'
                                      : 'border-[#8370F7] bg-[#F4F1FF] text-[#3526A8]'
                                    : isDark
                                    ? 'border-[#2B2E44] bg-[#131520] text-[#8E93AE]'
                                    : 'border-[#E7E6F4] bg-[#FAF9FF] text-[#757992]'
                                }`}
                              >
                                <div className="flex w-full items-center justify-between">
                                  <span className="text-[14px] font-bold">{item.label}</span>
                                  <span
                                    className={`flex h-5 w-5 items-center justify-center rounded-full ${
                                      active
                                        ? 'bg-[#8370F7] text-white'
                                        : isDark
                                        ? 'bg-[#26293E]'
                                        : 'bg-[#E6E5F4]'
                                    }`}
                                  >
                                    {active && <Check size={12} />}
                                  </span>
                                </div>
                                <span className={`mt-1 text-[11px] ${mutedText}`}>{item.desc}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                        <div>
                          <label className="mb-1.5 flex items-center justify-between text-[12.5px] font-semibold">
                            <span>Max Upload Size</span>
                            <span className="text-[#8370F7]">{config.maxUploadSizeMb} MB</span>
                          </label>
                          <input
                            type="range"
                            min={2}
                            max={50}
                            step={1}
                            value={config.maxUploadSizeMb}
                            onChange={(e) =>
                              updateField('maxUploadSizeMb', Number(e.target.value))
                            }
                            className="mt-2 w-full accent-[#8370F7]"
                          />
                        </div>

                        <div>
                          <label className="mb-1.5 block text-[12.5px] font-semibold">
                            Default Questions / Quiz
                          </label>
                          <input
                            type="number"
                            min={4}
                            max={50}
                            value={config.defaultQuestionsPerQuiz}
                            onChange={(e) =>
                              updateField('defaultQuestionsPerQuiz', Math.max(4, Number(e.target.value)))
                            }
                            className={inputClass}
                          />
                        </div>

                        <div>
                          <label className="mb-1.5 block text-[12.5px] font-semibold">
                            Min Definitions Threshold
                          </label>
                          <input
                            type="number"
                            min={2}
                            max={30}
                            value={config.minDefinitionsForGeneration}
                            onChange={(e) =>
                              updateField(
                                'minDefinitionsForGeneration',
                                Math.max(2, Number(e.target.value))
                              )
                            }
                            className={inputClass}
                          />
                        </div>
                      </div>
                    </section>

                    <section
                      style={adminPopStyle(1, { baseMs: 90, stepMs: 100 })}
                      className={`admin-pop-card rounded-3xl border p-5 sm:p-6 ${surfaceCard}`}
                    >
                      <div className="mb-4 flex items-center justify-between gap-2">
                        <div>
                          <h2 className="text-[17px] font-bold">Gemini LLM &amp; Export Pipeline</h2>
                          <p className={`mt-0.5 text-[12.5px] ${mutedText}`}>
                            Model parameters, context limits, rate throttling &amp; PDF typography
                          </p>
                        </div>
                      </div>

                      <div className="mb-4">
                        {renderSettingRow({
                          title: 'Enable AI (Gemini) Question Generation',
                          description:
                            'When turned off, QuizClash falls back strictly to rule-based structured extraction.',
                          checked: config.llmEnabled,
                          onChange: (next) => updateField('llmEnabled', next),
                          badge: config.llmEnabled ? 'Active' : 'Rule-based only'
                        })}
                      </div>

                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div className="sm:col-span-2">
                          <label className="mb-1.5 block text-[12.5px] font-semibold">
                            Active Gemini Model (`LLM_MODEL`)
                          </label>
                          <select
                            value={config.llmModel}
                            onChange={(e) => updateField('llmModel', e.target.value)}
                            className={inputClass}
                          >
                            {LLM_MODELS.map((m) => (
                              <option key={m.value} value={m.value}>
                                {m.label}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="mb-1.5 block text-[12.5px] font-semibold">
                            Max Output Tokens
                          </label>
                          <input
                            type="number"
                            min={512}
                            max={16384}
                            step={256}
                            value={config.llmMaxTokens}
                            onChange={(e) => updateField('llmMaxTokens', Number(e.target.value))}
                            className={inputClass}
                          />
                        </div>

                        <div>
                          <label className="mb-1.5 block text-[12.5px] font-semibold">
                            Max Input Characters
                          </label>
                          <input
                            type="number"
                            min={2000}
                            max={100000}
                            step={1000}
                            value={config.llmMaxInputChars}
                            onChange={(e) => updateField('llmMaxInputChars', Number(e.target.value))}
                            className={inputClass}
                          />
                        </div>

                        <div>
                          <label className="mb-1.5 block text-[12.5px] font-semibold">
                            LLM Timeout (seconds)
                          </label>
                          <input
                            type="number"
                            min={5}
                            max={120}
                            value={config.llmTimeoutSeconds}
                            onChange={(e) => updateField('llmTimeoutSeconds', Number(e.target.value))}
                            className={inputClass}
                          />
                        </div>

                        <div>
                          <label className="mb-1.5 block text-[12.5px] font-semibold">
                            PDF Export Font
                          </label>
                          <select
                            value={config.pdfFontName}
                            onChange={(e) =>
                              updateField(
                                'pdfFontName',
                                e.target.value as AdminPlatformConfig['pdfFontName']
                              )
                            }
                            className={inputClass}
                          >
                            <option value="Helvetica">Helvetica (Clean Sans)</option>
                            <option value="Times-Roman">Times-Roman (Classic Serif)</option>
                            <option value="Courier">Courier (Monospace)</option>
                          </select>
                        </div>

                        <div>
                          <label className="mb-1.5 block text-[12.5px] font-semibold">
                            LLM Rate Limit (Requests / User)
                          </label>
                          <input
                            type="number"
                            min={1}
                            max={60}
                            value={config.llmRateLimitRequests}
                            onChange={(e) =>
                              updateField('llmRateLimitRequests', Number(e.target.value))
                            }
                            className={inputClass}
                          />
                        </div>

                        <div>
                          <label className="mb-1.5 block text-[12.5px] font-semibold">
                            LLM Rate Window (seconds)
                          </label>
                          <input
                            type="number"
                            min={10}
                            max={3600}
                            value={config.llmRateLimitWindowSeconds}
                            onChange={(e) =>
                              updateField('llmRateLimitWindowSeconds', Number(e.target.value))
                            }
                            className={inputClass}
                          />
                        </div>
                      </div>
                    </section>
                  </>
                )}

                {/* 3. COINS & PLANS */}
                {activeTab === 'billing' && (
                  <>
                    <section
                      style={adminPopStyle(0, { baseMs: 90, stepMs: 100 })}
                      className={`admin-pop-card rounded-3xl border p-5 sm:p-6 ${surfaceCard}`}
                    >
                      <h2 className="text-[17px] font-bold">Coin Economy Rules</h2>
                      <p className={`mb-5 mt-0.5 text-[12.5px] ${mutedText}`}>
                        Configure welcome bonuses and per-action coin pricing across QuizClash
                      </p>

                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                        <div className={`rounded-2xl border p-4 ${softInnerBox}`}>
                          <label className={`block text-[11.5px] font-semibold uppercase tracking-wider ${mutedText}`}>
                            Welcome Bonus
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={config.welcomeBonusCoins}
                            onChange={(e) =>
                              updateField('welcomeBonusCoins', Math.max(0, Number(e.target.value)))
                            }
                            className={`${inputClass} mt-2 font-bold`}
                          />
                          <p className={`mt-1.5 text-[11px] ${mutedText}`}>Coins on verified signup</p>
                        </div>

                        <div className={`rounded-2xl border p-4 ${softInnerBox}`}>
                          <label className={`block text-[11.5px] font-semibold uppercase tracking-wider ${mutedText}`}>
                            AI Quiz Cost
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={config.aiQuizCoinCost}
                            onChange={(e) =>
                              updateField('aiQuizCoinCost', Math.max(0, Number(e.target.value)))
                            }
                            className={`${inputClass} mt-2 font-bold`}
                          />
                          <p className={`mt-1.5 text-[11px] ${mutedText}`}>Coins per Gemini quiz</p>
                        </div>

                        <div className={`rounded-2xl border p-4 ${softInnerBox}`}>
                          <label className={`block text-[11.5px] font-semibold uppercase tracking-wider ${mutedText}`}>
                            Standard Quiz
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={config.ruleBasedQuizCoinCost}
                            onChange={(e) =>
                              updateField(
                                'ruleBasedQuizCoinCost',
                                Math.max(0, Number(e.target.value))
                              )
                            }
                            className={`${inputClass} mt-2 font-bold`}
                          />
                          <p className={`mt-1.5 text-[11px] ${mutedText}`}>Coins for rule-based parse</p>
                        </div>

                        <div className={`rounded-2xl border p-4 ${softInnerBox}`}>
                          <label className={`block text-[11.5px] font-semibold uppercase tracking-wider ${mutedText}`}>
                            PDF / Word Export
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={config.exportCoinCost}
                            onChange={(e) =>
                              updateField('exportCoinCost', Math.max(0, Number(e.target.value)))
                            }
                            className={`${inputClass} mt-2 font-bold`}
                          />
                          <p className={`mt-1.5 text-[11px] ${mutedText}`}>Coins per file download</p>
                        </div>
                      </div>
                    </section>

                    <section
                      style={adminPopStyle(1, { baseMs: 90, stepMs: 100 })}
                      className={`admin-pop-card rounded-3xl border p-5 sm:p-6 ${surfaceCard}`}
                    >
                      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <h2 className="text-[17px] font-bold">Database Coin Packages</h2>
                          <p className={`mt-0.5 text-[12.5px] ${mutedText}`}>
                            Live coin packages stored in your database ({dbPackages.length} total)
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => navigate('/admin/payments')}
                          className={`rounded-full border px-3.5 py-1.5 text-[12.5px] font-semibold transition-colors ${
                            isDark
                              ? 'border-[#2E3148] bg-[#1E2032] text-[#C8C0FF] hover:border-[#8370F7]'
                              : 'border-[#E5E2F8] bg-[#F5F3FF] text-[#6450E3] hover:bg-[#ECE8FF]'
                          }`}
                        >
                          Manage Packages →
                        </button>
                      </div>

                      {dbPackages.length === 0 ? (
                        <p className={`text-[13px] ${mutedText}`}>No coin packages in database.</p>
                      ) : (
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                          {dbPackages.map((pkg, pkgIdx) => (
                            <div
                              key={pkg.id}
                              style={adminPopStyle(pkgIdx, { baseMs: 220, stepMs: 85 })}
                              className={`admin-pop-card rounded-3xl border p-5 ${
                                pkg.is_active
                                  ? isDark
                                    ? 'border-[#332E59] bg-[#1D1B30]'
                                    : 'border-[#E6E2FA] bg-[#FAF9FF]'
                                  : isDark
                                  ? 'border-[#252739] bg-[#141622] opacity-70'
                                  : 'border-[#ECECF4] bg-[#F7F7FA] opacity-70'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <h3 className="text-[15px] font-bold">{pkg.name}</h3>
                                <span
                                  className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold ${
                                    pkg.is_active
                                      ? isDark
                                        ? 'bg-[#173028] text-[#4ADE80]'
                                        : 'bg-[#E7F9EE] text-[#15803D]'
                                      : isDark
                                      ? 'bg-[#2A2C3E] text-[#9A9EB8]'
                                      : 'bg-[#F0F1F6] text-[#747892]'
                                  }`}
                                >
                                  {pkg.is_active ? 'Active' : 'Hidden'}
                                </span>
                              </div>
                              <p className="mt-3 text-[22px] font-extrabold leading-none">
                                {pkg.coins}{' '}
                                <span className={`text-[12.5px] font-semibold ${mutedText}`}>coins</span>
                              </p>
                              <p className="mt-1.5 text-[14px] font-bold text-[#8370F7]">
                                {pkg.price_mmk.toLocaleString()} MMK
                              </p>
                              <p className={`mt-1.5 text-[11.5px] ${mutedText}`}>{pkg.subtitle}</p>
                            </div>
                          ))}
                        </div>
                      )}
                    </section>
                  </>
                )}

                {/* 4. SECURITY & AUTH */}
                {activeTab === 'security' && (
                  <>
                    <section
                      style={adminPopStyle(0, { baseMs: 90, stepMs: 100 })}
                      className={`admin-pop-card rounded-3xl border p-5 sm:p-6 ${surfaceCard}`}
                    >
                      <h2 className="text-[17px] font-bold">Session Tokens, Cookies &amp; Rate Limits</h2>
                      <p className={`mb-5 mt-0.5 text-[12.5px] ${mutedText}`}>
                        JWT lifetime, HttpOnly cookie attributes &amp; brute-force throttling
                      </p>

                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                        <div>
                          <label className="mb-1.5 block text-[12.5px] font-semibold">
                            Access Token Expiry (min)
                          </label>
                          <input
                            type="number"
                            min={5}
                            max={120}
                            value={config.accessTokenExpireMinutes}
                            onChange={(e) =>
                              updateField('accessTokenExpireMinutes', Number(e.target.value))
                            }
                            className={inputClass}
                          />
                        </div>

                        <div>
                          <label className="mb-1.5 block text-[12.5px] font-semibold">
                            Refresh Token Expiry (days)
                          </label>
                          <input
                            type="number"
                            min={1}
                            max={30}
                            value={config.refreshTokenExpireDays}
                            onChange={(e) =>
                              updateField('refreshTokenExpireDays', Number(e.target.value))
                            }
                            className={inputClass}
                          />
                        </div>

                        <div>
                          <label className="mb-1.5 block text-[12.5px] font-semibold">
                            Cookie SameSite Policy
                          </label>
                          <select
                            value={config.cookieSameSite}
                            onChange={(e) =>
                              updateField('cookieSameSite', e.target.value as SameSiteMode)
                            }
                            className={inputClass}
                          >
                            <option value="lax">Lax (Recommended)</option>
                            <option value="strict">Strict</option>
                            <option value="none">None (Cross-site HTTPS)</option>
                          </select>
                        </div>

                        <div>
                          <label className="mb-1.5 block text-[12.5px] font-semibold">
                            Auth Rate Limit (Requests)
                          </label>
                          <input
                            type="number"
                            min={1}
                            max={100}
                            value={config.authRateLimitRequests}
                            onChange={(e) =>
                              updateField('authRateLimitRequests', Number(e.target.value))
                            }
                            className={inputClass}
                          />
                        </div>

                        <div>
                          <label className="mb-1.5 block text-[12.5px] font-semibold">
                            Auth Rate Window (seconds)
                          </label>
                          <input
                            type="number"
                            min={10}
                            max={3600}
                            value={config.authRateLimitWindowSeconds}
                            onChange={(e) =>
                              updateField('authRateLimitWindowSeconds', Number(e.target.value))
                            }
                            className={inputClass}
                          />
                        </div>

                        <div>
                          <label className="mb-1.5 block text-[12.5px] font-semibold">
                            Reset Link Expiry (hours)
                          </label>
                          <input
                            type="number"
                            min={1}
                            max={24}
                            value={config.passwordResetExpireHours}
                            onChange={(e) =>
                              updateField('passwordResetExpireHours', Number(e.target.value))
                            }
                            className={inputClass}
                          />
                        </div>
                      </div>

                      <div className="mt-4 space-y-3">
                        {renderSettingRow({
                          title: 'Enforce HTTPS-Only Cookies (COOKIE_SECURE)',
                          description:
                            'Must be enabled in production deployments over HTTPS to protect session cookies.',
                          checked: config.cookieSecure,
                          onChange: (next) => updateField('cookieSecure', next),
                          badge: config.environment === 'production' ? 'Required in Prod' : 'Dev optional'
                        })}
                        {renderSettingRow({
                          title: 'Strong Admin Password Policy',
                          description:
                            'Require at least 8+ characters with mixed case and symbols for all admin accounts.',
                          checked: config.enforceStrongAdminPasswords,
                          onChange: (next) => updateField('enforceStrongAdminPasswords', next)
                        })}
                      </div>
                    </section>

                    {/* Live Admin Password Update (POST /auth/change-password) */}
                    <section
                      style={adminPopStyle(1, { baseMs: 90, stepMs: 100 })}
                      className={`admin-pop-card rounded-3xl border p-5 sm:p-6 ${surfaceCard}`}
                    >
                      <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-3">
                          <div
                            className={`flex h-10 w-10 items-center justify-center rounded-2xl ${
                              isDark ? 'bg-[#242044] text-[#BCB2FF]' : 'bg-[#F1EEFF] text-[#6B58E8]'
                            }`}
                          >
                            <KeyRound size={18} />
                          </div>
                          <div>
                            <h2 className="text-[17px] font-bold">Change Admin Password</h2>
                            <p className={`text-[12.5px] ${mutedText}`}>
                              Updates your live administrator credentials directly on the backend
                            </p>
                          </div>
                        </div>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold ${
                            isDark ? 'bg-[#173028] text-[#4ADE80]' : 'bg-[#E7F9EE] text-[#15803D]'
                          }`}
                        >
                          <CheckCircle2 size={12} />
                          Live API
                        </span>
                      </div>

                      <form onSubmit={(e) => void handleChangeAdminPassword(e)} className="space-y-4">
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                          <div>
                            <label className="mb-1.5 block text-[12.5px] font-semibold">
                              Current Password
                            </label>
                            <div className="relative">
                              <input
                                type={showCurrentPw ? 'text' : 'password'}
                                value={currentPassword}
                                onChange={(e) => setCurrentPassword(e.target.value)}
                                placeholder="Enter current password"
                                className={`${inputClass} pr-10`}
                              />
                              <button
                                type="button"
                                onClick={() => setShowCurrentPw((v) => !v)}
                                aria-label="Toggle current password visibility"
                                className={`absolute right-3 top-1/2 -translate-y-1/2 ${mutedText}`}
                              >
                                {showCurrentPw ? <EyeOff size={15} /> : <Eye size={15} />}
                              </button>
                            </div>
                          </div>

                          <div>
                            <label className="mb-1.5 block text-[12.5px] font-semibold">
                              New Password
                            </label>
                            <div className="relative">
                              <input
                                type={showNewPw ? 'text' : 'password'}
                                value={newPassword}
                                onChange={(e) => setNewPassword(e.target.value)}
                                placeholder="Min. 8 characters"
                                className={`${inputClass} pr-10`}
                              />
                              <button
                                type="button"
                                onClick={() => setShowNewPw((v) => !v)}
                                aria-label="Toggle new password visibility"
                                className={`absolute right-3 top-1/2 -translate-y-1/2 ${mutedText}`}
                              >
                                {showNewPw ? <EyeOff size={15} /> : <Eye size={15} />}
                              </button>
                            </div>
                          </div>

                          <div>
                            <label className="mb-1.5 block text-[12.5px] font-semibold">
                              Confirm New Password
                            </label>
                            <input
                              type={showNewPw ? 'text' : 'password'}
                              value={confirmPassword}
                              onChange={(e) => setConfirmPassword(e.target.value)}
                              placeholder="Re-enter new password"
                              className={inputClass}
                            />
                          </div>
                        </div>

                        {passwordError && (
                          <p className="text-[12.5px] font-medium text-[#E04356]">{passwordError}</p>
                        )}

                        <div className="flex justify-end">
                          <button
                            type="submit"
                            disabled={changingPassword || !newPassword || !confirmPassword}
                            className="inline-flex items-center gap-2 rounded-full bg-[#8370F7] px-5 py-2.5 text-[13px] font-semibold text-white shadow-[0_6px_16px_rgba(131,112,247,0.3)] transition-colors hover:bg-[#715CEB] disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            <Lock size={14} />
                            <span>{changingPassword ? 'Updating...' : 'Update Password'}</span>
                          </button>
                        </div>
                      </form>
                    </section>

                    {/* Active Admin Roster (Live from GET /admin/users) */}
                    <section
                      style={adminPopStyle(2, { baseMs: 90, stepMs: 100 })}
                      className={`admin-pop-card rounded-3xl border p-5 sm:p-6 ${surfaceCard}`}
                    >
                      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <h2 className="text-[17px] font-bold">Active Administrators</h2>
                          <p className={`mt-0.5 text-[12.5px] ${mutedText}`}>
                            Backend protection prevents demoting or deleting the last active admin
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => navigate('/admin/users')}
                          className={`rounded-full border px-3.5 py-1.5 text-[12.5px] font-semibold transition-colors ${
                            isDark
                              ? 'border-[#2E3148] bg-[#1E2032] text-[#C8C0FF] hover:border-[#8370F7]'
                              : 'border-[#E5E2F8] bg-[#F5F3FF] text-[#6450E3] hover:bg-[#ECE8FF]'
                          }`}
                        >
                          Manage in Users →
                        </button>
                      </div>

                      {adminRoster.length === 0 ? (
                        <p className={`text-[13px] ${mutedText}`}>No admin accounts loaded yet.</p>
                      ) : (
                        <div className="space-y-2.5">
                          {adminRoster.map((adm) => (
                            <div
                              key={adm.id}
                              className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 ${softInnerBox}`}
                            >
                              <div className="flex items-center gap-3">
                                <UserAvatar
                                  avatarUrl={adm.avatar_url}
                                  alt={adm.display_name || adm.email}
                                  className="h-9 w-9 shrink-0 rounded-full object-cover"
                                />
                                <div>
                                  <p className="text-[13.5px] font-semibold">
                                    {adm.display_name || 'Admin'}
                                    {adm.id === user?.id && (
                                      <span className="ml-2 rounded-full bg-[#8370F7]/15 px-2 py-0.5 text-[10.5px] font-semibold text-[#8370F7]">
                                        You
                                      </span>
                                    )}
                                  </p>
                                  <p className={`text-[12px] ${mutedText}`}>{adm.email}</p>
                                </div>
                              </div>
                              <span
                                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11.5px] font-semibold ${
                                  adm.is_active
                                    ? isDark
                                      ? 'bg-[#173028] text-[#4ADE80]'
                                      : 'bg-[#E7F9EE] text-[#15803D]'
                                    : isDark
                                    ? 'bg-[#3A1E25] text-[#FF8D96]'
                                    : 'bg-[#FDECEC] text-[#D13948]'
                                }`}
                              >
                                <UserCheck size={12} />
                                {adm.is_active ? 'Active Admin' : 'Inactive'}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </section>
                  </>
                )}

                {/* 5. EMAIL & NOTIFICATIONS */}
                {activeTab === 'notifications' && (
                  <>
                    <section
                      style={adminPopStyle(0, { baseMs: 90, stepMs: 100 })}
                      className={`admin-pop-card rounded-3xl border p-5 sm:p-6 ${surfaceCard}`}
                    >
                      <div className="mb-5 flex items-center gap-3">
                        <div
                          className={`flex h-10 w-10 items-center justify-center rounded-2xl ${
                            isDark ? 'bg-[#242044] text-[#BCB2FF]' : 'bg-[#F1EEFF] text-[#6B58E8]'
                          }`}
                        >
                          <Mail size={18} />
                        </div>
                        <div>
                          <h2 className="text-[17px] font-bold">Transactional Email Delivery</h2>
                          <p className={`text-[12.5px] ${mutedText}`}>
                            Choose how verification codes and password resets are sent (Brevo / SMTP / Console)
                          </p>
                        </div>
                      </div>

                      <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
                        {(
                          [
                            {
                              id: 'brevo',
                              title: 'Brevo HTTPS API',
                              desc: 'Recommended on cloud hosts that block SMTP ports'
                            },
                            {
                              id: 'smtp',
                              title: 'Custom SMTP',
                              desc: 'Direct TLS relay via your own mail server'
                            },
                            {
                              id: 'console',
                              title: 'Console Mailer',
                              desc: 'Prints verification links to backend logs (Dev)'
                            }
                          ] as { id: EmailProvider; title: string; desc: string }[]
                        ).map((prov) => {
                          const active = config.emailProvider === prov.id;
                          return (
                            <button
                              key={prov.id}
                              type="button"
                              onClick={() => updateField('emailProvider', prov.id)}
                              className={`rounded-2xl border p-4 text-left transition-all ${
                                active
                                  ? isDark
                                    ? 'border-[#8370F7] bg-[#242044] text-white'
                                    : 'border-[#8370F7] bg-[#F4F1FF] text-[#3526A8]'
                                  : isDark
                                  ? 'border-[#2B2E44] bg-[#131520] text-[#B4B7CE]'
                                  : 'border-[#E7E6F4] bg-[#FAF9FF] text-[#4C506B]'
                              }`}
                            >
                              <p className="text-[13.5px] font-bold">{prov.title}</p>
                              <p className={`mt-1 text-[11.5px] leading-relaxed ${mutedText}`}>
                                {prov.desc}
                              </p>
                            </button>
                          );
                        })}
                      </div>

                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                          <label className="mb-1.5 block text-[12.5px] font-semibold">
                            Sender Name
                          </label>
                          <input
                            type="text"
                            value={config.emailFromName}
                            onChange={(e) => updateField('emailFromName', e.target.value)}
                            className={inputClass}
                          />
                        </div>
                        <div>
                          <label className="mb-1.5 block text-[12.5px] font-semibold">
                            From Email Address
                          </label>
                          <input
                            type="email"
                            value={config.emailFromAddress}
                            onChange={(e) => updateField('emailFromAddress', e.target.value)}
                            className={inputClass}
                          />
                        </div>

                        {config.emailProvider === 'smtp' && (
                          <>
                            <div>
                              <label className="mb-1.5 block text-[12.5px] font-semibold">
                                SMTP Host
                              </label>
                              <input
                                type="text"
                                value={config.smtpHost}
                                onChange={(e) => updateField('smtpHost', e.target.value)}
                                className={inputClass}
                              />
                            </div>
                            <div>
                              <label className="mb-1.5 block text-[12.5px] font-semibold">
                                SMTP Port
                              </label>
                              <input
                                type="number"
                                value={config.smtpPort}
                                onChange={(e) => updateField('smtpPort', Number(e.target.value))}
                                className={inputClass}
                              />
                            </div>
                          </>
                        )}
                      </div>

                      {config.emailProvider === 'smtp' && (
                        <div className="mt-4">
                          {renderSettingRow({
                            title: 'Use STARTTLS Encryption',
                            description: 'Upgrade SMTP connections using TLS before authenticating.',
                            checked: config.smtpUseTls,
                            onChange: (next) => updateField('smtpUseTls', next)
                          })}
                        </div>
                      )}
                    </section>

                    <section
                      style={adminPopStyle(1, { baseMs: 90, stepMs: 100 })}
                      className={`admin-pop-card rounded-3xl border p-5 sm:p-6 ${surfaceCard}`}
                    >
                      <h2 className="text-[17px] font-bold">Admin Operational Alerts</h2>
                      <p className={`mb-5 mt-0.5 text-[12.5px] ${mutedText}`}>
                        Choose which governance and reliability events trigger admin notifications
                      </p>

                      <div className="space-y-3">
                        {renderSettingRow({
                          title: 'Admin Role Changes',
                          description:
                            'Alert when any user is promoted to or demoted from the admin role.',
                          checked: config.alertOnAdminPromotion,
                          onChange: (next) => updateField('alertOnAdminPromotion', next)
                        })}
                        {renderSettingRow({
                          title: 'User Account Suspensions',
                          description:
                            'Send a record whenever an account is deactivated or deleted from Admin Users.',
                          checked: config.alertOnUserSuspension,
                          onChange: (next) => updateField('alertOnUserSuspension', next)
                        })}
                        {renderSettingRow({
                          title: 'Gemini LLM Error Spikes',
                          description:
                            'Notify admins if quiz generation failures or API timeouts exceed normal rates.',
                          checked: config.alertOnLlmSpike,
                          onChange: (next) => updateField('alertOnLlmSpike', next)
                        })}
                        {renderSettingRow({
                          title: 'Daily Platform Digest',
                          description:
                            'Receive a soft morning summary of new sign-ups, quizzes generated, and coin revenue.',
                          checked: config.dailyAdminDigest,
                          onChange: (next) => updateField('dailyAdminDigest', next)
                        })}
                      </div>
                    </section>
                  </>
                )}

                {/* 6. ADMIN PROFILE & CONSOLE */}
                {activeTab === 'admin_profile' && (
                  <>
                    <section
                      style={adminPopStyle(0, { baseMs: 90, stepMs: 100 })}
                      className={`admin-pop-card rounded-3xl border p-5 sm:p-6 ${surfaceCard}`}
                    >
                      <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h2 className="text-[17px] font-bold">Administrator Profile</h2>
                          <p className={`mt-0.5 text-[12.5px] ${mutedText}`}>
                            Manage your admin identity separately from the student workspace
                          </p>
                        </div>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold ${
                            isDark ? 'bg-[#173028] text-[#4ADE80]' : 'bg-[#E7F9EE] text-[#15803D]'
                          }`}
                        >
                          <CheckCircle2 size={12} />
                          Live API
                        </span>
                      </div>

                      <div
                        className={`mb-5 flex flex-wrap items-center gap-4 rounded-2xl border p-4 ${softInnerBox}`}
                      >
                        <UserAvatar
                          avatarUrl={user?.avatar_url}
                          alt={adminDisplayName || user?.email || 'Admin'}
                          className="h-14 w-14 shrink-0 rounded-full object-cover"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-[16px] font-bold">
                              {user?.display_name || 'Admin'}
                            </p>
                            <span className="rounded-full bg-[#8370F7] px-2.5 py-0.5 text-[10.5px] font-semibold uppercase tracking-wide text-white">
                              Admin
                            </span>
                          </div>
                          <p className={`mt-0.5 text-[13px] ${mutedText}`}>{user?.email}</p>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                          <label className="mb-1.5 block text-[12.5px] font-semibold">
                            Admin Display Name
                          </label>
                          <input
                            type="text"
                            value={adminDisplayName}
                            onChange={(e) => setAdminDisplayNameDraft(e.target.value)}
                            className={inputClass}
                          />
                        </div>
                        <div>
                          <label className="mb-1.5 block text-[12.5px] font-semibold">
                            Admin Email (Read-only)
                          </label>
                          <input
                            type="email"
                            value={user?.email || ''}
                            readOnly
                            className={`${inputClass} cursor-not-allowed opacity-70`}
                          />
                        </div>
                      </div>

                      <div className="mt-4 flex justify-end">
                        <button
                          type="button"
                          onClick={() => void handleSaveAdminProfile()}
                          disabled={
                            savingProfile ||
                            adminDisplayName.trim() === (user?.display_name || '').trim()
                          }
                          className="inline-flex items-center gap-2 rounded-full bg-[#8370F7] px-5 py-2.5 text-[13px] font-semibold text-white shadow-[0_6px_16px_rgba(131,112,247,0.3)] transition-colors hover:bg-[#715CEB] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <Check size={14} />
                          <span>{savingProfile ? 'Saving...' : 'Save Profile Name'}</span>
                        </button>
                      </div>
                    </section>

                    <section
                      style={adminPopStyle(1, { baseMs: 90, stepMs: 100 })}
                      className={`admin-pop-card rounded-3xl border p-5 sm:p-6 ${surfaceCard}`}
                    >
                      <h2 className="text-[17px] font-bold">Console Appearance &amp; Layout</h2>
                      <p className={`mb-5 mt-0.5 text-[12.5px] ${mutedText}`}>
                        Soft visual preferences for the QuizClash Admin Console
                      </p>

                      <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <button
                          type="button"
                          onClick={() => setTheme('light')}
                          className={`flex items-center gap-3.5 rounded-2xl border p-4 text-left transition-all ${
                            !isDark
                              ? 'border-[#8370F7] bg-[#F4F1FF] ring-2 ring-[#8370F7]/15'
                              : 'border-[#2B2E44] bg-[#131520] hover:border-[#8370F7]/50'
                          }`}
                        >
                          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white text-[#8370F7] shadow-sm">
                            <Sun size={20} />
                          </div>
                          <div>
                            <p className="text-[14px] font-bold">Soft Lavender Light</p>
                            <p className={`text-[12px] ${mutedText}`}>Airy pearl surfaces &amp; pastel violet</p>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => setTheme('dark')}
                          className={`flex items-center gap-3.5 rounded-2xl border p-4 text-left transition-all ${
                            isDark
                              ? 'border-[#8370F7] bg-[#242044] ring-2 ring-[#8370F7]/25'
                              : 'border-[#E6E5F4] bg-[#FAF9FF] hover:border-[#8370F7]/50'
                          }`}
                        >
                          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#161826] text-[#B8AEFF] shadow-sm">
                            <Moon size={20} />
                          </div>
                          <div>
                            <p className="text-[14px] font-bold">Midnight Velvet Dark</p>
                            <p className={`text-[12px] ${mutedText}`}>Low-glare deep slate &amp; soft glow</p>
                          </div>
                        </button>
                      </div>

                      <div className="space-y-3">
                        {renderSettingRow({
                          title: 'Start with Compact Sidebar',
                          description: 'Collapse the left admin sidebar to icon-only mode by default.',
                          checked: config.compactSidebarDefault,
                          onChange: (next) => {
                            updateField('compactSidebarDefault', next);
                            setSidebarCollapsed(next);
                          }
                        })}
                        {renderSettingRow({
                          title: 'Show Live System Health Strip',
                          description:
                            'Display the live Backend API, Users, Quizzes & OAuth status bar at the top.',
                          checked: config.showHealthBanner,
                          onChange: (next) => updateField('showHealthBanner', next)
                        })}
                      </div>

                      {/* Danger / Maintenance Reset Row */}
                      <div
                        className={`mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3.5 ${
                          isDark
                            ? 'border-[#3D222B] bg-[#21151B]'
                            : 'border-[#F8D7DC] bg-[#FFF6F7]'
                        }`}
                      >
                        <div>
                          <p className="text-[13.5px] font-semibold text-[#D63B4F]">
                            Reset Admin Console Presets
                          </p>
                          <p className={`mt-0.5 text-[12px] ${mutedText}`}>
                            Restore all locally configured platform, AI, and coin plan presets to defaults.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={handleResetDefaults}
                          className={`inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-[12.5px] font-semibold transition-colors ${
                            isDark
                              ? 'border-[#572A36] bg-[#2D1720] text-[#FF8D96] hover:bg-[#3A1E29]'
                              : 'border-[#F3B9C2] bg-white text-[#C8324B] hover:bg-[#FDECEF]'
                          }`}
                        >
                          <RotateCcw size={13} />
                          <span>Reset Defaults</span>
                        </button>
                      </div>
                    </section>
                  </>
                )}
              </div>
            </div>
          </div>
        </main>

        {/* Soft Floating Unsaved Changes Bar */}
        {hasUnsavedChanges && (
          <div
            className={`border-t px-4 py-3 sm:px-8 ${
              isDark
                ? 'border-[#292B40] bg-[#161825]/95 backdrop-blur-md'
                : 'border-[#E8E6F6] bg-white/95 backdrop-blur-md'
            }`}
          >
            <div className="mx-auto flex max-w-[1360px] flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-[13px]">
                <span className="h-2.5 w-2.5 rounded-full bg-[#8370F7]" />
                <span className="font-medium">You have unsaved admin configuration changes.</span>
              </div>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleDiscardChanges}
                  className={`rounded-full border px-4 py-1.5 text-[12.5px] font-semibold transition-colors ${
                    isDark
                      ? 'border-[#2D3046] text-[#C2C5DC] hover:bg-[#222436]'
                      : 'border-[#E5E4F3] text-[#5B5F7A] hover:bg-[#F4F3FC]'
                  }`}
                >
                  Discard
                </button>
                <button
                  type="button"
                  onClick={handleSavePlatformConfig}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#8370F7] px-5 py-1.5 text-[12.5px] font-semibold text-white shadow-[0_6px_16px_rgba(131,112,247,0.34)] transition-colors hover:bg-[#715CEB]"
                >
                  <Save size={13} />
                  <span>Save Changes</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default AdminSettings;
