/**
 * Tipos e contratos do Consultor Financeiro do Financeiro Dias.
 * Salve este arquivo em: src/lib/financial-advisor.ts
 * (ou lib/financial-advisor.ts, conforme a estrutura do projeto).
 *
 * Este arquivo contém CÓDIGO TypeScript. Não implementa gravação,
 * reprodução ou reconhecimento de áudio.
 */

export type AdvisorMessage = {
  role: "user" | "assistant";
  text: string;
};

export type AddTransactionAction = {
  type: "add_transaction";
  description: string;
  amount: number;
  kind: "income" | "expense";
  category?: string;
};

export type RegisterFuelAction = {
  type: "register_fuel";
  amount: number;
  fuel_type?: "gasoline" | "ethanol";
  price_per_liter?: number;
  odometer_km?: number;
};

export type RegisterMaintenanceAction = {
  type: "register_maintenance";
  description: string;
  amount: number;
  odometer_km?: number;
  next_due_km_interval?: number;
  next_due_months_interval?: number;
};

export type AdvisorToolAction =
  | AddTransactionAction
  | RegisterFuelAction
  | RegisterMaintenanceAction;

export type AdvisorRequestContext = {
  walletName?: string;
  familyCode?: string;
  totals?: {
    balance?: number;
    incomeMonth?: number;
    expenseMonth?: number;
    netMonth?: number;
  };
  settings?: Record<string, unknown>;
  categoryLimits?: unknown[];
  expensesByCategoryMonth?: unknown[];
  openBillsTotal?: number;
  upcomingBillsCount?: number;
  goals?: unknown[];
  vehicle?: Record<string, unknown>;
  vehicleStats?: Record<string, unknown>;
};

export type AdvisorApiRequest = {
  messages: AdvisorMessage[];
  context?: AdvisorRequestContext;
};

export type AdvisorApiResponse = {
  reply: string;
  actions?: AdvisorToolAction[];
  error?: string;
};
