import { spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const scriptPath = join(__dirname, 'setup.py');

const candidates = [
  { command: 'python3', args: [scriptPath] },
  { command: 'python', args: [scriptPath] },
  { command: 'py', args: ['-3', scriptPath] },
];

for (const candidate of candidates) {
  const result = spawnSync(candidate.command, candidate.args, {
    stdio: 'inherit',
    shell: false,
  });

  if (result.error) {
    const code = result.error.code;
    if (code === 'ENOENT') {
      continue;
    }

    console.error(`Failed launching ${candidate.command}: ${result.error.message}`);
    process.exit(1);
  }

  process.exit(result.status ?? 0);
}

console.error('No supported Python interpreter was found. Install Python 3 and make sure one of these commands is available: python3, python, or py -3.');
process.exit(1);
