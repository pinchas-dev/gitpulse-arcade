const vscode = require('vscode');
const cp = require('child_process');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const POLL_INTERVAL_MS = 2000;
const AUTO_LAUNCH_COOLDOWN_MS = 8000;

function runGit(cwd, args) {
  return new Promise((resolve, reject) => {
    cp.execFile('git', args, {
      cwd,
      encoding: 'utf8',
      maxBuffer: 16 * 1024 * 1024,
      windowsHide: true
    }, (error, stdout, stderr) => {
      if (error) {
        error.stderr = stderr;
        reject(error);
        return;
      }
      resolve(stdout);
    });
  });
}

async function getRepositorySnapshot(cwd) {
  const headPromise = runGit(cwd, ['rev-parse', '--verify', 'HEAD']).catch((error) => {
    const detail = String(error.stderr || error.message || '');
    if (/needed a single revision|unknown revision|ambiguous argument ['"]?HEAD/i.test(detail)) {
      return '';
    }
    throw error;
  });
  const [headOutput, rootOutput, indexPathOutput] = await Promise.all([
    headPromise,
    runGit(cwd, ['rev-parse', '--show-toplevel']),
    runGit(cwd, ['rev-parse', '--git-path', 'index'])
  ]);
  const repositoryRoot = rootOutput.trim();
  const indexPath = indexPathOutput.trim();
  const absoluteIndexPath = path.isAbsolute(indexPath)
    ? indexPath
    : path.resolve(repositoryRoot, indexPath);
  let indexContent;
  try {
    indexContent = fs.readFileSync(absoluteIndexPath);
  } catch (error) {
    if (error.code !== 'ENOENT') {
      throw error;
    }
    indexContent = Buffer.alloc(0);
  }
  return {
    head: headOutput.trim() || null,
    index: crypto.createHash('sha256').update(indexContent).digest('hex')
  };
}

function demoCommits() {
  const now = Date.now();
  return [
    {
      hash: '8f4c2a1d9e7b6c5a4f3e2d1c0b9a887766554433',
      parents: ['7d3b1a0c9e8f7d6c5b4a39281716151413121110'],
      author: 'Maya Cohen',
      date: new Date(now - 3600000).toISOString(),
      refs: ['HEAD -> main', 'origin/main'],
      message: 'Polish the arcade and graph experience',
      files: ['media/webview.html', 'extension.js']
    },
    {
      hash: '7d3b1a0c9e8f7d6c5b4a39281716151413121110',
      parents: ['3c9e5a7b1d2f4a6c8e0b3d5f7a9c1e2d4b6f8a0c'],
      author: 'Noam Levi',
      date: new Date(now - 86400000).toISOString(),
      refs: ['feat/graph-and-arcade'],
      message: 'Add interactive branch graph and Bug Blaster',
      files: ['extension.js', 'media/webview.html']
    },
    {
      hash: '3c9e5a7b1d2f4a6c8e0b3d5f7a9c1e2d4b6f8a0c',
      parents: [],
      author: 'Maya Cohen',
      date: new Date(now - 172800000).toISOString(),
      refs: ['main'],
      message: 'Create the GitPulse extension foundation',
      files: ['package.json', 'README.md']
    }
  ];
}

function parseGitLog(output) {
  return output.split('\x1e').filter(Boolean).map((record) => {
    const lines = record.replace(/^\r?\n/, '').split(/\r?\n/);
    const fields = lines.shift().split('\x1f');
    if (fields.length < 6 || !fields[0]) {
      return null;
    }
    return {
      hash: fields[0],
      parents: fields[1] ? fields[1].split(' ').filter(Boolean) : [],
      author: fields[2],
      date: fields[3],
      refs: fields[4] ? fields[4].split(',').map((ref) => ref.trim()).filter(Boolean) : [],
      message: fields[5],
      files: lines.map((file) => file.trim()).filter(Boolean)
    };
  }).filter(Boolean);
}

async function getRepositoryData(cwd) {
  try {
    const output = await runGit(cwd, [
      'log', '--all', '--date=iso-strict',
      '--format=%x1e%H%x1f%P%x1f%an%x1f%aI%x1f%D%x1f%s',
      '--name-only', '--no-renames'
    ]);
    const commits = parseGitLog(output);
    if (commits.length) {
      const fileCount = new Set(commits.reduce((all, commit) => all.concat(commit.files), [])).size;
      return { commits, demo: false, fileCount };
    }
  } catch (error) {
    const detail = String(error.stderr || error.message || 'Unknown Git error').trim();
    if (!/not a git repository/i.test(detail)) {
      vscode.window.showWarningMessage(`GitPulse could not read Git history: ${detail}. Showing sample data.`);
    }
  }
  const commits = demoCommits();
  return { commits, demo: true, fileCount: new Set(commits.flatMap((commit) => commit.files)).size };
}

function getWebviewHtml(webview, extensionUri) {
  const htmlPath = vscode.Uri.joinPath(extensionUri, 'media', 'webview.html');
  const nonce = crypto.randomBytes(16).toString('base64');
  return fs.readFileSync(htmlPath.fsPath, 'utf8')
    .replace(/{{cspSource}}/g, webview.cspSource)
    .replace(/{{nonce}}/g, nonce);
}

function activate(context) {
  context.subscriptions.push(vscode.commands.registerCommand('gitpulse.openGraph', async () => {
    const folder = vscode.workspace.workspaceFolders && vscode.workspace.workspaceFolders[0];
    const cwd = folder ? folder.uri.fsPath : undefined;
    const panel = vscode.window.createWebviewPanel(
      'gitpulse.graph',
      'GitPulse Arcade',
      vscode.ViewColumn.One,
      {
        enableScripts: true,
        localResourceRoots: [vscode.Uri.joinPath(context.extensionUri, 'media')]
      }
    );

    panel.webview.html = getWebviewHtml(panel.webview, context.extensionUri);
    if (!cwd) {
      panel.webview.postMessage({ type: 'notice', message: 'No workspace is open. Showing a sample Git history.' });
    }

    let active = true;
    let currentSnapshot;
    const sendHistory = async () => {
      const data = cwd
        ? await getRepositoryData(cwd)
        : { commits: demoCommits(), demo: true, fileCount: 4 };
      if (active) {
        panel.webview.postMessage({ type: 'history', ...data });
      }
      return data;
    };

    await sendHistory();
    if (cwd) {
      try {
        currentSnapshot = await getRepositorySnapshot(cwd);
      } catch (error) {
        const detail = String(error.stderr || error.message || 'Unknown Git error').trim();
        if (!/not a git repository/i.test(detail)) {
          vscode.window.showWarningMessage(`GitPulse could not watch Git changes: ${detail}`);
        }
      }
    }

    let pollInProgress = false;
    let watchWarningShown = false;
    const poller = setInterval(async () => {
      if (!active || !cwd || pollInProgress) {
        return;
      }
      pollInProgress = true;
      try {
        const snapshot = await getRepositorySnapshot(cwd);
        const previous = currentSnapshot;
        currentSnapshot = snapshot;
        if (!previous) {
          return;
        }
        const commitChanged = snapshot.head !== previous.head;
        const indexChanged = snapshot.index !== previous.index;
        if (commitChanged && snapshot.head) {
          await sendHistory();
          panel.webview.postMessage({
            type: 'workspaceChange',
            kind: 'commit',
            eventId: `commit:${snapshot.head}`,
            hash: snapshot.head,
            cooldownMs: AUTO_LAUNCH_COOLDOWN_MS
          });
        } else if (indexChanged) {
          panel.webview.postMessage({
            type: 'workspaceChange',
            kind: 'staging',
            eventId: `staging:${snapshot.index}`,
            cooldownMs: AUTO_LAUNCH_COOLDOWN_MS
          });
        }
        watchWarningShown = false;
      } catch (error) {
        const detail = String(error.stderr || error.message || 'Unknown Git error').trim();
        if (!watchWarningShown && !/not a git repository/i.test(detail)) {
          vscode.window.showWarningMessage(`GitPulse could not watch Git changes: ${detail}`);
          watchWarningShown = true;
        }
      } finally {
        pollInProgress = false;
      }
    }, POLL_INTERVAL_MS);

    panel.onDidDispose(() => {
      active = false;
      clearInterval(poller);
    }, null, context.subscriptions);

    panel.webview.onDidReceiveMessage((message) => {
      if (message && message.type === 'refresh') {
        sendHistory();
      }
    }, undefined, context.subscriptions);
  }));
}

function deactivate() {}

module.exports = { activate, deactivate };
