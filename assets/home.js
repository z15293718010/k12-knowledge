/* 首页统计与学段入口：只读本地 data/*.json，不写死数量，不请求题目数据。 */
(function () {
  'use strict';
  var S = window.CnmSubjects;
  var subjectParam = new URLSearchParams(location.search).get('subject');
  var subject = S.known(subjectParam) ? subjectParam : 'math';

  if (subject !== 'math') document.title = S.catalog[subject].name + ' · 中小学知识讲解库';

  function setText(id, value) {
    var node = document.getElementById(id);
    if (node) node.textContent = value;
  }

  function fail(message) {
    var box = document.getElementById('load-error');
    if (!box) return;
    box.hidden = false;
    box.textContent = message;
  }

  function el(tag, klass, text) {
    var node = document.createElement(tag);
    if (klass) node.className = klass;
    if (text != null) node.textContent = text;
    return node;
  }

  function fetchJson(file, optional) {
    return fetch('data/' + file).then(function (response) {
      if (!response.ok) {
        if (optional) return {};
        throw new Error(file + ' HTTP ' + response.status);
      }
      return response.json().catch(function (error) {
        if (optional) return {};
        throw error;
      });
    });
  }

  function normalizeExplanations(raw) {
    if (!raw || typeof raw !== 'object') return {};
    if (!Array.isArray(raw)) return raw;
    var map = {};
    raw.forEach(function (entry) {
      if (entry && entry.id) map[entry.id] = entry;
    });
    return map;
  }

  function hasContent(entry) {
    if (!entry || typeof entry !== 'object') return false;
    if (entry.definition || entry.explanation) return true;
    if (entry.mindmap && (entry.mindmap.summary || entry.mindmap.svg || entry.mindmap.tree)) return true;
    if (Array.isArray(entry.pitfalls) && entry.pitfalls.length) return true;
    if (Array.isArray(entry.examples) && entry.examples.length) return true;
    return false;
  }

  function statusBadge(count) {
    if (count > 0) return el('span', 'status-badge is-live', '已上线·' + count + '条');
    return el('span', 'status-badge is-building', '建设中');
  }

  /* 彩色图标化年级卡片：减少纯文字疲劳，全部为内联 SVG，不加载外部图片 */
  var GRADE_TONES = [
    '#F59E0B', '#F97316', '#10B981', '#0EA5E9', '#8B5CF6', '#EC4899',
    '#6366F1', '#3B82F6', '#14B8A6', '#A855F7', '#E11D48', '#7C3AED'
  ];
  var GRADE_ICONS = [
    '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 26l3-9L21 5a3 3 0 0 1 4 4L13 21z"/><path d="M9 17l6 6M6 26h20"/></svg>',
    '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 25C9 21 14 21 16 23c2-2 7-2 12 2V8c-5-4-10-4-12-2-2-2-7-2-12 2z"/><path d="M16 6v19M8 12h5M8 16h5M19 12h5M19 16h5"/></svg>',
    '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M13 6c5-2 10 1 11 6l-6 6-6-6z"/><path d="M12 12L7 17l5 5 5-5"/><path d="M8 22l-3 4 6-1M16 24l-1 4 5-3"/><circle cx="19" cy="13" r="2"/></svg>',
    '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="16" cy="16" r="9"/><path d="M3 12l13-4 13 4M10 28l6-12 6 12M16 16l-6 12M16 16l6 12"/></svg>'
  ];
  function gradeArt(grade, groupKey) {
    var idx = groupKey === 'p' ? (grade <= 3 ? 0 : 1) : (groupKey === 'j' ? 2 : 3);
    var wrap = el('span', 'grade-art');
    wrap.setAttribute('aria-hidden', 'true');
    wrap.innerHTML = GRADE_ICONS[idx];
    return wrap;
  }

  Promise.all([
    fetchJson('topics.json', false),
    fetchJson('explanations.json', true)
  ]).then(function (results) {
    var topics = results[0];
    if (!Array.isArray(topics)) throw new Error('数据格式无法识别');
    var explanations = normalizeExplanations(results[1]);

    var live = topics.filter(function (topic) { return !topic.archived; });
    var covered = {};
    live.forEach(function (topic) { covered[S.fromTopic(topic)] = true; });
    var subjectTopics = live.filter(function (topic) { return S.fromTopic(topic) === subject; });
    var ids = new Set(subjectTopics.map(function (topic) { return topic.id; }));
    var liveIds = new Set(Object.keys(explanations).filter(function (id) {
      return ids.has(id) && hasContent(explanations[id]);
    }));

    setText('n-topics', String(subjectTopics.length));
    setText('n-explanations', String(liveIds.size));
    setText('n-subjects', String(Object.keys(covered).length));

    var gridRoot = document.getElementById('grades');
    if (!gridRoot) return;
    gridRoot.replaceChildren();
    gridRoot.removeAttribute('aria-busy');

    var groups = [
      { key: 'p', name: '小学', cls: 'is-primary' },
      { key: 'j', name: '初中', cls: 'is-junior' },
      { key: 'h', name: '高中', cls: 'is-senior' }
    ];

    groups.forEach(function (group) {
      var grades = S.grades(subjectTopics, group.key);
      var groupLive = 0;
      grades.forEach(function (grade) {
        subjectTopics.forEach(function (topic) {
          if (topic.grade === grade && liveIds.has(topic.id)) groupLive++;
        });
      });
      var section = el('section', 'stage-group ' + group.cls);
      var head = el('div', 'stage-group-head');
      head.append(
        el('h3', '', group.name),
        grades.length ? statusBadge(groupLive) : el('span', 'status-badge is-preparing', '筹备中')
      );
      section.append(head);

      var grid = el('div', 'grade-grid');
      grades.forEach(function (grade) {
        var list = subjectTopics.filter(function (topic) { return topic.grade === grade; });
        var gradeLive = list.filter(function (topic) { return liveIds.has(topic.id); }).length;
        var book = S.book(subject, grade);
        var split = book ? book[1] : ['上', '下', '全'].map(function (semester) {
          var count = list.filter(function (topic) { return topic.semester === semester; }).length;
          if (!count) return '';
          return semester === '全' && count === list.length ? '全一册' : semester + ' ' + count;
        }).filter(Boolean).join(' · ');

        var href = S.withSubject('explore/?grade=' + grade, subject);
        var link = el('a', 'grade-card grade-card--art ' + group.cls);
        link.href = href;
        if (link.style && link.style.setProperty) {
          link.style.setProperty('--card-tone', GRADE_TONES[(grade - 1) % GRADE_TONES.length]);
        }
        link.append(
          gradeArt(grade, group.key),
          el('span', 'grade-num', String(grade)),
          el('span', 'grade-stage', group.name),
          el('strong', '', S.gradeLabel(subject, grade)),
          el('span', 'grade-count', list.length + ' 个知识点'),
          el('span', 'grade-split', split),
          statusBadge(gradeLive)
        );
        if (list.length) {
          var bar = el('span', 'grade-bar');
          var fill = el('span', 'grade-bar-fill');
          fill.style.width = Math.min(100, Math.round(gradeLive / list.length * 100)) + '%';
          bar.setAttribute('aria-hidden', 'true');
          bar.append(fill);
          link.append(bar);
        }
        grid.append(link);
      });
      if (!grades.length) grid.append(el('p', 'muted', '这个学段的内容还在整理中。'));
      section.append(grid);
      gridRoot.append(section);
    });
  }).catch(function (error) {
    fail('数据没有加载成功（' + (error && error.message ? error.message : error) + '）。请用本地静态服务器打开站点，不要直接用 file:// 打开。');
  });

  var studentBtn = document.getElementById('role-student');
  if (studentBtn) {
    studentBtn.addEventListener('click', function () {
      var target = document.getElementById('grades');
      if (!target) return;
      if (target.scrollIntoView) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      if (target.classList) {
        target.classList.add('is-focused');
        setTimeout(function () { target.classList.remove('is-focused'); }, 1600);
      }
    });
  }
})();
