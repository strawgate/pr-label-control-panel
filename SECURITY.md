# Security Policy

## Supported Versions

| Version | Supported          |
| ------- | ------------------ |
| v0.x    | :white_check_mark: |

## Reporting a Vulnerability

If you discover a security vulnerability, please report it responsibly by opening an issue or contacting the maintainers directly.

## Security Considerations

This action is designed to be used with `pull_request_target` events. It only interacts with the GitHub API (reading/writing labels and comments) and **never checks out or executes code from the PR branch**. This is a critical security invariant — the action must remain API-only to be safe with `pull_request_target`.
