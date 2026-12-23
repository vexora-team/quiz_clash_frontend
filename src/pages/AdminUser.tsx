import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import {
  Ban,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleDollarSign,
  Clock,
  CreditCard,
  Download,
  FileQuestion,
  HelpCircle,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  Moon,
  MoreVertical,
  RefreshCw,
  Search,
  Settings,
  Sparkles,
  Sun,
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

type AdminNavSection = 'dashboard' | 'users' | 'payments' | 'settings';
type UserStatus = 'Active' | 'Suspended' | 'Banned' | 'Pending';
type StatusFilter = 'all' | UserStatus;
type StatusSliceKey = 'active' | 'admin' | 'pending' | 'suspended' | 'banned';

interface AdminUserRow {
  rowKey: string;
  dbId: number;
  name: string;
  email: string;
  role: 'user' | 'admin';
  status: UserStatus;
  restrictionReason?: string | null;
  restrictionDays?: number | null;
  suspendedUntil?: string | null;
  quizzesGenerated: number;
  coinBalance: number;
  verifiedLabel: string;
  joined: string;
  avatarBg: string;
  avatarText: string;
}

type ModerationModalState =
  | { type: 'suspend'; row: AdminUserRow }
  | { type: 'ban'; row: AdminUserRow }
  | null;

const SUSPEND_DAY_PRESETS = [1, 3, 7, 14, 30] as const;

interface SignupMonthPoint {
  month: string;
  count: number;
}

interface StatusSlice {
  key: StatusSliceKey;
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
  const status = (u.account_status || '').toLowerCase();
  if (status === 'banned') return 'Banned';
  if (status === 'suspended' || !u.is_active) return 'Suspended';
  if (!u.email_verified_at) return 'Pending';
  return 'Active';
}

export const AdminUser: React.FC = () => {
  const { user, logout, resolvedTheme, setTheme, uiLanguage, getErrorMessage, showToast } =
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
  const [rowsPerPage, setRowsPerPage] = useState<number>(10);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [openActionMenu, setOpenActionMenu] = useState<{
    row: AdminUserRow;
    top: number;
    left: number;
  } | null>(null);
  const [moderationModal, setModerationModal] = useState<ModerationModalState>(null);
  const [suspendDaysInput, setSuspendDaysInput] = useState<string>('3');
  const [moderationReason, setModerationReason] = useState<string>('');
  const [moderationError, setModerationError] = useState<string>('');
  const [moderationSubmitting, setModerationSubmitting] = useState<boolean>(false);
  const [selectedSlice, setSelectedSlice] = useState<StatusSliceKey>('active');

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
    if (!openActionMenu) return;
    const closeMenu = () => setOpenActionMenu(null);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeMenu();
    };
    window.addEventListener('click', closeMenu);
    window.addEventListener('resize', closeMenu);
    window.addEventListener('scroll', closeMenu, true);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('click', closeMenu);
      window.removeEventListener('resize', closeMenu);
      window.removeEventListener('scroll', closeMenu, true);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [openActionMenu]);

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
        restrictionReason: u.restriction_reason ?? null,
        restrictionDays: u.restriction_days ?? null,
        suspendedUntil: u.suspended_until ?? null,
        quizzesGenerated: quizCountByOwner.get(u.id) ?? 0,
        coinBalance: u.coins ?? 0,
        verifiedLabel: u.email_verified_at ? formatDateLabel(u.email_verified_at) : 'Unverified',
        joined: formatDateLabel(u.created_at || u.email_verified_at),
        avatarBg: palette.bg,
        avatarText: palette.text
      };
    });
  }, [dbUsers, quizCountByOwner]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return liveRows.filter((row) => {
      if (statusFilter !== 'all' && row.status !== statusFilter) return false;
      if (!q) return true;
      return (
        row.name.toLowerCase().includes(q) ||
        row.email.toLowerCase().includes(q) ||
        row.status.toLowerCase().includes(q) ||
        row.role.toLowerCase().includes(q)
      );
    });
  }, [liveRows, searchQuery, statusFilter]);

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
    for (let p = start; p <= end; p++) pages.push(p);
    if (safePage < totalPages - 2) pages.push('ellipsis');
    pages.push(totalPages);
    return pages;
  }, [totalPages, safePage]);

  // 100% Real KPI counts from DB
  const totalUsersCount = stats?.total_users ?? dbUsers.length;
  const activeUsersCount = stats?.active_users ?? liveRows.filter((r) => r.status === 'Active').length;
  const suspendedCount =
    stats?.suspended_users ?? liveRows.filter((r) => r.status === 'Suspended').length;
  const bannedCount =
    stats?.banned_users ?? liveRows.filter((r) => r.status === 'Banned').length;
  const restrictedCount = suspendedCount + bannedCount;
  const pendingCount = liveRows.filter((r) => r.status === 'Pending').length;
  const newThisMonthCount = useMemo(() => {
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth();
    return dbUsers.filter((u) => {
      const iso = u.created_at || u.email_verified_at;
      if (!iso) return false;
      const d = new Date(iso);
      return !Number.isNaN(d.getTime()) && d.getFullYear() === y && d.getMonth() === m;
    }).length;
  }, [dbUsers]);

  const activeRatePct =
    totalUsersCount > 0 ? Math.round((activeUsersCount / totalUsersCount) * 100) : 0;

  // Real 6-month signup trend computed from dbUsers.created_at
  const monthlySignupTrend = useMemo<SignupMonthPoint[]>(() => {
    const now = new Date();
    const buckets: { year: number; month: number; label: string; count: number }[] = [];
    for (let offset = 5; offset >= 0; offset--) {
      const d = new Date(now.getFullYear(), now.getMonth() - offset, 1);
      buckets.push({
        year: d.getFullYear(),
        month: d.getMonth(),
        label: d.toLocaleDateString('en-US', { month: 'short' }),
        count: 0
      });
    }
    for (const u of dbUsers) {
      const iso = u.created_at || u.email_verified_at;
      if (!iso) continue;
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) continue;
      const target = buckets.find((b) => b.year === d.getFullYear() && b.month === d.getMonth());
      if (target) target.count += 1;
    }
    return buckets.map((b) => ({ month: b.label, count: b.count }));
  }, [dbUsers]);

  const miniBarHeights = useMemo(() => {
    const maxVal = Math.max(1, ...monthlySignupTrend.map((p) => p.count));
    return monthlySignupTrend.map((p) => Math.max(18, Math.round((p.count / maxVal) * 100)));
  }, [monthlySignupTrend]);

  // Real Status/Role donut slices computed from dbUsers
  const statusSlices = useMemo<StatusSlice[]>(() => {
    const total = Math.max(1, liveRows.length);
    const activeStandard = liveRows.filter((r) => r.status === 'Active' && r.role !== 'admin').length;
    const admins = liveRows.filter(
      (r) => r.role === 'admin' && r.status !== 'Suspended' && r.status !== 'Banned'
    ).length;
    const pending = liveRows.filter((r) => r.status === 'Pending').length;
    const suspended = liveRows.filter((r) => r.status === 'Suspended').length;
    const banned = liveRows.filter((r) => r.status === 'Banned').length;

    return [
      {
        key: 'active',
        label: 'Active Users',
        count: activeStandard,
        percent: Math.round((activeStandard / total) * 100),
        color: '#6D5CE7'
      },
      {
        key: 'admin',
        label: 'Admins',
        count: admins,
        percent: Math.round((admins / total) * 100),
        color: '#9D8FF5'
      },
      {
        key: 'pending',
        label: 'Pending',
        count: pending,
        percent: Math.round((pending / total) * 100),
        color: '#C7C0FA'
      },
      {
        key: 'suspended',
        label: 'Suspended',
        count: suspended,
        percent: Math.round((suspended / total) * 100),
        color: '#F59E0B'
      },
      {
        key: 'banned',
        label: 'Banned',
        count: banned,
        percent: Math.round((banned / total) * 100),
        color: '#E55365'
      }
    ];
  }, [liveRows]);

  const activeSlice =
    statusSlices.find((s) => s.key === selectedSlice) ?? statusSlices[0];

  const statusArcs = useMemo(() => {
    const nonZero = statusSlices.filter((s) => s.count > 0);
    const total = nonZero.reduce((acc, s) => acc + s.count, 0);
    if (total === 0) return [];
    const gap = nonZero.length > 1 ? 8 : 0;
    const usable = 360 - gap * nonZero.length;
    const spans = nonZero.map((s) => Math.max(10, (s.count / total) * usable));
    return nonZero.map((slice, idx) => {
      const start =
        -10 + spans.slice(0, idx).reduce((acc, s) => acc + s + gap, 0) + gap / 2;
      const end = Math.min(start + 358, start + spans[idx]);
      return {
        slice,
        path: describeArc(100, 100, 72, start, end)
      };
    });
  }, [statusSlices]);

  const openSuspendModal = (row: AdminUserRow) => {
    setSuspendDaysInput('3');
    setModerationReason(row.restrictionReason || '');
    setModerationError('');
    setModerationModal({ type: 'suspend', row });
  };

  const openBanModal = (row: AdminUserRow) => {
    setModerationReason(row.restrictionReason || '');
    setModerationError('');
    setModerationModal({ type: 'ban', row });
  };

  const closeModerationModal = () => {
    if (moderationSubmitting) return;
    setModerationModal(null);
    setModerationError('');
  };

  const handleRestoreUser = async (row: AdminUserRow) => {
    try {
      const updated = await api.restoreAdminUser(row.dbId, uiLanguage);
      setDbUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
      showToast(
        row.status === 'Banned'
          ? `Unbanned and restored ${row.name}.`
          : `Unsuspended ${row.name}.`,
        'success'
      );
      void loadData();
    } catch (err) {
      showToast(getErrorMessage(err), 'error');
    }
  };

  const handleSubmitModeration = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!moderationModal) return;

    const trimmedReason = moderationReason.trim();
    if (trimmedReason.length < 2) {
      setModerationError('Please enter a clear reason (at least 2 characters).');
      return;
    }

    if (moderationModal.type === 'suspend') {
      const parsedDays = Number.parseInt(suspendDaysInput, 10);
      if (!Number.isFinite(parsedDays) || parsedDays < 1 || parsedDays > 365) {
        setModerationError('Please enter a valid number of days between 1 and 365.');
        return;
      }

      setModerationSubmitting(true);
      setModerationError('');
      try {
        const updated = await api.suspendAdminUser(
          moderationModal.row.dbId,
          { days: parsedDays, reason: trimmedReason },
          uiLanguage
        );
        setDbUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
        showToast(
          `Suspended ${moderationModal.row.name} for ${parsedDays} day${parsedDays === 1 ? '' : 's'}.`,
          'success'
        );
        setModerationModal(null);
        void loadData();
      } catch (err) {
        setModerationError(getErrorMessage(err));
      } finally {
        setModerationSubmitting(false);
      }
      return;
    }

    setModerationSubmitting(true);
    setModerationError('');
    try {
      const updated = await api.banAdminUser(
        moderationModal.row.dbId,
        { reason: trimmedReason },
        uiLanguage
      );
      setDbUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
      showToast(
        `Banned ${moderationModal.row.name}. Access stays locked until admin review.`,
        'success'
      );
      setModerationModal(null);
      void loadData();
    } catch (err) {
      setModerationError(getErrorMessage(err));
    } finally {
      setModerationSubmitting(false);
    }
  };

  const handleExportCsv = () => {
    const header = ['Name', 'Email', 'Role', 'Status', 'Quizzes Generated', 'Coin Balance', 'Verified', 'Joined'];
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
          `"${r.verifiedLabel}"`,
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

  const renderStatusPill = (row: AdminUserRow) => {
    const { status } = row;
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
      const tipParts = [
        row.restrictionDays ? `${row.restrictionDays}d suspension` : 'Suspended',
        row.suspendedUntil ? `until ${formatDateLabel(row.suspendedUntil)}` : null,
        row.restrictionReason ? `Reason: ${row.restrictionReason}` : null
      ].filter(Boolean);
      return (
        <span
          title={tipParts.join(' · ')}
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${
            isDark ? 'bg-[#3B2A15] text-[#FCD34D]' : 'bg-[#FEF3C7] text-[#B45309]'
          }`}
        >
          <span className="h-1.5 w-1.5 rounded-full bg-[#F59E0B]" />
          <span>
            Suspended{row.restrictionDays ? ` (${row.restrictionDays}d)` : ''}
          </span>
        </span>
      );
    }
    if (status === 'Banned') {
      return (
        <span
          title={
            row.restrictionReason
              ? `Banned · Reason: ${row.restrictionReason}`
              : 'Banned until admin review'
          }
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${
            isDark ? 'bg-[#3D1821] text-[#FF8D96]' : 'bg-[#FEE2E2] text-[#B91C1C]'
          }`}
        >
          <span className="h-1.5 w-1.5 rounded-full bg-[#DC2626]" />
          <span>Banned</span>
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
            const isActive = item.id === 'users';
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

  return (
    <div
      className={`fixed inset-0 z-[100] flex overflow-hidden transition-colors ${
        isDark ? 'bg-[#10111A] text-[#F2F3FA]' : 'bg-[#F8F8FC] text-[#1C1E2E]'
      }`}
    >
      {/* Desktop Left Sidebar */}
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

      {/* Mobile Drawer */}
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
          {/* Header */}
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
                <p className={`mt-0.5 text-[12.5px] ${mutedText}`}>
                  {totalUsersCount.toLocaleString()} database accounts ·{' '}
                  {stats?.total_quizzes?.toLocaleString() ?? dbQuizzes.length} quizzes generated
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div
                className={`flex h-10 items-center gap-2 rounded-full border px-4 transition-colors ${
                  isDark
                    ? 'border-[#2A2C3E] bg-[#181A26] focus-within:border-[#8370F7]'
                    : 'border-[#E5E6F2] bg-white focus-within:border-[#8370F7]'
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
                  placeholder="Search users or email..."
                  aria-label="Search users or email"
                  className="w-40 bg-transparent text-[13px] outline-none sm:w-56"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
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

          {/* Row 1: 4 Real KPI Cards */}
          <section
            aria-label="User summary statistics"
            className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
          >
            {/* Card 1: Total User */}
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
                  {stats?.verified_users?.toLocaleString() ?? 0} verified accounts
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

            {/* Card 2: Active Users */}
            <article
              style={adminPopStyle(2)}
              className={`admin-pop-card flex items-center justify-between gap-3 rounded-3xl border p-5 shadow-[0_2px_12px_rgba(18,20,40,0.03)] transition-shadow hover:shadow-[0_12px_28px_rgba(131,112,247,0.12)] ${surfaceCard}`}
            >
              <div className="min-w-0">
                <p className={`text-[12.5px] font-medium ${mutedText}`}>Active Today</p>
                <div className="mt-1.5 text-[28px] font-bold leading-none tracking-tight sm:text-[30px]">
                  {loading ? '…' : <RollingNumber value={activeUsersCount} delayMs={270} />}
                </div>
                <p className={`mt-2 text-[11.5px] ${mutedText}`}>
                  {activeUsersCount} of {totalUsersCount} active accounts
                </p>
              </div>
              <div className="flex h-12 shrink-0 items-end gap-1.5" aria-hidden="true">
                {miniBarHeights.map((h, i) => (
                  <span
                    key={i}
                    style={{ height: `${h}%` }}
                    className={`w-1.5 rounded-full ${
                      i === miniBarHeights.length - 1
                        ? 'bg-[#6D5CE7]'
                        : isDark
                        ? 'bg-[#3A3569]'
                        : 'bg-[#CFC8FA]'
                    }`}
                  />
                ))}
              </div>
            </article>

            {/* Card 3: New This Month */}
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
                  Joined this calendar month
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

            {/* Card 4: Suspended / Banned */}
            <article
              style={adminPopStyle(4)}
              className={`admin-pop-card flex items-center justify-between gap-3 rounded-3xl border p-5 shadow-[0_2px_12px_rgba(18,20,40,0.03)] transition-shadow hover:shadow-[0_12px_28px_rgba(131,112,247,0.12)] ${surfaceCard}`}
            >
              <div className="min-w-0">
                <p className={`text-[12.5px] font-medium ${mutedText}`}>Suspended / Banned</p>
                <div className="mt-1.5 text-[28px] font-bold leading-none tracking-tight sm:text-[30px]">
                  {loading ? '…' : <RollingNumber value={restrictedCount} delayMs={450} />}
                </div>
                <p className={`mt-2 text-[11.5px] ${mutedText}`}>
                  {suspendedCount} suspended · {bannedCount} banned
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
                    stroke={restrictedCount > 0 ? '#D13948' : '#7D6DF5'}
                    strokeWidth="5"
                    strokeLinecap="round"
                    strokeDasharray={`${
                      totalUsersCount > 0 && restrictedCount > 0
                        ? Math.max(12, (restrictedCount / totalUsersCount) * 138.2)
                        : 0
                    } 138.2`}
                  />
                </svg>
                <span className="absolute text-[10.5px] font-bold">
                  {restrictedCount}/{totalUsersCount}
                </span>
              </div>
            </article>
          </section>

          {/* Row 2: Main 12-Col Layout */}
          <section className="grid grid-cols-1 gap-5 xl:grid-cols-12">
            {/* Left Column (8 cols) */}
            <div className="flex min-w-0 flex-col gap-5 xl:col-span-8">
              {/* Account Watch Banner */}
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
                      {suspendedCount} suspended, {bannedCount} banned, and {pendingCount} pending user accounts in database.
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

              {/* Real User Table Card */}
              <article
                style={adminPopStyle(6)}
                className={`admin-pop-card overflow-hidden rounded-3xl border shadow-[0_2px_12px_rgba(18,20,40,0.03)] ${surfaceCard}`}
              >
                <div
                  className={`flex flex-wrap items-center justify-between gap-2.5 border-b px-5 py-3.5 ${
                    isDark ? 'border-[#26283A]' : 'border-[#EFF0F6]'
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(['all', 'Active', 'Suspended', 'Banned', 'Pending'] as StatusFilter[]).map((st) => {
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
                  <span className={`text-xs ${mutedText}`}>
                    {filteredRows.length.toLocaleString()} real accounts
                  </span>
                </div>

                {/* Mobile Card List (no horizontal scroll on phones/tablets) */}
                <div className={`divide-y md:hidden ${isDark ? 'divide-[#232536]' : 'divide-[#F0F1F7]'}`}>
                  {loading ? (
                    <div className={`py-10 text-center text-sm ${mutedText}`}>
                      Loading users from database…
                    </div>
                  ) : pagedRows.length === 0 ? (
                    <div className={`py-10 text-center text-sm ${mutedText}`}>
                      No users match your search or status filter.
                    </div>
                  ) : (
                    pagedRows.map((row, rowIdx) => (
                      <div
                        key={row.rowKey}
                        style={adminPopStyle(rowIdx, { baseMs: 180, stepMs: 40 })}
                        className="admin-row-pop flex flex-col gap-3 px-4 py-3.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-3">
                            <span
                              style={{
                                backgroundColor: row.avatarBg,
                                color: row.avatarText
                              }}
                              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold"
                            >
                              {getInitials(row.name)}
                            </span>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="truncate text-[13.5px] font-semibold">
                                  {row.name}
                                </span>
                                {row.role === 'admin' && (
                                  <span className="shrink-0 rounded-full bg-[#8370F7]/15 px-2 py-0.5 text-[10px] font-semibold text-[#6D5CE7]">
                                    Admin
                                  </span>
                                )}
                              </div>
                              <div className={`truncate font-mono text-[11.5px] ${mutedText}`}>
                                {row.email}
                              </div>
                            </div>
                          </div>

                          <button
                            type="button"
                            aria-label={`Actions for ${row.name}`}
                            aria-expanded={openActionMenu?.row.rowKey === row.rowKey}
                            onClick={(e) => {
                              e.stopPropagation();
                              if (openActionMenu?.row.rowKey === row.rowKey) {
                                setOpenActionMenu(null);
                                return;
                              }
                              const rect = e.currentTarget.getBoundingClientRect();
                              const menuWidth = 176;
                              const menuHeight = 104;
                              const openUpward = rect.bottom + menuHeight + 12 > window.innerHeight;
                              const top = openUpward
                                ? Math.max(12, rect.top - menuHeight - 6)
                                : rect.bottom + 6;
                              const left = Math.max(
                                12,
                                Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - 12)
                              );
                              setOpenActionMenu({ row, top, left });
                            }}
                            className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors ${
                              openActionMenu?.row.rowKey === row.rowKey
                                ? 'bg-[#8370F7]/18 text-[#8370F7]'
                                : isDark
                                ? 'text-[#A0A4BC] hover:bg-[#24273A]'
                                : 'text-[#646A7D] hover:bg-[#F1F2F8]'
                            }`}
                          >
                            <MoreVertical size={16} />
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          {renderStatusPill(row)}
                          <div className="flex items-center gap-3">
                            <span className="inline-flex items-center gap-1 font-medium">
                              <FileQuestion size={13} className={mutedText} />
                              {row.quizzesGenerated}
                            </span>
                            <span className="inline-flex items-center gap-1 font-mono font-medium">
                              <CircleDollarSign size={13} className="text-[#D97706]" />
                              {row.coinBalance.toLocaleString()}
                            </span>
                            <span className={`font-mono text-[11px] ${mutedText}`}>{row.joined}</span>
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {/* Desktop / Tablet Responsive Table (fits 100% width with zero horizontal scrollbar) */}
                <div className="hidden w-full md:block">
                  <table className="w-full table-auto border-collapse text-left">
                    <thead>
                      <tr
                        className={`border-b text-[11px] font-semibold uppercase tracking-wider ${
                          isDark
                            ? 'border-[#26283A] bg-[#141622] text-[#8E93AE]'
                            : 'border-[#EFF0F6] bg-[#F8F9FC] text-[#6A7185]'
                        }`}
                      >
                        <th className="py-3.5 pl-5 pr-2">USER</th>
                        <th className="px-2.5 py-3.5">STATUS</th>
                        <th className="px-2.5 py-3.5">QUIZZES</th>
                        <th className="px-2.5 py-3.5">COINS</th>
                        <th className="hidden px-2.5 py-3.5 lg:table-cell">JOINED</th>
                        <th className="py-3.5 pl-2 pr-4 text-right">ACTIONS</th>
                      </tr>
                    </thead>
                    <tbody
                      className={`divide-y ${isDark ? 'divide-[#232536]' : 'divide-[#F0F1F7]'}`}
                    >
                      {loading ? (
                        <tr>
                          <td colSpan={6} className={`py-10 text-center text-sm ${mutedText}`}>
                            Loading users from database…
                          </td>
                        </tr>
                      ) : pagedRows.length === 0 ? (
                        <tr>
                          <td colSpan={6} className={`py-10 text-center text-sm ${mutedText}`}>
                            No users match your search or status filter.
                          </td>
                        </tr>
                      ) : (
                        pagedRows.map((row, rowIdx) => (
                          <tr
                            key={row.rowKey}
                            style={adminPopStyle(rowIdx, { baseMs: 220, stepMs: 40 })}
                            className={`admin-row-pop transition-colors ${
                              isDark ? 'hover:bg-[#1E2030]/70' : 'hover:bg-[#FAF9FF]'
                            }`}
                          >
                            <td className="max-w-[230px] py-3.5 pl-5 pr-2 xl:max-w-[260px]">
                              <div className="flex min-w-0 items-center gap-2.5">
                                <span
                                  style={{
                                    backgroundColor: row.avatarBg,
                                    color: row.avatarText
                                  }}
                                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold tracking-tight"
                                >
                                  {getInitials(row.name)}
                                </span>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5">
                                    <span className="truncate text-[13.5px] font-semibold leading-tight">
                                      {row.name}
                                    </span>
                                    {row.role === 'admin' && (
                                      <span className="shrink-0 rounded-full bg-[#8370F7]/15 px-2 py-0.5 text-[10px] font-semibold text-[#6D5CE7]">
                                        Admin
                                      </span>
                                    )}
                                  </div>
                                  <div
                                    title={row.email}
                                    className={`mt-0.5 truncate font-mono text-[11.5px] ${mutedText}`}
                                  >
                                    {row.email}
                                  </div>
                                </div>
                              </div>
                            </td>

                            <td className="whitespace-nowrap px-2.5 py-3.5">
                              {renderStatusPill(row)}
                            </td>

                            <td className="whitespace-nowrap px-2.5 py-3.5">
                              <div className="inline-flex items-center gap-1.5 text-[13.5px] font-medium">
                                <FileQuestion size={14} className={mutedText} aria-hidden="true" />
                                <span className="tabular-nums">{row.quizzesGenerated}</span>
                              </div>
                            </td>

                            <td className="whitespace-nowrap px-2.5 py-3.5">
                              <div className="inline-flex items-center gap-1.5 font-mono text-[13px] font-medium">
                                <CircleDollarSign
                                  size={14}
                                  className="text-[#D97706]"
                                  aria-hidden="true"
                                />
                                <span>{row.coinBalance.toLocaleString()}</span>
                              </div>
                            </td>

                            <td
                              className={`hidden whitespace-nowrap px-2.5 py-3.5 font-mono text-[12px] lg:table-cell ${mutedText}`}
                            >
                              {row.joined}
                            </td>

                            <td className="whitespace-nowrap py-3.5 pl-2 pr-4 text-right">
                              <button
                                type="button"
                                aria-label={`Actions for ${row.name}`}
                                aria-expanded={openActionMenu?.row.rowKey === row.rowKey}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (openActionMenu?.row.rowKey === row.rowKey) {
                                    setOpenActionMenu(null);
                                    return;
                                  }
                                  const rect = e.currentTarget.getBoundingClientRect();
                                  const menuWidth = 176;
                                  const menuHeight = 104;
                                  const openUpward = rect.bottom + menuHeight + 12 > window.innerHeight;
                                  const top = openUpward
                                    ? Math.max(12, rect.top - menuHeight - 6)
                                    : rect.bottom + 6;
                                  const left = Math.max(
                                    12,
                                    Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - 12)
                                  );
                                  setOpenActionMenu({ row, top, left });
                                }}
                                className={`inline-flex h-8 w-8 items-center justify-center rounded-full transition-colors ${
                                  openActionMenu?.row.rowKey === row.rowKey
                                    ? 'bg-[#8370F7]/18 text-[#8370F7]'
                                    : isDark
                                    ? 'text-[#A0A4BC] hover:bg-[#24273A] hover:text-white'
                                    : 'text-[#646A7D] hover:bg-[#F1F2F8] hover:text-[#1C1E2E]'
                                }`}
                              >
                                <MoreVertical size={16} />
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Pagination Footer */}
                <div
                  className={`flex flex-wrap items-center justify-between gap-3 border-t px-5 py-3.5 text-xs ${
                    isDark ? 'border-[#26283A]' : 'border-[#EFF0F6]'
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-4">
                    <span className={mutedText}>
                      Showing{' '}
                      <strong className={isDark ? 'text-white' : 'text-[#1C1E2E]'}>
                        {filteredRows.length === 0 ? 0 : (safePage - 1) * rowsPerPage + 1}–
                        {Math.min(safePage * rowsPerPage, filteredRows.length)}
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
                              ? 'border-[#2E3044] bg-[#1E202E] text-[#F2F3FA]'
                              : 'border-[#E2E4EF] bg-white text-[#1C1E2E]'
                          }`}
                        >
                          {[5, 10, 20, 50].map((n) => (
                            <option
                              key={n}
                              value={n}
                              className={isDark ? 'bg-[#181A26]' : 'bg-white'}
                            >
                              {n} / page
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

            {/* Right Column (4 cols — Real DB Charts) */}
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:col-span-4 xl:grid-cols-1">
              {/* Right Top Card: Real Monthly Signups Trend */}
              <article
                style={adminPopStyle(7)}
                className={`admin-pop-card rounded-3xl border p-5 shadow-[0_2px_12px_rgba(18,20,40,0.03)] ${surfaceCard}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="text-[14.5px] font-semibold">Monthly user signups</h2>
                    <div className="mt-1 flex items-baseline gap-2">
                      <span className="text-[20px] font-bold tracking-tight">
                        <RollingNumber value={newThisMonthCount} delayMs={640} />
                      </span>
                      <span className={`text-[11.5px] font-medium ${mutedText}`}>
                        joined this month
                      </span>
                    </div>
                  </div>
                  <span className={`text-[11.5px] font-medium ${mutedText}`}>6 months</span>
                </div>

                <div className="mt-4 h-[175px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={monthlySignupTrend}
                      margin={{ top: 14, right: 8, left: -18, bottom: 0 }}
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
                        allowDecimals={false}
                        axisLine={false}
                        tickLine={false}
                        tick={{ fill: isDark ? '#8C90AA' : '#8E92A9', fontSize: 10 }}
                      />
                      <Tooltip
                        content={({ active, payload }) => {
                          if (!active || !payload?.length) return null;
                          const pt = payload[0]?.payload as SignupMonthPoint;
                          return (
                            <div
                              className={`rounded-xl border px-3 py-1.5 text-xs shadow-md ${
                                isDark
                                  ? 'border-[#33364D] bg-[#1D1F2E] text-white'
                                  : 'border-[#E6E7F2] bg-white text-[#1C1E2E]'
                              }`}
                            >
                              <span className="font-bold text-[#6D5CE7]">{pt.count}</span> users ({pt.month})
                            </div>
                          );
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="count"
                        stroke="#4E3EC8"
                        strokeWidth={2.2}
                        fill="url(#qcUserTrendFill)"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </article>

              {/* Right Bottom Card: Real Users by Account Status */}
              <article
                style={adminPopStyle(8)}
                className={`admin-pop-card flex flex-col justify-between rounded-3xl border p-5 shadow-[0_2px_12px_rgba(18,20,40,0.03)] ${surfaceCard}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-[14.5px] font-semibold">Users by status</h2>
                  <span className={`text-[11.5px] font-medium ${mutedText}`}>
                    {liveRows.length.toLocaleString()} users
                  </span>
                </div>

                <div className="relative mx-auto my-5 flex h-[196px] w-[196px] items-center justify-center">
                  <svg
                    viewBox="0 0 200 200"
                    className="h-full w-full overflow-visible"
                    role="img"
                    aria-label="Users by account status breakdown"
                  >
                    <circle
                      cx="100"
                      cy="100"
                      r="72"
                      fill="none"
                      stroke={isDark ? '#232638' : '#F3F3FA'}
                      strokeWidth="15"
                    />
                    {statusArcs.map(({ slice, path }) => {
                      const isSelected = slice.key === activeSlice.key;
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
                      <RollingNumber value={`${activeSlice.percent}%`} delayMs={700} durationMs={860} />
                    </span>
                    <span className={`mt-1 text-[11px] font-medium ${mutedText}`}>
                      {activeSlice.label}
                    </span>
                  </div>
                </div>

                <div className="flex flex-col gap-2.5 pt-1 text-[12.5px]">
                  {statusSlices.map((slice) => {
                    const isSelected = slice.key === activeSlice.key;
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

      {/* Fixed Viewport Portal Action Menu (Suspend / Unsuspend & Ban / Unban) */}
      {openActionMenu &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="menu"
            onClick={(e) => e.stopPropagation()}
            style={{
              position: 'fixed',
              top: `${openActionMenu.top}px`,
              left: `${openActionMenu.left}px`,
              width: '188px'
            }}
            className={`z-[9999] rounded-2xl border p-1.5 text-left text-xs shadow-[0_18px_42px_rgba(10,12,26,0.34)] ${
              isDark
                ? 'border-[#343854] bg-[#1C1F30] text-[#F2F3FA]'
                : 'border-[#E2E4F2] bg-white text-[#1C1E2E]'
            }`}
          >
            {openActionMenu.row.status !== 'Banned' && (
              <>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    const target = openActionMenu.row;
                    setOpenActionMenu(null);
                    if (target.status === 'Suspended') {
                      void handleRestoreUser(target);
                    } else {
                      openSuspendModal(target);
                    }
                  }}
                  className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 font-medium transition-colors ${
                    isDark ? 'hover:bg-[#272B42]' : 'hover:bg-[#F3F1FE]'
                  }`}
                >
                  {openActionMenu.row.status === 'Suspended' ? (
                    <>
                      <UserCheck size={14} className="shrink-0 text-[#16A34A]" />
                      <span>Unsuspend user</span>
                    </>
                  ) : (
                    <>
                      <UserX size={14} className="shrink-0 text-[#F59E0B]" />
                      <span>Suspend user</span>
                    </>
                  )}
                </button>

                <div
                  className={`my-1 border-t ${isDark ? 'border-[#2B2F46]' : 'border-[#EFF0F7]'}`}
                />
              </>
            )}

            {openActionMenu.row.status === 'Banned' ? (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  const target = openActionMenu.row;
                  setOpenActionMenu(null);
                  void handleRestoreUser(target);
                }}
                className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 font-medium text-[#16A34A] transition-colors ${
                  isDark ? 'hover:bg-[#193024]' : 'hover:bg-[#ECFDF5]'
                }`}
              >
                <UserCheck size={14} className="shrink-0" />
                <span>Unban (Restore)</span>
              </button>
            ) : (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  const target = openActionMenu.row;
                  setOpenActionMenu(null);
                  openBanModal(target);
                }}
                className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 font-medium text-[#EF4444] transition-colors ${
                  isDark ? 'hover:bg-[#3A1E25]' : 'hover:bg-[#FEE2E2]/70'
                }`}
              >
                <Ban size={14} className="shrink-0" />
                <span>Ban user</span>
              </button>
            )}
          </div>,
          document.body
        )}

      {/* Suspend / Ban User Modal */}
      {moderationModal &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="qc-moderation-modal-title"
            onClick={closeModerationModal}
            className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className={`w-full max-w-[460px] overflow-hidden rounded-3xl border p-6 shadow-[0_24px_64px_rgba(0,0,0,0.42)] ${
                isDark
                  ? 'border-[#32354D] bg-[#161824] text-[#F2F3FA]'
                  : 'border-[#E6E7F2] bg-white text-[#1C1E2E]'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${
                      moderationModal.type === 'ban'
                        ? isDark
                          ? 'bg-[#3D1821] text-[#FF6B7B]'
                          : 'bg-[#FEE2E2] text-[#DC2626]'
                        : isDark
                        ? 'bg-[#3B2A15] text-[#FBBF24]'
                        : 'bg-[#FEF3C7] text-[#D97706]'
                    }`}
                  >
                    {moderationModal.type === 'ban' ? (
                      <Ban size={22} aria-hidden="true" />
                    ) : (
                      <Clock size={22} aria-hidden="true" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <h2
                      id="qc-moderation-modal-title"
                      className="text-[18px] font-bold leading-tight tracking-tight"
                    >
                      {moderationModal.type === 'ban' ? 'Ban user account' : 'Suspend user account'}
                    </h2>
                    <p className={`mt-0.5 truncate text-xs ${mutedText}`}>
                      {moderationModal.row.name} ({moderationModal.row.email})
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  aria-label="Close modal"
                  onClick={closeModerationModal}
                  disabled={moderationSubmitting}
                  className={`flex h-8 w-8 items-center justify-center rounded-full transition-colors ${
                    isDark
                      ? 'text-[#969AB3] hover:bg-[#25283C] hover:text-white'
                      : 'text-[#6C718A] hover:bg-[#F2F3F9] hover:text-[#1C1E2E]'
                  }`}
                >
                  <X size={16} />
                </button>
              </div>

              <form onSubmit={(e) => void handleSubmitModeration(e)} className="mt-5 space-y-4">
                {moderationModal.type === 'suspend' && (
                  <div>
                    <label
                      htmlFor="qc-suspend-days"
                      className="block text-xs font-semibold uppercase tracking-wider opacity-80"
                    >
                      Suspension Duration (Days)
                    </label>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {SUSPEND_DAY_PRESETS.map((preset) => {
                        const selected = Number(suspendDaysInput) === preset;
                        return (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setSuspendDaysInput(String(preset))}
                            className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                              selected
                                ? 'bg-[#6D5CE7] text-white'
                                : isDark
                                ? 'bg-[#23263A] text-[#C5C8DF] hover:bg-[#2E324B]'
                                : 'bg-[#F2F3F9] text-[#474B63] hover:bg-[#E7E9F5]'
                            }`}
                          >
                            {preset} {preset === 1 ? 'day' : 'days'}
                          </button>
                        );
                      })}
                    </div>
                    <div className="mt-2.5 flex items-center gap-2">
                      <input
                        id="qc-suspend-days"
                        type="number"
                        min={1}
                        max={365}
                        required
                        value={suspendDaysInput}
                        onChange={(e) => setSuspendDaysInput(e.target.value)}
                        className={`h-10 w-28 rounded-xl border px-3 text-sm font-semibold outline-none transition-colors ${
                          isDark
                            ? 'border-[#31354D] bg-[#1E2132] text-white focus:border-[#8370F7]'
                            : 'border-[#DCE0EE] bg-[#F9FAFD] text-[#1C1E2E] focus:border-[#6D5CE7]'
                        }`}
                      />
                      <span className={`text-xs ${mutedText}`}>
                        days (1 – 365). Account auto-unlocks when time expires.
                      </span>
                    </div>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="qc-moderation-reason"
                    className="block text-xs font-semibold uppercase tracking-wider opacity-80"
                  >
                    Reason (Shown to user)
                  </label>
                  <textarea
                    id="qc-moderation-reason"
                    rows={3}
                    required
                    maxLength={500}
                    value={moderationReason}
                    onChange={(e) => setModerationReason(e.target.value)}
                    placeholder={
                      moderationModal.type === 'ban'
                        ? 'Explain why this account is being banned...'
                        : 'Explain why this account is being suspended...'
                    }
                    className={`mt-2 w-full resize-none rounded-2xl border px-3.5 py-2.5 text-[13.5px] leading-relaxed outline-none transition-colors ${
                      isDark
                        ? 'border-[#31354D] bg-[#1E2132] text-white placeholder-[#767B96] focus:border-[#8370F7]'
                        : 'border-[#DCE0EE] bg-[#F9FAFD] text-[#1C1E2E] placeholder-[#9499B3] focus:border-[#6D5CE7]'
                    }`}
                  />
                </div>

                <div
                  className={`rounded-2xl border px-3.5 py-2.5 text-xs leading-relaxed ${
                    moderationModal.type === 'ban'
                      ? isDark
                        ? 'border-[#5C2430] bg-[#2D151C] text-[#FECDD3]'
                        : 'border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]'
                      : isDark
                      ? 'border-[#543E1C] bg-[#2B2114] text-[#FDE68A]'
                      : 'border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]'
                  }`}
                >
                  {moderationModal.type === 'ban'
                    ? 'If this user is currently online, they will be logged out immediately and shown an alert with this reason. Access stays locked until an admin reviews and unbans them.'
                    : 'If this user is currently online, they will be logged out immediately and shown an alert with this reason and how many days remain until unlock.'}
                </div>

                {moderationError && (
                  <p role="alert" className="text-xs font-medium text-[#EF4444]">
                    {moderationError}
                  </p>
                )}

                <div className="flex items-center justify-end gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={closeModerationModal}
                    disabled={moderationSubmitting}
                    className={`h-10 rounded-full border px-4 text-xs font-semibold transition-colors ${
                      isDark
                        ? 'border-[#32364F] bg-[#1E2030] text-[#D0D4E8] hover:bg-[#272A40]'
                        : 'border-[#E0E2F0] bg-white text-[#4A4E69] hover:bg-[#F5F6FB]'
                    }`}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={moderationSubmitting}
                    className={`inline-flex h-10 items-center gap-2 rounded-full px-5 text-xs font-semibold text-white shadow-sm transition-opacity disabled:opacity-60 ${
                      moderationModal.type === 'ban'
                        ? 'bg-[#DC2626] hover:bg-[#B91C1C]'
                        : 'bg-[#D97706] hover:bg-[#B45309]'
                    }`}
                  >
                    {moderationSubmitting && <Loader2 size={14} className="animate-spin" />}
                    <span>
                      {moderationModal.type === 'ban'
                        ? 'Confirm Ban'
                        : `Suspend for ${Math.max(1, Number.parseInt(suspendDaysInput, 10) || 1)}d`}
                    </span>
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};

export default AdminUser;
