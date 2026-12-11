# Incubyte Software Craftsperson Intern – Event Ticket Booking System
## Full Chat Export & Strategy Document

**Exported:** 2026-12-11  
**Purpose:** Complete record of discussion + recommended end-to-end strategy for the Incubyte TDD Kata assessment.

---

## 1. Assignment Context (TDD Kata: Event Ticket Booking System)

**Objective**  
Design, build, and test a full-stack Event Ticket Booking System. Tests skills in API development, database management, frontend implementation, testing, and modern development workflows (including AI tools).

### Core Requirements

#### Backend API (RESTful)
- Technology choices: Node.js/TypeScript (Express/NestJS), Python (Django/FastAPI), or Ruby (Rails)
- Database: Real database required (PostgreSQL, MongoDB, SQLite). In-memory not sufficient.
- Authentication: Register + Login with token-based auth (JWT)
- Endpoints:
  - Auth: `POST /api/auth/register`, `POST /api/auth/login`
  - Events (Protected):
    - `POST /api/events` (Admin only)
    - `GET /api/events`
    - `GET /api/events/search` (name, venue, category, date range, price range)
    - `PUT /api/events/:id` (Admin only)
    - `DELETE /api/events/:id` (Admin only)
  - Bookings (Protected):
    - `POST /api/events/:id/book` – body: `{ "tickets": 2 }`
    - `POST /api/events/:id/add-seats` – body: `{ "seats": 50 }` (Admin only)
    - `GET /api/bookings/me`
    - `POST /api/bookings/:id/cancel`

**Event fields:** unique ID, event code, name, venue, category, date/time, ticket price, seats available.

**Business rules:**
- Unique event code (reject duplicates with clear error)
- Ticket count ≥ 1, integer, ≤ seats available
- No booking of past events
- Booking stores: user, event, tickets, total price (price at booking time × tickets), booking datetime, status (confirmed/cancelled)
- Cancel only by owner, only before event starts; returns seats; cannot cancel twice

#### Frontend (SPA)
- HTML5, CSS3, Tailwind, React
- Registration & login
- Dashboard of upcoming events
- Search & filter
- Book button (quantity selector; disabled if sold out or past)
- My Bookings page with Cancel
- Admin UI for add/update/delete events + add seats
- Visually appealing, responsive, good UX

### Process & Technical Guidelines
1. **TDD** – Write tests before code. Clear Red-Green-Refactor in commit history. High meaningful coverage.
2. **Clean Coding** – SOLID, readable, maintainable, well-documented.
3. **Git** – Frequent commits with clear, descriptive messages.
4. **AI Usage Policy (Critical)**  
   - Encouraged and expected.  
   - For every commit where AI was used: add co-author trailer.  
   - README must have detailed section **"My AI Usage"** (tools used, how used, reflection).  
   - Put full AI chat history in `/prompts/` folder (raw exports, not summarized).  
   - Be ready to discuss AI usage in interview.

### Deliverables
- Public GitHub repo **or** Git bundle
- Comprehensive README (setup, screenshots, My AI Usage, test report)
- Full raw prompt history in `/prompts/`
- (Optional) Live deployed link
- **Fresh repository only** – first commit after receiving the assessment. No reuse of prior Incubyte katas.

---

## 2. Job Description Summary (Software Craftsperson Apprentice / Intern)

- 6-month internship starting Jan 2027  
- 1 month onsite (Pune/Ahmedabad) + 5 months remote  
- Stipend: ₹25,000/month  
- FTE conversion: 6–8 LPA based on performance  
- Eligible: 2026 / 2027 graduates  

**Core values & practices:**  
Software Craftsmanship, eXtreme Programming, TDD, Clean Code, Pair Programming, Peer Reviews, Frequent Releases, Full-stack ownership, AI-augmented craft with testing discipline.

**Looking for:**  
Basic proficiency in Java, REST APIs, React, Ruby on Rails, TDD. Interest in Bootstrap, JS, HTML/CSS, Python, Angular. Comfort with AI tools (Claude Code, Copilot) used thoughtfully with strong testing. OOP, DSA, Agile/XP, source control, etc.

---

## 3. Candidate Context (from tailored resume)

- Recent B.E. (AI & Data Science, 2026), CGPA 7.38  
- Strong signals: Java, Python, React, automated tests + CI, 81 merged PRs across 69 OSS projects (including Java work in Infinispan, Keycloak, Jetty)  
- Experience: AWS Intern (Cognizant), Backend Intern (Smartcard AI – Flask + LLM APIs)  
- Projects: E-Commerce Microservices (Spring Boot + Kafka + 150 tests), Warehouse Dashboard (React + FastAPI), FlowBit LLM pipeline (81 tests)  
- AI tools already in use: Claude Code, Cursor, GitHub Copilot (with testing discipline)

---

## 4. Full Recommended Strategy (to maximize shortlist odds)

**Goal:** Stand out among ~2000 applicants for ~20 shortlist spots by making the *process and evidence of craft* undeniable.

### Differentiation Principles
- Process is the product here. Commit history must visibly show Red-Green-Refactor.
- AI co-authorship trailers on every relevant commit + raw `/prompts/` folder are mandatory filters.
- High-quality tests on the business rules matter more than flashy UI.
- Fresh repo only. First commit after assessment receipt.
- Document AI use honestly and in detail.

### Recommended Stack
- **Backend:** Python + FastAPI (aligns with existing FastAPI/Flask + pytest experience)
- **DB:** PostgreSQL + SQLAlchemy + Alembic
- **Auth:** JWT
- **Frontend:** React + TypeScript + Tailwind (required)
- **Testing:** pytest + coverage (backend heavy), light frontend tests
- **CI:** GitHub Actions
- **AI:** Claude Code as primary tool (you already have the subscription)

### End-to-End Execution Plan

**Day 0 – Setup**
1. Create brand-new public GitHub repo.
2. First commit: skeleton + README outline + `.gitignore` + `/prompts/` folder.
3. Initialize FastAPI backend + Vite React TS + Tailwind frontend.
4. Docker Compose for PostgreSQL.
5. Basic CI skeleton.

**Days 1–3 – TDD Backend (highest leverage)**
- Domain models + pure business rules first.
- Strict Red → Green → Refactor for every rule (unique code, ticket validation, seat decrement, past-event block, cancel rules, price snapshot).
- Then auth, then endpoints in dependency order.
- Commit after every meaningful green + refactor.
- Use Claude Code heavily for test skeletons and implementation suggestions — always review, run tests yourself, and dump full sessions into `/prompts/`.

**Days 3–5 – Frontend**
- Auth flows → Event list + search → Book flow → My Bookings + Cancel → Admin section.
- Focused components, good loading/error/empty states.
- Frequent commits with co-author trailers when AI helped.

**Days 5–7 – Integration, Polish, Docs**
- Wire everything, real error handling.
- GitHub Actions running tests + coverage.
- Screenshots.
- Expand “My AI Usage” section with concrete examples and reflection.
- Optional: deploy (Vercel + Render/Railway + managed Postgres).

**Final Checks**
- `git log` narrates the TDD journey.
- Every AI-assisted commit has co-author trailer.
- `/prompts/` is complete and raw.
- All business rules have tests that would fail if broken.
- README is the strongest single artifact a reviewer will read.

### Comparison vs Typical Submissions

| Dimension       | Typical Candidate                  | Recommended Approach                          | Advantage                          |
|-----------------|------------------------------------|-----------------------------------------------|------------------------------------|
| AI Usage        | Vague or hidden                    | Full co-author trailers + raw prompts + reflection | Matches policy exactly            |
| TDD Evidence    | Tests after or sparse              | Visible Red-Green-Refactor in history         | Core of the kata & JD             |
| Commit Style    | Few large commits                  | Many small narrative commits                  | Signals XP mindset                |
| Scope           | Try to do everything               | Deep core rules + clean structure             | Less brittle, higher quality      |
| Documentation   | Minimal README                     | Comprehensive + AI section + working setup    | Easy for reviewers to evaluate    |
| Stack Choice    | Whatever AI suggested first        | Conscious choice aligned with experience + JD | Shows judgment                    |
| Freshness       | Sometimes reuse prior work         | Brand new repo, post-assessment first commit  | Avoids instant reject             |

Most people will ship a working demo. Very few will ship *clear evidence of craftsmanship process*. That is the filter.

---

## 5. Immediate Next Action

1. Create the new empty GitHub repository.
2. Clone it.
3. Make the first commit (skeleton + README outline + `/prompts/` folder).
4. Set up FastAPI skeleton + one failing test.
5. Start the first real TDD cycle (e.g. unique event code rule) with Claude Code and dump the full session into `/prompts/`.

After the first cycle, return with the current state (or the next specific prompt you plan to give Claude Code) for refinement.

---

## 6. Notes on This Export

This file contains:
- The full assignment requirements
- The relevant JD summary
- The complete recommended strategy discussed in the chat
- Comparison table and execution plan

It does **not** contain the original LaTeX resume source or any private credentials.

You can copy this file into your assessment repository (e.g. under `/docs/` or keep it private) if useful for your own reference. Do **not** submit this strategy document as part of the assessment deliverables unless you intentionally want to.

---

*End of export.*
