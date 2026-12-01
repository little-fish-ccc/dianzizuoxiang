/* =============================================================
 * 电子佐飨 · UI 层 app.js   v20261129d
 * 依赖 store.js（window.DZZX）
 * ============================================================= */
(function () {
  'use strict';

  var S = window.DZZX;
  if (!S) { console.error('[dzzx] store.js 未加载'); return; }

  /* ---------------- 状态 ---------------- */
  var state = {
    view: 'snacks',
    stage: { anime: 'now', screen: 'now', others: 'now' },
    pastSort: { anime: 'timeline', screen: 'timeline', others: 'timeline' },
    kindFilter: { screen: '', others: '' },
    snackTags: [],
    snackMode: 'any',
    lastPick: null,
    friendSort: 'time',
    rolling: false,
    /* 挖一挖：随机器。temp = 刚抽出还没确认的 id，rolling = 滚动动画中 */
    dig: { anime: null, screen: null, others: null },
    digRolling: { anime: false, screen: false, others: false }
  };
  var draft = null;      // 编辑草稿
  var detailRef = null;  // 当前详情 {sec,id}

  var SEC_LABEL = { snacks: '电子榨菜', anime: '番', screen: '影视剧', others: '其他', friends: '动画友人帐' };
  var STAGE_LABEL = { now: '现在时', future: '将来时', past: '过去时', dig: '挖一挖', drop: '已放弃' };
  var CH_LABEL = { online: '在线看', cloud: '留存至网盘', disk: '留存至硬盘' };
  var WP_LABEL = { cinema: '影院看', online: '线上看' };

  /* 电子榨菜标签固定配色：按标签名分三组、组内两色有差别、整体都淡
     工作类 → 淡黄；下饭/家务 → 淡粉；助眠/随便看看 → 淡紫 */
  var TAG_COLOR = {
    '工作（带脑子）':   { bg: '#FCF6D8', bd: '#F0E6B8', fg: '#8a7a30' }, /* 淡黄 A */
    '工作（不带脑子）': { bg: '#F8EFC0', bd: '#ECE2A2', fg: '#82732a' }, /* 淡黄 B */
    '下饭':             { bg: '#FBEAE5', bd: '#F3D8D0', fg: '#9a6a5e' }, /* 淡粉 A */
    '家务':             { bg: '#F7DCD4', bd: '#EFC7BC', fg: '#906050' }, /* 淡粉 B */
    '助眠':             { bg: '#F1EBF8', bd: '#E5DAF0', fg: '#6f5e88' }, /* 淡紫 A */
    '随便看看':         { bg: '#ECE2F5', bd: '#DDCBEB', fg: '#645488' }  /* 淡紫 B */
  };
  /* 未知标签兜底色 */
  var TAG_COLOR_DEF = { bg: '#F3F3EA', bd: '#E3E3D6', fg: '#6f6f5e' };
  /* 按标签名取固定色（卡片 tag-mini 用） */
  function snackTagColor(t, used) {
    return TAG_COLOR[t] || TAG_COLOR_DEF;
  }
  /* 抽选区 / 编辑抽屉的标签 chip 内联样式：选中态用绿，未选态用分组淡色 */
  function snackTagStyle(t, on) {
    if (on) return 'background:var(--G1);border-color:var(--G1);color:#fff';
    var c = TAG_COLOR[t] || TAG_COLOR_DEF;
    return 'background:' + c.bg + ';border-color:' + c.bd + ';color:' + c.fg;
  }

  /* ---------------- 小工具 ---------------- */
  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function toast(msg, ms) {
    var t = $('toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.remove('hidden');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.classList.add('hidden'); }, ms || 1900);
  }
  function cut(s, n) {
    s = String(s || '');
    return s.length > n ? s.slice(0, n) + '…' : s;
  }

  /* ---------------- 渲染入口 ---------------- */
  function render() {
    ['snacks', 'anime', 'screen', 'others', 'friends'].forEach(function (v) {
      var el = $('view-' + v);
      if (!el) return;
      if (v === state.view) el.classList.remove('hidden');
      else el.classList.add('hidden');
    });
    Array.prototype.forEach.call(document.querySelectorAll('#tabs .tab'), function (b) {
      b.classList.toggle('active', b.getAttribute('data-view') === state.view);
    });
    if (state.view === 'snacks') renderSnacks();
    else if (state.view === 'friends') renderFriends();
    else renderStageView(state.view);
    var st = S.stats();
    var sub = $('brandSub');
    if (sub) {
      sub.textContent = '榨菜 ' + st.snacks + ' · 番 ' + stageTotal(st.anime) +
        ' · 影视 ' + stageTotal(st.screen) +
        ' · 友人 ' + st.friends;
    }
  }

  /* ---------------- 1. 电子榨菜 ---------------- */
  function renderSnacks() {
    var statMap = S.tagStat();
    var pool = S.candidates(state.snackTags, state.snackMode);
    var h = [];

    h.push('<div class="roller">');
    h.push('<h2>今天下饭配什么？</h2>');
    h.push('<div class="chips">');
    S.SNACK_TAGS.forEach(function (t) {
      var on = state.snackTags.indexOf(t) >= 0;
      h.push('<button class="chip' + (on ? ' on' : '') + '" data-act="tog-tag" data-v="' + esc(t) + '" style="' + snackTagStyle(t, on) + '">' +
        esc(t) + '<span class="n">' + statMap[t] + '</span></button>');
    });
    h.push('</div>');
    h.push('<div class="mode-row"><div class="switch">' +
      '<button data-act="mode" data-v="any" class="' + (state.snackMode === 'any' ? 'on' : '') + '">命中任一</button>' +
      '<button data-act="mode" data-v="all" class="' + (state.snackMode === 'all' ? 'on' : '') + '">全部满足</button>' +
      '</div><span class="grow"></span><span>候选 ' + pool.length + ' 条</span></div>');

    var r = state.lastPick ? S.get('snacks', state.lastPick) : null;
    h.push('<div class="result' + (state.rolling ? ' rolling' : '') + '" id="rollResult">');
    if (r) {
      h.push('<div class="big" id="rollName">' + esc(r.title) + '</div>');
      h.push('<div class="sub">' + (r.where ? esc(r.where) + ' · ' : '') +
        (r.length ? esc(r.length) + ' · ' : '') + '已被抽中 ' + r.pickCount + ' 次</div>');
      h.push('<div class="acts"><button class="btn sm" data-act="detail" data-sec="snacks" data-id="' + r.id +
        '">看详情 / 写感想</button><button class="btn sm ghost" data-act="roll">换一个</button></div>');
    } else {
      h.push('<div class="big" id="rollName">' + (pool.length ? '？？？' : '还没有榨菜') + '</div>');
      h.push('<div class="sub">' + (pool.length ? '点下面开抽' : '先加几条电子榨菜吧') + '</div>');
    }
    h.push('</div>');
    h.push('<button class="btn primary block" data-act="roll" style="margin-top:12px">🎲 抽一个</button>');
    h.push('</div>');

    h.push('<div class="sec-head"><h2>榨菜清单 <span class="cnt">' +
      (state.snackTags.length ? '筛选中 ' + pool.length + ' / ' + S.list('snacks').length : S.list('snacks').length + ' 条') +
      '</span></h2>' + (state.snackTags.length ?
        '<button class="btn sm ghost" data-act="clear-tags">清空筛选</button>' : '') + '</div>');

    if (!pool.length) {
      h.push('<div class="empty">' + (S.list('snacks').length ? '这些标签下还没有内容' : '点右下角 ＋ 添加第一条电子榨菜') + '</div>');
    } else {
      pool.forEach(function (s) {
        h.push('<div class="item" data-act="detail" data-sec="snacks" data-id="' + s.id + '">');
        h.push('<div class="t"><div class="name">' + esc(s.title || '未命名') + '</div>');
        if (s.pickCount) h.push('<span class="badge">抽中 ' + s.pickCount + '</span>');
        h.push('</div>');
        if (s.tags.length) {
          var used = {};
          h.push('<div class="snack-tags">' + s.tags.map(function (t) {
            var c = snackTagColor(t, used);
            return '<span class="tag-mini" data-act="snack-tag-filter" data-v="' + esc(t) + '" style="background:' + c.bg + ';border-color:' + c.bd + ';color:' + c.fg + '">' + esc(t) + '</span>';
          }).join('') + '</div>');
        }
        var meta = [];
        if (s.where) meta.push('📍' + esc(s.where));
        if (s.length) meta.push('⏱' + esc(s.length));
        if (s.thoughts.length) meta.push('💬 感想 ' + s.thoughts.length);
        if (meta.length) h.push('<div class="meta">' + meta.join('') + '</div>');
        if (s.note) h.push('<div class="meta">' + esc(cut(s.note, 60)) + '</div>');
        h.push('</div>');
      });
    }
    h.push('<button class="fab" data-act="new">＋</button>');
    $('view-snacks').innerHTML = h.join('');
  }

  function doRoll() {
    var pool = S.candidates(state.snackTags, state.snackMode);
    if (!pool.length) { toast('这些标签下还没有榨菜'); return; }
    var nameEl = $('rollName');
    var box = $('rollResult');
    if (!nameEl || !box || pool.length === 1) {
      finishRoll();
      return;
    }
    state.rolling = true;
    box.classList.add('rolling');
    var i = 0, ticks = 12;
    var timer = setInterval(function () {
      nameEl.textContent = pool[Math.floor(Math.random() * pool.length)].title || '未命名';
      if (++i >= ticks) {
        clearInterval(timer);
        state.rolling = false;
        finishRoll();
      }
    }, 55);
  }
  function finishRoll() {
    var picked = S.randomSnack(state.snackTags, state.snackMode, state.lastPick);
    if (!picked) { toast('没有候选'); return; }
    state.lastPick = picked.id;
    renderSnacks();
  }

  /* ---------------- 2/3/4. 番 · 影视剧 · 其他 ---------------- */

  /** 某栏目所有时态之和（含「已放弃」，避免新增时态后统计漏算） */
  function stageTotal(o) {
    var n = 0;
    S.STAGES.forEach(function (s) { n += (o && o[s.k]) || 0; });
    return n;
  }

  function renderStageView(sec) {
    var stage = state.stage[sec];
    var h = [];
    var cnt = {};
    S.STAGES.forEach(function (s) { cnt[s.k] = S.byStage(sec, s.k).length; });

    h.push('<div class="sub-tabs">');
    S.STAGES.forEach(function (s) {
      h.push('<button class="sub-tab' + (stage === s.k ? ' on' : '') + '" data-act="stage" data-sec="' + sec +
        '" data-v="' + s.k + '">' + s.icon + ' ' + s.label + '<span class="n">' + cnt[s.k] + '</span></button>');
    });
    h.push('</div>');

    var arr;
    if (stage === 'past') {
      var mode = state.pastSort[sec];
      h.push('<div class="sortbar">' +
        '<button class="btn sm' + (mode === 'timeline' ? ' on' : '') + '" data-act="psort" data-sec="' + sec + '" data-v="timeline">🕐 时间轴</button>' +
        '<button class="btn sm' + (mode === 'rewatch' ? ' on' : '') + '" data-act="psort" data-sec="' + sec + '" data-v="rewatch">🔁 想二刷的</button>' +
        (S.SCORABLE[sec] ? '<button class="btn sm' + (mode === 'score' ? ' on' : '') + '" data-act="psort" data-sec="' + sec + '" data-v="score">⭐ 按评分</button>' : '') +
        '</div>');
      arr = S.pastList(sec, mode);
    } else {
      arr = S.byStage(sec, stage);
    }

    // 类别筛选（影视剧 / 其他）
    if (S.KINDS[sec]) {
      var kf = state.kindFilter[sec];
      h.push('<div class="sortbar"><button class="btn sm' + (!kf ? ' on' : '') + '" data-act="kind-f" data-sec="' + sec + '" data-v="">全部</button>');
      S.KINDS[sec].forEach(function (k) {
        h.push('<button class="btn sm' + (kf === k ? ' on' : '') + '" data-act="kind-f" data-sec="' + sec + '" data-v="' + esc(k) + '">' + esc(k) + '</button>');
      });
      h.push('</div>');
      if (kf) arr = arr.filter(function (x) { return x.kind === kf; });
    }

    // 挖一挖：顶部大屏（随机挖一个 / 今天挖这个）
    if (stage === 'dig') h.push(digScreenHTML(sec, arr));

    if (!arr.length) {
      var emptyMain = stage === 'drop' ? '还没有放弃的条目' : STAGE_LABEL[stage] + '还是空的';
      var emptyHint = stage === 'drop' ? '不打算继续看的，标成已放弃就收进这里' : '点右下角 ＋ 添加';
      h.push('<div class="empty">' + emptyMain + '<br><span class="tiny">' + emptyHint + '</span></div>');
    } else {
      arr.forEach(function (it) { h.push(itemCard(sec, it)); });
    }
    h.push('<button class="fab" data-act="new">＋</button>');
    $('view-' + sec).innerHTML = h.join('');
  }

  /* ---------- 挖一挖：随机挖一个 + 大屏 ---------- */

  /** 挖一挖候选池（跟随当前类别筛选） */
  function digPool(sec) {
    var arr = S.byStage(sec, 'dig');
    var kf = state.kindFilter[sec];
    if (kf && S.KINDS[sec]) arr = arr.filter(function (x) { return x.kind === kf; });
    return arr;
  }

  function digSubLine(sec, it) {
    var bits = [];
    if (it.kind && S.KINDS[sec]) bits.push(esc(it.kind));
    if (it.intro) bits.push(cut(it.intro, 40));
    if (!bits.length) return '';
    return '<div class="ds-sub">' + bits.join(' · ') + '</div>';
  }

  /** 挖一挖顶部大屏：未定格 → 抽选；已定格 → 「今天挖这个」 */
  function digScreenHTML(sec, pool) {
    var h = ['<div class="dig-screen">'];
    var pick = S.getDigPick(sec);

    if (pick) {
      h.push('<div class="ds-tag on">今天挖这个</div>');
      h.push('<div class="ds-name" data-act="detail" data-sec="' + sec + '" data-id="' + pick.id + '">' + esc(pick.title || '未命名') + '</div>');
      h.push(digSubLine(sec, pick));
      h.push('<div class="ds-acts">' +
        '<button class="btn sm primary" data-act="detail" data-sec="' + sec + '" data-id="' + pick.id + '">看详情</button>' +
        '<button class="btn sm ghost" data-act="dig-roll" data-sec="' + sec + '">重新挖</button>' +
        '<button class="btn sm ghost" data-act="dig-clear" data-sec="' + sec + '">取消定格</button>' +
        '</div>');
      h.push('</div>');
      return h.join('');
    }

    if (!pool.length) {
      h.push('<div class="ds-tag">挖一挖</div>');
      h.push('<div class="ds-name muted">这里还空着</div>');
      h.push('<div class="ds-sub">先加几条打算挖出来看看的</div>');
      h.push('</div>');
      return h.join('');
    }

    var temp = state.dig[sec] ? S.get(sec, state.dig[sec]) : null;
    if (!temp) {
      h.push('<div class="ds-tag">挖一挖</div>');
      h.push('<div class="ds-name muted">今天挖点什么？</div>');
      h.push('<div class="ds-sub">候选 ' + pool.length + ' 条</div>');
      h.push('<div class="ds-acts"><button class="btn sm primary" data-act="dig-roll" data-sec="' + sec + '">⛏ 挖一个</button></div>');
      h.push('</div>');
      return h.join('');
    }

    var rolling = state.digRolling[sec];
    h.push('<div class="ds-tag">挖到了</div>');
    h.push('<div class="ds-name' + (rolling ? ' rolling' : '') + '" id="dsName">' + esc(temp.title || '未命名') + '</div>');
    h.push(digSubLine(sec, temp));
    h.push(rolling
      ? '<div class="ds-acts"><span class="ds-tip">正在挖…</span></div>'
      : '<div class="ds-acts">' +
        '<button class="btn sm primary" data-act="dig-keep" data-sec="' + sec + '">就看这个</button>' +
        '<button class="btn sm ghost" data-act="dig-roll" data-sec="' + sec + '">再挖一次</button>' +
        '</div>');
    h.push('</div>');
    return h.join('');
  }

  function doDigRoll(sec) {
    var pool = digPool(sec);
    if (!pool.length) { toast('挖一挖还是空的'); return; }
    state.dig[sec] = pool[Math.floor(Math.random() * pool.length)].id;
    if (pool.length === 1) {
      state.digRolling[sec] = false;
      render();
      return;
    }
    state.digRolling[sec] = true;
    render();
    var i = 0, ticks = 12;
    var timer = setInterval(function () {
      var el = $('dsName');
      if (!el) { clearInterval(timer); state.digRolling[sec] = false; return; }
      el.textContent = pool[Math.floor(Math.random() * pool.length)].title || '未命名';
      if (++i >= ticks) {
        clearInterval(timer);
        state.digRolling[sec] = false;
        // 定格：尽量不和滚动前的那条重复
        var cur = state.dig[sec];
        var cand = pool.filter(function (x) { return x.id !== cur; });
        if (!cand.length) cand = pool;
        state.dig[sec] = cand[Math.floor(Math.random() * cand.length)].id;
        render();
      }
    }, 55);
  }

  function keepDig(sec) {
    var id = state.dig[sec];
    if (!id) return;
    S.setDigPick(sec, id);
    state.dig[sec] = null;
    render();
    toast('今天就挖这个');
  }

  function itemCard(sec, it) {
    var h = [];
    var si = S.scoreInfo(it.score);
    var isNow = it.stage === 'now';
    var isPast = it.stage === 'past';
    var isDrop = it.stage === 'drop';
    var isFutureDig = it.stage === 'future' || it.stage === 'dig';

    h.push('<div class="item">');

    // 标题行：name + 右侧小字操作/状态
    h.push('<div class="head">');
    h.push('<span class="name" data-act="detail" data-sec="' + sec + '" data-id="' + it.id + '">' + esc(it.title || '未命名') + '</span>');
    h.push('<span class="head-actions">');

    if (it.kind && S.KINDS[sec]) h.push('<span class="chip kind">' + esc(it.kind) + '</span>');
    if (it.stage === 'dig') {
      var pinned = S.getDigPick(sec);
      if (pinned && pinned.id === it.id) h.push('<span class="chip pin">今天挖这个</span>');
    }
    if (S.SCORABLE[sec]) {
      if (si.complete) h.push('<span class="chip score">' + si.total + '</span>');
      else if (si.filled) h.push('<span class="chip pend">' + si.filled + '/5</span>');
    }

    // 留存地点：淡色小字，放标题右侧
    var place = '';
    if (isNow) {
      if (sec === 'anime' && it.channel) {
        place = CH_LABEL[it.channel];
        if (it.channel === 'disk' && it.diskName) place += ' · ' + esc(it.diskName);
        if (it.subGroup) place += ' · ' + esc(it.subGroup);
      }
      if (sec === 'screen') {
        if (it.watchPlace) place = WP_LABEL[it.watchPlace];
        if (it.hasDownload) place += (place ? ' · ' : '') + (it.storedAt ? esc(it.storedAt) : '有资源');
      }
      if (sec === 'others' && it.storedAt) place = esc(it.storedAt);
    } else if (isPast) {
      if (sec === 'anime' && it.channel === 'disk' && it.diskName) place = esc(it.diskName);
      if (sec === 'screen' && it.storedAt) place = esc(it.storedAt);
      if (sec === 'others' && it.storedAt) place = esc(it.storedAt);
    }
    if (place) h.push('<span class="chip place">' + esc(place) + '</span>');

    // 看没看完：现在时显示"未看完"（可点击，无✓）；过去时显示"已看完"；放弃显示"已放弃"
    if (isNow) {
      h.push('<span class="chip finish" data-act="finish" data-sec="' + sec + '" data-id="' + it.id + '">未看完</span>');
    } else if (isPast) {
      h.push('<span class="chip done">已看完</span>');
    } else if (isDrop) {
      h.push('<span class="chip drop">已放弃</span>');
    }

    // 编辑：小字放标题右侧
    h.push('<span class="chip edit" data-act="edit" data-sec="' + sec + '" data-id="' + it.id + '">编辑</span>');

    h.push('</span></div>'); // end head-actions / head

    // meta 行：日期、感想、友人帐、二刷等
    var meta = [];
    if (isNow && it.startDate) meta.push('▶ ' + esc(it.startDate) + ' 开始');
    if (isPast) {
      if (it.endDate) meta.push('✅ ' + esc(it.endDate) + ' 看完');
      if (it.rewatch) meta.push('🔁 想二刷');
    } else if (isFutureDig) {
      if (it.intro) meta.push(esc(cut(it.intro, 70)));
    } else if (isDrop) {
      if (it.startDate) meta.push('▶ ' + esc(it.startDate) + ' 开始');
      if (it.intro) meta.push(esc(cut(it.intro, 70)));
    }
    if (it.thoughts.length) meta.push('💬 ' + it.thoughts.length);
    if (sec === 'anime' && S.isEnrolled(it.id)) meta.push('📖 友人帐');
    if (meta.length) h.push('<div class="meta">' + meta.map(function (m) { return '<span>' + m + '</span>'; }).join('') + '</div>');

    // 底部操作（「放弃」只在编辑页的时态里选，卡片上不放，避免滑动误触）
    var acts = [];
    if (isDrop) {
      acts.push('<button class="btn sm primary" data-act="reopen" data-sec="' + sec + '" data-id="' + it.id + '">↩ 重新开看</button>');
      acts.push('<button class="btn sm ghost" data-act="detail" data-sec="' + sec + '" data-id="' + it.id + '">详情</button>');
    } else if (isFutureDig) {
      acts.push('<button class="btn sm primary" data-act="promote" data-sec="' + sec + '" data-id="' + it.id + '">▶ 转到现在时</button>');
      acts.push('<button class="btn sm" data-act="swap-stage" data-sec="' + sec + '" data-id="' + it.id + '" data-v="' +
        (it.stage === 'future' ? 'dig' : 'future') + '">→ ' + (it.stage === 'future' ? '挖一挖' : '将来时') + '</button>');
    } else if (isPast) {
      acts.push('<button class="btn sm' + (it.rewatch ? ' primary' : '') + '" data-act="tog-rw" data-sec="' + sec +
        '" data-id="' + it.id + '">🔁 ' + (it.rewatch ? '想二刷' : '标记二刷') + '</button>');
      if (sec === 'anime') {
        acts.push('<button class="btn sm" data-act="enroll" data-sec="' + sec + '" data-id="' + it.id + '">📖 ' +
          (S.isEnrolled(it.id) ? '已收录' : '收进友人帐') + '</button>');
      }
      acts.push('<button class="btn sm ghost" data-act="detail" data-sec="' + sec + '" data-id="' + it.id + '">详情</button>');
    }
    if (acts.length) h.push('<div class="bar">' + acts.join('') + '</div>');

    h.push('</div>');
    return h.join('');
  }

  /* ---------------- 5. 动画友人帐 ---------------- */
  function renderFriends() {
    var arr = S.list('friends').slice();
    if (state.friendSort === 'rewatch') {
      arr.sort(function (a, b) { return b.rewatchCount - a.rewatchCount; });
    } else if (state.friendSort === 'score') {
      arr.sort(function (a, b) { return (b.score || -1) - (a.score || -1); });
    } else if (state.friendSort === 'planrw') {
      arr = arr.filter(function (f) { return f.planRewatch; });
    } else {
      arr.sort(function (a, b) { return new Date(b.createdAt) - new Date(a.createdAt); });
    }
    var totalRw = arr.reduce(function (n, f) { return n + f.rewatchCount; }, 0);
    var h = [];
    h.push('<div class="stat-row">' +
      '<div class="stat"><b>' + arr.length + '</b><span>册中友人</span></div>' +
      '<div class="stat"><b>' + totalRw + '</b><span>累计回看</span></div>' +
      '<div class="stat"><b>' + (arr.filter(function (f) { return f.score; }).length ? Math.round(
        arr.filter(function (f) { return f.score; }).reduce(function (n, f) { return n + f.score; }, 0) /
        arr.filter(function (f) { return f.score; }).length) : '—') + '</b><span>平均分</span></div>' +
      '</div>');
    h.push('<div class="sortbar">' +
      '<button class="btn sm' + (state.friendSort === 'time' ? ' on' : '') + '" data-act="fsort" data-v="time">结缘顺序</button>' +
      '<button class="btn sm' + (state.friendSort === 'rewatch' ? ' on' : '') + '" data-act="fsort" data-v="rewatch">回看次数</button>' +
      '<button class="btn sm' + (state.friendSort === 'score' ? ' on' : '') + '" data-act="fsort" data-v="score">评分高低</button>' +
      '<button class="btn sm' + (state.friendSort === 'planrw' ? ' on' : '') + '" data-act="fsort" data-v="planrw">计划二刷</button>' +
      '</div>');

    if (!arr.length) {
      h.push('<div class="empty">友人帐还空着<br><span class="tiny">点右下角 ＋ 选择「新增空白记录」或「从番里收录」</span></div>');
    } else {
      h.push('<div class="fr-list">');
      arr.forEach(function (f) {
        h.push('<div class="fr-card">');
        h.push('<div class="fr-head">');
        h.push('<div class="fr-title">');
        h.push('<div class="fn" data-act="detail" data-sec="friends" data-id="' + f.id + '">' + esc(f.title || '无名之友') + '</div>');
        if (f.score) h.push('<span class="badge score" style="display:inline-block">' + f.score + '</span>');
        var fqText = f.reason || f.quote || (f.isFavorite ? '（还没写一句话总结）' : '');
        if (fqText) h.push('<div class="fq">' + esc(fqText) + '</div>');
        h.push('</div>');
        h.push('<div class="fr-actions">');
        h.push('<span class="rw-count">回看 ' + f.rewatchCount + ' 次</span>');
        h.push('<div class="fr-row">');
        h.push('<button class="btn sm' + (f.planRewatch ? ' primary' : '') + '" data-act="tog-prw" data-id="' + f.id + '">' + (f.planRewatch ? '🔁 已计划' : '🔁 计划二刷') + '</button>');
        h.push('<button class="btn sm" data-act="rw+" data-id="' + f.id + '">+1</button>');
        h.push('</div></div></div>');
        h.push('</div>');
      });
      h.push('</div>');
    }
    h.push('<button class="fab" data-act="new">＋</button>');
    $('view-friends').innerHTML = h.join('');
  }

  /* ---------------- 抽屉 ---------------- */
  function openSheet(html) {
    var body = $('sheetBody'), mask = $('sheetMask');
    body.innerHTML = html;
    body.classList.add('show');
    if (mask) mask.classList.add('show');
    $('sheet').classList.remove('hidden');
    document.body.style.overflow = 'hidden';
  }
  function closeSheet() {
    var body = $('sheetBody'), mask = $('sheetMask');
    if (body) body.classList.remove('show');
    if (mask) mask.classList.remove('show');
    $('sheet').classList.add('hidden');
    if (body) body.innerHTML = '';
    document.body.style.overflow = '';
    draft = null;
    detailRef = null;
  }

  /* ---------- 编辑器 ---------- */
  function openEditor(sec, id, presetStage) {
    var it = id ? S.get(sec, id) : null;
    var data;
    if (it) data = S.clone(it);
    else if (sec === 'snacks') data = S.normalizeSnack({});
    else if (sec === 'friends') data = { id: '', title: '', reason: '', quote: '', rewatchCount: 0, since: '', score: null, thoughts: [], refs: [] };
    else data = S.newItem(sec, { stage: presetStage || state.stage[sec] });
    draft = { sec: sec, id: id || '', data: data, newThought: '' };
    renderEditor();
  }

  function renderEditor() {
    var sec = draft.sec, d = draft.data;
    var h = [];
    h.push('<div class="sheet-head"><h3>' + (draft.id ? '编辑' : '新增') + ' · ' + SEC_LABEL[sec] +
      (sec !== 'snacks' && sec !== 'friends' ? ' · ' + STAGE_LABEL[d.stage] : '') +
      '</h3>' + (draft.id ? '<button class="icon-btn" data-act="close">✕</button>' : '') + '</div>');

    h.push('<div class="field"><label>名称</label><input type="text" data-f="title" value="' + esc(d.title) + '" placeholder="' +
      (sec === 'snacks' ? '例：某某up主的沙雕合集' : '作品名') + '"></div>');

    if (sec === 'snacks') {
      h.push('<div class="field"><label>标签（可多选，随机时按标签筛选）</label><div class="chips">');
      S.SNACK_TAGS.forEach(function (t) {
        var on = (d.tags || []).indexOf(t) >= 0;
        h.push('<button class="chip' + (on ? ' on' : '') + '" data-act="d-tag" data-v="' + esc(t) + '" style="' + snackTagStyle(t, on) + '">' + esc(t) + '</button>');
      });
      h.push('</div></div>');
      h.push('<div class="two"><div class="field"><label>在哪看</label><input type="text" data-f="where" value="' +
        esc(d.where) + '" placeholder="B站 / YouTube / 播客"></div>' +
        '<div class="field"><label>体量</label><input type="text" data-f="length" value="' +
        esc(d.length) + '" placeholder="10分钟 / 半小时"></div></div>');
      h.push('<div class="field"><label>备注</label><textarea data-f="note" placeholder="一句话说明">' + esc(d.note) + '</textarea></div>');
    }

    if (sec === 'friends') {
      h.push('<div class="field"><label>一句话总结</label><textarea data-f="reason" placeholder="用一句话概括这部作品给你的感觉">' + esc(d.reason) + '</textarea></div>');
      h.push('<div class="field"><label>名台词 / 寄语</label><input type="text" data-f="quote" value="' + esc(d.quote) + '"></div>');
      h.push('<label class="check"><input type="checkbox" data-f="isFavorite"' + (d.isFavorite ? ' checked' : '') +
        '><span>这是本命番</span></label>');
      h.push('<div class="two"><div class="field"><label>结缘时间（记不清可空）</label><input type="date" data-f="since" value="' + esc(d.since) + '"></div>' +
        '<div class="field"><label>已回看次数</label><input type="number" data-f="rewatchCount" value="' + (d.rewatchCount || 0) + '" min="0"></div></div>');
      h.push('<div class="field"><label>评分（满分 100）</label><input type="number" data-f="score" value="' + (d.score || '') + '" min="0" max="100" placeholder="没评就空着"></div>');
    }

    if (sec === 'anime' || sec === 'screen' || sec === 'others') {
      // 时态
      h.push('<div class="field inline"><label>放在哪个时态</label><select data-f="stage" data-re="1">');
      S.STAGES.forEach(function (s) {
        h.push('<option value="' + s.k + '"' + (d.stage === s.k ? ' selected' : '') + '>' + s.label + '</option>');
      });
      h.push('</select></div>');

      if (S.KINDS[sec]) {
        h.push('<div class="field inline"><label>类别</label><select data-f="kind" data-re="1">');
        S.KINDS[sec].forEach(function (k) {
          h.push('<option value="' + esc(k) + '"' + (d.kind === k ? ' selected' : '') + '>' + esc(k) + '</option>');
        });
        h.push('</select></div>');
      }

      if (d.stage === 'drop') {
        // 放弃 ⇒ 只留一句说明 + 已填的评分，别让它看起来还像在追
        h.push('<div class="muted tiny" style="margin:-4px 0 14px">保存后收进「已放弃」栏；想继续看就改回「现在时」。</div>');
        if (S.SCORABLE[sec] && S.scoreInfo(d.score).filled) h.push(scoreBlock(d));
      } else if (d.stage === 'future' || d.stage === 'dig') {
        h.push('<div class="field"><label>介绍语' + (d.stage === 'dig' ? '（种草来源、什么时候掏出来看）' : '（下一季度想看的理由）') +
          '</label><textarea data-f="intro" placeholder="转到现在时后这段会保留">' + esc(d.intro) + '</textarea></div>');
      } else {
        // 现在时 / 过去时 完整表单
        if (d.intro) {
          h.push('<div class="sub-block"><div class="bt">📌 当初的介绍语（已保留）</div>' +
            '<div class="field" style="margin:0"><textarea data-f="intro">' + esc(d.intro) + '</textarea></div></div>');
        }
        h.push('<div class="two"><div class="field"><label>开始看的日期</label><input type="date" data-f="startDate" value="' +
          esc(d.startDate) + '"></div><div class="field"><label>看完的日期</label><input type="date" data-f="endDate" value="' +
          esc(d.endDate) + '"></div></div>');
        h.push('<label class="check"><input type="checkbox" data-f="finished" data-re="1"' + (d.finished ? ' checked' : '') +
          '><span>已看完（保存后自动归档到过去时）</span></label>');
        if (d.finished) {
          h.push('<label class="check"><input type="checkbox" data-f="rewatch"' + (d.rewatch ? ' checked' : '') +
            '><span>以后还想二刷</span></label>');
        }

        // 观看途径
        if (sec === 'anime') {
          h.push('<div class="sub-block">');
          h.push('<div class="field inline"><label>观看途径</label><select data-f="channel" data-re="1">' +
            '<option value="">未选择</option>');
          S.CHANNELS.forEach(function (c) {
            h.push('<option value="' + c.k + '"' + (d.channel === c.k ? ' selected' : '') + '>' + c.label + '</option>');
          });
          h.push('</select></div>');
          if (d.channel === 'cloud') {
            h.push('<div class="field" style="margin:0"><label>字幕组</label><input type="text" data-f="subGroup" value="' + esc(d.subGroup) + '"></div>');
          } else if (d.channel === 'disk') {
            h.push('<div class="two" style="margin:0"><div class="field" style="margin:0"><label>字幕组</label>' +
              '<input type="text" data-f="subGroup" value="' + esc(d.subGroup) + '"></div>' +
              '<div class="field" style="margin:0"><label>存在哪个硬盘</label>' +
              '<input type="text" data-f="diskName" value="' + esc(d.diskName) + '" placeholder="例：西数2T-A"></div></div>');
          }
          h.push('</div>');
        }
        if (sec === 'screen') {
          h.push('<div class="sub-block"><div class="bt">观看方式与资源</div>');
          if (d.kind === '电影') {
            h.push('<div class="field inline"><label>在哪看的</label><select data-f="watchPlace"><option value="">未选择</option>' +
              '<option value="cinema"' + (d.watchPlace === 'cinema' ? ' selected' : '') + '>影院看的</option>' +
              '<option value="online"' + (d.watchPlace === 'online' ? ' selected' : '') + '>线上看的</option></select></div>');
          }
          h.push('<label class="check"><input type="checkbox" data-f="hasDownload" data-re="1"' + (d.hasDownload ? ' checked' : '') +
            '><span>有下载资源</span></label>');
          if (d.hasDownload) {
            h.push('<div class="field" style="margin:0"><label>存在哪了</label><input type="text" data-f="storedAt" value="' +
              esc(d.storedAt) + '" placeholder="硬盘名 / 网盘 / NAS"></div>');
          }
          h.push('</div>');
        }
        if (sec === 'others') {
          h.push('<div class="field"><label>在哪看 / 备注</label><input type="text" data-f="storedAt" value="' + esc(d.storedAt) + '" placeholder="平台、UP主、存放位置"></div>');
        }

        // 评分
        if (S.SCORABLE[sec]) h.push(scoreBlock(d));
      }
    }

    // 感想输入（编辑时写，确定后自动记时间）
    if (sec !== 'friends' || true) {
      h.push('<div class="field"><label>写点感想（保存后自动记下时间，显示在详情页末尾）</label>' +
        '<textarea data-f="__thought" placeholder="想到什么写什么，留空则不记录">' + esc(draft.newThought) + '</textarea></div>');
    }

    h.push('<div class="sheet-foot">');
    h.push('<button class="btn ghost" data-act="close">取消</button>');
    if (draft.id) h.push('<button class="btn danger" data-act="del">删除</button>');
    h.push('<button class="btn primary" data-act="save">确定</button>');
    h.push('</div>');

    openSheet(h.join(''));
  }

  function scoreBlock(d) {
    var si = S.scoreInfo(d.score);
    var h = ['<div class="sub-block"><div class="bt">评分（各项满分 20，合计 100）</div><div class="score-grid">'];
    S.SCORE_KEYS.forEach(function (k) {
      var v = d.score[k.k];
      h.push('<div class="sc"><label>' + k.label + '</label><input type="number" min="0" max="20" data-sf="' + k.k +
        '" value="' + (v === null || v === undefined ? '' : v) + '" placeholder="—"></div>');
    });
    h.push('</div><div class="total-line' + (si.complete ? '' : ' pend') + '" id="totalLine">' +
      (si.complete ? '总分 ' + si.total + ' / 100' : '已填 ' + si.filled + '/5 项，填满后显示总分（当前累计 ' + si.partial + '）') +
      '</div></div>');
    return h.join('');
  }

  function updateTotalLine() {
    var el = $('totalLine');
    if (!el) return;
    var si = S.scoreInfo(draft.data.score);
    el.className = 'total-line' + (si.complete ? '' : ' pend');
    el.textContent = si.complete ? '总分 ' + si.total + ' / 100'
      : '已填 ' + si.filled + '/5 项，填满后显示总分（当前累计 ' + si.partial + '）';
  }

  function saveEditor() {
    var sec = draft.sec, d = draft.data;
    if (!String(d.title || '').trim()) { toast('起个名字吧'); return; }
    /* 在编辑页显式选了「过去时」就等于归档已看完。
       不补这一下，store 的归档规则会因为没勾「已看完」把它静默踢回现在时，
       表现为：刚存进去的番在过去时里找不到。 */
    if (sec !== 'snacks' && sec !== 'friends' && d.stage === 'past' && !d.finished) {
      d.finished = true;
    }
    var saved;
    if (draft.id) {
      saved = S.update(sec, draft.id, d);
    } else {
      saved = S.add(sec, d);
    }
    if (saved && draft.newThought.trim()) {
      S.addThought(sec, saved.id, draft.newThought);
    }
    var msg = '已保存';
    if (sec !== 'snacks' && sec !== 'friends' && saved) {
      if (saved.stage === 'past' && d.finished) {
        msg = '已看完，自动归档到过去时';
      } else if (saved.stage === 'drop') {
        msg = '已放弃，收进「已放弃」';
      }
      state.stage[sec] = saved.stage;   // 视图跟到条目所在时态
    }
    state.view = sec;                   // 保存后停在对应栏目
    closeSheet();
    render();
    toast(msg);
  }

  /* ---------- 详情页 ---------- */
  function openDetail(sec, id) {
    var it = S.get(sec, id);
    if (!it) return;
    detailRef = { sec: sec, id: id };
    var h = [];
    h.push('<div class="sheet-head detail-head"><h3>' + esc(it.title || '未命名') + '</h3>' +
      '<button class="icon-btn" data-act="close" aria-label="退出详情">✕</button></div>');

    var kv = [];
    if (sec === 'snacks') {
      if (it.tags.length) kv.push(['标签', it.tags.map(function (t) { return '<span class="tag-mini">' + esc(t) + '</span>'; }).join('')]);
      if (it.where) kv.push(['在哪看', esc(it.where)]);
      if (it.length) kv.push(['体量', esc(it.length)]);
      if (it.note) kv.push(['备注', esc(it.note)]);
      kv.push(['被抽中', it.pickCount + ' 次' + (it.lastPickedAt ? '（最近 ' + S.fmtStamp(it.lastPickedAt) + '）' : '')]);
    } else if (sec === 'friends') {
      if (it.score) kv.push(['评分', '<b style="color:var(--G1)">' + it.score + ' / 100</b>']);
      kv.push(['本命', it.isFavorite ? '⭐ 是' : '不是']);
      kv.push(['结缘时间', esc(it.since) || '记不清了']);
      kv.push(['回看次数', it.rewatchCount + ' 次']);
      kv.push(['计划二刷', it.planRewatch ? '🔁 已计划' : '暂未计划']);
      if (it.reason) kv.push(['一句话总结', esc(it.reason)]);
      if (it.quote) kv.push(['台词 / 寄语', esc(it.quote)]);
      if (it.refs && it.refs.length) {
        var refCount = it.refs.length;
        var refHtml = '<div class="ref-list">' + it.refs.map(function (r) {
          var src = S.get(r.section || 'anime', r.id);
          var stage = src ? STAGE_LABEL[src.stage] : (r.section === 'anime' ? '番' : r.section);
          var scoreTxt = r.score ? ' · ' + r.score + '分' : '';
          return '<div class="ref-item"><span>' + esc(r.title) + '</span><span class="ref-meta">' + stage + scoreTxt + '</span></div>';
        }).join('') + '</div>';
        kv.push(['来源（' + refCount + ' 条）', refHtml]);
      }
    } else {
      kv.push(['时态', STAGE_LABEL[it.stage]]);
      if (it.kind && S.KINDS[sec]) kv.push(['类别', esc(it.kind)]);
      if (it.intro) kv.push(['介绍语', esc(it.intro)]);
      if (it.startDate) kv.push(['开始看', esc(it.startDate)]);
      if (it.endDate) kv.push(['看完于', esc(it.endDate)]);
      if (sec === 'anime' && it.channel) {
        var line = CH_LABEL[it.channel];
        if (it.subGroup) line += ' · 字幕组：' + esc(it.subGroup);
        if (it.diskName) line += ' · 硬盘：' + esc(it.diskName);
        kv.push(['观看途径', line]);
      }
      if (sec === 'screen') {
        if (it.watchPlace) kv.push(['观看方式', WP_LABEL[it.watchPlace]]);
        kv.push(['下载资源', it.hasDownload ? (it.storedAt ? '有 · ' + esc(it.storedAt) : '有') : '无']);
      }
      if (sec === 'others' && it.storedAt) kv.push(['备注', esc(it.storedAt)]);
      if (it.stage === 'past') kv.push(['二刷意愿', it.rewatch ? '🔁 想二刷' : '暂时不刷']);
    }
    h.push('<div class="detail-kv">' + kv.map(function (p) {
      return '<div class="kv-line"><span class="k">' + p[0] + '</span><span class="v">' + p[1] + '</span></div>';
    }).join('') + '</div>');

    // 评分展示
    if (S.SCORABLE[sec] && (it.stage === 'now' || it.stage === 'past' || it.stage === 'drop')) {
      var si = S.scoreInfo(it.score);
      h.push('<div class="score-view">');
      S.SCORE_KEYS.forEach(function (k) {
        var v = it.score[k.k];
        h.push('<div class="s"><b>' + (v === null || v === undefined || v === '' ? '—' : v) + '</b><span>' + k.label + '</span></div>');
      });
      h.push('</div>');
      h.push('<div class="total-line' + (si.complete ? '' : ' pend') + '">' +
        (si.complete ? '总分 ' + si.total + ' / 100' : '还差 ' + (si.need - si.filled) + ' 项没填') + '</div>');
    }

    // 操作区
    h.push('<div class="detail-actions">');
    h.push('<button class="btn sm" data-act="edit" data-sec="' + sec + '" data-id="' + id + '">✏️ 编辑</button>');
    if (sec === 'friends') {
      h.push('<button class="btn sm' + (it.planRewatch ? ' primary' : '') + '" data-act="tog-prw" data-id="' + id + '">' + (it.planRewatch ? '🔁 已计划二刷' : '🔁 计划二刷') + '</button>');
    }
    if (sec !== 'snacks' && sec !== 'friends') {
      if (it.stage === 'drop') {
        h.push('<button class="btn sm primary" data-act="reopen" data-sec="' + sec + '" data-id="' + id + '">↩ 重新开看</button>');
      } else {
        if (it.stage === 'future' || it.stage === 'dig') {
          h.push('<button class="btn sm primary" data-act="promote" data-sec="' + sec + '" data-id="' + id + '">▶ 转到现在时</button>');
        } else if (it.stage === 'now') {
          h.push('<button class="btn sm primary" data-act="finish" data-sec="' + sec + '" data-id="' + id + '">✅ 看完归档</button>');
        } else {
          h.push('<button class="btn sm" data-act="tog-rw" data-sec="' + sec + '" data-id="' + id + '">🔁 ' + (it.rewatch ? '取消二刷' : '想二刷') + '</button>');
          h.push('<button class="btn sm" data-act="reopen" data-sec="' + sec + '" data-id="' + id + '">↩ 重新开看</button>');
        }
      }
      if (sec === 'anime') {
        h.push('<button class="btn sm" data-act="enroll" data-sec="' + sec + '" data-id="' + id + '">📖 ' +
          (S.isEnrolled(id) ? '已在友人帐' : '收进友人帐') + '</button>');
      }
    }
    if (sec === 'friends') {
      h.push('<button class="btn sm primary" data-act="rw+" data-id="' + id + '">🔁 回看 +1</button>');
    }
    h.push('</div>');

    // 感想时间轴（详情页最后，按时间显示）
    var ths = S.thoughtsSorted(it);
    h.push('<div class="tl-title">💬 感想时间轴 <span class="muted tiny">（' + ths.length + ' 条）</span></div>');
    if (!ths.length) {
      h.push('<div class="muted tiny">还没有感想，写第一条吧。</div>');
    } else {
      h.push('<div class="tl">');
      ths.forEach(function (t) {
        h.push('<div class="tl-item"><div class="at">' + S.fmtStamp(t.at) + '</div>' +
          '<div class="tx">' + esc(t.text) + '</div>' +
          '<button class="del" data-act="del-th" data-sec="' + sec + '" data-id="' + id + '" data-th="' + t.id + '">删除这条</button></div>');
      });
      h.push('</div>');
    }
    h.push('<div class="add-thought"><textarea id="thInput" placeholder="此刻的感想…确定后自动记下时间"></textarea>' +
      '<button class="btn primary" data-act="add-th" data-sec="' + sec + '" data-id="' + id + '">记下感想</button></div>');

    openSheet(h.join(''));
  }

  /* ---------- 从番里收录进友人帐 ---------- */
  function openAddChoice() {
    var h = [
      '<div class="sheet-head"><h3>添加记录</h3><button class="icon-btn" data-act="close">✕</button></div>',
      '<div class="choice-list" style="display:flex;flex-direction:column;gap:10px;padding:8px 0 16px">',
      '<button class="btn block" data-act="new-blank" style="text-align:left;padding:12px 14px">📝 新增空白记录</button>',
      '<button class="btn block" data-act="pick-anime" style="text-align:left;padding:12px 14px">📖 从番里收录</button>',
      '</div>'
    ];
    openSheet(h.join(''));
  }

  function openAnimePicker() {
    var enrolledBases = {};
    S.list('friends').forEach(function (f) {
      enrolledBases[S.baseTitle(f.title)] = 1;
      f.refs.forEach(function (r) { enrolledBases[S.baseTitle(r.title)] = 1; });
    });
    var arr = S.list('anime').filter(function (a) {
      return !S.isEnrolled(a.id) && !enrolledBases[S.baseTitle(a.title)];
    });
    var h = ['<div class="sheet-head"><h3>从「番」里收录</h3><button class="icon-btn" data-act="close">✕</button></div>'];
    if (!arr.length) {
      h.push('<div class="empty">没有可收录的番了<br><span class="tiny">先去「番」里添加，或点 ＋ 新增空白记录</span></div>');
    } else {
      arr.forEach(function (a) {
        var si = S.scoreInfo(a.score);
        h.push('<div class="item" data-act="do-enroll" data-id="' + a.id + '"><div class="t"><div class="name">' +
          esc(a.title) + '</div>' + (si.complete ? '<span class="badge score">' + si.total + '</span>' : '') +
          '</div><div class="meta"><span>' + STAGE_LABEL[a.stage] + '</span></div></div>');
      });
    }
    openSheet(h.join(''));
  }

  /* ---------- 数据面板 ---------- */
  function openDataSheet() {
    var st = S.stats();
    var h = ['<div class="sheet-head"><h3>数据</h3><button class="icon-btn" data-act="close">✕</button></div>'];
    h.push('<div class="stat-row">' +
      '<div class="stat"><b>' + st.snacks + '</b><span>榨菜</span></div>' +
      '<div class="stat"><b>' + stageTotal(st.anime) + '</b><span>番</span></div>' +
      '<div class="stat"><b>' + stageTotal(st.screen) + '</b><span>影视剧</span></div>' +
      '<div class="stat"><b>' + stageTotal(st.others) + '</b><span>其他</span></div>' +
      '<div class="stat"><b>' + st.friends + '</b><span>友人</span></div></div>');
    h.push('<div class="sub-block" style="background:var(--blue-l);border-color:rgba(126,156,162,.45)">');
    h.push('<div class="bt" style="color:var(--blue-d)">① 当前数据（只读，可复制 / 下载备份）</div>');
    h.push('<div class="field" style="margin:0"><textarea id="dataBox" style="min-height:110px;font-size:11px" readonly>' + esc(S.exportJSON()) + '</textarea></div>');
    h.push('<div class="row"><button class="btn sm" data-act="copy-json">复制当前数据</button>' +
      '<button class="btn sm" data-act="dl-json">下载 .json</button></div>');
    h.push('</div>');
    h.push('<div class="sub-block" style="background:var(--bk-green);border-color:rgba(127,163,67,.45)">');
    h.push('<div class="bt" style="color:var(--hot-d)">② 导入数据</div>');
    h.push('<input type="file" id="importFile" accept=".json,application/json" hidden>');
    h.push('<button class="btn sm file-pick" data-act="pick-file">选择 .json 备份文件</button>');
    h.push('<div class="file-name" id="importFileName" hidden></div>');
    h.push('<div class="field" style="margin:0"><label>也可以把 JSON 内容直接粘贴到下面</label>' +
      '<textarea id="importBox" placeholder="{&quot;snacks&quot;:[...],&quot;anime&quot;:[...]}" style="min-height:100px;font-size:11px"></textarea></div>');
    h.push('<div class="row"><button class="btn sm" data-act="clear-import">清空</button>' +
      '<button class="btn sm primary" data-act="do-import" data-v="replace">覆盖导入</button>' +
      '<button class="btn sm" data-act="do-import" data-v="merge">合并导入</button></div>');
    h.push('</div>');
    h.push('<div class="row" style="margin-top:12px">' +
      '<button class="btn sm" data-act="demo">载入示例数据</button>' +
      '<button class="btn sm danger" data-act="wipe">清空全部</button></div>');
    var dExp = S.daysSinceExport();
    var expTxt = dExp === null
      ? '<b style="color:var(--danger)">还没备份过</b>'
      : (dExp === 0 ? '今天已备份' : '上次备份 ' + dExp + ' 天前');
    h.push('<p class="tiny muted" style="margin-top:14px">数据存在这个浏览器的本地存储里（key: ' + S.DB_KEY +
      '）。换域名或清缓存会丢——' + expTxt + '，建议每周导出一份。</p>');
    openSheet(h.join(''));
  }

  /* ---------- 从 .json 文件导入 ---------- */

  /** 统计备份里的记录条数；不是合法备份 JSON 时返回 null */
  function countRecords(txt) {
    try {
      var d = JSON.parse(String(txt).replace(/^\uFEFF/, ''));
      if (!d || typeof d !== 'object' || Array.isArray(d)) return null;
      var n = 0;
      ['snacks', 'anime', 'screen', 'others', 'friends'].forEach(function (k) {
        if (Array.isArray(d[k])) n += d[k].length;
      });
      return n;
    } catch (err) { return null; }
  }

  /** 读入文件后把两个导入按钮闪一下，提示「下一步点这里」 */
  function highlightImportButtons() {
    var btns = document.querySelectorAll('[data-act="do-import"]');
    for (var i = 0; i < btns.length; i++) {
      var b = btns[i];
      b.classList.remove('pulse');
      void b.offsetWidth;          // 强制重排，让同一元素能重复播放动画
      b.classList.add('pulse');
    }
  }

  function handleImportFile(input) {
    var f = input.files && input.files[0];
    if (!f) return;
    if (f.size > 8 * 1024 * 1024) { toast('文件太大，请确认是备份 JSON'); input.value = ''; return; }
    var reader = new FileReader();
    reader.onload = function () {
      var txt = String(reader.result || '');
      var n = countRecords(txt);
      if (n === null) { toast('这不是有效的备份 JSON'); input.value = ''; return; }
      var box = $('importBox');
      if (box) box.value = txt;
      var nameEl = $('importFileName');
      if (nameEl) {
        nameEl.textContent = '已读取 ' + f.name + '（' + n + ' 条记录）';
        nameEl.removeAttribute('hidden');
      }
      highlightImportButtons();
      toast('已读取 ' + n + ' 条，选覆盖或合并');
      input.value = '';
    };
    reader.onerror = function () { toast('读取失败，改用粘贴'); input.value = ''; };
    try { reader.readAsText(f, 'utf-8'); } catch (err) { toast('浏览器不支持读取，改用粘贴'); }
  }

  function loadDemo() {
    var d = S.getDB();
    if (d.snacks.length || d.anime.length) {
      if (!confirm('已有数据，示例数据会追加进去，继续？')) return;
    }
    S.add('snacks', { title: '老番剪辑合集·30分钟版', tags: ['下饭', '随便看看'], where: 'B站', length: '30分钟' });
    S.add('snacks', { title: '硬核科普长视频', tags: ['工作（带脑子）'], where: 'YouTube', length: '1小时' });
    S.add('snacks', { title: '整理房间的白噪音直播', tags: ['家务', '助眠'], where: 'B站直播', length: '随意' });
    S.add('snacks', { title: '搞笑动物短视频串烧', tags: ['工作（不带脑子）', '下饭', '随便看看'], where: '抖音', length: '10分钟' });
    var a1 = S.add('anime', {
      title: '示例·本季新番A', stage: 'now', startDate: S.today(), channel: 'disk',
      subGroup: '喵萌奶茶屋', diskName: '西数2T-A', score: { production: 18, music: 17, plot: 16, staging: 17, personal: 19 }
    });
    S.addThought('anime', a1.id, '第3集的分镜太顶了，回放了三次。');
    S.add('anime', { title: '示例·下季想看的番B', stage: 'future', intro: '原作漫画很喜欢，制作组也靠得住。' });
    S.add('anime', { title: '示例·被种草的老番C', stage: 'dig', intro: '朋友强推，说是十年一遇的神作，等假期掏出来看。' });
    var a4 = S.add('anime', {
      title: '示例·已完结的番D', stage: 'now', finished: true, startDate: '2026-04-05', endDate: '2026-06-28',
      channel: 'cloud', subGroup: '桜都字幕组', rewatch: true,
      score: { production: 19, music: 20, plot: 18, staging: 19, personal: 20 }
    });
    S.addThought('anime', a4.id, '结局收得很好，配乐单曲循环了一周。');
    S.enroll('anime', a4.id, { reason: '配乐和结局撑起了整部作品，年度本命。', quote: '「还会再见的。」' });
    S.add('screen', {
      title: '示例·院线电影E', stage: 'past', kind: '电影', finished: true, watchPlace: 'cinema',
      hasDownload: true, storedAt: '希捷4T-影视', endDate: '2026-07-19',
      score: { production: 17, music: 15, plot: 18, staging: 16, personal: 17 }
    });
    S.add('screen', { title: '示例·想追的剧F', stage: 'future', kind: '电视剧', intro: '口碑很好，等出完再一口气刷。' });
    S.add('others', { title: '示例·某游戏全流程实况', stage: 'now', kind: '游戏实况', storedAt: 'B站 某up主' });
    S.add('others', { title: '示例·自然纪录片G', stage: 'dig', kind: '纪录片', intro: '画面据说极美，适合大屏。' });
    closeSheet();
    render();
    toast('示例数据已载入');
  }

  /* ---------------- 事件绑定 ---------------- */
  function onClick(e) {
    var t = e.target.closest ? e.target.closest('[data-act]') : null;
    if (!t) return;
    var act = t.getAttribute('data-act');
    var sec = t.getAttribute('data-sec') || state.view;
    var id = t.getAttribute('data-id') || '';
    var v = t.getAttribute('data-v') || '';

    switch (act) {
      case 'tog-tag':
        var i = state.snackTags.indexOf(v);
        if (i >= 0) state.snackTags.splice(i, 1); else state.snackTags.push(v);
        state.lastPick = null;
        renderSnacks();
        break;
      case 'snack-tag-filter':
        e.stopPropagation();
        var k = state.snackTags.indexOf(v);
        if (k >= 0) state.snackTags.splice(k, 1); else state.snackTags.push(v);
        state.lastPick = null;
        renderSnacks();
        break;
      case 'clear-tags':
        state.snackTags = []; renderSnacks(); break;
      case 'mode':
        state.snackMode = v; state.lastPick = null; renderSnacks(); break;
      case 'roll':
        doRoll(); break;
      case 'stage':
        state.stage[sec] = v; renderStageView(sec); break;
      case 'psort':
        state.pastSort[sec] = v; renderStageView(sec); break;
      case 'kind-f':
        state.kindFilter[sec] = v; renderStageView(sec); break;
      case 'dig-roll':
        doDigRoll(sec); break;
      case 'dig-keep':
        keepDig(sec); break;
      case 'dig-clear':
        S.clearDigPick(sec); state.dig[sec] = null; renderStageView(sec); toast('已取消定格'); break;
      case 'fsort':
        state.friendSort = v; renderFriends(); break;
      case 'new':
        if (state.view === 'friends') openAddChoice();
        else openEditor(state.view, '', state.stage[state.view]);
        break;
      case 'new-blank':
        openEditor('friends', '', ''); break;
      case 'edit':
        openEditor(sec, id); break;
      case 'detail':
        openDetail(sec, id); break;
      case 'close':
        closeSheet(); break;
      case 'save':
        saveEditor(); break;
      case 'del':
        if (confirm('删掉「' + (draft.data.title || '这条') + '」？不可恢复')) {
          S.remove(draft.sec, draft.id);
          closeSheet(); render(); toast('已删除');
        }
        break;
      case 'd-tag':
        var tags = draft.data.tags || (draft.data.tags = []);
        var j = tags.indexOf(v);
        if (j >= 0) tags.splice(j, 1); else tags.push(v);
        renderEditor();
        break;
      case 'promote':
        S.promote(sec, id);
        state.view = sec; state.stage[sec] = 'now';
        if (!$('sheet').classList.contains('hidden')) closeSheet();
        render(); toast('已转到现在时，介绍语保留');
        break;
      case 'swap-stage':
        S.moveStage(sec, id, v);
        state.view = sec; state.stage[sec] = v;
        render(); toast('已移到' + STAGE_LABEL[v]);
        break;
      case 'finish':
        S.finish(sec, id);
        state.view = sec; state.stage[sec] = 'past';
        if (!$('sheet').classList.contains('hidden')) closeSheet();
        render(); toast('已归档到过去时');
        break;
      case 'drop':
        S.moveStage(sec, id, 'drop');
        state.view = sec; state.stage[sec] = 'drop';
        if (!$('sheet').classList.contains('hidden')) closeSheet();
        render(); toast('已放弃，收进「已放弃」');
        break;
      case 'reopen':
        S.reopen(sec, id);
        state.view = sec; state.stage[sec] = 'now';
        closeSheet(); render(); toast('已回到现在时');
        break;
      case 'tog-rw':
        var cur = S.get(sec, id);
        if (cur) S.update(sec, id, { rewatch: !cur.rewatch });
        var inDetail = !!detailRef;
        render();
        if (inDetail) openDetail(sec, id);
        break;
      case 'tog-prw':
        var prw = S.get('friends', id);
        if (prw) {
          S.update('friends', id, { planRewatch: !prw.planRewatch });
          renderFriends(); toast(prw.planRewatch ? '已取消计划二刷' : '已标记计划二刷');
        }
        break;
      case 'enroll':
        if (S.isEnrolled(id)) { toast('已经在友人帐里了'); break; }
        S.enroll(sec, id);
        render(); toast('已收进动画友人帐');
        break;
      case 'pick-anime':
        openAnimePicker(); break;
      case 'do-enroll':
        S.enroll('anime', id);
        closeSheet(); render(); toast('已收录');
        break;
      case 'rw+':
        S.bumpRewatch(id, 1);
        var inFrDetail = !!(detailRef && detailRef.sec === 'friends');
        render();
        if (inFrDetail) openDetail('friends', id);
        break;
      case 'add-th':
        var box = $('thInput');
        if (!box || !box.value.trim()) { toast('先写点什么'); break; }
        S.addThought(sec, id, box.value);
        openDetail(sec, id);
        render();
        toast('已记下，时间已自动标注');
        break;
      case 'del-th':
        S.removeThought(sec, id, t.getAttribute('data-th'));
        openDetail(sec, id); render();
        break;
      case 'data':
        openDataSheet(); break;
      case 'copy-json':
        var ta = $('dataBox');
        if (ta) {
          ta.removeAttribute('readonly'); ta.select();
          var copied = false;
          try { copied = document.execCommand('copy'); } catch (err) { copied = false; }
          ta.setAttribute('readonly', 'readonly');
          if (copied) { S.markExported(); toast('已复制，记得存到备忘录'); }
          else toast('请手动长按复制');
        }
        break;
      case 'dl-json':
        try {
          var blob = new Blob([S.exportJSON()], { type: 'application/json' });
          var a = document.createElement('a');
          a.href = URL.createObjectURL(blob);
          a.download = '电子佐飨备份-' + S.today() + '.json';
          a.click();
          S.markExported();
          toast('已下载备份');
        } catch (err) { toast('下载失败，请用复制'); }
        break;
      case 'pick-file':
        var fileEl = $('importFile');
        if (fileEl) fileEl.click();
        break;
      case 'clear-import':
        if ($('importBox')) { $('importBox').value = ''; toast('已清空粘贴框'); }
        break;
      case 'do-import':
        var txt = $('importBox') ? $('importBox').value : '';
        var r = S.importJSON(txt, v);
        toast(r.msg);
        if (r.ok) {
          if ($('importBox')) $('importBox').value = '';
          closeSheet(); render();
        }
        break;
      case 'demo':
        loadDemo(); break;
      case 'wipe':
        if (confirm('清空全部数据？建议先导出备份。')) {
          S.resetDB(); closeSheet(); render(); toast('已清空');
        }
        break;
    }
  }

  function onInput(e) {
    var el = e.target;
    if (el && el.id === 'importFile') { handleImportFile(el); return; }
    if (!draft) return;
    var f = el.getAttribute && el.getAttribute('data-f');
    var sf = el.getAttribute && el.getAttribute('data-sf');
    if (sf) {
      draft.data.score[sf] = S.clampScore(el.value);
      if (el.value !== '' && Number(el.value) > 20) el.value = 20;
      updateTotalLine();
      return;
    }
    if (!f) return;
    if (f === '__thought') { draft.newThought = el.value; return; }
    if (el.type === 'checkbox') draft.data[f] = el.checked;
    else if (f === 'rewatchCount') draft.data[f] = Number(el.value || 0);
    else if (f === 'score' && draft.sec === 'friends') draft.data[f] = el.value === '' ? null : Number(el.value);
    else draft.data[f] = el.value;
    /* 手动把时态改到「现在时」＝ 还要接着看，顺手取消「已看完」；
       不清这一下，保存时归档规则会把它推回过去时，用户看到「选了现在时却存进过去时」。
       注意只在用户主动切时态时清，勾「已看完」本身仍是合法归档路径。 */
    if (f === 'stage' && el.value === 'now' && draft.data.finished) draft.data.finished = false;
    if (el.getAttribute('data-re') === '1') renderEditor();
  }

  var bound = false;
  function bind() {
    if (bound) return;   // 幂等：多次 init 不重复绑定
    bound = true;
    document.addEventListener('click', onClick);
    document.addEventListener('input', onInput);
    document.addEventListener('change', onInput);
    var tabs = $('tabs');
    if (tabs) {
      tabs.addEventListener('click', function (e) {
        var b = e.target.closest('.tab');
        if (!b) return;
        state.view = b.getAttribute('data-view');
        render();
        window.scrollTo(0, 0);
      });
    }
    var mask = $('sheetMask');
    if (mask) mask.addEventListener('click', closeSheet);
    var bd = $('btnData');
    if (bd) bd.setAttribute('data-act', 'data');
    var bl = $('btnLock');
    if (bl) bl.addEventListener('click', lockNow);
  }

  /* 备份提醒：超过 7 天没导出就提一次，一天最多一次。
     数据只在这个浏览器里，链接一断就只能靠备份找回——所以得主动催。 */
  var NAG_DAYS = 7;
  function maybeNagBackup() {
    try {
      if (!S.hasAnyData()) return;
      var d = S.daysSinceExport();
      if (d !== null && d < NAG_DAYS) return;
      var key = 'dzzx_nag_' + S.today();
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, '1');
      setTimeout(function () {
        toast(d === null
          ? '还没备份过，点右上 ⋯ 导出一份存好'
          : '距上次备份 ' + d + ' 天了，点右上 ⋯ 再导出一份', 3400);
      }, 900);
    } catch (e) { /* 提醒失败不影响使用 */ }
  }

  function init() {
    S.load();
    bind();   // 只绑定一次，锁屏与否都先绑好
    bindUnlockExpiry();
    if (S.hasPassword() && !tryUnlockBySession()) {
      renderLock();
      return;
    }
    render();
    maybeNagBackup();
  }

  /* ---------------- 进入密码 / 锁屏 ---------------- */
  var UNLOCK_FLAG = 'dzzx_unlocked_v1';
  /* 免密窗口：解锁后 30 分钟内（含切后台、刷新）不用重输。
     手机浏览器会在重新打开时保留 sessionStorage，所以必须带时间戳，
     否则「设了密码」形同虚设——回到页面就直接进去了。 */
  var UNLOCK_TTL = 30 * 60 * 1000;

  function tryUnlockBySession() {
    try {
      var raw = sessionStorage.getItem(UNLOCK_FLAG);
      if (!raw) return false;
      var at = parseInt(raw, 10);
      // 老格式（存的是 '1'）没有时间戳，一律要求重新验证
      if (!at || isNaN(at)) { sessionStorage.removeItem(UNLOCK_FLAG); return false; }
      if (Date.now() - at > UNLOCK_TTL) { sessionStorage.removeItem(UNLOCK_FLAG); return false; }
      return true;
    } catch (e) { return false; }
  }
  function markUnlocked() {
    try { sessionStorage.setItem(UNLOCK_FLAG, String(Date.now())); } catch (e) {}
  }
  function lockNow() {
    try { sessionStorage.removeItem(UNLOCK_FLAG); } catch (e) {}
    renderLock();
  }
  /* 切到后台再回来：离开超过窗口时长就重新上锁 */
  function bindUnlockExpiry() {
    var hiddenAt = 0;
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') { hiddenAt = Date.now(); return; }
      if (!S.hasPassword()) return;
      if (hiddenAt && Date.now() - hiddenAt > UNLOCK_TTL) { hiddenAt = 0; lockNow(); }
      else hiddenAt = 0;
    });
  }
  function renderLock() {
    var app = $('app');
    if (app) app.classList.add('hidden');
    var lock = $('lock');
    if (!lock) return;
    var setMode = !S.hasPassword();
    lock.classList.remove('hidden');
    lock.innerHTML =
      '<div class="lock-card">' +
        '<div class="lock-emoji">🔒</div>' +
        '<h2 class="lock-title">电子佐飨</h2>' +
        '<p class="lock-sub">' + (setMode ? '首次使用，请设置进入密码' : '请输入进入密码') + '</p>' +
        (setMode
          ? '<input type="password" class="lock-input" id="pw1" placeholder="设置密码（至少 4 位）" autocomplete="new-password">' +
            '<input type="password" class="lock-input" id="pw2" placeholder="再输一次确认" autocomplete="new-password">' +
            '<button class="btn primary lock-btn" id="pwGo">设置并进入</button>'
          : '<input type="password" class="lock-input" id="pw1" placeholder="进入密码" autocomplete="current-password">' +
            '<button class="btn primary lock-btn" id="pwGo">进入</button>') +
        '<p class="lock-err" id="pwErr"></p>' +
      '</div>';
    var go = $('pwGo');
    function submit() {
      var err = $('pwErr');
      if (setMode) {
        var a = $('pw1').value, b = $('pw2').value;
        if (a.length < 4) { err.textContent = '密码至少 4 位'; return; }
        if (a !== b) { err.textContent = '两次输入不一致'; return; }
        S.setPassword(a);
        finishUnlock();
      } else {
        if (S.verifyPassword($('pw1').value)) finishUnlock();
        else err.textContent = '密码不对，再试试';
      }
    }
    if (go) go.addEventListener('click', submit);
    var pw = $('pw1');
    if (pw) pw.addEventListener('keydown', function (e) { if (e.key === 'Enter') submit(); });
    if (pw) pw.focus();
  }
  function finishUnlock() {
    markUnlocked();
    var lock = $('lock');
    if (lock) lock.classList.add('hidden');
    var app = $('app');
    if (app) app.classList.remove('hidden');
    render();
    maybeNagBackup();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  // 供冒烟测试使用
  window.__DZZX_APP__ = {
    state: state, render: render, openEditor: openEditor, openDetail: openDetail,
    saveEditor: saveEditor, getDraft: function () { return draft; },
    doRoll: doRoll, finishRoll: finishRoll, loadDemo: loadDemo, closeSheet: closeSheet,
    init: init, renderLock: renderLock, lockNow: lockNow, tryUnlockBySession: tryUnlockBySession
  };
})();
