import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const rootDir = process.cwd();
const require = createRequire(import.meta.url);
const args = new Set(process.argv.slice(2));
const isDev = args.has('--dev');
const shouldBuild = args.has('--build');

function resolveElectronExecutable() {
  if (process.env.ELECTRON_PATH) {
    const p = process.env.ELECTRON_PATH.replace(/^"|"$/g, '').trim();
    if (fs.existsSync(p)) return p;
    console.error(`[StudyForge] 环境变量 ELECTRON_PATH 指向的文件不存在：${p}`);
    process.exit(1);
  }

  try {
    const resolved = require('electron');
    if (typeof resolved === 'string' && fs.existsSync(resolved)) {
      return resolved;
    }
  } catch {
    // electron package not installed in node_modules
  }

  const localElectronExe = path.join(rootDir, 'node_modules', 'electron', 'dist', 'electron.exe');
  if (fs.existsSync(localElectronExe)) return localElectronExe;

  const cmdCheck = process.platform === 'win32' ? 'where.exe' : 'which';
  const whichRes = spawnSync(cmdCheck, ['electron'], { encoding: 'utf8' });
  if (whichRes.status === 0 && whichRes.stdout) {
    const first = whichRes.stdout.split(/\r?\n/).map((s) => s.trim()).find(Boolean);
    if (first && fs.existsSync(first)) return first;
  }

  if (process.platform === 'win32') {
    const appDataCandidates = [
      process.env.APPDATA && path.join(process.env.APPDATA, 'npm', 'node_modules', 'electron', 'dist', 'electron.exe'),
      process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Programs', 'electron', 'electron.exe'),
      process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'electron', 'electron.exe'),
      process.env.USERPROFILE && path.join(process.env.USERPROFILE, 'electron', 'electron.exe'),
    ].filter(Boolean);

    for (const candidate of appDataCandidates) {
      if (fs.existsSync(candidate)) return candidate;
    }
  }

  return null;
}

async function waitForServer(url, timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`等待开发服务器超时：${url}`);
}

function runSyncCommand(binPath, binArgs) {
  const res = spawnSync(process.execPath, [binPath, ...binArgs], {
    cwd: rootDir,
    stdio: 'inherit',
  });
  if (res.status !== 0) {
    process.exit(res.status || 1);
  }
}

async function main() {
  const electronExe = resolveElectronExecutable();
  if (!electronExe) {
    console.error('\n[StudyForge] 未在当前目录或系统 PATH 中找到 Electron 可执行文件。');
    console.error('你可以通过以下任一方式直接启动桌面版：');
    console.error('  1) 指定本机 Electron 路径运行：');
    console.error('     $env:ELECTRON_PATH="C:\\你的路径\\electron.exe"; npm run electron:start');
    console.error('  2) 或直接用你本机的 electron.exe 打开当前项目目录（需先 npm run build）：');
    console.error('     & "C:\\你的路径\\electron.exe" .\n');
    process.exit(1);
  }

  if (isDev) {
    const port = process.env.PORT || '5173';
    const devUrl = `http://127.0.0.1:${port}`;
    const viteBin = path.join(rootDir, 'node_modules', 'vite', 'bin', 'vite.js');
    const viteProc = spawn(process.execPath, [viteBin, '--port', port, '--strictPort', '--host', '127.0.0.1'], {
      cwd: rootDir,
      stdio: 'inherit',
    });

    const cleanup = () => {
      if (!viteProc.killed) viteProc.kill();
    };
    process.on('SIGINT', cleanup);
    process.on('SIGTERM', cleanup);

    await waitForServer(devUrl);

    const electronProc = spawn(electronExe, [rootDir], {
      cwd: rootDir,
      stdio: 'inherit',
      env: {
        ...process.env,
        VITE_DEV_SERVER_URL: devUrl,
      },
    });

    electronProc.on('exit', (code) => {
      cleanup();
      process.exit(code ?? 0);
    });
    return;
  }

  const distHtml = path.join(rootDir, 'dist', 'index.html');
  if (shouldBuild || !fs.existsSync(distHtml)) {
    const tscBin = path.join(rootDir, 'node_modules', 'typescript', 'bin', 'tsc');
    const viteBin = path.join(rootDir, 'node_modules', 'vite', 'bin', 'vite.js');
    runSyncCommand(tscBin, ['--noEmit']);
    runSyncCommand(viteBin, ['build']);
  }

  const electronProc = spawn(electronExe, [rootDir], {
    cwd: rootDir,
    stdio: 'inherit',
  });

  electronProc.on('exit', (code) => {
    process.exit(code ?? 0);
  });
}

main().catch((err) => {
  console.error('[StudyForge] 启动失败:', err);
  process.exit(1);
});
