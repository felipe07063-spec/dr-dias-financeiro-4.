"use client";

import React, {
  FormEvent,
  ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  LayoutDashboard,
  ArrowDownRight,
  ArrowLeftRight,
  CalendarClock,
  BarChart3,
  MessageSquareText,
  Users,
  Settings,
  Car,
  Target,
  Sun,
  Moon,
  Copy,
  Check,
  Mic,
  MicOff,
  Send,
  Trash2,
  Pencil,
  CheckCircle2,
  AlertTriangle,
  Fuel,
  Wrench,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import { AdvisorMessage, AdvisorToolAction } from "@/lib/financial-advisor";

type Tx = {
  id: string;
  description: string;
  amount: number;
  kind: "income" | "expense";
  category: string;
  created_at: string;
  created_by?: string;
};

type FutureBill = {
  id: string;
  description: string;
  amount: number;
  category: string;
  due_date: string;
  paid: boolean;
  paid_at: string | null;
  transaction_id: string | null;
  installment_number?: number | null;
  installment_total?: number | null;
  installment_group_id?: string | null;
  is_recurring?: boolean | null;
};

type WalletMember = {
  user_id: string;
  phone?: string | null;
  role?: string | null;
};

type WalletInfo = {
  id: string;
  invite_code?: string;
  name?: string;
  expense_limit?: number;
  income_target?: number;
  bill_alert_days?: number;
  show_agent_banner?: boolean;
};

type CategoryLimit = {
  id: string;
  category: string;
  monthly_limit: number;
};

type SavingsGoal = {
  id: string;
  title: string;
  horizon: "short" | "medium" | "long";
  target_amount: number;
  current_amount: number;
  deadline: string | null;
};

type VehicleInfo = {
  id?: string;
  wallet_id?: string;
  name: string;
  year: number;
  engine: string;
  current_odometer: number;
  plate?: string | null;
};

type VehicleLog = {
  id: string;
  transaction_id?: string | null;
  log_type: "fuel" | "maintenance" | "document";
  description: string;
  amount: number;
  odometer_km?: number | null;
  fuel_type?: "gasoline" | "ethanol" | null;
  price_per_liter?: number | null;
  liters?: number | null;
  next_due_km?: number | null;
  next_due_date?: string | null;
  created_at: string;
};

type Profile = {
  id: string;
  email?: string;
};

type ViewId =
  | "home"
  | "expenses"
  | "transactions"
  | "bills"
  | "vehicle"
  | "goals"
  | "history"
  | "assistant"
  | "family"
  | "settings";

type AppSettings = {
  walletDisplayName: string;
  expenseLimit: number;
  incomeTarget: number;
  billAlertDays: number;
  showAgentBanner: boolean;
};

type MaintenanceStatus = "ok" | "warning" | "overdue";

interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const DEFAULT_SETTINGS: AppSettings = {
  walletDisplayName: "Carteira da família",
  expenseLimit: 3000,
  incomeTarget: 5000,
  billAlertDays: 5,
  showAgentBanner: true,
};

const DEFAULT_VEHICLE: VehicleInfo = {
  name: "VW Gol G4 1.0 Titan/Trend",
  year: 2008,
  engine: "EA111 1.0 8V Flex",
  current_odometer: 0,
  plate: "",
};

const THEME_STORAGE_KEY = "dr_dias_theme_v1";
const FAMILY_FALLBACK_CODE = "dias123";

const money = (n: number) =>
  Number(n || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const parseBRLAmount = (raw: string): number => {
  const cleaned = raw
    .trim()
    .replace(/R\$/gi, "")
    .replace(/\s+/g, "")
    .replace(/\./g, "")
    .replace(",", ".");
  const value = Number(cleaned);
  return Number.isFinite(value) ? value : NaN;
};

const parseFlexibleAmount = (raw: number | string | undefined): number => {
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : NaN;
  if (typeof raw === "string") return parseBRLAmount(raw);
  return NaN;
};

const normalizeGoalHorizon = (raw?: string): "short" | "medium" | "long" => {
  const normalized = (raw || "").trim().toLowerCase();
  if (normalized === "medium" || normalized === "médio" || normalized === "medio") {
    return "medium";
  }
  if (normalized === "long" || normalized === "longo") {
    return "long";
  }
  return "short";
};

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
};

const monthNow = today().slice(0, 7);

const toLocalYearMonth = (isoDate: string): string => {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return isoDate.slice(0, 7);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};

const formatDateBR = (isoOrYmd: string): string => {
  if (!isoOrYmd) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(isoOrYmd)) {
    const [y, m, d] = isoOrYmd.split("-");
    return `${d}/${m}/${y}`;
  }
  const dt = new Date(isoOrYmd);
  if (Number.isNaN(dt.getTime())) return isoOrYmd;
  return dt.toLocaleDateString("pt-BR");
};

const daysUntilDate = (yyyyMmDd: string): number => {
  const [y, m, d] = yyyyMmDd.split("-").map(Number);
  if (!y || !m || !d) return 0;
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const target = new Date(y, m - 1, d).getTime();
  return Math.round((target - startOfToday) / (1000 * 60 * 60 * 24));
};

const addMonthsToDate = (baseDateStr: string, monthsToAdd: number): string => {
  const [year, month, day] = baseDateStr.split("-").map(Number);
  if (!year || !month || !day || !Number.isFinite(monthsToAdd)) return baseDateStr;

  const targetMonth = new Date(year, month - 1 + Math.trunc(monthsToAdd), 1);
  const lastDay = new Date(
    targetMonth.getFullYear(),
    targetMonth.getMonth() + 1,
    0
  ).getDate();
  const safeDay = Math.min(day, lastDay);

  return `${targetMonth.getFullYear()}-${String(targetMonth.getMonth() + 1).padStart(2, "0")}-${String(
    safeDay
  ).padStart(2, "0")}`;
};

const getMaintenanceAlert = ({
  currentKm,
  nextDueKm,
  nextDueDate,
}: {
  currentKm: number;
  nextDueKm?: number | null;
  nextDueDate?: string | null;
}): { status: MaintenanceStatus; label: string } => {
  const kmLeft = nextDueKm && currentKm > 0 ? nextDueKm - currentKm : null;
  const daysLeft = nextDueDate ? daysUntilDate(nextDueDate) : null;

  if ((kmLeft !== null && kmLeft <= 0) || (daysLeft !== null && daysLeft < 0)) {
    const reason =
      kmLeft !== null && kmLeft <= 0
        ? `Passou ${Math.abs(kmLeft).toLocaleString("pt-BR")} km do prazo`
        : `Venceu há ${Math.abs(daysLeft!)} dia(s)`;
    return { status: "overdue", label: `Troca vencida · ${reason}` };
  }

  if ((kmLeft !== null && kmLeft <= 1000) || (daysLeft !== null && daysLeft <= 15)) {
    const parts: string[] = [];
    if (kmLeft !== null) parts.push(`faltam ${kmLeft.toLocaleString("pt-BR")} km`);
    if (daysLeft !== null) parts.push(`faltam ${daysLeft} dia(s)`);
    return { status: "warning", label: `Atenção · ${parts.join(" ou ")}` };
  }

  const okParts: string[] = [];
  if (kmLeft !== null) okParts.push(`${kmLeft.toLocaleString("pt-BR")} km restantes`);
  if (daysLeft !== null) okParts.push(`${daysLeft} dias`);
  return {
    status: "ok",
    label: okParts.length > 0 ? `Em dia · ${okParts.join(" · ")}` : "Em dia",
  };
};

const categories = [
  "Alimentação",
  "Moradia",
  "Transporte",
  "Combustível",
  "Veículo",
  "Saúde",
  "Lazer",
  "Salário",
  "Contas",
  "Educação",
  "Restaurantes",
  "Compras",
  "Pets",
  "Cartão de crédito",
  "Investimentos",
  "Outros",
];

const navItems: {
  id: ViewId;
  label: string;
  Icon: React.ComponentType<{ size?: number }>;
}[] = [
  { id: "home", label: "Visão geral", Icon: LayoutDashboard },
  { id: "expenses", label: "Despesas", Icon: ArrowDownRight },
  { id: "transactions", label: "Lançamentos", Icon: ArrowLeftRight },
  { id: "bills", label: "Contas a pagar", Icon: CalendarClock },
  { id: "vehicle", label: "Gol G4", Icon: Car },
  { id: "goals", label: "Metas", Icon: Target },
  { id: "history", label: "Histórico", Icon: BarChart3 },
  { id: "assistant", label: "Consultor", Icon: MessageSquareText },
  { id: "family", label: "Família", Icon: Users },
  { id: "settings", label: "Ajustes", Icon: Settings },
];

const quickPrompts = [
  "Onde estou gastando demais este mês?",
  "Quanto posso investir por mês hoje?",
  "Curto vs. longo prazo: como organizar?",
  "Como está o Gol G4 e minhas contas futuras?",
];

function StatCard({
  label,
  value,
  detail,
  tone = "",
}: {
  label: string;
  value: string;
  detail: string;
  tone?: string;
}) {
  return (
    <div className="stat-card">
      <div className="stat-top">
        <span>{label}</span>
      </div>
      <div className={`stat-value ${tone}`}>{value}</div>
      <div className="stat-detail">{detail}</div>
    </div>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <div className="empty-state">{children}</div>;
}

export default function Home() {
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [copiedCode, setCopiedCode] = useState(false);

  const [sessionUser, setSessionUser] = useState<Profile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authMode, setAuthMode] = useState<"login" | "signup">("login");

  const [walletId, setWalletId] = useState("");
  const [walletMeta, setWalletMeta] = useState<WalletInfo | null>(null);
  const [members, setMembers] = useState<WalletMember[]>([]);
  const [inviteCode, setInviteCode] = useState("");

  const [transactions, setTransactions] = useState<Tx[]>([]);
  const [futureBills, setFutureBills] = useState<FutureBill[]>([]);
  const [categoryLimits, setCategoryLimits] = useState<CategoryLimit[]>([]);
  const [goals, setGoals] = useState<SavingsGoal[]>([]);
  const [vehicle, setVehicle] = useState<VehicleInfo>(DEFAULT_VEHICLE);
  const [vehicleLogs, setVehicleLogs] = useState<VehicleLog[]>([]);

  const [activeView, setActiveView] = useState<ViewId>("home");

  // Lançamento financeiro
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [kind, setKind] = useState<"expense" | "income">("expense");
  const [category, setCategory] = useState("Alimentação");
  const [filter, setFilter] = useState<"all" | "income" | "expense">("all");

  // Contas futuras + parcelamento + recorrência
  const [billDescription, setBillDescription] = useState("");
  const [billAmount, setBillAmount] = useState("");
  const [billCategory, setBillCategory] = useState("Contas");
  const [billDueDate, setBillDueDate] = useState(today());
  const [billInstallments, setBillInstallments] = useState("1");
  const [billIsTotalAmount, setBillIsTotalAmount] = useState(true);
  const [billRecurring, setBillRecurring] = useState(false);

  // Limite por categoria
  const [limitCategory, setLimitCategory] = useState("Restaurantes");
  const [limitValue, setLimitValue] = useState("");

  // Metas (curto, médio, longo prazo)
  const [goalTitle, setGoalTitle] = useState("");
  const [goalHorizon, setGoalHorizon] = useState<"short" | "medium" | "long">("short");
  const [goalTarget, setGoalTarget] = useState("");
  const [goalInitial, setGoalInitial] = useState("0");
  const [goalDeadline, setGoalDeadline] = useState("");
  const [goalDepositInputs, setGoalDepositInputs] = useState<Record<string, string>>({});

  // Gol G4 1.0 EA111
  const [odometerInput, setOdometerInput] = useState("");
  const [plateInput, setPlateInput] = useState("");
  const [fuelAmount, setFuelAmount] = useState("");
  const [fuelPricePerLiter, setFuelPricePerLiter] = useState("5,89");
  const [ethanolPricePerLiter, setEthanolPricePerLiter] = useState("4,09");
  const [fuelType, setFuelType] = useState<"gasoline" | "ethanol">("gasoline");
  const [fuelOdometer, setFuelOdometer] = useState("");

  const [maintDesc, setMaintDesc] = useState("Troca de óleo e filtro (EA111)");
  const [maintAmount, setMaintAmount] = useState("");
  const [maintOdometer, setMaintOdometer] = useState("");
  const [maintKmInterval, setMaintKmInterval] = useState("5000");
  const [maintMonthsInterval, setMaintMonthsInterval] = useState("6");

  // Histórico e Chat IA Viva
  const [selectedMonth, setSelectedMonth] = useState(monthNow);
  const [message, setMessage] = useState("");
  const [assistantLoading, setAssistantLoading] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const [chatHistory, setChatHistory] = useState<AdvisorMessage[]>([
    {
      role: "assistant",
      text: "Oi! Já estou acompanhando seus lançamentos, metas e o Gol G4. Pode me perguntar onde cortar gastos, o que investir no curto ou longo prazo, ou pedir para eu lançar um gasto ou abastecimento.",
    },
  ]);

  // Configurações da carteira + telefone do membro
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [walletNameInput, setWalletNameInput] = useState(DEFAULT_SETTINGS.walletDisplayName);
  const [walletCodeInput, setWalletCodeInput] = useState(FAMILY_FALLBACK_CODE);
  const [expenseLimitInput, setExpenseLimitInput] = useState("3.000,00");
  const [incomeTargetInput, setIncomeTargetInput] = useState("5.000,00");
  const [billAlertDaysInput, setBillAlertDaysInput] = useState("5");
  const [showAgentBannerInput, setShowAgentBannerInput] = useState(true);
  const [myPhoneInput, setMyPhoneInput] = useState("");

  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  const activeFamilyCode = useMemo(() => {
    const raw = walletMeta?.invite_code?.trim();
    return raw && raw.length > 0 ? raw : FAMILY_FALLBACK_CODE;
  }, [walletMeta?.invite_code]);

  // Carrega tema salvo e limpa microfone ao desmontar
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === "dark" || saved === "light") {
        setTheme(saved);
        document.documentElement.setAttribute("data-theme", saved);
      } else {
        document.documentElement.setAttribute("data-theme", "light");
      }
    } catch {
      // ignora erro de leitura
    }

    return () => {
      recognitionRef.current?.stop();
    };
  }, []);

  const toggleTheme = useCallback(
    (next?: "light" | "dark") => {
      const resolved = next ?? (theme === "light" ? "dark" : "light");
      setTheme(resolved);
      document.documentElement.setAttribute("data-theme", resolved);
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, resolved);
      } catch {
        // ignora erro de armazenamento
      }
    },
    [theme]
  );

  const copyFamilyCode = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(activeFamilyCode);
      setCopiedCode(true);
      setNotice(`Código da família (${activeFamilyCode}) copiado.`);
      window.setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      setNotice(`Código da família: ${activeFamilyCode}`);
    }
  }, [activeFamilyCode]);

  // Auth listener
  useEffect(() => {
    if (!supabase) {
      setAuthReady(true);
      return;
    }

    supabase.auth.getSession().then(({ data }) => {
      setSessionUser(
        data.session?.user
          ? { id: data.session.user.id, email: data.session.user.email }
          : null
      );
      setAuthReady(true);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setSessionUser(
        session?.user
          ? { id: session.user.id, email: session.user.email }
          : null
      );
    });

    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatHistory, assistantLoading]);

  const loadAllWalletData = useCallback(
    async (id: string, userId?: string) => {
      if (!supabase) return;

      const [
        walletRes,
        membersRes,
        txRes,
        billsRes,
        limitsRes,
        goalsRes,
        vehicleRes,
        logsRes,
      ] = await Promise.all([
        supabase.from("wallets").select("*").eq("id", id).maybeSingle(),
        supabase.from("wallet_members").select("user_id, phone, role").eq("wallet_id", id),
        supabase
          .from("transactions")
          .select("*")
          .eq("wallet_id", id)
          .order("created_at", { ascending: false }),
        supabase
          .from("future_bills")
          .select("*")
          .eq("wallet_id", id)
          .order("due_date", { ascending: true }),
        supabase.from("category_limits").select("*").eq("wallet_id", id),
        supabase
          .from("savings_goals")
          .select("*")
          .eq("wallet_id", id)
          .order("created_at", { ascending: false }),
        supabase.from("vehicles").select("*").eq("wallet_id", id).maybeSingle(),
        supabase
          .from("vehicle_logs")
          .select("*")
          .eq("wallet_id", id)
          .order("created_at", { ascending: false }),
      ]);

      if (walletRes.data) {
        const w = walletRes.data as WalletInfo;
        setWalletMeta(w);
        const expLim = Number(w.expense_limit) > 0 ? Number(w.expense_limit) : 3000;
        const incTgt = Number(w.income_target) > 0 ? Number(w.income_target) : 5000;
        const alertDays =
          typeof w.bill_alert_days === "number" && w.bill_alert_days >= 0
            ? w.bill_alert_days
            : 5;
        const showBanner =
          typeof w.show_agent_banner === "boolean" ? w.show_agent_banner : true;
        const displayName = w.name?.trim() || DEFAULT_SETTINGS.walletDisplayName;

        const nextSettings: AppSettings = {
          walletDisplayName: displayName,
          expenseLimit: expLim,
          incomeTarget: incTgt,
          billAlertDays: alertDays,
          showAgentBanner: showBanner,
        };
        setSettings(nextSettings);
        setWalletNameInput(displayName);
        setWalletCodeInput(w.invite_code?.trim() || FAMILY_FALLBACK_CODE);
        setExpenseLimitInput(expLim.toLocaleString("pt-BR", { minimumFractionDigits: 2 }));
        setIncomeTargetInput(incTgt.toLocaleString("pt-BR", { minimumFractionDigits: 2 }));
        setBillAlertDaysInput(String(alertDays));
        setShowAgentBannerInput(showBanner);
      } else {
        setWalletMeta({ id, invite_code: FAMILY_FALLBACK_CODE });
        setWalletCodeInput(FAMILY_FALLBACK_CODE);
      }

      if (membersRes.data) {
        const mList = membersRes.data as WalletMember[];
        setMembers(mList);
        const mine = mList.find((m) => m.user_id === userId);
        if (mine?.phone) setMyPhoneInput(mine.phone);
      }

      if (!txRes.error) setTransactions((txRes.data || []) as Tx[]);
      if (!billsRes.error) setFutureBills((billsRes.data || []) as FutureBill[]);
      if (!limitsRes.error) setCategoryLimits((limitsRes.data || []) as CategoryLimit[]);
      if (!goalsRes.error) setGoals((goalsRes.data || []) as SavingsGoal[]);

      if (vehicleRes.data) {
        const v = vehicleRes.data as VehicleInfo;
        setVehicle(v);
        setOdometerInput(String(v.current_odometer || 0));
        setFuelOdometer(String(v.current_odometer || ""));
        setMaintOdometer(String(v.current_odometer || ""));
        setPlateInput(v.plate || "");
      } else {
        setVehicle(DEFAULT_VEHICLE);
      }

      if (!logsRes.error) {
        setVehicleLogs((logsRes.data || []) as VehicleLog[]);
      }
    },
    []
  );

  const loadWallet = useCallback(async () => {
    if (!supabase || !sessionUser) return;
    const { data: memberships, error } = await supabase
      .from("wallet_members")
      .select("wallet_id")
      .eq("user_id", sessionUser.id)
      .limit(1);

    if (error) {
      setNotice(error.message);
      return;
    }

    if (!memberships?.length) {
      setWalletId("");
      setWalletMeta(null);
      return;
    }

    const id = memberships[0].wallet_id as string;
    setWalletId(id);
    await loadAllWalletData(id, sessionUser.id);
  }, [sessionUser, loadAllWalletData]);

  useEffect(() => {
    if (sessionUser && supabase) {
      void loadWallet();
    }
  }, [sessionUser, loadWallet]);

  // Auth & Carteira
  async function authSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setNotice("");

    if (!supabase) {
      setNotice("Configure o Supabase seguindo o arquivo LEIA-ME.md.");
      setBusy(false);
      return;
    }

    const result =
      authMode === "signup"
        ? await supabase.auth.signUp({ email, password })
        : await supabase.auth.signInWithPassword({ email, password });

    if (result.error) {
      setNotice(result.error.message);
    } else if (authMode === "signup") {
      setNotice("Cadastro enviado. Confirme seu e-mail se solicitado.");
    }
    setBusy(false);
  }

  async function signOutUser() {
    if (!supabase) return;
    await supabase.auth.signOut();
    setSessionUser(null);
    setWalletId("");
    setWalletMeta(null);
    setNotice("Sessão encerrada.");
  }

  async function createWallet() {
    if (!supabase || !sessionUser) return;
    setBusy(true);
    setNotice("");
    const { data, error } = await supabase.rpc("create_family_wallet");
    if (error) {
      setNotice(error.message);
    } else {
      const createdId = String(data);
      setWalletId(createdId);
      setNotice("Carteira criada. Compartilhe o código de convite na aba Família.");
      await loadAllWalletData(createdId, sessionUser.id);
    }
    setBusy(false);
  }

  async function joinWallet(e?: FormEvent) {
    if (e) e.preventDefault();
    if (!supabase || !inviteCode.trim()) return;
    setBusy(true);
    setNotice("");
    const { error } = await supabase.rpc("join_family_wallet", {
      invite_code_input: inviteCode.trim(),
    });
    if (error) {
      setNotice(error.message);
    } else {
      setInviteCode("");
      setNotice("Você entrou na carteira.");
      await loadWallet();
    }
    setBusy(false);
  }

  // Lançamentos
  const insertTransaction = useCallback(
    async ({
      desc,
      val,
      txKind,
      txCategory,
    }: {
      desc: string;
      val: number;
      txKind: "income" | "expense";
      txCategory: string;
    }) => {
      if (!supabase || !walletId) {
        setNotice("Carteira não conectada para registrar o lançamento.");
        return null;
      }
      const { data, error } = await supabase
        .from("transactions")
        .insert({
          wallet_id: walletId,
          description: desc.trim(),
          amount: val,
          kind: txKind,
          category: txCategory,
          created_by: sessionUser?.id,
        })
        .select("*")
        .single();

      if (error) {
        setNotice(error.message);
        return null;
      }
      await loadAllWalletData(walletId, sessionUser?.id);
      return data as Tx;
    },
    [walletId, sessionUser?.id, loadAllWalletData]
  );

  async function addTransaction(e: FormEvent) {
    e.preventDefault();
    const val = parseBRLAmount(amount);
    if (!description.trim() || !Number.isFinite(val) || val <= 0) {
      setNotice("Preencha descrição e um valor maior que zero.");
      return;
    }
    setBusy(true);
    const created = await insertTransaction({
      desc: description,
      val,
      txKind: kind,
      txCategory: category,
    });
    if (created) {
      setDescription("");
      setAmount("");
      setNotice("Lançamento registrado.");
    }
    setBusy(false);
  }

  async function editTransaction(t: Tx) {
    if (!supabase || !walletId) return;
    const newDescription = window.prompt("Descrição:", t.description);
    if (newDescription === null || !newDescription.trim()) return;

    const newAmountText = window.prompt(
      "Valor (R$):",
      Number(t.amount).toLocaleString("pt-BR", { minimumFractionDigits: 2 })
    );
    if (newAmountText === null) return;

    const newAmount = parseBRLAmount(newAmountText);
    if (!Number.isFinite(newAmount) || newAmount <= 0) {
      setNotice("Informe um valor válido.");
      return;
    }

    const { error } = await supabase
      .from("transactions")
      .update({ description: newDescription.trim(), amount: newAmount })
      .eq("id", t.id);

    if (error) setNotice(error.message);
    else {
      await loadAllWalletData(walletId, sessionUser?.id);
      setNotice("Lançamento atualizado.");
    }
  }

  async function deleteTransaction(id: string) {
    if (!supabase || !walletId || !window.confirm("Excluir este lançamento?")) return;
    const { error } = await supabase.from("transactions").delete().eq("id", id);
    if (error) setNotice(error.message);
    else {
      await loadAllWalletData(walletId, sessionUser?.id);
      setNotice("Lançamento excluído.");
    }
  }

  // Contas futuras + Parcelamento + Recorrência
  async function addFutureBill(e: FormEvent) {
    e.preventDefault();
    const rawVal = parseBRLAmount(billAmount);
    const installments = Math.max(1, Math.min(60, Number(billInstallments) || 1));

    if (
      !supabase ||
      !walletId ||
      !billDescription.trim() ||
      !Number.isFinite(rawVal) ||
      rawVal <= 0 ||
      !billDueDate
    ) {
      setNotice("Confira os dados da conta a pagar.");
      return;
    }

    setBusy(true);
    setNotice("");

    const totalAmount = billIsTotalAmount ? rawVal : rawVal * installments;
    const basePart = Math.floor((totalAmount / installments) * 100) / 100;
    const remainder = Number((totalAmount - basePart * installments).toFixed(2));
    const groupId = installments > 1 ? crypto.randomUUID() : null;

    const rows = Array.from({ length: installments }, (_, idx) => {
      const dueDateStr = addMonthsToDate(billDueDate, idx);
      const partAmount =
        idx === 0 ? Number((basePart + remainder).toFixed(2)) : basePart;

      return {
        wallet_id: walletId,
        description:
          installments > 1
            ? `${billDescription.trim()} (${idx + 1}/${installments})`
            : billDescription.trim(),
        amount: partAmount,
        category: billCategory,
        due_date: dueDateStr,
        paid: false,
        paid_at: null,
        transaction_id: null,
        installment_number: installments > 1 ? idx + 1 : null,
        installment_total: installments > 1 ? installments : null,
        installment_group_id: groupId,
        is_recurring: billRecurring,
        created_by: sessionUser?.id,
      };
    });

    const { error } = await supabase.from("future_bills").insert(rows);
    if (error) {
      setNotice(error.message);
    } else {
      setBillDescription("");
      setBillAmount("");
      setBillInstallments("1");
      setBillRecurring(false);
      await loadAllWalletData(walletId, sessionUser?.id);
      setNotice(
        installments > 1
          ? `${installments} parcelas adicionadas às contas a pagar.`
          : "Conta adicionada às contas a pagar."
      );
    }
    setBusy(false);
  }

  async function payFutureBill(bill: FutureBill) {
    if (!supabase || !walletId || bill.paid) return;
    if (
      !window.confirm(
        `Confirmar pagamento de "${bill.description}" no valor de ${money(Number(bill.amount))}?`
      )
    ) {
      return;
    }

    setBusy(true);
    let paymentCompleted = false;

    try {
      const { error: paymentError } = await supabase.rpc("pay_future_bill", {
        p_bill_id: bill.id,
      });

      if (paymentError) {
        setNotice(`Erro ao registrar pagamento: ${paymentError.message}`);
        return;
      }

      paymentCompleted = true;
      let recurrenceError: string | null = null;

      if (bill.is_recurring) {
        const { error } = await supabase.from("future_bills").insert({
          wallet_id: walletId,
          description: bill.description,
          amount: Number(bill.amount),
          category: bill.category,
          due_date: addMonthsToDate(bill.due_date, 1),
          paid: false,
          paid_at: null,
          transaction_id: null,
          is_recurring: true,
          created_by: sessionUser?.id,
        });
        if (error) recurrenceError = error.message;
      }

      await loadAllWalletData(walletId, sessionUser?.id);

      if (recurrenceError) {
        setNotice(
          `Pagamento registrado, mas a próxima recorrência NÃO foi agendada. Erro: ${recurrenceError}`
        );
      } else {
        setNotice(
          bill.is_recurring
            ? "Conta paga e próxima recorrência agendada para o mês que vem."
            : "Conta paga e lançada como despesa."
        );
      }
    } catch (err) {
      const errMessage = err instanceof Error ? err.message : "Erro inesperado.";
      setNotice(
        paymentCompleted
          ? `Pagamento registrado, mas ocorreu um erro ao finalizar a operação: ${errMessage}`
          : `Não foi possível confirmar o pagamento: ${errMessage}`
      );
      if (paymentCompleted) {
        await loadAllWalletData(walletId, sessionUser?.id);
      }
    } finally {
      setBusy(false);
    }
  }

  async function deleteFutureBill(id: string) {
    if (!supabase || !walletId || !window.confirm("Excluir esta conta?")) return;
    const { error } = await supabase.from("future_bills").delete().eq("id", id);
    if (error) setNotice(error.message);
    else {
      await loadAllWalletData(walletId, sessionUser?.id);
      setNotice("Conta removida.");
    }
  }

  // Limites por categoria
  async function saveCategoryLimit(e: FormEvent) {
    e.preventDefault();
    const val = parseBRLAmount(limitValue);
    if (!supabase || !walletId || !Number.isFinite(val) || val <= 0) {
      setNotice("Informe um limite mensal válido para a categoria.");
      return;
    }
    setBusy(true);
    const { error } = await supabase.from("category_limits").upsert(
      {
        wallet_id: walletId,
        category: limitCategory,
        monthly_limit: val,
      },
      { onConflict: "wallet_id,category" }
    );
    if (error) setNotice(error.message);
    else {
      setLimitValue("");
      await loadAllWalletData(walletId, sessionUser?.id);
      setNotice(`Limite de ${money(val)} salvo para ${limitCategory}.`);
    }
    setBusy(false);
  }

  async function deleteCategoryLimit(id: string) {
    if (!supabase || !walletId) return;
    const { error } = await supabase.from("category_limits").delete().eq("id", id);
    if (!error) {
      await loadAllWalletData(walletId, sessionUser?.id);
      setNotice("Limite removido.");
    }
  }

  // Metas de curto, médio e longo prazo
  const createGoalRecord = useCallback(
    async ({
      title,
      horizon,
      target,
      initial,
      deadline,
    }: {
      title: string;
      horizon: "short" | "medium" | "long";
      target: number;
      initial?: number;
      deadline?: string | null;
    }) => {
      if (!supabase || !walletId || !title.trim() || !Number.isFinite(target) || target <= 0) {
        setNotice("Informe o nome e o valor alvo da meta.");
        return false;
      }

      const { error } = await supabase.from("savings_goals").insert({
        wallet_id: walletId,
        title: title.trim(),
        horizon,
        target_amount: target,
        current_amount:
          typeof initial === "number" && Number.isFinite(initial) && initial >= 0
            ? initial
            : 0,
        deadline: deadline || null,
      });

      if (error) {
        setNotice(error.message);
        return false;
      }

      await loadAllWalletData(walletId, sessionUser?.id);
      setNotice(`Meta "${title.trim()}" criada.`);
      return true;
    },
    [walletId, sessionUser?.id, loadAllWalletData]
  );

  async function addGoal(e: FormEvent) {
    e.preventDefault();
    const target = parseBRLAmount(goalTarget);
    const initial = parseBRLAmount(goalInitial || "0");
    if (!goalTitle.trim() || !Number.isFinite(target) || target <= 0) {
      setNotice("Informe o nome e o valor alvo da meta.");
      return;
    }
    setBusy(true);
    const ok = await createGoalRecord({
      title: goalTitle,
      horizon: goalHorizon,
      target,
      initial,
      deadline: goalDeadline || null,
    });
    if (ok) {
      setGoalTitle("");
      setGoalTarget("");
      setGoalInitial("0");
      setGoalDeadline("");
    }
    setBusy(false);
  }

  async function addGoalDeposit(goal: SavingsGoal) {
    if (!supabase || !walletId) return;
    const raw = goalDepositInputs[goal.id] || "";
    const addVal = parseBRLAmount(raw);
    if (!Number.isFinite(addVal) || addVal <= 0) {
      setNotice("Digite um valor para guardar na meta.");
      return;
    }
    setBusy(true);
    const nextAmount = Number(goal.current_amount) + addVal;
    const { error } = await supabase
      .from("savings_goals")
      .update({ current_amount: nextAmount })
      .eq("id", goal.id);
    if (error) {
      setNotice(error.message);
    } else {
      setGoalDepositInputs((prev) => ({ ...prev, [goal.id]: "" }));
      await loadAllWalletData(walletId, sessionUser?.id);
      setNotice(`Adicionado ${money(addVal)} na meta "${goal.title}".`);
    }
    setBusy(false);
  }

  async function deleteGoal(id: string) {
    if (!supabase || !walletId || !window.confirm("Excluir esta meta?")) return;
    const { error } = await supabase.from("savings_goals").delete().eq("id", id);
    if (!error) {
      await loadAllWalletData(walletId, sessionUser?.id);
      setNotice("Meta excluída.");
    }
  }

  // Gol G4 1.0 EA111
  async function saveVehicleProfile(e: FormEvent) {
    e.preventDefault();
    if (!supabase || !walletId) return;
    const km = Math.max(0, Math.round(Number(odometerInput) || 0));
    setBusy(true);
    const { error } = await supabase.from("vehicles").upsert(
      {
        wallet_id: walletId,
        name: vehicle.name || DEFAULT_VEHICLE.name,
        year: vehicle.year || 2008,
        engine: vehicle.engine || DEFAULT_VEHICLE.engine,
        current_odometer: km,
        plate: plateInput.trim().toUpperCase() || null,
      },
      { onConflict: "wallet_id" }
    );
    if (error) {
      setNotice(error.message);
    } else {
      await loadAllWalletData(walletId, sessionUser?.id);
      setNotice("Dados do Gol G4 atualizados.");
    }
    setBusy(false);
  }

  const registerFuel = useCallback(
    async ({
      val,
      type,
      pricePerLiter,
      km,
    }: {
      val: number;
      type: "gasoline" | "ethanol";
      pricePerLiter?: number;
      km?: number;
    }): Promise<"success" | "partial" | "error"> => {
      if (!supabase || !walletId || !Number.isFinite(val) || val <= 0) {
        setNotice("Não foi possível registrar: confira a conexão e o valor do abastecimento.");
        return "error";
      }

      const unitPrice =
        pricePerLiter && pricePerLiter > 0
          ? pricePerLiter
          : type === "gasoline"
          ? parseBRLAmount(fuelPricePerLiter) || 5.89
          : parseBRLAmount(ethanolPricePerLiter) || 4.09;
      const liters = unitPrice > 0 ? Number((val / unitPrice).toFixed(3)) : null;
      const resolvedKm =
        typeof km === "number" && km > 0
          ? Math.round(km)
          : Math.max(0, Math.round(Number(fuelOdometer) || vehicle.current_odometer || 0));

      const { data: txData, error: txError } = await supabase
        .from("transactions")
        .insert({
          wallet_id: walletId,
          description: `Abastecimento (${type === "gasoline" ? "Gasolina" : "Etanol"}) · Gol G4`,
          amount: val,
          kind: "expense",
          category: "Combustível",
          created_by: sessionUser?.id,
        })
        .select("*")
        .single();

      if (txError || !txData) {
        setNotice(txError?.message || "Erro ao criar despesa de abastecimento.");
        return "error";
      }

      const { error: logError } = await supabase.from("vehicle_logs").insert({
        wallet_id: walletId,
        transaction_id: txData.id,
        log_type: "fuel",
        description: `Abastecimento (${type === "gasoline" ? "Gasolina" : "Etanol"}) - Gol G4`,
        amount: val,
        odometer_km: resolvedKm > 0 ? resolvedKm : null,
        fuel_type: type,
        price_per_liter: unitPrice,
        liters,
        created_by: sessionUser?.id,
      });

      if (logError) {
        await supabase.from("transactions").delete().eq("id", txData.id);
        await loadAllWalletData(walletId, sessionUser?.id);
        setNotice(
          `Falha ao salvar o histórico do abastecimento. A despesa criada foi desfeita. ${logError.message}`
        );
        return "error";
      }

      if (resolvedKm > Number(vehicle.current_odometer || 0)) {
        await supabase.from("vehicles").upsert(
          {
            wallet_id: walletId,
            name: vehicle.name || DEFAULT_VEHICLE.name,
            year: vehicle.year || 2008,
            engine: vehicle.engine || DEFAULT_VEHICLE.engine,
            current_odometer: resolvedKm,
            plate: vehicle.plate || null,
          },
          { onConflict: "wallet_id" }
        );
      }

      await loadAllWalletData(walletId, sessionUser?.id);
      setNotice("Abastecimento registrado na despesa e no histórico do Gol G4.");
      return "success";
    },
    [
      walletId,
      sessionUser?.id,
      fuelPricePerLiter,
      ethanolPricePerLiter,
      fuelOdometer,
      vehicle,
      loadAllWalletData,
    ]
  );

  async function handleFuelSubmit(e: FormEvent) {
    e.preventDefault();
    const val = parseBRLAmount(fuelAmount);
    if (!Number.isFinite(val) || val <= 0) {
      setNotice("Informe um valor válido para o abastecimento.");
      return;
    }
    setBusy(true);
    const status = await registerFuel({
      val,
      type: fuelType,
      pricePerLiter:
        fuelType === "gasoline"
          ? parseBRLAmount(fuelPricePerLiter)
          : parseBRLAmount(ethanolPricePerLiter),
      km: Number(fuelOdometer) || undefined,
    });
    if (status === "success") {
      setFuelAmount("");
    }
    setBusy(false);
  }

  const registerMaintenance = useCallback(
    async ({
      desc,
      val,
      km,
      kmInterval,
      monthsInterval,
    }: {
      desc: string;
      val: number;
      km?: number;
      kmInterval?: number;
      monthsInterval?: number;
    }): Promise<"success" | "error"> => {
      if (!supabase || !walletId || !desc.trim() || !Number.isFinite(val) || val <= 0) {
        setNotice("Preencha a descrição e um valor válido para a manutenção.");
        return "error";
      }

      const resolvedKm =
        typeof km === "number" && km > 0
          ? Math.round(km)
          : Math.max(0, Math.round(Number(maintOdometer) || vehicle.current_odometer || 0));
      const kmStep =
        typeof kmInterval === "number" && kmInterval >= 0
          ? Math.round(kmInterval)
          : Math.max(0, Math.round(Number(maintKmInterval) || 0));
      const monthStep =
        typeof monthsInterval === "number" && monthsInterval >= 0
          ? Math.round(monthsInterval)
          : Math.max(0, Math.round(Number(maintMonthsInterval) || 0));

      const nextDueKm = resolvedKm > 0 && kmStep > 0 ? resolvedKm + kmStep : null;
      const nextDueDate = monthStep > 0 ? addMonthsToDate(today(), monthStep) : null;

      const { data: txData, error: txError } = await supabase
        .from("transactions")
        .insert({
          wallet_id: walletId,
          description: `${desc.trim()} · Gol G4`,
          amount: val,
          kind: "expense",
          category: "Veículo",
          created_by: sessionUser?.id,
        })
        .select("*")
        .single();

      if (txError || !txData) {
        setNotice(txError?.message || "Erro ao criar despesa de manutenção.");
        return "error";
      }

      const { error: logError } = await supabase.from("vehicle_logs").insert({
        wallet_id: walletId,
        transaction_id: txData.id,
        log_type: "maintenance",
        description: desc.trim(),
        amount: val,
        odometer_km: resolvedKm > 0 ? resolvedKm : null,
        next_due_km: nextDueKm,
        next_due_date: nextDueDate,
        created_by: sessionUser?.id,
      });

      if (logError) {
        await supabase.from("transactions").delete().eq("id", txData.id);
        await loadAllWalletData(walletId, sessionUser?.id);
        setNotice(
          `Falha ao salvar o histórico da manutenção. A despesa criada foi desfeita. ${logError.message}`
        );
        return "error";
      }

      if (resolvedKm > Number(vehicle.current_odometer || 0)) {
        await supabase.from("vehicles").upsert(
          {
            wallet_id: walletId,
            name: vehicle.name || DEFAULT_VEHICLE.name,
            year: vehicle.year || 2008,
            engine: vehicle.engine || DEFAULT_VEHICLE.engine,
            current_odometer: resolvedKm,
            plate: vehicle.plate || null,
          },
          { onConflict: "wallet_id" }
        );
      }

      await loadAllWalletData(walletId, sessionUser?.id);
      setNotice("Manutenção salva na despesa e no histórico do Gol G4.");
      return "success";
    },
    [
      walletId,
      sessionUser?.id,
      maintOdometer,
      maintKmInterval,
      maintMonthsInterval,
      vehicle,
      loadAllWalletData,
    ]
  );

  async function handleMaintenanceSubmit(e: FormEvent) {
    e.preventDefault();
    const val = parseBRLAmount(maintAmount);
    if (!maintDesc.trim() || !Number.isFinite(val) || val <= 0) {
      setNotice("Informe a descrição e o valor da manutenção.");
      return;
    }
    setBusy(true);
    const status = await registerMaintenance({
      desc: maintDesc,
      val,
      km: Number(maintOdometer) || undefined,
      kmInterval: Number(maintKmInterval) || undefined,
      monthsInterval: Number(maintMonthsInterval) || undefined,
    });
    if (status === "success") {
      setMaintAmount("");
    }
    setBusy(false);
  }

  async function deleteVehicleLog(log: VehicleLog) {
    if (!supabase || !walletId || !window.confirm("Excluir este registro do Gol G4?")) return;
    setBusy(true);
    const { error } = await supabase.from("vehicle_logs").delete().eq("id", log.id);
    if (error) {
      setNotice(error.message);
    } else {
      if (log.transaction_id) {
        await supabase.from("transactions").delete().eq("id", log.transaction_id);
      }
      await loadAllWalletData(walletId, sessionUser?.id);
      setNotice("Registro do veículo removido.");
    }
    setBusy(false);
  }

  // Configurações e telefone
  async function saveSettings(e: FormEvent) {
    e.preventDefault();
    if (!supabase || !walletId) return;

    const parsedExp = parseBRLAmount(expenseLimitInput);
    const parsedInc = parseBRLAmount(incomeTargetInput);
    const parsedDays = Math.max(0, Math.min(60, Math.round(Number(billAlertDaysInput) || 5)));
    const cleanCode = walletCodeInput.trim() || FAMILY_FALLBACK_CODE;

    if (!Number.isFinite(parsedExp) || parsedExp <= 0 || !Number.isFinite(parsedInc) || parsedInc <= 0) {
      setNotice("Informe valores válidos para o teto de gastos e a meta de entradas.");
      return;
    }

    setBusy(true);
    setNotice("");

    const { error: walletError } = await supabase
      .from("wallets")
      .update({
        name: walletNameInput.trim() || DEFAULT_SETTINGS.walletDisplayName,
        invite_code: cleanCode,
        expense_limit: parsedExp,
        income_target: parsedInc,
        bill_alert_days: parsedDays,
        show_agent_banner: showAgentBannerInput,
      })
      .eq("id", walletId);

    if (walletError) {
      setNotice(walletError.message);
      setBusy(false);
      return;
    }

    if (sessionUser?.id) {
      const { error: memberError } = await supabase
        .from("wallet_members")
        .update({ phone: myPhoneInput.trim() || null })
        .eq("wallet_id", walletId)
        .eq("user_id", sessionUser.id);

      if (memberError) {
        setNotice(`Configurações salvas, mas houve aviso no telefone: ${memberError.message}`);
        await loadAllWalletData(walletId, sessionUser.id);
        setBusy(false);
        return;
      }
    }

    await loadAllWalletData(walletId, sessionUser?.id);
    setNotice("Configurações da carteira salvas.");
    setBusy(false);
  }

  // Ações disparadas pelo Consultor IA (alinhado com AdvisorToolAction)
  const applyAdvisorAction = useCallback(
    async (action: AdvisorToolAction) => {
      if (!action || typeof action !== "object") return;

      switch (action.tool) {
        case "add_transaction": {
          const val = parseFlexibleAmount(action.args.amount);
          const desc = action.args.description?.trim() || "Lançamento via Consultor";
          if (Number.isFinite(val) && val > 0) {
            await insertTransaction({
              desc,
              val,
              txKind: action.args.kind === "income" ? "income" : "expense",
              txCategory: action.args.category?.trim() || "Outros",
            });
          }
          break;
        }

        case "add_fuel_log": {
          const val = parseFlexibleAmount(action.args.amount);
          if (Number.isFinite(val) && val > 0) {
            await registerFuel({
              val,
              type: action.args.fuelType === "ethanol" ? "ethanol" : "gasoline",
              pricePerLiter: Number(action.args.pricePerLiter) || undefined,
              km: Number(action.args.odometerKm) || undefined,
            });
          }
          break;
        }

        case "add_maintenance_log": {
          const val = parseFlexibleAmount(action.args.amount);
          const desc = action.args.description?.trim() || "Manutenção Gol G4";
          if (Number.isFinite(val) && val > 0) {
            await registerMaintenance({
              desc,
              val,
              km: Number(action.args.odometerKm) || undefined,
              kmInterval: Number(action.args.addKmInterval) || undefined,
              monthsInterval: Number(action.args.addMonthsInterval) || undefined,
            });
          }
          break;
        }

        case "create_goal": {
          const target = parseFlexibleAmount(action.args.targetAmount);
          const initial = parseFlexibleAmount(action.args.initialAmount);
          const title = action.args.title?.trim() || "Nova meta";
          if (Number.isFinite(target) && target > 0) {
            await createGoalRecord({
              title,
              horizon: normalizeGoalHorizon(action.args.horizon),
              target,
              initial: Number.isFinite(initial) ? initial : 0,
            });
          }
          break;
        }
      }
    },
    [insertTransaction, registerFuel, registerMaintenance, createGoalRecord]
  );

  // Cálculos derivados
  const totals = useMemo(() => {
    const incomeAll = transactions
      .filter((t) => t.kind === "income")
      .reduce((acc, t) => acc + Number(t.amount || 0), 0);
    const expenseAll = transactions
      .filter((t) => t.kind === "expense")
      .reduce((acc, t) => acc + Number(t.amount || 0), 0);

    const monthTx = transactions.filter(
      (t) => toLocalYearMonth(t.created_at) === monthNow
    );
    const incomeMonth = monthTx
      .filter((t) => t.kind === "income")
      .reduce((acc, t) => acc + Number(t.amount || 0), 0);
    const expenseMonth = monthTx
      .filter((t) => t.kind === "expense")
      .reduce((acc, t) => acc + Number(t.amount || 0), 0);

    return {
      balance: incomeAll - expenseAll,
      incomeMonth,
      expenseMonth,
      netMonth: incomeMonth - expenseMonth,
    };
  }, [transactions]);

  const upcomingBills = useMemo(
    () =>
      futureBills.filter((b) => {
        if (b.paid) return false;
        const days = daysUntilDate(b.due_date);
        return days <= settings.billAlertDays;
      }),
    [futureBills, settings.billAlertDays]
  );

  const openBillsTotal = useMemo(
    () =>
      futureBills
        .filter((b) => !b.paid)
        .reduce((acc, b) => acc + Number(b.amount || 0), 0),
    [futureBills]
  );

  const expensesByCategoryMonth = useMemo(() => {
    const map: Record<string, number> = {};
    transactions
      .filter(
        (t) => t.kind === "expense" && toLocalYearMonth(t.created_at) === monthNow
      )
      .forEach((t) => {
        map[t.category] = (map[t.category] || 0) + Number(t.amount || 0);
      });
    return Object.entries(map).sort((a, b) => b[1] - a[1]);
  }, [transactions]);

  const filteredTransactions = useMemo(() => {
    if (filter === "all") return transactions;
    return transactions.filter((t) => t.kind === filter);
  }, [transactions, filter]);

  const availableMonths = useMemo(() => {
    const set = new Set<string>([monthNow]);
    transactions.forEach((t) => {
      const ym = toLocalYearMonth(t.created_at);
      if (ym) set.add(ym);
    });
    return Array.from(set).sort().reverse();
  }, [transactions]);

  const historyData = useMemo(() => {
    const list = transactions.filter(
      (t) => toLocalYearMonth(t.created_at) === selectedMonth
    );
    const inc = list
      .filter((t) => t.kind === "income")
      .reduce((acc, t) => acc + Number(t.amount || 0), 0);
    const exp = list
      .filter((t) => t.kind === "expense")
      .reduce((acc, t) => acc + Number(t.amount || 0), 0);
    const byCat: Record<string, number> = {};
    list
      .filter((t) => t.kind === "expense")
      .forEach((t) => {
        byCat[t.category] = (byCat[t.category] || 0) + Number(t.amount || 0);
      });
    return {
      list,
      income: inc,
      expense: exp,
      balance: inc - exp,
      categories: Object.entries(byCat).sort((a, b) => b[1] - a[1]),
    };
  }, [transactions, selectedMonth]);

  const vehicleStats = useMemo(() => {
    const fuelLogs = vehicleLogs.filter((l) => l.log_type === "fuel");
    const maintLogs = vehicleLogs.filter((l) => l.log_type === "maintenance");
    const totalFuel = fuelLogs.reduce((acc, l) => acc + Number(l.amount || 0), 0);
    const totalMaint = maintLogs.reduce((acc, l) => acc + Number(l.amount || 0), 0);
    const totalLiters = fuelLogs.reduce((acc, l) => acc + Number(l.liters || 0), 0);

    const lastMaint = maintLogs[0] || null;
    const alert = lastMaint
      ? getMaintenanceAlert({
          currentKm: Number(vehicle.current_odometer || 0),
          nextDueKm: lastMaint.next_due_km,
          nextDueDate: lastMaint.next_due_date,
        })
      : { status: "ok" as MaintenanceStatus, label: "Sem manutenção registrada" };

    const gPrice = parseBRLAmount(fuelPricePerLiter);
    const ePrice = parseBRLAmount(ethanolPricePerLiter);
    const ratio = gPrice > 0 && ePrice > 0 ? ePrice / gPrice : null;

    return {
      totalFuel,
      totalMaint,
      totalVehicle: totalFuel + totalMaint,
      totalLiters,
      lastMaint,
      alert,
      ratio,
    };
  }, [vehicleLogs, vehicle.current_odometer, fuelPricePerLiter, ethanolPricePerLiter]);

  // Chat IA Viva
  const sendAssistantMessage = useCallback(
    async (customText?: string) => {
      const promptText = (customText ?? message).trim();
      if (!promptText || assistantLoading) return;

      const userMsg: AdvisorMessage = { role: "user", text: promptText };
      const nextHistory = [...chatHistory, userMsg];
      setChatHistory(nextHistory);
      if (!customText) setMessage("");
      setAssistantLoading(true);
      setNotice("");

      try {
        const res = await fetch("/api/advisor", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            messages: nextHistory,
            context: {
              walletName: settings.walletDisplayName,
              familyCode: activeFamilyCode,
              totals,
              settings,
              categoryLimits,
              expensesByCategoryMonth,
              openBillsTotal,
              upcomingBillsCount: upcomingBills.length,
              goals,
              vehicle,
              vehicleStats: {
                totalFuel: vehicleStats.totalFuel,
                totalMaint: vehicleStats.totalMaint,
                totalVehicle: vehicleStats.totalVehicle,
                totalLiters: vehicleStats.totalLiters,
                alert: vehicleStats.alert,
              },
            },
          }),
        });

        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.error || "Falha ao consultar o assistente.");
        }

        const replyText =
          typeof data?.reply === "string" && data.reply.trim()
            ? data.reply.trim()
            : "Não consegui gerar uma resposta agora.";

        setChatHistory((prev) => [...prev, { role: "assistant", text: replyText }]);

        if (Array.isArray(data?.actions)) {
          for (const act of data.actions as AdvisorToolAction[]) {
            await applyAdvisorAction(act);
          }
        }
      } catch (err) {
        const errMsg =
          err instanceof Error ? err.message : "Erro ao conectar com o consultor.";
        setChatHistory((prev) => [
          ...prev,
          { role: "assistant", text: `Erro: ${errMsg}` },
        ]);
        setNotice(`Consultor IA: ${errMsg}`);
      } finally {
        setAssistantLoading(false);
      }
    },
    [
      message,
      assistantLoading,
      chatHistory,
      settings,
      activeFamilyCode,
      totals,
      categoryLimits,
      expensesByCategoryMonth,
      openBillsTotal,
      upcomingBills.length,
      goals,
      vehicle,
      vehicleStats,
      applyAdvisorAction,
    ]
  );

  function toggleVoiceInput() {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => BrowserSpeechRecognition;
      webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
    };
    const RecognitionCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!RecognitionCtor) {
      setNotice("Reconhecimento de voz não disponível neste navegador.");
      return;
    }

    const rec = new RecognitionCtor();
    rec.lang = "pt-BR";
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (ev) => {
      const spoken = ev.results?.[0]?.[0]?.transcript || "";
      if (spoken) {
        setMessage((prev) => (prev ? `${prev} ${spoken}` : spoken));
      }
    };
    rec.onerror = () => {
      setIsListening(false);
      setNotice("Não foi possível capturar o áudio.");
    };
    rec.onend = () => {
      setIsListening(false);
    };

    recognitionRef.current = rec;
    setIsListening(true);
    rec.start();
  }

  // Telas iniciais (Auth / Sem carteira)
  if (!authReady) {
    return (
      <main className="auth-shell">
        <div className="auth-card">
          <p className="eyebrow">Carregando...</p>
        </div>
      </main>
    );
  }

  if (!sessionUser) {
    return (
      <main className="auth-shell">
        <div className="auth-card">
          <div className="auth-top-row">
            <span className="eyebrow">{settings.walletDisplayName}</span>
            <button
              type="button"
              className="btn-ghost"
              onClick={() => toggleTheme()}
              title="Alternar tema"
            >
              {theme === "light" ? <Moon size={16} /> : <Sun size={16} />}
            </button>
          </div>

          <h1>Controle financeiro e Gol G4</h1>
          <p className="muted">
            Acesse sua carteira compartilhada com código da família ({FAMILY_FALLBACK_CODE}).
          </p>

          <form onSubmit={authSubmit} className="form-stack">
            <label>
              E-mail
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="voce@email.com"
              />
            </label>
            <label>
              Senha
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
              />
            </label>
            <button type="submit" className="btn-primary" disabled={busy}>
              {busy
                ? "Aguarde..."
                : authMode === "login"
                ? "Entrar"
                : "Criar conta"}
            </button>
          </form>

          <button
            type="button"
            className="link-btn"
            onClick={() =>
              setAuthMode((m) => (m === "login" ? "signup" : "login"))
            }
          >
            {authMode === "login"
              ? "Ainda não tem conta? Cadastre-se"
              : "Já tem conta? Entrar"}
          </button>

          {notice && <p className="notice-box">{notice}</p>}
        </div>
      </main>
    );
  }

  if (!walletId) {
    return (
      <main className="auth-shell">
        <div className="auth-card">
          <div className="auth-top-row">
            <span className="eyebrow">Carteira da família</span>
            <button
              type="button"
              className="btn-ghost"
              onClick={() => toggleTheme()}
            >
              {theme === "light" ? <Moon size={16} /> : <Sun size={16} />}
            </button>
          </div>

          <h1>Vincular ou criar carteira</h1>
          <p className="muted">
            Entre usando o código da família (ex.: <strong>{FAMILY_FALLBACK_CODE}</strong>) ou crie uma nova carteira.
          </p>

          <form onSubmit={joinWallet} className="form-stack">
            <label>
              Código da família
              <input
                type="text"
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value)}
                placeholder={FAMILY_FALLBACK_CODE}
              />
            </label>
            <button type="submit" className="btn-primary" disabled={busy}>
              Entrar na carteira
            </button>
          </form>

          <div className="divider-or">ou</div>

          <button
            type="button"
            className="btn-secondary full-width"
            onClick={createWallet}
            disabled={busy}
          >
            Criar nova carteira
          </button>

          <button
            type="button"
            className="link-btn"
            onClick={signOutUser}
          >
            Sair ({sessionUser.email})
          </button>

          {notice && <p className="notice-box">{notice}</p>}
        </div>
      </main>
    );
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand-box">
          <div className="brand-header">
            <div>
              <span className="eyebrow">Carteira</span>
              <h2>{settings.walletDisplayName}</h2>
            </div>
            <button
              type="button"
              className="btn-ghost"
              onClick={() => toggleTheme()}
              title="Alternar tema claro/escuro"
            >
              {theme === "light" ? <Moon size={16} /> : <Sun size={16} />}
            </button>
          </div>

          <div className="family-code-pill">
            <span>Código: <strong>{activeFamilyCode}</strong></span>
            <button
              type="button"
              className="icon-mini-btn"
              onClick={copyFamilyCode}
              title="Copiar código da família"
            >
              {copiedCode ? <Check size={14} /> : <Copy size={14} />}
            </button>
          </div>
        </div>

        <nav className="nav-list">
          {navItems.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              className={`nav-item ${activeView === id ? "active" : ""}`}
              onClick={() => setActiveView(id)}
            >
              <Icon size={18} />
              <span>{label}</span>
            </button>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="user-email">{sessionUser.email}</div>
          <button type="button" className="btn-ghost full-width" onClick={signOutUser}>
            Sair
          </button>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div>
            <span className="eyebrow">Código da família: {activeFamilyCode}</span>
            <h1>{navItems.find((n) => n.id === activeView)?.label || "Visão geral"}</h1>
          </div>

          <div className="topbar-actions">
            <span className="code-badge">Família: {activeFamilyCode}</span>
            <button
              type="button"
              className="btn-ghost"
              onClick={() => toggleTheme()}
            >
              {theme === "light" ? <Moon size={16} /> : <Sun size={16} />}
              <span>{theme === "light" ? "Escuro" : "Claro"}</span>
            </button>
          </div>
        </header>

        {upcomingBills.length > 0 && (
          <div className="alert-banner">
            <AlertTriangle size={18} />
            <div>
              <strong>{upcomingBills.length}</strong> conta(s) nos próximos{" "}
              {settings.billAlertDays} dia(s):{" "}
              {upcomingBills
                .map((b) => `${b.description} (${money(Number(b.amount))})`)
                .join(" · ")}
            </div>
          </div>
        )}

        {notice && (
          <div className="notice-banner">
            <span>{notice}</span>
            <button type="button" onClick={() => setNotice("")}>
              Fechar
            </button>
          </div>
        )}

        <main className="content-container">
          {activeView === "home" && (
            <div className="page-stack">
              <div className="stats-grid-3">
                <StatCard
                  label="Saldo acumulado"
                  value={money(totals.balance)}
                  detail={`${transactions.length} lançamento(s) no total`}
                  tone={totals.balance >= 0 ? "positive" : "negative"}
                />
                <StatCard
                  label="Entradas no mês"
                  value={money(totals.incomeMonth)}
                  detail={`Meta mensal: ${money(settings.incomeTarget)}`}
                  tone="positive"
                />
                <StatCard
                  label="Saídas no mês"
                  value={money(totals.expenseMonth)}
                  detail={`Teto mensal: ${money(settings.expenseLimit)}`}
                  tone={totals.expenseMonth > settings.expenseLimit ? "negative" : ""}
                />
              </div>

              <div className="home-main-grid">
                <section className="panel-card">
                  <h2>Lançamento rápido</h2>
                  <form onSubmit={addTransaction} className="form-grid-2">
                    <label>
                      Tipo
                      <select
                        value={kind}
                        onChange={(e) =>
                          setKind(e.target.value as "expense" | "income")
                        }
                      >
                        <option value="expense">Despesa</option>
                        <option value="income">Entrada</option>
                      </select>
                    </label>

                    <label>
                      Categoria
                      <select
                        value={category}
                        onChange={(e) => setCategory(e.target.value)}
                      >
                        {categories.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="span-2">
                      Descrição
                      <input
                        type="text"
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        placeholder="Ex: Mercado, Salário, Farmácia..."
                      />
                    </label>

                    <label className="span-2">
                      Valor (R$)
                      <input
                        type="text"
                        inputMode="decimal"
                        value={amount}
                        onChange={(e) => setAmount(e.target.value)}
                        placeholder="0,00"
                      />
                    </label>

                    <button
                      type="submit"
                      className="btn-primary span-2"
                      disabled={busy}
                    >
                      {busy ? "Salvando..." : "Salvar lançamento"}
                    </button>
                  </form>
                </section>

                <section className="panel-card">
                  <div className="panel-head">
                    <h2>Últimos lançamentos</h2>
                    <button
                      type="button"
                      className="link-btn"
                      onClick={() => setActiveView("transactions")}
                    >
                      Ver todos
                    </button>
                  </div>

                  {transactions.length === 0 ? (
                    <Empty>Nenhum lançamento registrado ainda.</Empty>
                  ) : (
                    <div className="item-list">
                      {transactions.slice(0, 6).map((tx) => (
                        <div key={tx.id} className="list-row">
                          <div className="row-main">
                            <strong>{tx.description}</strong>
                            <span className="muted-sm">
                              {tx.category} · {formatDateBR(tx.created_at)}
                            </span>
                          </div>
                          <div
                            className={`row-amount ${
                              tx.kind === "income" ? "positive" : "negative"
                            }`}
                          >
                            {tx.kind === "income" ? "+" : "-"}
                            {money(Number(tx.amount))}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            </div>
          )}

          {activeView === "expenses" && (
            <div className="page-stack">
              <div className="split-grid">
                <section className="panel-card">
                  <h2>Limite mensal por categoria</h2>
                  <form onSubmit={saveCategoryLimit} className="form-stack">
                    <label>
                      Categoria
                      <select
                        value={limitCategory}
                        onChange={(e) => setLimitCategory(e.target.value)}
                      >
                        {categories.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Limite mensal (R$)
                      <input
                        type="text"
                        inputMode="decimal"
                        value={limitValue}
                        onChange={(e) => setLimitValue(e.target.value)}
                        placeholder="500,00"
                      />
                    </label>
                    <button type="submit" className="btn-primary" disabled={busy}>
                      Salvar limite
                    </button>
                  </form>
                </section>

                <section className="panel-card">
                  <h2>Gastos do mês por categoria</h2>
                  {categoryLimits.length === 0 && expensesByCategoryMonth.length === 0 ? (
                    <Empty>Sem gastos ou limites cadastrados neste mês.</Empty>
                  ) : (
                    <div className="item-list">
                      {categoryLimits.map((lim) => {
                        const spent =
                          expensesByCategoryMonth.find(([c]) => c === lim.category)?.[1] ||
                          0;
                        const pct = Math.min(
                          100,
                          Math.round((spent / Number(lim.monthly_limit || 1)) * 100)
                        );
                        return (
                          <div key={lim.id} className="limit-block">
                            <div className="list-row">
                              <div>
                                <strong>{lim.category}</strong>
                                <div className="muted-sm">
                                  {money(spent)} de {money(Number(lim.monthly_limit))} ({pct}%)
                                </div>
                              </div>
                              <button
                                type="button"
                                className="icon-btn"
                                onClick={() => deleteCategoryLimit(lim.id)}
                                title="Remover limite"
                              >
                                <Trash2 size={15} />
                              </button>
                            </div>
                            <div className="progress-track">
                              <div
                                className={`progress-fill ${spent > lim.monthly_limit ? "over" : ""}`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              </div>
            </div>
          )}

          {activeView === "transactions" && (
            <section className="panel-card">
              <div className="panel-head">
                <h2>Todos os lançamentos</h2>
                <div className="filter-pills">
                  {(["all", "income", "expense"] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      className={`pill-btn ${filter === f ? "active" : ""}`}
                      onClick={() => setFilter(f)}
                    >
                      {f === "all" ? "Todos" : f === "income" ? "Entradas" : "Saídas"}
                    </button>
                  ))}
                </div>
              </div>

              {filteredTransactions.length === 0 ? (
                <Empty>Nenhum lançamento encontrado para este filtro.</Empty>
              ) : (
                <div className="item-list">
                  {filteredTransactions.map((tx) => (
                    <div key={tx.id} className="list-row">
                      <div className="row-main">
                        <strong>{tx.description}</strong>
                        <span className="muted-sm">
                          {tx.category} · {formatDateBR(tx.created_at)}
                        </span>
                      </div>
                      <div className="row-actions">
                        <span
                          className={`row-amount ${
                            tx.kind === "income" ? "positive" : "negative"
                          }`}
                        >
                          {tx.kind === "income" ? "+" : "-"}
                          {money(Number(tx.amount))}
                        </span>
                        <button
                          type="button"
                          className="icon-btn"
                          onClick={() => editTransaction(tx)}
                          title="Editar"
                        >
                          <Pencil size={15} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          onClick={() => deleteTransaction(tx.id)}
                          title="Excluir"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {activeView === "bills" && (
            <div className="split-grid">
              <section className="panel-card">
                <h2>Nova conta a pagar</h2>
                <form onSubmit={addFutureBill} className="form-stack">
                  <label>
                    Descrição
                    <input
                      type="text"
                      value={billDescription}
                      onChange={(e) => setBillDescription(e.target.value)}
                      placeholder="Ex: Boleto do carro, Internet..."
                    />
                  </label>
                  <div className="form-grid-2">
                    <label>
                      Valor (R$)
                      <input
                        type="text"
                        inputMode="decimal"
                        value={billAmount}
                        onChange={(e) => setBillAmount(e.target.value)}
                        placeholder="0,00"
                      />
                    </label>
                    <label>
                      Vencimento
                      <input
                        type="date"
                        value={billDueDate}
                        onChange={(e) => setBillDueDate(e.target.value)}
                      />
                    </label>
                  </div>
                  <div className="form-grid-2">
                    <label>
                      Categoria
                      <select
                        value={billCategory}
                        onChange={(e) => setBillCategory(e.target.value)}
                      >
                        {categories.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Parcelas
                      <input
                        type="number"
                        min={1}
                        max={60}
                        value={billInstallments}
                        onChange={(e) => setBillInstallments(e.target.value)}
                      />
                    </label>
                  </div>
                  <label className="check-row">
                    <input
                      type="checkbox"
                      checked={billIsTotalAmount}
                      onChange={(e) => setBillIsTotalAmount(e.target.checked)}
                    />
                    <span>O valor informado é o valor total (dividir pelas parcelas)</span>
                  </label>
                  <label className="check-row">
                    <input
                      type="checkbox"
                      checked={billRecurring}
                      onChange={(e) => setBillRecurring(e.target.checked)}
                    />
                    <span>Conta recorrente mensal</span>
                  </label>
                  <button type="submit" className="btn-primary" disabled={busy}>
                    Salvar conta
                  </button>
                </form>
              </section>

              <section className="panel-card">
                <h2>Contas cadastradas ({money(openBillsTotal)} em aberto)</h2>
                {futureBills.length === 0 ? (
                  <Empty>Nenhuma conta futura cadastrada.</Empty>
                ) : (
                  <div className="item-list">
                    {futureBills.map((bill) => (
                      <div key={bill.id} className="list-row">
                        <div className="row-main">
                          <strong>{bill.description}</strong>
                          <span className="muted-sm">
                            Vence {formatDateBR(bill.due_date)} · {bill.category}
                            {bill.paid ? " · Pago" : ""}
                          </span>
                        </div>
                        <div className="row-actions">
                          <span className="row-amount">{money(Number(bill.amount))}</span>
                          {!bill.paid && (
                            <button
                              type="button"
                              className="btn-small-primary"
                              onClick={() => payFutureBill(bill)}
                              disabled={busy}
                            >
                              <CheckCircle2 size={14} />
                              <span>Pagar</span>
                            </button>
                          )}
                          <button
                            type="button"
                            className="icon-btn"
                            onClick={() => deleteFutureBill(bill.id)}
                            title="Excluir"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {activeView === "vehicle" && (
            <div className="page-stack">
              <div className="stats-grid-3">
                <StatCard
                  label="Gasto com combustível"
                  value={money(vehicleStats.totalFuel)}
                  detail={`${vehicleStats.totalLiters.toFixed(1)} L acumulados`}
                />
                <StatCard
                  label="Gasto com manutenção"
                  value={money(vehicleStats.totalMaint)}
                  detail={vehicleStats.alert.label}
                  tone={
                    vehicleStats.alert.status === "overdue"
                      ? "negative"
                      : vehicleStats.alert.status === "ok"
                      ? "positive"
                      : ""
                  }
                />
                <StatCard
                  label="Odômetro atual"
                  value={`${Number(vehicle.current_odometer || 0).toLocaleString("pt-BR")} km`}
                  detail={`${vehicle.name} · ${vehicle.engine}`}
                />
              </div>

              <div className="split-grid">
                <section className="panel-card">
                  <h2>
                    <Fuel size={18} /> Registrar abastecimento
                  </h2>
                  <form onSubmit={handleFuelSubmit} className="form-stack">
                    <div className="form-grid-2">
                      <label>
                        Combustível
                        <select
                          value={fuelType}
                          onChange={(e) =>
                            setFuelType(e.target.value as "gasoline" | "ethanol")
                          }
                        >
                          <option value="gasoline">Gasolina</option>
                          <option value="ethanol">Etanol</option>
                        </select>
                      </label>
                      <label>
                        Valor (R$)
                        <input
                          type="text"
                          inputMode="decimal"
                          value={fuelAmount}
                          onChange={(e) => setFuelAmount(e.target.value)}
                          placeholder="100,00"
                        />
                      </label>
                    </div>
                    <div className="form-grid-3">
                      <label>
                        Preço Gasolina
                        <input
                          type="text"
                          value={fuelPricePerLiter}
                          onChange={(e) => setFuelPricePerLiter(e.target.value)}
                        />
                      </label>
                      <label>
                        Preço Etanol
                        <input
                          type="text"
                          value={ethanolPricePerLiter}
                          onChange={(e) => setEthanolPricePerLiter(e.target.value)}
                        />
                      </label>
                      <label>
                        KM atual
                        <input
                          type="number"
                          value={fuelOdometer}
                          onChange={(e) => setFuelOdometer(e.target.value)}
                          placeholder="0"
                        />
                      </label>
                    </div>
                    {vehicleStats.ratio !== null && (
                      <p className="muted-sm">
                        Relação etanol/gasolina:{" "}
                        <strong>{(vehicleStats.ratio * 100).toFixed(1)}%</strong>{" "}
                        {vehicleStats.ratio <= 0.7
                          ? "(Etanol compensa mais no limite de 70%)"
                          : "(Gasolina costuma compensar mais)"}
                      </p>
                    )}
                    <button type="submit" className="btn-primary" disabled={busy}>
                      Salvar abastecimento
                    </button>
                  </form>
                </section>

                <section className="panel-card">
                  <h2>
                    <Wrench size={18} /> Registrar manutenção (EA111)
                  </h2>
                  <form onSubmit={handleMaintenanceSubmit} className="form-stack">
                    <label>
                      Serviço / Peça
                      <input
                        type="text"
                        value={maintDesc}
                        onChange={(e) => setMaintDesc(e.target.value)}
                      />
                    </label>
                    <div className="form-grid-2">
                      <label>
                        Valor (R$)
                        <input
                          type="text"
                          inputMode="decimal"
                          value={maintAmount}
                          onChange={(e) => setMaintAmount(e.target.value)}
                          placeholder="180,00"
                        />
                      </label>
                      <label>
                        KM da manutenção
                        <input
                          type="number"
                          value={maintOdometer}
                          onChange={(e) => setMaintOdometer(e.target.value)}
                        />
                      </label>
                    </div>
                    <div className="form-grid-2">
                      <label>
                        Próxima revisão (km)
                        <input
                          type="number"
                          value={maintKmInterval}
                          onChange={(e) => setMaintKmInterval(e.target.value)}
                        />
                      </label>
                      <label>
                        Próxima revisão (meses)
                        <input
                          type="number"
                          value={maintMonthsInterval}
                          onChange={(e) => setMaintMonthsInterval(e.target.value)}
                        />
                      </label>
                    </div>
                    <button type="submit" className="btn-primary" disabled={busy}>
                      Salvar manutenção
                    </button>
                  </form>
                </section>
              </div>

              <div className="split-grid">
                <section className="panel-card">
                  <h2>Perfil do Gol G4</h2>
                  <form onSubmit={saveVehicleProfile} className="form-stack">
                    <div className="form-grid-2">
                      <label>
                        Placa
                        <input
                          type="text"
                          value={plateInput}
                          onChange={(e) => setPlateInput(e.target.value)}
                          placeholder="ABC1D23"
                        />
                      </label>
                      <label>
                        Odômetro (km)
                        <input
                          type="number"
                          value={odometerInput}
                          onChange={(e) => setOdometerInput(e.target.value)}
                        />
                      </label>
                    </div>
                    <button type="submit" className="btn-secondary" disabled={busy}>
                      Atualizar veículo
                    </button>
                  </form>
                </section>

                <section className="panel-card">
                  <h2>Histórico do veículo</h2>
                  {vehicleLogs.length === 0 ? (
                    <Empty>Nenhum abastecimento ou manutenção registrado.</Empty>
                  ) : (
                    <div className="item-list">
                      {vehicleLogs.map((log) => (
                        <div key={log.id} className="list-row">
                          <div className="row-main">
                            <strong>{log.description}</strong>
                            <span className="muted-sm">
                              {formatDateBR(log.created_at)}
                              {log.odometer_km
                                ? ` · ${Number(log.odometer_km).toLocaleString("pt-BR")} km`
                                : ""}
                              {log.liters ? ` · ${Number(log.liters).toFixed(2)} L` : ""}
                            </span>
                          </div>
                          <div className="row-actions">
                            <span className="row-amount negative">
                              -{money(Number(log.amount))}
                            </span>
                            <button
                              type="button"
                              className="icon-btn"
                              onClick={() => deleteVehicleLog(log)}
                              title="Excluir registro"
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            </div>
          )}

          {activeView === "goals" && (
            <div className="split-grid">
              <section className="panel-card">
                <h2>Nova meta financeira</h2>
                <form onSubmit={addGoal} className="form-stack">
                  <label>
                    Título da meta
                    <input
                      type="text"
                      value={goalTitle}
                      onChange={(e) => setGoalTitle(e.target.value)}
                      placeholder="Ex: Reserva de emergência, Viagem..."
                    />
                  </label>
                  <div className="form-grid-2">
                    <label>
                      Prazo
                      <select
                        value={goalHorizon}
                        onChange={(e) =>
                          setGoalHorizon(e.target.value as "short" | "medium" | "long")
                        }
                      >
                        <option value="short">Curto prazo</option>
                        <option value="medium">Médio prazo</option>
                        <option value="long">Longo prazo</option>
                      </select>
                    </label>
                    <label>
                      Valor alvo (R$)
                      <input
                        type="text"
                        inputMode="decimal"
                        value={goalTarget}
                        onChange={(e) => setGoalTarget(e.target.value)}
                        placeholder="5.000,00"
                      />
                    </label>
                  </div>
                  <div className="form-grid-2">
                    <label>
                      Valor inicial (R$)
                      <input
                        type="text"
                        inputMode="decimal"
                        value={goalInitial}
                        onChange={(e) => setGoalInitial(e.target.value)}
                      />
                    </label>
                    <label>
                      Prazo final (opcional)
                      <input
                        type="date"
                        value={goalDeadline}
                        onChange={(e) => setGoalDeadline(e.target.value)}
                      />
                    </label>
                  </div>
                  <button type="submit" className="btn-primary" disabled={busy}>
                    Criar meta
                  </button>
                </form>
              </section>

              <section className="panel-card">
                <h2>Metas ativas</h2>
                {goals.length === 0 ? (
                  <Empty>Nenhuma meta cadastrada ainda.</Empty>
                ) : (
                  <div className="item-list">
                    {goals.map((g) => {
                      const pct = Math.min(
                        100,
                        Math.round(
                          (Number(g.current_amount || 0) / Number(g.target_amount || 1)) * 100
                        )
                      );
                      return (
                        <div key={g.id} className="limit-block">
                          <div className="list-row">
                            <div>
                              <strong>{g.title}</strong>
                              <div className="muted-sm">
                                {money(Number(g.current_amount))} de{" "}
                                {money(Number(g.target_amount))} ({pct}%)
                              </div>
                            </div>
                            <button
                              type="button"
                              className="icon-btn"
                              onClick={() => deleteGoal(g.id)}
                              title="Excluir meta"
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                          <div className="progress-track">
                            <div className="progress-fill" style={{ width: `${pct}%` }} />
                          </div>
                          <div className="deposit-row">
                            <input
                              type="text"
                              inputMode="decimal"
                              value={goalDepositInputs[g.id] || ""}
                              onChange={(e) =>
                                setGoalDepositInputs((prev) => ({
                                  ...prev,
                                  [g.id]: e.target.value,
                                }))
                              }
                              placeholder="Valor para guardar (R$)"
                            />
                            <button
                              type="button"
                              className="btn-small-primary"
                              onClick={() => addGoalDeposit(g)}
                              disabled={busy}
                            >
                              Guardar
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          )}

          {activeView === "history" && (
            <div className="page-stack">
              <section className="panel-card">
                <div className="panel-head">
                  <h2>Histórico mensal</h2>
                  <select
                    value={selectedMonth}
                    onChange={(e) => setSelectedMonth(e.target.value)}
                  >
                    {availableMonths.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="stats-grid-3">
                  <StatCard
                    label="Entradas"
                    value={money(historyData.income)}
                    detail={`Mês ${selectedMonth}`}
                    tone="positive"
                  />
                  <StatCard
                    label="Saídas"
                    value={money(historyData.expense)}
                    detail={`Mês ${selectedMonth}`}
                    tone="negative"
                  />
                  <StatCard
                    label="Resultado líquido"
                    value={money(historyData.balance)}
                    detail={`Mês ${selectedMonth}`}
                    tone={historyData.balance >= 0 ? "positive" : "negative"}
                  />
                </div>
              </section>

              <section className="panel-card">
                <h2>Lançamentos de {selectedMonth}</h2>
                {historyData.list.length === 0 ? (
                  <Empty>Sem lançamentos neste mês.</Empty>
                ) : (
                  <div className="item-list">
                    {historyData.list.map((tx) => (
                      <div key={tx.id} className="list-row">
                        <div className="row-main">
                          <strong>{tx.description}</strong>
                          <span className="muted-sm">
                            {tx.category} · {formatDateBR(tx.created_at)}
                          </span>
                        </div>
                        <span
                          className={`row-amount ${
                            tx.kind === "income" ? "positive" : "negative"
                          }`}
                        >
                          {tx.kind === "income" ? "+" : "-"}
                          {money(Number(tx.amount))}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {activeView === "assistant" && (
            <section className="panel-card chat-panel">
              <h2>Consultor financeiro e Gol G4</h2>

              <div className="prompt-chips">
                {quickPrompts.map((q) => (
                  <button
                    key={q}
                    type="button"
                    className="chip-btn"
                    onClick={() => void sendAssistantMessage(q)}
                    disabled={assistantLoading}
                  >
                    {q}
                  </button>
                ))}
              </div>

              <div className="chat-log">
                {chatHistory.map((m, idx) => (
                  <div
                    key={idx}
                    className={`chat-bubble ${
                      m.role === "user" ? "user-bubble" : "assistant-bubble"
                    }`}
                  >
                    {m.text}
                  </div>
                ))}
                {assistantLoading && (
                  <div className="chat-bubble assistant-bubble">Pensando...</div>
                )}
                <div ref={chatEndRef} />
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void sendAssistantMessage();
                }}
                className="chat-input-row"
              >
                <button
                  type="button"
                  className={`icon-btn ${isListening ? "listening" : ""}`}
                  onClick={toggleVoiceInput}
                  title="Falar por voz"
                >
                  {isListening ? <MicOff size={18} /> : <Mic size={18} />}
                </button>
                <input
                  type="text"
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Ex: gastei 80 de gasolina no gol ou onde posso economizar?"
                />
                <button
                  type="submit"
                  className="btn-primary"
                  disabled={assistantLoading || !message.trim()}
                >
                  <Send size={16} />
                  <span>Enviar</span>
                </button>
              </form>
            </section>
          )}

          {activeView === "family" && (
            <div className="split-grid">
              <section className="panel-card">
                <h2>Código da família</h2>
                <p className="muted">
                  Use este código para conectar membros à carteira e identificar o grupo.
                </p>

                <div className="family-code-box">
                  <div>
                    <span className="muted-sm">Código ativo</span>
                    <div className="code-highlight">{activeFamilyCode}</div>
                  </div>
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={copyFamilyCode}
                  >
                    {copiedCode ? <Check size={16} /> : <Copy size={16} />}
                    <span>{copiedCode ? "Copiado" : "Copiar código"}</span>
                  </button>
                </div>
              </section>

              <section className="panel-card">
                <h2>Membros da carteira ({members.length})</h2>
                {members.length === 0 ? (
                  <Empty>Nenhum membro listado.</Empty>
                ) : (
                  <div className="item-list">
                    {members.map((m) => (
                      <div key={m.user_id} className="list-row">
                        <div>
                          <strong>
                            {m.user_id === sessionUser.id ? "Você" : m.user_id}
                          </strong>
                          <div className="muted-sm">
                            {m.role || "membro"}
                            {m.phone ? ` · WhatsApp: ${m.phone}` : ""}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {activeView === "settings" && (
            <section className="panel-card">
              <h2>Ajustes da carteira</h2>
              <form onSubmit={saveSettings} className="form-stack">
                <div className="form-grid-2">
                  <label>
                    Nome da carteira
                    <input
                      type="text"
                      value={walletNameInput}
                      onChange={(e) => setWalletNameInput(e.target.value)}
                    />
                  </label>
                  <label>
                    Código da família
                    <input
                      type="text"
                      value={walletCodeInput}
                      onChange={(e) => setWalletCodeInput(e.target.value)}
                      placeholder={FAMILY_FALLBACK_CODE}
                    />
                  </label>
                </div>

                <div className="form-grid-3">
                  <label>
                    Teto mensal de gastos (R$)
                    <input
                      type="text"
                      inputMode="decimal"
                      value={expenseLimitInput}
                      onChange={(e) => setExpenseLimitInput(e.target.value)}
                    />
                  </label>
                  <label>
                    Meta mensal de entradas (R$)
                    <input
                      type="text"
                      inputMode="decimal"
                      value={incomeTargetInput}
                      onChange={(e) => setIncomeTargetInput(e.target.value)}
                    />
                  </label>
                  <label>
                    Dias de aviso de contas
                    <input
                      type="number"
                      min={0}
                      max={60}
                      value={billAlertDaysInput}
                      onChange={(e) => setBillAlertDaysInput(e.target.value)}
                    />
                  </label>
                </div>

                <label>
                  Seu telefone (WhatsApp)
                  <input
                    type="tel"
                    value={myPhoneInput}
                    onChange={(e) => setMyPhoneInput(e.target.value)}
                    placeholder="5544999999999"
                  />
                </label>

                <label className="check-row">
                  <input
                    type="checkbox"
                    checked={showAgentBannerInput}
                    onChange={(e) => setShowAgentBannerInput(e.target.checked)}
                  />
                  <span>Exibir banner do assistente</span>
                </label>

                <button type="submit" className="btn-primary" disabled={busy}>
                  Salvar ajustes
                </button>
              </form>
            </section>
          )}
        </main>
      </div>

      <style jsx>{`
        :root,
        :root[data-theme="light"] {
          --bg: #f4f7f5;
          --surface: #ffffff;
          --surface-2: #eef5f0;
          --text: #102018;
          --muted: #56695f;
          --border: #d7e4dc;
          --emerald: #0f764a;
          --emerald-hover: #0b5c39;
          --emerald-soft: rgba(15, 118, 74, 0.12);
          --danger: #c62828;
          --warn-bg: #fff6e5;
          --warn-border: #f3c677;
          --warn-text: #7a4b00;
        }

        :root[data-theme="dark"] {
          --bg: #0b1410;
          --surface: #12211a;
          --surface-2: #182c23;
          --text: #edf6f1;
          --muted: #9db5a8;
          --border: #243d32;
          --emerald: #19a969;
          --emerald-hover: #138a55;
          --emerald-soft: rgba(25, 169, 105, 0.16);
          --danger: #f06464;
          --warn-bg: rgba(245, 158, 11, 0.14);
          --warn-border: rgba(245, 158, 11, 0.35);
          --warn-text: #fcd34d;
        }

        * {
          box-sizing: border-box;
        }

        .app-shell {
          min-height: 100vh;
          display: grid;
          grid-template-columns: 248px minmax(0, 1fr);
          background: var(--bg);
          color: var(--text);
        }

        .sidebar {
          background: var(--surface);
          border-right: 1px solid var(--border);
          padding: 18px 14px;
          display: flex;
          flex-direction: column;
          gap: 16px;
        }

        .brand-header {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 8px;
        }

        .brand-header h2 {
          margin: 2px 0 0;
          font-size: 1.05rem;
        }

        .family-code-pill {
          margin-top: 10px;
          padding: 8px 10px;
          border-radius: 10px;
          background: var(--emerald-soft);
          border: 1px solid var(--border);
          display: flex;
          align-items: center;
          justify-content: space-between;
          font-size: 0.85rem;
        }

        .nav-list {
          display: flex;
          flex-direction: column;
          gap: 4px;
        }

        .nav-item {
          display: flex;
          align-items: center;
          gap: 10px;
          width: 100%;
          padding: 10px 12px;
          border-radius: 10px;
          border: 0;
          background: transparent;
          color: var(--muted);
          font-size: 0.92rem;
          text-align: left;
          cursor: pointer;
        }

        .nav-item:hover {
          background: var(--surface-2);
          color: var(--text);
        }

        .nav-item.active {
          background: var(--emerald-soft);
          color: var(--emerald);
          font-weight: 600;
        }

        .sidebar-footer {
          margin-top: auto;
          display: flex;
          flex-direction: column;
          gap: 8px;
          padding-top: 12px;
          border-top: 1px solid var(--border);
        }

        .user-email {
          font-size: 0.78rem;
          color: var(--muted);
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .main-area {
          min-width: 0;
          display: flex;
          flex-direction: column;
        }

        .topbar {
          background: var(--surface);
          border-bottom: 1px solid var(--border);
          padding: 14px 24px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          flex-wrap: wrap;
        }

        .topbar h1 {
          margin: 2px 0 0;
          font-size: 1.3rem;
        }

        .topbar-actions {
          display: flex;
          align-items: center;
          gap: 10px;
        }

        .code-badge {
          padding: 6px 10px;
          border-radius: 999px;
          background: var(--emerald-soft);
          color: var(--emerald);
          font-size: 0.82rem;
          font-weight: 600;
        }

        .content-container {
          width: 100%;
          max-width: 1240px;
          margin: 0 auto;
          padding: 20px 24px 36px;
        }

        .page-stack {
          display: flex;
          flex-direction: column;
          gap: 18px;
        }

        .stats-grid-3 {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 16px;
        }

        .home-main-grid {
          display: grid;
          grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr);
          gap: 18px;
          align-items: start;
        }

        .split-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 18px;
          align-items: start;
        }

        .stat-card,
        .panel-card {
          background: var(--surface);
          border: 1px solid var(--border);
          border-radius: 14px;
          padding: 18px;
          min-width: 0;
        }

        .stat-top {
          font-size: 0.86rem;
          color: var(--muted);
        }

        .stat-value {
          margin-top: 8px;
          font-size: 1.55rem;
          font-weight: 700;
        }

        .stat-detail {
          margin-top: 6px;
          font-size: 0.82rem;
          color: var(--muted);
        }

        .positive {
          color: var(--emerald);
        }

        .negative {
          color: var(--danger);
        }

        .panel-card h2 {
          margin: 0 0 14px;
          font-size: 1.05rem;
          display: flex;
          align-items: center;
          gap: 8px;
        }

        .panel-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          margin-bottom: 14px;
        }

        .panel-head h2 {
          margin: 0;
        }

        .form-stack {
          display: flex;
          flex-direction: column;
          gap: 12px;
        }

        .form-grid-2 {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 12px;
        }

        .form-grid-3 {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 12px;
        }

        .span-2 {
          grid-column: 1 / -1;
        }

        label {
          display: flex;
          flex-direction: column;
          gap: 6px;
          font-size: 0.86rem;
          color: var(--muted);
          min-width: 0;
        }

        input,
        select {
          width: 100%;
          min-height: 40px;
          padding: 8px 12px;
          border-radius: 10px;
          border: 1px solid var(--border);
          background: var(--bg);
          color: var(--text);
          font-size: 0.92rem;
          line-height: 1.25;
        }

        .check-row {
          flex-direction: row;
          align-items: center;
          gap: 8px;
          color: var(--text);
          cursor: pointer;
        }

        .check-row input {
          width: auto;
          min-height: auto;
        }

        .btn-primary {
          min-height: 42px;
          padding: 10px 16px;
          border-radius: 10px;
          border: 0;
          background: var(--emerald);
          color: #ffffff;
          font-weight: 600;
          font-size: 0.92rem;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          cursor: pointer;
        }

        .btn-primary:hover:not(:disabled) {
          background: var(--emerald-hover);
        }

        .btn-secondary {
          min-height: 40px;
          padding: 8px 14px;
          border-radius: 10px;
          border: 1px solid var(--emerald);
          background: var(--emerald-soft);
          color: var(--emerald);
          font-weight: 600;
          cursor: pointer;
        }

        .btn-small-primary {
          padding: 6px 10px;
          border-radius: 8px;
          border: 0;
          background: var(--emerald);
          color: #ffffff;
          font-size: 0.8rem;
          font-weight: 600;
          display: inline-flex;
          align-items: center;
          gap: 4px;
          cursor: pointer;
        }

        .btn-ghost,
        .icon-btn,
        .icon-mini-btn {
          border-radius: 8px;
          border: 1px solid var(--border);
          background: var(--surface-2);
          color: var(--text);
          padding: 7px 10px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
          cursor: pointer;
          font-size: 0.84rem;
        }

        .icon-mini-btn {
          padding: 5px 7px;
        }

        .link-btn {
          border: 0;
          background: transparent;
          color: var(--emerald);
          font-weight: 600;
          font-size: 0.86rem;
          cursor: pointer;
          padding: 4px 0;
        }

        .full-width {
          width: 100%;
        }

        .item-list {
          display: flex;
          flex-direction: column;
          gap: 10px;
        }

        .list-row {
          padding: 10px 12px;
          border-radius: 10px;
          background: var(--surface-2);
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          min-width: 0;
        }

        .row-main {
          display: flex;
          flex-direction: column;
          min-width: 0;
        }

        .row-main strong {
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .row-actions {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-shrink: 0;
        }

        .row-amount {
          font-weight: 700;
          font-size: 0.92rem;
          white-space: nowrap;
        }

        .muted {
          color: var(--muted);
        }

        .muted-sm {
          font-size: 0.8rem;
          color: var(--muted);
        }

        .eyebrow {
          font-size: 0.72rem;
          text-transform: uppercase;
          letter-spacing: 0.06em;
          color: var(--emerald);
          font-weight: 700;
        }

        .alert-banner {
          margin: 14px 24px 0;
          padding: 12px 16px;
          border-radius: 12px;
          background: var(--warn-bg);
          border: 1px solid var(--warn-border);
          color: var(--warn-text);
          display: flex;
          align-items: center;
          gap: 10px;
          font-size: 0.88rem;
        }

        .notice-banner {
          margin: 12px 24px 0;
          padding: 10px 16px;
          border-radius: 12px;
          background: var(--emerald-soft);
          border: 1px solid var(--emerald);
          color: var(--text);
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          font-size: 0.88rem;
        }

        .notice-banner button {
          border: 0;
          background: transparent;
          color: var(--emerald);
          font-weight: 700;
          cursor: pointer;
        }

        .empty-state {
          padding: 20px;
          text-align: center;
          color: var(--muted);
          background: var(--surface-2);
          border-radius: 10px;
          font-size: 0.88rem;
        }

        .limit-block {
          padding: 10px 12px;
          border-radius: 10px;
          background: var(--surface-2);
          display: flex;
          flex-direction: column;
          gap: 8px;
        }

        .progress-track {
          height: 8px;
          border-radius: 999px;
          background: var(--border);
          overflow: hidden;
        }

        .progress-fill {
          height: 100%;
          background: var(--emerald);
        }

        .progress-fill.over {
          background: var(--danger);
        }

        .deposit-row {
          display: flex;
          gap: 8px;
        }

        .filter-pills,
        .prompt-chips {
          display: flex;
          flex-wrap: wrap;
          gap: 8px;
        }

        .pill-btn,
        .chip-btn {
          padding: 6px 12px;
          border-radius: 999px;
          border: 1px solid var(--border);
          background: var(--surface-2);
          color: var(--text);
          font-size: 0.82rem;
          cursor: pointer;
        }

        .pill-btn.active {
          background: var(--emerald);
          border-color: var(--emerald);
          color: #ffffff;
        }

        .chat-log {
          min-height: 280px;
          max-height: 440px;
          overflow-y: auto;
          display: flex;
          flex-direction: column;
          gap: 10px;
          padding: 12px 0;
        }

        .chat-bubble {
          max-width: 82%;
          padding: 10px 14px;
          border-radius: 14px;
          font-size: 0.9rem;
          line-height: 1.45;
          white-space: pre-wrap;
        }

        .user-bubble {
          align-self: flex-end;
          background: var(--emerald);
          color: #ffffff;
        }

        .assistant-bubble {
          align-self: flex-start;
          background: var(--surface-2);
          color: var(--text);
        }

        .chat-input-row {
          display: flex;
          gap: 8px;
          margin-top: 8px;
        }

        .family-code-box {
          margin-top: 12px;
          padding: 14px;
          border-radius: 12px;
          background: var(--surface-2);
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
        }

        .code-highlight {
          font-size: 1.25rem;
          font-weight: 700;
          color: var(--emerald);
        }

        .auth-shell {
          min-height: 100vh;
          display: grid;
          place-items: center;
          padding: 20px;
          background: var(--bg);
          color: var(--text);
        }

        .auth-card {
          width: 100%;
          max-width: 420px;
          background: var(--surface);
          border: 1px solid var(--border);
          border-radius: 16px;
          padding: 24px;
          display: flex;
          flex-direction: column;
          gap: 14px;
        }

        .auth-top-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
        }

        .auth-card h1 {
          margin: 0;
          font-size: 1.35rem;
        }

        .divider-or {
          text-align: center;
          font-size: 0.8rem;
          color: var(--muted);
        }

        .notice-box {
          margin: 0;
          padding: 10px 12px;
          border-radius: 10px;
          background: var(--emerald-soft);
          font-size: 0.85rem;
        }

        @media (max-width: 920px) {
          .app-shell {
            grid-template-columns: 1fr;
          }

          .sidebar {
            border-right: 0;
            border-bottom: 1px solid var(--border);
          }

          .nav-list {
            flex-direction: row;
            overflow-x: auto;
            padding-bottom: 4px;
          }

          .nav-item {
            width: auto;
            white-space: nowrap;
          }

          .stats-grid-3,
          .home-main-grid,
          .split-grid,
          .form-grid-2,
          .form-grid-3 {
            grid-template-columns: 1fr;
          }

          .content-container,
          .topbar,
          .alert-banner,
          .notice-banner {
            margin-left: 0;
            margin-right: 0;
            padding-left: 14px;
            padding-right: 14px;
          }
        }
      `}</style>
    </div>
  );
}
