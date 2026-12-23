import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coins,
  CreditCard,
  Edit3,
  Eye,
  HelpCircle,
  Image as ImageIcon,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Plus,
  QrCode,
  RefreshCw,
  Search,
  Settings,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  Users,
  X,
  XCircle
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { UserAvatar } from '../components/common';
import { RollingNumber } from '../components/admin/AdminMotion';
import { adminPopStyle } from '../components/admin/adminMotionStyles';
import * as api from '../services/api';
import type {
  ApiAdminCoinPackage,
  ApiAdminPaymentMethod,
  ApiAdminPaymentRequest,
  CoinBadgeTone,
  PaymentRequestStatus
} from '../types/quiz';

type AdminNavSection = 'dashboard' | 'users' | 'payments' | 'settings';
type CoinTabId = 'packages' | 'qr_accounts' | 'slips';

interface PackageFormState {
  name: string;
  subtitle: string;
  coins: string;
  priceMmk: string;
  badge: string;
  badgeTone: CoinBadgeTone;
  featured: boolean;
  perksText: string;
  isActive: boolean;
}

interface QrMethodDraft {
  accountName: string;
  accountNumber: string;
  note: string;
}

const ADMIN_NAV_ITEMS: {
  id: AdminNavSection;
  label: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
}[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'users', label: 'Users', icon: Users },
  { id: 'payments', label: 'Payments', icon: CreditCard },
  { id: 'settings', label: 'Settings', icon: Settings }
];

function formatMmkPerCoin(priceMmk: number, coins: number): string {
  if (coins <= 0) return '0';
  const rate = priceMmk / coins;
  return Number.isInteger(rate) ? String(rate) : rate.toFixed(1);
}

function formatProviderName(provider: string): string {
  const map: Record<string, string> = {
    kbzpay: 'KBZPay',
    wavepay: 'WavePay',
    ayapay: 'AYA Pay',
    uabpay: 'UAB Pay'
  };
  return map[provider.toLowerCase()] || provider.toUpperCase();
}

function formatTimeShort(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function emptyPackageForm(): PackageFormState {
  return {
    name: '',
    subtitle: '',
    coins: '60',
    priceMmk: '5000',
    badge: '',
    badgeTone: 'none',
    featured: false,
    perksText: 'About 4 mixed quizzes\nInstant balance update after approval\nPayment slip supported',
    isActive: true
  };
}

const GoldCoinEmblem: React.FC<{ isDark: boolean }> = ({ isDark }) => (
  <div
    className={`flex h-11 w-11 items-center justify-center rounded-2xl ${
      isDark ? 'bg-[#212438]' : 'bg-[#F4F6FA]'
    }`}
  >
    <svg viewBox="0 0 36 36" className="h-7 w-7" aria-hidden="true">
      <defs>
        <linearGradient id="qcGoldCoinRing" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FCE18A" />
          <stop offset="55%" stopColor="#F2B83C" />
          <stop offset="100%" stopColor="#D9931E" />
        </linearGradient>
      </defs>
      <circle cx="18" cy="18" r="16" fill="url(#qcGoldCoinRing)" />
      <circle
        cx="18"
        cy="18"
        r="12.5"
        fill="#FFF5D4"
        stroke="#E4A72C"
        strokeWidth="1.5"
      />
      <text
        x="18"
        y="22.8"
        textAnchor="middle"
        fill="#C98212"
        fontFamily="system-ui, -apple-system, sans-serif"
        fontSize="14"
        fontWeight="800"
      >
        Q
      </text>
    </svg>
  </div>
);

export const AdminCoinSystem: React.FC = () => {
  const {
    user,
    logout,
    resolvedTheme,
    setTheme,
    uiLanguage,
    getErrorMessage,
    openModal,
    showToast
  } = useApp();
  const navigate = useNavigate();

  const isDark = resolvedTheme === 'dark';

  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<CoinTabId>('packages');

  // 100% Real DB State
  const [packages, setPackages] = useState<ApiAdminCoinPackage[]>([]);
  const [qrAccounts, setQrAccounts] = useState<ApiAdminPaymentMethod[]>([]);
  const [slips, setSlips] = useState<ApiAdminPaymentRequest[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Add/Edit Package Modal
  const [packageModalOpen, setPackageModalOpen] = useState<boolean>(false);
  const [editingPackageId, setEditingPackageId] = useState<number | null>(null);
  const [packageForm, setPackageForm] = useState<PackageFormState>(() => emptyPackageForm());
  const [packageFormError, setPackageFormError] = useState<string>('');
  const [savingPackage, setSavingPackage] = useState<boolean>(false);

  // Inline QR Account Editing
  const [editingQrId, setEditingQrId] = useState<number | null>(null);
  const [qrDraft, setQrDraft] = useState<QrMethodDraft>({
    accountName: '',
    accountNumber: '',
    note: ''
  });
  const [savingQrId, setSavingQrId] = useState<number | null>(null);
  const [uploadingQrId, setUploadingQrId] = useState<number | null>(null);

  // Payment Slips Filter / Inspection
  const [slipFilter, setSlipFilter] = useState<'all' | PaymentRequestStatus>('all');
  const [slipSearch, setSlipSearch] = useState<string>('');
  const [inspectSlip, setInspectSlip] = useState<ApiAdminPaymentRequest | null>(null);
  const [reviewNote, setReviewNote] = useState<string>('');
  const [reviewingId, setReviewingId] = useState<number | null>(null);

  const loadAllData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [pkgRes, methodRes, slipRes] = await Promise.all([
        api.listAdminCoinPackages(uiLanguage),
        api.listAdminPaymentMethods(uiLanguage),
        api.listAdminPaymentRequests(undefined, uiLanguage)
      ]);
      setPackages(pkgRes);
      setQrAccounts(methodRes);
      setSlips(slipRes);
    } catch (err) {
      setLoadError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [getErrorMessage, uiLanguage]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadAllData();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadAllData]);

  // Derived Real Analytics KPIs
  const activePackagesCount = useMemo(
    () => packages.filter((p) => p.is_active).length,
    [packages]
  );

  const avgMmkPerCoin = useMemo(() => {
    const valid = packages.filter((p) => p.is_active && p.coins > 0);
    if (valid.length === 0) return 0;
    const sum = valid.reduce((acc, p) => acc + p.price_mmk / p.coins, 0);
    return Math.round(sum / valid.length);
  }, [packages]);

  const pendingSlipsCount = useMemo(
    () => slips.filter((s) => s.status === 'pending').length,
    [slips]
  );

  const approvedRevenueMmk = useMemo(
    () =>
      slips
        .filter((s) => s.status === 'approved')
        .reduce((acc, s) => acc + (s.amount_mmk || 0), 0),
    [slips]
  );

  const filteredSlips = useMemo(() => {
    const q = slipSearch.trim().toLowerCase();
    return slips.filter((s) => {
      if (slipFilter !== 'all' && s.status !== slipFilter) return false;
      if (!q) return true;
      return (
        (s.user_display_name || '').toLowerCase().includes(q) ||
        (s.user_email || '').toLowerCase().includes(q) ||
        s.transaction_id.toLowerCase().includes(q) ||
        s.sender_phone.toLowerCase().includes(q) ||
        s.provider.toLowerCase().includes(q)
      );
    });
  }, [slips, slipFilter, slipSearch]);

  // Real DB Package CRUD
  const openAddPackageModal = () => {
    setEditingPackageId(null);
    setPackageForm(emptyPackageForm());
    setPackageFormError('');
    setPackageModalOpen(true);
  };

  const openEditPackageModal = (pkg: ApiAdminCoinPackage) => {
    setEditingPackageId(pkg.id);
    setPackageForm({
      name: pkg.name,
      subtitle: pkg.subtitle,
      coins: String(pkg.coins),
      priceMmk: String(pkg.price_mmk),
      badge: pkg.badge,
      badgeTone: pkg.badge_tone,
      featured: pkg.featured,
      perksText: pkg.perks.join('\n'),
      isActive: pkg.is_active
    });
    setPackageFormError('');
    setPackageModalOpen(true);
  };

  const handleSavePackage = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = packageForm.name.trim();
    const coins = Math.round(Number(packageForm.coins));
    const priceMmk = Math.round(Number(packageForm.priceMmk));

    if (!trimmedName) {
      setPackageFormError('Package name is required.');
      return;
    }
    if (!Number.isFinite(coins) || coins <= 0) {
      setPackageFormError('Coin amount must be greater than 0.');
      return;
    }
    if (!Number.isFinite(priceMmk) || priceMmk < 100) {
      setPackageFormError('Price must be at least 100 MMK.');
      return;
    }

    const perks = packageForm.perksText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);

    const badge = packageForm.badge.trim();
    const badgeTone: CoinBadgeTone = badge
      ? packageForm.badgeTone === 'none'
        ? 'primary'
        : packageForm.badgeTone
      : 'none';

    setSavingPackage(true);
    setPackageFormError('');
    try {
      if (editingPackageId !== null) {
        const updated = await api.updateAdminCoinPackage(
          editingPackageId,
          {
            name: trimmedName,
            subtitle: packageForm.subtitle.trim(),
            coins,
            price_mmk: priceMmk,
            badge,
            badge_tone: badgeTone,
            featured: packageForm.featured,
            perks,
            is_active: packageForm.isActive
          },
          uiLanguage
        );
        setPackages((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
        showToast(`Updated "${updated.name}" in database.`, 'success');
      } else {
        const created = await api.createAdminCoinPackage(
          {
            name: trimmedName,
            subtitle: packageForm.subtitle.trim(),
            coins,
            price_mmk: priceMmk,
            badge,
            badge_tone: badgeTone,
            featured: packageForm.featured,
            perks,
            is_active: packageForm.isActive
          },
          uiLanguage
        );
        setPackages((prev) => [...prev, created]);
        showToast(`Created "${created.name}" in database.`, 'success');
      }
      setPackageModalOpen(false);
    } catch (err) {
      setPackageFormError(getErrorMessage(err));
    } finally {
      setSavingPackage(false);
    }
  };

  const handleTogglePackageActive = async (pkg: ApiAdminCoinPackage) => {
    try {
      const updated = await api.updateAdminCoinPackage(
        pkg.id,
        { is_active: !pkg.is_active },
        uiLanguage
      );
      setPackages((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      showToast(`${updated.name} ${updated.is_active ? 'activated' : 'hidden'}.`, 'info');
    } catch (err) {
      showToast(getErrorMessage(err), 'error');
    }
  };

  const handleDeletePackage = (pkg: ApiAdminCoinPackage) => {
    openModal({
      title: `Delete ${pkg.name}?`,
      message: `Permanently delete "${pkg.name}" (${pkg.coins} coins · ${pkg.price_mmk.toLocaleString()} MMK) from the database?`,
      confirmLabel: 'Delete package',
      onConfirm: () => {
        void (async () => {
          try {
            await api.deleteAdminCoinPackage(pkg.id, uiLanguage);
            setPackages((prev) => prev.filter((p) => p.id !== pkg.id));
            showToast(`Deleted "${pkg.name}".`, 'success');
          } catch (err) {
            showToast(getErrorMessage(err), 'error');
          }
        })();
      }
    });
  };

  // Real DB QR Account Handlers
  const startEditingQr = (acc: ApiAdminPaymentMethod) => {
    setEditingQrId(acc.id);
    setQrDraft({
      accountName: acc.account_name,
      accountNumber: acc.account_number,
      note: acc.note
    });
  };

  const saveEditingQr = async (acc: ApiAdminPaymentMethod) => {
    setSavingQrId(acc.id);
    try {
      const updated = await api.updateAdminPaymentMethod(
        acc.id,
        {
          account_name: qrDraft.accountName.trim() || acc.account_name,
          account_number: qrDraft.accountNumber.trim() || acc.account_number,
          note: qrDraft.note.trim()
        },
        uiLanguage
      );
      setQrAccounts((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      setEditingQrId(null);
      showToast(`Saved ${updated.name} details to database.`, 'success');
    } catch (err) {
      showToast(getErrorMessage(err), 'error');
    } finally {
      setSavingQrId(null);
    }
  };

  const handleToggleQrActive = async (acc: ApiAdminPaymentMethod) => {
    try {
      const updated = await api.updateAdminPaymentMethod(
        acc.id,
        { is_active: !acc.is_active },
        uiLanguage
      );
      setQrAccounts((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      showToast(`${updated.name} ${updated.is_active ? 'enabled' : 'disabled'}.`, 'info');
    } catch (err) {
      showToast(getErrorMessage(err), 'error');
    }
  };

  const handleQrImageUpload = (accountId: number, file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('Please select a PNG, JPG, or WebP QR code image.', 'warning');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      showToast('QR image must be under 2 MB.', 'warning');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : null;
      if (!dataUrl) return;
      setUploadingQrId(accountId);
      void (async () => {
        try {
          const updated = await api.updateAdminPaymentMethod(
            accountId,
            { qr_image: dataUrl },
            uiLanguage
          );
          setQrAccounts((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
          showToast('Receiving QR code saved to database.', 'success');
        } catch (err) {
          showToast(getErrorMessage(err), 'error');
        } finally {
          setUploadingQrId(null);
        }
      })();
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveQrImage = async (accountId: number) => {
    setUploadingQrId(accountId);
    try {
      const updated = await api.updateAdminPaymentMethod(
        accountId,
        { qr_image: null },
        uiLanguage
      );
      setQrAccounts((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      showToast('QR image removed from database.', 'info');
    } catch (err) {
      showToast(getErrorMessage(err), 'error');
    } finally {
      setUploadingQrId(null);
    }
  };

  // Real DB Slip Review Handlers
  const handleReviewSlip = async (
    slip: ApiAdminPaymentRequest,
    decision: 'approved' | 'rejected'
  ) => {
    setReviewingId(slip.id);
    try {
      const updated =
        decision === 'approved'
          ? await api.approveAdminPaymentRequest(
              slip.id,
              reviewNote.trim() || undefined,
              uiLanguage
            )
          : await api.rejectAdminPaymentRequest(
              slip.id,
              reviewNote.trim() || undefined,
              uiLanguage
            );
      setSlips((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
      showToast(
        decision === 'approved'
          ? `Approved +${slip.coins} coins for ${slip.user_display_name || slip.sender_name}.`
          : `Rejected payment slip ${slip.transaction_id}.`,
        decision === 'approved' ? 'success' : 'info'
      );
      setInspectSlip(null);
      setReviewNote('');
    } catch (err) {
      showToast(getErrorMessage(err), 'error');
    } finally {
      setReviewingId(null);
    }
  };

  const handleSignOut = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const sidebarBg = isDark
    ? 'border-[#242636] bg-[#12131D] text-[#E6E8F4]'
    : 'border-[#EAEAF5] bg-[#F6F5FD] text-[#1C1E2E]';
  const surfaceCard = isDark
    ? 'border-[#27293B] bg-[#181A26] text-[#F2F3FA]'
    : 'border-[#E8ECF4] bg-white text-[#141824] shadow-[0_8px_28px_rgba(15,23,42,0.045)]';
  const softInnerBox = isDark
    ? 'border-[#2A2D42] bg-[#131520]'
    : 'border-[#EAEFF7] bg-[#F8FAFD]';
  const mutedText = isDark ? 'text-[#969AB3]' : 'text-[#6B7280]';
  const inputClass = `w-full rounded-2xl border px-3.5 py-2.5 text-[13.5px] outline-none transition-all ${
    isDark
      ? 'border-[#2B2E44] bg-[#131520] text-[#F2F3FA] placeholder:text-[#6E728D] focus:border-[#3B62D6] focus:ring-2 focus:ring-[#3B62D6]/20'
      : 'border-[#E2E8F0] bg-[#FAFBFD] text-[#141824] placeholder:text-[#94A3B8] focus:border-[#3B62D6] focus:bg-white focus:ring-2 focus:ring-[#3B62D6]/15'
  }`;

  const renderSidebarContent = (isMobile: boolean) => (
    <div className="flex h-full flex-col justify-between px-3.5 py-5">
      <div>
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

        <nav className="flex flex-col gap-1.5" aria-label="Admin navigation">
          {ADMIN_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = item.id === 'payments';
            return (
              <button
                key={item.id}
                type="button"
                title={!isMobile && sidebarCollapsed ? item.label : undefined}
                aria-current={isActive ? 'page' : undefined}
                onClick={() => {
                  if (item.id === 'dashboard') {
                    navigate('/admin');
                    return;
                  }
                  if (item.id === 'users') {
                    navigate('/admin/users');
                    return;
                  }
                  if (item.id === 'payments') {
                    if (isMobile) setMobileMenuOpen(false);
                    return;
                  }
                  if (item.id === 'settings') {
                    navigate('/admin/settings');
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

      <div className="flex flex-col gap-4 pt-6">
        <div className="flex flex-col gap-1">
          <button
            type="button"
            title={!isMobile && sidebarCollapsed ? 'Help' : undefined}
            onClick={() => showToast('QuizClash Admin Credits & Payments', 'info')}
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

  const modalCoins = Math.max(0, Math.round(Number(packageForm.coins) || 0));
  const modalPrice = Math.max(0, Math.round(Number(packageForm.priceMmk) || 0));
  const modalRate = formatMmkPerCoin(modalPrice, modalCoins);

  return (
    <div
      className={`fixed inset-0 z-[100] flex overflow-hidden transition-colors ${
        isDark ? 'bg-[#10111A] text-[#F2F3FA]' : 'bg-[#F8FAFD] text-[#141824]'
      }`}
    >
      {/* Desktop Sidebar */}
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
      <div className="admin-page-enter flex min-w-0 flex-1 flex-col overflow-y-auto">
        <main className="mx-auto flex w-full max-w-[1360px] flex-1 flex-col gap-6 px-4 py-6 sm:px-8 lg:px-10">
          {/* Header Row */}
          <header
            style={adminPopStyle(0)}
            className="admin-pop-card flex flex-wrap items-start justify-between gap-4"
          >
            <div className="flex items-start gap-3">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open navigation menu"
                className={`mt-1 flex h-10 w-10 items-center justify-center rounded-full border lg:hidden ${
                  isDark
                    ? 'border-[#2A2C40] bg-[#171926] text-[#E6E8F4]'
                    : 'border-[#E2E8F0] bg-white text-[#141824]'
                }`}
              >
                <Menu size={18} />
              </button>
              <div>
                <p className="text-[11.5px] font-bold uppercase tracking-[0.12em] text-[#3B62D6]">
                  QUIZCLASH CREDITS · ADMIN
                </p>
                <h1 className="mt-1 text-[26px] font-extrabold tracking-tight sm:text-[32px]">
                  Manage coin packages
                </h1>
                <p className={`mt-1 text-[14px] ${mutedText}`}>
                  Add, edit, or remove coin bundles, receiving QR codes, and approve customer payment slips.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => void loadAllData()}
                disabled={loading}
                className={`inline-flex h-11 items-center gap-1.5 rounded-xl border px-4 text-[13px] font-medium transition-colors ${
                  isDark
                    ? 'border-[#2A2D42] bg-[#181A26] text-[#B8BCD4] hover:border-[#3B62D6]'
                    : 'border-[#E2E8F0] bg-white text-[#525B70] hover:border-[#3B62D6] hover:text-[#3B62D6]'
                }`}
              >
                <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
                <span className="hidden sm:inline">Refresh</span>
              </button>

              <button
                type="button"
                onClick={openAddPackageModal}
                className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-[#3B62D6] px-5 text-[13.5px] font-semibold text-white shadow-[0_8px_20px_rgba(59,98,214,0.28)] transition-colors hover:bg-[#2F52BD]"
              >
                <Plus size={16} />
                <span>Add Package</span>
              </button>

              <div
                className={`hidden items-center gap-2 rounded-full border py-1 pl-1.5 pr-3 xl:flex ${
                  isDark ? 'border-[#2A2C40] bg-[#181A26]' : 'border-[#E2E8F0] bg-white'
                }`}
              >
                <UserAvatar
                  avatarUrl={user?.avatar_url}
                  alt={user?.display_name || 'Admin'}
                  className="h-8 w-8 shrink-0 rounded-full object-cover"
                />
                <span className="text-[12.5px] font-semibold">{user?.display_name || 'Admin'}</span>
              </div>
            </div>
          </header>

          {loadError && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#FCA5A5]/60 bg-[#FEF2F2] px-4 py-3 text-xs font-medium text-[#B91C1C]"
            >
              <span>{loadError}</span>
              <button
                type="button"
                onClick={() => void loadAllData()}
                className="rounded-full bg-white px-3 py-1 font-semibold text-[#B91C1C]"
              >
                Retry
              </button>
            </div>
          )}

          {/* Top 4 Real Analytics Summary Cards */}
          <section
            aria-label="Coin package analytics"
            className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
          >
            <article
              style={adminPopStyle(1)}
              className={`admin-pop-card flex items-center justify-between gap-3 rounded-[22px] border p-5 ${surfaceCard}`}
            >
              <div>
                <p className={`text-[12.5px] font-medium ${mutedText}`}>Total Plans</p>
                <div className="mt-1.5 flex items-baseline gap-1.5 text-[28px] font-extrabold leading-none tracking-tight">
                  {loading ? '…' : <RollingNumber value={packages.length} delayMs={160} />}
                  <span className={`text-[13px] font-semibold ${mutedText}`}>
                    ({activePackagesCount} active)
                  </span>
                </div>
                <p className={`mt-2 text-[11.5px] ${mutedText}`}>Saved in database</p>
              </div>
              <div
                className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${
                  isDark ? 'bg-[#22325F] text-[#7DA4FF]' : 'bg-[#E8F0FE] text-[#3B62D6]'
                }`}
              >
                <Coins size={22} />
              </div>
            </article>

            <article
              style={adminPopStyle(2)}
              className={`admin-pop-card flex items-center justify-between gap-3 rounded-[22px] border p-5 ${surfaceCard}`}
            >
              <div>
                <p className={`text-[12.5px] font-medium ${mutedText}`}>Avg. Coin Rate</p>
                <div className="mt-1.5 flex items-baseline gap-1 text-[28px] font-extrabold leading-none tracking-tight">
                  {loading ? '…' : <RollingNumber value={avgMmkPerCoin} delayMs={230} />}
                  <span className={`text-[13.5px] font-semibold ${mutedText}`}>MMK</span>
                </div>
                <p className={`mt-2 text-[11.5px] ${mutedText}`}>Per coin across active plans</p>
              </div>
              <div
                className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${
                  isDark ? 'bg-[#252144] text-[#BCB2FF]' : 'bg-[#F1EEFF] text-[#6B58E8]'
                }`}
              >
                <QrCode size={22} />
              </div>
            </article>

            <article
              style={adminPopStyle(3)}
              className={`admin-pop-card flex items-center justify-between gap-3 rounded-[22px] border p-5 ${surfaceCard}`}
            >
              <div>
                <p className={`text-[12.5px] font-medium ${mutedText}`}>Pending QR Slips</p>
                <div className="mt-1.5 text-[28px] font-extrabold leading-none tracking-tight">
                  {loading ? '…' : <RollingNumber value={pendingSlipsCount} delayMs={300} />}
                </div>
                <p
                  className={`mt-2 text-[11.5px] ${
                    pendingSlipsCount > 0 ? 'font-semibold text-[#3B62D6]' : mutedText
                  }`}
                >
                  {pendingSlipsCount > 0 ? 'Waiting for review' : 'No pending slips'}
                </p>
              </div>
              <div
                className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${
                  isDark ? 'bg-[#2E2419] text-[#FBBF24]' : 'bg-[#FFF7E6] text-[#D97706]'
                }`}
              >
                <Clock size={22} />
              </div>
            </article>

            <article
              style={adminPopStyle(4)}
              className={`admin-pop-card flex items-center justify-between gap-3 rounded-[22px] border p-5 ${surfaceCard}`}
            >
              <div>
                <p className={`text-[12.5px] font-medium ${mutedText}`}>Approved Revenue</p>
                <div className="mt-1.5 flex items-baseline gap-1 text-[26px] font-extrabold leading-none tracking-tight">
                  {loading ? (
                    '…'
                  ) : (
                    <RollingNumber value={approvedRevenueMmk.toLocaleString()} delayMs={370} />
                  )}
                  <span className={`text-[13px] font-semibold ${mutedText}`}>MMK</span>
                </div>
                <p className={`mt-2 text-[11.5px] ${mutedText}`}>From verified QR transfers</p>
              </div>
              <div
                className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${
                  isDark ? 'bg-[#173028] text-[#4ADE80]' : 'bg-[#E7F9EE] text-[#15803D]'
                }`}
              >
                <CheckCircle2 size={22} />
              </div>
            </article>
          </section>

          {/* Clean Section Switcher Tabs */}
          <div
            style={adminPopStyle(5)}
            className="admin-pop-card flex flex-wrap items-center justify-between gap-3"
          >
            <div
              role="tablist"
              aria-label="Coin system sections"
              className={`inline-flex flex-wrap items-center gap-1.5 rounded-2xl border p-1.5 ${
                isDark ? 'border-[#27293B] bg-[#161824]' : 'border-[#E5EAF2] bg-white'
              }`}
            >
              {(
                [
                  { id: 'packages', label: 'Coin Packages', count: packages.length },
                  {
                    id: 'qr_accounts',
                    label: 'QR Payment Accounts',
                    count: qrAccounts.filter((q) => q.is_active).length
                  },
                  { id: 'slips', label: 'Slip Verification', count: pendingSlipsCount }
                ] as { id: CoinTabId; label: string; count: number }[]
              ).map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveTab(tab.id)}
                    className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-[13px] font-semibold transition-all ${
                      active
                        ? 'bg-[#3B62D6] text-white shadow-[0_4px_14px_rgba(59,98,214,0.28)]'
                        : isDark
                        ? 'text-[#B2B6CE] hover:text-white'
                        : 'text-[#545D73] hover:text-[#141824]'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                        active
                          ? 'bg-white/20 text-white'
                          : isDark
                          ? 'bg-[#232638] text-[#C8CBE0]'
                          : 'bg-[#F1F5F9] text-[#3B62D6]'
                      }`}
                    >
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* TAB 1: REAL DB COIN PACKAGES */}
          {activeTab === 'packages' && (
            <div key="tab-packages" className="space-y-6 pt-2">
              {loading ? (
                <div className={`rounded-3xl border py-16 text-center text-sm ${surfaceCard} ${mutedText}`}>
                  Loading coin packages from database…
                </div>
              ) : packages.length === 0 ? (
                <div
                  className={`flex flex-col items-center justify-center rounded-3xl border py-16 text-center ${surfaceCard}`}
                >
                  <Coins size={34} className="mb-3 text-[#3B62D6]" />
                  <h2 className="text-[16px] font-bold">No coin packages in database</h2>
                  <p className={`mt-1 text-[13px] ${mutedText}`}>
                    Click Add Package to create your first coin package.
                  </p>
                  <button
                    type="button"
                    onClick={openAddPackageModal}
                    className="mt-4 rounded-xl bg-[#3B62D6] px-5 py-2.5 text-[13px] font-semibold text-white"
                  >
                    + Add Package
                  </button>
                </div>
              ) : (
                <section
                  aria-label="Coin packages"
                  className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4"
                >
                  {packages.map((pkg, idx) => {
                    const rateStr = formatMmkPerCoin(pkg.price_mmk, pkg.coins);
                    const isFeatured = pkg.featured;

                    return (
                      <article
                        key={pkg.id}
                        style={adminPopStyle(idx, { baseMs: 60, stepMs: 75 })}
                        className={`admin-pop-card relative flex flex-col justify-between rounded-[24px] p-6 transition-all ${
                          isFeatured
                            ? isDark
                              ? 'border-2 border-[#4B74EE] bg-[#181B29] shadow-[0_14px_34px_rgba(59,98,214,0.22)]'
                              : 'border-2 border-[#3B62D6] bg-white shadow-[0_14px_34px_rgba(59,98,214,0.12)]'
                            : isDark
                            ? 'border border-[#272A3D] bg-[#181A26]'
                            : 'border border-[#E9EDF5] bg-white shadow-[0_8px_28px_rgba(15,23,42,0.045)]'
                        } ${!pkg.is_active ? 'opacity-65' : ''}`}
                      >
                        {pkg.badge && (
                          <span
                            className={`absolute -top-3.5 right-4 rounded-full px-3.5 py-1 text-[10.5px] font-bold uppercase tracking-wider shadow-sm ${
                              pkg.badge_tone === 'dark'
                                ? 'bg-[#161923] text-white'
                                : 'bg-[#3B62D6] text-white'
                            }`}
                          >
                            {pkg.badge}
                          </span>
                        )}

                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <GoldCoinEmblem isDark={isDark} />

                            <div className="flex items-center gap-2">
                              {!pkg.is_active && (
                                <span
                                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                                    isDark
                                      ? 'bg-[#2A2C3E] text-[#9CA3AF]'
                                      : 'bg-[#F1F5F9] text-[#64748B]'
                                  }`}
                                >
                                  Hidden
                                </span>
                              )}
                              <button
                                type="button"
                                role="switch"
                                aria-checked={pkg.is_active}
                                aria-label={`Toggle ${pkg.name} active`}
                                onClick={() => void handleTogglePackageActive(pkg)}
                                className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-colors ${
                                  pkg.is_active
                                    ? 'bg-[#3B62D6]'
                                    : isDark
                                    ? 'bg-[#2C2F45]'
                                    : 'bg-[#DCE2EC]'
                                }`}
                              >
                                <span
                                  className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                                    pkg.is_active ? 'translate-x-4' : 'translate-x-0'
                                  }`}
                                />
                              </button>
                            </div>
                          </div>

                          <h2 className="mt-5 text-[19px] font-bold tracking-tight">{pkg.name}</h2>
                          <p className={`mt-1.5 min-h-[38px] text-[13px] leading-relaxed ${mutedText}`}>
                            {pkg.subtitle}
                          </p>

                          <div className="mt-5">
                            <div className="flex items-baseline gap-1.5">
                              <span className="text-[32px] font-extrabold leading-none tracking-tight">
                                <RollingNumber value={pkg.coins} delayMs={180 + idx * 70} />
                              </span>
                              <span className={`text-[13.5px] font-medium ${mutedText}`}>coins</span>
                            </div>

                            <div className="mt-2.5 text-[17px] font-bold tracking-tight">
                              {pkg.price_mmk.toLocaleString()} MMK
                            </div>

                            <p className={`mt-0.5 text-[12px] ${mutedText}`}>
                              {rateStr} MMK per coin
                            </p>
                          </div>

                          <div
                            className={`mt-5 border-t pt-4 ${
                              isDark ? 'border-[#25283B]' : 'border-[#F1F5F9]'
                            }`}
                          >
                            <ul className="space-y-2.5">
                              {pkg.perks.map((perk, pIdx) => (
                                <li
                                  key={pIdx}
                                  className={`flex items-start gap-2 text-[12.5px] leading-snug ${
                                    isDark ? 'text-[#C8CCE0]' : 'text-[#4B5563]'
                                  }`}
                                >
                                  <span
                                    className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full ${
                                      isFeatured
                                        ? isDark
                                          ? 'bg-[#22325F] text-[#7DA4FF]'
                                          : 'bg-[#E8F0FE] text-[#3B62D6]'
                                        : isDark
                                        ? 'bg-[#232638] text-[#9EA4BE]'
                                        : 'bg-[#F1F5F9] text-[#64748B]'
                                    }`}
                                  >
                                    <Check size={10} strokeWidth={3} />
                                  </span>
                                  <span>{perk}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        </div>

                        <div className="mt-6 flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openEditPackageModal(pkg)}
                            className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2.5 text-[13px] font-semibold transition-all ${
                              isFeatured
                                ? 'bg-[#3B62D6] text-white shadow-[0_6px_16px_rgba(59,98,214,0.28)] hover:bg-[#2F52BD]'
                                : isDark
                                ? 'bg-[#222538] text-[#E6E8F4] hover:bg-[#2B2F47]'
                                : 'bg-[#EEF2F6] text-[#1E293B] hover:bg-[#E2E8F0]'
                            }`}
                          >
                            <Edit3 size={14} />
                            <span>Edit {pkg.name.replace(/\s+Pack$/i, '')}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDeletePackage(pkg)}
                            aria-label={`Delete ${pkg.name}`}
                            title={`Delete ${pkg.name}`}
                            className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition-colors ${
                              isDark
                                ? 'border-[#3E242E] bg-[#24161D] text-[#FF8D96] hover:bg-[#351D28]'
                                : 'border-[#F5D0D6] bg-[#FFF6F7] text-[#D13948] hover:bg-[#FDECEF]'
                            }`}
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </section>
              )}

              <div
                style={adminPopStyle(4, { baseMs: 120, stepMs: 75 })}
                className={`admin-pop-card rounded-2xl border px-5 py-3.5 text-center text-[12.5px] ${surfaceCard}`}
              >
                <span className="font-bold">Secure manual payment:</span>{' '}
                <span className={mutedText}>
                  Customers choose a package, scan KBZPay, WavePay, AYA Pay, or UAB Pay QR, then submit their transaction ID and payment slip screenshot for admin approval.
                </span>
              </div>
            </div>
          )}

          {/* TAB 2: REAL DB QR PAYMENT ACCOUNTS */}
          {activeTab === 'qr_accounts' && (
            <div key="tab-qr" className="space-y-5">
              <section
                aria-label="Receiving QR payment accounts"
                className="grid grid-cols-1 gap-5 md:grid-cols-2"
              >
                {qrAccounts.map((acc, idx) => {
                  const isEditing = editingQrId === acc.id;
                  return (
                    <article
                      key={acc.id}
                      style={adminPopStyle(idx, { baseMs: 50, stepMs: 75 })}
                      className={`admin-pop-card rounded-[24px] border p-5 ${surfaceCard} ${
                        !acc.is_active ? 'opacity-65' : ''
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <span
                            className="flex h-10 w-10 items-center justify-center rounded-2xl text-white shadow-xs"
                            style={{ backgroundColor: acc.accent_color }}
                          >
                            <QrCode size={18} />
                          </span>
                          <div>
                            <h3 className="text-[16px] font-bold">{acc.name}</h3>
                            <p className={`text-[12px] ${mutedText}`}>
                              {acc.account_name} · {acc.account_number}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          {isEditing ? (
                            <>
                              <button
                                type="button"
                                disabled={savingQrId === acc.id}
                                onClick={() => setEditingQrId(null)}
                                className={`rounded-xl border px-3 py-1 text-[12px] font-semibold transition-colors ${
                                  isDark
                                    ? 'border-[#2E3148] bg-[#1E2032] text-[#B8BCD4] hover:text-white'
                                    : 'border-[#E2E8F0] bg-[#F8FAFD] text-[#525B70] hover:text-[#141824]'
                                }`}
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                disabled={savingQrId === acc.id}
                                onClick={() => void saveEditingQr(acc)}
                                className="rounded-xl bg-[#3B62D6] px-3.5 py-1 text-[12px] font-semibold text-white hover:bg-[#2F52BD] disabled:opacity-50"
                              >
                                {savingQrId === acc.id ? 'Saving...' : 'Save'}
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => startEditingQr(acc)}
                              className={`rounded-xl border px-3 py-1 text-[12px] font-semibold transition-colors ${
                                isDark
                                  ? 'border-[#2E3148] bg-[#1E2032] text-[#C8CBE0] hover:border-[#3B62D6]'
                                  : 'border-[#E2E8F0] bg-[#F8FAFD] text-[#475569] hover:border-[#3B62D6]'
                              }`}
                            >
                              Edit
                            </button>
                          )}

                          <button
                            type="button"
                            role="switch"
                            aria-checked={acc.is_active}
                            aria-label={`Toggle ${acc.name}`}
                            onClick={() => void handleToggleQrActive(acc)}
                            className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-colors ${
                              acc.is_active
                                ? 'bg-[#3B62D6]'
                                : isDark
                                ? 'bg-[#2C2F45]'
                                : 'bg-[#DCE2EC]'
                            }`}
                          >
                            <span
                              className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                                acc.is_active ? 'translate-x-4' : 'translate-x-0'
                              }`}
                            />
                          </button>
                        </div>
                      </div>

                      <div className="mt-4 flex flex-col gap-4 sm:flex-row">
                        <div
                          className={`flex w-full shrink-0 flex-col items-center justify-center rounded-2xl border p-3 sm:w-[152px] ${softInnerBox}`}
                        >
                          {acc.qr_image ? (
                            <img
                              src={acc.qr_image}
                              alt={`${acc.name} receiving QR`}
                              className="h-28 w-28 rounded-xl bg-white object-contain p-1"
                            />
                          ) : (
                            <div
                              className={`flex h-28 w-28 flex-col items-center justify-center rounded-xl border border-dashed text-center ${
                                isDark
                                  ? 'border-[#333752] bg-[#191B2A] text-[#8E93AE]'
                                  : 'border-[#CBD5E1] bg-white text-[#64748B]'
                              }`}
                            >
                              <QrCode size={30} className="mb-1 opacity-75" />
                              <span className="text-[10.5px] font-medium">No QR uploaded</span>
                            </div>
                          )}

                          <label className="mt-2.5 inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#3B62D6]/12 px-3 py-1 text-[11.5px] font-semibold text-[#3B62D6] transition-colors hover:bg-[#3B62D6]/20">
                            <Upload size={12} />
                            <span>
                              {uploadingQrId === acc.id
                                ? 'Saving...'
                                : acc.qr_image
                                ? 'Replace QR'
                                : 'Upload QR'}
                            </span>
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              disabled={uploadingQrId === acc.id}
                              className="hidden"
                              onChange={(e) => {
                                handleQrImageUpload(acc.id, e.target.files?.[0]);
                                e.target.value = '';
                              }}
                            />
                          </label>

                          {acc.qr_image && (
                            <button
                              type="button"
                              disabled={uploadingQrId === acc.id}
                              onClick={() => void handleRemoveQrImage(acc.id)}
                              className="mt-1.5 text-[11px] font-medium text-[#EF4444] transition-opacity hover:underline disabled:opacity-50"
                            >
                              Remove QR
                            </button>
                          )}
                        </div>

                        <div className="min-w-0 flex-1 space-y-2.5">
                          {isEditing ? (
                            <>
                              <div>
                                <label className="mb-1 block text-[11.5px] font-semibold">
                                  Account Holder Name
                                </label>
                                <input
                                  type="text"
                                  value={qrDraft.accountName}
                                  onChange={(e) =>
                                    setQrDraft((d) => ({ ...d, accountName: e.target.value }))
                                  }
                                  className={inputClass}
                                />
                              </div>
                              <div>
                                <label className="mb-1 block text-[11.5px] font-semibold">
                                  Phone / Account Number
                                </label>
                                <input
                                  type="text"
                                  value={qrDraft.accountNumber}
                                  onChange={(e) =>
                                    setQrDraft((d) => ({ ...d, accountNumber: e.target.value }))
                                  }
                                  className={inputClass}
                                />
                              </div>
                              <div>
                                <label className="mb-1 block text-[11.5px] font-semibold">
                                  Customer Instructions
                                </label>
                                <input
                                  type="text"
                                  value={qrDraft.note}
                                  onChange={(e) =>
                                    setQrDraft((d) => ({ ...d, note: e.target.value }))
                                  }
                                  className={inputClass}
                                />
                              </div>
                            </>
                          ) : (
                            <div className="space-y-2 text-[13px]">
                              <div className={`rounded-2xl border px-3.5 py-2.5 ${softInnerBox}`}>
                                <p className={`text-[11px] font-medium uppercase ${mutedText}`}>
                                  Account Name
                                </p>
                                <p className="font-semibold">{acc.account_name}</p>
                              </div>
                              <div className={`rounded-2xl border px-3.5 py-2.5 ${softInnerBox}`}>
                                <p className={`text-[11px] font-medium uppercase ${mutedText}`}>
                                  Phone / Account Number
                                </p>
                                <p className="font-mono font-semibold">{acc.account_number}</p>
                              </div>
                              <p className={`text-[12px] leading-relaxed ${mutedText}`}>{acc.note}</p>
                            </div>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </section>
            </div>
          )}

          {/* TAB 3: REAL DB CUSTOMER PAYMENT SLIPS */}
          {activeTab === 'slips' && (
            <div key="tab-slips" className="space-y-4">
              <section
                style={adminPopStyle(0, { baseMs: 50, stepMs: 70 })}
                className={`admin-pop-card overflow-hidden rounded-[24px] border ${surfaceCard}`}
              >
                <div
                  className={`flex flex-wrap items-center justify-between gap-3 border-b px-5 py-4 ${
                    isDark ? 'border-[#25283B]' : 'border-[#EEF2F6]'
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      ['all', 'pending', 'approved', 'rejected'] as (
                        | 'all'
                        | PaymentRequestStatus
                      )[]
                    ).map((st) => {
                      const active = slipFilter === st;
                      return (
                        <button
                          key={st}
                          type="button"
                          onClick={() => setSlipFilter(st)}
                          className={`rounded-full px-3.5 py-1.5 text-[12.5px] font-semibold capitalize transition-colors ${
                            active
                              ? 'bg-[#3B62D6] text-white'
                              : isDark
                              ? 'bg-[#202234] text-[#B4B7CE] hover:text-white'
                              : 'bg-[#F1F5F9] text-[#525B70] hover:text-[#141824]'
                          }`}
                        >
                          {st}
                        </button>
                      );
                    })}
                  </div>

                  <div
                    className={`flex h-9 items-center gap-2 rounded-full border px-3.5 ${
                      isDark ? 'border-[#2B2E44] bg-[#131520]' : 'border-[#E2E8F0] bg-[#F8FAFD]'
                    }`}
                  >
                    <Search size={14} className={mutedText} />
                    <input
                      type="text"
                      value={slipSearch}
                      onChange={(e) => setSlipSearch(e.target.value)}
                      placeholder="Search user, phone, Tx ID..."
                      className="w-44 bg-transparent text-[12.5px] outline-none sm:w-56"
                    />
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full min-w-[780px] border-collapse text-left">
                    <thead>
                      <tr
                        className={`border-b text-[11px] font-semibold uppercase tracking-wider ${
                          isDark
                            ? 'border-[#25283B] bg-[#141622] text-[#8E93AE]'
                            : 'border-[#EEF2F6] bg-[#F8FAFD] text-[#64748B]'
                        }`}
                      >
                        <th className="py-3 pl-5 pr-3">Customer</th>
                        <th className="px-3 py-3">Provider &amp; Tx ID</th>
                        <th className="px-3 py-3">Coins / Amount</th>
                        <th className="px-3 py-3">Payment Slip</th>
                        <th className="px-3 py-3">Status</th>
                        <th className="py-3 pl-3 pr-5 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody
                      className={`divide-y ${isDark ? 'divide-[#232638]' : 'divide-[#F1F5F9]'}`}
                    >
                      {loading ? (
                        <tr>
                          <td colSpan={6} className={`py-10 text-center text-[13px] ${mutedText}`}>
                            Loading payment slips from database…
                          </td>
                        </tr>
                      ) : filteredSlips.length === 0 ? (
                        <tr>
                          <td colSpan={6} className={`py-12 text-center text-[13px] ${mutedText}`}>
                            No payment slips submitted yet.
                          </td>
                        </tr>
                      ) : (
                        filteredSlips.map((slip, rowIdx) => (
                          <tr
                            key={slip.id}
                            style={adminPopStyle(rowIdx, { baseMs: 90, stepMs: 45 })}
                            className={`admin-row-pop transition-colors ${
                              isDark ? 'hover:bg-[#1E2030]/60' : 'hover:bg-[#F8FAFD]'
                            }`}
                          >
                            <td className="py-3.5 pl-5 pr-3">
                              <p className="text-[13.5px] font-semibold">
                                {slip.user_display_name || slip.sender_name}
                              </p>
                              <p className={`text-[12px] ${mutedText}`}>
                                {slip.user_email || slip.sender_phone}
                              </p>
                              <p className={`mt-0.5 text-[11px] ${mutedText}`}>
                                {formatTimeShort(slip.created_at)}
                              </p>
                            </td>

                            <td className="px-3 py-3.5">
                              <span
                                className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                                  isDark
                                    ? 'bg-[#22325F] text-[#7DA4FF]'
                                    : 'bg-[#E8F0FE] text-[#3B62D6]'
                                }`}
                              >
                                {formatProviderName(slip.provider)}
                              </span>
                              <p className="mt-1 font-mono text-[12px] font-medium">
                                {slip.transaction_id}
                              </p>
                              <p className={`text-[11.5px] ${mutedText}`}>{slip.sender_phone}</p>
                            </td>

                            <td className="px-3 py-3.5">
                              <p className="text-[14px] font-bold text-[#3B62D6]">
                                +{slip.coins.toLocaleString()} coins
                              </p>
                              <p className="text-[12.5px] font-semibold">
                                {slip.amount_mmk.toLocaleString()} MMK
                              </p>
                              {slip.note && <p className={`text-[11px] ${mutedText}`}>{slip.note}</p>}
                            </td>

                            <td className="px-3 py-3.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setInspectSlip(slip);
                                  setReviewNote(slip.admin_note || '');
                                }}
                                className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-[12px] font-semibold transition-colors ${
                                  isDark
                                    ? 'border-[#2E3148] bg-[#1E2032] text-[#D8DBF2] hover:border-[#3B62D6]'
                                    : 'border-[#E2E8F0] bg-[#F8FAFD] text-[#334155] hover:border-[#3B62D6]'
                                }`}
                              >
                                <ImageIcon size={14} className="text-[#3B62D6]" />
                                <span>View Slip</span>
                                <Eye size={13} />
                              </button>
                            </td>

                            <td className="px-3 py-3.5">
                              {slip.status === 'approved' && (
                                <span
                                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11.5px] font-semibold ${
                                    isDark
                                      ? 'bg-[#173028] text-[#4ADE80]'
                                      : 'bg-[#E7F9EE] text-[#15803D]'
                                  }`}
                                >
                                  <CheckCircle2 size={12} />
                                  Approved
                                </span>
                              )}
                              {slip.status === 'pending' && (
                                <span
                                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11.5px] font-semibold ${
                                    isDark
                                      ? 'bg-[#2E2419] text-[#FBBF24]'
                                      : 'bg-[#FFF7E6] text-[#D97706]'
                                  }`}
                                >
                                  <Clock size={12} />
                                  Pending
                                </span>
                              )}
                              {slip.status === 'rejected' && (
                                <span
                                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11.5px] font-semibold ${
                                    isDark
                                      ? 'bg-[#3A1E25] text-[#FF8D96]'
                                      : 'bg-[#FDECEC] text-[#D13948]'
                                  }`}
                                >
                                  <XCircle size={12} />
                                  Rejected
                                </span>
                              )}
                            </td>

                            <td className="py-3.5 pl-3 pr-5 text-right">
                              {slip.status === 'pending' ? (
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    disabled={reviewingId === slip.id}
                                    onClick={() => void handleReviewSlip(slip, 'approved')}
                                    className="inline-flex items-center gap-1 rounded-full bg-[#16A34A] px-3 py-1.5 text-[12px] font-semibold text-white transition-colors hover:bg-[#15803D] disabled:opacity-50"
                                  >
                                    <Check size={13} />
                                    <span>Approve</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={reviewingId === slip.id}
                                    onClick={() => void handleReviewSlip(slip, 'rejected')}
                                    className={`inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-[12px] font-semibold transition-colors disabled:opacity-50 ${
                                      isDark
                                        ? 'border-[#572A36] bg-[#2D1720] text-[#FF8D96] hover:bg-[#3A1E29]'
                                        : 'border-[#F3B9C2] bg-[#FFF6F7] text-[#C8324B] hover:bg-[#FDECEF]'
                                    }`}
                                  >
                                    <X size={13} />
                                    <span>Reject</span>
                                  </button>
                                </div>
                              ) : (
                                <span className={`text-[12px] ${mutedText}`}>
                                  {slip.admin_note || 'Reviewed'}
                                </span>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}
        </main>
      </div>

      {/* ADD / EDIT COIN PACKAGE MODAL */}
      {packageModalOpen && (
        <div className="fixed inset-0 z-[140] flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
            onClick={() => setPackageModalOpen(false)}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="pkg-modal-title"
            className={`admin-pop-card relative z-10 max-h-[92vh] w-full max-w-[540px] overflow-y-auto rounded-3xl border p-6 shadow-2xl ${
              isDark
                ? 'border-[#2B2E44] bg-[#181A26] text-[#F2F3FA]'
                : 'border-[#E2E8F0] bg-white text-[#141824]'
            }`}
          >
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h2 id="pkg-modal-title" className="text-[19px] font-bold">
                  {editingPackageId !== null ? 'Edit Coin Package' : 'Add New Coin Package'}
                </h2>
                <p className={`mt-0.5 text-[12.5px] ${mutedText}`}>
                  Changes are saved directly to the database
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPackageModalOpen(false)}
                aria-label="Close modal"
                className={`rounded-full p-2 transition-colors ${
                  isDark ? 'hover:bg-[#25283B]' : 'hover:bg-[#F1F5F9]'
                }`}
              >
                <X size={17} />
              </button>
            </div>

            <form onSubmit={(e) => void handleSavePackage(e)} className="space-y-4">
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-[12.5px] font-semibold">Package Name</label>
                  <input
                    type="text"
                    value={packageForm.name}
                    onChange={(e) => setPackageForm((p) => ({ ...p, name: e.target.value }))}
                    placeholder="e.g. Starter Pack"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-[12.5px] font-semibold">
                    Top Badge (optional)
                  </label>
                  <input
                    type="text"
                    value={packageForm.badge}
                    onChange={(e) => setPackageForm((p) => ({ ...p, badge: e.target.value }))}
                    placeholder="MOST POPULAR / BEST VALUE"
                    className={inputClass}
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-[12.5px] font-semibold">Short Description</label>
                <input
                  type="text"
                  value={packageForm.subtitle}
                  onChange={(e) => setPackageForm((p) => ({ ...p, subtitle: e.target.value }))}
                  placeholder="A simple first top-up for trying more quiz styles."
                  className={inputClass}
                />
              </div>

              <div className="grid grid-cols-2 gap-3.5">
                <div>
                  <label className="mb-1.5 block text-[12.5px] font-semibold">Coins</label>
                  <input
                    type="number"
                    min={1}
                    value={packageForm.coins}
                    onChange={(e) => setPackageForm((p) => ({ ...p, coins: e.target.value }))}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-[12.5px] font-semibold">Price (MMK)</label>
                  <input
                    type="number"
                    min={100}
                    step={500}
                    value={packageForm.priceMmk}
                    onChange={(e) => setPackageForm((p) => ({ ...p, priceMmk: e.target.value }))}
                    className={inputClass}
                  />
                </div>
              </div>

              <div
                className={`flex items-center justify-between rounded-2xl border px-4 py-2.5 text-[12.5px] ${softInnerBox}`}
              >
                <span className={mutedText}>Calculated rate</span>
                <span className="font-bold text-[#3B62D6]">{modalRate} MMK per coin</span>
              </div>

              <div>
                <label className="mb-1.5 block text-[12.5px] font-semibold">
                  Card Perks (one per line)
                </label>
                <textarea
                  rows={3}
                  value={packageForm.perksText}
                  onChange={(e) => setPackageForm((p) => ({ ...p, perksText: e.target.value }))}
                  className={inputClass}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="text-[12px] font-semibold">Badge style:</span>
                  {(
                    [
                      { id: 'primary', label: 'Blue' },
                      { id: 'dark', label: 'Dark' }
                    ] as { id: CoinBadgeTone; label: string }[]
                  ).map((tone) => (
                    <button
                      key={tone.id}
                      type="button"
                      onClick={() => setPackageForm((p) => ({ ...p, badgeTone: tone.id }))}
                      className={`rounded-full px-3 py-1 text-[11.5px] font-semibold transition-all ${
                        packageForm.badgeTone === tone.id
                          ? tone.id === 'dark'
                            ? 'bg-[#161923] text-white'
                            : 'bg-[#3B62D6] text-white'
                          : isDark
                          ? 'bg-[#232638] text-[#B4B7CE]'
                          : 'bg-[#F1F5F9] text-[#525B70]'
                      }`}
                    >
                      {tone.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-4 text-[12.5px] font-semibold">
                  <label className="inline-flex cursor-pointer items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={packageForm.featured}
                      onChange={(e) =>
                        setPackageForm((p) => ({ ...p, featured: e.target.checked }))
                      }
                      className="h-4 w-4 accent-[#3B62D6]"
                    />
                    <span>Highlight border</span>
                  </label>
                  <label className="inline-flex cursor-pointer items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={packageForm.isActive}
                      onChange={(e) =>
                        setPackageForm((p) => ({ ...p, isActive: e.target.checked }))
                      }
                      className="h-4 w-4 accent-[#3B62D6]"
                    />
                    <span>Active</span>
                  </label>
                </div>
              </div>

              {packageFormError && (
                <p className="text-[12.5px] font-medium text-[#E04356]">{packageFormError}</p>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setPackageModalOpen(false)}
                  className={`rounded-xl border px-4 py-2 text-[13px] font-semibold ${
                    isDark
                      ? 'border-[#2E3148] text-[#C2C5DC] hover:bg-[#222436]'
                      : 'border-[#E2E8F0] text-[#475569] hover:bg-[#F8FAFD]'
                  }`}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingPackage}
                  className="rounded-xl bg-[#3B62D6] px-5 py-2 text-[13px] font-semibold text-white shadow-[0_6px_16px_rgba(59,98,214,0.28)] transition-colors hover:bg-[#2F52BD] disabled:opacity-50"
                >
                  {savingPackage
                    ? 'Saving...'
                    : editingPackageId !== null
                    ? 'Save Package'
                    : 'Create Package'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* SLIP INSPECTION LIGHTBOX MODAL */}
      {inspectSlip && (
        <div className="fixed inset-0 z-[140] flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/55 backdrop-blur-[2px]"
            onClick={() => setInspectSlip(null)}
          />
          <div
            role="dialog"
            aria-modal="true"
            className={`admin-pop-card relative z-10 grid max-h-[90vh] w-full max-w-[780px] grid-cols-1 gap-5 overflow-y-auto rounded-3xl border p-6 shadow-2xl md:grid-cols-2 ${
              isDark
                ? 'border-[#2B2E44] bg-[#181A26] text-[#F2F3FA]'
                : 'border-[#E2E8F0] bg-white text-[#141824]'
            }`}
          >
            <div className={`flex flex-col items-center justify-center rounded-2xl border p-3 ${softInnerBox}`}>
              {inspectSlip.receipt_image ? (
                <img
                  src={inspectSlip.receipt_image}
                  alt={`Payment screenshot ${inspectSlip.transaction_id}`}
                  className="max-h-[420px] w-full rounded-xl object-contain"
                />
              ) : (
                <div className={`py-20 text-center text-[13px] ${mutedText}`}>
                  No screenshot image attached
                </div>
              )}
            </div>

            <div className="flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-[18px] font-bold">Verify Payment Slip</h3>
                    <p className={`text-[12px] ${mutedText}`}>
                      {formatProviderName(inspectSlip.provider)} ·{' '}
                      {formatTimeShort(inspectSlip.created_at)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setInspectSlip(null)}
                    aria-label="Close slip preview"
                    className={`rounded-full p-1.5 ${
                      isDark ? 'hover:bg-[#25283B]' : 'hover:bg-[#F1F5F9]'
                    }`}
                  >
                    <X size={17} />
                  </button>
                </div>

                <div className="mt-4 space-y-2.5 text-[13px]">
                  <div className={`flex justify-between rounded-2xl border px-3.5 py-2.5 ${softInnerBox}`}>
                    <span className={mutedText}>Customer</span>
                    <span className="font-semibold">
                      {inspectSlip.user_display_name || inspectSlip.sender_name}
                    </span>
                  </div>
                  <div className={`flex justify-between rounded-2xl border px-3.5 py-2.5 ${softInnerBox}`}>
                    <span className={mutedText}>Sender Phone</span>
                    <span className="font-mono font-semibold">{inspectSlip.sender_phone}</span>
                  </div>
                  <div className={`flex justify-between rounded-2xl border px-3.5 py-2.5 ${softInnerBox}`}>
                    <span className={mutedText}>Transaction ID</span>
                    <span className="font-mono font-semibold text-[#3B62D6]">
                      {inspectSlip.transaction_id}
                    </span>
                  </div>
                  <div className={`flex justify-between rounded-2xl border px-3.5 py-2.5 ${softInnerBox}`}>
                    <span className={mutedText}>Coins &amp; Amount</span>
                    <span className="font-bold">
                      +{inspectSlip.coins} coins · {inspectSlip.amount_mmk.toLocaleString()} MMK
                    </span>
                  </div>
                </div>

                <div className="mt-4">
                  <label className="mb-1.5 block text-[12px] font-semibold">
                    Admin Note (optional)
                  </label>
                  <input
                    type="text"
                    value={reviewNote}
                    onChange={(e) => setReviewNote(e.target.value)}
                    placeholder="e.g. Confirmed in KBZPay statement"
                    disabled={inspectSlip.status !== 'pending'}
                    className={inputClass}
                  />
                </div>
              </div>

              {inspectSlip.status === 'pending' ? (
                <div className="flex items-center gap-2.5 pt-2">
                  <button
                    type="button"
                    disabled={reviewingId === inspectSlip.id}
                    onClick={() => void handleReviewSlip(inspectSlip, 'approved')}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#16A34A] py-2.5 text-[13px] font-semibold text-white transition-colors hover:bg-[#15803D] disabled:opacity-50"
                  >
                    <Check size={15} />
                    <span>Approve (+{inspectSlip.coins} Coins)</span>
                  </button>
                  <button
                    type="button"
                    disabled={reviewingId === inspectSlip.id}
                    onClick={() => void handleReviewSlip(inspectSlip, 'rejected')}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-4 py-2.5 text-[13px] font-semibold transition-colors disabled:opacity-50 ${
                      isDark
                        ? 'border-[#572A36] bg-[#2D1720] text-[#FF8D96] hover:bg-[#3A1E29]'
                        : 'border-[#F3B9C2] bg-[#FFF6F7] text-[#C8324B] hover:bg-[#FDECEF]'
                    }`}
                  >
                    <X size={15} />
                    <span>Reject</span>
                  </button>
                </div>
              ) : (
                <div
                  className={`rounded-2xl border px-3.5 py-2.5 text-center text-[12.5px] font-semibold ${softInnerBox}`}
                >
                  Status: <span className="capitalize">{inspectSlip.status}</span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminCoinSystem;
