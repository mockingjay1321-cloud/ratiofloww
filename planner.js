const rooms = ['Nursery', 'Toddlers', 'Pre-Kinder', 'Kinder'];
const patternDefaults = [['06:30', 10], ['07:30', 30], ['08:30', 65], ['09:30', 100], ['14:30', 90], ['15:30', 75], ['16:30', 45], ['17:30', 20], ['18:00', 10]];
let plannerStorageUnreadable = false, loadedPlannerPack = null;
const $ = id => document.getElementById(id);
const mins = s => { let a = s.split(':').map(Number); return a[0] * 60 + a[1]; };
const fmt = n => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const opts = (a, v) => a.map(x => `<option ${x === v ? 'selected' : ''}>${x}</option>`).join('');
function addStaff(a = ['New educator', 'Nursery', '08:00', '16:00', 'Room', '14:30', 'Both', 0]) { let tr = document.createElement('tr'); tr.innerHTML = `<td><input type=text value="${esc(a[0])}"></td><td><select>${opts(rooms, a[1])}</select></td><td><input type=time value="${esc(a[2])}"></td><td><input type=time value="${esc(a[3])}"></td><td><select>${opts(['Room', 'Floater'], a[4])}</select></td><td><input type=time value="${esc(a[5])}"></td><td><select>${opts(['Both', '20 only', '30 only', 'None'], a[6])}</select></td><td><input type=number min=0 max=120 step=5 value="${esc(a[7])}"></td><td><input type="checkbox" aria-label="Self-covered 20"></td><td><input type="time" aria-label="Morning break start"></td><td><input type="checkbox" aria-label="Morning break completed"></td><td><button type="button" aria-label="Remove educator">Remove</button></td>`; ['Educator name', 'Room / return room', 'Start', 'Finish', 'Role', 'Return to room', 'Breaks', 'Programming due (min)', 'Self-covered 20', 'Morning break start', 'Completed?', 'Remove educator'].forEach((label, i) => { tr.cells[i].dataset.label = label; tr.cells[i].querySelector("input,select,button")?.setAttribute("aria-label", label); }); $('staff').append(tr); updateStaffCount(); return tr; }
function updateStaffCount() { $('staffCount').textContent = $('staff').rows.length + ' educators'; }
$('addEducator').addEventListener('click', () => { const tr = addStaff(); tr.scrollIntoView({ block: 'nearest' }); const field = tr.querySelector('input'); field.focus(); field.select(); });
$('staff').addEventListener('click', e => { if (e.target.closest('button')) {
    e.target.closest('tr')?.remove();
    updateStaffCount();
} });
function addAttendance(a = ['12:00', 4, 0, 4, 0, 0, 6, 0, 10], base = false) { let tr = document.createElement('tr'); tr.dataset.base = base ? '1' : '0'; tr.innerHTML = `<td>${base ? 'Daily bookings' : `<input type=time value="${esc(a[0])}"><select aria-label="Snapshot type"><option value="forecast">Forecast</option><option value="actual">Actual</option></select>`}</td>` + rooms.map((r, i) => `<td><input type=number min=0 value="${esc(a[1 + i * 2])}"> / <input type=number min=0 value="${esc(a[2 + i * 2])}"></td>`).join('') + `<td>${base ? '' : `<button onclick="this.closest('tr').remove()">×</button>`}</td>`; tr.querySelectorAll('input[type=number]').forEach((x, i) => x.setAttribute('aria-label', rooms[Math.floor(i / 2)] + (i % 2 ? ' age 3+' : ' under 3'))); tr.querySelector('input[type=time]')?.setAttribute('aria-label', 'Snapshot time'); $('attendance').append(tr); }
[["Educator 1", "Toddlers", "06:30", "14:30", "Room", "14:30", "Both", 120], ["Educator 2", "Nursery", "07:00", "15:00", "Room", "14:30", "Both", 0], ["Educator 3", "Nursery", "08:00", "16:00", "Room", "14:30", "Both", 0], ["Educator 4", "Toddlers", "08:00", "16:00", "Room", "14:30", "Both", 0], ["Educator 5", "Kinder", "08:15", "16:15", "Room", "14:30", "Both", 0], ["Educator 6", "Kinder", "08:30", "16:30", "Room", "14:30", "Both", 0], ["Educator 7", "Kinder", "09:00", "17:00", "Room", "14:30", "Both", 0], ["Educator 8", "Toddlers", "09:30", "17:30", "Floater", "14:30", "Both", 0], ["Educator 9", "Pre-Kinder", "10:00", "18:30", "Room", "14:30", "Both", 0], ["Educator 10", "Nursery", "10:00", "18:30", "Floater", "15:00", "Both", 0]].forEach(addStaff);
addAttendance(['00:00', 9, 0, 8, 0, 0, 10, 0, 22], true);
function generate() {
    let blank = [...document.querySelectorAll(".settings input[type=number],#pattern input[type=number],#staff input[type=number],#attendance input[type=number],#capacities input[type=number]")].find(x => x.value.trim() === "");
    if (blank)
        throw Error("Complete all numeric fields; zero must be entered explicitly.");
    let staff = [...$('staff').rows].map((r, i) => { let a = [...r.querySelectorAll('input,select')].map(x => x.value); return { id: i, name: a[0], room: rooms.indexOf(a[1]), s: mins(a[2]), e: mins(a[3]), float: a[4] === 'Floater', ret: mins(a[5]), breaks: a[6], due: +a[7], self: r.querySelectorAll("input[type=checkbox]")[0].checked, selfTime: mins(a[9]), completed: r.querySelectorAll("input[type=checkbox]")[1].checked }; }).sort((a, b) => a.s - b.s || a.id - b.id);
    let att = [...$('attendance').rows].map(r => { let a = [...r.querySelectorAll('input')].map(x => x.value); return { t: r.dataset.base === '1' ? 0 : mins(a.shift()), n: a.map(Number), kind: r.dataset.base === '1' ? 'base' : r.querySelector('select').value }; }).sort((a, b) => a.t - b.t);
    let paid = +$('paid').value, meal = +$('meal').value, earliest = mins($('earliest').value), style = $('style').value, modeAtt = $('attMode').value;
    let pattern = patternDefaults.map((_, i) => ({ t: mins($('pt' + i).value), p: +$('pp' + i).value })).sort((a, b) => a.t - b.t);
    if (![paid, meal].every(n => n > 0 && n % 5 === 0) || !Number.isFinite(earliest) || earliest % 5 || ![+$('ratioU').value, +$('ratioO').value].every(n => Number.isInteger(n) && n > 0) || pattern.some(x => !Number.isFinite(x.t) || x.t % 5 || !Number.isFinite(x.p) || x.p < 0 || x.p > 100)) {
        throw Error('Check break durations, ratios and forecast settings.');
    }
    let begin = mins($('begin').value), delay = +$('delay').value, gap = +$('gap').value, max = +$('maxwork').value, tail = +$('tail').value;
    let floats = staff.filter(x => x.float);
    let early = mins($("earlyLunch").value), late = mins($("lateLunch").value), targetEnd = mins($("targetEnd").value);
    let preferred = x => x.s <= 420 ? early : x.s >= 600 ? late : Math.min(late, early + Math.round((x.s - 420) / 15) * 15);
    let inputIssues = [];
    let checkTime = (v, label) => { if (!Number.isFinite(v) || v % 5)
        inputIssues.push(label + ': enter a time in five-minute increments.'); };
    if (!staff.length)
        inputIssues.push('Add at least one educator.');
    for (let x of staff) {
        let label = 'Educator ' + (x.id + 1) + ' (' + x.name + ')';
        checkTime(x.s, label + ' start');
        checkTime(x.e, label + ' finish');
        if (x.e <= x.s)
            inputIssues.push(label + ': finish must be after start.');
        if (x.float)
            checkTime(x.ret, label + ' return to room');
        if (!Number.isFinite(x.due) || x.due < 0 || x.due > 120 || x.due % 5)
            inputIssues.push(label + ': programming must be 0–120 minutes in five-minute increments.');
    }
    att.forEach((x, i) => { checkTime(x.t, 'Attendance snapshot ' + (i + 1)); if (x.n.some(n => !Number.isInteger(n) || n < 0))
        inputIssues.push('Attendance snapshot ' + (i + 1) + ': child counts must be nonnegative whole numbers.'); });
    [[begin, 'Break list start'], [early, 'Preferred early lunch'], [late, 'Preferred late lunch'], [targetEnd, 'Target finish']].forEach(([v, l]) => checkTime(v, l));
    [[delay, 'First break delay'], [gap, 'Minimum gap'], [max, 'Maximum continuous work'], [tail, 'Time after lunch']].forEach(([v, l]) => { if (!Number.isFinite(v) || v < 0 || v % 5)
        inputIssues.push(l + ': use nonnegative five-minute increments.'); });
    if (max < 30)
        inputIssues.push('Maximum continuous work must be at least 30 minutes.');
    if (inputIssues.length) {
        $('results').innerHTML = '<div class="card warn"><strong>Please correct these inputs:</strong><ul>' + inputIssues.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul>Your roster is retained. Correct the fields and generate again.</div>';
        throw Error(inputIssues.join(' | '));
    }
    let start = Math.min(...staff.map(x => x.s)), end = Math.max(...staff.map(x => x.e));
    let attendanceAt = t => { let base = att[0].n, manual = att.filter(x => x.kind === 'forecast' && x.t <= t).at(-1), actual = att.find(x => x.kind === 'actual' && x.t === t); if (modeAtt === 'actual' && actual)
        return actual.n; if (manual)
        return manual.n; if (modeAtt === 'book')
        return base; let p = pattern.filter(x => x.t <= t).at(-1)?.p ?? 100; return base.map(n => Math.ceil(n * p / 100)); };
    let combinations = readCombos();
    let groups = t => { let g = [0, 1, 2, 3]; for (let z of combinations.filter(z => z.s <= t && t < z.e)) {
        let a = g[z.a], b = g[z.b];
        g = g.map(v => v === b ? a : v);
    } return g; };
    let needs = t => { let n = attendanceAt(t), g = groups(t); return rooms.map((_, i) => { let u = 0, o = 0; for (let j = 0; j < 4; j++)
        if (g[j] === i) {
            u += n[2 * j];
            o += n[2 * j + 1];
        } return mixedNeed(u, o, +$('ratioU').value, +$('ratioO').value); }); };
    let events = [];
    let active = (x, t) => x.s <= t && t < x.e;
    let busy = (id, t, ev) => ev.some(z => z.s <= t && t < z.e && (z.who === id || z.cover === id));
    let counts = (t, ev) => { let c = [0, 0, 0, 0]; for (let x of staff) {
        if (!active(x, t) || ev.some(z => z.who === x.id && z.s <= t && t < z.e))
            continue;
        let covering = ev.find(z => z.cover === x.id && z.s <= t && t < z.e);
        if (covering)
            c[covering.room]++;
        else if (!x.float || t >= x.ret)
            c[x.room]++;
    } let g = groups(t), out = [0, 0, 0, 0]; c.forEach((v, i) => out[g[i]] += v); return out; };
    let safe = (z, ev) => { for (let t = z.s; t < z.e; t += 5) {
        let n = needs(t), before = counts(t, ev), after = counts(t, [...ev, z]);
        if (after.some((v, i) => v < n[i] && (v < before[i] || groups(t)[z.room] === i)))
            return false;
    } return true; };
    let free = (id, s, e, ev) => { for (let t = s; t < e; t += 5)
        if (busy(id, t, ev))
            return false; return true; };
    function solve(mode) {
        let ev = [], missing = [];
        let jobs = staff.map(x => ({ x, types: x.breaks === 'Both' ? ['Paid break', 'Lunch'] : x.breaks === '20 only' ? ['Paid break'] : x.breaks === '30 only' ? ['Lunch'] : [], done: [] }));
        for (let j of jobs) {
            let x = j.x;
            if (!x.self && !x.completed)
                continue;
            let t = x.selfTime, z = { who: x.id, cover: null, room: x.room, s: t, e: t + paid, type: 'Paid break', self: true, completed: x.completed };
            if (x.completed) {
                if (!Number.isFinite(t) || t % 5 || t < x.s || z.e > x.e)
                    throw Error(x.name + ' — completed break requires a valid time within shift');
                if (!safe(z, ev))
                    missing.push(x.name + ' — historical completed break: review recorded coverage');
                ev.push(z);
                j.done.push(z);
                j.types = j.types.filter(k => k !== 'Paid break');
                continue;
            }
            if (j.types[0] !== 'Paid break' || x.float || !Number.isFinite(t) || t % 5 || t < x.s + delay || t > x.s + max || z.e > Math.min(x.e, begin) || !safe(z, ev)) {
                missing.push(x.name + ' — planned self-covered break not supported; retained in queue');
                continue;
            }
            ev.push(z);
            j.done.push(z);
            j.types.shift();
        }
        while (jobs.some(j => j.types.length)) {
            let ready = jobs.filter(j => j.types.length).map(j => { let lunch = j.types[0] === 'Lunch', d = lunch ? meal : paid, prev = j.done.at(-1), lo = Math.max(begin, prev ? prev.e + gap : j.x.s + delay, lunch && mode !== 2 ? earliest : 0), hi = Math.min(j.x.e - d - (lunch ? tail : 0), (prev ? prev.e : j.x.s) + max); if (!lunch && j.types.length === 2)
                hi = Math.min(hi, j.x.e - tail - meal - gap - paid); return { j, lunch, d, lo, hi }; }).sort((a, b) => ($('order20').checked ? Number(a.lunch) - Number(b.lunch) : 0) || (mode === 1 ? a.hi - b.hi : a.j.x.s - b.j.x.s) || a.hi - b.hi);
            let { j, lunch, d, lo, hi } = ready[0], x = j.x, found = null, times = [];
            for (let t = Math.ceil(lo / 5) * 5; t <= hi; t += 5)
                times.push(t);
            let pref = lunch ? preferred(x) : lo;
            let cost = t => Math.abs(t - pref) * (style === 'Efficiency' ? 0.3 : 1) + Math.max(0, t + d - targetEnd) * 8 + (lunch && $('order20').checked && ev.some(z => z.type === 'Paid break' && z.e > t) ? 40 : 0);
            times.sort((a, b) => cost(a) - cost(b) || a - b);
            for (let t of times) {
                if (found)
                    break;
                if (!free(x.id, t, t + d, ev) || j.types.length === 1 && x.e - t - d > max)
                    continue;
                let candidates = x.float && t + d <= Math.min(x.ret, x.e) ? [null] : [...floats.filter(f => f.id !== x.id && t >= f.s && t + d <= Math.min(f.e, f.ret) && free(f.id, t, t + d, ev)), null];
                for (let f of candidates) {
                    let z = { who: x.id, cover: f?.id ?? null, room: x.room, s: t, e: t + d, type: j.types[0] };
                    if (!f && !(x.float && t + d <= x.ret) && Array.from({ length: d / 5 }, (_, i) => t + i * 5).some(q => counts(q, [...ev, z])[groups(q)[x.room]] < needs(q)[groups(q)[x.room]]))
                        continue;
                    if (x.float && $('stagger').checked && mode !== 2 && ev.some(v => floats.some(k => k.id === v.who) && v.s < z.e && v.e > z.s))
                        continue;
                    if (safe(z, ev)) {
                        found = z;
                        break;
                    }
                }
            }
            j.types.shift();
            if (found) {
                ev.push(found);
                j.done.push(found);
            }
            else {
                missing.push(x.name + ' — ' + (lunch ? 'lunch' : 'paid break') + ' could not be allocated; review attendance, coverage or timing rules');
            }
        }
        return { ev, missing };
    }
    let tries = [solve(0), solve(1), solve(2)];
    let score = r => r.ev.reduce((sum, z) => sum + (z.type === "Lunch" ? Math.abs(z.s - preferred(staff.find(x => x.id === z.who))) : 0) + Math.max(0, z.e - targetEnd) * 5, 0);
    tries.sort((a, b) => a.missing.length - b.missing.length || score(a) - score(b));
    events = tries[0].ev;
    let missing = tries[0].missing;
    for (let x of staff.filter(x => x.due > 0)) {
        let found = false, d = x.due;
        for (let t = Math.max(begin, x.s); t + d <= x.e && !found; t += 5) {
            if (!free(x.id, t, t + d, events))
                continue;
            for (let f of [...floats.filter(f => f.id !== x.id), null]) {
                if (f && (t < f.s || t + d > Math.min(f.e, f.ret) || !free(f.id, t, t + d, events)))
                    continue;
                let z = { who: x.id, cover: f?.id ?? null, room: x.room, s: t, e: t + d, type: 'Programming' };
                if (safe(z, events)) {
                    events.push(z);
                    found = true;
                    break;
                }
            }
        }
        if (!found)
            missing.push(x.name + ' — ' + d + ' minutes programming remains outstanding');
    }
    let warnings = [];
    for (let x of staff) {
        let b = events.filter(z => z.who === x.id && z.type !== 'Programming').sort((a, b) => a.s - b.s);
        let required = x.breaks === 'Both' ? ['Paid break', 'Lunch'] : x.breaks === '20 only' ? ['Paid break'] : x.breaks === '30 only' ? ['Lunch'] : [];
        for (let k of required)
            if (b.filter(z => z.type === k && z.e - z.s === (k === 'Lunch' ? meal : paid)).length !== 1)
                warnings.push(x.name + ' — validation: missing or incorrect ' + k);
        for (let i = 0; i < b.length; i++) {
            let z = b[i];
            if (z.s < x.s + delay || z.e > x.e || i && z.s - b[i - 1].e < gap || z.type === 'Lunch' && (x.e - z.e < tail))
                warnings.push(x.name + ' — validation: break timing conflict');
        }
    }
    for (let z of events.filter(z => z.type === "Lunch" && z.s < earliest))
        warnings.push(staff.find(x => x.id === z.who).name + " — lunch earlier than preferred; review timing");
    for (let z of events.filter(z => z.type !== "Programming" && !z.self && z.e > targetEnd))
        warnings.push(staff.find(x => x.id === z.who).name + " — break extends beyond preferred list finish");
    for (let x of staff) {
        let b = events.filter(z => z.who === x.id && z.type !== 'Programming').sort((a, b) => a.s - b.s), p = x.s;
        for (let z of b) {
            if (z.s - p > max)
                warnings.push(x.name + ' exceeds continuous work limit');
            p = z.e;
        }
        if (x.e - p > max)
            warnings.push(x.name + ' exceeds continuous work limit before finish');
    }
    let ratioRows = [];
    for (let t = start; t < end; t += 5) {
        let n = attendanceAt(t), u = n.filter((_, i) => i % 2 === 0).reduce((a, b) => a + b, 0), o = n.filter((_, i) => i % 2 === 1).reduce((a, b) => a + b, 0), whole = mixedNeed(u, o, +$('ratioU').value, +$('ratioO').value), oper = needs(t).reduce((a, b) => a + b, 0), working = counts(t, events).reduce((a, b) => a + b, 0), short = needs(t).reduce((sum, v, i) => sum + Math.max(0, v - counts(t, events)[i]), 0), last = ratioRows.at(-1);
        if (last && last.u === u && last.o === o && last.whole === whole && last.oper === oper && last.working === working && last.short === short)
            last.e = t + 5;
        else
            ratioRows.push({ s: t, e: t + 5, u, o, whole, oper, working, short });
    }
    let deficits = [];
    for (let t = start; t < end; t += 5) {
        let c = counts(t, events), n = needs(t);
        for (let i = 0; i < 4; i++)
            if (c[i] < n[i]) {
                let last = deficits.find(z => z.room === i && z.e === t && z.short === n[i] - c[i]);
                if (last && !(modeAtt === 'actual' && att.some(a => a.kind === 'actual' && (a.t === t || a.t === t - 5))))
                    last.e = t + 5;
                else
                    deficits.push({ room: i, s: t, e: t + 5, short: n[i] - c[i] });
            }
    }
    let name = id => staff.find(x => x.id === id)?.name || 'Own break';
    let rows = events.sort((a, b) => a.s - b.s || a.who - b.who);
    let breaks = rows.filter(z => z.type !== 'Programming'), program = rows.filter(z => z.type === 'Programming');
    let table = arr => `<table><thead><tr><th>Time</th><th>Educator</th><th>Activity</th><th>Room</th><th>Cover</th></tr></thead><tbody>${arr.map(z => `<tr><td>${fmt(z.s)}–${fmt(z.e)}</td><td>${esc(name(z.who))}</td><td>${z.type}</td><td>${rooms[z.room]}</td><td>${z.self ? (z.completed ? 'Self-covered (completed)' : 'Self-covered (planned)') : z.cover === null && !staff.find(x => x.id === z.who).float ? 'Internal room coverage' : esc(name(z.cover))}</td></tr>`).join('')}</tbody></table>`;
    let issues = [...new Set([...missing, ...warnings])];
    $('results').innerHTML = `<div class="grid" style="margin-top:18px">${[['Breaks scheduled', breaks.length], ['Programming hours', program.reduce((s, z) => s + z.e - z.s, 0) / 60], ['Coverage deficit periods', deficits.length], ['Scheduling warnings', issues.length]].map(([a, b]) => `<div class=card><p>${a}</p><div class=metric>${b}</div></div>`).join('')}</div><div class=card><h2>Room-based staffing timeline</h2><p>Forecast or booking figures are not actual attendance. Working count excludes unassigned floaters, breaks and programming.</p><div style="overflow:auto"><table><thead><tr><th>Time</th><th>Under 3</th><th>3+</th><th>Whole service (reference only)</th><th>Room/group min.</th><th>Assigned working</th><th>Local staffing shortfall</th></tr></thead><tbody>${ratioRows.map(r => `<tr><td>${fmt(r.s)}–${fmt(r.e)}</td><td>${r.u}</td><td>${r.o}</td><td>${r.whole}</td><td>${r.oper}</td><td>${r.working}</td><td>${r.short}</td></tr>`).join('')}</tbody></table></div></div><div class=card><h2>Schedule timeline</h2>${staff.map(x => `<div class=line><span>${esc(x.name)}</span><div class=track>${rows.filter(z => z.who === x.id || z.cover === x.id).map(z => `<div class=bar style="left:${(z.s - start) / (end - start) * 100}%;width:${(z.e - z.s) / (end - start) * 100}%;background:${z.type === 'Programming' ? '#a2d6c1' : z.type === 'Lunch' ? '#aabce9' : '#f2cf91'}" title="${fmt(z.s)}–${fmt(z.e)} ${esc(name(z.who))}">${fmt(z.s)} ${z.type}</div>`).join('')}</div></div>`).join('')}<p>${fmt(start)} – ${fmt(end)} · Bars include coverage duties.</p></div><div class=card><h2>Break lists</h2>${floats.map(f => `<h3>${esc(f.name)} — coverage until ${fmt(f.ret)}</h3>${table(breaks.filter(z => z.cover === f.id || (z.cover === null && z.who === f.id)))}`).join('')}<h3>Internal room coverage</h3>${table(breaks.filter(z => z.cover === null && !z.self && !floats.some(f => f.id === z.who)))}<h3>Morning self-covered breaks</h3>${table(breaks.filter(z => z.self))}</div><div class=card><h2>Educator entitlement tracker</h2><table><thead><tr><th>Educator</th><th>Paid break</th><th>Lunch</th><th>Programming minutes allocated / due</th></tr></thead><tbody>${staff.map(x => { let status = k => { let z = breaks.find(z => z.who === x.id && z.type === k); return z ? (z.completed ? 'Completed' : 'Scheduled') : (x.breaks === 'Both' || x.breaks === (k === 'Lunch' ? '30 only' : '20 only') ? 'Not allocated' : 'Not required'); }; return `<tr><td>${esc(x.name)}</td><td>${status('Paid break')}</td><td>${status('Lunch')}</td><td>${program.filter(z => z.who === x.id).reduce((s, z) => s + z.e - z.s, 0)} / ${x.due}</td></tr>`; }).join('')}</tbody></table></div><div class=card><h2>Programming list</h2>${program.length ? table(program) : '<p>No requested programming block allocated.</p>'}</div><div class=card><h2>Review before use</h2>${issues.length ? issues.map(x => `<p class=warn>${esc(x)}</p>`).join('') : '<p class=good>No break timing warnings found; check coverage separately.</p>'}${deficits.map(z => `<p class=warn>${rooms[z.room]} ${fmt(z.s)}–${fmt(z.e)}: ${z.short} additional educator(s) indicated by ${modeAtt === 'actual' && att.some(a => a.kind === 'actual' && a.t === z.s) && z.e === z.s + 5 ? 'actual snapshot' : modeAtt === 'book' ? 'booking plan' : 'forecast'}.</p>`).join('')}<p>Room/group numerical checks govern scheduling. Whole-service minimum is reference only and never authorises coverage. Local shortages cannot be offset by surplus in another room. Existing shortages are flagged, not repaired. Floaters' own breaks before return assume they are not counted in room staffing. Three heuristic scheduling passes prioritise morning 20s and preferred lunch windows; earliest lunch is preferred; fallback may schedule earlier with warning. Existing shortages remain warnings. Scheduling may miss feasible arrangements. Floater return times are manual and remain hard limits. Programming can be adjacent to breaks but is not yet jointly optimised with them. Enter realistic morning attendance adjustments to validate self-coverage. Programming due is manually entered; no weekly persistence. Programming is allocated only when entered as due. No qualification or supervision checks.</p></div>`;
}
function refreshSchedule() {
    $('results').classList.remove('stale');
    $('results').replaceChildren();
    $('refreshStatus').textContent = 'Generating schedule…';
    try {
        generate();
        $('refreshStatus').textContent = 'Schedule refreshed at ' + new Date().toLocaleTimeString();
    }
    catch (e) {
        $('results').textContent = 'Schedule could not be generated: ' + e.message;
        $('refreshStatus').textContent = 'Please correct inputs and try again.';
    }
}
function markDirty() { $('refreshStatus').textContent = 'Inputs changed — tap Generate / refresh schedule.'; $('results').classList.add('stale'); }
$('regenerate').addEventListener('click', refreshSchedule);
$('inputs').addEventListener('input', e => { if (e.target.id !== 'profileName')
    markDirty(); });
$('inputs').addEventListener('change', e => { if (e.target.id !== 'profileName')
    markDirty(); });
new MutationObserver(markDirty).observe($('staff'), { childList: true });
new MutationObserver(markDirty).observe($('attendance'), { childList: true });
$('pattern').innerHTML = patternDefaults.map(([t, p], i) => `<label style="display:inline-block;margin:5px"><input aria-label="Forecast time ${i + 1}" id="pt${i}" type="time" value="${t}"><input aria-label="Forecast percentage ${i + 1}" id="pp${i}" type="number" min="0" max="100" value="${p}">%</label>`).join('');
$('actualAdd').onclick = () => { let now = new Date(), t = fmt(now.getHours() * 60 + Math.floor(now.getMinutes() / 5) * 5); addAttendance([t, ...[...$('attendance').lastElementChild.querySelectorAll('input[type=number]')].map(x => x.value)]); let r = $('attendance').lastElementChild; r.querySelector('select').value = 'actual'; $('attMode').value = 'actual'; markDirty(); };
const caps = [8, 16, 11, 33];
$('capacities').innerHTML = rooms.map((r, i) => `<label style="display:inline-block;margin:6px">${r} capacity <input id="cap${i}" type="number" min="0" value="${caps[i]}"></label>`).join('');
function snapshotRows() { return [...$('attendance').rows]; }
function updateSnapshots() { let sel = $('balanceSnapshot'), old = sel.value; sel.innerHTML = snapshotRows().map((r, i) => `<option value="${i}">${i === 0 ? 'Daily bookings' : esc(r.querySelector('input').value)}</option>`).join(''); if ([...sel.options].some(o => o.value === old))
    sel.value = old; }
 $('saveStatus').setAttribute('role', 'status');
 $('saveStatus').setAttribute('aria-live', 'polite');
function roomNeed(n, i) { return mixedNeed(n[2 * i], n[2 * i + 1], Number($("ratioU").value), Number($("ratioO").value)); }
function opportunities(n, cap) { let out = []; for (let i = 0; i < 3; i++) {
    let j = i + 1;
    for (let age = 0; age < 2; age++) {
        if (n[2 * i + age] < 1 || n[2 * j] + n[2 * j + 1] >= cap[j])
            continue;
        let m = n.slice();
        m[2 * i + age]--;
        m[2 * j + age]++;
        if (m[2 * i] + m[2 * i + 1] > cap[i])
            continue;
        let before = roomNeed(n, i) + roomNeed(n, j), after = roomNeed(m, i) + roomNeed(m, j);
        if (after < before)
            out.push({ i, j, age, m, before, after });
    }
} return out; }
function scanBalance() { updateSnapshots(); let row = snapshotRows()[+$('balanceSnapshot').value]; let fields = [...row.querySelectorAll('input[type=number]')], n = fields.map(x => Number(x.value)), cap = rooms.map((_, i) => Number($('cap' + i).value)); let dest = $('balanceResults'); dest.replaceChildren(); if ([...n, ...cap].some(x => !Number.isInteger(x) || x < 0)) {
    dest.textContent = 'Enter valid whole-number attendance and capacities.';
    return;
} let total = rooms.reduce((a, _, i) => a + roomNeed(n, i), 0); let summary = document.createElement('p'); summary.textContent = 'Current separate-room numerical minimum: ' + total + ' educators. ' + rooms.filter((_, i) => n[2 * i] + n[2 * i + 1] > cap[i]).map(r => r + ' exceeds entered capacity.').join(' '); dest.append(summary); let options = opportunities(n, cap); if (!options.length) {
    dest.append('No single-child upward transition reduces the separate-room numerical minimum in this snapshot.');
    return;
} for (let o of options) {
    let card = document.createElement('div');
    card.className = 'card';
    card.innerHTML = `<h3>${rooms[o.i]} → ${rooms[o.j]}</h3><p>One ${o.age ? 'aged 3+' : 'under-three'} child; age band stays unchanged.</p><p>${rooms[o.i]}: ${n[2 * o.i] + n[2 * o.i + 1]} → ${o.m[2 * o.i] + o.m[2 * o.i + 1]} children · ${rooms[o.j]}: ${n[2 * o.j] + n[2 * o.j + 1]} → ${o.m[2 * o.j] + o.m[2 * o.j + 1]} children</p><strong>Potential reduction: ${o.before - o.after} educator(s) in separate-room numerical minimum</strong><p>This does not establish that an educator is available for release.</p>`;
    let label = document.createElement('label'), check = document.createElement('input');
    check.type = 'checkbox';
    label.append(check, ' Manager confirms transition is suitable and approved');
    let btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'primary';
    btn.textContent = 'Apply to selected snapshot';
    btn.disabled = true;
    check.onchange = () => btn.disabled = !check.checked;
    btn.onclick = () => { if (!check.checked || fields.some((f, i) => Number(f.value) !== n[i])) {
        scanBalance();
        return;
    } o.m.forEach((v, i) => fields[i].value = v); markDirty(); scanBalance(); refreshSchedule(); };
    card.append(label, document.createElement('br'), btn);
    dest.append(card);
} }
$('scanBalance').onclick = scanBalance;
$('balanceSnapshot').onchange = scanBalance;
$('inputs').addEventListener('input', () => { $('balanceResults').replaceChildren(); });
new MutationObserver(() => { updateSnapshots(); $('balanceResults').replaceChildren(); }).observe($('attendance'), { childList: true });
updateSnapshots();
function collectLocalPack() { return { combos: readCombos(), settings: [...document.querySelectorAll('.settings input,.settings select,#capacities input,#pattern input,#attMode')].map(x => [x.id, x.type === 'checkbox' ? x.checked : x.value]), staff: [...$('staff').rows].map(r => [...r.querySelectorAll('input,select')].map(x => x.type === 'checkbox' ? x.checked : x.value)), att: snapshotRows().map(r => ({ base: r.dataset.base === '1', kind: r.querySelector('select')?.value, v: [...r.querySelectorAll('input')].map(x => x.value) })) }; }
function validatePlannerBackup(pack) {
    const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
    const validTime = value => typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
    const validCounts = values => values.every(value => typeof value === 'string' && /^\d+$/.test(value));
    if (!record(pack) || !Array.isArray(pack.settings) || !Array.isArray(pack.staff) || !Array.isArray(pack.att))
        throw Error('Invalid planner backup structure.');
    if (!Array.isArray(pack.combos)) {
        if (pack.combos !== undefined)
            throw Error('Invalid planner room combinations.');
        pack.combos = [];
    }
    if (!pack.settings.every(row => Array.isArray(row) && row.length === 2 && typeof row[0] === 'string' && ['string', 'boolean'].includes(typeof row[1])))
        throw Error('Planner backup contains invalid settings.');
    if (!pack.staff.every(row => Array.isArray(row) && row.length >= 8 && row.every(value => ['string', 'boolean'].includes(typeof value))))
        throw Error('Planner backup contains an invalid educator row.');
    if (!pack.att.length || !pack.att.every(row => record(row) && typeof row.base === 'boolean' && Array.isArray(row.v) && (row.base ? row.v.length === 8 && validCounts(row.v) : row.v.length === 9 && validTime(row.v[0]) && validCounts(row.v.slice(1)) && ['forecast', 'actual'].includes(row.kind))))
        throw Error('Planner backup contains invalid attendance rows.');
    if (!pack.att.some(row => row.base))
        throw Error('Planner backup is missing daily bookings.');
    if (!pack.combos.every(row => record(row) && Number.isInteger(row.a) && Number.isInteger(row.b) && row.a >= 0 && row.a < rooms.length && row.b >= 0 && row.b < rooms.length && row.a !== row.b && Number.isInteger(row.s) && Number.isInteger(row.e) && row.s >= 0 && row.e <= 1440 && row.e > row.s))
        throw Error('Planner backup contains an invalid room combination.');
    return pack;
}
function saveLocal() { try {
    if (plannerStorageUnreadable) {
        $('saveStatus').textContent = 'Saved planner could not be restored; existing data remains untouched.';
        return;
    }
    let pack = collectLocalPack();
    localStorage.setItem('ratioflow-v7', JSON.stringify(pack));
    $('saveStatus').textContent = 'Saved on this browser';
}
catch (e) {
    $('saveStatus').textContent = 'Local saving unavailable';
} }
function loadLocal() { try {
    let raw = localStorage.getItem('ratioflow-v7');
    if (!raw)
        return;
    let p = validatePlannerBackup(JSON.parse(raw));
    loadedPlannerPack = p;
    p.settings.forEach(([id, v]) => { if ($(id)) {
        if ($(id).type === 'checkbox')
            $(id).checked = v;
        else
            $(id).value = v;
    } });
    $('staff').replaceChildren();
    p.staff.forEach(a => { let r = addStaff(a.slice(0, 8)); [...r.querySelectorAll('input,select')].forEach((x, i) => { if (x.type === 'checkbox')
        x.checked = !!a[i];
    else
        x.value = a[i]; }); });
    $('attendance').replaceChildren();
    p.att.forEach(a => { addAttendance(a.base ? ['00:00', ...a.v] : a.v, a.base); if (!a.base)
        $('attendance').lastElementChild.querySelector('select').value = a.kind || 'forecast'; });
    updateSnapshots();
}
catch (e) {
    plannerStorageUnreadable = true;
    $('saveStatus').textContent = 'Saved planner could not be restored; existing data remains untouched.';
} }
$('saveLocal').onclick = saveLocal;
$('clearLocal').onclick = () => { try {
    localStorage.removeItem('ratioflow-v7');
    plannerStorageUnreadable = false;
    loadedPlannerPack = null;
    $('saveStatus').textContent = 'Saved copy removed';
}
catch (e) {
    $('saveStatus').textContent = 'Storage unavailable';
} };
window.RatioFlowPlanner = {
    exportBackup() {
        if (plannerStorageUnreadable)
            throw Error('Saved planner could not be restored; the original data was left untouched.');
        return collectLocalPack();
    },
    validateBackup: validatePlannerBackup,
    restoreBackup(pack) {
        localStorage.setItem('ratioflow-v7', JSON.stringify(validatePlannerBackup(pack)));
        location.reload();
    }
};
loadLocal();
(loadedPlannerPack?.combos || []).forEach(addCombination);
function mixedNeed(u, o, ru = 4, ro = 11) { let a = Math.ceil(u / ru); return a + Math.ceil(Math.max(0, o - (a * ru - u)) / ro); }
function readCombos() { return [...$('combos').children].map((r, i) => { let [a, b] = [...r.querySelectorAll('select')].map(x => +x.value), [s, e] = [...r.querySelectorAll('input')].map(x => mins(x.value)); if (a === b || !Number.isFinite(s) || !Number.isFinite(e) || s % 5 || e % 5 || e <= s)
    throw Error('Room combination ' + (i + 1) + ': choose different rooms and valid five-minute times.'); return { a, b, s, e }; }); }
function addCombination(v = { a: 0, b: 1, s: 390, e: 480 }) { let r = document.createElement('div'); r.className = 'grid'; r.style.margin = '12px 0'; let options = rooms.map((n, i) => `<option value="${i}">${n}</option>`).join(''); r.innerHTML = `<label>Room A<select>${options}</select></label><label>Room B<select>${options}</select></label><label>From<input type="time" value="${fmt(v.s)}"></label><label>Until<input type="time" value="${fmt(v.e)}"></label><button type="button">Remove</button>`; let sel = r.querySelectorAll('select'); sel[0].value = v.a; sel[1].value = v.b; r.querySelector('button').onclick = () => { r.remove(); markDirty(); }; r.onchange = markDirty; $('combos').append(r); markDirty(); }
function updateMix() { let [u, o, e] = ['mixU', 'mixO', 'mixE'].map(k => +$(k).value); if ([u, o, e].some(n => !Number.isInteger(n) || n < 0)) {
    $('mixResult').textContent = 'Enter nonnegative whole numbers.';
    return;
} let ru = +$('ratioU').value, ro = +$('ratioO').value; if (![ru, ro].every(n => Number.isInteger(n) && n > 0))
    return; let n = mixedNeed(u, o, ru, ro); $('mixResult').innerHTML = `<div class="grid"><div><p>Mixed minimum</p><div class="metric">${n}</div></div><div><p>Separate age groups</p><div class="metric">${Math.ceil(u / ru) + Math.ceil(o / ro)}</div></div><div><p>${e >= n ? 'Potential numerical surplus' : 'Numerical shortfall'}</p><div class="metric">${Math.abs(e - n)}</div></div></div><p>Same physical group only. Using configured ratios 1:${ru} and 1:${ro}. Not approval to release staff.</p>`; }
$('addCombo').onclick = () => addCombination();
['mixU', 'mixO', 'mixE', 'ratioU', 'ratioO'].forEach(k => $(k).addEventListener('input', updateMix));
$('mixBookings').onclick = () => { let n = [...$('attendance').rows[0].querySelectorAll('input[type=number]')].map(x => +x.value); let i = +$('mixRoom').value; $('mixU').value = n[2 * i]; $('mixO').value = n[2 * i + 1]; updateMix(); };
updateMix();
setTimeout(refreshSchedule, 0);
