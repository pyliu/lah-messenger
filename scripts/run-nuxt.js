const { spawn } = require('child_process');

const major = Number.parseInt(process.versions.node.split('.')[0], 10);
const env = { ...process.env };

if (Number.isFinite(major) && major >= 17) {
  const nodeOptionsKey =
    Object.keys(env).find((key) => key.toUpperCase() === 'NODE_OPTIONS') || 'NODE_OPTIONS';
  const existing = (env[nodeOptionsKey] || '').trim();
  const hasLegacyFlag = /(?:^|\s)--openssl-legacy-provider(?:\s|$)/.test(existing);
  if (!hasLegacyFlag) {
    env[nodeOptionsKey] = existing
      ? `${existing} --openssl-legacy-provider`
      : '--openssl-legacy-provider';
  }
}

const nuxtBin = require.resolve('nuxt/bin/nuxt.js');
const child = spawn(process.execPath, [nuxtBin, ...process.argv.slice(2)], {
  stdio: 'inherit',
  env
});

child.on('error', (err) => {
  console.error('無法啟動 Nuxt CLI：', err);
  process.exit(1);
});

child.on('exit', (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }
  process.exit(code ?? 1);
});
