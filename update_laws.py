#!/usr/bin/env python3
"""
台灣法規與司法院憲法解釋/憲判字 自動抓取與清洗腳本
產出目錄：data/
  - core_laws.json        核心 15 部法典
  - interpretations.json  歷年大法官解釋（釋字）與憲法法庭判決（憲判字）
  - law_index.json        全部法規索引（供 App 離線搜尋與按需下載）
  - extra_laws/<pcode>.json  其餘法規獨立小 JSON 檔
  - version.json          本次同步時間戳記、版本雜湊與筆數統計
"""

from __future__ import annotations

import argparse
import concurrent.futures
import gzip
import hashlib
import html as html_lib
import io
import json
import re
import ssl
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import zipfile
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

# ============================================================================
# 常數與設定
# ============================================================================

ROOT_DIR = Path(__file__).resolve().parent
DATA_DIR = ROOT_DIR / "data"
EXTRA_LAWS_DIR = DATA_DIR / "extra_laws"
REASONS_DIR = DATA_DIR / "reasons"

# 官方與開源資料端點
MOJ_LAW_JSON_ZIP_URL = "https://law.moj.gov.tw/api/Ch/Law/json"
MOJ_ORDER_JSON_ZIP_URL = "https://law.moj.gov.tw/api/Ch/Order/json"
LYAPI_BASE_URL = "https://v2.ly.govapi.tw"
CONS_BASE_URL = "https://cons.judicial.gov.tw"
CONS_SHIZI_LIST_URL = f"{CONS_BASE_URL}/judcurrent.aspx?fid=2195"
CONS_XIANPAN_LIST_URL = f"{CONS_BASE_URL}/judcurrentNew1.aspx?fid=38"

# 開源結構化備援鏡像（當司法院網站臨時維護時自動備援）
JYI_ALL_JSON_URL = "https://cdn.jsdelivr.net/gh/kong0107/jyi@gh-pages/json/all.json"
CONS_REPO_API_URL = "https://api.github.com/repos/kong0107/cons.judicial"
CONS_REPO_TREE_URL = "https://api.github.com/repos/kong0107/cons.judicial/git/trees/{branch}?recursive=1"
CONS_REPO_RAW_URL = "https://cdn.jsdelivr.net/gh/kong0107/cons.judicial@{branch}/{path}"

# 核心 15 部法典（含官方全稱與常見簡稱對應）
CORE_LAW_SPECS: list[tuple[str, list[str]]] = [
    ("中華民國憲法", ["中華民國憲法"]),
    ("憲法增修條文", ["中華民國憲法增修條文", "憲法增修條文"]),
    ("民法", ["民法"]),
    ("民事訴訟法", ["民事訴訟法"]),
    ("刑法", ["中華民國刑法", "刑法"]),
    ("刑事訴訟法", ["刑事訴訟法"]),
    ("公司法", ["公司法"]),
    ("票據法", ["票據法"]),
    ("保險法", ["保險法"]),
    ("行政程序法", ["行政程序法"]),
    ("行政訴訟法", ["行政訴訟法"]),
    ("行政罰法", ["行政罰法"]),
    ("行政執行法", ["行政執行法"]),
    ("訴願法", ["訴願法"]),
    ("國家賠償法", ["國家賠償法"]),
]

TZ_TAIPEI = timezone(timedelta(hours=8))
USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36"
)


# ============================================================================
# 網路與編碼工具
# ============================================================================

def build_ssl_context() -> ssl.SSLContext:
    """建立啟用完整憑證鏈驗證、但相容台灣政府憑證機構（略過 STRICT SKI 檢查）的 SSL Context。"""
    ctx = ssl.create_default_context()
    if hasattr(ssl, "VERIFY_X509_STRICT"):
        ctx.verify_flags &= ~ssl.VERIFY_X509_STRICT
    return ctx


SSL_CTX = build_ssl_context()


def http_get(url: str, timeout: int = 30, retries: int = 3) -> bytes:
    """帶重試與 gzip 解壓的 HTTP GET。"""
    headers = {
        "User-Agent": USER_AGENT,
        "Accept": "text/html,application/json,application/octet-stream,*/*",
        "Accept-Encoding": "gzip, deflate",
    }
    last_err: Exception | None = None
    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, headers=headers)
            with urllib.request.urlopen(req, timeout=timeout, context=SSL_CTX) as resp:
                raw = resp.read()
                enc = (resp.headers.get("Content-Encoding") or "").lower()
                if "gzip" in enc:
                    raw = gzip.decompress(raw)
                return raw
        except Exception as exc:
            last_err = exc
            if attempt < retries - 1:
                time.sleep(1.5 * (attempt + 1))
    raise RuntimeError(f"無法下載 {url}: {last_err}")


def http_get_text(url: str, timeout: int = 30, retries: int = 3) -> str:
    raw = http_get(url, timeout=timeout, retries=retries)
    return raw.decode("utf-8-sig", errors="replace")


def is_cons_maintenance(html_text: str) -> bool:
    """偵測司法院網站是否回傳臨時停機維護頁。"""
    decoded = html_lib.unescape(html_text)
    return "臨時停機公告" in decoded or "臨時維護作業" in decoded


# ============================================================================
# 日期與文字清洗工具
# ============================================================================

def format_yyyymmdd(raw_date: str) -> str:
    s = (raw_date or "").strip()
    if re.fullmatch(r"\d{8}", s):
        return f"{s[:4]}-{s[4:6]}-{s[6:8]}"
    return s


def roc_date_to_iso(raw_date: str) -> str:
    """將 '111年05月27日' 或 '中華民國 109年05月29日 ...' 轉為 'YYYY-MM-DD'。"""
    s = html_lib.unescape(raw_date or "")
    if re.fullmatch(r"\d{4}-\d{2}-\d{2}", s.strip()):
        return s.strip()
    m = re.search(r"(\d{2,3})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日", s)
    if m:
        year = int(m.group(1)) + 1911
        month = int(m.group(2))
        day = int(m.group(3))
        return f"{year:04d}-{month:02d}-{day:02d}"
    return s.strip()


def clean_text(text: str) -> str:
    if not text:
        return ""
    t = text.replace("\r\n", "\n").replace("\r", "\n")
    lines = [line.rstrip() for line in t.split("\n")]
    # 移除連續過多空白行
    cleaned: list[str] = []
    blank_count = 0
    for line in lines:
        if not line.strip():
            blank_count += 1
            if blank_count <= 1:
                cleaned.append("")
        else:
            blank_count = 0
            cleaned.append(line)
    return "\n".join(cleaned).strip()


def summarize_reasoning(text: str, max_chars: int = 1000) -> str:
    """產出乾淨、可直接閱讀的理由書摘要（保留完整句點結尾）。"""
    t = clean_text(text)
    if not t:
        return ""
    # 壓縮全形空白前綴，讓摘要在手機端更緊湊易讀
    paragraphs = [re.sub(r"^[\u3000\s]+", "", p).strip() for p in t.split("\n") if p.strip()]
    joined = "\n".join(paragraphs)
    if len(joined) <= max_chars:
        return joined
    cut = joined[:max_chars]
    # 盡量截在句號或換行處
    last_period = max(cut.rfind("。"), cut.rfind("\n"))
    if last_period >= max_chars // 2:
        cut = cut[: last_period + 1]
    return cut.rstrip() + "……"


def strip_html_tags(fragment: str) -> str:
    s = re.sub(r"<br\s*/?>", "\n", fragment, flags=re.I)
    s = re.sub(r"</(?:p|li|div|tr|h\d)>", "\n", s, flags=re.I)
    s = re.sub(r"<[^>]+>", "", s)
    return clean_text(html_lib.unescape(s))


# ============================================================================
# 第一部分：全國法規資料庫（ChLaw.json）下載與拆分
# ============================================================================

def extract_pcode(law_url: str, fallback_idx: int) -> str:
    m = re.search(r"pcode=([A-Za-z0-9]+)", law_url or "", re.I)
    if m:
        return m.group(1).upper()
    return f"LAW_{fallback_idx:05d}"


def normalize_law(raw_law: dict[str, Any], idx: int) -> dict[str, Any]:
    url = (raw_law.get("LawURL") or "").strip()
    pcode = extract_pcode(url, idx)
    articles: list[dict[str, str]] = []
    for item in raw_law.get("LawArticles") or []:
        atype = (item.get("ArticleType") or "A").strip()
        ano = (item.get("ArticleNo") or "").strip()
        acontent = clean_text(item.get("ArticleContent") or "")
        if atype == "C":
            acontent = re.sub(r"^[\u3000\s]+", "", acontent)
        articles.append(
            {
                "type": atype,
                "no": ano,
                "content": acontent,
            }
        )

    abandon_note = (raw_law.get("LawAbandonNote") or "").strip()
    return {
        "pcode": pcode,
        "name": (raw_law.get("LawName") or "").strip(),
        "level": (raw_law.get("LawLevel") or "").strip(),
        "category": (raw_law.get("LawCategory") or "").strip(),
        "modified_date": format_yyyymmdd(raw_law.get("LawModifiedDate") or ""),
        "effective_date": format_yyyymmdd(raw_law.get("LawEffectiveDate") or ""),
        "effective_note": (raw_law.get("LawEffectiveNote") or "").strip(),
        "abandoned": bool(abandon_note),
        "abandon_note": abandon_note,
        "url": url,
        "foreword": clean_text(raw_law.get("LawForeword") or ""),
        "articles": articles,
    }


def _download_moj_zip_laws(url: str) -> tuple[str, list[dict[str, Any]]]:
    zip_bytes = http_get(url, timeout=90, retries=3)
    with zipfile.ZipFile(io.BytesIO(zip_bytes)) as zf:
        json_name = next((n for n in zf.namelist() if n.lower().endswith(".json")), None)
        if not json_name:
            raise RuntimeError(f"ZIP 檔中找不到 JSON 檔：{zf.namelist()}")
        raw_json = zf.read(json_name).decode("utf-8-sig")
    payload = json.loads(raw_json)
    return (payload.get("UpdateDate") or "").strip(), (payload.get("Laws") or [])


def fetch_and_process_laws(now_iso: str) -> dict[str, Any]:
    print("[1/3] 正在從全國法規資料庫下載最新法律 (ChLaw.json) 與法規命令／施行細則 (ChOrder.json)...")
    law_update_date, raw_statutes = _download_moj_zip_laws(MOJ_LAW_JSON_ZIP_URL)
    order_update_date, raw_orders = _download_moj_zip_laws(MOJ_ORDER_JSON_ZIP_URL)
    source_update_date = law_update_date or order_update_date

    # 合併法律與命令（含施行細則、辦法、規則等），依 pcode 去重（法律優先）
    seen_pcodes: set[str] = set()
    normalized_laws: list[dict[str, Any]] = []
    for i, law in enumerate([*raw_statutes, *raw_orders], start=1):
        norm = normalize_law(law, i)
        if norm["pcode"] in seen_pcodes:
            continue
        seen_pcodes.add(norm["pcode"])
        normalized_laws.append(norm)

    # 依名稱建立索引以精準匹配核心 15 部法典（若有同名則優先採現行未廢止版本）
    by_name: dict[str, dict[str, Any]] = {}
    for law in normalized_laws:
        prev = by_name.get(law["name"])
        if prev is None or (prev["abandoned"] and not law["abandoned"]):
            by_name[law["name"]] = law
    core_laws: list[dict[str, Any]] = []
    core_pcodes: set[str] = set()

    for canonical, aliases in CORE_LAW_SPECS:
        matched = next((by_name[a] for a in aliases if a in by_name), None)
        if not matched:
            raise RuntimeError(f"找不到核心法典：{canonical}（嘗試比對：{aliases}）")
        core_laws.append(matched)
        core_pcodes.add(matched["pcode"])

    extra_laws = [law for law in normalized_laws if law["pcode"] not in core_pcodes]

    # 寫入 core_laws.json
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    EXTRA_LAWS_DIR.mkdir(parents=True, exist_ok=True)

    core_doc = {
        "updated_at": now_iso,
        "source_update_date": source_update_date,
        "count": len(core_laws),
        "laws": core_laws,
    }
    (DATA_DIR / "core_laws.json").write_text(
        json.dumps(core_doc, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )

    # 寫入 extra_laws/*.json（並清除已不存在的舊檔）
    expected_extra_files: set[str] = set()
    for law in extra_laws:
        fname = f"{law['pcode']}.json"
        expected_extra_files.add(fname)
        (EXTRA_LAWS_DIR / fname).write_text(
            json.dumps(law, ensure_ascii=False, separators=(",", ":")),
            encoding="utf-8",
        )

    for old_file in EXTRA_LAWS_DIR.glob("*.json"):
        if old_file.name not in expected_extra_files:
            old_file.unlink()

    # 寫入 law_index.json
    index_items: list[dict[str, Any]] = []
    for law in normalized_laws:
        is_core = law["pcode"] in core_pcodes
        article_only_count = sum(1 for a in law["articles"] if a["type"] == "A")
        index_items.append(
            {
                "pcode": law["pcode"],
                "name": law["name"],
                "level": law["level"],
                "category": law["category"],
                "modified_date": law["modified_date"],
                "abandoned": law["abandoned"],
                "article_count": article_only_count,
                "is_core": is_core,
                "file": "core_laws.json" if is_core else f"extra_laws/{law['pcode']}.json",
            }
        )

    law_index_doc = {
        "updated_at": now_iso,
        "source_update_date": source_update_date,
        "total_count": len(normalized_laws),
        "active_count": sum(1 for l in normalized_laws if not l["abandoned"]),
        "abandoned_count": sum(1 for l in normalized_laws if l["abandoned"]),
        "core_count": len(core_laws),
        "extra_count": len(extra_laws),
        "laws": index_items,
    }
    (DATA_DIR / "law_index.json").write_text(
        json.dumps(law_index_doc, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )

    print(
        f"    完成法規處理：總計 {len(normalized_laws)} 部"
        f"（現行 {law_index_doc['active_count']} 部、已廢止 {law_index_doc['abandoned_count']} 部；"
        f"核心 {len(core_laws)} 部、按需冷門 {len(extra_laws)} 部）"
    )
    return {
        "source_update_date": source_update_date,
        "total_laws": len(normalized_laws),
        "active_laws": law_index_doc["active_count"],
        "abandoned_laws": law_index_doc["abandoned_count"],
        "core_laws": len(core_laws),
        "extra_laws": len(extra_laws),
    }


# ============================================================================
# 第二部分：司法院大法官解釋（釋字）與憲法法庭判決（憲判字）
# ============================================================================

def parse_cons_docdata_html(html_text: str, doc_type: str, doc_url: str) -> dict[str, Any] | None:
    """解析司法院憲法法庭網站 docdata.aspx 頁面（支援釋字 fid=100 與憲判字 fid=38）。"""
    if is_cons_maintenance(html_text):
        return None

    m = re.search(r'<div class="lawList"[^>]*>(.*?)<div class="lawFileList', html_text, re.S)
    block = m.group(1) if m else html_text
    pairs = re.findall(
        r'<li[^>]*class="title"[^>]*>(.*?)</li>\s*<li[^>]*class="text"[^>]*>(.*?)</li>',
        block,
        re.S,
    )
    fields: dict[str, str] = {}
    for raw_k, raw_v in pairs:
        k = strip_html_tags(raw_k)
        # 對 <ul class="paragraphs"> 保留各段落換行
        if 'class="paragraphs"' in raw_v:
            paras = re.findall(r"<pre[^>]*>(.*?)</pre>", raw_v, re.S)
            if paras:
                v = "\n".join(clean_text(html_lib.unescape(re.sub(r"<[^>]+>", "", p))) for p in paras)
            else:
                v = strip_html_tags(raw_v)
        else:
            v = strip_html_tags(raw_v)
        fields[k] = v

    if doc_type == "釋字":
        raw_case = fields.get("解釋字號", "")
        if not raw_case:
            return None
        title_match = re.search(r"【([^】]+)】", raw_case)
        title = title_match.group(1).strip() if title_match else ""
        case_no = re.sub(r"【[^】]+】", "", raw_case).strip()
        date_str = roc_date_to_iso(fields.get("解釋公布院令", "") or fields.get("發布日期", ""))
        issue = fields.get("解釋爭點", "")
        holding = fields.get("解釋文", "")
        reasoning = fields.get("理由書", "")
        num_match = re.search(r"釋字第\s*(\d+)\s*號", case_no)
        sort_key = (0, int(num_match.group(1)) if num_match else 0, 0)
        return {
            "id": case_no,
            "type": "釋字",
            "case_no": case_no,
            "title": title,
            "date": date_str,
            "issue": issue,
            "holding": holding,
            "reasoning_summary": summarize_reasoning(reasoning),
            "url": doc_url,
            "_sort": sort_key,
        }

    # 憲判字
    raw_case = fields.get("判決字號", "")
    if not raw_case:
        return None
    title_match = re.search(r"【([^】]+)】", raw_case)
    title = title_match.group(1).strip() if title_match else ""
    case_no = re.sub(r"【[^】]+】", "", raw_case).strip()
    date_str = roc_date_to_iso(fields.get("判決日期", ""))
    issue = fields.get("案由", "") or fields.get("爭點", "")
    holding = fields.get("主文", "")
    reasoning = fields.get("理由", "")
    m_no = re.search(r"(\d+)\s*年憲判字第\s*(\d+)\s*號", case_no)
    sort_key = (1, int(m_no.group(1)) if m_no else 0, int(m_no.group(2)) if m_no else 0)
    return {
        "id": case_no,
        "type": "憲判字",
        "case_no": case_no,
        "title": title,
        "date": date_str,
        "issue": issue,
        "holding": holding,
        "reasoning_summary": summarize_reasoning(reasoning),
        "url": doc_url,
        "_sort": sort_key,
    }


def fetch_cons_official_ids(list_url: str, fid: str) -> list[str]:
    """取得司法院官網清單頁上的所有 docdata id。"""
    first_html = http_get_text(list_url, timeout=30, retries=2)
    if is_cons_maintenance(first_html):
        raise RuntimeError("司法院憲法法庭網站目前為臨時停機維護狀態")

    ids = re.findall(rf"docdata\.aspx\?fid={fid}&(?:amp;)?id=(\d+)", first_html)
    # 檢查分頁以防超過清單預設上限
    pages = [int(p) for p in re.findall(r"[?&]page=(\d+)", first_html)]
    max_page = max(pages) if pages else 1
    unique_ids = list(dict.fromkeys(ids))

    # 若首頁已含完整快選編號（如 813 筆釋字），就無需重複抓完 41 頁；僅對憲判字再掃分頁確保最新判決不遺漏
    if fid == "38" and max_page > 1:
        for p in range(2, max_page + 1):
            sep = "&" if "?" in list_url else "?"
            page_html = http_get_text(f"{list_url}{sep}page={p}", timeout=30, retries=2)
            for doc_id in re.findall(rf"docdata\.aspx\?fid={fid}&(?:amp;)?id=(\d+)", page_html):
                if doc_id not in unique_ids:
                    unique_ids.append(doc_id)
    return unique_ids


def fetch_shizi_from_fallback() -> list[dict[str, Any]]:
    print("    -> 改用開放資料備援鏡像 (kong0107/jyi) 載入全數釋字...")
    raw = http_get_text(JYI_ALL_JSON_URL, timeout=45, retries=3)
    items = json.loads(raw)
    results: list[dict[str, Any]] = []
    for item in items:
        if not item or not item.get("number"):
            continue
        num = int(item["number"])
        case_no = f"釋字第{num}號"
        results.append(
            {
                "id": case_no,
                "type": "釋字",
                "case_no": case_no,
                "title": (item.get("title") or "").strip(),
                "date": (item.get("date") or "").strip(),
                "issue": clean_text(item.get("issue") or ""),
                "holding": clean_text(item.get("holding") or ""),
                "reasoning_summary": summarize_reasoning(item.get("reasoning") or ""),
                "url": f"{CONS_BASE_URL}/judcurrent.aspx?fid=2195",
                "_sort": (0, num, 0),
            }
        )
    return results


def fetch_xianpan_from_fallback() -> list[dict[str, Any]]:
    print("    -> 改用開放資料備援鏡像 (kong0107/cons.judicial) 載入憲判字...")
    repo_info = json.loads(http_get_text(CONS_REPO_API_URL, timeout=20, retries=3))
    branch = repo_info.get("default_branch") or "gh-pages"
    tree = json.loads(http_get_text(CONS_REPO_TREE_URL.format(branch=branch), timeout=30, retries=3))
    paths = [
        t["path"]
        for t in tree.get("tree", [])
        if "/憲判/" in t["path"] and t["path"].endswith(".json")
    ]

    def load_one(path: str) -> dict[str, Any]:
        encoded_path = urllib.parse.quote(path, safe="/")
        url = CONS_REPO_RAW_URL.format(branch=branch, path=encoded_path)
        doc = json.loads(http_get_text(url, timeout=20, retries=3))
        case_no = (doc.get("判決字號") or "").strip()
        raw_holding = doc.get("主文")
        holding = "\n".join(raw_holding) if isinstance(raw_holding, list) else str(raw_holding or "")
        raw_reason = doc.get("理由")
        reasoning = "\n".join(raw_reason) if isinstance(raw_reason, list) else str(raw_reason or "")
        raw_issue = doc.get("案由")
        issue = "\n".join(raw_issue) if isinstance(raw_issue, list) else str(raw_issue or "")
        m_no = re.search(r"(\d+)\s*年憲判字第\s*(\d+)\s*號", case_no)
        sort_key = (1, int(m_no.group(1)) if m_no else 0, int(m_no.group(2)) if m_no else 0)
        doc_id = (doc.get("id") or "").strip()
        official_url = f"{CONS_BASE_URL}/docdata.aspx?fid=38&id={doc_id}" if doc_id else ""
        return {
            "id": case_no,
            "type": "憲判字",
            "case_no": case_no,
            "title": (doc.get("標題") or "").strip(),
            "date": (doc.get("判決日期") or "").strip(),
            "issue": clean_text(issue),
            "holding": clean_text(holding),
            "reasoning_summary": summarize_reasoning(reasoning),
            "url": official_url,
            "_sort": sort_key,
        }

    results: list[dict[str, Any]] = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=10) as pool:
        for res in pool.map(load_one, paths):
            results.append(res)
    return results


def fetch_official_docs_parallel(doc_ids: list[str], fid: str, doc_type: str) -> list[dict[str, Any]]:
    def fetch_one(doc_id: str) -> dict[str, Any] | None:
        url = f"{CONS_BASE_URL}/docdata.aspx?fid={fid}&id={doc_id}"
        page_html = http_get_text(url, timeout=25, retries=3)
        parsed = parse_cons_docdata_html(page_html, doc_type, url)
        if parsed is None:
            raise RuntimeError(f"{url} 回傳維護頁或無法解析")
        return parsed

    results: list[dict[str, Any]] = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        for item in pool.map(fetch_one, doc_ids):
            if item:
                results.append(item)
    return results


def load_existing_interpretations() -> tuple[dict[str, dict[str, Any]], dict[str, dict[str, Any]]]:
    path = DATA_DIR / "interpretations.json"
    if not path.exists():
        return {}, {}
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        by_id: dict[str, dict[str, Any]] = {}
        by_url: dict[str, dict[str, Any]] = {}
        for item in data.get("items") or []:
            if item.get("id"):
                by_id[item["id"]] = item
            if item.get("url"):
                by_url[item["url"]] = item
        return by_id, by_url
    except Exception:
        return {}, {}


def fetch_and_process_interpretations(now_iso: str, full_refresh: bool = False) -> dict[str, Any]:
    print("[2/3] 正在抓取司法院大法官解釋（釋字）與憲法法庭判決（憲判字）...")
    existing_by_id, existing_by_url = ({}, {}) if full_refresh else load_existing_interpretations()

    shizi_source = "cons.judicial.gov.tw"
    xianpan_source = "cons.judicial.gov.tw"

    # --- A. 釋字 (1~813 號) ---
    existing_shizi = [v for v in existing_by_id.values() if v.get("type") == "釋字"]
    if len(existing_shizi) >= 813 and not full_refresh:
        print(f"    釋字已有完整快取（{len(existing_shizi)} 筆），直接沿用並檢查新憲判字...")
        shizi_items = []
        for item in existing_shizi:
            m = re.search(r"釋字第\s*(\d+)\s*號", item.get("case_no", ""))
            item_copy = dict(item)
            item_copy["_sort"] = (0, int(m.group(1)) if m else 0, 0)
            shizi_items.append(item_copy)
        shizi_source = "local-cache"
    else:
        try:
            shizi_ids = fetch_cons_official_ids(CONS_SHIZI_LIST_URL, "100")
            print(f"    官方網站列出 {len(shizi_ids)} 筆釋字，開始並行抓取...")
            shizi_items = fetch_official_docs_parallel(shizi_ids, "100", "釋字")
        except Exception as exc:
            print(f"    司法院釋字官網暫無法存取（{exc}）")
            shizi_items = fetch_shizi_from_fallback()
            shizi_source = "kong0107/jyi (mirror)"

    # --- B. 憲判字 (111年起) ---
    try:
        xianpan_ids = fetch_cons_official_ids(CONS_XIANPAN_LIST_URL, "38")
        print(f"    官方網站列出 {len(xianpan_ids)} 筆憲判字，開始檢查與同步...")
        to_fetch: list[str] = []
        cached_xianpan: list[dict[str, Any]] = []
        for doc_id in xianpan_ids:
            u = f"{CONS_BASE_URL}/docdata.aspx?fid=38&id={doc_id}"
            if u in existing_by_url and not full_refresh:
                item_copy = dict(existing_by_url[u])
                m_no = re.search(r"(\d+)\s*年憲判字第\s*(\d+)\s*號", item_copy.get("case_no", ""))
                item_copy["_sort"] = (1, int(m_no.group(1)) if m_no else 0, int(m_no.group(2)) if m_no else 0)
                cached_xianpan.append(item_copy)
            else:
                to_fetch.append(doc_id)

        fetched_xianpan = fetch_official_docs_parallel(to_fetch, "38", "憲判字") if to_fetch else []
        xianpan_items = cached_xianpan + fetched_xianpan
    except Exception as exc:
        print(f"    司法院憲判字官網暫無法存取（{exc}）")
        xianpan_items = fetch_xianpan_from_fallback()
        xianpan_source = "kong0107/cons.judicial (mirror)"

    # 合併與排序（新制憲判字在前或依時間/號數排序；此處依 釋字 1..813 -> 憲判字 111..最新 排序）
    all_items = shizi_items + xianpan_items
    all_items.sort(key=lambda x: x.get("_sort", (9, 0, 0)))
    for item in all_items:
        item.pop("_sort", None)

    interp_doc = {
        "updated_at": now_iso,
        "total_count": len(all_items),
        "shizi_count": len(shizi_items),
        "xianpan_count": len(xianpan_items),
        "sources": {
            "shizi": shizi_source,
            "xianpan": xianpan_source,
        },
        "items": all_items,
    }
    (DATA_DIR / "interpretations.json").write_text(
        json.dumps(interp_doc, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )

    print(f"    完成憲法解釋處理：釋字 {len(shizi_items)} 筆、憲判字 {len(xianpan_items)} 筆（共 {len(all_items)} 筆）")
    return {
        "shizi_count": len(shizi_items),
        "xianpan_count": len(xianpan_items),
        "total_interpretations": len(all_items),
        "shizi_source": shizi_source,
        "xianpan_source": xianpan_source,
    }


# ============================================================================
# 第三部分：立法院法條立法／修法理由（LYAPI v2）按法典拆檔抓取
# ============================================================================

PRIORITY_REASON_LAW_NAMES: list[str] = [
    "中華民國憲法",
    "中華民國憲法增修條文",
    "民法",
    "民事訴訟法",
    "中華民國刑法",
    "刑事訴訟法",
    "公司法",
    "票據法",
    "保險法",
    "行政程序法",
    "行政訴訟法",
    "行政罰法",
    "行政執行法",
    "訴願法",
    "國家賠償法",
    "憲法訴訟法",
    "強制執行法",
    "勞動基準法",
    "消費者保護法",
    "家事事件法",
    "少年事件處理法",
    "著作權法",
    "商標法",
    "專利法",
    "個人資料保護法",
    "公平交易法",
    "證券交易法",
    "海商法",
    "土地法",
    "法院組織法",
    "涉外民事法律適用法",
    "公職人員選舉罷免法",
    "集會遊行法",
    "國家安全法",
    "道路交通管理處罰條例",
    "毒品危害防制條例",
    "貪污治罪條例",
    "家庭暴力防治法",
    "性別平等工作法",
    "破產法",
    "仲裁法",
    "公證法",
    "提存法",
    "政府採購法",
    "稅捐稽徵法",
    "所得稅法",
    "民法總則施行法",
    "民法債編施行法",
    "民法物權編施行法",
    "民法親屬編施行法",
    "民法繼承編施行法",
    "中華民國刑法施行法",
    "民事訴訟法施行法",
    "刑事訴訟法施行法",
    "行政訴訟法施行法",
]

_CN_DIGITS = {"零": 0, "〇": 0, "一": 1, "二": 2, "兩": 2, "三": 3, "四": 4, "五": 5, "六": 6, "七": 7, "八": 8, "九": 9}
_CN_UNITS = {"十": 10, "百": 100, "千": 1000}


def cn_to_int(raw: str) -> int | None:
    s = (raw or "").strip().translate(str.maketrans("０１２３４５６７８９", "0123456789"))
    s = s.replace("廿", "二十").replace("卅", "三十")
    if not s:
        return None
    if s.isdigit():
        return int(s)
    if all((c in _CN_DIGITS or c.isdigit()) for c in s):
        mapped = "".join(str(_CN_DIGITS[c]) if c in _CN_DIGITS else c for c in s)
        val = int(mapped)
        return val if val > 0 else None
    total = 0
    curr = 0
    for ch in s:
        if ch in _CN_DIGITS:
            curr = _CN_DIGITS[ch]
        elif ch in _CN_UNITS:
            unit = _CN_UNITS[ch]
            total += (1 if curr == 0 else curr) * unit
            curr = 0
        else:
            return None
    total += curr
    return total if total > 0 else None


def normalize_ly_article_no(raw_no: str) -> str | None:
    """將立法院條號（如 '第一百九十一條之二'、'第一條'）正規化為 '第 191-2 條'。"""
    s = re.sub(r"\s+", "", raw_no or "")
    m = re.fullmatch(
        r"第([0-9０-９一二三四五六七八九十百千零〇廿卅]+)(?:(?:之|-|－)([0-9０-９一二三四五六七八九十零〇]+))?條(?:之([0-9０-９一二三四五六七八九十零〇]+))?",
        s,
    )
    if not m:
        return None
    main_n = cn_to_int(m.group(1))
    if not main_n:
        return None
    sub_raw = m.group(2) or m.group(3)
    if sub_raw:
        sub_n = cn_to_int(sub_raw)
        if not sub_n:
            return None
        return f"第 {main_n}-{sub_n} 條"
    return f"第 {main_n} 條"


def clean_reason_text(raw: str) -> str:
    if not raw:
        return ""
    lines = [re.sub(r"^[\u3000\s]+", "", ln).rstrip() for ln in raw.replace("\r\n", "\n").replace("\r", "\n").split("\n")]
    out = [ln for ln in lines if ln.strip()]
    return "\n".join(out).strip()


def _parse_version_tracking(tracking: str) -> tuple[str, str]:
    m = re.search(r"(\d{4}-\d{2}-\d{2})-([^\s:]+)", tracking or "")
    if m:
        return m.group(1), m.group(2)
    return "", ""


def _fetch_lyapi_law_reasons(pcode: str, name: str, ly_law_id: str, now_iso: str) -> dict[str, Any] | None:
    articles_map: dict[str, dict[str, str]] = {}
    page = 1
    while True:
        qs = urllib.parse.urlencode({"法律編號": ly_law_id, "現行版": "現行", "limit": 500, "page": page})
        url = f"{LYAPI_BASE_URL}/law_contents?{qs}"
        time.sleep(0.45)
        payload = json.loads(http_get_text(url, timeout=25, retries=4))
        items = payload.get("lawcontents") or []
        for item in items:
            raw_no = item.get("條號") or ""
            reason = clean_reason_text(item.get("立法理由") or "")
            if not raw_no or not reason:
                continue
            norm_no = normalize_ly_article_no(raw_no)
            if not norm_no:
                continue
            date_str, action_str = _parse_version_tracking(item.get("版本追蹤") or item.get("版本編號") or "")
            articles_map[norm_no] = {
                "date": date_str,
                "action": action_str,
                "reason": reason,
            }
        total_page = int(payload.get("total_page") or 1)
        if page >= total_page or not items:
            break
        page += 1

    if not articles_map:
        return None
    return {
        "pcode": pcode,
        "name": name,
        "ly_law_id": ly_law_id,
        "updated_at": now_iso,
        "count": len(articles_map),
        "articles": articles_map,
    }


def fetch_and_process_legislative_reasons(now_iso: str, full_refresh: bool = False) -> dict[str, Any]:
    print("[2.5/4] 正在從立法院開放資料 API (LYAPI v2) 同步核心與常用法典立法理由...")
    law_index_path = DATA_DIR / "law_index.json"
    if not law_index_path.exists():
        raise RuntimeError("找不到 data/law_index.json，請先執行法規同步")
    index_laws = json.loads(law_index_path.read_text(encoding="utf-8")).get("laws") or []
    by_name: dict[str, dict[str, Any]] = {}
    for item in index_laws:
        prev = by_name.get(item["name"])
        if prev is None or (prev.get("abandoned") and not item.get("abandoned")):
            by_name[item["name"]] = item

    # 建立 立法院 法律名稱 -> 法律編號 對應表
    ly_name_to_id: dict[str, str] = {}
    page = 1
    while True:
        qs = urllib.parse.urlencode({"類別": "母法", "limit": 500, "page": page})
        time.sleep(0.35)
        payload = json.loads(http_get_text(f"{LYAPI_BASE_URL}/laws?{qs}", timeout=25, retries=4))
        laws = payload.get("laws") or []
        for entry in laws:
            lname = (entry.get("名稱") or "").strip()
            lid = (entry.get("法律編號") or "").strip()
            status = (entry.get("法律狀態") or "").strip()
            if lname and lid and (lname not in ly_name_to_id or status == "現行"):
                ly_name_to_id[lname] = lid
        if page >= int(payload.get("total_page") or 1) or not laws:
            break
        page += 1

    targets: list[tuple[str, str, str]] = []
    for cname in PRIORITY_REASON_LAW_NAMES:
        meta = by_name.get(cname)
        lid = ly_name_to_id.get(cname)
        if meta and lid:
            targets.append((meta["pcode"], cname, lid))

    REASONS_DIR.mkdir(parents=True, exist_ok=True)
    reasons_index: dict[str, dict[str, Any]] = {}
    total_articles = 0

    for pcode, cname, lid in targets:
        cache_file = REASONS_DIR / f"{pcode}.json"
        doc = None
        if not full_refresh and cache_file.exists():
            try:
                cached = json.loads(cache_file.read_text(encoding="utf-8"))
                if cached.get("count", 0) > 0:
                    doc = cached
            except Exception:
                doc = None
        if doc is None:
            try:
                doc = _fetch_lyapi_law_reasons(pcode, cname, lid, now_iso)
                if doc:
                    cache_file.write_text(
                        json.dumps(doc, ensure_ascii=False, separators=(",", ":")),
                        encoding="utf-8",
                    )
            except Exception as exc:
                print(f"    [略過] {cname} 立法理由抓取失敗：{exc}")
                continue
        if not doc:
            continue
        reasons_index[pcode] = {
            "name": doc["name"],
            "ly_law_id": doc["ly_law_id"],
            "count": doc["count"],
        }
        total_articles += doc["count"]

    index_doc = {
        "updated_at": now_iso,
        "law_count": len(reasons_index),
        "article_count": total_articles,
        "laws": reasons_index,
    }
    (REASONS_DIR / "index.json").write_text(
        json.dumps(index_doc, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    print(f"    完成立法理由處理：共 {len(reasons_index)} 部法典、{total_articles} 條逐條立法／修法理由")
    return {
        "reasons_laws": len(reasons_index),
        "reasons_articles": total_articles,
    }


# ============================================================================
# 第四部分：產出 version.json
# ============================================================================

def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def current_version_string() -> str:
    """讀取既有版本號（如 26.4.1），不遞增。"""
    ver_path = DATA_DIR / "version.json"
    if ver_path.exists():
        try:
            prev = json.loads(ver_path.read_text(encoding="utf-8"))
            prev_ver = str(prev.get("version") or "").strip().lstrip("vV")
            if prev_ver:
                return prev_ver
        except Exception:
            pass
    return "26.4.1"


def next_version_string() -> str:
    """讀取既有版本號（如 26.1.4）並將最後一位遞增為 26.1.5。"""
    ver_path = DATA_DIR / "version.json"
    if ver_path.exists():
        try:
            prev = json.loads(ver_path.read_text(encoding="utf-8"))
            prev_ver = str(prev.get("version") or "").strip().lstrip("vV")
            m = re.fullmatch(r"(\d+\.\d+)\.(\d+)", prev_ver)
            if m:
                return f"{m.group(1)}.{int(m.group(2)) + 1}"
        except Exception:
            pass
    return "26.4.1"


def write_version_file(
    now_dt: datetime,
    law_stats: dict[str, Any],
    interp_stats: dict[str, Any],
    reason_stats: dict[str, Any] | None = None,
    version_override: str | None = None,
    keep_version: bool = False,
) -> None:
    print("[4/4] 正在寫入版本與中繼資訊 (version.json)...")
    now_utc = now_dt.astimezone(timezone.utc)
    now_tpe = now_dt.astimezone(TZ_TAIPEI)
    rstats = reason_stats or {"reasons_laws": 0, "reasons_articles": 0}

    if version_override:
        resolved_version = version_override.lstrip("vV")
    elif keep_version:
        resolved_version = current_version_string()
    else:
        resolved_version = next_version_string()

    version_doc = {
        "version": resolved_version,
        "updated_at_utc": now_utc.isoformat().replace("+00:00", "Z"),
        "updated_at_taipei": now_tpe.isoformat(),
        "law_dataset_update_date": law_stats["source_update_date"],
        "counts": {
            "total_laws": law_stats["total_laws"],
            "active_laws": law_stats["active_laws"],
            "abandoned_laws": law_stats["abandoned_laws"],
            "core_laws": law_stats["core_laws"],
            "extra_laws": law_stats["extra_laws"],
            "shizi": interp_stats["shizi_count"],
            "xianpan": interp_stats["xianpan_count"],
            "total_interpretations": interp_stats["total_interpretations"],
            "reasons_laws": rstats["reasons_laws"],
            "reasons_articles": rstats["reasons_articles"],
        },
        "sources": {
            "laws": MOJ_LAW_JSON_ZIP_URL,
            "orders": MOJ_ORDER_JSON_ZIP_URL,
            "reasons": LYAPI_BASE_URL,
            "shizi": interp_stats["shizi_source"],
            "xianpan": interp_stats["xianpan_source"],
        },
        "checksums": {
            "core_laws.json": sha256_file(DATA_DIR / "core_laws.json"),
            "law_index.json": sha256_file(DATA_DIR / "law_index.json"),
            "interpretations.json": sha256_file(DATA_DIR / "interpretations.json"),
        },
    }
    (DATA_DIR / "version.json").write_text(
        json.dumps(version_doc, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(f"    完成 version.json（版本號：{version_doc['version']}）")


def main() -> int:
    parser = argparse.ArgumentParser(description="同步全國法規資料庫、立法院立法理由與司法院釋字/憲判字")
    parser.add_argument(
        "--full-refresh",
        action="store_true",
        help="忽略本地釋字/憲判字快取，強制重新完整抓取",
    )
    parser.add_argument(
        "--reasons-only",
        action="store_true",
        help="僅同步立法院立法理由並更新 version.json，沿用既有法規與釋字資料",
    )
    parser.add_argument(
        "--set-version",
        default=None,
        help="指定版本號（如 26.4.1），未指定則自動遞增最後一位",
    )
    parser.add_argument(
        "--keep-version",
        action="store_true",
        help="維持目前版本號不變，僅更新法規資料與最後更新時間（供定時排程使用）",
    )
    args = parser.parse_args()

    now_dt = datetime.now(TZ_TAIPEI)
    now_iso = now_dt.isoformat()

    if args.reasons_only:
        prev_ver = json.loads((DATA_DIR / "version.json").read_text(encoding="utf-8"))
        prev_counts = prev_ver.get("counts") or {}
        prev_sources = prev_ver.get("sources") or {}
        law_stats = {
            "source_update_date": prev_ver.get("law_dataset_update_date") or "",
            "total_laws": prev_counts.get("total_laws", 0),
            "active_laws": prev_counts.get("active_laws", 0),
            "abandoned_laws": prev_counts.get("abandoned_laws", 0),
            "core_laws": prev_counts.get("core_laws", 0),
            "extra_laws": prev_counts.get("extra_laws", 0),
        }
        interp_stats = {
            "shizi_count": prev_counts.get("shizi", 0),
            "xianpan_count": prev_counts.get("xianpan", 0),
            "total_interpretations": prev_counts.get("total_interpretations", 0),
            "shizi_source": prev_sources.get("shizi", ""),
            "xianpan_source": prev_sources.get("xianpan", ""),
        }
        reason_stats = fetch_and_process_legislative_reasons(now_iso, full_refresh=args.full_refresh)
    else:
        law_stats = fetch_and_process_laws(now_iso)
        interp_stats = fetch_and_process_interpretations(now_iso, full_refresh=args.full_refresh)
        reason_stats = fetch_and_process_legislative_reasons(now_iso, full_refresh=args.full_refresh)

    write_version_file(
        now_dt,
        law_stats,
        interp_stats,
        reason_stats=reason_stats,
        version_override=args.set_version,
        keep_version=args.keep_version,
    )
    print("全部資料同步完成！")
    return 0


if __name__ == "__main__":
    sys.exit(main())
