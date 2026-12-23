/* ==========================================================================
   QuizClash TypeScript Domain & Backend API Models
   Matches docs/Frontend_API_Guide.md (/api/v1/*)
   ========================================================================== */

export type ThemeMode = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';
export type AppLanguage = 'en' | 'mm';
export type ExportFormat = 'pdf' | 'word';
export type ExportKind = 'questions' | 'answers';

/* --------------------------------------------------------------------------
   Backend API Schemas (/api/v1/*)
   -------------------------------------------------------------------------- */

export interface ApiMessage {
  message: string;
}

export interface RegisterPendingResponse {
  message: string;
  email: string;
  display_name: string;
  verification_required: boolean;
}

export type AccountRestrictionStatus = 'suspended' | 'banned' | 'disabled';

export interface AccountRestrictionInfo {
  status: AccountRestrictionStatus | string;
  reason: string;
  days?: number | null;
  remaining_days?: number | null;
  suspended_until?: string | null;
}

export interface UserProfile {
  id: number;
  email: string;
  display_name: string;
  avatar_url?: string | null;
  role: 'user' | 'admin';
  is_active: boolean;
  account_status?: 'active' | 'suspended' | 'banned' | string;
  restriction_reason?: string | null;
  restriction_days?: number | null;
  suspended_until?: string | null;
  restricted_at?: string | null;
  coins?: number;
  email_verified_at: string | null; // ISO datetime
  created_at?: string | null;
  has_password?: boolean;
  oauth_providers?: string[];
}

export interface ApiOAuthProvidersResponse {
  providers: string[];
}

export type ChoiceLetter = 'a' | 'b' | 'c' | 'd';

export interface ApiChoice {
  id: ChoiceLetter | string;
  text: string;
  position: number; // 0-3
  is_correct?: boolean;
}

export interface ApiChoicePreview extends ApiChoice {
  is_correct: boolean;
}

export interface ApiQuestion {
  id: string; // e.g. 'q_1'
  prompt: string;
  position: number;
  explanation?: string | null;
  choices: ApiChoice[];
}

export interface ApiQuestionPreview {
  id: string;
  prompt: string;
  position: number;
  explanation: string | null;
  choices: ApiChoicePreview[];
}

export interface ApiQuizSummary {
  id: string;
  title: string;
  category: string | null;
  source_filename: string | null;
  question_count: number;
  last_score: number | null;
  updated_at: string;
}

export interface ApiQuizResponse {
  id: string; // e.g. 'quiz_12'
  title: string;
  category: string | null;
  source_type: 'csv' | 'txt' | 'pdf' | 'docx' | 'structured' | 'llm' | string;
  source_filename: string | null;
  status: string;
  created_at: string;
  updated_at: string;
  questions: ApiQuestion[];
}

export interface ApiQuizPreviewResponse extends Omit<ApiQuizResponse, 'questions'> {
  questions: ApiQuestionPreview[];
}

export interface ApiQuizUpdatePayload {
  title?: string;
  category?: string | null;
  questions?: {
    prompt: string;
    position: number;
    explanation?: string | null;
    choices: { text: string; position: number; is_correct: boolean }[];
  }[];
}

export interface ApiAnswerSubmission {
  question_id: string;
  choice_id: string;
}

export interface ApiAttemptSummary {
  id: string; // e.g. 'att_5'
  quiz_id: string;
  quiz_title: string;
  score: number;
  total_questions: number;
  percentage: number;
  duration_seconds: number | null;
  completed_at: string;
}

export interface ApiQuestionResult {
  question_id: string;
  question_prompt: string;
  selected_choice_id: string;
  selected_choice_text: string;
  correct_choice_id: string;
  correct_choice_text: string;
  explanation: string | null;
  is_correct: boolean;
}

export interface ApiAttemptResponse extends ApiAttemptSummary {
  questions: ApiQuestionResult[];
}

export interface ApiUserSettings {
  display_name: string;
  email: string;
  theme: ThemeMode;
  ui_language: AppLanguage;
  default_questions: 5 | 10 | 15 | 20 | number;
  difficulty: 'Mixed' | 'Foundational' | 'Advanced' | string;
  quiz_language: string;
  avatar_url?: string | null;
  shuffle_questions: boolean;
  show_explanations: boolean;
  study_reminders: boolean;
  weekly_summary: boolean;
}

export interface ApiAccountReset {
  message?: string;
  deleted_quizzes?: number;
  deleted_attempts?: number;
  deleted_rooms?: number;
  [key: string]: unknown;
}

export interface ApiLivePlayer {
  id: string;
  name: string;
  avatar_url?: string | null;
  status: 'Waiting' | 'Ready' | 'Answered' | string;
  correct: number;
  total: number;
  points: number;
}

export type ApiLiveRoomStatus = 'lobby' | 'active' | 'finished' | 'closed';

export interface ApiLiveGameState {
  pin: string;
  quiz_id: string;
  timer_seconds: number;
  round: number;
  total_rounds: number;
  status: ApiLiveRoomStatus;
  players: ApiLivePlayer[];
}

export interface ApiLiveQuestion {
  id: string;
  prompt: string;
  position: number;
  choices: ApiChoice[];
}

export interface ApiLiveJoinResponse extends ApiLiveGameState {
  player_id: string;
}

export interface ApiLiveNextResponse extends ApiLiveGameState {
  current_question: ApiLiveQuestion | null;
}

export interface ApiLiveAnswerResult {
  is_correct: boolean;
  correct_choice_id: string;
  points_earned: number;
  total_points: number;
  round: number;
}

export interface ApiLiveHistoryPlayer {
  name: string;
  correct: number;
  total: number;
  points: number;
  is_me: boolean;
}

export interface ApiLiveRoomHistoryItem {
  id: string;
  pin: string;
  quiz_id: string;
  quiz_title: string;
  timer_seconds: number;
  total_rounds: number;
  status: string;
  role: 'host' | 'player' | string;
  player_count: number;
  winner_name: string | null;
  winner_points: number;
  my_points: number | null;
  my_correct: number | null;
  my_total: number | null;
  my_rank: number | null;
  players: ApiLiveHistoryPlayer[];
  created_at: string;
  finished_at: string | null;
}

export type ApiLiveWsEvent =
  | { type: 'pong' }
  | {
      type: 'room_state';
      state: ApiLiveGameState;
      player_id?: string;
      question?: ApiLiveQuestion | null;
    }
  | { type: 'joined'; state: ApiLiveGameState; player_id: string }
  | { type: 'player_joined'; state: ApiLiveGameState; player: ApiLivePlayer }
  | { type: 'player_left'; state: ApiLiveGameState; player_id: string }
  | { type: 'player_ready'; state: ApiLiveGameState; player_id: string }
  | {
      type: 'question';
      state: ApiLiveGameState;
      round: number;
      total_rounds: number;
      timer_seconds: number;
      question: ApiLiveQuestion;
    }
  | ({ type: 'answer_result'; state?: ApiLiveGameState } & ApiLiveAnswerResult)
  | { type: 'leaderboard'; state: ApiLiveGameState }
  | {
      type: 'round_ended';
      state: ApiLiveGameState;
      round: number;
      correct_choice_id: string;
    }
  | { type: 'game_finished'; state: ApiLiveGameState }
  | { type: 'room_closed'; pin: string }
  | { type: 'error'; code: string; message: string };

export interface ApiAdminQuizSummary {
  id: string;
  title: string;
  owner_id: number | null;
  owner_email: string | null;
  source_type: string;
  status: string;
  question_count: number;
  created_at: string;
}

export interface ApiAdminStats {
  total_users: number;
  active_users: number;
  verified_users: number;
  admin_users: number;
  suspended_users?: number;
  banned_users?: number;
  total_quizzes: number;
  total_attempts: number;
}

export interface ApiCreditPack {
  id: string;
  db_id?: number | null;
  name: string;
  subtitle: string;
  coins: number;
  amount_mmk: number;
  price_label: string;
  badge?: string | null;
  badge_tone?: CoinBadgeTone | string;
  featured?: boolean;
  perks?: string[];
}

export interface ApiCreditPaymentMethod {
  id: string;
  name: string;
  account_name: string;
  account_number: string;
  qr_image?: string | null;
  note?: string;
  accent_color?: string;
}

export interface ApiCreditTransaction {
  id: number;
  amount: number;
  balance_after: number;
  kind: string;
  description: string;
  created_at?: string | null;
}

export interface ApiCreditsOverview {
  coins: number;
  monthly_bonus_amount: number;
  monthly_bonus_available: boolean;
  next_monthly_bonus_at?: string | null;
  mmk_per_coin: number;
  payment_methods: ApiCreditPaymentMethod[];
  packs: ApiCreditPack[];
  transactions: ApiCreditTransaction[];
}

export interface ApiPaymentRequestCreate {
  provider: string;
  coins: number;
  amount_mmk: number;
  sender_name: string;
  sender_phone: string;
  transaction_id: string;
  receipt_image?: string | null;
  note?: string | null;
}

export type PaymentRequestStatus = 'pending' | 'approved' | 'rejected';

export interface ApiAdminPaymentRequest {
  id: number;
  user_id: number;
  user_email?: string | null;
  user_display_name?: string | null;
  provider: string;
  coins: number;
  amount_mmk: number;
  sender_name: string;
  sender_phone: string;
  transaction_id: string;
  receipt_image?: string | null;
  note?: string | null;
  status: PaymentRequestStatus;
  admin_note?: string | null;
  reviewed_by?: number | null;
  reviewed_at?: string | null;
  created_at?: string | null;
}

export interface ApiAdminDailyMetric {
  date: string;
  revenue_mmk: number;
  quizzes_created: number;
  users_joined: number;
}

export interface ApiAdminMonthlyMetric {
  month: string;
  revenue_mmk: number;
  coins_credited: number;
  coins_spent: number;
  quizzes_created: number;
  users_joined: number;
}

export interface ApiAdminPackageBreakdown {
  slug: string;
  name: string;
  coins: number;
  price_mmk: number;
  orders: number;
  revenue_mmk: number;
  percent: number;
}

export interface ApiAdminAnalytics {
  approved_revenue_mmk: number;
  approved_payments_count: number;
  pending_payments_count: number;
  rejected_payments_count: number;
  total_coins_credited: number;
  total_coins_spent: number;
  active_packages_count: number;
  total_packages_count: number;
  daily_series: ApiAdminDailyMetric[];
  monthly_series: ApiAdminMonthlyMetric[];
  package_breakdown: ApiAdminPackageBreakdown[];
}

export type CoinBadgeTone = 'none' | 'primary' | 'dark';

export interface ApiAdminCoinPackage {
  id: number;
  slug: string;
  name: string;
  subtitle: string;
  coins: number;
  price_mmk: number;
  badge: string;
  badge_tone: CoinBadgeTone;
  featured: boolean;
  perks: string[];
  is_active: boolean;
  sort_order: number;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface ApiAdminCoinPackageCreate {
  name: string;
  subtitle?: string;
  coins: number;
  price_mmk: number;
  badge?: string;
  badge_tone?: CoinBadgeTone;
  featured?: boolean;
  perks?: string[];
  is_active?: boolean;
}

export interface ApiAdminCoinPackageUpdate {
  name?: string;
  subtitle?: string;
  coins?: number;
  price_mmk?: number;
  badge?: string;
  badge_tone?: CoinBadgeTone;
  featured?: boolean;
  perks?: string[];
  is_active?: boolean;
  sort_order?: number;
}

export interface ApiAdminPaymentMethod {
  id: number;
  provider_key: string;
  name: string;
  account_name: string;
  account_number: string;
  qr_image?: string | null;
  note: string;
  accent_color: string;
  is_active: boolean;
  sort_order: number;
  updated_at?: string | null;
}

export interface ApiAdminPaymentMethodUpdate {
  name?: string;
  account_name?: string;
  account_number?: string;
  qr_image?: string | null;
  note?: string;
  accent_color?: string;
  is_active?: boolean;
}

export interface ApiAdminSystemConfig {
  environment: string;
  app_base_url: string;
  max_upload_size_mb: number;
  allowed_file_types: string[];
  default_questions_per_quiz: number;
  min_definitions_for_generation: number;
  pdf_font_name: string;
  llm_configured: boolean;
  llm_model: string;
  llm_max_tokens: number;
  llm_max_input_chars: number;
  llm_timeout_seconds: number;
  llm_max_keywords: number;
  rate_limit_llm_max_requests: number;
  rate_limit_llm_window_seconds: number;
  access_token_expire_minutes: number;
  refresh_token_expire_days: number;
  email_token_expire_hours: number;
  password_reset_expire_hours: number;
  cookie_secure: boolean;
  cookie_samesite: string;
  rate_limit_auth_max_requests: number;
  rate_limit_auth_window_seconds: number;
  email_provider: string;
  email_from_name: string;
  email_from_address: string;
  smtp_host?: string | null;
  smtp_port: number;
  smtp_use_tls: boolean;
}

/* --------------------------------------------------------------------------
   Frontend Workspace Models
   -------------------------------------------------------------------------- */

export interface QuestionItem {
  id?: string;
  prompt: string;
  choices: [string, string, string, string] | string[];
  answer: number; // 0 | 1 | 2 | 3
  explanation?: string;
}

export interface QuizItem {
  id: string;
  backendId?: string;
  title: string;
  sidebarTitle: string;
  category: string;
  source: string;
  updated: string;
  lastScore: number;
  questionCount?: number;
  questionsLoaded?: boolean;
  questions: QuestionItem[];
}

export interface MissedQuestionItem {
  number: number;
  prompt: string;
  yourAnswer: string;
  correctAnswer: string;
  explanation: string;
}

export interface AttemptRecord {
  id: string;
  backendId?: string;
  quizId: string;
  quizTitle: string;
  dateLabel: string;
  scorePct: number;
  correct: number;
  total: number;
  duration: string;
  deltaPts: string;
  detailsLoaded?: boolean;
  missed: MissedQuestionItem[];
  questionResults?: ApiQuestionResult[];
}

export interface LivePlayer {
  id?: string;
  name: string;
  avatar_url?: string | null;
  status: string;
  correct: number;
  total: number;
  points: number;
}

export type LiveRoomStatus = 'idle' | 'hosting' | 'joined';

export interface LiveGameState {
  status: LiveRoomStatus;
  backendStatus?: ApiLiveRoomStatus;
  isLiveBackend?: boolean;
  pin: string;
  quizId: string;
  timerSeconds: number;
  round: number;
  totalRounds?: number;
  players: LivePlayer[];
  joinedPlayerName?: string;
  playerId?: string;
  currentQuestion?: ApiLiveQuestion | null;
  selectedChoiceId?: string | null;
  lastAnswerResult?: ApiLiveAnswerResult | null;
  lastRoundCorrectChoiceId?: string | null;
}

export interface UserSettings {
  tab: 'Profile' | 'Quiz defaults' | 'Notifications' | 'Privacy & account';
  displayName: string;
  email: string;
  avatarUrl?: string | null;
  defaultQuestions: number;
  difficulty: string;
  language: string;
  shuffleQuestions: boolean;
  showExplanations: boolean;
  studyReminders: boolean;
  weeklySummary: boolean;
}
