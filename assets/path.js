/* 闯关学习路径：纯静态离线互动引擎。
   数据来自 data/path.json（本库原创内容重组，AI 草稿，非教材原文）。
   只借鉴同类应用的引导路径与即时反馈形态，不设连胜、积分、排行榜、体力、付费与限时。
   作答进度与错题仅保存在本页内存 state，刷新即清空；不写本地存储，不计时、不记分、不排名。 */
(function () {
  'use strict';

  var DATA_URL = 'data/path.json';
  var NODE_ICON = { learn: '学', practice: '练', challenge: '进', review: '回' };
  var TYPE_LABEL = {
    choice: '选择题', judge: '辨析判断', match: '词义配对',
    listen: '听音选词', order: '词序组句', selfcheck: '自评开放题'
  };
  var PUNCT = /[\s，。、,.!！?？:：;；·"'()（）ًٌٍَُِّْ]/g;
  var KEYS = ['A', 'B', 'C', 'D', 'E', 'F'];

  var state = {
    data: null,
    exercises: {},
    trackId: '',
    group: 'k12',
    completed: Object.create(null),
    wrong: [],
    activeUnitId: '',
    lesson: null,
    speechOk: false,
    loadError: ''
  };
  var dom = {};

  function clear(node) {
    while (node && node.firstChild) node.removeChild(node.firstChild);
  }
  function el(tag, attrs, kids) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (key) {
        var value = attrs[key];
        if (value == null || value === false) return;
        if (key === 'class') node.className = value;
        else if (key === 'text') node.textContent = String(value);
        else if (key === 'on' && typeof value === 'function') node.addEventListener(attrs.event || 'click', value);
        else node.setAttribute(key, value === true ? '' : String(value));
      });
    }
    var list = Array.isArray(kids) ? kids : (kids == null ? [] : [kids]);
    list.forEach(function (child) {
      if (child == null || child === false) return;
      node.appendChild(typeof child === 'string' || typeof child === 'number'
        ? document.createTextNode(String(child)) : child);
    });
    return node;
  }
  function hash(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function shuffle(list, seed) {
    var out = list.slice();
    for (var i = out.length - 1; i > 0; i--) {
      var j = hash(seed + ':' + i) % (i + 1);
      var tmp = out[i]; out[i] = out[j]; out[j] = tmp;
    }
    return out;
  }
  function norm(s) { return String(s || '').replace(PUNCT, ''); }
  function track() {
    return state.data.tracks.filter(function (t) { return t.id === state.trackId; })[0] || state.data.tracks[0];
  }
  function unitById(uid) {
    var u = track().units.filter(function (x) { return x.id === uid; })[0];
    return u || track().units[0];
  }
  function firstPendingNode() {
    var t = track();
    for (var i = 0; i < t.units.length; i++) {
      for (var j = 0; j < t.units[i].nodes.length; j++) {
        var n = t.units[i].nodes[j];
        if (!state.completed[n.id]) return n;
      }
    }
    return null;
  }
  function addWrong(eid) {
    if (state.wrong.indexOf(eid) < 0) state.wrong.push(eid);
    updateHub();
  }
  function removeWrong(eid) {
    var idx = state.wrong.indexOf(eid);
    if (idx >= 0) state.wrong.splice(idx, 1);
    updateHub();
  }
  function updateHub() {
    if (!dom.wrongCount) return;
    dom.wrongCount.textContent = String(state.wrong.length);
    dom.hubWrong.disabled = state.wrong.length === 0;
  }
  function speak(text, lang) {
    if (!state.speechOk) return false;
    try {
      window.speechSynthesis.cancel();
      var u = new window.SpeechSynthesisUtterance(String(text));
      u.lang = lang || 'en-US';
      u.rate = 0.88;
      window.speechSynthesis.speak(u);
      return true;
    } catch (e) { return false; }
  }

  /* ---------------- 路径渲染 ---------------- */
  function renderTrackChips() {
    clear(dom.trackList);
    var list = state.data.tracks.filter(function (t) { return t.group === state.group; });
    list.forEach(function (t) {
      dom.trackList.appendChild(el('button', {
        type: 'button', class: 'path-track-chip' + (t.id === state.trackId ? ' on' : ''),
        'aria-pressed': t.id === state.trackId ? 'true' : 'false',
        on: function () { selectTrack(t.id); }
      }, [t.name, el('small', { text: t.unitCount + ' 单元' })]));
    });
    dom.pickerHint.textContent = state.group === 'k12'
      ? 'K12 十科 · 人教版口径 · 按章节编排'
      : '13 语种（含英语生活口语）· 10 个主题课';
  }
  function selectTrack(tid) {
    state.trackId = tid;
    var t = track();
    state.group = t.group;
    document.querySelectorAll('.path-group-tab').forEach(function (b) {
      var on = b.getAttribute('data-group') === state.group;
      b.classList.toggle('on', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    state.activeUnitId = '';
    renderTrackChips();
    renderTrack();
  }
  function renderTrack() {
    var t = track();
    var doneNodes = t.units.reduce(function (n, u) {
      return n + u.nodes.filter(function (x) { return !!state.completed[x.id]; }).length;
    }, 0);
    clear(dom.trackHead);
    dom.trackHead.appendChild(el('h2', { text: t.name + ' · 闯关路径' }));
    dom.trackHead.appendChild(el('p', { text: t.subtitle + ' · 共 ' + t.unitCount + ' 个单元 / ' + t.nodeCount + ' 关' }));

    clear(dom.progress);
    dom.progress.appendChild(el('span', {}, [
      '本次会话已完成 ', el('strong', { text: String(doneNodes) }), ' / ', String(t.nodeCount), ' 关',
      ' · 待巩固 ', el('strong', { text: String(state.wrong.length) }), ' 题'
    ]));
    dom.progress.appendChild(el('button', {
      type: 'button', class: 'path-progress-reset',
      on: function () {
        state.completed = Object.create(null);
        state.wrong = [];
        updateHub();
        renderTrack();
      }
    }, '清空本次记录'));

    clear(dom.units);
    var pending = firstPendingNode();
    t.units.forEach(function (u) {
      var col = 'var(--unit-' + (u.color || 'blue') + ', var(--primary))';
      var banner = el('div', { class: 'path-unit-banner', style: '--unit-color:' + col }, [
        el('div', {}, [el('h3', { text: u.title }), el('p', { text: u.subtitle })]),
        el('button', {
          type: 'button', class: 'path-unit-guide-btn',
          on: function () { showGuide(u); }
        }, '单元指南')
      ]);
      dom.units.appendChild(banner);
      var rows = el('div', { class: 'path-unit-nodes' });
      u.nodes.forEach(function (n, idx) {
        var done = !!state.completed[n.id];
        var isNext = pending && pending.id === n.id;
        rows.appendChild(el('div', { class: 'path-node-row', 'data-offset': String(idx % 4) }, [
          el('button', {
            type: 'button',
            class: 'path-node' + (done ? ' done' : '') + (isNext ? ' next' : ''),
            style: '--unit-color:' + col,
            title: n.title + '：' + n.desc,
            on: function () { startNode(n.id); }
          }, done ? '✓' : NODE_ICON[n.kind] || '关'),
          el('div', { class: 'path-node-meta' }, [
            el('strong', { text: n.title + (isNext ? ' · 推荐下一关' : '') }),
            el('small', { text: n.desc + ' · ' + n.exerciseIds.length + ' 小题' })
          ])
        ]));
      });
      dom.units.appendChild(rows);
    });
    showGuide(unitById(state.activeUnitId) || t.units[0]);
  }
  function showGuide(u) {
    state.activeUnitId = u.id;
    clear(dom.guide);
    dom.guide.appendChild(el('h2', { text: '单元指南' }));
    dom.guide.appendChild(el('p', { class: 'path-guide-heading', text: u.guide.heading }));
    dom.guide.appendChild(el('ul', { class: 'path-guide-list' },
      u.guide.bullets.map(function (b) { return el('li', { text: b }); })));
    if (u.guide.links && u.guide.links.length) {
      dom.guide.appendChild(el('div', { class: 'path-guide-links' },
        u.guide.links.map(function (l) {
          return el('a', { href: l.href, 'data-no-subject': 'true', text: l.text + ' →' });
        })));
    }
  }

  /* ---------------- 闯关层 ---------------- */
  function startNode(nodeId) {
    var t = track();
    for (var i = 0; i < t.units.length; i++) {
      for (var j = 0; j < t.units[i].nodes.length; j++) {
        var n = t.units[i].nodes[j];
        if (n.id !== nodeId) continue;
        state.activeUnitId = t.units[i].id;
        showGuide(t.units[i]);
        openLesson(n.title, n.exerciseIds, { nodeId: n.id, backLink: n.exerciseIds.length ? '' : '' });
        return;
      }
    }
  }
  function openLesson(title, ids, opts) {
    if (!ids || !ids.length) return;
    state.lesson = {
      title: title, ids: ids.slice(), idx: 0, answered: false,
      ok: false, hintLevel: 0, showAnalysis: false,
      selected: -1, pairs: Object.create(null), pairSel: '', pairDone: false,
      chosen: [], orderDone: false,
      nodeId: (opts && opts.nodeId) || '', isPractice: !!(opts && opts.isPractice),
      summary: false, rightCount: 0, wrongCount: 0
    };
    dom.overlay.hidden = false;
    document.body.style.overflow = 'hidden';
    renderLesson();
  }
  function closeLesson() {
    dom.overlay.hidden = true;
    document.body.style.overflow = '';
    state.lesson = null;
    renderTrack();
  }
  function currentExercise() {
    var L = state.lesson;
    return L && L.idx < L.ids.length ? state.exercises[L.ids[L.idx]] : null;
  }
  function renderLesson() {
    var L = state.lesson;
    if (!L) return;
    if (L.summary) { renderSummary(); return; }
    var ex = currentExercise();
    if (!ex) { finishLesson(); return; }
    dom.step.textContent = (L.idx + 1) + ' / ' + L.ids.length;
    dom.barFill.style.width = (L.idx * 100 / L.ids.length) + '%';
    clear(dom.body);
    clear(dom.foot);

    dom.body.appendChild(el('span', { class: 'path-ex-tag', text: TYPE_LABEL[ex.type] || '练习' }));
    dom.body.appendChild(el('h2', { class: 'path-ex-prompt', text: ex.prompt }));
    if (ex.type === 'listen') renderListen(ex);
    else if (ex.type === 'match') renderMatch(ex);
    else if (ex.type === 'order') renderOrder(ex);
    else if (ex.type === 'selfcheck') renderSelfcheck(ex);
    else renderOptions(ex);

    if (L.answered) renderFeedback(ex);
    else renderActionFoot(ex);
  }
  function renderOptions(ex) {
    var L = state.lesson;
    var box = el('div', { class: 'path-options' });
    ex.options.forEach(function (opt, i) {
      var cls = 'path-opt';
      if (L.answered) {
        if (i === ex.answer) cls += ' correct';
        else if (i === L.selected) cls += ' wrong';
      }
      box.appendChild(el('button', {
        type: 'button', class: cls, disabled: L.answered,
        on: function () { L.selected = i; judgeChoice(i === ex.answer, ex); }
      }, [el('span', { class: 'path-opt-key', text: KEYS[i] || String(i + 1) }), el('span', { text: opt })]));
    });
    dom.body.appendChild(box);
  }
  function renderListen(ex) {
    var ok = speak(ex.speech.text, ex.speech.lang);
    dom.body.appendChild(el('button', {
      type: 'button', class: 'path-speak-btn',
      on: function () { speak(ex.speech.text, ex.speech.lang); }
    }, '🔊 点击朗读（可反复听）'));
    if (!ok) {
      dom.body.appendChild(el('p', {
        class: 'path-speak-fallback',
        text: '当前设备不支持语音合成，已显示目标语文字供降级作答：' + ex.speech.text
      }));
    }
  }
  function renderMatch(ex) {
    var L = state.lesson;
    var left = shuffle(ex.pairs, ex.id + ':L');
    var right = shuffle(ex.pairs, ex.id + ':R');
    var grid = el('div', { class: 'path-match-grid' });
    var colL = el('div', { class: 'path-match-col' });
    var colR = el('div', { class: 'path-match-col' });
    left.forEach(function (p, i) {
      var matchedRight = '';
      Object.keys(L.pairs).forEach(function (k) { if (L.pairs[k] === p.left) matchedRight = k; });
      var stateCls = matchedRight ? (matchedRight === p.right ? ' ok' : ' bad')
        : (L.pairDone ? ' bad' : (L.pairSel === p.left ? ' sel' : ''));
      colL.appendChild(el('button', {
        type: 'button', class: 'path-match-item' + stateCls,
        disabled: L.answered,
        on: function () {
          if (L.answered || L.pairs[p.right]) return;
          var used = Object.keys(L.pairs).some(function (k) { return L.pairs[k] === p.left; });
          if (!used) { L.pairSel = p.left; renderLesson(); }
        }
      }, p.left));
    });
    right.forEach(function (p, i) {
      var matched = L.pairs[p.right];
      var stateCls = matched ? (matched === p.left ? ' ok' : ' bad') : '';
      colR.appendChild(el('button', {
        type: 'button', class: 'path-match-item' + stateCls,
        disabled: L.answered,
        on: function () {
          if (L.answered || !L.pairSel || matched) return;
          L.pairs[p.right] = L.pairSel;
          L.pairSel = '';
          var all = ex.pairs.every(function (x) { return !!L.pairs[x.right]; });
          if (all) {
            L.pairDone = true;
            var okCount = ex.pairs.filter(function (x) { return L.pairs[x.right] === x.left; }).length;
            judgeChoice(okCount === ex.pairs.length, ex, '配对正确 ' + okCount + ' / ' + ex.pairs.length + ' 组');
          } else renderLesson();
        }
      }, p.word || p.right));
    });
    grid.appendChild(colL);
    grid.appendChild(colR);
    dom.body.appendChild(grid);
    dom.body.appendChild(el('p', { class: 'path-speak-fallback', text: '先点左侧中文，再点右侧对应词形；不计时、不记分。' }));
  }
  function renderOrder(ex) {
    var L = state.lesson;
    var slot = el('div', { class: 'path-order-slot' });
    L.chosen.forEach(function (tok, idx) {
      slot.appendChild(el('button', {
        type: 'button', class: 'path-chip', disabled: L.answered,
        on: function () { L.chosen.splice(idx, 1); renderLesson(); }
      }, tok));
    });
    dom.body.appendChild(slot);
    var chips = el('div', { class: 'path-order-chips' });
    var used = Object.create(null);
    L.chosen.forEach(function (t) { used[t] = (used[t] || 0) + 1; });
    var pool = [];
    ex.tokens.forEach(function (t) {
      var key = t;
      var count = used[key] || 0;
      if (count > 0) { used[key] = count - 1; return; }
      pool.push(t);
    });
    pool.forEach(function (tok) {
      chips.appendChild(el('button', {
        type: 'button', class: 'path-chip', disabled: L.answered,
        on: function () { L.chosen.push(tok); renderLesson(); }
      }, tok));
    });
    dom.body.appendChild(chips);
  }
  function renderSelfcheck(ex) {
    var L = state.lesson;
    if (L.answered) {
      dom.body.appendChild(el('div', { class: 'path-feedback ' + (L.ok ? 'ok' : 'no') }, [
        el('p', { class: 'path-feedback-title ' + (L.ok ? 'ok' : 'no'), text: '自评：' + (L.ok ? '我答对了' : '还需巩固') }),
        el('p', { text: '参考答案：' + ex.answer }),
        el('ul', { class: 'path-analysis' }, ex.analysis.map(function (a) { return el('li', { text: a }); }))
      ]));
      return;
    }
    dom.body.appendChild(el('button', {
      type: 'button', class: 'path-explain-btn',
      on: function () { L.hintLevel = Math.max(L.hintLevel, 1); renderLesson(); }
    }, '查看思路提示'));
    if (L.hintLevel >= 1) {
      dom.body.appendChild(el('div', { class: 'path-hint-box', text: '思路提示：' + ex.hint }));
      dom.body.appendChild(el('button', {
        type: 'button', class: 'path-explain-btn',
        on: function () { L.showAnalysis = true; renderLesson(); }
      }, '查看参考答案与解析'));
    }
    if (L.showAnalysis) {
      dom.body.appendChild(el('div', { class: 'path-feedback' }, [
        el('p', { class: 'path-feedback-title', text: '参考答案：' + ex.answer }),
        el('ul', { class: 'path-analysis' }, ex.analysis.map(function (a) { return el('li', { text: a }); }))
      ]));
      dom.body.appendChild(el('div', { class: 'path-explain-actions' }, [
        el('button', {
          type: 'button', class: 'path-primary',
          on: function () { judgeChoice(true, ex, '已自评：我答对了'); }
        }, '我答对了'),
        el('button', {
          type: 'button', class: 'path-ghost',
          on: function () { judgeChoice(false, ex, '已自评：还需巩固，已进入错题回炉'); }
        }, '还需巩固')
      ]));
    }
  }
  function renderActionFoot(ex) {
    var L = state.lesson;
    dom.foot.appendChild(el('span', { class: 'path-draft-note', text: '本库原创 · AI 草稿待人工校对 · 无计时与记分' }));
    if (ex.type === 'order') {
      dom.foot.appendChild(el('button', {
        type: 'button', class: 'path-primary',
        disabled: L.chosen.length < ex.tokens.length,
        on: function () { judgeChoice(norm(L.chosen.join('')) === norm(ex.target), ex); }
      }, '核对语序'));
    } else if (ex.type === 'match') {
      dom.foot.appendChild(el('button', {
        type: 'button', class: 'path-ghost',
        on: function () { L.pairs = Object.create(null); L.pairSel = ''; renderLesson(); }
      }, '重新配对'));
    }
  }
  function judgeChoice(ok, ex, customTitle) {
    var L = state.lesson;
    if (L.answered) return;
    L.answered = true;
    L.ok = !!ok;
    if (ok) L.rightCount += 1;
    else {
      L.wrongCount += 1;
      addWrong(ex.id);
    }
    L.feedbackTitle = customTitle || '';
    dom.barFill.style.width = ((L.idx + 1) * 100 / L.ids.length) + '%';
    renderLesson();
  }
  function renderFeedback(ex) {
    clear(dom.foot);
    var L = state.lesson;
    var box = el('div', { class: 'path-feedback ' + (L.ok ? 'ok' : 'no') });
    box.appendChild(el('p', {
      class: 'path-feedback-title ' + (L.ok ? 'ok' : 'no'),
      text: L.feedbackTitle || (L.ok ? '答对了，继续下一关步骤' : '这一题还需巩固，下面可以展开解析')
    }));

    if (ex.type === 'selfcheck') { appendNextFoot(); return; }
    if (L.hintLevel >= 1) box.appendChild(el('div', { class: 'path-hint-box', text: '思路提示：' + ex.hint }));
    if (L.hintLevel >= 2 && ex.analysis.length) {
      box.appendChild(el('div', { class: 'path-hint-box', text: '关键点：' + ex.analysis[0] }));
    }
    if (L.showAnalysis) {
      box.appendChild(el('ul', { class: 'path-analysis' }, ex.analysis.map(function (a) { return el('li', { text: a }); })));
    }
    if (ex.type === 'order' && !L.ok) {
      box.appendChild(el('div', { class: 'path-hint-box', text: '正确语序：' + ex.target }));
    }
    var actions = el('div', { class: 'path-explain-actions' });
    if (L.hintLevel < 2) {
      actions.appendChild(el('button', {
        type: 'button', class: 'path-explain-btn',
        on: function () { L.hintLevel += 1; renderLesson(); }
      }, L.hintLevel === 0 ? '给我一点提示（1/2）' : '再给关键点（2/2）'));
    }
    actions.appendChild(el('button', {
      type: 'button', class: 'path-explain-btn',
      on: function () { L.showAnalysis = !L.showAnalysis; renderLesson(); }
    }, L.showAnalysis ? '收起完整解析' : '解释我的答案'));
    if (ex.link && ex.topicName) {
      actions.appendChild(el('a', {
        class: 'path-explain-btn', href: ex.link, 'data-no-subject': 'true',
        style: 'display:inline-flex;align-items:center;text-decoration:none',
        text: '回看「' + ex.topicName + '」→'
      }));
    }
    if (ex.type === 'match') {
      actions.appendChild(el('button', {
        type: 'button', class: 'path-explain-btn',
        on: function () {
          L.answered = false; L.ok = false; L.hintLevel = 0; L.showAnalysis = false;
          L.pairs = Object.create(null); L.pairSel = ''; L.pairDone = false;
          renderLesson();
        }
      }, '重新配对'));
    }
    box.appendChild(actions);
    dom.body.appendChild(box);
    appendNextFoot(ex);
  }
  function appendNextFoot(ex) {
    var L = state.lesson;
    dom.foot.appendChild(el('span', { class: 'path-draft-note', text: (ex && ex.sourceKind) || '本库原创' }));
    dom.foot.appendChild(el('button', {
      type: 'button', class: 'path-primary',
      on: function () {
        if (L.idx + 1 >= L.ids.length) finishLesson();
        else { L.idx += 1; L.answered = false; L.ok = false; L.hintLevel = 0; L.showAnalysis = false;
          L.selected = -1; L.pairs = Object.create(null); L.pairSel = ''; L.pairDone = false;
          L.chosen = []; L.orderDone = false; renderLesson(); }
      }
    }, L.idx + 1 >= L.ids.length ? '完成本关' : '下一题 →'));
  }
  function finishLesson() {
    var L = state.lesson;
    L.summary = true;
    if (L.nodeId && !L.isPractice) state.completed[L.nodeId] = true;
    renderLesson();
  }
  function renderSummary() {
    var L = state.lesson;
    dom.step.textContent = '本关完成';
    dom.barFill.style.width = '100%';
    clear(dom.body);
    clear(dom.foot);
    dom.body.appendChild(el('div', { class: 'path-summary' }, [
      el('div', { class: 'path-summary-icon', text: '✓' }),
      el('h2', { text: L.title + ' · 完成' }),
      el('p', { text: '本关共 ' + L.ids.length + ' 小题；完成 ' + L.rightCount
        + ' 题，待巩固 ' + L.wrongCount + ' 题。不计时、不记分、不排名，成绩不保存。' }),
      el('div', { class: 'path-summary-actions' }, [
        el('button', { type: 'button', class: 'path-primary', on: closeLesson }, '返回路径'),
        el('button', {
          type: 'button', class: 'path-ghost',
          on: function () { openLesson(L.title, L.ids, { isPractice: true }); }
        }, '再练一次'),
        el('a', {
          class: 'path-ghost', href: assistantHref(), 'data-no-subject': 'true',
          style: 'display:inline-flex;align-items:center;text-decoration:none',
          text: '去 AI 小助手专项'
        })
      ])
    ]));
  }
  function assistantHref() {
    var t = track();
    return t.group === 'language'
      ? 'assistant.html?mode=lang&lang=' + encodeURIComponent(t.id.replace('lang-', ''))
      : 'assistant.html?subject=' + encodeURIComponent(t.id.replace('k12-', ''));
  }

  /* ---------------- 练习中心 ---------------- */
  function openPractice(kind) {
    var t = track();
    if (kind === 'wrong') {
      if (!state.wrong.length) return;
      openLesson('错题回炉 · 本次待巩固', state.wrong.slice(0, 10), { isPractice: true });
      return;
    }
    var ids = [];
    if (t.group === 'language') {
      t.units.forEach(function (u) {
        u.nodes.forEach(function (n) {
          n.exerciseIds.forEach(function (eid) {
            var ex = state.exercises[eid];
            if (ex && ex.type === kind) ids.push(eid);
          });
        });
      });
      ids = shuffle(ids, t.id + ':' + kind).slice(0, 5);
    } else {
      t.units.forEach(function (u) {
        u.nodes.forEach(function (n) {
          n.exerciseIds.forEach(function (eid) {
            var ex = state.exercises[eid];
            if (ex && (kind === 'match' ? ex.type === 'judge' : ex.type === 'choice')) ids.push(eid);
          });
        });
      });
      ids = shuffle(ids, t.id + ':' + kind).slice(0, 5);
    }
    if (ids.length) openLesson(kind === 'match' ? '配对与辨析专项' : '听音与选择题专项', ids, { isPractice: true });
  }

  /* ---------------- 初始化 ---------------- */
  function init() {
    dom = {
      trackList: document.getElementById('path-track-list'),
      pickerHint: document.getElementById('path-picker-hint'),
      trackHead: document.getElementById('path-track-head'),
      progress: document.getElementById('path-progress'),
      units: document.getElementById('path-units'),
      guide: document.getElementById('path-guide'),
      wrongCount: document.getElementById('path-wrong-count'),
      hubWrong: document.getElementById('path-hub-wrong'),
      overlay: document.getElementById('path-overlay'),
      body: document.getElementById('path-lesson-body'),
      foot: document.getElementById('path-lesson-foot'),
      barFill: document.getElementById('path-lesson-bar-fill'),
      step: document.getElementById('path-lesson-step')
    };
    try {
      state.speechOk = typeof window.speechSynthesis !== 'undefined'
        && typeof window.SpeechSynthesisUtterance === 'function';
    } catch (e) { state.speechOk = false; }

    document.querySelectorAll('.path-group-tab').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.group = btn.getAttribute('data-group');
        var first = state.data.tracks.filter(function (t) { return t.group === state.group; })[0];
        if (first) selectTrack(first.id);
      });
    });
    dom.hubWrong.addEventListener('click', function () { openPractice('wrong'); });
    document.getElementById('path-hub-match').addEventListener('click', function () { openPractice('match'); });
    document.getElementById('path-hub-listen').addEventListener('click', function () { openPractice('listen'); });
    document.getElementById('path-lesson-close').addEventListener('click', closeLesson);

    fetch(DATA_URL).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(function (data) {
      state.data = data;
      state.exercises = data.exercises;
      var params = new URLSearchParams(location.search);
      var want = params.get('track');
      var t = want && data.tracks.filter(function (x) { return x.id === want; })[0];
      if (!t) t = data.tracks.filter(function (x) { return x.group === 'k12'; })[0];
      state.group = t.group;
      state.trackId = t.id;
      document.querySelectorAll('.path-group-tab').forEach(function (b) {
        var on = b.getAttribute('data-group') === state.group;
        b.classList.toggle('on', on);
        b.setAttribute('aria-selected', on ? 'true' : 'false');
      });
      renderTrackChips();
      renderTrack();
      updateHub();
      var nodeId = params.get('node');
      if (nodeId) startNode(nodeId);
    }).catch(function (err) {
      state.loadError = String(err);
      clear(dom.units);
      dom.units.appendChild(el('p', { class: 'path-card-empty', text: '路径数据加载失败：' + state.loadError }));
    });
  }

  window.CnmPathDebug = {
    state: state,
    track: track,
    openLesson: openLesson,
    startNode: startNode,
    selectTrack: selectTrack,
    renderTrack: renderTrack,
    closeLesson: closeLesson,
    judgeChoice: judgeChoice,
    finishLesson: finishLesson,
    openPractice: openPractice,
    addWrong: addWrong,
    currentExercise: currentExercise
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
