"""
TRUTHLINE // SEC EDGAR 100% 무료 공식 API 파이프라인
포함 모듈 (API 키 불필요, User-Agent 헤더만 사용):
  1) 10년 연간 + 최근 8분기 재무제표 (XBRL companyfacts JSON)
  2) IR 자료실 링크 (최신 10-K / 10-Q / 8-K 공시 직링크)
  3) 내부자 거래 내역 (Form 4 XML 파싱 + 90일 순매수/매도 집계)
  4) 거장 매매 13F-HR (15대 슈퍼인베스터 포트폴리오 분기 변화)
"""

from __future__ import annotations

import argparse
import re
import xml.etree.ElementTree as ET
from datetime import date, datetime, timedelta
from typing import Any

from common import (
    CONFIG_DIR,
    DATA_DIR,
    get_sec_session,
    load_json,
    load_sec_ticker_to_cik_map,
    load_universe,
    resolve_cik,
    safe_float,
    safe_round,
    save_json,
    utc_now_iso,
)

SEC_OUT_FILE = DATA_DIR / "sec_fundamentals_raw.json"
SUPERINVESTORS_OUT_FILE = DATA_DIR / "superinvestors.json"

# Multi-tag US-GAAP + IFRS (for ADR like TSM, ASML, ARM) fallbacks
XBRL_TAGS: dict[str, list[str]] = {
    "revenue": [
        "RevenueFromContractWithCustomerExcludingAssessedTax",
        "Revenues",
        "RevenueFromContractWithCustomerIncludingAssessedTax",
        "SalesRevenueNet",
        "SalesRevenueGoodsNet",
        "SalesRevenueServicesNet",
        "RegulatedAndUnregulatedOperatingRevenue",
        "ElectricUtilityRevenue",
        "PublicUtilitiesRevenue",
        "OilAndGasRevenue",
        "RevenuesNetOfInterestExpense",
        "OperatingLeasesIncomeStatementLeaseRevenue",
        "Revenue",
    ],
    "gross_profit": ["GrossProfit"],
    "operating_income": ["OperatingIncomeLoss", "ProfitLossFromOperatingActivities"],
    "net_income": ["NetIncomeLoss", "ProfitLoss"],
    "eps_diluted": ["EarningsPerShareDiluted", "DilutedEarningsLossPerShare"],
    "ocf": [
        "NetCashProvidedByUsedInOperatingActivities",
        "CashFlowsFromUsedInOperatingActivities",
    ],
    "capex": [
        "PaymentsToAcquirePropertyPlantAndEquipment",
        "PurchaseOfPropertyPlantAndEquipment",
        "PaymentsToAcquireProductiveAssets",
    ],
    "rd": ["ResearchAndDevelopmentExpense"],
    "interest_expense": ["InterestExpense", "InterestExpenseDebt", "FinanceCosts"],
    "income_tax": ["IncomeTaxExpenseBenefit", "IncomeTaxExpenseContinuingOperations"],
    "pretax_income": [
        "IncomeLossFromContinuingOperationsBeforeIncomeTaxesExtraordinaryItemsNoncontrollingInterest",
        "IncomeLossFromContinuingOperationsBeforeIncomeTaxesDomestic",
        "ProfitLossBeforeTax",
    ],
    "da": [
        "DepreciationDepletionAndAmortization",
        "DepreciationAndAmortization",
        "Depreciation",
    ],
    "cash": [
        "CashAndCashEquivalentsAtCarryingValue",
        "CashAndCashEquivalents",
        "CashCashEquivalentsAndShortTermInvestments",
    ],
    "cash_and_sti": ["CashCashEquivalentsAndShortTermInvestments"],
    "short_term_inv": ["ShortTermInvestments", "MarketableSecuritiesCurrent"],
    "long_term_debt": ["LongTermDebtNoncurrent", "LongTermDebt", "NoncurrentFinancialLiabilities"],
    "short_term_debt": ["ShortTermBorrowings", "LongTermDebtCurrent", "DebtCurrent"],
    "equity": ["StockholdersEquity", "StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest", "Equity"],
    "shares_diluted": [
        "WeightedAverageNumberOfDilutedSharesOutstanding",
        "CommonStockSharesOutstanding",
        "EntityCommonStockSharesOutstanding",
    ],
    "total_assets": ["Assets"],
    "current_assets": ["AssetsCurrent"],
    "total_liabilities": ["Liabilities"],
    "current_liabilities": ["LiabilitiesCurrent"],
    "retained_earnings": ["RetainedEarningsAccumulatedDeficit"],
    "sbc": ["ShareBasedCompensation", "AllocatedShareBasedCompensationExpense"],
    "buybacks": ["PaymentsForRepurchaseOfCommonStock"],
    "dividends_paid": ["PaymentsOfDividends", "PaymentsOfDividendsCommonStock"],
}


def _extract_xbrl_series(facts: dict[str, Any], tags: list[str], form_types: tuple[str, ...], max_items: int = 10) -> dict[str, float]:
    """US-GAAP / IFRS / DEI의 모든 후보 태그를 연도·분기별로 병합하여 최신 공시 수치 추출.
    (중간 연도에 XBRL 태그가 전환된 NVDA·GOOGL·PYPL 등도 누락 없이 전 기간 복구)
    """
    # period_key -> (filed_date, tax_rank, tag_priority, val)
    buckets: dict[str, tuple[str, int, int, float]] = {}
    is_annual = ("10-K" in form_types) or ("20-F" in form_types)
    is_quarterly = "10-Q" in form_types

    for tax_rank, taxonomy in enumerate(("us-gaap", "ifrs-full", "dei")):
        tax_dict = facts.get(taxonomy, {})
        if not tax_dict:
            continue
        for tag_prio, tag in enumerate(tags):
            node = tax_dict.get(tag)
            if not node:
                continue
            units = node.get("units", {})
            unit_list = None
            for u_key in ("USD", "USD/shares", "shares", "EUR", "TWD"):
                if u_key in units:
                    unit_list = units[u_key]
                    break
            if not unit_list:
                continue

            for item in unit_list:
                form = item.get("form", "")
                if form not in form_types:
                    continue
                val = safe_float(item.get("val"))
                if val is None:
                    continue
                end_dt = item.get("end", "")
                if len(end_dt) < 7:
                    continue
                filed_dt = item.get("filed", "")
                fp = item.get("fp", "")
                start_dt = item.get("start")

                # For annual (10-K/20-F), ensure duration is ~1 fiscal year (300~395 days) if start exists
                if start_dt and end_dt and is_annual:
                    try:
                        days = (datetime.strptime(end_dt[:10], "%Y-%m-%d") - datetime.strptime(start_dt[:10], "%Y-%m-%d")).days
                        if days < 300 or days > 395:
                            continue
                    except Exception:
                        pass
                # For quarterly (10-Q), ensure single-quarter duration (60~120 days) if start exists
                if start_dt and end_dt and is_quarterly:
                    try:
                        days = (datetime.strptime(end_dt[:10], "%Y-%m-%d") - datetime.strptime(start_dt[:10], "%Y-%m-%d")).days
                        if days < 60 or days > 120:
                            continue
                    except Exception:
                        pass

                key = end_dt[:4] if is_annual else f"{end_dt[:7]}({fp})"
                prev = buckets.get(key)
                if (
                    prev is None
                    or filed_dt > prev[0]
                    or (filed_dt == prev[0] and (tax_rank, tag_prio) < (prev[1], prev[2]))
                ):
                    buckets[key] = (filed_dt, tax_rank, tag_prio, val)

    sorted_keys = sorted(buckets.keys())[-max_items:]
    return {k: buckets[k][3] for k in sorted_keys}


def _backfill_revenue_from_yfinance(sym: str, ann_raw: dict[str, dict[str, float]]) -> None:
    """SEC XBRL에서 누락된 최근 연도 매출만 yfinance 손익계산서로 안전하게 보강."""
    try:
        import yfinance as yf  # optional fallback when available
    except Exception:
        return
    try:
        inc = yf.Ticker(sym).income_stmt
        if inc is None or inc.empty:
            return
        rev_row = None
        for row_name in ("Total Revenue", "Operating Revenue", "Revenue"):
            if row_name in inc.index:
                rev_row = inc.loc[row_name]
                break
        if rev_row is None:
            return
        for col_dt, val in rev_row.items():
            fval = safe_float(val)
            if fval is None or fval <= 0:
                continue
            yr = str(getattr(col_dt, "year", str(col_dt)[:4]))
            if len(yr) == 4 and (yr not in ann_raw["revenue"] or (ann_raw["revenue"].get(yr) or 0) <= 0):
                ann_raw["revenue"][yr] = fval
    except Exception:
        return


def parse_company_financials(facts_json: dict[str, Any], ticker: str | None = None) -> dict[str, Any]:
    """10년 연간 + 8분기 핵심 재무제표 및 비율 테이블 생성."""
    facts = facts_json.get("facts", {})
    annual_forms = ("10-K", "10-K/A", "20-F", "20-F/A")
    quarterly_forms = ("10-Q", "10-Q/A")

    ann_raw = {k: _extract_xbrl_series(facts, tags, annual_forms, max_items=10) for k, tags in XBRL_TAGS.items()}
    qtr_raw = {
        k: _extract_xbrl_series(facts, XBRL_TAGS[k], quarterly_forms, max_items=8)
        for k in ("revenue", "operating_income", "net_income", "eps_diluted", "ocf", "capex")
    }

    years_pre = sorted(set(ann_raw["revenue"].keys()) | set(ann_raw["operating_income"].keys()) | set(ann_raw["net_income"].keys()))[-10:]
    latest_missing_rev = (not years_pre) or (ann_raw["revenue"].get(years_pre[-1]) is None)
    if ticker and latest_missing_rev:
        _backfill_revenue_from_yfinance(ticker, ann_raw)

    years = sorted(set(ann_raw["revenue"].keys()) | set(ann_raw["operating_income"].keys()) | set(ann_raw["net_income"].keys()))[-10:]
    annual_rows = []
    for i, yr in enumerate(years):
        rev = ann_raw["revenue"].get(yr)
        gp = ann_raw["gross_profit"].get(yr)
        ebit = ann_raw["operating_income"].get(yr)
        ni = ann_raw["net_income"].get(yr)
        eps = ann_raw["eps_diluted"].get(yr)
        ocf = ann_raw["ocf"].get(yr)
        capex = abs(ann_raw["capex"].get(yr) or 0.0) if ann_raw["capex"].get(yr) is not None else None
        fcf = (ocf - capex) if (ocf is not None and capex is not None) else None
        cash_base = ann_raw["cash"].get(yr) or 0.0
        sti_val = ann_raw["short_term_inv"].get(yr) or 0.0
        cash_comb = ann_raw["cash_and_sti"].get(yr) or 0.0
        # Prevent double-counting when cash fell back to combined cash+STI tag
        cash = cash_comb if (cash_comb > 0 and abs(cash_base - cash_comb) < 1.0) else max(cash_base + sti_val, cash_comb)
        debt = (ann_raw["long_term_debt"].get(yr) or 0.0) + (ann_raw["short_term_debt"].get(yr) or 0.0)
        eq = ann_raw["equity"].get(yr)
        shares = ann_raw["shares_diluted"].get(yr)
        da = ann_raw["da"].get(yr)
        ebitda = (ebit + da) if (ebit is not None and da is not None) else None
        int_exp = abs(ann_raw["interest_expense"].get(yr) or 0.0) if ann_raw["interest_expense"].get(yr) is not None else None
        tax = ann_raw["income_tax"].get(yr)
        pretax = ann_raw["pretax_income"].get(yr)

        rev_yoy = None
        if i > 0 and rev and ann_raw["revenue"].get(years[i - 1]):
            prev_r = ann_raw["revenue"][years[i - 1]]
            if prev_r > 0:
                rev_yoy = round((rev / prev_r - 1.0) * 100.0, 2)

        op_margin = round((ebit / rev) * 100.0, 2) if (ebit is not None and rev and rev > 0) else None
        net_margin = round((ni / rev) * 100.0, 2) if (ni is not None and rev and rev > 0) else None
        fcf_margin = round((fcf / rev) * 100.0, 2) if (fcf is not None and rev and rev > 0) else None
        eff_tax = (tax / pretax) if (tax is not None and pretax and pretax > 0) else 0.21
        eff_tax = max(0.05, min(0.35, eff_tax))

        invested_cap = (eq + debt - cash) if (eq is not None) else None
        roic = round((ebit * (1.0 - eff_tax) / invested_cap) * 100.0, 2) if (ebit is not None and invested_cap and invested_cap > 0) else None
        roe = round((ni / eq) * 100.0, 2) if (ni is not None and eq and eq > 0) else None

        annual_rows.append({
            "year": yr,
            "revenue_m": safe_round(rev / 1e6, 1) if rev is not None else None,
            "revenue_yoy_pct": rev_yoy,
            "gross_profit_m": safe_round(gp / 1e6, 1) if gp is not None else None,
            "ebit_m": safe_round(ebit / 1e6, 1) if ebit is not None else None,
            "ebitda_m": safe_round(ebitda / 1e6, 1) if ebitda is not None else None,
            "net_income_m": safe_round(ni / 1e6, 1) if ni is not None else None,
            "eps_diluted": safe_round(eps, 2),
            "ocf_m": safe_round(ocf / 1e6, 1) if ocf is not None else None,
            "capex_m": safe_round(capex / 1e6, 1) if capex is not None else None,
            "fcf_m": safe_round(fcf / 1e6, 1) if fcf is not None else None,
            "cash_m": safe_round(cash / 1e6, 1),
            "debt_m": safe_round(debt / 1e6, 1),
            "net_debt_m": safe_round((debt - cash) / 1e6, 1),
            "equity_m": safe_round(eq / 1e6, 1) if eq is not None else None,
            "shares_m": safe_round(shares / 1e6, 2) if shares is not None else None,
            "interest_expense_m": safe_round(int_exp / 1e6, 1) if int_exp is not None else None,
            "eff_tax_rate": round(eff_tax, 3),
            "op_margin_pct": op_margin,
            "net_margin_pct": net_margin,
            "fcf_margin_pct": fcf_margin,
            "roic_pct": roic,
            "roe_pct": roe,
            "total_assets_m": safe_round(ann_raw["total_assets"].get(yr) / 1e6, 1) if ann_raw["total_assets"].get(yr) is not None else None,
            "current_assets_m": safe_round(ann_raw["current_assets"].get(yr) / 1e6, 1) if ann_raw["current_assets"].get(yr) is not None else None,
            "total_liabilities_m": safe_round(ann_raw["total_liabilities"].get(yr) / 1e6, 1) if ann_raw["total_liabilities"].get(yr) is not None else None,
            "current_liabilities_m": safe_round(ann_raw["current_liabilities"].get(yr) / 1e6, 1) if ann_raw["current_liabilities"].get(yr) is not None else None,
            "retained_earnings_m": safe_round(ann_raw["retained_earnings"].get(yr) / 1e6, 1) if ann_raw["retained_earnings"].get(yr) is not None else None,
            "sbc_m": safe_round(ann_raw["sbc"].get(yr) / 1e6, 1) if ann_raw["sbc"].get(yr) is not None else None,
            "buybacks_m": safe_round(abs(ann_raw["buybacks"].get(yr)) / 1e6, 1) if ann_raw["buybacks"].get(yr) is not None else None,
            "dividends_paid_m": safe_round(abs(ann_raw["dividends_paid"].get(yr)) / 1e6, 1) if ann_raw["dividends_paid"].get(yr) is not None else None,
        })

    q_keys = sorted(set(qtr_raw["revenue"].keys()) | set(qtr_raw["net_income"].keys()))[-8:]
    quarterly_rows = []
    for qk in q_keys:
        ocf = qtr_raw["ocf"].get(qk)
        capex = abs(qtr_raw["capex"].get(qk) or 0.0) if qtr_raw["capex"].get(qk) is not None else None
        quarterly_rows.append({
            "period": qk,
            "revenue_m": safe_round(qtr_raw["revenue"][qk] / 1e6, 1) if qk in qtr_raw["revenue"] else None,
            "ebit_m": safe_round(qtr_raw["operating_income"][qk] / 1e6, 1) if qk in qtr_raw["operating_income"] else None,
            "net_income_m": safe_round(qtr_raw["net_income"][qk] / 1e6, 1) if qk in qtr_raw["net_income"] else None,
            "eps_diluted": safe_round(qtr_raw["eps_diluted"].get(qk), 2),
            "fcf_m": safe_round((ocf - capex) / 1e6, 1) if (ocf is not None and capex is not None) else None,
        })

    return {"annual": annual_rows, "quarterly": quarterly_rows}


def parse_form4_xml(xml_text: str) -> list[dict[str, Any]]:
    """SEC Form 4 XML에서 임원/대주주 장내 매수(P)·매도(S) 트랜잭션 추출."""
    txns = []
    try:
        root = ET.fromstring(xml_text)
    except Exception:
        return txns

    owner_name = (root.findtext(".//reportingOwner/reportingOwnerId/rptOwnerName") or "Unknown").strip()
    owner_title = (root.findtext(".//reportingOwner/reportingOwnerRelationship/officerTitle") or "").strip()
    is_director = (root.findtext(".//reportingOwner/reportingOwnerRelationship/isDirector") or "0").strip() in ("1", "true")
    role = owner_title or ("Director" if is_director else "Insider / 10% Owner")

    for tx in root.findall(".//nonDerivativeTransaction"):
        code = (tx.findtext(".//transactionCoding/transactionCode") or "").strip().upper()
        if code not in ("P", "S"):  # P = Open-market Purchase, S = Open-market Sale
            continue
        tx_date = (tx.findtext(".//transactionDate/value") or "").strip()
        shares = safe_float(tx.findtext(".//transactionAmounts/transactionShares/value"), 0.0) or 0.0
        price = safe_float(tx.findtext(".//transactionAmounts/transactionPricePerShare/value"), 0.0) or 0.0
        if shares <= 0:
            continue
        txns.append({
            "date": tx_date,
            "insider": owner_name,
            "role": role,
            "action": "BUY" if code == "P" else "SELL",
            "shares": round(shares, 0),
            "price": round(price, 2),
            "value_usd": round(shares * price, 0),
        })
    return txns


def fetch_ir_and_insiders(cik: str, sec_sess, max_form4: int = 4) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    """submissions/CIK{cik}.json에서 IR 공시 링크(10-K/10-Q/8-K) + 최근 Form 4 내부자 거래 추출."""
    cik_pad = str(cik).zfill(10)
    cik_int = str(int(cik_pad))
    url = f"https://data.sec.gov/submissions/CIK{cik_pad}.json"
    r = sec_sess.get(url)
    if r.status_code != 200:
        return [], {"summary_90d": {}, "transactions": []}
    sub = r.json()
    recent = sub.get("filings", {}).get("recent", {})
    forms = recent.get("form", [])
    dates = recent.get("filingDate", [])
    accessions = recent.get("accessionNumber", [])
    primary_docs = recent.get("primaryDocument", [])
    descriptions = recent.get("primaryDocDescription", [])

    # 최근 90일 이내 Form 4 공시만 사전 필터링하여 538종목 기준 불필요한 과거 XML 요청 제거
    cutoff_90d = (date.today() - timedelta(days=90)).strftime("%Y-%m-%d")
    ir_filings = []
    form4_targets = []

    for form, dt, acc, doc, desc in zip(forms, dates, accessions, primary_docs, descriptions):
        acc_clean = acc.replace("-", "")
        if form in ("10-K", "10-Q", "8-K", "20-F") and len(ir_filings) < 12:
            ir_filings.append({
                "form": form,
                "date": dt,
                "description": desc or form,
                "url": f"https://www.sec.gov/Archives/edgar/data/{cik_int}/{acc_clean}/{doc}",
            })
        elif form == "4" and dt >= cutoff_90d and len(form4_targets) < max_form4:
            # Form 4 primaryDocument sometimes has XSL prefix like 'xslF345X05/form4.xml' -> strip folder for raw XML
            raw_xml = doc.split("/")[-1]
            form4_targets.append(f"https://www.sec.gov/Archives/edgar/data/{cik_int}/{acc_clean}/{raw_xml}")

    txns = []
    for xml_url in form4_targets:
        try:
            rx = sec_sess.get(xml_url, timeout=12)
            if rx.status_code == 200 and "<ownershipDocument" in rx.text:
                txns.extend(parse_form4_xml(rx.text))
        except Exception:
            continue

    txns.sort(key=lambda x: x["date"], reverse=True)
    recent_90 = [t for t in txns if t["date"] >= cutoff_90d]
    buy_usd = sum(t["value_usd"] for t in recent_90 if t["action"] == "BUY")
    sell_usd = sum(t["value_usd"] for t in recent_90 if t["action"] == "SELL")
    unique_buyers = len({t["insider"] for t in recent_90 if t["action"] == "BUY"})

    insiders_block = {
        "summary_90d": {
            "buy_usd": round(buy_usd, 0),
            "sell_usd": round(sell_usd, 0),
            "net_usd": round(buy_usd - sell_usd, 0),
            "buy_count": sum(1 for t in recent_90 if t["action"] == "BUY"),
            "sell_count": sum(1 for t in recent_90 if t["action"] == "SELL"),
            "cluster_buy_signal": unique_buyers >= 2 and buy_usd >= 250_000,
        },
        "transactions": txns[:15],
    }
    return ir_filings, insiders_block


# ---------------------------------------------------------------------------
# Form 13F-HR Superinvestor Tracker
# ---------------------------------------------------------------------------
def _norm_issuer(name: str) -> str:
    s = re.sub(r"[^A-Z0-9 ]+", " ", name.upper())
    for w in ("INC", "CORP", "CORPORATION", "CO", "LTD", "HOLDINGS", "GROUP", "PLC", "NV", "CLASS", "CL", "COM", "ORD", "SHS", "ADR", "NEW", "THE"):
        s = re.sub(rf"\b{w}\b", "", s)
    return re.sub(r"\s+", " ", s).strip()


def _parse_13f_infotable(xml_text: str) -> dict[str, dict[str, Any]]:
    """13F infotable XML 파싱 -> normalized_issuer별 합산 보유가치($K) & 주식수."""
    holdings: dict[str, dict[str, Any]] = {}
    try:
        # Strip XML namespaces for resilient parsing
        cleaned = re.sub(r'\sxmlns="[^"]+"', "", xml_text)
        cleaned = re.sub(r"</?[a-zA-Z0-9_]+:", lambda m: m.group(0)[0] if not m.group(0).startswith("</") else "</", cleaned)
        root = ET.fromstring(cleaned)
    except Exception:
        return holdings

    for row in root.findall(".//infoTable"):
        issuer = (row.findtext("nameOfIssuer") or "").strip()
        if not issuer:
            continue
        put_call = (row.findtext("putCall") or "").strip().upper()
        if put_call in ("PUT", "CALL"):
            continue  # Pure equity positions only
        val = safe_float(row.findtext("value"), 0.0) or 0.0
        shares = safe_float(row.findtext("shrsOrPrnAmt/sshPrnamt"), 0.0) or 0.0
        key = _norm_issuer(issuer)
        if not key:
            continue
        if key not in holdings:
            holdings[key] = {"issuer": issuer, "value_k": 0.0, "shares": 0.0}
        holdings[key]["value_k"] += val
        holdings[key]["shares"] += shares
    return holdings


def _fetch_single_13f_xml(cik_int: str, acc: str, sec_sess) -> dict[str, dict[str, Any]]:
    acc_clean = acc.replace("-", "")
    idx_url = f"https://www.sec.gov/Archives/edgar/data/{cik_int}/{acc_clean}/index.json"
    r = sec_sess.get(idx_url, timeout=15)
    if r.status_code != 200:
        return {}
    items = r.json().get("directory", {}).get("item", [])
    xml_candidates = [
        it["name"] for it in items
        if it.get("name", "").lower().endswith(".xml")
        and "primary" not in it.get("name", "").lower()
    ]
    for fname in xml_candidates:
        xurl = f"https://www.sec.gov/Archives/edgar/data/{cik_int}/{acc_clean}/{fname}"
        rx = sec_sess.get(xurl, timeout=20)
        if rx.status_code == 200 and "infoTable" in rx.text:
            return _parse_13f_infotable(rx.text)
    return {}


def fetch_superinvestors_13f(universe: list[dict[str, Any]], sec_sess) -> tuple[dict[str, Any], dict[str, list[dict[str, Any]]]]:
    gurus = load_json(CONFIG_DIR / "superinvestors.json", [])
    # Build lookup map from normalized universe company name -> ticker
    name_to_ticker: list[tuple[str, str]] = []
    for u in universe:
        if u["type"] != "Equity":
            continue
        nk = _norm_issuer(u["name"])
        if nk:
            name_to_ticker.append((nk, u["ticker"]))

    def match_ticker(norm_iss: str) -> str | None:
        for nk, tk in name_to_ticker:
            if norm_iss == nk or (len(nk) >= 4 and (norm_iss.startswith(nk + " ") or nk.startswith(norm_iss + " "))):
                return tk
        return None

    guru_reports = []
    ticker_gurus: dict[str, list[dict[str, Any]]] = {}

    for idx, guru in enumerate(gurus, start=1):
        cik_pad = guru["cik"].zfill(10)
        cik_int = str(int(cik_pad))
        print(f"[SEC 13F {idx:02d}/{len(gurus)}] {guru['name']} ({guru['manager']})...")
        try:
            r = sec_sess.get(f"https://data.sec.gov/submissions/CIK{cik_pad}.json", timeout=15)
            if r.status_code != 200:
                continue
            recent = r.json().get("filings", {}).get("recent", {})
            filings_13f = [
                (dt, acc)
                for form, dt, acc in zip(recent.get("form", []), recent.get("filingDate", []), recent.get("accessionNumber", []))
                if form == "13F-HR"
            ][:2]
            if not filings_13f:
                continue

            latest_dt, latest_acc = filings_13f[0]
            curr_h = _fetch_single_13f_xml(cik_int, latest_acc, sec_sess)
            prev_h = _fetch_single_13f_xml(cik_int, filings_13f[1][1], sec_sess) if len(filings_13f) >= 2 else {}

            total_val_k = sum(v["value_k"] for v in curr_h.values()) or 1.0
            tracked_positions = []

            all_keys = set(curr_h.keys()) | set(prev_h.keys())
            for k in all_keys:
                tk = match_ticker(k)
                if not tk:
                    continue
                c_row = curr_h.get(k)
                p_row = prev_h.get(k)
                c_sh = c_row["shares"] if c_row else 0.0
                p_sh = p_row["shares"] if p_row else 0.0
                c_val = c_row["value_k"] if c_row else 0.0

                if p_sh == 0 and c_sh > 0:
                    action = "NEW"
                    chg_pct = 100.0
                elif c_sh == 0 and p_sh > 0:
                    action = "SOLD_OUT"
                    chg_pct = -100.0
                elif p_sh > 0:
                    chg_pct = ((c_sh - p_sh) / p_sh) * 100.0
                    action = "ADDED" if chg_pct > 3.0 else ("REDUCED" if chg_pct < -3.0 else "HELD")
                else:
                    continue

                weight_pct = (c_val / total_val_k) * 100.0
                pos = {
                    "ticker": tk,
                    "issuer": (c_row or p_row)["issuer"],
                    "action": action,
                    "shares": round(c_sh, 0),
                    "change_pct": round(chg_pct, 1),
                    "value_m": round(c_val / 1000.0, 2),
                    "portfolio_weight_pct": round(weight_pct, 2),
                }
                tracked_positions.append(pos)
                ticker_gurus.setdefault(tk, []).append({
                    "fund": guru["name"],
                    "manager": guru["manager"],
                    "filing_date": latest_dt,
                    "action": action,
                    "change_pct": round(chg_pct, 1),
                    "portfolio_weight_pct": round(weight_pct, 2),
                })

            tracked_positions.sort(key=lambda x: x["portfolio_weight_pct"], reverse=True)
            guru_reports.append({
                "name": guru["name"],
                "manager": guru["manager"],
                "style": guru["style"],
                "cik": cik_pad,
                "filing_date": latest_dt,
                "tracked_holdings_count": len(tracked_positions),
                "positions": tracked_positions[:15],
            })
        except Exception as exc:
            print(f"  [WARN] 13F failed for {guru['name']}: {exc}")

    payload = {
        "generated_at": utc_now_iso(),
        "guru_count": len(guru_reports),
        "gurus": guru_reports,
    }
    save_json(SUPERINVESTORS_OUT_FILE, payload)
    return payload, ticker_gurus


def run_sec_fundamentals(limit: int | None = None, skip_13f: bool = False, max_form4: int = 4) -> dict[str, Any]:
    universe = load_universe(limit=limit)
    sec_sess = get_sec_session()

    ticker_gurus: dict[str, list[dict[str, Any]]] = {}
    if not skip_13f:
        _, ticker_gurus = fetch_superinvestors_13f(universe, sec_sess)

    sec_cik_map = load_sec_ticker_to_cik_map(sec_sess)
    equities = [u for u in universe if u["type"] == "Equity"]
    results: dict[str, Any] = {}

    for idx, item in enumerate(equities, start=1):
        sym = item["ticker"]
        cik = resolve_cik(sym, item.get("cik"), sec_cik_map)
        if not cik:
            print(f"[SEC XBRL/Form4 {idx:02d}/{len(equities)}] {sym}: CIK not found in SEC registry (skipped).")
            continue
        print(f"[SEC XBRL/Form4 {idx:02d}/{len(equities)}] {sym} (CIK {cik})...")
        try:
            r = sec_sess.get(f"https://data.sec.gov/api/xbrl/companyfacts/CIK{cik}.json", timeout=25)
            financials = parse_company_financials(r.json(), ticker=sym) if r.status_code == 200 else {"annual": [], "quarterly": []}
            ir_filings, insiders = fetch_ir_and_insiders(cik, sec_sess, max_form4=max_form4)
            results[sym] = {
                "ticker": sym,
                "cik": cik,
                "financials": financials,
                "ir_filings": ir_filings,
                "insiders": insiders,
                "superinvestors": ticker_gurus.get(sym, []),
                "updated_at": utc_now_iso(),
            }
        except Exception as exc:
            print(f"  [WARN] SEC failed for {sym}: {exc}")

    payload = {
        "generated_at": utc_now_iso(),
        "count": len(results),
        "tickers": results,
    }
    save_json(SEC_OUT_FILE, payload)
    print(f"[SEC] Saved {len(results)} equity dossiers to {SEC_OUT_FILE}")
    return payload


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--limit", type=int, default=None)
    parser.add_argument("--skip-13f", action="store_true")
    parser.add_argument("--max-form4", type=int, default=4)
    args = parser.parse_args()
    run_sec_fundamentals(limit=args.limit, skip_13f=args.skip_13f, max_form4=args.max_form4)
