
# UI
The application should be a web app using modern HTML and CSS for rendering. 

* Mobile-first: Ensure that all interfaces work well first on a mobile device (iPhone 16 Pro is a good default) and then a wider desktop view
* Svelte: Latest version of Svelte 5+ for the front-end. Always use runes and validate all changes with `svelte-check`
* No CSS framework (such as Tailwind). Default to global styeles for fonts, colors, and default layout (e.g. `label` and `input` or `header` and `nav`)

# Middle tier

* SvelteKit: Latest LTS version of Node.js and latest version of SvelteKit to complement front-end Svelte

# Back end

PostgreSQL: PostgreSQL 18 for persistence. 

* All lower snake_case object names
* Idempotent DDL
* Singular entity names as table names, e.g. `customer`
* System-defined UUID primary keys for entities using the singlualr entity name as the column name, e.g. `customer.customer`. 
* Natural keys for reference data, e.g. stage numbers for sales statges

# Auth*n

* Authenticaion using Google
* Fallback for local development
* Separate user and admin roles: Eventually admins will be able to override changes to entities and manage users

# Environments

* Development: Codespaces in Github starting with the default `mcr.microsoft.com/devcontainers/universal:latest` container. Locally managed database and middle tier.
* Staging: Deploy to Google Cloud using something like Terraform to manage config. Cloud SQL PostgreSQL instance for state.
* Production: Separate GCP project with separate GCE and Cloud SQL infrastructure. 