# General

* Always tabs, never spaces for indentation (at least in languages where whitespace is not significant)
* Always TypeScript, not JavaScript, both in the browser and middle tier
* No type assertions (`as SomeType`), because they turn off the checks that TypeScript is there for. Use a type guard, `instanceof`, or better types instead. `as const` is fine. Use `!` only if the code right next to it guarantees the value, e.g. `rows[0]!` after inserting a row. To look something up that has to exist, use `require_value`, which throws a clear error.
* Always `lower_snake_case` for names, except TypeScript types and interfaces, JavaScript classes, and Svelte components, which should use `PascalCase`. Names from external libraries stay as they are.
* Never throw for validation errors. Thrown errors are only for exceptional cases. Allow functions that can have validation errors to return a payload with the collected errors and the input value or the valid value, potentially enriched server-side, for example, with a database-created ID.
* In TypeScript/JavaScript prefer explicit `null` over `undefined` for things that exist, but don’t have a value set. `undefined` means something doesn’t exist. A nullable database property should never be `undefined`.
* Always npm for JavaScript dependencies. Use only strict version mode, never wildcards.
* Format with Prettier. The bulk formatting script should list only the files it changed.
* Always ask before adding an external dependency. External dependencies are great when added judiciously. Let’s be deliberate, though.

## Approved dependencies

* App and build: `svelte`, `@sveltejs/kit`, `@sveltejs/vite-plugin-svelte`, `@sveltejs/adapter-node`, `vite`
* Types and checks: `typescript` (version 6 for now, because `svelte-check` needs another package to support version 7), `svelte-check`, `@types/node`, `@types/pg`
* Formatting: `prettier`, `prettier-plugin-svelte`
* Browser tests: `playwright`, used with Node.js’s test runner
* Database: `pg`, and the `pg_trgm` extension that comes with PostgreSQL

# UI

The application should be a web app using modern HTML and CSS for rendering.

* Mobile-first: Ensure that all interfaces work well first on a mobile device (iPhone 16 Pro is a good default) and then a wider desktop view
* Svelte: Latest version of Svelte 5+ for the front-end. Always use runes and validate all changes with `svelte-check`
    * Build with Vite and the public Svelte plugin
* Progressive enhancement: Every task must work with JavaScript disabled, using ordinary links, forms, and page loads. JavaScript then makes it faster, e.g. with type-ahead and updates without a page reload.
    * Use SvelteKit form actions with `{@attach enhance()}`
    * After a successful submission, redirect, so that reloading the page doesn’t submit it again
    * After an error, show the form again with what the user entered and a message next to each problem
    * Without JavaScript, picking from a type-ahead becomes a search that loads a page of results to choose from
* No CSS framework (such as Tailwind). Default to global styles for fonts, colors, and default layout (e.g. `label` and `input` or `header` and `nav`)
* Icons: `Icon.svelte`, with the few that are used copied from [Tabler Icons](https://tabler.io/icons) (MIT license) into `icons.ts`, not a package. Customers, workloads, participants, events, and velocity always have the same icon. The app’s own is also the favicon. An icon is decorative, unless it’s the only thing that says what something is. Then it needs a `label`.

## Localization

Dates, numbers, and currency always follow the user’s locale. Text is in English for now.

* The locale comes from the `Accept-Language` header, which browsers send with every request. A server hook reads it, so it works without JavaScript or a cookie. If there’s no supported locale, it’s `en-US`.
* Format only with the shared functions, which use the built-in `Intl`. Always pass them the locale and, for dates, the time zone. Never rely on the defaults, because the server’s differ from the browser’s.
* The locale changes only how an amount is written. All amounts are in US dollars, and are never converted.
* Read what users type in the same locale it’s shown in: `250.000` is 250,000 in German. If an amount looks like it was written for another locale, show an error instead of guessing.
* Use the browser’s own date fields, which already follow its locale and always submit `YYYY-MM-DD`
* The API and database never use the locale. They take and return numbers and dates, not formatted text, and their messages don’t include formatted values.

## URLs

Addresses follow the pattern `entity/label`, falling back to `entity/id` if there is no label.

| Address | Page |
|---|---|
| `/` | Prioritized list |
| `/customers?segment=enterprise` | All customers, with filters and pages |
| `/workloads?stage=3&page=2` | All workloads, across customers |
| `/customers/acme-corp` | Customer |
| `/customers/acme-corp/warehouse-modernization` | Workload. Nested, because its label is unique only within the customer. |
| `/customers/acme-corp/<id>` | Unnamed workload |
| `/participants/jane` | Participant |
| `/events/<id>` | Event. Opens the customer’s or workload’s timeline at that event. |
| `/events/new?customer=acme-corp&workload=warehouse-modernization` | Add an event, pre-filled |
| `/search?q=warehouse&stage=3` | Search results and filters |
| `/reports/velocity?segment=enterprise` | Velocity report |

* An ID always works, and redirects to the label if there is one
* A former label redirects to the current one, unless something else now uses it
* Searches and filters are part of the address, so that views can be bookmarked and shared, and work without JavaScript

# Middle tier

* SvelteKit: Latest LTS version of Node.js and latest version of SvelteKit to complement front-end Svelte
* SQL is written directly, without an ORM
* Events are created only through the API described below
* The author of an event comes from the session, never from submitted form data

## Prioritization

The order of the landing page is decided in one place, `prioritize.ts`, which is plain TypeScript without any SQL. It takes the candidates and returns them in order, each with a reason. Replacing the approach means replacing that file. It returns reasons as data, and the page turns them into text.

## Layers

The middle tier has three layers, each of which only knows about the one below it:

1. Form handling: SvelteKit routes read submitted forms, convert the text into typed values, and show any errors next to the right field. They contain no business logic and no SQL.
2. API: A TypeScript interface that covers all of the business logic, e.g. `create_event`. It is called directly on the server, not over HTTP.
3. Implementation: The PostgreSQL version of the interface. All SQL and anything else specific to PostgreSQL lives here.

Rules for the API:

* Each call is a complete action. For example, creating an event along with a new customer and workload is one call, and the implementation runs it as one transaction. Transactions are never visible to the caller.
* It uses its own types for input, results, and errors. Database types and error codes never leave the implementation.
* A call that validates its input returns a `Result`: either the saved value, including anything added on the server, or all of the issues found along with the original input. Each issue names the field it belongs to. This includes problems that only the database can find, e.g. “name already taken”.
* Looking up something that doesn’t exist returns `undefined`. Only exceptional problems are thrown, e.g. the database is unavailable.
* It always checks the business rules, even if the form has already checked them. Rules that don’t need the database, e.g. that a comment is required, are shared TypeScript code that any implementation can use.
* Sessions have their own small interface, separate from the rest of the API
* The tests for business logic are written against the interface, so that another implementation has to pass the same tests. Fuzzy search is the exception: implementations can rank and match differently, so its tests check only that clear matches, including misspelled ones, are found.

Eventually, there will be a second implementation for Spanner.

# Back end

PostgreSQL: PostgreSQL 18 for persistence.

## Conventions

* All `lower_snake_case` object names
* Idempotent DDL
* Singular entity names as table names, e.g. `customer`
* System-defined UUID primary keys for entities using the singular entity name as the column name, e.g. `customer.customer`
* Natural keys for reference data, e.g. stage numbers for sales stages
* Two schemas: `pipeline` for entities, events, and reference data, and `auth` for sessions

## Encoding, collation, and time zone

Every database, including staging and production, uses these settings:

| Setting | Value | Why |
|---|---|---|
| `encoding` | `UTF8` | The only encoding |
| `locale_provider` | `builtin` | The operating system’s collation can change with an upgrade, which breaks indexes on text. PostgreSQL’s own doesn’t. |
| `builtin_locale` | `PG_UNICODE_FAST` | Handles case correctly for all of Unicode |
| `lc_collate` | `C` | Not used for sorting, because the locale provider does that |
| `lc_ctype` | `C.UTF-8` | With `C`, fuzzy search would ignore letters outside of ASCII |
| `timezone` | `UTC` | |
| `jit` | `off` | PostgreSQL would spend far longer compiling the views’ queries than running them |

* All but the time zone and `jit` can’t change after a database is created. Create databases with `scripts/create_database.ts`, or with the same settings.
* Schema changes set the time zone and `jit`, and refuse to run if the encoding, locale provider, or fuzzy search is wrong
* The default collation sorts by character code, which isn’t for people. Sort anything they see with `collate "unicode"`. The order is the same for every user, whatever their locale.
* Names are the same if they differ only in case or in how Unicode writes a letter. Compare them with `pipeline.name_key`. The API normalizes text before saving or searching.

## Events and current values

* Customer events and workload events are separate tables
* An event table has a typed column for each attribute, plus a list of the attributes that the event sets. This distinguishes clearing an attribute from not mentioning it.
* Changes to sets, e.g. competitors, are stored in separate tables, as items added or removed
* Views hide the bitemporal model. Each is based on a SQL function that takes the snapshot time, because a view can’t have parameters. They provide the accumulated value of each attribute at a snapshot, and the history of stage changes needed for velocity. New reports should build on these views. SQL provides the duration of each workload; medians, averages, and quarters are plain TypeScript in `velocity.ts`.
* The current name and label are also stored on the `customer` and `workload` tables, so that the database can enforce uniqueness. The app updates them in the same transaction as the event, using the accumulated value from the view. This way, a rename logged late doesn’t overwrite a newer name.

## Integrity

* The database enforces that valid times aren’t in the future, that a workload belongs to its event’s customer, that user events have a comment, and that reference values exist
* No triggers
* Events are append-only by convention. The app provides no way to update or delete them, but the database doesn’t enforce it.
* Reference data tables have a flag to retire a value, instead of deleting it, so that foreign keys remain valid

## Search

* Use `pg_trgm` for fuzzy matching of names, labels, and event comments. There is no separate search service.
* Filtering and counting, for the results page and reports, are plain TypeScript in `facets.ts`. Pages share the filter form too (`Filters.svelte` and `filter_form.ts`).
* Each search has exactly one address, without empty fields or formatted amounts. The filter form redirects to it, so it can be shared between users with different locales.

## Schema changes

* Schema changes are numbered `.sql` files, applied in order, in a single sequence that covers both schemas. DDL for `pipeline` and `auth` is kept in separate files.
* A table in the database records which files have been applied. A script applies only the newer ones, each in its own transaction, and then saves the resulting schema as a single file for reference.
* Reference data and sample data are in their own files, separate from the DDL. Sample data is for development only.

# Auth*n

* Authentication using Google, to be added before the first deployment to staging
* Fallback for local development: A page to choose which participant to sign in as, without a password. It must be available only in development builds.
* Both ways of signing in create the same kind of session, stored in the database and identified by a secure cookie. A single server hook reads the session and provides the current participant. The rest of the app doesn’t know how the user signed in.
* Separate user and admin roles: Eventually admins will be able to override changes to entities and manage users. An override is another event, so the history stays append-only.

# Testing

* Use Node.js’s built-in test runner against a real PostgreSQL database, calling the API interface
* Focus on the logic that could produce a believable wrong answer: accumulated values, velocity, and transactions. Use the examples in the [user spec](user-spec.md) as test cases.
* Browser tests will come later

# Environments

* Development: Codespaces in GitHub, starting with the default `mcr.microsoft.com/devcontainers/universal:latest` container. Locally managed database and middle tier. PostgreSQL runs from the official `postgres:18` Docker image and starts automatically with the Codespace.
* Staging: Deploy to Google Cloud using something like Terraform to manage config. Cloud SQL PostgreSQL instance for state.
* Production: Separate GCP project with separate GCE and Cloud SQL infrastructure.
