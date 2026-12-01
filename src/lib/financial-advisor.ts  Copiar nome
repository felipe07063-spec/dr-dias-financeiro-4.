
export type AdvisorMessage = {
  role: "user" | "assistant";
  text: string;
};

type AddTransactionAction = {
  tool: "add_transaction";
  args: {
    amount: number | string;
    kind?: "income" | "expense" | string;
    category?: string;
    description?: string;
  };
};

type AddFuelAction = {
  tool: "add_fuel_log";
  args: {
    amount: number | string;
    fuelType?: "gasoline" | "ethanol" | string;
    pricePerLiter?: number;
    odometerKm?: number;
  };
};

type AddMaintenanceAction = {
  tool: "add_maintenance_log";
  args: {
    amount: number | string;
    description?: string;
    odometerKm?: number;
    addKmInterval?: number;
    addMonthsInterval?: number;
  };
};

type CreateGoalAction = {
  tool: "create_goal";
  args: {
    targetAmount: number | string;
    title?: string;
    horizon?: string;
    initialAmount?: number | string;
  };
};

export type AdvisorToolAction =
  | AddTransactionAction
  | AddFuelAction
  | AddMaintenanceAction
  | CreateGoalAction;
