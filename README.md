<p align="center">
  <img src="brand/axilog-ai-dark.svg" width="84" height="84" alt="Axilog AI Logo" />
</p>

<h1 align="center">Metis by Axilog — Agent on Demand · Agent as a Service</h1>

<p align="center">
  <strong>26 Assistants IA Métiers (العربية · Français · English) pilotés par un Directeur de Programme.</strong><br/>
  Par <a href="https://axilog.ai">Axilog</a> (Rabat, Maroc · Fondée en 2018) · Plateforme live : <a href="https://metis.axilog.ai"><strong>metis.axilog.ai</strong></a>
</p>

<p align="center">
  <img src="brand/metis-26-robots.png" alt="Les 26 Robots Pixar 3D Metis by Axilog" width="100%" />
</p>

---

## Comment ça marche ? (Architecture Sécurisée « Cerveau Cloud + Mains Locales »)

- **Zéro savoir-faire copié sur votre PC** : les playbooks et compétences des 26 agents restent protégés sur **Metis Brain** (`https://metis.axilog.ai/mcp`) et accessibles via votre clé API personnelle (**essai gratuit 30 jours sans carte bancaire**).
- **Installation 100 % sélective** : 19 agents sur 26 ne demandent **aucune installation locale**. Le script `setup.ps1` / `setup.sh` n’installe que les outils réellement nécessaires aux agents que vous avez recrutés (ex. `FFmpeg` uniquement si vous recrutez `metis:media`).
- **Compatible partout** : **ChatGPT**, **Claude**, **Antigravity**, **Cursor** — et **100 % IA Souveraine (Loi 09-08 CNDP)** via **Open WebUI + Ollama** ou **Cherry Studio** sur votre propre `base_url`.

---

## Démarrage en 2 minutes

1. Créez votre **clé d’essai gratuite 30 jours** sur **[https://metis.axilog.ai](https://metis.axilog.ai)** (sans carte bancaire).
2. Lancez l’installeur sélectif :

```powershell
# Windows (PowerShell)
.\scripts\setup.ps1 -ApiKey mt_free_VOTRE_CLE -Tool all
```

```bash
# macOS / Linux
./scripts/setup.sh --api-key mt_free_VOTRE_CLE --tool all
```

3. Explorez l’annuaire & vérifiez votre poste :

```bash
node bin/metis.mjs roster
node bin/metis.mjs doctor
```

---

## Formules Maroc (MAD HT · 1er mois offert)

| Formule | Prix Maroc (HT / mois) | Contenu |
|---|---:|---|
| **Essai Gratuit** | **0 MAD** *(30 jours)* | Directeur + 3 agents au choix · Sans carte bancaire |
| **À la carte** | **79 MAD HT / agent** | Choisissez uniquement les agents utiles |
| **Pack Essentiel** | **200 MAD HT / mois** | Directeur + **3 agents au choix** · 1 appareil |
| **Pack Métier / Spécialité** | **350 MAD HT / mois** | Directeur + **7 agents** ou 1 Pack Secteur complet · 2 appareils |
| **Pack Intégral (Tous les 26)** | **590 MAD HT / mois** | **Tous les 26 agents** (Compta CGNC, Juridique 09-08, Médecin, Média, Argos · صفقة…) · 3 appareils |
| **Pack Cabinet & PME** | **1 190 MAD HT / mois** | **Tous les 26 agents** · Jusqu’à **10 collaborateurs** · Mode Souverain |

---

## Mode IA Souveraine (Loi 09-08 CNDP)

Consultez [sovereign/README.md](sovereign/README.md) et [sovereign/docker-compose.sovereign.yml](sovereign/docker-compose.sovereign.yml) pour déployer **Open WebUI + Ollama** ou **Cherry Studio** sur votre propre serveur, ou contactez-nous sur **[contact@axilog.ai](mailto:contact@axilog.ai)**.

---

## Outil Citoyen Open-Source inclus : Comparateur Prix Maroc

```bash
node tools/price-scraper/morocco-prices.mjs --city rabat --category all --format markdown
node tools/price-scraper/morocco-prices.mjs --city rabat --category diesel --format telegram
```

---

**Axilog SARL** · Rabat, Royaume du Maroc · Fondée en 2018 · [axilog.ai](https://axilog.ai) · [metis.axilog.ai](https://metis.axilog.ai) · [contact@axilog.ai](mailto:contact@axilog.ai)
