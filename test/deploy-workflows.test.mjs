import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';

// A deploy workflow publishes the site, so it may only ever run for its own
// branch and only inside its GitHub environment, where a branch policy and the
// environment's secrets apply. A manual run from any other ref must skip the
// job. The checkouts keep no token on disk.
//
// The workflows are read as text with a deliberately small reader: the layout
// below is the one these two files use (two-space indents, one job per key
// under `jobs:`), and a file that strays from it fails here rather than
// passing unread.
const DEPLOYS = [
  { file: '.github/workflows/prd.yaml', ref: 'refs/heads/main', environment: 'production' },
  { file: '.github/workflows/dev.yaml', ref: 'refs/heads/develop', environment: 'development' },
];

function jobsOf(text) {
  const lines = text.split(/\r?\n/);
  const start = lines.findIndex((line) => /^jobs:\s*$/.test(line));
  if (start === -1) return [];
  const jobs = [];
  for (let i = start + 1; i < lines.length; i++) {
    const line = lines[i];
    if (/^\S/.test(line)) break;
    const head = /^ {2}([A-Za-z0-9_-]+):\s*$/.exec(line);
    if (head) jobs.push({ id: head[1], lines: [] });
    else if (jobs.length) jobs[jobs.length - 1].lines.push(line);
  }
  return jobs;
}

function jobKey(job, key) {
  const index = job.lines.findIndex((line) => new RegExp(`^ {4}${key}:`).test(line));
  if (index === -1) return null;
  const inline = job.lines[index].replace(new RegExp(`^ {4}${key}:\\s*`), '').trim();
  if (inline) return inline;
  // Block form, e.g. `environment:` followed by `name: production`.
  const name = job.lines
    .slice(index + 1)
    .find((line) => /^ {6}name:/.test(line) || /^ {0,4}\S/.test(line));
  return name && /^ {6}name:/.test(name) ? name.replace(/^ {6}name:\s*/, '').trim() : '';
}

function condition(value) {
  return String(value || '')
    .replace(/^\$\{\{\s*/, '')
    .replace(/\s*\}\}$/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function checkoutSteps(job) {
  const steps = [];
  let current = null;
  for (const line of job.lines) {
    if (/^ {6}- /.test(line)) {
      current = [line];
      steps.push(current);
    } else if (current) {
      current.push(line);
    }
  }
  return steps.filter((step) => step.some((line) => /uses:\s*actions\/checkout@/.test(line)));
}

describe('deploy workflows', () => {
  for (const { file, ref, environment } of DEPLOYS) {
    describe(file, () => {
      const jobs = jobsOf(readFileSync(file, 'utf8'));

      test('has a deploy job', () => {
        expect(jobs.length).toBeGreaterThan(0);
      });

      for (const job of jobs) {
        test(`${job.id} runs only for ${ref}`, () => {
          expect(condition(jobKey(job, 'if'))).toBe(`github.ref == '${ref}'`);
        });

        test(`${job.id} runs in the ${environment} environment`, () => {
          expect(jobKey(job, 'environment')).toBe(environment);
        });

        test(`${job.id} keeps no token from its checkouts`, () => {
          const steps = checkoutSteps(job);
          expect(steps.length).toBeGreaterThan(0);
          for (const step of steps) {
            expect(step.some((line) => /^\s+persist-credentials:\s*false\s*$/.test(line))).toBe(
              true,
            );
          }
        });
      }
    });
  }
});
