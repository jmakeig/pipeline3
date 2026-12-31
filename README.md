# Pipeline

An app for a sales team to track prospective customers through the sales cycle. See the [user spec](docs/user-spec.md), [technical spec](docs/technical-spec.md), and [plan](docs/plan.md).

## Development

A new Codespace installs everything and starts the database. Then run `npm run dev`.

| Command              | What it does                                                                                                                                    |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`        | Start the app at http://localhost:5173                                                                                                          |
| `npm test`           | Run the tests. The database must be running.                                                                                                    |
| `npm run check`      | Check types and Svelte components                                                                                                               |
| `npm run format`     | Format all files, listing the ones that changed                                                                                                 |
| `npm run db:start`   | Start PostgreSQL                                                                                                                                |
| `npm run db:apply`   | Apply new files in `db/changes`, load the reference data and, if the local database is empty, the sample data. Updates `db/current_schema.sql`. |
| `npm run db:rebuild` | **Delete all data** in the local database and build it again from the files                                                                     |

To change the database, add the next numbered file to `db/changes`. Until there is real data, you can also edit the existing files and run `npm run db:rebuild`.
