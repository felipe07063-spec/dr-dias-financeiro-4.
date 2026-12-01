 "use client";



import { FormEvent, ReactNode, useCallback, useEffect, useMemo, useState } from "react";

import { supabase } from "@/lib/supabase";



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

};



type WalletInfo = {

id: string;

invite_code?: string;

name?: string;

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



const DEFAULT_SETTINGS: AppSettings = {

walletDisplayName: "Carteira familiar",

expenseLimit: 3000,

incomeTarget: 5000,

billAlertDays: 5,

showAgentBanner: true,

};



const STORAGE_KEY = "dr_dias_settings_v1";



const money = (n: number) =>

n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });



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

return ${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")};

};



const daysUntilDate = (yyyyMmDd: string): number => {

const now = new Date();

const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();

const target = new Date(${yyyyMmDd}T00:00:00).getTime();

return Math.round((target - startOfToday) / (1000 * 60 * 60 * 24));

};



const categories = [

"Alimentação",

"Moradia",

"Transporte",

"Combustível",

"Saúde",

"Lazer",

"Salário",

"Contas",

"Educação",

"Restaurantes",

"Compras",

"Pets",

"Cartão de crédito",

"Outros",

];



const categoryIcons: Record<string, string> = {

Alimentação: "🛒",

Moradia: "🏠",

Transporte: "🚗",

Combustível: "⛽",

Saúde: "💊",

Lazer: "🎮",

Salário: "💰",

Contas: "💡",

Educação: "📚",

Restaurantes: "🍔",

Compras: "🛍️",

Pets: "🐶",

"Cartão de crédito": "💳",

Outros: "📦",

};



const icon = (category: string) => categoryIcons[category] || "📌";



const navItems: { id: ViewId; label: string; emoji: string }[] = [

{ id: "home", label: "Visão geral", emoji: "◫" },

{ id: "expenses", label: "Despesas", emoji: "↘" },

{ id: "transactions", label: "Lançamentos", emoji: "⇄" },

{ id: "bills", label: "Contas futuras", emoji: "▤" },

{ id: "history", label: "Histórico mensal", emoji: "▦" },

{ id: "assistant", label: "Assistente IA", emoji: "✧" },

{ id: "family", label: "Família", emoji: "♡" },

{ id: "settings", label: "Configurações", emoji: "⚙" },

];



export default function Home() {

const [sessionUser, setSessionUser] = useState<Profile | null>(null);

const [authReady, setAuthReady] = useState(false);

const [email, setEmail] = useState("");

const [password, setPassword] = useState("");

const [authMode, setAuthMode] = useState<"login" | "signup">("login");



const [walletId, setWalletId] = useState("");

const [walletMeta, setWalletMeta] = useState<WalletInfo | null>(null);

const [inviteCode, setInviteCode] = useState("");



const [transactions, setTransactions] = useState<Tx[]>([]);

const [futureBills, setFutureBills] = useState<FutureBill[]>([]);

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



const [selectedMonth, setSelectedMonth] = useState(monthNow);

const [message, setMessage] = useState("");

const [chatHistory, setChatHistory] = useState<{ role: "assistant" | "user"; text: string }[]>([

{

role: "assistant",

text: "Olá! Sou o assistente executivo do DR DIAS. Posso resumir receitas, despesas, saldo líquido e apontar onde concentrar economia.",

},

]);



// Configurações salvas e inputs do formulário de configurações

const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);

const [walletNameInput, setWalletNameInput] = useState(DEFAULT_SETTINGS.walletDisplayName);

const [expenseLimitInput, setExpenseLimitInput] = useState("3.000,00");

const [incomeTargetInput, setIncomeTargetInput] = useState("5.000,00");

const [billAlertDaysInput, setBillAlertDaysInput] = useState("5");

const [showAgentBannerInput, setShowAgentBannerInput] = useState(true);



const [busy, setBusy] = useState(false);

const [notice, setNotice] = useState("");



useEffect(() => {

try {

const raw = window.localStorage.getItem(STORAGE_KEY);

if (!raw) return;

const parsed = JSON.parse(raw) as Partial<AppSettings>;

const merged: AppSettings = {

walletDisplayName:

typeof parsed.walletDisplayName === "string" && parsed.walletDisplayName.trim()

? parsed.walletDisplayName.trim()

: DEFAULT_SETTINGS.walletDisplayName,

expenseLimit:

typeof parsed.expenseLimit === "number" && parsed.expenseLimit > 0

? parsed.expenseLimit

: DEFAULT_SETTINGS.expenseLimit,

incomeTarget:

typeof parsed.incomeTarget === "number" && parsed.incomeTarget > 0

? parsed.incomeTarget

: DEFAULT_SETTINGS.incomeTarget,

billAlertDays:

typeof parsed.billAlertDays === "number" && parsed.billAlertDays >= 0

? parsed.billAlertDays

: DEFAULT_SETTINGS.billAlertDays,

showAgentBanner:

typeof parsed.showAgentBanner === "boolean"

? parsed.showAgentBanner

: DEFAULT_SETTINGS.showAgentBanner,

};

setSettings(merged);

setWalletNameInput(merged.walletDisplayName);

setExpenseLimitInput(

merged.expenseLimit.toLocaleString("pt-BR", { minimumFractionDigits: 2 })

);

setIncomeTargetInput(

merged.incomeTarget.toLocaleString("pt-BR", { minimumFractionDigits: 2 })

);

setBillAlertDaysInput(String(merged.billAlertDays));

setShowAgentBannerInput(merged.showAgentBanner);

} catch {

// ignora erro de leitura local

}

}, []);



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



const loadTransactions = useCallback(async (id: string) => {

if (!supabase) return;

const { data, error } = await supabase

.from("transactions")

.select("*")

.eq("wallet_id", id)

.order("created_at", { ascending: false });



if (error) setNotice(error.message);

else setTransactions((data || []) as Tx[]);

}, []);



const loadFutureBills = useCallback(async (id: string) => {

if (!supabase) return;

const { data, error } = await supabase

.from("future_bills")

.select("*")

.eq("wallet_id", id)

.order("due_date", { ascending: true });



if (error) setNotice(error.message);

else setFutureBills((data || []) as FutureBill[]);

}, []);



const loadWalletDetails = useCallback(async (id: string) => {

if (!supabase) return;

const { data, error } = await supabase

.from("wallets")

.select("id, invite_code, name")

.eq("id", id)

.maybeSingle();



if (!error && data) {

setWalletMeta(data as WalletInfo);

} else {

setWalletMeta({ id });

}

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

await Promise.all([loadWalletDetails(id), loadTransactions(id), loadFutureBills(id)]);

}, [sessionUser, loadWalletDetails, loadTransactions, loadFutureBills]);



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

setNotice("Carteira familiar criada. Compartilhe o código de convite.");

await Promise.all([

loadWalletDetails(createdId),

loadTransactions(createdId),

loadFutureBills(createdId),

]);

}



setBusy(false);

}



async function joinWallet() {

if (!supabase) return;



setBusy(true);

setNotice("");

const { error } = await supabase.rpc("join_family_wallet", {

invite_code_input: inviteCode.trim().toUpperCase(),

});



if (error) {

setNotice(error.message);

} else {

setInviteCode("");

setNotice("Você entrou na carteira familiar!");

await loadWallet();

}



setBusy(false);

}



async function addTransaction(e: FormEvent) {

e.preventDefault();

const value = parseBRLAmount(amount);



if (!supabase || !walletId || !description.trim() || !Number.isFinite(value) || value <= 0) {

setNotice("Confira a descrição e informe um valor válido maior que zero.");

return;

}



setBusy(true);

setNotice("");



const { error } = await supabase.from("transactions").insert({

wallet_id: walletId,

description: description.trim(),

amount: value,

kind,

category,

created_by: sessionUser?.id,

});



if (error) {

setNotice(error.message);

} else {

setDescription("");

setAmount("");

await loadTransactions(walletId);

setNotice("Lançamento salvo com sucesso!");

}



setBusy(false);

}



async function addFutureBill(e: FormEvent) {

e.preventDefault();

const value = parseBRLAmount(billAmount);



if (

!supabase ||

!walletId ||

!billDescription.trim() ||

!Number.isFinite(value) ||

value <= 0 ||

!billDueDate

) {

setNotice("Confira os dados da conta futura.");

return;

}



setBusy(true);

setNotice("");



const { error } = await supabase.from("future_bills").insert({

wallet_id: walletId,

description: billDescription.trim(),

amount: value,

category: billCategory,

due_date: billDueDate,

created_by: sessionUser?.id,

});



if (error) {

setNotice(error.message);

} else {

setBillDescription("");

setBillAmount("");

setBillCategory("Contas");

setBillDueDate(today());

await loadFutureBills(walletId);

setNotice("Conta futura cadastrada! Ela ainda não desconta do saldo.");

}



setBusy(false);

}



async function payFutureBill(bill: FutureBill) {

if (!supabase || !walletId) return;



if (bill.paid) {

setNotice("Essa conta já está marcada como paga.");

return;

}



if (

!window.confirm(

Confirmar pagamento de ${bill.description} no valor de ${money(Number(bill.amount))}?

)

) {

return;

}



setBusy(true);

setNotice("");



const { error } = await supabase.rpc("pay_future_bill", {

p_bill_id: bill.id,

});



if (error) {

setNotice(error.message);

} else {

await Promise.all([loadTransactions(walletId), loadFutureBills(walletId)]);

setNotice("Conta paga e despesa registrada no financeiro!");

}



setBusy(false);

}



async function deleteFutureBill(id: string) {

if (!supabase || !walletId || !window.confirm("Excluir esta conta futura?")) return;



setBusy(true);

const { error } = await supabase.from("future_bills").delete().eq("id", id);



if (error) setNotice(error.message);

else {

await loadFutureBills(walletId);

setNotice("Conta futura removida.");

}

setBusy(false);

}



async function editTransaction(t: Tx) {

if (!supabase || !walletId) return;



const newDescription = window.prompt("Descrição do lançamento:", t.description);

if (newDescription === null || !newDescription.trim()) return;



const newAmountText = window.prompt(

"Valor em reais:",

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

.update({

description: newDescription.trim(),

amount: newAmount,

})

.eq("id", t.id);



if (error) setNotice(error.message);

else {

await loadTransactions(walletId);

setNotice("Lançamento atualizado.");

}

}



async function deleteTransaction(id: string) {

if (!supabase || !walletId || !window.confirm("Excluir este lançamento?")) return;



const { error } = await supabase.from("transactions").delete().eq("id", id);



if (error) setNotice(error.message);

else {

await loadTransactions(walletId);

setNotice("Lançamento excluído.");

}

}



function handleSaveSettings(e: FormEvent) {

e.preventDefault();

const nextExpenseLimit = parseBRLAmount(expenseLimitInput);

const nextIncomeTarget = parseBRLAmount(incomeTargetInput);

const nextAlertDays = Number(billAlertDaysInput);



if (!Number.isFinite(nextExpenseLimit) || nextExpenseLimit <= 0) {

setNotice("Informe um limite mensal de despesas maior que zero.");

return;

}

if (!Number.isFinite(nextIncomeTarget) || nextIncomeTarget <= 0) {

setNotice("Informe uma meta mensal de receitas maior que zero.");

return;

}

if (!Number.isInteger(nextAlertDays) || nextAlertDays < 0 || nextAlertDays > 60) {

setNotice("Os dias de alerta antecipado devem estar entre 0 e 60.");

return;

}



const cleanName = walletNameInput.trim() || DEFAULT_SETTINGS.walletDisplayName;

const nextSettings: AppSettings = {

walletDisplayName: cleanName,

expenseLimit: nextExpenseLimit,

incomeTarget: nextIncomeTarget,

billAlertDays: nextAlertDays,

showAgentBanner: showAgentBannerInput,

};



setSettings(nextSettings);

setWalletNameInput(cleanName);

setExpenseLimitInput(

nextExpenseLimit.toLocaleString("pt-BR", { minimumFractionDigits: 2 })

);

setIncomeTargetInput(

nextIncomeTarget.toLocaleString("pt-BR", { minimumFractionDigits: 2 })

);



try {

window.localStorage.setItem(STORAGE_KEY, JSON.stringify(nextSettings));

} catch {

// ignora erro de armazenamento

}



setNotice("Configurações salvas e aplicadas em todo o sistema!");

}



function handleResetSettings() {

setSettings(DEFAULT_SETTINGS);

setWalletNameInput(DEFAULT_SETTINGS.walletDisplayName);

setExpenseLimitInput(

DEFAULT_SETTINGS.expenseLimit.toLocaleString("pt-BR", { minimumFractionDigits: 2 })

);

setIncomeTargetInput(

DEFAULT_SETTINGS.incomeTarget.toLocaleString("pt-BR", { minimumFractionDigits: 2 })

);

setBillAlertDaysInput(String(DEFAULT_SETTINGS.billAlertDays));

setShowAgentBannerInput(DEFAULT_SETTINGS.showAgentBanner);



try {

window.localStorage.removeItem(STORAGE_KEY);

} catch {

// ignora erro de armazenamento

}



setNotice("Configurações restauradas para os valores padrão.");

}



function exportTransactionsCSV() {

if (transactions.length === 0) {

setNotice("Não há lançamentos para exportar.");

return;

}



const header = "Data;Tipo;Categoria;Descricao;Valor";

const rows = transactions.map((t) => {

const dateStr = new Date(t.created_at).toLocaleDateString("pt-BR");

const kindStr = t.kind === "income" ? "Receita" : "Despesa";

const safeDesc = "${t.description.replace(/"/g, '""')}";

const amountStr = Number(t.amount).toFixed(2).replace(".", ",");

return ${dateStr};${kindStr};${t.category};${safeDesc};${amountStr};

});



const csvContent = "\uFEFF" + [header, ...rows].join("\n");

const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });

const url = URL.createObjectURL(blob);

const link = document.createElement("a");

link.href = url;

link.download = dr-dias-lancamentos-${today()}.csv;

link.click();

URL.revokeObjectURL(url);

setNotice("Arquivo CSV exportado com sucesso!");

}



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



const monthExpenses = useMemo(

() => monthTransactions.filter((t) => t.kind === "expense"),

[monthTransactions]

);



const categoryTotals = useMemo(() => {

const result: Record<string, number> = {};

monthExpenses.forEach((t) => {

result[t.category] = (result[t.category] || 0) + Number(t.amount);

});

return Object.entries(result).sort((a, b) => b[1] - a[1]);

}, [monthExpenses]);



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



const agentBanner = useMemo(() => {

const overdueBills = pendingBills.filter((b) => daysUntilDate(b.due_date) < 0);

const dueSoonBills = pendingBills.filter((b) => {

const diff = daysUntilDate(b.due_date);

return diff >= 0 && diff <= settings.billAlertDays;

});



if (currentMonthTotals.expense > settings.expenseLimit) {

return {

tone: "alert" as const,

badge: "AGENTE · LIMITE ULTRAPASSADO",

text: `Você gastou ${money(currentMonthTotals.expense)} neste mês — acima do seu teto de ${money(

settings.expenseLimit

)}.`,

};

}



if (overdueBills.length > 0) {

return {

tone: "alert" as const,

badge: "AGENTE · CONTA VENCIDA",

text: Atenção: há ${overdueBills.length} conta(s) vencida(s) em aberto, começando por "${overdueBills[0].description}".,

};

}



if (currentMonthTotals.expense > currentMonthTotals.income && currentMonthTotals.expense > 0) {

return {

tone: "alert" as const,

badge: "AGENTE · ATENÇÃO AO FLUXO",

text: `As despesas do mês (${money(

currentMonthTotals.expense

)}) já superaram as receitas (${money(currentMonthTotals.income)}).`,

};

}



if (currentMonthTotals.income >= settings.incomeTarget && currentMonthTotals.income > 0) {

return {

tone: "positive" as const,

badge: "AGENTE · META ATINGIDA",

text: `Sua receita do mês (${money(

currentMonthTotals.income

)}) superou a meta de ${money(settings.incomeTarget)}. Excelente ritmo!`,

};

}



if (dueSoonBills.length > 0) {

return {

tone: "info" as const,

badge: "AGENTE · VENCIMENTO PRÓXIMO",

text: `${dueSoonBills.length} conta(s) vence(m) nos próximos ${settings.billAlertDays} dia(s): "${

dueSoonBills[0].description

}" (${money(Number(dueSoonBills[0].amount))}).`,

};

}



return {

tone: "positive" as const,

badge: "AGENTE · PAINEL SAUDÁVEL",

text: `Mês dentro dos parâmetros: ${money(currentMonthTotals.income)} de entradas e ${money(

currentMonthTotals.expense

)} de saídas (teto ${money(settings.expenseLimit)}).`,

};

}, [currentMonthTotals, pendingBills, settings]);



function handleAssistantSubmit(e: FormEvent) {

e.preventDefault();

const trimmed = message.trim();

if (!trimmed) return;



const q = trimmed.toLowerCase();

let reply = "";



if (q.includes("quanto") || q.includes("resumo") || q.includes("gastei") || q.includes("saldo")) {

reply = `Resumo de ${transactions.length} lançamentos: receitas de ${money(

totals.income

)}, despesas de ${money(totals.expense)} e saldo líquido de ${money(

totals.income - totals.expense

)}. No mês atual, você usou ${money(currentMonthTotals.expense)} do limite de ${money(

settings.expenseLimit

)}.`;

} else if (

q.includes("econom") ||

q.includes("cortar") ||

q.includes("reduzir") ||

q.includes("maior")

) {

const byCategory = transactions

.filter((t) => t.kind === "expense")

.reduce((acc: Record<string, number>, t) => {

acc[t.category] = (acc[t.category] || 0) + Number(t.amount);

return acc;

}, {});



const biggest = Object.entries(byCategory).sort((a, b) => b[1] - a[1])[0];

reply = biggest

? `O maior centro de custo acumulado é "${biggest[0]}" com ${money(

biggest[1]

)}. Ajustar essa categoria ajuda a manter seus gastos abaixo de ${money(

settings.expenseLimit

)}.`

: "Ainda não há despesas suficientes registradas para sugerir cortes.";

} else if (q.includes("conta") || q.includes("futura") || q.includes("vencer")) {

reply =

pendingBills.length > 0

? `Você tem ${pendingBills.length} contas futuras pendentes totalizando ${money(

pendingTotal

)}. A próxima é "${pendingBills[0].description}" (${money(

Number(pendingBills[0].amount)

)}) em ${new Date(${pendingBills[0].due_date}T12:00:00).toLocaleDateString("pt-BR")}.`

: "Não há contas futuras pendentes no momento.";

} else {

reply =

"Posso apresentar o resumo de receitas/despesas, comparar seus gastos com o limite configurado, analisar contas futuras ou apontar a categoria com maior gasto.";

}



setChatHistory((prev) => [

...prev,

{ role: "user", text: trimmed },

{ role: "assistant", text: reply },

]);

setMessage("");

}



const monthLabel = useMemo(() => {

const d = new Date(${selectedMonth}-15T12:00:00);

if (Number.isNaN(d.getTime())) return selectedMonth;

return d.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });

}, [selectedMonth]);



function Header({ title, subtitle }: { title: string; subtitle: string }) {

return (

<div className="page-heading">

<div className="heading-main">

<div className="eyebrow">DR DIAS</div>

<h1>{title}</h1>

<p>{subtitle}</p>

</div>



{activeView === "home" && settings.showAgentBanner && (

<div className={agent-banner agent-${agentBanner.tone}}>

<div className="agent-banner-top">

<span className="agent-badge">✦ {agentBanner.badge}</span>

<div className="agent-actions">

<button

type="button"

className="agent-link"

onClick={() => setActiveView("settings")}

>

Configurar

</button>

<span>·</span>

<button

type="button"

className="agent-link"

onClick={() => setActiveView("assistant")}

>

IA →

</button>

</div>

</div>

<p>{agentBanner.text}</p>

</div>

)}



<div className="user-chip">

<span className="user-avatar">✦</span>

<span>{sessionUser?.email || "Minha família"}</span>

</div>

</div>

);

}



function StatCard({

label,

value,

detail,

tone = "",

symbol,

}: {

label: string;

value: string;

detail: string;

tone?: string;

symbol: string;

}) {

return (

<div className="stat-card">

<div className="stat-top">

<span>{label}</span>

<span className="stat-symbol">{symbol}</span>

</div>

<div className={stat-value ${tone}}>{value}</div>

<div className="stat-detail">{detail}</div>

</div>

);

}



function Empty({ children }: { children: ReactNode }) {

return <div className="empty-state">{children}</div>;

}



if (!authReady) {

return (

<main className="auth-screen">

<div className="auth-card">Carregando DR DIAS...</div>

<style jsx global>{styles}</style>

</main>

);

}



if (!sessionUser) {

return (

<main className="auth-screen">

<section className="auth-card">

<div className="brand">

<div className="brandmark">V</div>

<div>

<h1>DR DIAS</h1>

<p>FINANCEIRO EXECUTIVO</p>

</div>

</div>

<div className="auth-intro">

<span className="eyebrow">ACESSO CORPORATIVO & FAMILIAR</span>

<h2>{authMode === "login" ? "Bem-vindo de volta." : "Crie seu acesso."}</h2>

<p>Controle preciso de fluxo de caixa, contas futuras e carteira compartilhada.</p>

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

? "Entrar na carteira →"

: "Criar conta →"}

</button>

</form>

<button

type="button"

className="text-btn"

onClick={() => setAuthMode(authMode === "login" ? "signup" : "login")}

>

{authMode === "login" ? "Primeiro acesso? Criar conta" : "Já tem conta? Entrar"}

</button>

{notice && <div className="notice">{notice}</div>}

{!supabase && <div className="notice">Configure o Supabase seguindo o LEIA-ME.md.</div>}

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

<div className="brandmark">V</div>

<div>

<h1>DR DIAS</h1>

<p>FINANCEIRO EXECUTIVO</p>

</div>

</div>

<div className="auth-intro">

<span className="eyebrow">CONFIGURAÇÃO INICIAL</span>

<h2>Sua carteira familiar</h2>

<p>

Crie a carteira no primeiro acesso. Depois, o segundo membro entra usando o código de

convite.

</p>

</div>

<button type="button" className="primary-btn" onClick={createWallet} disabled={busy}>

＋ Criar carteira familiar

</button>

<div className="separator">

<span>OU ENTRE EM UMA CARTEIRA</span>

</div>

<div className="field">

<label>Código de convite</label>

<input

value={invit
