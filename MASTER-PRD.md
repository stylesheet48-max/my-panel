# MASTER PRODUCT REQUIREMENTS DOCUMENT (MASTER-PRD)

**Product Name:** Video Management & Link Monetization Platform (MY PANEL)  
**Document Type:** Master Product, System & Engineering Requirements Specification  
**Version:** 2.0 (Consolidated Authoritative Edition)  
**Date:** 2026-12-15  
**Target Platform:** Android (Termux Local Runtime) + Browser-Based Admin Dashboard  
**License:** MIT License (Open Source)  
**Document Status:** Consolidated Single Source of Truth  

> **Governance Rule:** This `MASTER-PRD.md` is the **sole** authoritative Product Requirements Document for the project. Every requirement carries a unique identifier (`BR-*`, `FR-*`, `NFR-*`, `SEC-*`, `API-*`, `DB-*`, `UI-*`) and an explicit decision tag: `CONFIRMED`, `PROPOSED`, `ASSUMPTION`, or `OPEN DECISION`.

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [Product Vision and Objectives](#2-product-vision-and-objectives)
3. [Scope and Non-Scope](#3-scope-and-non-scope)
4. [Stakeholders and User Personas](#4-stakeholders-and-user-personas)
5. [User Roles and Permissions](#5-user-roles-and-permissions)
6. [Business Requirements](#6-business-requirements)
7. [Functional Requirements](#7-functional-requirements)
8. [Non-Functional Requirements](#8-non-functional-requirements)
9. [Complete Module Specifications](#9-complete-module-specifications)
10. [Dashboard and User Interface Requirements](#10-dashboard-and-user-interface-requirements)
11. [Navigation and Screen Specifications](#11-navigation-and-screen-specifications)
12. [Frontend Architecture Requirements](#12-frontend-architecture-requirements)
13. [Backend Architecture Requirements](#13-backend-architecture-requirements)
14. [Database Requirements](#14-database-requirements)
15. [Telegram Integration](#15-telegram-integration)
16. [YouTube Integration](#16-youtube-integration)
17. [Video Management and Processing](#17-video-management-and-processing)
18. [Public Video Distribution](#18-public-video-distribution)
19. [URL Processing Engine](#19-url-processing-engine)
20. [Monetization Provider Integration](#20-monetization-provider-integration)
21. [Earnings and Analytics](#21-earnings-and-analytics)
22. [Partner Management](#22-partner-management)
23. [Admin and System Management](#23-admin-and-system-management)
24. [Security and Privacy](#24-security-and-privacy)
25. [Error Handling and Recovery](#25-error-handling-and-recovery)
26. [Background Workers and Automation](#26-background-workers-and-automation)
27. [API Specifications](#27-api-specifications)
28. [Termux Deployment](#28-termux-deployment)
29. [GitHub and MIT Open-Source Requirements](#29-github-and-mit-open-source-requirements)
30. [Testing Requirements](#30-testing-requirements)
31. [Acceptance Criteria](#31-acceptance-criteria)
32. [Risks and Mitigation](#32-risks-and-mitigation)
33. [Performance and Scalability](#33-performance-and-scalability)
34. [Future Roadmap](#34-future-roadmap)
35. [Assumptions and Constraints](#35-assumptions-and-constraints)
36. [Open Decisions](#36-open-decisions)
37. [Requirement Traceability Matrix](#37-requirement-traceability-matrix)

---

## 1. Executive Summary

This platform is an open-source, self-hosted **Video Management and Link Monetization Platform** engineered to run natively on Android via **Termux** without requiring Docker or external VPS hosting (`CONFIRMED`). It combines:

1. **Separated Runtime Architecture**: A browser-based Admin Dashboard (**Frontend**, default port `3000`) communicating via REST APIs with a local **Backend** service (default port `4000`), paired with a local **Background Worker**, local **SQLite database**, and local **video/media storage** on the same Android device (`CONFIRMED`).
2. **YouTube Private Archive Pipeline**: OAuth 2.0 + YouTube Data API v3 resumable uploads strictly locked to `privacyStatus: "private"` with post-upload verification (`CONFIRMED`).
3. **4-Partner Private Telegram Group Automation**: Whitelist-enforced ingestion from exactly four authorized partners in one private Telegram group (`CONFIRMED`). Authorized URLs from YouTube, Facebook, Instagram, TikTok, Telegram, direct video links, and other websites are validated, deduplicated, parsed for metadata/thumbnails (with partner caption fallback), converted into monetized short links via a configurable provider API, and published automatically to a **Telegram Main Channel** (`CONFIRMED`).
4. **Independent Public Telegram Video Distribution**: Ensures Main Channel users can watch published videos independently of YouTube Private uploads (`CONFIRMED`).
5. **Centralized Team Monetization Analytics**: Uses **one central monetization account** and displays **combined team earnings only** (no per-partner revenue dashboards, and no conflating raw clicks with verified earnings) (`CONFIRMED`).
6. **MIT Open-Source Readiness**: Clean configuration templates, zero committed secrets, and developer-reusable Termux setup (`CONFIRMED`).

---

## 2. Product Vision and Objectives

| Objective ID | Objective | Decision Tag |
|---|---|---|
| `OBJ-01` | Run completely self-hosted on an Android device via Termux without mandatory Docker. | `CONFIRMED` |
| `OBJ-02` | Operate Frontend (`:3000`) and Backend (`:4000`) as independent, configurable local processes. | `CONFIRMED` |
| `OBJ-03` | Enforce `privacyStatus: "private"` on 100% of YouTube uploads with post-upload verification. | `CONFIRMED` |
| `OBJ-04` | Automate URL detection, metadata extraction, link monetization, and Telegram Main Channel publishing for exactly 4 whitelisted partners. | `CONFIRMED` |
| `OBJ-05` | Deliver public Telegram video watchability independently of private YouTube archives. | `CONFIRMED` |
| `OBJ-06` | Centralize monetization under one provider account and report combined team earnings, valid views, balance, and UPI-compatible withdrawals without assuming clicks equal revenue. | `CONFIRMED` |
| `OBJ-07` | Publish reusable, cleanly documented code on GitHub under the MIT License with zero leaked credentials. | `CONFIRMED` |

---

## 3. Scope and Non-Scope

### 3.1 In-Scope
- Local Frontend dashboard process (port `3000`, configurable) and Backend API process (port `4000`, configurable) on Termux/Android.
- Background job worker for resumable YouTube uploads, URL extraction, short-link generation, and Telegram publishing.
- Local SQLite persistence and local video/thumbnail storage management.
- YouTube OAuth 2.0 + Data API v3 private-only upload & status tracking.
- Telegram Bot API integration for one Private Partner Group (4-partner whitelist) and one Public Main Channel.
- Public Telegram video distribution strategy (Hybrid: Telegram native upload + local range-streaming / short-link gateway).
- Configurable monetization provider adapter (with ShrtFly treated strictly as a candidate pending API verification).
- Combined team earnings analytics, balance, and withdrawal/UPI tracking.
- Complete 15-module Admin Dashboard with security, audit logs, monitoring, and backup/restore.

### 3.2 Explicit Non-Scope
- Public or Unlisted YouTube uploads (`CONFIRMED` exclusion).
- Individual partner revenue dashboards, per-partner payout splits, or individual wallet balances (`CONFIRMED` exclusion).
- Mandatory Docker containers on Termux (`CONFIRMED` exclusion).
- Multi-tenant SaaS hosting for external unrelated customers (`PROPOSED` exclusion — single-team self-hosted deployment).
- Bypassing third-party CAPTCHAs, DRM, paywalls, or anti-bot protections (`CONFIRMED` exclusion).
- Fabricated/simulated metrics, mock earnings, or unverified third-party API claims (`CONFIRMED` exclusion).

---

## 4. Stakeholders and User Personas

| Persona | Description | Primary Goals | Access Channel |
|---|---|---|---|
| **Platform Admin / Team Owner** | Controls the Android/Termux host, API credentials, OAuth tokens, whitelist, monetization provider, and Main Channel. | Monitor system health, manage videos/uploads, review combined earnings & withdrawals, manage 4 partners. | Browser Admin Dashboard (`http://localhost:3000` or authorized tunnel) |
| **Authorized Partner (1–4)** | One of four trusted team members in the Private Partner Telegram Group. | Drop video URLs + optional captions into the private group and have them automatically monetized and published. | Private Telegram Group (no Admin Dashboard access required) |
| **Telegram Main Channel Viewer** | Public subscriber in the Telegram Main Channel. | Discover posts, click monetized links, and watch videos smoothly on mobile. | Public Telegram Main Channel |
| **Open-Source Developer** | External developer cloning the MIT-licensed repository. | Install in Termux or Linux cleanly, configure `.env`, and reuse/extend providers. | GitHub Repository + `README.md` |

---

## 5. User Roles and Permissions

| Capability | Platform Admin | Authorized Partner (4 Whitelist) | Unauthorized Telegram User | Public Channel Viewer |
|---|---|---|---|---|
| Access Admin Dashboard | Full (`CONFIRMED`) | Denied | Denied | Denied |
| Manage YouTube OAuth & Upload Videos | Full (`CONFIRMED`) | Denied | Denied | Denied |
| Configure Monetization API & Withdrawals | Full (`CONFIRMED`) | Denied | Denied | Denied |
| Manage 4-Partner Whitelist | Full (`CONFIRMED`) | Denied | Denied | Denied |
| Submit URLs in Private Partner Group | Allowed (if added) | Allowed (`CONFIRMED`) | Rejected + Logged (`CONFIRMED`) | N/A |
| View Combined Team Earnings | Full (`CONFIRMED`) | Denied (`CONFIRMED`) | Denied | Denied |
| View Individual Partner Earnings | **Non-existent** (`CONFIRMED`) | **Non-existent** (`CONFIRMED`) | Denied | Denied |
| Watch Public Main Channel Videos | Allowed | Allowed | Allowed | Allowed (`CONFIRMED`) |

---

## 6. Business Requirements

| ID | Name | Description | Decision Tag |
|---|---|---|---|
| `BR-001` | Central Monetization Account | All monetized links must be generated under a single owner-configured monetization account. | `CONFIRMED` |
| `BR-002` | Combined Team Earnings Only | Analytics and financial summaries must show combined team totals only; individual partner earnings views must not exist. | `CONFIRMED` |
| `BR-003` | Private-Only YouTube Archive | Every video uploaded to YouTube must serve strictly as a private archive (`privacyStatus: "private"`). | `CONFIRMED` |
| `BR-004` | Independent Public Playback | Main Channel subscribers must be able to watch videos independently without relying on private YouTube URLs. | `CONFIRMED` |
| `BR-005` | Strict 4-Partner Whitelist | Automated ingestion must accept submissions exclusively from at most 4 active whitelisted Telegram user IDs in the configured private group. | `CONFIRMED` |
| `BR-006` | Honest Metrics & Revenue Distinction | Raw link clicks must never be assumed or displayed as equal to valid monetized views or confirmed earnings. | `CONFIRMED` |

---

## 7. Functional Requirements

> Every functional requirement below specifies all 13 mandatory engineering attributes.

### FR-001 — Separate Frontend & Backend Process Lifecycle (`CONFIRMED`)
- **ID:** `FR-001`
- **Name:** Independent Frontend and Backend Execution
- **Description:** Run the Browser Admin Frontend (default port `3000`) and API Backend (default port `4000`) as separate processes on the same Android Termux device with configurable ports and independent start/stop controls.
- **Priority:** Critical
- **User Role:** Platform Admin / Open-Source Developer
- **Preconditions:** Node.js and package dependencies installed in Termux; configured ports free.
- **Inputs:** `FRONTEND_PORT`, `BACKEND_PORT`, `BACKEND_URL` environment/config values.
- **Processing Logic:** Backend binds to configured host/port and exposes `/api/*` health & domain endpoints; Frontend serves dashboard assets on its own port and proxies/calls Backend API URL.
- **Expected Outputs:** Both processes start independently, report health status, and shut down gracefully on `SIGINT`/`SIGTERM`.
- **Failure Scenarios:** Port conflict (`EADDRINUSE`), Backend unreachable from Frontend (Frontend displays explicit connection recovery banner).
- **Security Considerations:** Default bind `127.0.0.1`; CORS restricted to configured Frontend origin; optional auth required if exposed remotely.
- **Dependencies:** Termux Node.js runtime, configuration manager.
- **Acceptance Criteria:** Frontend starts on `:3000` and Backend on `:4000` independently; stopping Backend displays graceful offline/error banner in Frontend without crashing Frontend process.

### FR-002 — YouTube OAuth 2.0 & Private-Only Resumable Upload (`CONFIRMED`)
- **ID:** `FR-002`
- **Name:** YouTube Private Video Upload & Post-Upload Verification
- **Description:** Authenticate via Google OAuth 2.0, upload local videos using YouTube Data API v3 resumable upload protocol, track byte progress, hardcode `privacyStatus: "private"`, and verify privacy status after upload completes.
- **Priority:** Critical
- **User Role:** Platform Admin
- **Preconditions:** Valid Google OAuth Client ID/Secret and authorized refresh token; local video file exists and passes size/format validation.
- **Inputs:** Local `video_id`, title, description, tags, categoryId, chunk size.
- **Processing Logic:** Refresh access token if expired -> initiate `POST /upload/youtube/v3/videos?uploadType=resumable&part=snippet,status` with `status: { privacyStatus: "private" }` -> stream chunks updating progress % -> query `videos.list?part=status,processingDetails` -> confirm `status.privacyStatus === "private"`; if mismatch, immediately patch to `private` and flag alert.
- **Expected Outputs:** Stored `youtube_video_id`, `privacy_verified = true`, `processing_status`, upload history record.
- **Failure Scenarios:** Expired/revoked OAuth token, network interruption mid-chunk (resume via `Content-Range` offset), YouTube daily quota exceeded (`403 quotaExceeded`).
- **Security Considerations:** OAuth client secret and refresh token encrypted at rest (`AES-256-GCM`); Public/Unlisted options never rendered in UI or accepted by API.
- **Dependencies:** YouTube Data API v3, Background Worker, Encryption module (`SEC-001`).
- **Acceptance Criteria:** 100% of uploaded YouTube videos have `privacyStatus: "private"` verified post-upload; UI contains zero Public/Unlisted controls; interrupted uploads resume or retry safely.

### FR-003 — Four-Partner Private Group Whitelist Enforcement (`CONFIRMED`)
- **ID:** `FR-003`
- **Name:** Authorized 4-Partner Telegram Ingestion Gate
- **Description:** Monitor one configured private Telegram group and accept URL submissions only from up to 4 active whitelisted Telegram `user_id`s, rejecting and auditing any unauthorized sender.
- **Priority:** Critical
- **User Role:** Platform Admin (manages whitelist), Authorized Partner (submits URLs)
- **Preconditions:** Bot added to private partner group; `PRIVATE_GROUP_CHAT_ID` configured; up to 4 active partners registered.
- **Inputs:** Incoming Telegram `message` update (`chat.id`, `from.id`, `from.username`, `text`, `caption`, `entities`).
- **Processing Logic:** Verify `message.chat.id === configuredPrivateGroupId` -> lookup `from.id` in `partners` where `status = 'active'` -> if missing or inactive, reject processing, record `unauthorized_attempt` in `activity_logs`, optionally send polite rejection/admin alert; if authorized, forward to `FR-004`.
- **Expected Outputs:** Authorized messages queued for URL processing; unauthorized messages blocked and audited.
- **Failure Scenarios:** Bot removed from group, spoofed/forwarded sender without `from.id` (channel post in group), database locked.
- **Security Considerations:** Authorize strictly by immutable numeric Telegram `user_id`, never by mutable display name or `@username` alone; enforce `MAX_ACTIVE_PARTNERS = 4` constraint in DB/service layer.
- **Dependencies:** Telegram Bot API, Database (`DB-004`).
- **Acceptance Criteria:** Messages from any of the 4 active whitelisted IDs trigger processing; messages from a 5th or non-whitelisted user are rejected and logged with zero Main Channel output.

### FR-004 — Multi-Platform URL Detection, Validation & Deduplication (`CONFIRMED`)
- **ID:** `FR-004`
- **Name:** URL Detection, SSRF Validation & Duplicate Suppression
- **Description:** Detect URLs in partner messages/entities, identify platform (YouTube, Facebook, Instagram, TikTok, direct video URLs, Telegram video links, other websites), validate against SSRF rules, and prevent duplicate processing.
- **Priority:** Critical
- **User Role:** Authorized Partner (trigger), Platform Admin (review)
- **Preconditions:** Authorized message passed `FR-003`.
- **Inputs:** Raw message text, caption, Telegram `entities`/`caption_entities` (`url`, `text_link`).
- **Processing Logic:** Extract candidate URLs -> normalize scheme/host/query tracking params -> reject non-HTTP(S), localhost, private/link-local/metadata IPs (`SEC-004`) -> classify platform enum -> compute SHA-256 of canonical URL -> check `url_submissions` & `monetized_links` within deduplication policy -> if duplicate, mark `DUPLICATE_SKIPPED` and notify partner/logs.
- **Expected Outputs:** Validated, classified `url_submission` record queued for metadata extraction (`FR-005`).
- **Failure Scenarios:** Malformed URL, private IP SSRF probe, unsupported scheme (`file://`, `ftp://`), duplicate submission.
- **Security Considerations:** DNS resolution IP check before any outbound fetch to prevent DNS-rebinding SSRF (`SEC-004`).
- **Dependencies:** SSRF Validator, Database (`DB-005`).
- **Acceptance Criteria:** All 7 platform categories classify accurately; private IPs are blocked; duplicate canonical URLs are skipped and recorded.

### FR-005 — Metadata, Thumbnail Extraction & Partner Caption Fallback (`CONFIRMED`)
- **ID:** `FR-005`
- **Name:** Automated Video Metadata & Thumbnail Extraction with Fallback
- **Description:** Extract title, description, duration, and thumbnail image from validated URLs using safe metadata tools/OpenGraph headers, falling back gracefully to partner-supplied caption text when extraction is incomplete or blocked.
- **Priority:** High
- **User Role:** Authorized Partner (implicit), Platform Admin (editor)
- **Preconditions:** Validated `url_submission` from `FR-004`.
- **Inputs:** Canonical URL, partner message caption/text, optional attached Telegram photo thumbnail.
- **Processing Logic:** Attempt platform-safe metadata fetch (e.g., oEmbed / OpenGraph HTML `<meta>` with size/timeout caps, or optional `yt-dlp --dump-json --no-download` if installed) -> extract title, description, thumbnail URL -> download & validate thumbnail magic bytes locally -> if extraction fails or returns empty title, apply partner caption fallback (first line = title, remaining = description, or default template).
- **Expected Outputs:** Populated title, description, `thumbnail_local_path`, `metadata_source` (`extracted` | `partner_fallback` | `manual`).
- **Failure Scenarios:** Target site blocks metadata fetch (`403`/`429`), timeout, missing OG tags, oversized/corrupt thumbnail image.
- **Security Considerations:** Enforce strict HTTP response size cap (e.g. 2MB HTML, 5MB thumbnail), redirect limit (max 3 hops with SSRF re-check per hop), sanitize extracted text before rendering.
- **Dependencies:** `FR-004`, local storage manager.
- **Acceptance Criteria:** Valid URLs populate title/thumbnail automatically; blocked/minimal pages cleanly fall back to partner caption without failing the pipeline.

### FR-006 — Configurable Monetized Link Generation (`CONFIRMED`)
- **ID:** `FR-006`
- **Name:** Provider-Agnostic Monetized Short-Link Generation
- **Description:** Generate a monetized link for the target video/watch URL using the owner's configured central monetization provider API (with ShrtFly as an unverified candidate adapter).
- **Priority:** Critical
- **User Role:** Platform Admin (configures), Background Worker (executes)
- **Preconditions:** Active provider configured in `api_providers` with encrypted API key; target watch/video URL ready.
- **Inputs:** Target URL (public distribution URL or source URL per routing mode), provider configuration, alias/metadata.
- **Processing Logic:** Check existing active `monetized_links` for canonical target -> if absent, decrypt API key in memory -> execute provider HTTP request respecting configured rate limits -> validate JSON response & resulting HTTPS short URL -> store `monetized_link` record; on failure, enqueue retry with backoff and **halt publishing** (do not leak raw un-monetized link).
- **Expected Outputs:** Persisted `short_url`, `provider_link_id`, `provider_id`, status `ACTIVE`.
- **Failure Scenarios:** Invalid API key (`401`), provider rate limit (`429`), provider timeout/5xx, malformed response.
- **Security Considerations:** API token encrypted at rest (`AES-256-GCM`), masked in logs/UI, transmitted over HTTPS only.
- **Dependencies:** `FR-005`, `FR-007` (public video target URL if self-hosted/hybrid), `SEC-002`.
- **Acceptance Criteria:** Shortened link is generated, verified as valid URL, and persisted; provider outage pauses publishing into `RETRYING`/`FAILED` state without leaking raw URLs.

### FR-007 — Public Telegram Video Distribution & Main Channel Publishing (`CONFIRMED`)
- **ID:** `FR-007`
- **Name:** Independent Public Video Distribution & Automated Main Channel Publishing
- **Description:** Publish the formatted post (thumbnail, title, description, monetized watch link, partner attribution stored internally) to the Public Telegram Main Channel while ensuring viewers can watch the video independently of YouTube Private uploads.
- **Priority:** Critical
- **User Role:** Public Channel Viewer (consumes), Platform Admin (monitors)
- **Preconditions:** Monetized link generated (`FR-006`); Main Channel configured and Bot verified as admin with post rights.
- **Inputs:** Formatted title/description, thumbnail, `short_url`, distribution asset (`telegram_file_id` or local video stream endpoint).
- **Processing Logic:** Depending on configured distribution mode (Chapter 18): (a) upload video ≤50MB directly via Bot API `sendVideo` (preserving `telegram_file_id`) or publish thumbnail card + `short_url` pointing to public stream/landing page; respect Telegram channel rate limits -> persist `telegram_message_id` and `PUBLISHED` status + audit log.
- **Expected Outputs:** Live post in Telegram Main Channel, `telegram_posts` record linked to `partner_id` and `monetized_link_id`.
- **Failure Scenarios:** Bot lacks channel post permission (`403`), file >50MB Bot API limit, Telegram `429 Retry-After`.
- **Security Considerations:** Never expose private partner group ID, partner personal details, or YouTube private video links in Main Channel posts.
- **Dependencies:** `FR-006`, Telegram Bot API, Chapter 18 Distribution subsystem.
- **Acceptance Criteria:** Authorized submission automatically results in Main Channel publication with monetized link and watchable video flow, with internal partner attribution recorded.

### FR-008 — Combined Team Earnings, Withdrawals & Stats Synchronization (`CONFIRMED`)
- **ID:** `FR-008`
- **Name:** Centralized Earnings Sync, Balance & Withdrawal Management
- **Description:** Synchronize available statistics (clicks, valid monetized views, combined revenue, account balance, payout/withdrawal status, UPI compatibility) from the central monetization provider where supported by its API, and allow manual withdrawal logging where API payout endpoints are unavailable.
- **Priority:** High
- **User Role:** Platform Admin
- **Preconditions:** Configured central monetization provider.
- **Inputs:** Sync trigger (scheduled or manual), optional withdrawal entry (amount, UPI ID/reference, status).
- **Processing Logic:** Query provider stats/balance endpoints if declared supported by provider capabilities -> store time-stamped `link_stats_snapshots` and `earnings_summary` -> clearly label any metric unsupported by the provider API as `Not Available by Provider` -> compute combined team totals only (zero per-partner earnings breakdown).
- **Expected Outputs:** Updated combined team balance, valid views vs raw clicks comparison, withdrawal history table.
- **Failure Scenarios:** Provider lacks stats/withdrawal API (gracefully report `Manual Tracking / API Not Supported`), network timeout.
- **Security Considerations:** Mask UPI VPA details in exported logs; Admin-only route protection.
- **Dependencies:** `FR-006`, Chapter 20 Provider Adapter.
- **Acceptance Criteria:** Dashboard displays combined team earnings only; raw clicks and valid monetized views are displayed in separate fields; unsupported provider endpoints do not produce fake `0` or mock numbers.

### FR-009 — Local Video Storage, Metadata & Cleanup Management (`CONFIRMED`)
- **ID:** `FR-009`
- **Name:** Local Video Asset & Storage Quota Manager
- **Description:** Store uploaded/downloaded videos and thumbnails locally on Termux, track storage usage against free device space, and allow safe deletion/archiving with explicit confirmation.
- **Priority:** High
- **User Role:** Platform Admin
- **Preconditions:** Configured local storage root directory writable on Termux.
- **Inputs:** Video upload stream/file, retention settings, explicit delete confirmation.
- **Processing Logic:** Stream uploads to temp staging -> validate MIME/magic bytes & size -> move atomically to `videos/` -> compute real `StatFs` available space -> block new large downloads if free space drops below critical threshold.
- **Expected Outputs:** `videos` inventory with accurate byte sizes and free space gauges.
- **Failure Scenarios:** Insufficient storage (`ENOSPC`), corrupted partial upload, missing file on disk.
- **Security Considerations:** Canonical path traversal guard (`SEC-005`), confirmation required before deleting video files.
- **Dependencies:** Termux filesystem, Database (`DB-002`).
- **Acceptance Criteria:** Videos persist safely; partial uploads clean up temp files; storage breakdown reflects actual disk usage.

### FR-010 — Background Job Queue, Retry & Activity Audit (`CONFIRMED`)
- **ID:** `FR-010`
- **Name:** Durable SQLite Job Queue & Audit Logging
- **Description:** Execute long-running tasks (YouTube uploads, URL extraction, link shortening, Telegram publishing, stats sync) in a separate background worker backed by SQLite job states, retries, and immutable activity logs.
- **Priority:** Critical
- **User Role:** Platform Admin (monitors), System Worker (executes)
- **Preconditions:** SQLite database initialized (`WAL` mode).
- **Inputs:** Job type, payload JSON, max attempts, idempotency key.
- **Processing Logic:** Enqueue job as `PENDING` -> worker claims atomically (`RUNNING`) -> updates progress -> marks `COMPLETED` or schedules exponential backoff `RETRYING` until `FAILED` -> on worker restart after Termux kill, recover stale `RUNNING` jobs safely.
- **Expected Outputs:** Reliable asynchronous execution, live job table in Admin Dashboard, structured `activity_logs`.
- **Failure Scenarios:** Termux process killed mid-job, repeated external API failure.
- **Security Considerations:** Never store plaintext tokens or passwords inside `jobs.payload_json` or `activity_logs`.
- **Dependencies:** SQLite (`DB-011`, `DB-012`), Worker process.
- **Acceptance Criteria:** Killing and restarting the worker recovers interrupted jobs without duplicate Main Channel posts.

---

## 8. Non-Functional Requirements

| ID | Name | Description | Target / Constraint | Decision Tag |
|---|---|---|---|---|
| `NFR-001` | Termux Native Portability | Must run natively on Android Termux (ARM64/x86_64) using Node.js/SQLite without requiring Docker or root. | Zero Docker dependency | `CONFIRMED` |
| `NFR-002` | Process Separation | Frontend (`3000`) and Backend (`4000`) must run as independent OS processes with configurable ports. | 2+ decoupled processes | `CONFIRMED` |
| `NFR-003` | Dashboard Responsiveness | Admin Dashboard UI interactions must respond smoothly on Android Chrome/mobile viewports (`>=360px`) and desktop (`>=1280px`). | API P95 < 300ms locally | `PROPOSED` |
| `NFR-004` | Low Memory Footprint | Idle Backend + Worker + Frontend processes should stay lightweight for mid-range Android devices. | < 300 MB combined RAM target | `ASSUMPTION` |
| `NFR-005` | Crash & Restart Resilience | Process termination by Android battery optimization must not corrupt SQLite data or lose queued jobs. | SQLite WAL + atomic writes | `CONFIRMED` |
| `NFR-006` | Offline Tolerance | Local dashboard, video inventory, historical analytics, and settings must remain accessible offline; external APIs fail gracefully. | Clear offline indicators | `CONFIRMED` |
| `NFR-007` | UI Design & Accessibility | Premium Light Glassmorphism, `Inter` typography, English primary UI, WCAG AA contrast (`>= 4.5:1`), `>=44px` touch targets. | Consistent design tokens | `CONFIRMED` |
| `NFR-008` | Maintainability & Extensibility | Provider adapters (monetization, extractors) must follow clean TypeScript interfaces for MIT contributors. | Modular adapter pattern | `CONFIRMED` |
| `NFR-009` | Zero Fake Data Integrity | Unavailable OS metrics (e.g., Android restricted `/proc/stat`) or unsupported provider stats must show `Not Available`. | Zero simulated metrics | `CONFIRMED` |
| `NFR-010` | Secret Hygiene | Zero secrets, tokens, `.env`, or local DB files committed to Git/GitHub. | Strict `.gitignore` + `.env.example` | `CONFIRMED` |

*(Each `NFR-*` shares standard verification via automated tests, Termux profiling, and security audits before release.)*


---

## 9. Complete Module Specifications

All 15 Admin Dashboard modules required by the platform are specified below (`CONFIRMED`).

| # | Module | Purpose | Key Behavior & Controls | Inputs | Outputs | Validations & Dependencies |
|---|---|---|---|---|---|---|
| 1 | **Overview Dashboard** | Operational command center | Combined team earnings summary, active job counts, YouTube/Telegram/Provider health, real CPU/RAM/Disk metrics (no per-partner earnings). | Live polling interval | Status cards, alerts, recent activity | Depends on System Monitoring, Earnings, Jobs. |
| 2 | **Video Manager** | Local video inventory & staging | Upload local videos, inspect metadata/thumbnails, trigger YouTube Private upload or Telegram distribution, delete with confirmation. | Multipart video file, title, description | Video record, disk footprint, playback preview | MIME/magic-byte validation, storage check, path guard. |
| 3 | **YouTube Manager** | OAuth 2.0 & Private-only uploads | Connect/disconnect Google OAuth, queue resumable upload, monitor % progress, verify `privacyStatus: "private"`, retry failed uploads. | OAuth code, video ID, snippet metadata | `youtube_video_id`, verified `private` badge | Hardcoded `privacyStatus: "private"`, no Public/Unlisted controls. |
| 4 | **Telegram Manager** | Bot, Private Group & Main Channel ops | Configure Bot Token, Private Partner Group ID, Main Channel ID; verify bot admin rights; start/pause polling; inspect published Main Channel posts. | Bot token, chat IDs, post template | Connection status, published post log | Bot token regex, `getChat`/`getChatMember` check. |
| 5 | **Partner Management** | 4-Partner whitelist control | Register, edit label, activate/deactivate, or replace up to 4 active authorized Telegram user IDs; view submission counts & unauthorized attempts. | Telegram `user_id`, label, status | Whitelist state (`N / 4` active), attribution metrics | `MAX_ACTIVE_PARTNERS = 4`, integer `user_id`, zero revenue split views. |
| 6 | **URL Processing** | Partner link ingestion & parser queue | View detected URLs, platform classification, extracted metadata/thumbnails, caption fallbacks, duplicate skips; manually submit/reprocess URL. | URL string, partner ID, fallback caption | `url_submission`, extracted metadata, job ID | SSRF check, URL syntax, SHA-256 duplicate check. |
| 7 | **Monetized Links** | Central short-link registry | Search/filter generated short links, copy URL, view raw clicks vs valid monetized views per link, refresh stats, deactivate link. | Filter query, provider sync | `short_url`, click & valid-view snapshots | Requires active monetization provider (`FR-006`). |
| 8 | **Earnings Analytics** | Combined team revenue overview | Show central account balance, total combined team revenue, valid views vs raw clicks chart, daily/weekly trends. | Date range filter | Combined totals & time-series | **No per-partner earnings breakdown** (`BR-002`); honest `Not Available` if provider lacks API. |
| 9 | **Withdrawal Management** | Payout & UPI tracking | Sync provider payouts (if API supported) or log withdrawal requests (amount, UPI ID/reference, status: `PENDING`/`PAID`/`REJECTED`). | Amount, UPI VPA, notes | Withdrawal ledger, payout status | Positive amount <= balance, valid UPI format (`name@bank`). |
| 10 | **API Provider Settings** | Configurable monetization & extractor adapters | Configure central provider (Candidate: ShrtFly, or custom REST provider), API key, endpoint template, JSON mapping, rate limit, Dry-Run mode, Test button. | Provider URL, API key, method, JSON path | Encrypted credential, test latency/result | HTTPS-only URL, encrypted key storage (`SEC-002`). |
| 11 | **System Monitoring** | Real Termux/Android host health | Display real CPU (or `Not Available`), RAM, disk space (`StatFs`), Backend/Frontend/Worker status & uptimes. | Refresh / interval | Live OS & process metrics | Zero fabricated values (`NFR-009`). |
| 12 | **Background Jobs** | Worker queue & retry control | Filter jobs by state (`PENDING`, `RUNNING`, `RETRYING`, `COMPLETED`, `FAILED`), inspect error stack, Retry or Cancel job. | Job filter, job action | Updated job state | Idempotency key guard against duplicate publishing. |
| 13 | **Activity Logs** | Security & operational audit trail | Searchable immutable log of partner submissions, unauthorized rejections, YouTube privacy checks, Telegram posts, settings edits; export logs. | Category/severity/search filter | Filtered audit rows, `.log`/`.json` export | Sensitive tokens masked (`SEC-009`). |
| 14 | **Security Settings** | Auth, encryption, SSRF & backups | Configure Admin password/PIN, rotate encryption key warning, toggle strict SSRF, review permissions, trigger/verify encrypted DB backups. | Credentials, security flags, backup scope | Session policy, verified backup archive | Confirmation required for restore/reset (`SEC-010`). |
| 15 | **General Settings** | Ports, storage paths & UI preferences | Configure Frontend/Backend URLs/ports, storage paths, retention limits, Light Glassmorphism accents, animations, Saved vs Applied state. | Settings JSON patch | Persisted validated config | Port range `1024–65535`, path validation. |

---

## 10. Dashboard and User Interface Requirements

| ID | Requirement | Specification | Decision Tag |
|---|---|---|---|
| `UI-001` | Visual Direction & Typography | Premium Light Glassmorphism using `Inter` font, frosted translucent cards (`backdrop-filter: blur`), high-contrast dark slate text (`>= 4.5:1`), and clean responsive grids. | `CONFIRMED` |
| `UI-002` | Responsive Breakpoints | Mobile Android browsers (`>= 360px` width, 2-column compact metric cards, slide-out Sidebar drawer) and Desktop browsers (`>= 1080px` width, persistent sticky Sidebar + 4-column overview grid). | `CONFIRMED` |
| `UI-003` | Standardized Screen States | Every data-driven module must explicitly implement: **Default**, **Loading** (skeleton/spinner), **Empty** (clear guidance + primary CTA), **Success** (toast/status), **Warning**, **Error** (actionable retry/logs button), and **Offline** states. | `CONFIRMED` |
| `UI-004` | Tables, Search & Filters | Inventory screens (`Videos`, `URL Processing`, `Monetized Links`, `Withdrawals`, `Jobs`, `Activity Logs`) must support keyword search, status filters, sorting, and horizontal scroll safety on mobile without clipping buttons. | `CONFIRMED` |
| `UI-005` | Destructive Confirmation Gates | Deleting videos, removing partners, resetting settings, restoring backups, disconnecting OAuth/Telegram, or cancelling active jobs must require an explicit confirmation modal naming the target. | `CONFIRMED` |
| `UI-006` | Combined Earnings Guardrail | Earnings UI must display **Combined Team Earnings** only and explicitly display `Raw Clicks` separately from `Valid Monetized Views` (`BR-002`, `BR-006`). | `CONFIRMED` |
| `UI-007` | YouTube Privacy Guardrail | YouTube upload modal/form must display `Privacy: Private (Enforced)` as a locked read-only badge and must never render Public or Unlisted dropdown options (`BR-003`). | `CONFIRMED` |
| `UI-008` | Zero Decorative Controls | Every visible button, switch, or link must map to an implemented backend capability or display an explicit `Not Supported / Configure Provider` notice. | `CONFIRMED` |

---

## 11. Navigation and Screen Specifications

### 11.1 Navigation Structure & Routes (`PROPOSED`)
- **Primary Header**: Logo, Product Title, Active Screen Breadcrumb, Notification Center Bell (live job/error/warning alerts), Backend Connection Indicator, Admin Session Logout.
- **Sidebar Navigation** (grouped cleanly for all 15 modules):
  - **Core**: Overview Dashboard (`/overview`), Video Manager (`/videos`), YouTube Manager (`/youtube`), Telegram Manager (`/telegram`)
  - **Automation & Team**: Partner Management (`/partners`), URL Processing (`/urls`), Monetized Links (`/links`)
  - **Finance**: Earnings Analytics (`/earnings`), Withdrawal Management (`/withdrawals`)
  - **Operations & System**: Background Jobs (`/jobs`), System Monitoring (`/monitoring`), Activity Logs (`/logs`)
  - **Configuration**: API Provider Settings (`/settings/providers`), Security Settings (`/settings/security`), General Settings (`/settings/general`)

### 11.2 Action & Modal Behavior Rules
- **Saved vs. Applied Indicator**: Port/network/provider changes distinguish between `Saved` and `Applied` where restart/reload is required.
- **Navigation Integrity**: Browser/Android Back button navigates predictably across routes (`popstate`) without losing unsaved modal warnings.

---

## 12. Frontend Architecture Requirements

- **Runtime Separation**: Runs as an independent process (default port `3000`, configurable via `FRONTEND_PORT`) serving a React + TypeScript Single-Page Application (`CONFIRMED`).
- **API Communication**: Communicates exclusively with Backend (`VITE_API_BASE_URL` / configured Backend port `4000`) via a typed REST client using `credentials: 'include'` for session cookies (`CONFIRMED`).
- **Offline Assets**: Bundles `Inter` font locally (`@fontsource/inter`) so typography renders crisply without external CDN reliance (`CONFIRMED`).
- **Secret Isolation**: Frontend must **never** receive raw Google OAuth client secrets, YouTube refresh tokens, Telegram bot tokens, or monetization API keys in API responses or localStorage (`CONFIRMED`).

---

## 13. Backend Architecture Requirements

- **Runtime Separation**: Runs as an independent Node.js/TypeScript HTTP API process (default port `4000`, configurable via `BACKEND_PORT`) on the same Android Termux device (`CONFIRMED`).
- **Layered Design**:
  1. **HTTP Router & Middleware**: Auth guard, rate limiter, Zod/schema validation, CORS restricted to Frontend origin, structured error serializer.
  2. **Domain Services**: `VideoService`, `YouTubeService`, `TelegramService`, `PartnerService`, `UrlProcessorService`, `MonetizationService`, `AnalyticsService`, `WithdrawalService`, `BackupService`, `SystemMonitorService`.
  3. **Security & Crypto Layer**: `AES-256-GCM` credential encryption, `scrypt` password/session hashing, SSRF IP validator, canonical path resolver.
  4. **Persistence & Queue Layer**: SQLite (`WAL` mode) repository + atomic local file storage manager.
- **Streaming Support**: Supports HTTP `206 Partial Content` (`Range` header) streaming for locally hosted public videos if Self-Hosted or Hybrid distribution is active (`PROPOSED`).

---

## 14. Database Requirements

> Conceptual SQLite schema (`WAL` mode, `PRAGMA foreign_keys = ON`).

### 14.1 Core Conceptual Entities (`DB-001`..`DB-013`)

| ID | Entity | Required Fields & Constraints | Indexes | Retention Policy |
|---|---|---|---|---|
| `DB-001` | `admin_sessions` | `id` (PK), `token_hash` (UNIQUE), `expires_at`, `created_at`, `ip_addr` | `idx_sessions_token`, `idx_sessions_exp` | Purge expired sessions daily. |
| `DB-002` | `videos` | `id` (PK), `title`, `description`, `file_rel_path` (UNIQUE), `thumbnail_rel_path`, `mime_type`, `size_bytes`, `duration_sec`, `sha256`, `source_type` (`upload`\|`extracted`), `created_at`, `updated_at` | `idx_videos_sha256`, `idx_videos_created` | Retained until explicit Admin delete. |
| `DB-003` | `youtube_uploads` | `id` (PK), `video_id` (FK → `videos.id`), `youtube_video_id`, `privacy_status` (CHECK `= 'private'`), `privacy_verified` (BOOL), `upload_status` (`PENDING`\|`UPLOADING`\|`PROCESSING`\|`COMPLETED`\|`FAILED`), `bytes_uploaded`, `total_bytes`, `resumable_session_uri`, `error_message`, `created_at`, `updated_at` | `idx_yt_video`, `idx_yt_status` | Retained permanently for upload audit. |
| `DB-004` | `partners` | `id` (PK), `telegram_user_id` (UNIQUE INTEGER), `telegram_username`, `display_name`, `status` (`active`\|`inactive`), `submission_count`, `created_at`, `updated_at` | `idx_partners_tg_id`, `idx_partners_status` | Service enforces max 4 `active` rows. |
| `DB-005` | `url_submissions` | `id` (PK), `partner_id` (FK → `partners.id`), `telegram_message_id`, `raw_url`, `canonical_url`, `url_sha256`, `platform` (ENUM), `extracted_title`, `extracted_desc`, `fallback_caption`, `thumbnail_rel_path`, `status` (`RECEIVED`\|`VALIDATED`\|`DUPLICATE_SKIPPED`\|`FAILED`\|`COMPLETED`), `error_code`, `created_at` | `idx_url_sha256`, `idx_url_partner`, `idx_url_status` | Retained 1 year (configurable). |
| `DB-006` | `api_providers` | `id` (PK), `name`, `provider_type` (`shrtfly_candidate`\|`custom_rest`), `base_url`, `auth_mode`, `encrypted_credentials`, `config_json`, `is_active` (BOOL), `rate_limit_rpm`, `last_verified_at`, `created_at` | `idx_provider_active` | Retained until deleted. |
| `DB-007` | `monetized_links` | `id` (PK), `provider_id` (FK → `api_providers.id`), `submission_id` (FK → `url_submissions.id`), `target_url`, `short_url` (UNIQUE), `provider_link_id`, `status` (`ACTIVE`\|`DISABLED`\|`ERROR`), `created_at` | `idx_mlinks_short`, `idx_mlinks_sub` | Retained permanently for link stats. |
| `DB-008` | `telegram_posts` | `id` (PK), `submission_id` (FK → `url_submissions.id`), `monetized_link_id` (FK → `monetized_links.id`), `video_id` (nullable FK), `channel_id`, `telegram_message_id`, `telegram_file_id`, `distribution_mode`, `publish_status` (`QUEUED`\|`PUBLISHED`\|`FAILED`), `published_at` | `idx_tg_posts_status`, `idx_tg_posts_pub` | Retained permanently. |
| `DB-009` | `link_stats_snapshots` | `id` (PK), `monetized_link_id` (FK → `monetized_links.id`), `raw_clicks`, `valid_monetized_views`, `reported_revenue_usd`, `data_availability` (`verified`\|`unavailable`), `captured_at` | `idx_stats_link_time` | Roll up older than 90 days (`PROPOSED`). |
| `DB-010` | `withdrawals` | `id` (PK), `provider_id` (FK → `api_providers.id`), `amount`, `currency`, `payout_method` (`UPI`\|`OTHER`), `upi_id_masked`, `external_ref`, `status` (`PENDING`\|`PROCESSING`\|`PAID`\|`REJECTED`), `requested_at`, `updated_at` | `idx_withdrawals_status` | Retained permanently for financial audit. |
| `DB-011` | `background_jobs` | `id` (PK), `job_type`, `idempotency_key` (UNIQUE), `payload_json`, `state` (`PENDING`\|`RUNNING`\|`RETRYING`\|`COMPLETED`\|`FAILED`\|`CANCELLED`), `attempts`, `max_attempts`, `next_run_at`, `progress_percent`, `error_message`, `created_at`, `updated_at` | `idx_jobs_state_next` | Purge `COMPLETED` jobs > 30 days. |
| `DB-012` | `activity_logs` | `id` (PK AUTOINCREMENT), `category`, `severity` (`INFO`\|`WARN`\|`ERROR`\|`SECURITY`), `actor_type`, `actor_id`, `action`, `target`, `outcome`, `details_json`, `created_at` | `idx_logs_cat_time`, `idx_logs_sev` | Retain >= 90 days; rotate exportable archives. |
| `DB-013` | `system_settings` | `key` (PK), `value_json`, `is_sensitive` (BOOL), `updated_at` | PK | Permanent. |

---

## 15. Telegram Integration

### 15.1 Architecture & Connection Modes
- **Bot API Client**: Connects to `https://api.telegram.org/bot<TOKEN>/...` (or optional self-hosted `telegram-bot-api` local server if configured for >50MB files).
- **Termux Polling vs Webhook**:
  - **Default (`CONFIRMED`)**: Long-polling (`getUpdates` with `allowed_updates: ["message"]`) works cleanly inside Termux behind mobile CGNAT/Wi-Fi without requiring a public domain or open inbound firewall ports.
  - **Optional (`PROPOSED`)**: Webhook mode with `X-Telegram-Bot-Api-Secret-Token` validation when a reverse-proxy/tunnel domain is configured.

### 15.2 Private Partner Group vs Main Channel
- **Private Partner Group**: Bot must be a member (with privacy mode disabled via `@BotFather` `/setprivacy → Disable` or promoted to Admin so it receives all group messages). Only messages where `chat.id === PRIVATE_GROUP_CHAT_ID` and `from.id` is in the 4-user whitelist are processed; all others are rejected and audited (`FR-003`).
- **Public Main Channel**: Bot must be an **Administrator** with `can_post_messages = true`. Pre-flight `getChatMember` check validates permissions before publishing (`FR-007`).

### 15.3 Telegram Bot API Limits & Constraints
- Standard cloud Bot API `sendVideo` upload cap: **50 MB** (`CONFIRMED` platform limit).
- Standard cloud Bot API `getFile` download cap: **20 MB** (`CONFIRMED` platform limit).
- Channel rate limits: throttle outbound channel messages (minimum `2000ms` spacing) and honor HTTP `429` `parameters.retry_after` strictly.

---

## 16. YouTube Integration

### 16.1 OAuth 2.0 & Token Lifecycle (`CONFIRMED`)
- Uses Google OAuth 2.0 Authorization Code flow (`https://accounts.google.com/o/oauth2/v2/auth`) requesting narrowest upload/read scope (`https://www.googleapis.com/auth/youtube.upload` and `https://www.googleapis.com/auth/youtube.readonly` for post-upload verification).
- Refresh token and client credentials are encrypted at rest with `AES-256-GCM` (`SEC-001`).

### 16.2 Resumable Private-Only Upload Pipeline (`CONFIRMED`)
1. Initiate resumable session (`POST https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status`) with payload explicitly locked to:
   ```json
   {
     "snippet": { "title": "...", "description": "...", "tags": ["..."], "categoryId": "22" },
     "status": { "privacyStatus": "private" }
   }
   ```
2. Stream file chunks (e.g., `2 MB`–`4 MB` chunks tuned for Termux RAM stability) updating `youtube_uploads.bytes_uploaded` and `progress_percent`.
3. On transient socket/5xx drop, query session `Upload URI` with `Content-Range: bytes */<total>` and resume from the last acknowledged byte offset.
4. **Mandatory Post-Upload Privacy Verification**: Call `videos.list?part=status,processingDetails&id=<youtube_video_id>` and assert `status.privacyStatus === "private"`. If any discrepancy is detected, immediately invoke `videos.update` to force `private` and raise a `CRITICAL` security alert.
5. **UI Restriction**: No `public` or `unlisted` option may exist anywhere in UI forms, state models, or REST DTOs.

### 16.3 Quota & API Caveats
- Default YouTube Data API v3 project quota is **10,000 units/day**; a single `videos.insert` costs **1,600 units** (~6 uploads/day on default quota unless quota increase is granted by Google) (`ASSUMPTION` / operational constraint). The system must surface `quotaExceeded` clearly and pause queued uploads until quota resets.

---

## 17. Video Management and Processing

- **Local Storage Structure**: Videos stored in `<DATA_DIR>/videos/` and thumbnails in `<DATA_DIR>/thumbnails/`, using UUID filenames to prevent collisions or path injection (`FR-009`).
- **Format & Size Validation**: Verify magic bytes (`mp4`, `mkv`, `webm`, `mov`) and enforce configurable max file size.
- **Optional Media Inspection (`ffprobe` / `ffmpeg`)**: If `ffmpeg` is installed in Termux (`pkg install ffmpeg`), extract exact duration, resolution, codec, and fallback thumbnail frame at `00:00:02`. If `ffmpeg` is absent, gracefully fall back to file size/MIME inspection and mark duration as `Not Available` (`NFR-009`).
- **Retention & Cleanup**: Admin can configure auto-cleanup of *staging/temp* files while never auto-deleting archived videos without explicit confirmation/policy.

---

## 18. Public Video Distribution

> **Core Requirement (§5):** Telegram Main Channel users must be able to watch published videos **independently** of YouTube Private uploads.

### 18.1 Distribution Options Analysis

| Option | How It Works | Pros | Cons / Limitations |
|---|---|---|---|
| **A. Telegram Native Video Upload** | Worker uploads video directly to Main Channel via Bot API `sendVideo` (alongside caption + monetized short link). | Instant native Telegram mobile playback; zero Termux outbound streaming bandwidth once uploaded; works 24/7 even if phone sleeps. | Cloud Bot API hard limit of **50 MB** per video (unless running a local `telegram-bot-api` C++ server for up to 2 GB). |
| **B. Self-Hosted Video Streaming** | Backend (`:4000`) serves HTTP `206 Partial Content` range streams behind a public tunnel/domain; monetized short link redirects viewers to the watch page. | Supports >50 MB files; directly pairs watch page with monetized short link. | Requires Termux + public tunnel online 24/7 during playback; consumes mobile upload bandwidth & battery; Termux network drops interrupt viewers. |
| **C. Hybrid Distribution *(RECOMMENDED)*** | Combines A + B + Link Card Gateway: **1)** Videos `<= 50 MB` can publish natively via Telegram `sendVideo` (preview/clip or full video) + monetized action button/link; **2)** Videos `> 50 MB` or external-platform URLs publish a rich **Thumbnail + Title + Description + Monetized Watch Link** (pointing either to the verified external source or optional self-hosted Range stream when Termux tunnel is active). | Respects Telegram 50 MB Bot API limit natively; avoids Termux bandwidth bottleneck for large files; preserves YouTube `private`-only rule 100%. | Self-hosted watch mode for >50 MB local files requires an active public tunnel while viewers stream. |

### 18.2 Recommended Architecture (`PROPOSED` — awaiting `OD-03` confirmation)
Adopt **Option C (Hybrid Distribution)**:
1. YouTube uploads remain strictly `privacyStatus: "private"` as the team's private archive.
2. For Main Channel public distribution:
   - If the asset is a **local video <= 50 MB** (or short preview clip): publish via **Telegram Native `sendVideo`** paired with caption and monetized link.
   - If the asset is **> 50 MB** or a **partner-submitted external URL**: publish a rich **Thumbnail Photo + Title + Description + Monetized Short Link** (routing either to the external source URL or, when enabled by Admin with an active tunnel, the self-hosted HTTP Range player).


---

## 19. URL Processing Engine

### 19.1 Processing Pipeline (100% Automatic for Authorized Whitelisted Partners)
1. **URL Detection**: Scans `message.text`, `message.caption`, and Telegram `entities`/`caption_entities` (`url` and `text_link`) extracting all HTTP(S) URLs.
2. **Platform Classification (`CONFIRMED`)**:
   - `youtube` (`youtube.com`, `youtu.be`, `shorts`)
   - `facebook` (`facebook.com`, `fb.watch`)
   - `instagram` (`instagram.com/reel`, `/p/`, `/tv/`)
   - `tiktok` (`tiktok.com`, `vm.tiktok.com`)
   - `telegram` (`t.me/...`, `telegram.me/...`)
   - `direct_video` (URL path ending `.mp4`, `.mkv`, `.webm`, `.mov`, `.m3u8` or `video/*` `HEAD` content-type)
   - `website_other` (all other validated HTTP/HTTPS URLs)
3. **SSRF & Syntax Validation (`SEC-004`)**: Rejects non-HTTP(S) schemes, credentials-in-URL (`user:pass@host`), localhost, IPv4/IPv6 private/loopback/link-local/cloud-metadata addresses before and after DNS resolution.
4. **Canonicalization & Deduplication**: Strips benign tracking parameters (`utm_*`, `fbclid`, `igshid`), computes `url_sha256`, and checks `url_submissions` to prevent duplicate Main Channel posts.
5. **Metadata & Thumbnail Extraction**: Fetches oEmbed / OpenGraph `<meta>` tags (or optional `yt-dlp --dump-json --no-download`), downloads and validates thumbnail image locally.
6. **Partner Caption Fallback (`CONFIRMED`)**: Whenever title or description cannot be extracted (e.g., login-walled Instagram/Facebook link or minimal page), automatically uses the partner's Telegram message text/caption (first non-URL line as Title, remaining lines as Description; if absent, applies configurable safe fallback title such as `New Video Submission — <Platform>`).
7. **Monetization & Publishing Handoff**: Passes canonical target URL + metadata + thumbnail to `FR-006` (Monetizer) and `FR-007` (Main Channel Publisher).

---

## 20. Monetization Provider Integration

### 20.1 Provider Abstraction & ShrtFly Candidate Policy (`CONFIRMED`)
- The system implements a **Provider Adapter Interface** (`MonetizationProviderAdapter`) configured through **API Provider Settings**.
- **ShrtFly Status (`OD-01` Verified Scope)**: ShrtFly's public developer API (`GET https://shrtfly.com/api?api=<KEY>&url=<ENCODED_URL>&type=1&format=json`) officially supports **automated link generation** (`{"status":"success","shortenedUrl":"..."}`). However, its public developer documentation does **not** expose REST endpoints for pulling account balance, per-link valid monetized views, or triggering automated UPI payouts (UPI payouts starting at $1 minimum are requested on ShrtFly's Publisher Dashboard). Therefore, the adapter supports automated ShrtFly shortening out of the box while keeping stats/balance/withdrawal API sync optional and falling back to explicit `Not Available by Provider` + manual Admin ledger tracking.

### 20.2 Configurable Provider Capabilities & Contract

| Capability | Configuration / Behavior | If Unsupported by Provider API |
|---|---|---|
| **API Authentication** | Supports query param (`?api=<KEY>`), header (`Authorization: Bearer <KEY>` / `X-API-Key`), or POST body token, encrypted via `AES-256-GCM`. | Reject activation until valid auth scheme configured. |
| **Link Generation** | Configurable HTTP method (`GET`/`POST`), URL param name, optional alias, and JSON response key path (e.g. `shortenedUrl`). | Hold post in `RETRYING`/`FAILED` queue; never leak raw URL. |
| **Click Statistics** | Periodic sync of raw clicks per `provider_link_id` into `link_stats_snapshots`. | Mark `Raw Clicks: Not Available by Provider`. |
| **Valid Monetized Views** | Separate field (`valid_monetized_views`) distinct from raw clicks; never auto-computed by multiplying clicks. | Mark `Valid Views: Not Available by Provider`. |
| **Revenue Reporting & Balance** | Combined central account earnings & available balance synced from provider reporting endpoint. | Mark `API Sync Unavailable`; display manual balance entry notice. |
| **Withdrawals & UPI Compatibility** | Sync payout status & withdrawal history (`PENDING`/`PROCESSING`/`PAID`/`REJECTED`) or record manual UPI withdrawal requests (`name@bank` VPA). | Enable local withdrawal ledger tracking with manual status updates. |
| **Rate Limits & Recovery** | Token-bucket throttling (`rate_limit_rpm`), HTTP `429` `Retry-After` respect, circuit breaker on consecutive 5xx errors. | Pause outbound shortening cleanly and raise Admin alert. |

---

## 21. Earnings and Analytics

- **Single Central Account (`BR-001`)**: All shortened links belong exclusively to the owner's central monetization provider account.
- **Combined Team Earnings Only (`BR-002`)**:
  - **Allowed**: Total combined balance, total combined revenue, combined daily/monthly view & revenue trends, per-link aggregate performance, and team submission volume.
  - **Explicitly Forbidden**: Individual partner revenue tabs, estimated per-partner payouts, or revenue-split calculators.
- **Anti-Assumption Rule (`BR-006`)**: Dashboard cards and tables must clearly separate:
  1. `Raw Clicks`
  2. `Valid Monetized Views`
  3. `Confirmed Combined Revenue`
  If the configured provider does not return `Valid Monetized Views`, that metric displays `Not Available` rather than copying `Raw Clicks`.

---

## 22. Partner Management

- **Exact 4-Partner Whitelist (`CONFIRMED`)**:
  - Database and service rules enforce **at most 4 active partners** (`status = 'active'`). Attempting to add or activate a 5th active partner is rejected (`ERR_PARTNER_LIMIT_REACHED`) unless an existing partner is deactivated or replaced.
  - Partners are matched strictly by immutable numeric **Telegram `user_id`**.
- **Unauthorized User Rejection**: Any message in the Private Partner Group from a `user_id` not in the active 4-partner whitelist is immediately ignored by the processing pipeline and logged in `activity_logs` with `severity: 'SECURITY'`.
- **Partner Attribution (Non-Financial)**: Each `url_submission` and `telegram_post` records `partner_id` for operational audit and submission count tracking only (never financial attribution).

---

## 23. Admin and System Management

- **System Monitoring**: Queries real Termux/Node metrics (`os.totalmem()`, `os.freemem()`, `fs.statfsSync()`, `process.uptime()`, Worker heartbeat). When Android SELinux restricts `/proc/stat` CPU counters, CPU explicitly displays `Not Available` (`NFR-009`).
- **Process Health**: Tracks independent connectivity & liveness of Frontend (`:3000`), Backend (`:4000`), Background Worker, Telegram Polling loop, and YouTube OAuth token validity.
- **Backup & Restore**: Creates SHA-256 manifested backups of SQLite DB + settings (excluding raw multi-GB video files unless opted in) and verifies integrity before any confirmed restore.

---

## 24. Security and Privacy

| ID | Control Name | Requirement & Enforcement | Decision Tag |
|---|---|---|---|
| `SEC-001` | OAuth Token Encryption | Google OAuth client secret & refresh tokens encrypted at rest using `AES-256-GCM` with key from `MASTER_ENCRYPTION_KEY` env var (never committed to Git). | `CONFIRMED` |
| `SEC-002` | API Credential Encryption | Telegram Bot Token and Monetization API Keys encrypted at rest (`AES-256-GCM`); masked (`****last4`) in all API responses and UI views. | `CONFIRMED` |
| `SEC-003` | Environment Secrets Hygiene | All secrets loaded via `.env` / environment variables; `.gitignore` blocks `.env`, `*.db`, `videos/`, `backups/`, `logs/`, and credential files. | `CONFIRMED` |
| `SEC-004` | URL Validation & SSRF Protection | Reject non-HTTP(S), embedded credentials, localhost, RFC1918 (`10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`), loopback (`127.0.0.0/8`), link-local (`169.254.0.0/16`), and IPv6 ULA/loopback before and after DNS resolution. | `CONFIRMED` |
| `SEC-005` | Canonical Path Traversal Guard | All local video, thumbnail, backup, and log file reads/writes resolve `path.resolve()` and verify prefix containment inside authorized `<DATA_DIR>` subdirectories. | `CONFIRMED` |
| `SEC-006` | Telegram Authorization | Enforce both `chat.id === PRIVATE_GROUP_CHAT_ID` and `from.id IN active_4_whitelist`; validate `X-Telegram-Bot-Api-Secret-Token` if Webhook mode is used. | `CONFIRMED` |
| `SEC-007` | Admin Session & Access Control | Dashboard requires Admin login (`scrypt` hashed password) with `HttpOnly`, `SameSite=Lax` session cookies (mandatory whenever bound beyond `127.0.0.1` or accessed via domain tunnel). | `CONFIRMED` |
| `SEC-008` | Rate Limiting | Apply sliding-window rate limits on `/api/auth/login` (brute-force protection), manual URL submissions, and outbound provider API calls. | `CONFIRMED` |
| `SEC-009` | Safe Logging & Error Handling | Redact Bearer tokens, OAuth codes, `?api=` query params, and stack traces from client error responses and log files. | `CONFIRMED` |
| `SEC-010` | Destructive Confirmation & Audit | Log all auth events, whitelist edits, deletions, YouTube privacy checks, and config resets in `activity_logs`; require confirmation modals. | `CONFIRMED` |
| `SEC-011` | Backup & Recovery Integrity | Validate SHA-256 checksums before restoring backups; maintain pre-restore snapshot. | `CONFIRMED` |
| `SEC-012` | Copyright & Content Permissions | Platform relies exclusively on partner-submitted/admin-owned content and official APIs; partners/admin must hold rights to uploaded/distributed videos; include takedown/disable link control (`ACTIVE → DISABLED`). | `CONFIRMED` |

---

## 25. Error Handling and Recovery

| Error Code | Scenario | System Response & Recovery Flow |
|---|---|---|
| `ERR_YT_AUTH_EXPIRED` | YouTube OAuth refresh token revoked/expired | Pause YouTube queue; banner prompting Admin to re-authorize OAuth 2.0. |
| `ERR_YT_QUOTA_EXCEEDED` | YouTube daily API quota exhausted (`403`) | Pause pending uploads cleanly until quota window resets; preserve resumable URI. |
| `ERR_YT_PRIVACY_MISMATCH` | Post-upload verify detects non-private state | Immediately patch to `private`; raise `SECURITY` alert; block distribution until resolved. |
| `ERR_TG_RATE_LIMIT` | Telegram Bot API returns `429 Retry-After` | Sleep exact `retry_after + 1` seconds; keep job in `RETRYING` without duplicate send. |
| `ERR_TG_FILE_TOO_LARGE` | Video exceeds 50 MB Bot API upload cap | Route automatically to Hybrid/Link-Card mode (or notify Admin if Native-only selected). |
| `ERR_SSRF_BLOCKED` | Partner URL resolves to private/internal IP | Reject submission immediately; log `SECURITY` event with partner ID. |
| `ERR_SHORTENER_FAILED` | Provider timeout, 401, or malformed JSON | Hold post in `RETRYING`/`FAILED` queue; **do not publish raw un-monetized link**. |
| `ERR_INSUFFICIENT_STORAGE` | Termux free disk space below threshold | Block new video uploads/downloads; notify Admin via Storage Warning banner. |
| `ERR_TERMUX_WORKER_STALE` | Worker killed mid-job by Android battery saver | On next worker startup, detect stale `RUNNING` locks > timeout and safely requeue idempotently. |

---

## 26. Background Workers and Automation

- **Execution Model**: Runs as a dedicated worker process (`worker/index.ts`, or cleanly isolated loop started independently alongside Backend) polling SQLite `background_jobs` (`CONFIRMED`).
- **Job State Machine**:
  `PENDING` → `RUNNING` → (`COMPLETED` | `RETRYING` → `RUNNING` | `FAILED` | `CANCELLED`)
- **Job Types**:
  1. `YOUTUBE_RESUMABLE_UPLOAD`
  2. `TELEGRAM_PARTNER_INGEST` (or real-time Telegram poller feeding URL jobs)
  3. `URL_EXTRACT_AND_MONETIZE`
  4. `TELEGRAM_MAIN_PUBLISH`
  5. `MONETIZATION_STATS_SYNC`
  6. `BACKUP_CREATE`
- **Idempotency**: Every automated Main Channel publish job uses `idempotency_key = sha256(submission_id + channel_id)` so a crashed worker restart never double-posts to the Main Channel.

---

## 27. API Specifications

> All `/api/*` endpoints are served by the Backend process (default `:4000`), require valid Admin session cookie (`SEC-007`) except `/api/health` and `/api/auth/login`, and return standard JSON `{ data, error?: { code, message } }`.

| ID | Method & Endpoint | Purpose | Request / Key Parameters | Response Summary |
|---|---|---|---|---|
| `API-001` | `GET /api/health` | Liveness check | None | `{ ok, service, version, uptimeMs }` |
| `API-002` | `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me` | Admin session auth | `{ username, password }` | Sets `HttpOnly` cookie; `{ authenticated }` |
| `API-003` | `GET /api/overview` | Overview Dashboard aggregation | Optional `?range=7d\|30d` | Combined team earnings summary, job counts, health, real OS metrics |
| `API-004` | `GET /api/videos`, `POST /api/videos`, `DELETE /api/videos/:id` | Local video inventory & upload | Multipart video stream + `{ title, description }` | Video metadata list / created record |
| `API-005` | `GET /api/youtube/auth-url`, `GET /api/youtube/callback`, `POST /api/youtube/upload`, `GET /api/youtube/uploads` | OAuth 2.0 & Private-only YouTube uploads | `{ videoId, title, description, tags }` (no privacy field accepted) | Upload progress, `youtube_video_id`, `privacyVerified: true` |
| `API-006` | `GET /api/telegram/status`, `POST /api/telegram/config`, `POST /api/telegram/test`, `GET /api/telegram/posts` | Telegram Bot, Group & Main Channel control | `{ botToken?, privateGroupId, mainChannelId, template, pollingEnabled }` | Bot admin status, masked token, published posts |
| `API-007` | `GET /api/partners`, `POST /api/partners`, `PATCH /api/partners/:id`, `DELETE /api/partners/:id` | 4-Partner whitelist CRUD | `{ telegramUserId, displayName, status }` | Partner list (`activeCount <= 4`); `409` if 5th active |
| `API-008` | `GET /api/urls`, `POST /api/urls/process`, `POST /api/urls/:id/retry` | URL submissions & manual trigger/retry | `{ url, fallbackCaption?, partnerId? }` | Extracted metadata, platform, status |
| `API-009` | `GET /api/links`, `POST /api/links/:id/sync`, `PATCH /api/links/:id` | Monetized short-links registry | `?q=&status=`, `{ status }` | `shortUrl`, raw clicks, valid views |
| `API-010` | `GET /api/earnings`, `POST /api/earnings/sync` | Combined team earnings analytics | `?from=&to=` | Combined balance, revenue, valid views vs raw clicks (zero per-partner split) |
| `API-011` | `GET /api/withdrawals`, `POST /api/withdrawals`, `PATCH /api/withdrawals/:id` | Payout & UPI withdrawal tracking | `{ amount, upiId, notes }` | Withdrawal ledger & payout status |
| `API-012` | `GET /api/providers`, `POST /api/providers`, `POST /api/providers/:id/test` | Configurable monetization providers | `{ name, providerType, baseUrl, authMode, apiKey, configJson }` | Masked provider config + live test result |
| `API-013` | `GET /api/system/metrics`, `POST /api/system/backup`, `POST /api/system/restore` | Real host metrics & DB backups | `{ scopes, confirmed }` | RAM, Disk, CPU (`or Not Available`), backups |
| `API-014` | `GET /api/jobs`, `POST /api/jobs/:id/retry`, `POST /api/jobs/:id/cancel` | Background worker queue control | `?state=` | Job records, progress, retry attempts |
| `API-015` | `GET /api/logs`, `GET /api/logs/export` | Audit & activity log inspection | `?category=&severity=&q=` | Filtered audit entries (secrets redacted) |
| `API-016` | `GET /api/settings`, `POST /api/settings/save`, `POST /api/settings/apply` | General & security configuration | Settings JSON patch | `{ saved, applied, hasPendingApply }` |

### Standard Error Codes
`400 ERR_VALIDATION` · `401 ERR_UNAUTHORIZED` · `403 ERR_FORBIDDEN` · `404 ERR_NOT_FOUND` · `409 ERR_PARTNER_LIMIT_REACHED` · `422 ERR_SSRF_BLOCKED` · `429 ERR_RATE_LIMITED` · `502 ERR_PROVIDER_FAILED` · `507 ERR_INSUFFICIENT_STORAGE`

---

## 28. Termux Deployment

### 28.1 Native Non-Docker Setup on Android (`CONFIRMED`)
- **Required Termux Packages**: `nodejs-lts` (or Node 22+), `pnpm` (or `npm`), `git`.
- **Optional Termux Media Tools**: `ffmpeg` and `yt-dlp` (`pkg install ffmpeg python && pip install yt-dlp`) for enhanced duration/thumbnail extraction. **Docker is strictly not required.**
- **Independent Startup Processes**:
  1. **Backend (`:4000`)**: `PORT=4000 pnpm start:backend`
  2. **Background Worker**: `pnpm start:worker`
  3. **Frontend (`:3000`)**: `PORT=3000 pnpm start:frontend`
- **Android Storage & Battery Best Practices**:
  - Store Node `node_modules` inside Termux `$HOME` (`ext4` executable filesystem) rather than `/sdcard` (`noexec` FUSE mount) to avoid `EACCES`/`ERR_DLOPEN_FAILED` issues with native addons.
  - Enable `termux-wake-lock` and disable Android Battery Optimization for Termux to minimize background worker termination.
- **Optional Remote Access**: Expose Frontend/Backend safely via Cloudflare Tunnel (`cloudflared`) or Tailscale; enable Admin login (`SEC-007`) before exposing any port beyond `127.0.0.1`.


---

## 29. GitHub and MIT Open-Source Requirements

| Requirement | Specification | Decision Tag |
|---|---|---|
| **MIT License** | Repository root must contain an explicit `LICENSE` file under the standard MIT License. | `CONFIRMED` |
| **Environment Template** | Provide `.env.example` documenting `FRONTEND_PORT=3000`, `BACKEND_PORT=4000`, `MASTER_ENCRYPTION_KEY`, `DATA_DIR`, and optional OAuth/Telegram placeholders. | `CONFIRMED` |
| **Strict `.gitignore`** | Exclude `.env`, `.env.*`, `*.db`, `*.db-wal`, `*.db-shm`, `data/`, `videos/`, `thumbnails/`, `backups/`, `logs/`, `node_modules/`, and `dist/`. | `CONFIRMED` |
| **Developer Onboarding** | `README.md` must provide copy-paste Termux & Linux install instructions, port config, OAuth setup guide, and provider adapter contribution guide. | `CONFIRMED` |
| **Zero Committed Secrets** | CI secret-scan check or pre-commit check ensuring zero API keys, bot tokens, or OAuth client secrets enter Git history. | `CONFIRMED` |

---

## 30. Testing Requirements

1. **Unit Tests**:
   - SSRF validator blocking RFC1918, loopback, link-local, metadata IPs, and non-HTTP schemes (`SEC-004`).
   - URL parser & canonical deduplication across all 7 platform categories (`FR-004`).
   - Encryption (`AES-256-GCM`) roundtrip and secret masking in DTOs/logs (`SEC-001`, `SEC-002`, `SEC-009`).
   - 4-Partner whitelist cap rejecting a 5th active partner (`FR-003`).
2. **Privacy & Security Enforcement Tests**:
   - Verify YouTube upload builder **rejects** any attempt to pass `privacyStatus: "public"` or `"unlisted"` and asserts `status.privacyStatus === "private"` (`FR-002`, `UI-007`).
   - Verify monetization failure **never** publishes raw un-monetized links to the Main Channel (`FR-006`).
   - Verify unauthorized Telegram `user_id` submissions are rejected and recorded as `SECURITY` audit logs (`SEC-006`).
3. **Integration & API Tests**:
   - End-to-end mocked Telegram Private Group post → URL extraction → Provider short-link generation → Main Channel publish idempotency.
   - Separate Frontend (`:3000`) ↔ Backend (`:4000`) communication, auth session cookie checks, and graceful Backend-down UI error handling (`FR-001`).
4. **Termux Smoke & Resilience Tests**:
   - Worker crash/kill mid-job recovery without double-posting; SQLite `PRAGMA integrity_check`; storage quota exhaustion handling.

---

## 31. Acceptance Criteria

The platform is accepted only when ALL criteria pass verification:

- [ ] **AC-01**: Frontend (`:3000`) and Backend (`:4000`) run as separate processes with configurable ports on Android Termux without Docker (`FR-001`).
- [ ] **AC-02**: Every YouTube upload enforces `privacyStatus: "private"`, verifies privacy post-upload, and zero Public/Unlisted controls exist (`FR-002`, `UI-007`).
- [ ] **AC-03**: Public Telegram Main Channel playback works independently of YouTube Private uploads (`FR-007`, Chapter 18).
- [ ] **AC-04**: Private Telegram group ingestion enforces the exact 4-partner whitelist and rejects/audits unauthorized users (`FR-003`).
- [ ] **AC-05**: URL detection handles all 7 platform types, blocks SSRF, skips duplicates, extracts metadata/thumbnails, and falls back to partner captions cleanly (`FR-004`, `FR-005`).
- [ ] **AC-06**: Configurable monetization provider generates short links; failures hold posts in retry queue without leaking raw URLs (`FR-006`).
- [ ] **AC-07**: Earnings & Analytics display combined team totals only, separate raw clicks from valid monetized views, and track UPI withdrawals (`FR-008`, `BR-002`, `BR-006`).
- [ ] **AC-08**: All 15 Admin Dashboard modules render Light Glassmorphism (`Inter`) with Loading, Empty, Success, Error, and Offline states and zero non-functional buttons (`UI-001`–`UI-008`).
- [ ] **AC-09**: Secrets are encrypted at rest, masked in UI/logs, and excluded from Git via `.gitignore` under MIT `LICENSE` (`SEC-001`–`SEC-003`, Chapter 29).
- [ ] **AC-10**: Unavailable host/provider metrics show `Not Available` rather than fabricated numbers (`NFR-009`).

---

## 32. Risks and Mitigation

| Risk | Severity | Mitigation |
|---|---|---|
| **Android kills Termux background worker** | High | Enable `termux-wake-lock`, disable battery optimization for Termux, use SQLite job recovery + idempotency keys (`FR-010`). |
| **ShrtFly API lacks stats/balance/withdrawal endpoints** | High | Treat ShrtFly strictly as candidate (`OD-01`); build provider adapter with explicit capability flags + manual withdrawal tracking fallback. |
| **YouTube default quota (~6 uploads/day at 1,600 units/upload) & OAuth App Verification** | Medium | Surface real quota status, queue with daily pacing, document Google Cloud OAuth Testing vs Verification setup for self-hosters. |
| **Telegram Bot API 50 MB video upload limit** | Medium | Use Hybrid Distribution (`<= 50 MB` native `sendVideo`; `> 50 MB` thumbnail card + monetized stream/source gateway) or optional local `telegram-bot-api` server. |
| **Third-party site blocks metadata extraction (Instagram/TikTok/FB)** | Medium | Automatic Partner Caption Fallback (`FR-005`) ensures publishing succeeds without failing on anti-bot HTML pages. |
| **Remote Domain exposure without Auth** | High | Enforce Admin login (`SEC-007`) and rate limiting (`SEC-008`) whenever bound beyond `127.0.0.1`. |
| **Copyright / DMCA disputes on submitted links** | Medium | Restrict submission to 4 trusted partners, store attribution audit trail, provide instant link/post disable controls (`SEC-012`). |

---

## 33. Performance and Scalability

- **Single-Device Bounds**: Designed for 1 Team Admin + 4 Active Partners on a single Android Termux host (`ASSUMPTION`).
- **Concurrency Limits**: Default worker concurrency capped at `1` active video upload/download + `2` lightweight API/extraction jobs to avoid Termux OOM kills (`PROPOSED`).
- **Streaming I/O**: Video uploads to YouTube and HTTP Range playback must use Node.js streams (`fs.createReadStream`) rather than loading whole multi-hundred-MB files into RAM (`CONFIRMED`).
- **Database Speed**: SQLite `WAL` mode + indexed lookup columns (`url_sha256`, `telegram_user_id`, `state`) keep API queries `< 50ms` locally.

---

## 34. Future Roadmap

| Item | Description | Decision Tag |
|---|---|---|
| `RM-01` | Local `telegram-bot-api` C++ binary helper script for Termux to raise native Bot API upload cap from 50 MB to 2 GB. | `PROPOSED` |
| `RM-02` | Scheduled Main Channel publishing slots & quiet-hours calendar. | `PROPOSED` |
| `RM-03` | Multi-channel routing rules (route specific content tags/platforms to secondary Telegram channels). | `PROPOSED` |
| `RM-04` | Optional Capacitor Android APK shell pointing to local/tunneled Frontend & Backend URLs. | `OPEN DECISION` |

---

## 35. Assumptions and Constraints

- **Assumptions**:
  - `ASSUMPTION-01`: Admin installs Node.js (`>= 20`) inside Termux on Android with sufficient internal storage for local videos.
  - `ASSUMPTION-02`: All 4 partners possess Telegram accounts and submit links inside one designated Private Partner Group where the Bot can read messages.
  - `ASSUMPTION-03`: Owner provides valid Google Cloud OAuth credentials, Telegram Bot Token, and monetization provider credentials via `.env`/Admin Settings.
- **Constraints**:
  - `CONSTRAINT-01`: Android `/sdcard` (`/storage/emulated/0`) is mounted `noexec`; executable Node modules/binaries should live in Termux `$HOME`.
  - `CONSTRAINT-02`: Cloud Telegram Bot API caps `sendVideo` at 50 MB and `getFile` at 20 MB.
  - `CONSTRAINT-03`: Android SELinux restricts `/proc/stat` for unprivileged apps, making host-wide CPU % unavailable on some devices.

---

## 36. Open Decisions

| ID | Decision Topic | Options / Context | Owner Action Needed | Tag |
|---|---|---|---|---|
| `OD-01` | **Monetization Provider (ShrtFly Verification)** | Confirmed: ShrtFly (`GET https://shrtfly.com/api?api=<KEY>&url=<URL>&type=1&format=json`) used for automated shortening + configurable REST provider interface; stats/balance/payouts fall back to `Not Available by Provider` + manual Admin ledger. | Locked to ShrtFly + Pluggable Adapter (`FR-006`). | `CONFIRMED` |
| `OD-02` | **Auto-Publish vs Review Queue Default** | Owner confirmed: immediate automatic Main Channel publishing on authorized 4-partner submission (no manual approval gate). | Locked to `Auto-Publish` default (`FR-007`). | `CONFIRMED` |
| `OD-03` | **Public Distribution for >50 MB Videos** | Owner approved Hybrid Distribution: `<= 50 MB` Telegram Native `sendVideo` + `> 50 MB`/external URLs publish Thumbnail + Caption + Monetized Watch Link (with optional HTTP Range stream when tunnel active). | Locked to Hybrid Distribution (Chapter 18). | `CONFIRMED` |
| `OD-04` | **Remote Access Mechanism** | Local Termux `127.0.0.1` by default, tunnel-ready (`Cloudflare Tunnel`/`Tailscale`) with mandatory Admin session authentication (`SEC-007`). | Locked to Local-first + Tunnel-ready Auth. | `CONFIRMED` |
| `OD-05` | **Optional `ffmpeg` / `yt-dlp` Dependency** | Graceful fallback without native tools (`Not Available` duration + partner caption fallback), automatically enhanced if `ffmpeg`/`yt-dlp` are installed in Termux. | Locked to Optional Enhancement (`FR-005`). | `CONFIRMED` |
| `OD-06` | **UPI Withdrawal Automation** | ShrtFly supports UPI payouts ($1 min) via its web dashboard; MY PANEL tracks manual UPI withdrawal ledger entries cleanly. | Locked to Manual UPI Ledger (`FR-008`). | `CONFIRMED` |

---

## 37. Requirement Traceability Matrix

| Req ID | Category | Chapter(s) | Module(s) | Acceptance Criteria |
|---|---|---|---|---|
| `BR-001`, `BR-002`, `BR-006` | Business / Finance | 6, 20, 21 | Earnings Analytics, Monetized Links, Withdrawals | `AC-07` |
| `BR-003` / `FR-002` | YouTube Private-Only | 6, 7, 16 | YouTube Manager, Background Jobs | `AC-02` |
| `BR-004` / `FR-007` | Public Video Distribution | 6, 7, 15, 18 | Telegram Manager, Video Manager | `AC-03` |
| `BR-005` / `FR-003` | 4-Partner Whitelist | 6, 7, 15, 22 | Partner Management, Telegram Manager | `AC-04` |
| `FR-001`, `NFR-001`, `NFR-002` | Split Process & Termux | 7, 8, 12, 13, 28 | General Settings, System Monitoring | `AC-01` |
| `FR-004`, `FR-005` | URL & Metadata Engine | 7, 19 | URL Processing, Activity Logs | `AC-05` |
| `FR-006` | Monetized Link Gen | 7, 20 | API Provider Settings, Monetized Links | `AC-06` |
| `FR-008` | Combined Earnings Sync | 7, 21 | Earnings Analytics, Withdrawal Management | `AC-07` |
| `FR-009`, `NFR-005` | Local Storage & Backups | 7, 8, 17, 23 | Video Manager, Security Settings | `AC-08`, `AC-09` |
| `FR-010` | Background Worker | 7, 26 | Background Jobs, System Monitoring | `AC-01`, `AC-05` |
| `UI-001`–`UI-008`, `NFR-007`, `NFR-009` | UI, States & Honest Data | 8, 10, 11 | All 15 Dashboard Modules | `AC-08`, `AC-10` |
| `SEC-001`–`SEC-012`, `NFR-010` | Security, SSRF, MIT Repo | 24, 29 | Security Settings, URL Processing, Logs | `AC-04`, `AC-09` |
| `API-001`–`API-016` | REST Endpoints | 27 | Backend API Layer | `AC-01`–`AC-10` |
| `DB-001`–`DB-013` | SQLite Entities & Indexes | 14 | Backend Persistence Layer | `AC-01`–`AC-10` |
