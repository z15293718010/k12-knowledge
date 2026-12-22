/* 章节自测：按学段 / 学科 / 关键词筛选章节，单题即时核对思路与解析。
   作答状态与已浏览进度仅存于本页内存，不写 localStorage / Cookie，不上传任何数据。 */
(function () {
  'use strict';

  var STAGES = ['小学', '初中', '高中'];
  var LETTERS = ['A', 'B', 'C', 'D'];
  var DATA_URL = 'data/quizzes.json';
  var subjects = window.CnmSubjects || { catalog: {}, keys: [], known: function () { return false; } };

  var state = {
    sections: [],
    filtered: [],
    stage: '',
    subject: '',
    query: '',
    activeId: null,
    qIndex: 0,
    answers: Object.create(null),
    viewed: new Set(),
    loadError: '',
    notice: ''
  };

  var dom = {};

  /* ---------------- 工具：全部动态文本用 textContent 写入 ---------------- */
  function norm(value) {
    return String(value == null ? '' : value).trim().toLowerCase().replace(/[\s_\-/·—]+/g, '');
  }

  function gradeLabel(subject, grade) {
    var n = Number(grade);
    if (!Number.isInteger(n) || n < 1) return '';
    if (n >= 10 && typeof subjects.gradeLabel === 'function') {
      try { return subjects.gradeLabel(subject, n) || ''; } catch (e) { /* 回退 */ }
    }
    return n + ' 年级';
  }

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

  function subjectName(key) {
    var id = String(key || '').trim();
    return subjects.catalog[id] ? subjects.catalog[id].name : (id || '学科未标注');
  }

  // 如实取 reviewStatus，不虚标「已校对」。
  function statusInfo(raw) {
    var s = norm(raw);
    if (s === 'proofread' || s === 'teacherreviewed' || s === 'approved' ||
        s === 'reviewed' || s === '已校对') {
      return { text: '已校对', cls: 'quiz-badge--approved' };
    }
    if (s === 'aidraft' || s === 'draft' || s === '待校对') {
      return { text: '待校对', cls: 'quiz-badge--pending' };
    }
    return { text: '校对状态未标注', cls: 'quiz-badge--pending' };
  }

  function makeBadge(text, cls) {
    return el('span', { class: 'quiz-badge ' + (cls || ''), text: text });
  }

  function reviewBadges(item) {
    var out = [];
    if (item.aiGenerated !== false) out.push(makeBadge('AI 辅助生成', 'quiz-badge--ai'));
    var info = statusInfo(item.reviewStatus);
    out.push(makeBadge(info.text, info.cls));
    return out;
  }

  function safeSubject(value) {
    var s = String(value || '').trim();
    return /^[A-Za-z0-9_]+$/.test(s) ? s : '';
  }

  function safeTopic(value) {
    var s = String(value || '').trim();
    return /^[A-Za-z0-9_-]+$/.test(s) ? s : '';
  }

  function exploreHref(subject, topicId) {
    var sub = safeSubject(subject);
    var href = 'explore/index.html' + (sub ? '?subject=' + encodeURIComponent(sub) : '');
    var topic = safeTopic(topicId);
    return topic ? href + '#' + encodeURIComponent(topic) : href;
  }

  function answerKey(section, question) {
    return String(section.id || '') + '::' + String(question.id || '');
  }

  function activeSection() {
    for (var i = 0; i < state.sections.length; i++) {
      if (state.sections[i].id === state.activeId) return state.sections[i];
    }
    return null;
  }

  function validSection(sec) {
    if (!sec || typeof sec !== 'object' || typeof sec.id !== 'string' || !sec.id) return false;
    if (!Array.isArray(sec.questions) || !sec.questions.length) return false;
    return sec.questions.every(function (q) {
      return q && typeof q === 'object' && typeof q.id === 'string' &&
        Array.isArray(q.options) && q.options.length === 4 &&
        Number.isInteger(q.answer) && q.answer >= 0 && q.answer <= 3;
    });
  }

  /* ---------------- 数据加载 ---------------- */
  function load() {
    fetch(DATA_URL, { cache: 'no-store' })
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then(function (data) {
        if (!data || !Array.isArray(data.sections)) throw new Error('数据结构不符合约定');
        state.sections = data.sections.filter(validSection);
        state.loadError = '';
      })
      .catch(function () {
        state.sections = [];
        state.loadError = '未找到章节自测数据（data/quizzes.json 缺失或格式有误）。可运行 python3 scripts/build_quizzes.py --include-draft 生成本地预览数据（仅本地预览，禁止公开部署草稿）。';
      })
      .then(function () {
        initFilters();
        applyFilters();
        var wanted = '';
        try { wanted = new URLSearchParams(location.search).get('section') || ''; } catch (e) { /* 忽略 */ }
        if (wanted) {
          var target = state.sections.filter(function (s) { return s.id === wanted; })[0];
          if (target) {
            if (state.filtered.indexOf(target) < 0) {
              state.stage = '';
              state.subject = '';
              state.query = '';
              syncControls();
              applyFilters();
            }
            selectSection(target.id, false);
            return;
          }
          state.notice = '未找到链接指定的章节「' + wanted + '」，已显示可选章节。';
        }
        if (state.filtered.length) selectSection(state.filtered[0].id, false);
        else render();
      });
  }

  /* ---------------- 筛选 ---------------- */
  function initFilters() {
    clear(dom.subject);
    dom.subject.append(el('option', { value: '', text: '全部学科' }));
    var present = new Set(state.sections.map(function (s) { return s.subject; }));
    subjects.keys.forEach(function (key) {
      if (!present.has(key)) return;
      dom.subject.append(el('option', { value: key, text: subjectName(key) }));
    });
  }

  function syncControls() {
    dom.stage.querySelectorAll('.quiz-seg').forEach(function (btn) {
      var on = btn.dataset.stage === state.stage;
      btn.classList.toggle('on', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    dom.subject.value = state.subject;
    dom.search.value = state.query;
  }

  function applyFilters() {
    var q = norm(state.query);
    state.filtered = state.sections.filter(function (sec) {
      if (state.stage && sec.stage !== state.stage) return false;
      if (state.subject && sec.subject !== state.subject) return false;
      if (q) {
        var hay = norm([sec.chapter, sec.title, subjectName(sec.subject), sec.stage, sec.grade].join(' '));
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    });
    if (state.activeId && !state.filtered.some(function (s) { return s.id === state.activeId; })) {
      state.activeId = null;
    }
    if (!state.activeId && state.filtered.length) {
      state.activeId = state.filtered[0].id;
      state.qIndex = 0;
      markViewed();
    }
    render();
  }

  function selectSection(id, fromMobile) {
    var target = state.filtered.filter(function (s) { return s.id === id; })[0];
    if (!target) return;
    state.activeId = id;
    state.qIndex = 0;
    state.notice = '';
    markViewed();
    render();
    if (fromMobile) {
      setDrawerOpen(false);
      var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      dom.panel.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
    }
  }

  function markViewed() {
    var sec = activeSection();
    if (!sec) return;
    var q = sec.questions[state.qIndex];
    if (q) state.viewed.add(answerKey(sec, q));
  }

  function goToQuestion(index) {
    var sec = activeSection();
    if (!sec) return;
    state.qIndex = Math.max(0, Math.min(sec.questions.length - 1, index));
    markViewed();
    renderPanel();
  }

  function setDrawerOpen(open) {
    dom.sidebar.classList.toggle('open', open);
    dom.toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    dom.toggle.textContent = open ? '收起章节目录' : '展开章节目录';
  }

  /* ---------------- 渲染章节目录 ---------------- */
  function renderChapters() {
    clear(dom.chapters);
    if (state.loadError) {
      dom.chapters.append(el('p', { class: 'quiz-muted', text: '暂无可浏览的章节。' }));
      return;
    }
    if (!state.filtered.length) {
      dom.chapters.append(el('p', { class: 'quiz-muted', text: '没有符合筛选条件的章节，请调整学段、学科或关键词。' }));
      return;
    }
    STAGES.forEach(function (stageName) {
      var list = state.filtered.filter(function (s) { return s.stage === stageName; });
      if (!list.length) return;
      var group = el('div', { class: 'quiz-stage-group' },
        el('h3', { class: 'quiz-group-title' }, [
          el('span', { text: stageName }),
          el('span', { text: list.length + ' 章' })
        ])
      );
      var items = el('div', { class: 'quiz-group-list' });
      list.forEach(function (sec) {
        var info = statusInfo(sec.reviewStatus);
        var attrs = {
          type: 'button',
          class: 'quiz-chapter-btn' + (sec.id === state.activeId ? ' on' : ''),
          on: function () { selectSection(sec.id, true); }
        };
        if (sec.id === state.activeId) attrs['aria-current'] = 'true';
        var btn = el('button', attrs, [
          el('span', { class: 'quiz-chapter-top' }, [
            el('span', { class: 'quiz-chapter-subject', text: subjectName(sec.subject) }),
            el('span', { text: gradeLabel(sec.subject, sec.grade) })
          ]),
          el('span', { class: 'quiz-chapter-name', text: sec.chapter || sec.title || sec.id }),
          el('span', { class: 'quiz-chapter-meta' }, [
            el('span', { class: 'quiz-chapter-count', text: sec.questions.length + ' 题' }),
            makeBadge(info.text, info.cls)
          ])
        ]);
        items.append(btn);
      });
      group.append(items);
      dom.chapters.append(group);
    });
  }

  /* ---------------- 渲染答题区 ---------------- */
  function renderPanel() {
    clear(dom.panel);
    if (state.loadError) {
      dom.panel.append(el('div', { class: 'quiz-empty' }, [
        el('h2', { text: '暂无章节自测内容' }),
        el('p', { text: state.loadError }),
        el('p', { text: '页面所有作答均在当前浏览器内存中即时核对，不记分、不计时、不排名、不收集作答数据。' })
      ]));
      return;
    }
    var sec = activeSection();
    if (!sec) {
      dom.panel.append(el('div', { class: 'quiz-empty' }, [
        el('h2', { text: '没有匹配的章节' }),
        el('p', { text: '请调整上方学段、学科或章节搜索关键词。' })
      ]));
      return;
    }

    var total = sec.questions.length;
    var index = Math.max(0, Math.min(total - 1, state.qIndex));
    var question = sec.questions[index];
    var viewedCount = sec.questions.filter(function (q) {
      return state.viewed.has(answerKey(sec, q));
    }).length;

    // 章标题与归属
    dom.panel.append(el('div', { class: 'quiz-section-head' }, [
      el('h2', { class: 'quiz-section-title', text: sec.title || sec.chapter || '章节自测' }),
      el('p', { class: 'quiz-section-chapter', text: [sec.stage, gradeLabel(sec.subject, sec.grade), subjectName(sec.subject), sec.chapter].filter(Boolean).join(' · ') }),
      el('div', { class: 'quiz-badges' }, [
        makeBadge(sec.stage || '学段未标注', 'quiz-badge--stage'),
        makeBadge(subjectName(sec.subject), 'quiz-badge--stage')
      ])
    ]));

    // 仅内存态进度：不记分、不计时、不排名
    dom.panel.append(el('div', { class: 'quiz-progress' }, [
      el('span', { class: 'quiz-progress-item' }, [
        '本章第 ', el('span', { class: 'quiz-progress-num', text: (index + 1) + ' / ' + total }), ' 题'
      ]),
      el('span', { class: 'quiz-progress-item' }, [
        '已浏览 ', el('span', { class: 'quiz-progress-num', text: viewedCount + ' / ' + total }), ' 题'
      ])
    ]));

    if (state.notice) {
      dom.panel.append(el('p', { class: 'quiz-head-note', text: state.notice }));
    }

    // 题号跳转
    var jump = el('div', { class: 'quiz-question-nav', role: 'group', 'aria-label': '题目导航' });
    sec.questions.forEach(function (q, i) {
      var cls = 'quiz-qbtn' + (i === index ? ' on' : '') +
        (state.viewed.has(answerKey(sec, q)) ? ' seen' : '');
      var attrs = { type: 'button', class: cls, text: String(i + 1), 'aria-label': '第 ' + (i + 1) + ' 题',
        on: function () { goToQuestion(i); } };
      if (i === index) attrs['aria-current'] = 'true';
      jump.append(el('button', attrs));
    });
    dom.panel.append(jump);

    // 题目卡
    var card = el('div', { class: 'quiz-question' }, [
      el('p', { class: 'quiz-question-num', text: '第 ' + (index + 1) + ' 题' }),
      el('h3', { class: 'quiz-question-stem', text: question.stem || '' })
    ]);

    var chosen = state.answers[answerKey(sec, question)];
    var answered = Number.isInteger(chosen) && chosen >= 0 && chosen <= 3;
    var options = el('div', { class: 'quiz-options', role: 'group', 'aria-label': '选项' });
    question.options.forEach(function (text, i) {
      var cls = 'quiz-option';
      var tag = null;
      if (answered) {
        if (i === question.answer) {
          cls += ' is-correct';
          tag = el('span', { class: 'quiz-option-tag', text: '正确答案' });
        } else if (i === chosen) {
          cls += ' is-wrong';
          tag = el('span', { class: 'quiz-option-tag', text: '你选择了' });
        }
      }
      var attrs = {
        type: 'button',
        class: cls,
        disabled: answered,
        on: function () {
          state.answers[answerKey(sec, question)] = i;
          markViewed();
          renderPanel();
        }
      };
      if (answered && i === question.answer) attrs['aria-label'] = LETTERS[i] + '，正确答案：' + text;
      else if (answered && i === chosen) attrs['aria-label'] = LETTERS[i] + '，你选择了：' + text;
      options.append(el('button', attrs, [
        el('span', { class: 'quiz-option-key', text: LETTERS[i] }),
        el('span', { class: 'quiz-option-text', text: String(text) }),
        tag
      ]));
    });
    card.append(options);

    if (answered) {
      var correct = chosen === question.answer;
      card.append(el('div', {
        class: 'quiz-feedback ' + (correct ? 'is-correct' : 'is-retry'),
        'aria-live': 'polite'
      }, [
        correct ? '回答正确' : '再想想',
        el('span', {
          class: 'quiz-feedback-note',
          text: correct
            ? '你选择了 ' + LETTERS[chosen] + '，与参考答案一致。'
            : '你选择了 ' + LETTERS[chosen] + '，参考答案是 ' + LETTERS[question.answer] + '。'
        })
      ]));

      if (question.hint) {
        card.append(el('div', { class: 'quiz-hint' }, [
          el('h4', { class: 'quiz-hint-title', text: '思路点拨' }),
          el('p', { text: String(question.hint) })
        ]));
      }

      var steps = Array.isArray(question.analysis) ? question.analysis : [];
      if (steps.length) {
        var list = el('ol', { class: 'quiz-analysis-list' });
        steps.forEach(function (step) { list.append(el('li', { text: String(step) })); });
        card.append(el('div', { class: 'quiz-analysis' }, [
          el('h4', { class: 'quiz-analysis-title', text: '分步解析' }),
          list
        ]));
      }

      var actions = el('div', { class: 'quiz-actions' });
      if (safeTopic(question.topicId)) {
        actions.append(el('a', {
          class: 'quiz-link',
          href: exploreHref(sec.subject, question.topicId),
          text: '查看对应讲解 →'
        }));
      }
      actions.append(el('button', {
        type: 'button',
        class: 'quiz-redo',
        text: '重做本题',
        on: function () {
          delete state.answers[answerKey(sec, question)];
          renderPanel();
        }
      }));
      card.append(actions);
    }
    dom.panel.append(card);

    var pager = el('div', { class: 'quiz-pager' }, [
      el('button', {
        type: 'button', text: '← 上一题',
        disabled: index === 0,
        on: function () { goToQuestion(index - 1); }
      }),
      el('button', {
        type: 'button', text: '下一题 →',
        disabled: index === total - 1,
        on: function () { goToQuestion(index + 1); }
      })
    ]);
    dom.panel.append(pager);

    // 每章下方：如实标注 AI 辅助生成与校对状态 + 回到知识框架
    dom.panel.append(el('div', { class: 'quiz-foot-links' }, [
      el('div', { class: 'quiz-badges' }, reviewBadges(sec)),
      el('a', { href: exploreHref(sec.subject), text: '回到知识框架 →' })
    ]));
    dom.panel.append(el('p', {
      class: 'quiz-foot-note',
      text: '作答仅在当前页面即时核对，刷新后清空；不计时、不记分、不排名、不上传作答数据。'
    }));
  }

  function render() {
    renderChapters();
    renderPanel();
    if (dom.summary) {
      dom.summary.textContent = state.loadError
        ? '章节自测数据暂不可用。'
        : '共 ' + state.sections.length + ' 个章节，当前显示 ' + state.filtered.length +
          ' 个；选择章节后即可逐题查看思路与解析。';
    }
  }

  /* ---------------- 事件绑定与启动 ---------------- */
  function init() {
    dom.stage = document.getElementById('quiz-stage');
    dom.subject = document.getElementById('quiz-subject');
    dom.search = document.getElementById('quiz-search');
    dom.summary = document.getElementById('quiz-summary');
    dom.toggle = document.getElementById('quiz-chapters-toggle');
    dom.sidebar = document.getElementById('quiz-sidebar');
    dom.chapters = document.getElementById('quiz-chapters');
    dom.panel = document.getElementById('quiz-panel');
    if (!dom.stage || !dom.subject || !dom.search || !dom.chapters || !dom.panel) return;

    dom.stage.addEventListener('click', function (event) {
      var btn = event.target.closest('.quiz-seg');
      if (!btn) return;
      state.stage = btn.dataset.stage || '';
      state.notice = '';
      syncControls();
      applyFilters();
    });
    dom.subject.addEventListener('change', function () {
      state.subject = dom.subject.value;
      state.notice = '';
      applyFilters();
    });
    var searchTimer = null;
    dom.search.addEventListener('input', function () {
      state.query = dom.search.value;
      state.notice = '';
      clearTimeout(searchTimer);
      searchTimer = setTimeout(applyFilters, 120);
    });
    dom.toggle.addEventListener('click', function () {
      setDrawerOpen(!dom.sidebar.classList.contains('open'));
    });

    load();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
