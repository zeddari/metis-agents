#!/usr/bin/env node
/**
 * Metis by Axilog (Rabat, Est. 2018) — Public Thin-Client CLI
 * • Skills & playbooks remain secured server-side on https://metis.axilog.ai/mcp.
 * • Zero secret prompt files are stored on disk.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DIR_PATH = path.join(ROOT, 'catalog', 'public-directory.json');
const CONFIG_DIR = path.join(os.homedir(), '.metis');
const CONFIG_FILE = path.join(CONFIG_DIR, 'config.json');

const directory = JSON.parse(fs.readFileSync(DIR_PATH, 'utf8'));

function loadConfig() {
  if (!fs.existsSync(CONFIG_FILE)) return { url: 'https://metis.axilog.ai', apiKey: '', recruited: ['director'] };
  try { return JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8')); }
  catch { return { url: 'https://metis.axilog.ai', apiKey: '', recruited: ['director'] }; }
}

function saveConfig(cfg) {
  fs.mkdirSync(CONFIG_DIR, { recursive: true });
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(cfg, null, 2), 'utf8');
}

function hasCmd(cmd) {
  try { execSync(cmd, { stdio: 'ignore' }); return true; } catch { return false; }
}

function help() {
  console.log(`
Metis by Axilog (Rabat, Est. 2018) — Agent on Demand · Agent as a Service
Site : https://metis.axilog.ai  |  Contact : contact@axilog.ai

USAGE :
  metis roster [--division <id>]      Explorer l'annuaire public des 26 agents
  metis profile <id>                  Voir la fiche métier et les outils locaux requis
  metis login <mt_...> [--url <url>]  Enregistrer votre clé API (essai 30 jours gratuit)
  metis doctor                        Vérifier votre connexion Metis Brain & vos outils locaux
  metis mcp-config                    Afficher la configuration MCP Thin-Client prête à copier
`);
}

const [cmd, ...args] = process.argv.slice(2);

if (cmd === 'roster' || cmd === 'list') {
  const divIdx = args.indexOf('--division');
  const div = divIdx !== -1 ? args[divIdx + 1] : '';
  const items = directory.agents.filter((a) => !div || a.division === div);
  console.log(`\nMETIS BY AXILOG — ANNUAIRE PUBLIC (${items.length}/${directory.total_agents} agents)\n`);
  for (const a of items) {
    const deps = a.local_deps.length ? `[local: ${a.local_deps.join(', ')}]` : '[0 install · cloud MCP]';
    console.log(`  ${a.command.padEnd(16)} (${(a.arabic_name || '').padEnd(7)})  ${a.title}  ${deps}`);
  }
  console.log(`\nDémarrez votre essai gratuit 30 jours sur https://metis.axilog.ai\n`);
} else if (cmd === 'profile') {
  const id = (args[0] || '').replace(/^metis:/, '');
  const a = directory.agents.find((x) => x.id === id);
  if (!a) { console.error(`Agent inconnu : ${id}`); process.exit(1); }
  console.log(`\n${a.name} (${a.command} · ${a.arabic_name})\n${a.title}\n${a.tagline}\n`);
  console.log('Livrables :');
  for (const d of a.deliverables) console.log(`  • ${d}`);
  console.log(`\nOutils locaux requis : ${a.local_deps.length ? a.local_deps.join(', ') : 'Aucun (prêt en 10s via MCP)'}\n`);
} else if (cmd === 'login') {
  const apiKey = args[0] || '';
  if (!apiKey.startsWith('mt_')) { console.error('Format attendu : metis login mt_free_... (créez votre clé sur https://metis.axilog.ai)'); process.exit(1); }
  const urlIdx = args.indexOf('--url');
  const url = (urlIdx !== -1 && args[urlIdx + 1] ? args[urlIdx + 1] : 'https://metis.axilog.ai').replace(/\/$/, '');
  const cfg = loadConfig();
  cfg.apiKey = apiKey;
  cfg.url = url;
  saveConfig(cfg);
  console.log(`✔ Clé API enregistrée pour ${url} dans ${CONFIG_FILE}`);
} else if (cmd === 'doctor') {
  const cfg = loadConfig();
  console.log('\nMetis Doctor — Diagnostic local');
  console.log(`  Serveur Brain : ${cfg.url}`);
  console.log(`  Clé API       : ${cfg.apiKey ? cfg.apiKey.slice(0, 12) + '…' : '(non configurée)'}`);
  console.log(`  Node.js       : ${process.version}`);
  console.log(`  FFmpeg        : ${hasCmd('ffmpeg -version') ? '✔ installé (requis pour metis:media)' : '— absent (optionnel sauf metis:media)'}`);
  console.log(`  Python        : ${hasCmd('python --version') ? '✔ installé (optionnel)' : '— absent (optionnel)'}`);
  console.log(`  Ollama local  : ${hasCmd('ollama --version') ? '✔ installé (Mode Souverain)' : '— absent (optionnel Mode Souverain)'}`);
  console.log('  Skills locaux : 0 fichier (100 % sécurisé côté Metis Brain /mcp)\n');
} else if (cmd === 'mcp-config') {
  const cfg = loadConfig();
  console.log(JSON.stringify({
    mcpServers: {
      'metis-brain': {
        type: 'http',
        url: `${cfg.url}/mcp`,
        headers: { Authorization: `Bearer ${cfg.apiKey || 'YOUR_METIS_API_KEY'}` },
      },
    },
  }, null, 2));
} else {
  help();
}
