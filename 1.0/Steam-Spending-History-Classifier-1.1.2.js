// ==UserScript==
// @name         Steam 消费历史分类器
// @namespace    http://tampermonkey.net/
// @version      1.1.2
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
        { id: 'HKD',  label: '港币',       match: /HK\$\s*[\d,. ]+/,                symbol: 'HK$' },
        { id: 'TWD',  label: '新台币',     match: /NT\$\s*[\d,. ]+/,                symbol: 'NT$' },
        { id: 'AUD',  label: '澳元',       match: /A\$\s*[\d,. ]+/,                 symbol: 'A$' },
        { id: 'CAD',  label: '加元',       match: /CDN\$\s*[\d,. ]+/,               symbol: 'CDN$' },
        { id: 'NZD',  label: '新西兰元',   match: /NZ\$\s*[\d,. ]+/,                symbol: 'NZ$' },
        { id: 'SGD',  label: '新加坡元',   match: /S\$\s*[\d,. ]+/,                 symbol: 'S$' },
        { id: 'COL',  label: '哥伦比亚比索',match: /COL\$\s*[\d,. ]+/,              symbol: 'COL$' },
        { id: 'CLP',  label: '智利比索',   match: /CLP\$\s*[\d,. ]+/,               symbol: 'CLP$' },
        { id: 'MexP', label: '墨西哥比索', match: /Mex\$\s*[\d,. ]+/,               symbol: 'Mex$' },
        { id: 'BRL',  label: '巴西雷亚尔', match: /R\$\s*[\d,. ]+/,                 symbol: 'R$' },
        { id: 'UYU',  label: '乌拉圭比索', match: /\$U\s*[\d,. ]+/,                 symbol: '$U' },
        // 纯$货币（USD及区域变体）
        { id: 'USD',  label: '美元',       match: /\$\s*[\d,. ]+|[\d,. ]+\s*USD/i,   symbol: '$' },
        // 后缀标识货币
        { id: 'EUR',  label: '欧元',       match: /€\s*[\d,. ]+|[\d,. ]+\s*€/,      symbol: '€' },
        { id: 'GBP',  label: '英镑',       match: /£\s*[\d,. ]+/,                   symbol: '£' },
        { id: 'KRW',  label: '韩元',       match: /₩\s*[\d,. ]+/,                   symbol: '₩' },
        { id: 'JPY',  label: '日元',       match: /JP¥\s*[\d,. ]+|[\d,. ]+\s*JPY/i, symbol: '¥' },
        { id: 'RUB',  label: '俄罗斯卢布', match: /[\d,. ]+\s*₽/,                   symbol: '₽' },
        { id: 'UAH',  label: '乌克兰格里夫纳', match: /[\d,. ]+\s*₴/,              symbol: '₴' },
        { id: 'INR',  label: '印度卢比',   match: /₹\s*[\d,. ]+/,                   symbol: '₹' },
        { id: 'VND',  label: '越南盾',     match: /[\d,. ]+\s*₫/,                   symbol: '₫' },
        { id: 'IDR',  label: '印尼卢比',   match: /Rp\s*[\d,. ]+/i,                 symbol: 'Rp' },
        { id: 'PHP',  label: '菲律宾比索', match: /₱\s*[\d,. ]+/,                   symbol: '₱' },
        { id: 'KZT',  label: '哈萨克斯坦腾格', match: /[\d,. ]+\s*₸/,              symbol: '₸' },
        { id: 'THB',  label: '泰铢',       match: /฿\s*[\d,. ]+/,                   symbol: '฿' },
        { id: 'MYR',  label: '马来西亚林吉特', match: /RM\s*[\d,. ]+/i,             symbol: 'RM' },
        { id: 'CRC',  label: '哥斯达黎加科朗', match: /₡\s*[\d,. ]+/,              symbol: '₡' },
        { id: 'PEN',  label: '秘鲁索尔',   match: /S\/\.\s*[\d,. ]+/,               symbol: 'S/.' },
        { id: 'PLN',  label: '波兰兹罗提', match: /[\d,. ]+\s*zł/i,                 symbol: 'zł' },
        { id: 'NOK',  label: '挪威克朗',   match: /[\d,. ]+\s*kr\b/i,               symbol: 'kr' },
        { id: 'CHF',  label: '瑞士法郎',   match: /CHF\s*[\d,. ]+/i,                symbol: 'CHF' },
        { id: 'ILS',  label: '以色列新谢克尔', match: /₪\s*[\d,. ]+/,              symbol: '₪' },
        { id: 'SAR',  label: '沙特里亚尔', match: /[\d,. ]+\s*SR/i,                 symbol: 'SR' },
        { id: 'QAR',  label: '卡塔尔里亚尔', match: /[\d,. ]+\s*QR/i,              symbol: 'QR' },
        { id: 'KWD',  label: '科威特第纳尔', match: /[\d,. ]+\s*KD/i,              symbol: 'KD' },
        { id: 'AED',  label: '阿联酋迪拉姆', match: /[\d,. ]+\s*AED/i,             symbol: 'AED' },
        { id: 'CNY',  label: '人民币',     match: /¥\s*[\d,. ]+/,                   symbol: '¥', primary: true },
    ];
    const PRIMARY_CURRENCY = CURRENCIES.find(c => c.primary) || CURRENCIES[CURRENCIES.length - 1];
    const CURRENCY_MAP = new Map(CURRENCIES.map(c => [c.id, c]));

    // 支付方式配置（仅主货币CNY行才按支付方式分组）
    const PAYMENT_METHODS = [
        { id: 'wallet',  label: '钱包',   color: '#f59e0b' },
        { id: 'alipay',  label: '支付宝', color: '#60a5fa' },
        { id: 'wechat',  label: '微信',   color: '#34d399' },
        { id: 'unionpay',label: '银联',   color: '#f472b6' },
        { id: 'other',   label: '其他',   color: '#94a3b8' },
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
            h2.pageheader .search-box{background:rgba(0,0,0,.2);border:1px solid #4a6a7a;border-radius:6px;padding:8px 14px;color:#c7d5e0;font-size:14px;outline:none;transition:all .2s ease;width:450px;margin-right:120px}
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

    // ==================== 状态辅助（须在 state 之前定义） ====================
    function makeAmountMap() { return new Map([...CATEGORIES.map(c => [c.id, 0]), ['total', 0]]); }

    // ==================== 统一状态对象 ====================
    const state = {
        disposers: [],
        observers: { table: null, loadMore: null },
        timers: { debounce: null, stable: null, intercept: null },
        isProcessing: false,
        cachedTBody: null,
        counts: makeAmountMap(),
        amounts: makeAmountMap(),
        amountsByCurrency: new Map(),
        amountsByPayment: new Map(),
        countsByCurrency: new Map(),
        countsByPayment: new Map(),
        currentFilter: 'all',
        filterClass: '',
        searchQuery: '',
        currentPage: 1,
        totalPages: 1,
        showAllMode: false,
        showAmounts: true,
        showSecondaryRow: false,
        btnRefs: new Map(),
        statTotalEl: null,
        statCountEls: new Map(),
        secondaryStats: new Map(),
        paymentStats: new Map(),
        secToggleBtn: null,
        containerEl: null,
        searchInputEl: null,
        prevBtnEl: null,
        nextBtnEl: null,
        showAllBtnEl: null,
        pageInputEl: null,
        pageTotalEl: null,
    };

    // ==================== 工具函数 ====================
    const getTBody = () => {
        if (state.cachedTBody && !state.cachedTBody.isConnected) state.cachedTBody = null;
        return state.cachedTBody || (state.cachedTBody = document.querySelector('table.wallet_history_table tbody'));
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
        if (row.dataset.payment !== undefined) return row.dataset.payment;
        const KNOWN_PM = { alipay: /支付宝|alipay/i, wechat: /微信|wechat/i, wallet: /钱包|wallet/i, unionpay: /银联|unionpay/i };
        const resolvePm = (text) => {
            for (const [id, re] of Object.entries(KNOWN_PM)) { if (re.test(text)) return id; }
            return text.length > 0 ? 'other' : '';
        };
        const payEl = row.querySelector('td.wht_type .wth_payment');
        if (payEl) {
            const divs = payEl.querySelectorAll('div');
            if (divs.length > 1) {
                const parts = [];
                for (const div of divs) {
                    const text = div.textContent.trim().toLowerCase();
                    const pm = resolvePm(text);
                    if (!pm) continue;
                    const amt = parseNumber(div.textContent.trim());
                    parts.push({ pm, amt });
                }
                if (parts.length > 1) {
                    row.dataset.payment = 'mixed';
                    row.dataset.paymentParts = JSON.stringify(parts);
                    return 'mixed';
                }
            }
            const text = payEl.textContent.trim().toLowerCase();
            const pm = resolvePm(text);
            if (pm) { row.dataset.payment = pm; return pm; }
        }
        row.dataset.payment = '';
        return '';
    }

    function parseNumber(text) {
        const m = text.match(/[\d]+(?:[ ,.]\d+)*/);
        if (!m) return 0;
        let s = m[0].replace(/ /g, '');
        const li = s.lastIndexOf('.'), ci = s.lastIndexOf(',');
        if (li > 0 && ci > 0) { s = li > ci ? s.replace(/,/g, '') : s.replace(/\./g, '').replace(',', '.'); }
        else { s = s.replace(/,/g, ''); }
        return parseFloat(s) || 0;
    }

    function parseAmount(row) {
        if (row.dataset.amount !== undefined) return parseFloat(row.dataset.amount) || 0;
        const td = row.querySelector('td.wht_total');
        if (!td) return 0;
        const val = parseNumber(td.textContent.trim());
        row.dataset.amount = val;
        return val;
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
            titleSpan.style.cssText = 'max-width:500px;overflow-wrap:break-word';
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
            state.disposers.push(() => pageHeader.removeEventListener('click', clickHandler));
        }
        document.title = newTitle;
    }

    // ==================== 核心处理 ====================
    function processAll() {
        if (state.isProcessing) return;
        state.isProcessing = true;
        markRows();
        recalcCounts();
        applyView();
        state.isProcessing = false;
    }

    const debouncedProcess = () => { clearTimeout(state.timers.debounce); state.timers.debounce = setTimeout(processAll, 200); };

    function markRows() {
        for (const row of getDataRows()) {
            row.dataset.category = classifyRow(row);
            // 缓存解析结果，避免 applyView 重复 DOM 查询
            row.dataset.itemText = (row.querySelector('td.wht_items')?.textContent ?? '').toLowerCase();
            row.dataset.currency = detectCurrency(row);
            row.dataset.payment = detectPayment(row);
            row.dataset.amount = parseAmount(row);
        }
    }

    // 通用行累加器：counts/amounts/amountsByCurrency/amountsByPayment 均为 Map
    function accumulateRow(row, counts, amounts, amtByCur, amtByPm, cntByCur, cntByPm) {
        const cat = row.dataset.category;
        if (!cat) return;
        if (counts) { counts.set(cat, (counts.get(cat) || 0) + 1); counts.set('total', counts.get('total') + 1); }
        const amt = parseAmount(row);
        const curId = row.dataset.currency || detectCurrency(row);
        if (curId === PRIMARY_CURRENCY.id) {
            if (amounts && amounts.has(cat)) amounts.set(cat, amounts.get(cat) + amt);
            if (amounts) amounts.set('total', calcTotal(cat, amt, amounts.get('total')));
            // 按支付方式分组（仅主货币）
            const pm = row.dataset.payment !== undefined ? row.dataset.payment : detectPayment(row);
            if (pm === 'mixed') {
                const parts = JSON.parse(row.dataset.paymentParts || '[]');
                for (const p of parts) {
                    addToAmtMap(amtByPm, p.pm, cat, p.amt);
                    addToCountMap(cntByPm, p.pm, cat);
                }
            } else if (pm) {
                addToAmtMap(amtByPm, pm, cat, amt);
                addToCountMap(cntByPm, pm, cat);
            }
        } else {
            addToAmtMap(amtByCur, curId, cat, amt);
            addToCountMap(cntByCur, curId, cat);
        }
    }

    function addToAmtMap(map, key, cat, amt) {
        let m = map.get(key);
        if (!m) { m = makeAmountMap(); map.set(key, m); }
        if (m.has(cat)) m.set(cat, m.get(cat) + amt);
        m.set('total', calcTotal(cat, amt, m.get('total')));
    }

    function addToCountMap(map, key, cat) {
        let m = map.get(key);
        if (!m) { m = makeAmountMap(); map.set(key, m); }
        m.set(cat, (m.get(cat) || 0) + 1);
        m.set('total', (m.get('total') || 0) + 1);
    }

    function resetAmountMap(m) { for (const k of m.keys()) m.set(k, 0); }

    function recalcCounts() {
        resetAmountMap(state.counts); resetAmountMap(state.amounts);
        state.amountsByCurrency.clear(); state.amountsByPayment.clear();
        state.countsByCurrency.clear(); state.countsByPayment.clear();
        for (const row of getDataRows()) accumulateRow(row, state.counts, state.amounts, state.amountsByCurrency, state.amountsByPayment, state.countsByCurrency, state.countsByPayment);
    }

    // 按需获取或创建次要货币统计行
    function getSecStatRow(cur) {
        let info = state.secondaryStats.get(cur.id);
        if (info) return info;
        const elMap = new Map();
        const row = buildStatRow(elMap);
        row.classList.add('sec-stat-row');
        row.dataset.currency = cur.id;
        row.style.cssText = 'display:none;opacity:0.8;border-top:1px dashed #4a6a7a;padding-top:6px;margin-top:4px';
        appendRowLabel(row, cur.label, 'sec-currency-label', '#8a9ba8');
        if (state.containerEl) state.containerEl.appendChild(row);
        info = { rowEl: row, elMap };
        state.secondaryStats.set(cur.id, info);
        return info;
    }

    // 按需获取或创建支付方式统计行
    function getPaymentStatRow(pm) {
        let info = state.paymentStats.get(pm.id);
        if (info) return info;
        const elMap = new Map();
        const row = buildStatRow(elMap);
        row.classList.add('payment-stat-row');
        row.dataset.payment = pm.id;
        row.style.cssText = 'display:none;opacity:0.8;border-top:1px dashed #4a6a7a;padding-top:6px;margin-top:4px';
        appendRowLabel(row, pm.label, 'pm-label', pm.color);
        if (state.containerEl) state.containerEl.appendChild(row);
        info = { rowEl: row, elMap };
        state.paymentStats.set(pm.id, info);
        return info;
    }

    function appendRowLabel(row, text, cls, color) {
        const label = document.createElement('span');
        label.className = `stat-item ${cls}`;
        label.style.cssText = `width:auto;padding:0 6px;font-size:12px;font-style:normal;cursor:default;user-select:none;color:${color}`;
        label.textContent = text;
        row.appendChild(label);
    }

    function refreshStats(visRows, catCnt, catAmt, catAmtByCur, catAmtByPm, catCntByCur, catCntByPm) {
        const useSearch = state.searchQuery && visRows;
        const activeCurIds = new Set(), activePmIds = new Set();
        // 金额和计数任一有数据即显示展开行
        for (const [curId, am] of state.amountsByCurrency) {
            const hasAmt = useSearch ? [...(catAmtByCur?.get(curId)?.values() || [])].some(v => v > 0) : [...am.values()].some(v => v > 0);
            const hasCnt = useSearch ? [...(catCntByCur?.get(curId)?.values() || [])].some(v => v > 0) : [...(state.countsByCurrency.get(curId)?.values() || [])].some(v => v > 0);
            if (hasAmt || hasCnt) activeCurIds.add(curId);
        }
        for (const [pmId, am] of state.amountsByPayment) {
            const hasAmt = useSearch ? [...(catAmtByPm?.get(pmId)?.values() || [])].some(v => v > 0) : [...am.values()].some(v => v > 0);
            const hasCnt = useSearch ? [...(catCntByPm?.get(pmId)?.values() || [])].some(v => v > 0) : [...(state.countsByPayment.get(pmId)?.values() || [])].some(v => v > 0);
            if (hasAmt || hasCnt) activePmIds.add(pmId);
        }
        const hasExpandable = activePmIds.size > 0 || activeCurIds.size > 0;

        // 隐藏所有已展开的行
        for (const m of [state.secondaryStats, state.paymentStats]) {
            for (const [, info] of m) { if (info.rowEl) info.rowEl.style.display = 'none'; }
        }

        if (state.showAmounts) {
            const getPrimary = (key) => useSearch ? (catAmt.get(key) || 0) : state.amounts.get(key);
            if (state.statTotalEl) state.statTotalEl.textContent = `${PRIMARY_CURRENCY.symbol}${getPrimary('total').toFixed(2)}`;
            for (const c of CATEGORIES) {
                const el = state.statCountEls.get(c.id);
                if (el) el.textContent = `${PRIMARY_CURRENCY.symbol}${getPrimary(c.id).toFixed(2)}`;
            }
            if (state.secToggleBtn) {
                state.secToggleBtn.style.display = hasExpandable ? '' : 'none';
                state.secToggleBtn.textContent = state.showSecondaryRow ? '▾' : '▸';
            }
            if (state.showSecondaryRow) {
                const orderedRows = [];
                // 支付方式行
                for (const pm of PAYMENT_METHODS) {
                    if (!activePmIds.has(pm.id)) continue;
                    const getAmt = (key) => useSearch ? (catAmtByPm?.get(pm.id)?.get(key) || 0) : (state.amountsByPayment.get(pm.id)?.get(key) || 0);
                    orderedRows.push(fillStatRow(getPaymentStatRow(pm), getAmt, PRIMARY_CURRENCY.symbol, false));
                }
                // 次要货币行
                for (const curId of activeCurIds) {
                    const cur = CURRENCY_MAP.get(curId);
                    if (!cur) continue;
                    const getAmt = (key) => useSearch ? (catAmtByCur?.get(cur.id)?.get(key) || 0) : (state.amountsByCurrency.get(cur.id)?.get(key) || 0);
                    orderedRows.push(fillStatRow(getSecStatRow(cur), getAmt, cur.symbol, false));
                }
                for (const rowEl of orderedRows) {
                    if (state.containerEl) state.containerEl.appendChild(rowEl);
                    rowEl.style.display = 'flex';
                }
            }
        } else {
            if (state.statTotalEl) state.statTotalEl.textContent = useSearch ? visRows.length : state.counts.get('total');
            for (const c of CATEGORIES) {
                const el = state.statCountEls.get(c.id);
                if (el) el.textContent = useSearch ? (catCnt.get(c.id) || 0) : state.counts.get(c.id);
            }
            if (state.secToggleBtn) {
                state.secToggleBtn.style.display = hasExpandable ? '' : 'none';
                state.secToggleBtn.textContent = state.showSecondaryRow ? '▾' : '▸';
            }
            if (state.showSecondaryRow) {
                const orderedRows = [];
                // 支付方式行
                for (const pm of PAYMENT_METHODS) {
                    if (!activePmIds.has(pm.id)) continue;
                    const getCnt = (key) => useSearch ? (catCntByPm?.get(pm.id)?.get(key) || 0) : (state.countsByPayment.get(pm.id)?.get(key) || 0);
                    orderedRows.push(fillStatRow(getPaymentStatRow(pm), getCnt, '', true));
                }
                // 次要货币行
                for (const curId of activeCurIds) {
                    const cur = CURRENCY_MAP.get(curId);
                    if (!cur) continue;
                    const getCnt = (key) => useSearch ? (catCntByCur?.get(cur.id)?.get(key) || 0) : (state.countsByCurrency.get(cur.id)?.get(key) || 0);
                    orderedRows.push(fillStatRow(getSecStatRow(cur), getCnt, '', true));
                }
                for (const rowEl of orderedRows) {
                    if (state.containerEl) state.containerEl.appendChild(rowEl);
                    rowEl.style.display = 'flex';
                }
            }
        }
    }

    function fillStatRow(info, getVal, symbol, isCount) {
        const totalEl = info.elMap.get('total');
        if (totalEl) totalEl.textContent = isCount ? getVal('total') : `${symbol}${getVal('total').toFixed(2)}`;
        for (const c of CATEGORIES) {
            const el = info.elMap.get(c.id);
            const val = getVal(c.id);
            if (el) el.textContent = isCount ? (val || '-') : (val > 0 ? `${symbol}${val.toFixed(2)}` : '-');
        }
        return info.rowEl;
    }

    // ==================== 筛选与分页 ====================
    function applyFilter(type) {
        const tb = getTBody();
        if (!tb) return;
        state.currentFilter = type;
        if (state.filterClass) tb.classList.remove(state.filterClass);
        state.filterClass = type !== 'all' ? `filter-${type}` : '';
        if (state.filterClass) tb.classList.add(state.filterClass);
        state.currentPage = 1;
        applyView();
    }

    function applyView() {
        const tb = getTBody();
        if (!tb) return;
        const allRows = getDataRows();
        const visRows = [];
        const catCnt = makeAmountMap();
        const catAmt = makeAmountMap();
        const catAmtByCur = new Map();
        const catAmtByPm = new Map();
        const catCntByCur = new Map();
        const catCntByPm = new Map();

        for (const row of allRows) {
            if (!row.dataset.category) continue;
            const itemText = row.dataset.itemText || '';
            const matchSearch = !state.searchQuery || itemText.includes(state.searchQuery);
            if (state.searchQuery) row.classList.toggle('search-match', matchSearch);
            if (!matchSearch) continue;
            if (state.currentFilter !== 'all' && row.dataset.category !== state.currentFilter) continue;
            visRows.push(row);
            accumulateRow(row, catCnt, catAmt, catAmtByCur, catAmtByPm, catCntByCur, catCntByPm);
        }

        if (state.searchQuery) { tb.classList.add('search-filtered'); }
        else { tb.classList.remove('search-filtered'); allRows.forEach(r => r.classList.remove('search-match')); }

        refreshStats(visRows, catCnt, catAmt, catAmtByCur, catAmtByPm, catCntByCur, catCntByPm);

        for (const row of allRows) row.classList.remove('page-visible');
        if (state.showAllMode) {
            tb.classList.remove('paginated');
            state.totalPages = 1;
        } else {
            tb.classList.add('paginated');
            state.totalPages = Math.max(1, Math.ceil(visRows.length / PAGE_SIZE));
            state.currentPage = Math.min(Math.max(1, state.currentPage), state.totalPages);
            const start = (state.currentPage - 1) * PAGE_SIZE;
            for (let i = start; i < Math.min(start + PAGE_SIZE, visRows.length); i++) {
                visRows[i].classList.add('page-visible');
            }
        }
        updatePagerUI();
    }

    function updatePagerUI() {
        if (!state.prevBtnEl) return;
        if (state.showAllMode) {
            state.showAllBtnEl.textContent = '分页显示';
            state.showAllBtnEl.classList.add('active-mode');
            state.prevBtnEl.disabled = state.nextBtnEl.disabled = true;
            if (state.pageInputEl) { state.pageInputEl.value = 1; state.pageInputEl.disabled = true; }
        } else {
            state.showAllBtnEl.textContent = '显示全部';
            state.showAllBtnEl.classList.remove('active-mode');
            state.prevBtnEl.disabled = state.currentPage <= 1;
            state.nextBtnEl.disabled = state.currentPage >= state.totalPages;
            if (state.pageInputEl) { state.pageInputEl.value = state.currentPage; state.pageInputEl.disabled = false; }
        }
        if (state.pageTotalEl) state.pageTotalEl.textContent = state.totalPages;
    }

    // ==================== 加载更多监听 ====================
    function interceptLoadMore() {
        const btn = document.querySelector('#load_more_button');
        if (!btn || btn.dataset.intercepted) return;
        btn.dataset.intercepted = 'true';
        btn.addEventListener('click', () => waitForDataStable().then(processAll));
        // 监听按钮移除（加载完毕）
        if (state.observers.loadMore) state.observers.loadMore.disconnect();
        state.observers.loadMore = new MutationObserver(mutations => {
            for (const m of mutations) {
                for (const n of m.removedNodes) {
                    if (n === btn || (n.nodeType === 1 && n.contains(btn))) {
                        state.observers.loadMore.disconnect();
                        clearInterval(state.timers.stable); state.timers.stable = null;
                        setTimeout(processAll, 300);
                        setTimeout(interceptLoadMore, 500);
                        return;
                    }
                }
            }
        });
        if (btn.parentElement) state.observers.loadMore.observe(btn.parentElement, { childList: true, subtree: true });
    }

    function waitForDataStable() {
        return new Promise(resolve => {
            const tb = getTBody();
            if (!tb) { resolve(); return; }
            let last = tb.querySelectorAll('tr').length, stable = 0;
            clearInterval(state.timers.stable);
            state.timers.stable = setInterval(() => {
                const cur = tb.querySelectorAll('tr').length;
                if (cur === last) { if (++stable >= 3) { clearInterval(state.timers.stable); state.timers.stable = null; resolve(); } }
                else { last = cur; stable = 0; }
            }, 300);
        });
    }

    function startTableObserver() {
        if (state.observers.table) state.observers.table.disconnect();
        const tb = getTBody();
        if (!tb) return;
        state.observers.table = new MutationObserver(muts => {
            if (muts.some(m => Array.from(m.addedNodes).some(n => n.nodeType === 1 && n.nodeName === 'TR'))) {
                debouncedProcess();
            }
        });
        state.observers.table.observe(tb, { childList: true });
        state.disposers.push(() => { state.observers.table?.disconnect(); clearTimeout(state.timers.debounce); });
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
            state.searchInputEl = Object.assign(document.createElement('input'), {
                type: 'text', className: 'search-box', placeholder: '搜索物品名称...'
            });
            header.appendChild(state.searchInputEl);
            let st = null;
            state.searchInputEl.addEventListener('input', e => {
                state.searchQuery = e.target.value.trim().toLowerCase();
                clearTimeout(st); st = setTimeout(() => { state.currentPage = 1; applyView(); }, 150);
            });
            state.searchInputEl.addEventListener('keydown', e => {
                if (e.key === 'Escape') { state.searchInputEl.value = ''; state.searchQuery = ''; applyView(); }
            });
        }

        const container = document.createElement('div');
        container.id = 'steam-wallet-history-filter';
        state.containerEl = container;

        // 控制行：筛选按钮 + 分页
        const ctrlRow = Object.assign(document.createElement('div'), { className: 'filter-row' });
        const filterGrp = Object.assign(document.createElement('div'), { style: 'display:flex;gap:10px;align-items:center;flex-wrap:wrap' });

        const allBtn = makeFilterBtn(ALL_TYPE);
        allBtn.classList.add('active');
        state.btnRefs.set('all', allBtn);
        filterGrp.appendChild(allBtn);

        for (const cat of CATEGORIES) {
            if (SEP_BEFORE.has(cat.id)) filterGrp.appendChild(makeBtnSep());
            const btn = makeFilterBtn(cat);
            state.btnRefs.set(cat.id, btn);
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
        const statRow = buildStatRow(state.statCountEls);
        statRow.style.position = 'relative';
        state.statTotalEl = state.statCountEls.get('total');

        // 次要货币展开按钮
        state.secToggleBtn = document.createElement('span');
        state.secToggleBtn.className = 'stat-item sec-toggle-btn';
        state.secToggleBtn.style.cssText = 'width:auto;padding:0 8px;font-size:16px;cursor:pointer;user-select:none;color:#8a9ba8;transition:transform .2s ease';
        state.secToggleBtn.textContent = '▸';
        state.secToggleBtn.title = '展开/折叠次要货币统计';
        state.secToggleBtn.style.display = 'none';
        state.secToggleBtn.addEventListener('click', e => {
            e.stopPropagation();
            state.showSecondaryRow = !state.showSecondaryRow;
            applyView();
        });
        statRow.appendChild(state.secToggleBtn);

        // 点击统计行切换数量/金额模式
        statRow.addEventListener('click', () => {
            state.showAmounts = !state.showAmounts;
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
            if (fb) { state.btnRefs.forEach(b => b.classList.remove('active')); fb.classList.add('active'); applyFilter(fb.dataset.filter); return; }
            const ab = e.target.closest('button[data-action]');
            if (!ab || ab.disabled) return;
            const a = ab.dataset.action;
            if (a === 'prev') { state.currentPage = Math.max(1, state.currentPage - 1); applyView(); }
            else if (a === 'next') { state.currentPage = Math.min(state.totalPages, state.currentPage + 1); applyView(); }
            else if (a === 'showAll') { state.showAllMode = !state.showAllMode; if (state.showAllMode) state.currentPage = 1; applyView(); }
        });

        table.parentNode.insertBefore(container, table);
        state.disposers.push(() => { container.remove(); state.searchInputEl?.remove(); });

        processAll();
        startTableObserver();
        interceptLoadMore();
        state.timers.intercept = setInterval(interceptLoadMore, 2000);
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
        state.prevBtnEl = Object.assign(document.createElement('button'), { textContent: '上一页', className: 'pager-btn' });
        state.prevBtnEl.dataset.action = 'prev';
        state.nextBtnEl = Object.assign(document.createElement('button'), { textContent: '下一页', className: 'pager-btn' });
        state.nextBtnEl.dataset.action = 'next';
        state.showAllBtnEl = Object.assign(document.createElement('button'), { textContent: '显示全部', className: 'pager-btn' });
        state.showAllBtnEl.dataset.action = 'showAll';

        const infoWrap = Object.assign(document.createElement('span'), { className: 'page-info' });
        const pInput = Object.assign(document.createElement('input'), { type: 'text', className: 'page-input' });
        pInput.style.cssText = 'width:36px;text-align:center;background:rgba(0,0,0,.3);border:1px solid #4a6a7a;border-radius:4px;color:#c7d5e0;font-size:13px;padding:2px 4px;outline:none';
        pInput.addEventListener('focus', () => { pInput.style.borderColor = '#66c0f4'; });
        pInput.addEventListener('blur', () => { pInput.style.borderColor = '#4a6a7a'; handlePageInput(pInput); });
        pInput.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); pInput.blur(); } });

        const sep = Object.assign(document.createElement('span'), { textContent: ' / ' });
        sep.style.color = '#8a9ba8';
        state.pageTotalEl = document.createElement('span');
        state.pageTotalEl.style.cssText = 'color:#c7d5e0;min-width:30px;display:inline-block;text-align:center';

        infoWrap.append(pInput, sep, state.pageTotalEl);
        state.pageInputEl = pInput;

        return [state.prevBtnEl, infoWrap, state.nextBtnEl, state.showAllBtnEl];
    }

    function handlePageInput(input) {
        const v = parseInt(input.value, 10);
        if (!isNaN(v) && v >= 1 && v <= state.totalPages && v !== state.currentPage) { state.currentPage = v; applyView(); }
        else input.value = state.currentPage;
    }

    // ==================== 面包屑导航 ====================
    function addBreadcrumbLink() {
        const currentSpan = document.querySelector('.blockbg .breadcrumb_current_page');
        if (!currentSpan || currentSpan.dataset.breadcrumbAdded) return;
        currentSpan.dataset.breadcrumbAdded = 'true';

        const sep = document.createElement('span');
        sep.className = 'breadcrumb_separator';
        sep.textContent = '>';

        const link = document.createElement('a');
        link.href = 'https://store.steampowered.com/account/licenses/';
        link.textContent = '许可和产品序列号激活';
        link.dataset.panel = '{"noFocusRing":true}';

        const parent = currentSpan.parentElement;
        parent.appendChild(sep);
        parent.appendChild(link);
    }

    // ==================== 样式注入 ====================

    function injectStyles() {
        const id = 'steam-wallet-history-styles';
        if (document.getElementById(id)) return;
        const style = document.createElement('style'); style.id = id; style.textContent = STYLES;
        document.head.appendChild(style); state.disposers.push(() => style.remove());
    }

    // ==================== 初始化 ====================
    async function init() {
        injectStyles();
        updatePageTitle();
        addBreadcrumbLink();
        try { await waitFor('table.wallet_history_table tbody tr'); buildUI(); }
        catch (e) { console.warn('[消费历史分类器] 初始化失败:', e.message); }
    }

    document.readyState === 'loading'
        ? document.addEventListener('DOMContentLoaded', init)
        : init();

    window.addEventListener('pagehide', () => {
        for (const d of state.disposers) d();
        state.observers.table?.disconnect(); state.observers.loadMore?.disconnect();
        clearTimeout(state.timers.debounce); clearInterval(state.timers.stable); clearInterval(state.timers.intercept);
    });
})();
