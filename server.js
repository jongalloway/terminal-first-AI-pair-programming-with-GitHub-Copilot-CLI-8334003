const express = require('express');
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = 3000;
const MAX_REPO_PATH_LENGTH = 1024;
const tzOffset = -(new Date()).getTimezoneOffset();
const TZ_SUFFIX = (() => {
  const sign = tzOffset >= 0 ? '+' : '-';
  const hh = String(Math.floor(Math.abs(tzOffset) / 60)).padStart(2, '0');
  const mm = String(Math.abs(tzOffset) % 60).padStart(2, '0');
  return `${sign}${hh}${mm}`;
})();

app.use(express.json());
app.use(express.static('public'));

function getDateString(daysAgo) {
  const date = new Date();
  date.setDate(date.getDate() - daysAgo);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getCommits(repoPath, since, until) {
  try {
    const output = execFileSync(
      'git',
      [
        '-C',
        repoPath,
        'log',
        `--since=${since} 00:00:00 ${TZ_SUFFIX}`,
        `--until=${until} 23:59:59 ${TZ_SUFFIX}`,
        '--pretty=format:%s%x1f%an%x1e'
      ],
      { encoding: 'utf-8', timeout: 10000 }
    );
    if (!output.trim()) return [];
    return output
      .split('\x1e')
      .map(record => record.trim())
      .filter(Boolean)
      .map(record => {
        const sep = record.indexOf('\x1f');
        const message = (sep >= 0 ? record.slice(0, sep) : record).trim();
        const author = (sep >= 0 ? record.slice(sep + 1) : '').trim();
        return { message, author };
      });
  } catch (error) {
    console.error('Error fetching commits:', error.message);
    throw error;
  }
}

function validateRepoPath(inputPath) {
  if (typeof inputPath !== 'string') {
    return { error: 'Repository path is required' };
  }
  const repoPath = inputPath.trim();
  if (!repoPath) {
    return { error: 'Repository path is required' };
  }
  if (repoPath.length > MAX_REPO_PATH_LENGTH) {
    return { error: 'Repository path is too long' };
  }
  if (/[\0\r\n]/.test(repoPath)) {
    return { error: 'Repository path contains invalid characters' };
  }
  if (/^[a-z]+:\/\//i.test(repoPath)) {
    return { error: 'Repository path must be local filesystem path' };
  }
  if (!path.isAbsolute(repoPath)) {
    return { error: 'Repository path must be absolute' };
  }
  return { repoPath };
}

function isGitRepository(repoPath) {
  try {
    const output = execFileSync(
      'git',
      ['-C', repoPath, 'rev-parse', '--is-inside-work-tree'],
      { encoding: 'utf-8', timeout: 10000 }
    );
    return output.trim() === 'true';
  } catch (e) {
    console.error('isGitRepository check failed:', e.message);
    return false;
  }
}

app.post('/api/standup', (req, res) => {
  const validation = validateRepoPath(req.body?.repoPath);
  if (validation.error) {
    return res.status(400).json({ error: validation.error });
  }

  let resolvedPath;
  try {
    resolvedPath = fs.realpathSync(validation.repoPath);
  } catch (error) {
    return res.status(400).json({ error: 'Path does not exist or cannot be accessed' });
  }

  let pathStat;
  try {
    pathStat = fs.statSync(resolvedPath);
  } catch (error) {
    return res.status(400).json({ error: 'Path does not exist or cannot be accessed' });
  }
  if (!pathStat.isDirectory()) {
    return res.status(400).json({ error: 'Repository path must be a directory' });
  }

  if (!isGitRepository(resolvedPath)) {
    return res.status(400).json({ error: 'Not a git repository' });
  }

  try {
    const today = getDateString(0);
    const yesterday = getDateString(1);
    const todayCommits = getCommits(resolvedPath, today, today);
    const yesterdayCommits = getCommits(resolvedPath, yesterday, yesterday);

    return res.json({
      yesterday: yesterdayCommits,
      today: todayCommits
    });
  } catch (error) {
    console.error('Error generating standup:', error);
    return res.status(500).json({ error: 'Failed to generate standup' });
  }
});

app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
