create schema if not exists pipeline;
create schema if not exists auth;

-- Fuzzy matching for search
create extension if not exists pg_trgm with schema public;
