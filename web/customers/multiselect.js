// Shared by CRM lists, detail forms and dynamically added requirement rows.
// Keep native named checkboxes in their original form for validation and dependent fields.
(() => {
  let current,
    seq = 0;
  const escape = (value) =>
    String(value ?? '').replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
    );
  const normalize = (v) => v.normalize('NFKC').toLowerCase().replace(/\s/g, '');
  const summary = (values, hint) =>
    values.length > 2 ? values.slice(0, 2).join('、') + ' 等 ' + values.length + ' 项' : values.join('、') || hint;
  window.crmMulti = (name, label, items, value, filter = false) => {
    const id = 'multi-panel-' + ++seq,
      hint = filter ? '全部' : '请选择' + label,
      options = Array.from(new Set(items)),
      picked = options.filter((x) => [value].flat().includes(x));
    const checks = options
      .map(
        (x) =>
          '<label><input type="checkbox" name="' +
          escape(name) +
          '" value="' +
          escape(x) +
          '" ' +
          (picked.includes(x) ? 'checked' : '') +
          '><span>' +
          escape(x) +
          '</span></label>',
      )
      .join('');
    return (
      '<div class="mc" data-title="' +
      escape(label) +
      '" data-hint="' +
      escape(hint) +
      '"><button type="button" class="mc-toggle" aria-controls="' +
      id +
      '" aria-expanded="false" aria-haspopup="dialog" aria-label="' +
      escape(label + '，' + summary(picked, hint)) +
      '" title="' +
      escape(picked.join('、') || hint) +
      '" ' +
      (!items.length ? 'disabled' : '') +
      '><span>' +
      escape(items.length ? summary(picked, hint) : '暂无可选项') +
      '</span><i></i></button>' +
      '<div hidden popover="manual" role="dialog" aria-label="' +
      escape(label) +
      '多选" id="' +
      id +
      '" class="mc-popup">' +
      '<input class="mc-search" type="search" autocomplete="off" aria-label="搜索' +
      escape(label) +
      '" placeholder="搜索' +
      escape(label) +
      '">' +
      '<div class="mc-options">' +
      checks +
      '<p hidden>未找到匹配项</p></div>' +
      '<div class="mc-foot"><small aria-live="polite"></small>' +
      (filter ? '<button type="button" data-mc="all">全选</button>' : '') +
      '<button type="button" data-mc="clear">清空</button><button type="button" data-mc="done">完成</button></div></div></div>'
    );
  };
  const options = (box) => [...box.querySelectorAll('.mc-options input')];
  const visible = (box) => options(box).filter((x) => !x.disabled && !x.parentElement.hidden);
  function refresh(box) {
    const picked = options(box)
      .filter((x) => x.checked && !x.disabled)
      .map((x) => x.value);
    const toggle = box.querySelector('.mc-toggle');
    const label = summary(picked, box.dataset.hint);
    if (!toggle.disabled) toggle.firstElementChild.textContent = label;
    toggle.title = picked.join('、') || box.dataset.hint;
    toggle.setAttribute('aria-label', box.dataset.title + '，' + label);
    box.querySelector('small').textContent = '已选 ' + picked.length + ' 项';
    box.querySelector('[data-mc=clear]').disabled = !picked.length;
    if (picked.length) box.closest('.field')?.classList.remove('bad');
    if (box === current) {
      const all = box.querySelector('[data-mc=all]');
      if (all) {
        all.disabled = !visible(box).some((x) => !x.checked);
        all.textContent = box.querySelector('.mc-search').value ? '全选匹配' : '全选';
      }
    }
  }
  function place() {
    if (!current) return;
    if (!current.isConnected) {
      current = null;
      return;
    }
    const popup = current.querySelector('.mc-popup'),
      r = current.getBoundingClientRect();
    const above = r.top - 14,
      below = innerHeight - r.bottom - 14,
      up = below < 280 && above > below;
    Object.assign(popup.style, {
      width: Math.min(innerWidth - 16, Math.max(285, r.width)) + 'px',
      left: Math.max(8, Math.min(r.left, innerWidth - Math.max(285, r.width) - 8)) + 'px',
      maxHeight: Math.max(120, Math.min(350, up ? above : below)) + 'px',
      top: up ? 'auto' : r.bottom + 5 + 'px',
      bottom: up ? innerHeight - r.top + 5 + 'px' : 'auto',
    });
  }
  function search(box) {
    const word = normalize(box.querySelector('.mc-search').value);
    let matches = 0;
    for (const item of options(box)) {
      const hide = !normalize(item.value).includes(word);
      item.parentElement.hidden = hide;
      if (!hide) matches++;
    }
    box.querySelector('.mc-options p').hidden = !!matches;
    box.querySelector('.mc-options').scrollTop = 0;
    refresh(box);
  }
  function close(focus = false) {
    if (!current) return;
    const box = current,
      popup = box.querySelector('.mc-popup'),
      toggle = box.querySelector('.mc-toggle');
    current = null;
    toggle.setAttribute('aria-expanded', 'false');
    if (popup?.hidePopover && popup.matches(':popover-open')) popup.hidePopover();
    if (popup) popup.hidden = true;
    if (focus) toggle.focus({ preventScroll: true });
  }
  function open(box) {
    if (current === box) return close(true);
    close();
    current = box;
    const popup = box.querySelector('.mc-popup'),
      input = box.querySelector('.mc-search');
    input.value = '';
    search(box);
    box.querySelector('.mc-toggle').setAttribute('aria-expanded', 'true');
    popup.hidden = false;
    place();
    popup.showPopover?.();
    input.focus({ preventScroll: true });
  }
  document.addEventListener('click', (e) => {
    const box = e.target.closest('.mc');
    if (!box) {
      close();
      return;
    }
    if (e.target.closest('.mc-toggle')) return open(box);
    const cmd = e.target.closest('[data-mc]')?.dataset.mc;
    if (!cmd) return;
    if (cmd === 'done') return close(true);
    const list = cmd === 'all' ? visible(box) : options(box);
    for (const x of list) {
      if (!x.isConnected || x.disabled || x.checked === (cmd === 'all')) continue;
      x.click();
      if (x.checked !== (cmd === 'all')) break;
    }
    if (box.isConnected) {
      refresh(box);
      box.querySelector('.mc-search').focus({ preventScroll: true });
    }
  });
  document.addEventListener('input', (e) => {
    if (e.target.matches('.mc-search')) search(e.target.closest('.mc'));
  });
  document.addEventListener('change', (e) => {
    if (e.target.matches('.mc-search')) return;
    if (e.target.matches('.mc-options input,select'))
      e.target.closest('form')?.querySelectorAll('.mc').forEach(refresh);
  });
  document.addEventListener(
    'keydown',
    (e) => {
      if (e.isComposing) return;
      const box = e.target.closest('.mc');
      if (!box) return;
      if (e.target.closest('.mc-toggle') && e.key === 'ArrowDown') {
        e.preventDefault();
        if (current !== box) open(box);
        return;
      }
      if (current !== box) return;
      const items = visible(box),
        i = items.indexOf(e.target),
        input = box.querySelector('.mc-search');
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        close(true);
      }
      if (e.key === 'Enter' && (e.target === input || i >= 0)) {
        e.preventDefault();
        e.stopPropagation();
        const item = i >= 0 ? items[i] : items[0];
        if (item) item.click();
      }
      if (['ArrowDown', 'ArrowUp'].includes(e.key)) {
        e.preventDefault();
        const next = e.key === 'ArrowDown' ? items[Math.min(i + 1, items.length - 1)] : items[i - 1];
        (next || input).focus();
      }
    },
    true,
  );
  for (const type of ['pointerdown', 'focusin'])
    document.addEventListener(
      type,
      (e) => {
        if (current && !current.contains(e.target)) close();
      },
      true,
    );
  document.addEventListener('submit', () => close(), true);
  document.addEventListener(
    'close',
    (e) => {
      if (current && e.target.contains(current)) close();
    },
    true,
  );
  document.addEventListener(
    'scroll',
    (e) => {
      if (current && !current.querySelector('.mc-popup').contains(e.target)) close();
    },
    true,
  );
  window.addEventListener('resize', place);
})();
