# Metis Souverain — Déploiement sur votre propre `base_url` (Ollama, Open WebUI, Cherry Studio & Claude Code)

Conçu par **Axilog (Rabat · Fondée en 2018 · `contact@axilog.ai`)** pour les cabinets médicaux, experts-comptables, avocats, PME et institutions marocaines soumis à la **Loi 09-08 (CNDP)**.

Dans ce mode, **aucun document confidentiel (facture, ordonnance, contrat, CPS)** ne quitte votre ordinateur ou votre serveur. **Metis Brain** vérifie uniquement votre clé API pour délivrer les skills en mémoire (0 fichier `.md` stocké sur le disque client).

---

## Option 1 — PME & Cabinets multi-utilisateurs : Open WebUI + Ollama (Docker)

```bash
# 1. Renseignez votre clé API Metis et lancez la stack souveraine
export METIS_API_KEY="mt_cab_VOTRE_CLE"
docker compose -f sovereign/docker-compose.sovereign.yml up -d

# 2. Téléchargez un modèle local performant en Français & Arabe + l'embedder multilingue Hybrid RAG (bge-m3)
docker exec -it metis-ollama ollama pull qwen2.5:7b
docker exec -it metis-ollama ollama pull bge-m3
# (Sur serveur GPU 16+ Go VRAM ou Mac 32+ Go RAM : ollama pull qwen2.5:14b)
```

> **Recherche Documentaire Hybride FR/AR (`bge-m3` + BM25)** : Open WebUI est pré-configuré avec `ENABLE_RAG_HYBRID_SEARCH=true` et `bge-m3` pour croiser recherche lexicale exacte (numéros de contrats, ICE, articles de loi) et recherche vectorielle bilingue Français/Arabe. Vous pouvez également lancer le microservice local autonome `node sovereign/hybrid-rag.mjs` (port `4198`, avec porte de refus anti-hallucination).

Ouvrez ensuite **`http://localhost:3000`**, puis dans **Paramètres → Outils externes / MCP** ajoutez :
- **Type** : `MCP (Streamable HTTP)`
- **URL** : `https://metis.axilog.ai/mcp`
- **Header** : `Authorization: Bearer mt_cab_VOTRE_CLE`

---

## Option 2 — PC individuel non-technique (Médecin, Avocat, Comptable) : Cherry Studio ou AnythingLLM

1. Installez **Ollama** (`https://ollama.com`) puis exécutez `ollama pull qwen2.5:7b`.
2. Installez **Cherry Studio** (`https://cherry-ai.com`) ou **AnythingLLM Desktop** (`https://anythingllm.com`).
3. Dans **Fournisseur de modèle (`base_url`)** : choisissez `Ollama` (`http://localhost:11434/v1`) ou l’URL de votre propre serveur vLLM / Cloud Maroc.
4. Dans **Serveurs MCP** : ajoutez l’endpoint HTTP `https://metis.axilog.ai/mcp` avec `Authorization: Bearer VOTRE_CLE_METIS`.
5. Glissez vos PDF/factures/ordonnances directement dans le chat : lecture & traitement **100 % locaux**.

---

## Option 3 — Développeurs & Équipes Tech : Claude Code sur Ollama local

Ollama implémente nativement l’API Anthropic (`/v1/messages`). Vous pouvez lancer **Claude Code** sur votre modèle local sans envoyer un seul octet au cloud :

```powershell
# Windows (PowerShell)
$env:ANTHROPIC_BASE_URL = "http://localhost:11434"
$env:ANTHROPIC_AUTH_TOKEN = "ollama"
$env:ANTHROPIC_API_KEY = ""
claude --model qwen3-coder
```

```bash
# macOS / Linux (ou directement via le raccourci officiel Ollama)
ollama launch claude
```

---

Besoin d’un déploiement **On-Premise**, **Cloud Souverain Maroc** ou **OCR dédié** pour votre organisation ?
Écrivez à **Axilog Rabat** : **[contact@axilog.ai](mailto:contact@axilog.ai)** · **[axilog.ai](https://axilog.ai)**
