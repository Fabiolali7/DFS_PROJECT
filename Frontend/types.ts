export enum Gender {
  Male = 'Male',
  Female = 'Female'
}

export enum LoanStatus {
  Open = 'Open',
  Closed = 'Closed',
  Defaulted = 'Defaulted'
}

export enum ProductType {
  SevenDay = '7-Day',
  FourteenDay = '14-Day',
  ThirtyDay = '30-Day'
}

export interface Customer {
  id: number;
  customer_id: string | null;
  gender: Gender;
  msisdn: number;
  last_name: string;
  first_name: string;
  date_of_birth: string; // ISO String
  nationality: string;
  credit_limit: number;
  current_credit_limit: number;
  created_at: string;
  status: number; // 1 = Opted In, 0 = Opted Out
  is_eligible: boolean; // For "Eligible Customers" metric
  is_active: boolean; // For "Active Loans" metric - customers with open instruments
  age: number; // Computed for convenience
}

export interface Loan {
  instrument_id: number;
  type: ProductType;
  customer_id: string; // String to match database (ForeignKey to customers_view.customer_id)
  amount: number;
  fees: number; // For Revenue metrics
  duration: number;
  duration_unit: string;
  status: LoanStatus;
  disbursed_at: string;
  initially_due_at: string;
  balance: number;
  repaid_amount: number;
  is_rolled_over: boolean; // For "Roll over Rate"
  is_repeat: boolean; // For "Repeat vs First-Time"
}

export interface Receipt {
  instrument_id: number;
  amount: number;
  receipt_number: string;
  created_at: string;
  action: 'Disburse' | 'Repay';
}

export interface KPIStats {
  totalCustomers: number;
  optInRate: number;
  activeCustomers: number;
  totalDisbursed: number;
  totalLoansCount: number;
  repaymentRate: number;
  defaultRate: number;
  revenue: number;
}