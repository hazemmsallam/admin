const panelToggle = document.getElementById('panels');
panelToggle.addEventListener('click', () => {
  const panel = document.getElementById('properties');
  panel.hidden = !panel.hidden;
  panel.parentElement.style.gridTemplateColumns = panel.hidden ? '78px minmax(0,1fr)' : '';
  panelToggle.textContent = panel.hidden ? 'Show panel' : 'Hide panel';
  panelToggle.setAttribute('aria-expanded', String(!panel.hidden));
});