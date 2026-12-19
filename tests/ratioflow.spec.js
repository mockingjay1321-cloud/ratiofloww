const { test, expect } = require('@playwright/test');

const pages = ['Today', 'Roster', 'Educators', 'Insights', 'Settings'];
const workspaceBackup = (profiles = []) => ({
  profiles,
  days: {},
  interval: 30,
  templates: {}
});
const syntheticProfile = (id, name) => ({
  id,
  name,
  room: 'Nursery',
  qual: 'Diploma',
  hours: 38,
  due: 0,
  start: '08:00',
  end: '16:00'
});
const pageErrors = new WeakMap();
const openTodayStep = async (page, step) => {
  await page.getByRole('button', { name: 'Today', exact: true }).click();
  await page.locator(`[data-workflow-step="${step}"]`).click();
};
const addPlannerEducator = async (page, name, { room = 'Nursery', start = '08:00', finish = '16:00', role = 'Room', due = '0' } = {}) => {
  await page.getByRole('button', { name: '+ Add educator' }).click();
  const educator = page.locator('#staff tr').last();
  await educator.locator('input[type="text"]').fill(name);
  await educator.locator('select').nth(0).selectOption(room);
  await educator.locator('input[type="time"]').nth(0).fill(start);
  await educator.locator('input[type="time"]').nth(1).fill(finish);
  await educator.locator('select').nth(1).selectOption(role);
  await educator.locator('input[type="number"]').fill(due);
  return educator;
};
const fillBookings = async (page, values = Array(8).fill('0')) => {
  await openTodayStep(page, 1);
  for (let i = 0; i < values.length; i++) await page.locator('#attendance input[type="number"]').nth(i).fill(values[i]);
};
const seedSyntheticDay = async page => {
  await fillBookings(page, ['9', '0', '8', '0', '0', '10', '0', '22']);
  await openTodayStep(page, 3);
  const educators = [
    ['Educator 1', 'Toddlers', '06:30', '14:30', 'Room', 120],
    ['Educator 2', 'Nursery', '07:00', '15:00', 'Room', 0],
    ['Educator 3', 'Nursery', '08:00', '16:00', 'Room', 0],
    ['Educator 4', 'Toddlers', '08:00', '16:00', 'Room', 0],
    ['Educator 5', 'Kinder', '08:15', '16:15', 'Room', 0],
    ['Educator 6', 'Kinder', '08:30', '16:30', 'Room', 0],
    ['Educator 7', 'Kinder', '09:00', '17:00', 'Room', 0],
    ['Educator 8', 'Toddlers', '09:30', '17:30', 'Floater', 0],
    ['Educator 9', 'Pre-Kinder', '10:00', '18:30', 'Room', 0],
    ['Educator 10', 'Nursery', '10:00', '18:30', 'Floater', 0]
  ];
  for (const [name, room, start, finish, role, due] of educators)
    await addPlannerEducator(page, name, { room, start, finish, role, due: String(due) });
};

test.beforeEach(async ({ page }) => {
  const errors = [];
  pageErrors.set(page, errors);
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
});

test.afterEach(async ({ page }) => {
  expect(pageErrors.get(page)).toEqual([]);
});

test('loads without JavaScript errors and navigates every workspace tab', async ({ page }) => {
  await expect(page.locator('#profileName')).toHaveValue('');
  for (const name of pages) {
    await page.getByRole('button', { name, exact: true }).click();
    await expect(page.getByRole('button', { name, exact: true })).toHaveClass(/selected/);
  }
});

test('starts with no sample educators, bookings, room capacities or mixed-age values', async ({ page }) => {
  await expect(page.locator('#staff tr')).toHaveCount(0);
  await expect.poll(() => page.locator('#attendance input[type="number"]').evaluateAll(inputs => inputs.map(input => input.value))).toEqual(Array(8).fill(''));
  await expect.poll(() => page.locator('#capacities input[type="number"]').evaluateAll(inputs => inputs.map(input => input.value))).toEqual(Array(4).fill(''));
  await expect(page.locator('#mixU')).toHaveValue('');
  await expect(page.locator('#mixO')).toHaveValue('');
  await expect(page.locator('#mixE')).toHaveValue('');
  await expect(page.locator('#bookingSummary')).toContainText('Enter bookings');
  await expect(page.locator('#results')).toContainText('Enter daily bookings and educator shifts');
  await expect(page.locator('[data-step-status="1"]')).toHaveText('In progress');
  expect(await page.evaluate(() => {
    const backup = window.RatioFlowPlanner.exportBackup();
    return window.RatioFlowPlanner.validateBackup(backup).att[0].v;
  })).toEqual(Array(8).fill(''));
  await expect(page.getByRole('button', { name: 'Try demonstration' })).toBeVisible();
  await page.getByRole('button', { name: 'Today', exact: true }).click();
  await expect(page.locator('#rfContent .rf-metrics')).toContainText('Not entered');
  await page.getByRole('button', { name: 'Educators', exact: true }).click();
  await expect(page.locator('#rfContent')).not.toContainText('Educator 1');
});

test('standard demonstration uses the scheduler and keeps programming in continuous covered blocks', async ({ page }) => {
  await page.getByRole('button', { name: 'Try demonstration' }).click();
  await expect(page.locator('#demoBanner')).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.RatioFlowPlanner.getBookings().reduce((total, count) => total + count, 0))).toBe(57);
  await expect(page.locator('#staff tr')).toHaveCount(18);
  await expect(page.locator('#results')).toContainText('No unresolved break, programming, or hard timing issues detected');
  await expect(page.locator('#results')).toContainText('Ava');

  const programmingRows = page.locator('#results .card').filter({ hasText: 'Programming list' }).last().locator('tbody tr');
  await expect(programmingRows).toHaveCount(4);
  const blocks = await programmingRows.evaluateAll(rows => rows.map(row => ({
    minutes: row.cells[0].textContent.split('–').map(value => value.trim()),
    cover: row.cells[4].textContent.trim()
  })));
  expect(blocks.every(block => {
    const [start, end] = block.minutes;
    const toMinutes = value => Number(value.slice(0, 2)) * 60 + Number(value.slice(3));
    return toMinutes(end) - toMinutes(start) === 120 && block.cover && block.cover !== 'own break';
  })).toBe(true);

  await page.reload();
  await expect(page.locator('#demoBanner')).toBeVisible();
  await expect(page.locator('#results')).toContainText('No unresolved break, programming, or hard timing issues detected');
});

test('demo scenarios reset independently and exiting restores real data and drafts', async ({ page }) => {
  const realData = await page.evaluate(() => {
    const date = document.querySelector('#rfDate').value;
    const workspace = {
      profiles: [{ id: 'real-profile', name: 'Real Educator', room: 'Nursery', qual: 'Diploma', hours: 38, due: 0, start: '08:00', end: '16:00' }],
      days: {},
      interval: 30,
      templates: {}
    };
    const pack = window.RatioFlowPlanner.exportBackup();
    pack.att[0].v = Array(8).fill('0');
    pack.settings = pack.settings.map(([id, value]) => id === 'profileName' ? [id, 'Real Centre'] : [id, value]);
    localStorage.setItem('ratioflow-v9-workspace', JSON.stringify(workspace));
    localStorage.setItem('ratioflow-v9-drafts', JSON.stringify({ [`${date}:Today`]: { rfNotes: 'Keep this unsaved draft' } }));
    localStorage.setItem('ratioflow-v7', JSON.stringify(pack));
    localStorage.setItem('ratioflow-v7-dates', JSON.stringify({ [date]: pack }));
    return { date, workspace: JSON.stringify(workspace) };
  });
  await page.reload();
  await expect(page.locator('#rfNotes')).toHaveValue('Keep this unsaved draft');
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('button', { name: 'Load demonstration data' }).click();
  await expect(page.locator('#demoBanner')).toBeVisible();
  await expect(page.locator('#staff tr')).toHaveCount(18);

  const realWorkspaceBeforeScenarios = await page.evaluate(() => localStorage.getItem('ratioflow-v9-workspace'));
  expect(realWorkspaceBeforeScenarios).toBe(realData.workspace);
  await page.getByRole('button', { name: 'Change scenario' }).click();
  const scenarios = [
    ['low-attendance', 40, 18],
    ['staff-absence', 57, 17],
    ['high-attendance', 67, 18],
    ['afternoon-departures', 57, 18]
  ];
  for (const [scenario, bookings, staff] of scenarios) {
    await page.locator('#demoScenarioSelect').selectOption(scenario);
    await page.getByRole('button', { name: 'Load scenario' }).click();
    await expect.poll(() => page.evaluate(() => window.RatioFlowStorage.getScenario())).toBe(scenario);
    await expect.poll(() => page.evaluate(() => window.RatioFlowPlanner.getBookings().reduce((total, count) => total + count, 0))).toBe(bookings);
    await expect(page.locator('#staff tr')).toHaveCount(18);
    await expect.poll(() => page.evaluate(() => window.RatioFlowPlanner.getStaffCount())).toBe(staff);
    if (scenario !== 'afternoon-departures') await page.getByRole('button', { name: 'Change scenario' }).click();
  }
  await page.getByRole('button', { name: 'Reset demo' }).click();
  await expect.poll(() => page.evaluate(() => window.RatioFlowStorage.getScenario())).toBe('afternoon-departures');
  await expect.poll(() => page.evaluate(() => window.RatioFlowPlanner.getBookings().reduce((total, count) => total + count, 0))).toBe(57);
  await expect(page.getByRole('button', { name: 'Exit demo' })).toBeVisible();

  await page.getByRole('button', { name: 'Insights' }).click();
  await expect(page.locator('#rfContent')).toContainText('Demonstration history · previous 28 days');
  await expect(page.locator('#rfContent')).toContainText('Average absolute forecast variance');
  await page.reload();
  await expect(page.locator('#demoBanner')).toBeVisible();
  await page.getByRole('button', { name: 'Exit demo' }).click();
  await expect(page.locator('#demoBanner')).toBeHidden();
  await page.getByRole('button', { name: 'Educators', exact: true }).click();
  await expect(page.locator('#rfContent')).toContainText('Real Educator');
  await expect(page.locator('#rfNotes')).toHaveValue('Keep this unsaved draft');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('ratioflow-v9-workspace')).profiles[0].name)).toBe('Real Educator');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('ratioflow-v7')).settings.find(([id]) => id === 'profileName')[1])).toBe('Real Centre');
  expect(realData.date).toBeTruthy();
});

test('keeps unsaved workspace drafts when switching tabs', async ({ page }) => {
  await openTodayStep(page, 5);
  await page.locator('#rfNotes').fill('Maintain coverage until the next check-in');
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('button', { name: 'Today', exact: true }).click();
  await expect(page.locator('#rfNotes')).toHaveValue('Maintain coverage until the next check-in');
});

test('creates, edits and deletes educator profiles, persisting changes after refresh', async ({ page }) => {
  await page.getByRole('button', { name: 'Educators', exact: true }).click();
  await page.locator('#rfName').fill('Test Educator');
  await page.getByRole('button', { name: 'Save educator' }).click();
  await expect(page.locator('#rfContent')).toContainText('Test Educator');

  await page.locator('#rfContent tbody tr').filter({ hasText: 'Test Educator' }).getByRole('button', { name: 'Edit' }).click();
  await page.locator('#rfName').fill('Updated Test Educator');
  await page.getByRole('button', { name: 'Save educator' }).click();
  await expect(page.locator('#rfContent')).toContainText('Updated Test Educator');
  await expect(page.locator('#rfContent')).not.toContainText('Test Educator</td>');

  await page.reload();
  await page.getByRole('button', { name: 'Educators', exact: true }).click();
  await expect(page.locator('#rfContent')).toContainText('Updated Test Educator');
  await page.locator('#rfContent tbody tr').filter({ hasText: 'Updated Test Educator' }).getByRole('button', { name: 'Remove' }).click();
  await expect(page.locator('#rfContent')).not.toContainText('Updated Test Educator');
});

test('adds a saved educator profile to today with usual shifts', async ({ page }) => {
  await page.getByRole('button', { name: 'Educators', exact: true }).click();
  await page.locator('#rfName').fill('Synthetic educator');
  await page.getByRole('button', { name: 'Save educator' }).click();
  await page.reload();
  await openTodayStep(page, 3);
  const savedOption = page.locator('#savedEducatorSelect option').nth(1);
  await page.locator('#savedEducatorSelect').selectOption(await savedOption.getAttribute('value'));
  await page.getByRole('button', { name: 'Add to today' }).click();
  const educator = page.locator('#staff tr').last();
  await expect(educator.locator('input[type="text"]')).toHaveValue('Synthetic educator');
  await expect(educator.locator('input[type="time"]').nth(0)).toHaveValue('08:00');
  await expect(educator.locator('input[type="time"]').nth(1)).toHaveValue('16:00');
});

test('adds a saved Break staff profile as break-list cover', async ({ page }) => {
  await page.getByRole('button', { name: 'Educators', exact: true }).click();
  await page.locator('#rfName').fill('Break cover educator');
  await page.locator('#rfRoom').selectOption('Break staff');
  await page.getByRole('button', { name: 'Save educator' }).click();
  await expect(page.locator('#rfContent')).toContainText('Break staff');

  await page.reload();
  await openTodayStep(page, 3);
  const option = page.locator('#savedEducatorSelect option').filter({ hasText: 'Break staff' });
  await page.locator('#savedEducatorSelect').selectOption(await option.getAttribute('value'));
  await page.getByRole('button', { name: 'Add to today' }).click();

  const educator = page.locator('#staff tr').last();
  await expect(educator.locator('input[type="text"]')).toHaveValue('Break cover educator');
  await expect(educator.locator('select').nth(0)).toHaveValue('Break staff');
  await expect(educator.locator('select').nth(1)).toHaveValue('Floater');
  await expect(educator.locator('input[aria-label="Return to room"]')).toHaveCount(0);

  await fillBookings(page);
  await openTodayStep(page, 4);
  await page.getByRole('button', { name: 'Recalculate schedule' }).click();
  await expect(page.locator('#results')).toContainText('Break cover educator — cover availability');
});

test('selecting Break staff in today roster assigns break-list cover', async ({ page }) => {
  await openTodayStep(page, 3);
  const educator = await addPlannerEducator(page, 'Break cover educator');
  await educator.locator('select').nth(0).selectOption('Break staff');
  await expect(educator.locator('select').nth(1)).toHaveValue('Floater');
  await fillBookings(page);
  await openTodayStep(page, 4);
  await page.getByRole('button', { name: 'Recalculate schedule' }).click();
  await expect(page.locator('#results')).toContainText('Break cover educator — cover availability');
});

test('removes return-to-room input and migrates older planner rows', async ({ page }) => {
  await fillBookings(page);
  await openTodayStep(page, 3);
  await addPlannerEducator(page, 'Legacy educator');
  await expect(page.getByRole('columnheader', { name: 'Return to room' })).toHaveCount(0);

  const date = await page.locator('#rfDate').inputValue();
  const legacyPack = await page.evaluate(() => {
    const pack = window.RatioFlowPlanner.exportBackup();
    pack.staff = [['Legacy educator', 'Nursery', '08:00', '16:00', 'Room', '14:30', '20 only', '0', false, '', false, false]];
    return pack;
  });
  await page.evaluate(({ pack, date }) => {
    localStorage.setItem('ratioflow-v7', JSON.stringify(pack));
    const dates = JSON.parse(localStorage.getItem('ratioflow-v7-dates') || '{}');
    dates[date] = pack;
    localStorage.setItem('ratioflow-v7-dates', JSON.stringify(dates));
  }, { pack: legacyPack, date });
  await page.reload();
  await openTodayStep(page, 3);

  const restored = page.locator('#staff tr').first();
  await expect(restored.locator('select').nth(2)).toHaveValue('20 only');
  await expect(restored.locator('input[type="number"]')).toHaveValue('0');
  await expect(restored.locator('input[type="time"]')).toHaveCount(3);
});

test('reports storage failures and rolls back an unsaved workspace change', async ({ page }) => {
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === 'ratioflow-v9-workspace') throw new DOMException('Quota exceeded', 'QuotaExceededError');
      return original.call(this, key, value);
    };
  });
  await page.getByRole('button', { name: 'Educators', exact: true }).click();
  await page.locator('#rfName').fill('Not persisted');
  await page.getByRole('button', { name: 'Save educator' }).click();
  await expect(page.locator('#rfStatus')).toContainText('Storage write failed');
  await expect(page.locator('#rfContent')).not.toContainText('Not persisted');
  expect(await page.evaluate(() => localStorage.getItem('ratioflow-v9-workspace'))).toBeNull();
});

test('protects unreadable workspace data from overwrite and recovers via validated import', async ({ page }) => {
  const corrupted = '{"profiles":[';
  await page.evaluate(value => localStorage.setItem('ratioflow-v9-workspace', value), corrupted);
  await page.reload();
  await expect(page.locator('#rfStatus')).toContainText('existing data remains untouched');
  await page.getByRole('button', { name: 'Educators', exact: true }).click();
  await page.locator('#rfName').fill('Do not overwrite old data');
  await page.getByRole('button', { name: 'Save educator' }).click();
  await expect(page.locator('#rfStatus')).toContainText('Storage write failed');
  expect(await page.evaluate(() => localStorage.getItem('ratioflow-v9-workspace'))).toBe(corrupted);

  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  page.once('dialog', dialog => dialog.accept());
  await page.locator('#rfImport').setInputFiles({
    name: 'recovery.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(workspaceBackup([syntheticProfile('recovered', 'Recovered profile')])) )
  });
  await expect(page.locator('#rfImportStatus')).toContainText('Workspace restored successfully');
  await page.getByRole('button', { name: 'Educators', exact: true }).click();
  await expect(page.locator('#rfContent')).toContainText('Recovered profile');
});

test('captures planner shifts on a date and keeps dates independent', async ({ page }) => {
  await openTodayStep(page, 3);
  await addPlannerEducator(page, 'Date one educator');
  await page.getByRole('button', { name: 'Roster', exact: true }).click();
  const firstDate = await page.locator('#rfDate').inputValue();
  await page.getByRole('button', { name: 'Capture planner shifts' }).click();
  await expect(page.locator('#rfContent')).toContainText('Date one educator');

  const nextDate = await page.evaluate(value => {
    const date = new Date(`${value}T12:00:00`);
    date.setDate(date.getDate() + 1);
    return date.toLocaleDateString('en-CA');
  }, firstDate);
  await page.locator('#rfDate').fill(nextDate);
  await page.locator('#rfDate').dispatchEvent('change');
  await expect(page.locator('#rfContent')).not.toContainText('Date one educator');
  await page.locator('#rfDate').fill(firstDate);
  await page.locator('#rfDate').dispatchEvent('change');
  await expect(page.locator('#rfContent')).toContainText('Date one educator');
});

test('autosaves separate planner drafts per date', async ({ page }) => {
  await openTodayStep(page, 3);
  const firstDate = await page.locator('#rfDate').inputValue();
  await addPlannerEducator(page, 'Date one educator');
  await page.locator('#staff input[type="text"]').first().fill('Date one educator');
  await expect.poll(() => page.evaluate(date => localStorage.getItem(`ratioflow-v7-draft:${date}`), firstDate)).not.toBeNull();

  const nextDate = await page.evaluate(value => {
    const date = new Date(`${value}T12:00:00`);
    date.setDate(date.getDate() + 1);
    return date.toLocaleDateString('en-CA');
  }, firstDate);
  await page.locator('#rfDate').fill(nextDate);
  await page.locator('#rfDate').dispatchEvent('change');
  await openTodayStep(page, 3);
  await addPlannerEducator(page, 'Date two educator');
  await page.locator('#staff input[type="text"]').first().fill('Date two educator');
  await expect.poll(() => page.evaluate(date => localStorage.getItem(`ratioflow-v7-draft:${date}`), nextDate)).not.toBeNull();

  await page.locator('#rfDate').fill(firstDate);
  await page.locator('#rfDate').dispatchEvent('change');
  await openTodayStep(page, 3);
  await expect(page.locator('#staff input[type="text"]').first()).toHaveValue('Date one educator');
});

test('preserves completed paid breaks and flags records after the hard cutoff', async ({ page }) => {
  await openTodayStep(page, 3);
  await addPlannerEducator(page, 'Educator 1');
  await fillBookings(page);
  await openTodayStep(page, 5);
  await page.locator('#rfPerson').fill('Educator 1');
  await page.locator('#rfType').selectOption('Paid break');
  await page.locator('#rfAStart').fill('14:20');
  await page.locator('#rfAEnd').fill('14:40');
  await page.getByRole('button', { name: 'Record completed activity' }).click();
  await expect.poll(() => page.evaluate(() => window.RatioFlowWorkspace.completedActivities().map(activity => activity.type))).toContain('Paid break');

  await openTodayStep(page, 4);
  await page.getByRole('button', { name: 'Recalculate schedule' }).click();
  const tracker = page.locator('#results').getByRole('heading', { name: 'Educator entitlement tracker' }).locator('..');
  await expect(tracker).toContainText('Completed');
  await expect(page.locator('#results')).toContainText('completed paid break: recorded after the 14:30 break cutoff');
});

test('does not treat a short paid break as a complete entitlement', async ({ page }) => {
  await openTodayStep(page, 3);
  await addPlannerEducator(page, 'Educator 1');
  await fillBookings(page);
  await openTodayStep(page, 5);
  await page.locator('#rfPerson').fill('Educator 1');
  await page.locator('#rfType').selectOption('Paid break');
  await page.locator('#rfAStart').fill('09:30');
  await page.locator('#rfAEnd').fill('09:40');
  await page.getByRole('button', { name: 'Record completed activity' }).click();

  await openTodayStep(page, 4);
  await page.getByRole('button', { name: 'Recalculate schedule' }).click();
  await expect(page.locator('#results')).toContainText('recorded paid break is 10 min; 20 min entitlement remains outstanding');
});

test('stores and restores live scheduling mode', async ({ page }) => {
  await openTodayStep(page, 4);
  const date = await page.locator('#rfDate').inputValue();
  await page.locator('#scheduleMode').selectOption('live');
  await expect.poll(() => page.evaluate(value => localStorage.getItem(`ratioflow-v7-draft:${value}`), date)).not.toBeNull();
  await page.reload();
  await openTodayStep(page, 4);
  await expect(page.locator('#scheduleMode')).toHaveValue('live');
});

test('exports workspace and planner JSON with expected data structures', async ({ page }) => {
  await page.getByRole('button', { name: 'Settings', exact: true }).click();

  const workspaceDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export workspace backup' }).click();
  const workspace = await (await workspaceDownload).createReadStream();
  let workspaceJson = '';
  for await (const chunk of workspace) workspaceJson += chunk;
  expect(JSON.parse(workspaceJson)).toMatchObject({ profiles: [], days: {}, interval: 30, templates: {} });

  const plannerDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export planner backup' }).click();
  const planner = await (await plannerDownload).createReadStream();
  let plannerJson = '';
  for await (const chunk of planner) plannerJson += chunk;
  expect(JSON.parse(plannerJson)).toEqual(expect.objectContaining({
    combos: expect.any(Array),
    settings: expect.any(Array),
    staff: expect.any(Array),
    att: expect.any(Array)
  }));
});

test('rejects invalid workspace JSON and preserves existing data', async ({ page }) => {
  await page.getByRole('button', { name: 'Educators', exact: true }).click();
  await page.locator('#rfName').fill('Keep Existing');
  await page.getByRole('button', { name: 'Save educator' }).click();
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.locator('#rfImport').setInputFiles({
    name: 'invalid.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ profiles: 'not-an-array' }))
  });
  await expect(page.locator('#rfImportStatus')).toContainText('Restore failed');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('ratioflow-v9-workspace')).profiles[0].name)).toBe('Keep Existing');
  await page.locator('#rfImport').setInputFiles({
    name: 'invalid-profile.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(workspaceBackup([{ id: 'bad', name: 'Malformed profile' }])) )
  });
  await expect(page.locator('#rfImportStatus')).toContainText('invalid educator profile');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('ratioflow-v9-workspace')).profiles[0].name)).toBe('Keep Existing');
  await openTodayStep(page, 2);
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await expect(page.locator('#rfImport')).toHaveValue('');
});

test('preserves the current workspace when local storage rejects a restore', async ({ page }) => {
  await page.getByRole('button', { name: 'Educators', exact: true }).click();
  await page.locator('#rfName').fill('Stored profile');
  await page.getByRole('button', { name: 'Save educator' }).click();
  const before = await page.evaluate(() => localStorage.getItem('ratioflow-v9-workspace'));
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === 'ratioflow-v9-workspace') throw new DOMException('Quota exceeded', 'QuotaExceededError');
      return original.call(this, key, value);
    };
  });
  page.once('dialog', dialog => dialog.accept());
  await page.locator('#rfImport').setInputFiles({
    name: 'replacement.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(workspaceBackup([syntheticProfile('replacement', 'Replacement')])) )
  });
  await expect(page.locator('#rfImportStatus')).toContainText('Restore failed');
  expect(await page.evaluate(() => localStorage.getItem('ratioflow-v9-workspace'))).toBe(before);
  await page.getByRole('button', { name: 'Educators', exact: true }).click();
  await expect(page.locator('#rfContent')).toContainText('Stored profile');
  await expect(page.locator('#rfContent')).not.toContainText('Replacement');
});

test('imports a valid workspace backup after confirmation', async ({ page }) => {
  await page.getByRole('button', { name: 'Educators', exact: true }).click();
  await page.locator('#rfName').fill('Unsaved old profile');
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  page.once('dialog', dialog => dialog.accept());
  await page.locator('#rfImport').setInputFiles({
    name: 'workspace.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(workspaceBackup([{ id: 'synthetic-1', name: 'Synthetic Educator', room: 'Nursery', qual: 'Diploma', hours: 38, due: 60, start: '08:00', end: '16:00' }])) )
  });
  await expect(page.locator('#rfImportStatus')).toContainText('Workspace restored successfully');
  await page.getByRole('button', { name: 'Educators', exact: true }).click();
  await expect(page.locator('#rfName')).toHaveValue('');
  await expect(page.locator('#rfContent')).not.toContainText('Unsaved old profile');
  await expect(page.locator('#rfContent')).toContainText('Synthetic Educator');
});

test('cancelling a valid workspace restore keeps the current workspace', async ({ page }) => {
  await page.getByRole('button', { name: 'Educators', exact: true }).click();
  await page.locator('#rfName').fill('Existing profile');
  await page.getByRole('button', { name: 'Save educator' }).click();
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  page.once('dialog', dialog => dialog.dismiss());
  await page.locator('#rfImport').setInputFiles({
    name: 'replacement.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(workspaceBackup([syntheticProfile('replacement', 'Replacement')])) )
  });
  await expect(page.locator('#rfImportStatus')).toContainText('Restore cancelled');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('ratioflow-v9-workspace')).profiles[0].name)).toBe('Existing profile');
});

test('rejects invalid planner JSON without replacing saved planner data', async ({ page }) => {
  await openTodayStep(page, 3);
  await addPlannerEducator(page, 'Preserved planner educator');
  await fillBookings(page);
  await expect.poll(() => page.evaluate(() => localStorage.getItem('ratioflow-v7'))).not.toBeNull();
  const before = await page.evaluate(() => localStorage.getItem('ratioflow-v7'));
  const invalidBackup = JSON.parse(before);
  invalidBackup.staff[0] = ['incomplete row'];
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.locator('#rfPlannerImport').setInputFiles({
    name: 'invalid-planner.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(invalidBackup))
  });
  await expect(page.locator('#rfImportStatus')).toContainText('invalid educator row');
  expect(await page.evaluate(() => localStorage.getItem('ratioflow-v7'))).toBe(before);
});

test('cancelling planner restoration leaves the saved planner untouched', async ({ page }) => {
  await openTodayStep(page, 3);
  await addPlannerEducator(page, 'Keep this planner');
  await fillBookings(page);
  await expect.poll(() => page.evaluate(() => localStorage.getItem('ratioflow-v7'))).not.toBeNull();
  const before = await page.evaluate(() => localStorage.getItem('ratioflow-v7'));
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  page.once('dialog', dialog => dialog.dismiss());
  await page.locator('#rfPlannerImport').setInputFiles({
    name: 'valid-planner.json',
    mimeType: 'application/json',
    buffer: Buffer.from(before)
  });
  await expect(page.locator('#rfImportStatus')).toContainText('Restore cancelled');
  expect(await page.evaluate(() => localStorage.getItem('ratioflow-v7'))).toBe(before);
});

test('restores planner JSON and persists it across reload', async ({ page }) => {
  await openTodayStep(page, 3);
  await addPlannerEducator(page, 'Planner educator');
  await fillBookings(page);
  await expect.poll(() => page.evaluate(() => localStorage.getItem('ratioflow-v7'))).not.toBeNull();
  const plannerBackup = await page.evaluate(() => ({
    ...JSON.parse(localStorage.getItem('ratioflow-v7')),
    settings: [...JSON.parse(localStorage.getItem('ratioflow-v7')).settings.filter(([id]) => id !== 'profileName'), ['profileName', 'Restored planner']]
  }));
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  page.once('dialog', dialog => dialog.accept());
  await page.locator('#rfPlannerImport').setInputFiles({
    name: 'planner.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(plannerBackup))
  });
  await expect(page.locator('#profileName')).toHaveValue('Restored planner');
  await page.reload();
  await expect(page.locator('#profileName')).toHaveValue('Restored planner');
});

test('protects unreadable planner data from overwrite and recovers via validated import', async ({ page }) => {
  const backup = await page.evaluate(() => {
    const pack = window.RatioFlowPlanner.exportBackup();
    pack.settings.find(([id]) => id === 'profileName')[1] = 'Recovered planner';
    return JSON.stringify(pack);
  });
  const corrupted = '{"settings":[';
  await page.evaluate(value => localStorage.setItem('ratioflow-v7', value), corrupted);
  await page.reload();
  await expect(page.locator('#saveStatus')).toContainText('existing data remains untouched');
  await openTodayStep(page, 3);
  await addPlannerEducator(page, 'Do not overwrite planner data');
  await page.waitForTimeout(800);
  expect(await page.evaluate(() => localStorage.getItem('ratioflow-v7'))).toBe(corrupted);
  await expect(page.locator('#saveStatus')).toContainText('existing data remains untouched');

  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  page.once('dialog', dialog => dialog.accept());
  await page.locator('#rfPlannerImport').setInputFiles({
    name: 'planner-recovery.json',
    mimeType: 'application/json',
    buffer: Buffer.from(backup)
  });
  await openTodayStep(page, 3);
  await expect(page.locator('#profileName')).toHaveValue('Recovered planner');
});

test('records timestamped attendance without treating empty counts as zero', async ({ page }) => {
  await openTodayStep(page, 2);
  await page.getByRole('button', { name: 'Confirm attendance snapshot' }).click();
  await expect(page.locator('#rfStatus')).toContainText('Could not save: Enter all counts');

  for (let i = 0; i < 12; i++) await page.locator(`#rfC${i}`).fill(String(i % 3 === 0 ? 1 : 0));
  await page.getByRole('button', { name: 'Confirm attendance snapshot' }).click();
  const snapshot = await page.evaluate(() => JSON.parse(localStorage.getItem('ratioflow-v9-workspace')).days[document.querySelector('#rfDate').value].checks[0]);
  expect(snapshot.counts).toHaveLength(12);
  expect(snapshot.counts[0]).toBe(1);
  expect(snapshot.stamp).toEqual(expect.any(Number));
});

test('generates break and programming allocations and reports their outcomes', async ({ page }) => {
  await seedSyntheticDay(page);
  await openTodayStep(page, 4);
  await page.getByRole('button', { name: 'Recalculate schedule' }).click();
  await expect(page.locator('#results')).toContainText('Educator entitlement tracker');
  await expect(page.locator('#results')).toContainText('Programming minutes allocated / due');
  await expect(page.locator('#refreshStatus')).toContainText('Schedule refreshed at');
  const metrics = page.locator('#results .grid .card');
  expect(Number(await metrics.nth(1).locator('.metric').textContent())).toBeGreaterThan(0);
  await expect(page.locator('#results')).toContainText('120 minutes programming remains outstanding');

  await page.locator('[data-workflow-step="1"]').click();
  for (const booking of await page.locator('#attendance input[type="number"]').all()) await booking.fill('0');
  await page.locator('[data-workflow-step="3"]').click();
  const staffRows = page.locator('#staff tr');
  for (let i = await staffRows.count() - 1; i > 0; i--) await staffRows.nth(i).getByRole('button', { name: 'Remove educator' }).click();
  const educator = page.locator('#staff tr').first();
  await educator.locator('input[type="time"]').nth(0).fill('08:00');
  await educator.locator('input[type="time"]').nth(1).fill('16:00');
  await educator.locator('select').nth(2).selectOption('None');
  await page.locator('[data-workflow-step="4"]').click();
  await page.getByRole('button', { name: 'Recalculate schedule' }).click();
  expect(Number(await page.locator('#results .grid .card').nth(3).locator('.metric').textContent())).toBeGreaterThan(0);
  await expect(page.locator('#results')).toContainText('0 / 120');
});

test('shows two break lists, the 14:30 cutoff and early-shift handover', async ({ page }) => {
  await seedSyntheticDay(page);
  await openTodayStep(page, 4);
  await page.getByRole('button', { name: 'Recalculate schedule' }).click();

  const lists = page.locator('#results .card').filter({ has: page.getByRole('heading', { name: 'Break lists' }) });
  await expect(lists).toContainText('Hard cutoff: no breaks after 14:30');
  await expect(lists).toContainText('Educator 1 (Toddlers) 06:30–14:30');
  await expect(lists).toContainText('Educator 2 (Nursery) 07:00–15:00');
  await expect(lists.getByRole('heading', { name: /Break List 1/ })).toBeVisible();
  await expect(lists.getByRole('heading', { name: /Break List 2/ })).toBeVisible();
  const times = await lists.locator('tbody tr td:first-child').allTextContents();
  for (const time of times) {
    const end = Number(time.slice(-5, -3)) * 60 + Number(time.slice(-2));
    expect(end).toBeLessThanOrEqual(14 * 60 + 30);
  }
});

test('maps Break staff to the rooms of the two earliest shifts', async ({ page }) => {
  await fillBookings(page, ['4', '0', '4', '0', '0', '0', '0', '0']);
  await openTodayStep(page, 3);
  for (const [name, room, start, finish] of [
    ['Early Nursery educator', 'Nursery', '06:30', '14:30'],
    ['Early Toddlers educator', 'Toddlers', '06:30', '14:30']
  ]) {
    const educator = await addPlannerEducator(page, name, { room, start, finish });
    await educator.locator('select').nth(2).selectOption('None');
  }
  for (const [name, start] of [['Break cover 1', '08:00'], ['Break cover 2', '08:30']]) {
    const cover = await addPlannerEducator(page, name, { room: 'Break staff', start, finish: '16:00', role: 'Floater' });
    await cover.locator('select').nth(2).selectOption('None');
  }
  await openTodayStep(page, 4);
  await page.locator('#advancedPlannerSettings summary').click();
  await page.locator('#maxwork').fill('480');
  await page.getByRole('button', { name: 'Recalculate schedule' }).click();

  const lists = page.locator('#results .card').filter({ has: page.getByRole('heading', { name: 'Break lists' }) });
  await expect(lists).toContainText('Handover rooms: Break cover 1 → Nursery at 14:30; Break cover 2 → Toddlers at 14:30');
  const review = page.locator('#results .card').filter({ has: page.getByRole('heading', { name: 'Review before use' }) });
  await expect(review).not.toContainText('IMMEDIATE COVERAGE REVIEW');
});

test('previews manager cover and persists the applied strategy', async ({ page }) => {
  await fillBookings(page, ['4', '0', '0', '0', '0', '0', '0', '0']);
  await openTodayStep(page, 3);
  const educator = await addPlannerEducator(page, 'Room educator', { room: 'Nursery', start: '07:00', finish: '14:30' });
  await educator.locator('select').nth(2).selectOption('20 only');
  await addPlannerEducator(page, 'Manager', { room: 'Nursery', start: '08:00', finish: '14:30', role: 'Management relief' });
  const manager = page.locator('#staff tr').last();
  await manager.locator('select').nth(2).selectOption('None');
  await openTodayStep(page, 4);
  await page.locator('#advancedPlannerSettings summary').click();
  await page.locator('#maxwork').fill('480');
  await page.getByRole('button', { name: 'Recalculate schedule' }).click();

  const review = page.locator('#results .card').filter({ has: page.getByRole('heading', { name: 'Review before use' }) });
  const previewButton = review.getByRole('button', { name: 'Preview verified management relief cover' });
  await expect(previewButton).toBeVisible();
  await previewButton.click();
  const preview = review.locator('[data-review-preview-panel]');
  await expect(preview).toContainText('Required break issues change from 1 to 0');
  await expect(preview).toContainText('Manager');
  await preview.getByRole('button', { name: 'Apply tested cover plan' }).click();

  await expect(page.locator('#breakCoverStrategy')).toHaveValue('manager');
  await expect(page.locator('#results')).toContainText('No unresolved break, programming, or hard timing issues detected');
  const date = await page.locator('#rfDate').inputValue();
  await expect.poll(() => page.evaluate(value => {
    const raw = localStorage.getItem('ratioflow-v7') || localStorage.getItem(`ratioflow-v7-draft:${value}`) || localStorage.getItem('ratioflow-v7-draft');
    return JSON.parse(raw || 'null')?.settings.find(([id]) => id === 'breakCoverStrategy')?.[1] || null;
  }, date)).toBe('manager');
  await page.reload();
  await openTodayStep(page, 4);
  await expect(page.locator('#breakCoverStrategy')).toHaveValue('manager');

  const nextDate = await page.evaluate(value => {
    const date = new Date(`${value}T12:00:00`);
    date.setDate(date.getDate() + 1);
    return date.toLocaleDateString('en-CA');
  }, date);
  await page.locator('#rfDate').fill(nextDate);
  await page.locator('#rfDate').dispatchEvent('change');
  await openTodayStep(page, 4);
  await expect(page.locator('#breakCoverStrategy')).toHaveValue('standard');
  await page.locator('#rfDate').fill(date);
  await page.locator('#rfDate').dispatchEvent('change');
  await openTodayStep(page, 4);
  await expect(page.locator('#breakCoverStrategy')).toHaveValue('manager');
});

test('uses an educator on a list to cover programming and room breaks', async ({ page }) => {
  await fillBookings(page, ['4', '0', '0', '0', '0', '0', '0', '0']);
  await openTodayStep(page, 3);
  const educator = await addPlannerEducator(page, 'Room educator', { room: 'Nursery', start: '07:00', finish: '14:00' });
  await educator.locator('select').nth(2).selectOption('20 only');
  const planning = await addPlannerEducator(page, 'Planning educator', { room: 'Toddlers', start: '08:00', finish: '14:30', due: '60' });
  await planning.locator('select').nth(2).selectOption('None');
  const listCover = await addPlannerEducator(page, 'List cover', { room: 'Break staff', start: '08:00', finish: '14:30', role: 'Floater' });
  await listCover.locator('select').nth(2).selectOption('None');
  await openTodayStep(page, 4);
  await page.getByRole('button', { name: 'Recalculate schedule' }).click();

  const programmingList = page.locator('#results .card').filter({ hasText: 'Programming list' });
  await expect(programmingList).toContainText('Planning educator');
  await expect(programmingList).toContainText('List cover');
  const entitlements = page.locator('#results .card').filter({ hasText: 'Educator entitlement tracker' });
  await expect(entitlements).toContainText('Planning educator');
  await expect(entitlements).toContainText('60 / 60');
  const breakLists = page.locator('#results .card').filter({ has: page.getByRole('heading', { name: 'Break lists' }) });
  await expect(breakLists).toContainText('Room educator');
  await expect(breakLists).toContainText('List cover');
});

test('groups duplicate break warnings and keeps technical messages collapsed', async ({ page }) => {
  await seedSyntheticDay(page);
  await openTodayStep(page, 4);
  const review = page.locator('#results .card').filter({ has: page.getByRole('heading', { name: 'Review before use' }) });
  const breaks = review.locator('.review-issue').filter({ hasText: 'REQUIRED BREAKS OUTSTANDING' });

  await expect(breaks).toContainText('3 educators · 150 min outstanding');
  await expect(breaks.locator('.review-people > li')).toHaveCount(3);
  await expect(breaks).toContainText('Paid break (20 min) not scheduled; Lunch (30 min) not scheduled');
  await expect(breaks).toContainText('Cause: Available room cover is insufficient during candidate times');
  await expect(breaks).toContainText('Consequence');
  await expect(breaks).toContainText('General suggestions');
  await expect(review.getByRole('link', { name: 'Review attendance' }).first()).toHaveAttribute('href', '#attendanceCard');

  const technical = review.locator('details');
  await expect(technical).not.toHaveAttribute('open', '');
  await expect(technical).toContainText('validation: missing or incorrect Paid break');
});

test('previews an engine-verified earlier break window before applying it', async ({ page }) => {
  await fillBookings(page);
  await page.locator('[data-workflow-step="3"]').click();
  const educator = await addPlannerEducator(page, 'Preview educator', { start: '08:00', finish: '12:50' });
  await page.locator('[data-workflow-step="4"]').click();
  await page.locator('#advancedPlannerSettings').locator('summary').click();
  await page.locator('#gap').fill('30');
  await page.getByRole('button', { name: 'Recalculate schedule' }).click();

  const review = page.locator('#results .card').filter({ has: page.getByRole('heading', { name: 'Review before use' }) });
  const previewButton = review.getByRole('button', { name: /Preview tested 09:30 break-window start/ });
  await expect(previewButton).toBeVisible();
  await previewButton.click();
  const preview = review.locator('[data-review-preview-panel]');
  await expect(preview).toBeVisible();
  await expect(preview).toContainText('Required break issues change from 1 to 0');
  await expect(preview).toContainText('09:30');
  const apply = preview.getByRole('button', { name: 'Apply tested start and regenerate' });
  await page.locator('#begin').fill('10:05');
  await expect(apply).toBeDisabled();
  await page.locator('#begin').fill('10:00');
  await page.getByRole('button', { name: 'Recalculate schedule' }).click();
  await review.getByRole('button', { name: /Preview tested 09:30 break-window start/ }).click();
  await apply.click();

  await expect(page.locator('#begin')).toHaveValue('09:30');
  await expect(page.locator('#results')).toContainText('No unresolved break, programming, or hard timing issues detected');
  await expect(page.locator('#results')).toContainText('Scheduled');
});

test('calculates mixed-age ratios and offers a timed room combination form', async ({ page }) => {
  await openTodayStep(page, 3);
  await page.locator('#staffCard details summary').click();
  await expect(page.locator('#mixResult')).toContainText('Enter child and educator counts');
  await page.locator('#mixU').fill('10');
  await page.locator('#mixO').fill('28');
  await page.locator('#mixE').fill('5');
  await expect(page.locator('#mixResult')).toContainText('Mixed minimum');
  await expect(page.locator('#mixResult')).toContainText('Mixed minimum6');
  await expect(page.locator('#mixResult')).toContainText('Numerical shortfall');
  await page.locator('#mixE').fill('8');
  await expect(page.locator('#mixResult')).toContainText('Potential numerical surplus');

  await page.locator('[data-workflow-step="1"]').click();
  const bookings = page.locator('#attendance input[type="number"]');
  for (let i = 0; i < 8; i++) await bookings.nth(i).fill(String(i < 4 ? [1, 4, 1, 4][i] : 0));
  await page.locator('[data-workflow-step="3"]').click();
  await addPlannerEducator(page, 'Mixed-age educator');
  await page.locator('[data-workflow-step="4"]').click();
  await page.getByRole('button', { name: 'Recalculate schedule' }).click();
  const staffingTable = page.locator('#results .card').filter({ has: page.getByRole('heading', { name: 'Room-based staffing timeline' }) }).locator('table');
  const staffingMinimumAt = time => staffingTable.locator('tbody tr').evaluateAll((rows, start) => {
    const row = rows.find(candidate => candidate.cells[0].textContent.startsWith(start));
    return row?.cells[4].textContent;
  }, time);
  expect(await staffingMinimumAt('08:00')).toBe('4');

  await page.locator('[data-workflow-step="3"]').click();
  await page.getByRole('button', { name: '+ Add room combination' }).click();
  await expect(page.locator('#combos select')).toHaveCount(2);
  await page.locator('#combos select').nth(1).selectOption('1');
  await page.locator('#combos input[type="time"]').first().fill('10:00');
  await page.locator('#combos input[type="time"]').last().fill('11:00');
  await page.locator('[data-workflow-step="4"]').click();
  await page.getByRole('button', { name: 'Recalculate schedule' }).click();
  await expect(page.locator('#results')).toContainText('Room-based staffing timeline');
  expect(await staffingMinimumAt('10:00')).toBe('2');
});

test('a confirmed operations attendance snapshot updates the planner actual-attendance input', async ({ page }) => {
  await openTodayStep(page, 2);
  for (let i = 0; i < 12; i++) await page.locator(`#rfC${i}`).fill(String(i % 3 === 0 ? 1 : 0));
  await page.getByRole('button', { name: 'Confirm attendance snapshot' }).click();
  await page.locator('[data-workflow-step="1"]').click();
  await expect(page.locator('#attMode')).toHaveValue('actual');
  await expect(page.locator('#attendance tr select')).toHaveValue('actual');
  await expect(page.locator('#attendance tr select')).toHaveCount(1);
});

test('keeps the workspace usable on a phone-sized viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Export workspace backup' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

  await seedSyntheticDay(page);
  await openTodayStep(page, 4);
  const review = page.locator('#results .card').filter({ has: page.getByRole('heading', { name: 'Review before use' }) });
  await expect(review.locator('.review-issue').first()).toBeVisible();
  await expect(review.getByRole('link', { name: 'Review attendance' }).first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
