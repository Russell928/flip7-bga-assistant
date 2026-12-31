// ==UserScript==
// @name         7连翻 BGA 实时算牌器 (iOS Safari)
// @namespace    https://github.com/Russell928
// @version      1.0.6
// @description  BoardGameArena《7连翻 / Flip 7》实时读牌浮窗：撞车概率、继续翻期望增益、特殊牌剩余、各家累计总分、7连翻进度。纯本地计算，不上传任何数据。 适配 iPhone/iPad Safari。
// @author       小苏
// @match        https://boardgamearena.com/*/flipseven*
// @match        https://*.boardgamearena.com/*/flipseven*
// @grant        none
// @run-at       document-start
// ==/UserScript==

(function(){
  function __f7a_start(){
const GM_addStyle = (css) => { const s = document.createElement("style"); s.textContent = css; (document.head || document.documentElement).appendChild(s); };


(function () {
  "use strict";
  if (window.__f7a_loaded) return;      // 防重复注入
  window.__f7a_loaded = true;

  // ---------- 初始牌库（共 94 张）----------
  const INIT = {
    "12card": 12, "11card": 11, "10card": 10, "9card": 9, "8card": 8,
    "7card": 7, "6card": 6, "5card": 5, "4card": 4, "3card": 3,
    "2card": 2, "1card": 1, "0card": 1,
    "Plus2": 1, "Plus4": 1, "Plus6": 1, "Plus8": 1, "Plus10": 1, "double": 1,
    "flip3": 3, "Freeze": 3, "Second chance": 3
  };
  const NUM_KEYS = Array.from({ length: 13 }, (_, i) => (12 - i) + "card"); // 12..0
  const cloneInit = () => Object.assign({}, INIT);

  // ---------- 状态 ----------
  let deck = cloneInit();          // 牌库各牌剩余张数
  let roundUsed = cloneInit();     // 本轮已消耗（洗牌时用）
  let boards = [];                 // 每位玩家面前的牌
  let playerNames = [];
  let busted = {}, stayed = {}, frozen = {};
  let playerTotals = {};           // 各玩家累计总分（读自牌桌玩家名字条）
  let logCounter = 0;
  let meIndex = -1;                // 「我」在玩家列表中的下标
  let collapsed = false;
  let timer = null;

  const blankBoard = () => Object.fromEntries(Object.keys(INIT).map(k => [k, 0]));
  // 注入时机已由油猴 @match / 启动器域名过滤保证，脚本内不再二次卡 URL
  const isGameUrl = () => true;

  // ---------- 样式 ----------
  GM_addStyle(`
    #f7a-panel{
      position:fixed; top:64px; right:8px; z-index:99999; width:min(300px, calc(100vw - 16px)); max-height:calc(100vh - 80px); overflow-y:auto;
      background:linear-gradient(160deg,rgba(17,24,48,.93),rgba(10,15,32,.95));
      backdrop-filter:blur(16px); -webkit-backdrop-filter:blur(16px);
      border:1px solid rgba(148,163,184,.24); border-radius:16px; color:#e2e8f0;
      box-shadow:0 14px 44px rgba(6,10,26,.5),inset 0 1px 0 rgba(255,255,255,.09);
      font:13px/1.5 -apple-system,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;
      overflow:hidden; user-select:none;
    }
    #f7a-head{padding:11px 13px; background:linear-gradient(105deg,#4338ca,#6366f1 52%,#8b5cf6);
      border-bottom:1px solid rgba(255,255,255,.18);
      display:flex; align-items:center; justify-content:space-between; cursor:move; font-weight:800; color:#fff;
      text-shadow:0 1px 2px rgba(0,0,0,.22);}
    #f7a-head .t{font-size:13px; letter-spacing:.3px; display:flex; align-items:center; gap:6px}
    #f7a-head .t em{font-style:normal; font-size:10px; font-weight:700; padding:1px 6px;
      border-radius:99px; background:rgba(255,255,255,.22); letter-spacing:0}
    #f7a-head .b{cursor:pointer; font-size:11px; color:#fff; padding:2px 9px; border-radius:7px;
      background:rgba(255,255,255,.18); transition:background .15s}
    #f7a-head .b:hover{background:rgba(255,255,255,.32)}
    #f7a-body{padding:12px 13px}
    .f7a-me{display:flex; flex-wrap:wrap; gap:4px; margin-bottom:10px; align-items:center}
    .f7a-me .lb{font-size:10px; color:#94a3b8; margin-right:2px}
    .f7a-me span{cursor:pointer; font-size:11px; padding:2px 8px; border-radius:99px;
      border:1px solid rgba(148,163,184,.26); background:rgba(255,255,255,.05); color:#cbd5e1; transition:all .15s}
    .f7a-me span:hover{border-color:#818cf8}
    .f7a-me span.on{background:linear-gradient(120deg,#6366f1,#8b5cf6); color:#fff; border-color:#a5b4fc;
      box-shadow:0 2px 8px rgba(99,102,241,.4)}
    .f7a-grid{display:grid; grid-template-columns:1fr 1fr; gap:8px; margin-bottom:10px}
    .f7a-cell{background:rgba(255,255,255,.05); border:1px solid rgba(148,163,184,.16);
      border-radius:10px; padding:8px 10px}
    .f7a-cell .l{font-size:10px; color:#94a3b8; letter-spacing:.3px}
    .f7a-cell .v{font-size:22px; font-weight:800; line-height:1.2; font-variant-numeric:tabular-nums}
    .f7a-cell .v small{font-size:11px; color:#94a3b8; font-weight:600}
    .f7a-bar{height:5px; border-radius:99px; background:rgba(148,163,184,.2); overflow:hidden; margin:6px 0 1px}
    .f7a-bar i{display:block; height:100%; border-radius:99px; transition:width .25s}
    .f7a-pips{display:flex; gap:3px; margin-top:6px}
    .f7a-pips i{flex:1; height:4px; border-radius:99px; background:rgba(148,163,184,.22)}
    .f7a-pips i.on{background:linear-gradient(90deg,#818cf8,#c084fc); box-shadow:0 0 6px rgba(129,140,248,.6)}
    .f7a-adv{border-radius:10px; padding:9px 11px; font-weight:800; font-size:13px; margin-bottom:4px;
      display:flex; justify-content:space-between; align-items:center; border-left:3px solid currentColor}
    .f7a-adv small{font-size:10px; font-weight:600; opacity:.88}
    .f7a-sec{font-size:10px; font-weight:700; color:#94a3b8; margin:11px 0 6px; letter-spacing:.6px;
      display:flex; align-items:center; gap:6px}
    .f7a-sec::after{content:""; flex:1; height:1px; background:rgba(148,163,184,.16)}
    .f7a-sec span{font-weight:500; letter-spacing:0}
    .f7a-deck{display:grid; grid-template-columns:repeat(7,1fr); gap:4px}
    .f7a-deck div{background:rgba(255,255,255,.05); border:1px solid rgba(148,163,184,.16); border-radius:7px;
      text-align:center; font-size:10px; padding:4px 0; color:#cbd5e1; font-variant-numeric:tabular-nums}
    .f7a-deck div b{display:block; font-size:12px; color:#818cf8; font-weight:800}
    .f7a-deck div.mid{background:rgba(245,158,11,.09); border-color:rgba(245,158,11,.32)}
    .f7a-deck div.mid b{color:#fbbf24}
    .f7a-deck div.hot{background:rgba(239,68,68,.11); border-color:rgba(239,68,68,.36)}
    .f7a-deck div.hot b{color:#f87171}
    .f7a-deck div.mine{background:rgba(99,102,241,.24); border-color:#818cf8; color:#fff}
    .f7a-deck div.mine b{color:#c7d2fe}
    .f7a-deck div.zero{opacity:.28}
    .f7a-hand{display:flex; flex-wrap:wrap; gap:4px; min-height:10px}
    .f7a-hand span{font-size:11px; font-weight:800; padding:3px 8px; border-radius:7px;
      background:linear-gradient(135deg,#4338ca,#6366f1); color:#fff; border:1px solid rgba(255,255,255,.2);
      box-shadow:0 2px 6px rgba(67,56,202,.32)}
    .f7a-hand span.sp{background:linear-gradient(135deg,#b45309,#f59e0b); box-shadow:0 2px 6px rgba(217,119,6,.32)}
    .f7a-hand span.empty{background:rgba(255,255,255,.05); color:#94a3b8; border-color:rgba(148,163,184,.16); box-shadow:none}
    .f7a-players{margin-top:2px; font-size:11px; color:#cbd5e1}
    .f7a-players div{display:flex; justify-content:space-between; padding:4px 0; border-bottom:1px solid rgba(148,163,184,.12)}
    .f7a-players div:last-child{border:none}
    .f7a-players b{color:#f1f5f9; font-weight:700}
    .f7a-sp{display:grid; grid-template-columns:repeat(5,1fr); gap:4px}
    .f7a-sp div{background:rgba(251,191,36,.07); border:1px solid rgba(251,191,36,.24); border-radius:7px;
      text-align:center; font-size:10px; padding:4px 0; color:#fcd34d}
    .f7a-sp div b{display:block; font-size:12px; color:#fbbf24; font-weight:800}
    .f7a-sp div.zero{opacity:.28}
    .f7a-odds{display:grid; grid-template-columns:1fr 1fr; gap:8px; margin-bottom:2px}
    .f7a-odds .f7a-cell .v{font-size:17px}
    .f7a-sub{font-size:10px;color:#94a3b8;line-height:1.6;margin:6px 0 2px}
    .f7a-sub b{color:#a5b4fc}
  `);

  // ---------- 面板 ----------
  function ensurePanel() {
    if (document.getElementById("f7a-panel")) return;
    const p = document.createElement("div");
    p.id = "f7a-panel";
    p.innerHTML =
      `<div id="f7a-head"><span class="t">🍃 7连翻算牌器 <em>v1.0.6</em></span><span class="b" id="f7a-fold">收起</span></div>` +
      `<div id="f7a-body"></div>`;
    document.body.appendChild(p);

    // 拖动
    const head = document.getElementById("f7a-head");
    let dragging = false, ox = 0, oy = 0;
    head.addEventListener("mousedown", e => {
      if (e.target.id === "f7a-fold") return;
      dragging = true; ox = e.clientX - p.getBoundingClientRect().left; oy = e.clientY - p.getBoundingClientRect().top;
      document.body.style.userSelect = "none";
    });
    document.addEventListener("mousemove", e => {
      if (!dragging) return;
      p.style.left = (e.clientX - ox) + "px";
      p.style.top = (e.clientY - oy) + "px";
      p.style.right = "auto";
    });
    document.addEventListener("mouseup", () => { dragging = false; document.body.style.userSelect = ""; });
    head.addEventListener("touchstart", e => {
      if (e.target.id === "f7a-fold") return;
      const t = e.touches[0]; dragging = true; ox = t.clientX - p.getBoundingClientRect().left; oy = t.clientY - p.getBoundingClientRect().top;
    }, { passive: true });
    document.addEventListener("touchmove", e => {
      if (!dragging) return;
      const t = e.touches[0]; p.style.left = (t.clientX - ox) + "px"; p.style.top = (t.clientY - oy) + "px"; p.style.right = "auto";
    }, { passive: true });
    document.addEventListener("touchend", () => { dragging = false; });

    document.getElementById("f7a-fold").onclick = e => {
      collapsed = !collapsed;
      document.getElementById("f7a-body").style.display = collapsed ? "none" : "block";
      e.target.textContent = collapsed ? "展开" : "收起";
    };
  }

  // ---------- 读玩家面前的牌 ----------
  function readBoards() {
    const names = [];
    playerTotals = {};
    const tryTotal = (txt) => {
      if (!txt) return null;
      const m = txt.match(/-?\d+/);
      if (!m) return null;
      const v = parseInt(m[0], 10);
      return Number.isFinite(v) && v >= 0 && v <= 1000 ? v : null;
    };
    for (let i = 1; i <= 18; i++) {
      const rowSel = `#app > div > div > div.f7_scalable.f7_scalable_zoom > div > div.f7_players_container > div:nth-child(${i}) > div.f7_player_name.flex.justify-between`;
      const sel = rowSel + ` > div:nth-child(1)`;
      const el = document.querySelector(sel);
      if (el && el.innerText.trim()) {
        const name = el.innerText.trim();
        names.push(name);
        // 累计总分：优先玩家名字条右侧数字，回退玩家容器内 score 类节点
        const row = document.querySelector(rowSel);
        let total = row && row.children[1] ? tryTotal(row.children[1].innerText) : null;
        if (total === null) {
          const cSel = `#app > div > div > div.f7_scalable.f7_scalable_zoom > div > div.f7_players_container.grid > div:nth-child(${i})`;
          const c = document.querySelector(cSel);
          const scEl = c && c.querySelector('[class*="score"]');
          total = scEl ? tryTotal(scEl.innerText) : null;
        }
        if (total !== null) playerTotals[name] = total;
      } else break;
    }
    playerNames = names;
    boards = names.map(() => blankBoard());

    names.forEach((_, i) => {
      const cSel = `#app > div > div > div.f7_scalable.f7_scalable_zoom > div > div.f7_players_container.grid > div:nth-child(${i + 1})`;
      const container = document.querySelector(cSel);
      if (!container) return;
      // 只认主牌行（第 3 个子元素）里的数字/加分牌，排除弃牌
      const cardRow = container.querySelector(":scope > div:nth-child(3)");
      container.querySelectorAll(".flippable-front").forEach(front => {
        const cls = front.classList;
        // 特殊牌全容器扫描
        if (cls.contains("sprite-sch")) boards[i]["Second chance"]++;
        if (cls.contains("sprite-sx2")) boards[i]["double"]++;
        if (cardRow && cardRow.contains(front)) {
          cls.forEach(c => {
            if (c.startsWith("sprite-c")) {
              const n = c.replace("sprite-c", "");
              if (/^\d+$/.test(n) && boards[i][n + "card"] !== undefined) boards[i][n + "card"]++;
            } else if (/^sprite-s(\d+)$/.test(c)) {
              const k = "Plus" + c.match(/^sprite-s(\d+)$/)[1];
              if (boards[i][k] !== undefined) boards[i][k]++;
            }
          });
        }
      });
    });

    // 自动识别「我」：名字含 (你)/you，或玩家区域带 me 类
    if (meIndex < 0 || meIndex >= names.length) {
      let guess = names.findIndex(n => /\(你\)|（你）|you/i.test(n));
      if (guess < 0) {
        guess = names.findIndex((_, i) => {
          const c = document.querySelector(`#app > div > div > div.f7_scalable.f7_scalable_zoom > div > div.f7_players_container.grid > div:nth-child(${i + 1})`);
          return c && /me|self|current/i.test(c.className);
        });
      }
      meIndex = guess >= 0 ? guess : 0;
    }

    // 交叉校验：全场已亮牌 + 牌库剩余 <= 初始牌库，防止日志漏扣导致牌库虚高
    const seen = Object.fromEntries(Object.keys(INIT).map(k => [k, 0]));
    boards.forEach(b => Object.keys(INIT).forEach(k => { seen[k] += b[k] || 0; }));
    Object.keys(INIT).forEach(k => {
      if (deck[k] + seen[k] > INIT[k]) deck[k] = Math.max(0, INIT[k] - seen[k]);
    });

    // 总分合理性校验：累计总分不可能低于本轮在手得分（防止误把张数当总分）
    playerNames.forEach((n, i) => {
      if (!Number.isFinite(playerTotals[n])) return;
      const bb = boards[i] || blankBoard();
      let ns = 0, bonus = 0, kinds = 0;
      NUM_KEYS.forEach(k => { if (bb[k] > 0) { ns += parseInt(k, 10) * bb[k]; kinds++; } });
      ["Plus2", "Plus4", "Plus6", "Plus8", "Plus10"].forEach(k => { bonus += parseInt(k.replace("Plus", ""), 10) * bb[k]; });
      const cur = (bb["double"] > 0 ? ns * 2 : ns) + bonus + (kinds >= 7 ? 15 : 0);
      if (playerTotals[n] < cur) delete playerTotals[n];
    });
  }

  // ---------- 日志驱动扣减全局牌库 ----------
  function spriteToKey(cls) {
    if (/^sprite-c(\d+)$/.test(cls)) return cls.match(/^sprite-c(\d+)$/)[1] + "card";
    if (cls === "sprite-sf") return "Freeze";
    if (cls === "sprite-sch") return "Second chance";
    if (cls === "sprite-sf3") return "flip3";
    if (cls === "sprite-sx2") return "double";
    if (/^sprite-s(\d+)$/.test(cls)) return "Plus" + cls.match(/^sprite-s(\d+)$/)[1];
    return null;
  }

  function readLogs() {
    // 一次 tick 追平所有积压日志（每轮上限 40 条防卡顿），避免快速翻牌/连翻三张漏扣
    for (let guard = 0; guard < 40; guard++) {
      const logEl = document.getElementById("log_" + logCounter);
      if (!logEl) return;
      const first = logEl.querySelector("div");
      if (!first) { logCounter++; continue; }
      const txt = first.innerText.trim();

      if (/新的一轮|new round/i.test(txt)) {
        // 本轮用过的牌不洗回，牌库保持；只清玩家状态
        playerNames.forEach(n => { busted[n] = stayed[n] = frozen[n] = false; });
        roundUsed = cloneInit();
        Object.keys(roundUsed).forEach(k => roundUsed[k] = 0);
        logCounter++; continue;
      }
      if (/洗牌|shuffle/i.test(txt)) {
        // 弃牌堆洗回：新牌库 = 94 - 本轮已耗牌
        deck = cloneInit();
        Object.keys(deck).forEach(k => deck[k] = Math.max(0, deck[k] - roundUsed[k]));
        logCounter++; continue;
      }
      if (/爆牌|bust/i.test(txt)) {
        const s = first.querySelector("span.playername");
        if (s) busted[s.innerText.trim()] = true;
      }
      if (/停牌|stay/i.test(txt)) {
        const s = first.querySelector("span.playername");
        if (s) stayed[s.innerText.trim()] = true;
      }
      if (/冻结|freez/i.test(txt)) {
        const s = first.querySelector("span.playername");
        if (s) frozen[s.innerText.trim()] = true;
      }

      // 多重路径识别日志牌面：优先标准日志牌节点，回退到全 logEl 内首个 sprite-* 类
      const cardEl = logEl.querySelector(".visible_flippable.f7_token_card.f7_logs") || first;
      if (cardEl) {
        const cands = [cardEl.children[0] && cardEl.children[0].children[0], cardEl, ...cardEl.querySelectorAll("*")];
        let key = null;
        for (const el of cands) {
          if (!el || typeof el.className !== "string") continue;
          const sp = el.className.split(" ").find(c => c.startsWith("sprite-"));
          if (sp) { key = spriteToKey(sp); if (key) break; }
        }
        if (key && deck[key] !== undefined) {
          if (deck[key] > 0) deck[key]--;
          if (roundUsed[key] !== undefined) roundUsed[key]++;
        }
      }
      logCounter++;
    }
  }

  // ---------- 期望收益模型（含行动牌 / 保命 / ×2 后续复利）----------
  // 规则依据：BGA 官方帮助 + Asmodee FLIP 7 官方规则
  // Freeze=立即结算退本轮；Flip Three=强制连翻3张(爆牌或7连翻可中断)；
  // Second Chance=抵消一次爆牌且最多1张；×2=只翻倍数字牌；7连翻=+15并立即结束本轮。
  // 目标假设：行动牌默认指给对手(仅消耗牌库)，仅当场上无其他活跃玩家时按规则作用于自己。
  const F7M_KEYS = [
    ...Array.from({ length: 13 }, (_, i) => i + "card"),
    "Plus2", "Plus4", "Plus6", "Plus8", "Plus10", "double",
    "flip3", "Freeze", "Second chance"
  ];
  const F7M_INIT = F7M_KEYS.map(k => {
    if (/^\d+card$/.test(k)) return parseInt(k, 10) || 1;
    if (k === "double" || k.startsWith("Plus")) return 1;
    return 3;
  });
  const F7M_POP = new Array(8192);
  F7M_POP[0] = 0; // 基准值不可省，否则 F7M_POP[1..] 全为 NaN，导致 7 连翻 +15 永远不生效
  for (let _m = 1; _m < 8192; _m++) F7M_POP[_m] = F7M_POP[_m >> 1] + (_m & 1);
  function f7mRng(seed) {
    let s = (seed >>> 0) || 0x9e3779b9;
    return () => {
      s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0;
      return s / 4294967296;
    };
  }
  function f7mState(deckCounts, hand, solo) {
    const d = F7M_KEYS.map(k => Math.max(0, deckCounts[k] || 0));
    let mask = 0, numSum = 0, bonusSum = 0;
    for (let n = 0; n < 13; n++) {
      if ((hand[n + "card"] || 0) > 0) { mask |= (1 << n); numSum += n; }
    }
    for (let i = 0; i < 5; i++) bonusSum += (i + 1) * 2 * (hand["Plus" + (i + 1) * 2] || 0);
    return {
      d, mask, numSum, bonusSum,
      doubled: (hand["double"] || 0) > 0,
      sc: (hand["Second chance"] || 0) > 0,
      forced: hand.forced || 0, pendF3: 0, pendFr: 0,
      solo: !!solo, ended: false, final: 0
    };
  }
  function f7mClone(s) {
    return { d: s.d.slice(), mask: s.mask, numSum: s.numSum, bonusSum: s.bonusSum,
      doubled: s.doubled, sc: s.sc, forced: s.forced, pendF3: s.pendF3, pendFr: s.pendFr,
      solo: s.solo, ended: s.ended, final: s.final };
  }
  function f7mScore(s) {
    return (s.doubled ? s.numSum * 2 : s.numSum) + s.bonusSum + (F7M_POP[s.mask] >= 7 ? 15 : 0);
  }
  function f7mApply(s, idx) {
    s.d[idx]--;
    const inForced = s.forced > 0;
    let addedForced = false;
    if (idx < 13) {
      if (s.mask & (1 << idx)) {
        if (s.sc) s.sc = false;
        else { s.ended = true; s.final = 0; return; }
      } else {
        s.mask |= (1 << idx); s.numSum += idx;
        if (F7M_POP[s.mask] >= 7) { s.ended = true; s.final = f7mScore(s); return; }
      }
    } else if (idx <= 17) {
      s.bonusSum += (idx - 13) * 2 + 2;
    } else if (idx === 18) {
      s.doubled = true;
    } else if (idx === 19) {
      if (inForced) s.pendF3++;
      else if (s.solo) { s.forced += 3; addedForced = true; }
    } else if (idx === 20) {
      if (inForced) s.pendFr++;
      else if (s.solo) { s.ended = true; s.final = f7mScore(s); return; }
    } else if (idx === 21) {
      if (!s.sc) s.sc = true;
    }
    if (!addedForced && s.forced > 0) {
      s.forced--;
      if (s.forced === 0) {
        if (s.pendFr > 0) {
          s.pendFr--;
          if (s.solo) { s.ended = true; s.final = f7mScore(s); return; }
        }
        if (s.pendF3 > 0) { s.pendF3--; s.forced += 3; }
      }
    }
  }
  function f7mStep(s, rng) {
    if (s.ended) return;
    let total = 0;
    for (let i = 0; i < s.d.length; i++) total += s.d[i];
    if (total <= 0) { s.ended = true; s.final = f7mScore(s); return; }
    let r = rng() * total, idx = 0;
    for (; idx < s.d.length - 1; idx++) { r -= s.d[idx]; if (r < 0) break; }
    if (s.d[idx] <= 0) idx = s.d.findIndex(v => v > 0);
    f7mApply(s, idx);
  }
  function f7mQuickHit(s) {
    const cur = f7mScore(s), kinds = F7M_POP[s.mask];
    let total = 0, sumDelta = 0, safeNum = 0, safeDelta = 0;
    for (let i = 0; i < s.d.length; i++) {
      const v = s.d[i];
      if (v <= 0) continue;
      total += v;
      let delta = 0;
      if (i < 13) {
        if (s.mask & (1 << i)) delta = s.sc ? 0 : -cur;
        else { delta = (s.doubled ? 2 * i : i) + (kinds === 6 ? 15 : 0); safeNum += v; safeDelta += v * delta; }
      } else if (i <= 17) delta = (i - 13) * 2 + 2;
      else if (i === 18) delta = s.doubled ? 0 : s.numSum; // ×2 边际收益＝当前数字分（翻倍部分已由后续抽牌计入）
      else if (i === 20 && s.solo) delta = cur;                // 仅剩自己时冻结=立即锁定当前分
      sumDelta += v * delta;
    }
    if (!s.sc && s.d[21] > 0) {
      let killer = 0;
      for (let i = 0; i < 13; i++) if (s.mask & (1 << i)) killer += s.d[i];
      sumDelta += s.d[21] * (total > 0 ? killer / total : 0) * cur * 0.6;
    }
    if (s.solo && s.d[19] > 0) {
      const avgSafe = safeNum > 0 ? safeDelta / safeNum : 0;
      sumDelta += s.d[19] * 3 * avgSafe * 0.6;
    }
    return total > 0 && sumDelta > 0;
  }
  function f7mFastRollout(s, rng, cap) {
    let steps = 0;
    while (!s.ended && steps < cap) {
      if (s.forced > 0) { f7mStep(s, rng); steps++; continue; }
      if (!f7mQuickHit(s)) { s.ended = true; s.final = f7mScore(s); break; }
      f7mStep(s, rng); steps++;
    }
    if (!s.ended) s.final = f7mScore(s);
    return s.final;
  }
  // 第一张牌按剩余牌库精确枚举（×2 等单张牌的边际价值不被抽样噪声淹没），
  // 此后按「继续翻 vs 收手」最优停止估值（前3个决策点做嵌套MC）
  const F7M_K = 8, F7M_DEPTH = 3, F7M_BRANCH = 12;
  function f7mContinueValue(s, rng) {
    let depth = 0;
    while (!s.ended) {
      if (s.forced > 0) { f7mStep(s, rng); continue; }
      if (depth < F7M_DEPTH) {
        let vHit = 0;
        for (let j = 0; j < F7M_K; j++) {
          const s2 = f7mClone(s);
          f7mStep(s2, rng);
          vHit += f7mFastRollout(s2, rng, 18);
        }
        if (vHit / F7M_K > f7mScore(s)) { f7mStep(s, rng); depth++; continue; }
        s.ended = true; s.final = f7mScore(s); break;
      }
      if (!f7mQuickHit(s)) { s.ended = true; s.final = f7mScore(s); break; }
      f7mStep(s, rng);
    }
    return s.final;
  }
  function f7mEstimate(deckCounts, hand, solo, seed) {
    const base = f7mState(deckCounts, hand, solo);
    const curScore = f7mScore(base);
    const baseSeed = seed || 20261230;
    let sum = 0, total = 0;
    for (let idx = 0; idx < base.d.length; idx++) {
      const cnt = base.d[idx];
      if (cnt <= 0) continue; // 已抽完的牌（如 ×2=0）完全不会进入后续抽牌
      let branchSum = 0;
      for (let b = 0; b < F7M_BRANCH; b++) {
        const s = f7mClone(base);
        const rng = f7mRng((baseSeed ^ ((idx + 1) * 0x9e3779b1) ^ (b * 0x85ebca6b)) >>> 0);
        f7mApply(s, idx);
        branchSum += f7mContinueValue(s, rng);
      }
      sum += cnt * (branchSum / F7M_BRANCH);
      total += cnt;
    }
    const evHit = total > 0 ? sum / total : curScore;
    return { score: curScore, evHit, edge: evHit - curScore };
  }
  let f7mCacheKey = "", f7mCacheVal = null;

  // ---------- 计算 & 渲染 ----------
  const SPECIAL_KEYS = ["Plus2", "Plus4", "Plus6", "Plus8", "Plus10", "double", "flip3", "Freeze", "Second chance"];
  const SPECIAL_LABEL = {
    Plus2: "+2", Plus4: "+4", Plus6: "+6", Plus8: "+8", Plus10: "+10",
    double: "×2", flip3: "翻三张", Freeze: "冻结", "Second chance": "保命"
  };
  const PLUS_KEYS = ["Plus2", "Plus4", "Plus6", "Plus8", "Plus10"];
  const ACT_KEYS = ["flip3", "Freeze", "Second chance"];

  function compute() {
    const b = boards[meIndex] || blankBoard();
    let numSum = 0, bonusSum = 0, kinds = 0;
    NUM_KEYS.forEach(k => {
      const n = parseInt(k, 10);
      if (b[k] > 0) { numSum += n * b[k]; kinds++; }
    });
    PLUS_KEYS.forEach(k => { bonusSum += parseInt(k.replace("Plus", ""), 10) * b[k]; });
    const doubled = b["double"] > 0;
    const hasSC = b["Second chance"] > 0;
    const hadFlip7 = kinds >= 7;
    const score = (doubled ? numSum * 2 : numSum) + bonusSum + (hadFlip7 ? 15 : 0);

    let total = 0, killer = 0;
    Object.entries(deck).forEach(([k, v]) => {
      total += v;
      if (b[k] > 0 && /^\d+card$/.test(k)) killer += v;
    });
    const safeCount = total - killer;
    const bust = total > 0 ? killer / total : 0;
    const safe = 1 - bust;

    // 特殊牌剩余统计
    const spDeck = {};
    let spRemain = 0, spTotal = 0, spMine = 0;
    SPECIAL_KEYS.forEach(k => {
      spDeck[k] = Math.max(0, deck[k] || 0);
      spRemain += spDeck[k];
      spTotal += INIT[k];
      spMine += b[k] || 0;
    });
    const spUsed = spTotal - spRemain;

    // 爆牌赔率：安全张 : 爆牌张（化简为 R : 1）
    const odds = killer > 0 ? safeCount / killer : (safeCount > 0 ? Infinity : 0);

    // 下一张期望得分变化 EV（逐张按牌库剩余加权，含保命与 7 连翻 +15）
    let sumDelta = 0;
    Object.entries(deck).forEach(([k, v]) => {
      if (v <= 0) return;
      let delta = 0;
      if (/^\d+card$/.test(k)) {
        const n = parseInt(k, 10);
        if (b[k] > 0) {
          // 撞到已持有的数字 → 爆牌
          delta = hasSC ? 0 : -score; // 有保命则抵消，不损失本轮分
        } else {
          // 新数字：得分增量 + 若刚好凑成第 7 种则 +15
          delta = (doubled ? 2 * n : n) + (kinds === 6 ? 15 : 0);
        }
      } else if (PLUS_KEYS.includes(k)) {
        delta = parseInt(k.replace("Plus", ""), 10);
      } else if (k === "double") {
        delta = doubled ? 0 : numSum; // 把现有数字和翻倍
      }
      // 行动牌（flip3/Freeze/Second chance）直接分变化 0
      sumDelta += v * delta;
    });
    const ev = total > 0 ? sumDelta / total : 0;

    // 连翻存活率（独立近似，供「连翻三张」参考）
    const surv2 = Math.round(safe * safe * 100);
    const surv3 = Math.round(safe * safe * safe * 100);

    // 凑齐 7 连翻：还差几种数字，下一张补到缺失数字的概率
    let needKinds = 0, missingLeft = 0;
    NUM_KEYS.forEach(k => {
      if (b[k] === 0) { needKinds++; missingLeft += (deck[k] || 0); }
    });
    const flip7Chance = total > 0 ? Math.round(missingLeft / total * 100) : 0;

    const activeOthers = playerNames.filter((n, i) => i !== meIndex && !busted[n] && !stayed[n] && !frozen[n]).length;
    // 结果页/结算阶段不启用 solo 假设，避免行动牌被误按「作用在自己」建模
    const resultPage = /游戏结果|game result/i.test(document.title || "");
    const solo = !resultPage && activeOthers === 0 && playerNames.length > 0;
    const cacheKey = F7M_KEYS.map(k => deck[k] || 0).join(",") + "|" +
      F7M_KEYS.map(k => b[k] || 0).join(",") + "|" + (solo ? 1 : 0);
    if (cacheKey !== f7mCacheKey) {
      f7mCacheVal = f7mEstimate(deck, b, solo, 20261230);
      f7mCacheKey = cacheKey;
    }

    return {
      b, numSum, bonusSum, doubled, hasSC, score, kinds, total, killer, safeCount,
      bust, safe, odds, ev, evHit: f7mCacheVal.evHit, evEdge: f7mCacheVal.edge, solo,
      surv2, surv3, needKinds, flip7Chance,
      spDeck, spRemain, spTotal, spUsed, spMine
    };
  }

  function advice(s) {
    if (s.kinds >= 7) return ["🎉 达成 7 连翻", "额外 +15，本轮结束", "#4ade80", "rgba(34,197,94,.14)"];
    if (s.hasSC && s.bust < 0.5) return ["继续翻（有保命）", "第二次机会护体", "#4ade80", "rgba(34,197,94,.14)"];
    if (s.kinds === 6 && s.safe >= 0.5) return ["可冲 7 连翻", "差 1 张，+15", "#4ade80", "rgba(34,197,94,.14)"];
    if (s.evEdge >= 1) return ["继续翻（期望为正）", "含技能卡 +" + s.evEdge.toFixed(1) + " 分", "#4ade80", "rgba(34,197,94,.14)"];
    if (s.evEdge <= -1) return ["建议收手", "继续翻期望 " + s.evEdge.toFixed(1) + " 分", "#f87171", "rgba(239,68,68,.14)"];
    if (s.bust >= 0.5) return ["建议收手", "撞车风险过半", "#f87171", "rgba(239,68,68,.14)"];
    return ["接近临界 / 看风险偏好", "继续翻期望 " + (s.evEdge >= 0 ? "+" : "") + s.evEdge.toFixed(1) + " 分", "#fbbf24", "rgba(245,158,11,.14)"];
  }

  function render() {
    const body = document.getElementById("f7a-body");
    if (!body || collapsed) return;
    const s = compute();
    const [act, why, col, bg] = advice(s);
    const meName = playerNames[meIndex] || "未识别";
    const bustPct = Math.round(s.bust * 100), safePct = Math.round(s.safe * 100);

    const mePick = playerNames.map((n, i) =>
      `<span data-i="${i}" class="${i === meIndex ? "on" : ""}">${n.length > 8 ? n.slice(0, 8) + "…" : n}</span>`
    ).join("");

    const deckHtml = NUM_KEYS.map(k => {
      const n = parseInt(k, 10);
      const mine = s.b[k] > 0;
      const rem = deck[k];
      const risk = !mine && n >= 10 ? "hot" : (!mine && n >= 8 ? "mid" : "");
      return `<div class="${mine ? "mine" : risk} ${rem <= 0 ? "zero" : ""}" title="数字 ${n}：剩 ${rem} 张${mine ? "（我已持有）" : ""}">${n}<b>${rem}</b></div>`;
    }).join("");

    // 特殊牌剩余（9 种：加分 5 + ×2 + 行动 3）
    const spHtml = SPECIAL_KEYS.map(k =>
      `<div class="${s.spDeck[k] <= 0 ? "zero" : ""}">${SPECIAL_LABEL[k]}<b>${s.spDeck[k]}</b></div>`
    ).join("");

    const handHtml = NUM_KEYS.filter(k => s.b[k] > 0).map(k =>
      `<span>${parseInt(k, 10)}</span>`
    ).concat(
      ["Plus2", "Plus4", "Plus6", "Plus8", "Plus10", "double", "flip3", "Freeze", "Second chance"]
        .filter(k => s.b[k] > 0)
        .map(k => `<span class="sp">${({ double: "×2", flip3: "翻三张", Freeze: "冻结", "Second chance": "保命" })[k] || k.replace("Plus", "+")}</span>`)
    ).join("") || `<span class="empty">暂无</span>`;

    const hasTotals = playerNames.some(n => Number.isFinite(playerTotals[n]));
    const playerRows = playerNames.map((n, i) => {
      let st = "";
      if (busted[n]) st = "❌ 爆牌";
      else if (frozen[n]) st = "❄️ 冻结";
      else if (stayed[n]) st = "🛑 停牌";
      else {
        const bb = boards[i] || blankBoard();
        let ns = 0, bonus = 0, kinds = 0;
        NUM_KEYS.forEach(k => { if (bb[k] > 0) { ns += parseInt(k, 10) * bb[k]; kinds++; } });
        ["Plus2", "Plus4", "Plus6", "Plus8", "Plus10"].forEach(k => bonus += parseInt(k.replace("Plus", ""), 10) * bb[k]);
        const sc = (bb["double"] > 0 ? ns * 2 : ns) + bonus + (kinds >= 7 ? 15 : 0);
        st = kinds + " 张 · " + sc + " 分";
      }
      return { n, i, st, total: playerTotals[n] };
    });
    if (hasTotals) {
      playerRows.sort((a, b) =>
        (Number.isFinite(b.total) ? b.total : -1) - (Number.isFinite(a.total) ? a.total : -1) || a.i - b.i);
    }
    const othersHtml = playerRows.map((r, k) =>
      `<div><span>${hasTotals ? `<b style="color:${k === 0 && Number.isFinite(r.total) ? "#fbbf24" : "#94a3b8"}">#${k + 1}</b> ` : ""}${r.i === meIndex ? "👉 " : ""}${r.n.length > 10 ? r.n.slice(0, 10) + "…" : r.n}</span><b>${Number.isFinite(r.total) ? `<span style="color:#fbbf24">累计 ${r.total}</span> · ` : ""}${r.st}</b></div>`
    ).join("");

    const oddsTxt = s.odds === Infinity ? "∞ : 1" : (s.odds === 0 ? "0 : 1" : s.odds.toFixed(1) + " : 1");
    const evTxt = (s.evEdge >= 0 ? "+" : "") + s.evEdge.toFixed(1);
    const evCol = s.evEdge >= 0 ? "#4ade80" : "#f87171";
    const spHead = `特殊牌剩余 <span>已出 ${s.spUsed} / 剩 ${s.spRemain} / 共 ${s.spTotal} · 我持有 ${s.spMine}</span>`;
    const pips = Array.from({ length: 7 }, (_, i) => `<i class="${i < s.kinds ? "on" : ""}"></i>`).join("");

    body.innerHTML =
      `<div class="f7a-me"><span class="lb">我是：</span>${mePick}</div>` +
      `<div class="f7a-grid">` +
        `<div class="f7a-cell"><div class="l">牌库剩余</div><div class="v">${s.total}<small> 张</small></div></div>` +
        `<div class="f7a-cell"><div class="l">撞车概率</div><div class="v" style="color:${col}">${bustPct}%</div><div class="f7a-bar"><i style="width:${bustPct}%;background:${col}"></i></div></div>` +
        `<div class="f7a-cell"><div class="l">本轮得分${Number.isFinite(playerTotals[meName]) ? ` · 累计 ${playerTotals[meName]}` : ""}</div><div class="v" style="color:#a5b4fc">${s.score}</div></div>` +
        `<div class="f7a-cell"><div class="l">7连翻进度</div><div class="v">${s.kinds}<small>/7</small></div><div class="f7a-pips">${pips}</div></div>` +
      `</div>` +
      `<div class="f7a-adv" style="color:${col};background:${bg}"><span>${act}</span><small>${why}</small></div>` +
      `<div class="f7a-sec">赔率 / 期望</div>` +
      `<div class="f7a-odds">` +
        `<div class="f7a-cell"><div class="l">安全 : 爆牌 赔率</div><div class="v">${oddsTxt}</div></div>` +
        `<div class="f7a-cell"><div class="l">继续翻期望增益</div><div class="v" style="color:${evCol}">${evTxt}</div></div>` +
      `</div>` +
      `<div class="f7a-sub">继续翻终局期望 <b>${s.evHit.toFixed(1)}</b> − 现在收手 <b>${s.score}</b> · 下一张即期 <b>${(s.ev >= 0 ? "+" : "") + s.ev.toFixed(1)}</b><br>按剩余牌库动态枚举首张（×2 剩 <b>${s.spDeck.double}</b> / 保命剩 <b>${s.spDeck["Second chance"]}</b>），含保命 / 翻三张 / 冻结 / ×2 复利；行动牌默认给对手${s.solo ? "，当前仅剩自己故作用于自己" : ""}</div>` +
      `<div class="f7a-sub">安全 ${s.safeCount} 张 / 爆牌 ${s.killer} 张 · 连翻2张活 <b>${s.surv2}%</b> · 连翻3张活 <b>${s.surv3}%</b> · 还差 ${s.needKinds} 种，下张补缺 <b>${s.flip7Chance}%</b></div>` +
      `<div class="f7a-sec">${spHead}</div><div class="f7a-sp">${spHtml}</div>` +
      `<div class="f7a-sec">牌库各数字剩余 <span>紫＝我持有 · 黄/红＝高风险</span></div><div class="f7a-deck">${deckHtml}</div>` +
      `<div class="f7a-sec">我的手牌 · ${meName}</div><div class="f7a-hand">${handHtml}</div>` +
      `<div class="f7a-sec">全场状态${hasTotals ? " <span>按累计总分排名</span>" : ""}</div><div class="f7a-players">${othersHtml}</div>`;

    body.querySelectorAll(".f7a-me span[data-i]").forEach(el => {
      el.onclick = () => { meIndex = parseInt(el.dataset.i, 10); render(); };
    });
  }

  // ---------- 启动与轮询 ----------
  function tick() {
    if (!isGameUrl()) return;
    try {
      ensurePanel();
      readBoards();
      readLogs();
      render();
    } catch (e) {
      console.warn("[7连翻算牌器] 读取异常", e);
    }
  }

  function boot() {
    if (!isGameUrl()) return;
    deck = cloneInit();
    roundUsed = Object.fromEntries(Object.keys(INIT).map(k => [k, 0]));
    meIndex = -1; logCounter = 0;
    busted = {}; stayed = {}; frozen = {}; playerTotals = {};
    if (timer) clearInterval(timer);
    setTimeout(() => { tick(); timer = setInterval(tick, 250); }, 1200);
  }

  // BGA 为 SPA，监听路由切换
  const _push = history.pushState, _rep = history.replaceState;
  history.pushState = function (...a) { _push.apply(this, a); setTimeout(() => { if (isGameUrl()) boot(); }, 300); };
  history.replaceState = function (...a) { _rep.apply(this, a); setTimeout(() => { if (isGameUrl()) boot(); }, 300); };
  window.addEventListener("popstate", () => { if (isGameUrl()) boot(); });

  if (isGameUrl()) boot();
})();

  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", __f7a_start, { once: true });
  else __f7a_start();
})();
