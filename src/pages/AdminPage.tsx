import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeftRight,
  Bell,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  LayoutDashboard,
  LayoutGrid,
  LogOut,
  Menu,
  Moon,
  RefreshCw,
  Search,
  Settings,
  Sun,
  Target,
  TrendingUp,
  Users,
  X
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import { useApp } from '../context/AppContext';
import { UserAvatar } from '../components/common';
import { RollingNumber } from '../components/admin/AdminMotion';
import { adminPopStyle } from '../components/admin/adminMotionStyles';
import { AdminCalendarPicker } from '../components/admin/AdminCalendarPicker';
import {
  type AdminDateSelection,
  buildDailyMetricLookup,
  dateKey,
  formatAdminDateLabel,
  startOfDay
} from '../components/admin/adminCalendarUtils';
import * as api from '../services/api';
import type { ApiAdminAnalytics, ApiAdminStats } from '../types/quiz';

type NavSection = 'dashboard' | 'users' | 'payments' | 'settings';
type CurrencyCode = 'MMK' | 'USD' | 'THB';
type UserCardFilter = 'all' | 'active' | 'verified';
type OverviewMetric = 'revenue_mmk' | 'quizzes_created' | 'users_joined';
type MonthlyMetricMode = 'coins' | 'activity';

// Approximate display conversion from real MMK revenue in the database
const CURRENCY_CONFIG: Record<CurrencyCode, { symbol: string; mmkPerUnit: number; suffix?: string }> = {
  MMK: { symbol: '', mmkPerUnit: 1, suffix: ' MMK' },
  USD: { symbol: '$', mmkPerUnit: 3500 },
  THB: { symbol: '฿', mmkPerUnit: 100 }
};

const PACKAGE_COLORS = ['#7D6DF5', '#A99CF9', '#4A4D5E', '#3B82F6', '#10B981', '#F59E0B'];

const NAV_ITEMS: {
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
}[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'users', label: 'Users', icon: Users },
  { id: 'payments', label: 'Payments', icon: CreditCard },
  { id: 'settings', label: 'Settings', icon: Settings }
];

function formatMoneyFromMmk(mmkAmount: number, currency: CurrencyCode): string {
  const cfg = CURRENCY_CONFIG[currency];
  if (currency === 'MMK') {
    return `${Math.round(mmkAmount).toLocaleString()} MMK`;
  }
  const converted = mmkAmount / cfg.mmkPerUnit;
  return `${cfg.symbol}${converted.toLocaleString('en-US', {
    minimumFractionDigits: converted > 0 && converted < 100 ? 2 : 0,
    maximumFractionDigits: 2
  })}`;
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

interface PillSelectProps<T extends string> {
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: string }[];
  ariaLabel: string;
  isDark: boolean;
}

function PillSelect<T extends string>({
  value,
  onChange,
  options,
  ariaLabel,
  isDark
}: PillSelectProps<T>) {
  return (
    <div className="relative inline-flex items-center">
      <select
        aria-label={ariaLabel}
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
        className={`h-8 cursor-pointer appearance-none rounded-full border pl-3 pr-7 text-xs font-medium outline-none transition-colors ${
          isDark
            ? 'border-[#2E3042] bg-[#1E202E] text-[#E5E7F2] hover:border-[#494D6B]'
            : 'border-[#E6E7F2] bg-white text-[#2F3247] hover:border-[#CBCDE3]'
        }`}
      >
        {options.map((opt) => (
          <option
            key={opt.value}
            value={opt.value}
            className={isDark ? 'bg-[#181A26] text-[#F2F3FA]' : 'bg-white text-[#1F2233]'}
          >
            {opt.label}
          </option>
        ))}
      </select>
      <ChevronDown
        size={13}
        aria-hidden="true"
        className={`pointer-events-none absolute right-2.5 ${
          isDark ? 'text-[#9A9EB8]' : 'text-[#6D7188]'
        }`}
      />
    </div>
  );
}

export const AdminPage: React.FC = () => {
  const { user, logout, resolvedTheme, setTheme, uiLanguage, getErrorMessage } =
    useApp();
  const navigate = useNavigate();

  const isDark = resolvedTheme === 'dark';

  const [activeNav, setActiveNav] = useState<NavSection>('dashboard');
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [searchOpen, setSearchOpen] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [showPlanDetails, setShowPlanDetails] = useState<boolean>(false);

  const [userFilter, setUserFilter] = useState<UserCardFilter>('all');
  const [currency, setCurrency] = useState<CurrencyCode>('MMK');
  const [overviewMetric, setOverviewMetric] = useState<OverviewMetric>('revenue_mmk');
  const [monthlyMode, setMonthlyMode] = useState<MonthlyMetricMode>('coins');
  const [selectedSlug, setSelectedSlug] = useState<string>('');
  const [dateSelection, setDateSelection] = useState<AdminDateSelection>(() => {
    const today = startOfDay(new Date());
    return { start: today, end: today, preset: 'today' };
  });

  const [stats, setStats] = useState<ApiAdminStats | null>(null);
  const [analytics, setAnalytics] = useState<ApiAdminAnalytics | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [statsRes, analyticsRes] = await Promise.all([
        api.getAdminStats(uiLanguage),
        api.getAdminAnalytics(uiLanguage)
      ]);
      setStats(statsRes);
      setAnalytics(analyticsRes);
    } catch (error) {
      setLoadError(getErrorMessage(error));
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

  const handleSignOut = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  // Real KPI derivations
  const displayedUsers = useMemo(() => {
    if (!stats) return 0;
    if (userFilter === 'active') return stats.active_users;
    if (userFilter === 'verified') return stats.verified_users;
    return stats.total_users;
  }, [stats, userFilter]);

  const verifiedRatePct = useMemo(() => {
    if (!stats || stats.total_users === 0) return 0;
    return Math.round((stats.verified_users / stats.total_users) * 100);
  }, [stats]);

  const approvedRevenueMmk = analytics?.approved_revenue_mmk ?? 0;
  const formattedRevenue = useMemo(
    () => formatMoneyFromMmk(approvedRevenueMmk, currency),
    [approvedRevenueMmk, currency]
  );

  // Real daily chart data filtered cleanly by calendar selection (falls back to full 14-day view on single-day default)
  const dailyChartData = useMemo(() => {
    const raw = analytics?.daily_series ?? [];
    const cfg = CURRENCY_CONFIG[currency];
    const lookup = buildDailyMetricLookup(raw);
    const startMs = startOfDay(dateSelection.start).getTime();
    const endMs = startOfDay(dateSelection.end).getTime();

    const filtered =
      dateSelection.preset === 'today' || dateSelection.preset === '14d'
        ? raw
        : raw.filter((_, idx) => {
            const today = startOfDay(new Date());
            const offset = raw.length - 1 - idx;
            const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - offset);
            const ms = d.getTime();
            return ms >= startMs && ms <= endMs && lookup.has(dateKey(d));
          });

    const source = filtered.length > 0 ? filtered : raw;

    return source.map((pt) => ({
      date: pt.date,
      value:
        overviewMetric === 'revenue_mmk'
          ? currency === 'MMK'
            ? pt.revenue_mmk
            : Number((pt.revenue_mmk / cfg.mmkPerUnit).toFixed(2))
          : overviewMetric === 'quizzes_created'
          ? pt.quizzes_created
          : pt.users_joined
    }));
  }, [analytics, overviewMetric, currency, dateSelection]);

  const overviewSubtitle = useMemo(() => {
    if (dateSelection.preset === 'today' || dateSelection.preset === '14d') {
      return `Last 14 days · ${formatAdminDateLabel(dateSelection)}`;
    }
    return `Filtered range · ${formatAdminDateLabel(dateSelection)}`;
  }, [dateSelection]);

  // Real 6-month bar chart data
  const monthlyChartData = useMemo(() => {
    const raw = analytics?.monthly_series ?? [];
    return raw.map((pt) => ({
      month: pt.month,
      primary: monthlyMode === 'coins' ? pt.coins_credited : pt.quizzes_created,
      secondary: monthlyMode === 'coins' ? pt.coins_spent : pt.users_joined
    }));
  }, [analytics, monthlyMode]);

  // Real package breakdown for donut ring
  const packageSlices = useMemo(() => {
    const items = analytics?.package_breakdown ?? [];
    return items.map((item, idx) => ({
      ...item,
      color: PACKAGE_COLORS[idx % PACKAGE_COLORS.length]
    }));
  }, [analytics]);

  const activePackage = useMemo(() => {
    if (packageSlices.length === 0) return null;
    return packageSlices.find((p) => p.slug === selectedSlug) ?? packageSlices[0];
  }, [packageSlices, selectedSlug]);

  const segmentedArcs = useMemo(() => {
    const hasRevenue = packageSlices.some((p) => p.revenue_mmk > 0);
    if (!hasRevenue) return [];
    const nonZero = packageSlices.filter((p) => p.revenue_mmk > 0);
    const totalRev = nonZero.reduce((sum, p) => sum + p.revenue_mmk, 0);
    const gapDeg = nonZero.length > 1 ? 10 : 0;
    const totalUsableDeg = 360 - gapDeg * nonZero.length;

    const spans = nonZero.map((plan) => Math.max(8, (plan.revenue_mmk / totalRev) * totalUsableDeg));

    return nonZero.map((plan, idx) => {
      const startDeg =
        -12 +
        spans.slice(0, idx).reduce((acc, s) => acc + s + gapDeg, 0) +
        gapDeg / 2;
      const endDeg = startDeg + spans[idx];
      return {
        plan,
        path: describeArc(120, 120, 86, startDeg, Math.min(startDeg + 358, endDeg))
      };
    });
  }, [packageSlices]);

  const pendingPaymentsCount = analytics?.pending_payments_count ?? 0;

  // Theme tokens
  const surfaceCard = isDark
    ? 'border-[#27293B] bg-[#181A26] text-[#F2F3FA]'
    : 'border-[#ECECF5] bg-white text-[#1C1E2E]';
  const sidebarBg = isDark
    ? 'border-[#242636] bg-[#12131D] text-[#E6E8F4]'
    : 'border-[#EAEAF5] bg-[#F6F5FD] text-[#1C1E2E]';
  const mutedText = isDark ? 'text-[#969AB3]' : 'text-[#7C8098]';
  const iconBadgeBg = isDark
    ? 'bg-[#252347] text-[#B8AEFF]'
    : 'bg-[#F0EEFE] text-[#7D6DF5]';

  const renderSidebarContent = (isMobile: boolean) => (
    <div className="flex h-full flex-col justify-between px-3.5 py-5">
      <div>
        <div
          className={`mb-7 flex items-center ${
            !isMobile && sidebarCollapsed ? 'justify-center' : 'justify-between px-1.5'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <span className="brand-mark" aria-hidden="true" />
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
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                title={!isMobile && sidebarCollapsed ? item.label : undefined}
                aria-current={isActive ? 'page' : undefined}
                onClick={() => {
                  setActiveNav(item.id);
                  if (item.id === 'dashboard') {
                    navigate('/admin');
                    if (isMobile) setMobileMenuOpen(false);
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
        isDark ? 'bg-[#10111A] text-[#F2F3FA]' : 'bg-[#FFFFFF] text-[#1C1E2E]'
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

      {/* Right Scrollable Content Panel */}
      <div className="admin-page-enter flex min-w-0 flex-1 flex-col overflow-y-auto">
        <div className="mx-auto flex w-full max-w-[1380px] flex-1 flex-col gap-5 px-4 py-5 sm:px-6 lg:px-8 lg:py-6">
          {/* Top Header */}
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
                  Analytics
                </h1>
                <p className={`mt-0.5 text-[13px] ${mutedText}`}>
                  Live QuizClash database metrics, user growth &amp; coin revenue overview
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 sm:gap-3">
              {searchOpen && (
                <div
                  className={`flex h-10 items-center gap-2 rounded-full border px-3.5 ${
                    isDark
                      ? 'border-[#2B2D40] bg-[#181A26]'
                      : 'border-[#E6E7F2] bg-white'
                  }`}
                >
                  <Search size={15} className={mutedText} />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Quick search..."
                    className="w-28 bg-transparent text-xs outline-none sm:w-40"
                    autoFocus
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setSearchOpen(false);
                    }}
                    aria-label="Clear search"
                    className={mutedText}
                  >
                    <X size={14} />
                  </button>
                </div>
              )}

              <button
                type="button"
                aria-label="Toggle search"
                onClick={() => setSearchOpen((prev) => !prev)}
                className={`flex h-10 w-10 items-center justify-center rounded-full border transition-colors ${
                  isDark
                    ? 'border-[#2A2C3E] bg-[#181A26] text-[#D2D5E6] hover:border-[#444864]'
                    : 'border-[#E6E7F2] bg-white text-[#32364C] hover:border-[#C9CBE0]'
                }`}
              >
                <Search size={17} />
              </button>

              <button
                type="button"
                aria-label="Pending payment notifications"
                title={
                  pendingPaymentsCount > 0
                    ? `${pendingPaymentsCount} pending payment slips`
                    : 'No pending payment slips'
                }
                onClick={() => navigate('/admin/payments')}
                className={`relative flex h-10 w-10 items-center justify-center rounded-full border transition-colors ${
                  isDark
                    ? 'border-[#2A2C3E] bg-[#181A26] text-[#D2D5E6] hover:border-[#444864]'
                    : 'border-[#E6E7F2] bg-white text-[#32364C] hover:border-[#C9CBE0]'
                }`}
              >
                <Bell size={17} />
                {pendingPaymentsCount > 0 && (
                  <span className="absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#EF4444] px-1 text-[10px] font-bold text-white">
                    {pendingPaymentsCount}
                  </span>
                )}
              </button>

              <div
                className={`flex items-center gap-2.5 rounded-full border py-1 pl-1.5 pr-3.5 ${
                  isDark
                    ? 'border-[#2A2C3E] bg-[#181A26]'
                    : 'border-[#E6E7F2] bg-white'
                }`}
              >
                <UserAvatar
                  avatarUrl={user?.avatar_url}
                  alt={user?.display_name || 'Admin'}
                  className="h-8 w-8 shrink-0 rounded-full object-cover"
                />
                <div className="hidden flex-col sm:flex">
                  <span className="text-[13px] font-semibold leading-tight">
                    {user?.display_name || 'Admin'}
                  </span>
                  <span className={`text-[11px] leading-tight ${mutedText}`}>
                    {user?.email || ''}
                  </span>
                </div>
              </div>
            </div>
          </header>

          {/* Filter Toolbar */}
          <section
            aria-label="Dashboard controls"
            style={adminPopStyle(1)}
            className="admin-pop-card relative flex flex-wrap items-center justify-between gap-3"
          >
            <div className="flex flex-wrap items-center gap-2">
              <AdminCalendarPicker
                value={dateSelection}
                onChange={setDateSelection}
                isDark={isDark}
                dailySeries={analytics?.daily_series}
              />

              <button
                type="button"
                onClick={() => void loadData()}
                disabled={loading}
                className={`inline-flex h-10 items-center gap-1.5 rounded-full border px-3.5 text-xs font-medium transition-colors ${
                  isDark
                    ? 'border-[#2A2C3E] bg-[#181A26] text-[#C8CBE0] hover:border-[#444864]'
                    : 'border-[#E6E7F2] bg-white text-[#4A4E66] hover:border-[#C9CBE0]'
                }`}
              >
                <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
                <span>Sync</span>
              </button>
            </div>
          </section>

          {/* Backend Error Alert */}
          {loadError && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#FCA5A5]/60 bg-[#FEF2F2] px-4 py-3 text-xs font-medium text-[#B91C1C]"
            >
              <span>{loadError}</span>
              <button
                type="button"
                onClick={() => void loadData()}
                className="rounded-full bg-white px-3 py-1 font-semibold text-[#B91C1C] shadow-xs"
              >
                Retry
              </button>
            </div>
          )}

          {/* Row 1: 3 Real KPI Cards (Total Users, Quizzes Generated, Coin Revenue) */}
          <section
            aria-label="Key platform metrics"
            className="grid grid-cols-1 gap-4 md:grid-cols-3"
          >
            {/* Card 1: Total Users */}
            <article
              style={adminPopStyle(2)}
              className={`admin-pop-card rounded-3xl border p-5 shadow-[0_2px_12px_rgba(18,20,40,0.03)] transition-shadow hover:shadow-[0_12px_28px_rgba(131,112,247,0.12)] ${surfaceCard}`}
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[15px] font-semibold">Total Users</h2>
                <PillSelect
                  value={userFilter}
                  onChange={setUserFilter}
                  ariaLabel="Total users filter"
                  isDark={isDark}
                  options={[
                    { value: 'all', label: 'All' },
                    { value: 'active', label: 'Active' },
                    { value: 'verified', label: 'Verified' }
                  ]}
                />
              </div>

              <div className="mt-3 flex items-baseline gap-1.5">
                <span className="text-[32px] font-bold leading-none tracking-tight sm:text-[34px]">
                  {loading ? '…' : <RollingNumber value={displayedUsers} delayMs={240} />}
                </span>
                <span className={`text-sm font-medium ${mutedText}`}>users</span>
              </div>

              <div className="mt-5 flex items-end justify-between gap-3">
                <div className="min-w-0">
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#E8F8EF] px-2.5 py-0.5 text-[11px] font-semibold text-[#159947]">
                    <TrendingUp size={12} aria-hidden="true" />
                    {verifiedRatePct}% verified
                  </span>
                  <p className={`mt-2 text-[11.5px] leading-snug ${mutedText}`}>
                    <strong className={isDark ? 'text-[#E5E7F2]' : 'text-[#2F3247]'}>
                      {stats?.active_users?.toLocaleString() ?? '0'} active
                    </strong>{' '}
                    accounts in database
                  </p>
                </div>

                <div className="flex shrink-0 flex-col gap-2 text-[11.5px]">
                  <div className="flex items-center gap-2">
                    <span className={`flex h-6 w-6 items-center justify-center rounded-lg ${iconBadgeBg}`}>
                      <Users size={13} aria-hidden="true" />
                    </span>
                    <span className={mutedText}>
                      <strong className={isDark ? 'text-[#ECEEF7]' : 'text-[#2D3044]'}>
                        {stats?.active_users?.toLocaleString() ?? '0'}
                      </strong>{' '}
                      active
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`flex h-6 w-6 items-center justify-center rounded-lg ${iconBadgeBg}`}>
                      <LayoutGrid size={13} aria-hidden="true" />
                    </span>
                    <span className={mutedText}>
                      <strong className={isDark ? 'text-[#ECEEF7]' : 'text-[#2D3044]'}>
                        {stats?.verified_users?.toLocaleString() ?? '0'}
                      </strong>{' '}
                      verified
                    </span>
                  </div>
                </div>
              </div>
            </article>

            {/* Card 2: Quizzes Generated */}
            <article
              style={adminPopStyle(3)}
              className={`admin-pop-card rounded-3xl border p-5 shadow-[0_2px_12px_rgba(18,20,40,0.03)] transition-shadow hover:shadow-[0_12px_28px_rgba(131,112,247,0.12)] ${surfaceCard}`}
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[15px] font-semibold">Quizzes Generated</h2>
                <span
                  className={`rounded-full border px-3 py-1 text-xs font-medium ${
                    isDark
                      ? 'border-[#2E3042] bg-[#1E202E] text-[#E5E7F2]'
                      : 'border-[#E6E7F2] bg-white text-[#2F3247]'
                  }`}
                >
                  All time
                </span>
              </div>

              <div className="mt-3 flex items-baseline gap-1.5">
                <span className="text-[32px] font-bold leading-none tracking-tight sm:text-[34px]">
                  {loading ? '…' : <RollingNumber value={stats?.total_quizzes ?? 0} delayMs={330} />}
                </span>
                <span className={`text-sm font-medium ${mutedText}`}>quizzes</span>
              </div>

              <div className="mt-5 flex items-end justify-between gap-3">
                <div className="min-w-0">
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#F0EEFE] px-2.5 py-0.5 text-[11px] font-semibold text-[#6D5CE7]">
                    {analytics?.total_coins_spent?.toLocaleString() ?? '0'} coins spent
                  </span>
                  <p className={`mt-2 text-[11.5px] leading-snug ${mutedText}`}>
                    <strong className={isDark ? 'text-[#E5E7F2]' : 'text-[#2F3247]'}>
                      {stats?.total_attempts?.toLocaleString() ?? '0'} attempts
                    </strong>{' '}
                    recorded in database
                  </p>
                </div>

                <div className="flex shrink-0 flex-col gap-2 text-[11.5px]">
                  <div className="flex items-center gap-2">
                    <span className={`flex h-6 w-6 items-center justify-center rounded-lg ${iconBadgeBg}`}>
                      <ArrowLeftRight size={13} aria-hidden="true" />
                    </span>
                    <span className={mutedText}>
                      <strong className={isDark ? 'text-[#ECEEF7]' : 'text-[#2D3044]'}>
                        {stats?.total_attempts?.toLocaleString() ?? '0'}
                      </strong>{' '}
                      attempts
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`flex h-6 w-6 items-center justify-center rounded-lg ${iconBadgeBg}`}>
                      <Target size={13} aria-hidden="true" />
                    </span>
                    <span className={mutedText}>
                      <strong className={isDark ? 'text-[#ECEEF7]' : 'text-[#2D3044]'}>
                        {stats?.admin_users?.toLocaleString() ?? '0'}
                      </strong>{' '}
                      admins
                    </span>
                  </div>
                </div>
              </div>
            </article>

            {/* Card 3: Coin Revenue */}
            <article
              style={adminPopStyle(4)}
              className={`admin-pop-card rounded-3xl border p-5 shadow-[0_2px_12px_rgba(18,20,40,0.03)] transition-shadow hover:shadow-[0_12px_28px_rgba(131,112,247,0.12)] ${surfaceCard}`}
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[15px] font-semibold">Coin Revenue</h2>
                <PillSelect
                  value={currency}
                  onChange={setCurrency}
                  ariaLabel="Coin revenue currency"
                  isDark={isDark}
                  options={[
                    { value: 'MMK', label: 'MMK' },
                    { value: 'USD', label: 'USD' },
                    { value: 'THB', label: 'THB' }
                  ]}
                />
              </div>

              <div className="mt-3 flex items-baseline">
                <span className="text-[30px] font-bold leading-none tracking-tight sm:text-[32px]">
                  {loading ? '…' : <RollingNumber value={formattedRevenue} delayMs={420} />}
                </span>
              </div>

              <div className="mt-5 flex items-end justify-between gap-3">
                <div className="min-w-0">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      pendingPaymentsCount > 0
                        ? 'bg-[#FFF7E6] text-[#D97706]'
                        : 'bg-[#E8F8EF] text-[#159947]'
                    }`}
                  >
                    {pendingPaymentsCount} pending slips
                  </span>
                  <p className={`mt-2 text-[11.5px] leading-snug ${mutedText}`}>
                    <strong className={isDark ? 'text-[#E5E7F2]' : 'text-[#2F3247]'}>
                      {analytics?.total_coins_credited?.toLocaleString() ?? '0'} coins
                    </strong>{' '}
                    total credited
                  </p>
                </div>

                <div className="flex shrink-0 flex-col gap-2 text-[11.5px]">
                  <div className="flex items-center gap-2">
                    <span className={`flex h-6 w-6 items-center justify-center rounded-lg ${iconBadgeBg}`}>
                      <ArrowLeftRight size={13} aria-hidden="true" />
                    </span>
                    <span className={mutedText}>
                      <strong className={isDark ? 'text-[#ECEEF7]' : 'text-[#2D3044]'}>
                        {analytics?.approved_payments_count ?? 0}
                      </strong>{' '}
                      approved
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`flex h-6 w-6 items-center justify-center rounded-lg ${iconBadgeBg}`}>
                      <LayoutGrid size={13} aria-hidden="true" />
                    </span>
                    <span className={mutedText}>
                      <strong className={isDark ? 'text-[#ECEEF7]' : 'text-[#2D3044]'}>
                        {analytics?.active_packages_count ?? 0}
                      </strong>{' '}
                      coin plans
                    </span>
                  </div>
                </div>
              </div>
            </article>
          </section>

          {/* Row 2 & 3: Main Asymmetric Analytics Grid */}
          <section className="grid grid-cols-1 gap-5 xl:grid-cols-12">
            {/* Left Column: 14-Day Daily Activity + 6-Month Coin Flow */}
            <div className="flex flex-col gap-5 xl:col-span-8">
              {/* Total balance / Daily overview */}
              <article
                style={adminPopStyle(5)}
                className={`admin-pop-card rounded-3xl border p-5 shadow-[0_2px_12px_rgba(18,20,40,0.03)] sm:p-6 ${surfaceCard}`}
              >
                <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-[16px] font-semibold">Total balance overview</h2>
                    <p className={`text-[12px] ${mutedText}`}>{overviewSubtitle}</p>
                  </div>

                  <PillSelect
                    value={overviewMetric}
                    onChange={setOverviewMetric}
                    ariaLabel="Balance overview metric"
                    isDark={isDark}
                    options={[
                      { value: 'revenue_mmk', label: 'Coin revenue' },
                      { value: 'quizzes_created', label: 'Quizzes created' },
                      { value: 'users_joined', label: 'New users' }
                    ]}
                  />
                </div>

                <div className="h-[235px] w-full sm:h-[255px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={dailyChartData}
                      margin={{ top: 14, right: 12, left: 0, bottom: 0 }}
                    >
                      <defs>
                        <linearGradient id="qcBalanceFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#8370F7" stopOpacity={0.28} />
                          <stop offset="95%" stopColor="#8370F7" stopOpacity={0.01} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid
                        vertical={false}
                        stroke={isDark ? '#272A3D' : '#EFEFF7'}
                        strokeDasharray="3 3"
                      />
                      <XAxis
                        dataKey="date"
                        axisLine={false}
                        tickLine={false}
                        tick={{ fill: isDark ? '#8C90AA' : '#8E92A9', fontSize: 11 }}
                        dy={8}
                      />
                      <YAxis
                        axisLine={false}
                        tickLine={false}
                        allowDecimals={false}
                        width={58}
                        tick={{ fill: isDark ? '#8C90AA' : '#8E92A9', fontSize: 11 }}
                        tickFormatter={(val: number) =>
                          overviewMetric === 'revenue_mmk'
                            ? `${CURRENCY_CONFIG[currency].symbol}${val.toLocaleString()}`
                            : val.toLocaleString()
                        }
                      />
                      <Tooltip
                        cursor={{ stroke: '#8370F7', strokeDasharray: '4 4', strokeOpacity: 0.4 }}
                        content={({ active, payload, label }) => {
                          if (!active || !payload?.length) return null;
                          const val = Number(payload[0]?.value ?? 0);
                          const unitLabel =
                            overviewMetric === 'revenue_mmk'
                              ? currency === 'MMK'
                                ? `${val.toLocaleString()} MMK`
                                : `${CURRENCY_CONFIG[currency].symbol}${val.toLocaleString()}`
                              : overviewMetric === 'quizzes_created'
                              ? `${val} quizzes`
                              : `${val} users`;
                          return (
                            <div
                              className={`rounded-2xl border px-3.5 py-2 text-xs shadow-lg ${
                                isDark
                                  ? 'border-[#33364D] bg-[#1D1F2E] text-white'
                                  : 'border-[#E6E7F2] bg-white text-[#1C1E2E]'
                              }`}
                            >
                              <div className={`mb-1 text-[10.5px] font-medium ${mutedText}`}>
                                {label}
                              </div>
                              <div className="font-bold text-[#7D6DF5]">{unitLabel}</div>
                            </div>
                          );
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="value"
                        stroke="#7D6DF5"
                        strokeWidth={2.5}
                        fill="url(#qcBalanceFill)"
                        dot={false}
                        activeDot={{
                          r: 5.5,
                          fill: '#7D6DF5',
                          stroke: isDark ? '#181A26' : '#FFFFFF',
                          strokeWidth: 2.5
                        }}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </article>

              {/* 6-Month Comparison Chart (Real DB Data) */}
              <article
                style={adminPopStyle(6)}
                className={`admin-pop-card rounded-3xl border p-5 shadow-[0_2px_12px_rgba(18,20,40,0.03)] sm:p-6 ${surfaceCard}`}
              >
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-[16px] font-semibold">
                      {monthlyMode === 'coins'
                        ? 'Coins credited vs spent'
                        : 'Monthly quizzes & signups'}
                    </h2>
                    <p className={`text-[12px] ${mutedText}`}>Last 6 months from real transactions</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 sm:gap-4">
                    <div className={`flex items-center gap-4 text-xs ${mutedText}`}>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-full bg-[#7D6DF5]" />
                        <span>{monthlyMode === 'coins' ? 'Credited' : 'Quizzes'}</span>
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-full bg-[#C9C2FA]" />
                        <span>{monthlyMode === 'coins' ? 'Spent' : 'Signups'}</span>
                      </span>
                    </div>

                    <PillSelect
                      value={monthlyMode}
                      onChange={setMonthlyMode}
                      ariaLabel="Monthly comparison metric"
                      isDark={isDark}
                      options={[
                        { value: 'coins', label: 'Coin flow' },
                        { value: 'activity', label: 'Platform activity' }
                      ]}
                    />
                  </div>
                </div>

                <div className="h-[205px] w-full sm:h-[220px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={monthlyChartData}
                      margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
                    >
                      <CartesianGrid
                        vertical={false}
                        stroke={isDark ? '#272A3D' : '#EFEFF7'}
                        strokeDasharray="3 3"
                      />
                      <XAxis
                        dataKey="month"
                        axisLine={false}
                        tickLine={false}
                        tick={{ fill: isDark ? '#8C90AA' : '#8E92A9', fontSize: 11.5 }}
                        dy={6}
                      />
                      <YAxis
                        axisLine={false}
                        tickLine={false}
                        allowDecimals={false}
                        width={52}
                        tick={{ fill: isDark ? '#8C90AA' : '#8E92A9', fontSize: 11 }}
                      />
                      <Tooltip
                        cursor={{
                          fill: isDark ? 'rgba(131,112,247,0.08)' : 'rgba(131,112,247,0.06)'
                        }}
                        content={({ active, payload, label }) => {
                          if (!active || !payload?.length) return null;
                          const pVal = Number(payload[0]?.value ?? 0);
                          const sVal = Number(payload[1]?.value ?? 0);
                          return (
                            <div
                              className={`rounded-2xl border px-3.5 py-2 text-xs shadow-lg ${
                                isDark
                                  ? 'border-[#33364D] bg-[#1D1F2E] text-white'
                                  : 'border-[#E6E7F2] bg-white text-[#1C1E2E]'
                              }`}
                            >
                              <div className="mb-1 font-semibold">{label}</div>
                              <div className="flex items-center justify-between gap-4">
                                <span className={mutedText}>
                                  {monthlyMode === 'coins' ? 'Credited' : 'Quizzes'}
                                </span>
                                <span className="font-semibold text-[#7D6DF5]">
                                  {pVal.toLocaleString()}
                                </span>
                              </div>
                              <div className="mt-0.5 flex items-center justify-between gap-4">
                                <span className={mutedText}>
                                  {monthlyMode === 'coins' ? 'Spent' : 'Signups'}
                                </span>
                                <span className="font-semibold">{sVal.toLocaleString()}</span>
                              </div>
                            </div>
                          );
                        }}
                      />
                      <Bar
                        dataKey="primary"
                        barSize={24}
                        radius={[10, 10, 4, 4]}
                        fill="#7D6DF5"
                      />
                      <Bar
                        dataKey="secondary"
                        barSize={24}
                        radius={[10, 10, 4, 4]}
                        fill={isDark ? '#3B366B' : '#C9C2FA'}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </article>
            </div>

            {/* Right Column: Real Coin Packages Statistics Card */}
            <article
              style={adminPopStyle(7)}
              className={`admin-pop-card flex flex-col justify-between rounded-3xl border p-5 shadow-[0_2px_12px_rgba(18,20,40,0.03)] sm:p-6 xl:col-span-4 ${surfaceCard}`}
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-[16px] font-semibold">Statistics</h2>
                  <button
                    type="button"
                    onClick={() => setShowPlanDetails((prev) => !prev)}
                    className={`inline-flex h-8 items-center gap-1 rounded-full border px-3 text-xs font-medium transition-colors ${
                      showPlanDetails
                        ? 'border-[#8370F7] bg-[#8370F7] text-white'
                        : isDark
                        ? 'border-[#2E3042] bg-[#1E202E] text-[#E5E7F2] hover:border-[#494D6B]'
                        : 'border-[#E6E7F2] bg-white text-[#2F3247] hover:border-[#CBCDE3]'
                    }`}
                  >
                    <span>Details</span>
                    <ChevronRight size={13} aria-hidden="true" />
                  </button>
                </div>

                <p className={`mt-2.5 text-[12.5px] leading-relaxed ${mutedText}`}>
                  Approved coin package revenue across your active database packages.
                </p>

                {/* Segmented Circular Donut Ring */}
                <div className="relative mx-auto my-6 flex aspect-square w-full max-w-[260px] items-center justify-center">
                  <svg
                    viewBox="0 0 240 240"
                    className="h-full w-full overflow-visible"
                    role="img"
                    aria-label="Coin package revenue distribution"
                  >
                    <circle
                      cx="120"
                      cy="120"
                      r="86"
                      fill="none"
                      stroke={isDark ? '#232638' : '#F3F3FA'}
                      strokeWidth="18"
                    />
                    {segmentedArcs.map(({ plan, path }) => {
                      const isSelected = activePackage?.slug === plan.slug;
                      return (
                        <path
                          key={plan.slug}
                          d={path}
                          fill="none"
                          stroke={plan.color}
                          strokeWidth={isSelected ? 21 : 17}
                          strokeLinecap="round"
                          className="cursor-pointer transition-all duration-200"
                          opacity={isSelected ? 1 : 0.88}
                          onMouseEnter={() => setSelectedSlug(plan.slug)}
                          onClick={() => setSelectedSlug(plan.slug)}
                        />
                      );
                    })}
                  </svg>

                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
                    <span className={`text-[11.5px] font-medium ${mutedText}`}>
                      Approved revenue
                    </span>
                    <div className="mt-1 text-[22px] font-bold leading-none tracking-tight sm:text-[24px]">
                      <RollingNumber value={formattedRevenue} delayMs={620} />
                    </div>
                    {activePackage && (
                      <span className="mt-2 rounded-full bg-[#8370F7]/12 px-2.5 py-0.5 text-[11px] font-semibold text-[#7D6DF5]">
                        {activePackage.name} · {activePackage.orders} orders
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Real Package Breakdown Grid */}
              <div className="flex flex-col gap-3">
                {packageSlices.length === 0 ? (
                  <p className={`text-center text-xs ${mutedText}`}>No coin packages in database.</p>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    {packageSlices.map((plan) => {
                      const isSelected = activePackage?.slug === plan.slug;
                      return (
                        <button
                          key={plan.slug}
                          type="button"
                          onClick={() => setSelectedSlug(plan.slug)}
                          className={`flex flex-col items-start rounded-2xl border px-3 py-2.5 text-left transition-all ${
                            isSelected
                              ? 'border-[#8370F7] bg-[#8370F7]/10'
                              : isDark
                              ? 'border-[#27293B] bg-[#1E202E]/60 hover:border-[#3E415C]'
                              : 'border-[#EFEFF7] bg-[#FAFAFE] hover:border-[#D8D9EC]'
                          }`}
                        >
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-full"
                              style={{ backgroundColor: plan.color }}
                            />
                            <span className="truncate">{plan.name}</span>
                          </span>
                          <span className={`mt-1 text-[11px] font-medium ${mutedText}`}>
                            {plan.orders} orders · {formatMoneyFromMmk(plan.revenue_mmk, currency)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {showPlanDetails && packageSlices.length > 0 && (
                  <div
                    className={`rounded-2xl border p-3 text-xs ${
                      isDark
                        ? 'border-[#2A2D42] bg-[#141622]'
                        : 'border-[#ECECF5] bg-[#F9F9FE]'
                    }`}
                  >
                    <div className="mb-2 flex items-center justify-between font-semibold">
                      <span>Database Packages</span>
                      <span className={mutedText}>Price · Orders</span>
                    </div>
                    <div className="flex flex-col gap-2">
                      {packageSlices.map((plan) => (
                        <div key={plan.slug} className="flex items-center justify-between">
                          <span className="inline-flex items-center gap-2">
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: plan.color }}
                            />
                            <span className="font-medium">
                              {plan.name} ({plan.coins}c)
                            </span>
                          </span>
                          <span className={mutedText}>
                            {plan.price_mmk.toLocaleString()} MMK ·{' '}
                            <strong className={isDark ? 'text-white' : 'text-[#1C1E2E]'}>
                              {plan.orders}
                            </strong>
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </article>
          </section>
        </div>
      </div>
    </div>
  );
};

export default AdminPage;
