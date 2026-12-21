import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BarChart3,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleDollarSign,
  CreditCard,
  Download,
  FileQuestion,
  HelpCircle,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  MoreVertical,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  ShieldOff,
  Sparkles,
  Sun,
  Target,
  Trash2,
  UserCheck,
  Users,
  UserX,
  X
} from 'lucide-react';
import {
  Area,
  AreaChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import { useApp } from '../context/AppContext';
import { UserAvatar } from '../components/common';
import { RollingNumber } from '../components/admin/AdminMotion';
import { adminPopStyle } from '../components/admin/adminMotionStyles';
import * as api from '../services/api';
import type { ApiAdminQuizSummary, ApiAdminStats, UserProfile } from '../types/quiz';

type AdminNavSection = 'dashboard' | 'users' | 'payments' | 'quizzes' | 'analytics' | 'settings';
type UserStatus = 'Active' | 'Suspended' | 'Pending';
type StatusFilter = 'all' | UserStatus;
type PlanSegmentKey = 'pro' | 'plus' | 'ultra' | 'free';

interface AdminUserRow {
  rowKey: string;
  dbId?: number;
  name: string;
  email: string;
  role: 'user' | 'admin';
  status: UserStatus;
  quizzesGenerated: number;
  coinBalance: number;
  lastActive: string;
  joined: string;
  avatarBg: string;
  avatarText: string;
  isSample?: boolean;
}

interface ActivityPoint {
  month: string;
  rate: number;
  isPeak?: boolean;
}

interface UserPlanSlice {
  key: PlanSegmentKey;
  label: string;
  count: number;
  percent: number;
  color: string;
}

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

const AVATAR_PALETTES: { bg: string; text: string }[] = [
  { bg: '#E5E2FF', text: '#5B4FE6' },
  { bg: '#D6EDFF', text: '#1D6EC1' },
  { bg: '#FDE0E1', text: '#C63643' },
  { bg: '#ECEEF3', text: '#5A6174' },
  { bg: '#DCD8FF', text: '#594BE0' },
  { bg: '#C9E5FF', text: '#1666B5' },
  { bg: '#DCF7E7', text: '#1B824E' },
  { bg: '#E3ECFF', text: '#355ED1' }
];

const SAMPLE_USERS: AdminUserRow[] = [
  {
    rowKey: 'sample-1',
    name: 'Aye Chan',
    email: 'aye.chan@example.com',
    role: 'user',
    status: 'Active',
    quizzesGenerated: 48,
    coinBalance: 1240,
    lastActive: '2 min ago',
    joined: 'Nov 18, 2026',
    avatarBg: '#E5E2FF',
    avatarText: '#5B4FE6',
    isSample: true
  },
  {
    rowKey: 'sample-2',
    name: 'Min Thu',
    email: 'min.thu@example.com',
    role: 'user',
    status: 'Active',
    quizzesGenerated: 31,
    coinBalance: 680,
    lastActive: '18 min ago',
    joined: 'Nov 12, 2026',
    avatarBg: '#D6EDFF',
    avatarText: '#1D6EC1',
    isSample: true
  },
  {
    rowKey: 'sample-3',
    name: 'Su Su',
    email: 'susu@example.com',
    role: 'user',
    status: 'Suspended',
    quizzesGenerated: 12,
    coinBalance: 85,
    lastActive: '4 days ago',
    joined: 'Oct 29, 2026',
    avatarBg: '#FDE0E1',
    avatarText: '#C63643',
    isSample: true
  },
  {
    rowKey: 'sample-4',
    name: 'Htet Naing',
    email: 'htet.naing@example.com',
    role: 'user',
    status: 'Pending',
    quizzesGenerated: 0,
    coinBalance: 100,
    lastActive: 'Never',
    joined: 'Dec 1, 2026',
    avatarBg: '#ECEEF3',
    avatarText: '#5A6174',
    isSample: true
  },
  {
    rowKey: 'sample-5',
    name: 'Ei Ei',
    email: 'ei.ei@example.com',
    role: 'user',
    status: 'Active',
    quizzesGenerated: 76,
    coinBalance: 2450,
    lastActive: 'Yesterday',
    joined: 'Sep 23, 2026',
    avatarBg: '#DCD8FF',
    avatarText: '#594BE0',
    isSample: true
  },
  {
    rowKey: 'sample-6',
    name: 'Alex Morgan',
    email: 'alex.m@example.com',
    role: 'user',
    status: 'Active',
    quizzesGenerated: 54,
    coinBalance: 1890,
    lastActive: '1 hour ago',
    joined: 'Oct 14, 2026',
    avatarBg: '#C9E5FF',
    avatarText: '#1666B5',
    isSample: true
  },
  {
    rowKey: 'sample-7',
    name: 'Maya Chen',
    email: 'maya.c@example.com',
    role: 'user',
    status: 'Active',
    quizzesGenerated: 92,
    coinBalance: 3120,
    lastActive: '3 hours ago',
    joined: 'Aug 02, 2026',
    avatarBg: '#DCF7E7',
    avatarText: '#1B824E',
    isSample: true
  },
  {
    rowKey: 'sample-8',
    name: 'Daniel Kim',
    email: 'daniel.k@example.com',
    role: 'user',
    status: 'Active',
    quizzesGenerated: 22,
    coinBalance: 450,
    lastActive: 'Yesterday',
    joined: 'Nov 05, 2026',
    avatarBg: '#E3ECFF',
    avatarText: '#355ED1',
    isSample: true
  }
];

const ACTIVITY_TREND: ActivityPoint[] = [
  { month: 'N', rate: 94.6 },
  { month: 'D', rate: 94.9 },
  { month: 'J', rate: 95.6 },
  { month: 'F', rate: 94.8 },
  { month: 'M', rate: 95.3 },
  { month: 'A', rate: 95.8 },
  { month: 'M', rate: 96.1 },
  { month: 'J', rate: 95.4 },
  { month: 'J', rate: 96.4, isPeak: true },
  { month: 'A', rate: 95.7 },
  { month: 'S', rate: 95.2 },
  { month: 'O', rate: 96.0 }
];

const USER_PLAN_SLICES: UserPlanSlice[] = [
  { key: 'pro', label: 'Pro plan', count: 280, percent: 52, color: '#6D5CE7' },
  { key: 'plus', label: 'Plus plan', count: 145, percent: 27, color: '#9D8FF5' },
  { key: 'ultra', label: 'Ultra plan', count: 68, percent: 13, color: '#C7C0FA' },
  { key: 'free', label: 'Free tier', count: 44, percent: 8, color: '#E2DFFD' }
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function formatDateLabel(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  });
}

function polarToCartesian(
  cx: number,
  cy: number,
  radius: number,
  angleDeg: number
): { x: number; y: number } {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + radius * Math.cos(rad),
    y: cy + radius * Math.sin(rad)
  };
}

function describeArc(
  cx: number,
  cy: number,
  radius: number,
  startAngle: number,
  endAngle: number
): string {
  const start = polarToCartesian(cx, cy, radius, endAngle);
  const end = polarToCartesian(cx, cy, radius, startAngle);
  const largeArcFlag = endAngle - startAngle <= 180 ? '0' : '1';
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${radius} ${radius} 0 ${largeArcFlag} 0 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

function deriveUserStatus(u: UserProfile): UserStatus {
  if (!u.is_active) return 'Suspended';
  if (!u.email_verified_at) return 'Pending';
  return 'Active';
}

export const AdminUser: React.FC = () => {
  const { user, logout, resolvedTheme, setTheme, uiLanguage, getErrorMessage, openModal, showToast } =
    useApp();
  const navigate = useNavigate();

  const isDark = resolvedTheme === 'dark';

  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);

  const [stats, setStats] = useState<ApiAdminStats | null>(null);
  const [dbUsers, setDbUsers] = useState<UserProfile[]>([]);
  const [dbQuizzes, setDbQuizzes] = useState<ApiAdminQuizSummary[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [includeSampleRows, setIncludeSampleRows] = useState<boolean>(true);
  const [rowsPerPage, setRowsPerPage] = useState<number>(10);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [openActionRowKey, setOpenActionRowKey] = useState<string | null>(null);
  const [selectedSlice, setSelectedSlice] = useState<PlanSegmentKey>('pro');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [statsRes, usersRes, quizzesRes] = await Promise.all([
        api.getAdminStats(uiLanguage),
        api.listAdminUsers(undefined, uiLanguage),
        api.listAdminQuizzes(uiLanguage)
      ]);
      setStats(statsRes);
      setDbUsers(usersRes);
      setDbQuizzes(quizzesRes);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [getErrorMessage, uiLanguage]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadData();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadData]);

  useEffect(() => {
    if (!openActionRowKey) return;
    const onWindowClick = () => setOpenActionRowKey(null);
    window.addEventListener('click', onWindowClick);
    return () => window.removeEventListener('click', onWindowClick);
  }, [openActionRowKey]);

  const handleSignOut = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const quizCountByOwner = useMemo(() => {
    const map = new Map<number, number>();
    for (const q of dbQuizzes) {
      if (q.owner_id != null) {
        map.set(q.owner_id, (map.get(q.owner_id) ?? 0) + 1);
      }
    }
    return map;
  }, [dbQuizzes]);

  const liveRows = useMemo<AdminUserRow[]>(() => {
    return dbUsers.map((u, idx) => {
      const palette = AVATAR_PALETTES[idx % AVATAR_PALETTES.length];
      const status = deriveUserStatus(u);
      return {
        rowKey: `db-${u.id}`,
        dbId: u.id,
        name: u.display_name || u.email.split('@')[0] || 'User',
        email: u.email,
        role: u.role,
        status,
        quizzesGenerated: quizCountByOwner.get(u.id) ?? 0,
        coinBalance: u.coins ?? 0,
        lastActive: status === 'Pending' ? 'Never' : 'Active now',
        joined: formatDateLabel(u.email_verified_at),
        avatarBg: palette.bg,
        avatarText: palette.text,
        isSample: false
      };
    });
  }, [dbUsers, quizCountByOwner]);

  const combinedRows = useMemo<AdminUserRow[]>(() => {
    if (!includeSampleRows) return liveRows;
    const existingEmails = new Set(liveRows.map((r) => r.email.toLowerCase()));
    const filteredSamples = SAMPLE_USERS.filter(
      (s) => !existingEmails.has(s.email.toLowerCase())
    );
    return [...liveRows, ...filteredSamples];
  }, [liveRows, includeSampleRows]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return combinedRows.filter((row) => {
      if (statusFilter !== 'all' && row.status !== statusFilter) return false;
      if (!q) return true;
      return (
        row.name.toLowerCase().includes(q) ||
        row.email.toLowerCase().includes(q) ||
        row.status.toLowerCase().includes(q)
      );
    });
  }, [combinedRows, searchQuery, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / rowsPerPage));
  const safePage = Math.min(currentPage, totalPages);
  const pagedRows = useMemo(() => {
    const start = (safePage - 1) * rowsPerPage;
    return filteredRows.slice(start, start + rowsPerPage);
  }, [filteredRows, safePage, rowsPerPage]);

  const pageNumbers = useMemo(() => {
    if (totalPages <= 5) {
      return Array.from({ length: totalPages }, (_, idx) => idx + 1);
    }
    const pages: (number | 'ellipsis')[] = [1];
    if (safePage > 3) pages.push('ellipsis');
    const start = Math.max(2, safePage - 1);
    const end = Math.min(totalPages - 1, safePage + 1);
    for (let p = start; p <= end; p += 1) {
      pages.push(p);
    }
    if (safePage < totalPages - 2) pages.push('ellipsis');
    pages.push(totalPages);
    return pages;
  }, [safePage, totalPages]);

  const totalUsersCount = includeSampleRows
    ? combinedRows.length
    : stats?.total_users ?? dbUsers.length;
  const activeTodayCount = useMemo(
    () => combinedRows.filter((r) => r.status === 'Active').length,
    [combinedRows]
  );
  const suspendedCount = useMemo(
    () => combinedRows.filter((r) => r.status === 'Suspended').length,
    [combinedRows]
  );
  const pendingCount = useMemo(
    () => combinedRows.filter((r) => r.status === 'Pending').length,
    [combinedRows]
  );
  const newThisMonthCount = useMemo(
    () => Math.max(liveRows.length, Math.round(totalUsersCount * 0.38)),
    [liveRows.length, totalUsersCount]
  );
  const activeRatePct =
    totalUsersCount > 0 ? Math.round((activeTodayCount / totalUsersCount) * 100) : 0;

  const activePlanSlice = useMemo(
    () => USER_PLAN_SLICES.find((s) => s.key === selectedSlice) ?? USER_PLAN_SLICES[0],
    [selectedSlice]
  );

  const totalPlanUsers = useMemo(
    () => USER_PLAN_SLICES.reduce((acc, item) => acc + item.count, 0),
    []
  );

  const planArcs = useMemo(() => {
    const gapDeg = 6;
    const usableDeg = 360 - gapDeg * USER_PLAN_SLICES.length;
    const startBase = 8;

    return USER_PLAN_SLICES.map((slice, idx) => {
      const priorOffset = USER_PLAN_SLICES.slice(0, idx).reduce(
        (acc, prev) => acc + Math.max(10, (prev.percent / 100) * usableDeg) + gapDeg,
        0
      );
      const sweep = Math.max(10, (slice.percent / 100) * usableDeg);
      const startAngle = startBase + priorOffset;
      const endAngle = startAngle + sweep;
      return {
        slice,
        path: describeArc(100, 100, 72, startAngle, endAngle)
      };
    });
  }, []);

  const handleToggleSuspend = async (row: AdminUserRow) => {
    if (!row.dbId) {
      showToast('Sample preview row — real suspend works on database users.', 'info');
      return;
    }
    const nextActive = row.status === 'Suspended';
    try {
      const updated = await api.updateAdminUser(row.dbId, { is_active: nextActive }, uiLanguage);
      setDbUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
      showToast(
        nextActive ? `${row.name} has been reactivated.` : `${row.name} has been suspended.`,
        'success'
      );
      void loadData();
    } catch (err) {
      showToast(getErrorMessage(err), 'error');
    }
  };

  const handleToggleRole = async (row: AdminUserRow) => {
    if (!row.dbId) {
      showToast('Sample preview row — role changes apply to database users.', 'info');
      return;
    }
    const nextRole = row.role === 'admin' ? 'user' : 'admin';
    try {
      const updated = await api.updateAdminUser(row.dbId, { role: nextRole }, uiLanguage);
      setDbUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
      showToast(`${row.name} role updated to ${nextRole}.`, 'success');
      void loadData();
    } catch (err) {
      showToast(getErrorMessage(err), 'error');
    }
  };

  const handleDeleteUser = (row: AdminUserRow) => {
    if (!row.dbId) {
      showToast('Sample preview row — delete applies to database users.', 'info');
      return;
    }
    openModal({
      title: 'Delete user account?',
      message: `Permanently delete ${row.name} (${row.email}) and all of their quizzes and attempts?`,
      confirmLabel: 'Delete user',
      onConfirm: () => {
        void (async () => {
          try {
            await api.deleteAdminUser(row.dbId!, uiLanguage);
            setDbUsers((prev) => prev.filter((u) => u.id !== row.dbId));
            showToast(`Deleted user ${row.email}.`, 'success');
            void loadData();
          } catch (err) {
            showToast(getErrorMessage(err), 'error');
          }
        })();
      }
    });
  };

  const handleExportCsv = () => {
    const header = ['Name', 'Email', 'Role', 'Status', 'Quizzes Generated', 'Coin Balance', 'Last Active', 'Joined'];
    const lines = [
      header.join(','),
      ...filteredRows.map((r) =>
        [
          `"${r.name.replace(/"/g, '""')}"`,
          `"${r.email.replace(/"/g, '""')}"`,
          r.role,
          r.status,
          r.quizzesGenerated,
          r.coinBalance,
          `"${r.lastActive}"`,
          `"${r.joined}"`
        ].join(',')
      )
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'quizclash-admin-users.csv';
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Exported ${filteredRows.length} users to CSV.`, 'success');
  };

  const surfaceCard = isDark
    ? 'border-[#27293B] bg-[#181A26] text-[#F2F3FA]'
    : 'border-[#ECECF5] bg-white text-[#1C1E2E]';
  const sidebarBg = isDark
    ? 'border-[#242636] bg-[#12131D] text-[#E6E8F4]'
    : 'border-[#EAEAF5] bg-[#F6F5FD] text-[#1C1E2E]';
  const mutedText = isDark ? 'text-[#969AB3]' : 'text-[#7C8098]';

  const renderStatusPill = (status: UserStatus) => {
    if (status === 'Active') {
      return (
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${
            isDark ? 'bg-[#1D2B45] text-[#7BB4FF]' : 'bg-[#EEF5FF] text-[#2B6CB0]'
          }`}
        >
          <span className="h-1.5 w-1.5 rounded-full bg-[#3B82F6]" />
          <span>Active</span>
        </span>
      );
    }
    if (status === 'Suspended') {
      return (
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${
            isDark ? 'bg-[#3A1E25] text-[#FF8D96]' : 'bg-[#FDECEC] text-[#D13948]'
          }`}
        >
          <span className="h-1.5 w-1.5 rounded-full bg-[#DC2626]" />
          <span>Suspended</span>
        </span>
      );
    }
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${
          isDark ? 'bg-[#252836] text-[#A2A7BE]' : 'bg-[#F1F3F7] text-[#647087]'
        }`}
      >
        <span className="h-1.5 w-1.5 rounded-full bg-[#8B95A7]" />
        <span>Pending</span>
      </span>
    );
  };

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
            const isActive = item.id === 'users';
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
                    if (isMobile) setMobileMenuOpen(false);
                    return;
                  }
                  if (item.id === 'payments') {
                    navigate('/admin/payments');
                    if (isMobile) setMobileMenuOpen(false);
                    return;
                  }
                  if (item.id === 'settings') {
                    navigate('/admin/settings');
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
            onClick={() => showToast('QuizClash Admin User Management', 'info')}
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

  const showingFrom = filteredRows.length === 0 ? 0 : (safePage - 1) * rowsPerPage + 1;
  const showingTo = Math.min(safePage * rowsPerPage, filteredRows.length);

  return (
    <div
      className={`fixed inset-0 z-[100] flex overflow-hidden transition-colors ${
        isDark ? 'bg-[#10111A] text-[#F2F3FA]' : 'bg-[#F8F8FC] text-[#1C1E2E]'
      }`}
    >
      {/* Desktop Left Sidebar (identical shell to AdminPage.tsx) */}
      <aside
        className={`relative hidden h-full shrink-0 border-r transition-[width] duration-200 lg:block ${sidebarBg} ${
          sidebarCollapsed ? 'w-[78px]' : 'w-[228px]'
        }`}
      >
        {renderSidebarContent(false)}

        <button
          type="button"
          aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          onClick={() => setSidebarCollapsed((prev) => !prev)}
          className={`absolute -right-3 top-14 z-20 flex h-6 w-6 items-center justify-center rounded-full border shadow-sm transition-colors ${
            isDark
              ? 'border-[#2D3044] bg-[#191B28] text-[#B4B7CE] hover:text-white'
              : 'border-[#E4E5F1] bg-white text-[#5D6178] hover:text-[#1C1E2E]'
          }`}
        >
          {sidebarCollapsed ? <ChevronRight size={13} /> : <ChevronLeft size={13} />}
        </button>
      </aside>

      {/* Mobile Slide-Over Sidebar Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-[120] lg:hidden">
          <button
            type="button"
            aria-label="Close sidebar overlay"
            onClick={() => setMobileMenuOpen(false)}
            className="absolute inset-0 bg-black/40 backdrop-blur-[2px]"
          />
          <aside className={`relative h-full w-[250px] border-r shadow-xl ${sidebarBg}`}>
            {renderSidebarContent(true)}
          </aside>
        </div>
      )}

      {/* Right Scrollable Main Area */}
      <div className="admin-page-enter flex min-w-0 flex-1 flex-col overflow-y-auto">
        <div className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col gap-5 px-4 py-5 sm:px-6 lg:px-8 lg:py-6">
          {/* Top Header Row (matching Image 1: Title + Subtitle left, Search + Export + Profile right) */}
          <header
            style={adminPopStyle(0)}
            className="admin-pop-card flex flex-wrap items-center justify-between gap-4"
          >
            <div className="flex items-center gap-3">
              <button
                type="button"
                aria-label="Open navigation menu"
                onClick={() => setMobileMenuOpen(true)}
                className={`flex h-10 w-10 items-center justify-center rounded-full border lg:hidden ${
                  isDark
                    ? 'border-[#2A2C3E] bg-[#181A26] text-[#E6E8F4]'
                    : 'border-[#E7E8F3] bg-white text-[#2E3145]'
                }`}
              >
                <Menu size={19} />
              </button>
              <div>
                <h1 className="text-[24px] font-bold leading-tight tracking-tight sm:text-[28px]">
                  Users
                </h1>
                <p className={`mt-0.5 text-[13px] ${mutedText}`}>
                  {totalUsersCount.toLocaleString()} users · {activeTodayCount.toLocaleString()} active ·{' '}
                  {loading ? 'syncing…' : 'synced from database'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {/* Search Pill */}
              <div
                className={`flex h-10 w-full items-center gap-2 rounded-full border px-3.5 sm:w-64 ${
                  isDark
                    ? 'border-[#2A2C3E] bg-[#181A26]'
                    : 'border-[#E5E6F2] bg-white'
                }`}
              >
                <Search size={15} className={mutedText} aria-hidden="true" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setCurrentPage(1);
                  }}
                  placeholder="Search users or emails"
                  aria-label="Search users or emails"
                  className="w-full bg-transparent text-[13px] outline-none placeholder:text-[#969AB3]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    aria-label="Clear search"
                    onClick={() => {
                      setSearchQuery('');
                      setCurrentPage(1);
                    }}
                    className={mutedText}
                  >
                    <X size={14} />
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => void loadData()}
                disabled={loading}
                title="Refresh user data"
                aria-label="Refresh user data"
                className={`inline-flex h-10 w-10 items-center justify-center rounded-full border transition-colors ${
                  isDark
                    ? 'border-[#2A2C3E] bg-[#181A26] text-[#D2D5E6] hover:border-[#444864]'
                    : 'border-[#E5E6F2] bg-white text-[#32364C] hover:border-[#C9CBE0]'
                }`}
              >
                <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
              </button>

              <button
                type="button"
                onClick={handleExportCsv}
                className={`inline-flex h-10 items-center gap-1.5 rounded-full border px-4 text-[13px] font-semibold transition-colors ${
                  isDark
                    ? 'border-[#2A2C3E] bg-[#181A26] text-[#F0F1F8] hover:border-[#444864]'
                    : 'border-[#E5E6F2] bg-white text-[#1C1E2E] hover:border-[#C9CBE0]'
                }`}
              >
                <Download size={14} aria-hidden="true" />
                <span>Export</span>
              </button>

              <div
                className={`hidden items-center gap-2 rounded-full border py-1 pl-1.5 pr-3 xl:flex ${
                  isDark
                    ? 'border-[#2A2C3E] bg-[#181A26]'
                    : 'border-[#E5E6F2] bg-white'
                }`}
              >
                <UserAvatar
                  avatarUrl={user?.avatar_url}
                  alt={user?.display_name || 'Admin'}
                  className="h-7 w-7 shrink-0 rounded-full object-cover"
                />
                <span className="text-xs font-semibold">{user?.display_name || 'Admin'}</span>
              </div>
            </div>
          </header>

          {/* Error Banner */}
          {error && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#FCA5A5]/60 bg-[#FEF2F2] px-4 py-3 text-xs font-medium text-[#B91C1C]"
            >
              <span>{error}</span>
              <button
                type="button"
                onClick={() => void loadData()}
                className="rounded-full bg-white px-3 py-1 font-semibold text-[#B91C1C]"
              >
                Retry
              </button>
            </div>
          )}

          {/* Row 1: 4 KPI Cards (Total User, Active Today, New This Month, Suspended) matching Image 1 */}
          <section
            aria-label="User summary statistics"
            className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
          >
            {/* Card 1: Total User + circular ring */}
            <article
              style={adminPopStyle(1)}
              className={`admin-pop-card flex items-center justify-between gap-3 rounded-3xl border p-5 shadow-[0_2px_12px_rgba(18,20,40,0.03)] transition-shadow hover:shadow-[0_12px_28px_rgba(131,112,247,0.12)] ${surfaceCard}`}
            >
              <div className="min-w-0">
                <p className={`text-[12.5px] font-medium ${mutedText}`}>Total User</p>
                <div className="mt-1.5 text-[28px] font-bold leading-none tracking-tight sm:text-[30px]">
                  {loading ? '…' : <RollingNumber value={totalUsersCount} delayMs={180} />}
                </div>
                <p className={`mt-2 text-[11.5px] ${mutedText}`}>
                  {stats?.verified_users?.toLocaleString() ?? activeTodayCount} verified accounts
                </p>
              </div>
              <div className="relative flex h-14 w-14 shrink-0 items-center justify-center">
                <svg viewBox="0 0 56 56" className="h-14 w-14 -rotate-90" aria-hidden="true">
                  <circle
                    cx="28"
                    cy="28"
                    r="22"
                    fill="none"
                    stroke={isDark ? '#272A3E' : '#ECEAFA'}
                    strokeWidth="5"
                  />
                  <circle
                    cx="28"
                    cy="28"
                    r="22"
                    fill="none"
                    stroke="#6D5CE7"
                    strokeWidth="5"
                    strokeLinecap="round"
                    strokeDasharray={`${(activeRatePct / 100) * 138.2} 138.2`}
                  />
                </svg>
                <span className="absolute text-[11px] font-bold">
                  <RollingNumber value={`${activeRatePct}%`} delayMs={260} durationMs={850} />
                </span>
              </div>
            </article>

            {/* Card 2: Active Today + mini vertical bars */}
            <article
              style={adminPopStyle(2)}
              className={`admin-pop-card flex items-center justify-between gap-3 rounded-3xl border p-5 shadow-[0_2px_12px_rgba(18,20,40,0.03)] transition-shadow hover:shadow-[0_12px_28px_rgba(131,112,247,0.12)] ${surfaceCard}`}
            >
              <div className="min-w-0">
                <p className={`text-[12.5px] font-medium ${mutedText}`}>Active Today</p>
                <div className="mt-1.5 text-[28px] font-bold leading-none tracking-tight sm:text-[30px]">
                  {loading ? '…' : <RollingNumber value={activeTodayCount} delayMs={270} />}
                </div>
                <p className={`mt-2 text-[11.5px] ${mutedText}`}>
                  {activeTodayCount} of {totalUsersCount} active users
                </p>
              </div>
              <div className="flex h-12 shrink-0 items-end gap-1.5" aria-hidden="true">
                {[38, 52, 46, 68, 82, 100].map((h, i) => (
                  <span
                    key={i}
                    style={{ height: `${h}%` }}
                    className={`w-1.5 rounded-full ${
                      i === 5
                        ? 'bg-[#6D5CE7]'
                        : isDark
                        ? 'bg-[#3A3569]'
                        : 'bg-[#CFC8FA]'
                    }`}
                  />
                ))}
              </div>
            </article>

            {/* Card 3: New This Month + mini sparkline */}
            <article
              style={adminPopStyle(3)}
              className={`admin-pop-card flex items-center justify-between gap-3 rounded-3xl border p-5 shadow-[0_2px_12px_rgba(18,20,40,0.03)] transition-shadow hover:shadow-[0_12px_28px_rgba(131,112,247,0.12)] ${surfaceCard}`}
            >
              <div className="min-w-0">
                <p className={`text-[12.5px] font-medium ${mutedText}`}>New This Month</p>
                <div className="mt-1.5 text-[28px] font-bold leading-none tracking-tight sm:text-[30px]">
                  {loading ? '…' : <RollingNumber value={newThisMonthCount} delayMs={360} />}
                </div>
                <p className="mt-2 text-[11.5px] font-medium text-[#6D5CE7]">
                  +14.2% vs last month
                </p>
              </div>
              <svg viewBox="0 0 74 34" className="h-9 w-[74px] shrink-0 overflow-visible" aria-hidden="true">
                <path
                  d="M2 27 C12 24, 16 14, 26 19 C36 24, 42 8, 52 14 C60 18, 64 9, 71 6"
                  fill="none"
                  stroke="#6D5CE7"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                />
                <circle cx="71" cy="6" r="3.2" fill="#6D5CE7" />
              </svg>
            </article>

            {/* Card 4: Suspended + ratio ring */}
            <article
              style={adminPopStyle(4)}
              className={`admin-pop-card flex items-center justify-between gap-3 rounded-3xl border p-5 shadow-[0_2px_12px_rgba(18,20,40,0.03)] transition-shadow hover:shadow-[0_12px_28px_rgba(131,112,247,0.12)] ${surfaceCard}`}
            >
              <div className="min-w-0">
                <p className={`text-[12.5px] font-medium ${mutedText}`}>Suspended</p>
                <div className="mt-1.5 text-[28px] font-bold leading-none tracking-tight sm:text-[30px]">
                  {loading ? '…' : <RollingNumber value={suspendedCount} delayMs={450} />}
                </div>
                <p className={`mt-2 text-[11.5px] ${mutedText}`}>
                  {pendingCount} pending verification
                </p>
              </div>
              <div className="relative flex h-14 w-14 shrink-0 items-center justify-center">
                <svg viewBox="0 0 56 56" className="h-14 w-14 -rotate-90" aria-hidden="true">
                  <circle
                    cx="28"
                    cy="28"
                    r="22"
                    fill="none"
                    stroke={isDark ? '#272A3E' : '#ECEAFA'}
                    strokeWidth="5"
                  />
                  <circle
                    cx="28"
                    cy="28"
                    r="22"
                    fill="none"
                    stroke={suspendedCount > 0 ? '#D13948' : '#7D6DF5'}
                    strokeWidth="5"
                    strokeLinecap="round"
                    strokeDasharray={`${
                      totalUsersCount > 0
                        ? Math.max(12, (suspendedCount / totalUsersCount) * 138.2)
                        : 0
                    } 138.2`}
                  />
                </svg>
                <span className="absolute text-[10.5px] font-bold">
                  {suspendedCount}/{totalUsersCount}
                </span>
              </div>
            </article>
          </section>

          {/* Row 2: Main 12-Col Layout — Left (Watch Banner + Image-2 User Table) & Right (Image-1 Side Charts) */}
          <section className="grid grid-cols-1 gap-5 xl:grid-cols-12">
            {/* Left Column (8 cols on xl) */}
            <div className="flex min-w-0 flex-col gap-5 xl:col-span-8">
              {/* Purple Gradient Watch Banner (matching Image 1's Orchestrator Banner) */}
              <div
                style={adminPopStyle(5)}
                className="admin-pop-card flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-gradient-to-r from-[#2D246B] via-[#3A2F8B] to-[#5648B6] px-4 py-3 text-white shadow-[0_8px_24px_rgba(58,47,139,0.22)]"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/15 ring-1 ring-white/25">
                    <Sparkles size={15} aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-[10px] font-semibold uppercase tracking-widest text-[#CFC7FF]">
                      USER MONITOR · ACCOUNT WATCH
                    </div>
                    <p className="text-[13px] font-medium leading-snug text-white/95">
                      {suspendedCount} suspended and {pendingCount} pending user accounts need admin attention.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setStatusFilter((prev) => (prev === 'Suspended' ? 'all' : 'Suspended'));
                    setCurrentPage(1);
                  }}
                  className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-[#2E2570] shadow-sm transition-transform hover:scale-[1.02]"
                >
                  <span>{statusFilter === 'Suspended' ? 'Show all users' : 'View suspended'}</span>
                  <ChevronRight size={13} aria-hidden="true" />
                </button>
              </div>

              {/* User Table Card (matching Image 2 exactly!) */}
              <article
                style={adminPopStyle(6)}
                className={`admin-pop-card overflow-hidden rounded-3xl border shadow-[0_2px_12px_rgba(18,20,40,0.03)] ${surfaceCard}`}
              >
                {/* Filter Strip */}
                <div
                  className={`flex flex-wrap items-center justify-between gap-2.5 border-b px-5 py-3.5 ${
                    isDark ? 'border-[#26283A]' : 'border-[#EFF0F6]'
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(['all', 'Active', 'Suspended', 'Pending'] as StatusFilter[]).map((st) => {
                      const active = statusFilter === st;
                      return (
                        <button
                          key={st}
                          type="button"
                          onClick={() => {
                            setStatusFilter(st);
                            setCurrentPage(1);
                          }}
                          className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                            active
                              ? 'bg-[#6D5CE7] text-white'
                              : isDark
                              ? 'bg-[#212334] text-[#B4B7CE] hover:text-white'
                              : 'bg-[#F3F4F9] text-[#5B6078] hover:text-[#1C1E2E]'
                          }`}
                        >
                          {st === 'all' ? 'All users' : st}
                        </button>
                      );
                    })}
                  </div>

                  <label className={`inline-flex cursor-pointer items-center gap-2 text-xs ${mutedText}`}>
                    <input
                      type="checkbox"
                      checked={includeSampleRows}
                      onChange={(e) => {
                        setIncludeSampleRows(e.target.checked);
                        setCurrentPage(1);
                      }}
                      className="accent-[#6D5CE7]"
                    />
                    <span>Show sample preview rows</span>
                  </label>
                </div>

                {/* Responsive Table matching Image 2 columns & typography */}
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[740px] border-collapse text-left">
                    <thead>
                      <tr
                        className={`border-b text-[11px] font-semibold uppercase tracking-wider ${
                          isDark
                            ? 'border-[#26283A] bg-[#141622] text-[#8E93AE]'
                            : 'border-[#EEF0F5] bg-[#F8F9FB] text-[#646B7D]'
                        }`}
                      >
                        <th className="py-3.5 pl-5 pr-3">USER</th>
                        <th className="px-3 py-3.5">STATUS</th>
                        <th className="px-3 py-3.5">QUIZZES GENERATED</th>
                        <th className="px-3 py-3.5">COIN BALANCE</th>
                        <th className="px-3 py-3.5">LAST ACTIVE</th>
                        <th className="px-3 py-3.5">JOINED</th>
                        <th className="py-3.5 pl-3 pr-5 text-right">ACTIONS</th>
                      </tr>
                    </thead>
                    <tbody className={`divide-y ${isDark ? 'divide-[#242638]' : 'divide-[#F0F1F6]'}`}>
                      {pagedRows.length === 0 ? (
                        <tr>
                          <td colSpan={7} className={`py-12 text-center text-sm ${mutedText}`}>
                            No users match your current filter.
                          </td>
                        </tr>
                      ) : (
                        pagedRows.map((row, rowIdx) => (
                          <tr
                            key={row.rowKey}
                            style={adminPopStyle(rowIdx, { baseMs: 260, stepMs: 45 })}
                            className={`admin-row-pop transition-colors ${
                              isDark ? 'hover:bg-[#1E2030]/70' : 'hover:bg-[#FAF9FF]'
                            }`}
                          >
                            {/* USER */}
                            <td className="py-3.5 pl-5 pr-3">
                              <div className="flex items-center gap-3">
                                <span
                                  style={{
                                    backgroundColor: row.avatarBg,
                                    color: row.avatarText
                                  }}
                                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-bold tracking-tight"
                                >
                                  {getInitials(row.name)}
                                </span>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5">
                                    <span className="truncate text-[14px] font-semibold leading-tight">
                                      {row.name}
                                    </span>
                                    {row.role === 'admin' && (
                                      <span className="rounded-full bg-[#8370F7]/15 px-2 py-0.5 text-[10px] font-semibold text-[#6D5CE7]">
                                        Admin
                                      </span>
                                    )}
                                  </div>
                                  <div className={`mt-0.5 truncate font-mono text-[12px] ${mutedText}`}>
                                    {row.email}
                                  </div>
                                </div>
                              </div>
                            </td>

                            {/* STATUS */}
                            <td className="px-3 py-3.5 whitespace-nowrap">
                              {renderStatusPill(row.status)}
                            </td>

                            {/* QUIZZES GENERATED */}
                            <td className="px-3 py-3.5 whitespace-nowrap">
                              <div className="inline-flex items-center gap-2 text-[14px] font-medium">
                                <FileQuestion size={16} className={mutedText} aria-hidden="true" />
                                <span>{row.quizzesGenerated.toLocaleString()}</span>
                              </div>
                            </td>

                            {/* COIN BALANCE */}
                            <td className="px-3 py-3.5 whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5 font-mono text-[13.5px] font-medium">
                                <CircleDollarSign
                                  size={16}
                                  className="text-[#C77D16]"
                                  aria-hidden="true"
                                />
                                <span>{row.coinBalance.toLocaleString()}</span>
                              </div>
                            </td>

                            {/* LAST ACTIVE */}
                            <td className={`px-3 py-3.5 whitespace-nowrap text-[13.5px] ${mutedText}`}>
                              <span className={row.lastActive === 'Never' ? 'italic' : ''}>
                                {row.lastActive}
                              </span>
                            </td>

                            {/* JOINED */}
                            <td className={`px-3 py-3.5 whitespace-nowrap font-mono text-[13px] ${mutedText}`}>
                              {row.joined}
                            </td>

                            {/* ACTIONS */}
                            <td className="relative py-3.5 pl-3 pr-5 text-right whitespace-nowrap">
                              <button
                                type="button"
                                aria-label={`Actions for ${row.name}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setOpenActionRowKey((prev) =>
                                    prev === row.rowKey ? null : row.rowKey
                                  );
                                }}
                                className={`inline-flex h-8 w-8 items-center justify-center rounded-full transition-colors ${
                                  isDark
                                    ? 'text-[#9A9EB8] hover:bg-[#272A3E] hover:text-white'
                                    : 'text-[#646B7D] hover:bg-[#F1F2F8] hover:text-[#1C1E2E]'
                                }`}
                              >
                                <MoreVertical size={16} />
                              </button>

                              {openActionRowKey === row.rowKey && (
                                <div
                                  onClick={(e) => e.stopPropagation()}
                                  className={`absolute right-5 top-12 z-30 w-44 rounded-2xl border p-1.5 text-left shadow-xl ${
                                    isDark
                                      ? 'border-[#2E3148] bg-[#1B1D2C] text-[#F0F1F8]'
                                      : 'border-[#E6E7F2] bg-white text-[#1C1E2E]'
                                  }`}
                                >
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenActionRowKey(null);
                                      void handleToggleSuspend(row);
                                    }}
                                    className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-medium hover:bg-[#8370F7]/10"
                                  >
                                    {row.status === 'Suspended' ? (
                                      <>
                                        <UserCheck size={14} className="text-[#16A34A]" />
                                        <span>Activate user</span>
                                      </>
                                    ) : (
                                      <>
                                        <UserX size={14} className="text-[#D97706]" />
                                        <span>Suspend user</span>
                                      </>
                                    )}
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenActionRowKey(null);
                                      void handleToggleRole(row);
                                    }}
                                    className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-medium hover:bg-[#8370F7]/10"
                                  >
                                    {row.role === 'admin' ? (
                                      <>
                                        <ShieldOff size={14} className="text-[#6D5CE7]" />
                                        <span>Demote to user</span>
                                      </>
                                    ) : (
                                      <>
                                        <ShieldCheck size={14} className="text-[#6D5CE7]" />
                                        <span>Make admin</span>
                                      </>
                                    )}
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenActionRowKey(null);
                                      handleDeleteUser(row);
                                    }}
                                    className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-medium text-[#DC2626] hover:bg-[#FEE2E2]/40"
                                  >
                                    <Trash2 size={14} />
                                    <span>Delete user</span>
                                  </button>
                                </div>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Pagination Footer (matching Image 2 bottom bar!) */}
                <div
                  className={`flex flex-wrap items-center justify-between gap-3 border-t px-5 py-3.5 text-xs ${
                    isDark ? 'border-[#26283A]' : 'border-[#EEF0F5]'
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-3">
                    <span className={mutedText}>
                      Showing{' '}
                      <strong className={isDark ? 'text-white' : 'text-[#1C1E2E]'}>
                        {showingFrom}–{showingTo}
                      </strong>{' '}
                      of{' '}
                      <strong className={isDark ? 'text-white' : 'text-[#1C1E2E]'}>
                        {filteredRows.length.toLocaleString()}
                      </strong>{' '}
                      users
                    </span>

                    <div className="flex items-center gap-2">
                      <span className={mutedText}>Rows:</span>
                      <div className="relative inline-flex items-center">
                        <select
                          aria-label="Rows per page"
                          value={rowsPerPage}
                          onChange={(e) => {
                            setRowsPerPage(Number(e.target.value));
                            setCurrentPage(1);
                          }}
                          className={`h-8 cursor-pointer appearance-none rounded-lg border pl-2.5 pr-7 text-xs font-medium outline-none ${
                            isDark
                              ? 'border-[#2E3042] bg-[#1E202E] text-[#E5E7F2]'
                              : 'border-[#E2E4EE] bg-[#F8F9FB] text-[#2F3247]'
                          }`}
                        >
                          {[8, 10, 25, 50].map((size) => (
                            <option
                              key={size}
                              value={size}
                              className={isDark ? 'bg-[#181A26] text-white' : 'bg-white text-[#1C1E2E]'}
                            >
                              {size} / page
                            </option>
                          ))}
                        </select>
                        <ChevronDown
                          size={13}
                          aria-hidden="true"
                          className={`pointer-events-none absolute right-2 ${mutedText}`}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Page Numbers */}
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      aria-label="Previous page"
                      disabled={safePage <= 1}
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors disabled:opacity-35 ${
                        isDark ? 'hover:bg-[#232638]' : 'hover:bg-[#F2F3F8]'
                      }`}
                    >
                      <ChevronLeft size={15} />
                    </button>

                    {pageNumbers.map((item, idx) =>
                      item === 'ellipsis' ? (
                        <span key={`e-${idx}`} className={`px-1.5 ${mutedText}`}>
                          …
                        </span>
                      ) : (
                        <button
                          key={item}
                          type="button"
                          onClick={() => setCurrentPage(item)}
                          aria-current={item === safePage ? 'page' : undefined}
                          className={`flex h-8 min-w-8 items-center justify-center rounded-lg px-2 text-xs font-semibold transition-colors ${
                            item === safePage
                              ? 'bg-[#635BFF] text-white shadow-sm'
                              : isDark
                              ? 'text-[#B4B7CE] hover:bg-[#232638]'
                              : 'text-[#3C4156] hover:bg-[#F2F3F8]'
                          }`}
                        >
                          {item}
                        </button>
                      )
                    )}

                    <button
                      type="button"
                      aria-label="Next page"
                      disabled={safePage >= totalPages}
                      onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                      className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors disabled:opacity-35 ${
                        isDark ? 'hover:bg-[#232638]' : 'hover:bg-[#F2F3F8]'
                      }`}
                    >
                      <ChevronRight size={15} />
                    </button>
                  </div>
                </div>
              </article>
            </div>

            {/* Right Column (4 cols on xl — matching Image 1's two right-hand analytics cards) */}
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:col-span-4 xl:grid-cols-1">
              {/* Right Top Card: Active User Retention Trend (matching Portfolio occupancy) */}
              <article
                style={adminPopStyle(7)}
                className={`admin-pop-card rounded-3xl border p-5 shadow-[0_2px_12px_rgba(18,20,40,0.03)] ${surfaceCard}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="text-[14.5px] font-semibold">User retention rate</h2>
                    <div className="mt-1 flex items-baseline gap-2">
                      <span className="text-[20px] font-bold tracking-tight">
                        <RollingNumber value="96.0%" delayMs={640} />
                      </span>
                      <span className="text-[11.5px] font-semibold text-[#16A34A]">
                        +0.8 pts vs September
                      </span>
                    </div>
                  </div>
                  <span className={`text-[11.5px] font-medium ${mutedText}`}>12 months</span>
                </div>

                <div className="relative mt-4 h-[175px] w-full">
                  <div
                    className={`pointer-events-none absolute right-5 top-1 z-10 rounded-full px-2.5 py-1 text-[10.5px] font-semibold shadow-sm ${
                      isDark
                        ? 'bg-[#26293D] text-white'
                        : 'bg-[#F4F3FB] text-[#1C1E2E]'
                    }`}
                  >
                    July · 96.4% · peak
                  </div>

                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={ACTIVITY_TREND}
                      margin={{ top: 20, right: 8, left: -18, bottom: 0 }}
                    >
                      <defs>
                        <linearGradient id="qcUserTrendFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#6D5CE7" stopOpacity={0.22} />
                          <stop offset="95%" stopColor="#6D5CE7" stopOpacity={0.01} />
                        </linearGradient>
                      </defs>
                      <XAxis
                        dataKey="month"
                        axisLine={false}
                        tickLine={false}
                        tick={{ fill: isDark ? '#8C90AA' : '#8E92A9', fontSize: 10.5 }}
                      />
                      <YAxis
                        domain={[94, 97]}
                        ticks={[94, 95.5, 97]}
                        axisLine={false}
                        tickLine={false}
                        tick={{ fill: isDark ? '#8C90AA' : '#8E92A9', fontSize: 10 }}
                      />
                      <Tooltip
                        content={({ active, payload }) => {
                          if (!active || !payload?.length) return null;
                          const pt = payload[0]?.payload as ActivityPoint;
                          return (
                            <div
                              className={`rounded-xl border px-3 py-1.5 text-xs shadow-md ${
                                isDark
                                  ? 'border-[#33364D] bg-[#1D1F2E] text-white'
                                  : 'border-[#E6E7F2] bg-white text-[#1C1E2E]'
                              }`}
                            >
                              <span className="font-bold text-[#6D5CE7]">{pt.rate}%</span> active
                            </div>
                          );
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="rate"
                        stroke="#4E3EC8"
                        strokeWidth={2.2}
                        fill="url(#qcUserTrendFill)"
                        dot={(props) => {
                          const pt = props.payload as ActivityPoint;
                          if (!pt.isPeak || props.cx == null || props.cy == null) {
                            return <g key={`d-${props.index}`} />;
                          }
                          return (
                            <circle
                              key={`peak-${props.index}`}
                              cx={props.cx}
                              cy={props.cy}
                              r={4.5}
                              fill="#5B4BE0"
                              stroke="#FFFFFF"
                              strokeWidth={2}
                            />
                          );
                        }}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </article>

              {/* Right Bottom Card: Users by Plan Donut (matching Doors by type in Image 1) */}
              <article
                style={adminPopStyle(8)}
                className={`admin-pop-card flex flex-col justify-between rounded-3xl border p-5 shadow-[0_2px_12px_rgba(18,20,40,0.03)] ${surfaceCard}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-[14.5px] font-semibold">Users by plan</h2>
                  <span className={`text-[11.5px] font-medium ${mutedText}`}>
                    {totalPlanUsers.toLocaleString()} users
                  </span>
                </div>

                {/* Donut Ring + Floating Callout Pill */}
                <div className="relative mx-auto my-5 flex h-[196px] w-[196px] items-center justify-center">
                  <div
                    className={`pointer-events-none absolute -right-4 top-2 z-10 rounded-full border px-3 py-1 text-[10.5px] font-semibold shadow-sm ${
                      isDark
                        ? 'border-[#33364D] bg-[#202336] text-white'
                        : 'border-[#EAEAF5] bg-white text-[#1C1E2E]'
                    }`}
                  >
                    {activePlanSlice.label} · {activePlanSlice.count} users
                  </div>

                  <svg
                    viewBox="0 0 200 200"
                    className="h-full w-full overflow-visible"
                    role="img"
                    aria-label="Users by plan breakdown"
                  >
                    <circle
                      cx="100"
                      cy="100"
                      r="72"
                      fill="none"
                      stroke={isDark ? '#232638' : '#F3F3FA'}
                      strokeWidth="15"
                    />
                    {planArcs.map(({ slice, path }) => {
                      const isSelected = slice.key === selectedSlice;
                      return (
                        <path
                          key={slice.key}
                          d={path}
                          fill="none"
                          stroke={slice.color}
                          strokeWidth={isSelected ? 18 : 15}
                          strokeLinecap="round"
                          className="cursor-pointer transition-all duration-200"
                          onMouseEnter={() => setSelectedSlice(slice.key)}
                          onClick={() => setSelectedSlice(slice.key)}
                        />
                      );
                    })}
                  </svg>

                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span className="text-[22px] font-bold leading-none">
                      <RollingNumber value={`${activePlanSlice.percent}%`} delayMs={700} durationMs={860} />
                    </span>
                    <span className={`mt-1 text-[11px] font-medium ${mutedText}`}>
                      {activePlanSlice.label}
                    </span>
                  </div>
                </div>

                {/* Clean 4-row Breakdown List (matching Image 1 bottom-right list) */}
                <div className="flex flex-col gap-2.5 pt-1 text-[12.5px]">
                  {USER_PLAN_SLICES.map((slice) => {
                    const isSelected = slice.key === selectedSlice;
                    return (
                      <button
                        key={slice.key}
                        type="button"
                        onClick={() => setSelectedSlice(slice.key)}
                        className={`flex w-full items-center justify-between rounded-xl px-2 py-1 text-left transition-colors ${
                          isSelected
                            ? isDark
                              ? 'bg-[#252347]'
                              : 'bg-[#F3F1FE]'
                            : isDark
                            ? 'hover:bg-[#1E2030]'
                            : 'hover:bg-[#F8F8FD]'
                        }`}
                      >
                        <span className="inline-flex items-center gap-2">
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: slice.color }}
                          />
                          <span className={isSelected ? 'font-semibold' : mutedText}>
                            {slice.label}
                          </span>
                        </span>
                        <span className="font-semibold">{slice.count.toLocaleString()}</span>
                      </button>
                    );
                  })}
                </div>
              </article>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};

export default AdminUser;
