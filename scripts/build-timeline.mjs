// Writes src/data/timeline.json from `git log` for the "Built with AI" section on the landing page.
// Run with `npm run timeline` (needs the git history, so it runs locally, not on Vercel).
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const IGNORE = /(^|\/)package-lock\.json$/; // generated lockfile would dwarf the real code

const commits = git('log', '--reverse', '--format=%H')
  .split('\n')
  .filter(Boolean)
  .map((sha) => {
    const [hash, date, subject, ...body] = git('show', '-s', '--format=%h%n%aI%n%s%n%b', sha).split('\n');
    let insertions = 0;
    let deletions = 0;
    let files = 0;
    for (const line of git('show', '--numstat', '--format=', sha).split('\n').filter(Boolean)) {
      const [add, del, file] = line.split('\t');
      files++;
      if (add === '-' || IGNORE.test(file)) continue; // binary or lockfile
      insertions += Number(add);
      deletions += Number(del);
    }
    const summary = (body.find((l) => l.trim() && !/^co-authored-by:/i.test(l)) || '').replace(/^\s*-\s*/, '').trim();
    return {
      hash,
      date,
      subject,
      summary,
      ai: body.some((l) => /^co-authored-by:\s*claude/i.test(l)),
      files,
      insertions,
      deletions,
    };
  });

const totals = {
  commits: commits.length,
  aiCommits: commits.filter((c) => c.ai).length,
  insertions: commits.reduce((n, c) => n + c.insertions, 0),
  firstAt: commits[0]?.date,
  lastAt: commits.at(-1)?.date,
};

writeFileSync('src/data/timeline.json', `${JSON.stringify({ totals, commits }, null, 2)}\n`);
console.log(`timeline.json: ${totals.commits} commits (${totals.aiCommits} AI co-authored), +${totals.insertions} lines`);
