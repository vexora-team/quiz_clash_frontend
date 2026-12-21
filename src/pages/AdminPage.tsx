import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeftRight,
  BarChart3,
  Bell,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  HelpCircle,
  LayoutDashboard,
  LayoutGrid,
  LogOut,
  Menu,
  Moon,
  RefreshCw,
  Search,
  Settings,
  Sparkles,
  Sun,
  Target,
  TrendingDown,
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
  Cell,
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
import type { ApiAdminStats } from '../types/quiz';

type NavSection = 'dashboard' | 'users' | 'payments' | 'quizzes' | 'analytics' | 'settings';
type PeriodFilter = 'this_month' | 'last_month' | 'last_90_days' | 'this_year';
type CurrencyCode = 'USD' | 'MMK' | 'THB';
type UserCardFilter = 'all' | 'active' | 'verified';
type QuizCardFilter = 'all' | 'this_month';
type OverviewMetric = 'total_balance' | 'coin_revenue' | 'quiz_volume';
type BudgetRange = 'this_year' | 'last_year' | 'last_6_months';
type PlanPeriod = 'this_month' | 'last_month' | 'this_year';
type PlanKey = 'pro' | 'plus' | 'ultra';

interface BalancePoint {
  date: string;
  current: number;
  previous: number;
}

interface BudgetPoint {
  month: string;
  budget: number;
  expense: number;
  exceeded?: boolean;
  exceededPct?: number;
  exceededDiff?: number;
}

interface CoinPlanItem {
  key: PlanKey;
  name: string;
  percent: number;
  amountUsd: number;
  subscribers: number;
  color: string;
}

const CURRENCY_CONFIG: Record<CurrencyCode, { symbol: string; rate: number; decimals: boolean }> = {
  USD: { symbol: '$', rate: 1, decimals: true },
  MMK: { symbol: 'Ks ', rate: 2100, decimals: false },
  THB: { symbol: '฿', rate: 35, decimals: false }
};

const PERIOD_LABELS: Record<PeriodFilter, string> = {
  this_month: 'This month',
  last_month: 'Last month',
  last_90_days: 'Last 90 days',
  this_year: 'This year'
};

const PERIOD_MULTIPLIER: Record<PeriodFilter, number> = {
  this_month: 1,
  last_month: 0.88,
  last_90_days: 2.75,
  this_year: 9.4
};

const BALANCE_SERIES: Record<OverviewMetric, BalancePoint[]> = {
  total_balance: [
    { date: '1 Jul', current: 16200, previous: 15100 },
    { date: '3 Jul', current: 15200, previous: 17400 },
    { date: '5 Jul', current: 15000, previous: 13800 },
    { date: '7 Jul', current: 9600, previous: 13200 },
    { date: '9 Jul', current: 18900, previous: 14900 },
    { date: '11 Jul', current: 12900, previous: 11800 },
    { date: '13 Jul', current: 15300, previous: 14600 },
    { date: '15 Jul', current: 12700, previous: 9400 },
    { date: '17 Jul', current: 18200, previous: 14100 },
    { date: '19 Jul', current: 16400, previous: 13200 }
  ],
  coin_revenue: [
    { date: '1 Jul', current: 11200, previous: 9800 },
    { date: '3 Jul', current: 12400, previous: 10900 },
    { date: '5 Jul', current: 13600, previous: 11400 },
    { date: '7 Jul', current: 12100, previous: 10500 },
    { date: '9 Jul', current: 15800, previous: 12900 },
    { date: '11 Jul', current: 14300, previous: 12200 },
    { date: '13 Jul', current: 16900, previous: 13500 },
    { date: '15 Jul', current: 15100, previous: 12800 },
    { date: '17 Jul', current: 17900, previous: 14200 },
    { date: '19 Jul', current: 19200, previous: 15400 }
  ],
  quiz_volume: [
    { date: '1 Jul', current: 8400, previous: 7100 },
    { date: '3 Jul', current: 9600, previous: 8200 },
    { date: '5 Jul', current: 11200, previous: 9100 },
    { date: '7 Jul', current: 10400, previous: 9400 },
    { date: '9 Jul', current: 13900, previous: 10800 },
    { date: '11 Jul', current: 12600, previous: 11200 },
    { date: '13 Jul', current: 14800, previous: 12100 },
    { date: '15 Jul', current: 13400, previous: 10600 },
    { date: '17 Jul', current: 16200, previous: 12900 },
    { date: '19 Jul', current: 17100, previous: 13800 }
  ]
};

const BUDGET_SERIES: Record<BudgetRange, BudgetPoint[]> = {
  this_year: [
    { month: 'Jan', budget: 5100, expense: 4100 },
    { month: 'Feb', budget: 2500, expense: 3000, exceeded: true, exceededPct: 20, exceededDiff: 500 },
    { month: 'Mar', budget: 3900, expense: 3400 },
    { month: 'Apr', budget: 5700, expense: 4600 },
    { month: 'May', budget: 4400, expense: 2900 },
    { month: 'Jun', budget: 7400, expense: 5100 },
    { month: 'Jul', budget: 5500, expense: 2500 }
  ],
  last_year: [
    { month: 'Jan', budget: 4500, expense: 3700 },
    { month: 'Feb', budget: 4200, expense: 3500 },
    { month: 'Mar', budget: 3200, expense: 3800, exceeded: true, exceededPct: 19, exceededDiff: 600 },
    { month: 'Apr', budget: 5000, expense: 4100 },
    { month: 'May', budget: 4800, expense: 3900 },
    { month: 'Jun', budget: 6200, expense: 4800 },
    { month: 'Jul', budget: 5100, expense: 3600 }
  ],
  last_6_months: [
    { month: 'Feb', budget: 2500, expense: 3000, exceeded: true, exceededPct: 20, exceededDiff: 500 },
    { month: 'Mar', budget: 3900, expense: 3400 },
    { month: 'Apr', budget: 5700, expense: 4600 },
    { month: 'May', budget: 4400, expense: 2900 },
    { month: 'Jun', budget: 7400, expense: 5100 },
    { month: 'Jul', budget: 5500, expense: 2500 }
  ]
};

const COIN_PLANS_BY_PERIOD: Record<PlanPeriod, CoinPlanItem[]> = {
  this_month: [
    { key: 'pro', name: 'Pro', percent: 45, amountUsd: 2800, subscribers: 142, color: '#7D6DF5' },
    { key: 'plus', name: 'Plus', percent: 33, amountUsd: 2053, subscribers: 98, color: '#BBB3FB' },
    { key: 'ultra', name: 'Ultra', percent: 22, amountUsd: 1369, subscribers: 44, color: '#3F425E' }
  ],
  last_month: [
    { key: 'pro', name: 'Pro', percent: 42, amountUsd: 2310, subscribers: 121, color: '#7D6DF5' },
    { key: 'plus', name: 'Plus', percent: 35, amountUsd: 1925, subscribers: 91, color: '#BBB3FB' },
    { key: 'ultra', name: 'Ultra', percent: 23, amountUsd: 1265, subscribers: 39, color: '#3F425E' }
  ],
  this_year: [
    { key: 'pro', name: 'Pro', percent: 47, amountUsd: 29240, subscribers: 1480, color: '#7D6DF5' },
    { key: 'plus', name: 'Plus', percent: 31, amountUsd: 19290, subscribers: 920, color: '#BBB3FB' },
    { key: 'ultra', name: 'Ultra', percent: 22, amountUsd: 13690, subscribers: 410, color: '#3F425E' }
  ]
};

const NAV_ITEMS: { id: NavSection; label: string; icon: React.ComponentType<{ size?: number; className?: string }> }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'users', label: 'Users', icon: Users },
  { id: 'payments', label: 'Payments', icon: CreditCard },
  { id: 'quizzes', label: 'Quizzes', icon: Target },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: Settings }
];

function formatMoneyParts(usdAmount: number, currency: CurrencyCode): { whole: string; frac: string } {
  const cfg = CURRENCY_CONFIG[currency];
  const converted = Math.round(usdAmount * cfg.rate);
  return {
    whole: `${cfg.symbol}${converted.toLocaleString()}`,
    frac: cfg.decimals ? '.00' : ''
  };
}

function formatCompactMoney(usdAmount: number, currency: CurrencyCode): string {
  const cfg = CURRENCY_CONFIG[currency];
  const converted = Math.round(usdAmount * cfg.rate);
  if (converted >= 1_000_000) {
    return `${cfg.symbol}${(converted / 1_000_000).toFixed(1)}M`;
  }
  if (converted >= 1_000) {
    return `${cfg.symbol}${converted.toLocaleString()}`;
  }
  return `${cfg.symbol}${converted}`;
}

function polarToCartesian(cx: number, cy: number, radius: number, angleDeg: number): { x: number; y: number } {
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
  className?: string;
}

function PillSelect<T extends string>({
  value,
  onChange,
  options,
  ariaLabel,
  isDark,
  className = ''
}: PillSelectProps<T>) {
  return (
    <div className={`relative inline-flex items-center ${className}`}>
      <select
        aria-label={ariaLabel}
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
        className={`h-8 cursor-pointer appearance-none rounded-full border pl-3 pr-7 text-xs font-medium outline-none transition-colors ${isDark
          ? 'border-[#2E3042] bg-[#1E202E] text-[#E5E7F2] hover:border-[#494D6B]'
          : 'border-[#E6E7F2] bg-white text-[#2F3247] hover:border-[#CBCDE3]'
          }`}
      >
        {options.map((opt) => (
          <option
            key={opt.value}
            value={opt.value}
            className={isDark ? 'bg-[#1B1D2A] text-[#E5E7F2]' : 'bg-white text-[#1E2030]'}
          >
            {opt.label}
          </option>
        ))}
      </select>
      <ChevronDown
        size={13}
        aria-hidden="true"
        className={`pointer-events-none absolute right-2.5 ${isDark ? 'text-[#9A9EB8]' : 'text-[#6E728A]'
          }`}
      />
    </div>
  );
}

export const AdminPage: React.FC = () => {
  const { user, logout, resolvedTheme, setTheme, uiLanguage, getErrorMessage, showToast } =
    useApp();
  const navigate = useNavigate();

  const isDark = resolvedTheme === 'dark';

  const [activeNav, setActiveNav] = useState<NavSection>('dashboard');
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [searchOpen, setSearchOpen] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [showPlanDetails, setShowPlanDetails] = useState<boolean>(false);

  const [period, setPeriod] = useState<PeriodFilter>('this_month');
  const [userFilter, setUserFilter] = useState<UserCardFilter>('all');
  const [quizFilter, setQuizFilter] = useState<QuizCardFilter>('all');
  const [currency, setCurrency] = useState<CurrencyCode>('USD');
  const [overviewMetric, setOverviewMetric] = useState<OverviewMetric>('total_balance');
  const [budgetRange, setBudgetRange] = useState<BudgetRange>('this_year');
  const [planPeriod, setPlanPeriod] = useState<PlanPeriod>('this_month');
  const [selectedPlan, setSelectedPlan] = useState<PlanKey>('pro');

  const [stats, setStats] = useState<ApiAdminStats | null>(null);
  const [statsLoading, setStatsLoading] = useState<boolean>(true);
  const [statsError, setStatsError] = useState<string | null>(null);

  const loadStats = useCallback(async () => {
    setStatsLoading(true);
    setStatsError(null);
    try {
      const data = await api.getAdminStats(uiLanguage);
      setStats(data);
    } catch (error) {
      setStatsError(getErrorMessage(error));
    } finally {
      setStatsLoading(false);
    }
  }, [getErrorMessage, uiLanguage]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadStats();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadStats]);

  const handleSignOut = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const periodFactor = PERIOD_MULTIPLIER[period];

  const displayedTotalUsers = useMemo(() => {
    if (!stats) return undefined;
    if (userFilter === 'active') return stats.active_users;
    if (userFilter === 'verified') return stats.verified_users;
    return stats.total_users;
  }, [stats, userFilter]);

  const displayedQuizzes = useMemo(() => {
    if (!stats) return undefined;
    if (quizFilter === 'this_month') {
      return Math.max(0, Math.round(stats.total_quizzes * 0.65));
    }
    return stats.total_quizzes;
  }, [stats, quizFilter]);

  const coinRevenueUsd = useMemo(() => Math.round(15700 * periodFactor), [periodFactor]);
  const coinRevenueParts = useMemo(
    () => formatMoneyParts(coinRevenueUsd, currency),
    [coinRevenueUsd, currency]
  );

  const balanceChartData = useMemo(() => {
    const base = BALANCE_SERIES[overviewMetric];
    const scale = period === 'this_month' ? 1 : period === 'last_month' ? 0.9 : period === 'last_90_days' ? 1.15 : 1.3;
    const rate = overviewMetric === 'quiz_volume' ? 1 : CURRENCY_CONFIG[currency].rate;
    return base.map((pt) => ({
      date: pt.date,
      current: Math.round(pt.current * scale * rate),
      previous: Math.round(pt.previous * scale * rate)
    }));
  }, [overviewMetric, period, currency]);

  const budgetChartData = useMemo(() => {
    const rate = CURRENCY_CONFIG[currency].rate;
    return BUDGET_SERIES[budgetRange].map((item) => ({
      ...item,
      budgetScaled: Math.round(item.budget * rate),
      expenseScaled: Math.round(item.expense * rate)
    }));
  }, [budgetRange, currency]);

  const exceededMonth = useMemo(
    () => budgetChartData.find((item) => item.exceeded) ?? budgetChartData[1],
    [budgetChartData]
  );

  const coinPlans = COIN_PLANS_BY_PERIOD[planPeriod];
  const totalPlansUsd = useMemo(
    () => coinPlans.reduce((sum, p) => sum + p.amountUsd, 0),
    [coinPlans]
  );
  const totalPlansParts = useMemo(
    () => formatMoneyParts(totalPlansUsd, currency),
    [totalPlansUsd, currency]
  );

  const activePlanItem = useMemo(
    () => coinPlans.find((p) => p.key === selectedPlan) ?? coinPlans[0],
    [coinPlans, selectedPlan]
  );

  // Build segmented circular ring arcs with clean rounded caps and visible gaps
  const segmentedArcs = useMemo(() => {
    const gapDeg = 16;
    const totalGap = gapDeg * coinPlans.length;
    const usableDeg = 360 - totalGap;
    const initialAngle = 14; // start slightly clockwise of 12 o'clock like the reference design

    return coinPlans.map((plan, index) => {
      const priorOffset = coinPlans
        .slice(0, index)
        .reduce((acc, prev) => acc + Math.max(12, (prev.percent / 100) * usableDeg) + gapDeg, 0);
      const sweep = Math.max(12, (plan.percent / 100) * usableDeg);
      const startAngle = initialAngle + priorOffset;
      const endAngle = startAngle + sweep;
      const midAngle = startAngle + sweep / 2;

      return {
        plan,
        startAngle,
        endAngle,
        midAngle,
        path: describeArc(120, 120, 86, startAngle, endAngle)
      };
    });
  }, [coinPlans]);

  const activeArc = useMemo(
    () => segmentedArcs.find((a) => a.plan.key === selectedPlan) ?? segmentedArcs[0],
    [segmentedArcs, selectedPlan]
  );

  const calloutPos = useMemo(() => {
    if (!activeArc) return { left: '72%', top: '16%' };
    const pt = polarToCartesian(120, 120, 102, activeArc.midAngle);
    const clampedX = Math.min(82, Math.max(18, (pt.x / 240) * 100));
    const clampedY = Math.min(82, Math.max(12, (pt.y / 240) * 100));
    return { left: `${clampedX}%`, top: `${clampedY}%` };
  }, [activeArc]);

  const surfaceCard = isDark
    ? 'border-[#27293B] bg-[#181A26] text-[#F2F3FA]'
    : 'border-[#ECECF5] bg-white text-[#1C1E2E]';
  const sidebarBg = isDark
    ? 'border-[#242636] bg-[#12131D] text-[#E6E8F4]'
    : 'border-[#EAEAF5] bg-[#F6F5FD] text-[#1C1E2E]';
  const mutedText = isDark ? 'text-[#969AB3]' : 'text-[#7C8098]';
  const iconBadgeBg = isDark ? 'bg-[#252347] text-[#A295FF]' : 'bg-[#F0EEFE] text-[#7D6DF5]';

  const renderSidebarContent = (isMobile: boolean) => (
    <div className="flex h-full flex-col justify-between px-3.5 py-5">
      <div>
        {/* Brand Row */}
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

        {/* Nav Links */}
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
                  if (item.id === 'dashboard' || item.id === 'analytics') {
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

      {/* Bottom Links + Theme Pill */}
      <div className="flex flex-col gap-4 pt-6">
        <div className="flex flex-col gap-1">
          <button
            type="button"
            title={!isMobile && sidebarCollapsed ? 'Help' : undefined}
            onClick={() => showToast('QuizClash Admin Analytics Console', 'info')}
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

        {/* Circular Light / Dark Theme Pill */}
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

  return (
    <div
      className={`fixed inset-0 z-[100] flex overflow-hidden transition-colors ${isDark ? 'bg-[#10111A] text-[#F2F3FA]' : 'bg-[#FFFFFF] text-[#1C1E2E]'
        }`}
    >
      {/* Desktop Left Sidebar */}
      <aside
        className={`relative hidden h-full shrink-0 border-r transition-[width] duration-200 lg:block ${sidebarBg} ${sidebarCollapsed ? 'w-[78px]' : 'w-[228px]'
          }`}
      >
        {renderSidebarContent(false)}

        <button
          type="button"
          aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          onClick={() => setSidebarCollapsed((prev) => !prev)}
          className={`absolute -right-3 top-14 z-20 flex h-6 w-6 items-center justify-center rounded-full border shadow-sm transition-colors ${isDark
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
                className={`flex h-10 w-10 items-center justify-center rounded-full border lg:hidden ${isDark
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
                  Detailed overview of your QuizClash platform &amp; coin analytics
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 sm:gap-3">
              {searchOpen && (
                <div
                  className={`flex h-10 items-center gap-2 rounded-full border px-3.5 ${isDark
                    ? 'border-[#2B2D40] bg-[#181A26]'
                    : 'border-[#E6E7F2] bg-white'
                    }`}
                >
                  <Search size={15} className={mutedText} />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter widgets..."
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
                className={`flex h-10 w-10 items-center justify-center rounded-full border transition-colors ${isDark
                  ? 'border-[#2A2C3E] bg-[#181A26] text-[#D2D5E6] hover:border-[#444864]'
                  : 'border-[#E6E7F2] bg-white text-[#32364C] hover:border-[#C9CBE0]'
                  }`}
              >
                <Search size={17} />
              </button>

              <button
                type="button"
                aria-label="Refresh admin stats"
                title="Refresh admin stats"
                onClick={() => void loadStats()}
                disabled={statsLoading}
                className={`relative flex h-10 w-10 items-center justify-center rounded-full border transition-colors ${isDark
                  ? 'border-[#2A2C3E] bg-[#181A26] text-[#D2D5E6] hover:border-[#444864]'
                  : 'border-[#E6E7F2] bg-white text-[#32364C] hover:border-[#C9CBE0]'
                  }`}
              >
                <Bell size={17} />
                <span className="absolute right-1.5 top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#EF4444] text-[10px] font-bold text-white">
                  3
                </span>
              </button>

              {/* Profile Pill */}
              <div
                className={`flex items-center gap-2.5 rounded-full border py-1 pl-1.5 pr-3.5 ${isDark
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
                    {user?.email || 'admin@quizclash.com'}
                  </span>
                </div>
              </div>
            </div>
          </header>

          {/* Filter & Action Toolbar */}
          <section
            aria-label="Dashboard filters and widget actions"
            style={adminPopStyle(1)}
            className="admin-pop-card relative flex flex-wrap items-center justify-between gap-3"
          >
            <div className="flex flex-wrap items-center gap-2">
              <div
                className={`flex h-10 w-10 items-center justify-center rounded-full border ${isDark
                  ? 'border-[#2A2C3E] bg-[#181A26] text-[#D2D5E6]'
                  : 'border-[#E6E7F2] bg-white text-[#32364C]'
                  }`}
              >
                <CalendarDays size={16} aria-hidden="true" />
              </div>

              <div className="relative inline-flex items-center">
                <select
                  aria-label="Time period filter"
                  value={period}
                  onChange={(e) => setPeriod(e.target.value as PeriodFilter)}
                  className={`h-10 cursor-pointer appearance-none rounded-full border pl-4 pr-9 text-[13px] font-medium outline-none transition-colors ${isDark
                    ? 'border-[#2A2C3E] bg-[#181A26] text-[#F0F1F8] hover:border-[#444864]'
                    : 'border-[#E6E7F2] bg-white text-[#222538] hover:border-[#C9CBE0]'
                    }`}
                >
                  {(Object.keys(PERIOD_LABELS) as PeriodFilter[]).map((key) => (
                    <option
                      key={key}
                      value={key}
                      className={isDark ? 'bg-[#181A26] text-[#F0F1F8]' : 'bg-white text-[#222538]'}
                    >
                      {PERIOD_LABELS[key]}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  size={14}
                  aria-hidden="true"
                  className={`pointer-events-none absolute right-3.5 ${mutedText}`}
                />
              </div>

              <button
                type="button"
                onClick={() => void loadStats()}
                disabled={statsLoading}
                className={`inline-flex h-10 items-center gap-1.5 rounded-full border px-3.5 text-xs font-medium transition-colors ${isDark
                  ? 'border-[#2A2C3E] bg-[#181A26] text-[#C8CBE0] hover:border-[#444864]'
                  : 'border-[#E6E7F2] bg-white text-[#4A4E66] hover:border-[#C9CBE0]'
                  }`}
              >
                <RefreshCw size={13} className={statsLoading ? 'animate-spin' : ''} />
                <span className="hidden sm:inline">Sync</span>
              </button>
            </div>
          </section>

          {/* Backend Error Alert */}
          {statsError && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#FCA5A5]/60 bg-[#FEF2F2] px-4 py-3 text-xs font-medium text-[#B91C1C]"
            >
              <span>{statsError}</span>
              <button
                type="button"
                onClick={() => void loadStats()}
                className="rounded-full bg-white px-3 py-1 font-semibold text-[#B91C1C] shadow-xs"
              >
                Retry
              </button>
            </div>
          )}

          {/* Row 1: 3 KPI Cards (Total Users, Quizzes Generated, Coin Revenue) */}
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
                  {statsLoading ? (
                    '…'
                  ) : displayedTotalUsers !== undefined ? (
                    <RollingNumber value={displayedTotalUsers} delayMs={240} />
                  ) : (
                    '—'
                  )}
                </span>
                <span className={`text-sm font-medium ${mutedText}`}>users</span>
              </div>

              <div className="mt-5 flex items-end justify-between gap-3">
                <div className="min-w-0">
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#E8F8EF] px-2.5 py-0.5 text-[11px] font-semibold text-[#159947]">
                    <TrendingUp size={12} aria-hidden="true" />
                    12.1%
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
                        {stats?.active_users?.toLocaleString() ?? '—'}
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
                        {stats?.verified_users?.toLocaleString() ?? '—'}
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
                <PillSelect
                  value={quizFilter}
                  onChange={setQuizFilter}
                  ariaLabel="Quizzes generated filter"
                  isDark={isDark}
                  options={[
                    { value: 'all', label: 'All' },
                    { value: 'this_month', label: 'Month' }
                  ]}
                />
              </div>

              <div className="mt-3 flex items-baseline gap-1.5">
                <span className="text-[32px] font-bold leading-none tracking-tight sm:text-[34px]">
                  {statsLoading ? (
                    '…'
                  ) : displayedQuizzes !== undefined ? (
                    <RollingNumber value={displayedQuizzes} delayMs={330} />
                  ) : (
                    '—'
                  )}
                </span>
                <span className={`text-sm font-medium ${mutedText}`}>quizzes</span>
              </div>

              <div className="mt-5 flex items-end justify-between gap-3">
                <div className="min-w-0">
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#E8F8EF] px-2.5 py-0.5 text-[11px] font-semibold text-[#159947]">
                    <TrendingUp size={12} aria-hidden="true" />
                    6.3%
                  </span>
                  <p className={`mt-2 text-[11.5px] leading-snug ${mutedText}`}>
                    <strong className={isDark ? 'text-[#E5E7F2]' : 'text-[#2F3247]'}>
                      {stats?.total_attempts?.toLocaleString() ?? '0'} attempts
                    </strong>{' '}
                    recorded so far
                  </p>
                </div>

                <div className="flex shrink-0 flex-col gap-2 text-[11.5px]">
                  <div className="flex items-center gap-2">
                    <span className={`flex h-6 w-6 items-center justify-center rounded-lg ${iconBadgeBg}`}>
                      <ArrowLeftRight size={13} aria-hidden="true" />
                    </span>
                    <span className={mutedText}>
                      <strong className={isDark ? 'text-[#ECEEF7]' : 'text-[#2D3044]'}>
                        {stats?.total_attempts?.toLocaleString() ?? '—'}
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
                        {stats?.admin_users?.toLocaleString() ?? '—'}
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
                    { value: 'USD', label: 'USD' },
                    { value: 'MMK', label: 'MMK' },
                    { value: 'THB', label: 'THB' }
                  ]}
                />
              </div>

              <div className="mt-3 flex items-baseline">
                <span className="text-[32px] font-bold leading-none tracking-tight sm:text-[34px]">
                  <RollingNumber value={coinRevenueParts.whole} delayMs={420} />
                </span>
                {coinRevenueParts.frac && (
                  <span className={`text-[26px] font-semibold leading-none ${mutedText}`}>
                    <RollingNumber value={coinRevenueParts.frac} delayMs={480} />
                  </span>
                )}
              </div>

              <div className="mt-5 flex items-end justify-between gap-3">
                <div className="min-w-0">
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#FDEEEF] px-2.5 py-0.5 text-[11px] font-semibold text-[#D94A5B]">
                    <TrendingDown size={12} aria-hidden="true" />
                    2.4%
                  </span>
                  <p className={`mt-2 text-[11.5px] leading-snug ${mutedText}`}>
                    You earned extra{' '}
                    <strong className={isDark ? 'text-[#E5E7F2]' : 'text-[#2F3247]'}>
                      {formatCompactMoney(1700, currency)}
                    </strong>{' '}
                    compared to last month
                  </p>
                </div>

                <div className="flex shrink-0 flex-col gap-2 text-[11.5px]">
                  <div className="flex items-center gap-2">
                    <span className={`flex h-6 w-6 items-center justify-center rounded-lg ${iconBadgeBg}`}>
                      <ArrowLeftRight size={13} aria-hidden="true" />
                    </span>
                    <span className={mutedText}>
                      <strong className={isDark ? 'text-[#ECEEF7]' : 'text-[#2D3044]'}>50</strong>{' '}
                      transactions
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`flex h-6 w-6 items-center justify-center rounded-lg ${iconBadgeBg}`}>
                      <LayoutGrid size={13} aria-hidden="true" />
                    </span>
                    <span className={mutedText}>
                      <strong className={isDark ? 'text-[#ECEEF7]' : 'text-[#2D3044]'}>3</strong>{' '}
                      coin plans
                    </span>
                  </div>
                </div>
              </div>
            </article>
          </section>

          {/* Row 2 & 3: Main Asymmetric Analytics Grid (8 cols Left stacked + 4 cols Right Statistics) */}
          <section className="grid grid-cols-1 gap-5 xl:grid-cols-12">
            {/* Left Column: Total balance overview + Comparing of budget and expense */}
            <div className="flex flex-col gap-5 xl:col-span-8">
              {/* Total balance overview */}
              <article
                style={adminPopStyle(5)}
                className={`admin-pop-card rounded-3xl border p-5 sm:p-6 shadow-[0_2px_12px_rgba(18,20,40,0.03)] ${surfaceCard}`}
              >
                <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-[16px] font-semibold">Total balance overview</h2>

                  <div className="flex flex-wrap items-center gap-3 sm:gap-4">
                    <div className={`flex items-center gap-4 text-xs ${mutedText}`}>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-full bg-[#7D6DF5]" />
                        <span>This month</span>
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-full border-2 border-dashed border-[#B7B1F0]" />
                        <span>Same period last month</span>
                      </span>
                    </div>

                    <PillSelect
                      value={overviewMetric}
                      onChange={setOverviewMetric}
                      ariaLabel="Balance overview metric"
                      isDark={isDark}
                      options={[
                        { value: 'total_balance', label: 'Total balance' },
                        { value: 'coin_revenue', label: 'Coin revenue' },
                        { value: 'quiz_volume', label: 'Quiz volume' }
                      ]}
                    />
                  </div>
                </div>

                <div className="h-[235px] w-full sm:h-[255px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={balanceChartData}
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
                        width={58}
                        tick={{ fill: isDark ? '#8C90AA' : '#8E92A9', fontSize: 11 }}
                        tickFormatter={(val: number) =>
                          overviewMetric === 'quiz_volume'
                            ? val.toLocaleString()
                            : `${CURRENCY_CONFIG[currency].symbol}${val.toLocaleString()}`
                        }
                      />
                      <Tooltip
                        cursor={{ stroke: '#8370F7', strokeDasharray: '4 4', strokeOpacity: 0.4 }}
                        content={({ active, payload, label }) => {
                          if (!active || !payload?.length) return null;
                          const currentVal = Number(payload[0]?.value ?? 0);
                          const prevVal = Number(payload[1]?.value ?? 0);
                          const prefix =
                            overviewMetric === 'quiz_volume'
                              ? ''
                              : CURRENCY_CONFIG[currency].symbol;
                          return (
                            <div
                              className={`rounded-2xl border px-3.5 py-2 text-xs shadow-lg ${isDark
                                ? 'border-[#33364D] bg-[#1D1F2E] text-white'
                                : 'border-[#E6E7F2] bg-white text-[#1C1E2E]'
                                }`}
                            >
                              <div className={`mb-1 text-[10.5px] font-medium ${mutedText}`}>
                                {label}
                              </div>
                              <div className="font-bold text-[#7D6DF5]">
                                {prefix}
                                {currentVal.toLocaleString()}
                              </div>
                              <div className={`mt-0.5 text-[11px] ${mutedText}`}>
                                Prev: {prefix}
                                {prevVal.toLocaleString()}
                              </div>
                            </div>
                          );
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="previous"
                        stroke="#BDB8F0"
                        strokeWidth={1.8}
                        strokeDasharray="4 4"
                        fill="none"
                        dot={false}
                        activeDot={{ r: 4, fill: '#BDB8F0', strokeWidth: 0 }}
                      />
                      <Area
                        type="monotone"
                        dataKey="current"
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

              {/* Comparing of budget and expense */}
              <article
                style={adminPopStyle(6)}
                className={`admin-pop-card rounded-3xl border p-5 sm:p-6 shadow-[0_2px_12px_rgba(18,20,40,0.03)] ${surfaceCard}`}
              >
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-[16px] font-semibold">Comparing of budget and expense</h2>

                  <div className="flex flex-wrap items-center gap-3 sm:gap-4">
                    <div className={`flex items-center gap-4 text-xs ${mutedText}`}>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-full bg-[#7D6DF5]" />
                        <span>Expense</span>
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-full bg-[#C9C2FA]" />
                        <span>Budget</span>
                      </span>
                    </div>

                    <PillSelect
                      value={budgetRange}
                      onChange={setBudgetRange}
                      ariaLabel="Budget comparison range"
                      isDark={isDark}
                      options={[
                        { value: 'this_year', label: 'This year' },
                        { value: 'last_year', label: 'Last year' },
                        { value: 'last_6_months', label: 'Last 6 months' }
                      ]}
                    />
                  </div>
                </div>

                {/* Floating Exceeded Callout Pill (matching reference Feb callout) */}
                {exceededMonth && (
                  <div className="mb-2 flex items-center justify-start sm:pl-[14%]">
                    <div
                      className={`inline-flex items-center gap-1.5 rounded-2xl border px-3 py-1.5 text-[11px] shadow-xs ${isDark
                        ? 'border-[#33364D] bg-[#202234] text-[#D8DAF0]'
                        : 'border-[#E9E9F4] bg-white text-[#5E627A]'
                        }`}
                    >
                      <span className="h-2 w-2 rounded-full bg-[#7D6DF5]" />
                      <span>
                        {exceededMonth.month}: Exceeded by{' '}
                        <strong className={isDark ? 'text-white' : 'text-[#1C1E2E]'}>
                          {exceededMonth.exceededPct ?? 20}%{' '}
                          {formatCompactMoney(exceededMonth.exceededDiff ?? 500, currency)}
                        </strong>
                      </span>
                    </div>
                  </div>
                )}

                <div className="h-[205px] w-full sm:h-[220px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={budgetChartData}
                      barGap="-100%"
                      margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
                    >
                      <defs>
                        <pattern
                          id="qcExceededStripe"
                          width="8"
                          height="8"
                          patternUnits="userSpaceOnUse"
                          patternTransform="rotate(45)"
                        >
                          <rect width="8" height="8" fill="#8B7AF8" />
                          <line
                            x1="0"
                            y1="0"
                            x2="0"
                            y2="8"
                            stroke="#FFFFFF"
                            strokeOpacity="0.65"
                            strokeWidth="3.5"
                          />
                        </pattern>
                      </defs>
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
                        width={56}
                        tick={{ fill: isDark ? '#8C90AA' : '#8E92A9', fontSize: 11 }}
                        tickFormatter={(val: number) =>
                          `${CURRENCY_CONFIG[currency].symbol}${val.toLocaleString()}`
                        }
                      />
                      <Tooltip
                        cursor={{ fill: isDark ? 'rgba(131,112,247,0.08)' : 'rgba(131,112,247,0.06)' }}
                        content={({ active, payload, label }) => {
                          if (!active || !payload?.length) return null;
                          const row = payload[0]?.payload as {
                            budgetScaled: number;
                            expenseScaled: number;
                            exceeded?: boolean;
                          };
                          const sym = CURRENCY_CONFIG[currency].symbol;
                          return (
                            <div
                              className={`rounded-2xl border px-3.5 py-2 text-xs shadow-lg ${isDark
                                ? 'border-[#33364D] bg-[#1D1F2E] text-white'
                                : 'border-[#E6E7F2] bg-white text-[#1C1E2E]'
                                }`}
                            >
                              <div className="mb-1 font-semibold">{label}</div>
                              <div className="flex items-center justify-between gap-4">
                                <span className={mutedText}>Budget</span>
                                <span className="font-semibold">
                                  {sym}
                                  {row.budgetScaled.toLocaleString()}
                                </span>
                              </div>
                              <div className="mt-0.5 flex items-center justify-between gap-4">
                                <span className={mutedText}>Expense</span>
                                <span className="font-semibold text-[#7D6DF5]">
                                  {sym}
                                  {row.expenseScaled.toLocaleString()}
                                </span>
                              </div>
                              {row.exceeded && (
                                <div className="mt-1 text-[10.5px] font-semibold text-[#D94A5B]">
                                  Budget exceeded
                                </div>
                              )}
                            </div>
                          );
                        }}
                      />
                      <Bar
                        dataKey="budgetScaled"
                        name="Budget"
                        barSize={30}
                        radius={[14, 14, 6, 6]}
                        fill={isDark ? '#3B366B' : '#C9C2FA'}
                      />
                      <Bar
                        dataKey="expenseScaled"
                        name="Expense"
                        barSize={30}
                        radius={[14, 14, 6, 6]}
                      >
                        {budgetChartData.map((entry) => (
                          <Cell
                            key={entry.month}
                            fill={entry.exceeded ? 'url(#qcExceededStripe)' : '#7D6DF5'}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </article>
            </div>

            {/* Right Column: Full-Height Statistics Card with Segmented 3-Plan Ring (Pro, Plus, Ultra) */}
            <article
              style={adminPopStyle(7)}
              className={`admin-pop-card flex flex-col justify-between rounded-3xl border p-5 sm:p-6 shadow-[0_2px_12px_rgba(18,20,40,0.03)] xl:col-span-4 ${surfaceCard}`}
            >
              <div>
                {/* Card Header */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-[16px] font-semibold">Statistics</h2>
                  <div className="flex items-center gap-2">
                    <PillSelect
                      value={planPeriod}
                      onChange={setPlanPeriod}
                      ariaLabel="Statistics coin plan period"
                      isDark={isDark}
                      options={[
                        { value: 'this_month', label: 'Coin plans' },
                        { value: 'last_month', label: 'Last month' },
                        { value: 'this_year', label: 'This year' }
                      ]}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPlanDetails((prev) => !prev)}
                      className={`inline-flex h-8 items-center gap-1 rounded-full border px-3 text-xs font-medium transition-colors ${showPlanDetails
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
                </div>

                <p className={`mt-2.5 text-[12.5px] leading-relaxed ${mutedText}`}>
                  Coin package breakdown across Pro, Plus, and Ultra plans for the selected period.
                </p>

                {/* Segmented Circular Donut Ring */}
                <div className="relative mx-auto my-6 flex aspect-square w-full max-w-[270px] items-center justify-center">
                  <svg
                    viewBox="0 0 240 240"
                    className="h-full w-full overflow-visible"
                    role="img"
                    aria-label="Coin plan distribution chart for Pro, Plus, and Ultra"
                  >
                    {/* Subtle track background */}
                    <circle
                      cx="120"
                      cy="120"
                      r="86"
                      fill="none"
                      stroke={isDark ? '#232638' : '#F3F3FA'}
                      strokeWidth="18"
                    />

                    {/* 3 Segmented Rounded Arcs (Pro, Plus, Ultra) */}
                    {segmentedArcs.map(({ plan, path }) => {
                      const isSelected = plan.key === selectedPlan;
                      return (
                        <path
                          key={plan.key}
                          d={path}
                          fill="none"
                          stroke={plan.color}
                          strokeWidth={isSelected ? 21 : 17}
                          strokeLinecap="round"
                          className="cursor-pointer transition-all duration-200"
                          opacity={isSelected ? 1 : 0.88}
                          onMouseEnter={() => setSelectedPlan(plan.key)}
                          onClick={() => setSelectedPlan(plan.key)}
                        />
                      );
                    })}
                  </svg>

                  {/* Center Summary Value */}
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
                    <span className={`text-[11.5px] font-medium ${mutedText}`}>
                      {planPeriod === 'this_year' ? 'This year plans' : 'This month plans'}
                    </span>
                    <div className="mt-1 flex items-baseline justify-center">
                      <span className="text-[26px] font-bold leading-none tracking-tight sm:text-[28px]">
                        <RollingNumber value={totalPlansParts.whole} delayMs={620} />
                      </span>
                      {totalPlansParts.frac && (
                        <span className={`text-[20px] font-semibold leading-none ${mutedText}`}>
                          <RollingNumber value={totalPlansParts.frac} delayMs={680} />
                        </span>
                      )}
                    </div>
                    <span className="mt-1.5 rounded-full bg-[#8370F7]/12 px-2.5 py-0.5 text-[11px] font-semibold text-[#7D6DF5]">
                      {activePlanItem.name} · {activePlanItem.percent}%
                    </span>
                  </div>

                  {/* Floating Active Segment Callout Pill (matching 40% / $2,500 pill in reference) */}
                  <div
                    style={{ left: calloutPos.left, top: calloutPos.top }}
                    className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-2xl border px-3 py-1.5 text-center shadow-[0_6px_20px_rgba(20,22,45,0.12)] transition-all duration-200 ${isDark
                      ? 'border-[#33364D] bg-[#202336] text-white'
                      : 'border-[#ECECF6] bg-white text-[#1C1E2E]'
                      }`}
                  >
                    <div className={`text-[10.5px] font-semibold leading-tight ${mutedText}`}>
                      {activePlanItem.name} · {activePlanItem.percent}%
                    </div>
                    <div className="text-[12.5px] font-bold leading-tight">
                      {formatCompactMoney(activePlanItem.amountUsd, currency)}
                    </div>
                  </div>
                </div>
              </div>

              {/* Coin Plan Legend (Pro, Plus, Ultra) + Optional Details Table */}
              <div className="flex flex-col gap-3">
                <div className="grid grid-cols-3 gap-2">
                  {coinPlans.map((plan) => {
                    const isSelected = plan.key === selectedPlan;
                    return (
                      <button
                        key={plan.key}
                        type="button"
                        onClick={() => setSelectedPlan(plan.key)}
                        className={`flex flex-col items-start rounded-2xl border px-3 py-2.5 text-left transition-all ${isSelected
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
                          <span>{plan.name}</span>
                        </span>
                        <span className={`mt-1 text-[11px] font-medium ${mutedText}`}>
                          {plan.percent}% · {formatCompactMoney(plan.amountUsd, currency)}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {showPlanDetails && (
                  <div
                    className={`rounded-2xl border p-3 text-xs ${isDark
                      ? 'border-[#2A2D42] bg-[#141622]'
                      : 'border-[#ECECF5] bg-[#F9F9FE]'
                      }`}
                  >
                    <div className="mb-2 flex items-center justify-between font-semibold">
                      <span>Coin Plan Details</span>
                      <span className={mutedText}>Subscribers</span>
                    </div>
                    <div className="flex flex-col gap-2">
                      {coinPlans.map((plan) => (
                        <div key={plan.key} className="flex items-center justify-between">
                          <span className="inline-flex items-center gap-2">
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: plan.color }}
                            />
                            <span className="font-medium">{plan.name} Plan</span>
                          </span>
                          <span className={mutedText}>
                            {plan.subscribers.toLocaleString()} users ·{' '}
                            <strong className={isDark ? 'text-white' : 'text-[#1C1E2E]'}>
                              {formatCompactMoney(plan.amountUsd, currency)}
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
