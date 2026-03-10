# Contributing

## Development

```bash
# Install dependencies
npm ci

# Run tests
npm test

# Lint
npm run lint

# Format
npm run format

# Build
npm run build

# Docker build (for local testing)
docker build -t pr-label-control-panel .
```

## Making Changes

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Run `make pre-commit` (formats, lints, and tests)
5. Submit a pull request

## Testing

Unit tests live alongside source files as `*.test.ts`. Run them with `npm test`.

## Releasing

Releases are automated via the release workflow. Push a semver tag to trigger:

```bash
npm version patch  # or minor, or major
git push && git push --tags
```
