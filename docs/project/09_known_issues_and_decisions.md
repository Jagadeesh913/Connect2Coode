# 09. Known Issues, Architectural Decisions & Trade-Offs

## Public prerendering and indexing boundary (updated 2026-11-16)

- **Status**: `RUNTIME-VERIFIED` (Local SSR & Hydration) / `PARTIALLY VERIFIED` (Deployment Edge Headers)
- **Decision**: The crawler-only User-Agent rewrite and separately authored prerender tree were removed. [`scripts/generate-seo-assets.mjs`](../../scripts/generate-seo-assets.mjs) now SSR-renders the same React route tree used by the client for the five stable public hubs. [`src/main.tsx`](../../src/main.tsx) hydrates only marked matching roots, eliminating the `createRoot` discard/swap that caused visible homepage text and hub-content replacement. It also emits the canonical sitemap, a separate noindex application shell, and a noindex `404.html`.
- **Hydration and theme consistency**: To eliminate client hydration flicker and DOM mismatch warnings, [`src/shared/context/ThemeContext.tsx`](../../src/shared/context/ThemeContext.tsx) initializes with a deterministic `dark` theme during SSR prerendering. On mount, client preferences take precedence smoothly.
- **Privacy and failure behavior**: [`vercel.json`](../../vercel.json) allowlists valid SPA deep links, sends `X-Robots-Tag: noindex, nofollow` headers for authentication (`/login`, `/signup`, `/forgot-password`), authenticated, admin, API-backed detail, coming-soon, and error routes, and rewrites those routes to the noindex shell. Unknown paths no longer use a catch-all 200 rewrite. The client metadata owner still replaces route metadata on SPA navigation and accepts dynamic names only from a successful current-route response.
- **Authenticated dynamic-data boundary**: The documented question/company/exam list and detail contracts require bearer authentication; a deployment build must not receive or expose a user credential. Those detail URLs are therefore excluded from the sitemap and remain `noindex` until the backend provides an approved public read contract or the application gains credential-safe server rendering. No slugs or entity data are fabricated when API calls fail.
- **Deployment boundary**: Build output and routing configuration are regression-tested locally, but Vercel response status/header behavior, production DNS, apex/`www` redirects, and social-debugger fetches remain `PARTIALLY VERIFIED` until a deployment owner validates them. The apex has been observed redirecting to `www`, so production must set `VITE_SITE_URL=https://www.connect2code.in`; indexing is a later search-engine-controlled outcome and is never implied by a successful build.
- **Public-rendering boundary (2026-11-16)**: The homepage raw/hydrated document renders the existing `Landing` tree; the four feature hubs use factual signed-out content from [`publicPageContent.json`](../../src/core/metadata/publicPageContent.json). Session-recovery-failed hubs keep that content and never mount authenticated API pages. Local real-browser hard refreshes verified one main landmark, route-specific H1/content, canonical/robots metadata, no horizontal overflow, no hydration error, and approximately 0.0001 CLS on every desktop/mobile hub. Authenticated, admin, detail, error, and unknown routes still use noindex app/404 shells and never receive public SEO content. `index.md` and `llms.txt` remain discovery aids only; they do not change rankings or grant protected access.

---

## 1. Known Backend Quirks & Observed Defects

### 1. `POST /api/v1/submitCode` NPE on `TestCase.getType()`
- **Observed Behavior**: Probing `POST /submitCode` or `POST /admin/submitCode` with complete code execution payloads returns HTTP 500 (`NullPointerException: Cannot invoke "com.connect2code.codingPlatform.common.entity.ReferenceLibrary.getRefName()" because the return value of "com.connect2code.codingPlatform.question.entity.TestCase.getType()" is null`).
- **Root Cause**: In the remote Spring Boot backend, the submission evaluator attempts to read `getType().getRefName()` on test case entities without verifying nullability or handling incomplete test case fixtures in the database.
- **Frontend Remediation (Modernization Branch)**:
  - **Type Reference Requirement**: Both `TestCaseModal` and `QuestionFormModal` strictly validate that all test cases have a non-empty `typeRefCode` referencing actual backend taxonomy options (`TESTCASETYPE`).
  - **Preservation & Reconciliation**: Existing valid test-case types are strictly preserved. When test cases are imported or extracted from descriptions, missing types are automatically reconciled against actual loaded reference-library options (`SAMPLE` for visible, `NECESSARY` for hidden) without inventing unverified defaults.
  - **Payload Guard**: `questionService.addTestCases` and `AdminQuestions` strictly prevent any payload containing empty `typeRefCode` strings from being dispatched across the wire.
  - **User Feedback**: Inline field-level error indicators clearly show missing or invalid test-case types in admin authoring modals.
  - **Sample Runner Isolation**: Sample test case execution (`POST /runCode` and `POST /admin/testCode`) remains unaffected (200 OK) and evaluates properly.
  - **Server Error Mapping**: The frontend maps HTTP 500 cleanly via [`src/core/validation/serverErrorMapper.ts`](../../src/core/validation/serverErrorMapper.ts) so no raw Java stack traces are exposed to users.
- **Remaining Backend Dependency**: The remote Spring Boot backend still requires a null safety guard in `com.connect2code.codingPlatform` (`if (testCase.getType() != null)`) and an SQL data migration to backfill legacy database rows where `test_case.type_id IS NULL`.

### 2. Numeric Question Details vs Text Slugs & Specific Question 500s
- **Verified Behavior**: The archived direct HTTP inventory records `GET /question/1` as `PASS`/`VERIFIED` and returning full question details. The earlier claim that every numeric details request returned 500 was stale.
- **Specific Record Defects**: Certain questions (such as `GET /question/6`) fail on the remote Spring Boot backend with HTTP 500 (`"statusCode": 500, "message": "Question Fetch Unsuccessfull"`), likely due to internal null relationship references in the question entity.
- **Remaining Constraint**: `GET /question/{slug}` fails because the Spring controller expects a numeric `Long` path variable.
- **Frontend Mitigation**: Numeric IDs require a valid `GET /question/{id}` detail response and preserve any backend failure. Only legacy text slugs scan the paginated `/questions` catalog to resolve a numeric identity. A catalog row is never presented as a complete numeric detail DTO.

### 3. Backend `@PathVariable Long id` vs String Slugs
- **Observed Behavior**: Calling `GET /company/tcs` or `GET /question/two-sum` returns HTTP 401/404 because the Spring Boot controller declares `@PathVariable Long id`.
- **Frontend Mitigation**:
  - Services detect numeric IDs vs string slugs.
  - When a text slug is supplied, the service queries the list endpoint (`/company/list` or `/questions`), maps the entity, and resolves the numerical ID.

### 4. Backend Typographical Endpoint Names
- **Observed Behavior**: User progress endpoints are spelled with idiosyncrasies on the backend:
  - `/{userId}/getSubmiteedQuestionIds` (note spelling `getSubmiteedQuestionIds`)
  - `/{userId}/getAPttemptedQuestionIds` (note spelling `getAPttemptedQuestionIds`)
- **Frontend Mitigation**:
  - [`src/core/api/endpoints.ts`](../../src/core/api/endpoints.ts) explicitly maps these exact strings to match the Spring Boot controller routes.

### 5. `POST /api/v1/questions` HTTP 500 on Oversized `pageSize` & Paginated Slices (Corrupted Records 24..47)
- **Observed Behavior**: Historical frontend workarounds assumed certain `/questions` page slices failed and attempted to stitch smaller responses. Those observations are not treated as a backend contract because the backend source and complete DTO contract were unavailable for this audit.
- **Decision**: The hard-coded 24/50 record counts, slice stitching, tail probes, per-record micro-batching, and client-side filtered recovery were removed. One requested page now produces one API request, successful metadata is preserved as returned, and malformed or failed responses remain failures.
- **Release boundary**: This prevents a frontend request storm and false success, but it does not repair corrupt backend data. Every page and filter must work through the normal contract before question discovery is production-ready.

### 6. `POST /api/v1/questions` Real-World Row Variations & Resilient Normalization
- **Observed Behavior**: The Spring Boot backend returns question catalog rows where optional fields (`description`, `difficultyId`, `topicId`, `isOwnProblem`, `isActive`) may be null or omitted, `companies` contains either strings (`['TCS']`) or company objects with nullable `logo`/`website`, and `questionPlatform` may be null, a string (`'LeetCode'`), or a summary object. Overly rigid client-side schema assertions caused false-positive failures (`Unexpected questions list item format`) on valid HTTP 200 responses in production.
- **Frontend Mitigation**: `fetchQuestionPage` in [`src/services/admin/adminQuestionService.ts`](../../src/services/admin/adminQuestionService.ts) strictly validates response envelope pagination metadata and question identity (positive numeric ID and non-empty title), and uses `normalizeQuestionListItem` to safely normalize optional and nullable fields into strongly-typed `QuestionListItem` records for all consumers (`problemService`, `companyService`, `adminQuestionService`). A malformed row now rejects the complete page; the client never invents a row ID/title or silently drops a row while retaining the server's totals.
- **Admin save boundary (2026-11-11)**: Question save and test-case attachment are separate backend mutations. The admin form now adopts the saved question ID and invalidates the problem cache immediately after the primary save, before posting test cases. If the second call fails, retry targets the saved question instead of replaying create and risking a duplicate problem/company association.

### 8. Admin authorization returns HTTP 500 for an ordinary user
- **Observed Behavior**: Historical Postman evidence shows the admin institution read succeeds for an ADMIN account, while a separate USER request returns HTTP 500. It does **not** establish that the USER obtained admin data.
- **Required Backend Repair**: Enforce authorization before handler/database work and return 403 for an authenticated non-admin (401 only when unauthenticated). Repeat the matrix across every admin endpoint with confirmed USER and ADMIN identities.
- **Frontend Boundary**: Route guards are presentation controls, not authorization. The frontend preserves the backend error and cannot prove or implement server-side RBAC.

### 9. Postman workspace contract and credential hygiene
- **Status**: `PARTIALLY VERIFIED`
- **Observed State**: The former “All 32” collection contains only five requests. It has now been renamed as the canonical contract, parameterized with `{{base_url}}` and an empty `{{access_token}}`, and verified free of legacy Render URLs, literal JWT-like values, and request-level Authorization headers. Other diagnostic collections remain fragmented, some assertions pass unconditionally, and the credential previously embedded in collection data still requires owner-side revocation/rotation.
- **2026-11-11 task workspace**: A separate personal workspace named `Connect2Code Admin APIs - 2026-11-11` now contains one production environment and a 13-request collection covering authentication, question/reference reads and mutations, company/language authoring dependencies, and admin run/submit execution. The password, access-token, and language-reference values are blank, read requests contain contract assertions, and mutation/execution folders are blocked by an `allow_mutations=false` guard. This improves the scoped contract but does not repair or replace the older fragmented workspace.
- **Required Operations**: Revoke/rotate the credential exposed in the older workspace, remove all remaining legacy secrets, and decide which collection becomes the organization-owned authoritative specification. The older workspace remains historical evidence.


### 6. Learning Sheet Section 4 Question Read Returns HTTP 500
- **Observed Behavior (2026-10-25)**: An authenticated `GET /api/v1/user/learningSheet/section/4/questions` reaches the production Spring Boot handler but returns HTTP 500 with `"Error while retrieving Learning Sheet Questions"` and only the generic error `"An unexpected error occurred"`. The same route without authentication correctly returns HTTP 401, confirming that the failing request is past the authentication boundary.
- **Root-Cause Boundary**: The exception is produced inside the remote backend before a question-link array is returned. This frontend repository contains no learning-sheet controller, entity, repository, mapper, database migration, or backend logs, and the generic response removes the underlying exception. The exact server defect is therefore `UNKNOWN` until the backend exception trace and the section-4 association rows are inspected. Likely candidates that must be distinguished server-side are an empty-section branch incorrectly treated as exceptional, an orphaned `learning_sheet_question` association, or an incomplete linked question that fails nested DTO mapping.
- **Required Backend Repair**: Inspect the exception for this request and the section-4 link rows; return `200` with `data: []` when the section exists but has no links, return `404` when the section does not exist, and reject or skip orphaned/incomplete associations without dereferencing nullable relationships. The link-creation service should validate the section and question before persisting and the database should enforce foreign keys. Any corrupt association should be removed by its link ID only after it is positively identified.
- **Frontend Boundary**: [`learningSheetService.getSectionQuestions`](../../src/services/learningSheetService.ts) intentionally preserves the backend failure. It must not translate HTTP 500 into a successful empty list because that would hide corruption and falsely tell users that a populated section is empty.
- **2026-11-15 frontend contract repair**: A separate authenticated section-5 read returned HTTP 200 with valid links but encoded an absent company association as `question.companies: null`. The frontend validator expected only an array and incorrectly showed `Unexpected learning sheet questions response format`. The service now non-mutatively normalizes that exact nullable collection to `[]` while continuing to reject missing or malformed company data and preserving real backend failures.

### 7. Reference Library Cache Deployment Failure (Backend; Read Path Recovered)
- **Observed Behavior (2026-11-01)**: An authenticated Postman MCP run confirmed `GET /api/v1/referenceLibrary/refGroupCode/list` returned HTTP 200 with 15 group codes, while a per-group read returned HTTP 500 because Spring could not find cache `referenceCodesByGroup`.
- **Current Verification Boundary (2026-11-11)**: The authenticated production admin page loaded 16 group codes and the selected `APTITUDE` group's records, so both reference read paths are now `RUNTIME-VERIFIED` and the missing-cache outage is no longer reproduced. Reference create, update, and hard-delete remain `PARTIALLY VERIFIED`; no production mutation was executed.
- **Frontend Boundary**: The per-group URL did not change. The frontend continues to use it for dropdown records and uses `/refGroupCode/list` only to discover group names. It surfaces backend failures, validates successful DTOs, and never converts a 500 into a false empty result or static fallback.

### 10. Direct Postman CLI Login Differs from Browser Login
- **Observed Behavior (2026-11-11)**: The supplied admin test account authenticated successfully through the production browser UI. A direct body-equivalent Postman CLI request to `POST /api/v1/auth/login` returned HTTP 401 (`JWT token is missing or invalid`); adding the production `Origin`/`Referer` returned HTTP 403 (`Invalid CORS request`).
- **Boundary**: The saved personal Postman workspace contains the contract and assertions, but its password value is intentionally blank and no cloud token was persisted. Live read evidence for this task came from the authenticated browser session. Backend security/CORS configuration must be inspected before claiming non-browser login clients are supported.

### 11. Backend CORS Whitelist Excludes Apex Domain `https://connect2code.in`
- **Observed Behavior (2026-11-11)**: Calling any API endpoint (including reference library endpoints `GET /api/v1/referenceLibrary/refGroupCode/...` and preflight `OPTIONS`) with `Origin: https://connect2code.in` fails with **HTTP 403 Forbidden (`Invalid CORS request`)**, whereas requests with `Origin: https://www.connect2code.in` and `http://localhost:5173` succeed with **HTTP 200 OK**.
- **Impact**: When a user accesses the platform on the apex domain `connect2code.in`, all API calls trigger CORS rejections in the browser (manifesting as ~21 console errors), causing reference dropdown queries (e.g. `EXAM SECTION TYPE`, `QUESTION TYPE`) to fail with `Network Error` and leaving form dropdowns disabled.
- **Root Cause**: The remote Spring Boot backend `SecurityConfig` / `CorsFilter` allowed origins list includes `https://www.connect2code.in` and `http://localhost:5173`, but omits the apex domain `https://connect2code.in`.
- **Frontend & Deployment Mitigation**:
  - Enforced immediate synchronous client-side canonical redirect in [`src/main.tsx`](../../src/main.tsx): if `window.location.hostname === 'connect2code.in'`, `window.location.replace` immediately redirects to `https://www.connect2code.in`.
  - Added host-based 308 permanent redirect in [`vercel.json`](../../vercel.json) matching `has: [{ "type": "host", "value": "connect2code.in" }]` to `https://www.connect2code.in/:path*`.
  - Enhanced [`src/features/references/redux/referenceSlice.ts`](../../src/features/references/redux/referenceSlice.ts) and [`src/features/admin/components/companies/ExamSectionFormModal.tsx`](../../src/features/admin/components/companies/ExamSectionFormModal.tsx) with inline actionable error messages, retry triggers, and busy indicators.
- **Required Backend Action**: Add `https://connect2code.in` to the Spring Boot backend's `CorsConfiguration` allowed origins list so both the apex domain and the `www` subdomain are supported directly.


---


## 2. Key Architectural Decisions & Rationale

### Native vs. External Problem Handling (`isOwnProblem`)
- **Decision (2026-12-21)**: `QuestionFormModal` asks "Is this a Connect 2 Code Native Problem?" (`isOwnProblem`) at the top of the form before title and metadata.
  - **Native problems (`isOwnProblem: true`)** show and require description, time limit, memory limit, constraints, hints, and the test cases tab.
  - **External problems (`isOwnProblem: false`)** hide native-only fields (description, constraints, time/memory limits, hints, and test cases tab), require at least one valid external platform URL (LeetCode, GeeksforGeeks, or HackerRank), and display only the provided platform links instead of a Solve button in [`CodingQuestionTable.tsx`](../../src/features/problems/components/CodingQuestionTable.tsx), [`RoadmapDetails.tsx`](../../src/features/roadmaps/pages/RoadmapDetails.tsx), and direct [`ProblemDetails.tsx`](../../src/features/problems/pages/ProblemDetails.tsx) visits.
  - **Shared Helper**: [`src/features/problems/utils/externalProblemLinks.ts`](../../src/features/problems/utils/externalProblemLinks.ts) centralizes `getExternalProblemLinks` and `isExternalProblem` using `getSafeExternalUrl`.
  - **Delete Boundary**: No `DELETE /question/{id}` endpoint exists in `API_ENDPOINTS.QUESTION`. Questions are soft-disabled via `isActive: false` in the admin question form; DSA sheet question links can be unlinked via `ADMIN_QUESTION_DELETE`.
  - **Question Edit Data-Loss & Limit Field Fixes (2026-12-21)**:
    - Mapped `timeLimitSeconds`, `memoryLimitMb`, `inputFormat`, and `outputFormat` from `GET /api/v1/question/{id}` through `questionService.getById`, `problemMapper`, `QuestionFormModal`, `QuestionDetailsModal`, and `AdminQuestions`.
    - Fixed a critical bug in `AdminQuestions.tsx` where adding a new company during edit sent only `newOnly`, which combined with `questionService.saveOrUpdate`'s pre-clear (`companies: []`) wiped all previously linked companies. It now sends the full selected company list whenever associations change (add or remove) and omits `companies` when unchanged.
    - Fixed `QuestionFormModal.tsx` crashing/failing to match when `questionPlatform` is returned as a summary object instead of a string.
    - Stopped `extractTestCasesFromProblem` from fabricating numeric `id` values on markdown/example-extracted test cases.
    - Preserved original `askedDate` timestamp and existing hidden fields on already-external problems when untouched during edit (including not clobbering preserved `timeLimit`/`memoryLimit` in `AdminQuestions.tsx`).
    - Fixed `invalidateProblemCache` in `problemSlice.ts` to also clear `detailCache`, `activeDetailKey`, and `selectedProblem` so edited questions are not served stale for 5 minutes.
    - Mapped `isActive`, `askedDate`, `timeLimit`, `memoryLimit`, `timeLimitSeconds`, `memoryLimitMb`, `inputFormat`, and `outputFormat` in `problemMapper.ts` and displayed limits/formats on the user `ProblemDetails.tsx` page.
    - Fixed late reference resolution in `QuestionFormModal.tsx` to match by numeric `difficultyId`, `topicId`, and `questionPlatform.id` as well as code/name.
    - Fixed error-map re-indexing when removing test cases in both `QuestionFormModal.tsx` and `TestCaseModal.tsx`, and cleared stale test-case errors on modal close.
    - Stopped running `extractTestCasesFromProblem` / `extractConstraintsFromDescription` for external problems in `AdminQuestions.tsx` and `QuestionFormModal.tsx`.

### AdminModal Focus-Stealing Fix & MCQ CRUD Audit (2026-12-21)
- **Root Cause**: `AdminModal.tsx` included `onClose` in its `useEffect(..., [isOpen, onClose])` dependency array. Every parent re-render (e.g. every keystroke in `AdminMcqs` or any modal passing an inline arrow `onClose`) tore down and re-ran the effect, rescheduling `closeButtonRef.current?.focus()` and bouncing focus back to the Close button.
- **Fix**: Stored `onClose` in `onCloseRef` and changed the dependency array to `[isOpen]` (matching `useAccessibleDialog.ts` and `ConfirmDialog.tsx`), fixing all 16 `AdminModal` consumers across the admin console.
- **MCQ Edit Bugs Fixed**:
  - Stopped `AdminMcqs.tsx` from wiping `formTopicRefCode` while `subjectTopics` is still loading (`length === 0`).
  - Preserved `editingMcq.isActive ?? true` instead of hardcoding `isActive: true` on edit.
  - Preserved `editingMcq.companyName` when the company ID matches an existing record absent from the current dropdown list.
  - Replaced direct state mutation in `formOptions` text input `onChange` with immutable `.map(...)`.
- **MCQ Multi-Company Boundary**: `POST /admin/mcq` and `GET /mcq/{id}` only accept/return singular `companyId` and `companyName` (only the query filter `POST /mcq` accepts `companies: number[]`). No unsupported `companies[]` array was invented in `POST /admin/mcq`; multi-company tagging on MCQs requires a backend DTO/schema change first.

### Platform & Company Text Pills in Question Views (2026-12-21)
- **Decision**: Replaced logo-based `CompanyCircleBadge` / `PlatformCircleBadge` displays in [`CodingQuestionTable.tsx`](../../src/features/problems/components/CodingQuestionTable.tsx) (shared by `/practice`, `/companies/:slug`, `/dsa-sheet`, `/admin/questions`, and `CompanyDetailsModal`) and [`ProblemDetails.tsx`](../../src/features/problems/pages/ProblemDetails.tsx) with compact, accessible text pills (`PlatformTextBadge` and `CompanyTextBadges` with `+N` overflow count and full `title` tooltips).
- **Skill Boundary**: The requested `astryx` skill is not installed locally or available in the marketplace; the redesign follows Connect2Code's existing Tailwind v4 design tokens.

### Decision 0: Learning Sheet API as the DSA Sheet Product Boundary
- **Context**: The backend exposes a generic `learningSheet` name, but the supplied product scope is DSA preparation only. The 2026-11-08 learning-sheet architecture supplies list/detail/section/question reads and explicitly says not to assume a nested-section GET endpoint. The section-question response may still return `sectionId: null`, even though the request path identifies ownership. No sheet-delete contract was supplied.
- **Decision**: Present the feature exclusively as **DSA Sheet** while preserving backend endpoint names. Treat the outer question-link `id` as the association deletion ID and navigate with nested `question.id`. Admin authoring sends `id: null` for creates and the existing ID for updates. Nested visual rows are derived only if the documented sections response returns them; no unprovided child-section API is called.
- **Verification boundary**: Request construction, strict DTO validation, Redux ownership, ordering, and mapping-ID deletion are regression-tested. Live authenticated reads/mutations and backend enforcement of inactive/relationship/ADMIN rules remain backend-owned.
- **Authentication Boundary**: Every authenticated method uses the bearer token automatically attached by `apiClient`; request bodies contain business fields only and bodyless DELETE requests remain bodyless.
- **Verification Boundary**: Endpoint formatting, response validation, ordering, and DELETE request shape are locally runtime-tested. Live production reads and admin mutations remain `PARTIALLY VERIFIED` because this implementation did not mutate production data.

### Decision 1: Local Recruiter Logos in `public/companies/`
- **Context**: The backend company records contain empty or broken remote logo URLs.
- **Decision (superseded)**: Local assets were previously the first source while backend logo URLs were ignored. See the API-driven replacement below.
- **Current decision**: The verified API `logo` field is the first source after shared HTTPS/public-host validation. Bundled assets and domain-derived providers are fallbacks, so missing or failed remote art cannot leave a broken image. The terminal monogram keeps the UI stable when every source is unavailable.
- **Limitation**: Brandfetch's advertised 95%+ core-brand coverage is vendor-reported, not a measured guarantee for Connect2Code. Production coverage depends on a configured public client ID, valid API website fields, provider availability, and the actual company population.

### Decision 2: Central, Non-Mutating Request and Response Ownership
- **Context**: Legacy services independently read credentials, injected multiple token spellings, supplied Axios-specific DELETE bodies, and guessed whether a result was an Axios response, a backend envelope, or a nested payload. That distributed transport policy caused duplicates, inconsistent names, caller-payload mutation risk, and false empty states.
- **Decision**: `apiClient` authenticates exclusively with the bearer header and recursively removes `jwtToken`, `token`, `jwttoken`, and `jwt_token` from every outgoing body. Its TypeScript facade models the response interceptor's unwrapped `ApiResponse<T>` behavior; services send business fields and consume one envelope layer only. Live comparison proved body-token-only authentication returns 401.
- **Benefits**: Authentication and envelope rules now have one owner, service payloads remain reusable and testable, and malformed successful responses fail explicitly instead of passing through compatibility guesses.

### Decision 3: Option-Level `isCorrect` Flag for MCQs
- **Context**: In the MCQ Bank, questions contain top-level fields (`correctOption: "A"`, `correctAnswer: "15"`) and an array `options: [{ optionLabel: "A", isCorrect: false }, { optionLabel: "B", isCorrect: true }]`. When an author updates an MCQ to change the correct option from A to B, the backend updates `options[].isCorrect` but may leave the top-level `correctOption` unchanged.
- **Decision**: In `mcqUtils.ts` and `AdminMcqs.tsx`, option correctness is determined strictly by checking `isCorrect: true` on individual option objects. Admin saves serialize only `id`, `optionLabel`, `optionText`, and `isCorrect`; stale top-level strings and unverified aliases (`correct`, `is_correct`, `optionId`) are neither read as authority nor sent.
- **Benefits**: Editing an MCQ's correct option works reliably and immediately in the UI.

### Decision 4: Java Class Renaming to `Main` for Judge0
- **Context**: Judge0 Java compiler expects a class with a `public static void main` method located in a class named `Main`. Students frequently write LeetCode-style code with `public class Solution`.
- **Decision**: [`src/services/executionService.ts`](../../src/services/executionService.ts) automatically substitutes `public class Solution` with `public class Main` before dispatching code to `/runCode`.
- **Editor ownership**: `AppRouterLayout` is the only assessment-integrity event owner. `ProblemDetails` retains a plain workspace ref for fullscreen targeting, avoiding duplicate capture listeners around Monaco. Historical submission source is restored into the language identified by the submission's table/reference ID; unavailable runtimes are reported instead of silently loading code into a different selected language.

### Decision 5: Language Reference ID Mapping
- **Context**: The database language table assigns IDs 1-4 (e.g. 1 = Java, 2 = C++, 3 = Python, 4 = C). However, the Judge0 execution engine expects Reference IDs 5-8 (5 = Java, 6 = C++, 7 = Python, 8 = C).
- **Decision**: `executionService.resolveLanguageReferenceId` maps a table ID or already-resolved reference ID only when it is present in the dynamic `/language` catalog. Static ID ranges and positive-ID pass-through were removed because they could execute code with a wrong backend reference after registry changes.
- **2026-11-30 frontend fix**: Problem and admin execution callers now pass the selected language's table `id` into the shared resolver. Previously they passed `referenceId`, which could equal another language's table `id` and be remapped to the wrong runtime. The Java source receiving a `/box/script.js` Node.js error is consistent with this collision. The live production language catalog and execution result remain unverified.

### Decision 6: Backend-Owned Refresh Cookie and Memory-Only Access Session
- **Context**: The previous client mirrored credentials and profile objects into `localStorage` and `sessionStorage`, while the profile page retained an unscoped academic-record cache. This contradicted the documented storage policy and could leave sensitive data after a session.
- **Decision**: Access tokens and session identity remain only in memory/Redux. Login/refresh responses must contain a non-empty access token (`token` or the backend compatibility alias `accessToken`), `id`, `role`, and `email`; the authentication boundary normalizes either access-token spelling to canonical `token`. The frontend exposes no refresh-token storage API and sends no refresh token in refresh/logout bodies; the backend owns the HttpOnly cookie and its rotation/revocation. Startup refresh is unconditional, and refresh rotation is serialized both within and across tabs. Logout clears memory, Redux caches, and the departing user's persisted cache while preserving only theme preference.
- **Guardrail**: Only refresh HTTP 401 proves the cookie invalid and clears authentication. Network, malformed response, and 5xx failures preserve an active session or enter the startup retry gate. Legacy readable refresh-cookie cleanup remains a backend `Set-Cookie` migration responsibility because frontend JavaScript must not manage that cookie.

### Decision 7: Server Authority for Admin Test Cases and Submission History
- **Context**: Admin question metadata and test cases were overridden or retained in browser storage, and two hard-coded fixtures included hidden evaluation cases. `ProblemDetails` also mirrored submitted source code and results even though the submission-history endpoint is available.
- **Decision**: Use API payloads as the sole source for admin question metadata, test cases, and authenticated submission history. A failed test-case save reports an error and leaves the modal open. Visible Input/Output examples may be parsed from backend descriptions for display, but missing test-case classification fields remain blank and must be selected from backend reference data. ID/title-based sample fixtures and invented hidden cases are prohibited.
- **Boundary**: Bookmarks are strictly API-driven and server-authoritative. Local storage persistence and mock bookmarks have been completely removed; only backend-verified problem bookmarks are managed.

### Decision 8: Deterministic Redux State and Request Ownership
- **Context**: Bookmark/progress reducers wrote browser storage directly; bookmark identity ignored item type; async profile/progress responses could apply after the active user changed; and incomplete refresh responses could not safely restore authorization after reload.
- **Decision**: Keep server-owned bookmarks only in Redux memory, key mutations by `type:itemId`, and guard user-specific async results with request/user ownership. Authentication rejects refresh responses that omit required identity/role fields. Logout clears the prior user's persisted scope so cached progress, bookmarks, and drafts do not survive the session.
- **Benefits**: Reducers stay deterministic, independent mutations compose safely, and late network responses cannot leak or overwrite another user's state.

### Decision 9: Shared Reference Taxonomy and API-Only Platform Metadata
- **Context**: Forms independently fetched the same reference groups, valid empty responses were fetched repeatedly, question IDs were mapped to hard-coded platform names, and exam sections embedded numeric classification IDs.
- **Decision**: All component-level reference group-record consumers use `referenceSlice` through `useReferenceGroup`, with TTL, force invalidation, and per-group request ownership. The separate group-code catalog remains a validated service read. Difficulty, platform, exam-section type, question type, and other taxonomy values come only from API records; missing records stay unavailable rather than being replaced by static DTOs or legacy numeric IDs. Problem platform identity comes only from returned question fields (`qpfId`, `questionPlatform`, `qpfRefCode`, `qpfRefName`, `examPlatform`, `platformName`, or `platform`).
- **Benefits**: Navigation and Strict Mode no longer amplify identical reference calls, and the UI cannot silently assign a taxonomy value based on an old constant, question ID, or title.

### Decision 10: Assessment Integrity Is a Client Deterrent, Not a Trust Boundary
- **Context**: The site previously allowed normal clipboard/context-menu/drag-drop operations, and the coding workspace could transfer source through the operating-system clipboard. Its custom-input control also did not send the API-supported `customInput` field.
- **Decision**: `AppRouterLayout` applies `useAssessmentIntegrity` and the protected-surface CSS class only outside the `/admin` route tree. Learner-facing routes restrict native clipboard events, selection/export affordances, context menus, middle-click paste, drag/drop, Print Screen and known screenshot shortcuts, plus source/open/save/print browser exports; admin pages retain normal clipboard, selection, context-menu, drag/drop, print, and browser behavior. Developer Tools and their standard shortcuts remain available everywhere by product decision. On protected problem workspaces, Monaco alone receives an editor-local clipboard backed only by an in-memory string; Ctrl/Cmd+C, X, and V never read or write the OS clipboard. Protected-route print suppression, a focus-loss privacy curtain, and opt-in fullscreen/keyboard-lock secure mode add capture and navigation deterrence without rendering a watermark. Deployment headers deny framing and in-page capture APIs. The runner sends `customInput` only for the explicit custom-input action, restores drafts through user-scoped problem/language keys, sanitizes infrastructure URLs from execution failures, and never invents runtime/memory quality labels.
- **Boundary**: Client JavaScript cannot reliably prevent extensions, operating-system screenshots, cameras, another browser/device, or modified clients. There is no verified backend endpoint for proctoring telemetry, violation storage, or exam session enforcement. Strong enforcement therefore requires a managed kiosk or secure assessment browser and server-owned audit/session policy; the web client reports only best-effort deterrence.

### Decision 11: Security Overrides and Direct Upgrades Track Published Fixes
- **Context**: The Monaco editor's transitive DOMPurify dependency received newly published critical advisories, and the direct Zod 3 dependency was later reported vulnerable to memory exhaustion while validating oversized constrained collections.
- **Decision**: Keep the existing root `overrides` mechanism and pin DOMPurify to `3.4.17`. Upgrade the direct Zod dependency independently to `4.6.7`, migrate its error/type APIs, and verify form behavior rather than using an unreviewed bulk `npm audit fix --force`.
- **Verification**: `npm audit --omit=dev` reported `0 vulnerabilities` again on 2026-11-07; all validation tests, type checking, lint, and the production build passed on the final audited tree.
- **Editor delivery**: `monaco-editor` is pinned directly at `0.55.1`; lazy editor consumers initialize the local engine and same-origin Vite workers. This removes the blocked jsDelivr loader dependency without moving the multi-megabyte editor core into the main application entry.

### Decision 12: Credential-Free Cross-Tab Session Synchronization
- **Context**: Browser cookies are shared between tabs, but Redux state and the in-memory access-token cache are per tab. Logging out in one tab previously left another tab displaying an authenticated session until reload or a failed request.
- **Decision**: Publish only `{ type, occurredAt }` lifecycle events. The subscriber attaches to the same singleton `BroadcastChannel` used by the publisher in that tab: `BroadcastChannel` does not echo to its sending object, preventing a successful login from being mistaken for a remote-tab update and immediately discarded. Other tabs use distinct objects and still reconcile through a cookie-backed refresh. Recipients clear per-tab memory/Redux on logout or refresh-401. The browser's atomic Web Locks API serializes rotating-cookie refresh requests without placing tokens or user data in the signal. A `localStorage` lease was rejected because read/write operations cannot implement atomic mutual exclusion. Browsers without Web Locks fail refresh safely before issuing the request. Ordinary token rotation does not broadcast another refresh cascade.
- **Boundary**: This synchronizes tabs in the same browser origin when Web Locks are supported. Server-side token revocation remains authoritative for other devices, browsers, or sessions. Two-tab behavior and deployed cookie rotation remain `PARTIALLY VERIFIED` until exercised against the live backend.

### Decision 12A: Authentication Dialog Keyboard and Focus Stability
- **Context**: The shared dialog effect depended directly on a caller-provided close callback and always focused the first focusable control. A parent rerender could therefore restart the effect and move focus from the password field to the first DOM control, the close button. Separately, the learner-route keyboard guard called `toLowerCase()` on `KeyboardEvent.key` without a runtime type check; password managers, IMEs, and synthetic events may omit that property.
- **Decision**: Store the latest close callback in a ref while the dialog lifecycle depends only on open state/ref identity, and support an explicit `data-dialog-initial-focus` target. Normalize keyboard keys only after confirming they are strings; an unknown key is unrestricted rather than fatal. Login marks its email input as the initial focus target.
- **Boundary**: Source regression coverage is added. Final password-manager, IME, mobile keyboard, and rendered-browser acceptance remains pending.

### Decision 13: API-Field Audit Uses Captured Backend Evidence
- **Context**: Read-only production captures on 2026-10-23 established exact DTOs for authentication, languages, references, MCQs, question lists, company reads, user progress lists, and institution search. The temporary account subsequently returned `401 Invalid Email or Password`, so no production mutation was attempted or inferred.
- **Decision**: Strictly map the captured `GET /language` field `languageName` (not an undocumented `name` alias) and company read fields `name`, `logo`, and `website` (not `companyName`, `logoUrl`, or `websiteUrl`). The MCQ path remains strict: it consumes and sends only `id`, `optionLabel`, `optionText`, and boolean `isCorrect`. Uncaptured mutation and detail contracts remain `UNKNOWN`.
- **Reason**: Captured DTOs permit targeted correction without inventing admin write contracts or deleting necessary compatibility behavior where the backend response remains unavailable.

### Decision 14: Do Not Retry a Known-Unauthorized Test-Case Read
- **Context**: A direct authenticated `GET /question/{id}/testCases` returned `401 Authentication required` on 2026-10-23, while `GET /question/{id}` returned the backend's separate `500 Question Fetch Unsuccessfull` error for a current catalog record.
- **Decision**: Numeric detail failures are propagated unchanged. A catalog row is never promoted to successful detail data, and no speculative test-case request follows the failure. The separate `POST /question/{id}/testCases` admin mutation is retained unchanged.
- **Benefits**: Removes a predictable failed request from each affected question-detail fallback without replacing server-owned cases with mock or browser data.

### Decision 15: List DTOs Are Not Detail DTOs
- **Context**: `POST /questions` provides list fields such as `difficultyName`, `topicName`, and `questionPlatform`, but does not establish the full admin `Question` DTO. Historical code constructed missing reference codes, platform aliases, and test cases from that list response.
- **Decision**: The problem-list mapper now consumes only captured list fields. `questionService.getById` makes the numeric detail request and propagates its error rather than fabricating a full result from the list fallback. Admin and user pages consume one API envelope layer (`response.data`) only.
- **Benefits**: A backend detail defect is visible and actionable, while list pages remain correctly populated from their actual API contract.

### Decision 16: Company Read DTOs Do Not Use URL Aliases
- **Context**: Live `POST /company/list` and `GET /company/{id}` records expose `logo` and `website`; the admin form and views incorrectly read/write local `logoUrl` and `websiteUrl` aliases.
- **Decision**: The shared company type, admin validation form, list/detail views, and company save payload use `logo` and `website` only. This exact request shape is `PARTIALLY VERIFIED` because no production mutation was made.
- **Benefits**: Read data is visible in admin editing and display paths without an alias fallback, and request construction is constrained to the server's observed entity names.

### Decision 17: Postman MCP Limitation Is Not Contract Evidence
- **Context**: Earlier sessions could inspect workspace resources but not execute live collection requests. On 2026-11-03 `getEnabledTools` reported the full 233-tool MCP surface; live read-only contract probes were executed with Postman CLI because the MCP collection itself is incomplete and contains legacy-host requests.
- **Decision**: Collection metadata remains discovery evidence only. Request/response claims require a completed live read or an executable repository test; unexecuted mutation contracts remain unverified.

### Decision 18: Async Lists Own Their Visible Query

- **Context**: Problem, aptitude, and admin catalog pages could retain records and totals from an earlier filter or page while a different request was pending. Rapid DSA admin selection changes could also allow a superseded section or question response to render under the new selection.
- **Decision**: An uncached query clears mismatched visible records and renders its existing skeleton state; same-query refreshes may retain data. Page controls lock while pending. DSA admin reads abort superseded sheet, section, linked-question, and question-option requests, and mutation handlers reject duplicate submissions.
- **Accessibility**: Filter choices are keyboard-operable toggle buttons. Shared destructive confirmations use safe initial focus, focus containment/restoration, unique accessible IDs, and scroll locking.
- **Verification boundary**: Reducer transitions and source interaction contracts are automated. Live authenticated admin mutations and assistive-technology browser sessions remain `PARTIALLY VERIFIED`.

### Decision 19: URL State, Scroll, and Loading Geometry

- **Context**: Company pagination was previously simulated by downloading every backend page and slicing a locally filtered array. Live probes later proved that `/company/list` supports pagination but ignores all attempted search fields and provides no industry filter contract.
- **Decision**: Company page state round-trips through the URL and each page change calls `/company/list`. Unsupported search and industry controls were removed rather than presented as server filters. Explicit page changes scroll the result boundary into view, while React Router's `ScrollRestoration` remains authoritative for route back/forward restoration. Route chunks, admin refreshes, DSA hierarchy loads, company modal subresources, and detail records use geometry-matched shimmer states until the owning response arrives.

### Decision 23: Server Pagination and Filter Ownership

- **Context**: Practice requested only `{ page: 1, limit: 100 }` and locally filtered/sliced the returned rows. Company lists loaded all 57 companies, and company detail tabs fetched fixed first pages (50 questions or 20 exams) before filtering locally. These patterns produced plausible but incomplete totals and controls that made no request.
- **Decision**: Every visible catalog page control now changes a request page. Every visible question/MCQ filter maps to an observed backend field and numeric reference ID. Practice uses only `level`, `topic`, `companies`, `searchText`, and `pageRequest`; QPF/platform remains response and authoring metadata because no platform request field is established. Company-detail MCQs use `subject`, `difficulty`, `companies`, `searchText`, and `pageRequest`. Unsupported company search/industry and client-only platform/difficulty-sort/status catalog filters are not shown. This is runtime-verified with read-only Postman probes and regression-tested at source-contract level.
- **Concurrency**: Problem queries begin in a layout effect so a changed URL cannot paint the previous query's rows for one frame. DSA hierarchy selection uses current-selection refs and abort ownership so a refresh cannot leave a downstream loader stuck.

### Decision 20: Dynamic Admin Dashboard Metrics & Code Execution Sandbox Overhaul

- **Context**: `/admin/dashboard` previously rendered static starter code hardcoded for Problem #1 ("Find the Largest Element from the Array") across all languages and problems. The question catalog in the sandbox clamped page loading to 25 items (`Math.min(totalPages - 1, 4)`), while problem detail and test case endpoints on Spring Boot periodically threw 500 or 401 for specific IDs (e.g. ID 6). Additionally, difficulty metrics hardcoded numerical indices (`[1]`, `[2]`, `[3]`) without matching reference codes (`DIFF`), and MCQ count queries crashed with 500 when passing empty filter arrays.
- **Decision**:
  - **Dynamic Starter Code**: Generated dynamically per selected problem title, ID, and runtime language (`java`, `python`, `cpp`, `javascript`). Question-specific working solutions are not bundled in the admin client.
  - **Scoped Code Drafts**: Preserves edited code drafts in local state indexed by `${questionId}_${languageId}`, preventing edits from being overwritten when toggling between problems or languages.
  - **Authoritative Question Loading**: Numeric detail errors remain errors; catalog/cache rows are not substituted as full detail DTOs. Test-case classification values are preserved only when supplied by the API/reference selection.
  - **Authoritative Metrics & Difficulty Resolution**: Dynamically maps difficulty levels through `useReferenceGroup('DIFF')` instead of assuming sequential IDs. A metric request is omitted when its API reference is unavailable; no legacy fallback ID is sent. Integrates `learningSheetService.getSheets` to populate the 8th metric card (`DSA Sheets`) in a balanced 4x2 grid.
  - **Safe MCQ Pagination Contract**: Sanitizes `adminMcqService.getMcqs` payload to include full `pageRequest` and empty filter arrays, preventing Spring Boot 500 NPEs.

### Decision 21: CodeRabbit Frontend Review Remediation Boundaries

- **Context**: The local CodeRabbit report grouped seven actionable frontend findings and used F-08 for two different UI concerns. Its F-09 claim treated the code-runner draft state as unused even though functional state updates read and preserve that cache.
- **Decision**: Confirm findings against source and callers before editing. `ProfileSettings` remains limited to session identity and `/userInfo/{userId}` fields. Authentication no longer decodes JWT expiry/roles for refresh or authorization routing: protected HTTP 401 drives refresh and backend response role drives UI routing. Question-bank recovery cannot publish partial pages as success.
- **Not applicable**: F-09 requires no code change because `_codeDrafts` is the previous-state value used by functional `setCodeDrafts` updates. Removing it would discard existing per-question/per-language drafts.
- **Boundary**: No Spring Boot implementation, endpoint, request field, or API contract was changed. The two F-08 descriptions are tracked independently: carousel background motion is covered with the carousel remediation, while mobile option alignment is covered in the aptitude UI.

### Decision 22: CodeRabbit N-01–N-08 Follow-Up Ownership

- **Theme ownership (N-01/N-02)**: `theme_pref` is authoritative in `userScopedStorage`. A legacy global theme may seed the guest scope without being consumed, then migrates once into an authenticated account scope and is removed. Direct setters and toggles use one scoped persistence path.
- **Profile continuity (N-03/N-04)**: Token-only session refresh actions preserve the current identity, fetched-null marker, and `/userInfo` cache; an explicit account change still clears them. The unsupported personal-edit modal was removed: the supplied user-info DTO does not establish profile-name, avatar, gender, date-of-birth, or college-ID mutations.
- **Runner concurrency (N-05/N-06)**: Catalog merges update a ref without retriggering question details. Reload, search, and load-more responses are generation-owned; superseding operations clear stale loading flags, empty searches preserve catalog pagination, and search filtering covers every service-matched list field. Per-question/per-language draft state remains required and regression-tested, so F-09 is still not applicable.
- **Accessibility and iconography (N-07/N-08)**: Reduced-motion users receive a truthful disabled-control label. Inactive carousel slides are inert, hidden from assistive technology, and excluded from the tab order. Aptitude correctness marks use `lucide-react` `Check` and `X` components.

### Decision 24: Authentication Contract and Data-Recovery Remediation Boundary

- **Context**: The supplied source audit identified authentication-contract violations, unsafe partial filtered-question recovery, a degraded question-detail fallback, unscoped company search recovery, synthesized classification metadata, and missing-identity paths that reported false empty data. Each claim was rechecked against active source and callers; project documentation and Postman artifacts were not treated as contract evidence.
- **Decision**: Filtered and paginated `/questions` recovery is accepted only when completeness is proven; numeric detail failures are never hidden by catalog rows. Authentication follows the backend-owned HttpOnly refresh-cookie contract, uses same-tab and cross-tab locking, and distinguishes refresh 401 from temporary failures. Missing required user IDs reject rather than returning fake empty data. Company-ID question requests never fall back to an unscoped text search.
- **Verification boundary**: Source and unit/runtime regression tests cover these frontend behaviors. The Spring Boot source was not present in the public repository and no live integration or mutation was executed; unprovided backend DTOs remain `UNKNOWN` and admin mutation endpoints remain `PARTIALLY VERIFIED`.

### Decision 26: User Profile (`/userInfo/{userId}`) Primary Key Resolution

- **Context**: When updating existing user academic details via `POST /api/v1/userInfo/{userId}`, transmitting `"id": null` causes Spring Data JPA / Hibernate to trigger an entity insert or null-key constraint violation resulting in HTTP 500 (`"Failed to save user profile"`, `"An unexpected error occurred"`).
- **Decision**: In `profileService.saveUserInfo` and `ProfileSettings.handleSaveAcademic`, if `payload.id` is not supplied or is null, the frontend automatically issues `GET /api/v1/userInfo/{userId}` to retrieve the existing record `id`, which is then attached to the `POST` payload (`"id": <id>`). For newly registered users with no existing `user_info` record, `id` remains `null`.
- **Verification**: Verified via `src/test/profile/profileService.test.ts` and `scripts/tests/userInfoProfile.test.mjs`.

---

## 3. Unresolved Questions & Future Work

0. **MCQ Option Data Is Missing for Existing Records**: `POST /mcq` on 2026-10-23 returned 10 records with option counts `4, 4, 4, 0, 0, 0, 0, 0, 0, 0`. `GET /mcq/4` likewise returned `options: []`. The frontend now checks detail when an affected question is opened, but a detail response with no options correctly remains unanswerable. Repair still requires populating those option rows through the admin authoring API or backend data migration, then verifying `GET /mcq/{id}` returns documented `options[].id`, `optionLabel`, `optionText`, and `isCorrect` fields.

1. **Backend Submission Patch**: Coordinate with backend engineering to add null safety checks to `TestCase.getType()` in Spring Boot code submission service to enable full submission execution.
2. **Real-Time Notification Websocket**: Currently notifications and progress updates are pulled via HTTP; evaluate Stomp/Websocket integration if live multi-user contests are introduced.
3. **Draft Features Activation**: The `/interviews` and `/roadmaps/:slug` features are toggle-gated behind `VITE_SHOW_COMING_SOON`. Once backend endpoints for roadmaps are finalized, toggle `VITE_SHOW_COMING_SOON=false` to promote them to production.
4. **Base Profile and Avatar Mutation**: `/user/profile` is unmapped in the available direct probes. Name/email are session-derived and read-only, and avatar editing is disabled until the backend exposes a verified mutation contract.
5. **High-Stakes Proctoring Contract**: A secure assessment mode requires backend-owned exam-session state, server-side attempt/time limits, signed audit events, and a reviewed proctoring/privacy policy. No such verified API contract is present in this repository.
6. **Refresh Cookie Works, but Login Exposes the Refresh Credential (live 2026-11-16)**: The earlier 2026-11-07 missing-cookie observation is superseded for the authorized account. A real Playwright Edge session observed the canonical HttpOnly/Secure/SameSite=None cookie, hard-reload refresh 200, token rotation, logout clearing, and post-logout refresh rejection. The reusable Postman CLI collection nevertheless found a `refreshToken` field in the successful login JSON body. The frontend discards it and never persists it, but the backend must remove refresh credentials from login/refresh JSON and keep them exclusively in `Set-Cookie` before release.
7. **Live Multi-Tab Rotation**: Run two real same-origin browser tabs against the deployed backend and verify that Web Locks allow only one in-flight refresh-cookie rotation, including simultaneous protected 401 responses. The automated lock test is not a substitute for observing real `Set-Cookie` behavior.
8. **Question-platform catalog filter**: The evidence-backed `POST /questions` schema contains only `level`, `companies`, `topic`, `searchText`, and `pageRequest`; it has no `platform`, `qpfId`, `qpfRefCode`, or equivalent field. QPF values are available for question display and authoring through `/referenceLibrary/refGroupCode/QPF`, but using them as an undocumented catalog payload field can silently return unfiltered results. A production platform filter requires a backend-defined request field plus a verified filtered response before it can be exposed in Practice.
9. **Roadmap question content is editorial, not API-backed**: `RoadmapDetails.tsx` currently contains static `node.problems` learning content. No verified roadmap-question API contract exists in `API_ENDPOINTS` or the canonical Postman evidence, so it is intentionally not presented as an API-backed Practice list or passed to `CodingQuestionTable`. A backend contract and a migration of that content are required before it can be called API-driven.
9. **Learning-sheet runtime authorization**: All documented learning-sheet calls use the protected central `apiClient`, so they attach the in-memory bearer token whenever the current session is restored. The 2026-11-16 administrator browser session rendered the learner DSA route after hard-reload restoration, but ordinary-USER authorization and mutation acceptance remain unverified.
10. **Company Slug Reached a Numeric Exam Endpoint (frontend repaired locally 2026-11-16; deployment pending)**: The deployed build was observed issuing `POST /company/tcs/exams/list` before catalog resolution, and the backend returned HTTP 500 for the nonnumeric path. `CompanyDetails` now waits for a positive numeric backend ID, cancels superseded reads, and the shared service rejects invalid IDs before transport. A Node 22 regression suite covers delayed resolution, route transitions, invalid records, and API failures. The changed production bundle was authenticated in Playwright Edge: `/companies/tcs` issued exactly one `POST /company/1/exams/list` (HTTP 200), no slug request, and an invalid company issued no exam request. The frontend repair is not live until deployed; backend ownership remains to return 4xx rather than 500 for malformed numeric path values.
11. **Local Production Preview Is Not Vercel-Route Equivalent**: Vite's preview fallback does not select the generated public route documents or `app.html`, and a production bundle pins the canonical API so localhost authentication is rejected by production CORS. Browser QA must use an actual Vercel preview or an explicit document-route mapper matching `vercel.json`; otherwise React hydration error 418 is a harness artifact rather than production evidence.
### Decision 25: Post-remediation CodeRabbit residual race and error-state fixes (2026-11-04)

- A login now claims authentication-session epoch ownership before its request without clearing an existing valid session. This makes an older refresh result stale while preserving protection from a later logout or newer login.
- OAuth provider error callbacks retain any existing authenticated Redux session instead of creating a cookie/Redux split-brain state.
- Admin dashboard difficulty-reference failures are reported once rather than copied into both reference and metric error channels.
- Refresh-thunk cleanup is epoch-owned, so an older failed refresh cannot clear or invalidate a newer login attempt.
- Practice-list request dependencies are stable by resolved filter value, preventing reference hydration from aborting and resending an equivalent `/questions` request.
- Profile loading always requests the session-owned profile even when no numeric user ID is available; numeric IDs remain required only for user-info and progress endpoints.
- Admin company autofill uses the complete paginated company catalog rather than only the currently visible admin table page.
- Sanitized `FormData` requests clear the inherited JSON content type so Axios/browser multipart handling supplies the required boundary.
- The legacy theme key is migration-only; all new guest/account preferences remain in `userScopedStorage`, and auth-status transitions reload the correct scope after startup refresh success or failure.

### Decision 26: Phase 1 frontend contract remediation boundary (2026-11-05)

- **Authentication**: `/institutions/search` is protected because the supplied Postman audit observed anonymous 401 and Bearer-authenticated 200. The detail endpoint remains unchanged because its authentication requirement was not separately re-verified.
- **MCQ list/detail split**: List rows without options remain valid catalog rows. Aptitude fetches `/mcq/{id}` only after the user asks to load that card's options; Company Preparation fetches detail when the solve modal opens. Detail errors remain visible and retryable, and an empty detail `options` array remains unanswerable.
- **Execution normalization and secrecy**: Observed `time`, `memory`, `errors`, `stderr`, `stdout`, `compileOutput`, `message`, and `status` fields are retained without assigning unverified units. Hidden-case input, expected output, actual output, and case diagnostic text are stripped in the shared normalizer. A normal-USER live `/submitCode` response was not available in this checkout, so actual backend hidden-value exposure remains `UNKNOWN`; frontend masking is not a substitute for backend access control.
- **Bookmark and dashboard truthfulness**: Server bookmarks omit `savedAt` when the backend omits it. Admin system information now reports configured authentication and the session-supplied role without claiming live token validation or RBAC health.
- **Question pagination boundary (M-03)**: Offset recovery, hard-coded historical counts, tail probes, micro-batching, and client-side filter recovery were removed because they amplified failures and fabricated success. Backend repair and complete authenticated pagination verification remain release requirements.
- **Evidence boundary**: The connected Postman workspace was inspected, but its fragmented legacy collections and embedded credential prevent treating it as a canonical executable contract. No production mutation or complete live acceptance run was performed during this remediation.

### Decision 27: Phase 1 truthfulness, stale-response, and accessibility boundary (2026-11-06)

- **API authority**: Question catalog rows resolve identity only; numeric detail and embedded test cases come from one authoritative detail response. The speculative test-case GET, dashboard catalog-detail fabrication, and hardcoded question-specific working solution were removed.
- **Isolation**: Identity-changing auth transitions reset protected slices, and problem/DSA reducers require exact request ownership before any cache write. Same-user refresh retains appropriate state without allowing a pre-logout response to repopulate it.
- **UI truthfulness**: Fake newsletter success, unsupported resource labels, unmeasured adoption/content totals, named unverified testimonials, simulated compiler success, and live-health claims were removed or replaced with explicitly illustrative/configuration wording.
- **Accessibility**: Shared dialog lifecycle behavior covers login, profile editing, company MCQ solving, and admin focus restoration. Admin form labels were statically associated with their controls and multi-control sections received group semantics; an assistive-technology/browser run remains required before production certification.
- **External release requirements**: Approved privacy/terms/legal content, deployed-header/browser validation, an update policy for immutable GitHub Action pins, sanitized canonical Postman artifacts, and live backend authorization/execution acceptance remain outside the evidence available in this checkout.

### Decision 28: Untrusted external-link rendering boundary (2026-11-07)

- **Context**: Admin forms validate newly entered website URLs, but company, institution, and exam records returned by the API may predate those validators or be modified outside this frontend. Rendering those stored values directly in `href` left the browser boundary dependent on backend data hygiene.
- **Decision**: `getSafeExternalUrl` is the rendering guard for API-supplied external anchors. It permits only credential-free HTTP(S), rejects protocol-relative, backslash, invalid-host, and non-web-scheme values, and upgrades legacy bare hostnames to HTTPS. `getSafeRemoteImageUrl` additionally requires HTTPS and rejects local/private/link-local targets before session avatars or website-derived logos can trigger passive browser requests. Unsafe values fall back to non-clickable text, initials, or local logo assets.
- **Verification boundary**: Source coverage and regression cases were added, but the final test/typecheck/lint/build/browser matrix has not been executed in an OS-level sandbox, so this remediation remains `PARTIALLY VERIFIED`.

### Decision 29: Phase 1 boundary hardening and cache supersession (2026-11-07)

- **Network authority**: Production API and OAuth destinations are pinned to `https://api.connect2code.in`; build-time configuration cannot redirect authenticated traffic to an arbitrary origin. Development/preview overrides remain available only in local mode.
- **Account isolation**: User-scoped storage now versions and encodes the complete canonical identity instead of truncating it to a collision-prone 32-bit FNV value. Legacy hash keys are not read into the new scope because doing so could reintroduce collision data.
- **Untrusted DTOs and errors**: Error messages/status codes are type-guarded before string operations. MCQ pages/details and company exam/role/section payloads are mapped before rendering, and text company routes reject catalog records without a numeric backend ID instead of recursively reloading the catalog.
- **Request ownership**: Reference/language invalidation clears stale request ownership and forced refreshes can supersede in-flight reads. Admin question/MCQ detail controllers now reach the transport. Company practice data is lazy by selected tab; the admin company modal loads only its active tab, cancels on switch/close, and reads exam pages sequentially rather than with unbounded fan-out. Admin Questions owns one abortable company catalog request and passes that result into its form instead of downloading the same catalog again when the modal opens.
- **Sensitive browser output**: Expected API failures retain visible error/retry state without logging raw transport objects. Avatar and external links are HTTP(S)-guarded; avatar requests suppress the referrer.
- **Verification boundary**: Regression cases and static graph extraction cover these changes, but the full executable verification matrix and live backend/browser acceptance remain pending.

### Decision 30: Admin question pagination and taxonomy failure boundaries (2026-11-07)

- **Pagination authority**: A successful `/questions` response must carry authoritative non-negative totals and page identity through either the observed `pageNumber`/`pageSize` fields or Spring `number`/`size` aliases. The shared admin question boundary rejects missing or invalid metadata rather than allowing the admin table to calculate plausible totals from one page.
- **Dynamic filters and forms**: Admin difficulty, topic, and company filters expose their loading/failure state and retry the owning source. A failed reference-library read disables only an empty affected filter. In question authoring, reference failure disables Save but never traps the administrator in the dialog; Cancel remains available.
- **Verification boundary**: Targeted service tests cover metadata rejection and alias normalization. Live reference-cache recovery and authenticated admin browser journeys remain pending.

### Decision 31: Admin question/reference action truthfulness (2026-11-11)

- **Independent contract evidence**: A new personal Postman workspace was built from active source and live UI behavior, with blank secret variables and mutation guards. No previous collection or documentation was used to infer request shapes.
- **Live read/action evidence**: The production admin session exercised question search, inspection, edit hydration, local test-case editing/cancel, sample execution, full-suite execution, reference group switching, create/edit dialogs, refresh, and hard-delete confirmation without changing production records.
- **Company association removal**: The backend change described here replaces the join-table company set on update, including an empty `companies` array. The frontend had still blocked removal at save time; on 2026-11-30 it was changed to submit the complete selected set when removing an association. Persistence against production remains unverified in this checkout.
- **Runtime draft isolation**: Admin code drafts are keyed by question and language in memory, preventing source from one problem/runtime from leaking into another execution action.
- **Delete transport boundary**: Reference hard-delete accepts both a successful API envelope with `data: null` and an HTTP 204 with no response body. Any non-null body remains a contract error.
- **Mutation evidence boundary**: Production create/update/test-case-save/hard-delete operations were not executed, so those persistent actions remain `PARTIALLY VERIFIED` rather than claimed as live-proven.

### Decision 32: Production Logout Lifecycle, Full Cookie Sweeper, and RouteErrorBoundary Recovery (2026-11-11)

- **Root Cause Analysis**:
  1. *Unmount Lifecycle Collisions*: Triggering client-side `navigate('/')` while dispatching `logoutUser()` caused in-flight protected requests and deep component trees (e.g. Monaco editor, Admin tables) to re-render in an unauthenticated state (`user: null`) mid-navigation. If any unmounting component or hook rejected, React Router caught the exception in `RouteErrorBoundary`.
  2. *Error Boundary Trapping*: In `RouteErrorBoundary`, "Back to Home" and "Return home" were rendered as client-side `<Link to="/">` components. Inside a top-level error boundary, React Router's router state latches on error; client-side navigation to `/` failed to clear the boundary, keeping the user stuck on the HTTP 500 error screen.
  3. *Cookie Residuals*: Previous cleanup only removed specific static token keys (`accessToken`, `token`, `jwt`), leaving arbitrary cookies or session keys untouched.
- **Architectural Resolution**:
  1. *Centralized Logout Helper*: Created [`src/features/auth/utils/logoutHelper.ts`](../../src/features/auth/utils/logoutHelper.ts) (`executeAppLogout`). It purges in-memory credentials, sweeps all readable browser cookies, cleans `sessionStorage`, sets a transient `c2c_logout_notice` flag, and executes `window.location.replace('/')`. This guarantees a clean browser reset where all components cleanly remount from scratch.
  2. *Full Cookie Sweeper*: Implemented `clearAllReadableCookies()` in `tokenStorage.ts` to parse `document.cookie` dynamically and expire every readable cookie across all path and domain combinations (while preserving backend-owned HttpOnly refresh cookies for server-side revocation).
  3. *Post-Logout Notification*: On fresh `/` mount, `Landing.tsx` detects `c2c_logout_notice`, cleans the flag, and displays the standard "Logged out successfully" toast.
  4. *RouteErrorBoundary Hard Reset*: Replaced client-side `<Link>` tags in `RouteErrorBoundary.tsx` with top-level `window.location.href = '/'` handlers, ensuring "Back to Home" and "Return home" cleanly escape any latching router error.

## Legal, Privacy, and Compliance Dependencies (2026-11-17)

- **Owner identity/contact blocker:** The repository contains no verified legal operator name, address, support email, privacy/grievance contact, accessibility contact, security-report channel, or copyright notice channel. Public pages disclose this honestly; production launch still requires owner/legal completion.
- **Backend rights blocker:** There is no verified account deletion, complete export/portability, privacy case, retention, backup, or deletion-propagation contract. `/data-rights` clears only the active account's device-local scope.
- **Consent decision:** No cookie banner or preference manager is implemented because the source contains no optional analytics/advertising/tracking. Required auth and user-requested feature storage continue without artificial consent. Reassess before adding any non-essential storage or third-party tracking.
- **Third-party minimization:** Google Fonts and cdnjs Font Awesome load from remote origins. Self-hosting or local replacement remains recommended to reduce browser disclosure and simplify policy obligations.
- **Age/children blocker:** No verified age gate or parental-consent flow exists. The service owner must decide the permitted age range and implement applicable child-data safeguards.
- **Content-rights blocker:** Bundled company logos, referenced problems, questions, explanations, fonts, icons, and images need an owner-maintained license/provenance/attribution register.
- **Accessibility evidence:** Current UI includes multiple accessibility measures, but no independent WCAG 2.2 AA conformance audit exists. Assessment-integrity restrictions need accommodation and legal/UX review.
- **Admin external URL boundary:** The 2026-11-17 audit found that admin question details and reference-logo renderers trusted legacy API URL fields after form-time validation. Both renderers now apply the shared final-boundary link/image policies; bounded browser verification remains pending under the audit sandbox constraint.
- **Development-tool dependency advisories:** On 2026-11-17, `npm audit --package-lock-only --ignore-scripts --omit=dev --audit-level=high` passed with 0 production vulnerabilities. The complete graph audit reported 21 development-tool findings (8 high, 13 moderate), primarily through Newman's Postman runtime tree (`@faker-js/faker`, `node-forge`, `underscore`, `qs`, `uuid`, `jose`, and `csv-parse`) plus a TypeScript-ESLint `minimatch` advisory. npm proposes a breaking Newman downgrade, so no blind `npm audit fix --force` was applied. The isolated CI workflow records the complete audit and fails its final security gate until dependencies are upgraded or a documented exploitability exception is approved.
