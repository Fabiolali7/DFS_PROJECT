"""
Service for dashboard business logic.
Transforms dfs_customer_dashboard data into Customer and Loan objects.
"""

from typing import List, Optional, Dict, Any
import json
from sqlalchemy.orm import Session
from sqlalchemy import func, distinct
from datetime import datetime, timedelta
from dateutil import parser as date_parser
from app.repositories.dashboard_repository import DashboardRepository
from app.core.cache import cache_service
from app.core.config import settings
from app.db.models import DFSCustomerDashboard
from app.schemas import CustomerResponse, LoanResponse, DashboardRecordResponse
from collections import defaultdict
import logging

logger = logging.getLogger(__name__)


class DashboardService:
    """
    Service for dashboard-related business logic.
    
    Transforms dfs_customer_dashboard records into Customer and Loan objects
    for compatibility with existing frontend.
    """
    
    def __init__(self, db: Session):
        """
        Initialize dashboard service.
        
        Args:
            db: Database session
        """
        self.repository = DashboardRepository(db)
        self.db = db

    @staticmethod
    def _digits_only(value: Any) -> str:
        if value is None:
            return ""
        return "".join(ch for ch in str(value) if ch.isdigit())

    @staticmethod
    def _derive_gender_and_age_from_kyc(kyc_id_num: Any) -> tuple[Optional[str], Optional[int]]:
        """
        Derive gender and age from kyc_id_num using BK rule:
        - Year of birth is digits 2-5 (1-indexed) of the numeric ID
          Example: 1200270127663070 -> year_str = "2002"
        - Gender code is digits 6-7 (1-indexed): "70" => Female, "80" => Male, else None
        """
        digits = DashboardService._digits_only(kyc_id_num)
        if len(digits) < 7:
            return None, None

        year_str = digits[1:5]  # 2nd..5th digits (1-indexed)
        sex_code = digits[5:7]  # 6th..7th digits (1-indexed)

        gender: Optional[str] = None
        if sex_code == "70":
            gender = "Female"
        elif sex_code == "80":
            gender = "Male"

        age: Optional[int] = None
        try:
            year = int(year_str)
            now_year = datetime.now().year
            if 1900 <= year <= now_year:
                age = now_year - year
        except Exception:
            age = None

        return gender, age

    @staticmethod
    def _parse_any_date(value: Any) -> Optional[datetime]:
        """
        Parse many date/time shapes coming from MSSQL/CSV/user input.
        We normalize to a timezone-naive datetime; callers can use `.date()`
        when they only care about the day (e.g., "repayment_date before today").
        """
        if value is None:
            return None
        if isinstance(value, datetime):
            return value
        # Accept `date` objects as midnight datetimes
        try:
            from datetime import date as _date
            if isinstance(value, _date):
                return datetime(value.year, value.month, value.day)
        except Exception:
            pass

        s = str(value).strip()
        if not s:
            return None

        # Fast path for ISO-ish strings like "2026-01-23 21:36:11.266680"
        iso = s.replace("T", " ")
        if iso.endswith("Z"):
            iso = iso[:-1]
        try:
            # Handles:
            # - YYYY-MM-DD
            # - YYYY-MM-DD HH:MM:SS
            # - YYYY-MM-DD HH:MM:SS.ffffff
            # - with timezone offsets (Python 3.11 supports many; we drop tzinfo below)
            dt = datetime.fromisoformat(iso)
            if dt.tzinfo is not None:
                dt = dt.replace(tzinfo=None)
            return dt
        except Exception:
            pass

        # Fallback: use dateutil, but avoid `dayfirst=True` for year-first formats
        try:
            year_first = len(s) >= 4 and s[:4].isdigit()
            dt = date_parser.parse(s, dayfirst=not year_first)
            if dt.tzinfo is not None:
                dt = dt.replace(tzinfo=None)
            return dt
        except Exception:
            return None

    @staticmethod
    def _safe_float(value: Any, default: Optional[float] = None) -> Optional[float]:
        if value is None:
            return default
        if isinstance(value, (int, float)):
            return float(value)
        s = str(value).strip()
        if not s:
            return default
        # Handle common numeric formatting from SQL exports like "40,000"
        s = s.replace(",", "")
        try:
            return float(s)
        except Exception:
            return default

    @staticmethod
    def _clean_msisdn(value: Any) -> Optional[str]:
        if value is None:
            return None
        s = str(value).strip()
        return s if s else None

    @staticmethod
    def _normalize_interest_rate(value: Any) -> Optional[float]:
        rate = DashboardService._safe_float(value, None)
        if rate is None:
            return None
        return rate / 100.0 if rate > 1 else rate

    @staticmethod
    def _normalize_status(value: Any) -> str:
        status = str(value or "").strip().lower()
        if "open" in status:
            return "open"
        if "close" in status:
            return "closed"
        return status

    @staticmethod
    def _normalize_gender(value: Any, kyc_id_num: Any) -> str:
        if value:
            gender = str(value).strip()
            if gender:
                g = gender.lower()
                if g in {"m", "male"}:
                    return "Male"
                if g in {"f", "female"}:
                    return "Female"
        derived_gender, _ = DashboardService._derive_gender_and_age_from_kyc(kyc_id_num)
        return derived_gender or "Unknown"

    @staticmethod
    def _normalize_province(value: Any) -> str:
        province = str(value or "").strip()
        return province if province else "Unknown"

    @staticmethod
    def _normalize_duration_bucket(value: Any) -> str:
        digits = DashboardService._digits_only(value)
        if not digits:
            return "Other"
        try:
            duration = int(digits)
        except Exception:
            return "Other"
        if duration in (7, 14, 30):
            return f"{duration} Days"
        return "Other"

    @staticmethod
    def _normalize_age_bucket(age: Optional[int]) -> str:
        if age is None:
            return "Unknown"
        try:
            a = int(age)
        except Exception:
            return "Unknown"
        if a < 18:
            return "<18"
        if a <= 24:
            return "18-24"
        if a <= 34:
            return "25-34"
        if a <= 44:
            return "35-44"
        if a <= 54:
            return "45-54"
        return "55+"

    def _iter_filtered_by_date(self, date_range_days: Optional[int]):
        today = datetime.now().date()
        date_range_start = today - timedelta(days=date_range_days) if date_range_days else None
        for record in self._load_dfs_data():
            if not record:
                continue
            disbursement_dt = self._parse_any_date(record.disbursement_date)
            if date_range_start and disbursement_dt:
                if disbursement_dt.date() < date_range_start:
                    continue
            if date_range_start and not disbursement_dt:
                continue
            yield record, disbursement_dt

    def _load_dfs_data(self) -> List[DFSCustomerDashboard]:
        """
        Load the full dfs_customer_dashboard table once and reuse it for all metrics.
        """
        return self.repository.get_dfs_data()
    
    def get_customers(
        self,
        skip: int = 0,
        limit: int = 100,
        filters: Optional[Dict[str, Any]] = None,
        cache_bust: Optional[str] = None
    ) -> List[CustomerResponse]:
        """
        Get unique customers from dashboard table.
        
        Args:
            skip: Number of records to skip
            limit: Maximum number of records to return
            filters: Optional filters dictionary
            
        Returns:
            List of CustomerResponse objects (unique customers)
        """
        try:
            # IMPORTANT: Customer 360/Customer Base is defined as DISTINCT MSISDN.
            # We therefore aggregate one CustomerResponse per customer_msisdn.
            cache_key = cache_service.generate_cache_key(
                "customers_by_msisdn_v5",
                skip=skip,
                limit=limit,
                filters=json.dumps(filters, sort_keys=True) if filters else None
            )
            if not cache_bust:
                cached = cache_service.get(cache_key)
                if cached is not None:
                    return [CustomerResponse.model_validate(item) for item in cached]

            all_records = list(self._load_dfs_data())

            # Group records by MSISDN (customer_msisdn)
            by_msisdn: Dict[str, List[Any]] = defaultdict(list)
            for r in all_records:
                if not r:
                    continue
                msisdn = self._clean_msisdn(getattr(r, "customer_msisdn", None))
                if not msisdn:
                    continue
                by_msisdn[msisdn].append(r)

            customers: List[CustomerResponse] = []
            today = datetime.now().date()
            active_since = today - timedelta(days=180)

            for msisdn, records in by_msisdn.items():
                # Representative record: first with a name, else first row
                rep = next((x for x in records if (getattr(x, "first_name", None) or getattr(x, "last_name", None))), records[0])

                # "Recent Used Limit" should represent the latest OPEN loan's limit_used
                recent_used_limit = 0.0
                latest_open_disbursement: Optional[datetime] = None
                loans_taken = 0
                has_active_loan = False
                in_arrears = False
                is_active_recent = False
                is_partial_repayment = False
                is_full_repayment = False
                latest_payment_scenario = None
                latest_payment_scenario_dt: Optional[datetime] = None
                payment_scenarios: list[str] = []
                latest_disbursement_dt: Optional[datetime] = None
                latest_disbursement_amount: Optional[float] = None
                latest_repayment_dt: Optional[datetime] = None
                open_loan_balance = 0.0
                arrears_loan_balance = 0.0

                credit_limit_max: Optional[float] = None
                current_credit_limit_max: Optional[float] = None
                # Arrears definition (per user): any loan with instrument_status=open AND repayment_date < today.
                latest_open_due: Optional[datetime] = None

                for r in records:
                    if not r:
                        continue
                    lu = self._safe_float(getattr(r, "limit_used", None), 0.0) or 0.0
                    status = self._normalize_status(getattr(r, "instrument_status", None))
                    disb_dt = self._parse_any_date(getattr(r, "disbursement_date", None))
                    if lu > 0 and disb_dt and disb_dt.date() >= active_since:
                        is_active_recent = True
                    if lu > 0 and disb_dt:
                        if latest_disbursement_dt is None or disb_dt > latest_disbursement_dt:
                            latest_disbursement_dt = disb_dt
                            latest_disbursement_amount = lu
                    if lu > 0:
                        scenario_raw = str(getattr(r, "payment_scenario", "") or "").strip()
                        if scenario_raw:
                            if disb_dt and (latest_payment_scenario_dt is None or disb_dt > latest_payment_scenario_dt):
                                latest_payment_scenario_dt = disb_dt
                                latest_payment_scenario = scenario_raw
                            elif latest_payment_scenario is None and not disb_dt:
                                latest_payment_scenario = scenario_raw
                            payment_scenarios.append(scenario_raw)
                    # Active loan should reflect OPEN instruments (not closed history)
                    if status == "open" and lu > 0:
                        has_active_loan = True
                        if disb_dt and (latest_open_disbursement is None or disb_dt > latest_open_disbursement):
                            latest_open_disbursement = disb_dt
                            recent_used_limit = lu
                    if getattr(r, "instrument_id", None):
                        loans_taken += 1

                    cl = self._safe_float(getattr(r, "credit_limit", None), None)
                    ccl = self._safe_float(getattr(r, "current_credit_limit", None), None)
                    if cl is not None:
                        credit_limit_max = cl if credit_limit_max is None else max(credit_limit_max, cl)
                    if ccl is not None:
                        current_credit_limit_max = ccl if current_credit_limit_max is None else max(current_credit_limit_max, ccl)

                    # Track latest due date for OPEN loans only
                    repayment_dt = self._parse_any_date(getattr(r, "repayment_date", None))
                    if status == "open" and repayment_dt:
                        if latest_open_due is None or repayment_dt > latest_open_due:
                            latest_open_due = repayment_dt
                    if repayment_dt:
                        if latest_repayment_dt is None or repayment_dt > latest_repayment_dt:
                            latest_repayment_dt = repayment_dt

                    # Normalize loan balance for reuse
                    loan_balance_val = self._safe_float(getattr(r, "loan_balance", None), None)
                    if loan_balance_val is None:
                        paid_val = self._safe_float(getattr(r, "paid_loan", None), 0.0) or 0.0
                        loan_balance_val = max(lu - paid_val, 0.0)

                    # Any open loan past due with outstanding balance => arrears
                    if (
                        status == "open"
                        and repayment_dt
                        and repayment_dt.date() < today
                        and loan_balance_val is not None
                        and loan_balance_val > 0
                    ):
                        in_arrears = True
                        arrears_loan_balance += float(loan_balance_val)

                    if status == "open" and loan_balance_val:
                        open_loan_balance += float(loan_balance_val)

                    # Partial repayment customers (per user):
                    # action != auto_debit AND loan_balance != 0 AND duration*(1+interest_rate) != loan_balance
                    if lu > 0 and not is_partial_repayment:
                        action_raw = str(getattr(r, "last_action", "") or "").strip().lower()
                        is_auto_debit_action = action_raw.replace(" ", "_") == "auto_debit"
                        interest_rate = self._normalize_interest_rate(getattr(r, "interest_rate", None))
                        duration_digits = self._digits_only(getattr(r, "duration", None))
                        duration_val: Optional[int] = None
                        try:
                            duration_val = int(duration_digits) if duration_digits else None
                        except Exception:
                            duration_val = None

                        if (
                            (not is_auto_debit_action)
                            and loan_balance_val is not None
                            and loan_balance_val > 0
                            and duration_val is not None
                            and interest_rate is not None
                        ):
                            import math
                            lhs = float(duration_val) * (1.0 + float(interest_rate))
                            rhs = float(loan_balance_val)
                            if not math.isclose(lhs, rhs, rel_tol=1e-6, abs_tol=1e-6):
                                is_partial_repayment = True

                    # Full repayment customers (per user):
                    # action != auto_debit AND loan_balance == 0 AND limit_used > 0
                    if lu > 0 and not is_full_repayment:
                        action_raw = str(getattr(r, "last_action", "") or "").strip().lower()
                        is_auto_debit_action = action_raw.replace(" ", "_") == "auto_debit"
                        if (not is_auto_debit_action) and loan_balance_val is not None and loan_balance_val <= 0:
                            is_full_repayment = True

                customer = self._record_to_customer(rep)
                customer.msisdn = msisdn
                customer.is_active = has_active_loan
                customer.is_active_recent = is_active_recent
                customer.is_partial_repayment = is_partial_repayment
                customer.is_full_repayment = is_full_repayment
                customer.loans_taken = loans_taken
                customer.total_limit_used = recent_used_limit
                customer.in_arrears = in_arrears
                customer.credit_limit = credit_limit_max
                customer.current_credit_limit = current_credit_limit_max
                customer.payment_scenario = latest_payment_scenario or "Unknown"
                customer.payment_scenarios = payment_scenarios or ["Unknown"]
                customer.latest_disbursement_at = latest_disbursement_dt.isoformat() if latest_disbursement_dt else None
                customer.latest_repayment_at = latest_repayment_dt.isoformat() if latest_repayment_dt else None
                customer.last_disbursement_amount = latest_disbursement_amount
                customer.open_loan_balance = open_loan_balance
                customer.arrears_loan_balance = arrears_loan_balance
                customers.append(customer)

            # Apply filters on transformed customers (derived gender/age/date)
            if filters:
                # Customer Status: keep as-is for now (status is already computed 1/0)
                if filters.get("status") is not None:
                    try:
                        status_val = int(filters["status"])
                        customers = [c for c in customers if c.status is not None and int(c.status) == status_val]
                    except Exception:
                        pass

                gender_filter = filters.get("gender")
                if gender_filter:
                    gf = str(gender_filter).strip().lower()
                    if gf in {"m", "male"}:
                        gf = "male"
                    elif gf in {"f", "female"}:
                        gf = "female"
                    customers = [
                        c for c in customers
                        if c.gender and str(c.gender).strip().lower() == gf
                    ]

                age_min = filters.get("age_min")
                age_max = filters.get("age_max")
                if age_min is not None:
                    customers = [c for c in customers if c.age is not None and c.age >= int(age_min)]
                if age_max is not None:
                    customers = [c for c in customers if c.age is not None and c.age <= int(age_max)]

                if filters.get("eligible_only"):
                    customers = [c for c in customers if c.is_eligible is True]

                search_term = filters.get("search")
                if search_term:
                    s = str(search_term).strip().lower()
                    def matches(c: CustomerResponse) -> bool:
                        return any(
                            (v and s in str(v).lower())
                            for v in [c.customer_id, c.first_name, c.last_name, c.msisdn]
                        )
                    customers = [c for c in customers if matches(c)]

                date_from = filters.get("date_from")
                date_to = filters.get("date_to")
                if date_from or date_to:
                    def in_range(c: CustomerResponse) -> bool:
                        dt = self._parse_any_date(c.created_at)
                        if not dt:
                            return False
                        if date_from and dt < date_from:
                            return False
                        if date_to and dt > date_to:
                            return False
                        return True
                    customers = [c for c in customers if in_range(c)]

            # Default sort: highest used first (helps Customer 360)
            customers.sort(key=lambda c: float(c.total_limit_used or 0.0), reverse=True)

            # Apply skip/limit after filtering
            results = customers[skip:skip+limit] if skip < len(customers) else []
            serialized = [c.model_dump() if hasattr(c, "model_dump") else c.dict() for c in results]
            if not cache_bust:
                cache_service.set(cache_key, serialized, ttl=settings.CACHE_TTL_SEARCH_RESULTS)
            return results
        except Exception as e:
            logger.error(f"Error in get_customers: {str(e)}", exc_info=True)
            raise
    
    def get_loans(
        self,
        skip: int = 0,
        limit: int = 100,
        filters: Optional[Dict[str, Any]] = None,
        cache_bust: Optional[str] = None
    ) -> List[LoanResponse]:
        """
        Get loans (contracts) from dashboard table.
        Each record represents a loan application/contract.
        
        Args:
            skip: Number of records to skip
            limit: Maximum number of records to return
            filters: Optional filters dictionary
            
        Returns:
            List of LoanResponse objects
        """
        try:
            cache_key = cache_service.generate_cache_key(
                "loans",
                skip=skip,
                limit=limit,
                filters=json.dumps(filters, sort_keys=True) if filters else None
            )
            if not cache_bust:
                cached = cache_service.get(cache_key)
                if cached is not None:
                    return [LoanResponse.model_validate(item) for item in cached]

            query = self.db.query(DFSCustomerDashboard).filter(
                DFSCustomerDashboard.instrument_id.isnot(None)
            )
            
            # Apply coarse filters at SQL-level (customer_id/msisdn), the rest is derived/in-memory
            if filters and filters.get("customer_id"):
                query = query.filter(DFSCustomerDashboard.customer_id == filters["customer_id"])
            if filters and filters.get("customer_msisdn"):
                query = query.filter(DFSCustomerDashboard.customer_msisdn == filters["customer_msisdn"])

            # Pull candidate records (limit at API layer after filtering)
            records = query.order_by(DFSCustomerDashboard.instrument_id).all()

            # Precompute instrument counts per customer (for repeat/first-time)
            customer_ids = sorted({r.customer_id for r in records if r.customer_id})
            counts: Dict[str, int] = {}
            if customer_ids:
                rows = self.db.query(
                    DFSCustomerDashboard.customer_id,
                    func.count(distinct(DFSCustomerDashboard.instrument_id))
                ).filter(
                    DFSCustomerDashboard.customer_id.in_(customer_ids),
                    DFSCustomerDashboard.instrument_id.isnot(None)
                ).group_by(DFSCustomerDashboard.customer_id).all()
                counts = {cid: int(cnt) for cid, cnt in rows if cid}

            # Apply filters in-memory, then paginate, then transform
            filtered_records: List[DFSCustomerDashboard] = []
            for r in records:
                if not r.instrument_id:
                    continue

                # Derived gender/age from KYC
                derived_gender, derived_age = self._derive_gender_and_age_from_kyc(r.kyc_id_num)

                if filters:
                    # Status follows instrument_status (open/close)
                    status_filter = filters.get("status") or filters.get("instrument_status")
                    if status_filter:
                        sf = str(status_filter).strip().lower()
                        ist = str(r.instrument_status or "").strip().lower()
                        # Treat "close" as "closed"
                        if sf == "close":
                            sf = "closed"
                        if "open" in sf:
                            if "open" not in ist:
                                continue
                        elif "closed" in sf or "close" in sf:
                            if "close" not in ist and "closed" not in ist:
                                continue

                    # Product Type follows duration column (7/14/30)
                    type_filter = filters.get("type")
                    if type_filter:
                        tf = str(type_filter).strip().lower()
                        dur_digits = self._digits_only(r.duration)
                        dur_int = int(dur_digits) if dur_digits else 0
                        derived_bucket = f"{dur_int}-day" if dur_int in (7, 14, 30) else "none"
                        if tf == "none":
                            if derived_bucket != "none":
                                continue
                        else:
                            if derived_bucket != tf:
                                continue

                    # Gender
                    gender_filter = filters.get("gender")
                    if gender_filter:
                        gf = str(gender_filter).strip().lower()
                        if gf in {"m", "male"}:
                            gf = "male"
                        elif gf in {"f", "female"}:
                            gf = "female"
                        if not derived_gender or derived_gender.strip().lower() != gf:
                            continue

                    # Age range
                    age_min = filters.get("age_min")
                    age_max = filters.get("age_max")
                    if age_min is not None:
                        if derived_age is None or derived_age < int(age_min):
                            continue
                    if age_max is not None:
                        if derived_age is None or derived_age > int(age_max):
                            continue

                    # Date filter follows disbursement_date
                    date_from = filters.get("date_from")
                    date_to = filters.get("date_to")
                    if date_from or date_to:
                        dt = self._parse_any_date(r.disbursement_date)
                        if not dt:
                            continue
                        if date_from and dt < date_from:
                            continue
                        if date_to and dt > date_to:
                            continue

                    # Amount range (limit_used)
                    amount_min = filters.get("amount_min")
                    amount_max = filters.get("amount_max")
                    amt = None
                    try:
                        amt = float(str(r.limit_used)) if r.limit_used is not None else 0.0
                    except Exception:
                        amt = 0.0
                    if amount_min is not None and amt < float(amount_min):
                        continue
                    if amount_max is not None and amt > float(amount_max):
                        continue

                    # Repeat / First-Time
                    if filters.get("is_repeat") is not None:
                        cid = r.customer_id
                        is_repeat = (counts.get(cid, 0) > 1) if cid else False
                        if bool(filters["is_repeat"]) != is_repeat:
                            continue

                filtered_records.append(r)

            # Pagination after filtering
            paged = filtered_records[skip:skip+limit] if skip < len(filtered_records) else []

            # Transform and inject computed is_repeat / type / status via record mapping
            loans: List[LoanResponse] = []
            for r in paged:
                loan = self._record_to_loan(r)
                cid = r.customer_id
                loan.is_repeat = (counts.get(cid, 0) > 1) if cid else False
                loans.append(loan)

            serialized = [l.model_dump() if hasattr(l, "model_dump") else l.dict() for l in loans]
            if not cache_bust:
                cache_service.set(cache_key, serialized, ttl=settings.CACHE_TTL_SEARCH_RESULTS)
            return loans
        except Exception as e:
            logger.error(f"Error in get_loans: {str(e)}", exc_info=True)
            raise
    
    def get_dashboard_records(
        self,
        skip: int = 0,
        limit: int = 100,
        filters: Optional[Dict[str, Any]] = None
    ) -> List[DashboardRecordResponse]:
        """
        Get raw dashboard records.
        
        Args:
            skip: Number of records to skip
            limit: Maximum number of records to return
            filters: Optional filters dictionary
            
        Returns:
            List of DashboardRecordResponse objects
        """
        records = self.repository.get_all(skip=skip, limit=limit, filters=filters if filters else None)
        
        return [self._record_to_dashboard_response(record) for record in records]
    
    def get_statistics(self, date_range_days: Optional[int] = None, cache_bust: Optional[str] = None) -> Dict[str, Any]:
        """
        Get aggregated statistics from dfs_customer_dashboard using in-memory calculations.
        
        Returns:
            Dictionary with statistics
        """
        try:
            cache_key = cache_service.generate_cache_key(
                "stats_v7",
                date_range_days=date_range_days,
                eligible_customers="distinct_msisdn_credit_limit_gt_0_full_table",
                parse_version="safe_float_commas",
                kpi_defs="repayment_closed_outstanding_open_pastdue_open_fees_unconditional_active_limit_used"
            )
            if not cache_bust:
                cached = cache_service.get(cache_key)
                if cached is not None:
                    return cached

            today = datetime.now().date()

            total_rows = 0
            all_msisdn: set[str] = set()
            eligible_msisdn: set[str] = set()
            customer_msisdns: Dict[str, set[str]] = {}
            msisdn_loan_counts: Dict[str, int] = {}
            active_msisdn: set[str] = set()
            limit_used_msisdn: set[str] = set()

            total_disbursement = 0.0
            total_repayment = 0.0
            outstanding_amount = 0.0
            past_due_amount = 0.0
            total_fees = 0.0
            arrears_customer_ids: set[str] = set()
            arrears_balance_by_customer: Dict[str, float] = {}
            seen_arrears_instruments: set[tuple[str, str]] = set()
            last_7_start = today - timedelta(days=6)
            last_7_end = today
            last_7_loans = 0
            last_7_disbursement = 0.0
            last_7_repayment = 0.0
            last_7_fees = 0.0

            # Total customer base: distinct msisdn from full table (no filter)
            # Eligible customers: distinct msisdn where credit_limit > 0 (no filter)
            for record in self.repository.get_dfs_data():
                if not record:
                    continue
                msisdn = self._clean_msisdn(record.customer_msisdn)
                if msisdn:
                    all_msisdn.add(msisdn)
                    credit_limit_val = self._safe_float(record.credit_limit, 0.0) or 0.0
                    if credit_limit_val > 0:
                        eligible_msisdn.add(msisdn)
                    # Active Customers: distinct msisdn where limit_used > 0
                    limit_used_val_full = self._safe_float(record.limit_used, 0.0) or 0.0
                    if limit_used_val_full > 0:
                        active_msisdn.add(msisdn)

            for record, disbursement_dt in self._iter_filtered_by_date(date_range_days):
                total_rows += 1
                msisdn = self._clean_msisdn(record.customer_msisdn)
                if record.customer_id and msisdn:
                    cid = str(record.customer_id).strip()
                    customer_msisdns.setdefault(cid, set()).add(msisdn)

                credit_limit = self._safe_float(record.credit_limit, None)
                current_credit_limit = self._safe_float(record.current_credit_limit, None)
                limit_used_val = self._safe_float(record.limit_used, 0.0) or 0.0

                if msisdn and limit_used_val > 0:
                    limit_used_msisdn.add(msisdn)

                total_disbursement += limit_used_val

                if disbursement_dt and last_7_start <= disbursement_dt.date() <= last_7_end:
                    if limit_used_val > 0:
                        last_7_loans += 1
                        last_7_disbursement += limit_used_val

                status = self._normalize_status(record.instrument_status)
                instrument_id = getattr(record, "instrument_id", None)
                if msisdn and instrument_id:
                    msisdn_loan_counts[msisdn] = msisdn_loan_counts.get(msisdn, 0) + 1
                # Total Repayment: sum(limit_used) where instrument_status is closed
                if status == "closed":
                    total_repayment += limit_used_val
                    if disbursement_dt and last_7_start <= disbursement_dt.date() <= last_7_end:
                        last_7_repayment += limit_used_val
                # Outstanding Amount: sum(limit_used) where instrument_status is open
                elif status == "open":
                    outstanding_amount += limit_used_val

                repayment_dt = self._parse_any_date(record.repayment_date)
                status = self._normalize_status(record.instrument_status)
                if (
                    status == "open"
                    and repayment_dt
                    and repayment_dt.date() < today
                ):
                    loan_balance_val = self._safe_float(record.loan_balance, None)
                    if loan_balance_val is None:
                        paid_val = self._safe_float(getattr(record, "paid_loan", None), 0.0) or 0.0
                        loan_balance_val = max(limit_used_val - paid_val, 0.0)
                    if loan_balance_val is not None and loan_balance_val > 0:
                        # Align with Customer 360: arrears are tracked by distinct MSISDNs only.
                        if not msisdn:
                            continue
                        customer_key = str(msisdn).strip()
                        instrument_key = str(getattr(record, "instrument_id", "") or "")
                        pair = (customer_key, instrument_key)
                        if instrument_key and pair in seen_arrears_instruments:
                            continue
                        arrears_balance_by_customer[customer_key] = (
                            arrears_balance_by_customer.get(customer_key, 0.0) + float(loan_balance_val)
                        )
                        if instrument_key:
                            seen_arrears_instruments.add(pair)
                        arrears_customer_ids.add(customer_key)

                interest_rate = self._normalize_interest_rate(record.interest_rate)
                if status == "closed" and interest_rate is not None and limit_used_val is not None:
                    total_fees += limit_used_val * interest_rate
                    if disbursement_dt and last_7_start <= disbursement_dt.date() <= last_7_end:
                        last_7_fees += limit_used_val * interest_rate

            total_customers = len(all_msisdn)
            eligible_customers = len(eligible_msisdn)
            active_customers = len(active_msisdn)
            limit_used_customers = len(limit_used_msisdn)
            repeat_borrowers = sum(
                1
                for msisdn, count in msisdn_loan_counts.items()
                if count > 1
            )

            repayment_percentage = (total_repayment / total_disbursement * 100) if total_disbursement > 0 else 0.0
            avg_disbursement = (total_disbursement / limit_used_customers) if limit_used_customers > 0 else 0.0

            past_due_amount = sum(arrears_balance_by_customer.values())

            result = {
                "total_customers": total_customers,
                "eligible_customers": eligible_customers,
                "active_customers": active_customers,
                "total_disbursement": total_disbursement,
                "total_repayment": total_repayment,
                "repayment_percentage": repayment_percentage,
                "outstanding_amount": outstanding_amount,
                "past_due_amount": past_due_amount,
                "total_fees": total_fees,
                "avg_disbursement": avg_disbursement,
                "repeat_borrowers": repeat_borrowers,
                "arrears_customers": len(arrears_customer_ids),
                "last_7_days": {
                    "start_date": str(last_7_start),
                    "end_date": str(last_7_end),
                    "total_loans": last_7_loans,
                    "total_disbursement": last_7_disbursement,
                    "total_repayment": last_7_repayment,
                    "total_fees": last_7_fees,
                    "repayment_percentage": (last_7_repayment / last_7_disbursement * 100)
                    if last_7_disbursement > 0
                    else 0.0,
                },
            }
            if not cache_bust:
                cache_service.set(cache_key, result, ttl=60)
            return result
        except Exception as e:
            logger.error(f"Error in get_statistics: {str(e)}", exc_info=True)
            raise

    def get_statistics_filtered(self, filters: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
        """
        Backward-compatible entry point (filters ignored for now).
        """
        try:
            date_range_days = None
            if filters and filters.get("date_range_days"):
                date_range_days = int(filters["date_range_days"])
            cache_bust = None
            if filters and filters.get("cache_bust"):
                cache_bust = str(filters["cache_bust"])
            return self.get_statistics(date_range_days=date_range_days, cache_bust=cache_bust)
        except Exception as e:
            logger.error(f"Error in get_statistics_filtered: {str(e)}", exc_info=True)
            raise
    
    def get_disbursement_trend(self, date_range_days: Optional[int] = None, cache_bust: Optional[str] = None) -> List[Dict[str, Any]]:
        """
        Line chart: Volume (count) and Value (sum) of disbursements by disbursement_date.
        """
        cache_key = cache_service.generate_cache_key(
            "disbursement_trend",
            date_range_days=date_range_days
        )
        if not cache_bust:
            cached = cache_service.get(cache_key)
            if cached is not None:
                return cached

        trend: Dict[str, Dict[str, float]] = {}
        for record, disbursement_dt in self._iter_filtered_by_date(date_range_days):
            if not disbursement_dt:
                continue
            limit_used_val = self._safe_float(record.limit_used, 0.0) or 0.0
            if limit_used_val <= 0:
                continue
            date_key = disbursement_dt.date().strftime("%d-%m-%Y")
            entry = trend.setdefault(date_key, {"volume": 0.0, "value": 0.0})
            entry["volume"] += 1
            entry["value"] += limit_used_val

        def parse_key(key: str) -> datetime:
            return datetime.strptime(key, "%d-%m-%Y")

        result = [
            {"date": k, "volume": int(v["volume"]), "value": float(v["value"])}
            for k, v in sorted(trend.items(), key=lambda item: parse_key(item[0]))
        ]
        if not cache_bust:
            cache_service.set(cache_key, result, ttl=60)
        return result

    def get_fee_summary(self, date_range_days: Optional[int] = None, cache_bust: Optional[str] = None) -> Dict[str, Any]:
        """
        Summary tables by tenor, gender, province, and age group.
        """
        cache_key = cache_service.generate_cache_key(
            "fee_summary_v21",
            date_range_days=date_range_days
        )
        if not cache_bust:
            cached = cache_service.get(cache_key)
            if cached is not None:
                return cached

        def ensure_group(container: Dict[str, Any], key: str) -> Dict[str, Any]:
            if key not in container:
                container[key] = {
                    "customers": set(),
                    "loan_ids": set(),
                    "disbursed": 0.0,
                    "earned": 0.0,
                    "expected": 0.0,
                }
            return container[key]

        by_tenor: Dict[str, Any] = {}
        by_gender: Dict[str, Any] = {}
        by_province: Dict[str, Any] = {}
        by_age: Dict[str, Any] = {}
        all_customers: set[str] = set()
        all_loan_ids: set[str] = set()
        totals_disbursed = 0.0
        totals_earned = 0.0
        totals_expected = 0.0
        payment_scenarios: Dict[str, Dict[str, Any]] = {}
        test_table_groups: Dict[str, Dict[str, Any]] = {}

        def ensure_test_group(container: Dict[str, Any], key: str) -> Dict[str, Any]:
            if key not in container:
                container[key] = {
                    "customers": set(),
                    "loan_ids": set(),
                    "repayment": 0.0,
                    "earned": 0.0,
                }
            return container[key]

        def ensure_payment_group(container: Dict[str, Any], key: str) -> Dict[str, Any]:
            if key not in container:
                container[key] = {
                    "customers": set(),
                    "loan_ids": set(),
                    "repayment": 0.0,
                    "earned": 0.0,
                }
            return container[key]

        for record, _ in self._iter_filtered_by_date(date_range_days):
            msisdn = self._clean_msisdn(record.customer_msisdn)
            limit_used_val = self._safe_float(record.limit_used, 0.0) or 0.0
            # Tables should only include customers who actually took loans (limit_used > 0)
            if limit_used_val <= 0:
                continue
            instrument_id = getattr(record, "instrument_id", None)
            loan_id = str(instrument_id).strip() if instrument_id is not None else ""
            interest_rate = self._normalize_interest_rate(record.interest_rate) or 0.0
            credit_limit = self._safe_float(record.credit_limit, None)
            current_credit_limit = self._safe_float(record.current_credit_limit, None)
            status = self._normalize_status(record.instrument_status)
            payment_scenario_raw = str(getattr(record, "payment_scenario", "") or "").strip()
            payment_scenario_key = payment_scenario_raw if payment_scenario_raw else "Unknown"

            tenor_key = self._normalize_duration_bucket(record.duration)
            gender_key = self._normalize_gender(record.Gender, record.kyc_id_num)
            province_key = self._normalize_province(record.address_stateorprovince)
            _, derived_age = self._derive_gender_and_age_from_kyc(record.kyc_id_num)
            age_key = self._normalize_age_bucket(derived_age)

            for container, key in (
                (by_tenor, tenor_key),
                (by_gender, gender_key),
                (by_province, province_key),
                (by_age, age_key),
            ):
                group = ensure_group(container, key)
                if msisdn:
                    group["customers"].add(msisdn)
                if loan_id:
                    group["loan_ids"].add(loan_id)
                group["disbursed"] += limit_used_val

                if status == "closed":
                    group["earned"] += limit_used_val * interest_rate
                if status == "open":
                    group["expected"] += limit_used_val * interest_rate

            # Track true totals across all records (no double counting)
            if msisdn:
                all_customers.add(msisdn)
            if loan_id:
                all_loan_ids.add(loan_id)
            totals_disbursed += limit_used_val
            if status == "closed":
                totals_earned += limit_used_val * interest_rate
            if status == "open":
                totals_expected += limit_used_val * interest_rate

            # Payment scenarios: use explicit payment_scenario column for grouping
            if msisdn:
                earned_amt = limit_used_val * interest_rate if status == "closed" else 0.0
                repayment_amt = limit_used_val if status == "closed" else 0.0
                scenario_group = ensure_payment_group(payment_scenarios, payment_scenario_key)
                scenario_group["customers"].add(msisdn)
                if loan_id:
                    scenario_group["loan_ids"].add(loan_id)
                scenario_group["repayment"] += repayment_amt
                scenario_group["earned"] += earned_amt

                # Test table: repayment ratio done + fees collected
                test_group = ensure_test_group(test_table_groups, payment_scenario_key)
                test_group["customers"].add(msisdn)
                if loan_id:
                    test_group["loan_ids"].add(loan_id)
                test_group["repayment"] += repayment_amt
                test_group["earned"] += earned_amt

        def to_rows(container: Dict[str, Any]) -> List[Dict[str, Any]]:
            rows = []
            for key, values in container.items():
                rows.append(
                    {
                        "label": key,
                        "customers": len(values["customers"]),
                        "loans": len(values.get("loan_ids") or set()),
                        "disbursed": float(values["disbursed"]),
                        "earned": float(values["earned"]),
                        "expected": float(values["expected"]),
                    }
                )
            return rows

        total_row = {
            "label": "Total",
            "customers": len(all_customers),
            "loans": len(all_loan_ids),
            "disbursed": float(totals_disbursed),
            "earned": float(totals_earned),
            "expected": float(totals_expected),
        }

        total_repayment_sum = float(sum(float(v["repayment"]) for v in payment_scenarios.values()))
        total_test_repayment = float(sum(float(v["repayment"]) for v in test_table_groups.values()))
        total_test_earned = float(sum(float(v["earned"]) for v in test_table_groups.values()))

        result = {
            # Exclude "Other" bucket (mostly customers without a proper loan tenor/type)
            "by_tenor": [*([r for r in to_rows(by_tenor) if str(r.get("label", "")).strip().lower() != "other"]), total_row],
            "by_gender": [*to_rows(by_gender), total_row],
            "by_province": [*to_rows(by_province), total_row],
            "by_age": [*to_rows(by_age), total_row],
            "payment_scenarios": [
                *[
                    {
                        "label": name,
                        "customers": len(values["customers"]),
                        "loans": len(values.get("loan_ids") or set()),
                        "repayment": float(values["repayment"]),
                        "repayment_percentage": (float(values["repayment"]) / total_repayment_sum * 100.0) if total_repayment_sum > 0 else 0.0,
                        "earned": float(values["earned"]),
                    }
                    for name, values in payment_scenarios.items()
                ],
                {
                    "label": "Total",
                    "customers": len(set().union(*(v["customers"] for v in payment_scenarios.values()))),
                    "loans": len(set().union(*(v.get("loan_ids") or set() for v in payment_scenarios.values()))),
                    "repayment": total_repayment_sum,
                    "repayment_percentage": (total_repayment_sum / total_repayment_sum * 100.0) if total_repayment_sum > 0 else 0.0,
                    "earned": float(sum(float(v["earned"]) for v in payment_scenarios.values())),
                },
            ],
            "test_table": [
                *[
                    {
                        "label": name,
                        "customers": len(values["customers"]),
                        "loans": len(values.get("loan_ids") or set()),
                        "repayment": float(values["repayment"]),
                        "repayment_percentage": (float(values["repayment"]) / total_test_repayment * 100.0)
                        if total_test_repayment > 0
                        else 0.0,
                        "earned": float(values["earned"]),
                    }
                    for name, values in test_table_groups.items()
                ],
                {
                    "label": "Total",
                    "customers": len(set().union(*(v["customers"] for v in test_table_groups.values()))) if test_table_groups else 0,
                    "loans": len(set().union(*(v.get("loan_ids") or set() for v in test_table_groups.values()))) if test_table_groups else 0,
                    "repayment": total_test_repayment,
                    "repayment_percentage": (total_test_repayment / total_test_repayment * 100.0) if total_test_repayment > 0 else 0.0,
                    "earned": total_test_earned,
                },
            ],
        }
        if not cache_bust:
            cache_service.set(cache_key, result, ttl=60)
        return result
    
    def _record_to_customer(self, record: DFSCustomerDashboard) -> CustomerResponse:
        """
        Transform a dfs_customer_dashboard record to CustomerResponse.
        Uses customer fields from the record.
        """
        # Derive gender and age from kyc_id_num (preferred)
        derived_gender, derived_age = self._derive_gender_and_age_from_kyc(record.kyc_id_num)

        # Fallback: Calculate age from date_of_birth if available and KYC didn't yield age
        age = derived_age
        date_of_birth_dt = None
        if record.date_of_birth:
            try:
                if isinstance(record.date_of_birth, datetime):
                    date_of_birth_dt = record.date_of_birth
                else:
                    date_of_birth_dt = date_parser.parse(str(record.date_of_birth))
                
                if date_of_birth_dt:
                    if age is None:
                        today = datetime.now()
                        age = today.year - date_of_birth_dt.year
                        if (today.month, today.day) < (date_of_birth_dt.month, date_of_birth_dt.day):
                            age -= 1
            except (ValueError, TypeError) as e:
                logger.warning(f"Could not parse date_of_birth: {record.date_of_birth}, error: {e}")
                date_of_birth_dt = None
        
        # Determine if customer is eligible (has credit limit)
        credit_limit = self._safe_float(record.credit_limit, None)
        is_eligible = credit_limit is not None and credit_limit > 0
        
        # Determine if customer is active (has limit_used > 0)
        limit_used = self._safe_float(record.limit_used, None)
        is_active = limit_used is not None and limit_used > 0
        
        # Map instrument_status to customer status integer
        # 1 = active, 0 = inactive
        status = None
        if record.instrument_status:
            try:
                status_str = str(record.instrument_status).lower()
                status = 1 if 'active' in status_str or limit_used else 0
            except (AttributeError, TypeError):
                status = 0
        
        # Format date_of_birth for response
        date_of_birth_str = None
        if date_of_birth_dt:
            date_of_birth_str = date_of_birth_dt.isoformat()
        elif record.date_of_birth:
            date_of_birth_str = str(record.date_of_birth)
        
        # Use disbursement_date as created_at (customer open date not available)
        created_at_str = None
        if record.disbursement_date:
            try:
                if isinstance(record.disbursement_date, datetime):
                    created_at_str = record.disbursement_date.isoformat()
                else:
                    created_at_str = date_parser.parse(str(record.disbursement_date)).isoformat()
            except (ValueError, TypeError):
                created_at_str = str(record.disbursement_date) if record.disbursement_date else None
        
        return CustomerResponse(
            id=hash(record.customer_id) % (10**9) if record.customer_id else 0,
            customer_id=record.customer_id,
            gender=derived_gender,
            first_name=record.first_name,
            last_name=record.last_name,
            date_of_birth=date_of_birth_str,
            status=status,
            is_eligible=is_eligible,
            is_active=is_active,
            age=age,
            created_at=created_at_str,
            msisdn=record.customer_msisdn,
            credit_limit=credit_limit if credit_limit is not None else None,
            current_credit_limit=self._safe_float(record.current_credit_limit, None)
        )
    
    def _record_to_loan(self, record: DFSCustomerDashboard) -> LoanResponse:
        """
        Transform a dfs_customer_dashboard record to LoanResponse.
        Uses instrument/loan fields from the record.
        """
        # Helper function to parse dates
        # Handles format: "2026-01-15 13:58:35.313268" (timestamp with microseconds)
        def parse_date(date_value):
            if not date_value:
                return None
            if isinstance(date_value, datetime):
                return date_value
            try:
                # dateutil.parser handles timestamp format with microseconds
                # Format: "2026-01-15 13:58:35.313268"
                return date_parser.parse(str(date_value))
            except (ValueError, TypeError):
                return None
        
        # Helper function to safely convert numeric values
        def safe_float(value):
            if value is None:
                return 0.0
            try:
                if isinstance(value, (int, float)):
                    return float(value)
                return float(str(value))
            except (ValueError, TypeError):
                return 0.0
        
        # Map fields from dfs_customer_dashboard to loan structure
        amount = safe_float(record.limit_used)  # limit_used = current disbursed amount (credit limit used)
        principal = safe_float(record.credit_limit)  # credit_limit = total credit limit
        paid_amount = safe_float(record.paid_loan)  # paid_loan = amount repaid
        
        # Calculate fees (not directly available, estimate from difference)
        # fees = principal - amount - paid_amount if principal > 0 else 0
        fees = 0.0  # Fees not available in new table
        
        # Parse dates
        disbursement_date_dt = parse_date(record.disbursement_date)
        repayment_date_dt = parse_date(record.repayment_date)
        receipted_at_dt = parse_date(record.receipted_at)
        
        # Status follows instrument_status column (open/close)
        status = "open"
        status_str = str(record.instrument_status or "").strip().lower()
        if "close" in status_str or "closed" in status_str:
            status = "closed"
        elif "open" in status_str:
            status = "open"
        
        # Duration comes from duration column (nvarchar)
        duration_int: Optional[int] = None
        dur_digits = self._digits_only(record.duration)
        if dur_digits:
            try:
                duration_int = int(dur_digits)
            except Exception:
                duration_int = None

        # Product Type follows duration (7/14/30 days)
        loan_type: Optional[str] = None
        if duration_int in (7, 14, 30):
            loan_type = f"{duration_int}-Day"
        else:
            loan_type = None
        
        # Determine if rolled over (check if arrears_at exists)
        is_rolled_over = record.arrears_at is not None
        
        # Determine if repeat loan - computed in get_loans (injected after transform)
        is_repeat = False
        
        # Calculate repaid amount
        repaid_amount = paid_amount
        
        # Format dates for response
        disbursed_at_str = disbursement_date_dt.isoformat() if disbursement_date_dt else None
        initially_due_at_str = repayment_date_dt.isoformat() if repayment_date_dt else None
        receipted_at_str = receipted_at_dt.isoformat() if receipted_at_dt else None
        
        # Convert instrument_id to integer if it's a string (database stores as nvarchar)
        # Use the actual instrument_id value from database, not hashed
        instrument_id_int = 0
        if record.instrument_id:
            try:
                # Try to convert string to integer (database stores instrument_id as nvarchar)
                instrument_id_int = int(str(record.instrument_id).strip())
            except (ValueError, TypeError):
                # If conversion fails (non-numeric instrument_id), hash it as fallback
                instrument_id_int = hash(str(record.instrument_id)) % (10**9)
        
        # Handle customer_msisdn - trim whitespace and convert empty strings to None
        customer_msisdn_value = None
        if record.customer_msisdn:
            msisdn_str = str(record.customer_msisdn).strip()
            customer_msisdn_value = msisdn_str if msisdn_str else None
        
        # Debug logging for customer_msisdn
        if not customer_msisdn_value and record.instrument_id:
            logger.debug(f"[DEBUG] Empty customer_msisdn for instrument_id={record.instrument_id}, customer_id={record.customer_id}, raw value={record.customer_msisdn}")
        
        # Get current_credit_limit from record
        current_credit_limit_val = safe_float(record.current_credit_limit) if record.current_credit_limit else None
        
        return LoanResponse(
            instrument_id=instrument_id_int,
            instrument_number=record.instrument_number,  # Instrument number
            customer_id=record.customer_id,
            type=loan_type,
            amount=amount,  # limit_used (credit limit used/disbursed)
            status=status,
            disbursed_at=disbursed_at_str,
            initially_due_at=initially_due_at_str,
            balance=amount - paid_amount if amount > paid_amount else 0.0,
            fees=fees,
            repaid_amount=repaid_amount,
            is_rolled_over=is_rolled_over,
            is_repeat=is_repeat,
            duration=duration_int,
            receipted_at=receipted_at_str,
            credit_limit=principal,  # Total credit limit
            current_credit_limit=current_credit_limit_val,  # Current/remaining credit limit
            customer_msisdn=customer_msisdn_value,  # Customer phone number
            payment_scenario=str(getattr(record, "payment_scenario", "") or "").strip() or None
        )
    
    def _record_to_dashboard_response(self, record: DFSCustomerDashboard) -> DashboardRecordResponse:
        """Transform a dashboard record to DashboardRecordResponse."""
        
        # Helper function to safely convert numeric values
        def safe_float(value):
            if value is None:
                return None
            try:
                if isinstance(value, (int, float)):
                    return float(value)
                return float(str(value))
            except (ValueError, TypeError):
                return None
        
        # Helper function to format dates safely
        def format_date(date_value):
            if not date_value:
                return None
            try:
                if isinstance(date_value, datetime):
                    return date_value.isoformat()
                else:
                    # Try to parse and format string dates
                    parsed = date_parser.parse(str(date_value))
                    return parsed.isoformat()
            except (ValueError, TypeError):
                # If parsing fails, return as string
                return str(date_value) if date_value else None
        
        # Map new dfs_customer_dashboard columns to old schema structure
        # This maintains API compatibility while using new table
        customer_name = f"{record.first_name or ''} {record.last_name or ''}".strip() or None
        
        return DashboardRecordResponse(
            contract_id=record.instrument_id or "",
            customer_id=record.customer_id,
            customer_name=customer_name,
            customer_open_date=format_date(record.disbursement_date),  # Use disbursement_date as proxy
            customer_gender=None,  # Not available in new table
            date_of_birth=format_date(record.date_of_birth),
            customer_status=record.instrument_status,  # Map instrument_status to customer_status
            application_date=format_date(record.disbursement_date),  # Use disbursement_date
            loan_application_id=record.instrument_id,  # Use instrument_id
            applied_amount_lcy=safe_float(record.credit_limit),  # Use credit_limit
            approved_amount_lcy=safe_float(record.credit_limit),  # Use credit_limit
            start_date=format_date(record.disbursement_date),
            maturity_date=format_date(record.repayment_date),
            principal_amount_lcy=safe_float(record.credit_limit),  # Use credit_limit as principal
            interest_amount_lcy=None,  # Not available in new table
            current_disbursed_amt=safe_float(record.limit_used),
            previous_disbursed_amt=None,  # Not available, use arrears_at to detect
            first_payment_date=format_date(record.receipted_at)  # Use receipted_at
        )
