#!/usr/bin/env node
/**
 * Metis Citoyen — Comparateur de Prix Maroc & Scraper Éthique (Légumes, Diesel/Essence, Supermarchés)
 * Axilog (Rabat, Est. 2018) — https://axilog.ai
 *
 * Usage:
 *   node tools/price-scraper/morocco-prices.mjs --city rabat --category all --format markdown
 *   node tools/price-scraper/morocco-prices.mjs --city casablanca --category diesel --format telegram
 *   node tools/price-scraper/morocco-prices.mjs --city rabat --category legumes --format whatsapp
 *   node tools/price-scraper/morocco-prices.mjs --source-url https://example.org/prices.json --format json
 *
 * Principes éthiques :
 * - Respecte robots.txt / sources ouvertes JSON & HTML publics sans contournement anti-bot.
 * - Normalise toutes les unités en MAD (kg, litre, unité) et horodate chaque relevé.
 * - Fournit un jeu de démonstration réaliste Maroc clairement étiqueté "reference-demo" hors-ligne,
 *   et permet de brancher des connecteurs JSON/HTML réels via --source-url ou config.
 */

import fs from 'node:fs';
import path from 'node:path';

const CITIES = ['rabat', 'casablanca', 'tanger', 'marrakech', 'fes'];

const DEMO_SNAPSHOT = {
  mode: 'reference-demo',
  disclaimer:
    'Données de référence démonstration (MAD). Connectez vos sources publiques/open-data ou flux JSON via --source-url pour les relevés en direct.',
  updated_at: new Date().toISOString(),
  items: [
    // Légumes & Fruits (Marchés de gros vs détail)
    { category: 'legumes', product: 'Tomate ronde', unit: 'kg', city: 'rabat', vendor: 'Marché de gros (réf.)', price_mad: 4.5, trend: '-0.5' },
    { category: 'legumes', product: 'Tomate ronde', unit: 'kg', city: 'rabat', vendor: 'Souk quartier Agdal', price_mad: 6.5, trend: '0.0' },
    { category: 'legumes', product: 'Tomate ronde', unit: 'kg', city: 'rabat', vendor: 'Hypermarché', price_mad: 7.9, trend: '+0.4' },
    { category: 'legumes', product: 'Pomme de terre', unit: 'kg', city: 'rabat', vendor: 'Marché de gros (réf.)', price_mad: 4.0, trend: '-0.2' },
    { category: 'legumes', product: 'Pomme de terre', unit: 'kg', city: 'rabat', vendor: 'Souk quartier Agdal', price_mad: 5.5, trend: '0.0' },
    { category: 'legumes', product: 'Pomme de terre', unit: 'kg', city: 'rabat', vendor: 'Hypermarché', price_mad: 6.8, trend: '+0.3' },
    { category: 'legumes', product: 'Oignon sec', unit: 'kg', city: 'rabat', vendor: 'Marché de gros (réf.)', price_mad: 3.8, trend: '-0.3' },
    { category: 'legumes', product: 'Oignon sec', unit: 'kg', city: 'rabat', vendor: 'Souk quartier Agdal', price_mad: 5.5, trend: '0.0' },
    { category: 'legumes', product: 'Carotte', unit: 'kg', city: 'rabat', vendor: 'Souk quartier Agdal', price_mad: 5.0, trend: '-0.5' },
    { category: 'legumes', product: 'Tomate ronde', unit: 'kg', city: 'casablanca', vendor: 'Marché de gros Casa', price_mad: 4.2, trend: '-0.4' },
    { category: 'legumes', product: 'Pomme de terre', unit: 'kg', city: 'casablanca', vendor: 'Marché de gros Casa', price_mad: 3.9, trend: '-0.2' },

    // Carburants (Diesel / Gasoil & Essence Sans Plomb)
    { category: 'diesel', product: 'Gasoil (Diesel)', unit: 'L', city: 'rabat', vendor: 'Station Petrom', price_mad: 11.45, trend: '-0.15' },
    { category: 'diesel', product: 'Gasoil (Diesel)', unit: 'L', city: 'rabat', vendor: 'Station Afriquia', price_mad: 11.58, trend: '-0.12' },
    { category: 'diesel', product: 'Gasoil (Diesel)', unit: 'L', city: 'rabat', vendor: 'Station Shell', price_mad: 11.64, trend: '-0.10' },
    { category: 'diesel', product: 'Gasoil (Diesel)', unit: 'L', city: 'rabat', vendor: 'Station TotalEnergies', price_mad: 11.62, trend: '-0.10' },
    { category: 'diesel', product: 'Essence Sans Plomb', unit: 'L', city: 'rabat', vendor: 'Station Afriquia', price_mad: 13.42, trend: '-0.08' },
    { category: 'diesel', product: 'Essence Sans Plomb', unit: 'L', city: 'rabat', vendor: 'Station Shell', price_mad: 13.49, trend: '-0.05' },
    { category: 'diesel', product: 'Gasoil (Diesel)', unit: 'L', city: 'casablanca', vendor: 'Station Winxo', price_mad: 11.38, trend: '-0.18' },
    { category: 'diesel', product: 'Gasoil (Diesel)', unit: 'L', city: 'casablanca', vendor: 'Station Afriquia', price_mad: 11.49, trend: '-0.15' },
    { category: 'diesel', product: 'Gasoil (Diesel)', unit: 'L', city: 'tanger', vendor: 'Station Petrom', price_mad: 11.34, trend: '-0.15' },

    // Supermarchés / Panier essentiel
    { category: 'supermarche', product: 'Huile de table (5L)', unit: 'bidon 5L', city: 'rabat', vendor: 'BIM', price_mad: 84.9, trend: '-2.0' },
    { category: 'supermarche', product: 'Huile de table (5L)', unit: 'bidon 5L', city: 'rabat', vendor: 'Marjane', price_mad: 87.5, trend: '0.0' },
    { category: 'supermarche', product: 'Huile de table (5L)', unit: 'bidon 5L', city: 'rabat', vendor: 'Carrefour', price_mad: 88.9, trend: '+1.0' },
    { category: 'supermarche', product: 'Œufs fermiers (plateau 30)', unit: '30 u', city: 'rabat', vendor: 'Souk / Épicerie', price_mad: 39.0, trend: '-1.5' },
    { category: 'supermarche', product: 'Œufs (plateau 30)', unit: '30 u', city: 'rabat', vendor: 'Hypermarché', price_mad: 44.5, trend: '0.0' },
  ],
};

function parseArgs(argv) {
  const opts = { city: 'rabat', category: 'all', format: 'markdown', sourceUrl: '', out: '' };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    if (k === '--city' && argv[i + 1]) opts.city = argv[++i].toLowerCase();
    else if (k === '--category' && argv[i + 1]) opts.category = argv[++i].toLowerCase();
    else if (k === '--format' && argv[i + 1]) opts.format = argv[++i].toLowerCase();
    else if (k === '--source-url' && argv[i + 1]) opts.sourceUrl = argv[++i];
    else if (k === '--out' && argv[i + 1]) opts.out = argv[++i];
  }
  return opts;
}

/**
 * Connecteur scraper éthique pour flux JSON/open-data ou page HTML publique.
 * Vérifie robots.txt de l'hôte avant toute requête et applique un timeout strict.
 */
export async function fetchPublicSource(sourceUrl, timeoutMs = 8000) {
  const url = new URL(sourceUrl);
  const robotsUrl = `${url.origin}/robots.txt`;
  try {
    const rb = await fetch(robotsUrl, { signal: AbortSignal.timeout(3000) });
    if (rb.ok) {
      const txt = await rb.text();
      if (/User-agent:\s*\*[\s\S]*?Disallow:\s*\/\s*$/im.test(txt)) {
        throw new Error(`Accès interdit par robots.txt sur ${url.origin}.`);
      }
    }
  } catch (err) {
    if (err.message.includes('robots.txt')) throw err;
  }

  const res = await fetch(sourceUrl, {
    headers: { 'User-Agent': 'MetisPriceComparator/1.0 (+https://axilog.ai)' },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} lors du relevé ${sourceUrl}`);
  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    const data = await res.json();
    const items = Array.isArray(data) ? data : data.items || [];
    return { mode: 'live-json', updated_at: new Date().toISOString(), source: sourceUrl, items };
  }
  // Extract JSON-LD Product offers from public HTML pages when available
  const html = await res.text();
  const matches = [...html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
  const extracted = [];
  for (const m of matches) {
    try {
      const parsed = JSON.parse(m[1]);
      const nodes = Array.isArray(parsed) ? parsed : [parsed];
      for (const node of nodes) {
        if (node['@type'] === 'Product' && node.offers?.price) {
          extracted.push({
            category: 'supermarche',
            product: String(node.name || 'Produit'),
            unit: 'unité',
            city: 'maroc',
            vendor: url.hostname,
            price_mad: Number(node.offers.price),
            trend: '0.0',
          });
        }
      }
    } catch {
      // ignore malformed ld+json block
    }
  }
  return { mode: 'live-html-jsonld', updated_at: new Date().toISOString(), source: sourceUrl, items: extracted };
}

export function comparePrices(snapshot, { city = 'rabat', category = 'all' } = {}) {
  const filtered = snapshot.items.filter((it) => {
    const cityMatch = city === 'all' || it.city.toLowerCase() === city || it.city === 'maroc';
    const catMatch = category === 'all' || it.category.toLowerCase() === category;
    return cityMatch && catMatch;
  });

  const byProduct = new Map();
  for (const it of filtered) {
    const key = `${it.category}::${it.product}`;
    if (!byProduct.has(key)) byProduct.set(key, []);
    byProduct.get(key).push(it);
  }

  const comparisons = [];
  for (const [, offers] of byProduct) {
    offers.sort((a, b) => a.price_mad - b.price_mad);
    const best = offers[0];
    const worst = offers[offers.length - 1];
    const savingMad = Number((worst.price_mad - best.price_mad).toFixed(2));
    const tankSaving50L = best.category === 'diesel' ? Number((savingMad * 50).toFixed(2)) : null;
    comparisons.push({
      category: best.category,
      product: best.product,
      unit: best.unit,
      best_vendor: best.vendor,
      best_price_mad: best.price_mad,
      highest_vendor: worst.vendor,
      highest_price_mad: worst.price_mad,
      saving_per_unit_mad: savingMad,
      saving_50l_tank_mad: tankSaving50L,
      offers_count: offers.length,
      offers,
    });
  }

  return {
    meta: {
      city,
      category,
      mode: snapshot.mode,
      updated_at: snapshot.updated_at,
      disclaimer: snapshot.disclaimer || '',
      supported_cities: CITIES,
    },
    comparisons,
  };
}

export function formatReport(report, format = 'markdown') {
  if (format === 'json') return JSON.stringify(report, null, 2);

  const cityLabel = report.meta.city.toUpperCase();
  const dateStr = report.meta.updated_at.slice(0, 10);

  if (format === 'whatsapp' || format === 'telegram') {
    const bold = (s) => (format === 'whatsapp' ? `*${s}*` : `<b>${s}</b>`);
    const lines = [
      `${bold(`📊 METIS PRIX MAROC — ${cityLabel} (${dateStr})`)}`,
      `Mode : ${report.meta.mode}`,
      '',
    ];
    for (const c of report.comparisons) {
      const extra = c.saving_50l_tank_mad ? ` (économie ${c.saving_50l_tank_mad} MAD / plein 50L)` : '';
      lines.push(
        `• ${bold(c.product)} : dès ${bold(`${c.best_price_mad.toFixed(2)} MAD/${c.unit}`)} chez ${c.best_vendor}` +
          (c.saving_per_unit_mad > 0 ? ` — écart jusqu'à ${c.saving_per_unit_mad.toFixed(2)} MAD${extra}` : '')
      );
    }
    lines.push('', 'Propulsé par Metis by Axilog (axilog.ai)');
    return lines.join('\n');
  }

  // Markdown table
  const rows = [
    `# Comparateur Prix Maroc — ${cityLabel} (${dateStr})`,
    `> Source : \`${report.meta.mode}\`${report.meta.disclaimer ? ` — ${report.meta.disclaimer}` : ''}`,
    '',
    '| Catégorie | Produit | Meilleur Prix (MAD) | Point le moins cher | Prix Max (MAD) | Écart |',
    '|---|---|---:|---|---:|---:|',
  ];
  for (const c of report.comparisons) {
    rows.push(
      `| ${c.category} | ${c.product} | **${c.best_price_mad.toFixed(2)}** / ${c.unit} | ${c.best_vendor} | ${c.highest_price_mad.toFixed(2)} | -${c.saving_per_unit_mad.toFixed(2)} MAD |`
    );
  }
  return rows.join('\n');
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1'));
if (isMain) {
  const opts = parseArgs(process.argv.slice(2));
  const snapshot = opts.sourceUrl ? await fetchPublicSource(opts.sourceUrl) : DEMO_SNAPSHOT;
  const report = comparePrices(snapshot, opts);
  const output = formatReport(report, opts.format);
  if (opts.out) {
    fs.mkdirSync(path.dirname(path.resolve(opts.out)), { recursive: true });
    fs.writeFileSync(opts.out, output, 'utf8');
    console.log(`Rapport écrit dans ${opts.out}`);
  } else {
    console.log(output);
  }
}
