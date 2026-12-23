import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Coins,
  Copy,
  Image as ImageIcon,
  Loader2,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Upload,
  X,
  XCircle
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { PageHeader, SectionCard } from '../components/common';
import * as api from '../services/api';
import type {
  ApiAdminPaymentRequest,
  ApiCreditPack,
  ApiCreditPaymentMethod,
  ApiCreditsOverview
} from '../types/quiz';

type CheckoutStep = 1 | 2 | 3 | 4;

function formatRate(amountMmk: number, coins: number): string {
  if (coins <= 0) return '0';
  const rate = amountMmk / coins;
  return Number.isInteger(rate) ? String(rate) : rate.toFixed(1);
}

function formatDateTime(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function formatProviderLabel(provider: string, methods: ApiCreditPaymentMethod[]): string {
  const matched = methods.find((m) => m.id.toLowerCase() === provider.toLowerCase());
  if (matched) return matched.name;
  const fallback: Record<string, string> = {
    kbzpay: 'KBZPay',
    wavepay: 'WavePay',
    ayapay: 'AYA Pay',
    uabpay: 'UAB Pay'
  };
  return fallback[provider.toLowerCase()] || provider.toUpperCase();
}

function compressSlipImage(file: File, maxDim = 1400): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Unsupported or corrupted image file.'));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result || ''));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.84));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

const CoinEmblem: React.FC<{ size?: 'sm' | 'md' }> = ({ size = 'md' }) => {
  const outer = size === 'sm' ? 'h-8 w-8' : 'h-11 w-11';
  const coin = size === 'sm' ? 'h-5 w-5 text-[10px]' : 'h-7 w-7 text-[13px]';
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-2xl border border-[var(--border)] bg-[var(--bg-canvas)] ${outer}`}
      aria-hidden="true"
    >
      <span
        className={`flex items-center justify-center rounded-full font-extrabold text-[#FFFBEB] shadow-xs ${coin}`}
        style={{
          background: 'linear-gradient(145deg, #FDE68A 0%, #F59E0B 55%, #D97706 100%)'
        }}
      >
        Q
      </span>
    </span>
  );
};

export const CoinStorePage: React.FC = () => {
  const { user, refreshUser, uiLanguage, getErrorMessage, showToast, t } = useApp();
  const isMm = uiLanguage === 'mm';

  // Real DB state
  const [overview, setOverview] = useState<ApiCreditsOverview | null>(null);
  const [requests, setRequests] = useState<ApiAdminPaymentRequest[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Step-by-step Checkout Modal state
  const [selectedPack, setSelectedPack] = useState<ApiCreditPack | null>(null);
  const [step, setStep] = useState<CheckoutStep>(1);
  const [selectedMethodId, setSelectedMethodId] = useState<string>('');
  const [copiedAccount, setCopiedAccount] = useState<boolean>(false);

  // Step 3 form state
  const [senderName, setSenderName] = useState<string>('');
  const [senderPhone, setSenderPhone] = useState<string>('');
  const [transactionId, setTransactionId] = useState<string>('');
  const [receiptImage, setReceiptImage] = useState<string | null>(null);
  const [note, setNote] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string>('');
  const [submittedRequest, setSubmittedRequest] = useState<ApiAdminPaymentRequest | null>(null);
  const [previewSlipUrl, setPreviewSlipUrl] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const prevPendingIdsRef = useRef<Set<number>>(new Set());

  const loadStoreData = useCallback(
    async (opts?: { silent?: boolean }) => {
      if (!opts?.silent) {
        setLoading(true);
        setError(null);
      }
      try {
        const [ovRes, reqRes] = await Promise.all([
          api.getCreditsOverview(uiLanguage),
          api.listMyPaymentRequests(uiLanguage)
        ]);
        setOverview(ovRes);
        setRequests(reqRes);

        // If any previously pending slip was approved, sync global user balance too
        const nextPendingIds = new Set(
          reqRes.filter((r) => r.status === 'pending').map((r) => r.id)
        );
        const approvedNow = reqRes.some(
          (r) => r.status === 'approved' && prevPendingIdsRef.current.has(r.id)
        );
        prevPendingIdsRef.current = nextPendingIds;
        if (approvedNow) {
          void refreshUser();
          showToast(
            isMm
              ? 'Admin မှ ငွေလွှဲအတည်ပြုပြီးပါပြီ — Coin ပေါင်းထည့်ပြီးပါပြီ!'
              : 'Your payment was approved and coins have been added!',
            'success'
          );
        }
      } catch (err) {
        if (!opts?.silent) {
          setError(getErrorMessage(err));
        }
      } finally {
        if (!opts?.silent) {
          setLoading(false);
        }
      }
    },
    [getErrorMessage, isMm, refreshUser, showToast, uiLanguage]
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadStoreData();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadStoreData]);

  // Auto-poll every 10s while user has a pending approval slip
  const hasPendingRequest = useMemo(
    () => requests.some((r) => r.status === 'pending'),
    [requests]
  );

  useEffect(() => {
    if (!hasPendingRequest) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void loadStoreData({ silent: true });
      }
    }, 10000);
    return () => window.clearInterval(timer);
  }, [hasPendingRequest, loadStoreData]);

  const packs = useMemo(() => overview?.packs ?? [], [overview]);
  const paymentMethods = useMemo(() => overview?.payment_methods ?? [], [overview]);

  const liveCoins =
    typeof overview?.coins === 'number'
      ? overview.coins
      : typeof user?.coins === 'number'
      ? user.coins
      : 0;
  const formattedLiveCoins = liveCoins.toLocaleString(undefined, {
    maximumFractionDigits: 2
  });

  const selectedMethod = useMemo(
    () => paymentMethods.find((m) => m.id === selectedMethodId) ?? paymentMethods[0] ?? null,
    [paymentMethods, selectedMethodId]
  );

  const openBuyWizard = (pack: ApiCreditPack) => {
    if (paymentMethods.length === 0) {
      showToast(
        isMm
          ? 'လက်ရှိတွင် ငွေပေးချေမှုနည်းလမ်း မဖွင့်ထားသေးပါ။ Admin ကို ဆက်သွယ်ပါ။'
          : 'No active payment methods are available right now.',
        'warning'
      );
      return;
    }
    setSelectedPack(pack);
    setSelectedMethodId(paymentMethods[0]?.id ?? '');
    setStep(1);
    setSenderName(user?.display_name || '');
    setSenderPhone('');
    setTransactionId('');
    setReceiptImage(null);
    setNote(`Package: ${pack.name}`);
    setSubmitError('');
    setSubmittedRequest(null);
    setCopiedAccount(false);
  };

  const closeBuyWizard = () => {
    if (submitting) return;
    setSelectedPack(null);
    setSubmitError('');
  };

  const handleCopyAccountNumber = async (accountNumber: string) => {
    try {
      await navigator.clipboard.writeText(accountNumber);
      setCopiedAccount(true);
      window.setTimeout(() => setCopiedAccount(false), 1800);
      showToast(isMm ? 'အကောင့်နံပါတ် ကူးယူပြီးပါပြီ။' : 'Account number copied.', 'info');
    } catch {
      showToast(accountNumber, 'info');
    }
  };

  const handleSlipFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!/^image\/(png|jpeg|jpg|webp)$/i.test(file.type)) {
      setSubmitError(
        isMm
          ? 'PNG, JPG သို့မဟုတ် WebP ပုံဖိုင်ကိုသာ ရွေးချယ်ပါ။'
          : 'Please upload a PNG, JPG, or WebP screenshot.'
      );
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setSubmitError(
        isMm ? 'ပုံဖိုင်အရွယ်အစား 8 MB ထက်မကြီးရပါ။' : 'Image must be smaller than 8 MB.'
      );
      return;
    }

    setSubmitError('');
    try {
      const compressed = await compressSlipImage(file);
      setReceiptImage(compressed);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to process image.');
    }
  };

  const handleSubmitSlip = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPack || !selectedMethod) return;

    const cleanName = senderName.trim();
    const cleanPhone = senderPhone.trim();
    const cleanTx = transactionId.trim();

    if (!receiptImage) {
      setSubmitError(
        isMm
          ? 'ငွေလွှဲပြေစာ (Slip Screenshot) ပုံကို မဖြစ်မနေထည့်ပေးပါ။'
          : 'Please upload your payment slip screenshot.'
      );
      return;
    }
    if (!cleanName) {
      setSubmitError(
        isMm ? 'ငွေလွှဲသူအမည် ထည့်ပေးပါ။' : 'Please enter the sender account name.'
      );
      return;
    }
    if (cleanPhone.length < 5) {
      setSubmitError(
        isMm ? 'မှန်ကန်သော ဖုန်းနံပါတ် ထည့်ပေးပါ။' : 'Please enter a valid sender phone number.'
      );
      return;
    }
    if (cleanTx.length < 4) {
      setSubmitError(
        isMm
          ? 'Transaction ID (အနည်းဆုံး ၄ လုံး) ထည့်ပေးပါ။'
          : 'Please enter the transaction ID (at least 4 characters).'
      );
      return;
    }

    setSubmitting(true);
    setSubmitError('');
    try {
      const created = await api.submitPaymentRequest(
        {
          provider: selectedMethod.id,
          coins: selectedPack.coins,
          amount_mmk: selectedPack.amount_mmk,
          sender_name: cleanName,
          sender_phone: cleanPhone,
          transaction_id: cleanTx,
          receipt_image: receiptImage,
          note: note.trim() || `Package: ${selectedPack.name}`
        },
        uiLanguage
      );
      setSubmittedRequest(created);
      setRequests((prev) => [created, ...prev]);
      prevPendingIdsRef.current.add(created.id);
      setStep(4);
      showToast(
        isMm
          ? 'ငွေလွှဲပြေစာ ပေးပို့ပြီးပါပြီ — Admin အတည်ပြုချက်ကို စောင့်ဆိုင်းပါ။'
          : 'Payment slip submitted for admin approval.',
        'success'
      );
    } catch (err) {
      setSubmitError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <PageHeader
        breadcrumbs={[
          { label: 'QuizClash', to: '/' },
          { label: t('nav.dashboard'), to: '/dashboard' },
          { label: isMm ? 'Coin ဝယ်ယူရန်' : 'Coins' }
        ]}
        title={isMm ? 'Coin Package ရွေးချယ်ဝယ်ယူပါ' : 'Choose your coin package'}
        subtitle={
          isMm
            ? 'Quiz များပိုမိုဖန်တီးနိုင်ရန် စိတ်ကြိုက် Coin Package ကိုရွေးချယ်ပြီး QR ဖြင့် လွယ်ကူစွာဝယ်ယူနိုင်ပါသည်။'
            : 'Generate more quizzes and keep your study flow moving with verified QR top-ups.'
        }
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--bg-surface)] px-4 py-2.5 shadow-xs">
              <CoinEmblem size="sm" />
              <div className="leading-tight">
                <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                  {isMm ? 'လက်ရှိလက်ကျန်' : 'Current balance'}
                </div>
                <div className="mt-0.5 text-[16px] font-extrabold tabular-nums text-[var(--text-primary)]">
                  {formattedLiveCoins} {isMm ? 'coins' : 'coins'}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void loadStoreData()}
              disabled={loading}
              className="btn"
              title={isMm ? 'ပြန်လည်စစ်ဆေးရန်' : 'Refresh packages'}
            >
              <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
              <span>{isMm ? 'ပြန်စစ်ရန်' : 'Refresh'}</span>
            </button>
          </div>
        }
      />

      <div className="dashboard-stack">
        {error && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#FCA5A5]/60 bg-[#FEF2F2] px-4 py-3 text-xs font-medium text-[#B91C1C] dark:border-[#5C2430] dark:bg-[#2A141B] dark:text-[#FCA5A5]"
          >
            <span>{error}</span>
            <button type="button" onClick={() => void loadStoreData()} className="btn btn-sm">
              {isMm ? 'ထပ်ကြိုးစားရန်' : 'Retry'}
            </button>
          </div>
        )}

        {/* REAL DB COIN PACKAGES GRID */}
        {loading ? (
          <SectionCard>
            <div className="flex items-center justify-center gap-2.5 py-14 text-sm text-[var(--text-secondary)]">
              <Loader2 size={18} className="animate-spin" />
              <span>
                {isMm ? 'Coin Package များ ရယူနေပါသည်…' : 'Loading coin packages…'}
              </span>
            </div>
          </SectionCard>
        ) : packs.length === 0 ? (
          <SectionCard>
            <div className="flex flex-col items-center justify-center py-14 text-center">
              <Coins size={34} className="mb-3 text-[var(--primary)] opacity-80" />
              <h2 className="text-base font-bold text-[var(--text-primary)]">
                {isMm ? 'Coin Package မရှိသေးပါ' : 'No coin packages available yet'}
              </h2>
              <p className="mt-1 max-w-md text-xs text-[var(--text-secondary)]">
                {isMm
                  ? 'Admin မှ Coin Package အသစ်များ ထည့်သွင်းပြီးသည်နှင့် ဤနေရာတွင် အလိုအလျောက် ပေါ်လာပါမည်။'
                  : 'Packages created by the administrator will automatically appear here.'}
              </p>
            </div>
          </SectionCard>
        ) : (
          <section
            aria-label="Available coin packages"
            className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4"
          >
            {packs.map((pack) => {
              const isFeatured = Boolean(pack.featured);
              const rate = formatRate(pack.amount_mmk, pack.coins);
              return (
                <article
                  key={pack.id}
                  className={`relative flex flex-col justify-between rounded-3xl bg-[var(--bg-surface)] p-6 transition-all hover:-translate-y-0.5 ${
                    isFeatured
                      ? 'border-2 border-[var(--primary)] shadow-[0_12px_30px_rgba(99,91,255,0.14)]'
                      : 'border border-[var(--border)] shadow-xs'
                  }`}
                >
                  {pack.badge && (
                    <span
                      className={`absolute -top-3 right-4 rounded-full px-3 py-1 text-[10px] font-bold uppercase tracking-wider shadow-xs ${
                        pack.badge_tone === 'dark'
                          ? 'bg-[#161923] text-white dark:bg-[#F2F3FA] dark:text-[#141824]'
                          : 'bg-[var(--primary)] text-white'
                      }`}
                    >
                      {pack.badge}
                    </span>
                  )}

                  <div>
                    <CoinEmblem />

                    <h2 className="mt-4 text-[18px] font-bold tracking-tight text-[var(--text-primary)]">
                      {pack.name}
                    </h2>
                    {pack.subtitle && (
                      <p className="mt-1 min-h-[36px] text-[12.5px] leading-relaxed text-[var(--text-secondary)]">
                        {pack.subtitle}
                      </p>
                    )}

                    <div className="mt-5">
                      <div className="flex items-baseline gap-1.5">
                        <span className="text-[32px] font-extrabold leading-none tabular-nums tracking-tight text-[var(--text-primary)]">
                          {pack.coins.toLocaleString()}
                        </span>
                        <span className="text-[13px] font-medium text-[var(--text-secondary)]">
                          coins
                        </span>
                      </div>

                      <div className="mt-2 text-[17px] font-bold tabular-nums text-[var(--text-primary)]">
                        {pack.amount_mmk.toLocaleString()} MMK
                      </div>
                      <p className="mt-0.5 text-[11.5px] text-[var(--text-secondary)]">
                        {rate} MMK per coin
                      </p>
                    </div>

                    {pack.perks && pack.perks.length > 0 && (
                      <ul className="mt-5 space-y-2 border-t border-[var(--border)] pt-4">
                        {pack.perks.map((perk, idx) => (
                          <li
                            key={idx}
                            className="flex items-start gap-2 text-[12.5px] leading-snug text-[var(--text-secondary)]"
                          >
                            <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[var(--primary)]/12 text-[var(--primary)]">
                              <Check size={10} strokeWidth={3} />
                            </span>
                            <span>{perk}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => openBuyWizard(pack)}
                    className={`mt-6 w-full justify-center ${
                      isFeatured ? 'btn btn-primary' : 'btn'
                    }`}
                  >
                    <span>
                      {isMm
                        ? `${pack.name} ဝယ်ယူမည်`
                        : `Buy ${pack.name.replace(/\s+Pack$/i, '')}`}
                    </span>
                    <ArrowRight size={15} />
                  </button>
                </article>
              );
            })}
          </section>
        )}

        {/* Active Payment Methods Bar */}
        {paymentMethods.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--bg-surface)] px-5 py-3.5 text-xs">
            <div className="flex items-center gap-2 text-[var(--text-secondary)]">
              <ShieldCheck size={16} className="shrink-0 text-[var(--primary)]" />
              <span>
                <strong className="text-[var(--text-primary)]">
                  {isMm ? 'လုံခြုံသော QR ငွေပေးချေမှု:' : 'Manual QR verification:'}
                </strong>{' '}
                {isMm
                  ? 'Package ရွေး → Payment ရွေး → QR Scan ပြီး ငွေလွှဲ → Slip ပုံတင် → Admin အတည်ပြုချက်စောင့်ပါ။'
                  : 'Choose a package, pay with any active QR method, upload your slip screenshot, and wait for admin approval.'}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {paymentMethods.map((m) => (
                <span
                  key={m.id}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--bg-canvas)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-primary)]"
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: m.accent_color || '#3B62D6' }}
                  />
                  {m.name}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* MY PAYMENT REQUESTS & APPROVAL STATUS (REAL DB) */}
        <SectionCard
          title={isMm ? 'ကျွန်ုပ်၏ ငွေလွှဲမှတ်တမ်းများ' : 'My Payment Requests'}
          headerRight={
            hasPendingRequest ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/12 px-3 py-1 text-[11.5px] font-semibold text-amber-600 dark:text-amber-300">
                <Clock size={12} />
                {isMm ? 'Admin အတည်ပြုချက် စောင့်ဆိုင်းနေသည်' : 'Waiting for admin approval'}
              </span>
            ) : undefined
          }
        >
          {requests.length === 0 ? (
            <div className="py-8 text-center text-xs text-[var(--text-secondary)]">
              {isMm
                ? 'ငွေလွှဲပြေစာ တင်သွင်းထားခြင်း မရှိသေးပါ။ အထက်မှ Package တစ်ခုကို ရွေးချယ်ဝယ်ယူနိုင်ပါသည်။'
                : 'No payment slips submitted yet. Choose a coin package above to top up.'}
            </div>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>{isMm ? 'ငွေပေးချေမှု / Tx ID' : 'Method & Tx ID'}</th>
                    <th>{isMm ? 'Coins / ပမာဏ' : 'Coins / Amount'}</th>
                    <th>{isMm ? 'ပြေစာ' : 'Slip'}</th>
                    <th>{isMm ? 'အခြေအနေ' : 'Status'}</th>
                    <th>{isMm ? 'အချိန်' : 'Submitted'}</th>
                  </tr>
                </thead>
                <tbody>
                  {requests.map((req) => (
                    <tr key={req.id}>
                      <td>
                        <div className="font-semibold text-[var(--text-primary)]">
                          {formatProviderLabel(req.provider, paymentMethods)}
                        </div>
                        <div className="font-mono text-xs text-[var(--text-secondary)]">
                          {req.transaction_id}
                        </div>
                      </td>
                      <td>
                        <div className="font-bold text-[var(--primary)]">
                          +{req.coins.toLocaleString()} coins
                        </div>
                        <div className="text-xs text-[var(--text-secondary)]">
                          {req.amount_mmk.toLocaleString()} MMK
                        </div>
                      </td>
                      <td>
                        {req.receipt_image ? (
                          <button
                            type="button"
                            onClick={() => setPreviewSlipUrl(req.receipt_image || null)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--bg-canvas)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--primary)]"
                          >
                            <ImageIcon size={13} />
                            <span>{isMm ? 'ကြည့်ရန်' : 'View'}</span>
                          </button>
                        ) : (
                          <span className="text-xs text-[var(--text-secondary)]">—</span>
                        )}
                      </td>
                      <td>
                        {req.status === 'approved' && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 px-2.5 py-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                            <CheckCircle2 size={12} />
                            {isMm ? 'အတည်ပြုပြီး' : 'Approved'}
                          </span>
                        )}
                        {req.status === 'pending' && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/12 px-2.5 py-1 text-xs font-semibold text-amber-600 dark:text-amber-300">
                            <Clock size={12} />
                            {isMm ? 'စောင့်ဆိုင်းဆဲ' : 'Pending Approval'}
                          </span>
                        )}
                        {req.status === 'rejected' && (
                          <div className="flex flex-col gap-0.5">
                            <span className="inline-flex w-fit items-center gap-1 rounded-full bg-rose-500/12 px-2.5 py-1 text-xs font-semibold text-rose-600 dark:text-rose-400">
                              <XCircle size={12} />
                              {isMm ? 'ငြင်းပယ်ခံရသည်' : 'Rejected'}
                            </span>
                            {req.admin_note && (
                              <span className="text-[11px] text-[var(--text-secondary)]">
                                {req.admin_note}
                              </span>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="text-xs text-[var(--text-secondary)]">
                        {formatDateTime(req.created_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </SectionCard>
      </div>

      {/* STEP-BY-STEP CHECKOUT MODAL */}
      {selectedPack &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="qc-coin-checkout-title"
            onClick={closeBuyWizard}
            className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="flex max-h-[92vh] w-full max-w-[540px] flex-col overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xl"
            >
              {/* Modal Header */}
              <div className="flex items-start justify-between gap-3 border-b border-[var(--border)] px-6 py-4">
                <div>
                  <h2 id="qc-coin-checkout-title" className="text-[18px] font-bold">
                    {selectedPack.name} · {selectedPack.coins.toLocaleString()} coins
                  </h2>
                  <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                    {selectedPack.amount_mmk.toLocaleString()} MMK
                  </p>
                </div>
                <button
                  type="button"
                  onClick={closeBuyWizard}
                  disabled={submitting}
                  aria-label="Close checkout"
                  className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-canvas)] hover:text-[var(--text-primary)]"
                >
                  <X size={17} />
                </button>
              </div>

              {/* 4-Step Indicator */}
              <div className="grid grid-cols-4 gap-1.5 border-b border-[var(--border)] bg-[var(--bg-canvas)] px-5 py-3 text-[11px] font-semibold">
                {(
                  [
                    { num: 1, label: isMm ? '၁. Payment' : '1. Method' },
                    { num: 2, label: isMm ? '၂. QR Scan' : '2. Scan QR' },
                    { num: 3, label: isMm ? '၃. Slip တင်' : '3. Slip' },
                    { num: 4, label: isMm ? '၄. အတည်ပြု' : '4. Approval' }
                  ] as const
                ).map((item) => {
                  const active = step === item.num;
                  const done = step > item.num;
                  return (
                    <div
                      key={item.num}
                      className={`flex items-center justify-center gap-1 rounded-full py-1 text-center transition-colors ${
                        active
                          ? 'bg-[var(--primary)] text-white'
                          : done
                          ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                          : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      {done && <Check size={11} />}
                      <span className="truncate px-1">{item.label}</span>
                    </div>
                  );
                })}
              </div>

              {/* Modal Body */}
              <div className="flex-1 overflow-y-auto px-6 py-5">
                {/* STEP 1: SELECT PAYMENT METHOD */}
                {step === 1 && (
                  <div className="space-y-4">
                    <div>
                      <h3 className="text-[15px] font-bold">
                        {isMm ? 'ငွေပေးချေမှုနည်းလမ်း ရွေးချယ်ပါ' : 'Select payment method'}
                      </h3>
                      <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                        {isMm
                          ? 'သင်ငွေလွှဲလိုသော KBZPay, WavePay စသည့် အကောင့်တစ်ခုကို ရွေးပါ။'
                          : 'Choose which receiving account you want to transfer to.'}
                      </p>
                    </div>

                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      {paymentMethods.map((method) => {
                        const selected = selectedMethod?.id === method.id;
                        return (
                          <button
                            key={method.id}
                            type="button"
                            onClick={() => setSelectedMethodId(method.id)}
                            className={`flex items-center gap-3 rounded-2xl border p-3.5 text-left transition-all ${
                              selected
                                ? 'border-[var(--primary)] bg-[var(--primary)]/8 ring-2 ring-[var(--primary)]/20'
                                : 'border-[var(--border)] bg-[var(--bg-canvas)] hover:border-[var(--primary)]/50'
                            }`}
                          >
                            <span
                              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white shadow-xs"
                              style={{ backgroundColor: method.accent_color || '#3B62D6' }}
                            >
                              <QrCode size={18} />
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-[14px] font-bold">{method.name}</div>
                              <div className="truncate font-mono text-[11.5px] text-[var(--text-secondary)]">
                                {method.account_number}
                              </div>
                            </div>
                            {selected && (
                              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--primary)] text-white">
                                <Check size={12} />
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex items-center justify-end gap-2.5 pt-2">
                      <button type="button" onClick={closeBuyWizard} className="btn">
                        {isMm ? 'ပိတ်မည်' : 'Cancel'}
                      </button>
                      <button
                        type="button"
                        disabled={!selectedMethod}
                        onClick={() => setStep(2)}
                        className="btn btn-primary"
                      >
                        <span>{isMm ? 'ရှေ့ဆက်မည် (QR Scan)' : 'Next: Scan QR'}</span>
                        <ArrowRight size={15} />
                      </button>
                    </div>
                  </div>
                )}

                {/* STEP 2: SCAN QR & TRANSFER */}
                {step === 2 && selectedMethod && (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--border)] bg-[var(--bg-canvas)] px-4 py-3">
                      <div>
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                          {isMm ? 'လွှဲရမည့်ငွေပမာဏ' : 'Exact Transfer Amount'}
                        </div>
                        <div className="text-[20px] font-extrabold tabular-nums text-[var(--primary)]">
                          {selectedPack.amount_mmk.toLocaleString()} MMK
                        </div>
                      </div>
                      <span
                        className="rounded-full px-3 py-1 text-xs font-bold text-white"
                        style={{ backgroundColor: selectedMethod.accent_color || '#3B62D6' }}
                      >
                        {selectedMethod.name}
                      </span>
                    </div>

                    {/* QR Code Box */}
                    <div className="flex flex-col items-center rounded-2xl border border-[var(--border)] bg-[var(--bg-canvas)] p-5 text-center">
                      {selectedMethod.qr_image ? (
                        <div className="rounded-2xl bg-white p-3 shadow-sm">
                          <img
                            src={selectedMethod.qr_image}
                            alt={`${selectedMethod.name} QR Code`}
                            className="h-52 w-52 object-contain"
                          />
                        </div>
                      ) : (
                        <div className="flex h-40 w-40 flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--border)] bg-[var(--bg-surface)] px-3 text-center text-xs text-[var(--text-secondary)]">
                          <QrCode size={32} className="mb-1.5 opacity-60" />
                          <span>
                            {isMm
                              ? 'အောက်ပါအကောင့်နံပါတ်သို့ တိုက်ရိုက်လွှဲပေးပါ'
                              : 'Transfer directly to the account number below'}
                          </span>
                        </div>
                      )}

                      <div className="mt-4 w-full space-y-2 text-left text-xs">
                        <div className="flex items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] px-3.5 py-2.5">
                          <span className="text-[var(--text-secondary)]">
                            {isMm ? 'အကောင့်အမည်' : 'Account Name'}
                          </span>
                          <span className="font-semibold">{selectedMethod.account_name}</span>
                        </div>

                        <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] px-3.5 py-2.5">
                          <span className="text-[var(--text-secondary)]">
                            {isMm ? 'ဖုန်း / အကောင့်နံပါတ်' : 'Account Number'}
                          </span>
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[13px] font-bold">
                              {selectedMethod.account_number}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                void handleCopyAccountNumber(selectedMethod.account_number)
                              }
                              className="inline-flex h-7 items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--bg-canvas)] px-2 text-[11px] font-semibold transition-colors hover:border-[var(--primary)]"
                            >
                              {copiedAccount ? <Check size={12} /> : <Copy size={12} />}
                              <span>{copiedAccount ? 'Copied' : 'Copy'}</span>
                            </button>
                          </div>
                        </div>
                      </div>

                      {selectedMethod.note && (
                        <p className="mt-3 text-xs leading-relaxed text-[var(--text-secondary)]">
                          {selectedMethod.note}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2.5 pt-1">
                      <button type="button" onClick={() => setStep(1)} className="btn">
                        <ArrowLeft size={15} />
                        <span>{isMm ? 'နောက်သို့' : 'Back'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setStep(3)}
                        className="btn btn-primary"
                      >
                        <span>
                          {isMm ? 'ငွေလွှဲပြီးပြီ — Slip တင်မည်' : "I've Paid — Upload Slip"}
                        </span>
                        <ArrowRight size={15} />
                      </button>
                    </div>
                  </div>
                )}

                {/* STEP 3: UPLOAD SLIP SCREENSHOT & SUBMIT */}
                {step === 3 && selectedMethod && (
                  <form onSubmit={(e) => void handleSubmitSlip(e)} className="space-y-4">
                    <div>
                      <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                        {isMm ? 'ငွေလွှဲပြေစာ ပုံ (Slip Screenshot) *' : 'Payment Slip Screenshot *'}
                      </label>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={(e) => void handleSlipFileChange(e)}
                        className="hidden"
                      />

                      {receiptImage ? (
                        <div className="mt-2 flex flex-col items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--bg-canvas)] p-3">
                          <img
                            src={receiptImage}
                            alt="Uploaded payment slip preview"
                            className="max-h-52 rounded-xl object-contain"
                          />
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => fileInputRef.current?.click()}
                              className="btn btn-sm"
                            >
                              <Upload size={13} />
                              <span>{isMm ? 'ပုံပြောင်းမည်' : 'Replace image'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setReceiptImage(null)}
                              className="btn btn-sm text-rose-500"
                            >
                              {isMm ? 'ဖျက်မည်' : 'Remove'}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="mt-2 flex w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[var(--border)] bg-[var(--bg-canvas)] px-4 py-7 text-center transition-colors hover:border-[var(--primary)]"
                        >
                          <Upload size={22} className="text-[var(--primary)]" />
                          <span className="text-[13px] font-semibold">
                            {isMm
                              ? 'Slip Screenshot ပုံရွေးရန် နှိပ်ပါ'
                              : 'Click to upload slip screenshot'}
                          </span>
                          <span className="text-[11.5px] text-[var(--text-secondary)]">
                            PNG, JPG or WebP
                          </span>
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="qc-slip-sender-name"
                          className="block text-xs font-semibold text-[var(--text-secondary)]"
                        >
                          {isMm ? 'ငွေလွှဲသူအမည် *' : 'Sender Name *'}
                        </label>
                        <input
                          id="qc-slip-sender-name"
                          type="text"
                          required
                          value={senderName}
                          onChange={(e) => setSenderName(e.target.value)}
                          placeholder="e.g. Aung Aung"
                          className="mt-1.5 h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--bg-canvas)] px-3 text-sm outline-none focus:border-[var(--primary)]"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="qc-slip-sender-phone"
                          className="block text-xs font-semibold text-[var(--text-secondary)]"
                        >
                          {isMm ? 'ငွေလွှဲသူဖုန်းနံပါတ် *' : 'Sender Phone *'}
                        </label>
                        <input
                          id="qc-slip-sender-phone"
                          type="text"
                          required
                          value={senderPhone}
                          onChange={(e) => setSenderPhone(e.target.value)}
                          placeholder="09-xxxxxxxxx"
                          className="mt-1.5 h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--bg-canvas)] px-3 text-sm outline-none focus:border-[var(--primary)]"
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="qc-slip-tx-id"
                        className="block text-xs font-semibold text-[var(--text-secondary)]"
                      >
                        {isMm ? 'Transaction ID / ငွေလွှဲနံပါတ် *' : 'Transaction ID *'}
                      </label>
                      <input
                        id="qc-slip-tx-id"
                        type="text"
                        required
                        value={transactionId}
                        onChange={(e) => setTransactionId(e.target.value)}
                        placeholder={`e.g. ${selectedMethod.name} Transaction No.`}
                        className="mt-1.5 h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--bg-canvas)] px-3 font-mono text-sm outline-none focus:border-[var(--primary)]"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="qc-slip-note"
                        className="block text-xs font-semibold text-[var(--text-secondary)]"
                      >
                        {isMm ? 'မှတ်ချက် (Optional)' : 'Note (optional)'}
                      </label>
                      <input
                        id="qc-slip-note"
                        type="text"
                        maxLength={255}
                        value={note}
                        onChange={(e) => setNote(e.target.value)}
                        className="mt-1.5 h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--bg-canvas)] px-3 text-sm outline-none focus:border-[var(--primary)]"
                      />
                    </div>

                    {submitError && (
                      <p role="alert" className="text-xs font-medium text-rose-500">
                        {submitError}
                      </p>
                    )}

                    <div className="flex items-center justify-between gap-2.5 pt-2">
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => setStep(2)}
                        className="btn"
                      >
                        <ArrowLeft size={15} />
                        <span>{isMm ? 'နောက်သို့' : 'Back'}</span>
                      </button>
                      <button
                        type="submit"
                        disabled={submitting}
                        className="btn btn-primary"
                      >
                        {submitting && <Loader2 size={15} className="animate-spin" />}
                        <span>
                          {isMm
                            ? 'Admin အတည်ပြုရန် ပေးပို့မည်'
                            : 'Submit for Admin Approval'}
                        </span>
                      </button>
                    </div>
                  </form>
                )}

                {/* STEP 4: WAITING FOR ADMIN APPROVAL */}
                {step === 4 && submittedRequest && (
                  <div className="flex flex-col items-center py-3 text-center">
                    <div className="flex h-14 w-14 items-center justify-center rounded-full bg-amber-500/15 text-amber-500">
                      <Clock size={30} />
                    </div>
                    <h3 className="mt-4 text-[19px] font-bold">
                      {isMm
                        ? 'Admin အတည်ပြုချက် စောင့်ဆိုင်းနေပါသည်'
                        : 'Waiting for Admin Approval'}
                    </h3>
                    <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-[var(--text-secondary)]">
                      {isMm
                        ? `သင်၏ ${selectedPack.amount_mmk.toLocaleString()} MMK ငွေလွှဲပြေစာကို လက်ခံရရှိပြီးပါပြီ။ Admin မှ စစ်ဆေးအတည်ပြုပြီးတာနဲ့ +${selectedPack.coins.toLocaleString()} coins ကို သင့်အကောင့်ထဲ အလိုအလျောက် ပေါင်းထည့်ပေးပါမည်။`
                        : `We received your payment slip. Once an administrator verifies it, +${selectedPack.coins.toLocaleString()} coins will be credited to your balance automatically.`}
                    </p>

                    <div className="mt-5 w-full space-y-2 rounded-2xl border border-[var(--border)] bg-[var(--bg-canvas)] p-4 text-left text-xs">
                      <div className="flex justify-between">
                        <span className="text-[var(--text-secondary)]">
                          {isMm ? 'ငွေပေးချေမှု' : 'Provider'}
                        </span>
                        <span className="font-semibold">
                          {formatProviderLabel(submittedRequest.provider, paymentMethods)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[var(--text-secondary)]">Transaction ID</span>
                        <span className="font-mono font-semibold">
                          {submittedRequest.transaction_id}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[var(--text-secondary)]">
                          {isMm ? 'ရရှိမည့် Coin' : 'Coins'}
                        </span>
                        <span className="font-bold text-[var(--primary)]">
                          +{submittedRequest.coins.toLocaleString()} coins
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[var(--text-secondary)]">
                          {isMm ? 'အခြေအနေ' : 'Status'}
                        </span>
                        <span className="font-semibold text-amber-600 dark:text-amber-300">
                          {isMm ? 'စောင့်ဆိုင်းဆဲ (Pending)' : 'Pending Approval'}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={closeBuyWizard}
                      className="btn btn-primary mt-6 w-full justify-center"
                    >
                      {isMm ? 'ပြီးပါပြီ' : 'Done'}
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* SLIP IMAGE PREVIEW LIGHTBOX */}
      {previewSlipUrl &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            onClick={() => setPreviewSlipUrl(null)}
            className="fixed inset-0 z-[10001] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative max-h-[90vh] max-w-[540px] overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--bg-surface)] p-4 shadow-2xl"
            >
              <button
                type="button"
                onClick={() => setPreviewSlipUrl(null)}
                aria-label="Close slip preview"
                className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full bg-black/50 text-white hover:bg-black/70"
              >
                <X size={16} />
              </button>
              <img
                src={previewSlipUrl}
                alt="Submitted payment slip"
                className="max-h-[80vh] w-full rounded-2xl object-contain"
              />
            </div>
          </div>,
          document.body
        )}
    </>
  );
};

export default CoinStorePage;
