# API Produits

API Express qui importe les produits de [DummyJSON](https://dummyjson.com/products) dans MongoDB et met en cache les réponses de `/products` avec Redis.

## Prérequis

- Node.js 20.19 ou supérieur
- Un moteur compatible Docker Compose (Docker Desktop n’est pas obligatoire)

## Installation et démarrage

Docker Compose ne fournit pas lui-même le moteur de conteneurs. Il faut qu’un moteur Docker soit installé et démarré (par exemple Docker Engine sous Linux/WSL, ou Docker Desktop sous Windows). `docker-compose` et `docker compose` sont deux formes de la même commande et requièrent toutes deux ce moteur.

Lancez MongoDB et Redis avec Docker Compose :

```bash
docker compose up -d
```

Puis, dans un autre terminal, démarrez l’API :

```bash
npm install
npm start
```

Par défaut, l’API écoute sur `http://localhost:3000`, MongoDB sur `mongodb://127.0.0.1:27017` et Redis sur `redis://127.0.0.1:6379`.

Pour arrêter les services sans supprimer les données :

```bash
docker compose down
```

### Dépannage Docker

Si Docker tente de joindre une adresse distante inaccessible, vérifiez `DOCKER_HOST` :

```powershell
Get-ChildItem Env:DOCKER_HOST
```

Pour ignorer cette adresse dans le terminal courant et utiliser le moteur Docker local :

```powershell
Remove-Item Env:DOCKER_HOST
docker info
```

`docker info` doit réussir avant `docker compose up -d`. Si aucun moteur Docker n’est installé ou démarré, il faut en installer/démarrer un ou configurer MongoDB et Redis séparément.

Les connexions peuvent être configurées avec les variables d’environnement :

| Variable | Valeur par défaut | Description |
| --- | --- | --- |
| `PORT` | `3000` | Port HTTP de l’API |
| `MONGODB_URI` | `mongodb://127.0.0.1:27017` | URI de connexion MongoDB |
| `MONGODB_DATABASE` | `products_api` | Base de données MongoDB |
| `REDIS_URL` | `redis://127.0.0.1:6379` | URI de connexion Redis |
| `CACHE_TTL_SECONDS` | `300` | Durée de vie du cache en secondes |

## Endpoints

### `GET /`

Affiche les endpoints disponibles.

### `GET /seed/products`

Récupère tous les produits de DummyJSON et insère ceux qui ne sont pas déjà présents dans MongoDB. Les produits existants ne sont pas remplacés.

### `GET /products?limit=10&skip=0`

Récupère les produits MongoDB avec pagination. `limit` vaut `30` par défaut et `skip` vaut `0`. Les deux paramètres doivent être des entiers positifs ou nuls.

La réponse contient `products`, `total`, `limit`, `skip`, `cache` et `duration` (en millisecondes). `cache` vaut `MISS` lors d’une lecture MongoDB et `HIT` lorsque les données viennent de Redis. Les URL complètes, paramètres de pagination inclus, déterminent les entrées du cache.

Exemple :

```json
{
  "products": [],
  "total": 0,
  "limit": 10,
  "skip": 0,
  "cache": "MISS",
  "duration": 12.34
}
```
