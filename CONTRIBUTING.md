# Contributing

You need Node 22.22.3+, 24.15+ or 26+, and **pnpm 12**. `npm install` is refused.

```sh
pnpm install
pnpm start         # demo on http://localhost:4200
pnpm test          # unit and component tests
pnpm exec playwright install chromium
pnpm test:e2e      # browser tests
pnpm build         # package in dist/sig-grid
pnpm test:types    # type tests against the built package, so build first
pnpm screenshots   # recreate the README images
```

- `projects/sig-grid`: the library
- `projects/demo`: eight examples
- `type-tests`: what must compile for users, and which mistakes must not
- `docs/use-cases.md`: use cases and the tests that cover them

The root `README.md` is also the npm README; `pnpm build` copies it and `LICENSE` into the package.

## Releasing

The pipeline manages versions; never change `version` by hand. It reads them from
[conventional commits](https://www.conventionalcommits.org) that touch `projects/sig-grid`:

| Commit | Release |
|---|---|
| `fix: ...` | patch |
| `feat: ...` | minor |
| `feat!: ...` or `BREAKING CHANGE:` | major |
| `chore:`, `docs:`, `test:`, ... | none |

1. After every push to `main`, `release.yml` updates a release PR with the next version and changelog.
2. Merging that PR creates the tag and GitHub release, and publishes to npm with provenance. The first release is 1.0.0.

GitHub does not start CI on the release PR itself. CI runs after the merge, before anything is published.

### One-time setup

1. GitHub, Settings > Actions > General: allow GitHub Actions to create pull requests.
2. GitHub, Settings > Environments: create `npm`, limited to `main`, preferably with a required reviewer.
3. npm: a trusted publisher is configured on an existing package, so reserve the name first with the placeholder
   version 0.0.0: `pnpm login`, `pnpm build`, `pnpm publish ./dist/sig-grid --tag placeholder --no-git-checks`.
4. npm, package settings: add a trusted publisher with repository `meghuizen/sig-grid`, workflow `release.yml` and
   environment `npm`, and allow direct publishing (`npm publish`). It expires unless used within 2 days, so merge the
   release PR soon after. Then disallow tokens under publishing access.

## Supply chain

- pnpm refuses releases younger than 3 days, releases with weaker proof of origin than before, install scripts that are
  not approved, and transitive dependencies from outside the registry. See `pnpm-workspace.yaml`.
- CI runs `pnpm audit` and `pnpm audit signatures` on every PR, on `main` and weekly, and reviews new dependencies in PRs.
- Dependabot waits 7 days before proposing a version. Security updates are not delayed; if one is
  younger than 3 days, add that exact version to `minimumReleaseAgeExclude` to accept it.
- GitHub Actions are pinned to a commit. Only the `publish` job can publish, and it installs no dependencies.
- To accept an advisory that does not affect us, add its GHSA id to `audit.ignore` in `pnpm-workspace.yaml`.
