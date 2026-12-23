import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Eye,
  EyeOff,
  Globe,
  HelpCircle,
  KeyRound,
  LayoutDashboard,
  Loader2,
  LogOut,
  Mail,
  Menu,
  Monitor,
  Moon,
  RotateCcw,
  Save,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
  User,
  Users,
  X
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { DEFAULT_AVATAR_ID, PRESET_AVATARS, UserAvatar } from '../components/common';
import { adminPopStyle } from '../components/admin/adminMotionStyles';
import * as api from '../services/api';
import type { ApiAdminStats, AppLanguage, ThemeMode } from '../types/quiz';

type AdminNavSection = 'dashboard' | 'users' | 'payments' | 'settings';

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

function resizeImageToAvatarDataUrl(file: File, size = 160): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Unsupported or corrupted image file.'));
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas is not available in this browser.'));
          return;
        }
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        resolve(canvas.toDataURL('image/jpeg', 0.86));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export const AdminSettings: React.FC = () => {
  const {
    user,
    logout,
    refreshUser,
    theme,
    resolvedTheme,
    setTheme,
    uiLanguage,
    setUiLanguage,
    getErrorMessage,
    showToast
  } = useApp();
  const navigate = useNavigate();

  const isDark = resolvedTheme === 'dark';

  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);

  // Profile form state (drafts fall back to live user values)
  const [nameDraft, setNameDraft] = useState<string | null>(null);
  const [emailDraft, setEmailDraft] = useState<string | null>(null);
  const [avatarDraft, setAvatarDraft] = useState<string | null | undefined>(undefined);
  const [showAvatarPresets, setShowAvatarPresets] = useState<boolean>(false);
  const [savingProfile, setSavingProfile] = useState<boolean>(false);
  const [profileError, setProfileError] = useState<string>('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Password form state
  const [currentPassword, setCurrentPassword] = useState<string>('');
  const [newPassword, setNewPassword] = useState<string>('');
  const [confirmPassword, setConfirmPassword] = useState<string>('');
  const [showCurrentPw, setShowCurrentPw] = useState<boolean>(false);
  const [showNewPw, setShowNewPw] = useState<boolean>(false);
  const [showConfirmPw, setShowConfirmPw] = useState<boolean>(false);
  const [changingPassword, setChangingPassword] = useState<boolean>(false);
  const [passwordError, setPasswordError] = useState<string>('');

  // Minimal live status
  const [serverOnline, setServerOnline] = useState<boolean | null>(null);
  const [stats, setStats] = useState<ApiAdminStats | null>(null);
  const [savingPref, setSavingPref] = useState<boolean>(false);

  const displayName = nameDraft ?? user?.display_name ?? '';
  const email = emailDraft ?? user?.email ?? '';
  const currentAvatar = avatarDraft !== undefined ? avatarDraft : (user?.avatar_url ?? null);

  const profileDirty =
    displayName.trim() !== (user?.display_name ?? '').trim() ||
    email.trim().toLowerCase() !== (user?.email ?? '').trim().toLowerCase() ||
    (currentAvatar || null) !== (user?.avatar_url || null);

  useEffect(() => {
    let active = true;
    void Promise.allSettled([api.checkHealth(), api.getAdminStats(uiLanguage)]).then(
      ([healthRes, statsRes]) => {
        if (!active) return;
        setServerOnline(healthRes.status === 'fulfilled');
        if (statsRes.status === 'fulfilled') {
          setStats(statsRes.value);
        }
      }
    );
    return () => {
      active = false;
    };
  }, [uiLanguage]);

  const handleSignOut = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const handleAvatarFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!/^image\/(png|jpeg|jpg|webp)$/i.test(file.type)) {
      setProfileError('Please choose a PNG, JPG, or WebP image.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setProfileError('Image must be 5 MB or smaller.');
      return;
    }

    setProfileError('');
    try {
      const dataUrl = await resizeImageToAvatarDataUrl(file, 160);
      setAvatarDraft(dataUrl);
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Failed to process image.');
    }
  };

  const handleResetProfile = () => {
    setNameDraft(null);
    setEmailDraft(null);
    setAvatarDraft(undefined);
    setProfileError('');
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError('');

    const cleanedName = displayName.trim();
    const cleanedEmail = email.trim().toLowerCase();

    if (!cleanedName) {
      setProfileError('Display name is required.');
      return;
    }
    if (!cleanedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanedEmail)) {
      setProfileError('Please enter a valid email address.');
      return;
    }

    setSavingProfile(true);
    try {
      await api.updateAdminProfile(
        {
          display_name: cleanedName,
          email: cleanedEmail,
          avatar_url: currentAvatar
        },
        uiLanguage
      );
      await refreshUser();
      setNameDraft(null);
      setEmailDraft(null);
      setAvatarDraft(undefined);
      showToast('Admin profile saved.', 'success');
    } catch (err) {
      const msg = getErrorMessage(err);
      setProfileError(msg);
      showToast(msg, 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const passwordChecks = [
    { key: 'len', met: newPassword.length >= 8, label: '8+ chars' },
    { key: 'upper', met: /[A-Z]/.test(newPassword), label: 'Uppercase' },
    { key: 'lower', met: /[a-z]/.test(newPassword), label: 'Lowercase' },
    { key: 'num', met: /\d/.test(newPassword), label: 'Number' }
  ];

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError('');

    if (!currentPassword) {
      setPasswordError('Please enter your current password.');
      return;
    }
    if (newPassword.length < 8) {
      setPasswordError('New password must be at least 8 characters.');
      return;
    }
    if (!/[A-Z]/.test(newPassword) || !/[a-z]/.test(newPassword) || !/\d/.test(newPassword)) {
      setPasswordError('New password must include uppercase, lowercase, and a number.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('New password and confirmation do not match.');
      return;
    }
    if (newPassword === currentPassword) {
      setPasswordError('New password must be different from your current password.');
      return;
    }

    setChangingPassword(true);
    try {
      await api.changePassword({
        currentPassword,
        newPassword,
        language: uiLanguage
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      showToast('Password updated successfully.', 'success');
    } catch (err) {
      const msg = getErrorMessage(err);
      setPasswordError(msg);
      showToast(msg, 'error');
    } finally {
      setChangingPassword(false);
    }
  };

  const handleSelectTheme = async (nextTheme: ThemeMode) => {
    setTheme(nextTheme, { persist: false });
    setSavingPref(true);
    try {
      await api.updateAdminProfile({ theme: nextTheme }, uiLanguage);
    } catch (err) {
      showToast(getErrorMessage(err), 'error');
    } finally {
      setSavingPref(false);
    }
  };

  const handleSelectLanguage = async (nextLang: AppLanguage) => {
    setUiLanguage(nextLang, { persist: false });
    setSavingPref(true);
    try {
      await api.updateAdminProfile({ ui_language: nextLang }, nextLang);
    } catch (err) {
      showToast(getErrorMessage(err), 'error');
    } finally {
      setSavingPref(false);
    }
  };

  const surfaceCard = isDark
    ? 'border-[#27293B] bg-[#181A26] text-[#F2F3FA]'
    : 'border-[#ECECF5] bg-white text-[#1C1E2E]';
  const sidebarBg = isDark
    ? 'border-[#242636] bg-[#12131D] text-[#E6E8F4]'
    : 'border-[#EAEAF5] bg-[#F6F5FD] text-[#1C1E2E]';
  const mutedText = isDark ? 'text-[#969AB3]' : 'text-[#7C8098]';
  const inputClass = isDark
    ? 'border-[#2E3148] bg-[#131520] text-[#F2F3FA] placeholder-[#6F7490] focus:border-[#8370F7]'
    : 'border-[#E2E4F0] bg-[#FAFBFD] text-[#1C1E2E] placeholder-[#9499B3] focus:border-[#8370F7]';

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
            const isActive = item.id === 'settings';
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
                    navigate('/admin/payments');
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
            onClick={() => showToast('QuizClash Admin Settings', 'info')}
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
              onClick={() => void handleSelectTheme('light')}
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
              onClick={() => void handleSelectTheme('dark')}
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
        <div className="mx-auto flex w-full max-w-[1160px] flex-1 flex-col gap-6 px-4 py-5 sm:px-6 lg:px-8 lg:py-7">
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
                  Settings
                </h1>
                <p className={`mt-0.5 text-[13px] ${mutedText}`}>
                  Manage your admin profile, password, and preferences.
                </p>
              </div>
            </div>

            <div
              className={`hidden items-center gap-2.5 rounded-full border py-1.5 pl-2 pr-3.5 sm:flex ${
                isDark ? 'border-[#2A2C3E] bg-[#181A26]' : 'border-[#E5E6F2] bg-white'
              }`}
            >
              <UserAvatar
                avatarUrl={user?.avatar_url}
                alt={user?.display_name || 'Admin'}
                className="h-7 w-7 shrink-0 rounded-full"
              />
              <div className="leading-tight">
                <div className="text-xs font-semibold">{user?.display_name || 'Admin'}</div>
                <div className={`text-[10.5px] ${mutedText}`}>{user?.email}</div>
              </div>
            </div>
          </header>

          {/* Clean 2-Column Content Grid */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Left Column (7 cols): Profile + Password */}
            <div className="flex flex-col gap-6 lg:col-span-7">
              {/* Card 1: Admin Profile */}
              <section
                style={adminPopStyle(1)}
                className={`admin-pop-card rounded-3xl border p-6 shadow-[0_2px_12px_rgba(18,20,40,0.03)] ${surfaceCard}`}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`flex h-9 w-9 items-center justify-center rounded-2xl ${
                        isDark
                          ? 'bg-[#252246] text-[#A99BFF]'
                          : 'bg-[#F1EEFF] text-[#6D5CE7]'
                      }`}
                    >
                      <User size={18} aria-hidden="true" />
                    </span>
                    <div>
                      <h2 className="text-[16px] font-bold leading-tight">Admin Profile</h2>
                      <p className={`text-xs ${mutedText}`}>
                        Update your photo, display name, and login email.
                      </p>
                    </div>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                      isDark
                        ? 'bg-[#1D2B45] text-[#7BB4FF]'
                        : 'bg-[#EEF5FF] text-[#2B6CB0]'
                    }`}
                  >
                    <ShieldCheck size={12} aria-hidden="true" />
                    Admin
                  </span>
                </div>

                <form onSubmit={(e) => void handleSaveProfile(e)} className="mt-6 space-y-5">
                  {/* Avatar Row */}
                  <div
                    className={`flex flex-wrap items-center gap-4 rounded-2xl border p-4 ${
                      isDark
                        ? 'border-[#26293D] bg-[#131520]'
                        : 'border-[#EFEFF7] bg-[#FAFAFE]'
                    }`}
                  >
                    <div className="relative">
                      <UserAvatar
                        avatarUrl={currentAvatar}
                        alt={displayName || 'Admin'}
                        className="h-16 w-16 rounded-full ring-2 ring-[#8370F7]/30"
                      />
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        title="Upload photo"
                        aria-label="Upload profile photo"
                        className="absolute -bottom-1 -right-1 flex h-7 w-7 items-center justify-center rounded-full bg-[#8370F7] text-white shadow-md transition-transform hover:scale-105"
                      >
                        <Camera size={13} />
                      </button>
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="text-[13.5px] font-semibold">Profile Picture</div>
                      <p className={`mt-0.5 text-xs ${mutedText}`}>
                        Upload a JPG/PNG/WebP photo or pick a built-in avatar.
                      </p>
                      <div className="mt-2.5 flex flex-wrap items-center gap-2">
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          onChange={(e) => void handleAvatarFileChange(e)}
                          className="hidden"
                        />
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors ${
                            isDark
                              ? 'border-[#323650] bg-[#1E2133] text-white hover:border-[#8370F7]'
                              : 'border-[#DFE1EF] bg-white text-[#1C1E2E] hover:border-[#8370F7]'
                          }`}
                        >
                          <Camera size={13} />
                          Upload Photo
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowAvatarPresets((prev) => !prev)}
                          className={`inline-flex h-8 items-center rounded-full border px-3 text-xs font-medium transition-colors ${
                            showAvatarPresets
                              ? 'border-[#8370F7] bg-[#8370F7]/12 text-[#8370F7]'
                              : isDark
                              ? 'border-[#2E3148] text-[#B4B7CE] hover:text-white'
                              : 'border-[#E2E4F0] text-[#5B6078] hover:text-[#1C1E2E]'
                          }`}
                        >
                          {showAvatarPresets ? 'Hide Avatars' : 'Choose Avatar'}
                        </button>
                        {currentAvatar && currentAvatar !== DEFAULT_AVATAR_ID && (
                          <button
                            type="button"
                            onClick={() => setAvatarDraft(DEFAULT_AVATAR_ID)}
                            className={`text-xs font-medium transition-colors ${mutedText} hover:text-[#EF4444]`}
                          >
                            Reset
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Optional Preset Avatar Grid */}
                  {showAvatarPresets && (
                    <div
                      className={`grid grid-cols-4 gap-2.5 rounded-2xl border p-3.5 sm:grid-cols-8 ${
                        isDark
                          ? 'border-[#26293D] bg-[#131520]'
                          : 'border-[#EFEFF7] bg-[#FAFAFE]'
                      }`}
                    >
                      {PRESET_AVATARS.map((item) => {
                        const selected = (currentAvatar || DEFAULT_AVATAR_ID) === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            title={item.label}
                            onClick={() => setAvatarDraft(item.id)}
                            className={`relative flex flex-col items-center justify-center rounded-2xl p-1.5 transition-all ${
                              selected
                                ? 'bg-[#8370F7]/15 ring-2 ring-[#8370F7]'
                                : isDark
                                ? 'hover:bg-[#202336]'
                                : 'hover:bg-[#EFEFFD]'
                            }`}
                          >
                            <span className="h-10 w-10 overflow-hidden rounded-full">
                              {item.svg}
                            </span>
                            {selected && (
                              <span className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#8370F7] text-white">
                                <Check size={10} />
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* Name & Email Inputs */}
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="admin-display-name"
                        className="block text-xs font-semibold uppercase tracking-wider opacity-80"
                      >
                        Display Name
                      </label>
                      <div className="relative mt-1.5">
                        <User
                          size={15}
                          aria-hidden="true"
                          className={`pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 ${mutedText}`}
                        />
                        <input
                          id="admin-display-name"
                          type="text"
                          required
                          maxLength={100}
                          value={displayName}
                          onChange={(e) => setNameDraft(e.target.value)}
                          placeholder="Your admin name"
                          className={`h-11 w-full rounded-2xl border pl-10 pr-3.5 text-[13.5px] font-medium outline-none transition-colors ${inputClass}`}
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="admin-email"
                        className="block text-xs font-semibold uppercase tracking-wider opacity-80"
                      >
                        Email Address
                      </label>
                      <div className="relative mt-1.5">
                        <Mail
                          size={15}
                          aria-hidden="true"
                          className={`pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 ${mutedText}`}
                        />
                        <input
                          id="admin-email"
                          type="email"
                          required
                          value={email}
                          onChange={(e) => setEmailDraft(e.target.value)}
                          placeholder="admin@example.com"
                          className={`h-11 w-full rounded-2xl border pl-10 pr-3.5 text-[13.5px] font-medium outline-none transition-colors ${inputClass}`}
                        />
                      </div>
                    </div>
                  </div>

                  {profileError && (
                    <p role="alert" className="text-xs font-medium text-[#EF4444]">
                      {profileError}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
                    {profileDirty && (
                      <button
                        type="button"
                        onClick={handleResetProfile}
                        disabled={savingProfile}
                        className={`inline-flex h-10 items-center gap-1.5 rounded-full border px-4 text-xs font-semibold transition-colors ${
                          isDark
                            ? 'border-[#32364F] bg-[#1E2030] text-[#D0D4E8] hover:bg-[#272A40]'
                            : 'border-[#E0E2F0] bg-white text-[#4A4E69] hover:bg-[#F5F6FB]'
                        }`}
                      >
                        <RotateCcw size={13} />
                        Discard
                      </button>
                    )}
                    <button
                      type="submit"
                      disabled={savingProfile || !profileDirty}
                      className="inline-flex h-10 items-center gap-2 rounded-full bg-[#8370F7] px-5 text-xs font-semibold text-white shadow-[0_6px_18px_rgba(131,112,247,0.28)] transition-all hover:bg-[#715CEB] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {savingProfile ? (
                        <Loader2 size={14} className="animate-spin" />
                      ) : (
                        <Save size={14} />
                      )}
                      <span>Save Profile</span>
                    </button>
                  </div>
                </form>
              </section>

              {/* Card 2: Change Password */}
              <section
                style={adminPopStyle(2)}
                className={`admin-pop-card rounded-3xl border p-6 shadow-[0_2px_12px_rgba(18,20,40,0.03)] ${surfaceCard}`}
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className={`flex h-9 w-9 items-center justify-center rounded-2xl ${
                      isDark
                        ? 'bg-[#2C2136] text-[#F4A261]'
                        : 'bg-[#FFF3E6] text-[#D97706]'
                    }`}
                  >
                    <KeyRound size={18} aria-hidden="true" />
                  </span>
                  <div>
                    <h2 className="text-[16px] font-bold leading-tight">Change Password</h2>
                    <p className={`text-xs ${mutedText}`}>
                      Use a strong password to keep your admin account secure.
                    </p>
                  </div>
                </div>

                <form onSubmit={(e) => void handleChangePassword(e)} className="mt-5 space-y-4">
                  <div>
                    <label
                      htmlFor="admin-current-password"
                      className="block text-xs font-semibold uppercase tracking-wider opacity-80"
                    >
                      Current Password
                    </label>
                    <div className="relative mt-1.5">
                      <input
                        id="admin-current-password"
                        type={showCurrentPw ? 'text' : 'password'}
                        autoComplete="current-password"
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                        placeholder="Enter current password"
                        className={`h-11 w-full rounded-2xl border pl-3.5 pr-10 text-[13.5px] outline-none transition-colors ${inputClass}`}
                      />
                      <button
                        type="button"
                        aria-label={showCurrentPw ? 'Hide current password' : 'Show current password'}
                        onClick={() => setShowCurrentPw((p) => !p)}
                        className={`absolute right-3 top-1/2 -translate-y-1/2 ${mutedText}`}
                      >
                        {showCurrentPw ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="admin-new-password"
                        className="block text-xs font-semibold uppercase tracking-wider opacity-80"
                      >
                        New Password
                      </label>
                      <div className="relative mt-1.5">
                        <input
                          id="admin-new-password"
                          type={showNewPw ? 'text' : 'password'}
                          autoComplete="new-password"
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          placeholder="At least 8 characters"
                          className={`h-11 w-full rounded-2xl border pl-3.5 pr-10 text-[13.5px] outline-none transition-colors ${inputClass}`}
                        />
                        <button
                          type="button"
                          aria-label={showNewPw ? 'Hide new password' : 'Show new password'}
                          onClick={() => setShowNewPw((p) => !p)}
                          className={`absolute right-3 top-1/2 -translate-y-1/2 ${mutedText}`}
                        >
                          {showNewPw ? <EyeOff size={16} /> : <Eye size={16} />}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="admin-confirm-password"
                        className="block text-xs font-semibold uppercase tracking-wider opacity-80"
                      >
                        Confirm New Password
                      </label>
                      <div className="relative mt-1.5">
                        <input
                          id="admin-confirm-password"
                          type={showConfirmPw ? 'text' : 'password'}
                          autoComplete="new-password"
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          placeholder="Re-enter new password"
                          className={`h-11 w-full rounded-2xl border pl-3.5 pr-10 text-[13.5px] outline-none transition-colors ${inputClass}`}
                        />
                        <button
                          type="button"
                          aria-label={showConfirmPw ? 'Hide confirm password' : 'Show confirm password'}
                          onClick={() => setShowConfirmPw((p) => !p)}
                          className={`absolute right-3 top-1/2 -translate-y-1/2 ${mutedText}`}
                        >
                          {showConfirmPw ? <EyeOff size={16} /> : <Eye size={16} />}
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Compact Password Rule Pills */}
                  {newPassword.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {passwordChecks.map((rule) => (
                        <span
                          key={rule.key}
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                            rule.met
                              ? isDark
                                ? 'bg-[#193024] text-[#4ADE80]'
                                : 'bg-[#ECFDF5] text-[#15803D]'
                              : isDark
                              ? 'bg-[#232638] text-[#8E93AE]'
                              : 'bg-[#F2F3F8] text-[#7A7F99]'
                          }`}
                        >
                          <Check size={11} />
                          {rule.label}
                        </span>
                      ))}
                    </div>
                  )}

                  {passwordError && (
                    <p role="alert" className="text-xs font-medium text-[#EF4444]">
                      {passwordError}
                    </p>
                  )}

                  <div className="flex justify-end pt-1">
                    <button
                      type="submit"
                      disabled={
                        changingPassword || !currentPassword || !newPassword || !confirmPassword
                      }
                      className="inline-flex h-10 items-center gap-2 rounded-full bg-[#1C1E2E] px-5 text-xs font-semibold text-white transition-all hover:bg-[#2E314A] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#8370F7] dark:hover:bg-[#715CEB]"
                    >
                      {changingPassword ? (
                        <Loader2 size={14} className="animate-spin" />
                      ) : (
                        <KeyRound size={14} />
                      )}
                      <span>Update Password</span>
                    </button>
                  </div>
                </form>
              </section>
            </div>

            {/* Right Column (5 cols): Preferences + Quick Account Info */}
            <div className="flex flex-col gap-6 lg:col-span-5">
              {/* Card 3: Appearance & Language */}
              <section
                style={adminPopStyle(3)}
                className={`admin-pop-card rounded-3xl border p-6 shadow-[0_2px_12px_rgba(18,20,40,0.03)] ${surfaceCard}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`flex h-9 w-9 items-center justify-center rounded-2xl ${
                        isDark
                          ? 'bg-[#1E2A3F] text-[#7BB4FF]'
                          : 'bg-[#EEF5FF] text-[#2563EB]'
                      }`}
                    >
                      <Globe size={18} aria-hidden="true" />
                    </span>
                    <div>
                      <h2 className="text-[16px] font-bold leading-tight">Preferences</h2>
                      <p className={`text-xs ${mutedText}`}>Saved automatically to your account.</p>
                    </div>
                  </div>
                  {savingPref && <Loader2 size={15} className={`animate-spin ${mutedText}`} />}
                </div>

                <div className="mt-5 space-y-5">
                  {/* Theme Selector */}
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wider opacity-80">
                      Appearance
                    </div>
                    <div className="mt-2 grid grid-cols-3 gap-2">
                      {(
                        [
                          { id: 'light', label: 'Light', icon: Sun },
                          { id: 'dark', label: 'Dark', icon: Moon },
                          { id: 'system', label: 'System', icon: Monitor }
                        ] as const
                      ).map((opt) => {
                        const Icon = opt.icon;
                        const active = theme === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => void handleSelectTheme(opt.id)}
                            className={`flex items-center justify-center gap-1.5 rounded-2xl border py-2.5 text-xs font-semibold transition-all ${
                              active
                                ? 'border-[#8370F7] bg-[#8370F7] text-white shadow-sm'
                                : isDark
                                ? 'border-[#2B2E45] bg-[#131520] text-[#B4B7CE] hover:border-[#43486A]'
                                : 'border-[#E5E6F2] bg-[#FAFBFD] text-[#4E526B] hover:border-[#C5C8E0]'
                            }`}
                          >
                            <Icon size={14} />
                            <span>{opt.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Language Selector */}
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wider opacity-80">
                      Language
                    </div>
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      {(
                        [
                          { id: 'en', label: 'English' },
                          { id: 'mm', label: 'မြန်မာ (MM)' }
                        ] as const
                      ).map((opt) => {
                        const active = uiLanguage === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => void handleSelectLanguage(opt.id)}
                            className={`flex items-center justify-center rounded-2xl border py-2.5 text-xs font-semibold transition-all ${
                              active
                                ? 'border-[#8370F7] bg-[#8370F7] text-white shadow-sm'
                                : isDark
                                ? 'border-[#2B2E45] bg-[#131520] text-[#B4B7CE] hover:border-[#43486A]'
                                : 'border-[#E5E6F2] bg-[#FAFBFD] text-[#4E526B] hover:border-[#C5C8E0]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </section>

              {/* Card 4: Minimal Account & Session Info */}
              <section
                style={adminPopStyle(4)}
                className={`admin-pop-card rounded-3xl border p-6 shadow-[0_2px_12px_rgba(18,20,40,0.03)] ${surfaceCard}`}
              >
                <h2 className="text-[15px] font-bold leading-tight">Account Status</h2>

                <div
                  className={`mt-4 divide-y rounded-2xl border text-xs ${
                    isDark
                      ? 'divide-[#25283B] border-[#26293D] bg-[#131520]'
                      : 'divide-[#EFEFF7] border-[#EFEFF7] bg-[#FAFAFE]'
                  }`}
                >
                  <div className="flex items-center justify-between px-4 py-3">
                    <span className={mutedText}>API Server</span>
                    <span className="inline-flex items-center gap-1.5 font-semibold">
                      <span
                        className={`h-2 w-2 rounded-full ${
                          serverOnline === false ? 'bg-[#EF4444]' : 'bg-[#22C55E]'
                        }`}
                      />
                      {serverOnline === null
                        ? 'Checking…'
                        : serverOnline
                        ? 'Online'
                        : 'Offline'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between px-4 py-3">
                    <span className={mutedText}>Admin Accounts</span>
                    <span className="font-semibold">{stats?.admin_users ?? '—'}</span>
                  </div>
                  <div className="flex items-center justify-between px-4 py-3">
                    <span className={mutedText}>Email Verified</span>
                    <span className="font-semibold text-[#16A34A]">
                      {user?.email_verified_at ? 'Verified' : 'Pending'}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => void handleSignOut()}
                  className={`mt-5 flex h-10 w-full items-center justify-center gap-2 rounded-full border text-xs font-semibold transition-colors ${
                    isDark
                      ? 'border-[#4D2430] bg-[#29151B] text-[#FF8C94] hover:bg-[#3A1C25]'
                      : 'border-[#F7CCD2] bg-[#FFF5F6] text-[#C8324B] hover:bg-[#FDE8EB]'
                  }`}
                >
                  <LogOut size={14} />
                  <span>Sign Out</span>
                </button>
              </section>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AdminSettings;
