const $ = (selector) => document.querySelector(selector);
const number = (value) => new Intl.NumberFormat().format(value ?? 0);
const elapsed = (seconds = 0) => {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  return hrs ? `${hrs}h ${mins}m` : `${mins}m ${Math.floor(seconds % 60)}s`;
};
const title = (value = '') => value.replaceAll('-', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());

let latest = null;
const setConnection = (connected) => {
  $('#connection-pill').classList.toggle('disconnected', !connected);
  $('#connection-text').textContent = connected ? 'LIVE' : 'RECONNECTING';
  $('#sidebar-state').textContent = connected ? 'LIVE' : 'STALE';
};

function render(snapshot) {
  latest = snapshot;
  const metrics = snapshot.metrics ?? {};
  const backends = snapshot.backends ?? [];
  const healthy = backends.filter((backend) => backend.status === 'HEALTHY').length;
  const total = metrics.requests ?? 0;
  const counts = backends.map((backend) => backend.totalRequests ?? 0);
  const countSum = counts.reduce((sum, value) => sum + value, 0);

  $('#total-requests').textContent = number(total);
  $('#request-rate').innerHTML = `${Number(metrics.requestsPerSecond ?? 0).toFixed(1)}<small> req/s</small>`;
  $('#healthy-count').innerHTML = `${healthy}<small> / ${backends.length}</small>`;
  $('#health-caption').textContent = healthy === backends.length ? 'All systems operational' : `${backends.length - healthy} backend${backends.length - healthy === 1 ? '' : 's'} need attention`;
  $('#health-fill').style.width = `${backends.length ? healthy / backends.length * 100 : 0}%`;
  $('#failed-requests').textContent = number(metrics.failures ?? 0);
  $('#failure-caption').textContent = total ? `${((metrics.failures ?? 0) / total * 100).toFixed(1)}% of requests` : 'Across all backends';
  $('#failure-fill').style.width = `${total ? Math.min(100, (metrics.failures ?? 0) / total * 100) : 0}%`;
  $('#nav-count').textContent = String(backends.length);
  $('#fleet-badge').textContent = `${String(backends.length).padStart(2, '0')} NODES`;
  $('#algorithm-name').textContent = title(snapshot.algorithm ?? 'unknown');
  $('#request-total-small').textContent = `${number(total)} total`;
  $('#uptime').textContent = `Uptime ${elapsed(metrics.uptimeSeconds)}`;
  $('#updated-at').textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

  $('#backend-list').innerHTML = backends.map((backend, index) => {
    const state = backend.status ?? 'UNKNOWN';
    const statusClass = state === 'HEALTHY' ? '' : state === 'UNHEALTHY' || state === 'DISABLED' ? 'bad' : 'warn';
    const requests = backend.totalRequests ?? 0;
    const percent = countSum ? requests / countSum * 100 : 0;
    return `<div class="backend-row"><div class="backend-identity"><span class="backend-logo">${String(index + 1).padStart(2, '0')}</span><span class="backend-name"><strong>${backend.name ?? backend.id}</strong><small>${backend.id}</small></span></div><span class="status ${statusClass}"><i></i>${state}</span><span class="backend-traffic"><i style="width:${percent}%"></i></span><span class="backend-pct">${percent.toFixed(0)}%</span></div>`;
  }).join('') || '<div class="loading-row">No backends configured</div>';

  $('#distribution-list').innerHTML = backends.map((backend) => {
    const requests = backend.totalRequests ?? 0;
    const percent = countSum ? requests / countSum * 100 : 0;
    return `<div class="distribution-row"><span>${backend.id}</span><span class="distribution-track"><i style="width:${percent}%"></i></span><b>${percent.toFixed(0)}%</b></div>`;
  }).join('') || '<div class="loading-row">Waiting for backends</div>';
  setConnection(true);
}

async function refresh() {
  try {
    const response = await fetch('/api/snapshot', { cache: 'no-store' });
    if (!response.ok) throw new Error(`Snapshot returned ${response.status}`);
    render(await response.json());
  } catch {
    setConnection(false);
  }
}

$('#refresh').addEventListener('click', refresh);
refresh();
setInterval(refresh, 3000);

try {
  const events = new EventSource('/api/stream');
  events.addEventListener('snapshot', (event) => {
    try { render(JSON.parse(event.data)); } catch { setConnection(false); }
  });
  events.onopen = () => setConnection(true);
  events.onerror = () => setConnection(false);
} catch {
  setConnection(false);
}

document.querySelectorAll('.nav-item').forEach((item) => item.addEventListener('click', () => {
  document.querySelectorAll('.nav-item').forEach((link) => link.classList.remove('active'));
  item.classList.add('active');
}));

$('#backend-list').addEventListener('click', (event) => event.preventDefault());

