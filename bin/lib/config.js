// Storage layer for the glm configuration.
//
// The menu and both launchers share ~/.glm-claude-code.env.
//
// Claude Code's own files (~/.claude/settings.json, ~/.claude.json) are never
// read for writing and never modified: glm only ever exports environment
// variables into the process it launches.

import fs from 'node:fs';
import { randomUUID } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';

export const ENV_PATH = path.join(os.homedir(), '.glm-claude-code.env');

/**
 * Every variable glm knows how to manage, in the order they are written to the
 * env file. `label` is what the user sees; `secret` values are masked on screen.
 */
export const FIELDS = [
  {
    key: 'ANTHROPIC_BASE_URL',
    label: 'API endpoint',
    describe: 'Anthropic-compatible server Claude Code talks to',
    default: 'https://api.z.ai/api/anthropic',
    required: true,
  },
  {
    key: 'ANTHROPIC_AUTH_TOKEN',
    label: 'API key',
    describe: 'Bearer token sent with every request',
    default: '',
    required: true,
    secret: true,
  },
  {
    key: 'ANTHROPIC_DEFAULT_SONNET_MODEL',
    label: 'Main model (Sonnet slot)',
    describe: 'Model used for ordinary work',
    default: 'glm-5.4[1m]',
    required: true,
  },
  {
    key: 'ANTHROPIC_DEFAULT_OPUS_MODEL',
    label: 'Main model (Opus slot)',
    describe: 'Model used when Claude Code asks for its strongest model',
    default: 'glm-5.4[1m]',
    required: true,
  },
  {
    key: 'ANTHROPIC_DEFAULT_HAIKU_MODEL',
    label: 'Small model (Haiku slot)',
    describe: 'Model used for cheap background tasks',
    default: 'glm-5.3-flash[1m]',
    required: true,
  },
  {
    key: 'API_TIMEOUT_MS',
    label: 'Request timeout',
    describe: 'Milliseconds Claude Code waits for a reply before giving up',
    default: '3000000',
    required: false,
  },
  {
    key: 'CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC',
    label: 'Non-essential traffic',
    describe: 'Set to 1 to switch off optional telemetry and update pings',
    default: '1',
    required: false,
  },
  {
    key: 'CLAUDE_CODE_AUTO_COMPACT_WINDOW',
    label: 'Auto-compact window',
    describe: 'Token count at which the conversation gets compacted',
    default: '1048576',
    required: false,
  },
];

export const DEFAULTS = Object.fromEntries(FIELDS.map(f => [f.key, f.default]));
export const REQUIRED_KEYS = FIELDS.filter(f => f.required).map(f => f.key);

export function fieldFor (key) {
  return FIELDS.find(f => f.key === key) || null;
}

export function load () {
  if (!fs.existsSync(ENV_PATH)) return {};
  // The file contains exactly the values exported at launch. An omitted
  // variable (e.g. optional telemetry) must stay omitted on the next save.
  const config = Object.fromEntries(FIELDS.map(({ key }) => [key, '']));
  for (const line of fs.readFileSync(ENV_PATH, 'utf8').split(/\r?\n/)) {
    const split = line.indexOf('=');
    const key = line.slice(0, split);
    if (split > 0 && Object.hasOwn(config, key)) config[key] = line.slice(split + 1);
  }
  return config;
}

/**
 * Stored values with defaults filled in for anything the user has never set.
 *
 * A key stored as an empty string is not "unset" — it is an explicit "do not
 * export this variable at all", so the default must not creep back in.
 */
export function effective (config = load()) {
  const merged = { ...DEFAULTS };
  for (const [key, value] of Object.entries(config)) {
    if (value != null) merged[key] = String(value);
  }
  return merged;
}

export function isComplete (config = load()) {
  return REQUIRED_KEYS.every(key => {
    const value = config[key] ?? DEFAULTS[key];
    return value != null && String(value).trim() !== '';
  });
}

export function missingKeys (config = load()) {
  return REQUIRED_KEYS.filter(key => {
    const value = config[key] ?? DEFAULTS[key];
    return value == null || String(value).trim() === '';
  });
}

export function save (config) {
  const values = effective(config);
  const lines = ['# glm configuration. Change these values with glm -c.'];
  for (const { key } of FIELDS) {
    const value = values[key];
    if (/[\r\n\0]/.test(value)) throw new Error(`${key} must be a single line of text.`);
    if (value.trim()) lines.push(`${key}=${value}`);
  }
  const temp = `${ENV_PATH}.${randomUUID()}.tmp`;
  try {
    fs.writeFileSync(temp, lines.join('\n') + '\n', { mode: 0o600, flag: 'wx' });
    fs.renameSync(temp, ENV_PATH);
  } finally {
    fs.rmSync(temp, { force: true });
  }
}

/** Show only the first and last few characters of a secret. */
export function maskSecret (value) {
  if (!value) return '';
  const s = String(value);
  if (s.length <= 10) return `${s.slice(0, 2)}${'•'.repeat(Math.max(2, s.length - 2))}`;
  return `${s.slice(0, 4)}${'•'.repeat(8)}${s.slice(-4)}`;
}
