# Repository Guidelines

## Project Structure & Module Organization
Core application code lives in `src/`. `src/main.ts` boots the NestJS app, `src/app.module.ts` wires modules/providers, `src/config/` holds environment loading and validation, and `src/realtime/` contains WebSocket gateway logic and DTOs. Unit tests live beside source files as `*.spec.ts`, while end-to-end tests live in `test/` with separate Jest config in `test/jest-e2e.json`. Build output goes to `dist/` and should not be edited manually.

## Build, Test, and Development Commands
- `npm run start:dev`: run the Nest app in watch mode for local development.
- `npm run build`: compile TypeScript to `dist/`.
- `npm run start:prod`: run the compiled app from `dist/main`.
- `npm run typecheck`: run strict TypeScript checks without emitting files.
- `npm run lint`: run ESLint with auto-fix on `src/` and `test/`.
- `npm run format`: apply Prettier to TypeScript files.
- `npm run test`: run unit tests.
- `npm run test:e2e`: run end-to-end HTTP tests.
- `npm run test:cov`: generate coverage output in `coverage/`.

## Coding Style & Naming Conventions
Use TypeScript with strict mode enabled. Follow the existing NestJS structure: classes in `PascalCase`, methods/properties in `camelCase`, constants in `UPPER_SNAKE_CASE`, and DTO files named `*.dto.ts`. Keep modules focused by feature, for example `src/realtime/`. Use Prettier and ESLint as the source of truth; run `npm run format && npm run lint` before opening a PR.

## Testing Guidelines
Jest is used for both unit and e2e testing. Name unit tests `*.spec.ts` and e2e tests `*.e2e-spec.ts`. Add unit tests for services, controllers, and gateway-related logic where practical; add e2e coverage when routes or bootstrap behavior change. At minimum, new work should pass `npm run test`, `npm run test:e2e`, and `npm run typecheck`.

## Commit & Pull Request Guidelines
This directory currently has no Git history, so no repository-specific commit pattern can be inferred. Use short, imperative commit messages such as `feat: add webhook module` or `fix: validate broadcast payload`. PRs should include a concise summary, the reason for the change, any config updates (for example `.env` keys), and sample requests or screenshots when API behavior changes.

## Security & Configuration Tips
Configuration is loaded from `.env` and `.env.local` and validated in `src/config/env.validation.ts`. Do not commit secrets. When adding new environment variables, update both `.env.example` and the Joi validation schema in the same change.
