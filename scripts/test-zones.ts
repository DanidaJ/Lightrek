// Runs the unit tests once per time zone, to prove no date shifts with where the reader is.
import { spawnSync } from 'node:child_process';

const ZONES = ['UTC', 'Asia/Colombo', 'America/Los_Angeles', 'Pacific/Kiritimati'];
for (const tz of ZONES) {
  console.log(`\n▸ TZ=${tz}`);
  const r = spawnSync('npx', ['vitest', 'run', ...process.argv.slice(2)], { stdio: 'inherit', env: { ...process.env, TZ: tz } });
  if (r.status !== 0) process.exit(r.status ?? 1);
}
