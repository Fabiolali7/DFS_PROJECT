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
  gender: Gender | null; // Can be null
  msisdn: number | null; // Can be null
  last_name: string | null; // Can be null
  first_name: string | null; // Can be null
  date_of_birth: string | null; // ISO String - can be null
  nationality: string | null; // Can be null
  credit_limit: number | null; // Can be null
  current_credit_limit: number | null; // Can be null
  created_at: string | null; // Can be null
  status: number | null; // 1 = Opted In, 0 = Opted Out - can be null
  is_eligible: boolean | null; // For "Eligible Customers" metric - can be null
  is_active: boolean | null; // For "Active Loans" metric - customers with open instruments - can be null
  is_active_recent?: boolean | null; // Active in last 180 days (limit_used > 0 with recent disbursement)
  is_partial_repayment?: boolean | null; // Partial repayment scenario customers
  is_full_repayment?: boolean | null; // Full repayment scenario customers
  age: number | null; // Computed for convenience - can be null
  loans_taken?: number | null;
  total_limit_used?: number | null;
  in_arrears?: boolean | null;
  payment_scenario?: string | null;
  payment_scenarios?: string[] | null;
  latest_disbursement_at?: string | null;
  latest_repayment_at?: string | null;
  last_disbursement_amount?: number | null;
  open_loan_balance?: number | null;
  arrears_loan_balance?: number | null;
}

export interface Loan {
  instrument_id: number;
  instrument_number: string | null; // Instrument number from database
  type: ProductType | null; // Optional - not available in reg_customer_dashboard table
  customer_id: string | null; // String to match database
  amount: number | null; // Can be null if not disbursed - represents limit_used (credit limit used)
  fees: number | null; // For Revenue/Interest metrics - can be null
  duration: number | null; // Optional - loan duration in days
  duration_unit: string | null; // Optional
  status: LoanStatus;
  disbursed_at: string | null; // ISO String - can be null
  initially_due_at: string | null; // ISO String - can be null
  balance: number | null; // Can be null
  repaid_amount: number | null; // Can be null
  is_rolled_over: boolean | null; // For "Roll over Rate" - can be null
  is_repeat: boolean | null; // For "Repeat vs First-Time" - can be null
  receipted_at: string | null; // ISO String - when payment was received (paid back date)
  credit_limit: number | null; // Total credit limit for this loan/instrument
  current_credit_limit: number | null; // Current/remaining credit limit
  customer_msisdn: string | null; // Customer phone number
  payment_scenario?: string | null;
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