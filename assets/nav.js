/* 导航二级菜单：一级项「知识点」只展开学科菜单、不跳转，
   跳转只发生在点二级菜单里的具体学科。桌面靠 CSS :hover，同时支持点按；
   触屏没有 hover，完全靠点按。标记 data-no-subject 的链接不参与学科参数改写。 */
(function () {
  'use strict';
  var subjects = window.CnmSubjects;
  var menuItems = document.querySelectorAll('.nav-item.has-menu');
  if (!menuItems.length) return;

  function triggerOf(item) { return item.querySelector(':scope > .nav-link'); }
  function menuOf(item) { return item.querySelector(':scope > .nav-menu'); }

  document.querySelectorAll('.nav-menu[data-group]').forEach(function (menu) {
    var base = menu.querySelector('.subject-link[data-subject="math"]');
    subjects.keys.forEach(function (subject) {
      if (!base || menu.querySelector('[data-subject="' + subject + '"]')) return;
      var link = base.cloneNode(false);
      link.dataset.subject = subject;
      link.classList.remove('on');
      link.setAttribute('href', subjects.withSubject(base.getAttribute('href'), subject));
      link.textContent = subjects.catalog[subject].name;
      menu.append(link);
    });
  });

  var pageLinks = Array.from(document.querySelectorAll('.site-nav a[href]:not(.subject-link):not([data-no-subject]), a.brand:not([data-no-subject])'),
    function (link) { return [link, link.getAttribute('href')]; });

  function setSubject(subject) {
    if (!subjects.known(subject)) subject = 'math';
    subjects.keys.forEach(function (key) {
      if (key !== 'math') document.body.classList.toggle('subject-' + key, key === subject);
    });
    document.querySelectorAll('.nav-menu[data-group] .subject-link').forEach(function (link) {
      var on = link.dataset.subject === subject;
      link.classList.toggle('on', on);
      if (on) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    });
    pageLinks.forEach(function (entry) {
      entry[0].setAttribute('href', subjects.withSubject(entry[1], subject));
    });
  }
  window.CnmNav = { setSubject: setSubject };
  setSubject(new URLSearchParams(location.search).get('subject'));

  function setOpen(item, open) {
    item.classList.toggle('open', open);
    var trigger = triggerOf(item);
    if (trigger) {
      trigger.setAttribute('aria-expanded', open ? 'true' : 'false');
      trigger.classList.toggle('active', open && trigger.dataset.wasActive === 'true');
    }
  }

  function closeAll(except) {
    menuItems.forEach(function (item) {
      if (item !== except) setOpen(item, false);
    });
  }

  menuItems.forEach(function (item) {
    var trigger = triggerOf(item);
    var menu = menuOf(item);
    if (!trigger) return;
    trigger.setAttribute('aria-haspopup', 'true');
    if (!trigger.hasAttribute('aria-expanded')) trigger.setAttribute('aria-expanded', 'false');
    trigger.dataset.wasActive = trigger.classList.contains('active') ? 'true' : 'false';

    trigger.addEventListener('click', function (event) {
      event.preventDefault();
      var willOpen = !item.classList.contains('open');
      closeAll(item);
      setOpen(item, willOpen);
    });

    if (menu) {
      menu.addEventListener('click', function (event) {
        if (event.target.closest('a')) setOpen(item, false);
      });
    }

    item.addEventListener('keydown', function (event) {
      if (event.key !== 'Escape') return;
      setOpen(item, false);
      trigger.focus();
    });
  });

  document.addEventListener('click', function (event) {
    if (event.target.closest('.nav-item.has-menu')) return;
    closeAll(null);
  });

  if (window.matchMedia('(hover: hover)').matches) {
    menuItems.forEach(function (item) {
      item.addEventListener('mouseleave', function () {
        if (item.contains(document.activeElement)) return;
        setOpen(item, false);
      });
    });
  }
})();
