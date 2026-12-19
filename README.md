# RatioFlow

RatioFlow is a static, browser-based planning tool. It currently stores data in
the browser's `localStorage`; it does not use a server or cloud account.

## Development

Requires Node.js 22 or later and Python 3 for the local test server.

```sh
npm ci
npx playwright install chromium
npm test
```

GitHub Actions runs the Playwright suite on pushes and pull requests. The suite
uses synthetic records only and runs against desktop and phone-sized Chromium
projects.

## Current data storage

Today is organized as a five-step workflow: expected bookings, actual
attendance, educators and shifts, breaks and programming, then daily
management. The workflow saves planner drafts locally and supports selecting
saved educator profiles, transferring confirmed attendance into planner
inputs, keeping separate planner drafts by date, and persisting Planning or
Live scheduling mode. Completed paid breaks and lunches recorded in Today are
included when the schedule is recalculated.

The Planner and Operations workspace still use separate local storage records:

- `ratioflow-v7` stores planner inputs and room combinations.
- `ratioflow-v9-workspace` stores educator profiles and operational day records.

These remain separate stores rather than one versioned source of truth. Some
profile and attendance data can be transferred between them, but roster dates,
completed activities, and schedule history are not yet unified. Export both
backups before moving or restoring workspace data.
