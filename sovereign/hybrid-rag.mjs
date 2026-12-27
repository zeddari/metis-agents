#!/usr/bin/env node
/**
 * Metis Souverain — Local Hybrid Search RAG (BM25 + BGE-M3 Dense Vectors + RRF + Reranker)
 *
 * 100% On-Premise retrieval engine for Moroccan law firms, clinics, CPAs, and PMEs
 * operating under strict Loi 09-08 CNDP data sovereignty:
 *   • Sparse search  : Okapi BM25 over trilingual FR / AR / EN tokens & numbers
 *   • Dense search   : Ollama local `bge-m3` embeddings (`http://127.0.0.1:11434/api/embed`)
 *                      with deterministic 256-dim local hashing fallback (works 100% offline)
 *   • Fusion & Rank  : Reciprocal Rank Fusion (RRF) + exact-phrase/number local reranking
 *   • Safety Gate    : Verbatim quote verification + deterministic out-of-corpus refusal
 */

import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

function tokenize(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFKC')
    .split(/[^\p{L}\p{N}._-]+/u)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);
}

/**
 * Deterministic 256-dimensional signed feature-hashing embedder (L2-normalized).
 * Guarantees zero-network offline operation when Ollama is not running.
 */
export function localHashEmbed(text, dims = 256) {
  const vec = new Float64Array(dims);
  const tokens = tokenize(text);
  for (let i = 0; i < tokens.length; i++) {
    const grams = [tokens[i], i + 1 < tokens.length ? `${tokens[i]}_${tokens[i + 1]}` : null].filter(Boolean);
    for (const g of grams) {
      let h = 2166136261;
      for (let c = 0; c < g.length; c++) {
        h ^= g.charCodeAt(c);
        h = Math.imul(h, 16777619);
      }
      const idx = Math.abs(h) % dims;
      const sign = (h & 1) === 0 ? 1 : -1;
      vec[idx] += sign;
    }
  }
  let norm = 0;
  for (let d = 0; d < dims; d++) norm += vec[d] * vec[d];
  norm = Math.sqrt(norm) || 1;
  for (let d = 0; d < dims; d++) vec[d] /= norm;
  return Array.from(vec);
}

export function cosineSim(a, b) {
  if (!a || !b || a.length !== b.length) return 0;
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  const den = Math.sqrt(na) * Math.sqrt(nb);
  return den > 0 ? dot / den : 0;
}

export function chunkDocument(text, { chunkWords = 120, overlapWords = 25 } = {}) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const chunks = [];
  const step = Math.max(20, chunkWords - overlapWords);
  for (let start = 0; start < words.length; start += step) {
    const slice = words.slice(start, start + chunkWords).join(' ');
    chunks.push(slice);
    if (start + chunkWords >= words.length) break;
  }
  return chunks;
}

export function createLocalHybridRagIndex({
  ollamaUrl = process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434',
  embedModel = process.env.SOVEREIGN_EMBED_MODEL || 'bge-m3',
  useOllama = false,
} = {}) {
  const chunks = [];
  const df = new Map();
  let totalTokenLen = 0;

  async function embedText(text) {
    if (useOllama) {
      try {
        const r = await fetch(`${ollamaUrl.replace(/\/$/, '')}/api/embed`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ model: embedModel, input: text }),
          signal: AbortSignal.timeout(4000),
        });
        if (r.ok) {
          const j = await r.json();
          const emb = j?.embeddings?.[0] || j?.embedding;
          if (Array.isArray(emb) && emb.length > 0) return { vector: emb, backend: `ollama:${embedModel}` };
        }
      } catch {
        // Fall through to deterministic local hashing
      }
    }
    return { vector: localHashEmbed(text), backend: 'local-hash-256' };
  }

  async function ingestDocument({ docId, title = '', text = '', metadata = {}, chunkWords = 120 } = {}) {
    const parts = chunkDocument(text, { chunkWords });
    const added = [];
    for (let idx = 0; idx < parts.length; idx++) {
      const chunkText = parts[idx];
      const toks = tokenize(`${title} ${chunkText}`);
      const tf = new Map();
      for (const t of toks) tf.set(t, (tf.get(t) || 0) + 1);
      for (const uniq of tf.keys()) df.set(uniq, (df.get(uniq) || 0) + 1);
      totalTokenLen += toks.length;
      const { vector, backend } = await embedText(`${title}\n${chunkText}`);
      const item = {
        chunk_id: `${docId}#c${idx + 1}`,
        doc_id: docId,
        title,
        text: chunkText,
        metadata,
        tokens_len: toks.length,
        tf,
        vector,
        embed_backend: backend,
      };
      chunks.push(item);
      added.push(item.chunk_id);
    }
    return { ok: true, doc_id: docId, chunks_added: added.length, chunk_ids: added };
  }

  async function search(query, { topK = 4, minScore = 0.12 } = {}) {
    const qStr = String(query || '').trim();
    const qToks = tokenize(qStr);
    if (!qToks.length || chunks.length === 0) {
      return { answered: false, refusal_code: chunks.length === 0 ? 'EMPTY_INDEX' : 'EMPTY_QUERY', results: [] };
    }

    const N = chunks.length;
    const avgDl = totalTokenLen / Math.max(1, N);
    const k1 = 1.5;
    const b = 0.75;

    // 1. BM25 Sparse Ranking
    const bm25Scored = chunks
      .map((c, i) => {
        let s = 0;
        for (const qt of qToks) {
          const f = c.tf.get(qt) || 0;
          if (!f) continue;
          const nq = df.get(qt) || 0;
          const idf = Math.log(1 + (N - nq + 0.5) / (nq + 0.5));
          s += idf * ((f * (k1 + 1)) / (f + k1 * (1 - b + b * (c.tokens_len / avgDl))));
        }
        return { idx: i, bm25: s };
      })
      .sort((x, y) => y.bm25 - x.bm25);

    // 2. Dense Vector Cosine Ranking
    const qEmb = await embedText(qStr);
    const denseScored = chunks
      .map((c, i) => ({
        idx: i,
        cosine: c.vector.length === qEmb.vector.length ? cosineSim(qEmb.vector, c.vector) : cosineSim(localHashEmbed(qStr), localHashEmbed(c.text)),
      }))
      .sort((x, y) => y.cosine - x.cosine);

    const bm25Rank = new Map(bm25Scored.map((x, r) => [x.idx, { rank: r + 1, score: x.bm25 }]));
    const denseRank = new Map(denseScored.map((x, r) => [x.idx, { rank: r + 1, score: x.cosine }]));

    // 3. Reciprocal Rank Fusion (RRF) + Local Reranker (exact phrase & numeric overlap)
    const qLow = qStr.toLowerCase();
    const fused = chunks
      .map((c, i) => {
        const br = bm25Rank.get(i);
        const dr = denseRank.get(i);
        const rrf = 1 / (60 + br.rank) + 1 / (60 + dr.rank);
        const cLow = `${c.title} ${c.text}`.toLowerCase();
        const tokOverlap = qToks.filter((t) => cLow.includes(t)).length / qToks.length;
        const exactPhraseBoost = cLow.includes(qLow) ? 0.25 : 0;
        const rerankScore = Math.round((rrf * 15 + tokOverlap * 0.65 + Math.max(0, dr.score) * 0.25 + exactPhraseBoost) * 1000) / 1000;

        // Extract verbatim quote directly from c.text
        const sentences = c.text.split(/(?<=[.!?؟;])\s+/).filter(Boolean);
        const bestQuote =
          sentences.find((s) => qToks.some((t) => s.toLowerCase().includes(t))) || c.text.slice(0, 220);
        const verbatimQuote = c.text.includes(bestQuote) ? bestQuote : c.text.slice(0, 180);

        return {
          chunk_id: c.chunk_id,
          doc_id: c.doc_id,
          title: c.title,
          bm25_score: Math.round(br.score * 1000) / 1000,
          dense_cosine: Math.round(dr.score * 1000) / 1000,
          hybrid_score: rerankScore,
          quoted_span: verbatimQuote,
          verbatim_verified: c.text.includes(verbatimQuote),
          embed_backend: c.embed_backend,
          metadata: c.metadata,
        };
      })
      .sort((x, y) => y.hybrid_score - x.hybrid_score);

    const best = fused[0];
    if (!best || best.hybrid_score < minScore || (best.bm25_score === 0 && best.dense_cosine < 0.15)) {
      return {
        answered: false,
        refusal_code: 'REFUSED_BELOW_HYBRID_THRESHOLD',
        best_score: best?.hybrid_score ?? 0,
        results: [],
      };
    }

    return {
      answered: true,
      refusal_code: null,
      best_score: best.hybrid_score,
      results: fused.filter((r) => r.hybrid_score >= minScore).slice(0, topK),
    };
  }

  return { ingestDocument, search, stats: () => ({ total_chunks: chunks.length, vocab_size: df.size }) };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isMain) {
  const PORT = Number(process.env.SOVEREIGN_RAG_PORT || 4198);
  const rag = createLocalHybridRagIndex({ useOllama: process.env.USE_OLLAMA_EMBED !== 'false' });
  const srv = http.createServer(async (req, res) => {
    const send = (code, obj) => {
      res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(obj));
    };
    const readJson = () =>
      new Promise((resolve) => {
        const bufs = [];
        req.on('data', (c) => bufs.push(c));
        req.on('end', () => {
          try { resolve(JSON.parse(Buffer.concat(bufs).toString('utf8') || '{}')); }
          catch { resolve({}); }
        });
      });

    if (req.method === 'GET' && req.url === '/health') {
      return send(200, { ok: true, service: 'metis-sovereign-hybrid-rag', compliance: 'Loi 09-08 CNDP', ...rag.stats() });
    }
    if (req.method === 'POST' && req.url === '/ingest') {
      const b = await readJson();
      return send(200, await rag.ingestDocument(b));
    }
    if (req.method === 'POST' && req.url === '/query') {
      const b = await readJson();
      return send(200, await rag.search(b.query || b.q || '', { topK: b.top_k, minScore: b.min_score }));
    }
    return send(404, { ok: false, error: 'Route introuvable' });
  });
  srv.listen(PORT, '127.0.0.1', () => {
    console.log(`✦ Metis Sovereign Hybrid RAG (Loi 09-08 · BM25 + BGE-M3) actif sur http://127.0.0.1:${PORT}`);
  });
}
