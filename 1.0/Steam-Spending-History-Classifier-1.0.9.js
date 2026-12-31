// ==UserScript==
// @name         Steam 消费历史分类器
// @namespace    http://tampermonkey.net/
// @version      1.0.9
// @description  对Steam消费历史记录进行分类：直购、送礼、退款、内购、充值、买入、卖出
// @author       SmallFork
// @match        https://store.steampowered.com/account/history*
// @grant        none
// @license      MIT
// @downloadURL https://update.greasyfork.org/scripts/574770/Steam%20%E6%B6%88%E8%B4%B9%E5%8E%86%E5%8F%B2%E5%88%86%E7%B1%BB%E5%99%A8.user.js
// @updateURL https://update.greasyfork.org/scripts/574770/Steam%20%E6%B6%88%E8%B4%B9%E5%8E%86%E5%8F%B2%E5%88%86%E7%B1%BB%E5%99%A8.meta.js
// ==/UserScript==

(function() {
    'use strict';
 
    const CATEGORIES = [
        { id: 'store', color: '#3b82f6', label: '直购' },
        { id: 'gift', color: '#ec4899', label: '送礼' },
        { id: 'refund', color: '#f97316', label: '退款' },
        { id: 'ingame', color: '#06b6d4', label: '内购' },
        { id: 'convert', color: '#8b5cf6', label: '充值' },
        { id: 'market_buy', color: '#ef4444', label: '买入' },
        { id: 'market_sell', color: '#10b981', label: '卖出' }
    ];
    const ALL_TYPE = { id: 'all', color: '#66c0f4', label: '全部' };
    const PAGE_SIZE = 30;
    const SPENDING_CATS = new Set(['store', 'gift', 'ingame']);
    const SEP_BEFORE = new Set(['convert', 'market_buy']);
 
    // 货币配置：带前缀$的币种必须在USD前；CNY放最后（¥与日元共用）
    const CURRENCIES = [
        // 带前缀$的货币（必须在USD前匹配）
        { id: 'HKD',  label: '港币',       match: /HK\$\s*[\d,.]+/,                symbol: 'HK$' },
        { id: 'TWD',  label: '新台币',     match: /NT\$\s*[\d,.]+/,                symbol: 'NT$' },
        { id: 'AUD',  label: '澳元',       match: /A\$\s*[\d,.]+/,                 symbol: 'A$' },
        { id: 'CAD',  label: '加元',       match: /CDN\$\s*[\d,.]+/,               symbol: 'CDN$' },
        { id: 'NZD',  label: '新西兰元',   match: /NZ\$\s*[\d,.]+/,                symbol: 'NZ$' },
        { id: 'SGD',  label: '新加坡元',   match: /S\$\s*[\d,.]+/,                 symbol: 'S$' },
        { id: 'COL',  label: '哥伦比亚比索',match: /COL\$\s*[\d,.]+/,              symbol: 'COL$' },
        { id: 'CLP',  label: '智利比索',   match: /CLP\$\s*[\d,.]+/,               symbol: 'CLP$' },
        { id: 'MexP', label: '墨西哥比索', match: /Mex\$\s*[\d,.]+/,               symbol: 'Mex$' },
        { id: 'BRL',  label: '巴西雷亚尔', match: /R\$\s*[\d,.]+/,                 symbol: 'R$' },
        { id: 'UYU',  label: '乌拉圭比索', match: /\$U\s*[\d,.]+/,                 symbol: '$U' },
        // 纯$货币（USD及区域变体）
        { id: 'USD',  label: '美元',       match: /\$\s*[\d,.]+|[\d,.]+\s*USD/i,   symbol: '$' },
        // 后缀标识货币
        { id: 'EUR',  label: '欧元',       match: /€\s*[\d,.]+|[\d,.]+\s*€/,      symbol: '€' },
        { id: 'GBP',  label: '英镑',       match: /£\s*[\d,.]+/,                   symbol: '£' },
        { id: 'KRW',  label: '韩元',       match: /₩\s*[\d,.]+/,                   symbol: '₩' },
        { id: 'JPY',  label: '日元',       match: /JP¥\s*[\d,.]+|[\d,.]+\s*JPY/i, symbol: '¥' },
        { id: 'RUB',  label: '俄罗斯卢布', match: /[\d,.]+\s*₽/,                   symbol: '₽' },
        { id: 'UAH',  label: '乌克兰格里夫纳', match: /[\d,.]+\s*₴/,              symbol: '₴' },
        { id: 'INR',  label: '印度卢比',   match: /₹\s*[\d,.]+/,                   symbol: '₹' },
        { id: 'VND',  label: '越南盾',     match: /[\d,.]+\s*₫/,                   symbol: '₫' },
        { id: 'IDR',  label: '印尼卢比',   match: /Rp\s*[\d,.]+/i,                 symbol: 'Rp' },
        { id: 'PHP',  label: '菲律宾比索', match: /₱\s*[\d,.]+/,                   symbol: '₱' },
        { id: 'KZT',  label: '哈萨克斯坦腾格', match: /[\d,.]+\s*₸/,              symbol: '₸' },
        { id: 'THB',  label: '泰铢',       match: /฿\s*[\d,.]+/,                   symbol: '฿' },
        { id: 'MYR',  label: '马来西亚林吉特', match: /RM\s*[\d,.]+/i,             symbol: 'RM' },
        { id: 'CRC',  label: '哥斯达黎加科朗', match: /₡\s*[\d,.]+/,              symbol: '₡' },
        { id: 'PEN',  label: '秘鲁索尔',   match: /S\/\.\s*[\d,.]+/,               symbol: 'S/.' },
        { id: 'PLN',  label: '波兰兹罗提', match: /[\d,.]+\s*zł/i,                 symbol: 'zł' },
        { id: 'NOK',  label: '挪威克朗',   match: /[\d,.]+\s*kr/i,                 symbol: 'kr' },
        { id: 'CHF',  label: '瑞士法郎',   match: /CHF\s*[\d,.]+/i,                symbol: 'CHF' },
        { id: 'ILS',  label: '以色列新谢克尔', match: /₪\s*[\d,.]+/,              symbol: '₪' },
        { id: 'SAR',  label: '沙特里亚尔', match: /[\d,.]+\s*SR/i,                 symbol: 'SR' },
        { id: 'QAR',  label: '卡塔尔里亚尔', match: /[\d,.]+\s*QR/i,              symbol: 'QR' },
        { id: 'KWD',  label: '科威特第纳尔', match: /[\d,.]+\s*KD/i,              symbol: 'KD' },
        { id: 'AED',  label: '阿联酋迪拉姆', match: /[\d,.]+\s*AED/i,             symbol: 'AED' },
        { id: 'CNY',  label: '人民币',     match: /¥\s*[\d,.]+/,                   symbol: '¥', primary: true },
    ];
    const PRIMARY_CURRENCY = CURRENCIES.find(c => c.primary) || CURRENCIES[CURRENCIES.length - 1];
    const CURRENCY_MAP = new Map(CURRENCIES.map(c => [c.id, c]));

    // 支付方式配置（仅主货币CNY行才按支付方式分组）
    const PAYMENT_METHODS = [
        { id: 'wallet',  label: '钱包',   color: '#f59e0b' },
        { id: 'alipay',  label: '支付宝', color: '#60a5fa' },
        { id: 'wechat',  label: '微信',   color: '#34d399' },
    ];

    // ==================== 预计算 CSS ====================
    const STYLES = (() => {
        const rgba = (hex, a) => {
            const v = parseInt(hex.slice(1), 16);
            return `rgba(${v >> 16 & 255},${v >> 8 & 255},${v & 255},${a})`;
        };
        const F = '#steam-wallet-history-filter';
        const hover = CATEGORIES.map(c =>
            `table.wallet_history_table tbody tr[data-category="${c.id}"]{background-color:${rgba(c.color, .12)}}` +
            `table.wallet_history_table tbody tr[data-category="${c.id}"]:hover{background-color:${rgba(c.color, .22)}}`
        ).join('');
        const filter = CATEGORIES.map(c =>
            `table.wallet_history_table tbody.filter-${c.id} tr[data-category]:not([data-category="${c.id}"]){display:none!important}`
        ).join('');
        return `
            ${F}{margin:0 0 16px;padding:14px 18px;background:linear-gradient(to right,#1b2838,#2a475e);border-radius:8px;display:flex;flex-direction:column;gap:12px;box-shadow:0 4px 6px rgba(0,0,0,.3);position:sticky;top:0;z-index:100}
            ${F} .filter-row{display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap}
            ${F} button{border:2px solid transparent;border-radius:6px;background-color:#2a475e;color:#c7d5e0;cursor:pointer;font-weight:500;transition:all .2s ease;outline:none}
            ${F} button.filter-btn{font-size:14px;width:80px;height:36px;box-sizing:border-box;padding:0}
            ${F} button.pager-btn{height:36px;box-sizing:border-box;padding:0 16px;font-size:14px}
            ${F} button.active{background-color:var(--btn-color,#2a475e);color:#fff;border-color:var(--btn-color,#2a475e)}
            ${F} button:hover:not(:disabled){transform:translateY(-2px);box-shadow:0 4px 12px rgba(0,0,0,.4)}
            ${F} button:active:not(:disabled){transform:translateY(0)}
            ${F} button[data-action]:disabled{opacity:.4;cursor:not-allowed}
            ${F} button[data-action].active-mode{background-color:#66c0f4;color:#fff;border-color:#66c0f4}
            ${hover}${filter}
            table.wallet_history_table tbody.paginated tr[data-category]:not(.page-visible){display:none!important}
            table.wallet_history_table tbody.search-filtered tr[data-category]:not(.search-match){display:none!important}
            h2.pageheader{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;cursor:pointer}
            h2.pageheader .search-box{background:rgba(0,0,0,.2);border:1px solid #4a6a7a;border-radius:6px;padding:8px 14px;color:#c7d5e0;font-size:14px;outline:none;transition:all .2s ease;width:450px;margin-right:228px}
            h2.pageheader .search-box::placeholder{color:#8a9ba8}
            h2.pageheader .search-box:focus{border-color:#66c0f4;background:rgba(0,0,0,.3);box-shadow:0 0 0 2px rgba(102,192,244,.2)}
            ${F} .stat-row{display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:0 2px}
            ${F} .stat-item{display:flex;align-items:center;justify-content:center;font-size:13px;color:#c7d5e0;white-space:nowrap;box-sizing:border-box;height:28px;width:80px;cursor:pointer}
            ${F} .stat-sep{width:1px;height:16px;background:#4a6a7a;margin:0 2px;flex-shrink:0}
            ${F} .sec-toggle-btn:hover{color:#66c0f4}
            ${F} .sec-stat-row .stat-item,${F} .payment-stat-row .stat-item{font-style:italic;opacity:0.85}
            ${F} .sec-stat-row .stat-item{color:#8a9ba8}
            ${F} .sec-stat-row .sec-currency-label,${F} .payment-stat-row .pm-label{opacity:1}
            ${F} .stat-row .load-more-btn:hover{transform:translateY(-2px);box-shadow:0 4px 12px rgba(0,0,0,.4)}
            .page-info{display:inline-flex;align-items:center;gap:2px;font-size:13px;font-weight:500;white-space:nowrap}
            table.wallet_history_table tr{transition:background-color .2s ease}
            table.wallet_history_table td.wht_type div.wth_payment{display:inline;font-size:11px;color:#8a9ba8;margin-left:4px}
            table.wallet_history_table td.wht_type div:first-child{display:inline}
            table.wallet_history_table td.wht_total{min-width:100px}
            table.wallet_history_table td.wht_base_price{min-width:100px}
            table.wallet_history_table td.wht_base_price .wht_discounted_price{display:block;margin-top:2px}
        `;
    })();
 
    // ==================== 状态 ====================
    const disposers = [];
    let cachedTBody = null, tableObs = null, loadMoreObs = null;
    let debounceTimer = null, stableTimer = null, isProcessing = false;
 
    const counts = makeAmountMap();
    const amounts = makeAmountMap();
    const amountsByCurrency = new Map(); // 按需创建，不预初始化
    const amountsByPayment = new Map();  // 按支付方式分组（仅主货币）
    const paymentStats = new Map();      // 按需创建DOM行
    let currentFilter = 'all', filterClass = '';
    let searchQuery = '';
    let currentPage = 1, totalPages = 1, showAllMode = false;
    let showAmounts = true;
    let showSecondaryRow = false;
 
    const btnRefs = new Map();
    let statTotalEl = null;
    const statCountEls = new Map();
    const secondaryStats = new Map(); // 按需创建DOM行
    let secToggleBtn = null;
    let containerEl = null;
    let searchInputEl = null, prevBtnEl = null, nextBtnEl = null, showAllBtnEl = null, pageInputEl = null, pageTotalEl = null;
 
    // ==================== 工具函数 ====================
    function makeAmountMap() { return new Map([...CATEGORIES.map(c => [c.id, 0]), ['total', 0]]); }
    function makeAmountObj() { return { ...Object.fromEntries(CATEGORIES.map(c => [c.id, 0])), total: 0 }; }
    const getTBody = () => {
        if (cachedTBody && !cachedTBody.isConnected) cachedTBody = null;
        return cachedTBody || (cachedTBody = document.querySelector('table.wallet_history_table tbody'));
    };
 
    const waitFor = (sel, ms = 10000) => new Promise((res, rej) => {
        const el = document.querySelector(sel);
        if (el) return res(el);
        let done = false;
        const obs = new MutationObserver(() => {
            const e = document.querySelector(sel);
            if (e) { done = true; obs.disconnect(); clearTimeout(t); res(e); }
        });
        obs.observe(document.body, { childList: true, subtree: true });
        const t = setTimeout(() => { if (!done) { done = true; obs.disconnect(); rej(new Error('timeout')); } }, ms);
    });
 
    // 消费汇总计算：全部 = 直购 + 送礼 - 退款 + 内购
    const calcTotal = (cat, amt, total) =>
        cat === 'refund' ? total - amt : SPENDING_CATS.has(cat) ? total + amt : total;
 
    function classifyRow(row) {
        const typeCell = row.querySelector('td.wht_type');
        if (!typeCell) return 'other';
        const text = typeCell.textContent.trim();
        const itemText = (row.querySelector('td.wht_items')?.textContent ?? '').trim();
 
        if (/退款|Refund/i.test(text)) return 'refund';
        if (/转换|Convert/i.test(text)) return 'convert';
        if (/游戏内购买|In-Game\s*Purchase/i.test(text)) return 'ingame';
        if (/市场交易|Market\s*Transaction/i.test(text)) {
            const ct = (row.querySelector('td.wht_wallet_change')?.textContent ?? '').trim();
            if (ct.includes('+')) return 'market_sell';
            if (ct.includes('-')) return 'market_buy';
            return 'other';
        }
        if (/礼物购买|Gift\s*Purchase/i.test(text)) return 'gift';
        if (/购买|Purchase/i.test(text)) {
            return /钱包资金|Wallet/i.test(itemText) ? 'convert' : 'store';
        }
        return 'other';
    }
 
    function getDataRows() {
        const tb = getTBody();
        return tb ? Array.from(tb.querySelectorAll('tr.wallet_table_row')).filter(r =>
            r.id !== 'more_history' && !r.querySelector('th') && r.cells.length >= 4
        ) : [];
    }
 
    function detectCurrency(row) {
        if (row.dataset.currency) return row.dataset.currency;
        // 仅从总计列判断货币（变更列仅用于判断买入/卖出）
        const totalEl = row.querySelector('td.wht_total');
        if (totalEl) {
            const text = totalEl.textContent.trim();
            for (const cur of CURRENCIES) {
                if (cur.match.test(text)) { row.dataset.currency = cur.id; return cur.id; }
            }
        }
        row.dataset.currency = PRIMARY_CURRENCY.id;
        return PRIMARY_CURRENCY.id;
    }

    function detectPayment(row) {
        if (row.dataset.payment) return row.dataset.payment;
        const payEl = row.querySelector('td.wht_type .wth_payment');
        if (payEl) {
            const text = payEl.textContent.trim().toLowerCase();
            if (/支付宝|alipay/i.test(text)) { row.dataset.payment = 'alipay'; return 'alipay'; }
            if (/微信|wechat/i.test(text)) { row.dataset.payment = 'wechat'; return 'wechat'; }
            if (/钱包|wallet/i.test(text)) { row.dataset.payment = 'wallet'; return 'wallet'; }
        }
        row.dataset.payment = '';
        return '';
    }
 
    function parseAmount(row) {
        const td = row.querySelector('td.wht_total');
        if (!td) return 0;
        const m = td.textContent.trim().match(/[\d]+(?:[ ,.]\d+)*/);
        return m ? parseFloat(m[0].replace(/[ ,]/g, '')) || 0 : 0;
    }
 
    // ==================== 昵称功能 ====================
    function getNickname() {
        return document.querySelector('#account_pulldown')?.textContent.trim()
            || document.querySelector('#global_header .user_persona')?.textContent.trim() || '';
    }
 
    function updatePageTitle() {
        const nickname = getNickname();
        const pageHeader = document.querySelector('h2.pageheader');
        if (!nickname || !pageHeader) return;
 
        const originalTitle = pageHeader.dataset.originalTitle || pageHeader.textContent.trim();
        const newTitle = `${nickname} 的消费历史记录`;
 
        let titleSpan = pageHeader.querySelector('.page-title-text');
        if (!titleSpan) {
            titleSpan = document.createElement('span');
            titleSpan.className = 'page-title-text';
            titleSpan.textContent = newTitle;
            pageHeader.textContent = '';
            pageHeader.appendChild(titleSpan);
        } else {
            titleSpan.textContent = newTitle;
        }
 
        pageHeader.dataset.originalTitle = originalTitle;
        pageHeader.dataset.newTitle = newTitle;
 
        if (!titleSpan.hasAttribute('data-has-events')) {
            const clickHandler = e => {
                if (e.target.closest('.search-box')) return;
                const showOriginal = pageHeader.dataset.showOriginal === 'true';
                titleSpan.textContent = showOriginal ? pageHeader.dataset.newTitle : pageHeader.dataset.originalTitle;
                pageHeader.dataset.showOriginal = showOriginal ? 'false' : 'true';
            };
            pageHeader.addEventListener('click', clickHandler);
            titleSpan.setAttribute('data-has-events', 'true');
            disposers.push(() => pageHeader.removeEventListener('click', clickHandler));
        }
        document.title = newTitle;
    }
 
    // ==================== 核心处理 ====================
    function processAll() {
        if (isProcessing) return;
        isProcessing = true;
        markRows();
        recalcCounts();
        applyView();
        isProcessing = false;
    }
 
    const debouncedProcess = () => { clearTimeout(debounceTimer); debounceTimer = setTimeout(processAll, 200); };
 
    function markRows() {
        for (const row of getDataRows()) row.dataset.category = classifyRow(row);
    }
 
    function recalcCounts() {
        for (const k of counts.keys()) { counts.set(k, 0); amounts.set(k, 0); }
        amountsByCurrency.clear();
        amountsByPayment.clear();
        for (const row of getDataRows()) {
            const cat = row.dataset.category;
            if (!cat) continue;
            counts.set(cat, (counts.get(cat) || 0) + 1);
            counts.set('total', counts.get('total') + 1);
            const amt = parseAmount(row);
            const curId = detectCurrency(row);
            if (curId === PRIMARY_CURRENCY.id) {
                if (amounts.has(cat)) amounts.set(cat, amounts.get(cat) + amt);
                amounts.set('total', calcTotal(cat, amt, amounts.get('total')));
                // 按支付方式分组（仅主货币）
                const pm = detectPayment(row);
                if (pm) {
                    let pa = amountsByPayment.get(pm);
                    if (!pa) { pa = makeAmountMap(); amountsByPayment.set(pm, pa); }
                    if (pa.has(cat)) pa.set(cat, pa.get(cat) + amt);
                    pa.set('total', calcTotal(cat, amt, pa.get('total')));
                }
            } else {
                let am = amountsByCurrency.get(curId);
                if (!am) { am = makeAmountMap(); amountsByCurrency.set(curId, am); }
                if (am.has(cat)) am.set(cat, am.get(cat) + amt);
                am.set('total', calcTotal(cat, amt, am.get('total')));
            }
        }
    }
 
    // 按需获取或创建次要货币统计行
    function getSecStatRow(cur) {
        let info = secondaryStats.get(cur.id);
        if (info) return info;
        const elMap = new Map();
        const row = buildStatRow(elMap);
        row.classList.add('sec-stat-row');
        row.dataset.currency = cur.id;
        row.style.cssText = 'display:none;opacity:0.8;border-top:1px dashed #4a6a7a;padding-top:6px;margin-top:4px';
        appendRowLabel(row, cur.label, 'sec-currency-label', '#8a9ba8');
        if (containerEl) containerEl.appendChild(row);
        info = { rowEl: row, elMap };
        secondaryStats.set(cur.id, info);
        return info;
    }

    // 按需获取或创建支付方式统计行
    function getPaymentStatRow(pm) {
        let info = paymentStats.get(pm.id);
        if (info) return info;
        const elMap = new Map();
        const row = buildStatRow(elMap);
        row.classList.add('payment-stat-row');
        row.dataset.payment = pm.id;
        row.style.cssText = 'display:none;opacity:0.8;border-top:1px dashed #4a6a7a;padding-top:6px;margin-top:4px';
        appendRowLabel(row, pm.label, 'pm-label', pm.color);
        if (containerEl) containerEl.appendChild(row);
        info = { rowEl: row, elMap };
        paymentStats.set(pm.id, info);
        return info;
    }

    function appendRowLabel(row, text, cls, color) {
        const label = document.createElement('span');
        label.className = `stat-item ${cls}`;
        label.style.cssText = `width:auto;padding:0 6px;font-size:12px;font-style:normal;cursor:default;user-select:none;color:${color}`;
        label.textContent = text;
        row.appendChild(label);
    }
 
    function refreshStats(visRows, catCnt, catAmt, catAmtByCur, catAmtByPm) {
        const useSearch = searchQuery && visRows;
        // 有数据的次要货币ID集合
        const activeCurIds = new Set();
        for (const [curId, am] of amountsByCurrency) {
            const hasData = useSearch
                ? Object.values(catAmtByCur?.[curId] || {}).some(v => v > 0)
                : [...am.values()].some(v => v > 0);
            if (hasData) activeCurIds.add(curId);
        }
        // 有数据的支付方式ID集合
        const activePmIds = new Set();
        for (const [pmId, am] of amountsByPayment) {
            const hasData = useSearch
                ? Object.values(catAmtByPm?.[pmId] || {}).some(v => v > 0)
                : [...am.values()].some(v => v > 0);
            if (hasData) activePmIds.add(pmId);
        }
        const hasExpandable = activePmIds.size > 0 || activeCurIds.size > 0;

        // 隐藏所有已展开的行
        for (const m of [secondaryStats, paymentStats])
            for (const [, info] of m) { if (info.rowEl) info.rowEl.style.display = 'none'; }

        if (showAmounts) {
            const getPrimary = (key) => useSearch ? (catAmt?.[key] || 0) : amounts.get(key);
            if (statTotalEl) statTotalEl.textContent = `${PRIMARY_CURRENCY.symbol}${getPrimary('total').toFixed(2)}`;
            for (const c of CATEGORIES) {
                const el = statCountEls.get(c.id);
                if (el) el.textContent = `${PRIMARY_CURRENCY.symbol}${getPrimary(c.id).toFixed(2)}`;
            }
            if (secToggleBtn) {
                secToggleBtn.style.display = hasExpandable ? '' : 'none';
                secToggleBtn.textContent = showSecondaryRow ? '▾' : '▸';
            }
            if (showSecondaryRow) {
                const orderedRows = [];
                // 支付方式行
                for (const pm of PAYMENT_METHODS) {
                    if (!activePmIds.has(pm.id)) continue;
                    const getAmt = (key) => useSearch ? (catAmtByPm?.[pm.id]?.[key] || 0) : (amountsByPayment.get(pm.id)?.get(key) || 0);
                    orderedRows.push(fillStatRow(getPaymentStatRow(pm), getAmt, PRIMARY_CURRENCY.symbol));
                }
                // 次要货币行
                for (const curId of activeCurIds) {
                    const cur = CURRENCY_MAP.get(curId);
                    if (!cur) continue;
                    const getAmt = (key) => useSearch ? (catAmtByCur?.[cur.id]?.[key] || 0) : (amountsByCurrency.get(cur.id)?.get(key) || 0);
                    orderedRows.push(fillStatRow(getSecStatRow(cur), getAmt, cur.symbol));
                }
                for (const rowEl of orderedRows) {
                    if (containerEl) containerEl.appendChild(rowEl);
                    rowEl.style.display = 'flex';
                }
            }
        } else {
            if (statTotalEl) statTotalEl.textContent = useSearch ? visRows.length : counts.get('total');
            for (const c of CATEGORIES) {
                const el = statCountEls.get(c.id);
                if (el) el.textContent = useSearch ? (catCnt[c.id] || 0) : counts.get(c.id);
            }
            if (secToggleBtn) secToggleBtn.style.display = 'none';
        }
    }

    function fillStatRow(info, getAmt, symbol) {
        const totalEl = info.elMap.get('total');
        if (totalEl) totalEl.textContent = `${symbol}${getAmt('total').toFixed(2)}`;
        for (const c of CATEGORIES) {
            const el = info.elMap.get(c.id);
            const amt = getAmt(c.id);
            if (el) el.textContent = amt > 0 ? `${symbol}${amt.toFixed(2)}` : '-';
        }
        return info.rowEl;
    }
 
    // ==================== 筛选与分页 ====================
    function applyFilter(type) {
        const tb = getTBody();
        if (!tb) return;
        currentFilter = type;
        if (filterClass) tb.classList.remove(filterClass);
        filterClass = type !== 'all' ? `filter-${type}` : '';
        if (filterClass) tb.classList.add(filterClass);
        currentPage = 1;
        applyView();
    }
 
    function applyView() {
        const tb = getTBody();
        if (!tb) return;
        const allRows = getDataRows();
        const visRows = [];
        const catCnt = Object.fromEntries(CATEGORIES.map(c => [c.id, 0]));
        const catAmt = makeAmountObj();
        const catAmtByCur = {}; // 按需创建
        const catAmtByPm = {};  // 按支付方式分组

        for (const row of allRows) {
            if (!row.dataset.category) continue;
            const itemText = (row.querySelector('td.wht_items')?.textContent ?? '').toLowerCase();
            const matchSearch = !searchQuery || itemText.includes(searchQuery);
            if (searchQuery) row.classList.toggle('search-match', matchSearch);
            if (!matchSearch) continue;
            if (currentFilter !== 'all' && row.dataset.category !== currentFilter) continue;
            visRows.push(row);
            const cat = row.dataset.category;
            const amt = parseAmount(row);
            const curId = detectCurrency(row);
            if (cat in catCnt) catCnt[cat]++;
            if (curId === PRIMARY_CURRENCY.id) {
                if (cat in catAmt) catAmt[cat] += amt;
                catAmt.total = calcTotal(cat, amt, catAmt.total);
                // 按支付方式分组
                const pm = detectPayment(row);
                if (pm) {
                    if (!catAmtByPm[pm]) catAmtByPm[pm] = makeAmountObj();
                    const tgt = catAmtByPm[pm];
                    if (cat in tgt) tgt[cat] += amt;
                    tgt.total = calcTotal(cat, amt, tgt.total);
                }
            } else {
                if (!catAmtByCur[curId]) catAmtByCur[curId] = makeAmountObj();
                const tgt = catAmtByCur[curId];
                if (cat in tgt) tgt[cat] += amt;
                tgt.total = calcTotal(cat, amt, tgt.total);
            }
        }
 
        if (searchQuery) { tb.classList.add('search-filtered'); }
        else { tb.classList.remove('search-filtered'); allRows.forEach(r => r.classList.remove('search-match')); }
 
        refreshStats(visRows, catCnt, catAmt, catAmtByCur, catAmtByPm);
 
        for (const row of allRows) row.classList.remove('page-visible');
        if (showAllMode) {
            tb.classList.remove('paginated');
            totalPages = 1;
        } else {
            tb.classList.add('paginated');
            totalPages = Math.max(1, Math.ceil(visRows.length / PAGE_SIZE));
            currentPage = Math.min(Math.max(1, currentPage), totalPages);
            const start = (currentPage - 1) * PAGE_SIZE;
            for (let i = start; i < Math.min(start + PAGE_SIZE, visRows.length); i++) {
                visRows[i].classList.add('page-visible');
            }
        }
        updatePagerUI();
    }
 
    function updatePagerUI() {
        if (!prevBtnEl) return;
        if (showAllMode) {
            showAllBtnEl.textContent = '分页显示';
            showAllBtnEl.classList.add('active-mode');
            prevBtnEl.disabled = nextBtnEl.disabled = true;
            if (pageInputEl) { pageInputEl.value = 1; pageInputEl.disabled = true; }
        } else {
            showAllBtnEl.textContent = '显示全部';
            showAllBtnEl.classList.remove('active-mode');
            prevBtnEl.disabled = currentPage <= 1;
            nextBtnEl.disabled = currentPage >= totalPages;
            if (pageInputEl) { pageInputEl.value = currentPage; pageInputEl.disabled = false; }
        }
        if (pageTotalEl) pageTotalEl.textContent = totalPages;
    }
 
    // ==================== 加载更多监听 ====================
    function interceptLoadMore() {
        const btn = document.querySelector('#load_more_button');
        if (!btn || btn.dataset.intercepted) return;
        btn.dataset.intercepted = 'true';
        btn.addEventListener('click', () => waitForDataStable().then(processAll));
        // 监听按钮移除（加载完毕）
        if (loadMoreObs) loadMoreObs.disconnect();
        loadMoreObs = new MutationObserver(mutations => {
            for (const m of mutations) {
                for (const n of m.removedNodes) {
                    if (n === btn || (n.nodeType === 1 && n.contains(btn))) {
                        loadMoreObs.disconnect();
                        clearInterval(stableTimer); stableTimer = null;
                        setTimeout(processAll, 300);
                        setTimeout(interceptLoadMore, 500);
                        return;
                    }
                }
            }
        });
        if (btn.parentElement) loadMoreObs.observe(btn.parentElement, { childList: true, subtree: true });
    }
 
    function waitForDataStable() {
        return new Promise(resolve => {
            const tb = getTBody();
            if (!tb) { resolve(); return; }
            let last = tb.querySelectorAll('tr').length, stable = 0;
            clearInterval(stableTimer);
            stableTimer = setInterval(() => {
                const cur = tb.querySelectorAll('tr').length;
                if (cur === last) { if (++stable >= 3) { clearInterval(stableTimer); stableTimer = null; resolve(); } }
                else { last = cur; stable = 0; }
            }, 300);
        });
    }
 
    function startTableObserver() {
        if (tableObs) tableObs.disconnect();
        const tb = getTBody();
        if (!tb) return;
        tableObs = new MutationObserver(muts => {
            if (muts.some(m => Array.from(m.addedNodes).some(n => n.nodeType === 1 && n.nodeName === 'TR'))) {
                debouncedProcess();
            }
        });
        tableObs.observe(tb, { childList: true });
        disposers.push(() => { tableObs?.disconnect(); clearTimeout(debounceTimer); });
    }
 
    // ==================== UI 构建 ====================
    function buildUI() {
        const table = document.querySelector('table.wallet_history_table');
        if (!table || document.querySelector('#steam-wallet-history-filter')) return;
 
        document.querySelectorAll('.wallet_history_click_hint').forEach(el => el.remove());
 
        // 搜索框
        const header = document.querySelector('h2.pageheader');
        if (header) {
            header.style.display = 'flex';
            searchInputEl = Object.assign(document.createElement('input'), {
                type: 'text', className: 'search-box', placeholder: '搜索物品名称...'
            });
            header.appendChild(searchInputEl);
            let st = null;
            searchInputEl.addEventListener('input', e => {
                searchQuery = e.target.value.trim().toLowerCase();
                clearTimeout(st); st = setTimeout(() => { currentPage = 1; applyView(); }, 150);
            });
            searchInputEl.addEventListener('keydown', e => {
                if (e.key === 'Escape') { searchInputEl.value = ''; searchQuery = ''; applyView(); }
            });
        }
 
        const container = document.createElement('div');
        container.id = 'steam-wallet-history-filter';
        containerEl = container;
 
        // 控制行：筛选按钮 + 分页
        const ctrlRow = Object.assign(document.createElement('div'), { className: 'filter-row' });
        const filterGrp = Object.assign(document.createElement('div'), { style: 'display:flex;gap:10px;align-items:center;flex-wrap:wrap' });
 
        const allBtn = makeFilterBtn(ALL_TYPE);
        allBtn.classList.add('active');
        btnRefs.set('all', allBtn);
        filterGrp.appendChild(allBtn);
 
        for (const cat of CATEGORIES) {
            if (SEP_BEFORE.has(cat.id)) filterGrp.appendChild(makeBtnSep());
            const btn = makeFilterBtn(cat);
            btnRefs.set(cat.id, btn);
            filterGrp.appendChild(btn);
        }
        ctrlRow.appendChild(filterGrp);
 
        const sep = document.createElement('div');
        sep.style.cssText = 'width:1px;height:30px;background:#4a6a7a;margin:0 4px;flex-shrink:0';
        ctrlRow.appendChild(sep);
 
        const pagerGrp = Object.assign(document.createElement('div'), { style: 'display:flex;gap:6px;align-items:center;flex-wrap:wrap' });
        pagerGrp.append(...buildPager());
        ctrlRow.appendChild(pagerGrp);
        container.appendChild(ctrlRow);
 
        // 统计行（点击切换数量/金额）
        const statRow = buildStatRow(statCountEls);
        statRow.style.position = 'relative';
        statTotalEl = statCountEls.get('total');
 
        // 次要货币展开按钮
        secToggleBtn = document.createElement('span');
        secToggleBtn.className = 'stat-item sec-toggle-btn';
        secToggleBtn.style.cssText = 'width:auto;padding:0 8px;font-size:16px;cursor:pointer;user-select:none;color:#8a9ba8;transition:transform .2s ease';
        secToggleBtn.textContent = '▸';
        secToggleBtn.title = '展开/折叠次要货币统计';
        secToggleBtn.style.display = 'none';
        secToggleBtn.addEventListener('click', e => {
            e.stopPropagation();
            showSecondaryRow = !showSecondaryRow;
            applyView();
        });
        statRow.appendChild(secToggleBtn);
 
        // 点击统计行切换数量/金额模式
        statRow.addEventListener('click', () => {
            showAmounts = !showAmounts;
            if (!showAmounts) showSecondaryRow = false;
            applyView();
        });
 
        // 将官方"加载更多"按钮移到统计行右侧
        const loadMoreBtn = document.querySelector('#load_more_button');
        if (loadMoreBtn) {
            const statLoadSep = Object.assign(document.createElement('div'), { className: 'stat-sep' });
            statRow.appendChild(statLoadSep);
            loadMoreBtn.className = 'load-more-btn';
            loadMoreBtn.style.cssText = 'width:250px;height:36px;box-sizing:border-box;padding:0;font-size:14px;border:2px solid transparent;border-radius:6px;background-color:#2a475e;color:#c7d5e0;cursor:pointer;font-weight:500;transition:all .2s ease;outline:none;display:flex;align-items:center;justify-content:center;white-space:nowrap;position:absolute;right:100px';
            loadMoreBtn.addEventListener('click', e => e.stopPropagation());
            statRow.appendChild(loadMoreBtn);
        }
 
        container.appendChild(statRow);
 
        // 事件委托
        container.addEventListener('click', e => {
            const fb = e.target.closest('button[data-filter]');
            if (fb) { btnRefs.forEach(b => b.classList.remove('active')); fb.classList.add('active'); applyFilter(fb.dataset.filter); return; }
            const ab = e.target.closest('button[data-action]');
            if (!ab || ab.disabled) return;
            const a = ab.dataset.action;
            if (a === 'prev') { currentPage = Math.max(1, currentPage - 1); applyView(); }
            else if (a === 'next') { currentPage = Math.min(totalPages, currentPage + 1); applyView(); }
            else if (a === 'showAll') { showAllMode = !showAllMode; if (showAllMode) currentPage = 1; applyView(); }
        });
 
        table.parentNode.insertBefore(container, table);
        disposers.push(() => { container.remove(); searchInputEl?.remove(); });
 
        processAll();
        startTableObserver();
        interceptLoadMore();
        setInterval(interceptLoadMore, 2000);
    }
 
    // ==================== UI 辅助 ====================
    function makeStatItem(color) {
        const span = document.createElement('span');
        span.className = 'stat-item';
        if (color) span.style.color = color;
        return span;
    }
 
    function makeStatSep() {
        return Object.assign(document.createElement('div'), { className: 'stat-sep' });
    }
 
    function makeBtnSep() {
        return Object.assign(document.createElement('div'), { style: 'width:1px;height:24px;background:#4a6a7a;margin:0 2px;flex-shrink:0' });
    }
 
    function buildStatRow(elMap, totalColor) {
        const row = Object.assign(document.createElement('div'), { className: 'stat-row' });
        const totalWrap = makeStatItem(totalColor);
        const totalNum = document.createElement('strong');
        elMap.set('total', totalNum);
        totalWrap.appendChild(totalNum);
        row.appendChild(totalWrap);
        for (const c of CATEGORIES) {
            if (SEP_BEFORE.has(c.id)) row.appendChild(makeStatSep());
            const span = makeStatItem(c.color);
            const num = document.createElement('strong');
            elMap.set(c.id, num);
            span.appendChild(num);
            row.appendChild(span);
        }
        return row;
    }
 
    function makeFilterBtn(type) {
        const btn = document.createElement('button');
        btn.textContent = type.label;
        btn.dataset.filter = type.id;
        btn.className = 'filter-btn';
        btn.style.setProperty('--btn-color', type.color);
        return btn;
    }
 
    function buildPager() {
        prevBtnEl = Object.assign(document.createElement('button'), { textContent: '上一页', className: 'pager-btn' });
        prevBtnEl.dataset.action = 'prev';
        nextBtnEl = Object.assign(document.createElement('button'), { textContent: '下一页', className: 'pager-btn' });
        nextBtnEl.dataset.action = 'next';
        showAllBtnEl = Object.assign(document.createElement('button'), { textContent: '显示全部', className: 'pager-btn' });
        showAllBtnEl.dataset.action = 'showAll';
 
        const infoWrap = Object.assign(document.createElement('span'), { className: 'page-info' });
        const pInput = Object.assign(document.createElement('input'), { type: 'text', className: 'page-input' });
        pInput.style.cssText = 'width:36px;text-align:center;background:rgba(0,0,0,.3);border:1px solid #4a6a7a;border-radius:4px;color:#c7d5e0;font-size:13px;padding:2px 4px;outline:none';
        pInput.addEventListener('focus', () => { pInput.style.borderColor = '#66c0f4'; });
        pInput.addEventListener('blur', () => { pInput.style.borderColor = '#4a6a7a'; handlePageInput(pInput); });
        pInput.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); pInput.blur(); } });
 
        const sep = Object.assign(document.createElement('span'), { textContent: ' / ' });
        sep.style.color = '#8a9ba8';
        pageTotalEl = document.createElement('span');
        pageTotalEl.style.cssText = 'color:#c7d5e0;min-width:30px;display:inline-block;text-align:center';
 
        infoWrap.append(pInput, sep, pageTotalEl);
        pageInputEl = pInput;
 
        return [prevBtnEl, infoWrap, nextBtnEl, showAllBtnEl];
    }
 
    function handlePageInput(input) {
        const v = parseInt(input.value, 10);
        if (!isNaN(v) && v >= 1 && v <= totalPages && v !== currentPage) { currentPage = v; applyView(); }
        else input.value = currentPage;
    }
 
    // ==================== 初始化 ====================
    async function init() {
        const id = 'steam-wallet-history-styles';
        if (!document.getElementById(id)) {
            const style = document.createElement('style');
            style.id = id;
            style.textContent = STYLES;
            document.head.appendChild(style);
        }
        updatePageTitle();
        try { await waitFor('table.wallet_history_table tbody tr'); buildUI(); }
        catch (e) { console.warn('[消费历史分类器] 初始化失败:', e.message); }
    }
 
    document.readyState === 'loading'
        ? document.addEventListener('DOMContentLoaded', init)
        : init();
 
    window.addEventListener('pagehide', () => {
        for (const d of disposers) d();
        tableObs?.disconnect(); loadMoreObs?.disconnect();
        clearTimeout(debounceTimer); clearInterval(stableTimer);
    });
})();