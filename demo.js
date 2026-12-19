'use strict';
(() => {
    const storage = window.RatioFlowStorage;
    const scenarios = {
        standard: {
            label: 'Standard operating day',
            bookings: [12, 0, 10, 4, 0, 16, 0, 15],
            attendance: [0.55, 0.95, 0.72, 0.5, 0.28, 0.1],
            extraProgramming: []
        },
        'low-attendance': {
            label: 'Low attendance day',
            bookings: [8, 0, 8, 2, 0, 10, 0, 12],
            attendance: [0.5, 0.9, 0.65, 0.4, 0.2, 0.08],
            extraProgramming: ['Mia', 'Ruby']
        },
        'staff-absence': {
            label: 'Unexpected staff absence',
            bookings: [12, 0, 10, 4, 0, 16, 0, 15],
            attendance: [0.55, 0.95, 0.72, 0.5, 0.28, 0.1],
            absent: 'Ruby',
            extraProgramming: []
        },
        'high-attendance': {
            label: 'High attendance day',
            bookings: [13, 0, 12, 5, 0, 18, 0, 19],
            attendance: [0.6, 0.98, 0.85, 0.62, 0.35, 0.12],
            extraProgramming: []
        },
        'afternoon-departures': {
            label: 'Afternoon departures',
            bookings: [12, 0, 10, 4, 0, 16, 0, 15],
            attendance: [0.55, 0.95, 0.48, 0.24, 0.08, 0.04],
            extraProgramming: []
        }
    };

    const team = [
        { name: 'Ava', room: 'Nursery', start: '06:30', end: '14:30', role: 'Room', due: 120, self: true, selfTime: '07:30' },
        { name: 'Mia', room: 'Nursery', start: '07:00', end: '15:30', role: 'Room' },
        { name: 'Ella', room: 'Nursery', start: '08:00', end: '16:30', role: 'Room' },
        { name: 'Noah', room: 'Toddlers', start: '06:45', end: '15:00', role: 'Room', due: 120, self: true, selfTime: '07:45' },
        { name: 'Ruby', room: 'Toddlers', start: '07:15', end: '15:30', role: 'Room' },
        { name: 'Luca', room: 'Toddlers', start: '08:00', end: '16:30', role: 'Room' },
        { name: 'Zoe', room: 'Toddlers', start: '09:00', end: '17:00', role: 'Room' },
        { name: 'Isla', room: 'Pre-Kinder', start: '07:30', end: '15:30', role: 'Room', due: 120 },
        { name: 'Max', room: 'Pre-Kinder', start: '08:30', end: '16:30', role: 'Room' },
        { name: 'Leo', room: 'Pre-Kinder', start: '09:00', end: '17:00', role: 'Room' },
        { name: 'Grace', room: 'Kinder', start: '08:00', end: '16:00', role: 'Room', due: 120 },
        { name: 'Jack', room: 'Kinder', start: '09:00', end: '17:00', role: 'Room' },
        { name: 'Ivy', room: 'Kinder', start: '10:00', end: '18:30', role: 'Room' },
        { name: 'Kai', room: 'Break staff', start: '07:00', end: '15:30', role: 'Floater' },
        { name: 'Aria', room: 'Break staff', start: '08:30', end: '17:30', role: 'Floater' },
        { name: 'Morgan', room: 'Kinder', start: '08:00', end: '16:30', role: 'Management relief' },
        { name: 'Sophie', room: 'Nursery', start: '09:00', end: '17:00', role: 'Room' },
        { name: 'Finn', room: 'Kinder', start: '09:00', end: '17:00', role: 'Room' }
    ];
    const rooms = ['Nursery', 'Toddlers', 'Pre-Kinder', 'Kinder'];
    const ratio = [4, 11];
    const today = () => new Date().toLocaleDateString('en-CA');
    const dateKey = date => date.toLocaleDateString('en-CA');
    const minutes = value => {
        const [hour, minute] = value.split(':').map(Number);
        return hour * 60 + minute;
    };
    const timeAt = value => `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`;
    const makeId = () => crypto.randomUUID?.() || String(Date.now() + Math.random());
    const need = (underThree, threePlus) => {
        const underThreeEducators = Math.ceil(underThree / ratio[0]);
        return underThreeEducators + Math.ceil(Math.max(0, threePlus - (underThreeEducators * ratio[0] - underThree)) / ratio[1]);
    };

    function staffRows(scenario, extraProgramming = []) {
        return team.map(person => [
            person.name,
            person.room,
            person.start,
            person.end,
            person.role,
            'Both',
            String(person.due || (extraProgramming.includes(person.name) ? 120 : 0)),
            Boolean(person.self),
            person.selfTime || '',
            false,
            person.name === scenario.absent
        ]);
    }

    function scaledCounts(values, factor) {
        return values.map(value => Math.floor(value * factor));
    }

    function makePlannerPack(date, scenario) {
        const lateFactor = scenario.attendance;
        const settings = [
            ['profileName', 'RatioFlow Demonstration Centre'],
            ['style', 'Natural flow'],
            ['earliest', '11:30'],
            ['paid', '20'],
            ['meal', '30'],
            ['ratioU', '4'],
            ['ratioO', '11'],
            ['order20', true],
            ['stagger', true],
            ['begin', '08:10'],
            ['delay', '60'],
            ['gap', '60'],
            ['earlyLunch', '11:30'],
            ['lateLunch', '14:00'],
            ['targetEnd', '14:30'],
            ['maxwork', '240'],
            ['tail', '120'],
            ...rooms.map((_, index) => [`cap${index}`, '']),
            ...[['06:30', 10], ['07:30', 30], ['08:30', 65], ['09:30', 100], ['14:30', 90], ['15:30', 75], ['16:30', 45], ['17:30', 20], ['18:00', 10]].flatMap(([time, percent], index) => [
                [`pt${index}`, time],
                [`pp${index}`, String(percent)]
            ]),
            ['attMode', 'forecast'],
            ['scheduleMode', 'planning'],
            ['breakCoverStrategy', 'manager']
        ];
        const withoutRooms = (counts, roomIndexes) => {
            const result = [...counts];
            roomIndexes.forEach(index => result.splice(index * 2, 2, 0, 0));
            return result;
        };
        const forecastRows = [
            ['06:30', [1, 0, 0, 0, 0, 0, 0, 0]],
            ['07:00', withoutRooms(scaledCounts(scenario.bookings, 0.25), [2, 3])],
            ['07:30', [4, 0, 4, 0, 0, 0, 0, 0]],
            ['08:00', withoutRooms(scaledCounts(scenario.bookings, 0.6), [3])],
            ['08:30', scaledCounts(scenario.bookings, 0.72)],
            ['09:00', scaledCounts(scenario.bookings, 0.9)],
            ['09:30', scaledCounts(scenario.bookings, 0.98)],
            ['10:00', [...scenario.bookings]],
            ['14:30', scaledCounts(scenario.bookings, lateFactor[2])],
            ['15:00', withoutRooms(scaledCounts(scenario.bookings, 0.45), [0])],
            ['15:30', withoutRooms(scaledCounts(scenario.bookings, 0.32), [0])],
            ['16:00', withoutRooms(scaledCounts(scenario.bookings, 0.2), [0])],
            ['16:30', withoutRooms(scaledCounts(scenario.bookings, 0.15), [0])],
            ['17:00', [0, 0, 0, 0, 0, 0, 0, Math.min(7, Math.floor(scenario.bookings[7] * 0.35))]],
            ['18:00', [0, 0, 0, 0, 0, 0, 0, 2]],
            ['18:30', Array(8).fill(0)]
        ].map(([time, counts]) => ({
            base: false,
            kind: 'forecast',
            v: [time, ...counts.map(String)]
        }));
        return {
            schemaVersion: 2,
            date,
            mode: 'planning',
            combos: [],
            settings,
            staff: staffRows(scenario, scenario.extraProgramming),
            att: [
                { base: true, kind: undefined, v: scenario.bookings.map(String) },
                ...forecastRows
            ]
        };
    }

    function workspaceProfiles(extraProgramming = []) {
        return team.map(person => ({
            id: 'demo-' + person.name.toLowerCase(),
            name: person.name,
            room: person.room,
            qual: person.name === 'Morgan' ? 'ECT' : person.due ? 'Diploma' : 'Certificate III',
            hours: 38,
            due: person.due || (extraProgramming.includes(person.name) ? 120 : 0),
            start: person.start,
            end: person.end
        }));
    }

    function actualChildren(bookings, factor, index) {
        return bookings.map((value, roomIndex) => {
            const adjustment = index % 4 === roomIndex ? 1 : 0;
            return Math.max(0, Math.floor(value * factor) - adjustment);
        });
    }

    function makeActivities(roster, dayIndex, includeProgramming = true) {
        const activities = [];
        const leaders = roster.filter(row => Number(row[6]) >= 120 && row[10] !== true);
        roster.forEach((row, index) => {
            if (row[10] === true) return;
            const paidStart = row[7] ? minutes(row[8]) : 9 * 60 + (index % 10) * 10;
            let lunchStart = leaders.includes(row)
                ? 10 * 60 + 50 + leaders.indexOf(row) * 10
                : 11 * 60 + 30 + (index % 7) * 15;
            if (row[0] === 'Mia' && dayIndex % 9 === 2) lunchStart = 12 * 60 + 15;
            if (!(dayIndex % 13 === 4 && index === dayIndex % roster.length)) {
                activities.push({
                    id: makeId(),
                    person: row[0],
                    type: 'Paid break',
                    start: timeAt(paidStart),
                    end: timeAt(paidStart + 20),
                    notes: row[7] ? 'Self-covered morning break' : ''
                });
            }
            if (!(dayIndex % 17 === 8 && index === (dayIndex + 3) % roster.length)) {
                activities.push({
                    id: makeId(),
                    person: row[0],
                    type: 'Lunch',
                    start: timeAt(lunchStart),
                    end: timeAt(lunchStart + 30),
                    notes: ''
                });
            }
        });
        if (includeProgramming) {
            leaders.forEach((row, index) => activities.push({
                id: makeId(),
                person: row[0],
                type: 'Programming',
                start: index < 2 ? '12:00' : '14:00',
                end: index < 2 ? '14:00' : '16:00',
                notes: 'Completed in one continuous two-hour block'
            }));
        }
        const manager = roster.find(row => row[4] === 'Management relief' && row[10] !== true);
        if (manager) activities.push({
            id: makeId(),
            person: manager[0],
            type: 'Management floor coverage',
            start: '09:30',
            end: '10:30',
            notes: 'Room relief while educators take breaks'
        });
        if (dayIndex % 3 === 0) {
            activities.push({
                id: makeId(),
                person: 'Ava',
                type: 'Early finish',
                start: '14:00',
                end: '14:30',
                notes: 'Rostered to 14:30; released at 14:00 after departures'
            });
            activities.push({
                id: makeId(),
                person: 'Noah',
                type: 'Early finish',
                start: '14:30',
                end: '15:00',
                notes: 'Rostered to 15:00; released at 14:30 after departures'
            });
        }
        if (dayIndex % 9 === 2) {
            activities.push({
                id: makeId(),
                person: 'Mia',
                type: 'Room reassignment',
                start: '11:00',
                end: '12:00',
                notes: 'Temporarily redeployed to Toddlers after an unexpected absence'
            });
        }
        return activities;
    }

    function workingByRoom(roster, activities, time, children, dayIndex) {
        const at = minutes(time);
        const busy = new Set(activities.filter(item => minutes(item.start) <= at && at < minutes(item.end)).map(item => item.person));
        const reassigned = activities.find(item => item.type === 'Room reassignment' && minutes(item.start) <= at && at < minutes(item.end));
        const counts = rooms.map(room => roster.filter(row =>
            row[1] === room &&
            row[4] !== 'Management relief' &&
            row[10] !== true &&
            minutes(row[2]) <= at && at < minutes(row[3]) &&
            !busy.has(row[0]) &&
            !(reassigned?.person === row[0] && row[1] === 'Nursery')
        ).length);
        if (reassigned && rooms.includes('Toddlers')) counts[1]++;
        let support = roster.filter(row =>
            (row[1] === 'Break staff' || row[4] === 'Management relief') &&
            row[10] !== true &&
            minutes(row[2]) <= at && at < minutes(row[3]) &&
            !busy.has(row[0])
        );
        for (let roomIndex = 0; roomIndex < rooms.length && support.length; roomIndex++) {
            const underThree = children[roomIndex * 2];
            const threePlus = children[roomIndex * 2 + 1];
            const required = need(underThree, threePlus);
            while (counts[roomIndex] < required && support.length) {
                counts[roomIndex]++;
                support.shift();
            }
        }
        if (dayIndex % 10 === 3 && time === '11:30' && counts[0] > 0) counts[0]--;
        return counts;
    }

    function makeDay(date, dayIndex, scenario, current = false) {
        const roster = staffRows({ ...scenario, absent: current ? scenario.absent : (dayIndex % 15 === 7 ? 'Ruby' : undefined) }, scenario.extraProgramming);
        const profileRows = roster.map(row => [...row]);
        const bookings = current ? scenario.bookings : (dayIndex % 11 === 4
            ? [8, 0, 8, 2, 0, 12, 0, 13]
            : dayIndex % 9 === 3 ? [13, 0, 12, 5, 0, 18, 0, 19] : scenario.bookings);
        const actualFactors = current ? [0.78, 0.96, scenario.attendance[2]] : [0.74, 0.95, 0.65];
        const forecastFactors = current ? [0.82, 0.99, scenario.attendance[2]] : [0.8, 0.98, 0.7];
        const times = ['07:30', '11:30', '14:30'];
        const activities = current ? [] : makeActivities(profileRows, dayIndex);
        const checks = [];
        const forecasts = [];
        times.forEach((time, index) => {
            const actual = actualChildren(bookings, actualFactors[index], dayIndex + index);
            const forecast = actualChildren(bookings, forecastFactors[index], dayIndex + index + 2);
            const working = workingByRoom(profileRows, activities, time, actual, dayIndex);
            const counts = rooms.flatMap((_, roomIndex) => [actual[roomIndex * 2], actual[roomIndex * 2 + 1], working[roomIndex]]);
            const snapshot = {
                time,
                stamp: new Date(date + 'T' + time + ':00').getTime(),
                counts,
                ratios: [...ratio]
            };
            checks.push(snapshot);
            forecasts.push({ time, counts: forecast, ratios: [...ratio] });
        });
        return {
            checks,
            forecasts,
            activities,
            decisions: [],
            roster: profileRows,
            closed: !current
        };
    }

    function historyDays(date, scenario) {
        const days = {};
        const todayDate = new Date(date + 'T12:00:00');
        let index = 0;
        for (let offset = 28; offset >= 1; offset--) {
            const dayDate = new Date(todayDate);
            dayDate.setDate(dayDate.getDate() - offset);
            if (dayDate.getDay() === 0 || dayDate.getDay() === 6) continue;
            const key = dateKey(dayDate);
            days[key] = makeDay(key, index++, scenarios.standard);
        }
        return days;
    }

    function createWorkspace(date, scenario) {
        const days = historyDays(date, scenario);
        days[date] = makeDay(date, 1, scenario, true);
        return {
            profiles: workspaceProfiles(scenario.extraProgramming),
            days,
            interval: 30,
            templates: {}
        };
    }

    function seedDemo(id) {
        const scenario = scenarios[id];
        if (!scenario) throw new Error('Choose a valid demonstration scenario.');
        const date = today();
        const workspace = createWorkspace(date, scenario);
        const pack = makePlannerPack(date, scenario);
        window.RatioFlowPlanner.validateBackup(pack);
        storage.clearDemoData();
        storage.setDemoItem('ratioflow-v9-workspace', JSON.stringify(workspace));
        storage.setDemoItem('ratioflow-v9-drafts', '{}');
        storage.setDemoItem('ratioflow-v7', JSON.stringify(pack));
        storage.setDemoItem('ratioflow-v7-dates', JSON.stringify({ [date]: pack }));
        storage.setScenario(id);
        storage.setDemoMode(true);
        window.location.reload();
    }

    function enter() {
        if (!storage.isDemo()) {
            window.RatioFlowWorkspace?.prepareForDemo?.();
            window.RatioFlowPlanner?.flush?.();
        }
        window.setTimeout(() => seedDemo('standard'), 750);
    }

    function reset() {
        seedDemo(storage.getScenario());
    }

    function exit() {
        storage.setDemoMode(false);
        window.location.reload();
    }

    function initializeBanner() {
        const banner = document.getElementById('demoBanner');
        if (!storage.isDemo()) {
            banner.hidden = true;
            return;
        }
        banner.hidden = false;
        document.getElementById('demoScenarioSelect').value = storage.getScenario();
        document.getElementById('changeDemoScenario').addEventListener('click', () => {
            const picker = document.getElementById('demoScenarioPicker');
            picker.hidden = !picker.hidden;
        });
        document.getElementById('applyDemoScenario').addEventListener('click', () => {
            seedDemo(document.getElementById('demoScenarioSelect').value);
        });
        document.getElementById('resetDemo').addEventListener('click', reset);
        document.getElementById('exitDemo').addEventListener('click', exit);
    }

    document.getElementById('tryDemoToday').addEventListener('click', enter);
    initializeBanner();
    window.RatioFlowDemo = { enter, reset, exit, scenarios: Object.keys(scenarios) };
})();
