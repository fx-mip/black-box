// mvp
const STORAGE_KEY = 'black-box';
const DEFAULT_LIMIT = 20;   // hours per week
const SPREAD_DAYS = 7;      // work for a deadline is spread over the 7 days before it
const LOOKAHEAD_DAYS = 14;  // how far ahead we warn about overload

let state = loadState();

function loadState() {
  const empty = { deadlines: [], moods: {}, limit: DEFAULT_LIMIT };
  try {
    return Object.assign(empty, JSON.parse(localStorage.getItem(STORAGE_KEY)));
  } catch {
    return empty;
  }
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // storage full or blocked: keep working in memory
  }
}


// "YYYY-MM-DD" -> Date at noon (noon avoids timezone/DST edge cases).
function parseDate(text) {
  return new Date(text + 'T12:00');
}

// Date -> "YYYY-MM-DD"
function formatDate(date) {
  return date.toISOString().slice(0, 10);
}

function addDays(date, days) {
  const copy = new Date(date);
  copy.setDate(copy.getDate() + days);
  return copy;
}

// Monday of the week containing the date, as "YYYY-MM-DD".
function weekStart(date) {
  const daysSinceMonday = (date.getDay() + 6) % 7;
  return formatDate(addDays(date, -daysSinceMonday));
}

// Returns { "YYYY-MM-DD" (Monday): hours } for every week that has work.
function computeWeeklyLoad(deadlines) {
  const load = {};
  for (const deadline of deadlines) {
    const hoursPerDay = deadline.hours / SPREAD_DAYS;
    const due = parseDate(deadline.date);
    for (let i = 0; i < SPREAD_DAYS; i++) {
      const week = weekStart(addDays(due, -i));
      load[week] = (load[week] || 0) + hoursPerDay;
    }
  }
  return load;
}

// Overloaded weeks between this week and LOOKAHEAD_DAYS from now.
function upcomingOverloads(load, limit) {
  const today = new Date();
  const from = weekStart(today);
  const to = weekStart(addDays(today, LOOKAHEAD_DAYS));
  return Object.keys(load)
    .sort()
    .filter(week => week >= from && week <= to && load[week] > limit);
}

const byId = id => document.getElementById(id);

function el(tag, text) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  return node;
}

function headerRow(titles) {
  const row = el('tr');
  for (const title of titles) row.append(el('th', title));
  return row;
}

function cell(child) {
  const td = el('td');
  td.append(child);
  return td;
}

function render() {
  const load = computeWeeklyLoad(state.deadlines);
  byId('lim').value = state.limit;
  renderDeadlines();
  renderAlerts(load);
  renderWeeks(load);
}

function renderDeadlines() {
  const table = byId('dl');
  table.replaceChildren(headerRow(['Dátum', 'Názov', 'Predmet', 'Hodiny', '']));

  state.deadlines.sort((a, b) => a.date.localeCompare(b.date));
  state.deadlines.forEach((deadline, index) => {
    const row = el('tr');
    for (const value of [deadline.date, deadline.title, deadline.course, deadline.hours]) {
      row.append(el('td', value));
    }

    const deleteButton = el('button', 'X');
    deleteButton.onclick = () => {
      state.deadlines.splice(index, 1);
      saveState();
      render();
    };
    row.append(cell(deleteButton));
    table.append(row);
  });
}

function renderAlerts(load) {
  const box = byId('alerts');
  const weeks = upcomingOverloads(load, state.limit);

  if (weeks.length === 0) {
    box.replaceChildren(el('p', 'Žiadne preťaženie.'));
    return;
  }
  box.replaceChildren(...weeks.map(week =>
    el('p', `⚠ Týždeň od ${week}: ${load[week].toFixed(1)} h (limit ${state.limit} h)`)
  ));
}

function renderWeeks(load) {
  const table = byId('weeks');
  table.replaceChildren(headerRow(['Týždeň', 'Záťaž (h)', 'Pocit (1–5)']));

  for (const week of Object.keys(load).sort()) {
    const row = el('tr');
    if (load[week] > state.limit) row.className = 'warn';
    row.append(el('td', week), el('td', load[week].toFixed(1)));

    const moodInput = el('input');
    moodInput.type = 'number';
    moodInput.min = 1;
    moodInput.max = 5;
    moodInput.style.width = '3em';
    moodInput.value = state.moods[week] || '';
    moodInput.onchange = () => {
      state.moods[week] = moodInput.value;
      saveState();
    };
    row.append(cell(moodInput));
    table.append(row);
  }
}

byId('f').onsubmit = event => {
  event.preventDefault();
  state.deadlines.push({
    title: byId('t').value,
    course: byId('c').value,
    date: byId('d').value,
    hours: Number(byId('h').value),
  });
  event.target.reset();
  saveState();
  render();
};

byId('lim').onchange = () => {
  state.limit = Number(byId('lim').value) || DEFAULT_LIMIT;
  saveState();
  render();
};

render();
