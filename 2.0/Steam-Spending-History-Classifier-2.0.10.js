// ==UserScript==
// @name         Steam 消费历史分类器
// @namespace    http://tampermonkey.net/
// @version      2.0.10
// @description  对Steam消费历史记录进行分类：直购、送礼、退款、内购、充值、买入、卖出；自动识别主货币；新增转区CD查询功能
// @author       SmallFork
// @match        https://store.steampowered.com/account/history*
// @grant        GM_info
// @license      MIT
// @homepageURL  https://keylol.com/t1035599-1-1
// @icon         https://store.steampowered.com/favicon.ico
// @downloadURL https://update.greasyfork.org/scripts/574770/Steam%20%E6%B6%88%E8%B4%B9%E5%8E%86%E5%8F%B2%E5%88%86%E7%B1%BB%E5%99%A8.user.js
// @updateURL https://update.greasyfork.org/scripts/574770/Steam%20%E6%B6%88%E8%B4%B9%E5%8E%86%E5%8F%B2%E5%88%86%E7%B1%BB%E5%99%A8.meta.js
// ==/UserScript==

(function() {
    'use strict';

    // ==================== 配置常量 ====================
    const CATEGORIES = [
        { id: 'store', color: '#3b82f6', label: '直购' },
        { id: 'ingame', color: '#06b6d4', label: '内购' },
        { id: 'gift', color: '#ec4899', label: '送礼' },
        { id: 'refund', color: '#f97316', label: '退款' },
        { id: 'convert', color: '#8b5cf6', label: '充值' },
        { id: 'market_buy', color: '#ef4444', label: '买入' },
        { id: 'market_sell', color: '#10b981', label: '卖出' }
    ];
    const ALL_TYPE = { id: 'all', color: '#66c0f4', label: '全部' };
    const PAGE_SIZE = 30;
    const SPENDING_CATS = new Set(['store', 'gift', 'ingame']);
    const SEP_BEFORE = new Set(['convert', 'market_buy']);
    const MARKET_CATS = new Set(['market_buy', 'market_sell']);
    const CD_DAYS = 90;

    const CURRENCIES = [
        { id: 'HKD', label: '港币', match: /HK\$\s*[\d,. ]+/, symbol: 'HK$' },
        { id: 'TWD', label: '新台币', match: /NT\$\s*[\d,. ]+/, symbol: 'NT$' },
        { id: 'AUD', label: '澳元', match: /A\$\s*[\d,. ]+/, symbol: 'A$' },
        { id: 'CAD', label: '加元', match: /CDN\$\s*[\d,. ]+/, symbol: 'CDN$' },
        { id: 'NZD', label: '新西兰元', match: /NZ\$\s*[\d,. ]+/, symbol: 'NZ$' },
        { id: 'ARS', label: '阿根廷比索', match: /ARS\$\s*[\d,. ]+/, symbol: 'ARS$' },
        { id: 'SGD', label: '新加坡元', match: /(?<![A-Z])S\$\s*[\d,. ]+/, symbol: 'S$' },
        { id: 'COL', label: '哥伦比亚比索', match: /COL\$\s*[\d,. ]+/, symbol: 'COL$' },
        { id: 'CLP', label: '智利比索', match: /CLP\$\s*[\d,. ]+/, symbol: 'CLP$' },
        { id: 'MexP', label: '墨西哥比索', match: /Mex\$\s*[\d,. ]+/, symbol: 'Mex$' },
        { id: 'BRL', label: '巴西雷亚尔', match: /R\$\s*[\d,. ]+/, symbol: 'R$' },
        { id: 'UYU', label: '乌拉圭比索', match: /\$U\s*[\d,. ]+/, symbol: '$U' },
        { id: 'USD', label: '美元', match: /(?<![A-Za-z])\$\s*[\d,. ]+|[\d,. ]+\s*USD/i, symbol: '$' },
        { id: 'CNY', label: '人民币', match: /¥\s*[\d,. ]+/, symbol: '¥' },
        { id: 'JPY', label: '日元', match: /JP¥\s*[\d,. ]+|[\d,. ]+\s*JPY/i, symbol: '¥' },
        { id: 'EUR', label: '欧元', match: /€\s*[\d,. ]+|[\d,. ]+\s*€/, symbol: '€', dc: true },
        { id: 'GBP', label: '英镑', match: /£\s*[\d,. ]+/, symbol: '£' },
        { id: 'KRW', label: '韩元', match: /₩\s*[\d,. ]+/, symbol: '₩' },
        { id: 'RUB', label: '俄罗斯卢布', match: /[\d,. ]+\s*(руб\.?|₽)/, symbol: 'руб.', dc: true },
        { id: 'TRY', label: '土耳其里拉', match: /[\d,. ]+\s*TL/i, symbol: 'TL', dc: true },
        { id: 'UAH', label: '乌克兰格里夫纳', match: /[\d,. ]+\s*₴/, symbol: '₴' },
        { id: 'INR', label: '印度卢比', match: /₹\s*[\d,. ]+/, symbol: '₹' },
        { id: 'VND', label: '越南盾', match: /[\d,. ]+\s*₫/, symbol: '₫' },
        { id: 'IDR', label: '印尼卢比', match: /Rp\s*[\d,. ]+/i, symbol: 'Rp' },
        { id: 'PHP', label: '菲律宾比索', match: /₱\s*[\d,. ]+/, symbol: '₱' },
        { id: 'KZT', label: '哈萨克斯坦腾格', match: /[\d,. ]+\s*₸/, symbol: '₸' },
        { id: 'THB', label: '泰铢', match: /฿\s*[\d,. ]+/, symbol: '฿' },
        { id: 'MYR', label: '马来西亚林吉特', match: /RM\s*[\d,. ]+/i, symbol: 'RM' },
        { id: 'CRC', label: '哥斯达黎加科朗', match: /₡\s*[\d,. ]+/, symbol: '₡' },
        { id: 'PEN', label: '秘鲁索尔', match: /S\/\.\s*[\d,. ]+/, symbol: 'S/.' },
        { id: 'PLN', label: '波兰兹罗提', match: /[\d,. ]+\s*zł/i, symbol: 'zł' },
        { id: 'NOK', label: '挪威克朗', match: /[\d,. ]+\s*kr\b/i, symbol: 'kr' },
        { id: 'CHF', label: '瑞士法郎', match: /CHF\s*[\d,. ]+/i, symbol: 'CHF' },
        { id: 'ILS', label: '以色列新谢克尔', match: /₪\s*[\d,. ]+/, symbol: '₪' },
        { id: 'SAR', label: '沙特里亚尔', match: /[\d,. ]+\s*SR/i, symbol: 'SR' },
        { id: 'QAR', label: '卡塔尔里亚尔', match: /[\d,. ]+\s*QR/i, symbol: 'QR' },
        { id: 'KWD', label: '科威特第纳尔', match: /[\d,. ]+\s*KD/i, symbol: 'KD' },
        { id: 'AED', label: '阿联酋迪拉姆', match: /[\d,. ]+\s*AED/i, symbol: 'AED' },
    ];
    const CURRENCY_MAP = new Map(CURRENCIES.map(c => [c.id, c]));
    const CUR_BY_SYMBOL = new Map();
    for (const c of CURRENCIES) if (!CUR_BY_SYMBOL.has(c.symbol)) CUR_BY_SYMBOL.set(c.symbol, c);

    const PM_METHODS = [
        { id: 'wallet', re: /钱包|錢包|wallet/i, label: '钱包', color: '#f59e0b' },
        { id: 'alipay', re: /支付宝|支付寶|alipay/i, label: '支付宝', color: '#60a5fa' },
        { id: 'wechat', re: /微信|wechat/i, label: '微信', color: '#34d399' },
        { id: 'unionpay', re: /银联|銀聯|unionpay/i, label: '银联', color: '#f472b6' },
        { id: 'paypal', re: /贝宝|貝寶|paypal/i, label: '贝宝', color: '#818cf8' },
        { id: 'mastercard', re: /万事达|萬事達|mastercard/i, label: '万事达', color: '#f97316' },
        { id: 'visa', re: /visa/i, label: 'Visa', color: '#1a1f71' },
        { id: 'other', re: null, label: '其他', color: '#94a3b8' },
    ];

    // ==================== 国际化 ====================
    const LANG_MAP = { 'zh-cn': 'zh', 'zh-tw': 'zh-tw', 'zh-hk': 'zh-tw', 'zh-mo': 'zh-tw', 'en': 'en' };
    function detectLanguage() {
        const lang = (document.documentElement.lang || '').toLowerCase();
        if (LANG_MAP[lang]) return LANG_MAP[lang];
        return lang.startsWith('zh') && (lang.includes('tw') || lang.includes('hant')) ? 'zh-tw' : (lang.startsWith('zh') ? 'zh' : 'en');
    }

    const BASE = {
        all: '全部', store: '直购', ingame: '内购', gift: '送礼', refund: '退款', convert: '充值', market_buy: '买入', market_sell: '卖出',
        searchPlaceholder: '搜索物品名称...', showAll: '显示全部', pagedView: '分页显示', prev: '上一页', next: '下一页',
        exportFail: '导出失败', exportNoData: '导出失败: 没有数据', noChartData: '没有消费数据可显示',
        donutTitle: '商店消费分类占比', barTitle: '收支柱状图', regionCdTitle: '转区 CD 查询', giftTitle: '送礼额度计算',
        countLabel: '笔数占比', amountLabel: '金额占比', totalLabel: '总计', expendLabel: '商店消费(包含市场)', incomeLabel: '钱包收入',
        currencyNote: '金额均以主货币（{currency}）统计，其他货币不计入。',
        giftStore: '商店直购', giftRefund: '退款', giftAllowance: '送礼额度', giftSent: '已送礼', giftRemaining: '剩余额度',
        giftNote: '计算方式：商店直购 - 退款 = 送礼额度；送礼额度 - 送礼 = 剩余额度<br>存在误差，以实际为准',
        csvDate: '日期', csvItem: '物品', csvAction: '操作类型', csvCategory: '分类', csvTotal: '总金额', csvWalletChange: '钱包变更',
        csvPm1: '支付方式1', csvPa1: '支付金额1', csvPm2: '支付方式2', csvPa2: '支付金额2', csvPm3: '支付方式3', csvPa3: '支付金额3',
        cdCurrentCurrency: '当前货币', cdPrevCurrency: '转区前货币', cdChangeDate: '最近货币变更日', cdExpireDate: '转区CD到期日',
        cdFree: 'CD 已结束，可以转区', cdRemain: '剩余 {remain} 天（已过 {elapsed} 天）', cdNoChange: '未发生任何转区',
        cdHistoryTitle: '转区历史', cdHistoryDate: '日期', cdHistoryCurrency: '货币',
        pageTitle: '{nickname} 的消费历史记录', breadcrumbLicenses: '许可和产品序列号激活', expandToggle: '展开/折叠次要货币统计',
        primaryCurrencyHint: '当前主货币：', subFilterClick: '点击筛选', countUnit: '笔',
        btnDonut: '消费分类占比 (D)', btnBar: '收支柱状图 (B)', btnRegionCD: '转区 CD 查询 (R)', btnGift: '送礼额度计算 (G)', btnDiscount: '商店折扣统计 (K)',
        discountTitle: '商店折扣统计', avgDiscount: '平均折扣', totalSaved: '节省金额汇总', discountNote: '仅统计主货币的商店直购折扣',
        exportFormat: '导出{format}格式', analyzeFail: '分析失败: {msg}', exportSuccess: '导出成功',
        pmWallet: '钱包', pmAlipay: '支付宝', pmWechat: '微信', pmUnionpay: '银联', pmPaypal: '贝宝', pmMastercard: '万事达', pmVisa: 'Visa', pmOther: '其他',
    };

    const I18N = {
        'zh': BASE,
        'zh-tw': { ...BASE, store: '直購', ingame: '內購', gift: '送禮', market_buy: '買入', market_sell: '賣出',
            searchPlaceholder: '搜尋物品名稱...', showAll: '顯示全部', pagedView: '分頁顯示', prev: '上一頁', next: '下一頁',
            exportFail: '匯出失敗', exportNoData: '匯出失敗: 沒有資料', noChartData: '沒有消費資料可顯示',
            donutTitle: '商店消費分類佔比', barTitle: '收支柱狀圖', regionCdTitle: '轉區 CD 查詢', giftTitle: '送禮額度計算',
            countLabel: '筆數佔比', amountLabel: '金額佔比', totalLabel: '總計', expendLabel: '商店消費(包含市場)', incomeLabel: '錢包收入',
            currencyNote: '金額均以主貨幣（{currency}）統計，其他貨幣不計入。',
            giftStore: '商店直購', giftAllowance: '送禮額度', giftSent: '已送禮', giftRemaining: '剩餘額度',
            giftNote: '計算方式：商店直購 - 退款 = 送禮額度；送禮額度 - 送禮 = 剩餘額度<br>存在誤差，以實際為準',
            csvAction: '操作類型', csvCategory: '分類', csvTotal: '總金額', csvWalletChange: '錢包變更',
            csvPa1: '支付金額1', csvPa2: '支付金額2', csvPa3: '支付金額3',
            cdCurrentCurrency: '當前貨幣', cdPrevCurrency: '轉區前貨幣', cdChangeDate: '最近貨幣變更日', cdExpireDate: '轉區CD到期日',
            cdFree: 'CD 已結束，可以轉區', cdRemain: '剩餘 {remain} 天（已過 {elapsed} 天）', cdNoChange: '未發生任何轉區',
            cdHistoryTitle: '轉區歷史', cdHistoryCurrency: '貨幣',
            pageTitle: '{nickname} 的消費歷史記錄', breadcrumbLicenses: '許可和產品序號啟動', expandToggle: '展開/摺疊次要貨幣統計',
            primaryCurrencyHint: '當前主貨幣：', subFilterClick: '點擊篩選', countUnit: '筆',
            btnDonut: '消費分類佔比 (D)', btnBar: '收支柱狀圖 (B)', btnRegionCD: '轉區 CD 查詢 (R)', btnGift: '送禮額度計算 (G)', btnDiscount: '商店折扣統計 (K)',
            discountTitle: '商店折扣統計', avgDiscount: '平均折扣', totalSaved: '節省金額彙總', discountNote: '僅統計主貨幣的商店直購折扣',
            exportFormat: '匯出{format}格式', analyzeFail: '分析失敗: {msg}', exportSuccess: '匯出成功',
            pmWallet: '錢包', pmAlipay: '支付寶', pmUnionpay: '銀聯', pmPaypal: '貝寶', pmMastercard: '萬事達',
        },
        'en': { ...BASE, all: 'All', store: 'Purchase', ingame: 'In-Game', gift: 'Gift', refund: 'Refund', convert: 'Top-up', market_buy: 'Buy', market_sell: 'Sell',
            searchPlaceholder: 'Search item name...', showAll: 'Show All', pagedView: 'Paged', prev: 'Prev', next: 'Next',
            exportFail: 'Export failed', exportNoData: 'Export failed: No data', noChartData: 'No data to display',
            donutTitle: 'Spending Breakdown', barTitle: 'Income & Expense', regionCdTitle: 'Region CD Check', giftTitle: 'Gift Allowance',
            countLabel: 'Count', amountLabel: 'Amount', totalLabel: 'Total', expendLabel: 'Store Spending (incl. Market)', incomeLabel: 'Wallet Income',
            currencyNote: 'Amounts are in primary currency ({currency}) only.',
            giftStore: 'Store Purchase', giftRefund: 'Refund', giftAllowance: 'Gift Allowance', giftSent: 'Gifts Sent', giftRemaining: 'Remaining',
            giftNote: 'Formula: Store Purchase - Refund = Allowance; Allowance - Gifts = Remaining<br>Approximate, subject to actual values',
            csvDate: 'Date', csvItem: 'Item', csvAction: 'Action', csvCategory: 'Category', csvTotal: 'Total', csvWalletChange: 'Wallet Change',
            csvPm1: 'Payment Method 1', csvPa1: 'Payment Amount 1', csvPm2: 'Payment Method 2', csvPa2: 'Payment Amount 2', csvPm3: 'Payment Method 3', csvPa3: 'Payment Amount 3',
            cdCurrentCurrency: 'Current Currency', cdPrevCurrency: 'Previous Currency', cdChangeDate: 'Last Currency Change', cdExpireDate: 'CD Expiry Date',
            cdFree: 'CD ended, region change available', cdRemain: '{remain} days left ({elapsed} days elapsed)', cdNoChange: 'No region change detected',
            cdHistoryTitle: 'Region Change History', cdHistoryDate: 'Date', cdHistoryCurrency: 'Currency',
            pageTitle: "{nickname}'s Purchase History", breadcrumbLicenses: 'Licenses and Product Key Activations',
            expandToggle: 'Expand/collapse secondary currency stats', primaryCurrencyHint: 'Primary currency: ', subFilterClick: 'Click to filter', countUnit: '',
            btnDonut: 'Spending Breakdown (D)', btnBar: 'Income & Expense (B)', btnRegionCD: 'Region CD Check (R)', btnGift: 'Gift Allowance (G)', btnDiscount: 'Store Discount (K)',
            discountTitle: 'Store Discount', avgDiscount: 'Avg. Discount', totalSaved: 'Total Saved', discountNote: 'Only primary currency store purchases are counted',
            exportFormat: 'Export {format}', analyzeFail: 'Analysis failed: {msg}', exportSuccess: 'Export successful',
            pmWallet: 'Wallet', pmAlipay: 'Alipay', pmWechat: 'WeChat', pmUnionpay: 'UnionPay', pmPaypal: 'PayPal', pmMastercard: 'Mastercard', pmOther: 'Other',
        },
    };

    let currentLang = 'zh';
    const t = key => I18N[currentLang]?.[key] ?? BASE[key] ?? key;

    // ==================== 预计算 CSS（精简版） ====================
    const STYLES = (() => {
        const rgba = (hex, a) => { const v = parseInt(hex.slice(1), 16); return `rgba(${v>>16&255},${v>>8&255},${v&255},${a})`; };
        const F = '#steam-wallet-history-filter';
        const hover = CATEGORIES.map(c => `table.wallet_history_table tbody tr[data-category="${c.id}"]{background-color:${rgba(c.color, .12)}}` + `table.wallet_history_table tbody tr[data-category="${c.id}"]:hover{background-color:${rgba(c.color, .22)}}`).join('');
        const filter = CATEGORIES.map(c => `tbody.filter-${c.id} tr[data-category]:not([data-category="${c.id}"]){display:none!important}`).join('');
        return `:root{--panel:#2a475e;--border:#4a6a7a;--text:#c7d5e0;--muted:#8a9ba8;--accent:#66c0f4;--bg-dark:#1b2838}
${F}{margin:0 0 3px;padding:14px 18px;background:linear-gradient(to right,var(--bg-dark),var(--panel));border-radius:8px;display:flex;flex-direction:column;gap:12px;box-shadow:0 4px 6px rgba(0,0,0,.3);position:sticky;top:0;z-index:200}
${F} .filter-row{display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap}
${F} .flex-group{display:flex;align-items:center;flex-wrap:wrap}
${F} button,.load-more-btn{border:2px solid transparent;border-radius:6px;background:var(--panel);color:var(--text);cursor:pointer;font-weight:500;transition:all .2s ease;outline:none}
${F} button.filter-btn,${F} button.pager-btn{font-size:14px;height:36px;box-sizing:border-box}
${F} button.filter-btn{width:80px;padding:0}
${F} button.pager-btn{padding:0 16px}
${F} button.active{background:var(--btn-color,var(--panel));color:#fff;border-color:var(--btn-color,var(--panel))}
${F} button:hover:not(:disabled),.load-more-btn:hover{transform:translateY(-2px);box-shadow:0 4px 12px rgba(0,0,0,.4)}
${F} button:active:not(:disabled){transform:translateY(0)}
${F} button[data-action]:disabled{opacity:.4;cursor:not-allowed}
${F} button[data-action].active-mode{background:var(--accent);color:#fff;border-color:var(--accent)}
${F} .sub-stat-row{display:none;opacity:.8;border-top:1px dashed var(--border);padding-top:6px;margin-top:4px}
${hover}${filter}
tbody.paginated tr[data-category]:not(.page-visible){display:none!important}
tbody.search-filtered tr[data-category]:not(.search-match){display:none!important}
tbody.show-all tr[data-category]{content-visibility:auto;contain-intrinsic-size:auto 48px}
h2.pageheader{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;cursor:pointer}
h2 .search-box{background:rgba(0,0,0,.2);border:1px solid var(--border);border-radius:6px;padding:8px 14px;color:var(--text);font-size:14px;outline:none;transition:all .2s ease}
h2 .search-box::placeholder{color:var(--muted)}
h2 .search-box:focus{border-color:var(--accent);background:rgba(0,0,0,.3);box-shadow:0 0 0 2px rgba(102,192,244,.2)}
${F} .stat-row{display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:0 2px}
${F} .stat-item{display:flex;align-items:center;justify-content:center;font-size:13px;color:var(--text);white-space:nowrap;height:28px;width:80px;cursor:pointer}
${F} .stat-sep{width:1px;height:16px;background:var(--border);margin:0 2px;flex-shrink:0}
${F} .sec-toggle-btn:hover{color:var(--accent)}
${F} .sub-stat-row .stat-item{font-style:italic;opacity:.85}
${F} .sec-stat-row .stat-item{color:var(--muted)}
.page-info{display:inline-flex;align-items:center;gap:2px;font-size:13px;font-weight:500;white-space:nowrap}
table.wallet_history_table{border-collapse:separate;border-spacing:0}
table.wallet_history_table tr{transition:background-color .2s ease}
thead tr:first-child th{position:sticky;top:var(--filter-h,68px);z-index:100;background:var(--bg-dark)}
thead tr:nth-child(2) th{position:sticky;top:calc(var(--filter-h,68px) + var(--header-r1-h,32px));z-index:99;background:var(--bg-dark)}
td.wht_type div.wth_payment{display:inline;font-size:11px;color:var(--muted);margin-left:4px}
td.wht_type div:first-child{display:inline}
td.wht_total,td.wht_base_price{min-width:100px}
td.wht_base_price .wht_discounted_price{display:block;margin-top:2px}
.wallet_history_click_hint{padding:0 0 12px 0}
#wallet_history_loading{position:absolute;right:0;width:350px;height:36px;text-align:center;line-height:36px;border:2px solid transparent;border-radius:6px;box-sizing:border-box;background:var(--panel);z-index:99999!important}
#wallet_history_loading img{height:24px;vertical-align:middle}
.shc-modal{position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,.7);z-index:10000;display:flex;align-items:center;justify-content:center;opacity:0;visibility:hidden;transition:all .3s ease}
.shc-modal.visible{opacity:1;visibility:visible}
.shc-modal-content{background:linear-gradient(135deg,var(--bg-dark),var(--panel));border-radius:16px;padding:30px;box-shadow:0 8px 32px rgba(0,0,0,.5);width:90%;max-width:600px;position:relative}
.shc-modal-close{position:absolute;top:12px;right:12px;background:none;border:none;color:var(--muted);font-size:24px;cursor:pointer;padding:4px 8px;border-radius:4px;transition:all .2s}
.shc-modal-close:hover{background:rgba(255,255,255,.1);color:var(--text)}
.shc-modal-title{text-align:center;color:var(--text);font-size:18px;font-weight:bold}
.shc-legend{display:flex;flex-wrap:wrap;gap:10px;margin-top:16px}
.shc-legend .legend-item{display:flex;align-items:center;gap:8px;padding:6px 12px;background:rgba(0,0,0,.2);border-radius:8px;transition:all .2s}
.shc-legend .legend-item:hover{background:rgba(0,0,0,.3)}
.shc-legend .legend-color{width:16px;height:16px;border-radius:4px;flex-shrink:0}
.shc-legend .legend-label{color:var(--text);font-size:13px}
.shc-legend .legend-value{color:var(--muted);font-size:12px}
.shc-chart-pair{display:flex;gap:30px;align-items:flex-start;justify-content:center;flex-wrap:wrap}
.shc-chart-item{display:flex;flex-direction:column;align-items:center;gap:4px}
.shc-donut-content{max-width:500px}
.shc-donut-chart{display:flex;align-items:center;justify-content:center;margin:12px 0}
.shc-donut-svg{filter:drop-shadow(0 4px 12px rgba(0,0,0,.3))}
.shc-donut-subtitle{text-align:center;color:var(--muted);font-size:14px}
.shc-donut-legend{flex-direction:column}
.shc-donut-legend .legend-item{gap:10px;padding:8px 12px}
.shc-donut-legend .legend-item:hover{transform:translateX(4px)}
.shc-donut-legend .legend-label{flex:1;font-size:14px}
.shc-barchart-content{max-width:900px}
.shc-barchart-item{min-width:280px;flex:1}
.shc-barchart-chart{margin:12px 0}
.shc-barchart-svg{width:100%;height:auto;filter:drop-shadow(0 4px 12px rgba(0,0,0,.3))}
.shc-barchart-legend{justify-content:center}
.shc-barchart-legend .legend-item:hover{transform:translateY(-2px)}
.shc-barchart-legend .legend-label{white-space:nowrap}
.export-btn,.action-group button.icon-btn{border:2px solid transparent;border-radius:6px;background:var(--panel);color:var(--text);cursor:pointer;font-weight:500;transition:all .2s ease;outline:none;padding:0 10px;font-size:13px;height:36px;box-sizing:border-box;display:flex;align-items:center;justify-content:center}
.export-btn:hover,.action-group button.icon-btn:hover{background:rgba(102,192,244,.8);color:#fff;border-color:rgba(102,192,244,.8);transform:translateY(-2px);box-shadow:0 4px 12px rgba(0,0,0,.4)}
.export-btn:active,.action-group button.icon-btn:active{transform:translateY(0)}
.action-group{display:flex;gap:8px;align-items:center}
button.icon-btn svg{width:18px;height:18px}
.shc-export-dropdown{position:relative;display:inline-flex}
.shc-export-dropdown .export-menu{display:none;position:absolute;top:100%;right:0;margin-top:4px;background:var(--panel);border:1px solid var(--border);border-radius:8px;overflow:hidden;z-index:99999;box-shadow:0 4px 12px rgba(0,0,0,.4);min-width:100px}
.shc-export-dropdown.open .export-menu{display:block}
.shc-export-dropdown .export-menu button{display:block;width:100%;padding:8px 16px;background:none;border:none;color:var(--text);font-size:13px;cursor:pointer;text-align:left;white-space:nowrap;transition:background .15s}
.shc-export-dropdown .export-menu button:hover{background:rgba(102,192,244,.2);color:var(--accent)}
.shc-regioncd-content,.shc-gift-allowance-content,.shc-discount-content{max-width:520px}
.shc-regioncd-grid{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:start;gap:4px 16px;margin:0;padding:10px 0;font-size:13px;border-bottom:1px solid rgba(255,255,255,.06)}
.shc-regioncd-grid:last-of-type{border-bottom:none}
.shc-regioncd-label{color:var(--muted);font-size:12px;line-height:1.5}
.shc-regioncd-value{color:var(--text);font-weight:600;text-align:right;line-height:1.5;word-break:break-word;font-size:13px}
.shc-regioncd-value.free{color:#5ec269}
.shc-regioncd-value.locked{color:#f0a050}
.shc-regioncd-status{display:inline-block;padding:5px 14px;border-radius:10px;font-size:13px;font-weight:600;letter-spacing:-0.1px}
.shc-regioncd-status.free{background:rgba(94,194,105,.1);color:#5ec269;border:1px solid rgba(94,194,105,.18)}
.shc-regioncd-status.locked{background:rgba(240,160,80,.1);color:#f0a050;border:1px solid rgba(240,160,80,.18)}
.shc-regioncd-progress{position:relative;height:26px;border-radius:6px;overflow:hidden;background:rgba(0,0,0,.3);margin-top:8px}
.shc-regioncd-progress-bar{height:100%;border-radius:6px;transition:width .3s}
.shc-regioncd-progress-bar.free{background:rgba(94,194,105,.7)}
.shc-regioncd-progress-bar.locked{background:rgba(240,160,80,.7)}
.shc-regioncd-progress-text{position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);font-size:12px;font-weight:600;color:#fff;white-space:nowrap;text-shadow:0 1px 3px rgba(0,0,0,.5)}
.shc-regioncd-note{color:rgba(138,155,168,.6);font-size:11px;line-height:1.6;margin-top:10px}
.shc-gift-bar{display:flex;height:26px;border-radius:6px;overflow:hidden;margin-top:14px;background:rgba(0,0,0,.3)}
.shc-gift-bar-seg{display:flex;align-items:center;justify-content:center;font-size:11px;color:#fff;transition:width .3s;min-width:0;overflow:hidden;white-space:nowrap}
.shc-gift-bar-seg span{padding:0 4px}
.shc-gift-bar-refund{background:rgba(239,68,68,.7)}
.shc-gift-bar-gift{background:rgba(236,72,153,.7)}
.shc-gift-bar-remain{background:rgba(16,185,129,.7)}
.shc-gift-bar-legend{display:flex;gap:16px;margin-top:8px;font-size:12px;color:#8f98a0;flex-wrap:wrap}
.shc-gift-legend-item{display:flex;align-items:center;gap:4px}
.shc-gift-legend-dot{display:inline-block;width:10px;height:10px;border-radius:2px}
.page-input{width:36px;text-align:center;background:rgba(0,0,0,.3);border:1px solid var(--border);border-radius:4px;color:var(--text);font-size:13px;padding:2px 4px;outline:none}
.page-input:focus{border-color:var(--accent)}
.page-total{color:var(--text);min-width:30px;display:inline-block;text-align:center}
.shc-toast{position:fixed;bottom:20px;right:20px;padding:12px 20px;border-radius:8px;font-size:14px;font-weight:500;z-index:10001;opacity:0;transform:translateY(10px);transition:all .3s ease;pointer-events:none;box-shadow:0 4px 12px rgba(0,0,0,.4)}
.shc-toast--visible{opacity:1;transform:translateY(0)}
.shc-toast--info{background:var(--panel);color:var(--text);border:1px solid var(--border)}
.shc-toast--success{background:rgba(16,185,129,.9);color:#fff}
.shc-toast--error{background:rgba(239,68,68,.9);color:#fff}`;
    })();

    // ==================== 状态 ====================
    const AMOUNT_KEYS = [...CATEGORIES.map(c => c.id), 'total'];
    const makeAmountMap = () => new Map(AMOUNT_KEYS.map(k => [k, 0]));
    const resetAmountMap = m => { for (const k of AMOUNT_KEYS) m.set(k, 0); };
    const makeViewStats = () => ({ counts: makeAmountMap(), amounts: makeAmountMap(), amtByCur: new Map(), amtByPm: new Map(), cntByCur: new Map(), cntByPm: new Map() });

    const state = {
        disposers: [], observers: { table: null }, timers: { debounce: null, search: null },
        isProcessing: false, cachedTBody: null, cachedDataRows: null,
        counts: makeAmountMap(), amounts: makeAmountMap(),
        amountsByCurrency: new Map(), amountsByPayment: new Map(),
        countsByCurrency: new Map(), countsByPayment: new Map(),
        currentFilter: 'all', subFilter: null, searchQuery: '',
        currentPage: 1, totalPages: 1, showAllMode: false, showAmounts: true, showSecondaryRow: false,
        btnRefs: new Map(), statTotalEl: null, statCountEls: new Map(),
        secondaryStats: new Map(), paymentStats: new Map(), secToggleBtn: null,
        containerEl: null, searchInputEl: null,
        prevBtnEl: null, nextBtnEl: null, showAllBtnEl: null, pageInputEl: null, pageTotalEl: null,
        donutRefs: null, barRefs: null, regionCdRefs: null, giftAllowanceRefs: null, discountRefs: null,
    };

    // ==================== 工具函数 ====================
    const normText = text => (text || '').replace(/\u00a0/g, ' ').trim();
    function parseDateStr(text) {
        const t = normText(text); if (!t) return null;
        const cn = t.match(/(\d{4})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日?/);
        if (cn) return new Date(+cn[1], +cn[2] - 1, +cn[3]);
        const p = new Date(t); return Number.isNaN(p.getTime()) ? null : new Date(p.getFullYear(), p.getMonth(), p.getDate());
    }
    const fmtDate = d => d ? `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}` : '';

    function showToast(msg, type = 'info', duration = 3000) {
        const el = document.createElement('div');
        el.className = `shc-toast shc-toast--${type}`; el.textContent = msg;
        document.body.appendChild(el);
        requestAnimationFrame(() => el.classList.add('shc-toast--visible'));
        setTimeout(() => { el.classList.remove('shc-toast--visible'); setTimeout(() => el.remove(), 300); }, duration);
    }

    const getTBody = () => {
        if (state.cachedTBody && !state.cachedTBody.isConnected) state.cachedTBody = null;
        return state.cachedTBody || (state.cachedTBody = document.querySelector('table.wallet_history_table tbody'));
    };

    const waitFor = (sel, ms = 10000) => new Promise((res, rej) => {
        const el = document.querySelector(sel); if (el) return res(el);
        let done = false;
        const obs = new MutationObserver(() => { const e = document.querySelector(sel); if (e) { done = true; obs.disconnect(); clearTimeout(t); res(e); } });
        obs.observe(document.body, { childList: true, subtree: true });
        const t = setTimeout(() => { if (!done) { obs.disconnect(); rej(new Error('timeout')); } }, ms);
    });

    const calcTotal = (cat, amt, total) => cat === 'refund' ? total - amt : SPENDING_CATS.has(cat) ? total + amt : total;

    const RE = { refund: /退款|Refund/i, convert: /转换|轉換|Convert/i, ingame: /游戏内购买|遊戲內物品購買|In-Game\s*Purchase/i, market: /市场交易|市集交易|Market\s*Transaction/i, gift: /礼物购买|禮物購買|Gift\s*Purchase/i, purchase: /购买|購買|Purchase/i, wallet: /钱包资金|錢包資金|Wallet/i };

    function classifyRow(row) {
        const text = row.querySelector('td.wht_type')?.textContent?.trim();
        if (!text) return 'other';
        if (RE.refund.test(text)) return 'refund';
        if (RE.convert.test(text)) return 'convert';
        if (RE.ingame.test(text)) return 'ingame';
        if (RE.market.test(text)) {
            const ct = (row.querySelector('td.wht_wallet_change')?.textContent ?? '').trim();
            return ct.includes('+') ? 'market_sell' : ct.includes('-') ? 'market_buy' : 'other';
        }
        if (RE.gift.test(text)) return 'gift';
        if (RE.purchase.test(text)) return RE.wallet.test((row.querySelector('td.wht_items')?.textContent ?? '')) ? 'convert' : 'store';
        return 'other';
    }

    function getDataRows() {
        if (state.cachedDataRows) return state.cachedDataRows;
        const tb = getTBody();
        const rows = tb ? Array.from(tb.querySelectorAll('tr.wallet_table_row')).filter(r => r.id !== 'more_history' && !r.querySelector('th') && r.cells.length >= 4) : [];
        state.cachedDataRows = rows;
        return rows;
    }

    const invalidateDataRowsCache = () => { state.cachedDataRows = null; };

    // 统一 ¥ 货币解析逻辑
    function resolveYen(text, payment, threshold = 5000) {
        if (/支付宝|微信|银联|alipay|wechat|unionpay/i.test(payment || '')) return 'CNY';
        if (!/\.\d+/.test(text)) return 'JPY';
        if (parseNumber(text) > threshold) return 'JPY';
        return 'CNY';
    }

    let primaryCurrency = CURRENCY_MAP.get('CNY') || CURRENCIES[CURRENCIES.length - 1];
    const _currencyTextCache = new Map();

    function detectPrimaryCurrency() {
        const rows = getDataRows(); if (!rows.length) return;
        const totalEl = rows[0].querySelector('td.wht_total'); if (!totalEl) return;
        const text = totalEl.textContent.trim();
        if (/¥/.test(text) && !/JP¥|JPY/i.test(text)) {
            primaryCurrency = CURRENCY_MAP.get(resolveYen(text, detectPayment(rows[0]), 5000));
            return;
        }
        for (const cur of CURRENCIES) { if (cur.match.test(text)) { primaryCurrency = cur; return; } }
    }

    function resolveCurrencyId(rawCurrency, amountText) {
        const text = amountText || rawCurrency || '';
        if (/¥/.test(text) && !/JP¥|JPY/i.test(text)) return null;
        if (rawCurrency && CURRENCY_MAP.has(rawCurrency)) return rawCurrency;
        for (const cur of CURRENCIES) if (cur.match.test(text)) return cur.id;
        if (rawCurrency) for (const cur of CURRENCIES) if (cur.symbol === rawCurrency) return cur.id;
        return null;
    }

    function detectCurrency(row) {
        if (row.dataset.currency) return row.dataset.currency;
        const cells = [row.querySelector('td.wht_total'), row.querySelector('td.wht_price'), row.querySelector('td.wht_wallet_change'), row.querySelector('td.wht_wallet_balance')];
        const texts = cells.map(c => c?.textContent?.trim()).filter(t => t && t !== '--');
        const totalText = texts[0] || '';
        const allText = texts.join(' ');

        const yenText = texts.find(t => /¥/.test(t) && !/JP¥|JPY/i.test(t)) || '';
        if (yenText) {
            const detected = resolveYen(yenText, detectPayment(row));
            row.dataset.currency = detected; return detected;
        }

        if (_currencyTextCache.has(totalText)) { row.dataset.currency = _currencyTextCache.get(totalText); return row.dataset.currency; }
        for (const cur of CURRENCIES) {
            if (cur.id === 'CNY') continue;
            if (cur.match.test(allText)) { _currencyTextCache.set(totalText, cur.id); row.dataset.currency = cur.id; return cur.id; }
        }
        _currencyTextCache.set(totalText, primaryCurrency.id);
        row.dataset.currency = primaryCurrency.id; return primaryCurrency.id;
    }

    const resolvePm = text => { for (const m of PM_METHODS) if (m.re?.test(text)) return m.id; return text ? 'other' : ''; };

    function detectPayment(row) {
        if (row.dataset.payment !== undefined) return row.dataset.payment;
        const payEl = row.querySelector('td.wht_type .wth_payment');
        const cur = CURRENCY_MAP.get(row.dataset.currency);
        if (payEl) {
            const divs = payEl.querySelectorAll('div');
            if (divs.length > 1) {
                const parts = [...divs].map(div => { const pm = resolvePm(div.textContent.trim()); return pm ? { pm, amt: parseNumber(div.textContent.trim(), cur?.dc) } : null; }).filter(Boolean);
                if (parts.length > 1) { row.dataset.payment = 'mixed'; row.dataset.paymentParts = JSON.stringify(parts); return 'mixed'; }
            }
            const pm = resolvePm(payEl.textContent.trim());
            if (pm) { row.dataset.payment = pm; return pm; }
        }
        row.dataset.payment = ''; return '';
    }

    function parseNumber(text, decimalComma = false) {
        const m = text.match(/[\d]+(?:[ ,.]\d+)*/); if (!m) return 0;
        let s = m[0].replace(/ /g, '');
        const li = s.lastIndexOf('.'), ci = s.lastIndexOf(',');
        if (decimalComma) { s = ci >= 0 ? s.replace(/\./g, '').replace(',', '.') : s.replace(/\./g, ''); }
        else if (li > 0 && ci > 0) { s = li > ci ? s.replace(/,/g, '') : s.replace(/\./g, '').replace(',', '.'); }
        else { s = s.replace(/,/g, ''); }
        return parseFloat(s) || 0;
    }

    function parseAmount(row) {
        if (row.dataset.amount !== undefined) return parseFloat(row.dataset.amount) || 0;
        const td = row.querySelector('td.wht_total'); if (!td) return 0;
        const cur = CURRENCY_MAP.get(row.dataset.currency);
        const val = parseNumber(td.textContent.trim(), cur?.dc);
        row.dataset.amount = val; return val;
    }

    // ==================== 昵称功能 ====================
    function getNickname() {
        return document.querySelector('#account_pulldown')?.textContent.trim()
            || document.querySelector('#global_header .user_persona')?.textContent.trim() || '';
    }

    function updatePageTitle() {
        const nickname = getNickname(), pageHeader = document.querySelector('h2.pageheader');
        if (!nickname || !pageHeader) return;
        const originalTitle = pageHeader.dataset.originalTitle || pageHeader.textContent.trim();
        const newTitle = t('pageTitle').replace('{nickname}', nickname);
        let span = pageHeader.querySelector('.page-title-text');
        if (!span) {
            span = document.createElement('span'); span.className = 'page-title-text';
            span.style.cssText = 'max-width:500px;overflow-wrap:break-word';
            pageHeader.textContent = ''; pageHeader.appendChild(span);
            const clickHandler = e => { if (e.target.closest('.search-box')) return; const show = pageHeader.dataset.showOriginal === 'true'; span.textContent = show ? newTitle : originalTitle; pageHeader.dataset.showOriginal = show ? 'false' : 'true'; };
            pageHeader.addEventListener('click', clickHandler); span.setAttribute('data-has-events', 'true');
            state.disposers.push(() => pageHeader.removeEventListener('click', clickHandler));
        }
        span.textContent = newTitle;
        pageHeader.dataset.originalTitle = originalTitle; pageHeader.dataset.newTitle = newTitle; pageHeader.dataset.showOriginal = 'false';
        document.title = newTitle;
    }

    // ==================== 核心处理 ====================
    function applyViewFilters(allRows, vs) {
        const tb = getTBody(), visRows = [], needAccum = !!state.searchQuery;
        for (const row of allRows) {
            row.classList.remove('page-visible');
            if (!row.dataset.category) { row.classList.remove('search-match'); continue; }
            const matchSearch = !state.searchQuery || (row.dataset.itemText || '').includes(state.searchQuery);
            row.classList.toggle('search-match', matchSearch);
            if (!matchSearch) continue;
            if (state.currentFilter !== 'all' && row.dataset.category !== state.currentFilter) continue;
            if (state.subFilter) {
                const sf = state.subFilter;
                if (sf.category !== 'total' && row.dataset.category !== sf.category) continue;
                if (sf.type === 'payment') {
                    const pm = row.dataset.payment;
                    if (pm !== sf.key && pm !== 'mixed') continue;
                    if (pm === 'mixed') { try { if (!JSON.parse(row.dataset.paymentParts || '[]').some(p => p.pm === sf.key)) continue; } catch { continue; } }
                    if (sf.currencyKey && row.dataset.currency !== sf.currencyKey) continue;
                } else if (sf.type === 'currency' && row.dataset.currency !== sf.key) continue;
            }
            visRows.push(row); if (needAccum) accumulateRow(row, vs);
        }
        tb?.classList.toggle('search-filtered', state.searchQuery);
        refreshStats(visRows, vs);
        if (state.showAllMode) {
            tb?.classList.toggle('paginated', !!state.subFilter);
            tb?.classList.toggle('show-all', !state.subFilter);
            for (const r of visRows) r.classList.add('page-visible');
            state.totalPages = 1;
        } else {
            tb?.classList.add('paginated'); tb?.classList.remove('show-all');
            state.totalPages = Math.max(1, Math.ceil(visRows.length / PAGE_SIZE));
            state.currentPage = Math.min(Math.max(1, state.currentPage), state.totalPages);
            const start = (state.currentPage - 1) * PAGE_SIZE;
            for (let i = start; i < Math.min(start + PAGE_SIZE, visRows.length); i++) visRows[i].classList.add('page-visible');
        }
        updatePagerUI();
    }

    function processAll() {
        if (state.isProcessing) return; state.isProcessing = true;
        invalidateDataRowsCache();
        try {
            const prevId = primaryCurrency.id;
            detectPrimaryCurrency();
            if (primaryCurrency.id !== prevId) {
                _currencyTextCache.clear();
                for (const row of getDataRows()) {
                    ['category', 'currency', 'payment', 'amount', 'marketCount', 'itemText', 'paymentParts'].forEach(k => delete row.dataset[k]);
                }
            }
            resetAmountMap(state.counts); resetAmountMap(state.amounts);
            state.amountsByCurrency.clear(); state.amountsByPayment.clear();
            state.countsByCurrency.clear(); state.countsByPayment.clear();
            const gvs = { counts: state.counts, amounts: state.amounts, amtByCur: state.amountsByCurrency, amtByPm: state.amountsByPayment, cntByCur: state.countsByCurrency, cntByPm: state.countsByPayment };
            const allRows = getDataRows();
            for (const row of allRows) {
                if (!row.dataset.category) {
                    row.dataset.category = classifyRow(row);
                    row.dataset.itemText = (row.querySelector('td.wht_items')?.textContent ?? '').toLowerCase();
                    row.dataset.currency = detectCurrency(row);
                    row.dataset.payment = detectPayment(row);
                    row.dataset.amount = parseAmount(row);
                    const cat = row.dataset.category;
                    row.dataset.marketCount = MARKET_CATS.has(cat) ? (parseInt(row.querySelector('td.wht_type div')?.textContent, 10) || 1) : 1;
                }
                accumulateRow(row, gvs);
            }
            applyViewFilters(allRows, makeViewStats());
        } finally {
            state.isProcessing = false;
        }
    }

    const debouncedProcess = () => { clearTimeout(state.timers.debounce); state.timers.debounce = setTimeout(processAll, 200); };

    function accumulateRow(row, vs) {
        const cat = row.dataset.category; if (!cat) return;
        const cnt = parseInt(row.dataset.marketCount) || 1;
        vs.counts.set(cat, vs.counts.get(cat) + cnt);
        vs.counts.set('total', calcTotal(cat, cnt, vs.counts.get('total')));
        const amt = parseFloat(row.dataset.amount) || 0, curId = row.dataset.currency;
        if (curId === primaryCurrency.id) {
            vs.amounts.set(cat, vs.amounts.get(cat) + amt);
            vs.amounts.set('total', calcTotal(cat, amt, vs.amounts.get('total')));
            const pm = row.dataset.payment;
            if (pm === 'mixed') {
                for (const p of JSON.parse(row.dataset.paymentParts || '[]')) { addToMap(vs.amtByPm, p.pm, cat, p.amt); addToMap(vs.cntByPm, p.pm, cat, cnt); }
            } else if (pm) { addToMap(vs.amtByPm, pm, cat, amt); addToMap(vs.cntByPm, pm, cat, cnt); }
        } else { addToMap(vs.amtByCur, curId, cat, amt); addToMap(vs.cntByCur, curId, cat, cnt); }
    }

    function addToMap(map, key, cat, val) {
        let m = map.get(key); if (!m) { m = makeAmountMap(); map.set(key, m); }
        m.set(cat, m.get(cat) + val); m.set('total', calcTotal(cat, val, m.get('total')));
    }

    function getOrCreateSubRow(cacheMap, key, { rowClass, datasetKey, label, labelClass, labelColor }) {
        let info = cacheMap.get(key); if (info) return info;
        const elMap = new Map(), row = buildStatRow(elMap);
        row.classList.add('sub-stat-row', rowClass); row.dataset[datasetKey] = key;
        appendRowLabel(row, label, labelClass, labelColor);
        for (const [catKey, el] of elMap) {
            el.style.cursor = 'pointer'; el.title = t('subFilterClick') || '';
            el.addEventListener('click', e => {
                e.stopPropagation();
                const sf = state.subFilter;
                if (sf && sf.type === datasetKey && sf.key === key && sf.category === catKey) state.subFilter = null;
                else { const nf = { type: datasetKey, key, category: catKey }; if (datasetKey === 'payment') nf.currencyKey = primaryCurrency.id; state.subFilter = nf; }
                applyView();
            });
        }
        if (state.containerEl) state.containerEl.appendChild(row);
        info = { rowEl: row, elMap }; cacheMap.set(key, info); return info;
    }

    function appendRowLabel(row, text, cls, color) {
        const label = document.createElement('span');
        label.className = `stat-item ${cls}`;
        label.style.cssText = `width:auto;padding:0 6px;font-size:12px;font-style:normal;cursor:default;user-select:none;color:${color}`;
        label.textContent = text; row.appendChild(label);
    }

    const formatVal = (val, symbol, isCount) => isCount ? (val || '-') : (val > 0 ? `${symbol}${val.toFixed(2)}` : '-');
    const hasNonZero = (map, key) => [...(map?.get(key)?.values() || [])].some(v => v > 0);
    const anyPositive = (sMap, vMap, key, useSearch) => useSearch ? hasNonZero(vMap, key) : [...(sMap.get(key)?.values() || [])].some(v => v > 0);

    function refreshStats(visRows, vs) {
        const useSearch = !!state.searchQuery;
        const activeCurIds = new Set([...state.amountsByCurrency.keys()].filter(id => anyPositive(state.amountsByCurrency, vs.amtByCur, id, useSearch) || anyPositive(state.countsByCurrency, vs.cntByCur, id, useSearch)));
        const activePmIds = new Set([...state.amountsByPayment.keys()].filter(id => anyPositive(state.amountsByPayment, vs.amtByPm, id, useSearch) || anyPositive(state.countsByPayment, vs.cntByPm, id, useSearch)));
        const hasExpandable = activePmIds.size > 0 || activeCurIds.size > 0;

        for (const m of [state.secondaryStats, state.paymentStats]) for (const [, info] of m) if (info.rowEl) info.rowEl.style.display = 'none';
        state.containerEl?.querySelectorAll('.shc-primary-sep').forEach(el => el.style.display = 'none');

        const ds = state.showAmounts
            ? { primary: state.amounts, search: vs.amounts, byPm: vs.amtByPm, byCur: vs.amtByCur, pmState: state.amountsByPayment, curState: state.amountsByCurrency, symbol: primaryCurrency.symbol, isCount: false }
            : { primary: state.counts, search: vs.counts, byPm: vs.cntByPm, byCur: vs.cntByCur, pmState: state.countsByPayment, curState: state.countsByCurrency, symbol: '', isCount: true };
        const getPrimary = key => useSearch ? (ds.search.get(key) || 0) : ds.primary.get(key);

        if (state.statTotalEl) state.statTotalEl.textContent = formatVal(getPrimary('total'), ds.symbol, ds.isCount);
        for (const c of CATEGORIES) { const el = state.statCountEls.get(c.id); if (el) el.textContent = formatVal(getPrimary(c.id), ds.symbol, ds.isCount); }

        if (state.secToggleBtn) { state.secToggleBtn.style.display = hasExpandable ? '' : 'none'; state.secToggleBtn.textContent = state.showSecondaryRow ? '▾' : '▸'; }
        if (state.showSecondaryRow) {
            const orderedRows = [];
            for (const pm of PM_METHODS) {
                if (!activePmIds.has(pm.id)) continue;
                const info = getOrCreateSubRow(state.paymentStats, pm.id, { rowClass: 'payment-stat-row', datasetKey: 'payment', label: t('pm' + pm.id.charAt(0).toUpperCase() + pm.id.slice(1)), labelClass: 'pm-label', labelColor: pm.color });
                const getVal = key => useSearch ? (ds.byPm?.get(pm.id)?.get(key) || 0) : (ds.pmState.get(pm.id)?.get(key) || 0);
                fillStatRow(info, getVal, ds.symbol, ds.isCount);
                orderedRows.push(info.rowEl);
                if (pm.id === 'wallet') {
                    info.rowEl.querySelector('.primary-currency-hint')?.remove();
                    const hint = document.createElement('span');
                    hint.className = 'primary-currency-hint';
                    hint.style.cssText = 'display:inline-block;padding:3px 10px;border-radius:10px;font-size:12px;font-weight:600;letter-spacing:-0.1px;margin-left:25px;cursor:default;user-select:none;background:rgba(102,192,244,.1);color:#66c0f4;border:1px solid rgba(102,192,244,.18)';
                    hint.textContent = `${t('primaryCurrencyHint')}${primaryCurrency.symbol}${primaryCurrency.id}(${primaryCurrency.label})`;
                    info.rowEl.appendChild(hint);
                }
            }
            let firstCur = true;
            for (const curId of activeCurIds) {
                const cur = CURRENCY_MAP.get(curId); if (!cur) continue;
                if (firstCur) {
                    const sep = document.createElement('div');
                    sep.className = 'shc-primary-sep';
                    sep.style.cssText = 'height:2px;background:linear-gradient(to right,transparent,var(--border),transparent);margin:6px 0;border-radius:1px';
                    if (state.containerEl) { state.containerEl.appendChild(sep); orderedRows.push(sep); }
                    firstCur = false;
                }
                const info = getOrCreateSubRow(state.secondaryStats, cur.id, { rowClass: 'sec-stat-row', datasetKey: 'currency', label: cur.label, labelClass: 'sec-currency-label', labelColor: '#8a9ba8' });
                const getVal = key => useSearch ? (ds.byCur?.get(cur.id)?.get(key) || 0) : (ds.curState.get(cur.id)?.get(key) || 0);
                fillStatRow(info, getVal, state.showAmounts ? cur.symbol : '', ds.isCount);
                orderedRows.push(info.rowEl);
            }
            for (const rowEl of orderedRows) { if (state.containerEl) state.containerEl.appendChild(rowEl); rowEl.style.display = 'flex'; }
            const sf = state.subFilter;
            const highlight = (info, dk) => { for (const [catKey, el] of info.elMap) { const act = sf && sf.type === dk && sf.key === info.rowEl.dataset[dk] && sf.category === catKey; el.style.color = act ? 'var(--accent)' : ''; el.style.textDecoration = act ? 'underline' : ''; } };
            for (const [, info] of state.paymentStats) highlight(info, 'payment');
            for (const [, info] of state.secondaryStats) highlight(info, 'currency');
        }
    }

    const fillStatRow = (info, getVal, symbol, isCount) => { for (const k of ['total', ...CATEGORIES.map(c => c.id)]) { const el = info.elMap.get(k); if (el) el.textContent = formatVal(getVal(k), symbol, isCount); } };

    // ==================== 筛选与分页 ====================
    function applyFilter(type) {
        const tb = getTBody(); if (!tb) return;
        const oldCls = state.currentFilter !== 'all' && `filter-${state.currentFilter}`;
        const newCls = type !== 'all' && `filter-${type}`;
        if (oldCls) tb.classList.remove(oldCls); if (newCls) tb.classList.add(newCls);
        state.currentFilter = type; state.subFilter = null; state.currentPage = 1; applyView();
    }

    function applyView() { if (getTBody()) applyViewFilters(getDataRows(), makeViewStats()); }

    function updatePagerUI() {
        if (!state.prevBtnEl) return;
        if (state.showAllMode) {
            state.showAllBtnEl.textContent = t('pagedView'); state.showAllBtnEl.classList.add('active-mode');
            state.prevBtnEl.disabled = state.nextBtnEl.disabled = true;
            if (state.pageInputEl) { state.pageInputEl.value = 1; state.pageInputEl.disabled = true; }
        } else {
            state.showAllBtnEl.textContent = t('showAll'); state.showAllBtnEl.classList.remove('active-mode');
            state.prevBtnEl.disabled = state.currentPage <= 1; state.nextBtnEl.disabled = state.currentPage >= state.totalPages;
            if (state.pageInputEl) { state.pageInputEl.value = state.currentPage; state.pageInputEl.disabled = false; }
        }
        if (state.pageTotalEl) state.pageTotalEl.textContent = state.totalPages;
    }

    // ==================== 加载更多监听 ====================
    function autoClickLoadMore() {
        const btn = document.querySelector('#load_more_button');
        if (!btn || btn.offsetParent === null || btn.style.display === 'none' || btn.disabled) return;
        btn.click();
    }

    function styleLoadMoreBtn(btn) {
        if (!btn) return;
        btn.className = 'load-more-btn';
        btn.style.cssText = 'width:350px;height:36px;box-sizing:border-box;padding:0;font-size:14px;display:flex;align-items:center;justify-content:center;white-space:nowrap;position:absolute;right:0;z-index:99999';
        btn.addEventListener('click', e => e.stopPropagation());
        const statRow = state.containerEl?.querySelector('.stat-row');
        if (statRow) statRow.appendChild(btn);
    }

    function interceptLoadMore() {
        const btn = document.querySelector('#load_more_button');
        if (!btn || btn.dataset.intercepted) return;
        btn.dataset.intercepted = 'true';
        styleLoadMoreBtn(btn);
        btn.addEventListener('click', () => { waitForDataStable().then(() => { processAll(); setTimeout(autoClickLoadMore, 200); }); });
    }

    function startLoadMoreObserver() {
        const parent = document.querySelector('.wallet_history_table')?.parentElement || document.querySelector('#main_content');
        if (!parent || parent.dataset.loadMoreObs) return;
        parent.dataset.loadMoreObs = 'true';
        const obs = new MutationObserver(() => interceptLoadMore());
        obs.observe(parent, { childList: true, subtree: true });
        state.disposers.push(() => obs.disconnect());
    }

    function waitForDataStable() {
        return new Promise(resolve => {
            const tb = getTBody(); if (!tb) { resolve(); return; }
            let settleTimer = null, safetyTimer = null;
            const done = () => { clearTimeout(safetyTimer); clearTimeout(settleTimer); obs.disconnect(); const ric = window.requestIdleCallback || (cb => setTimeout(cb, 1)); ric(() => resolve()); };
            const obs = new MutationObserver(() => {
                clearTimeout(settleTimer);
                settleTimer = setTimeout(done, 300);
            });
            obs.observe(tb, { childList: true, subtree: true });
            safetyTimer = setTimeout(done, 5000);
        });
    }

    function startTableObserver() {
        if (state.observers.table) state.observers.table.disconnect();
        const tb = getTBody(); if (!tb) return;
        state.observers.table = new MutationObserver(muts => { if (muts.some(m => Array.from(m.addedNodes).some(n => n.nodeType === 1 && n.nodeName === 'TR'))) { invalidateDataRowsCache(); debouncedProcess(); } });
        state.observers.table.observe(tb, { childList: true });
        state.disposers.push(() => { state.observers.table?.disconnect(); clearTimeout(state.timers.debounce); });
    }

    // ==================== 数据导出 ====================
    const PM_LABELS = { alipay: () => t('pmAlipay'), wechat: () => t('pmWechat'), wallet: () => t('pmWallet'), unionpay: () => t('pmUnionpay'), paypal: () => t('pmPaypal'), mastercard: () => t('pmMastercard'), visa: () => t('pmVisa'), other: () => t('pmOther') };

    function getRowPayments(row) {
        const pm = row.dataset.payment; if (!pm) return [];
        const mk = (p, a) => ({ method: PM_LABELS[p]?.() ?? p, amount: fmtAmt(a) });
        if (pm === 'mixed') { try { return JSON.parse(row.dataset.paymentParts || '[]').map(p => mk(p.pm, p.amt)); } catch { return []; } }
        return [mk(pm, parseFloat(row.dataset.amount) || 0)];
    }

    function getExportData() {
        const data = [];
        for (const row of getDataRows()) {
            if (!row.dataset.category || row.dataset.category === 'other') continue;
            const rawDate = row.querySelector('.wht_date')?.textContent.replace(/\s+/g, ' ').trim() || '';
            const date = fmtDate(parseDateStr(rawDate)) || rawDate;
            const items = (row.querySelector('.wht_items')?.textContent || '').split(/[\n\t]+/).map(s => s.trim()).filter(Boolean);
            const total = row.querySelector('.wht_total')?.textContent.replace(/\s+/g, ' ').trim() || '';
            const walletChange = row.querySelector('.wht_wallet_change')?.textContent.replace(/\s+/g, ' ').trim() || '';
            const payments = getRowPayments(row);
            const catLabel = t(row.dataset.category);
            const typeText = (row.querySelector('.wht_type')?.textContent || '').trim();
            const actionMatch = typeText.match(/^(购买|購買|退款|礼物购买|禮物購買|游戏内购买|遊戲內物品購買|市场交易|市集交易|充值|转换|轉換|Purchase|Refund|Gift Purchase|In-Game Purchase|Market Transaction|Top-up|Wallet|Convert)/im);
            const action = actionMatch ? actionMatch[1] : '';
            const itemsList = items.length > 0 ? items : [''];
            const pmFields = [0,1,2].reduce((o, i) => { o[`pm${i}`] = payments[i]?.method || ''; o[`pa${i}`] = payments[i]?.amount || ''; return o; }, {});
            for (let i = 0; i < itemsList.length; i++) {
                data.push({ date, item: itemsList[i], action, category: catLabel, total, wallet_change: walletChange,
                    payment_method_1: pmFields.pm0, payment_amount_1: pmFields.pa0,
                    payment_method_2: pmFields.pm1, payment_amount_2: pmFields.pa1,
                    payment_method_3: pmFields.pm2, payment_amount_3: pmFields.pa2,
                    is_split_first: i === 0, split_count: itemsList.length,
                });
            }
        }
        return data;
    }

    function downloadBlob(blob, filename) {
        const url = URL.createObjectURL(blob), a = document.createElement('a');
        a.href = url; a.download = filename; a.style.display = 'none';
        document.body.appendChild(a); a.click();
        setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 500);
    }

    function doExport(format) {
        try {
            const data = getExportData(); if (!data.length) { showToast(t('exportNoData'), 'error'); return; }
            const now = new Date();
            const ts = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}_${String(now.getHours()).padStart(2,'0')}${String(now.getMinutes()).padStart(2,'0')}${String(now.getSeconds()).padStart(2,'0')}`;
            if (format === 'csv') {
                const headers = [t('csvDate'), t('csvItem'), t('csvAction'), t('csvCategory'), t('csvTotal'), t('csvWalletChange'), t('csvPm1'), t('csvPa1'), t('csvPm2'), t('csvPa2'), t('csvPm3'), t('csvPa3')];
                const esc = s => `"${String(s).replace(/"/g, '""')}"`;
                const csv = [headers.join(','), ...data.map(r => [r.date, r.item, r.action, r.category, r.total, r.wallet_change,
                    r.payment_method_1, r.payment_amount_1, r.payment_method_2, r.payment_amount_2, r.payment_method_3, r.payment_amount_3].map(esc).join(','))].join('\n');
                downloadBlob(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' }), `steam-history-${ts}.csv`);
            } else {
                const clean = data.map(r => ({
                    date: r.date, item: r.item, action: r.action, category: r.category, total: r.total, wallet_change: r.wallet_change,
                    payments: [1,2,3].map(i => r[`payment_method_${i}`] && r[`payment_amount_${i}`] ? { method: r[`payment_method_${i}`], amount: r[`payment_amount_${i}`] } : null).filter(Boolean),
                    ...(r.split_count > 1 ? { split_info: { is_first: r.is_split_first, total_items: r.split_count } } : {})
                }));
                downloadBlob(new Blob([JSON.stringify(clean, null, 2)], { type: 'application/json;charset=utf-8;' }), `steam-history-${ts}.json`);
            }
            showToast(t('exportSuccess'), 'success');
        } catch (err) { console.error(`Export ${format} failed:`, err); showToast(t('exportFail') + ': ' + err.message, 'error'); }
    }

    // ==================== 图表与导出 ====================
    const _svgP = 'width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';
    const SVG_ICONS = {
        donut: `<svg ${_svgP}><path d="M21.21 15.89A10 10 0 1 1 8 2.83"/><path d="M22 12A10 10 0 0 0 12 2v10z"/></svg>`,
        barChart: `<svg ${_svgP}><line x1="12" y1="20" x2="12" y2="10"/><line x1="18" y1="20" x2="18" y2="4"/><line x1="6" y1="20" x2="6" y2="16"/></svg>`,
        regionCD: `<svg ${_svgP}><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>`,
        gift: `<svg ${_svgP}><polyline points="20 12 20 22 4 22 4 12"/><rect x="2" y="7" width="20" height="5"/><line x1="12" y1="22" x2="12" y2="7"/><path d="M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z"/><path d="M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z"/></svg>`,
        discount: `<svg ${_svgP}><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></svg>`,
        download: `<svg ${_svgP}><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>`
    };

    function createIconButton(icon, title, onClick) {
        const btn = document.createElement('button'); btn.innerHTML = icon; btn.title = title; btn.className = 'icon-btn';
        btn.addEventListener('click', e => { e.stopPropagation(); e.preventDefault(); onClick(); }); return btn;
    }

    function createModal(prefix, title) {
        const modal = document.createElement('div'); modal.className = `shc-modal ${prefix}-modal`;
        modal.innerHTML = `<div class="shc-modal-content ${prefix}-content"><button class="shc-modal-close">&times;</button><div class="shc-modal-title">${escapeHtml(title)}</div><div class="${prefix}-subtitle"></div><div class="${prefix}-chart"></div><div class="shc-legend ${prefix}-legend"></div></div>`;
        document.body.appendChild(modal);
        const hide = () => modal.classList.remove('visible');
        modal.addEventListener('click', e => { if (e.target === modal) hide(); });
        modal.querySelector('.shc-modal-close').addEventListener('click', hide);
        state.disposers.push(() => modal.remove());
        return { modal, hide, subtitleEl: modal.querySelector(`.${prefix}-subtitle`), chartEl: modal.querySelector(`.${prefix}-chart`), legendEl: modal.querySelector(`.${prefix}-legend`) };
    }

    function renderLegend(legendEl, data, valueFn) {
        legendEl.innerHTML = data.map(d => `<div class="legend-item"><div class="legend-color" style="background:${d.color}"></div><div class="legend-label">${escapeHtml(t(d.id))}</div><div class="legend-value">${escapeHtml(valueFn(d))}</div></div>`).join('');
    }

    function buildDonutSvg(pdata, total, centerLabel) {
        const S = 200, SW = 40, R = (S - SW) / 2, C = 2 * Math.PI * R;
        let off = 0;
        const segs = pdata.map(d => {
            const da = (d.pct / 100) * C, do_ = -off; off += da;
            return `<circle cx="${S/2}" cy="${S/2}" r="${R}" fill="none" stroke="${d.color}" stroke-width="${SW}" stroke-dasharray="${da} ${C - da}" stroke-dashoffset="${do_}" transform="rotate(-90 ${S/2} ${S/2})" style="transition:all .3s ease"/>`;
        }).join('');
        return `<svg class="shc-donut-svg" width="${S}" height="${S}" viewBox="0 0 ${S} ${S}">${segs}<text x="50%" y="45%" text-anchor="middle" fill="#c7d5e0" font-size="28" font-weight="bold">${escapeHtml(total)}</text><text x="50%" y="58%" text-anchor="middle" fill="#8a9ba8" font-size="12">${escapeHtml(centerLabel)}</text></svg>`;
    }

    const hideModal = key => state[key]?.modal.classList.remove('visible');
    const hideAllModals = () => ['donutRefs', 'barRefs', 'regionCdRefs', 'giftAllowanceRefs', 'discountRefs'].forEach(hideModal);
    const cardRow = (label, value, cls = '') => `<div class="shc-regioncd-grid"><span class="shc-regioncd-label">${escapeHtml(label)}</span><span class="shc-regioncd-value ${cls}">${escapeHtml(value)}</span></div>`;
    const fmtAmt = v => `${primaryCurrency.symbol}${v.toFixed(2)}`;

    const buildDonutData = (cats, getter) => {
        const data = cats.map(c => ({ ...c, val: getter(c.id) || 0 }));
        const total = data.reduce((s, d) => s + d.val, 0);
        return { data, total, pdata: data.filter(d => d.val > 0).map(d => ({ ...d, pct: total > 0 ? d.val / total * 100 : 0 })) };
    };

    function showDonutChart() {
        if (!state.donutRefs) state.donutRefs = createModal('shc-donut', t('donutTitle'));
        const { modal, chartEl, legendEl } = state.donutRefs;
        const DONUT_CATS = CATEGORIES.filter(c => SPENDING_CATS.has(c.id));
        const cnt = buildDonutData(DONUT_CATS, id => state.counts.get(id));
        const amt = buildDonutData(DONUT_CATS, id => state.amounts.get(id));
        const sym = primaryCurrency.symbol;

        chartEl.innerHTML = `<div class="shc-chart-pair"><div class="shc-chart-item"><div class="shc-donut-subtitle">${escapeHtml(t('countLabel'))}</div>${buildDonutSvg(cnt.pdata, cnt.total, t('totalLabel'))}</div><div class="shc-chart-item"><div class="shc-donut-subtitle">${escapeHtml(t('amountLabel'))}（${escapeHtml(sym)}）</div>${buildDonutSvg(amt.pdata, `${sym}${amt.total.toFixed(0)}`, t('totalLabel'))}</div></div>`;
        const legendData = DONUT_CATS.filter(c => (state.counts.get(c.id) || 0) > 0 || (state.amounts.get(c.id) || 0) > 0);
        renderLegend(legendEl, legendData, d => `${state.counts.get(d.id) || 0}${t('countUnit')}  ${fmtAmt(state.amounts.get(d.id) || 0)}`);
        modal.classList.add('visible');
    }

    function buildBarSvg(data, title, maxVal) {
        const W = 400, H = 380, P = { t: 30, r: 20, b: 40, l: 70 };
        const aw = W - P.l - P.r, ah = H - P.t - P.b;
        const bw = Math.min(50, aw / data.length * 0.6), gap = aw / data.length - bw;
        const max = maxVal || Math.max(...data.map(d => d.amount), 1);
        let bars = '', yAxis = '';
        data.forEach((d, i) => {
            const bh = (d.amount / max) * ah, x = P.l + i * (bw + gap) + gap / 2, y = P.t + ah - bh;
            bars += `<rect x="${x}" y="${y}" width="${bw}" height="${bh}" fill="${d.color}" rx="4" ry="4" style="transition:all .3s ease"/><text x="${x + bw/2}" y="${y - 8}" text-anchor="middle" fill="#c7d5e0" font-size="11" font-weight="bold">${escapeHtml(fmtAmt(d.amount))}</text><text x="${x + bw/2}" y="${P.t + ah + 18}" text-anchor="middle" fill="#c7d5e0" font-size="12">${escapeHtml(t(d.id))}</text>`;
        });
        const sym = primaryCurrency.symbol;
        for (let i = 0; i <= 5; i++) {
            const v = (max / 5) * i, y = P.t + ah - (ah / 5) * i;
            yAxis += `<text x="${P.l - 8}" y="${y + 4}" text-anchor="end" fill="#8a9ba8" font-size="10">${escapeHtml(sym)}${v.toFixed(0)}</text>`;
            if (i > 0 && i < 5) yAxis += `<line x1="${P.l}" y1="${y}" x2="${W - P.r}" y2="${y}" stroke="#4a6a7a" stroke-width="1" stroke-dasharray="4,4" opacity="0.3"/>`;
        }
        return `<div class="shc-chart-item shc-barchart-item"><div class="shc-donut-subtitle">${escapeHtml(title)}</div><svg class="shc-barchart-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">${yAxis}${bars}</svg></div>`;
    }

    function showBarChart() {
        if (!state.barRefs) state.barRefs = createModal('shc-barchart', t('barTitle'));
        const { modal, chartEl, legendEl } = state.barRefs;
        const EXPEND_IDS = ['store', 'ingame', 'gift', 'market_buy'], INCOME_IDS = ['market_sell', 'convert', 'refund'];
        const catAmounts = ids => ids.map(id => { const c = CATEGORIES.find(x => x.id === id); return { ...c, amount: state.amounts.get(id) || 0 }; }).filter(d => d.amount > 0);
        const expendData = catAmounts(EXPEND_IDS), incomeData = catAmounts(INCOME_IDS);
        if (!expendData.length && !incomeData.length) { showToast(t('noChartData'), 'info'); return; }
        const allMax = Math.max(...[...expendData, ...incomeData].map(d => d.amount), 1);
        const barPair = (data, title) => data.length ? buildBarSvg(data, title, allMax) : '';
        chartEl.innerHTML = `<div class="shc-chart-pair">${barPair(expendData, t('expendLabel'))}${barPair(incomeData, t('incomeLabel'))}</div><div class="shc-regioncd-note" style="margin-top:10px;font-size:13px">${escapeHtml(t('currencyNote').replace('{currency}', primaryCurrency.label))}</div>`;
        legendEl.innerHTML = ''; modal.classList.add('visible');
    }

    // ==================== 转区 CD ====================
    const escapeHtml = text => String(text ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/\n/g,' ');
    const safeI18N = key => escapeHtml(t(key)).replace(/&lt;br\s*\/?&gt;/gi, '<br>');
    const startOfDay = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());

    const RegionCD = (() => {
        const cellText = el => el ? normText(el.innerText || el.textContent) : '';
        const RE_PURCHASE = /购买|purchase/i, RE_MARKET = /市场|market/i, RE_RETAIL = /零售|retail/i, RE_WALLET_FUNDS = /钱包资金|wallet funds?|wallet credit/i;
        const isStorePurchase = t => RE_PURCHASE.test(t) && !RE_MARKET.test(t);

        function extractCurrency(text) {
            for (const line of normText(text).split(/\r?\n/).map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean)) {
                if (!/\d/.test(line)) continue;
                const pre = line.match(/^[+\-]?\s*([^\d\s.,+\-]+(?:\s+[^\d\s.,+\-]+)?)\s*(?=\d)/);
                if (pre) return pre[1].trim();
                const suf = line.match(/\d[\d\s.,]*\s*([^\d\s.,+\-]+(?:\s+[^\d\s.,+\-]+)?)\s*$/);
                if (suf) return suf[1].trim();
            }
            return null;
        }

        function getCurrencyCell(row, typeText) {
            const cells = [row.querySelector('.wht_wallet_balance'), row.querySelector('.wht_total'), row.querySelector('.wht_price'), row.querySelector('.wht_wallet_change')];
            const order = isStorePurchase(typeText) ? [0,1,2,3] : [0,3,1,2];
            for (const i of order) { const t = cellText(cells[i]); if (t && t !== '--') return cells[i]; }
            return cells.find(Boolean) || null;
        }

        function parseRows() {
            const records = [];
            for (const row of document.querySelectorAll('.wallet_table_row')) {
                const dateEl = row.querySelector('.wht_date'); if (!dateEl) continue;
                const dateText = normText(dateEl.textContent), typeText = cellText(row.querySelector('.wht_type'));
                const amountEl = getCurrencyCell(row, typeText); if (!amountEl) continue;
                const amountText = cellText(amountEl);
                if (!dateText || !amountText || amountText === '--') continue;
                if (RE_RETAIL.test(typeText) && RE_WALLET_FUNDS.test(cellText(row.querySelector('.wht_items')))) continue;
                const date = parseDateStr(dateText), rawCurrency = extractCurrency(amountText);
                let currency = resolveCurrencyId(rawCurrency, amountText);
                if (!currency && /¥/.test(amountText) && !/JP¥|JPY/i.test(amountText)) currency = detectCurrency(row);
                if (!currency) currency = rawCurrency;
                if (!date || !currency) continue;
                const itemsText = cellText(row.querySelector('.wht_items'));
                records.push({ date, dateText, currency, itemsText, isStorePurchase: isStorePurchase(typeText), isMarket: RE_MARKET.test(typeText), row });
            }
            return records;
        }

        function findCurrencyChange(records) {
            const currentCurrency = records[0]?.currency || null;
            let allChanges = [];

            // === 第一步：有余额转换 — 搜索物品列包含"货币转换"的行 ===
            const RE_CONVERT = /货币转换|貨幣轉換|Currency\s+Conversion/i;
            const RE_GIFT_CARD = /兑换数字礼物卡|兌換數字禮物卡|Redeem\s+Digital\s+Gift\s+Card/i;
            const conversionRows = [];
            for (let i = 0; i < records.length; i++) {
                const itemsText = records[i].itemsText || '';
                if (!RE_CONVERT.test(itemsText)) continue;
                // 如果上一行（更旧）是兑换数字礼物卡或退款，跳过（非真实转区）
                if (i + 1 < records.length) {
                    const prevText = records[i + 1].itemsText || '';
                    if (RE_GIFT_CARD.test(prevText) || /退款|refunded?/i.test(prevText)) continue;
                }
                // 从物品文本提取目标货币（如"货币转换至 CNY（中国（大陆））"）
                let toCur = records[i].currency;
                const cMatch = itemsText.match(/(?:货币转换至|貨幣轉換至|Currency\s+Conversion\s+to)\s*([A-Z]{3})/i);
                if (cMatch) toCur = cMatch[1].toUpperCase();
                // 取下一行（更旧）的货币作为转区前货币（records按日期降序，i+1是更旧的行）
                const prevCur = i + 1 < records.length ? records[i + 1].currency : null;
                // 日期取本行（货币转换行）的日期
                conversionRows.push({ idx: i, date: records[i].date, dateText: records[i].dateText, from: prevCur, to: toCur, row: records[i].row });
            }

            // 去重：如果前后两行都转区到同一货币（如CNY），以第一次为准，第二次是充值卡充值，删除
            const dedupedConversions = [];
            for (let i = 0; i < conversionRows.length; i++) {
                if (dedupedConversions.length > 0) {
                    const prev = dedupedConversions[dedupedConversions.length - 1];
                    // 同一天且目标货币相同 → 重复，跳过
                    if (prev.to === conversionRows[i].to && fmtDate(prev.date) === fmtDate(conversionRows[i].date)) continue;
                }
                dedupedConversions.push(conversionRows[i]);
            }

            // 将余额转换加入结果（跳过同货币转换，如 CNY→CNY）
            const conversionDateSet = new Set();
            for (const c of dedupedConversions) {
                if (c.from && c.to && c.from === c.to) continue;
                allChanges.push({ date: c.date, dateText: c.dateText, from: c.from, to: c.to, row: c.row });
                conversionDateSet.add(fmtDate(c.date));
            }

            // === 第二步：无余额转换 — 仅遍历直购和市场行，货币突然变化说明转区 ===
            const cdRecords = records.filter(r => r.isStorePurchase || r.isMarket);
            for (let i = 1; i < cdRecords.length; i++) {
                if (cdRecords[i].currency !== cdRecords[i - 1].currency) {
                    // cdRecords按日期降序，cdRecords[i-1]是新货币（日期更新），cdRecords[i]是旧货币
                    const changeDateKey = fmtDate(cdRecords[i - 1].date);
                    const from = cdRecords[i].currency, to = cdRecords[i - 1].currency;
                    // 如果日期与有余额转换的日期相同，跳过（避免重复）
                    if (conversionDateSet.has(changeDateKey)) continue;
                    // 如果与已有的变更重复（同from同to），跳过
                    const isDup = allChanges.some(c => c.from === from && c.to === to);
                    if (isDup) continue;
                    allChanges.push({ date: cdRecords[i - 1].date, dateText: cdRecords[i - 1].dateText, from, to, row: cdRecords[i - 1].row });
                }
            }

            // 按日期降序排列（最新在前）
            allChanges.sort((a, b) => b.date - a.date);

            // === 第三步：确定最近一次转区信息 ===
            if (!allChanges.length) return { found: false, currentCurrency, allChanges };

            const latestChange = allChanges[0];
            return { found: true, currentCurrency, changeDate: latestChange.date, previousCurrency: latestChange.from === currentCurrency ? latestChange.to : latestChange.from, allChanges };
        }

        const curLabel = id => { const c = CURRENCY_MAP.get(id) || CUR_BY_SYMBOL.get(id); return c ? `${c.id} (${c.symbol} ${c.label})` : id; };
        let lastGroups = [];

        const renderHistory = allChanges => {
            if (!allChanges?.length) return '';
            lastGroups = [];
            for (const c of allChanges) {
                const key = fmtDate(c.date), last = lastGroups[lastGroups.length - 1];
                if (last && last.key === key) last.items.push(c); else lastGroups.push({ key, items: [c] });
            }
            const arrow = '<span style="color:var(--accent);margin:0 4px">→</span>';
            const rows = lastGroups.map((g, gi) => {
                const dateCell = escapeHtml(fmtDate(g.items[0].date));
                let currencyCell;
                if (g.items.length >= 2) {
                    const sorted = [...g.items].reverse(); // 按时间正序（从旧到新）
                    const path = [sorted[0].from, ...sorted.map(it => it.to)];
                    currencyCell = path.map(c => escapeHtml(curLabel(c))).join(` ${arrow} `) + ` <span style="color:#f0a050;font-size:11px">（⚡️⚡️⚡️）</span>`;
                } else { currencyCell = `${escapeHtml(curLabel(g.items[0].from))} ${arrow} ${escapeHtml(curLabel(g.items[0].to))}`; }
                return `<tr data-cd-group="${gi}" style="transition:background .15s;cursor:pointer"><td style="padding:6px 10px;color:var(--text);border-bottom:1px solid rgba(255,255,255,.06);font-variant-numeric:tabular-nums">${dateCell}</td><td style="padding:6px 10px;color:var(--text);border-bottom:1px solid rgba(255,255,255,.06)">${currencyCell}</td></tr>`;
            }).join('');
            return `<div style="margin-top:14px;padding-top:12px;border-top:1px solid rgba(255,255,255,.08)"><div style="color:var(--muted,#8a9ba8);font-size:13px;margin-bottom:8px;font-weight:500">${escapeHtml(t('cdHistoryTitle'))}</div><table style="width:100%;border-collapse:collapse;font-size:12px"><thead><tr><th style="text-align:left;padding:6px 10px;color:var(--muted,#8a9ba8);border-bottom:1px solid rgba(255,255,255,.12);font-weight:500;font-size:11px;text-transform:uppercase;letter-spacing:.5px">${escapeHtml(t('cdHistoryDate'))}</th><th style="text-align:left;padding:6px 10px;color:var(--muted,#8a9ba8);border-bottom:1px solid rgba(255,255,255,.12);font-weight:500;font-size:11px;text-transform:uppercase;letter-spacing:.5px">${escapeHtml(t('cdHistoryCurrency'))}</th></tr></thead><tbody>${rows}</tbody></table></div>`;
        };

        function renderResult(result) {
            if (!result.found) {
                const cur = result.currentCurrency ? curLabel(result.currentCurrency) : '—';
                let h = cardRow(t('cdCurrentCurrency'), cur) + cardRow(t('cdPrevCurrency'), '—') + cardRow(t('cdChangeDate'), '—') + cardRow(t('cdExpireDate'), '—');
                h += `<div class="shc-regioncd-progress"><div class="shc-regioncd-progress-bar free" style="width:100%"></div><span class="shc-regioncd-progress-text">${escapeHtml(t('cdNoChange'))}</span></div>`;
                h += renderHistory(result.allChanges); return h;
            }
            const today = startOfDay(new Date()), changeDate = result.changeDate, cdEnd = new Date(changeDate); cdEnd.setDate(cdEnd.getDate() + CD_DAYS);
            const remain = Math.ceil((cdEnd - today) / 864e5), free = remain <= 0, elapsed = Math.max(0, Math.ceil((today - changeDate) / 864e5));
            const progress = free ? 100 : Math.min(100, Math.max(0, (elapsed / CD_DAYS) * 100));
            let h = cardRow(t('cdCurrentCurrency'), curLabel(result.currentCurrency)) + cardRow(t('cdPrevCurrency'), curLabel(result.previousCurrency)) + cardRow(t('cdChangeDate'), fmtDate(changeDate)) + cardRow(t('cdExpireDate'), fmtDate(cdEnd), free ? 'free' : 'locked');
            h += `<div class="shc-regioncd-progress"><div class="shc-regioncd-progress-bar ${free?'free':'locked'}" style="width:${progress.toFixed(1)}%"></div><span class="shc-regioncd-progress-text">${free ? escapeHtml(t('cdFree')) : escapeHtml(t('cdRemain').replace('{remain}', remain).replace('{elapsed}', elapsed))}</span></div>`;
            h += renderHistory(result.allChanges); return h;
        }

        function analyze() { const records = parseRows(), filtered = records.filter(r => r.date <= startOfDay(new Date())); return renderResult(findCurrencyChange(filtered)); }
        return { analyze, getLastGroups: () => lastGroups };
    })();

    function showRegionCD() {
        if (!state.regionCdRefs) state.regionCdRefs = createModal('shc-regioncd', t('regionCdTitle'));
        const { modal, chartEl } = state.regionCdRefs;
        try { chartEl.innerHTML = RegionCD.analyze(); } catch (err) { console.error('[RegionCD] 分析失败:', err); chartEl.innerHTML = `<div style="text-align:center;padding:20px;color:#ef4444">${escapeHtml(t('analyzeFail')).replace('{msg}', escapeHtml(err.message))}</div>`; }
        const cdGroups = RegionCD.getLastGroups();
        for (let gi = 0; gi < cdGroups.length; gi++) {
            const tr = chartEl.querySelector(`tr[data-cd-group="${gi}"]`);
            if (tr) tr.addEventListener('click', () => {
                const targetRow = cdGroups[gi].items[0].row; if (!targetRow?.scrollIntoView) return;
                hideModal('regionCdRefs');
                if (!state.showAllMode) { state.showAllMode = true; state.currentPage = 1; }
                state.subFilter = null; state.currentFilter = 'all'; state.searchQuery = ''; applyView();
                requestAnimationFrame(() => requestAnimationFrame(() => {
                    targetRow.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    targetRow.style.transition = 'background .3s'; targetRow.style.background = 'rgba(102,192,244,.25)';
                    setTimeout(() => { targetRow.style.background = ''; }, 2000);
                }));
            });
        }
        modal.classList.add('visible');
    }

    // ==================== 送礼额度 ====================
    function showGiftAllowance() {
        if (!state.giftAllowanceRefs) state.giftAllowanceRefs = createModal('shc-gift-allowance', `${t('giftTitle')}(${primaryCurrency.symbol}${primaryCurrency.id})`);
        const { modal, chartEl } = state.giftAllowanceRefs;
        const storeAmt = state.amounts.get('store') || 0, refundAmt = state.amounts.get('refund') || 0, giftAmt = state.amounts.get('gift') || 0, remaining = storeAmt - refundAmt - giftAmt;
        let h = cardRow(t('giftStore'), fmtAmt(storeAmt)) + cardRow(t('giftRefund'), fmtAmt(refundAmt)) + cardRow(t('giftAllowance'), fmtAmt(storeAmt - refundAmt));
        h += `<div class="shc-regioncd-grid"><span class="shc-regioncd-label">${escapeHtml(t('giftRemaining'))}</span><span class="shc-regioncd-status ${remaining >= 0 ? 'free' : 'locked'}">${escapeHtml(fmtAmt(remaining))}</span></div>`;
        h += `<div class="shc-regioncd-note">${safeI18N('giftNote')}</div>`;
        const total = storeAmt || 1, pct = v => (v / total * 100).toFixed(1);
        const barSeg = (w, cls, label) => `<div class="shc-gift-bar-seg ${cls}" style="width:${w}%"><span>${w > 8 ? escapeHtml(label) : ''}</span></div>`;
        h += `<div class="shc-gift-bar">${barSeg(pct(refundAmt), 'shc-gift-bar-refund', t('giftRefund'))}${barSeg(pct(giftAmt), 'shc-gift-bar-gift', t('giftSent'))}${barSeg(pct(Math.max(0, remaining)), 'shc-gift-bar-remain', t('giftRemaining'))}</div>`;
        h += `<div class="shc-gift-bar-legend"><span class="shc-gift-legend-item"><i class="shc-gift-legend-dot shc-gift-bar-refund"></i>${escapeHtml(t('giftRefund'))} ${escapeHtml(fmtAmt(refundAmt))}</span><span class="shc-gift-legend-item"><i class="shc-gift-legend-dot shc-gift-bar-gift"></i>${escapeHtml(t('giftSent'))} ${escapeHtml(fmtAmt(giftAmt))}</span><span class="shc-gift-legend-item"><i class="shc-gift-legend-dot shc-gift-bar-remain"></i>${escapeHtml(t('giftRemaining'))} ${escapeHtml(fmtAmt(remaining))}</span></div>`;
        chartEl.innerHTML = h; modal.classList.add('visible');
    }

    // ==================== 商店折扣统计 ====================
    function showDiscount() {
        if (!state.discountRefs) state.discountRefs = createModal('shc-discount', `${t('discountTitle')}(${primaryCurrency.symbol}${primaryCurrency.id})`);
        const { modal, chartEl } = state.discountRefs;
        const rows = getDataRows();
        let totalOriginal = 0, totalPaid = 0, totalCount = 0;
        for (const row of rows) {
            if (row.dataset.category !== 'store' || row.dataset.currency !== primaryCurrency.id) continue;
            totalCount++;
            const baseTd = row.querySelector('td.wht_base_price');
            if (!baseTd) continue;
            const discounted = baseTd.querySelector('.wht_base_price_discounted');
            if (discounted) {
                const origEl = discounted.querySelector('.wht_original_price');
                const discEl = discounted.querySelector('.wht_discounted_price');
                if (origEl && discEl) {
                    const origVal = parseNumber(origEl.textContent, primaryCurrency.dc);
                    const discVal = parseNumber(discEl.textContent, primaryCurrency.dc);
                    if (origVal > 0) { totalOriginal += origVal; totalPaid += discVal; }
                }
            } else {
                const fullPrice = parseNumber(baseTd.textContent, primaryCurrency.dc);
                if (fullPrice > 0) { totalOriginal += fullPrice; totalPaid += fullPrice; }
            }
        }
        const totalSaved = totalOriginal - totalPaid;
        const avgPct = totalOriginal > 0 ? (totalSaved / totalOriginal * 100) : 0;
        let h = cardRow(t('store'), `${totalCount}${t('countUnit')}`);
        h += cardRow(t('avgDiscount'), `-${avgPct.toFixed(1)}% off`);
        h += `<div class="shc-regioncd-progress" style="margin-top:12px"><div class="shc-regioncd-progress-bar ${avgPct >= 30 ? 'free' : 'locked'}" style="width:${Math.min(avgPct, 100).toFixed(1)}%"></div><span class="shc-regioncd-progress-text">-${avgPct.toFixed(1)}% off</span></div>`;
        h += `<div class="shc-regioncd-grid" style="margin-top:14px"><span class="shc-regioncd-label">${escapeHtml(t('totalSaved'))}</span><span class="shc-regioncd-status ${totalSaved > 0 ? 'free' : 'locked'}">${escapeHtml(fmtAmt(totalSaved))}</span></div>`;
        h += cardRow(t('giftStore'), fmtAmt(totalPaid));
        h += `<div class="shc-regioncd-note">${safeI18N('discountNote')}</div>`;
        chartEl.innerHTML = h; modal.classList.add('visible');
    }

    // ==================== UI 构建 ====================
    function buildUI() {
        const table = document.querySelector('table.wallet_history_table');
        if (!table || document.querySelector('#steam-wallet-history-filter')) return;
        const hints = document.querySelectorAll('.wallet_history_click_hint');
        if (hints.length >= 2) { while (hints[1].firstChild) hints[0].appendChild(hints[1].firstChild); hints[1].remove(); }

        const header = document.querySelector('h2.pageheader');
        if (header) {
            header.style.display = 'flex';
            state.searchInputEl = document.createElement('input');
            state.searchInputEl.type = 'text'; state.searchInputEl.className = 'search-box'; state.searchInputEl.placeholder = t('searchPlaceholder');
            state.searchInputEl.style.cssText = 'width:min(450px,calc(100% - 120px));margin-right:120px';
            header.appendChild(state.searchInputEl);
            state.searchInputEl.addEventListener('input', e => {
                state.searchQuery = e.target.value.trim().toLowerCase(); state.subFilter = null;
                clearTimeout(state.timers.search);
                state.timers.search = setTimeout(() => { state.currentPage = 1; applyView(); }, getDataRows().length > 1000 ? 300 : 150);
            });
            state.searchInputEl.addEventListener('keydown', e => { if (e.key === 'Escape') { state.searchInputEl.value = ''; state.searchQuery = ''; applyView(); } });
        }

        const container = document.createElement('div'); container.id = 'steam-wallet-history-filter'; state.containerEl = container;

        const ctrlRow = document.createElement('div'); ctrlRow.className = 'filter-row';
        const filterGrp = document.createElement('div'); filterGrp.className = 'flex-group'; filterGrp.style.gap = '10px';
        const allBtn = makeFilterBtn(ALL_TYPE); allBtn.classList.add('active'); state.btnRefs.set('all', allBtn); filterGrp.appendChild(allBtn);
        for (const cat of CATEGORIES) { if (SEP_BEFORE.has(cat.id)) filterGrp.appendChild(makeVSep()); const btn = makeFilterBtn(cat); state.btnRefs.set(cat.id, btn); filterGrp.appendChild(btn); }
        ctrlRow.appendChild(filterGrp); ctrlRow.appendChild(makeVSep());
        const pagerGrp = document.createElement('div'); pagerGrp.className = 'flex-group'; pagerGrp.style.gap = '6px';
        pagerGrp.append(...buildPager()); ctrlRow.appendChild(pagerGrp); container.appendChild(ctrlRow);

        const statRow = buildStatRow(state.statCountEls); statRow.style.position = 'relative'; state.statTotalEl = state.statCountEls.get('total');
        state.secToggleBtn = document.createElement('span'); state.secToggleBtn.className = 'stat-item sec-toggle-btn';
        state.secToggleBtn.style.cssText = 'width:auto;padding:0 20px;font-size:23px;cursor:pointer;user-select:none;color:var(--muted,#8a9ba8);transition:transform .2s ease';
        state.secToggleBtn.textContent = '▸'; state.secToggleBtn.title = t('expandToggle'); state.secToggleBtn.style.display = 'none';
        state.secToggleBtn.addEventListener('click', e => { e.stopPropagation(); state.showSecondaryRow = !state.showSecondaryRow; applyView(); });
        statRow.appendChild(state.secToggleBtn);
        statRow.addEventListener('click', () => { state.showAmounts = !state.showAmounts; state.subFilter = null; applyView(); });

        const loadMoreBtn = document.querySelector('#load_more_button');
        if (loadMoreBtn) { styleLoadMoreBtn(loadMoreBtn); }
        const loadingEl = document.querySelector('#wallet_history_loading'); if (loadingEl) statRow.appendChild(loadingEl);

        const actionGrp = document.createElement('div'); actionGrp.className = 'action-group';
        actionGrp.appendChild(createIconButton(SVG_ICONS.donut, t('btnDonut'), showDonutChart));
        actionGrp.appendChild(createIconButton(SVG_ICONS.barChart, t('btnBar'), showBarChart));
        actionGrp.appendChild(createIconButton(SVG_ICONS.regionCD, t('btnRegionCD'), showRegionCD));
        actionGrp.appendChild(createIconButton(SVG_ICONS.gift, t('btnGift'), showGiftAllowance));
        actionGrp.appendChild(createIconButton(SVG_ICONS.discount, t('btnDiscount'), showDiscount));
        const exportDropdown = document.createElement('div'); exportDropdown.className = 'shc-export-dropdown';
        const exportBtn = createIconButton(SVG_ICONS.download, t('exportFormat').replace('{format}', ''), () => {});
        exportBtn.addEventListener('click', e => { e.stopPropagation(); e.preventDefault(); exportDropdown.classList.toggle('open'); });
        const exportMenu = document.createElement('div'); exportMenu.className = 'export-menu';
        [['CSV', 'csv'], ['JSON', 'json']].forEach(([label, fmt]) => {
            const item = document.createElement('button'); item.textContent = label;
            item.addEventListener('click', e => { e.stopPropagation(); e.preventDefault(); exportDropdown.classList.remove('open'); doExport(fmt); });
            exportMenu.appendChild(item);
        });
        exportDropdown.appendChild(exportBtn); exportDropdown.appendChild(exportMenu);
        actionGrp.appendChild(exportDropdown);
        document.addEventListener('click', () => exportDropdown.classList.remove('open'));
        statRow.appendChild(actionGrp); container.appendChild(statRow);

        container.addEventListener('click', e => {
            const fb = e.target.closest('button[data-filter]');
            if (fb) { state.btnRefs.forEach(b => b.classList.remove('active')); fb.classList.add('active'); applyFilter(fb.dataset.filter); return; }
            const ab = e.target.closest('button[data-action]'); if (!ab || ab.disabled) return;
            const a = ab.dataset.action;
            if (a === 'prev') { state.currentPage = Math.max(1, state.currentPage - 1); applyView(); }
            else if (a === 'next') { state.currentPage = Math.min(state.totalPages, state.currentPage + 1); applyView(); }
            else if (a === 'showAll') { state.showAllMode = !state.showAllMode; state.currentPage = 1; applyView(); }
        });

        table.parentNode.insertBefore(container, table);
        const updateFilterH = () => requestAnimationFrame(() => document.documentElement.style.setProperty('--filter-h', container.offsetHeight + 'px'));
        updateFilterH(); const resizeObs = new ResizeObserver(updateFilterH); resizeObs.observe(container);
        const headerRow1 = table.querySelector('thead tr'); if (headerRow1) requestAnimationFrame(() => document.documentElement.style.setProperty('--header-r1-h', headerRow1.offsetHeight + 'px'));
        state.disposers.push(() => { container.remove(); resizeObs.disconnect(); document.documentElement.style.removeProperty('--filter-h'); document.documentElement.style.removeProperty('--header-r1-h'); state.searchInputEl?.remove(); });

        processAll(); startTableObserver(); interceptLoadMore(); startLoadMoreObserver();
    }

    // ==================== UI 辅助 ====================
    function makeVSep(height = 24, className) {
        const el = document.createElement('div'); if (className) el.className = className;
        el.style.cssText = `width:1px;height:${height}px;background:var(--border,#4a6a7a);margin:0 2px;flex-shrink:0`; return el;
    }

    function buildStatRow(elMap) {
        const row = document.createElement('div'); row.className = 'stat-row';
        const add = (key, color) => { const span = document.createElement('span'); span.className = 'stat-item'; if (color) span.style.color = color; const num = document.createElement('strong'); elMap.set(key, num); span.appendChild(num); row.appendChild(span); };
        add('total'); for (const c of CATEGORIES) { if (SEP_BEFORE.has(c.id)) row.appendChild(makeVSep(16, 'stat-sep')); add(c.id, c.color); } return row;
    }

    function makeFilterBtn(type) {
        const btn = document.createElement('button'); btn.textContent = t(type.id); btn.dataset.filter = type.id; btn.className = 'filter-btn'; btn.style.setProperty('--btn-color', type.color); return btn;
    }

    function buildPager() {
        const mkBtn = (text, action) => { const b = document.createElement('button'); b.textContent = text; b.className = 'pager-btn'; b.dataset.action = action; return b; };
        state.prevBtnEl = mkBtn(t('prev'), 'prev'); state.nextBtnEl = mkBtn(t('next'), 'next'); state.showAllBtnEl = mkBtn(t('showAll'), 'showAll');
        const pInput = document.createElement('input'); pInput.type = 'text'; pInput.className = 'page-input';
        pInput.addEventListener('blur', () => handlePageInput(pInput)); pInput.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); pInput.blur(); } });
        const sep = document.createElement('span'); sep.textContent = ' / '; sep.style.color = 'var(--muted,#8a9ba8)';
        state.pageTotalEl = document.createElement('span'); state.pageTotalEl.className = 'page-total';
        const infoWrap = document.createElement('span'); infoWrap.className = 'page-info'; infoWrap.append(pInput, sep, state.pageTotalEl); state.pageInputEl = pInput;
        return [state.prevBtnEl, infoWrap, state.nextBtnEl, state.showAllBtnEl];
    }

    function handlePageInput(input) {
        const v = parseInt(input.value, 10);
        if (!isNaN(v) && v >= 1 && v <= state.totalPages && v !== state.currentPage) { state.currentPage = v; applyView(); }
        else input.value = state.currentPage;
    }

    // ==================== 面包屑 ====================
    function addBreadcrumbLink() {
        const currentSpan = document.querySelector('.blockbg .breadcrumb_current_page');
        if (!currentSpan || currentSpan.dataset.breadcrumbAdded) return;
        currentSpan.dataset.breadcrumbAdded = 'true';
        const sep = document.createElement('span'); sep.className = 'breadcrumb_separator'; sep.textContent = '>';
        const link = document.createElement('a'); link.href = 'https://store.steampowered.com/account/licenses/'; link.textContent = t('breadcrumbLicenses'); link.dataset.panel = '{"noFocusRing":true}';
        const parent = currentSpan.parentElement; parent.appendChild(sep); parent.appendChild(link);
    }

    // ==================== 样式注入 ====================
    function injectStyles() {
        const id = 'steam-wallet-history-styles'; if (document.getElementById(id)) return;
        const style = document.createElement('style'); style.id = id; style.textContent = STYLES;
        document.head.appendChild(style); state.disposers.push(() => style.remove());
    }

    // ==================== 初始化 ====================
    async function init() {
        currentLang = detectLanguage();
        console.log(`[消费历史分类器] 版本: ${GM_info.script.version} | 语言: ${currentLang} | 货币: ${primaryCurrency.id} (${primaryCurrency.label})`);
        injectStyles(); updatePageTitle(); addBreadcrumbLink();

        const KEY_ACTIONS = {
            d: showDonutChart, b: showBarChart, r: showRegionCD, g: showGiftAllowance, k: showDiscount,
            c: () => applyFilter('all'), s: () => { state.searchInputEl?.focus(); state.searchInputEl?.select(); },
            n: () => { if (!state.showAllMode) { state.currentPage = Math.min(state.currentPage + 1, state.totalPages); applyView(); } },
            p: () => { if (!state.showAllMode) { state.currentPage = Math.max(1, state.currentPage - 1); applyView(); } },
        };
        const onKey = e => {
            if (e.target.matches('input, select, textarea')) { if (e.key === 'Escape') e.target.blur(); return; }
            const action = KEY_ACTIONS[e.key.toLowerCase()]; if (action) { e.preventDefault(); action(); } else if (e.key === 'Escape') hideAllModals();
        };
        document.addEventListener('keydown', onKey); state.disposers.push(() => document.removeEventListener('keydown', onKey));

        const tableEl = document.querySelector('table.wallet_history_table');
        if (tableEl) {
            const rowClickHandler = e => {
                const row = e.target.closest('tr.wallet_table_row'); if (!row) return;
                const m = row.getAttribute('onclick')?.match(/location\.href='([^']+)'/); if (m) { e.preventDefault(); e.stopPropagation(); window.open(m[1], '_blank'); }
            };
            tableEl.addEventListener('click', rowClickHandler, true); state.disposers.push(() => tableEl.removeEventListener('click', rowClickHandler, true));
        }

        try { await waitFor('table.wallet_history_table tbody tr'); buildUI(); } catch (e) { console.warn('[消费历史分类器] 初始化失败:', e.message); }
    }

    document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', init) : init();

    window.addEventListener('pagehide', e => {
        if (!e.persisted) { state.disposers.forEach(d => d()); state.observers.table?.disconnect(); Object.values(state.timers).forEach(t => { clearTimeout(t); clearInterval(t); }); }
    });
    window.addEventListener('pageshow', e => { if (e.persisted) init(); });
})();