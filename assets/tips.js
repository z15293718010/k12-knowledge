/* 全站温馨提示语与名人名言：只读 data/warm-tips.json，按页面场景展示，
   支持「换一条」与「看名人名言 / 看温馨提示」内存切换；
   不计时、不记分、不收集数据、不写本地存储。 */
(function () {
  'use strict';
  var state = { data: null, index: Object.create(null), mode: Object.create(null), slots: [] };
  var TIP_ICON = '<svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
    '<path d="M14 3l2.6 6.4L23 12l-6.4 2.6L14 21l-2.6-6.4L5 12l6.4-2.6z"/>' +
    '<path d="M21 19l1.2 2.8L25 23l-2.8 1.2L21 27l-1.2-2.8L17 23l2.8-1.2z"/></svg>';
  var QUOTE_ICON = '<svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
    '<path d="M11 7c-3.5 0-6 2.6-6 6.2V21h7v-7H8.5c.2-2 1.3-3.2 3.2-3.4L11 7z"/>' +
    '<path d="M23 7c-3.5 0-6 2.6-6 6.2V21h7v-7h-3.5c.2-2 1.3-3.2 3.2-3.4L23 7z"/></svg>';

  function el(tag, klass, text) {
    var node = document.createElement(tag);
    if (klass) node.className = klass;
    if (text != null) node.textContent = text;
    return node;
  }
  function itemsFor(scene, kind) {
    if (!state.data || !Array.isArray(state.data.items)) return [];
    return state.data.items.filter(function (it) {
      if (!Array.isArray(it.scenes) || it.scenes.indexOf(scene) < 0) return false;
      if (!kind || kind === 'all') return true;
      return (it.kind || 'tip') === kind;
    });
  }
  function slotId(slot) {
    var i = state.slots.indexOf(slot);
    return (i >= 0 ? i : 0) + '|' + (slot.getAttribute('data-tip-scene') || 'home');
  }
  function modeOf(slot) {
    return state.mode[slotId(slot)] || slot.getAttribute('data-tip-kind') || 'all';
  }
  function setMode(slot, mode) {
    state.mode[slotId(slot)] = mode;
  }
  var SCENE_OFFSET = { home: 0, atlas: 2, assistant: 4, path: 6, languages: 8, quiz: 10, bank: 12 };
  function pick(scene, pin, kind) {
    var key = scene + '|' + (kind || 'all');
    var list = itemsFor(scene, kind);
    if (!list.length) return null;
    if (pin) {
      for (var i = 0; i < list.length; i++) {
        if (list[i].id === pin) {
          state.index[key] = i + 1;
          return list[i];
        }
      }
    }
    var start = state.index[key];
    if (start == null) start = SCENE_OFFSET[scene] || 0;
    var item = list[start % list.length];
    state.index[key] = start + 1;
    return item;
  }
  function render(slot, item) {
    if (!item) {
      slot.hidden = true;
      return;
    }
    slot.hidden = false;
    slot.replaceChildren();
    var scene = slot.getAttribute('data-tip-scene') || 'home';
    var mode = modeOf(slot);
    var isQuote = item.kind === 'quote';
    var extra = isQuote ? ' warm-tip--quote' :
      (item.id === 'tip_world_go_out' ? ' warm-tip--explore' : '');
    var box = el('aside', 'warm-tip' + extra);
    box.setAttribute('role', 'note');
    box.setAttribute('data-tip-id', item.id);
    box.setAttribute('data-tip-kind', item.kind || 'tip');
    var icon = el('span', 'warm-tip-icon');
    icon.setAttribute('aria-hidden', 'true');
    icon.innerHTML = isQuote ? QUOTE_ICON : TIP_ICON;
    var body = el('div', 'warm-tip-body');
    body.append(el('p', 'warm-tip-kicker', (isQuote ? '名人名言 · ' : '温馨提示 · ') + item.category));
    if (isQuote) {
      body.append(el('blockquote', 'warm-tip-quote', '「' + item.title + '」'));
      body.append(el('p', 'warm-tip-text', item.text));
      if (item.author || item.source) {
        var core = (item.author || '').replace(/[《》]/g, '');
        var sameBook = core && item.author.indexOf('《') >= 0 &&
          item.source && item.source.indexOf(core) >= 0;
        var credit = sameBook ? item.source : (item.author || '') + ' · ' + (item.source || '');
        body.append(el('p', 'warm-tip-source', '—— ' + credit));
      }
    } else {
      body.append(el('strong', 'warm-tip-title', item.title));
      body.append(el('p', 'warm-tip-text', item.text));
    }
    if (item.link && item.link.href && item.link.label) {
      var link = el('a', 'warm-tip-link', item.link.label);
      link.href = item.link.href;
      if (item.link.href.indexOf('atlas.html') === 0) link.setAttribute('data-no-subject', 'true');
      body.append(link);
    }
    var actions = el('div', 'warm-tip-actions');
    var next = el('button', 'warm-tip-next', '换一条');
    next.type = 'button';
    next.setAttribute('aria-label', isQuote ? '换一条名人名言' : '换一条温馨提示');
    next.addEventListener('click', function () {
      render(slot, pick(scene, '', modeOf(slot)));
    });
    var toggle = el('button', 'warm-tip-kind', mode === 'quote' ? '看温馨提示' : '看名人名言');
    toggle.type = 'button';
    toggle.setAttribute('aria-label', '切换温馨提示与名人名言');
    toggle.addEventListener('click', function () {
      var nextMode = modeOf(slot) === 'quote' ? 'tip' : 'quote';
      setMode(slot, nextMode);
      render(slot, pick(scene, '', nextMode));
    });
    actions.append(next, toggle);
    box.append(icon, body, actions);
    slot.append(box);
  }
  function refresh() {
    state.slots.forEach(function (slot) {
      var scene = slot.getAttribute('data-tip-scene') || 'home';
      var pin = slot.getAttribute('data-tip-pin') || '';
      render(slot, pick(scene, pin, modeOf(slot)));
    });
  }
  function init() {
    state.slots = Array.prototype.slice.call(document.querySelectorAll('#warm-tip-slot'));
    if (!state.slots.length) return;
    fetch('data/warm-tips.json').then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(function (data) {
      state.data = data;
      refresh();
    }).catch(function () {
      state.slots.forEach(function (slot) { slot.hidden = true; });
    });
  }
  window.CnmTipsDebug = {
    state: state, pick: pick, refresh: refresh, itemsFor: itemsFor,
    modeOf: modeOf, setMode: setMode
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
