const express = require('express');
const { MongoClient } = require('mongodb');
const { createClient } = require('redis');

const app = express();
const port = Number(process.env.PORT || 3000);
const mongoUri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017';
const databaseName = process.env.MONGODB_DATABASE || 'products_api';
const redisUrl = process.env.REDIS_URL || 'redis://127.0.0.1:6379';
const cacheTtlSeconds = Number(process.env.CACHE_TTL_SECONDS || 300);
const cachePrefix = 'products:';
const dummyJsonUrl = 'https://dummyjson.com/products?limit=0';

let productsCollection;

function getPaginationValue(value, defaultValue, name) {
  if (value === undefined) {
    return defaultValue;
  }

  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 0) {
    const error = new Error(`Le paramètre "${name}" doit être un entier positif ou nul.`);
    error.status = 400;
    throw error;
  }
  return parsed;
}

function getDuration(startTime) {
  return Number((Number(process.hrtime.bigint() - startTime) / 1e6).toFixed(2));
}

app.get('/', (req, res) => {
  res.json({
    message: 'API Produits',
    endpoints: {
      seed: 'GET /seed/products',
      products: 'GET /products?limit=30&skip=0'
    }
  });
});

app.get('/seed/products', async (req, res, next) => {
  try {
    const response = await fetch(dummyJsonUrl);
    if (!response.ok) {
      const error = new Error(`DummyJSON a répondu avec le statut ${response.status}.`);
      error.status = 502;
      throw error;
    }

    const data = await response.json();
    if (!Array.isArray(data.products)) {
      throw new Error('La réponse de DummyJSON ne contient pas de liste de produits valide.');
    }

    const operations = data.products.map((product) => ({
      updateOne: {
        filter: { id: product.id },
        update: { $setOnInsert: product },
        upsert: true
      }
    }));

    const result = operations.length
      ? await productsCollection.bulkWrite(operations, { ordered: false })
      : { upsertedCount: 0 };

    res.json({
      message: 'Import des produits terminé.',
      fetched: data.products.length,
      inserted: result.upsertedCount
    });
  } catch (error) {
    next(error);
  }
});

app.get('/products', async (req, res, next) => {
  const startTime = process.hrtime.bigint();

  try {
    const limit = getPaginationValue(req.query.limit, 30, 'limit');
    const skip = getPaginationValue(req.query.skip, 0, 'skip');
    const cacheKey = `${cachePrefix}${req.originalUrl}`;
    const cachedData = await req.app.locals.redis.get(cacheKey);

    if (cachedData !== null) {
      res.json({
        ...JSON.parse(cachedData),
        cache: 'HIT',
        duration: getDuration(startTime)
      });
      return;
    }

    const [products, total] = await Promise.all([
      productsCollection.find({}).skip(skip).limit(limit).toArray(),
      productsCollection.countDocuments()
    ]);
    const result = { products, total, limit, skip };

    await req.app.locals.redis.set(cacheKey, JSON.stringify(result), {
      EX: cacheTtlSeconds
    });

    res.json({
      ...result,
      cache: 'MISS',
      duration: getDuration(startTime)
    });
  } catch (error) {
    next(error);
  }
});

app.use((error, req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }

  console.error(error);
  res.status(error.status || 500).json({
    error: error.status ? error.message : 'Une erreur interne est survenue.'
  });
});

async function start() {
  const mongoClient = new MongoClient(mongoUri);
  const redisClient = createClient({ url: redisUrl });

  redisClient.on('error', (error) => {
    console.error('Erreur de connexion Redis :', error);
  });

  await Promise.all([mongoClient.connect(), redisClient.connect()]);
  productsCollection = mongoClient.db(databaseName).collection('products');
  await productsCollection.createIndex({ id: 1 }, { unique: true });
  app.locals.redis = redisClient;

  const server = app.listen(port, () => {
    console.log(`API disponible sur le port ${port}.`);
  });

  async function shutdown() {
    server.close(async () => {
      await Promise.all([mongoClient.close(), redisClient.quit()]);
      process.exit(0);
    });
  }

  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}

start().catch((error) => {
  console.error('Impossible de démarrer l’API :', error);
  process.exitCode = 1;
});
