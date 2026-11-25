# Analyste LLM sur laptop de scène (`polls/analyst/`)

Script Node 22 exécuté sur le laptop de scène pendant la keynote `/dev/mtl 2026` (repli retenu pour vendredi tant que les sièges de service Kubernetes ne sont pas actifs dans `@sentropic/cluster-mesh`).

## Ce qu’il fait

1. Lit uniquement les agrégats anonymes publics sur `GET <POLLS_API_URL>/api/polls/results` (aucune réponse individuelle, aucun e-mail, aucun nom d’entreprise, cases `< 5` déjà masquées).
2. Déclenche une passe d’analyse :
   - toutes les 60 s dès que la salle atteint 100 réponses (la dernière passe valide sert de secours),
   - immédiatement dès que le sondage passe à `status: "closed"`.
3. Appelle la passerelle h2a locale (`http://127.0.0.1:3002`, API OpenAI `/v1/chat/completions` ou Anthropic `/v1/messages`) avec le prompt de clarté (`polls/server/prompts/analyse.md`, ~80 % ASD-STE100).
4. Envoie la sortie du modèle à `POST <POLLS_API_URL>/api/polls/admin/analysis`. Le serveur vérifie le schéma, rejette tout nombre libre, réinjecte les chiffres exacts depuis ses propres agrégats et diffuse le dossier par SSE vers la vue salle.

## Variables d’environnement (jamais écrites dans un fichier suivi)

| Variable | Défaut | Rôle |
|---|---|---|
| `POLLS_API_URL` | `https://feedbacks.sent-tech.ca` | URL du service feedbacks + sondage |
| `POLLS_ADMIN_TOKEN` | — | Jeton admin optionnel (`ADMIN_ANALYSIS_TOKEN`, sinon `POLLS_ADMIN_COOKIE`) |
| `POLLS_ADMIN_COOKIE` | — | En-tête `Cookie` d’une session OIDC admin (`__Host-kc_session`, aucun nouveau Secret requis) |
| `LLM_MESH_URL` | `http://127.0.0.1:3002` | Passerelle h2a locale |
| `LLM_MESH_TOKEN` | — | Jeton Bearer / `x-api-key` lu en env (`H2A_GATEWAY_TOKEN` ou `ANTHROPIC_API_KEY` acceptés) |
| `LLM_API_STYLE` | `openai` | `openai` (`/v1/chat/completions`) ou `anthropic` (`/v1/messages`) |
| `LLM_MODEL` | `gemini-4-hydrogen-high` | Modèle principal (Muse épuisé jusqu’au 30/11) |
| `LLM_FALLBACK_MODEL` | `muse-ember-1.0` | Modèle de repli |
| `LLM_TIMEOUT_SECONDS` | `60` | Délai maximal par passe avant repli |
| `ANALYST_INTERVAL_SECONDS` | `60` | Cadence entre passes après 100 réponses |

## Lancement

```bash
# Construction du bundle
npm --prefix polls run server:build

# Test à blanc sans publier sur le serveur
POLLS_API_URL=https://feedbacks.sent-tech.ca LLM_MESH_TOKEN="$TOKEN" node polls/analyst/run.mjs --once --dry-run

# Veille en direct sur le laptop de scène (via cookie admin ou jeton optionnel)
POLLS_API_URL=https://feedbacks.sent-tech.ca \
POLLS_ADMIN_TOKEN="$ADMIN_ANALYSIS_TOKEN" \
LLM_MESH_TOKEN="$H2A_GATEWAY_TOKEN" \
node polls/analyst/run.mjs
```
