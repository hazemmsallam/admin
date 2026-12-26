const panelToggle = document.getElementById('panels');
panelToggle.addEventListener('click', () => {
  const panel = document.getElementById('properties');
  panel.hidden = !panel.hidden;
  panel.parentElement.style.gridTemplateColumns = panel.hidden ? '78px minmax(0,1fr)' : '';
  panelToggle.textContent = panel.hidden ? 'Show panel' : 'Hide panel';
  panelToggle.setAttribute('aria-expanded', String(!panel.hidden));
});
(() => {
  const byId = id => document.getElementById(id);
  const picker = byId('templatePicker');
  byId('templates').onclick = () => picker.showModal();
  // Close before the builder opens its own dialog.
  picker.addEventListener('click', e => {
    if (e.target.closest('button')) picker.close();
  }, true);
  const tabs = byId('panelSwitch');
  function show(id) {
    for (const button of tabs.querySelectorAll('button')) {
      const target = button.getAttribute('aria-controls');
      byId(target).hidden = target !== id;
      button.setAttribute('aria-pressed', String(target === id));
    }
    tabs.parentElement.scrollTop = 0;
  }
  tabs.onclick = e => {
    const b = e.target.closest('button');
    if (b) show(b.getAttribute('aria-controls'));
  };
  window.showStudioProperties = () => show('inspector');
  byId('layers').addEventListener('click', e => {
    if (e.target.closest('[data-layer]')) show('inspector');
  });
  byId('tools').addEventListener('click', e => {
    if (e.target.closest('[data-tool]')) show('inspector');
  });
})();
