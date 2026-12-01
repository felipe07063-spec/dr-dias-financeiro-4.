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
  LogOut,
  Plus,
} from "lucide-react";
import { supabase } from "@/lib/supabase";

export type AdvisorMessage = {
  role: "user" | "assistant";
  text: string;
};

type AdvisorAction = {
  type?: "add_transaction" | "add_fuel";
  description?: string;
  amount?: number;
  kind?: "income" | "expense";
  category?: string;
  fuel_type?: "gasoline" | "ethanol";
};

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

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}
interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
}
interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}
interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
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

const money = (n: number) =>
  Number(n || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const parseBRLAmount = (raw: string): number => {
  const cleaned = raw
    .trim()
    .replace(/\s+/g, "")
    .replace(/\./g, "")
    .replace(",", ".");
  const value = Number(cleaned);
  return Number.isFinite(value) ? value : NaN;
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

const daysUntilDate = (yyyyMmDd: string): number => {
  const [y, m, d] = yyyyMmDd.split("-").map(Number);
  if (!y || !m || !d) return 0;
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const target = new Date(y, m - 1, d).getTime();
  return Math.round((target - startOfToday) / (1000 * 60 * 60 * 24));
};

const addMonthsToDate = (baseDateStr: string, monthsToAdd: number): string => {
  const [y, m, d] = baseDateStr.split("-").map(Number);
  const dt = new Date(y || 2026, (m || 1) - 1 + monthsToAdd, d || 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(
    dt.getDate()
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
  const [familyJoinCode, setFamilyJoinCode] = useState("");

  const [transactions, setTransactions] = useState<Tx[]>([]);
  const [futureBills, setFutureBills] = useState<FutureBill[]>([]);
  const [categoryLimits, setCategoryLimits] = useState<CategoryLimit[]>([]);
  const [goals, setGoals] = useState<SavingsGoal[]>([]);
  const [vehicle, setVehicle] = useState<VehicleInfo>(DEFAULT_VEHICLE);
  const [vehicleLogs, setVehicleLogs] = useState<VehicleLog[]>([]);

  const [activeView, setActiveView] = useState<ViewId>("home");

  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [kind, setKind] = useState<"expense" | "income">("expense");
  const [category, setCategory] = useState("Alimentação");
  const [filter, setFilter] = useState<"all" | "income" | "expense">("all");

  const [billDescription, setBillDescription] = useState("");
  const [billAmount, setBillAmount] = useState("");
  const [billCategory, setBillCategory] = useState("Contas");
  const [billDueDate, setBillDueDate] = useState(today());
  const [billInstallments, setBillInstallments] = useState("1");
  const [billIsTotalAmount, setBillIsTotalAmount] = useState(true);
  const [billRecurring, setBillRecurring] = useState(false);

  const [limitCategory, setLimitCategory] = useState("Restaurantes");
  const [limitValue, setLimitValue] = useState("");

  const [goalTitle, setGoalTitle] = useState("");
  const [goalHorizon, setGoalHorizon] = useState<"short" | "medium" | "long">("short");
  const [goalTarget, setGoalTarget] = useState("");
  const [goalInitial, setGoalInitial] = useState("0");
  const [goalDeadline, setGoalDeadline] = useState("");
  const [goalDepositInputs, setGoalDepositInputs] = useState<Record<string, string>>({});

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

  const [selectedMonth, setSelectedMonth] = useState(monthNow);
  const [message, setMessage] = useState("");
  const [assistantLoading, setAssistantLoading] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const [chatHistory, setChatHistory] = useState<AdvisorMessage[]>([
    {
      role: "assistant",
      text: "Oi! Estou acompanhando seus lançamentos, metas e o Gol G4. Pode me perguntar onde cortar gastos, quanto investir por mês ou pedir para registrar um gasto ou abastecimento.",
    },
  ]);

  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [walletNameInput, setWalletNameInput] = useState(DEFAULT_SETTINGS.walletDisplayName);
  const [expenseLimitInput, setExpenseLimitInput] = useState("3.000,00");
  const [incomeTargetInput, setIncomeTargetInput] = useState("5.000,00");
  const [billAlertDaysInput, setBillAlertDaysInput] = useState("5");
  const [showAgentBannerInput, setShowAgentBannerInput] = useState(true);
  const [myPhoneInput, setMyPhoneInput] = useState("");

  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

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
      document.documentElement.setAttribute("data-theme", "light");
    }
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

  const loadAllWalletData = useCallback(async (id: string, userId?: string) => {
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
      setExpenseLimitInput(expLim.toLocaleString("pt-BR", { minimumFractionDigits: 2 }));
      setIncomeTargetInput(incTgt.toLocaleString("pt-BR", { minimumFractionDigits: 2 }));
      setBillAlertDaysInput(String(alertDays));
      setShowAgentBannerInput(showBanner);
    } else {
      setWalletMeta({ id });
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

    if (!logsRes.error) setVehicleLogs((logsRes.data || []) as VehicleLog[]);
  }, []);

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

  async function authSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setNotice("");

    if (!supabase) {
      setNotice("Configure o Supabase nas variáveis de ambiente.");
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

  async function signOut() {
    if (!supabase) return;
    await supabase.auth.signOut();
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

  async function joinWalletByCode(codeToUse: string, clearAfter?: () => void) {
    const cleanCode = codeToUse.trim().toUpperCase();
    if (!supabase || !cleanCode) {
      setNotice("Digite o código de convite da carteira.");
      return;
    }
    setBusy(true);
    setNotice("");
    const { error } = await supabase.rpc("join_family_wallet", {
      invite_code_input: cleanCode,
    });
    if (error) {
      setNotice(error.message);
    } else {
      if (clearAfter) clearAfter();
      setNotice("Você entrou na carteira com sucesso.");
      await loadWallet();
    }
    setBusy(false);
  }

  async function joinWallet(e?: FormEvent) {
    if (e) e.preventDefault();
    await joinWalletByCode(inviteCode, () => setInviteCode(""));
  }

  async function joinFamilyWalletSubmit(e: FormEvent) {
    e.preventDefault();
    await joinWalletByCode(familyJoinCode, () => setFamilyJoinCode(""));
  }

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
      if (!supabase || !walletId) return null;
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
    const { error } = await supabase.rpc("pay_future_bill", { p_bill_id: bill.id });
    if (error) {
      setNotice(error.message);
    } else {
      if (bill.is_recurring) {
        await supabase.from("future_bills").insert({
          wallet_id: walletId,
          description: bill.description,
          amount: Number(bill.amount),
          category: bill.category,
          due_date: addMonthsToDate(bill.due_date, 1),
          is_recurring: true,
          created_by: sessionUser?.id,
        });
      }
      await loadAllWalletData(walletId, sessionUser?.id);
      setNotice(
        bill.is_recurring
          ? "Conta paga e próxima recorrência agendada para o mês que vem."
          : "Conta paga e lançada como despesa."
      );
    }
    setBusy(false);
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

  async function addGoal(e: FormEvent) {
    e.preventDefault();
    const target = parseBRLAmount(goalTarget);
    const initial = parseBRLAmount(goalInitial || "0");
    if (!supabase || !walletId || !goalTitle.trim() || !Number.isFinite(target) || target <= 0) {
      setNotice("Informe o nome e o valor alvo da meta.");
      return;
    }
    setBusy(true);
    const { error } = await supabase.from("savings_goals").insert({
      wallet_id: walletId,
      title: goalTitle.trim(),
      horizon: goalHorizon,
      target_amount: target,
      current_amount: Number.isFinite(initial) && initial >= 0 ? initial : 0,
      deadline: goalDeadline || null,
    });
    if (error) {
      setNotice(error.message);
    } else {
      setGoalTitle("");
      setGoalTarget("");
      setGoalInitial("0");
      setGoalDeadline("");
      await loadAllWalletData(walletId, sessionUser?.id);
      setNotice("Meta criada.");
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
    }) => {
      if (!supabase || !walletId || !Number.isFinite(val) || val <= 0) return null;

      const unitPrice =
        pricePerLiter && pricePerLiter > 0
          ? pricePerLiter
          : type === "gasoline"
          ? parseBRLAmount(fuelPricePerLiter) || 5.89
          : parseBRLAmount(ethanolPricePerLiter) || 4.09;

      const liters = unitPrice > 0 ? Number((val / unitPrice).toFixed(2)) : null;
      const fuelName = type === "gasoline" ? "Gasolina" : "Etanol";
      const desc = liters
        ? `Gol G4 · ${fuelName} (${liters.toString().replace(".", ",")}L)`
        : `Gol G4 · ${fuelName}`;

      const { data: txData, error: txError } = await supabase
        .from("transactions")
        .insert({
          wallet_id: walletId,
          description: desc,
          amount: val,
          kind: "expense",
          category: "Combustível",
          created_by: sessionUser?.id,
        })
        .select("id")
        .single();

      if (txError) {
        setNotice(txError.message);
        return null;
      }

      const resolvedKm =
        km && km > 0 ? Math.round(km) : Number(vehicle.current_odometer) || null;

      await supabase.from("vehicle_logs").insert({
        wallet_id: walletId,
        transaction_id: txData.id,
        log_type: "fuel",
        description: desc,
        amount: val,
        odometer_km: resolvedKm,
        fuel_type: type,
        price_per_liter: unitPrice,
        liters,
      });

      if (resolvedKm && resolvedKm > 0) {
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
      return desc;
    },
    [
      walletId,
      sessionUser?.id,
      vehicle,
      fuelPricePerLiter,
      ethanolPricePerLiter,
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
    const km = Number(fuelOdometer) > 0 ? Number(fuelOdometer) : undefined;
    const label = await registerFuel({ val, type: fuelType, km });
    if (label) {
      setFuelAmount("");
      setNotice(`${label} registrado.`);
    }
    setBusy(false);
  }

  async function handleMaintenanceSubmit(e: FormEvent) {
    e.preventDefault();
    const val = parseBRLAmount(maintAmount);
    if (!supabase || !walletId || !maintDesc.trim() || !Number.isFinite(val) || val <= 0) {
      setNotice("Preencha descrição e valor da manutenção.");
      return;
    }

    setBusy(true);
    const kmNow =
      Number(maintOdometer) > 0
        ? Math.round(Number(maintOdometer))
        : Number(vehicle.current_odometer) || 0;
    const kmInterval = Math.max(0, Math.round(Number(maintKmInterval) || 0));
    const monthsInterval = Math.max(0, Math.round(Number(maintMonthsInterval) || 0));

    const nextDueKm = kmInterval > 0 ? kmNow + kmInterval : null;
    const nextDueDate = monthsInterval > 0 ? addMonthsToDate(today(), monthsInterval) : null;

    const { data: txData, error: txError } = await supabase
      .from("transactions")
      .insert({
        wallet_id: walletId,
        description: `Gol G4 · ${maintDesc.trim()}`,
        amount: val,
        kind: "expense",
        category: "Veículo",
        created_by: sessionUser?.id,
      })
      .select("id")
      .single();

    if (txError) {
      setNotice(txError.message);
      setBusy(false);
      return;
    }

    const { error: logError } = await supabase.from("vehicle_logs").insert({
      wallet_id: walletId,
      transaction_id: txData.id,
      log_type: "maintenance",
      description: maintDesc.trim(),
      amount: val,
      odometer_km: kmNow || null,
      next_due_km: nextDueKm,
      next_due_date: nextDueDate,
    });

    if (logError) {
      setNotice(logError.message);
    } else {
      if (kmNow > 0) {
        await supabase.from("vehicles").upsert(
          {
            wallet_id: walletId,
            name: vehicle.name || DEFAULT_VEHICLE.name,
            year: vehicle.year || 2008,
            engine: vehicle.engine || DEFAULT_VEHICLE.engine,
            current_odometer: kmNow,
            plate: vehicle.plate || null,
          },
          { onConflict: "wallet_id" }
        );
      }
      setMaintAmount("");
      await loadAllWalletData(walletId, sessionUser?.id);
      setNotice("Manutenção registrada com alerta de próxima troca.");
    }
    setBusy(false);
  }

  async function saveSettings(e: FormEvent) {
    e.preventDefault();
    if (!supabase || !walletId || !sessionUser) return;
    const expLim = parseBRLAmount(expenseLimitInput);
    const incTgt = parseBRLAmount(incomeTargetInput);
    const alertDays = Math.max(0, Math.min(60, Math.round(Number(billAlertDaysInput) || 5)));

    setBusy(true);
    const { error } = await supabase
      .from("wallets")
      .update({
        name: walletNameInput.trim() || DEFAULT_SETTINGS.walletDisplayName,
        expense_limit: Number.isFinite(expLim) && expLim > 0 ? expLim : 3000,
        income_target: Number.isFinite(incTgt) && incTgt > 0 ? incTgt : 5000,
        bill_alert_days: alertDays,
        show_agent_banner: showAgentBannerInput,
      })
      .eq("id", walletId);

    if (myPhoneInput.trim()) {
      await supabase
        .from("wallet_members")
        .update({ phone: myPhoneInput.trim() })
        .eq("wallet_id", walletId)
        .eq("user_id", sessionUser.id);
    }

    if (error) {
      setNotice(error.message);
    } else {
      await loadAllWalletData(walletId, sessionUser.id);
      setNotice("Configurações salvas.");
    }
    setBusy(false);
  }

  const income = useMemo(
    () =>
      transactions
        .filter((t) => t.kind === "income")
        .reduce((acc, t) => acc + Number(t.amount), 0),
    [transactions]
  );

  const expense = useMemo(
    () =>
      transactions
        .filter((t) => t.kind === "expense")
        .reduce((acc, t) => acc + Number(t.amount), 0),
    [transactions]
  );

  const balance = income - expense;

  const currentMonthTx = useMemo(
    () => transactions.filter((t) => toLocalYearMonth(t.created_at) === monthNow),
    [transactions]
  );

  const currentMonthIncome = useMemo(
    () =>
      currentMonthTx
        .filter((t) => t.kind === "income")
        .reduce((acc, t) => acc + Number(t.amount), 0),
    [currentMonthTx]
  );

  const currentMonthExpense = useMemo(
    () =>
      currentMonthTx
        .filter((t) => t.kind === "expense")
        .reduce((acc, t) => acc + Number(t.amount), 0),
    [currentMonthTx]
  );

  const expenseByCategory = useMemo(() => {
    const map: Record<string, number> = {};
    currentMonthTx
      .filter((t) => t.kind === "expense")
      .forEach((t) => {
        map[t.category] = (map[t.category] || 0) + Number(t.amount);
      });
    return Object.entries(map).sort((a, b) => b[1] - a[1]);
  }, [currentMonthTx]);

  const filteredTx = useMemo(() => {
    if (filter === "all") return transactions;
    return transactions.filter((t) => t.kind === filter);
  }, [transactions, filter]);

  const openBills = useMemo(() => futureBills.filter((b) => !b.paid), [futureBills]);
  const paidBills = useMemo(() => futureBills.filter((b) => b.paid), [futureBills]);
  const openBillsTotal = useMemo(
    () => openBills.reduce((acc, b) => acc + Number(b.amount), 0),
    [openBills]
  );

  const urgentBills = useMemo(
    () =>
      openBills.filter((b) => {
        const d = daysUntilDate(b.due_date);
        return d <= settings.billAlertDays;
      }),
    [openBills, settings.billAlertDays]
  );

  const maintenanceAlerts = useMemo(() => {
    const kmNow = Number(vehicle.current_odometer) || 0;
    return vehicleLogs
      .filter((l) => l.log_type === "maintenance" && (l.next_due_km || l.next_due_date))
      .map((l) => ({
        log: l,
        alert: getMaintenanceAlert({
          currentKm: kmNow,
          nextDueKm: l.next_due_km,
          nextDueDate: l.next_due_date,
        }),
      }));
  }, [vehicleLogs, vehicle.current_odometer]);

  const topNotifications = useMemo(() => {
    const list: { id: string; tone: "danger" | "warning"; text: string }[] = [];

    if (settings.expenseLimit > 0) {
      const pct = (currentMonthExpense / settings.expenseLimit) * 100;
      if (pct >= 100) {
        list.push({
          id: "monthly-limit-exceeded",
          tone: "danger",
          text: `Teto mensal estourado: você gastou ${money(currentMonthExpense)} de ${money(settings.expenseLimit)} (${Math.round(pct)}%).`,
        });
      } else if (pct >= 80) {
        list.push({
          id: "monthly-limit-near",
          tone: "warning",
          text: `Atenção ao teto mensal: você já usou ${Math.round(pct)}% (${money(currentMonthExpense)} de ${money(settings.expenseLimit)}).`,
        });
      }
    }

    categoryLimits.forEach((lim) => {
      const spent = currentMonthTx
        .filter((t) => t.kind === "expense" && t.category === lim.category)
        .reduce((acc, t) => acc + Number(t.amount), 0);
      if (lim.monthly_limit > 0) {
        const pct = (spent / Number(lim.monthly_limit)) * 100;
        if (pct >= 100) {
          list.push({
            id: `cat-over-${lim.id}`,
            tone: "danger",
            text: `Limite de ${lim.category} atingido/excedido: ${money(spent)} de ${money(lim.monthly_limit)}.`,
          });
        } else if (pct >= 80) {
          list.push({
            id: `cat-warn-${lim.id}`,
            tone: "warning",
            text: `${lim.category} em ${Math.round(pct)}% do limite mensal (${money(spent)} de ${money(lim.monthly_limit)}).`,
          });
        }
      }
    });

    if (settings.showAgentBanner && urgentBills.length > 0) {
      list.push({
        id: "urgent-bills",
        tone: "warning",
        text: `Contas próximas do vencimento: ${urgentBills
          .map((b) => `${b.description} (${money(Number(b.amount))} · ${b.due_date})`)
          .join(" | ")}`,
      });
    }

    maintenanceAlerts
      .filter((m) => m.alert.status !== "ok")
      .forEach((m) => {
        list.push({
          id: `maint-${m.log.id}`,
          tone: m.alert.status === "overdue" ? "danger" : "warning",
          text: `Gol G4 · ${m.log.description}: ${m.alert.label}.`,
        });
      });

    return list;
  }, [
    settings.expenseLimit,
    settings.showAgentBanner,
    currentMonthExpense,
    categoryLimits,
    currentMonthTx,
    urgentBills,
    maintenanceAlerts,
  ]);

  const vehicleTotalSpent = useMemo(
    () => vehicleLogs.reduce((acc, l) => acc + Number(l.amount), 0),
    [vehicleLogs]
  );

  const fuelLogs = useMemo(
    () => vehicleLogs.filter((l) => l.log_type === "fuel"),
    [vehicleLogs]
  );

  const ethanolVsGasRecommendation = useMemo(() => {
    const gas = parseBRLAmount(fuelPricePerLiter);
    const eth = parseBRLAmount(ethanolPricePerLiter);
    if (!Number.isFinite(gas) || !Number.isFinite(eth) || gas <= 0 || eth <= 0) {
      return "Informe preços válidos de gasolina e etanol.";
    }
    const ratio = eth / gas;
    if (ratio <= 0.7) {
      return `Etanol compensa (${Math.round(ratio * 100)}% do preço da gasolina — abaixo de 70%).`;
    }
    return `Gasolina tende a render melhor (${Math.round(ratio * 100)}% do preço da gasolina — acima de 70%).`;
  }, [fuelPricePerLiter, ethanolPricePerLiter]);

  const availableMonths = useMemo(() => {
    const set = new Set<string>([monthNow]);
    transactions.forEach((t) => set.add(toLocalYearMonth(t.created_at)));
    return Array.from(set).sort().reverse();
  }, [transactions]);

  const historyTx = useMemo(
    () => transactions.filter((t) => toLocalYearMonth(t.created_at) === selectedMonth),
    [transactions, selectedMonth]
  );

  const historyIncome = useMemo(
    () =>
      historyTx
        .filter((t) => t.kind === "income")
        .reduce((acc, t) => acc + Number(t.amount), 0),
    [historyTx]
  );

  const historyExpense = useMemo(
    () =>
      historyTx
        .filter((t) => t.kind === "expense")
        .reduce((acc, t) => acc + Number(t.amount), 0),
    [historyTx]
  );

  function buildLocalFallbackReply(prompt: string): string {
    const monthlySurplus = currentMonthIncome - currentMonthExpense;
    const topCatLine =
      expenseByCategory.length > 0
        ? expenseByCategory
            .slice(0, 3)
            .map(([c, v]) => `${c} (${money(v)})`)
            .join(", ")
        : "nenhuma despesa registrada neste mês";

    return [
      `Resumo atual (${monthNow}): saldo acumulado de ${money(balance)}, entradas no mês de ${money(currentMonthIncome)} e gastos de ${money(currentMonthExpense)} (teto: ${money(settings.expenseLimit)}).`,
      `Maiores categorias do mês: ${topCatLine}.`,
      monthlySurplus > 0
        ? `Sobrou ${money(monthlySurplus)} no mês: você pode direcionar parte disso para reserva de curto prazo (liquidez diária) e o restante para metas de médio/longo prazo.`
        : `No mês atual os gastos estão ${money(Math.abs(monthlySurplus))} acima/no limite das entradas — vale focar em cortar excessos antes de novos aportes.`,
      `Contas em aberto: ${openBills.length} (${money(openBillsTotal)}). Veículo: ${vehicle.name} com ${Number(vehicle.current_odometer || 0).toLocaleString("pt-BR")} km.`,
      `Nota: a rota /api/advisor respondeu indisponível ou sem chave configurada no servidor, então esta análise foi gerada localmente com seus dados. (Pergunta: "${prompt}")`,
    ].join("\n\n");
  }

  function toggleVoice() {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SR = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SR) {
      setNotice("Reconhecimento de voz não disponível neste navegador.");
      return;
    }

    const rec = new SR();
    rec.lang = "pt-BR";
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (event) => {
      const spoken = event.results?.[0]?.[0]?.transcript || "";
      if (spoken) {
        setMessage((prev) => (prev ? `${prev} ${spoken}` : spoken));
      }
    };
    rec.onerror = () => setIsListening(false);
    rec.onend = () => setIsListening(false);

    recognitionRef.current = rec;
    setIsListening(true);
    try {
      rec.start();
    } catch {
      setIsListening(false);
    }
  }

  async function askAdvisor(promptText?: string) {
    const textToSend = (promptText ?? message).trim();
    if (!textToSend || assistantLoading) return;

    const nextHistory: AdvisorMessage[] = [
      ...chatHistory,
      { role: "user", text: textToSend },
    ];
    setChatHistory(nextHistory);
    if (!promptText) setMessage("");
    setAssistantLoading(true);

    try {
      const res = await fetch("/api/advisor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: textToSend,
          history: nextHistory.slice(-8),
          context: {
            balance,
            currentMonthIncome,
            currentMonthExpense,
            expenseLimit: settings.expenseLimit,
            incomeTarget: settings.incomeTarget,
            topCategories: expenseByCategory.slice(0, 6),
            openBillsCount: openBills.length,
            openBillsTotal,
            goals,
            vehicle: {
              name: vehicle.name,
              odometer: vehicle.current_odometer,
              maintenanceAlerts: maintenanceAlerts.map((m) => ({
                description: m.log.description,
                status: m.alert.status,
                label: m.alert.label,
              })),
            },
          },
        }),
      });

      const rawText = await res.text();
      let parsed: {
        reply?: string;
        message?: string;
        error?: string;
        action?: AdvisorAction | null;
      } = {};

      try {
        parsed = rawText ? JSON.parse(rawText) : {};
      } catch {
        parsed = { reply: rawText };
      }

      if (!res.ok) {
        const fallbackReply = buildLocalFallbackReply(textToSend);
        setChatHistory((prev) => [
          ...prev,
          { role: "assistant", text: fallbackReply },
        ]);
      } else {
        let replyText =
          parsed.reply ||
          parsed.message ||
          "Análise concluída, mas a resposta veio vazia. Tente reformular a pergunta.";

        if (parsed.action?.type === "add_fuel" && parsed.action.amount && parsed.action.amount > 0) {
          const createdFuel = await registerFuel({
            val: Number(parsed.action.amount),
            type: parsed.action.fuel_type === "ethanol" ? "ethanol" : "gasoline",
          });
          if (createdFuel) {
            replyText += `\n\nRegistrado automaticamente: ${createdFuel} por ${money(Number(parsed.action.amount))}.`;
          }
        } else if (
          parsed.action?.type === "add_transaction" &&
          parsed.action.amount &&
          parsed.action.amount > 0
        ) {
          const createdTx = await insertTransaction({
            desc: parsed.action.description || "Lançamento via consultor",
            val: Number(parsed.action.amount),
            txKind: parsed.action.kind === "income" ? "income" : "expense",
            txCategory: parsed.action.category || "Outros",
          });
          if (createdTx) {
            replyText += `\n\nLançamento salvo: "${createdTx.description}" (${money(Number(createdTx.amount))}).`;
          }
        }

        setChatHistory((prev) => [...prev, { role: "assistant", text: replyText }]);
      }
    } catch {
      const fallbackReply = buildLocalFallbackReply(textToSend);
      setChatHistory((prev) => [
        ...prev,
        { role: "assistant", text: fallbackReply },
      ]);
    } finally {
      setAssistantLoading(false);
    }
  }

  function copyInviteCode() {
    if (!walletMeta?.invite_code) return;
    void navigator.clipboard?.writeText(walletMeta.invite_code);
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 1800);
  }

  if (!authReady) {
    return (
      <div className="app-shell">
        <div className="auth-box">
          <p className="muted">Carregando sessão...</p>
        </div>
      </div>
    );
  }

  if (!sessionUser) {
    return (
      <div className="app-shell">
        <div className="auth-box">
          <div className="auth-header">
            <h1>Carteira &amp; Consultor</h1>
            <button
              type="button"
              className="btn-ghost"
              onClick={() => toggleTheme()}
              title="Alternar tema"
            >
              {theme === "light" ? <Moon size={16} /> : <Sun size={16} />}
            </button>
          </div>
          <p className="muted">
            {authMode === "login"
              ? "Entre na sua conta para gerenciar lançamentos, contas, metas e o Gol G4."
              : "Crie sua conta para iniciar sua carteira."}
          </p>

          <form onSubmit={authSubmit} className="stack-form">
            <input
              type="email"
              placeholder="Seu e-mail"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
            <input
              type="password"
              placeholder="Sua senha"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
            <button type="submit" className="btn-primary" disabled={busy}>
              {busy
                ? "Processando..."
                : authMode === "login"
                ? "Entrar"
                : "Criar conta"}
            </button>
          </form>

          <div className="auth-switch">
            <button
              type="button"
              className="link-btn"
              onClick={() =>
                setAuthMode((m) => (m === "login" ? "signup" : "login"))
              }
            >
              {authMode === "login"
                ? "Não tem conta? Cadastre-se"
                : "Já tem conta? Entrar"}
            </button>
          </div>

          {notice && <div className="notice-banner">{notice}</div>}
        </div>
      </div>
    );
  }

  if (!walletId) {
    return (
      <div className="app-shell">
        <div className="auth-box">
          <div className="auth-header">
            <h1>Configurar Carteira</h1>
            <button type="button" className="btn-ghost" onClick={signOut}>
              <LogOut size={16} />
            </button>
          </div>
          <p className="muted">
            Crie uma nova carteira ou entre com um código de convite existente.
          </p>

          <button
            type="button"
            className="btn-primary full-width"
            onClick={createWallet}
            disabled={busy}
          >
            <Plus size={16} /> Criar nova carteira
          </button>

          <form onSubmit={joinWallet} className="inline-form mt-12">
            <input
              type="text"
              placeholder="Código de convite (ex: ABC123)"
              value={inviteCode}
              onChange={(e) => setInviteCode(e.target.value)}
            />
            <button type="submit" className="btn-secondary" disabled={busy}>
              Entrar
            </button>
          </form>

          {notice && <div className="notice-banner">{notice}</div>}
        </div>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand-block">
          <div className="brand-title">{settings.walletDisplayName}</div>
          <div className="brand-sub">{sessionUser.email}</div>
        </div>

        <nav className="nav-list" aria-label="Navegação principal">
          {navItems.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              className={`nav-item ${activeView === id ? "active" : ""}`}
              onClick={() => setActiveView(id)}
            >
              <Icon size={17} />
              <span>{label}</span>
            </button>
          ))}
        </nav>

        <div className="sidebar-footer">
          <button
            type="button"
            className="btn-ghost full-width"
            onClick={() => toggleTheme()}
          >
            {theme === "light" ? <Moon size={16} /> : <Sun size={16} />}
            <span>{theme === "light" ? "Tema escuro" : "Tema verde dólar"}</span>
          </button>
          <button type="button" className="btn-ghost full-width" onClick={signOut}>
            <LogOut size={16} />
            <span>Sair</span>
          </button>
        </div>
      </aside>

      <div className="main-column">
        <header className="mobile-header">
          <div>
            <div className="brand-title">{settings.walletDisplayName}</div>
            <div className="brand-sub">Saldo: {money(balance)}</div>
          </div>
          <div className="mobile-header-actions">
            <button
              type="button"
              className="btn-ghost"
              onClick={() => toggleTheme()}
              title="Alternar tema"
            >
              {theme === "light" ? <Moon size={16} /> : <Sun size={16} />}
            </button>
            <button type="button" className="btn-ghost" onClick={signOut} title="Sair">
              <LogOut size={16} />
            </button>
          </div>
        </header>

        <div className="mobile-nav" aria-label="Menu rápido">
          {navItems.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              className={`mobile-nav-pill ${activeView === id ? "active" : ""}`}
              onClick={() => setActiveView(id)}
            >
              <Icon size={15} />
              <span>{label}</span>
            </button>
          ))}
        </div>

        <main className="content-area">
          {topNotifications.length > 0 && (
            <div className="top-alerts-stack" aria-live="polite">
              {topNotifications.map((item) => (
                <div
                  key={item.id}
                  className={`top-alert-bar ${item.tone}`}
                >
                  <AlertTriangle size={17} />
                  <span>{item.text}</span>
                </div>
              ))}
            </div>
          )}

          {notice && (
            <div className="notice-banner" role="status">
              <span>{notice}</span>
              <button
                type="button"
                className="link-btn"
                onClick={() => setNotice("")}
              >
                Fechar
              </button>
            </div>
          )}

          {activeView === "home" && (
            <section className="view-section">
              <div className="view-header">
                <h2>Visão geral</h2>
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => setActiveView("assistant")}
                >
                  <MessageSquareText size={16} /> Falar com o consultor
                </button>
              </div>

              <div className="stats-grid">
                <StatCard
                  label="Saldo acumulado"
                  value={money(balance)}
                  detail={`Entradas ${money(income)} · Saídas ${money(expense)}`}
                  tone={balance >= 0 ? "positive" : "negative"}
                />
                <StatCard
                  label="Gastos no mês"
                  value={money(currentMonthExpense)}
                  detail={`Teto mensal: ${money(settings.expenseLimit)}`}
                  tone={
                    currentMonthExpense > settings.expenseLimit ? "negative" : "positive"
                  }
                />
                <StatCard
                  label="Entradas no mês"
                  value={money(currentMonthIncome)}
                  detail={`Meta mensal: ${money(settings.incomeTarget)}`}
                />
                <StatCard
                  label="Contas em aberto"
                  value={money(openBillsTotal)}
                  detail={`${openBills.length} conta(s) pendente(s)`}
                />
              </div>

              <div className="two-col-grid">
                <div className="panel-card">
                  <h3>Lançamento rápido</h3>
                  <form onSubmit={addTransaction} className="stack-form">
                    <div className="row-two">
                      <select
                        value={kind}
                        onChange={(e) =>
                          setKind(e.target.value as "expense" | "income")
                        }
                      >
                        <option value="expense">Despesa (-)</option>
                        <option value="income">Receita (+)</option>
                      </select>
                      <select
                        value={category}
                        onChange={(e) => setCategory(e.target.value)}
                      >
                        {categories.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>
                    <input
                      type="text"
                      placeholder="Descrição (ex: Mercado, Combustível, Salário)"
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                    />
                    <div className="row-two">
                      <input
                        type="text"
                        inputMode="decimal"
                        placeholder="Valor (ex: 120,50)"
                        value={amount}
                        onChange={(e) => setAmount(e.target.value)}
                      />
                      <button type="submit" className="btn-primary" disabled={busy}>
                        Salvar
                      </button>
                    </div>
                  </form>
                </div>

                <div className="panel-card">
                  <h3>Gastos do mês por categoria</h3>
                  {expenseByCategory.length === 0 ? (
                    <Empty>Sem despesas registradas neste mês.</Empty>
                  ) : (
                    <div className="category-list">
                      {expenseByCategory.slice(0, 6).map(([cat, total]) => {
                        const lim = categoryLimits.find((l) => l.category === cat);
                        const pct =
                          lim && lim.monthly_limit > 0
                            ? Math.min(100, Math.round((total / lim.monthly_limit) * 100))
                            : null;
                        return (
                          <div key={cat} className="category-row">
                            <div className="category-row-top">
                              <span>{cat}</span>
                              <strong>
                                {money(total)}
                                {lim ? ` / ${money(lim.monthly_limit)}` : ""}
                              </strong>
                            </div>
                            {pct !== null && (
                              <div className="progress-track">
                                <div
                                  className={`progress-fill ${pct >= 90 ? "warn" : ""}`}
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </section>
          )}

          {activeView === "expenses" && (
            <section className="view-section">
              <div className="view-header">
                <h2>Despesas e limites por categoria</h2>
              </div>

              <div className="two-col-grid">
                <div className="panel-card">
                  <h3>Definir limite mensal</h3>
                  <form onSubmit={saveCategoryLimit} className="stack-form">
                    <select
                      value={limitCategory}
                      onChange={(e) => setLimitCategory(e.target.value)}
                    >
                      {categories.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      inputMode="decimal"
                      placeholder="Limite mensal (ex: 600,00)"
                      value={limitValue}
                      onChange={(e) => setLimitValue(e.target.value)}
                    />
                    <button type="submit" className="btn-primary" disabled={busy}>
                      Salvar limite
                    </button>
                  </form>
                </div>

                <div className="panel-card">
                  <h3>Limites configurados</h3>
                  {categoryLimits.length === 0 ? (
                    <Empty>Nenhum limite por categoria cadastrado.</Empty>
                  ) : (
                    <div className="list-stack">
                      {categoryLimits.map((item) => {
                        const spent = currentMonthTx
                          .filter(
                            (t) =>
                              t.kind === "expense" && t.category === item.category
                          )
                          .reduce((s, t) => s + Number(t.amount), 0);
                        const ratio = Math.min(
                          100,
                          Math.round((spent / Number(item.monthly_limit)) * 100)
                        );
                        return (
                          <div key={item.id} className="list-item">
                            <div className="list-item-main">
                              <div>
                                <strong>{item.category}</strong>
                                <div className="muted small">
                                  Gasto no mês: {money(spent)} de{" "}
                                  {money(item.monthly_limit)} ({ratio}%)
                                </div>
                              </div>
                              <button
                                type="button"
                                className="btn-ghost"
                                onClick={() => deleteCategoryLimit(item.id)}
                                title="Remover limite"
                              >
                                <Trash2 size={15} />
                              </button>
                            </div>
                            <div className="progress-track mt-8">
                              <div
                                className={`progress-fill ${ratio >= 90 ? "warn" : ""}`}
                                style={{ width: `${ratio}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </section>
          )}

          {activeView === "transactions" && (
            <section className="view-section">
              <div className="view-header">
                <h2>Lançamentos</h2>
                <div className="filter-group">
                  {(["all", "income", "expense"] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      className={`chip-btn ${filter === f ? "active" : ""}`}
                      onClick={() => setFilter(f)}
                    >
                      {f === "all"
                        ? "Todos"
                        : f === "income"
                        ? "Receitas"
                        : "Despesas"}
                    </button>
                  ))}
                </div>
              </div>

              <div className="panel-card">
                <form onSubmit={addTransaction} className="tx-form-grid">
                  <select
                    value={kind}
                    onChange={(e) =>
                      setKind(e.target.value as "expense" | "income")
                    }
                  >
                    <option value="expense">Despesa</option>
                    <option value="income">Receita</option>
                  </select>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                  >
                    {categories.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    placeholder="Descrição"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                  />
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder="Valor (R$)"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                  />
                  <button type="submit" className="btn-primary" disabled={busy}>
                    Adicionar
                  </button>
                </form>
              </div>

              <div className="panel-card">
                {filteredTx.length === 0 ? (
                  <Empty>Nenhum lançamento encontrado.</Empty>
                ) : (
                  <div className="list-stack">
                    {filteredTx.map((t) => (
                      <div key={t.id} className="list-item-row">
                        <div>
                          <strong>{t.description}</strong>
                          <div className="muted small">
                            {t.category} ·{" "}
                            {new Date(t.created_at).toLocaleDateString("pt-BR")}
                          </div>
                        </div>
                        <div className="row-actions">
                          <span
                            className={`amount-badge ${
                              t.kind === "income" ? "positive" : "negative"
                            }`}
                          >
                            {t.kind === "income" ? "+" : "-"}
                            {money(Number(t.amount))}
                          </span>
                          <button
                            type="button"
                            className="btn-ghost"
                            onClick={() => editTransaction(t)}
                            title="Editar"
                          >
                            <Pencil size={15} />
                          </button>
                          <button
                            type="button"
                            className="btn-ghost"
                            onClick={() => deleteTransaction(t.id)}
                            title="Excluir"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          )}

          {activeView === "bills" && (
            <section className="view-section">
              <div className="view-header">
                <h2>Contas a pagar</h2>
              </div>

              <div className="panel-card">
                <h3>Nova conta / parcelamento</h3>
                <form onSubmit={addFutureBill} className="stack-form">
                  <div className="row-two">
                    <input
                      type="text"
                      placeholder="Descrição (ex: Internet, IPVA, Cartão)"
                      value={billDescription}
                      onChange={(e) => setBillDescription(e.target.value)}
                    />
                    <input
                      type="text"
                      inputMode="decimal"
                      placeholder="Valor (ex: 150,00)"
                      value={billAmount}
                      onChange={(e) => setBillAmount(e.target.value)}
                    />
                  </div>

                  <div className="row-three">
                    <select
                      value={billCategory}
                      onChange={(e) => setBillCategory(e.target.value)}
                    >
                      {categories.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                    <input
                      type="date"
                      value={billDueDate}
                      onChange={(e) => setBillDueDate(e.target.value)}
                    />
                    <input
                      type="number"
                      min={1}
                      max={60}
                      placeholder="Parcelas"
                      value={billInstallments}
                      onChange={(e) => setBillInstallments(e.target.value)}
                    />
                  </div>

                  <div className="row-checks">
                    <label className="check-label">
                      <input
                        type="checkbox"
                        checked={billIsTotalAmount}
                        onChange={(e) => setBillIsTotalAmount(e.target.checked)}
                      />
                      <span>Valor informado é o total parcelado</span>
                    </label>
                    <label className="check-label">
                      <input
                        type="checkbox"
                        checked={billRecurring}
                        onChange={(e) => setBillRecurring(e.target.checked)}
                      />
                      <span>Repetir mensalmente ao pagar</span>
                    </label>
                  </div>

                  <button type="submit" className="btn-primary" disabled={busy}>
                    Agendar conta
                  </button>
                </form>
              </div>

              <div className="two-col-grid">
                <div className="panel-card">
                  <h3>Em aberto ({openBills.length})</h3>
                  {openBills.length === 0 ? (
                    <Empty>Nenhuma conta em aberto.</Empty>
                  ) : (
                    <div className="list-stack">
                      {openBills.map((b) => (
                        <div key={b.id} className="list-item-row">
                          <div>
                            <strong>{b.description}</strong>
                            <div className="muted small">
                              {b.category} · Vence em {b.due_date}
                              {b.is_recurring ? " · Recorrente" : ""}
                            </div>
                          </div>
                          <div className="row-actions">
                            <strong>{money(Number(b.amount))}</strong>
                            <button
                              type="button"
                              className="btn-primary small-btn"
                              onClick={() => payFutureBill(b)}
                              disabled={busy}
                            >
                              <CheckCircle2 size={14} /> Pagar
                            </button>
                            <button
                              type="button"
                              className="btn-ghost"
                              onClick={() => deleteFutureBill(b.id)}
                              title="Excluir"
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="panel-card">
                  <h3>Pagas ({paidBills.length})</h3>
                  {paidBills.length === 0 ? (
                    <Empty>Nenhuma conta paga ainda.</Empty>
                  ) : (
                    <div className="list-stack">
                      {paidBills.slice(0, 10).map((b) => (
                        <div key={b.id} className="list-item-row">
                          <div>
                            <strong>{b.description}</strong>
                            <div className="muted small">
                              {b.category} · Vencimento {b.due_date}
                            </div>
                          </div>
                          <span className="amount-badge positive">
                            {money(Number(b.amount))}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </section>
          )}

          {activeView === "vehicle" && (
            <section className="view-section">
              <div className="view-header">
                <h2>
                  {vehicle.name} · {vehicle.engine}
                </h2>
              </div>

              <div className="stats-grid">
                <StatCard
                  label="Odômetro atual"
                  value={`${Number(vehicle.current_odometer || 0).toLocaleString("pt-BR")} km`}
                  detail={vehicle.plate ? `Placa: ${vehicle.plate}` : "Placa não informada"}
                />
                <StatCard
                  label="Total gasto no veículo"
                  value={money(vehicleTotalSpent)}
                  detail={`${vehicleLogs.length} registro(s)`}
                />
                <StatCard
                  label="Abastecimentos"
                  value={String(fuelLogs.length)}
                  detail={ethanolVsGasRecommendation}
                />
              </div>

              {maintenanceAlerts.length > 0 && (
                <div className="panel-card">
                  <h3>Alertas preventivos</h3>
                  <div className="list-stack">
                    {maintenanceAlerts.map(({ log, alert }) => (
                      <div key={log.id} className="list-item-row">
                        <div>
                          <strong>{log.description}</strong>
                          <div className="muted small">
                            {log.next_due_km
                              ? `Próxima em ${Number(log.next_due_km).toLocaleString("pt-BR")} km`
                              : ""}
                            {log.next_due_km && log.next_due_date ? " · " : ""}
                            {log.next_due_date ? `Data: ${log.next_due_date}` : ""}
                          </div>
                        </div>
                        <span className={`status-pill ${alert.status}`}>
                          {alert.label}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="two-col-grid">
                <div className="panel-card">
                  <h3>
                    <Fuel size={16} /> Abastecimento &amp; comparador
                  </h3>
                  <form onSubmit={handleFuelSubmit} className="stack-form">
                    <div className="row-two">
                      <select
                        value={fuelType}
                        onChange={(e) =>
                          setFuelType(e.target.value as "gasoline" | "ethanol")
                        }
                      >
                        <option value="gasoline">Gasolina</option>
                        <option value="ethanol">Etanol</option>
                      </select>
                      <input
                        type="text"
                        inputMode="decimal"
                        placeholder="Valor abastecido (ex: 100,00)"
                        value={fuelAmount}
                        onChange={(e) => setFuelAmount(e.target.value)}
                      />
                    </div>
                    <div className="row-two">
                      <input
                        type="text"
                        inputMode="decimal"
                        placeholder="Preço litro gasolina"
                        value={fuelPricePerLiter}
                        onChange={(e) => setFuelPricePerLiter(e.target.value)}
                      />
                      <input
                        type="text"
                        inputMode="decimal"
                        placeholder="Preço litro etanol"
                        value={ethanolPricePerLiter}
                        onChange={(e) => setEthanolPricePerLiter(e.target.value)}
                      />
                    </div>
                    <input
                      type="number"
                      placeholder="Km atual no painel"
                      value={fuelOdometer}
                      onChange={(e) => setFuelOdometer(e.target.value)}
                    />
                    <button type="submit" className="btn-primary" disabled={busy}>
                      Registrar abastecimento
                    </button>
                  </form>
                </div>

                <div className="panel-card">
                  <h3>
                    <Wrench size={16} /> Manutenção preventiva
                  </h3>
                  <form onSubmit={handleMaintenanceSubmit} className="stack-form">
                    <input
                      type="text"
                      placeholder="Serviço (ex: Troca de óleo e filtro)"
                      value={maintDesc}
                      onChange={(e) => setMaintDesc(e.target.value)}
                    />
                    <div className="row-two">
                      <input
                        type="text"
                        inputMode="decimal"
                        placeholder="Valor (R$)"
                        value={maintAmount}
                        onChange={(e) => setMaintAmount(e.target.value)}
                      />
                      <input
                        type="number"
                        placeholder="Km da troca"
                        value={maintOdometer}
                        onChange={(e) => setMaintOdometer(e.target.value)}
                      />
                    </div>
                    <div className="row-two">
                      <input
                        type="number"
                        placeholder="Avisar a cada (km)"
                        value={maintKmInterval}
                        onChange={(e) => setMaintKmInterval(e.target.value)}
                      />
                      <input
                        type="number"
                        placeholder="Avisar a cada (meses)"
                        value={maintMonthsInterval}
                        onChange={(e) => setMaintMonthsInterval(e.target.value)}
                      />
                    </div>
                    <button type="submit" className="btn-primary" disabled={busy}>
                      Registrar manutenção
                    </button>
                  </form>
                </div>
              </div>

              <div className="panel-card">
                <h3>Odômetro e placa</h3>
                <form onSubmit={saveVehicleProfile} className="row-three">
                  <input
                    type="number"
                    placeholder="Odômetro atual (km)"
                    value={odometerInput}
                    onChange={(e) => setOdometerInput(e.target.value)}
                  />
                  <input
                    type="text"
                    placeholder="Placa (opcional)"
                    value={plateInput}
                    onChange={(e) => setPlateInput(e.target.value)}
                  />
                  <button type="submit" className="btn-secondary" disabled={busy}>
                    Atualizar veículo
                  </button>
                </form>
              </div>
            </section>
          )}

          {activeView === "goals" && (
            <section className="view-section">
              <div className="view-header">
                <h2>Metas financeiras</h2>
              </div>

              <div className="panel-card">
                <h3>Nova meta</h3>
                <form onSubmit={addGoal} className="stack-form">
                  <div className="row-two">
                    <input
                      type="text"
                      placeholder="Nome da meta (ex: Reserva de emergência)"
                      value={goalTitle}
                      onChange={(e) => setGoalTitle(e.target.value)}
                    />
                    <select
                      value={goalHorizon}
                      onChange={(e) =>
                        setGoalHorizon(
                          e.target.value as "short" | "medium" | "long"
                        )
                      }
                    >
                      <option value="short">Curto prazo</option>
                      <option value="medium">Médio prazo</option>
                      <option value="long">Longo prazo</option>
                    </select>
                  </div>
                  <div className="row-three">
                    <input
                      type="text"
                      inputMode="decimal"
                      placeholder="Valor alvo (R$)"
                      value={goalTarget}
                      onChange={(e) => setGoalTarget(e.target.value)}
                    />
                    <input
                      type="text"
                      inputMode="decimal"
                      placeholder="Valor inicial (R$)"
                      value={goalInitial}
                      onChange={(e) => setGoalInitial(e.target.value)}
                    />
                    <input
                      type="date"
                      value={goalDeadline}
                      onChange={(e) => setGoalDeadline(e.target.value)}
                    />
                  </div>
                  <button type="submit" className="btn-primary" disabled={busy}>
                    Criar meta
                  </button>
                </form>
              </div>

              {goals.length === 0 ? (
                <Empty>Nenhuma meta criada ainda.</Empty>
              ) : (
                <div className="goals-grid">
                  {goals.map((g) => {
                    const pct = Math.min(
                      100,
                      Math.round(
                        (Number(g.current_amount) / Math.max(1, Number(g.target_amount))) *
                          100
                      )
                    );
                    const horizonLabel =
                      g.horizon === "short"
                        ? "Curto prazo"
                        : g.horizon === "medium"
                        ? "Médio prazo"
                        : "Longo prazo";
                    return (
                      <div key={g.id} className="panel-card">
                        <div className="list-item-main">
                          <div>
                            <span className="tag-badge">{horizonLabel}</span>
                            <h3 className="mt-8">{g.title}</h3>
                          </div>
                          <button
                            type="button"
                            className="btn-ghost"
                            onClick={() => deleteGoal(g.id)}
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>

                        <div className="muted small mt-8">
                          Guardado: <strong>{money(Number(g.current_amount))}</strong> de{" "}
                          <strong>{money(Number(g.target_amount))}</strong> ({pct}%)
                          {g.deadline ? ` · Prazo: ${g.deadline}` : ""}
                        </div>

                        <div className="progress-track mt-8">
                          <div className="progress-fill" style={{ width: `${pct}%` }} />
                        </div>

                        <div className="inline-form mt-12">
                          <input
                            type="text"
                            inputMode="decimal"
                            placeholder="Adicionar valor (R$)"
                            value={goalDepositInputs[g.id] || ""}
                            onChange={(e) =>
                              setGoalDepositInputs((prev) => ({
                                ...prev,
                                [g.id]: e.target.value,
                              }))
                            }
                          />
                          <button
                            type="button"
                            className="btn-secondary"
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
          )}

          {activeView === "history" && (
            <section className="view-section">
              <div className="view-header">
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

              <div className="stats-grid">
                <StatCard
                  label="Entradas no mês"
                  value={money(historyIncome)}
                  detail={`Mês ${selectedMonth}`}
                  tone="positive"
                />
                <StatCard
                  label="Saídas no mês"
                  value={money(historyExpense)}
                  detail={`Mês ${selectedMonth}`}
                  tone="negative"
                />
                <StatCard
                  label="Resultado do mês"
                  value={money(historyIncome - historyExpense)}
                  detail={`${historyTx.length} lançamento(s)`}
                  tone={historyIncome - historyExpense >= 0 ? "positive" : "negative"}
                />
              </div>

              <div className="panel-card">
                {historyTx.length === 0 ? (
                  <Empty>Sem lançamentos para o mês selecionado.</Empty>
                ) : (
                  <div className="list-stack">
                    {historyTx.map((t) => (
                      <div key={t.id} className="list-item-row">
                        <div>
                          <strong>{t.description}</strong>
                          <div className="muted small">
                            {t.category} ·{" "}
                            {new Date(t.created_at).toLocaleDateString("pt-BR")}
                          </div>
                        </div>
                        <span
                          className={`amount-badge ${
                            t.kind === "income" ? "positive" : "negative"
                          }`}
                        >
                          {t.kind === "income" ? "+" : "-"}
                          {money(Number(t.amount))}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          )}

          {activeView === "assistant" && (
            <section className="view-section">
              <div className="view-header">
                <h2>Consultor financeiro</h2>
              </div>

              <div className="quick-prompts">
                {quickPrompts.map((qp) => (
                  <button
                    key={qp}
                    type="button"
                    className="chip-btn"
                    onClick={() => void askAdvisor(qp)}
                    disabled={assistantLoading}
                  >
                    {qp}
                  </button>
                ))}
              </div>

              <div className="panel-card chat-card">
                <div className="chat-messages">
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
                    <div className="chat-bubble assistant-bubble">
                      Analisando seus dados...
                    </div>
                  )}
                  <div ref={chatEndRef} />
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void askAdvisor();
                  }}
                  className="chat-input-row"
                >
                  <button
                    type="button"
                    className={`btn-ghost ${isListening ? "listening" : ""}`}
                    onClick={toggleVoice}
                    title="Falar por voz"
                  >
                    {isListening ? <MicOff size={18} /> : <Mic size={18} />}
                  </button>
                  <input
                    type="text"
                    placeholder="Pergunte algo ou peça: gastei 85 no mercado..."
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    disabled={assistantLoading}
                  />
                  <button
                    type="submit"
                    className="btn-primary"
                    disabled={assistantLoading || !message.trim()}
                  >
                    <Send size={16} />
                  </button>
                </form>
              </div>
            </section>
          )}

          {activeView === "family" && (
            <section className="view-section">
              <div className="view-header">
                <h2>Família e membros da carteira</h2>
              </div>

              <div className="two-col-grid">
                <div className="panel-card">
                  <h3>Código da sua carteira</h3>
                  <p className="muted small">
                    Envie este código para outra pessoa entrar na mesma carteira.
                  </p>
                  <div className="invite-box mt-12">
                    <code className="invite-code">
                      {walletMeta?.invite_code || "Sem código disponível"}
                    </code>
                    {walletMeta?.invite_code && (
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={copyInviteCode}
                      >
                        {copiedCode ? <Check size={15} /> : <Copy size={15} />}
                        <span>{copiedCode ? "Copiado" : "Copiar"}</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="panel-card">
                  <h3>Entrar em outra carteira por código</h3>
                  <p className="muted small">
                    Cole o código de convite de uma carteira familiar para participar.
                  </p>
                  <form onSubmit={joinFamilyWalletSubmit} className="inline-form mt-12">
                    <input
                      type="text"
                      placeholder="Digite o código (ex: FAM123)"
                      value={familyJoinCode}
                      onChange={(e) => setFamilyJoinCode(e.target.value)}
                    />
                    <button type="submit" className="btn-primary" disabled={busy}>
                      Entrar
                    </button>
                  </form>
                </div>
              </div>

              <div className="panel-card">
                <h3>Membros ({members.length})</h3>
                {members.length === 0 ? (
                  <Empty>Nenhum membro listado.</Empty>
                ) : (
                  <div className="list-stack">
                    {members.map((m) => (
                      <div key={m.user_id} className="list-item-row">
                        <div>
                          <strong>
                            {m.user_id === sessionUser.id ? "Você" : m.user_id}
                          </strong>
                          <div className="muted small">
                            Função: {m.role || "membro"}
                            {m.phone ? ` · Telefone: ${m.phone}` : ""}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          )}

          {activeView === "settings" && (
            <section className="view-section">
              <div className="view-header">
                <h2>Ajustes da carteira</h2>
              </div>

              <div className="panel-card">
                <form onSubmit={saveSettings} className="stack-form">
                  <label className="field-label">
                    <span>Nome da carteira</span>
                    <input
                      type="text"
                      value={walletNameInput}
                      onChange={(e) => setWalletNameInput(e.target.value)}
                    />
                  </label>

                  <div className="row-two">
                    <label className="field-label">
                      <span>Teto de gastos mensal (R$)</span>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={expenseLimitInput}
                        onChange={(e) => setExpenseLimitInput(e.target.value)}
                      />
                    </label>
                    <label className="field-label">
                      <span>Meta de entradas mensal (R$)</span>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={incomeTargetInput}
                        onChange={(e) => setIncomeTargetInput(e.target.value)}
                      />
                    </label>
                  </div>

                  <div className="row-two">
                    <label className="field-label">
                      <span>Avisar contas com antecedência (dias)</span>
                      <input
                        type="number"
                        min={0}
                        max={60}
                        value={billAlertDaysInput}
                        onChange={(e) => setBillAlertDaysInput(e.target.value)}
                      />
                    </label>
                    <label className="field-label">
                      <span>Seu telefone (opcional)</span>
                      <input
                        type="tel"
                        placeholder="(44) 99999-9999"
                        value={myPhoneInput}
                        onChange={(e) => setMyPhoneInput(e.target.value)}
                      />
                    </label>
                  </div>

                  <label className="check-label">
                    <input
                      type="checkbox"
                      checked={showAgentBannerInput}
                      onChange={(e) => setShowAgentBannerInput(e.target.checked)}
                    />
                    <span>Exibir faixa de alerta de contas próximas do vencimento</span>
                  </label>

                  <button type="submit" className="btn-primary" disabled={busy}>
                    Salvar ajustes
                  </button>
                </form>
              </div>
            </section>
          )}
        </main>
      </div>

      <style jsx global>{`
        :root,
        [data-theme="light"] {
          --bg-app: #f2f8f4;
          --bg-surface: #ffffff;
          --bg-subtle: #e6f3ea;
          --text-main: #0f2419;
          --text-muted: #436150;
          --border-color: #c6e2d0;
          --dollar-primary: #15803d;
          --dollar-primary-hover: #166534;
          --dollar-soft: #dcfce7;
          --dollar-text-on-soft: #14532d;
          --danger: #b91c1c;
          --danger-soft: #fee2e2;
          --warn: #b45309;
          --warn-soft: #fef3c7;
        }

        [data-theme="dark"] {
          --bg-app: #0b1410;
          --bg-surface: #122019;
          --bg-subtle: #182b22;
          --text-main: #ecfdf5;
          --text-muted: #94b8a6;
          --border-color: #244032;
          --dollar-primary: #22c55e;
          --dollar-primary-hover: #16a34a;
          --dollar-soft: #133122;
          --dollar-text-on-soft: #86efac;
          --danger: #f87171;
          --danger-soft: #3b1518;
          --warn: #fbbf24;
          --warn-soft: #38290c;
        }

        * {
          box-sizing: border-box;
        }

        html,
        body {
          margin: 0;
          padding: 0;
          background: var(--bg-app);
          color: var(--text-main);
          font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto,
            sans-serif;
          overflow-x: hidden;
        }

        .app-shell {
          min-height: 100vh;
          display: flex;
          width: 100%;
          max-width: 100vw;
          overflow-x: hidden;
        }

        .sidebar {
          width: 248px;
          flex-shrink: 0;
          background: var(--bg-surface);
          border-right: 1px solid var(--border-color);
          padding: 20px 14px;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          gap: 16px;
        }

        .brand-block {
          padding: 0 8px;
        }

        .brand-title {
          font-weight: 700;
          font-size: 1.05rem;
          color: var(--dollar-primary);
        }

        .brand-sub {
          font-size: 0.78rem;
          color: var(--text-muted);
          word-break: break-all;
          margin-top: 2px;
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
          border: none;
          background: transparent;
          color: var(--text-main);
          font-size: 0.92rem;
          cursor: pointer;
          text-align: left;
          transition: background 0.15s ease, color 0.15s ease;
        }

        .nav-item:hover {
          background: var(--bg-subtle);
        }

        .nav-item.active {
          background: var(--dollar-soft);
          color: var(--dollar-text-on-soft);
          font-weight: 600;
        }

        .sidebar-footer {
          display: flex;
          flex-direction: column;
          gap: 6px;
          border-top: 1px solid var(--border-color);
          padding-top: 12px;
        }

        .main-column {
          flex: 1;
          min-width: 0;
          display: flex;
          flex-direction: column;
        }

        .mobile-header {
          display: none;
        }

        .mobile-nav {
          display: none;
        }

        .content-area {
          width: 100%;
          max-width: 1180px;
          margin: 0 auto;
          padding: 20px 24px 28px;
        }

        .top-alerts-stack {
          display: flex;
          flex-direction: column;
          gap: 8px;
          margin-bottom: 14px;
        }

        .top-alert-bar {
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 10px 14px;
          border-radius: 12px;
          font-size: 0.88rem;
          font-weight: 500;
        }

        .top-alert-bar.warning {
          background: var(--warn-soft);
          color: var(--warn);
          border: 1px solid var(--warn);
        }

        .top-alert-bar.danger {
          background: var(--danger-soft);
          color: var(--danger);
          border: 1px solid var(--danger);
        }

        .view-section {
          display: flex;
          flex-direction: column;
          gap: 18px;
        }

        .view-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          flex-wrap: wrap;
          gap: 12px;
        }

        .view-header h2 {
          margin: 0;
          font-size: 1.45rem;
        }

        .stats-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
          gap: 14px;
        }

        .stat-card,
        .panel-card {
          background: var(--bg-surface);
          border: 1px solid var(--border-color);
          border-radius: 14px;
          padding: 18px;
          min-width: 0;
        }

        .stat-top {
          font-size: 0.84rem;
          color: var(--text-muted);
          font-weight: 500;
        }

        .stat-value {
          font-size: 1.5rem;
          font-weight: 700;
          margin-top: 6px;
        }

        .stat-value.positive,
        .amount-badge.positive {
          color: var(--dollar-primary);
        }

        .stat-value.negative,
        .amount-badge.negative {
          color: var(--danger);
        }

        .stat-detail {
          font-size: 0.8rem;
          color: var(--text-muted);
          margin-top: 6px;
        }

        .two-col-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 16px;
        }

        .goals-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
          gap: 16px;
        }

        .tx-form-grid {
          display: grid;
          grid-template-columns: 140px 170px minmax(0, 1fr) 150px auto;
          gap: 10px;
        }

        .row-two {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 10px;
        }

        .row-three {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 10px;
        }

        .row-checks {
          display: flex;
          flex-wrap: wrap;
          gap: 16px;
        }

        .stack-form {
          display: flex;
          flex-direction: column;
          gap: 10px;
        }

        .inline-form {
          display: flex;
          gap: 8px;
          min-width: 0;
        }

        .inline-form input {
          flex: 1;
          min-width: 0;
        }

        input,
        select {
          width: 100%;
          min-width: 0;
          padding: 10px 12px;
          border-radius: 10px;
          border: 1px solid var(--border-color);
          background: var(--bg-subtle);
          color: var(--text-main);
          font-size: 0.92rem;
        }

        input:focus,
        select:focus {
          outline: 2px solid var(--dollar-primary);
          outline-offset: 1px;
        }

        button {
          font-family: inherit;
        }

        .btn-primary,
        .btn-secondary,
        .btn-ghost,
        .chip-btn,
        .link-btn {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
          border-radius: 10px;
          font-size: 0.9rem;
          font-weight: 600;
          cursor: pointer;
          transition: opacity 0.15s ease, background 0.15s ease;
        }

        .btn-primary {
          background: var(--dollar-primary);
          color: #ffffff;
          border: none;
          padding: 10px 16px;
        }

        .btn-primary:hover:not(:disabled) {
          background: var(--dollar-primary-hover);
        }

        .btn-secondary {
          background: var(--dollar-soft);
          color: var(--dollar-text-on-soft);
          border: 1px solid var(--border-color);
          padding: 10px 14px;
        }

        .btn-ghost {
          background: transparent;
          color: var(--text-main);
          border: 1px solid var(--border-color);
          padding: 8px 10px;
        }

        .btn-ghost:hover {
          background: var(--bg-subtle);
        }

        .btn-ghost.listening {
          background: var(--danger-soft);
          color: var(--danger);
          border-color: var(--danger);
        }

        .small-btn {
          padding: 6px 10px;
          font-size: 0.8rem;
        }

        .full-width {
          width: 100%;
        }

        .link-btn {
          background: none;
          border: none;
          color: var(--dollar-primary);
          padding: 4px;
          text-decoration: underline;
        }

        .filter-group,
        .quick-prompts {
          display: flex;
          flex-wrap: wrap;
          gap: 8px;
        }

        .chip-btn {
          background: var(--bg-surface);
          color: var(--text-main);
          border: 1px solid var(--border-color);
          padding: 7px 12px;
          font-size: 0.82rem;
          font-weight: 500;
        }

        .chip-btn.active {
          background: var(--dollar-soft);
          color: var(--dollar-text-on-soft);
          border-color: var(--dollar-primary);
          font-weight: 600;
        }

        .list-stack,
        .category-list {
          display: flex;
          flex-direction: column;
          gap: 10px;
        }

        .list-item,
        .list-item-row {
          padding: 12px;
          border-radius: 10px;
          background: var(--bg-subtle);
        }

        .list-item-row,
        .list-item-main {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          flex-wrap: wrap;
        }

        .row-actions {
          display: flex;
          align-items: center;
          gap: 6px;
        }

        .progress-track {
          width: 100%;
          height: 8px;
          border-radius: 999px;
          background: var(--border-color);
          overflow: hidden;
        }

        .progress-fill {
          height: 100%;
          background: var(--dollar-primary);
          border-radius: 999px;
        }

        .progress-fill.warn {
          background: var(--warn);
        }

        .status-pill,
        .tag-badge {
          display: inline-block;
          padding: 4px 10px;
          border-radius: 999px;
          font-size: 0.76rem;
          font-weight: 600;
          background: var(--dollar-soft);
          color: var(--dollar-text-on-soft);
        }

        .status-pill.warning {
          background: var(--warn-soft);
          color: var(--warn);
        }

        .status-pill.overdue {
          background: var(--danger-soft);
          color: var(--danger);
        }

        .notice-banner {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          padding: 12px 16px;
          border-radius: 12px;
          margin-bottom: 14px;
          font-size: 0.9rem;
          background: var(--dollar-soft);
          color: var(--dollar-text-on-soft);
          border: 1px solid var(--dollar-primary);
        }

        .chat-card {
          display: flex;
          flex-direction: column;
          gap: 14px;
        }

        .chat-messages {
          display: flex;
          flex-direction: column;
          gap: 10px;
          max-height: 440px;
          overflow-y: auto;
          padding-right: 4px;
        }

        .chat-bubble {
          max-width: 85%;
          padding: 12px 14px;
          border-radius: 14px;
          white-space: pre-wrap;
          line-height: 1.45;
          font-size: 0.92rem;
        }

        .user-bubble {
          align-self: flex-end;
          background: var(--dollar-primary);
          color: #ffffff;
        }

        .assistant-bubble {
          align-self: flex-start;
          background: var(--bg-subtle);
          color: var(--text-main);
          border: 1px solid var(--border-color);
        }

        .chat-input-row {
          display: flex;
          gap: 8px;
          align-items: center;
        }

        .invite-box {
          display: flex;
          align-items: center;
          gap: 12px;
          flex-wrap: wrap;
        }

        .invite-code {
          background: var(--bg-subtle);
          padding: 10px 14px;
          border-radius: 8px;
          font-size: 1rem;
          font-weight: 700;
          color: var(--dollar-primary);
        }

        .field-label {
          display: flex;
          flex-direction: column;
          gap: 6px;
          font-size: 0.85rem;
          font-weight: 600;
        }

        .check-label {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          font-size: 0.88rem;
          cursor: pointer;
        }

        .check-label input[type="checkbox"] {
          width: auto;
        }

        .empty-state {
          padding: 20px;
          text-align: center;
          color: var(--text-muted);
          font-size: 0.9rem;
        }

        .muted {
          color: var(--text-muted);
        }

        .small {
          font-size: 0.8rem;
        }

        .mt-8 {
          margin-top: 8px;
        }

        .mt-12 {
          margin-top: 12px;
        }

        .auth-box {
          width: 100%;
          max-width: 420px;
          margin: 48px auto;
          background: var(--bg-surface);
          border: 1px solid var(--border-color);
          border-radius: 16px;
          padding: 24px;
        }

        .auth-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
        }

        .auth-header h1 {
          margin: 0;
          font-size: 1.35rem;
          color: var(--dollar-primary);
        }

        .auth-switch {
          margin-top: 12px;
          text-align: center;
        }

        @media (max-width: 900px) {
          .sidebar {
            display: none;
          }

          .mobile-header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            padding: 12px 16px;
            background: var(--bg-surface);
            border-bottom: 1px solid var(--border-color);
            position: sticky;
            top: 0;
            z-index: 20;
          }

          .mobile-header-actions {
            display: flex;
            gap: 8px;
          }

          .mobile-nav {
            display: flex;
            gap: 8px;
            overflow-x: auto;
            padding: 10px 16px;
            background: var(--bg-surface);
            border-bottom: 1px solid var(--border-color);
            -webkit-overflow-scrolling: touch;
            scrollbar-width: none;
          }

          .mobile-nav::-webkit-scrollbar {
            display: none;
          }

          .mobile-nav-pill {
            display: inline-flex;
            align-items: center;
            gap: 6px;
            white-space: nowrap;
            flex-shrink: 0;
            padding: 7px 12px;
            border-radius: 999px;
            border: 1px solid var(--border-color);
            background: var(--bg-subtle);
            color: var(--text-main);
            font-size: 0.82rem;
            font-weight: 500;
            cursor: pointer;
          }

          .mobile-nav-pill.active {
            background: var(--dollar-primary);
            color: #ffffff;
            border-color: var(--dollar-primary);
          }

          .content-area {
            padding: 16px;
          }

          .two-col-grid,
          .tx-form-grid,
          .row-two,
          .row-three {
            grid-template-columns: 1fr;
          }

          .chat-bubble {
            max-width: 94%;
          }
        }
      `}</style>
    </div>
  );
}
