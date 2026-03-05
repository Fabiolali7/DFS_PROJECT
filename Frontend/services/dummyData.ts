import { Customer, Loan, LoanStatus, ProductType, Gender, Receipt } from '../types';

const getRandomInt = (min: number, max: number) => Math.floor(Math.random() * (max - min + 1)) + min;
const getRandomArrayElement = <T>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];

const FIRST_NAMES = ['Jean', 'Marie', 'Emmanuel', 'Claudine', 'Patrick', 'Alice', 'Eric', 'Divine', 'Fabrice', 'Sarah'];
const LAST_NAMES = ['Mugisha', 'Uwase', 'Nizigiyimana', 'Kamanzi', 'Gasana', 'Mukamana', 'Bizimana', 'Uwamahoro'];

export const generateCustomers = (count: number): Customer[] => {
  return Array.from({ length: count }).map((_, i) => {
    const year = getRandomInt(1970, 2003);
    const birthDate = new Date(`${year}-01-01`);
    const age = new Date().getFullYear() - year;
    const status = Math.random() > 0.2 ? 1 : 0; // 80% Opt-in
    
    // Eligibility logic: Must be opted in and credit limit > 5000 (mock logic)
    const credit_limit = getRandomArrayElement([5000, 10000, 20000, 50000]);
    const is_eligible = status === 1 && Math.random() > 0.1;

    return {
      id: i + 1,
      gender: getRandomArrayElement([Gender.Male, Gender.Female]),
      msisdn: 250780000000 + i,
      first_name: getRandomArrayElement(FIRST_NAMES),
      last_name: getRandomArrayElement(LAST_NAMES),
      date_of_birth: birthDate.toISOString(),
      nationality: 'Rwandan',
      credit_limit,
      current_credit_limit: credit_limit,
      created_at: new Date(2023, getRandomInt(0, 11), getRandomInt(1, 28)).toISOString(),
      status, 
      is_eligible,
      age
    };
  });
};

export const generateLoans = (customers: Customer[]): Loan[] => {
  let loans: Loan[] = [];
  let loanIdCounter = 1000;

  // Only eligible customers take loans
  customers.filter(c => c.is_eligible).forEach(customer => {
    // Randomly decide if eligible customer actually takes a loan (Utilization)
    if (Math.random() > 0.2) { 
      const numLoans = getRandomInt(1, 5);
      
      for (let k = 0; k < numLoans; k++) {
        const amount = getRandomArrayElement([1000, 2000, 5000, 10000]);
        const type = getRandomArrayElement([ProductType.SevenDay, ProductType.FourteenDay, ProductType.ThirtyDay]);
        const status = getRandomArrayElement([LoanStatus.Open, LoanStatus.Closed, LoanStatus.Defaulted]);
        const duration = type === ProductType.SevenDay ? 7 : type === ProductType.FourteenDay ? 14 : 30;
        
        const disbursementDate = new Date(2023, getRandomInt(0, 11), getRandomInt(1, 28));
        const dueDate = new Date(disbursementDate);
        dueDate.setDate(dueDate.getDate() + duration);

        const balance = status === LoanStatus.Closed ? 0 : status === LoanStatus.Defaulted ? amount : getRandomInt(100, amount);
        const repaid = amount - balance;

        // Fees approx 10%
        const fees = Math.floor(amount * 0.10);
        
        const is_rolled_over = Math.random() > 0.8; // 20% rollover chance
        const is_repeat = k > 0; // First loan vs subsequent

        loans.push({
          instrument_id: loanIdCounter++,
          customer_id: customer.id,
          amount,
          fees,
          type,
          duration,
          duration_unit: 'Days',
          status,
          disbursed_at: disbursementDate.toISOString(),
          initially_due_at: dueDate.toISOString(),
          balance,
          repaid_amount: repaid,
          is_rolled_over,
          is_repeat
        });
      }
    }
  });

  return loans.sort((a, b) => new Date(a.disbursed_at).getTime() - new Date(b.disbursed_at).getTime());
};

export const generateReceipts = (loans: Loan[]): Receipt[] => {
  return loans.map(loan => ({
    instrument_id: loan.instrument_id,
    amount: loan.repaid_amount > 0 ? loan.repaid_amount : loan.amount,
    receipt_number: `REC-${loan.instrument_id}-${getRandomInt(100, 999)}`,
    created_at: loan.disbursed_at, 
    action: 'Repay'
  }));
};