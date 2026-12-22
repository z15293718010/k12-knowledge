/* 小语种学习模块：纯静态离线规则引擎。
   数据来自 data/languages.json（本库原创 AI 草稿，非教材原文、非第三方词库）。
   朗读仅调用浏览器内置 SpeechSynthesis；作答与「还需巩固」只保存在本页内存 state，
   不写 localStorage / sessionStorage / Cookie / IndexedDB，不计时、不记分、不排名。 */
(function () {
  'use strict';

  var DATA_URL = 'data/languages.json';
  var SUBTOOLS = [
    { key: 'sentence', label: '场景句工坊' },
    { key: 'confusion', label: '易混词辨析' },
    { key: 'pronunciation', label: '发音拆解台' },
    { key: 'cognate', label: '词形联想桥' },
    { key: 'memory', label: '记忆巩固清单' },
    { key: 'trace', label: '错题反查' },
    { key: 'culture', label: '人文地图联动' },
    { key: 'assistant', label: 'AI 小助手专项' }
  ];

  var state = {
    data: null,
    langCode: 'ja',
    lessonId: 'L01',
    tab: 'lessons',
    subTool: 'sentence',
    flipped: false,
    cardIdx: 0,
    matchSeed: 11,
    matched: Object.create(null),
    listenSeed: 7,
    listenWordId: '',
    weak: Object.create(null),
    wrong: Object.create(null),
    speechOk: false,
    loadError: ''
  };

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
      var j = (hash(seed + ':' + i)) % (i + 1);
      var tmp = out[i]; out[i] = out[j]; out[j] = tmp;
    }
    return out;
  }
  function lang() {
    return state.data.languages.filter(function (l) { return l.code === state.langCode; })[0];
  }
  function lesson() {
    return state.data.lessons.filter(function (l) { return l.id === state.lessonId; })[0];
  }
  function wordsOf(lid) {
    return state.data.words.filter(function (w) {
      return w.langCode === state.langCode && w.lessonId === lid;
    });
  }
  function allLangWords() {
    return state.data.words.filter(function (w) { return w.langCode === state.langCode; });
  }
  function wordOf(id) {
    return state.data.words.filter(function (w) { return w.id === id; })[0] || null;
  }
  function res() { return state.data.resources[state.langCode] || {}; }
  function assistantHref() {
    return 'assistant.html?mode=lang&lang=' + encodeURIComponent(state.langCode) +
      '&lesson=' + encodeURIComponent(state.lessonId);
  }
  function speak(text, code) {
    if (!state.speechOk) return false;
    try {
      window.speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(text);
      u.lang = (code || lang()).speechLang;
      u.rate = 0.85;
      window.speechSynthesis.speak(u);
      return true;
    } catch (e) { return false; }
  }
  function markWeak(word, on) {
    if (on) state.weak[word.id] = word;
    else delete state.weak[word.id];
    renderWeak();
    if (state.tab === 'words' || state.tab === 'tools') renderPanel();
  }
  function markWrong(word) {
    state.wrong[word.id] = (state.wrong[word.id] || 0) + 1;
    markWeak(word, true);
  }
  function toast(msg) {
    var node = document.getElementById('lng-toast');
    if (!node) {
      node = el('div', { id: 'lng-toast', role: 'status', 'aria-live': 'polite',
        style: 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:99;' +
          'padding:10px 18px;border-radius:8px;background:#1F2937;color:#fff;font-size:.86rem;box-shadow:0 4px 16px rgba(0,0,0,.2)' });
      document.body.appendChild(node);
    }
    node.textContent = msg;
    node.hidden = false;
    clearTimeout(node._timer);
    node._timer = setTimeout(function () { node.hidden = true; }, 2600);
  }
  function speakBtn(word) {
    return el('button', {
      type: 'button', class: 'lng-btn lng-btn-sm',
      title: state.speechOk ? '朗读「' + word.word + '」' : '当前浏览器无内置语音合成，请使用读音提示',
      on: function () {
        if (!speak(word.word)) toast('当前浏览器不支持语音合成，请按读音提示跟读');
      }
    }, state.speechOk ? '朗读' : '无语音');
  }
  function weakBtn(word) {
    var on = !!state.weak[word.id];
    return el('button', {
      type: 'button', class: 'lng-btn lng-btn-sm' + (on ? ' lng-btn-ghost' : ''),
      on: function () { markWeak(word, !on); }
    }, on ? '★ 需巩固' : '☆ 标记巩固');
  }

  /* ---------------- 渲染：语种与侧栏 ---------------- */
  function renderPicker() {
    var grid = document.getElementById('lng-grid');
    clear(grid);
    grid.removeAttribute('aria-busy');
    state.data.languages.forEach(function (l) {
      var count = state.data.words.filter(function (w) { return w.langCode === l.code; }).length;
      grid.appendChild(el('button', {
        type: 'button',
        class: 'lng-lang' + (l.code === state.langCode ? ' on' : ''),
        'aria-pressed': l.code === state.langCode ? 'true' : 'false',
        on: function () { selectLang(l.code); }
      }, [
        el('span', { class: 'lng-lang-top' }, [
          el('span', { class: 'lng-lang-name', text: l.name }),
          el('span', { class: 'lng-lang-code', text: l.code })
        ]),
        el('span', { class: 'lng-lang-native', text: l.nativeName }),
        el('span', { class: 'lng-lang-meta', text: l.region + ' · ' + count + ' 词 · ' + l.script })
      ]));
    });
    document.getElementById('lng-picker-hint').textContent =
      state.data.counts.languages + ' 个语种 · ' + state.data.counts.lessons + ' 个主题课 · ' +
      state.data.counts.words + ' 个原创词条 · ' + state.data.counts.assistantItems + ' 道助手练习';
  }
  function renderCurrent() {
    var box = document.getElementById('lng-current');
    clear(box);
    var l = lang(), les = lesson();
    box.appendChild(el('strong', { text: l.name + ' · ' + les.title }));
    box.appendChild(el('span', { text: l.nativeName + ' ｜ ' + l.script + ' ｜ 本课 ' + wordsOf(les.id).length + ' 词' }));
  }
  function renderWeak() {
    var ids = Object.keys(state.weak);
    document.getElementById('lng-weak-count').textContent = String(ids.length);
    document.getElementById('lng-weak-actions').hidden = ids.length === 0;
    var list = document.getElementById('lng-weak-list');
    clear(list);
    if (!ids.length) {
      list.appendChild(el('p', { class: 'lng-mini', text: '还没有标记。在词表、闪卡或小测中可随时加入。' }));
    }
    ids.forEach(function (id) {
      var w = wordOf(id);
      if (!w) return;
      list.appendChild(el('div', { class: 'lng-weak-item' }, [
        el('span', { text: w.word + ' · ' + w.zh + '（' + w.langName + '）' }),
        el('button', { type: 'button', title: '移除', 'aria-label': '移除 ' + w.word,
          on: function () { markWeak(w, false); } }, '×')
      ]));
    });
    var link = document.getElementById('lng-ask-assistant');
    if (link) link.setAttribute('href', assistantHref());
  }
  function renderToolMini() {
    var list = document.getElementById('lng-tool-mini');
    clear(list);
    state.data.tools.filter(function (t) { return t.ai; }).forEach(function (t) {
      list.appendChild(el('li', {}, [
        el('b', { text: t.icon }),
        el('span', { text: t.name })
      ]));
    });
  }
  function setTab(tab) {
    state.tab = tab;
    document.querySelectorAll('.lng-tab').forEach(function (btn) {
      var on = btn.getAttribute('data-tab') === tab;
      btn.classList.toggle('on', on);
      btn.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    renderPanel();
  }
  function selectLang(code) {
    if (!state.data) return;
    state.langCode = code;
    state.lessonId = 'L01';
    state.flipped = false;
    state.cardIdx = 0;
    state.matched = Object.create(null);
    state.matchSeed += 1;
    state.listenSeed += 1;
    renderPicker();
    renderCurrent();
    renderWeak();
    renderPanel();
  }
  function selectLesson(lid) {
    state.lessonId = lid;
    state.flipped = false;
    state.cardIdx = 0;
    state.matched = Object.create(null);
    state.matchSeed += 1;
    state.listenSeed += 1;
    renderCurrent();
    renderPanel();
  }

  /* ---------------- 面板：课程 / 词表 ---------------- */
  function panelHead(title, sub) {
    return el('div', { class: 'lng-panel-head' }, [
      el('h2', { text: title }),
      el('span', { class: 'lng-sub', text: sub })
    ]);
  }
  function renderLessons() {
    var p = document.getElementById('lng-panel');
    clear(p);
    p.appendChild(panelHead(lang().name + ' · 10 个主题短课', '每课 6 词，零基础按主题渐进；点击课程进入词表'));
    p.appendChild(el('p', { class: 'lng-hint', text: '课程主题参考常见生活场景，全部词条为本库原创整理（ai_draft），也可在「AI 小工具箱」中调用场景句、辨析与联想工具。' }));
    var grid = el('div', { class: 'lng-lessons' });
    state.data.lessons.forEach(function (les) {
      grid.appendChild(el('button', {
        type: 'button', class: 'lng-lesson' + (les.id === state.lessonId ? ' on' : ''),
        on: function () { selectLesson(les.id); setTab('words'); }
      }, [
        el('span', { class: 'lng-lesson-id', text: les.id + ' · ' + wordsOf(les.id).length + ' 词' }),
        el('span', { class: 'lng-lesson-title', text: les.title }),
        el('span', { class: 'lng-lesson-desc', text: les.desc })
      ]));
    });
    p.appendChild(grid);
  }
  function renderWords() {
    var p = document.getElementById('lng-panel');
    clear(p);
    var les = lesson();
    p.appendChild(panelHead(les.title, lang().name + ' · ' + les.desc));
    p.appendChild(el('p', { class: 'lng-hint', text: '读音为辅助转写，不替代目标语标准发音；点击「朗读」使用浏览器内置语音合成，不做语音评分。' }));
    var list = el('div', { class: 'lng-wordlist' });
    wordsOf(les.id).forEach(function (w, i) {
      list.appendChild(el('div', { class: 'lng-word' + (state.weak[w.id] ? ' is-weak' : '') }, [
        el('div', { class: 'lng-word-idx', text: String(i + 1).padStart(2, '0') }),
        el('div', { class: 'lng-word-body' }, [
          el('div', { class: 'lng-word-line' }, [
            el('span', { class: 'lng-word-form', text: w.word }),
            el('span', { class: 'lng-word-zh', text: w.zh }),
            el('span', { class: 'lng-word-pron', text: w.pron }),
            el('span', { class: 'lng-word-pos', text: w.pos })
          ]),
          el('p', { class: 'lng-word-note', text: w.note })
        ]),
        el('div', { class: 'lng-word-ops' }, [speakBtn(w), weakBtn(w)])
      ]));
    });
    p.appendChild(list);
  }

  /* ---------------- 面板：闪卡 ---------------- */
  function renderCards() {
    var p = document.getElementById('lng-panel');
    clear(p);
    var list = wordsOf(state.lessonId);
    if (state.cardIdx >= list.length) state.cardIdx = 0;
    var w = list[state.cardIdx];
    p.appendChild(panelHead('翻转闪卡 · ' + lesson().title, lang().name + ' ↔ 中文'));
    p.appendChild(el('p', { class: 'lng-hint', text: '先想再说，点击卡片翻面；自评只影响本页内存里的「还需巩固」清单。' }));
    var wrap = el('div', { class: 'lng-flash-wrap' });
    var front = !state.flipped;
    wrap.appendChild(el('div', {
      class: 'lng-flash', role: 'button', tabindex: '0',
      on: function () { state.flipped = !state.flipped; renderPanel(); },
      onkeydown: function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); state.flipped = !state.flipped; renderPanel(); }
      }
    }, front ? [
      el('span', { class: 'lng-flash-label', text: '中文释义 · 点击翻面' }),
      el('div', { class: 'lng-flash-main', text: w.zh }),
      el('div', { class: 'lng-flash-sub', text: w.pos + ' · ' + lesson().title })
    ] : [
      el('span', { class: 'lng-flash-label', text: lang().name + ' · 点击翻面' }),
      el('div', { class: 'lng-flash-main', text: w.word }),
      el('div', { class: 'lng-flash-pron', text: w.pron }),
      el('div', { class: 'lng-flash-sub', text: w.zh }),
      el('div', { class: 'lng-flash-note', text: w.note })
    ]));
    wrap.appendChild(el('div', { class: 'lng-flash-progress', text: '第 ' + (state.cardIdx + 1) + ' / ' + list.length + ' 张' }));
    wrap.appendChild(el('div', { class: 'lng-flash-ops' }, [
      el('button', { type: 'button', class: 'lng-btn', on: function () {
        state.cardIdx = (state.cardIdx - 1 + list.length) % list.length; state.flipped = false; renderPanel();
      } }, '上一张'),
      speakBtn(w),
      el('button', { type: 'button', class: 'lng-btn lng-btn-ghost', on: function () {
        markWeak(w, true); state.cardIdx = (state.cardIdx + 1) % list.length; state.flipped = false; renderPanel();
      } }, '还需巩固 →'),
      el('button', { type: 'button', class: 'lng-btn', on: function () {
        markWeak(w, false); state.cardIdx = (state.cardIdx + 1) % list.length; state.flipped = false; renderPanel();
      } }, '记住了 →'),
      el('button', { type: 'button', class: 'lng-btn', on: function () {
        state.cardIdx = (state.cardIdx + 1) % list.length; state.flipped = false; renderPanel();
      } }, '下一张')
    ]));
    p.appendChild(wrap);
  }

  /* ---------------- 面板：配对 ---------------- */
  function renderMatch() {
    var p = document.getElementById('lng-panel');
    clear(p);
    var list = shuffle(wordsOf(state.lessonId), 'm' + state.matchSeed).slice(0, 4);
    p.appendChild(panelHead('词义配对 · ' + lesson().title, '点左侧中文，再点右侧' + lang().name));
    p.appendChild(el('p', { class: 'lng-hint', text: '即时核对，不计时、不记分、不排名；答错自动加入巩固清单并可在「错题反查」中定位。' }));
    var cols = el('div', { class: 'lng-match-cols' });
    var left = el('div', { class: 'lng-match-col' }, [el('h3', { text: '中文' })]);
    var right = el('div', { class: 'lng-match-col' }, [el('h3', { text: lang().name })]);
    var selId = '', feedback = el('div', { class: 'lng-feedback', text: '请选择一张中文卡。' });
    var leftBtns = Object.create(null), rightBtns = Object.create(null);
    function check(pairId) {
      if (!selId) {
        feedback.className = 'lng-feedback';
        feedback.textContent = '先点一张中文卡。';
        return;
      }
      if (selId === pairId) {
        state.matched[pairId] = true;
        leftBtns[selId].className = 'lng-choice ok';
        rightBtns[pairId].className = 'lng-choice ok';
        feedback.className = 'lng-feedback ok';
        feedback.textContent = '配对正确：' + wordOf(pairId).word + ' · ' + wordOf(pairId).zh;
        selId = '';
        if (Object.keys(state.matched).length >= 4) {
          feedback.textContent += ' ｜ 本组已完成，可点「换一组」继续。';
        }
      } else {
        markWrong(wordOf(pairId));
        leftBtns[selId].className = 'lng-choice no';
        rightBtns[pairId].className = 'lng-choice no';
        feedback.className = 'lng-feedback no';
        feedback.textContent = '不匹配，已加入「还需巩固」。再试一次。';
        selId = '';
        setTimeout(function () {
          list.forEach(function (w) {
            if (!state.matched[w.id]) {
              leftBtns[w.id].className = 'lng-choice';
              rightBtns[w.id].className = 'lng-choice';
            }
          });
        }, 900);
      }
      renderWeak();
    }
    shuffle(list, 'l' + state.matchSeed).forEach(function (w) {
      leftBtns[w.id] = el('button', {
        type: 'button', class: 'lng-choice' + (state.matched[w.id] ? ' ok' : ''),
        disabled: !!state.matched[w.id],
        on: function () {
          Object.keys(leftBtns).forEach(function (id) { if (id !== w.id && !state.matched[id]) leftBtns[id].className = 'lng-choice'; });
          selId = w.id;
          leftBtns[w.id].className = 'lng-choice sel';
          feedback.className = 'lng-feedback';
          feedback.textContent = '已选「' + w.zh + '」，请点对应' + lang().name + '。';
        }
      }, [w.zh, el('small', { text: w.pos })]);
      left.appendChild(leftBtns[w.id]);
    });
    shuffle(list, 'r' + state.matchSeed).forEach(function (w) {
      rightBtns[w.id] = el('button', {
        type: 'button', class: 'lng-choice' + (state.matched[w.id] ? ' ok' : ''),
        disabled: !!state.matched[w.id],
        on: function () { check(w.id); }
      }, [w.word, el('small', { text: w.pron })]);
      right.appendChild(rightBtns[w.id]);
    });
    cols.appendChild(left); cols.appendChild(right);
    p.appendChild(cols);
    p.appendChild(feedback);
    p.appendChild(el('div', { class: 'lng-slot-row' }, [
      el('button', { type: 'button', class: 'lng-btn', on: function () {
        state.matched = Object.create(null); state.matchSeed += 1; renderPanel();
      } }, '换一组')
    ]));
  }

  /* ---------------- 面板：听音辨词 ---------------- */
  function renderListen() {
    var p = document.getElementById('lng-panel');
    clear(p);
    var pool = wordsOf(state.lessonId);
    var target = pool[state.listenSeed % pool.length];
    state.listenWordId = target.id;
    var opts = shuffle(pool, 'a' + state.listenSeed).slice(0, 4);
    p.appendChild(panelHead('听音辨词 · ' + lesson().title, '点朗读后辨认词义'));
    p.appendChild(el('p', { class: 'lng-hint', text: '仅靠浏览器朗读与读音提示练习；无语音引擎时自动降级为「看读音选词」。不计时、不记分。' }));
    var head = el('div', { class: 'lng-listen-head' }, [
      el('button', { type: 'button', class: 'lng-btn lng-btn-primary', on: function () {
        if (!speak(target.word)) toast('当前浏览器不支持语音合成，请按读音提示作答');
      } }, state.speechOk ? '▶ 朗读本题' : '▶ 显示读音提示'),
      el('span', { class: 'lng-sub', text: state.speechOk ? '听发音，选出对应中文' : '读音提示：' + target.pron })
    ]);
    p.appendChild(head);
    var grid = el('div', { class: 'lng-listen-options' });
    var fb = el('div', { class: 'lng-feedback', text: '选出对应中文释义。' });
    opts.forEach(function (w) {
      grid.appendChild(el('button', { type: 'button', class: 'lng-choice', on: function (e) {
        var btn = e.currentTarget;
        if (w.id === target.id) {
          btn.className = 'lng-choice ok';
          fb.className = 'lng-feedback ok';
          fb.textContent = '正确：' + target.word + '（' + target.pron + '）＝ ' + target.zh + '。' + target.note;
          markWeak(target, false);
        } else {
          btn.className = 'lng-choice no';
          fb.className = 'lng-feedback no';
          fb.textContent = '再听听：' + target.word + '（' + target.pron + '）的意思是「' + target.zh + '」，已加入巩固清单。';
          markWrong(target);
        }
        Array.from(grid.children).forEach(function (c) { c.disabled = true; });
      } }, [w.zh, el('small', { text: w.pos })]));
    });
    p.appendChild(grid);
    p.appendChild(fb);
    p.appendChild(el('div', { class: 'lng-slot-row' }, [
      el('button', { type: 'button', class: 'lng-btn', on: function () { state.listenSeed += 1; renderPanel(); } }, '下一题')
    ]));
  }

  /* ---------------- 面板：AI 小工具箱 ---------------- */
  function renderTools() {
    var p = document.getElementById('lng-panel');
    clear(p);
    p.appendChild(panelHead(lang().name + ' · AI 小工具箱', '全部离线规则生成 · 非联网大模型 · 内容标 ai_draft'));
    var tabs = el('div', { class: 'lng-subtabs', role: 'tablist' });
    SUBTOOLS.forEach(function (t) {
      tabs.appendChild(el('button', {
        type: 'button', class: 'lng-subtab' + (state.subTool === t.key ? ' on' : ''),
        on: function () { state.subTool = t.key; renderPanel(); }
      }, t.label));
    });
    p.appendChild(tabs);
    var box = el('div');
    if (state.subTool === 'sentence') renderSentence(box);
    else if (state.subTool === 'confusion') renderConfusion(box);
    else if (state.subTool === 'pronunciation') renderPronunciation(box);
    else if (state.subTool === 'cognate') renderCognate(box);
    else if (state.subTool === 'memory') renderMemory(box);
    else if (state.subTool === 'trace') renderTrace(box);
    else if (state.subTool === 'culture') renderCulture(box);
    else renderAssistantTool(box);
    p.appendChild(box);
  }
  function renderSentence(box) {
    box.appendChild(el('p', { class: 'lng-hint', text: '按真实场景给出可套用句型与逐词对照；可用下方本课词表替换示范词，组合出自己的句子（规则替换，非联网生成）。' }));
    (res().sentences || []).forEach(function (s) {
      var card = el('div', { class: 'lng-dialog' }, [
        el('div', { class: 'lng-dialog-scene', text: s.scene + ' ｜ 中文：' + s.zh }),
        el('div', { class: 'lng-dialog-pattern', text: s.pattern }),
        el('div', { class: 'lng-dialog-gloss', text: '逐词对照：' + s.gloss }),
        el('div', { class: 'lng-dialog-gloss', text: '用法：' + s.note })
      ]);
      var slot = el('div', { class: 'lng-slot-row' });
      var list = wordsOf(state.lessonId);
      slot.appendChild(el('span', { class: 'lng-mini', text: '把本课词填入情景句（规则替换示例）：' }));
      list.slice(0, 3).forEach(function (w) {
        slot.appendChild(el('button', {
          type: 'button', class: 'lng-btn lng-btn-sm',
          on: function () {
            card.appendChild(el('div', { class: 'lng-dialog-gloss',
              text: '替换练习 → 「' + w.word + '」＝ ' + w.zh + '（' + w.pron + '）；试着把它放进「' + s.pattern + '」对应的位置。' }));
            speak(w.word);
          }
        }, w.word + '（' + w.zh + '）'));
      });
      card.appendChild(slot);
      box.appendChild(card);
    });
  }
  function renderConfusion(box) {
    box.appendChild(el('p', { class: 'lng-hint', text: '按语种归纳最易混淆的助词、冠词、称谓、敬语与声调，逐组给出「错在哪 / 该怎么用」。' }));
    (res().confusions || []).forEach(function (c) {
      box.appendChild(el('div', { class: 'lng-confusion' }, [
        el('h3', { text: c.title }),
        el('dl', {}, [
          el('dt', { text: '易混对象' }), el('dd', { text: c.a + '  ↔  ' + c.b }),
          el('dt', { text: '常见错法' }), el('dd', { text: c.wrong }),
          el('dt', { text: '错因分析' }), el('dd', { text: c.whyWrong }),
          el('dt', { text: '正确用法' }), el('dd', { text: c.right })
        ])
      ]));
    });
    box.appendChild(el('div', { class: 'lng-slot-row' }, [
      el('a', { class: 'lng-btn lng-btn-ghost', href: assistantHref(), 'data-no-subject': 'true',
        text: '到 AI 小助手练本语种易混与词义 →' })
    ]));
  }
  function renderPronunciation(box) {
    box.appendChild(el('p', { class: 'lng-hint', text: '先读音系要点，再逐词跟读；本工具只做辅助跟读，不做语音识别或打分。' }));
    var ul = el('ul', { class: 'lng-list-clean' });
    (res().pronunciation || []).forEach(function (t) { ul.appendChild(el('li', { text: t })); });
    box.appendChild(el('div', { class: 'lng-info-card' }, [el('h3', { text: lang().name + ' 发音要点' }), ul]));
    var grid = el('div', { class: 'lng-card-grid' });
    grid.style.marginTop = '12px';
    wordsOf(state.lessonId).forEach(function (w) {
      grid.appendChild(el('div', { class: 'lng-info-card' }, [
        el('h3', { text: w.word + '  [' + w.pron + ']' }),
        el('p', { text: w.zh + ' ｜ ' + w.note }),
        el('div', { class: 'lng-slot-row' }, [speakBtn(w)])
      ]));
    });
    box.appendChild(grid);
  }
  function renderCognate(box) {
    box.appendChild(el('p', { class: 'lng-hint', text: '借助汉字词、罗曼语族同源词与国际借词，把新语种挂到已会的语言上。' }));
    var ul = el('ul', { class: 'lng-list-clean' });
    (res().cognates || []).forEach(function (t) { ul.appendChild(el('li', { text: t })); });
    box.appendChild(el('div', { class: 'lng-info-card' }, [el('h3', { text: lang().name + ' 记忆挂钩' }), ul]));
    box.appendChild(el('div', { class: 'lng-info-card', style: 'margin-top:12px' }, [
      el('h3', { text: '与站内英语知识点联动' }),
      el('p', { text: '人教版英语学科目录已收录 798 个知识点，可对照同源词与借词复习；小语种词库独立于人教版 K12 正典，仅作拓展。' }),
      el('div', { class: 'lng-slot-row' }, [
        el('a', { class: 'lng-btn lng-btn-ghost', href: 'explore/?subject=english', 'data-no-subject': 'true',
          text: '浏览英语知识点 →' })
      ])
    ]));
  }
  function renderMemory(box) {
    var ids = Object.keys(state.weak);
    box.appendChild(el('p', { class: 'lng-hint', text: '汇总本页标记与配对/听音答错的词，生成一次复习；清单只在本次打开页面时存在，刷新即清空。' }));
    if (!ids.length) {
      box.appendChild(el('div', { class: 'lng-info-card' }, [
        el('h3', { text: '暂无待巩固词条' }),
        el('p', { text: '在词表、闪卡、配对或听音辨词中点击「还需巩固」即可加入。' })
      ]));
      return;
    }
    var grid = el('div', { class: 'lng-card-grid' });
    ids.forEach(function (id) {
      var w = wordOf(id);
      if (!w) return;
      grid.appendChild(el('div', { class: 'lng-info-card' }, [
        el('h3', { text: w.word + ' · ' + w.zh }),
        el('p', { text: w.pron + ' ｜ ' + w.lessonTitle + '（' + w.langName + '）' }),
        el('p', { text: w.note }),
        el('div', { class: 'lng-slot-row' }, [speakBtn(w), weakBtn(w)])
      ]));
    });
    box.appendChild(grid);
    box.appendChild(el('div', { class: 'lng-slot-row' }, [
      el('button', { type: 'button', class: 'lng-btn lng-btn-primary', on: function () {
        var first = wordOf(ids[0]);
        if (first) { state.langCode = first.langCode; state.lessonId = first.lessonId; }
        setTab('cards');
      } }, '用闪卡复习这些词'),
      el('a', { class: 'lng-btn lng-btn-ghost', href: assistantHref(), 'data-no-subject': 'true',
        text: '转交 AI 小助手出专项练习 →' })
    ]));
  }
  function renderTrace(box) {
    var ids = Object.keys(state.wrong);
    box.appendChild(el('p', { class: 'lng-hint', text: '从本次答错的词反查所属主题课、同课关联词与易混对照；不做跨会话记录，也不开展示分数。' }));
    if (!ids.length) {
      box.appendChild(el('div', { class: 'lng-info-card' }, [
        el('h3', { text: '本次还没有答错记录' }),
        el('p', { text: '去「词义配对」或「听音辨词」练一练，答错的词会自动出现在这里。' })
      ]));
      return;
    }
    ids.forEach(function (id) {
      var w = wordOf(id);
      if (!w) return;
      var peers = wordsOf(w.lessonId).filter(function (x) { return x.id !== w.id; }).slice(0, 3);
      box.appendChild(el('div', { class: 'lng-dialog' }, [
        el('div', { class: 'lng-dialog-scene', text: '错词反查 · ' + w.langName + ' · ' + w.lessonTitle + '（本次 ' + state.wrong[id] + ' 次）' }),
        el('div', { class: 'lng-dialog-pattern', text: w.word + ' ＝ ' + w.zh + '（' + w.pron + '）' }),
        el('div', { class: 'lng-dialog-gloss', text: '用法提醒：' + w.note }),
        el('div', { class: 'lng-dialog-gloss', text: '同课关联词：' + peers.map(function (x) { return x.word + '(' + x.zh + ')'; }).join('、') }),
        el('div', { class: 'lng-slot-row' }, [
          el('button', { type: 'button', class: 'lng-btn lng-btn-sm', on: function () {
            state.langCode = w.langCode; state.lessonId = w.lessonId;
            renderPicker(); renderCurrent(); setTab('words');
          } }, '回到本课词表'),
          el('button', { type: 'button', class: 'lng-btn lng-btn-sm', on: function () {
            state.subTool = 'confusion'; renderPanel();
          } }, '看本语种易混辨析'),
          el('a', { class: 'lng-btn lng-btn-sm', href: 'about.html', 'data-no-subject': 'true', text: '发现词条有误？去纠错' })
        ])
      ]));
    });
  }
  function renderCulture(box) {
    var l = lang();
    box.appendChild(el('p', { class: 'lng-hint', text: '把语言放回真实地理与文化场景：从语种跳到人文地图，查生活习惯、特色建筑、地貌与季风气候。' }));
    box.appendChild(el('div', { class: 'lng-info-card' }, [
      el('h3', { text: l.name + ' · ' + l.region }),
      el('p', { text: '人文地图联动关键词：' + (res().cultureKeywords || []).join(' / ') }),
      el('p', { text: '在人文地图中可按时期、图层与主题筛选，点地卡片可查看生活习惯、特色建筑、地貌与季风气候导读；地图底图仅接持证合规服务，未配置 Key 时降级为索引模式。' }),
      el('div', { class: 'lng-slot-row' }, [
        el('a', { class: 'lng-btn lng-btn-primary', href: 'atlas.html', 'data-no-subject': 'true', text: '打开世界人文地图 →' })
      ])
    ]));
  }
  function renderAssistantTool(box) {
    box.appendChild(el('p', { class: 'lng-hint', text: '小语种词条已编译进站内 AI 小助手的离线练习池，与 K12 正典共享「按难点出题 / 阶梯提示 / 专攻弱点」流程，但完全独立于人教版教材正典。' }));
    box.appendChild(el('div', { class: 'lng-card-grid' }, [
      el('div', { class: 'lng-info-card' }, [
        el('h3', { text: '已接入的练习与辨析卡' }),
        el('p', { text: state.data.counts.assistantItems + ' 道双向词义选择题（目标语↔中文），覆盖 ' +
          state.data.counts.languages + ' 个语种 ' + state.data.counts.lessons + ' 个主题课；另有 ' +
          state.data.counts.confusionCards + ' 张易混辨析卡。' })
      ]),
      el('div', { class: 'lng-info-card' }, [
        el('h3', { text: '助手里能做什么' }),
        el('p', { text: '选语种与主题 → 生成词义专项；三级阶梯提示（读音与词性 → 用法提醒 → 完整解析）；答错词进入内存弱点清单，一键再练。' })
      ])
    ]));
    box.appendChild(el('div', { class: 'lng-slot-row' }, [
      el('a', { class: 'lng-btn lng-btn-primary', href: assistantHref(), 'data-no-subject': 'true',
        text: '进入「' + lang().name + '专项」AI 小助手 →' })
    ]));
  }

  function renderPanel() {
    if (!state.data) return;
    if (state.tab === 'lessons') renderLessons();
    else if (state.tab === 'words') renderWords();
    else if (state.tab === 'cards') renderCards();
    else if (state.tab === 'match') renderMatch();
    else if (state.tab === 'listen') renderListen();
    else renderTools();
  }
  function init() {
    try {
      state.speechOk = typeof window.speechSynthesis !== 'undefined' &&
        typeof window.SpeechSynthesisUtterance === 'function';
    } catch (e) { state.speechOk = false; }
    document.querySelectorAll('.lng-tab').forEach(function (btn) {
      btn.addEventListener('click', function () { setTab(btn.getAttribute('data-tab')); });
    });
    var clearBtn = document.getElementById('lng-weak-clear');
    if (clearBtn) clearBtn.addEventListener('click', function () {
      state.weak = Object.create(null); state.wrong = Object.create(null); renderWeak(); renderPanel();
    });
    var reviewBtn = document.getElementById('lng-review-cards');
    if (reviewBtn) reviewBtn.addEventListener('click', function () {
      var first = wordOf(Object.keys(state.weak)[0]);
      if (first) { state.langCode = first.langCode; state.lessonId = first.lessonId; }
      setTab('cards');
    });
    fetch(DATA_URL).then(function (res) {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.json();
    }).then(function (data) {
      state.data = data;
      var params = new URLSearchParams(location.search);
      var code = params.get('lang');
      if (code && data.languages.some(function (l) { return l.code === code; })) state.langCode = code;
      var lid = params.get('lesson');
      if (lid && data.lessons.some(function (l) { return l.id === lid; })) state.lessonId = lid;
      var tab = params.get('tab');
      if (tab && ['lessons', 'words', 'cards', 'match', 'listen', 'tools'].indexOf(tab) >= 0) state.tab = tab;
      renderPicker(); renderCurrent(); renderWeak(); renderToolMini();
      setTab(state.tab);
    }).catch(function (err) {
      state.loadError = String(err);
      document.getElementById('lng-grid').textContent = '数据加载失败，请刷新重试。';
      document.getElementById('lng-picker-hint').textContent = state.loadError;
    });
  }
  window.CnmLanguagesDebug = {
    state: state,
    selectLang: selectLang,
    selectLesson: selectLesson,
    setTab: setTab,
    markWeak: markWeak,
    assistantHref: assistantHref
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
