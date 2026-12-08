// Each header defines one business field and its default visibility.
window.crmListColumns = function (tableId, escape) {
  const table = document.getElementById(tableId);
  const fields = Array.from(table.querySelectorAll('thead [data-column]'));
  const defaults = fields.filter(field => !field.hasAttribute('data-optional')).map(field => field.dataset.column);
  const preference = 'tiantu_crm_columns_v1_' + tableId;
  let visible = new Set(defaults);
  try {
    const saved = JSON.parse(localStorage.getItem(preference));
    if (Array.isArray(saved)) {
      const previous = table.dataset.previousDefaults.split(' ');
      const usedPreviousDefaults = saved.length === previous.length && previous.every(key => saved.includes(key));
      if (usedPreviousDefaults) localStorage.removeItem(preference);
      else visible = new Set(saved);
    }
  } catch (_) {}
  const style = document.createElement('style');
  document.head.append(style);
  const dialog = document.getElementById('listColumnsDialog');
  const choices = dialog.querySelector('.column-choices');
  function apply() {
    style.textContent = fields.filter(field => !field.hasAttribute('data-required') && !visible.has(field.dataset.column))
      .map(field => '#' + tableId + ' [data-column="' + field.dataset.column + '"] { display:none; }').join('\n');
    for (const field of fields) {
      const input = choices.querySelector('[value="' + field.dataset.column + '"]');
      input.checked = input.disabled || visible.has(input.value);
    }
  }
  for (const field of fields) {
    const label = document.createElement('label'), input = document.createElement('input');
    input.type = 'checkbox';
    input.value = field.dataset.column;
    label.dataset.field = field.dataset.column;
    input.disabled = field.hasAttribute('data-required');
    label.append(input, field.textContent);
    choices.append(label);
  }
  function save() {
    apply();
    try {
      if (visible.size === defaults.length && defaults.every(key => visible.has(key))) localStorage.removeItem(preference);
      else localStorage.setItem(preference, JSON.stringify(Array.from(visible)));
    } catch (_) {}
  }
  choices.addEventListener('change', event => {
    const input = event.target;
    if (input.checked) visible.add(input.value); else visible.delete(input.value);
    save();
  });
  dialog.querySelector('[data-defaults]').onclick = () => { visible = new Set(defaults); save(); };
  document.querySelector('[data-open-columns]').onclick = () => dialog.showModal();
  apply();
  const extra = document.querySelector('.more-list-filters');
  const form = extra.closest('form');
  function updateFilterCount() {
    const count = [...extra.querySelectorAll('select,input')].filter(input => !input.disabled && input.value && input.value !== 'all').length;
    extra.querySelector('summary').textContent = count ? '更多筛选（' + count + '）' : '更多筛选';
  }
  form.addEventListener('change', updateFilterCount);
  return {
    updateFilterCount,
    cells(values, formatted = {}) {
      return fields.map(field => {
        const key = field.dataset.column;
        const text = values[key] === '' || values[key] == null ? '—' : String(values[key]);
        const content = formatted[key] ?? ('<span class="field-value" title="' + escape(text) + '">' + escape(text) + '</span>');
        return '<td data-column="' + key + '">' + content + '</td>';
      }).join('');
    }
  };
};
