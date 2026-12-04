# Security Policy

## Supported Versions

Security fixes are actively applied to the following branches of **HaiHire**:

| Branch / Release                     | Supported |
| :----------------------------------- | :-------- |
| `main` (latest release)              | Yes       |
| `dev` (active integration)           | Yes       |
| Older snapshots / unmaintained forks | No        |

---

## Reporting a Vulnerability

**Please do not report security vulnerabilities through public GitHub issues or pull requests.**

If you discover a potential security issue (for example, tenant isolation / RLS bypasses, authentication or RBAC flaws, SSRF vectors, file-upload bypasses, encryption or credential handling bugs, or PII leakage), please report it privately via **GitHub Private Vulnerability Reporting**:

- Open an advisory at: https://github.com/ntuan2502/haihire/security/advisories/new

### What to Include

To help us investigate and remediate quickly, please include:

- Affected module, endpoint, route, or workflow.
- Clear step-by-step reproduction instructions or a minimal Proof of Concept (PoC).
- Expected vs. actual security behavior and potential impact.
- Suggested remediation or patch details, if available.

### Response & Disclosure Targets

- **Acknowledgement:** Within **48 hours** of receipt.
- **Triage & Severity Assessment:** Within **5 business days**.
- **Coordinated Disclosure:** We ask reporters to keep vulnerability details private until a fix is released on `main` and a security advisory can be published cleanly.

---

## Security Architecture Reference

For an overview of HaiHire's implemented security controls (cookie-backed JWT sessions, multi-tenant guards, RBAC permissions, PostgreSQL `FORCE ROW LEVEL SECURITY`, AES-256-GCM encryption, and SSRF protection), see [Security & RBAC Architecture](docs/architecture/security-rbac.md).
