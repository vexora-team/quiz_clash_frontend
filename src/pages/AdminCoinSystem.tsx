import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BarChart3,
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
  RotateCcw,
  Search,
  Settings,
  Sparkles,
  Sun,
  Target,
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
import type { ApiAdminPaymentRequest, PaymentRequestStatus } from '../types/quiz';

type AdminNavSection = 'dashboard' | 'users' | 'payments' | 'quizzes' | 'analytics' | 'settings';
type CoinTabId = 'packages' | 'qr_accounts' | 'slips';
type BadgeTone = 'none' | 'primary' | 'dark';

interface CoinPackage {
  id: string;
  name: string;
  subtitle: string;
  coins: number;
  priceMmk: number;
  badge: string;
  badgeTone: BadgeTone;
  featured: boolean;
  perks: string[];
  isActive: boolean;
}

interface QrPaymentAccount {
  id: string;
  providerKey: string;
  name: string;
  accountName: string;
  accountNumber: string;
  qrImageUrl: string | null;
  note: string;
  isActive: boolean;
  accentColor: string;
}

interface PackageFormState {
  name: string;
  subtitle: string;
  coins: string;
  priceMmk: string;
  badge: string;
  badgeTone: BadgeTone;
  featured: boolean;
  perksText: string;
  isActive: boolean;
}

const PACKAGES_STORAGE_KEY = 'qc_admin_coin_packages_v2';
const QR_ACCOUNTS_STORAGE_KEY = 'qc_admin_qr_accounts_v1';
const DEMO_SLIPS_STORAGE_KEY = 'qc_admin_demo_slips_v1';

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

const DEFAULT_COIN_PACKAGES: CoinPackage[] = [
  {
    id: 'starter_pack',
    name: 'Starter Pack',
    subtitle: 'A simple first top-up for trying more quiz styles.',
    coins: 25,
    priceMmk: 2500,
    badge: '',
    badgeTone: 'none',
    featured: false,
    perks: [
      'About 1–2 mixed quizzes',
      'Instant balance update after approval',
      'Payment slip supported'
    ],
    isActive: true
  },
  {
    id: 'standard_pack',
    name: 'Standard Pack',
    subtitle: 'The best everyday option for regular study sessions.',
    coins: 60,
    priceMmk: 5000,
    badge: 'MOST POPULAR',
    badgeTone: 'primary',
    featured: true,
    perks: [
      'About 4 mixed quizzes',
      'Better value than Starter',
      'Payment slip supported'
    ],
    isActive: true
  },
  {
    id: 'pro_pack',
    name: 'Pro Pack',
    subtitle: 'More room for exam preparation and advanced questions.',
    coins: 150,
    priceMmk: 10000,
    badge: '',
    badgeTone: 'none',
    featured: false,
    perks: [
      'About 10 mixed quizzes',
      'Best value for frequent users',
      'Payment slip supported'
    ],
    isActive: true
  },
  {
    id: 'mega_pack',
    name: 'Mega Pack',
    subtitle: 'A high-value bundle for heavy quiz generation.',
    coins: 350,
    priceMmk: 20000,
    badge: 'BEST VALUE',
    badgeTone: 'dark',
    featured: false,
    perks: [
      'About 23 mixed quizzes',
      'Lowest cost per coin',
      'Payment slip supported'
    ],
    isActive: true
  }
];

const DEFAULT_QR_ACCOUNTS: QrPaymentAccount[] = [
  {
    id: 'qr-kbzpay',
    providerKey: 'kbzpay',
    name: 'KBZPay',
    accountName: 'QuizClash Official',
    accountNumber: '09-7700-11223',
    qrImageUrl: null,
    note: 'Scan QR in KBZPay app and include your QuizClash email in memo.',
    isActive: true,
    accentColor: '#1E64D8'
  },
  {
    id: 'qr-wavepay',
    providerKey: 'wavepay',
    name: 'WavePay',
    accountName: 'QuizClash Official',
    accountNumber: '09-7900-33445',
    qrImageUrl: null,
    note: 'Upload screenshot showing the WavePay transaction ID clearly.',
    isActive: true,
    accentColor: '#EAB308'
  },
  {
    id: 'qr-ayapay',
    providerKey: 'ayapay',
    name: 'AYA Pay',
    accountName: 'QuizClash Official',
    accountNumber: '09-4400-55667',
    qrImageUrl: null,
    note: 'Scan AYA Pay QR and attach the payment receipt photo.',
    isActive: true,
    accentColor: '#D92D3A'
  },
  {
    id: 'qr-uabpay',
    providerKey: 'uabpay',
    name: 'UAB Pay',
    accountName: 'QuizClash Official',
    accountNumber: '09-9900-88776',
    qrImageUrl: null,
    note: 'Scan UAB Pay QR and enter the 6+ digit reference number.',
    isActive: true,
    accentColor: '#16A34A'
  }
];

function createMockReceiptSvg(
  provider: string,
  amountMmk: number,
  txId: string,
  sender: string
): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="380" height="500" viewBox="0 0 380 500">
    <rect width="380" height="500" rx="24" fill="#F4F6FB"/>
    <rect x="20" y="20" width="340" height="460" rx="20" fill="#FFFFFF" stroke="#E5E9F2" stroke-width="2"/>
    <rect x="20" y="20" width="340" height="92" rx="20" fill="#3B62D6"/>
    <text x="190" y="60" text-anchor="middle" fill="#FFFFFF" font-family="Arial,sans-serif" font-size="20" font-weight="bold">${provider} Payment Slip</text>
    <text x="190" y="88" text-anchor="middle" fill="#DCE6FF" font-family="Arial,sans-serif" font-size="13">Transfer Successful</text>
    <text x="190" y="160" text-anchor="middle" fill="#141824" font-family="Arial,sans-serif" font-size="30" font-weight="bold">${amountMmk.toLocaleString()} MMK</text>
    <text x="190" y="186" text-anchor="middle" fill="#16A34A" font-family="Arial,sans-serif" font-size="13" font-weight="bold">Completed · QR Scan</text>
    <line x1="44" y1="214" x2="336" y2="214" stroke="#EAEEF5" stroke-width="1.5" stroke-dasharray="6 4"/>
    <text x="48" y="252" fill="#7A8299" font-family="Arial,sans-serif" font-size="13">Recipient</text>
    <text x="332" y="252" text-anchor="end" fill="#141824" font-family="Arial,sans-serif" font-size="13" font-weight="bold">QuizClash Official</text>
    <text x="48" y="290" fill="#7A8299" font-family="Arial,sans-serif" font-size="13">Sender</text>
    <text x="332" y="290" text-anchor="end" fill="#141824" font-family="Arial,sans-serif" font-size="13" font-weight="bold">${sender}</text>
    <text x="48" y="328" fill="#7A8299" font-family="Arial,sans-serif" font-size="13">Transaction ID</text>
    <text x="332" y="328" text-anchor="end" fill="#3B62D6" font-family="monospace" font-size="13" font-weight="bold">${txId}</text>
    <rect x="48" y="366" width="284" height="72" rx="14" fill="#F4F6FB"/>
    <text x="190" y="408" text-anchor="middle" fill="#5A637B" font-family="Arial,sans-serif" font-size="12" font-weight="bold">Verified QR Transfer Receipt</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

const DEFAULT_DEMO_SLIPS: ApiAdminPaymentRequest[] = [
  {
    id: 1001,
    user_id: 2,
    user_display_name: 'Aye Chan',
    user_email: 'aye.chan@example.com',
    provider: 'kbzpay',
    coins: 60,
    amount_mmk: 5000,
    sender_name: 'Aye Chan',
    sender_phone: '09-7712-34567',
    transaction_id: 'KBZ-20261215-88241',
    receipt_image: createMockReceiptSvg('KBZPay', 5000, 'KBZ-20261215-88241', 'Aye Chan'),
    note: 'Standard Pack (60 coins)',
    status: 'pending',
    admin_note: null,
    reviewed_by: null,
    reviewed_at: null,
    created_at: new Date(Date.now() - 18 * 60 * 1000).toISOString()
  },
  {
    id: 1002,
    user_id: 3,
    user_display_name: 'Min Thu',
    user_email: 'min.thu@example.com',
    provider: 'wavepay',
    coins: 150,
    amount_mmk: 10000,
    sender_name: 'Min Thu',
    sender_phone: '09-7945-11220',
    transaction_id: 'WAVE-20261215-55019',
    receipt_image: createMockReceiptSvg('WavePay', 10000, 'WAVE-20261215-55019', 'Min Thu'),
    note: 'Pro Pack (150 coins)',
    status: 'pending',
    admin_note: null,
    reviewed_by: null,
    reviewed_at: null,
    created_at: new Date(Date.now() - 52 * 60 * 1000).toISOString()
  },
  {
    id: 1003,
    user_id: 5,
    user_display_name: 'Ei Ei',
    user_email: 'ei.ei@example.com',
    provider: 'ayapay',
    coins: 350,
    amount_mmk: 20000,
    sender_name: 'Ei Ei Mon',
    sender_phone: '09-4488-90123',
    transaction_id: 'AYA-20261214-31904',
    receipt_image: createMockReceiptSvg('AYA Pay', 20000, 'AYA-20261214-31904', 'Ei Ei Mon'),
    note: 'Mega Pack (350 coins)',
    status: 'approved',
    admin_note: 'Verified in AYA Pay statement',
    reviewed_by: 1,
    reviewed_at: new Date(Date.now() - 5 * 60 * 60 * 1000).toISOString(),
    created_at: new Date(Date.now() - 6 * 60 * 60 * 1000).toISOString()
  }
];

function loadFromStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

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

/** Crisp golden "Q" coin badge matching the reference package card icon */
const GoldCoinEmblem: React.FC<{ isDark: boolean }> = ({ isDark }) => (
  <div
    className={`flex h-11 w-11 items-center justify-center rounded-2xl ${isDark ? 'bg-[#212438]' : 'bg-[#F4F6FA]'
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

  // Coin Packages CRUD State
  const [packages, setPackages] = useState<CoinPackage[]>(() =>
    loadFromStorage(PACKAGES_STORAGE_KEY, DEFAULT_COIN_PACKAGES)
  );
  const [packageModalOpen, setPackageModalOpen] = useState<boolean>(false);
  const [editingPackageId, setEditingPackageId] = useState<string | null>(null);
  const [packageForm, setPackageForm] = useState<PackageFormState>(() => emptyPackageForm());
  const [packageFormError, setPackageFormError] = useState<string>('');

  // Receiving QR Payment Accounts
  const [qrAccounts, setQrAccounts] = useState<QrPaymentAccount[]>(() =>
    loadFromStorage(QR_ACCOUNTS_STORAGE_KEY, DEFAULT_QR_ACCOUNTS)
  );
  const [editingQrId, setEditingQrId] = useState<string | null>(null);

  // Payment Slip Verification Queue
  const [slips, setSlips] = useState<ApiAdminPaymentRequest[]>(() =>
    loadFromStorage(DEMO_SLIPS_STORAGE_KEY, DEFAULT_DEMO_SLIPS)
  );
  const [useLiveSlips, setUseLiveSlips] = useState<boolean>(false);
  const [slipsLoading, setSlipsLoading] = useState<boolean>(true);
  const [slipFilter, setSlipFilter] = useState<'all' | PaymentRequestStatus>('all');
  const [slipSearch, setSlipSearch] = useState<string>('');
  const [inspectSlip, setInspectSlip] = useState<ApiAdminPaymentRequest | null>(null);
  const [reviewNote, setReviewNote] = useState<string>('');
  const [reviewingId, setReviewingId] = useState<number | null>(null);

  const persistPackages = useCallback((next: CoinPackage[]) => {
    setPackages(next);
    try {
      window.localStorage.setItem(PACKAGES_STORAGE_KEY, JSON.stringify(next));
    } catch {
      /* ignore quota */
    }
  }, []);

  const persistQrAccounts = useCallback((next: QrPaymentAccount[]) => {
    setQrAccounts(next);
    try {
      window.localStorage.setItem(QR_ACCOUNTS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      /* ignore quota */
    }
  }, []);

  const persistDemoSlips = useCallback((next: ApiAdminPaymentRequest[]) => {
    setSlips(next);
    try {
      window.localStorage.setItem(DEMO_SLIPS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      /* ignore quota */
    }
  }, []);

  const loadPaymentRequests = useCallback(async () => {
    setSlipsLoading(true);
    try {
      const remote = await api.listAdminPaymentRequests(undefined, uiLanguage);
      setSlips(remote);
      setUseLiveSlips(true);
    } catch {
      setSlips(loadFromStorage(DEMO_SLIPS_STORAGE_KEY, DEFAULT_DEMO_SLIPS));
      setUseLiveSlips(false);
    } finally {
      setSlipsLoading(false);
    }
  }, [uiLanguage]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadPaymentRequests();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadPaymentRequests]);

  // Derived KPI metrics
  const activePackagesCount = useMemo(
    () => packages.filter((p) => p.isActive).length,
    [packages]
  );

  const avgMmkPerCoin = useMemo(() => {
    const valid = packages.filter((p) => p.isActive && p.coins > 0);
    if (valid.length === 0) return 0;
    const sum = valid.reduce((acc, p) => acc + p.priceMmk / p.coins, 0);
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

  // Package CRUD Handlers
  const openAddPackageModal = () => {
    setEditingPackageId(null);
    setPackageForm(emptyPackageForm());
    setPackageFormError('');
    setPackageModalOpen(true);
  };

  const openEditPackageModal = (pkg: CoinPackage) => {
    setEditingPackageId(pkg.id);
    setPackageForm({
      name: pkg.name,
      subtitle: pkg.subtitle,
      coins: String(pkg.coins),
      priceMmk: String(pkg.priceMmk),
      badge: pkg.badge,
      badgeTone: pkg.badgeTone,
      featured: pkg.featured,
      perksText: pkg.perks.join('\n'),
      isActive: pkg.isActive
    });
    setPackageFormError('');
    setPackageModalOpen(true);
  };

  const handleSavePackage = (e: React.FormEvent) => {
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
    if (!Number.isFinite(priceMmk) || priceMmk < 500) {
      setPackageFormError('Price must be at least 500 MMK.');
      return;
    }

    const perks = packageForm.perksText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
    const finalPerks =
      perks.length > 0
        ? perks
        : [
          `About ${Math.max(1, Math.round(coins / 15))} mixed quizzes`,
          'Instant balance update after approval',
          'Payment slip supported'
        ];

    const badge = packageForm.badge.trim();
    const badgeTone: BadgeTone = badge
      ? packageForm.badgeTone === 'none'
        ? 'primary'
        : packageForm.badgeTone
      : 'none';

    if (editingPackageId) {
      const next = packages.map((p) =>
        p.id === editingPackageId
          ? {
            ...p,
            name: trimmedName,
            subtitle: packageForm.subtitle.trim() || 'Coin bundle for quiz generation.',
            coins,
            priceMmk,
            badge,
            badgeTone,
            featured: packageForm.featured,
            perks: finalPerks,
            isActive: packageForm.isActive
          }
          : p
      );
      persistPackages(next);
      showToast(`Updated "${trimmedName}".`, 'success');
    } else {
      const slug = trimmedName.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
      const created: CoinPackage = {
        id: `${slug || 'pack'}_${Date.now()}`,
        name: trimmedName,
        subtitle: packageForm.subtitle.trim() || 'Coin bundle for quiz generation.',
        coins,
        priceMmk,
        badge,
        badgeTone,
        featured: packageForm.featured,
        perks: finalPerks,
        isActive: packageForm.isActive
      };
      persistPackages([...packages, created]);
      showToast(`Added "${trimmedName}".`, 'success');
    }

    setPackageModalOpen(false);
  };

  const handleTogglePackageActive = (pkg: CoinPackage) => {
    persistPackages(
      packages.map((p) => (p.id === pkg.id ? { ...p, isActive: !p.isActive } : p))
    );
    showToast(`${pkg.name} ${!pkg.isActive ? 'activated' : 'paused'}.`, 'info');
  };

  const handleDeletePackage = (pkg: CoinPackage) => {
    openModal({
      title: `Delete ${pkg.name}?`,
      message: `Remove "${pkg.name}" (${pkg.coins} coins · ${pkg.priceMmk.toLocaleString()} MMK) from coin packages?`,
      confirmLabel: 'Delete package',
      onConfirm: () => {
        persistPackages(packages.filter((p) => p.id !== pkg.id));
        showToast(`Deleted "${pkg.name}".`, 'success');
      }
    });
  };

  const handleResetDefaultPackages = () => {
    openModal({
      title: 'Reset default coin packages?',
      message:
        'Restore Starter Pack, Standard Pack, Pro Pack, and Mega Pack back to their default values.',
      confirmLabel: 'Reset packs',
      onConfirm: () => {
        persistPackages(DEFAULT_COIN_PACKAGES);
        showToast('Default coin packages restored.', 'success');
      }
    });
  };

  // QR Account Handlers
  const handleQrImageUpload = (accountId: string, file: File | undefined) => {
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
      persistQrAccounts(
        qrAccounts.map((acc) => (acc.id === accountId ? { ...acc, qrImageUrl: dataUrl } : acc))
      );
      showToast('Receiving QR code updated.', 'success');
    };
    reader.readAsDataURL(file);
  };

  const updateQrAccountField = <K extends keyof QrPaymentAccount>(
    accountId: string,
    key: K,
    value: QrPaymentAccount[K]
  ) => {
    persistQrAccounts(
      qrAccounts.map((acc) => (acc.id === accountId ? { ...acc, [key]: value } : acc))
    );
  };

  // Slip Review Handlers
  const handleReviewSlip = async (
    slip: ApiAdminPaymentRequest,
    decision: 'approved' | 'rejected'
  ) => {
    setReviewingId(slip.id);
    try {
      if (useLiveSlips) {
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
      } else {
        const next = slips.map((s) =>
          s.id === slip.id
            ? {
              ...s,
              status: decision,
              admin_note:
                reviewNote.trim() ||
                (decision === 'approved' ? 'Verified QR slip' : 'Slip mismatch'),
              reviewed_by: user?.id ?? 1,
              reviewed_at: new Date().toISOString()
            }
            : s
        );
        persistDemoSlips(next);
      }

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

  // Theme tokens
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
  const inputClass = `w-full rounded-2xl border px-3.5 py-2.5 text-[13.5px] outline-none transition-all ${isDark
      ? 'border-[#2B2E44] bg-[#131520] text-[#F2F3FA] placeholder:text-[#6E728D] focus:border-[#3B62D6] focus:ring-2 focus:ring-[#3B62D6]/20'
      : 'border-[#E2E8F0] bg-[#FAFBFD] text-[#141824] placeholder:text-[#94A3B8] focus:border-[#3B62D6] focus:bg-white focus:ring-2 focus:ring-[#3B62D6]/15'
    }`;

  const renderSidebarContent = (isMobile: boolean) => (
    <div className="flex h-full flex-col justify-between px-3.5 py-5">
      <div>
        <div
          className={`mb-7 flex items-center ${!isMobile && sidebarCollapsed ? 'justify-center' : 'justify-between px-1.5'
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
              className={`rounded-full p-1.5 transition-colors ${isDark ? 'hover:bg-[#232538]' : 'hover:bg-[#EAE8FA]'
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
                  if (item.id === 'dashboard' || item.id === 'analytics') {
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
                className={`flex w-full items-center gap-3 rounded-full px-3.5 py-2.5 text-[13.5px] font-medium transition-all ${!isMobile && sidebarCollapsed ? 'justify-center px-0' : ''
                  } ${isActive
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
            className={`flex w-full items-center gap-3 rounded-full px-3.5 py-2.5 text-[13.5px] font-medium transition-colors ${!isMobile && sidebarCollapsed ? 'justify-center px-0' : ''
              } ${isDark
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
            className={`flex w-full items-center gap-3 rounded-full px-3.5 py-2.5 text-[13.5px] font-medium transition-colors ${!isMobile && sidebarCollapsed ? 'justify-center px-0' : ''
              } ${isDark
                ? 'text-[#B4B7CE] hover:bg-[#2C1B24] hover:text-[#FF8C94]'
                : 'text-[#474B63] hover:bg-[#FDECEF] hover:text-[#C8324B]'
              }`}
          >
            <LogOut size={18} className="shrink-0" />
            {(isMobile || !sidebarCollapsed) && <span>Log out</span>}
          </button>
        </div>

        <div
          className={`flex items-center ${!isMobile && sidebarCollapsed ? 'justify-center' : 'px-1.5'
            }`}
        >
          <div
            role="group"
            aria-label="Theme switcher"
            className={`inline-flex items-center gap-1 rounded-full border p-1 ${isDark ? 'border-[#2B2D40] bg-[#1B1D2B]' : 'border-[#E6E6F2] bg-white'
              }`}
          >
            <button
              type="button"
              aria-label="Switch to light mode"
              aria-pressed={!isDark}
              onClick={() => setTheme('light')}
              className={`flex h-7 w-7 items-center justify-center rounded-full transition-colors ${!isDark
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
              className={`flex h-7 w-7 items-center justify-center rounded-full transition-colors ${isDark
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

  // Modal live calculation preview
  const modalCoins = Math.max(0, Math.round(Number(packageForm.coins) || 0));
  const modalPrice = Math.max(0, Math.round(Number(packageForm.priceMmk) || 0));
  const modalRate = formatMmkPerCoin(modalPrice, modalCoins);

  return (
    <div
      className={`fixed inset-0 z-[100] flex overflow-hidden transition-colors ${isDark ? 'bg-[#10111A] text-[#F2F3FA]' : 'bg-[#F8FAFD] text-[#141824]'
        }`}
    >
      {/* Desktop Sidebar */}
      <aside
        className={`relative hidden shrink-0 border-r transition-all duration-200 lg:block ${sidebarBg} ${sidebarCollapsed ? 'w-[78px]' : 'w-[224px]'
          }`}
      >
        {renderSidebarContent(false)}
        <button
          type="button"
          onClick={() => setSidebarCollapsed((c) => !c)}
          aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className={`absolute -right-3.5 top-14 z-20 flex h-7 w-7 items-center justify-center rounded-full border shadow-sm transition-colors ${isDark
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
          {/* Header Row (echoing Image 1's clean "QUIZCLASH CREDITS" + dark status pill aesthetic) */}
          <header
            style={adminPopStyle(0)}
            className="admin-pop-card flex flex-wrap items-start justify-between gap-4"
          >
            <div className="flex items-start gap-3">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open navigation menu"
                className={`mt-1 flex h-10 w-10 items-center justify-center rounded-full border lg:hidden ${isDark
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

            {/* Quick Actions + Admin Pill */}
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={openAddPackageModal}
                className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-[#3B62D6] px-5 text-[13.5px] font-semibold text-white shadow-[0_8px_20px_rgba(59,98,214,0.28)] transition-colors hover:bg-[#2F52BD]"
              >
                <Plus size={16} />
                <span>Add Package</span>
              </button>

              <div
                className={`hidden items-center gap-2 rounded-full border py-1 pl-1.5 pr-3 xl:flex ${isDark ? 'border-[#2A2C40] bg-[#181A26]' : 'border-[#E2E8F0] bg-white'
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

          {/* Top 4 Analytics Summary Cards (Total Plans, Avg. Coin Rate, Pending Slips, Approved Revenue) */}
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
                  <RollingNumber value={packages.length} delayMs={160} />
                  <span className={`text-[13px] font-semibold ${mutedText}`}>
                    ({activePackagesCount} active)
                  </span>
                </div>
                <p className={`mt-2 text-[11.5px] ${mutedText}`}>Available coin packages</p>
              </div>
              <div
                className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${isDark ? 'bg-[#22325F] text-[#7DA4FF]' : 'bg-[#E8F0FE] text-[#3B62D6]'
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
                  <RollingNumber value={avgMmkPerCoin} delayMs={230} />
                  <span className={`text-[13.5px] font-semibold ${mutedText}`}>MMK</span>
                </div>
                <p className={`mt-2 text-[11.5px] ${mutedText}`}>Per coin across active plans</p>
              </div>
              <div
                className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${isDark ? 'bg-[#252144] text-[#BCB2FF]' : 'bg-[#F1EEFF] text-[#6B58E8]'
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
                  <RollingNumber value={pendingSlipsCount} delayMs={300} />
                </div>
                <p
                  className={`mt-2 text-[11.5px] ${pendingSlipsCount > 0 ? 'font-semibold text-[#3B62D6]' : mutedText
                    }`}
                >
                  {pendingSlipsCount > 0 ? 'Waiting for review' : 'All slips reviewed'}
                </p>
              </div>
              <div
                className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${isDark ? 'bg-[#2E2419] text-[#FBBF24]' : 'bg-[#FFF7E6] text-[#D97706]'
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
                  <RollingNumber value={approvedRevenueMmk.toLocaleString()} delayMs={370} />
                  <span className={`text-[13px] font-semibold ${mutedText}`}>MMK</span>
                </div>
                <p className={`mt-2 text-[11.5px] ${mutedText}`}>From verified QR transfers</p>
              </div>
              <div
                className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${isDark ? 'bg-[#173028] text-[#4ADE80]' : 'bg-[#E7F9EE] text-[#15803D]'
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
              className={`inline-flex flex-wrap items-center gap-1.5 rounded-2xl border p-1.5 ${isDark ? 'border-[#27293B] bg-[#161824]' : 'border-[#E5EAF2] bg-white'
                }`}
            >
              {(
                [
                  { id: 'packages', label: 'Coin Packages', count: packages.length },
                  {
                    id: 'qr_accounts',
                    label: 'QR Payment Accounts',
                    count: qrAccounts.filter((q) => q.isActive).length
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
                    className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-[13px] font-semibold transition-all ${active
                        ? 'bg-[#3B62D6] text-white shadow-[0_4px_14px_rgba(59,98,214,0.28)]'
                        : isDark
                          ? 'text-[#B2B6CE] hover:text-white'
                          : 'text-[#545D73] hover:text-[#141824]'
                      }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${active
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

            <div className="flex items-center gap-2">
              {activeTab === 'packages' && (
                <button
                  type="button"
                  onClick={handleResetDefaultPackages}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-[12.5px] font-medium transition-colors ${isDark
                      ? 'border-[#2A2D42] bg-[#181A26] text-[#B8BCD4] hover:border-[#3B62D6]'
                      : 'border-[#E2E8F0] bg-white text-[#525B70] hover:border-[#3B62D6] hover:text-[#3B62D6]'
                    }`}
                >
                  <RotateCcw size={13} />
                  <span>Reset Defaults</span>
                </button>
              )}
              {activeTab === 'slips' && (
                <button
                  type="button"
                  onClick={() => void loadPaymentRequests()}
                  disabled={slipsLoading}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-[12.5px] font-medium transition-colors ${isDark
                      ? 'border-[#2A2D42] bg-[#181A26] text-[#B8BCD4] hover:border-[#3B62D6]'
                      : 'border-[#E2E8F0] bg-white text-[#525B70] hover:border-[#3B62D6] hover:text-[#3B62D6]'
                    }`}
                >
                  <RefreshCw size={13} className={slipsLoading ? 'animate-spin' : ''} />
                  <span>Refresh Slips</span>
                </button>
              )}
            </div>
          </div>

          {/* ================================================================= */}
          {/* TAB 1: COIN PACKAGES (IMAGE 1 CLEAN CARD DESIGN + ADMIN CRUD)     */}
          {/* ================================================================= */}
          {activeTab === 'packages' && (
            <div key="tab-packages" className="space-y-6 pt-2">
              {packages.length === 0 ? (
                <div
                  className={`flex flex-col items-center justify-center rounded-3xl border py-16 text-center ${surfaceCard}`}
                >
                  <Coins size={34} className="mb-3 text-[#3B62D6]" />
                  <h2 className="text-[16px] font-bold">No coin packages configured</h2>
                  <p className={`mt-1 text-[13px] ${mutedText}`}>
                    Add a new package or restore the default 4 packages.
                  </p>
                  <div className="mt-4 flex gap-2.5">
                    <button
                      type="button"
                      onClick={openAddPackageModal}
                      className="rounded-xl bg-[#3B62D6] px-5 py-2.5 text-[13px] font-semibold text-white"
                    >
                      + Add Package
                    </button>
                    <button
                      type="button"
                      onClick={handleResetDefaultPackages}
                      className={`rounded-xl border px-4 py-2.5 text-[13px] font-semibold ${isDark ? 'border-[#2E3148] text-[#C6C9DE]' : 'border-[#E2E8F0] text-[#4B5563]'
                        }`}
                    >
                      Restore Defaults
                    </button>
                  </div>
                </div>
              ) : (
                <section
                  aria-label="Coin packages"
                  className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4"
                >
                  {packages.map((pkg, idx) => {
                    const rateStr = formatMmkPerCoin(pkg.priceMmk, pkg.coins);
                    const isFeatured = pkg.featured;

                    return (
                      <article
                        key={pkg.id}
                        style={adminPopStyle(idx, { baseMs: 60, stepMs: 75 })}
                        className={`admin-pop-card relative flex flex-col justify-between rounded-[24px] p-6 transition-all ${isFeatured
                            ? isDark
                              ? 'border-2 border-[#4B74EE] bg-[#181B29] shadow-[0_14px_34px_rgba(59,98,214,0.22)]'
                              : 'border-2 border-[#3B62D6] bg-white shadow-[0_14px_34px_rgba(59,98,214,0.12)]'
                            : isDark
                              ? 'border border-[#272A3D] bg-[#181A26]'
                              : 'border border-[#E9EDF5] bg-white shadow-[0_8px_28px_rgba(15,23,42,0.045)]'
                          } ${!pkg.isActive ? 'opacity-65' : ''}`}
                      >
                        {/* Floating Top-Right Pill Badge (exact Image 1 placement) */}
                        {pkg.badge && (
                          <span
                            className={`absolute -top-3.5 right-4 rounded-full px-3.5 py-1 text-[10.5px] font-bold uppercase tracking-wider shadow-sm ${pkg.badgeTone === 'dark'
                                ? 'bg-[#161923] text-white'
                                : 'bg-[#3B62D6] text-white'
                              }`}
                          >
                            {pkg.badge}
                          </span>
                        )}

                        <div>
                          {/* Top Row: Gold Q Coin Emblem + Active Toggle */}
                          <div className="flex items-center justify-between gap-2">
                            <GoldCoinEmblem isDark={isDark} />

                            <div className="flex items-center gap-2">
                              {!pkg.isActive && (
                                <span
                                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${isDark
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
                                aria-checked={pkg.isActive}
                                aria-label={`Toggle ${pkg.name} active`}
                                onClick={() => handleTogglePackageActive(pkg)}
                                className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-colors ${pkg.isActive
                                    ? 'bg-[#3B62D6]'
                                    : isDark
                                      ? 'bg-[#2C2F45]'
                                      : 'bg-[#DCE2EC]'
                                  }`}
                              >
                                <span
                                  className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${pkg.isActive ? 'translate-x-4' : 'translate-x-0'
                                    }`}
                                />
                              </button>
                            </div>
                          </div>

                          {/* Title & Description */}
                          <h2 className="mt-5 text-[19px] font-bold tracking-tight">{pkg.name}</h2>
                          <p className={`mt-1.5 min-h-[38px] text-[13px] leading-relaxed ${mutedText}`}>
                            {pkg.subtitle}
                          </p>

                          {/* Coins + Price + Rate (clean Image 1 typography) */}
                          <div className="mt-5">
                            <div className="flex items-baseline gap-1.5">
                              <span className="text-[32px] font-extrabold leading-none tracking-tight">
                                <RollingNumber value={pkg.coins} delayMs={180 + idx * 70} />
                              </span>
                              <span className={`text-[13.5px] font-medium ${mutedText}`}>coins</span>
                            </div>

                            <div className="mt-2.5 text-[17px] font-bold tracking-tight">
                              {pkg.priceMmk.toLocaleString()} MMK
                            </div>

                            <p className={`mt-0.5 text-[12px] ${mutedText}`}>
                              {rateStr} MMK per coin
                            </p>
                          </div>

                          {/* Clean Divider + Checkmark Perks */}
                          <div
                            className={`mt-5 border-t pt-4 ${isDark ? 'border-[#25283B]' : 'border-[#F1F5F9]'
                              }`}
                          >
                            <ul className="space-y-2.5">
                              {pkg.perks.map((perk, pIdx) => (
                                <li
                                  key={pIdx}
                                  className={`flex items-start gap-2 text-[12.5px] leading-snug ${isDark ? 'text-[#C8CCE0]' : 'text-[#4B5563]'
                                    }`}
                                >
                                  <span
                                    className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full ${isFeatured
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

                        {/* Admin Card Footer Buttons (Image 1 pill button aesthetic + Delete) */}
                        <div className="mt-6 flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openEditPackageModal(pkg)}
                            className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2.5 text-[13px] font-semibold transition-all ${isFeatured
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
                            className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition-colors ${isDark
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

              {/* Single Clean Bottom Notice Bar (matching Image 1's footer bar exactly) */}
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

          {/* ================================================================= */}
          {/* TAB 2: RECEIVING QR ACCOUNTS & BUY FLOW                           */}
          {/* ================================================================= */}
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
                      className={`admin-pop-card rounded-[24px] border p-5 ${surfaceCard} ${!acc.isActive ? 'opacity-65' : ''
                        }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <span
                            className="flex h-10 w-10 items-center justify-center rounded-2xl text-white shadow-xs"
                            style={{ backgroundColor: acc.accentColor }}
                          >
                            <QrCode size={18} />
                          </span>
                          <div>
                            <h3 className="text-[16px] font-bold">{acc.name}</h3>
                            <p className={`text-[12px] ${mutedText}`}>
                              {acc.accountName} · {acc.accountNumber}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingQrId(isEditing ? null : acc.id)}
                            className={`rounded-xl border px-3 py-1 text-[12px] font-semibold transition-colors ${isEditing
                                ? 'border-[#3B62D6] bg-[#3B62D6] text-white'
                                : isDark
                                  ? 'border-[#2E3148] bg-[#1E2032] text-[#C8CBE0] hover:border-[#3B62D6]'
                                  : 'border-[#E2E8F0] bg-[#F8FAFD] text-[#475569] hover:border-[#3B62D6]'
                              }`}
                          >
                            {isEditing ? 'Done' : 'Edit'}
                          </button>

                          <button
                            type="button"
                            role="switch"
                            aria-checked={acc.isActive}
                            aria-label={`Toggle ${acc.name}`}
                            onClick={() => updateQrAccountField(acc.id, 'isActive', !acc.isActive)}
                            className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-colors ${acc.isActive
                                ? 'bg-[#3B62D6]'
                                : isDark
                                  ? 'bg-[#2C2F45]'
                                  : 'bg-[#DCE2EC]'
                              }`}
                          >
                            <span
                              className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${acc.isActive ? 'translate-x-4' : 'translate-x-0'
                                }`}
                            />
                          </button>
                        </div>
                      </div>

                      <div className="mt-4 flex flex-col gap-4 sm:flex-row">
                        <div
                          className={`flex w-full shrink-0 flex-col items-center justify-center rounded-2xl border p-3 sm:w-[152px] ${softInnerBox}`}
                        >
                          {acc.qrImageUrl ? (
                            <img
                              src={acc.qrImageUrl}
                              alt={`${acc.name} receiving QR`}
                              className="h-28 w-28 rounded-xl bg-white object-contain p-1"
                            />
                          ) : (
                            <div
                              className={`flex h-28 w-28 flex-col items-center justify-center rounded-xl border border-dashed text-center ${isDark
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
                            <span>{acc.qrImageUrl ? 'Replace QR' : 'Upload QR'}</span>
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              className="hidden"
                              onChange={(e) => {
                                handleQrImageUpload(acc.id, e.target.files?.[0]);
                                e.target.value = '';
                              }}
                            />
                          </label>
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
                                  value={acc.accountName}
                                  onChange={(e) =>
                                    updateQrAccountField(acc.id, 'accountName', e.target.value)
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
                                  value={acc.accountNumber}
                                  onChange={(e) =>
                                    updateQrAccountField(acc.id, 'accountNumber', e.target.value)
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
                                  value={acc.note}
                                  onChange={(e) =>
                                    updateQrAccountField(acc.id, 'note', e.target.value)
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
                                <p className="font-semibold">{acc.accountName}</p>
                              </div>
                              <div className={`rounded-2xl border px-3.5 py-2.5 ${softInnerBox}`}>
                                <p className={`text-[11px] font-medium uppercase ${mutedText}`}>
                                  Phone / Account Number
                                </p>
                                <p className="font-mono font-semibold">{acc.accountNumber}</p>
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

          {/* ================================================================= */}
          {/* TAB 3: CUSTOMER QR SCREENSHOT SLIP VERIFICATION                   */}
          {/* ================================================================= */}
          {activeTab === 'slips' && (
            <div key="tab-slips" className="space-y-4">
              <section
                style={adminPopStyle(0, { baseMs: 50, stepMs: 70 })}
                className={`admin-pop-card overflow-hidden rounded-[24px] border ${surfaceCard}`}
              >
                <div
                  className={`flex flex-wrap items-center justify-between gap-3 border-b px-5 py-4 ${isDark ? 'border-[#25283B]' : 'border-[#EEF2F6]'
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
                          className={`rounded-full px-3.5 py-1.5 text-[12.5px] font-semibold capitalize transition-colors ${active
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
                    className={`flex h-9 items-center gap-2 rounded-full border px-3.5 ${isDark ? 'border-[#2B2E44] bg-[#131520]' : 'border-[#E2E8F0] bg-[#F8FAFD]'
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
                        className={`border-b text-[11px] font-semibold uppercase tracking-wider ${isDark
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
                      {filteredSlips.length === 0 ? (
                        <tr>
                          <td colSpan={6} className={`py-10 text-center text-[13px] ${mutedText}`}>
                            No payment slips match your filter.
                          </td>
                        </tr>
                      ) : (
                        filteredSlips.map((slip, rowIdx) => (
                          <tr
                            key={slip.id}
                            style={adminPopStyle(rowIdx, { baseMs: 90, stepMs: 45 })}
                            className={`admin-row-pop transition-colors ${isDark ? 'hover:bg-[#1E2030]/60' : 'hover:bg-[#F8FAFD]'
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
                                className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${isDark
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
                                className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-[12px] font-semibold transition-colors ${isDark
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
                                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11.5px] font-semibold ${isDark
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
                                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11.5px] font-semibold ${isDark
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
                                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11.5px] font-semibold ${isDark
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
                                    className={`inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-[12px] font-semibold transition-colors disabled:opacity-50 ${isDark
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

      {/* ================================================================= */}
      {/* ADD / EDIT COIN PACKAGE MODAL                                     */}
      {/* ================================================================= */}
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
            className={`admin-pop-card relative z-10 max-h-[92vh] w-full max-w-[540px] overflow-y-auto rounded-3xl border p-6 shadow-2xl ${isDark
                ? 'border-[#2B2E44] bg-[#181A26] text-[#F2F3FA]'
                : 'border-[#E2E8F0] bg-white text-[#141824]'
              }`}
          >
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h2 id="pkg-modal-title" className="text-[19px] font-bold">
                  {editingPackageId ? 'Edit Coin Package' : 'Add New Coin Package'}
                </h2>
                <p className={`mt-0.5 text-[12.5px] ${mutedText}`}>
                  Configure coin amount, price in MMK, badge, and highlight perks
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPackageModalOpen(false)}
                aria-label="Close modal"
                className={`rounded-full p-2 transition-colors ${isDark ? 'hover:bg-[#25283B]' : 'hover:bg-[#F1F5F9]'
                  }`}
              >
                <X size={17} />
              </button>
            </div>

            <form onSubmit={handleSavePackage} className="space-y-4">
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
                    min={500}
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
                    ] as { id: BadgeTone; label: string }[]
                  ).map((tone) => (
                    <button
                      key={tone.id}
                      type="button"
                      onClick={() => setPackageForm((p) => ({ ...p, badgeTone: tone.id }))}
                      className={`rounded-full px-3 py-1 text-[11.5px] font-semibold transition-all ${packageForm.badgeTone === tone.id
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
                  className={`rounded-xl border px-4 py-2 text-[13px] font-semibold ${isDark
                      ? 'border-[#2E3148] text-[#C2C5DC] hover:bg-[#222436]'
                      : 'border-[#E2E8F0] text-[#475569] hover:bg-[#F8FAFD]'
                    }`}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-[#3B62D6] px-5 py-2 text-[13px] font-semibold text-white shadow-[0_6px_16px_rgba(59,98,214,0.28)] transition-colors hover:bg-[#2F52BD]"
                >
                  {editingPackageId ? 'Save Package' : 'Create Package'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* QR SLIP INSPECTION LIGHTBOX MODAL                                 */}
      {/* ================================================================= */}
      {inspectSlip && (
        <div className="fixed inset-0 z-[140] flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/55 backdrop-blur-[2px]"
            onClick={() => setInspectSlip(null)}
          />
          <div
            role="dialog"
            aria-modal="true"
            className={`admin-pop-card relative z-10 grid max-h-[90vh] w-full max-w-[780px] grid-cols-1 gap-5 overflow-y-auto rounded-3xl border p-6 shadow-2xl md:grid-cols-2 ${isDark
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
                    className={`rounded-full p-1.5 ${isDark ? 'hover:bg-[#25283B]' : 'hover:bg-[#F1F5F9]'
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
                    className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-4 py-2.5 text-[13px] font-semibold transition-colors disabled:opacity-50 ${isDark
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
