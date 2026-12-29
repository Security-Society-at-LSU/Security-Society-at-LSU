# Security Society at LSU

![Next.js](https://img.shields.io/badge/Next.js_16-000?logo=nextdotjs&logoColor=white)
![React](https://img.shields.io/badge/React_19-61DAFB?logo=react&logoColor=black)
![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL-3ECF8E?logo=supabase&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS_4-06B6D4?logo=tailwindcss&logoColor=white)
![License](https://img.shields.io/badge/License-Apache_2.0-blue.svg)

The official web platform for the Security Society at LSU. It combines club information and event scheduling with a multi-competition Capture the Flag platform, authenticated player profiles, and protected administration tools.

## Club Information

- **Website:** [www.cyberclublsu.com](https://www.cyberclublsu.com/)
- **Meetings:** Fridays, 6:00–7:30 PM
- **Location:** PFT 1225
- **Contact:** [securitysocietylsu@protonmail.com](mailto:securitysocietylsu@protonmail.com)

## Features

### Public club experience

- Recruitment-first homepage with Discord and CTF actions plus a featured event
- Club events at `/events`
- CTF directory at `/ctf`, linked from the navbar
- Timezone-aware event listings with optional banner images
- About page with officer profiles loaded from Supabase Storage
- Optional Discord server preview and invite link
- Interactive “Spot the Phish” exercise at `/QR`
- Hidden browser-based RON terminal easter egg
- Responsive cyber-themed interface with reduced-motion support

### CTF platform

- Multiple competitions with scheduled start/end times and active-state controls
- Eight challenge categories: web, crypto, forensics, pwn, reversing, misc, OSINT, and steganography
- Easy, medium, hard, and insane difficulty levels
- Server-side flag verification with case-sensitive or case-insensitive matching
- Expected challenge flags stored as SHA-256 hashes; submitted attempts retained for admin review
- Up to three paid hints per challenge, with deductions capped so a solve retains at least 10% of its original value
- Optional attempt limits, challenge attachments, challenge URLs, visibility controls, and custom ordering
- Ranked leaderboards with solve-time tiebreakers and first-blood detection
- Per-user solve and hint progress

### Authentication and administration

- Supabase email/password signup, login, logout, and password reset
- User profiles with required username and full name before CTF participation
- Admin dashboard with competition, challenge, submission, and success-rate statistics
- Competition and challenge management
- Event management with timezone conversion and image upload validation
- Submission review with status filters and pagination
- Competition owner, editor, and viewer collaboration roles
- Admin routes protected by server-side authentication and profile checks

### Security controls

- Row-Level Security policies for profiles, CTF data, collaborators, solves, hints, submissions, and events
- Database-side flag verification and scoring through PostgreSQL functions
- `SECURITY DEFINER` helpers with fixed search paths for non-recursive authorization checks
- Content Security Policy and additional browser security headers
- Auth and CTF request throttling in middleware

> [!NOTE]
> The current rate limiter is an in-memory, per-instance implementation. It is suitable for development or a single long-lived instance, but production serverless deployments should replace it with a distributed store such as Redis or Vercel KV.

## Tech Stack

| Layer | Technology |
| --- | --- |
| Framework | Next.js 16 App Router with React Compiler |
| UI | React 19 and Tailwind CSS 4 |
| Database | Supabase PostgreSQL with Row-Level Security |
| Authentication | Supabase Auth through `@supabase/ssr` |
| Storage | Supabase Storage for officer and event media |
| Analytics | Vercel Analytics |
| Deployment | Vercel; Docker development environment included |

## Application Routes

| Route | Purpose |
| --- | --- |
| `/` | Recruitment-focused landing page with Discord/CTF actions and the next event |
| `/events` | Upcoming club events |
| `/ctf` | Active CTF competition directory |
| `/training` | SSL members’ private eCTF lessons, setup guide and self-reported progress |
| `/training/roster` | Instructors’ progress and help requests |
| `/training/access` | Managers’ email roster and role controls |
| `/ctf/[competitionId]` | Competition challenges, progress, and leaderboard preview |
| `/ctf/[competitionId]/leaderboard` | Full competition leaderboard |
| `/about` | Club information and officer profiles |
| `/QR` | Interactive phishing-awareness exercise |
| `/login` | Login, signup, and password-reset request |
| `/account` | User profile management |
| `/reset-password` | Password update after a reset email |
| `/admin/*` | Protected event, competition, challenge, and submission management |

## Project Structure

```text
src/
├── app/                       # App Router pages, layouts, route handlers, and server actions
│   ├── admin/                 # Protected administration console
│   ├── auth/                  # Email confirmation and sign-out handlers
│   ├── ctf/                   # Competition directory, detail, leaderboard, and CTF actions
│   ├── events/                # Upcoming club event listings
│   └── QR/                    # Phishing-awareness exercise
├── components/
│   ├── admin/                 # Admin forms and controls
│   ├── ctf/                   # Challenges, flags, hints, and leaderboards
│   ├── phishing/              # Spot-the-Phish experience
│   └── ron/                   # Hidden terminal and virtual filesystem
└── hooks/                     # Client-side Supabase and Storage hooks

utils/
├── auth/                      # Server-side auth/profile guards
├── events/                    # Visible-event query, live-CTF lookup, date formatting
└── supabase/                  # Browser, server, and middleware clients

supabase/
└── migrations/                # Ordered PostgreSQL migrations 001–008
```

## Database

The migrations create seven application tables and extend an existing `profiles` table:

| Table | Purpose |
| --- | --- |
| `profiles` | Usernames, names, email lookup, avatar metadata, and admin status |
| `ctf_competitions` | Competition schedule, rules, state, and ownership |
| `ctf_challenges` | Challenge content, flag hashes, hints, points, and limits |
| `ctf_submissions` | Correct and incorrect player attempts |
| `ctf_solves` | Successful solves and awarded points |
| `ctf_hint_unlocks` | Per-user hint unlocks and point deductions |
| `ctf_competition_collaborators` | Editor/viewer access to competitions |
| `events` | Club event schedules, visibility, image paths, and optional CTF competition links |

Key PostgreSQL functions include:

- `hash_ctf_flag()`
- `verify_ctf_flag()`
- `get_competition_leaderboard()`
- `unlock_hint()`
- `is_admin()`
- `is_competition_owner()`
- `is_competition_collaborator()`
- `is_competition_active()`

## Local Development

### Prerequisites

- Node.js 22 recommended, matching the included Docker image
- npm and a Supabase project
- An existing public `profiles` table keyed to `auth.users`

The migrations expect `profiles` to support the fields used by the application, including `id`, `email`, `username`, `full_name`, `avatar_url`, and `is_admin`. The base `profiles` table/trigger is not created by this repository; migration 001 adds `is_admin` to an existing table.

### 1. Install dependencies

```bash
npm install
```

### 2. Configure the environment

```bash
cp .env.example .env.local
```

Required for the application:

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
```

Required for password-reset redirects:

```env
NEXT_PUBLIC_SITE_URL=http://localhost:3002
```

Optional integrations:

```env
NEXT_PUBLIC_DISCORD_SERVER_ID=your-discord-server-id
NEXT_PUBLIC_DISCORD_INVITE=https://discord.gg/your-invite
NEXT_PUBLIC_OFFICER_BUCKET=officers
```

Restart the development server after changing any `NEXT_PUBLIC_*` value because those values are included in the browser bundle at build time.

### 3. Apply database migrations

Apply the SQL files in `supabase/migrations/` in numerical order, from `001_ctf_system.sql` through `012_training.sql`. See **Private training** below before enrolling anyone.

> [!CAUTION]
> Migration 003 recreates the `events` table. Review and adapt it before applying the migration sequence to a database that already contains event data.

Migration 009 adds the `events.timezone` column used by the event form and public event schedule. Existing events default to `America/Chicago`.

Migration 010 idempotently ensures `events.image_path` exists in environments where migration 008 was not applied.

Migration 011 adds nullable `events.ctf_competition_id`, referencing `ctf_competitions.id` with `ON DELETE SET NULL`. Apply it before attaching competitions in the admin console. Existing events stay unlinked, and deleting a competition keeps its events. Public event listings continue working before the migration is applied.

In **Admin → Events → New/Edit**, select an optional CTF competition and provide an end time after the event starts. Hidden competitions can be attached in advance but their public links appear only after the competition is made visible. Choose **No CTF attached** to remove the link.

The homepage features the first visible current or upcoming event by start time. While that event is live, the card shows **Open CTF**, which goes to `/ctf/[competitionId]` when the event links a visible competition and to `/ctf` otherwise. An upcoming event shows its start time and **All events**. The events listing also shows each available linked CTF, including for upcoming events. The event schedule controls the featured card; competition schedules still control submissions. Linking an event does not change competition permissions or submission times. The featured card is evaluated when the homepage is rendered; an already-open page needs a refresh to reflect schedule changes.

Run `npm test` for event, CTF, catalog and training database checks. The training tests run migration 012 against an isolated PostgreSQL instance (PGlite), not your linked Supabase project. `npm run test:ui` uses a local authentication fixture and sample lessons; it does not require private range access.

Migration 008 adds the event image path but does not create the Storage bucket. In Supabase Storage, create a public `event-media` bucket with:

- Maximum file size: 5 MB
- Allowed types: JPEG, PNG, WebP, and GIF
- Public read access
- Authenticated admin insert, update, and delete policies

Create the officer-photo bucket named by `NEXT_PUBLIC_OFFICER_BUCKET` separately and configure its read policy as needed.

### 4. Configure authentication

Set `NEXT_PUBLIC_SITE_URL` to the app origin. In Supabase Auth, add `/account`, `/reset-password`, `/training`, and `/training/*` for each trusted app origin to the redirect allow list. Set **Site URL** to the app origin that should handle email confirmations.

For **Confirm signup**, use this email link so a new member can open a lesson after confirming, including in another browser:

```html
<a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&amp;type=email&amp;next={{ .RedirectTo }}">Confirm your email</a>
```

The app accepts only known training pages as return destinations. Other destinations fall back to `/account`. Email confirmation does not grant training access.

To grant admin access, set `profiles.is_admin` to `true` for the appropriate user. Admin users must also have a completed username and full name.

### Private training

Apply `012_training.sql` after the existing `profiles` table is available. Supabase email confirmation must be enabled. To bootstrap a manager, a database operator runs this once for the intended verified account, checking that exactly one row is returned:

```sql
insert into public.training_members (email, user_id, member_role)
select lower(email), id, 'manager' from auth.users
where id = '<verified account UUID>'::uuid and email_confirmed_at is not null
returning email;
```

In **Training → Manage access**, enter a member's account email and select Student or Instructor. Pending entries activate when the member opens Training after confirming the email. No invitation is sent. Instructors can see usernames and self-reported results, not the email list. Revoking access retains progress. A website admin is not automatically enrolled.

After a student or instructor changes their email, grant the **new verified address** and select the intended role. This keeps their progress and replaces any unclaimed entry for that address, including a revoked one. The old address can be revoked, but not restored or promoted. If the new address is already bound to another account, or a manager needs a change, ask a database operator to check both account IDs. Do not delete a claimed membership: that also deletes its progress.

For local lessons set `TRAINING_RANGE_DIR` to the absolute path of a private range checkout. On Vercel set `TRAINING_RANGE_TOKEN` to a server-only fine-grained token with read-only Contents permission on the range repository alone. Set `TRAINING_RANGE_REF` to the same revision as your checkout (defaults to `main`). Use a revision containing all eight modules. Do not expose the token to client code or untrusted preview builds. Lesson access does not grant GitHub permissions; students also need read access to download the local tools.

The range README lists modules 00–07. If a row is missing or malformed, the other lessons stay accessible. For a repeatable deployment, pin `TRAINING_RANGE_REF` to a tested commit containing all eight lessons and the setup guide.

### 5. Run the application

```bash
npm run dev
```

Open [http://localhost:3002](http://localhost:3002).

## Available Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the Next.js development server |
| `npm run build` | Create a production build |
| `npm start` | Run the production build |
| `npm run lint` | Run ESLint |

### Docker development

```bash
docker compose up --build
```

The Compose configuration mounts the repository into the Node 22 container and exposes the application on port 3002.

## Deployment

The production site is deployed through Vercel Git integration. Configure the same environment variables in the Vercel project and add the production domain to the Supabase Auth redirect allow list.

For event images, create the `event-media` bucket and policies in the production Supabase project. For officer images, configure `NEXT_PUBLIC_OFFICER_BUCKET` and its corresponding bucket.

The middleware rate limiter is not shared across Vercel instances; use a distributed implementation before treating it as a production-grade abuse control.

## License

Licensed under the [Apache License 2.0](LICENSE).

## Maintainer

**Carter Hendricks** — Webmaster, Security Society at LSU

- GitHub: [@hndrxc](https://github.com/hndrxc)
- LinkedIn: [carter-dell-hendricks](https://linkedin.com/in/carter-dell-hendricks)
