const rooms = ['Nursery', 'Toddlers', 'Pre-Kinder', 'Kinder'];
const breakStaffRoom = 'Break staff';
const patternDefaults = [['06:30', 10], ['07:30', 30], ['08:30', 65], ['09:30', 100], ['14:30', 90], ['15:30', 75], ['16:30', 45], ['17:30', 20], ['18:00', 10]];
let plannerStorageUnreadable = false, loadedPlannerPack = null, latestReviewModel = null, previewCandidate = null;
const $ = id => document.getElementById(id);
const mins = s => { let a = s.split(':').map(Number); return a[0] * 60 + a[1]; };
const fmt = n => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const opts = (a, v) => a.map(x => `<option ${x === v ? 'selected' : ''}>${x}</option>`).join('');
function normalizeStaffRow(values) {
    let row = [...values];
    if (row.length >= 12)
        return [...row.slice(0, 5), row[6], row[7], ...row.slice(8)];
    if (row.length === 8)
        return [...row.slice(0, 5), row[6], row[7]];
    return row;
}
function addStaff(values = ['New educator', 'Nursery', '08:00', '16:00', 'Room', 'Both', 0]) {
    let a = normalizeStaffRow(values), room = a[1] === breakStaffRoom ? breakStaffRoom : a[1], role = room === breakStaffRoom ? 'Floater' : a[4], tr = document.createElement('tr');
    tr.innerHTML = `<td><input type=text value="${esc(a[0])}"></td><td><select>${opts([...rooms, breakStaffRoom], room)}</select></td><td><input type=time value="${esc(a[2])}"></td><td><input type=time value="${esc(a[3])}"></td><td><select>${opts(['Room', 'Floater', 'Management relief'], role)}</select></td><td><select>${opts(['Both', '20 only', '30 only', 'None'], a[5])}</select></td><td><input type=number min=0 max=120 step=5 value="${esc(a[6])}"></td><td><input type="checkbox" aria-label="Self-covered 20"></td><td><input type=time aria-label="Morning break start"></td><td><input type=checkbox aria-label="Morning break completed"></td><td><input type=checkbox aria-label="Educator absent"></td><td><button type=button aria-label="Remove educator">Remove</button></td>`;
    ['Educator name', 'Usual room / destination', 'Start', 'Finish', 'Role', 'Breaks', 'Programming due (min)', 'Self-covered 20', 'Morning break start', 'Completed?', 'Absent today', 'Remove educator'].forEach((label, i) => { tr.cells[i].dataset.label = label; tr.cells[i].querySelector('input,select,button')?.setAttribute('aria-label', label); });
    $('staff').append(tr);
    updateStaffCount();
    return tr;
}
function updateStaffCount() { $('staffCount').textContent = $('staff').rows.length + ' educators'; }
$('addEducator').addEventListener('click', () => { const tr = addStaff(); tr.scrollIntoView({ block: 'nearest' }); const field = tr.querySelector('input'); field.focus(); field.select(); });
$('staff').addEventListener('click', e => { if (e.target.closest('button')) {
    e.target.closest('tr')?.remove();
    updateStaffCount();
} });
$('staff').addEventListener('change', e => {
    let row = e.target.closest('tr');
    if (!row)
        return;
    let room = row.querySelector('select');
    let role = row.querySelectorAll('select')[1];
    if (e.target === room && room.value === breakStaffRoom)
        role.value = 'Floater';
    else if (e.target === role && role.value === 'Room' && room.value === breakStaffRoom)
        room.value = rooms[0];
});
function addAttendance(a = ['12:00', '', '', '', '', '', '', '', ''], base = false) { let tr = document.createElement('tr'); tr.dataset.base = base ? '1' : '0'; tr.innerHTML = `<td>${base ? 'Daily bookings' : `<input type=time value="${esc(a[0])}"><select aria-label="Snapshot type"><option value="forecast">Forecast</option><option value="actual">Actual</option></select>`}</td>` + rooms.map((r, i) => `<td><input type=number min=0 value="${esc(a[1 + i * 2])}"> / <input type=number min=0 value="${esc(a[2 + i * 2])}"></td>`).join('') + `<td>${base ? '' : `<button onclick="this.closest('tr').remove()">×</button>`}</td>`; tr.querySelectorAll('input[type=number]').forEach((x, i) => x.setAttribute('aria-label', rooms[Math.floor(i / 2)] + (i % 2 ? ' age 3+' : ' under 3'))); tr.querySelector('input[type=time]')?.setAttribute('aria-label', 'Snapshot time'); $('attendance').append(tr); }
addAttendance(['00:00', ...Array(8).fill('')], true);
function generate() {
    const breakCutoff = 14 * 60 + 30;
    let blank = [...document.querySelectorAll(".settings input[type=number],#pattern input[type=number],#staff input[type=number],#attendance input[type=number]")].find(x => x.value.trim() === "");
    if (blank)
        throw Error("Complete all numeric fields; zero must be entered explicitly.");
    let recordedActivities = window.RatioFlowWorkspace?.completedActivities?.() || [];
    let aggregateActivities = (person, type) => {
        let intervals = recordedActivities
            .filter(activity => activity.person === person && activity.type === type)
            .map(activity => ({ s: mins(activity.start), e: mins(activity.end) }))
            .filter(interval => Number.isFinite(interval.s) && Number.isFinite(interval.e) && interval.e > interval.s)
            .sort((a, b) => a.s - b.s);
        let merged = [];
        for (let interval of intervals) {
            let last = merged.at(-1);
            if (last && interval.s <= last.e)
                last.e = Math.max(last.e, interval.e);
            else
                merged.push({ ...interval });
        }
        return {
            start: merged.length ? merged[0].s : NaN,
            duration: merged.length === 1 ? merged[0].e - merged[0].s : 0
        };
    };
    let staff = [...$('staff').rows].map((r, i) => {
        let a = [...r.querySelectorAll('input,select')].map(x => x.value), checks = r.querySelectorAll("input[type=checkbox]");
        let completed = recordedActivities.filter(activity => activity.person === a[0]);
        let paidActivity = aggregateActivities(a[0], 'Paid break');
        let lunchActivity = aggregateActivities(a[0], 'Lunch');
        return {
            id: i, name: a[0], room: Math.max(0, rooms.indexOf(a[1])), s: mins(a[2]), e: mins(a[3]),
            breakStaff: a[1] === breakStaffRoom,
            float: a[1] === breakStaffRoom || a[4] === 'Floater' || a[4] === 'Management relief', relief: a[4] === 'Management relief',
            ret: Math.min(mins(a[3]), breakCutoff), breaks: a[5], due: +a[6], self: checks[0].checked, selfTime: mins(a[8]),
            completed: checks[1].checked || Boolean(completed.some(activity => activity.type === 'Paid break')),
            paidCompleted: paidActivity.duration > 0,
            paidTime: paidActivity.start,
            paidDuration: paidActivity.duration,
            lunchCompleted: lunchActivity.duration > 0,
            lunchTime: lunchActivity.start,
            lunchDuration: lunchActivity.duration,
            absent: checks[2].checked
        };
    }).filter(x => !x.absent).sort((a, b) => a.s - b.s || a.id - b.id);
    let earlyFinishers = staff.filter(person => !person.float).sort((a, b) => a.s - b.s || a.id - b.id).slice(0, 2);
    staff.filter(person => person.breakStaff).sort((a, b) => a.s - b.s || a.id - b.id).forEach((person, index) => {
        person.handoverRoom = earlyFinishers[index]?.room ?? null;
    });
    let rosteredStaff = staff.length;
    let att = [...$('attendance').rows].map(r => { let a = [...r.querySelectorAll('input')].map(x => x.value); return { t: r.dataset.base === '1' ? 0 : mins(a.shift()), n: a.map(Number), kind: r.dataset.base === '1' ? 'base' : r.querySelector('select').value }; }).sort((a, b) => a.t - b.t);
    let paid = +$('paid').value, meal = +$('meal').value, earliest = mins($('earliest').value), style = $('style').value, modeAtt = $('attMode').value;
    let pattern = patternDefaults.map((_, i) => ({ t: mins($('pt' + i).value), p: +$('pp' + i).value })).sort((a, b) => a.t - b.t);
    if (![paid, meal].every(n => n > 0 && n % 5 === 0) || !Number.isFinite(earliest) || earliest % 5 || ![+$('ratioU').value, +$('ratioO').value].every(n => Number.isInteger(n) && n > 0) || pattern.some(x => !Number.isFinite(x.t) || x.t % 5 || !Number.isFinite(x.p) || x.p < 0 || x.p > 100)) {
        throw Error('Check break durations, ratios and forecast settings.');
    }
    let begin = mins($('begin').value), delay = +$('delay').value, gap = +$('gap').value, max = +$('maxwork').value, tail = +$('tail').value;
    let liveMode = $('scheduleMode')?.value === 'live';
    if (liveMode) {
        let now = new Date();
        begin = Math.max(begin, now.getHours() * 60 + Math.floor(now.getMinutes() / 5) * 5);
    }
    let floats = staff.filter(x => x.float);
    let standardFloats = floats.filter(x => !x.relief);
    let managementFloats = floats.filter(x => x.relief);
    let managerPool = [...standardFloats, ...managementFloats];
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
        else if (!x.float)
            c[x.room]++;
        else if (t >= x.ret) {
            let room = x.breakStaff ? x.handoverRoom : x.room;
            if (room !== null && room !== undefined)
                c[room]++;
        }
    } let g = groups(t), out = [0, 0, 0, 0]; c.forEach((v, i) => out[g[i]] += v); return out; };
    let safe = (z, ev) => { for (let t = z.s; t < z.e; t += 5) {
        let n = needs(t), before = counts(t, ev), after = counts(t, [...ev, z]);
        if (after.some((v, i) => v < n[i] && (v < before[i] || groups(t)[z.room] === i)))
            return false;
    } return true; };
    let free = (id, s, e, ev) => { for (let t = s; t < e; t += 5)
        if (busy(id, t, ev))
            return false; return true; };
    function solve(mode, coverPool = standardFloats, planningWindows = new Map(), scheduled = []) {
        let ev = [...scheduled], missing = [];
        let jobs = staff.map(x => ({ x, types: x.breaks === 'Both' ? ['Paid break', 'Lunch'] : x.breaks === '20 only' ? ['Paid break'] : x.breaks === '30 only' ? ['Lunch'] : [], done: [] }));
        for (let j of jobs) {
            let x = j.x;
            if (x.paidCompleted) {
                if (x.paidDuration === paid) {
                    let z = { who: x.id, cover: null, room: x.room, s: x.paidTime, e: x.paidTime + paid, type: 'Paid break', self: true, completed: true };
                    if (!Number.isFinite(x.paidTime) || z.e > x.e || z.s < x.s) {
                        missing.push(x.name + ' — completed paid break: time is outside the shift');
                    }
                    else {
                        if (z.e > breakCutoff)
                            missing.push(x.name + ' — completed paid break: recorded after the 14:30 break cutoff');
                        if (!safe(z, ev))
                            missing.push(x.name + ' — completed paid break: coverage conflict needs review');
                        ev.push(z);
                        j.done.push(z);
                    }
                    j.types = j.types.filter(type => type !== 'Paid break');
                }
                else {
                    missing.push(x.name + ' — recorded paid break is ' + x.paidDuration + ' min; ' + paid + ' min entitlement remains outstanding');
                }
            }
            if (x.lunchCompleted) {
                if (x.lunchDuration === meal) {
                    let z = { who: x.id, cover: null, room: x.room, s: x.lunchTime, e: x.lunchTime + meal, type: 'Lunch', self: true, completed: true };
                    if (!Number.isFinite(x.lunchTime) || z.e > x.e || z.s < x.s) {
                        missing.push(x.name + ' — completed lunch: time is outside the shift');
                    }
                    else {
                        if (z.e > breakCutoff)
                            missing.push(x.name + ' — completed lunch: recorded after the 14:30 break cutoff');
                        if (!safe(z, ev))
                            missing.push(x.name + ' — completed lunch: coverage conflict needs review');
                        ev.push(z);
                        j.done.push(z);
                    }
                    j.types = j.types.filter(type => type !== 'Lunch');
                }
                else {
                    missing.push(x.name + ' — recorded lunch is ' + x.lunchDuration + ' min; ' + meal + ' min entitlement remains outstanding');
                }
            }
        }
        for (let j of jobs) {
            let x = j.x;
            if ((!x.self && !x.completed) || x.paidCompleted)
                continue;
            let t = x.selfTime, z = { who: x.id, cover: null, room: x.room, s: t, e: t + paid, type: 'Paid break', self: true, completed: x.completed };
            if (x.completed) {
                if (!Number.isFinite(t) || t % 5 || t < x.s || z.e > x.e)
                    throw Error(x.name + ' — completed break requires a valid time within shift');
                if (z.e > breakCutoff)
                    missing.push(x.name + ' — completed paid break: recorded after the 14:30 break cutoff');
                if (!safe(z, ev))
                    missing.push(x.name + ' — historical completed break: review recorded coverage');
                ev.push(z);
                j.done.push(z);
                j.types = j.types.filter(k => k !== 'Paid break');
                continue;
            }
            if (j.types[0] !== 'Paid break' || x.float || !Number.isFinite(t) || t % 5 || t < x.s + delay || t > x.s + max || z.e > Math.min(x.e, begin, breakCutoff) || !safe(z, ev)) {
                missing.push(x.name + ' — planned self-covered break not supported; retained in queue');
                continue;
            }
            ev.push(z);
            j.done.push(z);
            j.types.shift();
        }
        while (jobs.some(j => j.types.length)) {
            let ready = jobs.filter(j => j.types.length).map(j => { let lunch = j.types[0] === 'Lunch', d = lunch ? meal : paid, prev = j.done.at(-1), lo = Math.max(begin, prev ? prev.e + gap : j.x.s + delay, lunch && mode !== 2 ? earliest : 0), latestByShift = Math.min(j.x.e - d - (lunch ? tail : 0), (prev ? prev.e : j.x.s) + max), hi = Math.min(latestByShift, breakCutoff - d); if (!lunch && j.types.length === 2)
                hi = Math.min(hi, j.x.e - tail - meal - gap - paid); return { j, lunch, d, lo, hi, cutoffBlocked: latestByShift > breakCutoff - d }; }).sort((a, b) => ($('order20').checked ? Number(a.lunch) - Number(b.lunch) : 0) || (mode === 1 ? a.hi - b.hi : a.j.x.s - b.j.x.s) || a.hi - b.hi);
            let { j, lunch, d, lo, hi, cutoffBlocked } = ready[0], x = j.x, found = null, times = [], rejectedByConflict = false, rejectedByCoverage = false, rejectedByTiming = false;
            for (let t = Math.ceil(lo / 5) * 5; t <= hi; t += 5)
                times.push(t);
            let pref = lunch ? preferred(x) : lo;
            let cost = t => Math.abs(t - pref) * (style === 'Efficiency' ? 0.3 : 1) + Math.max(0, t + d - targetEnd) * 8 + (lunch && $('order20').checked && ev.some(z => z.type === 'Paid break' && z.e > t) ? 40 : 0);
            times.sort((a, b) => cost(a) - cost(b) || a - b);
            for (let t of times) {
                if (found)
                    break;
                if (!free(x.id, t, t + d, ev)) {
                    rejectedByConflict = true;
                    continue;
                }
                if (j.types.length === 1 && x.e - t - d > max) {
                    rejectedByTiming = true;
                    continue;
                }
                let canCover = f => {
                    if (f.id === x.id || !free(f.id, t, t + d, ev))
                        return false;
                    if (f.planningCandidate)
                        return (planningWindows.get(f.id) || []).some(window => t >= window.s && t + d <= window.e);
                    return t >= f.s && t + d <= Math.min(f.e, f.ret);
                };
                let candidates = x.float && t + d <= Math.min(x.ret, x.e) ? [null] : [...coverPool.filter(canCover), null];
                for (let f of candidates) {
                    let z = { who: x.id, cover: f?.id ?? null, room: x.room, s: t, e: t + d, type: j.types[0] };
                    if (!f && !(x.float && t + d <= x.ret) && Array.from({ length: d / 5 }, (_, i) => t + i * 5).some(q => counts(q, [...ev, z])[groups(q)[x.room]] < needs(q)[groups(q)[x.room]])) {
                        rejectedByCoverage = true;
                        continue;
                    }
                    if (x.float && $('stagger').checked && mode !== 2 && ev.some(v => coverPool.some(k => k.id === v.who) && v.s < z.e && v.e > z.s)) {
                        rejectedByConflict = true;
                        continue;
                    }
                    if (safe(z, ev)) {
                        found = z;
                        break;
                    }
                    rejectedByCoverage = true;
                }
            }
            j.types.shift();
            if (found) {
                ev.push(found);
                j.done.push(found);
            }
            else {
                let causes = !times.length ? [cutoffBlocked && lo > hi ? 'The 14:30 hard cutoff leaves no eligible time' : 'Configured shift and timing limits leave no candidate time'] : [
                    ...(rejectedByCoverage ? ['Available room cover is insufficient during candidate times'] : []),
                    ...(rejectedByTiming ? ['The configured continuous-work limit leaves no valid time'] : []),
                    ...(rejectedByConflict ? ['The educator or available cover is already scheduled at candidate times'] : [])
                ];
                if (!causes.length)
                    causes.push('No candidate satisfied all configured constraints');
                let cause = causes.join('; ');
                missing.push(x.name + ' — ' + (lunch ? 'lunch' : 'paid break') + ' could not be allocated; ' + cause);
            }
        }
        return { ev, missing };
    }
    const allocateProgramming = (scheduled, windowStart, coverPool = standardFloats, excludedProgrammingIds = new Set()) => {
        let allocated = [...scheduled], outstanding = [];
        for (let x of staff.filter(x => x.due > 0)) {
            if (excludedProgrammingIds.has(x.id)) {
                outstanding.push(x.name + ' — ' + x.due + ' minutes programming remains outstanding because planning time was used for break cover');
                continue;
            }
            let found = false, d = x.due;
            let times = [];
            for (let t = Math.max(windowStart, x.s); t + d <= x.e; t += 5)
                times.push(t);
            if (allocated.filter(event => event.type === 'Programming').length >= coverPool.length)
                times.reverse();
            for (let t of times) {
                if (found)
                    break;
                if (!free(x.id, t, t + d, allocated))
                    continue;
                for (let f of coverPool.filter(f => f.id !== x.id)) {
                    if (t < f.s || t + d > f.e || !free(f.id, t, t + d, allocated))
                        continue;
                    let z = { who: x.id, cover: f.id, room: x.room, s: t, e: t + d, type: 'Programming' };
                    if (safe(z, allocated)) {
                        allocated.push(z);
                        found = true;
                        break;
                    }
                }
            }
            if (!found)
                outstanding.push(x.name + ' — ' + d + ' minutes programming remains outstanding');
        }
        return { events: allocated, outstanding };
    };
    const configuredBegin = begin;
    let score = r => r.ev.reduce((sum, z) => sum + (z.type === "Lunch" ? Math.abs(z.s - preferred(staff.find(x => x.id === z.who))) : 0) + Math.max(0, z.e - targetEnd) * 5, 0);
    const chooseBreaks = (coverPool, planningWindows = new Map(), scheduled = []) => {
        let tries = [solve(0, coverPool, planningWindows, scheduled), solve(1, coverPool, planningWindows, scheduled), solve(2, coverPool, planningWindows, scheduled)];
        tries.sort((a, b) => a.missing.length - b.missing.length || score(a) - score(b));
        return tries[0];
    };
    const breakTotals = scheduled => {
        let count = 0, minutes = 0;
        for (let educator of staff) {
            let required = educator.breaks === 'Both' ? ['Paid break', 'Lunch'] : educator.breaks === '20 only' ? ['Paid break'] : educator.breaks === '30 only' ? ['Lunch'] : [];
            for (let type of required) {
                let allocations = scheduled.filter(event => event.who === educator.id && event.type === type);
                let duration = type === 'Lunch' ? meal : paid;
                let allocated = allocations.reduce((total, event) => total + event.e - event.s, 0);
                if (allocations.length !== 1 || allocated !== duration) {
                    count++;
                    minutes += Math.max(0, duration - allocated);
                }
            }
        }
        return { count, minutes };
    };
    const programmingOutstanding = scheduled => staff.reduce((total, person) => total + Math.max(0, person.due - scheduled.filter(event => event.who === person.id && event.type === 'Programming').reduce((minutes, event) => minutes + event.e - event.s, 0)), 0);
    const breaksFirst = chooseBreaks(standardFloats);
    const programsAfterBreaks = allocateProgramming(breaksFirst.ev, configuredBegin, managerPool);
    const programsFirst = allocateProgramming([], configuredBegin, managerPool);
    const breaksAfterPrograms = chooseBreaks(standardFloats, new Map(), programsFirst.events);
    const breaksFirstTotals = breakTotals(programsAfterBreaks.events);
    const programsFirstTotals = breakTotals(breaksAfterPrograms.ev);
    const preferProgramsFirst = programsFirstTotals.count < breaksFirstTotals.count ||
        programsFirstTotals.count === breaksFirstTotals.count && programsFirstTotals.minutes < breaksFirstTotals.minutes ||
        programsFirstTotals.count === breaksFirstTotals.count && programsFirstTotals.minutes === breaksFirstTotals.minutes &&
            (programmingOutstanding(breaksAfterPrograms.ev) < programmingOutstanding(programsAfterBreaks.events) ||
                programmingOutstanding(breaksAfterPrograms.ev) === programmingOutstanding(programsAfterBreaks.events) && score(breaksAfterPrograms) < score(breaksFirst));
    const standardBreaks = preferProgramsFirst ? breaksAfterPrograms : breaksFirst;
    const standardPrograms = preferProgramsFirst ? programsFirst : programsAfterBreaks;
    const standardSchedule = {
        events: preferProgramsFirst ? breaksAfterPrograms.ev : programsAfterBreaks.events,
        outstanding: standardPrograms.outstanding
    };
    const standardOutstanding = breakTotals(standardSchedule.events);
    const improvesBreaks = scheduled => {
        let outstanding = breakTotals(scheduled);
        return outstanding.count < standardOutstanding.count || outstanding.count === standardOutstanding.count && outstanding.minutes < standardOutstanding.minutes;
    };
    let planningWindows = new Map();
    for (let event of standardSchedule.events.filter(item => item.type === 'Programming')) {
        let windows = planningWindows.get(event.who) || [];
        windows.push({ s: event.s, e: event.e });
        planningWindows.set(event.who, windows);
    }
    let planningCandidates = staff.filter(person => person.due > 0 && !person.float && planningWindows.has(person.id)).map(person => ({ ...person, planningCandidate: true }));
    let planningProviderIds = new Set(planningCandidates.map(person => person.id));
    let planningPool = [...standardFloats, ...planningCandidates];
    let managerPrograms = allocateProgramming([], configuredBegin, managerPool);
    let managerBreaks = managementFloats.length ? chooseBreaks(managerPool, new Map(), managerPrograms.events) : null;
    let planningBreaks = planningCandidates.length ? chooseBreaks(planningPool, planningWindows) : null;
    let managerSchedule = managerBreaks ? { events: managerBreaks.ev, outstanding: managerPrograms.outstanding } : null;
    let displacedPlanningIds = new Set((planningBreaks?.ev || []).filter(event => planningProviderIds.has(event.cover)).map(event => event.cover));
    let planningSchedule = planningBreaks ? allocateProgramming(planningBreaks.ev, configuredBegin, standardFloats, displacedPlanningIds) : null;
    let displacedPlanningMinutes = scheduled => scheduled.filter(event => event.type !== 'Programming' && planningProviderIds.has(event.cover)).reduce((total, event) => total + event.e - event.s, 0);
    let fallbackCandidates = [];
    if (managerBreaks && managerSchedule && managerSchedule.events.some(event => event.type !== 'Programming' && managementFloats.some(person => person.id === event.cover)) && improvesBreaks(managerSchedule.events))
        fallbackCandidates.push({ strategy: 'manager', label: 'Management relief cover', events: managerSchedule.events, missing: [...managerBreaks.missing, ...managerSchedule.outstanding] });
    if (planningBreaks && planningSchedule && planningSchedule.events.some(event => event.type !== 'Programming' && planningCandidates.some(person => person.id === event.cover)) && improvesBreaks(planningSchedule.events))
        fallbackCandidates.push({ strategy: 'planning', label: 'Planning-list cover', events: planningSchedule.events, missing: [...planningBreaks.missing, ...planningSchedule.outstanding], planningDisplacedMinutes: displacedPlanningMinutes(planningSchedule.events), planningOutstandingMinutes: [...displacedPlanningIds].reduce((total, id) => total + staff.find(person => person.id === id).due, 0) });
    let strategy = $('breakCoverStrategy')?.value || 'standard';
    let selectedBreaks = strategy === 'manager' && managerBreaks ? managerBreaks : strategy === 'planning' && planningBreaks ? planningBreaks : standardBreaks;
    let selectedCoverPool = strategy === 'manager' ? managerPool : strategy === 'planning' ? planningPool : standardFloats;
    let selected = strategy === 'planning' && planningSchedule ? planningSchedule : strategy === 'manager' && managerSchedule ? managerSchedule : standardSchedule;
    events = selected.events;
    let missing = [...selectedBreaks.missing, ...selected.outstanding];
    const outstandingTotals = scheduled => {
        let breakCount = 0, minutes = 0;
        for (let educator of staff) {
            let required = educator.breaks === 'Both' ? ['Paid break', 'Lunch'] : educator.breaks === '20 only' ? ['Paid break'] : educator.breaks === '30 only' ? ['Lunch'] : [];
            for (let type of required) {
                let allocations = scheduled.filter(event => event.who === educator.id && event.type === type);
                let requiredMinutes = type === 'Lunch' ? meal : paid;
                let allocatedMinutes = allocations.reduce((total, event) => total + event.e - event.s, 0);
                if (allocations.length !== 1 || allocatedMinutes !== requiredMinutes) {
                    breakCount++;
                    minutes += Math.max(0, requiredMinutes - allocatedMinutes);
                }
            }
        }
        for (let educator of staff) {
            let allocated = scheduled.filter(event => event.who === educator.id && event.type === 'Programming').reduce((total, event) => total + event.e - event.s, 0);
            minutes += Math.max(0, educator.due - allocated);
        }
        return { breakCount, minutes };
    };
    let currentOutstanding = outstandingTotals(events);
    previewCandidate = null;
    for (let offset of [15, 30]) {
        let proposedBegin = configuredBegin - offset;
        if (proposedBegin < 0)
            continue;
        begin = proposedBegin;
        let alternativePrograms = allocateProgramming([], proposedBegin, selectedCoverPool);
        let alternativeBreaks = chooseBreaks(selectedCoverPool, planningWindows, alternativePrograms.events);
        let alternative = { events: alternativeBreaks.ev, outstanding: alternativePrograms.outstanding };
        let alternativeMissing = [...alternativeBreaks.missing, ...alternative.outstanding];
        begin = configuredBegin;
        let alternativeOutstanding = outstandingTotals(alternative.events);
        if (alternativeOutstanding.breakCount < currentOutstanding.breakCount || alternativeOutstanding.breakCount === currentOutstanding.breakCount && alternativeOutstanding.minutes < currentOutstanding.minutes) {
            previewCandidate = { begin: proposedBegin, events: alternative.events, missing: alternativeMissing };
            break;
        }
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
    for (let z of events.filter(z => z.type !== 'Programming' && z.e > breakCutoff))
        warnings.push(staff.find(x => x.id === z.who).name + ' — validation: break recorded after the 14:30 cutoff');
    for (let person of staff.filter(person => person.breakStaff && person.handoverRoom === null))
        warnings.push(person.name + ' — no early-shift room is available for post-list handover; not counted in room coverage');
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
    let issues = [...missing, ...warnings];
    let planningCoverProviders = planningCandidates.filter(person => events.some(event => event.cover === person.id));
    let coverProviders = [...floats, ...planningCoverProviders];
    latestReviewModel = { staff, events, breaks, program, issues, warnings, deficits, modeAtt, paid, meal, previewCandidate, fallbackCandidates, breakCutoff, coverProviders, earlyFinishers, strategy, liveMode };
    $('results').innerHTML = `<div class="grid" style="margin-top:18px">${[['Educators on today’s team', rosteredStaff], ['Breaks scheduled', breaks.length], ['Programming hours', program.reduce((s, z) => s + z.e - z.s, 0) / 60], ['Coverage periods to review', deficits.length]].map(([a, b]) => `<div class=card><p>${a}</p><div class=metric>${b}</div></div>`).join('')}</div><div class=card><h2>Room-based staffing timeline</h2><p>Forecast or booking figures are not actual attendance. Working count excludes unassigned floaters, breaks and programming.</p><div style="overflow:auto"><table><thead><tr><th>Time</th><th>Under 3</th><th>3+</th><th>Whole service (reference only)</th><th>Room/group min.</th><th>Assigned working</th><th>Local staffing shortfall</th></tr></thead><tbody>${ratioRows.map(r => `<tr><td>${fmt(r.s)}–${fmt(r.e)}</td><td>${r.u}</td><td>${r.o}</td><td>${r.whole}</td><td>${r.oper}</td><td>${r.working}</td><td>${r.short}</td></tr>`).join('')}</tbody></table></div></div><div class=card><h2>Schedule timeline</h2>${staff.map(x => `<div class=line><span>${esc(name(x.id))}</span><div class=track>${rows.filter(z => z.who === x.id || z.cover === x.id).map(z => `<div class=bar style="left:${(z.s - start) / (end - start) * 100}%;width:${(z.e - z.s) / (end - start) * 100}%;background:${z.type === 'Programming' ? '#a2d6c1' : z.type === 'Lunch' ? '#aabce9' : '#f2cf91'}" title="${fmt(z.s)}–${fmt(z.e)} ${esc(name(z.who))}">${fmt(z.s)} ${z.type}</div>`).join('')}</div></div>`).join('')}<p>${fmt(start)} – ${fmt(end)} · Bars include coverage duties.</p></div><div class=card><h2>Break lists</h2>${floats.map(f => `<h3>${esc(name(f.id))} — cover availability until ${fmt(f.ret)}</h3>${table(breaks.filter(z => z.cover === f.id || (z.cover === null && z.who === f.id)))}`).join('')}<h3>Internal room coverage</h3>${table(breaks.filter(z => z.cover === null && !z.self && !floats.some(f => f.id === z.who)))}<h3>Morning self-covered breaks</h3>${table(breaks.filter(z => z.self))}</div><div class=card><h2>Educator entitlement tracker</h2><table><thead><tr><th>Educator</th><th>Paid break</th><th>Lunch</th><th>Programming minutes allocated / due</th></tr></thead><tbody>${staff.map(x => { let status = k => { let z = breaks.find(z => z.who === x.id && z.type === k); return z ? (z.completed ? 'Completed' : 'Scheduled') : (x.breaks === 'Both' || x.breaks === (k === 'Lunch' ? '30 only' : '20 only') ? 'Not allocated' : 'Not required'); }; return `<tr><td>${esc(name(x.id))}</td><td>${status('Paid break')}</td><td>${status('Lunch')}</td><td>${program.filter(z => z.who === x.id).reduce((s, z) => s + z.e - z.s, 0)} / ${x.due}</td></tr>`; }).join('')}</tbody></table></div><div class=card><h2>Programming list</h2>${program.length ? table(program) : '<p>No requested programming block allocated.</p>'}</div><div class=card><h2>Review before use</h2>${issues.length ? issues.map(x => `<p class=warn>${esc(x)}</p>`).join('') : '<p class=good>No break timing warnings found; check coverage separately.</p>'}${deficits.map(z => `<p class=warn>${rooms[z.room]} ${fmt(z.s)}–${fmt(z.e)}: ${z.short} additional educator(s) indicated by ${modeAtt === 'actual' && att.some(a => a.kind === 'actual' && a.t === z.s) && z.e === z.s + 5 ? 'actual snapshot' : modeAtt === 'book' ? 'booking plan' : 'forecast'}.</p>`).join('')}<p>Room/group numerical checks govern scheduling. Whole-service minimum is reference only and never authorises coverage. Local shortages cannot be offset by surplus in another room. Existing shortages are flagged, not repaired. Floaters' own breaks before 14:30 assume they are not counted in room staffing. Three heuristic scheduling passes prioritise morning 20s and preferred lunch windows; earliest lunch is preferred; fallback may schedule earlier with warning. Existing shortages remain warnings. Scheduling may miss feasible arrangements. Floaters automatically return to their selected or handover room at 14:30 (or shift end if earlier). Programming can be adjacent to breaks but is not yet jointly optimised with them. Enter realistic morning attendance adjustments to validate self-coverage. Programming due is manually entered; no weekly persistence. Programming is allocated only when entered as due. No qualification or supervision checks.</p></div>`;
}
function decorateBreakList() {
    let model = latestReviewModel;
    let card = [...$('results').querySelectorAll('.card')].find(item => item.querySelector('h2')?.textContent === 'Break lists');
    if (!model || !card)
        return;
    let handover = document.createElement('p');
    let earlyShifts = model.earlyFinishers.map(person => `${person.name} (${rooms[person.room]}) ${fmt(person.s)}–${fmt(person.e)}`).join('; ');
    let handovers = model.staff.filter(person => person.float).map(person => {
        let room = person.breakStaff ? person.handoverRoom : person.room;
        return `${person.name} → ${room === null || room === undefined ? 'unassigned' : rooms[room]} at ${fmt(person.ret)}`;
    }).join('; ');
    handover.textContent = `Hard cutoff: no breaks after 14:30. Early shifts: ${earlyShifts || 'none identified'}. Handover rooms: ${handovers || 'no break or floater staff'}. Coverage is checked against each room’s staffing requirement.`;
    card.prepend(handover);
    [...card.querySelectorAll('h3')].filter(heading => heading.textContent.includes('cover availability until')).forEach((heading, index) => {
        let provider = model.staff.filter(person => person.float)[index];
        if (!provider)
            return;
        let room = provider.breakStaff ? provider.handoverRoom : provider.room;
        heading.textContent = `${provider.name} — cover availability until ${fmt(provider.ret)} · Break List ${index + 1} → ${room === null || room === undefined ? 'unassigned' : rooms[room]} at ${fmt(provider.ret)}`;
    });
    for (let provider of model.coverProviders.filter(person => person.planningCandidate)) {
        let entries = model.breaks.filter(event => event.cover === provider.id);
        if (!entries.length)
            continue;
        let heading = document.createElement('h3');
        let listNumber = [...card.querySelectorAll('h3')].filter(item => item.textContent.includes('cover availability until')).length + 1;
        heading.textContent = `Break List ${listNumber} — Planning list cover: ${provider.name}`;
        let table = document.createElement('table');
        let thead = document.createElement('thead');
        let header = document.createElement('tr');
        for (let title of ['Time', 'Educator', 'Activity', 'Room', 'Cover']) {
            let cell = document.createElement('th');
            cell.textContent = title;
            header.append(cell);
        }
        thead.append(header);
        let tbody = document.createElement('tbody');
        for (let event of entries) {
            let row = document.createElement('tr');
            let educator = model.staff.find(person => person.id === event.who);
            for (let value of [`${fmt(event.s)}–${fmt(event.e)}`, educator?.name || 'Educator', event.type, rooms[event.room], provider.name]) {
                let cell = document.createElement('td');
                cell.textContent = value;
                row.append(cell);
            }
            tbody.append(row);
        }
        table.append(thead, tbody);
        card.append(heading, table);
    }
}
function refreshSchedule() {
    $('results').classList.remove('stale');
    $('results').replaceChildren();
    if (hasIncompletePlannerInput()) {
        latestReviewModel = null;
        $('results').textContent = 'Enter daily bookings and educator shifts to generate the schedule.';
        $('refreshStatus').textContent = 'Waiting for complete planning information.';
        updateWorkflowProgress();
        return;
    }
    $('refreshStatus').textContent = 'Generating schedule…';
    try {
        generate();
        decorateBreakList();
        groupReviewWarnings();
        $('refreshStatus').textContent = 'Schedule refreshed at ' + new Date().toLocaleTimeString();
        updateWorkflowProgress();
    }
    catch (e) {
        $('results').textContent = 'Schedule could not be generated: ' + e.message;
        $('refreshStatus').textContent = 'Please correct inputs and try again.';
        updateWorkflowProgress();
    }
}
function groupReviewWarnings() {
    let review = [...$('results').querySelectorAll('.card')].find(card => card.querySelector('h2')?.textContent === 'Review before use');
    let model = latestReviewModel;
    if (!review || !model)
        return;
    const requiredFor = educator => educator.breaks === 'Both' ? ['Paid break', 'Lunch'] : educator.breaks === '20 only' ? ['Paid break'] : educator.breaks === '30 only' ? ['Lunch'] : [];
    const summarize = events => model.staff.map(educator => {
        let breakProblems = requiredFor(educator).map(type => {
            let allocations = events.filter(event => event.who === educator.id && event.type === type);
            let requiredMinutes = type === 'Lunch' ? model.meal : model.paid;
            let allocatedMinutes = allocations.reduce((total, event) => total + event.e - event.s, 0);
            if (allocations.length === 1 && allocatedMinutes === requiredMinutes)
                return null;
            return {
                type,
                minutesOutstanding: Math.max(0, requiredMinutes - allocatedMinutes),
                detail: allocations.length === 0 ? 'not scheduled' : `found ${allocations.length} allocation(s) totaling ${allocatedMinutes} min; expected one ${requiredMinutes} min break`
            };
        }).filter(Boolean);
        let allocatedProgramming = events.filter(event => event.who === educator.id && event.type === 'Programming').reduce((total, event) => total + event.e - event.s, 0);
        return { educator, breakProblems, breakMinutes: breakProblems.reduce((total, problem) => total + problem.minutesOutstanding, 0), programmingMinutes: Math.max(0, educator.due - allocatedProgramming) };
    });
    const current = summarize(model.events);
    const breakIssues = current.filter(item => item.breakProblems.length);
    const breakMinutes = breakIssues.reduce((total, item) => total + item.breakMinutes, 0);
    const programIssues = current.filter(item => item.programmingMinutes > 0);
    const programMinutes = programIssues.reduce((total, item) => total + item.programmingMinutes, 0);
    const historicalIssues = model.issues.filter(text => /historical completed break/.test(text));
    const hardTimingIssues = model.warnings.filter(text => /validation: break timing conflict|recorded after the 14:30 cutoff|exceeds continuous work limit/.test(text));
    const preferenceIssues = model.warnings.filter(text => /earlier than preferred|extends beyond preferred/.test(text));
    const isClassified = text => /could not be allocated|validation: missing or incorrect|minutes programming remains outstanding|historical completed break|validation: break timing conflict|recorded after the 14:30 cutoff|exceeds continuous work limit|earlier than preferred|extends beyond preferred/.test(text);
    const otherIssues = model.issues.filter(text => !isClassified(text));
    const coverageByRoom = rooms.map((room, index) => ({
        room,
        periods: model.deficits.filter(item => item.room === index)
    })).filter(group => group.periods.length);
    const coveragePeriods = coverageByRoom.reduce((total, group) => total + group.periods.length, 0);
    const hasUnresolvedRequired = breakIssues.length || programIssues.length || historicalIssues.length || hardTimingIssues.length || otherIssues.length || coveragePeriods;
    const issueCard = (severity, label, title, body) => `<section class="review-issue severity-${severity}"><div class="review-heading"><span class="severity-label">${label}</span><h3>${title}</h3></div>${body}</section>`;
    const actionLink = (target, label) => `<a class="review-action" href="#${target}">${label}</a>`;
    let html = `<h2>Review before use</h2><p class="review-intro">${model.liveMode ? 'Live mode: completed activities are preserved and remaining allocations start from the current time.' : 'Planning mode: optimise future allocations without live-day completion locks.'} Priority-ordered actions. This planner checks numerical staffing inputs only; managers must verify attendance, qualifications, supervision, and applicable centre requirements.</p>`;
    if (coverageByRoom.length) {
        let rows = coverageByRoom.map(group => `<li><strong>${esc(group.room)}</strong><ul>${group.periods.map(period => `<li>${fmt(period.s)}–${fmt(period.e)}: ${period.short} additional educator(s) indicated by ${model.modeAtt === 'book' ? 'bookings' : model.modeAtt === 'forecast' ? 'forecast' : 'the attendance snapshot/forecast'}.</li>`).join('')}</ul></li>`).join('');
        html += issueCard('red', 'RED · IMMEDIATE COVERAGE REVIEW', `${coveragePeriods} room coverage shortfall${coveragePeriods === 1 ? '' : 's'}`, `<p>Potentially insufficient numerical coverage is shown for these periods. Do not rely on a whole-service surplus to cover a physically separate room.</p><ul class="review-people">${rows}</ul><p><strong>General suggestions — verify before changing the roster:</strong></p><ol><li>Confirm current room counts; bookings and forecasts are not actual attendance.</li><li>Check room assignments, any physically combined rooms, and educator availability.</li><li>Arrange eligible cover or revise the roster, then regenerate and review.</li></ol><div class="review-actions">${actionLink('attendanceCard', 'Review attendance')}${actionLink('staffCard', 'Review educator shifts')}</div>`);
    }
    if (breakIssues.length) {
        let affected = breakIssues.map(item => {
            let missing = item.breakProblems.map(problem => `${problem.type} (${problem.type === 'Lunch' ? model.meal : model.paid} min) ${problem.detail}`).join('; ');
            let cause = item.breakProblems.map(problem => {
                let expected = problem.type === 'Lunch' ? 'lunch' : 'paid break';
                let uniqueName = model.staff.filter(educator => educator.name === item.educator.name).length === 1;
                let detail = uniqueName ? model.issues.find(text => text.startsWith(item.educator.name + ' — ' + expected + ' could not be allocated')) : null;
                return detail ? detail.split('; ').slice(1).join('; ') + '.' : 'The generated plan failed the break entitlement check.';
            });
            return `<li><strong>${esc(item.educator.name)}</strong><span>Entitlements: ${esc(missing)} · ${item.breakMinutes} min outstanding</span><small>Cause: ${esc([...new Set(cause)].join(' '))}</small></li>`;
        }).join('');
        let fallbackActions = model.fallbackCandidates.map(candidate => `<button type="button" class="review-action primary" data-review-preview data-review-strategy="${candidate.strategy}">Preview verified ${esc(candidate.label.toLowerCase())}</button>`).join('');
        let previewAction = (model.previewCandidate ? `<button type="button" class="review-action primary" data-review-preview>Preview tested ${fmt(model.previewCandidate.begin)} break-window start</button>` : '') + fallbackActions;
        html += issueCard('red', 'RED · REQUIRED BREAKS OUTSTANDING', `${breakIssues.length} educator${breakIssues.length === 1 ? '' : 's'} · ${breakMinutes} min outstanding`, `<p>A required break remains unscheduled or incorrectly sized. The affected educators and entitlements are:</p><ul class="review-people">${affected}</ul><p><strong>Consequence:</strong> The day plan is incomplete until a manager resolves these break obligations. Breaks cannot be scheduled after 14:30.</p><p><strong>Verified alternatives:</strong> Preview any option below before applying it. General suggestions still require manager review.</p><ol><li>Check the attendance counts, educator rooms and shifts, and available cover.</li><li>If no safe slot exists, arrange eligible cover or revise the roster; do not remove a required break just to clear the warning.</li><li>Regenerate and confirm the entitlement tracker shows each required break as scheduled or completed.</li></ol><div class="review-actions">${actionLink('attendanceCard', 'Review attendance')}${actionLink('staffCard', 'Review educator shifts')}${actionLink('rulesCard', 'Review timing rules')}${previewAction}</div>`);
    }
    if (historicalIssues.length) {
        html += issueCard('red', 'RED · VERIFY COMPLETED BREAK RECORD', 'Completed break coverage needs review', `<ul>${historicalIssues.map(text => `<li>${esc(text)}</li>`).join('')}</ul><p><strong>Consequence:</strong> The break is marked completed, but its coverage has not been verified by the planner.</p><p><strong>General suggestion:</strong> Check the recorded time and coverage against the actual day before relying on this record.</p><div class="review-actions">${actionLink('staffCard', 'Review break entries')}</div>`);
    }
    if (hardTimingIssues.length) {
        html += issueCard('red', 'RED · CONFIGURED WORKING-TIME RULE', 'Working-time constraints need review', `<ul>${hardTimingIssues.map(text => `<li>${esc(text)}</li>`).join('')}</ul><p><strong>Consequence:</strong> The plan may exceed the centre’s configured continuous-work or break-timing limits.</p><p><strong>General suggestions — verify applicable workplace requirements:</strong></p><ol><li>Check the shift and break entries for errors.</li><li>Arrange coverage or revise the roster to fit the configured limits.</li><li>Change a hard rule only after confirming the centre’s applicable requirements.</li></ol><div class="review-actions">${actionLink('staffCard', 'Review educator shifts')}${actionLink('rulesCard', 'Review timing rules')}</div>`);
    }
    if (otherIssues.length) {
        html += issueCard('red', 'RED · VALIDATION REQUIRES REVIEW', 'Additional schedule validation issue', `<ul>${otherIssues.map(text => `<li>${esc(text)}</li>`).join('')}</ul><p>Resolve the underlying input or staffing issue, then regenerate. This warning is not suppressed or treated as resolved.</p><div class="review-actions">${actionLink('staffCard', 'Review educator shifts')}${actionLink('attendanceCard', 'Review attendance')}</div>`);
    }
    if (programIssues.length) {
        let affected = programIssues.map(item => `<li><strong>${esc(item.educator.name)}</strong><span>${item.programmingMinutes} min outstanding of ${item.educator.due} min due</span></li>`).join('');
        let previewAction = model.previewCandidate ? `<button type="button" class="review-action primary" data-review-preview>Preview tested ${fmt(model.previewCandidate.begin)} break-window start</button>` : '';
        html += issueCard('orange', 'ORANGE · OPERATIONAL REQUIREMENT', `${programMinutes} programming min outstanding`, `<ul class="review-people">${affected}</ul><p><strong>Consequence:</strong> Requested programming time is not included in the schedule for these educators.</p><p><strong>General suggestions:</strong></p><ol><li>Confirm the minutes due are correct.</li><li>If correct, create a coverage window or revise the roster and regenerate.</li></ol><div class="review-actions">${actionLink('staffCard', 'Review programming entitlements')}${actionLink('attendanceCard', 'Review attendance')}${previewAction}</div>`);
    }
    if (preferenceIssues.length) {
        html += issueCard('blue', 'BLUE · OPTIMISATION OPPORTUNITY', 'Preferred break timing was not met', `<ul>${preferenceIssues.map(text => `<li>${esc(text)}</li>`).join('')}</ul><p><strong>General suggestions:</strong> Review preferred lunch and list-finish settings or roster spacing. These are preferences, not proof of a mandatory-rule failure.</p><div class="review-actions">${actionLink('rulesCard', 'Review timing preferences')}${actionLink('staffCard', 'Review shifts')}</div>`);
    }
    if (!hasUnresolvedRequired)
        html += issueCard('green', 'GREEN · REQUIRED ITEMS SCHEDULED', 'No unresolved break, programming, or hard timing issues detected', `<p>Review the complete schedule and confirm real attendance, cover availability, qualifications, supervision, and local requirements before use.</p>`);
    if (model.previewCandidate || model.fallbackCandidates.length)
        html += '<div class="review-preview" data-review-preview-panel hidden></div>';
    let technical = [...model.issues, ...model.deficits.map(item => `${rooms[item.room]} ${fmt(item.s)}–${fmt(item.e)}: ${item.short} additional educator(s) indicated by the current attendance inputs.`)];
    if (technical.length)
        html += `<details class="review-technical"><summary>Technical validation details (${technical.length})</summary><ul>${technical.map(text => `<li>${esc(text)}</li>`).join('')}</ul></details>`;
    review.innerHTML = html;
    let groupedCount = review.querySelectorAll('.review-issue:not(.severity-green)').length;
    let warningMetric = $('results').querySelector('.grid .card:nth-child(4)');
    if (warningMetric) {
        warningMetric.querySelector('p').textContent = 'Grouped items to review';
        warningMetric.querySelector('.metric').textContent = String(groupedCount);
    }
    review.addEventListener('click', event => {
        let button = event.target.closest('[data-review-preview], [data-review-apply], [data-review-cancel]');
        if (!button)
            return;
        if (button.hasAttribute('data-review-preview')) {
            let panel = review.querySelector('[data-review-preview-panel]');
            let strategy = button.dataset.reviewStrategy;
            let candidate = strategy ? model.fallbackCandidates.find(item => item.strategy === strategy) : model.previewCandidate;
            if (!panel || !candidate)
                return;
            panel.dataset.previewStrategy = strategy || '';
            let proposed = summarize(candidate.events);
            let pending = proposed.flatMap(item => [
                ...item.breakProblems.map(problem => `${item.educator.name}: ${problem.type} ${problem.detail}`),
                ...(item.programmingMinutes ? [`${item.educator.name}: ${item.programmingMinutes} min programming`] : [])
            ]);
            let proposedBreakCount = proposed.reduce((count, item) => count + item.breakProblems.length, 0);
            let scheduled = candidate.events.sort((a, b) => a.s - b.s).map(item => {
                let educator = model.staff.find(person => person.id === item.who);
                let cover = item.self ? (item.completed ? 'self-covered, completed' : 'self-covered, planned') : item.cover === null && !educator?.float ? 'internal room coverage' : model.staff.find(person => person.id === item.cover)?.name || 'own break';
                return `<li>${fmt(item.s)}–${fmt(item.e)} · ${esc(educator?.name || 'Educator')} · ${esc(item.type)} · ${esc(rooms[item.room])} · cover: ${esc(cover)}</li>`;
            }).join('');
            let proposalTitle = strategy ? `use ${candidate.label.toLowerCase()}` : `start break window at ${fmt(candidate.begin)}`;
            let proposalDetail = strategy
                ? `This engine-tested option respects room coverage and the 14:30 break cutoff. Required break issues change from ${breakIssues.reduce((count, item) => count + item.breakProblems.length, 0)} to ${proposedBreakCount}.`
                : `The existing scheduling engine tested this preference against the current shifts, attendance, and coverage constraints. Required break issues change from ${breakIssues.reduce((count, item) => count + item.breakProblems.length, 0)} to ${proposedBreakCount}.`;
            let planningImpact = strategy === 'planning' ? `<p><strong>Planning time displaced by cover:</strong> ${candidate.planningDisplacedMinutes} minutes. <strong>Requested programming still outstanding:</strong> ${candidate.planningOutstandingMinutes} minutes.</p>` : '';
            panel.innerHTML = `<h4>Tested proposal: ${proposalTitle}</h4><p>${proposalDetail}</p>${planningImpact}<p>The simulation does not verify qualifications or supervision.</p><ul class="review-preview-list">${scheduled || '<li>No breaks would be scheduled.</li>'}</ul>${pending.length ? `<p><strong>Still outstanding in this proposal:</strong></p><ul>${pending.map(item => `<li>${esc(item)}</li>`).join('')}</ul>` : '<p class="good">The simulation schedules all required break entitlements and programming minutes.</p>'}<div class="review-actions"><button type="button" class="review-action primary" data-review-apply>${strategy ? 'Apply tested cover plan' : 'Apply tested start and regenerate'}</button><button type="button" class="review-action" data-review-cancel>Cancel preview</button></div>`;
            panel.hidden = false;
        }
        else if (button.hasAttribute('data-review-cancel')) {
            review.querySelector('[data-review-preview-panel]').hidden = true;
        }
        else if (button.hasAttribute('data-review-apply')) {
            let strategy = review.querySelector('[data-review-preview-panel]')?.dataset.previewStrategy;
            if (strategy)
                $('breakCoverStrategy').value = strategy;
            else if (model.previewCandidate)
                $('begin').value = fmt(model.previewCandidate.begin);
            markDirty();
            refreshSchedule();
        }
    });
}
let autoUpdateTimer = null;
const workflowStorageKey = 'ratioflow-guided-workflow';
function updateBookingSummary() {
    let booking = [...$('attendance').rows].find(row => row.dataset.base === '1');
    let counts = booking ? [...booking.querySelectorAll('input[type=number]')].map(input => input.value.trim() ? Number(input.value) : null) : [];
    if (counts.length !== 8 || counts.some(value => !Number.isInteger(value) || value < 0)) {
        $('bookingSummary').textContent = 'Enter bookings to calculate staffing requirements.';
        window.dispatchEvent(new CustomEvent('ratioflow:bookings-updated'));
        return;
    }
    let children = counts.reduce((total, value) => total + value, 0);
    let need = rooms.reduce((total, _, i) => total + mixedNeed(counts[i * 2], counts[i * 2 + 1], +$('ratioU').value, +$('ratioO').value), 0);
    $('bookingSummary').innerHTML = `<strong>${children} expected children</strong><span>Across ${rooms.length} rooms · ${need} educators indicated by configured room ratios</span>`;
    window.dispatchEvent(new CustomEvent('ratioflow:bookings-updated'));
}
function updateWorkflowProgress() {
    const storedStep = Number(RatioFlowStorage.getItem(workflowStorageKey)) || 1;
    const currentStep = Math.min(5, Math.max(1, storedStep));
    for (let step = 1; step <= 5; step++) {
        let button = document.querySelector(`[data-workflow-step="${step}"]`);
        let panel = document.querySelector(`[data-workflow-panel="${step}"]`);
        let status = document.querySelector(`[data-step-status="${step}"]`);
        if (!button || !panel || !status)
            continue;
        let bookings = window.RatioFlowPlanner?.getBookings() || [];
        let complete = step === 1
            ? bookings.length === 8 && bookings.every(value => Number.isInteger(value) && value >= 0)
            : step === 2
                ? !!window.RatioFlowWorkspace?.latestAttendance()?.stamp
                : step === 3
                    ? [...$('staff').rows].some(row => !row.querySelector('[aria-label="Absent today"]')?.checked)
                    : step === 4
                        ? $('refreshStatus').textContent.startsWith('Schedule refreshed at') && !$('results').querySelector('.review-issue.severity-red,.review-issue.severity-orange')
                        : step === 5
                            ? Boolean(window.RatioFlowWorkspace?.isDayClosed())
                            : false;
        button.classList.toggle('is-current', step === currentStep);
        button.classList.toggle('is-complete', complete);
        button.setAttribute('aria-current', step === currentStep ? 'step' : 'false');
        status.textContent = complete ? 'Complete' : step === currentStep ? 'In progress' : 'Waiting';
        let detail = button.querySelector('small');
        if (step === 1 && bookings.length === 8 && bookings.every(value => Number.isInteger(value) && value >= 0)) {
            let children = bookings.reduce((total, value) => total + (Number.isInteger(value) ? value : 0), 0);
            if (detail)
                detail.textContent = `${children} expected children · ${rooms.length} rooms`;
        }
        else if (step === 1 && detail)
            detail.textContent = 'Enter the day’s bookings';
        else if (step === 2) {
            let snapshot = window.RatioFlowWorkspace?.latestAttendance();
            if (snapshot && detail) {
                let expected = bookings.reduce((total, value) => total + (Number.isInteger(value) ? value : 0), 0);
                let present = snapshot.counts.reduce((total, value, index) => total + (index % 3 === 2 ? 0 : value), 0);
                detail.textContent = `${present} present · ${Math.max(0, expected - present)} expected arrivals`;
            }
        }
        else if (step === 3 && detail) {
            let summary = window.RatioFlowPlanner?.getStaffSummary();
            if (summary)
                detail.textContent = `${summary.educators} educators · ${summary.breakCover} cover · ${summary.managementRelief} manager`;
        }
        else if (step === 4 && detail) {
            let issues = $('results').querySelectorAll('.review-issue.severity-red,.review-issue.severity-orange').length;
            detail.textContent = $('refreshStatus').textContent.startsWith('Schedule refreshed at') ? (issues ? `${issues} urgent or outstanding items` : 'Schedule updated · review before use') : 'Updates automatically as you edit';
        }
        else if (step === 5 && detail && window.RatioFlowWorkspace?.isDayClosed())
            detail.textContent = 'Day marked reviewed';
        panel.hidden = step !== currentStep;
    }
}
function selectWorkflowStep(step) {
    RatioFlowStorage.setItem(workflowStorageKey, String(step));
    updateWorkflowProgress();
    document.querySelector(`[data-workflow-panel="${step}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
function markDirty() {
    $('refreshStatus').textContent = 'Updating schedule…';
    $('results').classList.add('stale');
    $('results').querySelectorAll('[data-review-preview], [data-review-apply]').forEach(button => button.disabled = true);
    updateBookingSummary();
    updateWorkflowProgress();
    clearTimeout(autoUpdateTimer);
    autoUpdateTimer = setTimeout(autoSaveAndUpdate, 700);
}
function autoSaveAndUpdate() {
    try {
        let pack = collectLocalPack();
        let blank = hasIncompletePlannerInput();
        let key = 'ratioflow-v7', undoKey = 'ratioflow-v7-undo', draftKey = 'ratioflow-v7-draft';
        if (plannerStorageUnreadable)
            throw Error('Saved planner could not be restored; existing data remains untouched.');
        if (blank) {
            RatioFlowStorage.setItem(draftKey, JSON.stringify(pack));
            RatioFlowStorage.setItem(`ratioflow-v7-draft:${pack.date}`, JSON.stringify(pack));
            $('saveStatus').textContent = 'Incomplete draft saved on this device';
            updateWorkflowProgress();
            refreshSchedule();
            return;
        }
        let serialized = JSON.stringify(pack), previous = RatioFlowStorage.getItem(key);
        if (previous && previous !== serialized)
            RatioFlowStorage.setItem(undoKey, previous);
        validatePlannerBackup(pack);
        RatioFlowStorage.setItem(key, serialized);
        let datePacks = JSON.parse(RatioFlowStorage.getItem('ratioflow-v7-dates') || '{}');
        datePacks[pack.date] = pack;
        RatioFlowStorage.setItem('ratioflow-v7-dates', JSON.stringify(datePacks));
        RatioFlowStorage.removeItem(draftKey);
        RatioFlowStorage.removeItem(`ratioflow-v7-draft:${pack.date}`);
        $('saveStatus').textContent = 'Saved just now';
        $('undoLastChange').hidden = !RatioFlowStorage.getItem(undoKey);
        refreshSchedule();
    }
    catch (error) {
        $('saveStatus').textContent = error.message.includes('existing data remains untouched') ? error.message : 'Auto-save failed — export a backup before continuing.';
        $('refreshStatus').textContent = 'Schedule update failed.';
    }
}
$('regenerate').addEventListener('click', refreshSchedule);
$('inputs').addEventListener('input', e => { if (e.target.id !== 'profileName')
    markDirty(); });
$('inputs').addEventListener('change', e => { if (e.target.id !== 'profileName')
    markDirty(); });
document.addEventListener('input', e => { if (e.target.closest('#rulesCard') && e.target.id !== 'profileName')
    markDirty(); });
document.addEventListener('change', e => { if (e.target.closest('#rulesCard') && e.target.id !== 'profileName')
    markDirty(); });
document.querySelectorAll('[data-workflow-step]').forEach(button => button.addEventListener('click', () => selectWorkflowStep(Number(button.dataset.workflowStep))));
document.querySelectorAll('[data-page="Today"]').forEach(button => button.addEventListener('click', updateWorkflowProgress));
document.querySelectorAll('#staffCard input,#staffCard select,#attendanceCard input,#attendanceCard select').forEach(input => input.addEventListener('input', () => updateBookingSummary()));
new MutationObserver(markDirty).observe($('staff'), { childList: true });
new MutationObserver(markDirty).observe($('attendance'), { childList: true });
$('pattern').innerHTML = patternDefaults.map(([t, p], i) => `<label style="display:inline-block;margin:5px"><input aria-label="Forecast time ${i + 1}" id="pt${i}" type="time" value="${t}"><input aria-label="Forecast percentage ${i + 1}" id="pp${i}" type="number" min="0" max="100" value="${p}">%</label>`).join('');
$('actualAdd').onclick = () => { let now = new Date(), t = fmt(now.getHours() * 60 + Math.floor(now.getMinutes() / 5) * 5); addAttendance([t, ...[...$('attendance').lastElementChild.querySelectorAll('input[type=number]')].map(x => x.value)]); let r = $('attendance').lastElementChild; r.querySelector('select').value = 'actual'; $('attMode').value = 'actual'; markDirty(); };
$('addAttendance').onclick = () => { addAttendance(); $('attendance').lastElementChild.querySelector('input[type=time]')?.focus(); };
function addProfileToToday(profile) {
    let breakStaff = profile.room === 'Break staff';
    let row = addStaff([profile.name, breakStaff ? breakStaffRoom : profile.room, profile.start, profile.end, breakStaff ? 'Floater' : 'Room', 'Both', Math.min(120, profile.due)]);
    markDirty();
    return row;
}
$('addSavedEducator').onclick = () => {
    let profile = window.RatioFlowWorkspace?.profiles().find(item => item.id === $('savedEducatorSelect').value);
    if (profile)
        addProfileToToday(profile);
};
window.addEventListener('ratioflow:profiles-updated', refreshSavedEducatorOptions);
function refreshSavedEducatorOptions() {
    let select = $('savedEducatorSelect');
    if (!select)
        return;
    let profiles = window.RatioFlowWorkspace?.profiles() || [];
    select.innerHTML = profiles.length ? `<option value="">Choose an educator</option>${profiles.map(profile => `<option value="${esc(profile.id)}">${esc(profile.name)} · ${esc(profile.room)} · ${esc(profile.start)}–${esc(profile.end)}</option>`).join('')}` : '<option value="">Create profiles in Educators first</option>';
    $('addSavedEducator').disabled = profiles.length === 0;
}
const caps = ['', '', '', ''];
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
function scanBalance() { updateSnapshots(); let row = snapshotRows()[+$('balanceSnapshot').value]; let fields = [...row.querySelectorAll('input[type=number]')], n = fields.map(x => Number(x.value)), capacityFields = rooms.map((_, i) => $('cap' + i)), cap = capacityFields.map(x => Number(x.value)); let dest = $('balanceResults'); dest.replaceChildren(); if (fields.some(x => !x.value.trim()) || capacityFields.some(x => !x.value.trim()) || [...n, ...cap].some(x => !Number.isInteger(x) || x < 0)) {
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
function hasIncompletePlannerInput() {
    if ([...document.querySelectorAll('.settings input[type=number],#pattern input[type=number],#staff input[type=number],#attendance input[type=number]')]
        .some(input => !input.value.trim()))
        return true;
    if ([...$('staff').rows].some(row => {
        let name = row.querySelector('input[type=text]');
        let times = [...row.querySelectorAll('input[type=time]')];
        return !name?.value.trim() || times.slice(0, 2).some(input => !input.value);
    }))
        return true;
    if ([...$('attendance').rows].filter(row => row.dataset.base !== '1').some(row => !row.querySelector('input[type=time]')?.value))
        return true;
    return [...document.querySelectorAll('.settings input[type=time]')].some(input => !input.value);
}
function collectLocalPack() {
    return {
        schemaVersion: 2,
        date: window.RatioFlowWorkspace?.date?.() || new Date().toLocaleDateString('en-CA'),
        mode: $('scheduleMode')?.value || 'planning',
        combos: readCombos(),
        settings: [...document.querySelectorAll('.settings input,.settings select,#capacities input,#pattern input,#attMode,#scheduleMode,#breakCoverStrategy')].map(x => [x.id, x.type === 'checkbox' ? x.checked : x.value]),
        staff: [...$('staff').rows].map(r => [...r.querySelectorAll('input,select')].map(x => x.type === 'checkbox' ? x.checked : x.value)),
        att: snapshotRows().map(r => ({ base: r.dataset.base === '1', kind: r.querySelector('select')?.value, v: [...r.querySelectorAll('input')].map(x => x.value) }))
    };
}
function validatePlannerBackup(pack, allowIncomplete = false) {
    const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
    const validTime = value => typeof value === 'string' && (allowIncomplete ? value === '' || /^([01]\d|2[0-3]):[0-5]\d$/.test(value) : /^([01]\d|2[0-3]):[0-5]\d$/.test(value));
    const validCounts = (values, allowBlank = false) => values.every(value => typeof value === 'string' && (allowBlank || allowIncomplete ? /^\d*$/.test(value) : /^\d+$/.test(value)));
    if (!record(pack) || !Array.isArray(pack.settings) || !Array.isArray(pack.staff) || !Array.isArray(pack.att))
        throw Error('Invalid planner backup structure.');
    if (pack.schemaVersion !== undefined && (!Number.isInteger(pack.schemaVersion) || pack.schemaVersion < 1))
        throw Error('Invalid planner schema version.');
    if (pack.date !== undefined && (typeof pack.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(pack.date)))
        throw Error('Invalid planner date.');
    if (pack.mode !== undefined && !['planning', 'live'].includes(pack.mode))
        throw Error('Invalid planner mode.');
    if (!Array.isArray(pack.combos)) {
        if (pack.combos !== undefined)
            throw Error('Invalid planner room combinations.');
        pack.combos = [];
    }
    if (!pack.settings.every(row => Array.isArray(row) && row.length === 2 && typeof row[0] === 'string' && ['string', 'boolean'].includes(typeof row[1])))
        throw Error('Planner backup contains invalid settings.');
    let breakCoverStrategy = pack.settings.find(([id]) => id === 'breakCoverStrategy')?.[1];
    if (breakCoverStrategy !== undefined && !['standard', 'manager', 'planning'].includes(breakCoverStrategy))
        throw Error('Planner backup contains an invalid break cover strategy.');
    if (!pack.staff.every(row => Array.isArray(row) && row.length >= 8 && row.every(value => ['string', 'boolean'].includes(typeof value))))
        throw Error('Planner backup contains an invalid educator row.');
    if (!pack.att.length || !pack.att.every(row => record(row) && typeof row.base === 'boolean' && Array.isArray(row.v) && (row.base ? row.v.length === 8 && validCounts(row.v, true) : row.v.length === 9 && validTime(row.v[0]) && validCounts(row.v.slice(1)) && ['forecast', 'actual'].includes(row.kind))))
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
    let blank = hasIncompletePlannerInput();
    if (blank) {
        validatePlannerBackup(pack, true);
        RatioFlowStorage.setItem(`ratioflow-v7-draft:${pack.date}`, JSON.stringify(pack));
        $('saveStatus').textContent = 'Incomplete draft saved on this device';
        return;
    }
    validatePlannerBackup(pack);
    RatioFlowStorage.setItem('ratioflow-v7', JSON.stringify(pack));
    let datePacks = JSON.parse(RatioFlowStorage.getItem('ratioflow-v7-dates') || '{}');
    datePacks[pack.date] = pack;
    RatioFlowStorage.setItem('ratioflow-v7-dates', JSON.stringify(datePacks));
    $('saveStatus').textContent = 'Saved on this browser';
}
catch (e) {
    $('saveStatus').textContent = 'Local saving unavailable';
} }
function loadLocal() { try {
    let saved = RatioFlowStorage.getItem('ratioflow-v7');
    let draft = RatioFlowStorage.getItem('ratioflow-v7-draft');
    let date = window.RatioFlowWorkspace?.date?.();
    let datePacks = JSON.parse(RatioFlowStorage.getItem('ratioflow-v7-dates') || '{}');
    let dateSaved = date ? datePacks[date] : null;
    let dateDraft = date ? JSON.parse(RatioFlowStorage.getItem(`ratioflow-v7-draft:${date}`) || 'null') : null;
    let globalDraft = draft ? JSON.parse(draft) : null;
    if (globalDraft && globalDraft.date && date && globalDraft.date !== date)
        globalDraft = null;
    if (saved)
        validatePlannerBackup(JSON.parse(saved));
    if (dateSaved)
        validatePlannerBackup(dateSaved);
    let raw = dateDraft ? JSON.stringify(dateDraft) : (dateSaved ? JSON.stringify(dateSaved) : (globalDraft ? JSON.stringify(globalDraft) : saved));
    if (!raw)
        return;
    let p = validatePlannerBackup(JSON.parse(raw), Boolean(draft));
    loadedPlannerPack = p;
    p.settings.forEach(([id, v]) => { if ($(id)) {
        if ($(id).type === 'checkbox')
            $(id).checked = v;
        else
            $(id).value = v;
    } });
    $('staff').replaceChildren();
    p.staff.forEach(values => { let a = normalizeStaffRow(values), r = addStaff(a.slice(0, 7)); [...r.querySelectorAll('input,select')].forEach((x, i) => { if (x.type === 'checkbox')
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
$('undoLastChange').onclick = () => {
    let previous = RatioFlowStorage.getItem('ratioflow-v7-undo');
    if (!previous)
        return;
    try {
        validatePlannerBackup(JSON.parse(previous));
        RatioFlowStorage.setItem('ratioflow-v7', previous);
        RatioFlowStorage.removeItem('ratioflow-v7-undo');
        RatioFlowStorage.removeItem('ratioflow-v7-draft');
        location.reload();
    }
    catch {
        $('saveStatus').textContent = 'Could not undo — saved data was left unchanged.';
    }
};
$('clearLocal').onclick = () => { try {
    RatioFlowStorage.removeItem('ratioflow-v7');
    RatioFlowStorage.removeItem('ratioflow-v7-draft');
    RatioFlowStorage.removeItem('ratioflow-v7-undo');
    plannerStorageUnreadable = false;
    loadedPlannerPack = null;
    $('saveStatus').textContent = 'Saved copy removed';
}
catch (e) {
    $('saveStatus').textContent = 'Storage unavailable';
} };
function applyPlannerPack(p) {
    $('breakCoverStrategy').value = 'standard';
    p.settings.forEach(([id, v]) => {
        if ($(id)) {
            if ($(id).type === 'checkbox')
                $(id).checked = v;
            else
                $(id).value = v;
        }
    });
    $('staff').replaceChildren();
    p.staff.forEach(a => {
        a = normalizeStaffRow(a);
        let r = addStaff(a.slice(0, 7));
        [...r.querySelectorAll('input,select')].forEach((x, i) => {
            if (x.type === 'checkbox')
                x.checked = !!a[i];
            else
                x.value = a[i];
        });
    });
    $('attendance').replaceChildren();
    p.att.forEach(a => {
        addAttendance(a.base ? ['00:00', ...a.v] : a.v, a.base);
        if (!a.base)
            $('attendance').lastElementChild.querySelector('select').value = a.kind || 'forecast';
    });
    updateSnapshots();
}
function loadDate(date, roster = [], initializeEmpty = false) {
    let datePacks = JSON.parse(RatioFlowStorage.getItem('ratioflow-v7-dates') || '{}');
    let dateDraft = JSON.parse(RatioFlowStorage.getItem(`ratioflow-v7-draft:${date}`) || 'null');
    let p = dateDraft || datePacks[date];
    if (p) {
        try {
            applyPlannerPack(validatePlannerBackup(p, Boolean(dateDraft)));
        }
        catch (error) {
            $('saveStatus').textContent = 'Date planner could not be restored: ' + error.message;
            return;
        }
    }
    else {
        $('breakCoverStrategy').value = 'standard';
        if (initializeEmpty) {
            $('staff').replaceChildren();
            if (Array.isArray(roster) && roster.length)
                roster.forEach(a => addStaff(normalizeStaffRow(a).slice(0, 7)));
            [...$('attendance').rows].filter(row => row.dataset.base !== '1').forEach(row => row.remove());
            updateSnapshots();
        }
    }
    if ($('scheduleMode') && (p?.mode || datePacks[date]?.mode))
        $('scheduleMode').value = p?.mode || datePacks[date].mode;
    markDirty();
}
window.RatioFlowPlanner = {
    loadDate,
    flush() {
        clearTimeout(autoUpdateTimer);
        autoSaveAndUpdate();
    },
    syncCompletedActivities() {
        markDirty();
    },
    loadRoster(roster) {
        if (!Array.isArray(roster))
            throw Error('Roster must be a list.');
        $('staff').replaceChildren();
        roster.forEach(a => addStaff(normalizeStaffRow(a).slice(0, 7)));
        markDirty();
    },
    exportBackup() {
        if (plannerStorageUnreadable)
            throw Error('Saved planner could not be restored; the original data was left untouched.');
        return collectLocalPack();
    },
    validateBackup: validatePlannerBackup,
    getBookings() {
        let row = [...$('attendance').rows].find(item => item.dataset.base === '1');
        return row ? [...row.querySelectorAll('input[type=number]')].map(input => input.value.trim() ? Number(input.value) : null) : [];
    },
    getStaffCount() {
        return [...$('staff').rows].filter(row => !row.querySelector('[aria-label="Absent today"]')?.checked).length;
    },
    getStaffSummary() {
        let rows = [...$('staff').rows].filter(row => !row.querySelector('[aria-label="Absent today"]')?.checked);
        return {
            educators: rows.length,
            breakCover: rows.filter(row => ['Floater', 'Management relief'].includes(row.querySelectorAll('select')[1].value)).length,
            managementRelief: rows.filter(row => row.querySelectorAll('select')[1].value === 'Management relief').length
        };
    },
    setActualAttendance(snapshot) {
        if (!Array.isArray(snapshot.counts) || snapshot.counts.length !== 12 || !snapshot.counts.every(value => Number.isInteger(value) && value >= 0))
            throw Error('Actual attendance must include valid counts for every room and age group.');
        let timestamp = new Date(snapshot.stamp || Date.now());
        timestamp.setMinutes(Math.floor(timestamp.getMinutes() / 5) * 5, 0, 0);
        let time = `${String(timestamp.getHours()).padStart(2, '0')}:${String(timestamp.getMinutes()).padStart(2, '0')}`;
        [...$('attendance').rows].filter(row => row.dataset.base !== '1' && row.querySelector('select')?.value === 'actual' && row.querySelector('input[type=time]')?.value === time).forEach(row => row.remove());
        addAttendance([time, ...snapshot.counts.filter((_, index) => index % 3 !== 2)]);
        $('attendance').lastElementChild.querySelector('select').value = 'actual';
        $('attMode').value = 'actual';
        updateSnapshots();
        markDirty();
    },
    addEducatorProfile(profile) {
        if (!profile || typeof profile.name !== 'string' || !rooms.includes(profile.room))
            throw Error('Select a valid saved educator profile.');
        return addProfileToToday(profile);
    },
    restoreBackup(pack) {
        let validated = validatePlannerBackup(pack);
        let date = validated.date || window.RatioFlowWorkspace?.date?.() || new Date().toLocaleDateString('en-CA');
        validated.date = date;
        let previousPrimary = RatioFlowStorage.getItem('ratioflow-v7');
        let previousDatePacks = RatioFlowStorage.getItem('ratioflow-v7-dates');
        let datePacks;
        try {
            datePacks = JSON.parse(previousDatePacks || '{}');
        }
        catch {
            throw Error('Existing date-specific planner data is unreadable; restore was cancelled.');
        }
        datePacks[date] = validated;
        try {
            RatioFlowStorage.setItem('ratioflow-v7-dates', JSON.stringify(datePacks));
            RatioFlowStorage.setItem('ratioflow-v7', JSON.stringify(validated));
        }
        catch (error) {
            if (previousPrimary === null) RatioFlowStorage.removeItem('ratioflow-v7');
            else RatioFlowStorage.setItem('ratioflow-v7', previousPrimary);
            if (previousDatePacks === null) RatioFlowStorage.removeItem('ratioflow-v7-dates');
            else RatioFlowStorage.setItem('ratioflow-v7-dates', previousDatePacks);
            throw error;
        }
        RatioFlowStorage.removeItem('ratioflow-v7-draft');
        RatioFlowStorage.removeItem(`ratioflow-v7-draft:${date}`);
        location.reload();
    }
};
loadLocal();
(loadedPlannerPack?.combos || []).forEach(addCombination);
refreshSavedEducatorOptions();
function mixedNeed(u, o, ru = 4, ro = 11) { let a = Math.ceil(u / ru); return a + Math.ceil(Math.max(0, o - (a * ru - u)) / ro); }
function readCombos() { return [...$('combos').children].map((r, i) => { let [a, b] = [...r.querySelectorAll('select')].map(x => +x.value), [s, e] = [...r.querySelectorAll('input')].map(x => mins(x.value)); if (a === b || !Number.isFinite(s) || !Number.isFinite(e) || s % 5 || e % 5 || e <= s)
    throw Error('Room combination ' + (i + 1) + ': choose different rooms and valid five-minute times.'); return { a, b, s, e }; }); }
function addCombination(v = { a: 0, b: 1, s: 390, e: 480 }) { let r = document.createElement('div'); r.className = 'grid'; r.style.margin = '12px 0'; let options = rooms.map((n, i) => `<option value="${i}">${n}</option>`).join(''); r.innerHTML = `<label>Room A<select>${options}</select></label><label>Room B<select>${options}</select></label><label>From<input type="time" value="${fmt(v.s)}"></label><label>Until<input type="time" value="${fmt(v.e)}"></label><button type="button">Remove</button>`; let sel = r.querySelectorAll('select'); sel[0].value = v.a; sel[1].value = v.b; r.querySelector('button').onclick = () => { r.remove(); markDirty(); }; r.onchange = markDirty; $('combos').append(r); markDirty(); }
function updateMix() { let fields = ['mixU', 'mixO', 'mixE'].map(k => $(k)), [u, o, e] = fields.map(x => Number(x.value)); if (fields.some(x => !x.value.trim())) {
    $('mixResult').textContent = 'Enter child and educator counts to calculate.';
    return;
} if ([u, o, e].some(n => !Number.isInteger(n) || n < 0)) {
    $('mixResult').textContent = 'Enter nonnegative whole numbers.';
    return;
} let ru = +$('ratioU').value, ro = +$('ratioO').value; if (![ru, ro].every(n => Number.isInteger(n) && n > 0))
    return; let n = mixedNeed(u, o, ru, ro); $('mixResult').innerHTML = `<div class="grid"><div><p>Mixed minimum</p><div class="metric">${n}</div></div><div><p>Separate age groups</p><div class="metric">${Math.ceil(u / ru) + Math.ceil(o / ro)}</div></div><div><p>${e >= n ? 'Potential numerical surplus' : 'Numerical shortfall'}</p><div class="metric">${Math.abs(e - n)}</div></div></div><p>Same physical group only. Using configured ratios 1:${ru} and 1:${ro}. Not approval to release staff.</p>`; }
$('addCombo').onclick = () => addCombination();
['mixU', 'mixO', 'mixE', 'ratioU', 'ratioO'].forEach(k => $(k).addEventListener('input', updateMix));
$('mixBookings').onclick = () => { let n = [...$('attendance').rows[0].querySelectorAll('input[type=number]')].map(x => x.value.trim() ? Number(x.value) : null); let i = +$('mixRoom').value; if (n.slice(2 * i, 2 * i + 2).some(value => value === null)) {
    $('mixResult').textContent = 'Enter this room’s bookings first.';
    return;
} $('mixU').value = n[2 * i]; $('mixO').value = n[2 * i + 1]; updateMix(); };
updateMix();
updateBookingSummary();
updateWorkflowProgress();
setTimeout(refreshSchedule, 0);
