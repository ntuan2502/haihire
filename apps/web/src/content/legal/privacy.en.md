---
version: "1.0"
effectiveDate: "2026-12-04"
title: "Privacy Policy & Personal Data Protection"
summary: "This policy explains how HaiHire (https://haihire.tun.io.vn) collects, processes, isolates, and protects personal data for workspace accounts and candidate records across our multi-tenant Applicant Tracking System."
---

## 1. Scope and Data Processing Roles

This policy applies to HaiHire public web pages at `https://haihire.tun.io.vn`, branded company careers portals, recruiter workspaces, and supporting platform APIs.

- **Workspace Accounts & Platform Security:** HaiHire acts as the **Data Controller** for account registration details, active user sessions, authentication security, and platform operations.
- **Hiring Organization Recruitment Data:** Each Organization operating a workspace on HaiHire acts as an independent **Data Controller** for job requisitions, candidate profiles, uploaded resumes, interview notes, and hiring decisions; HaiHire acts strictly as a **Data Processor** executing configurations and lawful instructions provided by that Organization.

## 2. Personal Data We Collect and Age Limits

We collect only the information necessary to deliver recruiting workflows and maintain platform security:

- **Workspace Account Data:** Full name, work email address, one-way hashed authentication credentials, language and timezone preferences, organization role memberships, and active session metadata.
- **Candidate & Application Data:** Name, email, phone number, uploaded resumes or documents, cover letters, screening questionnaire answers, interview schedules, and structured evaluation scorecards collected by a hiring Organization.
- **Technical & Audit Telemetry:** Request correlation identifiers, security event trails, workspace audit logs, and aggregated sourcing attribution metrics.
- **Minimum Age & Children's Data:** Workspace accounts are restricted to individuals aged 18 or older with full legal capacity representing an Organization, and application workflows serve candidates of legal working age. HaiHire does not knowingly collect personal data from children under 16 in compliance with **Vietnam Law on Personal Data Protection No. 91/2025/QH15**.

## 3. Purposes and Lawful Basis for Processing

HaiHire processes personal data in alignment with **Vietnam Law on Personal Data Protection No. 91/2025/QH15**, **Decree No. 356/2025/ND-CP**, and international privacy standards such as the GDPR:

- Performing ATS platform services requested by workspace Organizations and processing candidate job applications submitted to hiring teams.
- Enforcing authentication, preventing unauthorized cross-tenant access, mitigating automated abuse, and maintaining auditability.
- Relying on explicit, affirmative consent (silence or inactivity never constitutes consent) where required for candidate processing, optional talent pool retention, or recruiting communications.

## 4. Cookies and Local Browser Storage

HaiHire uses strictly necessary cookies and local browser storage to deliver secure authentication and UI preferences:

- **Essential Session Cookies:** Authentication relies on `haihire_token` (`HttpOnly`, 15-minute expiry) and `haihire_refresh_token` (`HttpOnly`, 7-day expiry backed by revocable session records), alongside the non-sensitive `haihire_has_org` routing indicator to direct signed-in users accurately.
- **Preference Storage:** The `NEXT_LOCALE` cookie and browser `localStorage` preserve display language (`vi`/`en`) and color theme selections.
- **Zero Advertising Trackers:** HaiHire never sets third-party behavioral advertising cookies, sells browsing history, or enables cross-site ad tracking.

## 5. Data Sharing, AI Features, and Cross-Border Transfers

HaiHire **never sells personal data** under any circumstance. Disclosures occur strictly within the operational scope below:

- **Receiving Hiring Organization:** Application details and resumes are routed solely to the isolated workspace of the Organization to which the candidate applied.
- **Organization-Configured Integrations:** External SMTP relays, Email APIs, Webhooks, or AI providers explicitly configured by an Organization's administrators for internal recruiting workflows.
- **Competent Legal Authorities:** Valid disclosures required by enforceable legal orders or statutory obligations.
- **AI Transparency & Human Oversight:** In alignment with **GDPR Article 22** and **EU AI Act Article 50**, AI evaluations serve strictly as advisory support and never automatically reject or advance an application; hiring or rejection decisions require meaningful review by authorized human reviewers. HaiHire prohibits and does not offer AI features that infer candidate emotions, facial expressions, or protected attributes.
- **Cross-Border Transfers via External AI Providers:** When an Organization supplies external AI endpoints located outside a candidate's jurisdiction (such as OpenAI, Anthropic, Google Gemini, or OpenRouter), the Organization remains responsible for transparent candidate notices and compliant cross-border transfer assessments under applicable law.

## 6. Multi-Tenant Isolation and Security Controls

HaiHire enforces defense-in-depth safeguards between every Organization workspace:

- **Database Row-Level Security:** Business tables carry explicit tenant identifiers enforced by mandatory PostgreSQL **Row-Level Security** policies alongside 5-role dynamic RBAC checks.
- **Private Object Storage:** Resumes and candidate attachments are stored in private tenant-scoped object storage prefixes and streamed exclusively through authenticated, permission-checked download routes.
- **Password Hashing & Credential Encryption:** User login passwords are protected using one-way **`bcrypt` hashing**, whereas sensitive organization integration secrets (SMTP passwords, Email API keys, AI keys, Webhook secrets) are encrypted at rest with **AES-256-GCM**, paired with `HttpOnly` cookie sessions and immediate session revocation.

## 7. Security Incident Response and Breach Notification

HaiHire maintains continuous telemetry monitoring, anomaly alerting, and immutable security trails to detect threats early:

- Upon discovering a security incident or personal data breach likely to affect data subject rights, HaiHire initiates immediate containment, remediation, and forensic evidence preservation.
- HaiHire commits to notifying affected Organization administrators and supporting statutory notifications to competent authorities within **72 hours** of becoming aware of a qualifying personal data breach under **Law 91/2025/QH15**, **Decree 356/2025/ND-CP**, and **GDPR Article 33**, including impact scope and mitigation measures.

## 8. Retention, 30-Day Recovery, and Deletion Duties

Retention rules balance accidental-deletion protection with legal minimization obligations:

- **30-Day Trash Recovery:** Soft-deleted workspace entities (organizations, jobs, candidates, applications, interviews, tracking links) preserve a **30-day** self-service recovery window to prevent accidental data loss.
- **Mandatory Deletion for Unsuccessful Applicants:** Under **Article 25(1) of Law 91/2025/QH15**, hiring Organizations must **delete or destroy information provided by unselected applicants** unless an explicit agreement exists to retain the profile for future opportunities. Application-scoped cleanup preserves unrelated active or hired applications belonging to the same candidate.
- **Operational Retention:** Expired user sessions, aged inbox notifications, and organization audit logs are pruned on schedules matching workspace retention settings and security record-keeping rules.

## 9. Data Subject Rights and Request Handling

Depending on applicable law, individuals hold clear rights regarding their personal data:

- Right to be informed, grant consent, or withdraw previously granted consent.
- Right to access, inspect, receive a copy of, or request correction of inaccurate personal data.
- Right to request restriction of processing, meaningful human review of automated assistance, or deletion when retention is no longer legally justified.
- **Verification & Routing Workflow:** Candidates who applied to a specific employer should direct privacy requests to that hiring Organization's recruiting or data protection contact; workspace users and administrators may contact HaiHire directly below. HaiHire verifies requestor identity and provides an **initial response within two working days** for withdrawal, access, correction, and deletion requests in accordance with **Article 5 of Decree 356/2025/ND-CP**, while coordinating with the responsible Data Controller to complete fulfillment within the distinct statutory period applicable to each request type (separate from the 72-hour breach-notification deadline in Section 7).

## 10. Policy Revisions and Contact

We update this policy when platform architecture or applicable laws evolve. Material changes increment the version identifier and effective date shown at the top of this page.

- **HaiHire Platform:** `https://haihire.tun.io.vn`
- **Data Protection Contact:** `privacy@haihire.tun.io.vn`
- **General Platform Support:** `support@haihire.tun.io.vn`
