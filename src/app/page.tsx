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
  Download,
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
  const cleaned = raw.trim().replace(/\s+/g, "").replace(/\./g, "").replace(",", ".");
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
  const [year, month, day] = baseDateStr.split("-").map(Number);
  if (!year || !month || !day || !Number.isFinite(monthsToAdd)) return baseDateStr;

  // Usa o primeiro dia do mês de destino e limita o dia ao último dia válido.
  // Ex.: 31/01 + 1 mês = 28/02 (ou 29/02 em ano bissexto), sem avançar para março.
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
  const recognitionRef = useRef<{ stop: () => void } | null>(null);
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
  const [expenseLimitInput, setExpenseLimitInput] = useState("3.000,00");
  const [incomeTargetInput, setIncomeTargetInput] = useState("5.000,00");
  const [billAlertDaysInput, setBillAlertDaysInput] = useState("5");
  const [showAgentBannerInput, setShowAgentBannerInput] = useState(true);
  const [myPhoneInput, setMyPhoneInput] = useState("");

  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  // Carrega tema salvo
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
      setNotice("Carteira criada. Compartilhe o código de convite na aba Ajustes.");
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
      invite_code_input: inviteCode.trim().toUpperCase(),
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

  // Contas futuras + Parcelamento + Recorrência
  async function addFutureBill(e: FormEvent) {
    e.preventDefault();
    const rawVal = parseBRLAmount(billAmount);
    const installments = Math.max(1, Math.min(60, Number(billInstallments) || 1));

    if (!supabase || !walletId || !billDescription.trim() || !Number.isFinite(rawVal) || rawVal <= 0 || !billDueDate) {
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
    ) return;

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
      const message = err instanceof Error ? err.message : "Erro inesperado.";
      setNotice(
        paymentCompleted
          ? `Pagamento registrado, mas ocorreu um erro ao finalizar a operação: ${message}`
          : `Não foi possível confirmar o pagamento: ${message}`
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
      const liters = unitPrice > 0 ? Number((val / unitPrice).toFixed(2)) : null;
      const fuelName = type === "gasoline" ? "Gasolina" : "Etanol";
      const desc = liters
        ? `Gol G4 · ${fuelName} (${liters.toString().replace(".", ",")}L)`
        : `Gol G4 · ${fuelName}`;

      try {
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

        if (txError || !txData?.id) {
          setNotice(`Erro ao salvar a despesa de combustível: ${txError?.message || "ID do lançamento não retornado."}`);
          return "error";
        }

        const resolvedKm =
          km && km > 0 ? Math.round(km) : Number(vehicle.current_odometer) || null;
        const { error: logError } = await supabase.from("vehicle_logs").insert({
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

        if (logError) {
          const { error: rollbackError } = await supabase
            .from("transactions")
            .delete()
            .eq("id", txData.id);
          setNotice(
            rollbackError
              ? `Falha ao salvar o histórico do abastecimento: ${logError.message}. A despesa também não pôde ser desfeita: ${rollbackError.message}`
              : `Falha ao salvar o histórico do abastecimento. A despesa criada foi desfeita. ${logError.message}`
          );
          return "error";
        }

        if (resolvedKm && resolvedKm > 0) {
          const { error: vehicleError } = await supabase.from("vehicles").upsert(
            {
              wallet_id: walletId,
              name: vehicle.name || DEFAULT_VEHICLE.name,
              year: 2008,
              engine: DEFAULT_VEHICLE.engine,
              current_odometer: resolvedKm,
              plate: vehicle.plate || null,
            },
            { onConflict: "wallet_id" }
          );
          await loadAllWalletData(walletId, sessionUser?.id);
          if (vehicleError) {
            setNotice(`Abastecimento e despesa registrados, mas não foi possível atualizar a quilometragem: ${vehicleError.message}`);
            return "partial";
          }
        } else {
          await loadAllWalletData(walletId, sessionUser?.id);
        }
        return "success";
      } catch (err) {
        const message = err instanceof Error ? err.message : "Erro inesperado.";
        setNotice(`Erro ao registrar abastecimento: ${message}`);
        return "error";
      }
    },
    [
      walletId,
      sessionUser?.id,
      fuelPricePerLiter,
      ethanolPricePerLiter,
      vehicle,
      loadAllWalletData,
    ]
  );

  async function handleFuelSubmit(e: FormEvent) {
    e.preventDefault();
    const val = parseBRLAmount(fuelAmount);
    if (!Number.isFinite(val) || val <= 0) {
      setNotice("Informe o valor abastecido (ex: 50).");
      return;
    }
    setBusy(true);
    try {
      const result = await registerFuel({
        val,
        type: fuelType,
        pricePerLiter: parseBRLAmount(fuelPricePerLiter),
        km: Number(fuelOdometer) || undefined,
      });
      if (result === "success") {
        setFuelAmount("");
        setNotice("Abastecimento registrado e lançado como despesa em Combustível.");
      } else if (result === "partial") {
        setFuelAmount("");
      }
    } finally {
      setBusy(false);
    }
  }

  const registerMaintenance = useCallback(
    async ({
      desc,
      val,
      km,
      addKm,
      addMonths,
    }: {
      desc: string;
      val: number;
      km?: number;
      addKm?: number;
      addMonths?: number;
    }): Promise<"success" | "partial" | "error"> => {
      if (!supabase || !walletId || !desc.trim() || !Number.isFinite(val) || val <= 0) {
        setNotice("Não foi possível registrar: confira a conexão, o serviço e o valor da manutenção.");
        return "error";
      }

      try {
        const { data: txData, error: txError } = await supabase
          .from("transactions")
          .insert({
            wallet_id: walletId,
            description: `Gol G4 · ${desc.trim()}`,
            amount: val,
            kind: "expense",
            category: "Veículo",
            created_by: sessionUser?.id,
          })
          .select("id")
          .single();

        if (txError || !txData?.id) {
          setNotice(`Erro ao salvar a despesa da manutenção: ${txError?.message || "ID do lançamento não retornado."}`);
          return "error";
        }

        const baseKm = km && km > 0 ? Math.round(km) : Number(vehicle.current_odometer) || 0;
        const nextKm = addKm && addKm > 0 && baseKm > 0 ? baseKm + Math.round(addKm) : null;
        const nextDate = addMonths && addMonths > 0
          ? addMonthsToDate(today(), Math.round(addMonths))
          : null;

        const { error: logError } = await supabase.from("vehicle_logs").insert({
          wallet_id: walletId,
          transaction_id: txData.id,
          log_type: "maintenance",
          description: desc.trim(),
          amount: val,
          odometer_km: baseKm > 0 ? baseKm : null,
          next_due_km: nextKm,
          next_due_date: nextDate,
        });

        if (logError) {
          const { error: rollbackError } = await supabase
            .from("transactions")
            .delete()
            .eq("id", txData.id);
          setNotice(
            rollbackError
              ? `Falha ao salvar o histórico da manutenção: ${logError.message}. A despesa também não pôde ser desfeita: ${rollbackError.message}`
              : `Falha ao salvar o histórico da manutenção. A despesa criada foi desfeita. ${logError.message}`
          );
          return "error";
        }

        if (baseKm > 0) {
          const { error: vehicleError } = await supabase.from("vehicles").upsert(
            {
              wallet_id: walletId,
              name: vehicle.name || DEFAULT_VEHICLE.name,
              year: 2008,
              engine: DEFAULT_VEHICLE.engine,
              current_odometer: baseKm,
              plate: vehicle.plate || null,
            },
            { onConflict: "wallet_id" }
          );
          await loadAllWalletData(walletId, sessionUser?.id);
          if (vehicleError) {
            setNotice(`Manutenção e despesa registradas, mas não foi possível atualizar a quilometragem: ${vehicleError.message}`);
            return "partial";
          }
        } else {
          await loadAllWalletData(walletId, sessionUser?.id);
        }
        return "success";
      } catch (err) {
        const message = err instanceof Error ? err.message : "Erro inesperado.";
        setNotice(`Erro ao registrar manutenção: ${message}`);
        return "error";
      }
    },
    [walletId, sessionUser?.id, vehicle, loadAllWalletData]
  );

  async function handleMaintSubmit(e: FormEvent) {
    e.preventDefault();
    const val = parseBRLAmount(maintAmount);
    if (!maintDesc.trim() || !Number.isFinite(val) || val <= 0) {
      setNotice("Informe o serviço e o valor da manutenção.");
      return;
    }
    setBusy(true);
    try {
      const result = await registerMaintenance({
        desc: maintDesc,
        val,
        km: Number(maintOdometer) || undefined,
        addKm: Number(maintKmInterval) || undefined,
        addMonths: Number(maintMonthsInterval) || undefined,
      });
      if (result === "success") {
        setMaintAmount("");
        setMaintDesc("");
        setNotice("Manutenção salva, despesa lançada e próximo alerta calculado.");
      } else if (result === "partial") {
        setMaintAmount("");
        setMaintDesc("");
      }
    } finally {
      setBusy(false);
    }
  }

  function applyMaintenancePreset(
    presetDesc: string,
    kmInterval: number,
    monthsInterval: number
  ) {
    setMaintDesc(presetDesc);
    setMaintKmInterval(String(kmInterval));
    setMaintMonthsInterval(String(monthsInterval));
  }

  // Salvar configurações da carteira + telefone
  async function handleSaveSettings(e: FormEvent) {
    e.preventDefault();
    const nextExpenseLimit = parseBRLAmount(expenseLimitInput);
    const nextIncomeTarget = parseBRLAmount(incomeTargetInput);
    const nextAlertDays = Number(billAlertDaysInput);

    if (!Number.isFinite(nextExpenseLimit) || nextExpenseLimit <= 0) {
      setNotice("Informe um teto mensal de despesas maior que zero.");
      return;
    }
    if (!Number.isFinite(nextIncomeTarget) || nextIncomeTarget <= 0) {
      setNotice("Informe uma meta mensal de receitas maior que zero.");
      return;
    }
    if (!Number.isInteger(nextAlertDays) || nextAlertDays < 0 || nextAlertDays > 60) {
      setNotice("Os dias de aviso devem ficar entre 0 e 60.");
      return;
    }

    if (!supabase || !walletId) return;
    setBusy(true);

    const cleanName = walletNameInput.trim() || DEFAULT_SETTINGS.walletDisplayName;

    const { error } = await supabase
      .from("wallets")
      .update({
        name: cleanName,
        expense_limit: nextExpenseLimit,
        income_target: nextIncomeTarget,
        bill_alert_days: nextAlertDays,
        show_agent_banner: showAgentBannerInput,
      })
      .eq("id", walletId);

    if (sessionUser && myPhoneInput.trim()) {
      await supabase
        .from("wallet_members")
        .update({ phone: myPhoneInput.trim() })
        .eq("wallet_id", walletId)
        .eq("user_id", sessionUser.id);
    }

    if (error) {
      setNotice(error.message);
    } else {
      await loadAllWalletData(walletId, sessionUser?.id);
      setNotice("Configurações salvas para toda a carteira.");
    }
    setBusy(false);
  }

  function exportTransactionsCSV() {
    if (transactions.length === 0) {
      setNotice("Sem lançamentos para exportar.");
      return;
    }
    const header = "Data;Tipo;Categoria;Descricao;Valor";
    const rows = transactions.map((t) => {
      const dateStr = new Date(t.created_at).toLocaleDateString("pt-BR");
      const kindStr = t.kind === "income" ? "Receita" : "Despesa";
      const safeDesc = `"${t.description.replace(/"/g, '""')}"`;
      const amountStr = Number(t.amount).toFixed(2).replace(".", ",");
      return `${dateStr};${kindStr};${t.category};${safeDesc};${amountStr}`;
    });
    const csvContent = "\uFEFF" + [header, ...rows].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `dr-dias-lancamentos-${today()}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    setNotice("CSV exportado.");
  }

  // Cálculos derivados
  const totals = useMemo(
    () =>
      transactions.reduce(
        (acc, t) => {
          if (t.kind === "income") acc.income += Number(t.amount);
          else acc.expense += Number(t.amount);
          return acc;
        },
        { income: 0, expense: 0 }
      ),
    [transactions]
  );

  const visible = useMemo(
    () => transactions.filter((t) => filter === "all" || t.kind === filter),
    [transactions, filter]
  );

  const currentMonthTransactions = useMemo(
    () => transactions.filter((t) => toLocalYearMonth(t.created_at) === monthNow),
    [transactions]
  );

  const currentMonthTotals = useMemo(
    () =>
      currentMonthTransactions.reduce(
        (acc, t) => {
          if (t.kind === "income") acc.income += Number(t.amount);
          else acc.expense += Number(t.amount);
          return acc;
        },
        { income: 0, expense: 0 }
      ),
    [currentMonthTransactions]
  );

  const currentMonthExpenseByCategory = useMemo(() => {
    const map: Record<string, number> = {};
    currentMonthTransactions
      .filter((t) => t.kind === "expense")
      .forEach((t) => {
        map[t.category] = (map[t.category] || 0) + Number(t.amount);
      });
    return map;
  }, [currentMonthTransactions]);

  const monthTransactions = useMemo(
    () => transactions.filter((t) => toLocalYearMonth(t.created_at) === selectedMonth),
    [transactions, selectedMonth]
  );

  const monthTotals = useMemo(
    () =>
      monthTransactions.reduce(
        (acc, t) => {
          if (t.kind === "income") acc.income += Number(t.amount);
          else acc.expense += Number(t.amount);
          return acc;
        },
        { income: 0, expense: 0 }
      ),
    [monthTransactions]
  );

  const categoryTotals = useMemo(() => {
    const result: Record<string, number> = {};
    monthTransactions
      .filter((t) => t.kind === "expense")
      .forEach((t) => {
        result[t.category] = (result[t.category] || 0) + Number(t.amount);
      });
    return Object.entries(result).sort((a, b) => b[1] - a[1]);
  }, [monthTransactions]);

  const monthlyHistory = useMemo(() => {
    const grouped: Record<string, { income: number; expense: number; count: number }> = {};
    transactions.forEach((t) => {
      const ym = toLocalYearMonth(t.created_at);
      if (!grouped[ym]) grouped[ym] = { income: 0, expense: 0, count: 0 };
      if (t.kind === "income") grouped[ym].income += Number(t.amount);
      else grouped[ym].expense += Number(t.amount);
      grouped[ym].count += 1;
    });
    return Object.entries(grouped).sort((a, b) => b[0].localeCompare(a[0]));
  }, [transactions]);

  const pendingBills = useMemo(() => futureBills.filter((b) => !b.paid), [futureBills]);
  const paidBills = useMemo(() => futureBills.filter((b) => b.paid), [futureBills]);
  const pendingTotal = useMemo(
    () => pendingBills.reduce((sum, b) => sum + Number(b.amount), 0),
    [pendingBills]
  );

  // Alertas de manutenção do Gol G4 agrupados por tipo de serviço
  const maintenanceAlerts = useMemo(() => {
    const seen = new Set<string>();
    const items: {
      id: string;
      description: string;
      status: MaintenanceStatus;
      label: string;
      nextDueKm?: number | null;
      nextDueDate?: string | null;
    }[] = [];

    for (const log of vehicleLogs) {
      if (log.log_type !== "maintenance") continue;
      if (!log.next_due_km && !log.next_due_date) continue;
      const key = log.description.trim().toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);

      const alert = getMaintenanceAlert({
        currentKm: Number(vehicle.current_odometer) || 0,
        nextDueKm: log.next_due_km,
        nextDueDate: log.next_due_date,
      });

      items.push({
        id: log.id,
        description: log.description,
        nextDueKm: log.next_due_km,
        nextDueDate: log.next_due_date,
        ...alert,
      });
    }

    return items;
  }, [vehicleLogs, vehicle.current_odometer]);

  const urgentMaintenances = useMemo(
    () => maintenanceAlerts.filter((m) => m.status !== "ok"),
    [maintenanceAlerts]
  );

  const vehicleSpentTotal = useMemo(
    () => vehicleLogs.reduce((sum, l) => sum + Number(l.amount), 0),
    [vehicleLogs]
  );

  const flexSuggestion = useMemo(() => {
    const g = parseBRLAmount(fuelPricePerLiter);
    const e = parseBRLAmount(ethanolPricePerLiter);
    if (!Number.isFinite(g) || !Number.isFinite(e) || g <= 0 || e <= 0) return null;
    const ratio = e / g;
    const ethanolWins = ratio <= 0.7;
    return {
      ratioPercent: (ratio * 100).toFixed(1),
      ethanolWins,
      text: ethanolWins
        ? `Etanol está a ${(ratio * 100).toFixed(1)}% da gasolina (≤ 70%): compensa abastecer com Etanol.`
        : `Etanol está a ${(ratio * 100).toFixed(1)}% da gasolina (> 70%): compensa mais Gasolina.`,
    };
  }, [fuelPricePerLiter, ethanolPricePerLiter]);

  // Faixa de resumo do topo
  const statusBanner = useMemo(() => {
    if (urgentMaintenances.length > 0) {
      return {
        tone: "warning" as const,
        tag: "MANUTENÇÃO DO GOL G4",
        text: `${urgentMaintenances[0].description}: ${urgentMaintenances[0].label}.`,
      };
    }

    const overdue = pendingBills.filter((b) => daysUntilDate(b.due_date) < 0);
    if (overdue.length > 0) {
      return {
        tone: "alert" as const,
        tag: "CONTA VENCIDA",
        text: `"${overdue[0].description}" (${money(Number(overdue[0].amount))}) venceu há ${Math.abs(
          daysUntilDate(overdue[0].due_date)
        )} dia(s).`,
      };
    }

    if (currentMonthTotals.expense > settings.expenseLimit) {
      return {
        tone: "alert" as const,
        tag: "TETO MENSAL",
        text: `Gastos do mês em ${money(currentMonthTotals.expense)} — acima do limite de ${money(
          settings.expenseLimit
        )}.`,
      };
    }

    const dueSoon = pendingBills.filter((b) => {
      const diff = daysUntilDate(b.due_date);
      return diff >= 0 && diff <= settings.billAlertDays;
    });

    if (dueSoon.length > 0) {
      return {
        tone: "warning" as const,
        tag: "PRÓXIMOS VENCIMENTOS",
        text: `${dueSoon.length} conta(s) nos próximos ${settings.billAlertDays} dias: "${
          dueSoon[0].description
        }" (${money(Number(dueSoon[0].amount))}).`,
      };
    }

    return {
      tone: "positive" as const,
      tag: "RESUMO DO MÊS",
      text: `Entradas de ${money(currentMonthTotals.income)} e saídas de ${money(
        currentMonthTotals.expense
      )} (limite ${money(settings.expenseLimit)}).`,
    };
  }, [urgentMaintenances, pendingBills, currentMonthTotals, settings]);

  // Executa ações disparadas pela IA no chat
  const executeAdvisorAction = useCallback(
    async (action: AdvisorToolAction): Promise<string | null> => {
      if (action.tool === "add_transaction") {
        const val = Number(action.args.amount);
        if (!val || val <= 0) return null;
        const txKind = action.args.kind === "income" ? "income" : "expense";
       const requestedCategory = action.args.category;
const txCat =
  requestedCategory && categories.includes(requestedCategory)
    ? requestedCategory
    : "Outros";
        await insertTransaction({
          desc: action.args.description || "Lançamento via consultor",
          val,
          txKind,
          txCategory: txCat,
        });
        return `Lancei ${money(val)} em ${txCat} (${action.args.description}).`;
      }

      if (action.tool === "add_fuel_log") {
        const val = Number(action.args.amount);
        if (!val || val <= 0) return null;
        const result = await registerFuel({
          val,
          type: action.args.fuelType === "ethanol" ? "ethanol" : "gasoline",
          pricePerLiter: action.args.pricePerLiter,
          km: action.args.odometerKm,
        });
        if (result === "error") return "Não consegui registrar o abastecimento. Confira o aviso exibido no aplicativo.";
        return result === "partial"
          ? `Abastecimento de ${money(val)} registrado, mas houve falha ao atualizar a quilometragem.`
          : `Abastecimento de ${money(val)} registrado no Gol G4 e em Combustível.`;
      }

      if (action.tool === "add_maintenance_log") {
        const val = Number(action.args.amount);
        if (!val || val <= 0) return null;
        const result = await registerMaintenance({
          desc: action.args.description || "Manutenção EA111",
          val,
          km: action.args.odometerKm,
          addKm: action.args.addKmInterval ?? 5000,
          addMonths: action.args.addMonthsInterval ?? 6,
        });
        if (result === "error") return "Não consegui registrar a manutenção. Confira o aviso exibido no aplicativo.";
        return result === "partial"
          ? `Manutenção (${money(val)}) registrada, mas houve falha ao atualizar a quilometragem.`
          : `Manutenção "${action.args.description}" (${money(val)}) salva com próximo alerta.`;
      }

      if (action.tool === "create_goal") {
        const target = Number(action.args.targetAmount);
        if (!supabase || !walletId || !target || target <= 0) return null;
        await supabase.from("savings_goals").insert({
          wallet_id: walletId,
          title: action.args.title || "Nova meta",
          horizon: action.args.horizon || "short",
          target_amount: target,
          current_amount: Number(action.args.initialAmount) || 0,
        });
        await loadAllWalletData(walletId, sessionUser?.id);
        return `Meta "${action.args.title}" criada (${money(target)}).`;
      }

      return null;
    },
    [
      insertTransaction,
      registerFuel,
      registerMaintenance,
      walletId,
      sessionUser?.id,
      loadAllWalletData,
    ]
  );

  // Envio para IA com streaming em tempo real
  const sendPromptToAdvisor = useCallback(
    async (promptText: string) => {
      const trimmed = promptText.trim();
      if (!trimmed || assistantLoading) return;

      const historyBefore = chatHistory;
      setChatHistory((prev) => [
        ...prev,
        { role: "user", text: trimmed },
        { role: "assistant", text: "" },
      ]);
      setMessage("");
      setAssistantLoading(true);

      const financialContext = {
        carteira: settings.walletDisplayName,
        mesAtual: monthNow,
        metasConfiguradas: {
          tetoDespesasMes: settings.expenseLimit,
          metaReceitasMes: settings.incomeTarget,
        },
        mesAtualResumo: {
          receitas: currentMonthTotals.income,
          despesas: currentMonthTotals.expense,
          saldoMes: currentMonthTotals.income - currentMonthTotals.expense,
          gastosPorCategoria: Object.entries(currentMonthExpenseByCategory)
            .sort((a, b) => b[1] - a[1])
            .map(([categoria, valor]) => ({ categoria, valor })),
        },
        limitesPorCategoria: categoryLimits.map((c) => ({
          categoria: c.category,
          limite: Number(c.monthly_limit),
          gastoMes: currentMonthExpenseByCategory[c.category] || 0,
        })),
        acumuladoGeral: {
          receitas: totals.income,
          despesas: totals.expense,
          saldoLiquido: totals.income - totals.expense,
        },
        contasFuturasPendentes: pendingBills.slice(0, 6).map((b) => ({
          descricao: b.description,
          valor: Number(b.amount),
          vencimento: b.due_date,
        })),
        metasFinanceiras: goals.map((g) => ({
          titulo: g.title,
          prazo: g.horizon,
          guardado: Number(g.current_amount),
          alvo: Number(g.target_amount),
        })),
        veiculoGolG4: {
          modelo: `${vehicle.name} ${vehicle.year} (${vehicle.engine})`,
          odometroAtual: vehicle.current_odometer,
          gastoTotalRegistrado: vehicleSpentTotal,
          alertasManutencao: maintenanceAlerts,
        },
      };

      const actionSummaries: string[] = [];

      try {
        const res = await fetch("/api/assistant", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: trimmed,
            history: historyBefore,
            financialContext,
          }),
        });

        if (!res.ok || !res.body) {
          const errJson = await res.json().catch(() => ({}));
          throw new Error(errJson.error || "Não foi possível falar com o consultor.");
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let streamedText = "";

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() || "";

          for (const line of lines) {
            if (!line.startsWith("data: ")) continue;
            const raw = line.slice(6).trim();
            if (!raw) continue;

            const evt = JSON.parse(raw);
            if (evt.type === "text" && typeof evt.text === "string") {
              streamedText += evt.text;
              setChatHistory((prev) => {
                const copy = [...prev];
                copy[copy.length - 1] = { role: "assistant", text: streamedText };
                return copy;
              });
            } else if (evt.type === "action") {
              const summary = await executeAdvisorAction(evt as AdvisorToolAction);
              if (summary) actionSummaries.push(summary);
            } else if (evt.type === "error") {
              throw new Error(evt.text);
            }
          }
        }

        const finalText = [
          streamedText.trim(),
          ...actionSummaries.map((s) => `✓ ${s}`),
        ]
          .filter(Boolean)
          .join("\n\n");

        setChatHistory((prev) => {
          const copy = [...prev];
          copy[copy.length - 1] = {
            role: "assistant",
            text: finalText || "Pronto, anotei aqui.",
          };
          return copy;
        });
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : "Erro ao consultar o assistente.";
        setChatHistory((prev) => {
          const copy = [...prev];
          copy[copy.length - 1] = { role: "assistant", text: `Erro: ${msg}` };
          return copy;
        });
      } finally {
        setAssistantLoading(false);
      }
    },
    [
      assistantLoading,
      chatHistory,
      settings,
      currentMonthTotals,
      currentMonthExpenseByCategory,
      categoryLimits,
      totals,
      pendingBills,
      goals,
      vehicle,
      vehicleSpentTotal,
      maintenanceAlerts,
      executeAdvisorAction,
    ]
  );

  function handleAssistantSubmit(e: FormEvent) {
    e.preventDefault();
    void sendPromptToAdvisor(message);
  }

  // Entrada de voz no chat
  function toggleVoiceInput() {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    const SpeechRecognitionCtor =
      (
        window as unknown as {
          SpeechRecognition?: new () => {
            lang: string;
            interimResults: boolean;
            onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
            onerror: () => void;
            onend: () => void;
            start: () => void;
            stop: () => void;
          };
          webkitSpeechRecognition?: new () => {
            lang: string;
            interimResults: boolean;
            onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
            onerror: () => void;
            onend: () => void;
            start: () => void;
            stop: () => void;
          };
        }
      ).SpeechRecognition ||
      (
        window as unknown as {
          webkitSpeechRecognition?: new () => {
            lang: string;
            interimResults: boolean;
            onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
            onerror: () => void;
            onend: () => void;
            start: () => void;
            stop: () => void;
          };
        }
      ).webkitSpeechRecognition;

    if (!SpeechRecognitionCtor) {
      setNotice("Seu navegador não suporta ditado por voz.");
      return;
    }

    const rec = new SpeechRecognitionCtor();
    rec.lang = "pt-BR";
    rec.interimResults = false;
    rec.onresult = (event) => {
      const spoken = event.results[0]?.[0]?.transcript || "";
      if (spoken) {
        setMessage((prev) => (prev ? `${prev} ${spoken}` : spoken));
      }
    };
    rec.onerror = () => setIsListening(false);
    rec.onend = () => setIsListening(false);

    recognitionRef.current = rec;
    setIsListening(true);
    rec.start();
  }

  const monthLabel = useMemo(() => {
    const d = new Date(`${selectedMonth}-15T12:00:00`);
    if (Number.isNaN(d.getTime())) return selectedMonth;
    return d.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  }, [selectedMonth]);

  function Header({ title, subtitle }: { title: string; subtitle: string }) {
    return (
      <div className="page-heading">
        <div className="heading-main">
          <div className="eyebrow">{settings.walletDisplayName}</div>
          <h1>{title}</h1>
          <p>{subtitle}</p>
        </div>

        <div className="header-right">
          <button
            type="button"
            className="theme-toggle-btn"
            onClick={() => toggleTheme()}
          >
            {theme === "light" ? <Moon size={15} /> : <Sun size={15} />}
            <span>{theme === "light" ? "Tema preto" : "Tema original"}</span>
          </button>

          <div className="user-chip">
            <span>{sessionUser?.email || "Minha família"}</span>
          </div>
        </div>

        {activeView === "home" && settings.showAgentBanner && (
          <div className={`agent-banner agent-${statusBanner.tone}`}>
            <div className="agent-banner-top">
              <span>{statusBanner.tag}</span>
              <div className="agent-actions">
                <button
                  type="button"
                  className="agent-link"
                  onClick={() => setActiveView("assistant")}
                >
                  Falar com consultor
                </button>
              </div>
            </div>
            <p>{statusBanner.text}</p>
          </div>
        )}
      </div>
    );
  }

  if (!authReady) {
    return (
      <main className="auth-screen">
        <div className="auth-card">Carregando...</div>
        <style jsx global>{styles}</style>
      </main>
    );
  }

  if (!sessionUser) {
    return (
      <main className="auth-screen">
        <section className="auth-card">
          <div className="brand">
            <div className="brandmark">D</div>
            <div>
              <h1>DR DIAS</h1>
              <p>Finanças da família</p>
            </div>
          </div>

          <div className="auth-intro">
            <h2>{authMode === "login" ? "Entrar" : "Criar conta"}</h2>
            <p>Controle de gastos, contas a pagar, metas e o Gol G4.</p>
          </div>

          <form onSubmit={authSubmit} className="form-stack">
            <div className="field">
              <label>E-mail</label>
              <input
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="voce@email.com"
              />
            </div>

            <div className="field">
              <label>Senha</label>
              <input
                type="password"
                minLength={6}
                autoComplete={authMode === "login" ? "current-password" : "new-password"}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Sua senha"
              />
            </div>

            <button className="primary-btn" disabled={busy}>
              {busy
                ? "Aguarde..."
                : authMode === "login"
                ? "Entrar"
                : "Criar conta"}
            </button>
          </form>

          <button
            type="button"
            className="text-btn"
            onClick={() => setAuthMode(authMode === "login" ? "signup" : "login")}
          >
            {authMode === "login"
              ? "Ainda não tem conta? Cadastre-se"
              : "Já tem conta? Entrar"}
          </button>

          {notice && <div className="notice">{notice}</div>}
          {!supabase && (
            <div className="notice">Configure o Supabase seguindo o LEIA-ME.md.</div>
          )}
        </section>
        <style jsx global>{styles}</style>
      </main>
    );
  }

  if (!walletId) {
    return (
      <main className="auth-screen">
        <section className="auth-card">
          <div className="brand">
            <div className="brandmark">D</div>
            <div>
              <h1>DR DIAS</h1>
              <p>Configuração inicial</p>
            </div>
          </div>

          <div className="auth-intro">
            <h2>Carteira da família</h2>
            <p>
              Crie uma carteira para começar ou digite o código de convite de quem já criou.
            </p>
          </div>

          <button
            type="button"
            className="primary-btn"
            onClick={createWallet}
            disabled={busy}
          >
            Criar carteira da família
          </button>

          <div className="separator">
            <span>ou entrar com código</span>
          </div>

          <form onSubmit={joinWallet} className="form-stack">
            <div className="field">
              <label>Código da família</label>
              <input
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                placeholder="EX: FAM123"
              />
            </div>
            <button type="submit" className="secondary-btn" disabled={busy}>
              Entrar na carteira
            </button>
          </form>

          {notice && <div className="notice">{notice}</div>}
        </section>
        <style jsx global>{styles}</style>
      </main>
    );
  }

  const netBalance = totals.income - totals.expense;
  const monthNet = currentMonthTotals.income - currentMonthTotals.expense;

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brandmark">D</div>
          <div>
            <h1>DR DIAS</h1>
            <p>Finanças da família</p>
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
              <Icon size={17} />
              <span>{label}</span>
            </button>
          ))}
        </nav>

        <div className="sidebar-footer">
          <button
            type="button"
            className="secondary-btn"
            onClick={async () => {
              if (supabase) await supabase.auth.signOut();
            }}
          >
            Sair da conta
          </button>
        </div>
      </aside>

      <main className="main-content">
        {notice && (
          <div className="notice-bar">
            <span>{notice}</span>
            <button type="button" onClick={() => setNotice("")}>
              Fechar
            </button>
          </div>
        )}

        {/* VISÃO GERAL */}
        {activeView === "home" && (
          <>
            <Header
              title="Visão geral"
              subtitle="Acompanhe entradas, saídas, metas e o dia a dia do carro."
            />

            <div className="stats-grid">
              <StatCard
                label="Saldo acumulado"
                value={money(netBalance)}
                detail={`${transactions.length} lançamento(s) no total`}
                tone={netBalance >= 0 ? "positive" : "negative"}
              />
              <StatCard
                label="Entradas no mês"
                value={money(currentMonthTotals.income)}
                detail={`Meta mensal: ${money(settings.incomeTarget)}`}
                tone="positive"
              />
              <StatCard
                label="Saídas no mês"
                value={money(currentMonthTotals.expense)}
                detail={`Teto mensal: ${money(settings.expenseLimit)}`}
                tone={
                  currentMonthTotals.expense > settings.expenseLimit ? "negative" : ""
                }
              />
              <StatCard
                label="Contas a pagar"
                value={money(pendingTotal)}
                detail={`${pendingBills.length} pendente(s)`}
              />
            </div>

            <div className="split-grid">
              <section className="card">
                <h3>Lançamento rápido</h3>
                <form onSubmit={addTransaction} className="form-stack">
                  <div className="form-row">
                    <div className="field">
                      <label>Tipo</label>
                      <select
                        value={kind}
                        onChange={(e) =>
                          setKind(e.target.value as "expense" | "income")
                        }
                      >
                        <option value="expense">Despesa</option>
                        <option value="income">Receita</option>
                      </select>
                    </div>
                    <div className="field">
                      <label>Categoria</label>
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
                  </div>

                  <div className="field">
                    <label>Descrição</label>
                    <input
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Ex: Mercado, Salário, Farmácia..."
                    />
                  </div>

                  <div className="field">
                    <label>Valor (R$)</label>
                    <input
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      placeholder="0,00"
                      inputMode="decimal"
                    />
                  </div>

                  <button type="submit" className="primary-btn" disabled={busy}>
                    Salvar lançamento
                  </button>
                </form>
              </section>

              <section className="card">
                <div className="card-head-inline">
                  <h3>Últimos lançamentos</h3>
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
                  <div className="list-stack">
                    {transactions.slice(0, 6).map((t) => (
                      <div key={t.id} className="tx-row">
                        <div className="tx-info">
                          <strong>{t.description}</strong>
                          <span>
                            {t.category} ·{" "}
                            {new Date(t.created_at).toLocaleDateString("pt-BR")}
                          </span>
                        </div>
                        <div
                          className={`tx-amount ${
                            t.kind === "income" ? "positive" : "negative"
                          }`}
                        >
                          {t.kind === "income" ? "+" : "-"}
                          {money(Number(t.amount))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </>
        )}

        {/* DESPESAS E LIMITES POR CATEGORIA */}
        {activeView === "expenses" && (
          <>
            <Header
              title="Despesas e limites"
              subtitle="Defina tetos por categoria e veja onde o dinheiro está indo."
            />

            <div className="split-grid">
              <section className="card">
                <h3>Limite mensal por categoria</h3>
                <form onSubmit={saveCategoryLimit} className="form-stack">
                  <div className="field">
                    <label>Categoria</label>
                    <select
                      value={limitCategory}
                      onChange={(e) => setLimitCategory(e.target.value)}
                    >
                      {categories
                        .filter((c) => c !== "Salário")
                        .map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                    </select>
                  </div>
                  <div className="field">
                    <label>Limite no mês (R$)</label>
                    <input
                      value={limitValue}
                      onChange={(e) => setLimitValue(e.target.value)}
                      placeholder="Ex: 600,00"
                      inputMode="decimal"
                    />
                  </div>
                  <button type="submit" className="primary-btn" disabled={busy}>
                    Salvar limite
                  </button>
                </form>

                {categoryLimits.length > 0 && (
                  <div className="list-stack mt-16">
                    {categoryLimits.map((cl) => {
                      const spent = currentMonthExpenseByCategory[cl.category] || 0;
                      const pct = Math.min(
                        100,
                        Math.round((spent / Number(cl.monthly_limit)) * 100)
                      );
                      const over = spent > Number(cl.monthly_limit);
                      return (
                        <div key={cl.id} className="limit-item">
                          <div className="limit-top">
                            <strong>{cl.category}</strong>
                            <span>
                              {money(spent)} / {money(Number(cl.monthly_limit))} ({pct}%)
                            </span>
                          </div>
                          <div className="progress-track">
                            <div
                              className={`progress-fill ${over ? "danger" : ""}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <div className="limit-foot">
                            <button
                              type="button"
                              className="link-btn danger-text"
                              onClick={() => deleteCategoryLimit(cl.id)}
                            >
                              Remover
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              <section className="card">
                <h3>Despesas registradas ({monthLabel})</h3>
                {transactions.filter((t) => t.kind === "expense").length === 0 ? (
                  <Empty>Nenhuma despesa cadastrada.</Empty>
                ) : (
                  <div className="list-stack">
                    {transactions
                      .filter((t) => t.kind === "expense")
                      .map((t) => (
                        <div key={t.id} className="tx-row">
                          <div className="tx-info">
                            <strong>{t.description}</strong>
                            <span>
                              {t.category} ·{" "}
                              {new Date(t.created_at).toLocaleDateString("pt-BR")}
                            </span>
                          </div>
                          <div className="tx-amount negative">
                            -{money(Number(t.amount))}
                          </div>
                        </div>
                      ))}
                  </div>
                )}
              </section>
            </div>
          </>
        )}

        {/* LANÇAMENTOS */}
        {activeView === "transactions" && (
          <>
            <Header
              title="Lançamentos"
              subtitle="Histórico completo de entradas e saídas da carteira."
            />

            <section className="card">
              <div className="toolbar">
                <div className="filter-group">
                  {(["all", "income", "expense"] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      className={`chip-btn ${filter === f ? "active" : ""}`}
                      onClick={() => setFilter(f)}
                    >
                      {f === "all" ? "Todos" : f === "income" ? "Entradas" : "Saídas"}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  className="secondary-btn"
                  onClick={exportTransactionsCSV}
                >
                  <Download size={15} />
                  <span>Exportar CSV</span>
                </button>
              </div>

              {visible.length === 0 ? (
                <Empty>Nenhum lançamento encontrado para esse filtro.</Empty>
              ) : (
                <div className="list-stack">
                  {visible.map((t) => (
                    <div key={t.id} className="tx-row">
                      <div className="tx-info">
                        <strong>{t.description}</strong>
                        <span>
                          {t.category} ·{" "}
                          {new Date(t.created_at).toLocaleDateString("pt-BR")}
                        </span>
                      </div>

                      <div className="tx-actions-group">
                        <span
                          className={`tx-amount ${
                            t.kind === "income" ? "positive" : "negative"
                          }`}
                        >
                          {t.kind === "income" ? "+" : "-"}
                          {money(Number(t.amount))}
                        </span>

                        <button
                          type="button"
                          className="icon-btn"
                          title="Editar"
                          onClick={() => editTransaction(t)}
                        >
                          <Pencil size={15} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn danger-text"
                          title="Excluir"
                          onClick={() => deleteTransaction(t.id)}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}

        {/* CONTAS A PAGAR + PARCELAMENTO + RECORRÊNCIA */}
        {activeView === "bills" && (
          <>
            <Header
              title="Contas a pagar"
              subtitle="Agende contas únicas, parcelas ou despesas mensais recorrentes."
            />

            <div className="split-grid">
              <section className="card">
                <h3>Nova conta ou parcelamento</h3>
                <form onSubmit={addFutureBill} className="form-stack">
                  <div className="field">
                    <label>Descrição</label>
                    <input
                      value={billDescription}
                      onChange={(e) => setBillDescription(e.target.value)}
                      placeholder="Ex: Internet, Seguro, Compra no cartão..."
                    />
                  </div>

                  <div className="form-row">
                    <div className="field">
                      <label>
                        Valor ({billIsTotalAmount ? "total" : "por parcela"}) (R$)
                      </label>
                      <input
                        value={billAmount}
                        onChange={(e) => setBillAmount(e.target.value)}
                        placeholder="0,00"
                        inputMode="decimal"
                      />
                    </div>
                    <div className="field">
                      <label>Parcelas (1x a 60x)</label>
                      <input
                        type="number"
                        min={1}
                        max={60}
                        value={billInstallments}
                        onChange={(e) => setBillInstallments(e.target.value)}
                      />
                    </div>
                  </div>

                  {Number(billInstallments) > 1 && (
                    <label className="checkbox-row">
                      <input
                        type="checkbox"
                        checked={billIsTotalAmount}
                        onChange={(e) => setBillIsTotalAmount(e.target.checked)}
                      />
                      <span>
                        O valor informado é o <strong>valor total</strong> (desmarque se for o
                        valor de cada parcela)
                      </span>
                    </label>
                  )}

                  <div className="form-row">
                    <div className="field">
                      <label>Categoria</label>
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
                    </div>
                    <div className="field">
                      <label>Primeiro vencimento</label>
                      <input
                        type="date"
                        value={billDueDate}
                        onChange={(e) => setBillDueDate(e.target.value)}
                      />
                    </div>
                  </div>

                  <label className="checkbox-row">
                    <input
                      type="checkbox"
                      checked={billRecurring}
                      onChange={(e) => setBillRecurring(e.target.checked)}
                    />
                    <span>Repetir todo mês automaticamente ao marcar como paga</span>
                  </label>

                  <button type="submit" className="primary-btn" disabled={busy}>
                    Salvar conta
                  </button>
                </form>
              </section>

              <section className="card">
                <h3>Pendentes ({pendingBills.length})</h3>
                {pendingBills.length === 0 ? (
                  <Empty>Nenhuma conta pendente no momento.</Empty>
                ) : (
                  <div className="list-stack">
                    {pendingBills.map((b) => {
                      const diff = daysUntilDate(b.due_date);
                      return (
                        <div key={b.id} className="bill-row">
                          <div className="tx-info">
                            <strong>{b.description}</strong>
                            <span>
                              {b.category} · Vence em{" "}
                              {new Date(`${b.due_date}T12:00:00`).toLocaleDateString("pt-BR")}{" "}
                              {diff < 0
                                ? `(vencida há ${Math.abs(diff)}d)`
                                : diff === 0
                                ? "(hoje)"
                                : `(em ${diff}d)`}
                            </span>
                          </div>
                          <div className="bill-right">
                            <span className="bill-amount">{money(Number(b.amount))}</span>
                            <button
                              type="button"
                              className="secondary-btn"
                              onClick={() => payFutureBill(b)}
                              disabled={busy}
                            >
                              <CheckCircle2 size={14} />
                              <span>Pagar</span>
                            </button>
                            <button
                              type="button"
                              className="icon-btn danger-text"
                              onClick={() => deleteFutureBill(b.id)}
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {paidBills.length > 0 && (
                  <>
                    <h3 className="mt-20">Pagas recentemente ({paidBills.length})</h3>
                    <div className="list-stack">
                      {paidBills.slice(0, 5).map((b) => (
                        <div key={b.id} className="bill-row muted-row">
                          <div className="tx-info">
                            <strong>{b.description}</strong>
                            <span>{b.category} · Paga</span>
                          </div>
                          <span className="bill-amount">{money(Number(b.amount))}</span>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </section>
            </div>
          </>
        )}

        {/* VEÍCULO: GOL G4 2008 1.0 EA111 TITAN / TREND */}
        {activeView === "vehicle" && (
          <>
            <Header
              title="VW Gol G4 2008 · 1.0 EA111"
              subtitle="Titan / Trend — abastecimento, calculadora flex e alertas de manutenção."
            />

            <div className="stats-grid">
              <StatCard
                label="Odômetro atual"
                value={`${Number(vehicle.current_odometer || 0).toLocaleString("pt-BR")} km`}
                detail={vehicle.plate ? `Placa: ${vehicle.plate}` : "Motor EA111 1.0 8V Flex"}
              />
              <StatCard
                label="Total gasto no carro"
                value={money(vehicleSpentTotal)}
                detail={`${vehicleLogs.length} registro(s) no histórico`}
                tone="negative"
              />
              <StatCard
                label="Alertas de revisão"
                value={String(urgentMaintenances.length)}
                detail={
                  urgentMaintenances.length > 0
                    ? urgentMaintenances[0].label
                    : "Tudo em dia ou sem prazo próximo"
                }
                tone={urgentMaintenances.length > 0 ? "negative" : "positive"}
              />
            </div>

            {/* Alertas automáticos de manutenção */}
            {maintenanceAlerts.length > 0 && (
              <section className="card mb-20">
                <h3>Status das manutenções (EA111)</h3>
                <div className="maint-alerts-grid">
                  {maintenanceAlerts.map((m) => (
                    <div key={m.id} className={`maint-pill status-${m.status}`}>
                      <div className="maint-pill-top">
                        <strong>{m.description}</strong>
                        <AlertTriangle size={15} />
                      </div>
                      <span>{m.label}</span>
                      {m.nextDueKm && (
                        <small>
                          Próxima em {m.nextDueKm.toLocaleString("pt-BR")} km
                        </small>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )}

            <div className="split-grid">
              {/* Abastecimento + Calculadora Flex */}
              <section className="card">
                <div className="card-head-inline">
                  <h3>Abastecer (lança em Combustível)</h3>
                  <Fuel size={18} />
                </div>

                <div className="flex-box">
                  <div className="form-row">
                    <div className="field">
                      <label>Preço Gasolina (R$/L)</label>
                      <input
                        value={fuelPricePerLiter}
                        onChange={(e) => setFuelPricePerLiter(e.target.value)}
                        inputMode="decimal"
                      />
                    </div>
                    <div className="field">
                      <label>Preço Etanol (R$/L)</label>
                      <input
                        value={ethanolPricePerLiter}
                        onChange={(e) => setEthanolPricePerLiter(e.target.value)}
                        inputMode="decimal"
                      />
                    </div>
                  </div>
                  {flexSuggestion && (
                    <p
                      className={`flex-tip ${
                        flexSuggestion.ethanolWins ? "positive" : ""
                      }`}
                    >
                      {flexSuggestion.text}
                    </p>
                  )}
                </div>

                <form onSubmit={handleFuelSubmit} className="form-stack mt-12">
                  <div className="form-row">
                    <div className="field">
                      <label>Valor abastecido (R$)</label>
                      <input
                        value={fuelAmount}
                        onChange={(e) => setFuelAmount(e.target.value)}
                        placeholder="Ex: 50,00"
                        inputMode="decimal"
                      />
                    </div>
                    <div className="field">
                      <label>Combustível</label>
                      <select
                        value={fuelType}
                        onChange={(e) =>
                          setFuelType(e.target.value as "gasoline" | "ethanol")
                        }
                      >
                        <option value="gasoline">Gasolina</option>
                        <option value="ethanol">Etanol</option>
                      </select>
                    </div>
                  </div>

                  <div className="field">
                    <label>Km atual do painel (opcional)</label>
                    <input
                      type="number"
                      value={fuelOdometer}
                      onChange={(e) => setFuelOdometer(e.target.value)}
                      placeholder="Ex: 145200"
                    />
                  </div>

                  <button type="submit" className="primary-btn" disabled={busy}>
                    Registrar abastecimento
                  </button>
                </form>
              </section>

              {/* Manutenção preventiva EA111 */}
              <section className="card">
                <div className="card-head-inline">
                  <h3>Registrar manutenção</h3>
                  <Wrench size={18} />
                </div>

                <div className="preset-row">
                  <button
                    type="button"
                    className="chip-btn"
                    onClick={() =>
                      applyMaintenancePreset("Troca de óleo e filtro (EA111)", 5000, 6)
                    }
                  >
                    Óleo + filtro (5k km / 6m)
                  </button>
                  <button
                    type="button"
                    className="chip-btn"
                    onClick={() =>
                      applyMaintenancePreset("Arrefecimento e aditivo", 10000, 6)
                    }
                  >
                    Arrefecimento (10k km / 6m)
                  </button>
                  <button
                    type="button"
                    className="chip-btn"
                    onClick={() =>
                      applyMaintenancePreset("Correia dentada e tensor", 50000, 36)
                    }
                  >
                    Correia (50k km / 3a)
                  </button>
                </div>

                <form onSubmit={handleMaintSubmit} className="form-stack mt-12">
                  <div className="field">
                    <label>Serviço / Peça</label>
                    <input
                      value={maintDesc}
                      onChange={(e) => setMaintDesc(e.target.value)}
                    />
                  </div>

                  <div className="form-row">
                    <div className="field">
                      <label>Valor (R$)</label>
                      <input
                        value={maintAmount}
                        onChange={(e) => setMaintAmount(e.target.value)}
                        placeholder="0,00"
                        inputMode="decimal"
                      />
                    </div>
                    <div className="field">
                      <label>Km na troca</label>
                      <input
                        type="number"
                        value={maintOdometer}
                        onChange={(e) => setMaintOdometer(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="form-row">
                    <div className="field">
                      <label>Avisar a cada (km)</label>
                      <input
                        type="number"
                        value={maintKmInterval}
                        onChange={(e) => setMaintKmInterval(e.target.value)}
                      />
                    </div>
                    <div className="field">
                      <label>Avisar a cada (meses)</label>
                      <input
                        type="number"
                        value={maintMonthsInterval}
                        onChange={(e) => setMaintMonthsInterval(e.target.value)}
                      />
                    </div>
                  </div>

                  <button type="submit" className="primary-btn" disabled={busy}>
                    Salvar manutenção e agendar alerta
                  </button>
                </form>
              </section>
            </div>

            <div className="split-grid mt-20">
              <section className="card">
                <h3>Odômetro e placa</h3>
                <form onSubmit={saveVehicleProfile} className="form-stack">
                  <div className="form-row">
                    <div className="field">
                      <label>Quilometragem atual (km)</label>
                      <input
                        type="number"
                        value={odometerInput}
                        onChange={(e) => setOdometerInput(e.target.value)}
                      />
                    </div>
                    <div className="field">
                      <label>Placa</label>
                      <input
                        value={plateInput}
                        onChange={(e) => setPlateInput(e.target.value.toUpperCase())}
                        placeholder="ABC-1D23"
                      />
                    </div>
                  </div>
                  <button type="submit" className="secondary-btn" disabled={busy}>
                    Atualizar km do Gol
                  </button>
                </form>
              </section>

              <section className="card">
                <h3>Histórico do veículo</h3>
                {vehicleLogs.length === 0 ? (
                  <Empty>Nenhum abastecimento ou manutenção registrado ainda.</Empty>
                ) : (
                  <div className="list-stack">
                    {vehicleLogs.slice(0, 8).map((l) => (
                      <div key={l.id} className="tx-row">
                        <div className="tx-info">
                          <strong>{l.description}</strong>
                          <span>
                            {new Date(l.created_at).toLocaleDateString("pt-BR")}
                            {l.odometer_km
                              ? ` · ${Number(l.odometer_km).toLocaleString("pt-BR")} km`
                              : ""}
                          </span>
                        </div>
                        <span className="tx-amount negative">
                          -{money(Number(l.amount))}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </>
        )}

        {/* METAS (CURTO, MÉDIO E LONGO PRAZO) */}
        {activeView === "goals" && (
          <>
            <Header
              title="Metas e reservas"
              subtitle="Organize objetivos de curto prazo (reserva) e longo prazo (patrimônio)."
            />

            <div className="split-grid">
              <section className="card">
                <h3>Nova meta</h3>
                <form onSubmit={addGoal} className="form-stack">
                  <div className="field">
                    <label>Nome da meta</label>
                    <input
                      value={goalTitle}
                      onChange={(e) => setGoalTitle(e.target.value)}
                      placeholder="Ex: Reserva de emergência, Investimentos longo prazo..."
                    />
                  </div>

                  <div className="form-row">
                    <div className="field">
                      <label>Prazo</label>
                      <select
                        value={goalHorizon}
                        onChange={(e) =>
                          setGoalHorizon(
                            e.target.value as "short" | "medium" | "long"
                          )
                        }
                      >
                        <option value="short">Curto prazo (até 2 anos)</option>
                        <option value="medium">Médio prazo (2 a 5 anos)</option>
                        <option value="long">Longo prazo (5+ anos)</option>
                      </select>
                    </div>
                    <div className="field">
                      <label>Valor alvo (R$)</label>
                      <input
                        value={goalTarget}
                        onChange={(e) => setGoalTarget(e.target.value)}
                        placeholder="0,00"
                        inputMode="decimal"
                      />
                    </div>
                  </div>

                  <div className="form-row">
                    <div className="field">
                      <label>Já guardado (R$)</label>
                      <input
                        value={goalInitial}
                        onChange={(e) => setGoalInitial(e.target.value)}
                        inputMode="decimal"
                      />
                    </div>
                    <div className="field">
                      <label>Data alvo (opcional)</label>
                      <input
                        type="date"
                        value={goalDeadline}
                        onChange={(e) => setGoalDeadline(e.target.value)}
                      />
                    </div>
                  </div>

                  <button type="submit" className="primary-btn" disabled={busy}>
                    Criar meta
                  </button>
                </form>
              </section>

              <section className="card">
                <h3>Suas metas ({goals.length})</h3>
                {goals.length === 0 ? (
                  <Empty>Nenhuma meta cadastrada ainda.</Empty>
                ) : (
                  <div className="list-stack">
                    {goals.map((g) => {
                      const pct = Math.min(
                        100,
                        Math.round(
                          (Number(g.current_amount) / Number(g.target_amount)) * 100
                        )
                      );
                      const horizonLabel =
                        g.horizon === "short"
                          ? "Curto prazo"
                          : g.horizon === "medium"
                          ? "Médio prazo"
                          : "Longo prazo";

                      return (
                        <div key={g.id} className="limit-item">
                          <div className="limit-top">
                            <div>
                              <strong>{g.title}</strong>
                              <span className="badge-inline">{horizonLabel}</span>
                            </div>
                            <button
                              type="button"
                              className="icon-btn danger-text"
                              onClick={() => deleteGoal(g.id)}
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>

                          <div className="limit-top mt-6">
                            <span>
                              {money(Number(g.current_amount))} de{" "}
                              {money(Number(g.target_amount))}
                            </span>
                            <strong>{pct}%</strong>
                          </div>

                          <div className="progress-track">
                            <div
                              className="progress-fill positive-fill"
                              style={{ width: `${pct}%` }}
                            />
                          </div>

                          <div className="goal-deposit-row">
                            <input
                              value={goalDepositInputs[g.id] || ""}
                              onChange={(e) =>
                                setGoalDepositInputs((prev) => ({
                                  ...prev,
                                  [g.id]: e.target.value,
                                }))
                              }
                              placeholder="Valor para somar (R$)"
                              inputMode="decimal"
                            />
                            <button
                              type="button"
                              className="secondary-btn"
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
          </>
        )}

        {/* HISTÓRICO MENSAL */}
        {activeView === "history" && (
          <>
            <Header
              title="Histórico mensal"
              subtitle="Compare meses e veja o detalhamento por categoria."
            />

            <section className="card mb-20">
              <div className="form-row">
                <div className="field">
                  <label>Selecionar mês</label>
                  <input
                    type="month"
                    value={selectedMonth}
                    onChange={(e) => setSelectedMonth(e.target.value)}
                  />
                </div>
              </div>

              <div className="stats-grid">
                <StatCard
                  label={`Entradas (${monthLabel})`}
                  value={money(monthTotals.income)}
                  detail="Receitas no mês selecionado"
                  tone="positive"
                />
                <StatCard
                  label={`Saídas (${monthLabel})`}
                  value={money(monthTotals.expense)}
                  detail="Despesas no mês selecionado"
                  tone="negative"
                />
                <StatCard
                  label="Saldo do mês"
                  value={money(monthTotals.income - monthTotals.expense)}
                  detail="Entradas menos saídas"
                  tone={
                    monthTotals.income - monthTotals.expense >= 0
                      ? "positive"
                      : "negative"
                  }
                />
              </div>

              <h4>Gastos por categoria ({monthLabel})</h4>
              {categoryTotals.length === 0 ? (
                <Empty>Sem despesas nesse mês.</Empty>
              ) : (
                <div className="list-stack">
                  {categoryTotals.map(([cat, val]) => (
                    <div key={cat} className="tx-row">
                      <strong>{cat}</strong>
                      <span className="tx-amount negative">{money(val)}</span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="card">
              <h3>Resumo por mês</h3>
              {monthlyHistory.length === 0 ? (
                <Empty>Sem histórico mensal ainda.</Empty>
              ) : (
                <div className="list-stack">
                  {monthlyHistory.map(([ym, data]) => (
                    <div key={ym} className="tx-row">
                      <div className="tx-info">
                        <strong>{ym}</strong>
                        <span>
                          {data.count} lançamento(s) · Entradas: {money(data.income)} ·
                          Saídas: {money(data.expense)}
                        </span>
                      </div>
                      <span
                        className={`tx-amount ${
                          data.income - data.expense >= 0 ? "positive" : "negative"
                        }`}
                      >
                        {money(data.income - data.expense)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}

        {/* CONSULTOR (IA VIVA COM STREAMING, AÇÕES E VOZ) */}
        {activeView === "assistant" && (
          <>
            <Header
              title="Consultor"
              subtitle="Tire dúvidas sobre gastos, investimentos de curto/longo prazo ou peça para lançar itens."
            />

            <section className="card chat-card">
              <div className="quick-prompts">
                {quickPrompts.map((qp) => (
                  <button
                    key={qp}
                    type="button"
                    className="chip-btn"
                    disabled={assistantLoading}
                    onClick={() => void sendPromptToAdvisor(qp)}
                  >
                    {qp}
                  </button>
                ))}
              </div>

              <div className="chat-messages">
                {chatHistory.map((m, idx) => (
                  <div
                    key={idx}
                    className={`chat-bubble ${
                      m.role === "user" ? "user-bubble" : "assistant-bubble"
                    }`}
                  >
                    {m.text || (assistantLoading && idx === chatHistory.length - 1 ? "Pensando..." : "")}
                  </div>
                ))}
                <div ref={chatEndRef} />
              </div>

              <form onSubmit={handleAssistantSubmit} className="chat-input-bar">
                <button
                  type="button"
                  className={`icon-btn mic-btn ${isListening ? "active-mic" : ""}`}
                  title="Falar por voz"
                  onClick={toggleVoiceInput}
                >
                  {isListening ? <MicOff size={17} /> : <Mic size={17} />}
                </button>

                <input
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Ex: Abasteci 50 de gasolina no Gol / Onde cortar gastos / Curto vs longo prazo..."
                />

                <button
                  type="submit"
                  className="primary-btn send-btn"
                  disabled={assistantLoading}
                >
                  <Send size={16} />
                  <span>{assistantLoading ? "..." : "Enviar"}</span>
                </button>
              </form>
            </section>
          </>
        )}

        {/* FAMÍLIA */}
        {activeView === "family" && (
          <>
            <Header
              title="Família"
              subtitle="Membros conectados e código de convite da carteira."
            />

            <section className="card">
              <h3>Código da família</h3>
              <div className="invite-code-box">
                <div>
                  <span className="muted-small">Compartilhe para outro membro entrar</span>
                  <div className="invite-code-value">
                    {walletMeta?.invite_code || "—"}
                  </div>
                </div>
                {walletMeta?.invite_code && (
                  <button
                    type="button"
                    className="secondary-btn"
                    onClick={async () => {
                      await navigator.clipboard.writeText(walletMeta.invite_code!);
                      setCopiedCode(true);
                      setTimeout(() => setCopiedCode(false), 2000);
                    }}
                  >
                    {copiedCode ? <Check size={15} /> : <Copy size={15} />}
                    <span>{copiedCode ? "Copiado" : "Copiar código"}</span>
                  </button>
                )}
              </div>

              <h3 className="mt-20">Membros ({members.length})</h3>
              {members.length === 0 ? (
                <Empty>Carregando membros...</Empty>
              ) : (
                <div className="list-stack">
                  {members.map((m) => (
                    <div key={m.user_id} className="tx-row">
                      <div className="tx-info">
                        <strong>
                          {m.user_id === sessionUser.id ? "Você" : "Membro da família"}
                        </strong>
                        <span>
                          {m.phone ? `Telefone: ${m.phone}` : "Telefone não cadastrado"}
                        </span>
                      </div>
                      <span className="muted-small">
                        {m.role || "Membro"}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}

        {/* AJUSTES (CÓDIGO DA FAMÍLIA, TEMA, METAS E TELEFONE WHATSAPP) */}
        {activeView === "settings" && (
          <>
            <Header
              title="Configurações"
              subtitle="Código da família, aparência, limites mensais e base para WhatsApp."
            />

            <section className="card mb-20">
              <h3>Código da família</h3>
              <p className="muted-small">
                Use este código para conectar outro aparelho ou membro à carteira.
              </p>
              <div className="invite-code-box">
                <div>
                  <span className="muted-small">Código ativo</span>
                  <div className="invite-code-value">
                    {walletMeta?.invite_code || "Não encontrado"}
                  </div>
                </div>
                {walletMeta?.invite_code && (
                  <button
                    type="button"
                    className="secondary-btn"
                    onClick={async () => {
                      await navigator.clipboard.writeText(walletMeta.invite_code!);
                      setCopiedCode(true);
                      setNotice("Código da família copiado.");
                      setTimeout(() => setCopiedCode(false), 2000);
                    }}
                  >
                    {copiedCode ? <Check size={15} /> : <Copy size={15} />}
                    <span>{copiedCode ? "Copiado" : "Copiar código"}</span>
                  </button>
                )}
              </div>
            </section>

            <section className="card">
              <h3>Preferências e metas da carteira</h3>
              <form onSubmit={handleSaveSettings} className="form-stack">
                <div className="field">
                  <label>Aparência</label>
                  <div className="theme-switch-group">
                    <button
                      type="button"
                      className={`chip-btn ${theme === "light" ? "active" : ""}`}
                      onClick={() => toggleTheme("light")}
                    >
                      <Sun size={15} />
                      <span>Tema original</span>
                    </button>
                    <button
                      type="button"
                      className={`chip-btn ${theme === "dark" ? "active" : ""}`}
                      onClick={() => toggleTheme("dark")}
                    >
                      <Moon size={15} />
                      <span>Tema preto</span>
                    </button>
                  </div>
                </div>

                <div className="form-row">
                  <div className="field">
                    <label>Nome da carteira</label>
                    <input
                      value={walletNameInput}
                      onChange={(e) => setWalletNameInput(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label>Seu WhatsApp (DDD + número — futuro bot)</label>
                    <input
                      value={myPhoneInput}
                      onChange={(e) => setMyPhoneInput(e.target.value)}
                      placeholder="Ex: 44999999999"
                    />
                  </div>
                </div>

                <div className="form-row">
                  <div className="field">
                    <label>Teto mensal de despesas (R$)</label>
                    <input
                      value={expenseLimitInput}
                      onChange={(e) => setExpenseLimitInput(e.target.value)}
                      inputMode="decimal"
                    />
                  </div>
                  <div className="field">
                    <label>Meta mensal de receitas (R$)</label>
                    <input
                      value={incomeTargetInput}
                      onChange={(e) => setIncomeTargetInput(e.target.value)}
                      inputMode="decimal"
                    />
                  </div>
                </div>

                <div className="form-row">
                  <div className="field">
                    <label>Avisar contas vencendo em (dias)</label>
                    <input
                      type="number"
                      min={0}
                      max={60}
                      value={billAlertDaysInput}
                      onChange={(e) => setBillAlertDaysInput(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label>Faixa de resumo na Visão geral</label>
                    <label className="checkbox-row mt-6">
                      <input
                        type="checkbox"
                        checked={showAgentBannerInput}
                        onChange={(e) => setShowAgentBannerInput(e.target.checked)}
                      />
                      <span>Exibir aviso de resumo no topo</span>
                    </label>
                  </div>
                </div>

                <button type="submit" className="primary-btn" disabled={busy}>
                  Salvar configurações
                </button>
              </form>
            </section>
          </>
        )}
      </main>

      <style jsx global>{styles}</style>
    </div>
  );
}

const styles = `
  :root,
  [data-theme="light"] {
    --bg: #f8f9fa;
    --surface: #ffffff;
    --surface-subtle: #f1f3f5;
    --border: #e5e7eb;
    --border-strong: #d1d5db;
    --text: #111827;
    --text-secondary: #374151;
    --text-muted: #6b7280;
    --primary: #18181b;
    --primary-hover: #27272a;
    --primary-text: #ffffff;
    --positive: #15803d;
    --positive-bg: #f0fdf4;
    --negative: #b91c1c;
    --negative-bg: #fef2f2;
    --warning: #b45309;
    --warning-bg: #fffbeb;
    --shadow-sm: 0 1px 2px rgba(0, 0, 0, 0.04);
  }

  [data-theme="dark"] {
    --bg: #09090b;
    --surface: #121215;
    --surface-subtle: #1c1c21;
    --border: #27272a;
    --border-strong: #3f3f46;
    --text: #f4f4f5;
    --text-secondary: #d4d4d8;
    --text-muted: #a1a1aa;
    --primary: #f4f4f5;
    --primary-hover: #e4e4e7;
    --primary-text: #09090b;
    --positive: #4ade80;
    --positive-bg: rgba(74, 222, 128, 0.08);
    --negative: #f87171;
    --negative-bg: rgba(248, 113, 113, 0.08);
    --warning: #fbbf24;
    --warning-bg: rgba(251, 191, 36, 0.08);
    --shadow-sm: 0 1px 3px rgba(0, 0, 0, 0.35);
  }

  * {
    box-sizing: border-box;
    min-width: 0;
  }

  html,
  body {
    margin: 0;
    padding: 0;
    background: var(--bg);
    color: var(--text);
    font-family: -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", Roboto, sans-serif;
    -webkit-font-smoothing: antialiased;
    overflow-x: hidden;
  }

  .stat-value,
  .tx-amount,
  .bill-amount,
  .invite-code-value {
    font-variant-numeric: tabular-nums;
    letter-spacing: -0.02em;
  }

  .app-shell {
    display: grid;
    grid-template-columns: 236px 1fr;
    min-height: 100vh;
  }

  .sidebar {
    background: var(--surface);
    border-right: 1px solid var(--border);
    padding: 20px 12px;
    display: flex;
    flex-direction: column;
    position: sticky;
    top: 0;
    height: 100vh;
  }

  .brand {
    display: flex;
    align-items: center;
    gap: 10px;
    padding-bottom: 16px;
    border-bottom: 1px solid var(--border);
    margin-bottom: 12px;
  }

  .brandmark {
    width: 32px;
    height: 32px;
    border-radius: 8px;
    background: var(--primary);
    color: var(--primary-text);
    font-weight: 700;
    font-size: 14px;
    display: grid;
    place-items: center;
    flex-shrink: 0;
  }

  .brand h1 {
    font-size: 15px;
    margin: 0;
    font-weight: 700;
  }

  .brand p {
    font-size: 11.5px;
    color: var(--text-muted);
    margin: 2px 0 0;
  }

  .nav-list {
    display: flex;
    flex-direction: column;
    gap: 3px;
    flex: 1;
  }

  .nav-item {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    padding: 9px 11px;
    border: none;
    border-radius: 8px;
    background: transparent;
    color: var(--text-secondary);
    font-size: 13.5px;
    font-weight: 500;
    cursor: pointer;
    text-align: left;
  }

  .nav-item:hover {
    background: var(--surface-subtle);
    color: var(--text);
  }

  .nav-item.active {
    background: var(--surface-subtle);
    color: var(--text);
    font-weight: 600;
    box-shadow: inset 2px 0 0 var(--primary);
  }

  .sidebar-footer {
    padding-top: 12px;
    border-top: 1px solid var(--border);
  }

  .main-content {
    padding: 28px 32px;
    max-width: 1140px;
    width: 100%;
    margin: 0 auto;
  }

  .page-heading {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    flex-wrap: wrap;
    gap: 14px;
    margin-bottom: 22px;
  }

  .eyebrow {
    font-size: 11px;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--text-muted);
  }

  .page-heading h1 {
    font-size: 23px;
    margin: 3px 0;
    font-weight: 700;
    letter-spacing: -0.02em;
  }

  .page-heading p {
    margin: 0;
    font-size: 13.5px;
    color: var(--text-muted);
  }

  .header-right {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }

  .theme-toggle-btn,
  .user-chip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 36px;
    padding: 0 12px;
    border-radius: 8px;
    border: 1px solid var(--border);
    background: var(--surface);
    color: var(--text);
    font-size: 12.5px;
    font-weight: 500;
  }

  .theme-toggle-btn {
    cursor: pointer;
  }

  .user-chip span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    max-width: 180px;
  }

  .agent-banner {
    width: 100%;
    padding: 12px 15px;
    border-radius: 10px;
    border: 1px solid var(--border);
    border-left-width: 3px;
    background: var(--surface);
    font-size: 13.5px;
  }

  .agent-banner.agent-positive {
    border-left-color: var(--positive);
  }

  .agent-banner.agent-alert {
    border-left-color: var(--negative);
    background: var(--negative-bg);
  }

  .agent-banner.agent-warning {
    border-left-color: var(--warning);
    background: var(--warning-bg);
  }

  .agent-banner-top {
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 11px;
    font-weight: 700;
    color: var(--text-muted);
    margin-bottom: 4px;
  }

  .agent-link {
    background: none;
    border: none;
    color: var(--text);
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
    text-decoration: underline;
    padding: 0;
  }

  .stats-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
    gap: 14px;
    margin-bottom: 20px;
  }

  .split-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
    gap: 16px;
  }

  .card,
  .stat-card,
  .auth-card {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 12px;
    padding: 18px 20px;
    box-shadow: var(--shadow-sm);
  }

  .card h3,
  .card h4 {
    margin: 0 0 12px;
    font-size: 15.5px;
    font-weight: 600;
  }

  .card-head-inline {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 12px;
  }

  .card-head-inline h3 {
    margin: 0;
  }

  .stat-top {
    font-size: 12.5px;
    color: var(--text-muted);
    font-weight: 500;
  }

  .stat-value {
    font-size: 23px;
    font-weight: 700;
    margin: 6px 0 4px;
  }

  .stat-detail {
    font-size: 12px;
    color: var(--text-muted);
  }

  .positive {
    color: var(--positive);
  }

  .negative {
    color: var(--negative);
  }

  .danger-text {
    color: var(--negative);
  }

  .form-stack {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .form-row {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
    gap: 12px;
  }

  .field {
    display: flex;
    flex-direction: column;
    gap: 5px;
  }

  .field label {
    font-size: 12.5px;
    font-weight: 500;
    color: var(--text-secondary);
  }

  input,
  select,
  textarea {
    width: 100%;
    height: 39px;
    padding: 0 11px;
    border-radius: 8px;
    border: 1px solid var(--border);
    background: var(--surface);
    color: var(--text);
    font-size: 14px;
    outline: none;
  }

  input:focus,
  select:focus,
  textarea:focus {
    border-color: var(--border-strong);
    box-shadow: 0 0 0 2px color-mix(in srgb, var(--border-strong) 22%, transparent);
  }

  /* Mantém todos os campos no mesmo padrão visual do tema ativo. */
  [data-theme="light"] input,
  [data-theme="light"] select,
  [data-theme="light"] textarea {
    color-scheme: light;
    background-color: #ffffff !important;
    color: #111827 !important;
    border-color: #d1d5db;
  }

  [data-theme="light"] input::placeholder,
  [data-theme="light"] textarea::placeholder {
    color: #6b7280 !important;
    opacity: 1;
  }

  [data-theme="light"] select option {
    background: #ffffff;
    color: #111827;
  }

  [data-theme="dark"] input,
  [data-theme="dark"] select,
  [data-theme="dark"] textarea {
    color-scheme: dark;
    background-color: #121215 !important;
    color: #f4f4f5 !important;
    border-color: #3f3f46;
  }

  [data-theme="dark"] input::placeholder,
  [data-theme="dark"] textarea::placeholder {
    color: #a1a1aa !important;
    opacity: 1;
  }

  .primary-btn {
    height: 39px;
    padding: 0 15px;
    border-radius: 8px;
    border: none;
    background: var(--primary);
    color: var(--primary-text);
    font-size: 13.5px;
    font-weight: 600;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    width: 100%;
  }

  .primary-btn:hover {
    background: var(--primary-hover);
  }

  .secondary-btn {
    height: 36px;
    padding: 0 12px;
    border-radius: 8px;
    border: 1px solid var(--border);
    background: var(--surface);
    color: var(--text);
    font-size: 12.5px;
    font-weight: 500;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
  }

  .secondary-btn:hover {
    background: var(--surface-subtle);
  }

  .link-btn {
    background: none;
    border: none;
    color: var(--text-muted);
    font-size: 12.5px;
    font-weight: 500;
    cursor: pointer;
    padding: 0;
  }

  .link-btn:hover {
    color: var(--text);
  }

  .icon-btn {
    width: 34px;
    height: 34px;
    border-radius: 8px;
    border: 1px solid var(--border);
    background: var(--surface);
    color: var(--text-secondary);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
  }

  .icon-btn:hover {
    background: var(--surface-subtle);
  }

  .list-stack {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .tx-row,
  .bill-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    padding: 10px 12px;
    border-radius: 9px;
    background: var(--surface-subtle);
  }

  .tx-info {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .tx-info strong {
    font-size: 13.5px;
    font-weight: 600;
  }

  .tx-info span {
    font-size: 12px;
    color: var(--text-muted);
  }

  .tx-amount,
  .bill-amount {
    font-size: 13.5px;
    font-weight: 700;
    white-space: nowrap;
  }

  .tx-actions-group,
  .bill-right {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .toolbar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    flex-wrap: wrap;
    gap: 10px;
    margin-bottom: 14px;
  }

  .filter-group,
  .theme-switch-group,
  .preset-row,
  .quick-prompts {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .theme-switch-group {
    display: grid;
    grid-template-columns: 1fr 1fr;
  }

  .chip-btn {
    height: 34px;
    padding: 0 11px;
    border-radius: 8px;
    border: 1px solid var(--border);
    background: var(--surface);
    color: var(--text-secondary);
    font-size: 12.5px;
    font-weight: 500;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
  }

  .chip-btn.active {
    background: var(--primary);
    color: var(--primary-text);
    border-color: var(--primary);
    font-weight: 600;
  }

  .limit-item {
    padding: 12px;
    border-radius: 10px;
    background: var(--surface-subtle);
    display: flex;
    flex-direction: column;
    gap: 7px;
  }

  .limit-top {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    font-size: 13px;
  }

  .progress-track {
    height: 7px;
    border-radius: 999px;
    background: var(--border);
    overflow: hidden;
  }

  .progress-fill {
    height: 100%;
    background: var(--primary);
    transition: width 0.25s ease;
  }

  .progress-fill.danger {
    background: var(--negative);
  }

  .progress-fill.positive-fill {
    background: var(--positive);
  }

  .goal-deposit-row {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 8px;
    margin-top: 4px;
  }

  .badge-inline {
    margin-left: 8px;
    font-size: 11px;
    color: var(--text-muted);
    font-weight: 500;
  }

  .maint-alerts-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
    gap: 10px;
  }

  .maint-pill {
    padding: 11px 13px;
    border-radius: 9px;
    border: 1px solid var(--border);
    display: flex;
    flex-direction: column;
    gap: 3px;
    font-size: 12.5px;
  }

  .maint-pill.status-warning {
    background: var(--warning-bg);
    border-color: var(--warning);
  }

  .maint-pill.status-overdue {
    background: var(--negative-bg);
    border-color: var(--negative);
  }

  .maint-pill-top {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }

  .flex-box {
    padding: 10px 12px;
    border-radius: 9px;
    background: var(--surface-subtle);
  }

  .flex-tip {
    margin: 8px 0 0;
    font-size: 12.5px;
    font-weight: 500;
  }

  .invite-code-box {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    padding: 14px;
    border-radius: 10px;
    background: var(--surface-subtle);
    border: 1px solid var(--border);
  }

  .invite-code-value {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 19px;
    font-weight: 700;
    letter-spacing: 0.1em;
    margin-top: 2px;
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
    max-width: 82%;
    padding: 11px 14px;
    border-radius: 12px;
    font-size: 13.5px;
    line-height: 1.5;
    white-space: pre-wrap;
  }

  .user-bubble {
    align-self: flex-end;
    background: var(--primary);
    color: var(--primary-text);
  }

  .assistant-bubble {
    align-self: flex-start;
    background: var(--surface-subtle);
    color: var(--text);
  }

  .chat-input-bar {
    display: grid;
    grid-template-columns: auto 1fr auto;
    gap: 8px;
    align-items: center;
  }

  .send-btn {
    width: auto;
    padding: 0 14px;
  }

  .active-mic {
    border-color: var(--negative);
    color: var(--negative);
  }

  .checkbox-row {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 12.5px;
    color: var(--text-secondary);
    cursor: pointer;
  }

  .checkbox-row input[type="checkbox"] {
    width: 16px;
    height: 16px;
  }

  .notice-bar,
  .notice {
    padding: 10px 14px;
    border-radius: 9px;
    background: var(--surface);
    border: 1px solid var(--border);
    font-size: 13px;
    margin-bottom: 16px;
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 10px;
  }

  .notice-bar button {
    background: none;
    border: none;
    color: var(--text-muted);
    cursor: pointer;
    font-size: 12px;
  }

  .empty-state {
    padding: 20px;
    text-align: center;
    color: var(--text-muted);
    font-size: 13px;
    background: var(--surface-subtle);
    border-radius: 9px;
  }

  .muted-small {
    font-size: 12px;
    color: var(--text-muted);
  }

  .muted-row {
    opacity: 0.65;
  }

  .mt-6 { margin-top: 6px; }
  .mt-12 { margin-top: 12px; }
  .mt-16 { margin-top: 16px; }
  .mt-20 { margin-top: 20px; }
  .mb-20 { margin-bottom: 20px; }

  .auth-screen {
    min-height: 100vh;
    display: grid;
    place-items: center;
    padding: 20px;
  }

  .auth-card {
    width: 100%;
    max-width: 400px;
  }

  .auth-intro h2 {
    margin: 0 0 4px;
    font-size: 19px;
  }

  .auth-intro p {
    margin: 0 0 16px;
    font-size: 13px;
    color: var(--text-muted);
  }

  .text-btn {
    background: none;
    border: none;
    color: var(--text-muted);
    font-size: 12.5px;
    cursor: pointer;
    margin-top: 12px;
    width: 100%;
    text-align: center;
  }

  .separator {
    text-align: center;
    margin: 16px 0;
    font-size: 11px;
    color: var(--text-muted);
    text-transform: uppercase;
  }

  /* Celular (até 768px) */
  @media (max-width: 1100px) {
    .split-grid {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  @media (max-width: 768px) {
    .app-shell {
      grid-template-columns: 1fr;
      padding-bottom: 72px;
    }

    .sidebar {
      position: fixed;
      top: auto;
      bottom: 0;
      left: 0;
      right: 0;
      height: 64px;
      z-index: 50;
      flex-direction: row;
      align-items: center;
      padding: 4px 8px;
      overflow-x: auto;
      overflow-y: hidden;
      border-right: none;
      border-top: 1px solid var(--border);
    }

    .brand,
    .sidebar-footer {
      display: none;
    }

    .nav-list {
      flex-direction: row;
      gap: 4px;
      flex: none;
    }

    .nav-item {
      flex-direction: column;
      justify-content: center;
      width: auto;
      min-width: 66px;
      padding: 5px 8px;
      gap: 3px;
      font-size: 10.5px;
      box-shadow: none !important;
    }

    .main-content {
      padding: 16px 14px;
    }

    .page-heading {
      flex-direction: column;
      align-items: stretch;
    }

    .header-right {
      justify-content: space-between;
      width: 100%;
    }

    .stats-grid,
    .split-grid {
      grid-template-columns: 1fr;
    }

    .tx-row,
    .bill-row,
    .invite-code-box {
      flex-direction: column;
      align-items: flex-start;
    }

    .tx-actions-group,
    .bill-right {
      width: 100%;
      justify-content: space-between;
    }

    .chat-bubble {
      max-width: 92%;
    }

    input,
    select,
    textarea {
      font-size: 16px;
      height: 43px;
    }
  }
`;
