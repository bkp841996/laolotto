export const ALL_NUMBERS = Array.from({ length: 100 }, (_, i) =>
  String(i).padStart(2, '0')
);

export interface Sides {
  top?: boolean
  bottom?: boolean
}

export interface Settings {
  rateTop: number
  rateBottom: number
  discountPercent: number
  layoffDiscountPercent: number
  maxBudgetTop: number
  maxBudgetBottom: number
  halfNumbers: Record<string, Sides>
  closedNumbers: Record<string, Sides>
}

export interface Wager {
  number: string
  topAmount: number
  bottomAmount: number
}

export interface Bet extends Wager {
  customer?: string
}

export interface RiskRow {
  number: string
  betTop: number
  betBottom: number
  layoffTop: number
  layoffBottom: number
  heldTop: number
  heldBottom: number
  isHalfTop: boolean
  isHalfBottom: boolean
  isClosedTop: boolean
  isClosedBottom: boolean
  effectiveRateTop: number
  effectiveRateBottom: number
  payoutIfTop: number
  payoutIfBottom: number
  pnlIfTopOnly: number
  pnlIfBottomOnly: number
  suggestedLayoffTop: number
  suggestedLayoffBottom: number
}

export const DEFAULT_SETTINGS: Settings = {
  rateTop: 90,
  rateBottom: 90,
  discountPercent: 0,
  layoffDiscountPercent: 0,
  maxBudgetTop: 0,     // 0 = auto compare against netIncome
  maxBudgetBottom: 0,  // 0 = auto compare against netIncome
  halfNumbers: {},     // { "29": { top: true, bottom: true } }
  closedNumbers: {},   // { "99": { top: true, bottom: true } }
};

export const normalizeNumber = (input: unknown) => {
  if (input === null || input === undefined) return null;
  const cleaned = String(input).trim();
  if (!/^\d{1,2}$/.test(cleaned)) return null;
  const num = parseInt(cleaned, 10);
  if (num < 0 || num > 99) return null;
  return String(num).padStart(2, '0');
}

export const reverseNumber = (numStr: unknown) => {
  const norm = normalizeNumber(numStr);
  if (!norm) return null;
  return norm.charAt(1) + norm.charAt(0);
}

/**
 * Expand special 2-digit shorthand modes:
 * - single: [num]
 * - reverse: [num, reversed] (deduplicated for doubles like 11)
 * - door19: all numbers containing digit (e.g. "5" -> 05,15..95,50..59 = 19 numbers)
 * - front: all numbers starting with digit (e.g. "5" -> 50..59)
 * - back: all numbers ending with digit (e.g. "5" -> 05..95)
 * - doubles: 00,11,22..99
 */
export const expandNumbers = (input: unknown, mode = 'single'): string[] => {
  const raw = String(input ?? '').trim();

  if (mode === 'doubles') {
    return ALL_NUMBERS.filter((n) => n[0] === n[1]);
  }

  if (mode === 'door19' || mode === 'front' || mode === 'back') {
    const digitMatch = raw.match(/^\d$/);
    if (!digitMatch) return [];
    const d = digitMatch[0];
    if (mode === 'front') {
      return ALL_NUMBERS.filter((n) => n[0] === d);
    }
    if (mode === 'back') {
      return ALL_NUMBERS.filter((n) => n[1] === d);
    }
    // 19 ประตู
    return ALL_NUMBERS.filter((n) => n[0] === d || n[1] === d);
  }

  const norm = normalizeNumber(raw);
  if (!norm) return [];

  if (mode === 'reverse') {
    const rev = reverseNumber(norm);
    return !rev || rev === norm ? [norm] : [norm, rev];
  }

  return [norm];
}

/**
 * Parse bulk Thai lottery bet text (e.g. pasted from LINE).
 * Supported formats per line:
 *   12=100          -> 12 top 100
 *   12=100x50       -> 12 top 100, bottom 50
 *   12 100*50       -> 12 top 100, bottom 50
 *   12 100/50       -> 12 top 100, bottom 50
 *   12 100x100 กลับ -> 12 & 21 top 100, bottom 100
 *   12 บน 100 ล่าง 50 -> 12 top 100, bottom 50
 *   12 ล่าง 100     -> 12 bottom 100
 *   12 บน 100       -> 12 top 100
 *   12-34-56 = 50x50 -> multiple numbers separated by - , or space
 *   รูดหน้า 5 = 20   -> 50..59 top 20
 *   19ประตู 5 = 20x20 -> 19 numbers top 20, bottom 20
 */
export const parseBulkText = (text: string) => {
  const lines = String(text || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const parsed: Wager[] = [];
  const errors: { lineNo: number; line: string; reason: string }[] = [];

  lines.forEach((line, idx) => {
    const lineNo = idx + 1;
    try {
      const result = parseSingleLine(line);
      if (result.length === 0) {
        errors.push({ lineNo, line, reason: 'ไม่สามารถอ่านรูปแบบได้' });
      } else {
        parsed.push(...result);
      }
    } catch (err) {
      errors.push({ lineNo, line, reason: err instanceof Error && err.message || 'รูปแบบไม่ถูกต้อง' });
    }
  });

  return { parsed, errors };
}

const parseSingleLine = (rawLine: string): Wager[] => {
  let line = rawLine.trim();
  if (!line) return [];

  const hasReverse = /กลับ|ก\.|(\brev\b)/i.test(line);
  line = line.replace(/กลับ|ก\.|\brev\b/gi, ' ').trim();

  // Handle รูดหน้า / รูดหลัง / 19ประตู / เบิ้ล
  let specialMode = null;
  if (/19\s*ประตู|19ป/i.test(line)) {
    specialMode = 'door19';
    line = line.replace(/19\s*ประตู|19ป/gi, ' ').trim();
  } else if (/รูดหน้า|วิ่งหน้า|หน้า/i.test(line) && !/บน|ล่าง/.test(line)) {
    specialMode = 'front';
    line = line.replace(/รูดหน้า|วิ่งหน้า|หน้า/gi, ' ').trim();
  } else if (/รูดหลัง|วิ่งหลัง|หลัง/i.test(line) && !/บน|ล่าง/.test(line)) {
    specialMode = 'back';
    line = line.replace(/รูดหลัง|วิ่งหลัง|หลัง/gi, ' ').trim();
  } else if (/เบิ้ล|คู่/i.test(line)) {
    specialMode = 'doubles';
    line = line.replace(/เบิ้ล|คู่/gi, ' ').trim();
  }

  // Explicit "บน X" / "ล่าง Y" keywords
  const hasTopWord = /บน/.test(line);
  const hasBottomWord = /ล่าง/.test(line);

  if (hasTopWord || hasBottomWord) {
    let topAmount = 0;
    let bottomAmount = 0;
    let working = line;

    const topMatch = working.match(/บน\s*[:=]?\s*(\d+(?:\.\d+)?)/);
    if (topMatch) {
      topAmount = parseFloat(topMatch[1]!);
      working = working.replace(topMatch[0], ' ');
    }
    const bottomMatch = working.match(/ล่าง\s*[:=]?\s*(\d+(?:\.\d+)?)/);
    if (bottomMatch) {
      bottomAmount = parseFloat(bottomMatch[1]!);
      working = working.replace(bottomMatch[0], ' ');
    }

    // If user wrote e.g. "12=100 บน" (amount before บน)
    if (topAmount === 0 && bottomAmount === 0) {
      const eqMatch = line.match(/[=\s](\d+(?:\.\d+)?)\s*(บน|ล่าง)/);
      if (eqMatch) {
        const amt = parseFloat(eqMatch[1]!);
        if (eqMatch[2] === 'บน') topAmount = amt;
        else bottomAmount = amt;
        working = line.replace(eqMatch[0], ' ');
      }
    }

    working = working.replace(/บน|ล่าง|[=:]/g, ' ').trim();
    const nums = extractNumbersFromLeft(working, specialMode, hasReverse);
    if (nums.length === 0 || (topAmount <= 0 && bottomAmount <= 0)) return [];

    return nums.map((number) => ({
      number,
      topAmount,
      bottomAmount,
    }));
  }

  // Standard patterns:
  // "<nums> = <top>[x*\/]<bottom>" or "<nums> <top>[x*\/]<bottom>"
  if (specialMode === 'doubles') {
    const amtMatch = line.match(/(\d+(?:\.\d+)?)(?:\s*[xX*\/]\s*(\d+(?:\.\d+)?))?/);
    if (!amtMatch) return [];
    const topAmount = parseFloat(amtMatch[1]!) || 0;
    const bottomAmount = amtMatch[2] !== undefined ? parseFloat(amtMatch[2]) || 0 : 0;
    if (topAmount <= 0 && bottomAmount <= 0) return [];
    return expandNumbers('', 'doubles').map((number) => ({
      number,
      topAmount,
      bottomAmount,
    }));
  }

  // Split left (numbers) and right (prices) by '=' first, or last price token
  let leftPart = '';
  let rightPart = '';

  if (line.includes('=')) {
    const parts = line.split('=');
    if (parts.length !== 2) return [];
    leftPart = parts[0]!.trim();
    rightPart = parts[1]!.trim();
  } else {
    // Match trailing price token like "100x50" or "100*50" or "100/50" or "100"
    const m = line.match(
      /^(.*?)[\s]+(\d+(?:\.\d+)?(?:\s*[xX*\/]\s*\d+(?:\.\d+)?)?)$/
    );
    if (!m) return [];
    leftPart = m[1]!.trim();
    rightPart = m[2]!.trim();
  }

  const priceMatch = rightPart.match(
    /^(\d+(?:\.\d+)?)(?:\s*[xX*\/]\s*(\d+(?:\.\d+)?))?$/
  );
  if (!priceMatch) return [];

  const topAmount = parseFloat(priceMatch[1]!) || 0;
  const bottomAmount =
    priceMatch[2] !== undefined ? parseFloat(priceMatch[2]) || 0 : 0;

  if (topAmount <= 0 && bottomAmount <= 0) return [];

  const nums = extractNumbersFromLeft(leftPart, specialMode, hasReverse);
  if (nums.length === 0) return [];

  return nums.map((number) => ({
    number,
    topAmount,
    bottomAmount,
  }));
}

const extractNumbersFromLeft = (leftPart: string, specialMode: string | null, hasReverse: boolean) => {
  const tokens = leftPart
    .split(/[\s,\-]+/)
    .map((t) => t.trim())
    .filter(Boolean);

  const out: string[] = [];
  const seen = new Set<string>();

  for (const token of tokens) {
    let expanded: string[];
    if (specialMode) {
      expanded = expandNumbers(token, specialMode);
    } else {
      expanded = expandNumbers(token, hasReverse ? 'reverse' : 'single');
    }
    for (const n of expanded) {
      if (!seen.has(n)) {
        seen.add(n);
        out.push(n);
      }
    }
  }
  return out;
}

const toNonNegativeNumber = (val: unknown, fallback = 0) => {
  const n = Number(val);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

/**
 * Core bookmaker calculation for 2-digit Lao lottery.
 *
 * @param {Array} bets - [{ id, number, topAmount, bottomAmount, customer }]
 * @param {Object} rawSettings - rates, discounts, restrictions, budgets
 * @param {Array} layoffs - [{ id, number, topAmount, bottomAmount }] (ยอดตัดส่งออก)
 */
export const calculateBook = (bets: Bet[] = [], rawSettings: Partial<Settings> = {}, layoffs: Wager[] = []) => {
  const settings = {
    ...DEFAULT_SETTINGS,
    ...rawSettings,
    rateTop: toNonNegativeNumber(rawSettings.rateTop, DEFAULT_SETTINGS.rateTop),
    rateBottom: toNonNegativeNumber(
      rawSettings.rateBottom,
      DEFAULT_SETTINGS.rateBottom
    ),
    discountPercent: Math.min(
      100,
      toNonNegativeNumber(rawSettings.discountPercent, 0)
    ),
    layoffDiscountPercent: Math.min(
      100,
      toNonNegativeNumber(
        rawSettings.layoffDiscountPercent,
        toNonNegativeNumber(rawSettings.discountPercent, 0)
      )
    ),
    maxBudgetTop: toNonNegativeNumber(rawSettings.maxBudgetTop, 0),
    maxBudgetBottom: toNonNegativeNumber(rawSettings.maxBudgetBottom, 0),
    halfNumbers: rawSettings.halfNumbers || {},
    closedNumbers: rawSettings.closedNumbers || {},
  };

  const byNumber: Record<string, RiskRow> = {};
  for (const num of ALL_NUMBERS) {
    const halfCfg = settings.halfNumbers[num] || {};
    const closedCfg = settings.closedNumbers[num] || {};
    const effRateTop = halfCfg.top ? settings.rateTop / 2 : settings.rateTop;
    const effRateBottom = halfCfg.bottom
      ? settings.rateBottom / 2
      : settings.rateBottom;

    byNumber[num] = {
      number: num,
      betTop: 0,
      betBottom: 0,
      layoffTop: 0,
      layoffBottom: 0,
      heldTop: 0,
      heldBottom: 0,
      isHalfTop: Boolean(halfCfg.top),
      isHalfBottom: Boolean(halfCfg.bottom),
      isClosedTop: Boolean(closedCfg.top),
      isClosedBottom: Boolean(closedCfg.bottom),
      effectiveRateTop: effRateTop,
      effectiveRateBottom: effRateBottom,
      payoutIfTop: 0,
      payoutIfBottom: 0,
      pnlIfTopOnly: 0,
      pnlIfBottomOnly: 0,
      suggestedLayoffTop: 0,
      suggestedLayoffBottom: 0,
    };
  }

  let grossTop = 0;
  let grossBottom = 0;

  for (const b of bets) {
    const num = normalizeNumber(b.number);
    if (!num) continue;
    const t = toNonNegativeNumber(b.topAmount, 0);
    const bot = toNonNegativeNumber(b.bottomAmount, 0);
    byNumber[num]!.betTop += t;
    byNumber[num]!.betBottom += bot;
    grossTop += t;
    grossBottom += bot;
  }

  let layoffGrossTop = 0;
  let layoffGrossBottom = 0;

  for (const l of layoffs) {
    const num = normalizeNumber(l.number);
    if (!num) continue;
    const t = toNonNegativeNumber(l.topAmount, 0);
    const bot = toNonNegativeNumber(l.bottomAmount, 0);
    byNumber[num]!.layoffTop += t;
    byNumber[num]!.layoffBottom += bot;
    layoffGrossTop += t;
    layoffGrossBottom += bot;
  }

  const grossTotal = grossTop + grossBottom;
  const discountAmount = (grossTotal * settings.discountPercent) / 100;
  const netSales = grossTotal - discountAmount;

  const layoffGrossTotal = layoffGrossTop + layoffGrossBottom;
  const layoffDiscountAmount =
    (layoffGrossTotal * settings.layoffDiscountPercent) / 100;
  const netLayoffCost = layoffGrossTotal - layoffDiscountAmount;

  // ยอดรับสุทธิที่เจ้ามือถือไว้จริงหลังหักส่วนลดและค่าตัดส่งออก
  const netHeldIncome = netSales - netLayoffCost;

  // Budget threshold for suggested layoff:
  // If maxBudgetTop > 0 use it, else default to netHeldIncome (total pot break-even per side)
  const thresholdTop =
    settings.maxBudgetTop > 0 ? settings.maxBudgetTop : Math.max(0, netHeldIncome);
  const thresholdBottom =
    settings.maxBudgetBottom > 0
      ? settings.maxBudgetBottom
      : Math.max(0, netHeldIncome);

  let worstTop = { number: '00', payout: -Infinity };
  let worstBottom = { number: '00', payout: -Infinity };
  let bestTop = { number: '00', payout: Infinity };
  let bestBottom = { number: '00', payout: Infinity };

  let riskyTopCount = 0;
  let riskyBottomCount = 0;

  for (const num of ALL_NUMBERS) {
    const row = byNumber[num]!;
    row.heldTop = Math.max(0, row.betTop - row.layoffTop);
    row.heldBottom = Math.max(0, row.betBottom - row.layoffBottom);

    row.payoutIfTop = row.heldTop * row.effectiveRateTop;
    row.payoutIfBottom = row.heldBottom * row.effectiveRateBottom;

    row.pnlIfTopOnly = netHeldIncome - row.payoutIfTop;
    row.pnlIfBottomOnly = netHeldIncome - row.payoutIfBottom;

    if (row.payoutIfTop > thresholdTop && row.effectiveRateTop > 0) {
      row.suggestedLayoffTop = Math.ceil(
        (row.payoutIfTop - thresholdTop) / row.effectiveRateTop
      );
      riskyTopCount += 1;
    }

    if (row.payoutIfBottom > thresholdBottom && row.effectiveRateBottom > 0) {
      row.suggestedLayoffBottom = Math.ceil(
        (row.payoutIfBottom - thresholdBottom) / row.effectiveRateBottom
      );
      riskyBottomCount += 1;
    }

    if (row.payoutIfTop > worstTop.payout) {
      worstTop = { number: num, payout: row.payoutIfTop };
    }
    if (row.payoutIfBottom > worstBottom.payout) {
      worstBottom = { number: num, payout: row.payoutIfBottom };
    }
    if (row.payoutIfTop < bestTop.payout) {
      bestTop = { number: num, payout: row.payoutIfTop };
    }
    if (row.payoutIfBottom < bestBottom.payout) {
      bestBottom = { number: num, payout: row.payoutIfBottom };
    }
  }

  const worstCaseTotalPayout = worstTop.payout + worstBottom.payout;
  const worstCasePnl = netHeldIncome - worstCaseTotalPayout;

  const bestCaseTotalPayout = bestTop.payout + bestBottom.payout;
  const bestCasePnl = netHeldIncome - bestCaseTotalPayout;

  return {
    settings,
    totals: {
      grossTop,
      grossBottom,
      grossTotal,
      discountAmount,
      netSales,
      layoffGrossTop,
      layoffGrossBottom,
      layoffGrossTotal,
      netLayoffCost,
      netHeldIncome,
      thresholdTop,
      thresholdBottom,
      riskyTopCount,
      riskyBottomCount,
      worstTop,
      worstBottom,
      worstCaseTotalPayout,
      worstCasePnl,
      bestTop,
      bestBottom,
      bestCaseTotalPayout,
      bestCasePnl,
      betCount: bets.length,
    },
    byNumber,
    rows: ALL_NUMBERS.map((n) => byNumber[n]!),
  };
}

/**
 * Calculate exact P&L once winning numbers are drawn.
 */
export type Book = ReturnType<typeof calculateBook>;

export const settleDraw = (book: Book, winTopInput: string, winBottomInput: string, bets: Bet[] = []) => {
  const winTop = normalizeNumber(winTopInput);
  const winBottom = normalizeNumber(winBottomInput);
  if (!winTop && !winBottom) return null;

  const topRow = winTop ? book.byNumber[winTop] : null;
  const bottomRow = winBottom ? book.byNumber[winBottom] : null;

  const payoutTop = topRow ? topRow.payoutIfTop : 0;
  const payoutBottom = bottomRow ? bottomRow.payoutIfBottom : 0;
  const totalPayout = payoutTop + payoutBottom;
  const netProfit = book.totals.netHeldIncome - totalPayout;

  // Customer breakdown
  const customerMap: Record<string, {
    customer: string;
    grossBet: number;
    netPaidByCustomer: number;
    winTopPayout: number;
    winBottomPayout: number;
    totalWinPayout: number;
    housePnlFromCustomer: number;
  }> = Object.create(null);
  const discRatio = 1 - book.settings.discountPercent / 100;

  for (const b of bets) {
    const cust = (b.customer || 'ลูกค้าทั่วไป').trim() || 'ลูกค้าทั่วไป';
    if (!customerMap[cust]) {
      customerMap[cust] = {
        customer: cust,
        grossBet: 0,
        netPaidByCustomer: 0,
        winTopPayout: 0,
        winBottomPayout: 0,
        totalWinPayout: 0,
        housePnlFromCustomer: 0,
      };
    }
    const c = customerMap[cust];
    const num = normalizeNumber(b.number);
    const t = toNonNegativeNumber(b.topAmount, 0);
    const bot = toNonNegativeNumber(b.bottomAmount, 0);

    c.grossBet += t + bot;
    c.netPaidByCustomer += (t + bot) * discRatio;

    if (winTop && num === winTop && topRow) {
      c.winTopPayout += t * topRow.effectiveRateTop;
    }
    if (winBottom && num === winBottom && bottomRow) {
      c.winBottomPayout += bot * bottomRow.effectiveRateBottom;
    }
  }

  const customerBreakdown = Object.values(customerMap).map((c) => {
    c.totalWinPayout = c.winTopPayout + c.winBottomPayout;
    c.housePnlFromCustomer = c.netPaidByCustomer - c.totalWinPayout;
    return c;
  });

  customerBreakdown.sort((a, b) => b.totalWinPayout - a.totalWinPayout);

  return {
    winTop,
    winBottom,
    topRow,
    bottomRow,
    payoutTop,
    payoutBottom,
    totalPayout,
    netHeldIncome: book.totals.netHeldIncome,
    netProfit,
    customerBreakdown,
  };
}

/**
 * Compute an exact auto-cut (layoff) plan for all numbers exceeding the ceiling.
 * Converges even when threshold is dynamic (netHeldIncome, maxBudget=0).
 */
export const computeAutoCutPlan = (bets: Bet[] = [], rawSettings: Partial<Settings> = {}, existingLayoffs: Wager[] = []) => {
  const initialBook = calculateBook(bets, rawSettings, existingLayoffs);
  const simLayoffs = existingLayoffs.map((l) => ({ ...l }));
  const addedByNum: Record<string, { top: number; bottom: number }> = {};

  for (let pass = 0; pass < 40; pass++) {
    const book = pass === 0 ? initialBook : calculateBook(bets, rawSettings, simLayoffs);
    let changed = false;

    for (const row of book.rows) {
      const addTop =
        row.suggestedLayoffTop > 0 && row.heldTop > 0
          ? Math.min(row.heldTop, row.suggestedLayoffTop)
          : 0;
      const addBot =
        row.suggestedLayoffBottom > 0 && row.heldBottom > 0
          ? Math.min(row.heldBottom, row.suggestedLayoffBottom)
          : 0;

      if (addTop > 0 || addBot > 0) {
        changed = true;
        if (!addedByNum[row.number]) {
          addedByNum[row.number] = { top: 0, bottom: 0 };
        }
        addedByNum[row.number]!.top += addTop;
        addedByNum[row.number]!.bottom += addBot;
        simLayoffs.push({
          number: row.number,
          topAmount: addTop,
          bottomAmount: addBot,
        });
      }
    }

    if (!changed) break;
  }

  const projectedBook = calculateBook(bets, rawSettings, simLayoffs);
  const items = Object.keys(addedByNum)
    .sort()
    .map((num) => {
      const add = addedByNum[num]!;
      const beforeRow = initialBook.byNumber[num]!;
      const afterRow = projectedBook.byNumber[num]!;
      return {
        number: num,
        addTop: add.top,
        addBottom: add.bottom,
        totalAdd: add.top + add.bottom,
        beforeHeldTop: beforeRow.heldTop,
        beforeHeldBottom: beforeRow.heldBottom,
        afterHeldTop: afterRow.heldTop,
        afterHeldBottom: afterRow.heldBottom,
        payoutBeforeTop: beforeRow.payoutIfTop,
        payoutBeforeBottom: beforeRow.payoutIfBottom,
        excessTop: Math.max(0, beforeRow.payoutIfTop - initialBook.totals.thresholdTop),
        excessBottom: Math.max(0, beforeRow.payoutIfBottom - initialBook.totals.thresholdBottom),
      };
    })
    .sort((a, b) => b.totalAdd - a.totalAdd);

  const totalAddTop = items.reduce((s, it) => s + it.addTop, 0);
  const totalAddBottom = items.reduce((s, it) => s + it.addBottom, 0);

  return {
    items,
    totalAddTop,
    totalAddBottom,
    totalAddAll: totalAddTop + totalAddBottom,
    initialBook,
    projectedBook,
  };
}

/**
 * Format all layoffs into a copy-ready LINE slip string.
 */
export const formatLayoffSlip = (layoffs: Wager[] = []) => {
  const grouped: Record<string, { number: string; top: number; bottom: number }> = {};
  for (const l of layoffs) {
    const num = normalizeNumber(l.number);
    if (!num) continue;
    if (!grouped[num]) grouped[num] = { number: num, top: 0, bottom: 0 };
    grouped[num].top += toNonNegativeNumber(l.topAmount, 0);
    grouped[num].bottom += toNonNegativeNumber(l.bottomAmount, 0);
  }

  const rows = Object.values(grouped)
    .filter((g) => g.top > 0 || g.bottom > 0)
    .sort((a, b) => a.number.localeCompare(b.number));

  let totalTop = 0;
  let totalBottom = 0;
  const lines = rows.map((g) => {
    totalTop += g.top;
    totalBottom += g.bottom;
    if (g.top > 0 && g.bottom > 0) return `${g.number}=${g.top}x${g.bottom}`;
    if (g.top > 0) return `${g.number} บน ${g.top}`;
    return `${g.number} ล่าง ${g.bottom}`;
  });

  return {
    rows,
    lines,
    text: lines.join('\n'),
    totalTop,
    totalBottom,
    totalAll: totalTop + totalBottom,
  };
}

