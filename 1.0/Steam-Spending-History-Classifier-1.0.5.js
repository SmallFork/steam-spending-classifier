// ==UserScript==
// @name         Steam 消费历史分类器
// @namespace    http://tampermonkey.net/
// @version      1.0.5
// @description  对Steam消费历史记录进行分类：直购、送礼、退款、内购、充值、买入、卖出
// @author       SmallFork
// @match        https://store.steampowered.com/account/history
// @match        https://store.steampowered.com/account/history/*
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

    // ==================== 预计算 CSS ====================
    const STYLES = (() => {
        const rgba = (hex, a) => {
            const v = parseInt(hex.slice(1), 16);
            return `rgba(${v >> 16 & 255},${v >> 8 & 255},${v & 255},${a})`;
        };
        const hover = CATEGORIES.map(c =>
            `table.wallet_history_table tbody tr[data-category="${c.id}"]{background-color:${rgba(c.color, .12)}}` +
            `table.wallet_history_table tbody tr[data-category="${c.id}"]:hover{background-color:${rgba(c.color, .22)}}`
        ).join('');
        const filter = CATEGORIES.map(c =>
            `table.wallet_history_table tbody.filter-${c.id} tr[data-category]:not([data-category="${c.id}"]){display:none!important}`
        ).join('');
        return `
            #steam-wallet-history-filter{margin:0 0 16px;padding:14px 18px;background:linear-gradient(to right,#1b2838,#2a475e);border-radius:8px;display:flex;flex-direction:column;gap:12px;box-shadow:0 4px 6px rgba(0,0,0,.3);position:sticky;top:0;z-index:100}
            #steam-wallet-history-filter .filter-row{display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap}
            #steam-wallet-history-filter .filter-row:first-child{justify-content:flex-start}
            #steam-wallet-history-filter button{border:2px solid transparent;border-radius:6px;background-color:#2a475e;color:#c7d5e0;cursor:pointer;font-weight:500;transition:all .2s ease;outline:none}
            #steam-wallet-history-filter button.filter-btn{font-size:14px}
            #steam-wallet-history-filter button.pager-btn{padding:8px 16px;font-size:13px}
            #steam-wallet-history-filter button.active{background-color:var(--btn-color,#2a475e);color:#fff;border-color:var(--btn-color,#2a475e)}
            #steam-wallet-history-filter button:hover:not(:disabled){transform:translateY(-2px);box-shadow:0 4px 12px rgba(0,0,0,.4)}
            #steam-wallet-history-filter button:active:not(:disabled){transform:translateY(0)}
            #steam-wallet-history-filter button[data-action]:disabled{opacity:.4;cursor:not-allowed}
            #steam-wallet-history-filter button[data-action].active-mode{background-color:#66c0f4;color:#fff;border-color:#66c0f4}
            ${hover}${filter}
            table.wallet_history_table tbody.paginated tr[data-category]:not(.page-visible){display:none!important}
            table.wallet_history_table tbody.search-filtered tr[data-category]:not(.search-match){display:none!important}
            h2.pageheader{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;cursor:pointer}
            h2.pageheader .search-box{background:rgba(0,0,0,.2);border:1px solid #4a6a7a;border-radius:6px;padding:8px 14px;color:#c7d5e0;font-size:14px;outline:none;transition:all .2s ease;width:450px;margin-right:228px}
            h2.pageheader .search-box::placeholder{color:#8a9ba8}
            h2.pageheader .search-box:focus{border-color:#66c0f4;background:rgba(0,0,0,.3);box-shadow:0 0 0 2px rgba(102,192,244,.2)}
            #steam-wallet-history-filter .stat-row{display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:0 2px}
            #steam-wallet-history-filter .stat-item{display:flex;align-items:center;justify-content:center;font-size:13px;color:#c7d5e0;white-space:nowrap;box-sizing:border-box;height:28px;width:80px;cursor:pointer}
            #steam-wallet-history-filter button.filter-btn{width:80px;height:36px;box-sizing:border-box;padding:0}
            #steam-wallet-history-filter .stat-row .stat-sep{width:1px;height:16px;background:#4a6a7a;margin:0 2px;flex-shrink:0}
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
    let cachedTBody = null;
    let tableObs = null, loadMoreObs = null;
    let debounceTimer = null, stableTimer = null;
    let isProcessing = false;

    const counts = new Map([...CATEGORIES.map(c => [c.id, 0]), ['total', 0]]);
    const amounts = new Map([...CATEGORIES.map(c => [c.id, 0]), ['total', 0]]);
    let currentFilter = 'all', filterClass = '';
    let searchQuery = '';
    let currentPage = 1, totalPages = 1, showAllMode = false;
    let showAmounts = false;

    const btnRefs = new Map();
    let statTotalEl = null;
    const statCountEls = new Map();
    let searchInputEl = null, prevBtnEl = null, nextBtnEl = null, showAllBtnEl = null, pageInputEl = null, pageTotalEl = null;

    // ==================== 昵称功能 ====================

    function getNickname() {
        return document.querySelector('#account_pulldown')?.textContent.trim()
            || document.querySelector('#global_header .user_persona')?.textContent.trim() || '';
    }

    function updatePageTitle() {
        const nickname = getNickname();
        if (!nickname) return;
        const pageHeader = document.querySelector('h2.pageheader');
        if (!pageHeader) return;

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

    // ==================== 工具函数 ====================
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

    function classifyRow(row) {
        const typeCell = row.querySelector('td.wht_type');
        if (!typeCell) return 'other';
        const text = typeCell.textContent.trim();
        const itemText = (row.querySelector('td.wht_items')?.textContent ?? '').trim();

        if (/退款|Refund/i.test(text)) return 'refund';
        if (/转换|Convert/i.test(text)) return 'convert';
        if (/游戏内购买|In-Game\s*Purchase/i.test(text)) return 'ingame';
        if (/市场交易|Market\s*Transaction/i.test(text)) {
            const change = row.querySelector('td.wht_wallet_change');
            const ct = change ? change.textContent.trim() : '';
            if (ct.includes('+')) return 'market_sell';
            if (ct.includes('-')) return 'market_buy';
            return 'other';
        }
        if (/礼物购买|Gift\s*Purchase/i.test(text)) return 'gift';
        // 类型为"购买"但物品含"钱包资金"的是充值转换，归入"转换"
        if (/购买|Purchase/i.test(text)) {
            if (/钱包资金|Wallet/i.test(itemText)) return 'convert';
            return 'store';
        }
        return 'other';
    }

    function getDataRows() {
        const tb = getTBody();
        return tb ? Array.from(tb.querySelectorAll('tr.wallet_table_row')).filter(r =>
            r.id !== 'more_history' && !r.querySelector('th') && r.cells.length >= 4
        ) : [];
    }

    // ==================== 核心处理 ====================
    function processAll() {
        if (isProcessing) return;
        isProcessing = true;
        markRows();
        recalcCounts();
        lockStatWidths();
        applyView();
        isProcessing = false;
    }

    const debouncedProcess = () => { clearTimeout(debounceTimer); debounceTimer = setTimeout(processAll, 200); };

    function markRows() {
        for (const row of getDataRows()) row.dataset.category = classifyRow(row);
    }

    function recalcCounts() {
        for (const k of counts.keys()) { counts.set(k, 0); amounts.set(k, 0); }
        const spendingCats = new Set(['store', 'gift', 'ingame']);
        for (const row of getDataRows()) {
            const cat = row.dataset.category;
            if (cat && counts.has(cat)) counts.set(cat, counts.get(cat) + 1);
            counts.set('total', counts.get('total') + 1);
            const amt = parseAmount(row);
            if (cat && amounts.has(cat)) amounts.set(cat, amounts.get(cat) + amt);
            if (cat === 'refund') amounts.set('total', amounts.get('total') - amt);
            else if (spendingCats.has(cat)) amounts.set('total', amounts.get('total') + amt);
        }
    }

    function parseAmount(row) {
        const td = row.querySelector('td.wht_total');
        if (!td) return 0;
        const text = td.textContent.trim();
        const m = text.match(/[\d,.]+/);
        return m ? parseFloat(m[0].replace(/,/g, '')) || 0 : 0;
    }

    function lockStatWidths() {}

    function refreshStats(visRows, catCnt, catAmt) {
        const useSearch = searchQuery && visRows;
        if (showAmounts) {
            if (statTotalEl) statTotalEl.textContent = `¥${(useSearch ? catAmt.total : amounts.get('total')).toFixed(2)}`;
            for (const c of CATEGORIES) {
                const el = statCountEls.get(c.id);
                if (el) { el.textContent = `¥${(useSearch ? (catAmt[c.id] || 0) : amounts.get(c.id)).toFixed(2)}`; }
            }
        } else {
            if (statTotalEl) statTotalEl.textContent = useSearch ? visRows.length : counts.get('total');
            for (const c of CATEGORIES) {
                const el = statCountEls.get(c.id);
                if (el) { el.textContent = useSearch ? (catCnt[c.id] || 0) : counts.get(c.id); }
            }
        }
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
        const catAmt = Object.fromEntries(CATEGORIES.map(c => [c.id, 0]));
        catAmt.total = 0;

        for (const row of allRows) {
            if (!row.dataset.category) continue;
            const itemText = (row.querySelector('td.wht_items')?.textContent ?? '').toLowerCase();
            const matchSearch = !searchQuery || itemText.includes(searchQuery);
            if (searchQuery) row.classList.toggle('search-match', matchSearch);
            if (!matchSearch) continue;
            if (currentFilter !== 'all' && row.dataset.category !== currentFilter) continue;
            visRows.push(row);
            if (row.dataset.category in catCnt) { catCnt[row.dataset.category]++; catAmt[row.dataset.category] += parseAmount(row); }
            if (row.dataset.category === 'refund') catAmt.total -= parseAmount(row);
            else if (['store', 'gift', 'ingame'].includes(row.dataset.category)) catAmt.total += parseAmount(row);
        }

        if (searchQuery) { tb.classList.add('search-filtered'); }
        else { tb.classList.remove('search-filtered'); allRows.forEach(r => r.classList.remove('search-match')); }

        refreshStats(visRows, catCnt, catAmt);

        for (const row of allRows) row.classList.remove('page-visible');
        if (showAllMode) {
            tb.classList.remove('paginated');
            totalPages = 1;
        } else {
            tb.classList.add('paginated');
            totalPages = Math.max(1, Math.ceil(visRows.length / PAGE_SIZE));
            currentPage = Math.min(Math.max(1, currentPage), totalPages);
            const start = (currentPage - 1) * PAGE_SIZE;
            for (let i = start; i < Math.min(start + PAGE_SIZE, visRows.length); i++)
                visRows[i].classList.add('page-visible');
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
        btn.addEventListener('click', () => {
            waitForDataStable().then(() => processAll());
        });
        observeBtnRemoval(btn);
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

    function observeBtnRemoval(btn) {
        if (loadMoreObs) loadMoreObs.disconnect();
        loadMoreObs = new MutationObserver(mutations => {
            for (const m of mutations) for (const n of m.removedNodes) {
                if (n === btn || (n.nodeType === 1 && n.contains(btn))) {
                    loadMoreObs.disconnect();
                    clearInterval(stableTimer); stableTimer = null;
                    setTimeout(processAll, 300);
                    setTimeout(interceptLoadMore, 500);
                    return;
                }
            }
        });
        (btn.parentElement || document.body) && loadMoreObs.observe(btn.parentElement || document.body, { childList: true, subtree: true });
    }

    function startTableObserver() {
        if (tableObs) tableObs.disconnect();
        const tb = getTBody();
        if (!tb) return;
        tableObs = new MutationObserver(muts => {
            if (muts.some(m => Array.from(m.addedNodes).some(n => n.nodeType === 1 && n.nodeName === 'TR')))
                debouncedProcess();
        });
        tableObs.observe(tb, { childList: true });
        disposers.push(() => { tableObs?.disconnect(); clearTimeout(debounceTimer); });
    }

    // ==================== UI 构建 ====================
    function buildUI() {
        const table = document.querySelector('table.wallet_history_table');
        if (!table || document.querySelector('#steam-wallet-history-filter')) return;

        // 删除提示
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

        // 容器
        const container = document.createElement('div');
        container.id = 'steam-wallet-history-filter';

        // 控制行
        const ctrlRow = Object.assign(document.createElement('div'), { className: 'filter-row' });

        // 筛选按钮组
        const filterGrp = Object.assign(document.createElement('div'), { style: 'display:flex;gap:10px;align-items:center;flex-wrap:wrap' });
        const allBtn = makeFilterBtn(ALL_TYPE);
        allBtn.classList.add('active');
        btnRefs.set('all', allBtn);
        filterGrp.appendChild(allBtn);

        for (const cat of CATEGORIES) {
            if (cat.id === 'convert' || cat.id === 'market_buy') {
                const sep = document.createElement('div');
                sep.style.cssText = 'width:1px;height:24px;background:#4a6a7a;margin:0 2px;flex-shrink:0';
                filterGrp.appendChild(sep);
            }
            const btn = makeFilterBtn(cat);
            btnRefs.set(cat.id, btn);
            filterGrp.appendChild(btn);
        }
        ctrlRow.appendChild(filterGrp);

        // 分隔线
        const sep = document.createElement('div');
        sep.style.cssText = 'width:1px;height:30px;background:#4a6a7a;margin:0 4px;flex-shrink:0';
        ctrlRow.appendChild(sep);

        // 分页控件
        const pagerGrp = Object.assign(document.createElement('div'), { style: 'display:flex;gap:6px;align-items:center;flex-wrap:wrap' });
        pagerGrp.append(...buildPager());
        ctrlRow.appendChild(pagerGrp);

        container.appendChild(ctrlRow);

        // 统计行（点击切换数量/金额）
        const countRow = Object.assign(document.createElement('div'), { className: 'stat-row' });
        const totalWrap = document.createElement('span');
        totalWrap.className = 'stat-item';
        statTotalEl = document.createElement('strong');
        totalWrap.appendChild(statTotalEl);
        countRow.appendChild(totalWrap);

        for (const c of CATEGORIES) {
            if (c.id === 'convert' || c.id === 'market_buy') countRow.appendChild(makeStatSep());
            const span = document.createElement('span');
            span.className = 'stat-item';
            span.style.color = c.color;
            const num = document.createElement('strong');
            statCountEls.set(c.id, num);
            span.appendChild(num);
            countRow.appendChild(span);
        }
        countRow.addEventListener('click', () => {
            showAmounts = !showAmounts;
            applyView();
        });
        container.appendChild(countRow);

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

    function makeStatSep() {
        const sep = document.createElement('div');
        sep.className = 'stat-sep';
        return sep;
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
        const pInput = Object.assign(document.createElement('input'), {
            type: 'text', className: 'page-input'
        });
        pInput.style.cssText = 'width:36px;text-align:center;background:rgba(0,0,0,.3);border:1px solid #4a6a7a;border-radius:4px;color:#c7d5e0;font-size:13px;padding:2px 4px;outline:none';
        pInput.addEventListener('focus', () => pInput.style.borderColor = '#66c0f4');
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
