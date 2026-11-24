// Prints the SQL that would create the whole schema on an EMPTY database. Used once to write the initial migration.
require('reflect-metadata');
const { DataSource } = require('typeorm');
const { SnakeNamingStrategy } = require('typeorm-naming-strategies');
const { ALL_ENTITIES } = require('../dist/database/entities');
(async () => {
  const ds = new DataSource({ type: 'postgres', url: process.env.DATABASE_URL, entities: ALL_ENTITIES, namingStrategy: new SnakeNamingStrategy() });
  await ds.initialize();
  const log = await ds.driver.createSchemaBuilder().log();
  console.log(JSON.stringify({ up: log.upQueries.map(q => q.query), down: log.downQueries.map(q => q.query) }));
  await ds.destroy();
})();
