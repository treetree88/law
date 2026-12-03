// 法規簡稱解析、條號正規化、快速跳轉分析、法條超連結與 DOM 重點標記引擎
const TwLawParser = (() => {
  const LAW_ALIASES = {
    '憲': '中華民國憲法',
    '憲法': '中華民國憲法',
    '中華民國憲法': '中華民國憲法',
    '憲增': '中華民國憲法增修條文',
    '增修條文': '中華民國憲法增修條文',
    '憲法增修條文': '中華民國憲法增修條文',
    '中華民國憲法增修條文': '中華民國憲法增修條文',
    '民': '民法',
    '民法': '民法',
    '民訴': '民事訴訟法',
    '民訴法': '民事訴訟法',
    '民事訴訟': '民事訴訟法',
    '民事訴訟法': '民事訴訟法',
    '刑': '中華民國刑法',
    '刑法': '中華民國刑法',
    '中華民國刑法': '中華民國刑法',
    '刑訴': '刑事訴訟法',
    '刑訴法': '刑事訴訟法',
    '刑事訴訟': '刑事訴訟法',
    '刑事訴訟法': '刑事訴訟法',
    '公司': '公司法',
    '公司法': '公司法',
    '票據': '票據法',
    '票據法': '票據法',
    '保險': '保險法',
    '保險法': '保險法',
    '行程': '行政程序法',
    '行政程序': '行政程序法',
    '行政程序法': '行政程序法',
    '行訴': '行政訴訟法',
    '行訴法': '行政訴訟法',
    '行政訴訟': '行政訴訟法',
    '行政訴訟法': '行政訴訟法',
    '行罰': '行政罰法',
    '行罰法': '行政罰法',
    '行政罰': '行政罰法',
    '行政罰法': '行政罰法',
    '行執': '行政執行法',
    '行執法': '行政執行法',
    '行政執行': '行政執行法',
    '行政執行法': '行政執行法',
    '訴願': '訴願法',
    '訴願法': '訴願法',
    '國賠': '國家賠償法',
    '國賠法': '國家賠償法',
    '國家賠償': '國家賠償法',
    '國家賠償法': '國家賠償法',
    '憲訴': '憲法訴訟法',
    '憲訴法': '憲法訴訟法',
    '憲法訴訟': '憲法訴訟法',
    '憲法訴訟法': '憲法訴訟法',
    '消保': '消費者保護法',
    '消保法': '消費者保護法',
    '勞基': '勞動基準法',
    '勞基法': '勞動基準法',
    '強執': '強制執行法',
    '強執法': '強制執行法',
    '強制執行': '強制執行法',
    '家事': '家事事件法',
    '家事法': '家事事件法',
    '少事': '少年事件處理法',
    '著作': '著作權法',
    '商標': '商標法',
    '專利': '專利法',
    '個資': '個人資料保護法',
    '個資法': '個人資料保護法',
    '公平': '公平交易法',
    '公平法': '公平交易法',
    '證交': '證券交易法',
    '證交法': '證券交易法',
    '海商': '海商法',
    '土地': '土地法',
    '國籍': '國籍法',
    '貪污': '貪污治罪條例',
    '貪污條例': '貪污治罪條例',
    '毒品': '毒品危害防制條例',
    '毒品條例': '毒品危害防制條例',
    '兒少': '兒童及少年福利與權益保障法',
    '性平': '性別平等工作法',
    '道交': '道路交通管理處罰條例',
    '道交條例': '道路交通管理處罰條例',
    '家暴': '家庭暴力防治法',
    '家暴法': '家庭暴力防治法',
    '國安': '國家安全法',
    '國安法': '國家安全法',
    '選罷': '公職人員選舉罷免法',
    '選罷法': '公職人員選舉罷免法',
    '集遊': '集會遊行法',
    '集遊法': '集會遊行法',
    '破產': '破產法',
    '提存': '提存法',
    '公證': '公證法',
    '仲裁': '仲裁法',
    '法組': '法院組織法',
    '大審法': '司法院大法官審理案件法',
    '大法官審理案件法': '司法院大法官審理案件法',
    '減租條例': '耕地三七五減租條例',
    '涉民': '涉外民事法律適用法',
    '涉民法': '涉外民事法律適用法'
  };

  const CN_DIGITS = {
    '零': 0, '〇': 0, '一': 1, '二': 2, '兩': 2, '三': 3,
    '四': 4, '五': 5, '六': 6, '七': 7, '八': 8, '九': 9
  };
  const CN_UNITS = { '十': 10, '百': 100, '千': 1000 };

  function toHalfWidth(str) {
    return (str || '').replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
  }

  function chineseToNumber(raw) {
    const s = toHalfWidth(raw)
      .replace(/廿/g, '二十')
      .replace(/卅/g, '三十')
      .trim();
    if (/^\d+$/.test(s)) return parseInt(s, 10);
    // 處理無十百千進位字之逐字中文編號（如「五八五」「三二五」「二0一」）
    if (/^[零〇一二兩三四五六七八九0-9]+$/.test(s)) {
      const mapped = Array.from(s)
        .map((ch) => (ch in CN_DIGITS ? String(CN_DIGITS[ch]) : ch))
        .join('');
      const parsed = parseInt(mapped, 10);
      return Number.isNaN(parsed) || parsed <= 0 ? NaN : parsed;
    }
    let total = 0;
    let current = 0;
    for (const ch of s) {
      if (ch in CN_DIGITS) {
        current = CN_DIGITS[ch];
      } else if (ch in CN_UNITS) {
        const unit = CN_UNITS[ch];
        total += (current === 0 ? 1 : current) * unit;
        current = 0;
      } else {
        return NaN;
      }
    }
    total += current;
    return total > 0 ? total : NaN;
  }

  function toRoman(num) {
    if (!num || num < 1) return '';
    const table = [
      [1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'],
      [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'],
      [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']
    ];
    let n = num;
    let out = '';
    for (const [val, sym] of table) {
      while (n >= val) {
        out += sym;
        n -= val;
      }
    }
    return out;
  }

  function normalizeArticleNo(mainRaw, subRaw) {
    let mainStr = toHalfWidth(mainRaw || '').replace(/\s+/g, '');
    let subStr = toHalfWidth(subRaw || '').replace(/\s+/g, '');

    const inlineSub = mainStr.match(/^([0-9一二三四五六七八九十百千零〇廿卅]+)(?:-|－|之)([0-9一二三四五六七八九十零〇]+)$/);
    if (inlineSub) {
      mainStr = inlineSub[1];
      if (!subStr) subStr = inlineSub[2];
    }

    const mainNum = chineseToNumber(mainStr);
    if (Number.isNaN(mainNum)) return null;

    if (subStr) {
      const subNum = chineseToNumber(subStr);
      if (!Number.isNaN(subNum)) {
        return `第 ${mainNum}-${subNum} 條`;
      }
    }
    return `第 ${mainNum} 條`;
  }

  // 解析單純條號輸入（支援「184」「191-2」「191之2」「第 191 條之 2」「第一百九十一條之二」）
  function parseArticleNoInput(raw) {
    const s = toHalfWidth(raw || '').trim();
    if (!s) return null;
    const m = s.match(
      /^(?:第\s*)?([0-9一二三四五六七八九十百千零〇廿卅]+(?:\s*(?:之|-|－)\s*[0-9一二三四五六七八九十零〇]+)?)\s*(?:條(?:\s*之\s*([0-9一二三四五六七八九十零〇]+))?)?$/
    );
    if (!m) return null;
    return normalizeArticleNo(m[1], m[2] || '');
  }

  function escapeHtml(str) {
    return (str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function escapeRegExp(str) {
    return (str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function highlightText(escapedHtml, query) {
    const q = (query || '').trim();
    if (!q) return escapedHtml;
    const terms = q.split(/\s+/).filter((t) => t.length >= 1);
    if (!terms.length) return escapedHtml;
    const pat = new RegExp(`(${terms.map(escapeRegExp).join('|')})`, 'gi');
    return escapedHtml.replace(pat, '<mark class="hl">$1</mark>');
  }

  function buildLawLookup(lawIndexList) {
    const map = new Map();
    const sortedActive = [...(lawIndexList || [])].sort((a, b) => Number(a.abandoned) - Number(b.abandoned));
    for (const item of sortedActive) {
      if (!map.has(item.name)) {
        map.set(item.name, item);
      }
    }
    for (const [alias, canonical] of Object.entries(LAW_ALIASES)) {
      const target = map.get(canonical);
      if (target && !map.has(alias)) {
        map.set(alias, target);
      }
    }
    return map;
  }

  function resolveLawByInput(nameInput, lawIndexList, lookupMap) {
    const q = toHalfWidth(nameInput || '').trim();
    if (!q) return null;
    if (lookupMap.has(q)) return lookupMap.get(q);

    const candidates = (lawIndexList || []).filter((item) => item.name.includes(q));
    if (!candidates.length) return null;
    candidates.sort((a, b) => {
      if (a.abandoned !== b.abandoned) return Number(a.abandoned) - Number(b.abandoned);
      if (a.is_core !== b.is_core) return Number(b.is_core) - Number(a.is_core);
      const aStarts = a.name.startsWith(q) ? 0 : 1;
      const bStarts = b.name.startsWith(q) ? 0 : 1;
      if (aStarts !== bStarts) return aStarts - bStarts;
      return a.name.length - b.name.length;
    });
    return candidates[0];
  }

  function parseQuickQuery(rawInput, lawIndexList, lookupMap) {
    const q = toHalfWidth(rawInput || '').trim();
    if (!q) return { type: 'empty' };

    const shiziMatch = q.match(/^(?:大法官)?(?:釋字第?|釋|jyi)\s*([0-9一二三四五六七八九十百千零〇廿卅]+)\s*號?$/i);
    if (shiziMatch) {
      const num = chineseToNumber(shiziMatch[1]);
      if (!Number.isNaN(num)) {
        return { type: 'interp', interpId: `釋字第${num}號` };
      }
    }

    const xpMatch =
      q.match(/^(?:憲法法庭|憲判字|憲判)\s*(\d{2,3})\s*(?:年|[-－/\s])\s*(?:第\s*)?(\d{1,3})\s*號?$/i) ||
      q.match(/^(\d{2,3})\s*年?\s*(?:憲判字|憲判)\s*(?:第\s*)?(\d{1,3})\s*號?$/i);
    if (xpMatch) {
      const year = parseInt(xpMatch[1], 10);
      const num = parseInt(xpMatch[2], 10);
      return { type: 'interp', interpId: `${year}年憲判字第${num}號` };
    }

    const lawArtMatch = q.match(
      /^([\u4e00-\u9fa5A-Za-z]+?)\s*(?:第\s*)?([0-9]+(?:[-－之][0-9]+)?|[一二三四五六七八九十百千零〇廿卅]+)\s*(?:條(?:\s*之\s*([0-9一二三四五六七八九十零〇]+))?)?$/
    );
    if (lawArtMatch) {
      const lawPart = lawArtMatch[1].trim();
      const artMain = lawArtMatch[2];
      const artSub = lawArtMatch[3] || '';
      const matchedLaw = resolveLawByInput(lawPart, lawIndexList, lookupMap);
      const articleNo = normalizeArticleNo(artMain, artSub);
      if (matchedLaw && articleNo) {
        return {
          type: 'law-article',
          law: matchedLaw,
          articleNo
        };
      }
    }

    if (lookupMap && lookupMap.has(q)) {
      return {
        type: 'law',
        law: lookupMap.get(q)
      };
    }

    return { type: 'keyword', query: q };
  }

  function matchLawSuffix(prefix, lookupMap) {
    if (!prefix) return null;
    if (prefix.endsWith('本法施行細則')) {
      return { matchedLen: 6, kind: 'self-detail' };
    }
    if (prefix.endsWith('同法施行細則') || prefix.endsWith('該法施行細則')) {
      return { matchedLen: 6, kind: 'same-detail' };
    }
    if (prefix.endsWith('本法') || prefix.endsWith('本條例')) {
      return { matchedLen: prefix.endsWith('本法') ? 2 : 3, kind: 'self' };
    }
    if (prefix.endsWith('同法') || prefix.endsWith('該法') || prefix.endsWith('同條例') || prefix.endsWith('該條例')) {
      const matchedLen = prefix.endsWith('條例') ? 3 : 2;
      return { matchedLen, kind: 'same' };
    }
    const maxLen = Math.min(prefix.length, 36);
    for (let len = maxLen; len >= 2; len--) {
      const sub = prefix.slice(prefix.length - len);
      if (lookupMap.has(sub)) {
        return { matchedLen: len, kind: 'law', law: lookupMap.get(sub) };
      }
    }
    return null;
  }

  function makeLawAnchor(pcode, lawName, articleNo, labelText, highlightQuery) {
    return `<a class="law-ref-link" data-ref-type="law" data-pcode="${escapeHtml(pcode)}" data-law-name="${escapeHtml(lawName)}" data-article-no="${escapeHtml(articleNo)}">${highlightText(escapeHtml(labelText), highlightQuery)}</a>`;
  }

  function makeLawMultiAnchor(pcode, lawName, articleNos, labelText, highlightQuery) {
    return `<a class="law-ref-link" data-ref-type="law-multi" data-pcode="${escapeHtml(pcode)}" data-law-name="${escapeHtml(lawName)}" data-article-nos="${escapeHtml(articleNos.join('|'))}">${highlightText(escapeHtml(labelText), highlightQuery)}</a>`;
  }

  /**
   * 將法條或釋字內文自動加上可點擊超連結與搜尋關鍵字高亮：
   * - 支援「前條」「前二條～前五條」「次條」「本條」「本法第X條」「同法第X條」「該法第X條」
   * - 支援含「零／〇」中文數字（如「第一百零一條」「第一千零五十七條」）
   * - 支援跨條並列如「民法第184條、第195條」與「第四十、四十三、四十四條」
   * - 支援「釋字第X號」「XXX年憲判字第X號」
   */
  function linkifyAndHighlight(rawText, context, lookupMap, highlightQuery) {
    if (!rawText) return '';

    const tokenRe =
      /(釋字第\s*[0-9０-９一二三四五六七八九十百千零〇廿卅]+\s*號(?:\s*[、及與或]\s*第?\s*[0-9０-９一二三四五六七八九十百千零〇廿卅]+\s*號)*)|([0-9０-９一二三四五六七八九十百零〇]+\s*年憲判字第\s*[0-9０-９一二三四五六七八九十零〇]+\s*號(?:\s*[、及與或]\s*第?\s*[0-9０-９一二三四五六七八九十零〇]+\s*號)*)|((?:(?!第)[\u4e00-\u9fa5]){0,36}?)第\s*([0-9０-９一二三四五六七八九十百千零〇廿卅]+(?:\s*(?:之|-|－)\s*[0-9０-９一二三四五六七八九十零〇]+)?(?:\s*[、及與至]\s*[0-9０-９一二三四五六七八九十百千零〇廿卅]+(?:\s*(?:之|-|－)\s*[0-9０-９一二三四五六七八九十零〇]+)?)*)\s*條(?:\s*之\s*([0-9０-９一二三四五六七八九十零〇]+))?|(?<=[、及與至])\s*([0-9０-９一二三四五六七八九十百千零〇廿卅]+(?:\s*(?:之|-|－)\s*[0-9０-９一二三四五六七八九十零〇]+)?)\s*條(?:\s*之\s*([0-9０-９一二三四五六七八九十零〇]+))?|(?<![目當])(前[二三四五六七八九十]?條|次條|本條)(?!文|例)/g;

    let out = '';
    let lastIdx = 0;
    let lastLawRef = null;
    let prevEndedWithTiao = false;
    let match;

    while ((match = tokenRe.exec(rawText)) !== null) {
      const idx = match.index;
      if (idx > lastIdx) {
        const between = rawText.slice(lastIdx, idx);
        if (/[。\n]/.test(between)) {
          lastLawRef = null;
        }
        if (/[^\s、及與至]/.test(between)) {
          prevEndedWithTiao = false;
        }
        out += highlightText(escapeHtml(between), highlightQuery);
      }

      if (match[1]) {
        const rawCite = match[1];
        const numPat = /(?:釋字)?(?:第\s*)?([0-9０-９一二三四五六七八九十百千零〇廿卅]+)\s*號/g;
        let lastPos = 0;
        let nm;
        while ((nm = numPat.exec(rawCite)) !== null) {
          if (nm.index > lastPos) {
            out += highlightText(escapeHtml(rawCite.slice(lastPos, nm.index)), highlightQuery);
          }
          const num = chineseToNumber(nm[1]);
          if (!Number.isNaN(num)) {
            const interpId = `釋字第${num}號`;
            out += `<a class="law-ref-link" data-ref-type="interp" data-interp-id="${escapeHtml(interpId)}">${highlightText(escapeHtml(nm[0]), highlightQuery)}</a>`;
          } else {
            out += highlightText(escapeHtml(nm[0]), highlightQuery);
          }
          lastPos = numPat.lastIndex;
        }
        if (lastPos < rawCite.length) {
          out += highlightText(escapeHtml(rawCite.slice(lastPos)), highlightQuery);
        }
        prevEndedWithTiao = false;
      } else if (match[2]) {
        const rawCite = match[2];
        const firstParts = rawCite.match(/([0-9０-９一二三四五六七八九十百零〇]+)\s*年憲判字第\s*([0-9０-９一二三四五六七八九十零〇]+)\s*號/);
        if (firstParts) {
          const year = chineseToNumber(firstParts[1]);
          const numPat = /(?:[0-9０-９一二三四五六七八九十百零〇]+\s*年憲判字)?(?:第\s*)?([0-9０-９一二三四五六七八九十零〇]+)\s*號/g;
          let lastPos = 0;
          let nm;
          while ((nm = numPat.exec(rawCite)) !== null) {
            if (nm.index > lastPos) {
              out += highlightText(escapeHtml(rawCite.slice(lastPos, nm.index)), highlightQuery);
            }
            const n = chineseToNumber(nm[1]);
            if (!Number.isNaN(year) && !Number.isNaN(n)) {
              const interpId = `${year}年憲判字第${n}號`;
              out += `<a class="law-ref-link" data-ref-type="interp" data-interp-id="${escapeHtml(interpId)}">${highlightText(escapeHtml(nm[0]), highlightQuery)}</a>`;
            } else {
              out += highlightText(escapeHtml(nm[0]), highlightQuery);
            }
            lastPos = numPat.lastIndex;
          }
          if (lastPos < rawCite.length) {
            out += highlightText(escapeHtml(rawCite.slice(lastPos)), highlightQuery);
          }
        } else {
          out += highlightText(escapeHtml(rawCite), highlightQuery);
        }
        prevEndedWithTiao = false;
      } else if (match[4]) {
        const prefix = match[3] || '';
        const numsGroup = match[4];
        const subNum = match[5] || '';
        const suffixHit = matchLawSuffix(prefix, lookupMap);

        let targetPcode = null;
        let targetName = null;
        let leadPlain = prefix;
        let lawLabel = '';

        if (suffixHit) {
          leadPlain = prefix.slice(0, prefix.length - suffixHit.matchedLen);
          lawLabel = prefix.slice(prefix.length - suffixHit.matchedLen);
          if (suffixHit.kind === 'self') {
            targetPcode = context?.pcode || null;
            targetName = context?.lawName || null;
            lastLawRef = null;
          } else if (suffixHit.kind === 'self-detail') {
            const detailLaw = context?.lawName ? lookupMap.get(`${context.lawName}施行細則`) : null;
            if (detailLaw) {
              targetPcode = detailLaw.pcode;
              targetName = detailLaw.name;
              lastLawRef = detailLaw;
            }
          } else if (suffixHit.kind === 'same-detail') {
            const baseName = lastLawRef?.name || context?.lawName || '';
            const detailLaw = baseName ? lookupMap.get(`${baseName}施行細則`) : null;
            if (detailLaw) {
              targetPcode = detailLaw.pcode;
              targetName = detailLaw.name;
              lastLawRef = detailLaw;
            }
          } else if (suffixHit.kind === 'same') {
            if (lastLawRef) {
              targetPcode = lastLawRef.pcode;
              targetName = lastLawRef.name;
            } else if (context?.pcode) {
              targetPcode = context.pcode;
              targetName = context.lawName;
            }
          } else if (suffixHit.kind === 'law') {
            targetPcode = suffixHit.law.pcode;
            targetName = suffixHit.law.name;
            lastLawRef = suffixHit.law;
          }
        } else {
          const trimmedPrefix = prefix.trim();
          const qualifierCont = /^(?:(?:第[一二三四五六七八九十百0-9]+[項款目]|前段|後段|中段|但書|本文|之[一二三四五六七八九十0-9]+|各款|各項|及|與|或|至|跟|同|並|、|，|\s)+)$/.test(trimmedPrefix);
          const isContinuation =
            lastLawRef &&
            (qualifierCont || (!trimmedPrefix && /[、及與至或並]$/.test(rawText.slice(Math.max(0, idx - 4), idx))));
          if (isContinuation) {
            targetPcode = lastLawRef.pcode;
            targetName = lastLawRef.name;
          } else if (context?.pcode) {
            targetPcode = context.pcode;
            targetName = context.lawName;
          } else if (lastLawRef) {
            targetPcode = lastLawRef.pcode;
            targetName = lastLawRef.name;
          }
        }

        out += highlightText(escapeHtml(leadPlain), highlightQuery);

        const artTextOnly = match[0].slice(prefix.length);
        if (targetPcode && /[、及與至]/.test(numsGroup)) {
          if (lawLabel) {
            out += highlightText(escapeHtml(lawLabel), highlightQuery);
          }
          const parts = numsGroup.split(/(\s*[、及與至]\s*)/);
          const leadingIdx = artTextOnly.indexOf(numsGroup);
          out += highlightText(escapeHtml(artTextOnly.slice(0, leadingIdx)), highlightQuery);
          parts.forEach((seg, segIdx) => {
            if (segIdx % 2 === 1) {
              out += highlightText(escapeHtml(seg), highlightQuery);
            } else {
              const artNo = normalizeArticleNo(seg, segIdx === parts.length - 1 ? subNum : '');
              if (artNo) {
                const suffixStr = segIdx === parts.length - 1 ? artTextOnly.slice(leadingIdx + numsGroup.length) : '';
                out += makeLawAnchor(targetPcode, targetName, artNo, seg + suffixStr, highlightQuery);
              } else {
                out += highlightText(escapeHtml(seg), highlightQuery);
              }
            }
          });
          if (!parts.length) {
            out += highlightText(escapeHtml(artTextOnly), highlightQuery);
          }
        } else {
          const articleNo = normalizeArticleNo(numsGroup, subNum);
          if (targetPcode && articleNo) {
            out += makeLawAnchor(targetPcode, targetName, articleNo, lawLabel + artTextOnly, highlightQuery);
          } else {
            out += highlightText(escapeHtml(lawLabel + artTextOnly), highlightQuery);
          }
        }
        prevEndedWithTiao = true;
      } else if (match[6]) {
        const bareNum = match[6];
        const bareSub = match[7] || '';
        const targetPcode = lastLawRef?.pcode || context?.pcode || null;
        const targetName = lastLawRef?.name || context?.lawName || null;
        const articleNo = normalizeArticleNo(bareNum, bareSub);
        if (prevEndedWithTiao && targetPcode && articleNo) {
          out += makeLawAnchor(targetPcode, targetName, articleNo, match[0], highlightQuery);
          prevEndedWithTiao = true;
        } else {
          out += highlightText(escapeHtml(match[0]), highlightQuery);
          prevEndedWithTiao = false;
        }
      } else if (match[8]) {
        const kw = match[8];
        if (kw === '前條' && context?.pcode && context?.prevArticleNo) {
          out += makeLawAnchor(context.pcode, context.lawName, context.prevArticleNo, kw, highlightQuery);
        } else if (kw === '次條' && context?.pcode && context?.nextArticleNo) {
          out += makeLawAnchor(context.pcode, context.lawName, context.nextArticleNo, kw, highlightQuery);
        } else if (kw === '本條' && context?.pcode && context?.currentArticleNo) {
          out += makeLawAnchor(context.pcode, context.lawName, context.currentArticleNo, kw, highlightQuery);
        } else if (/^前([二三四五六七八九十])條$/.test(kw) && context?.pcode && Array.isArray(context?.prevArticles) && context.prevArticles.length) {
          const cnt = chineseToNumber(kw.slice(1, 2));
          const targets = context.prevArticles.slice(-cnt);
          if (targets.length) {
            out += makeLawMultiAnchor(context.pcode, context.lawName, targets, kw, highlightQuery);
          } else {
            out += highlightText(escapeHtml(kw), highlightQuery);
          }
        } else {
          out += highlightText(escapeHtml(kw), highlightQuery);
        }
        prevEndedWithTiao = false;
      }

      lastIdx = tokenRe.lastIndex;
    }

    if (lastIdx < rawText.length) {
      out += highlightText(escapeHtml(rawText.slice(lastIdx)), highlightQuery);
    }
    return out;
  }

  /**
   * 依條文項次（\n 分行）拆分為獨立 <p class="art-para">：
   * - 各「項」於 CSS ::before 顯示羅馬數字（I, II, III...），不影響劃重點選取偏移量
   * - 「一、」「（一）」等款目縮排對齊且不遞增項次
   */
  function formatArticleParagraphsHtml(rawText, context, lookupMap, highlightQuery) {
    if (!rawText) return '';
    const lines = rawText.split(/\n+/).filter((l) => l.length > 0);
    if (!lines.length) return '';
    let paraCount = 0;
    return lines
      .map((line) => {
        const trimmed = line.trim();
        const isSubItem = /^(?:[一二三四五六七八九十]+、|（[一二三四五六七八九十]+）|\([0-9]+\))/.test(trimmed);
        const linked = linkifyAndHighlight(line, context, lookupMap, highlightQuery);
        if (isSubItem) {
          return `<div class="art-para art-subitem">${linked}</div>`;
        }
        paraCount += 1;
        return `<div class="art-para has-roman" data-roman="${toRoman(paraCount)}">${linked}</div>`;
      })
      .join('');
  }

  /**
   * 在已渲染的 DOM 元素（例如 .article-body）上，依純文字偏移量疊加使用者「劃重點」<mark class="user-hl">
   * 並保持既有的 <a class="law-ref-link"> 超連結完整可點擊。
   */
  function applyUserHighlightsToElement(containerEl, highlights) {
    if (!containerEl || !highlights || !highlights.length) return;
    const sorted = [...highlights].sort((a, b) => a.start - b.start);

    for (const hl of sorted) {
      const targetStart = hl.start;
      const targetEnd = hl.end;
      if (targetEnd <= targetStart) continue;

      const walker = document.createTreeWalker(containerEl, NodeFilter.SHOW_TEXT, null);
      const segments = [];
      let offset = 0;
      let node;
      while ((node = walker.nextNode())) {
        const len = node.nodeValue.length;
        const nodeStart = offset;
        const nodeEnd = offset + len;
        if (nodeEnd > targetStart && nodeStart < targetEnd) {
          segments.push({
            node,
            localStart: Math.max(0, targetStart - nodeStart),
            localEnd: Math.min(len, targetEnd - nodeStart)
          });
        }
        offset = nodeEnd;
        if (offset >= targetEnd) break;
      }

      for (const seg of segments) {
        if (seg.localEnd <= seg.localStart) continue;
        // 避免重複包一層相同 user-hl
        if (seg.node.parentElement && seg.node.parentElement.classList.contains('user-hl')) continue;
        const range = document.createRange();
        range.setStart(seg.node, seg.localStart);
        range.setEnd(seg.node, seg.localEnd);
        const mark = document.createElement('mark');
        mark.className = 'user-hl';
        mark.dataset.hlId = hl.id;
        mark.dataset.hlColor = hl.color || 'yellow';
        range.surroundContents(mark);
      }
    }
  }

  /**
   * 計算選取區段在 containerEl 純文字中的 [start, end) 偏移量
   */
  function getSelectionOffsetsInElement(containerEl, range) {
    const preRange = document.createRange();
    preRange.selectNodeContents(containerEl);
    preRange.setEnd(range.startContainer, range.startOffset);
    const start = preRange.toString().length;
    const text = range.toString();
    const end = start + text.length;
    return { start, end, text };
  }

  return {
    LAW_ALIASES,
    toHalfWidth,
    chineseToNumber,
    normalizeArticleNo,
    parseArticleNoInput,
    escapeHtml,
    highlightText,
    buildLawLookup,
    resolveLawByInput,
    parseQuickQuery,
    linkifyAndHighlight,
    formatArticleParagraphsHtml,
    applyUserHighlightsToElement,
    getSelectionOffsetsInElement
  };
})();
