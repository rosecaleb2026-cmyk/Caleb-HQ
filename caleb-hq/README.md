# Caleb HQ

A private productivity workspace for Caleb and invited collaborators. React, Vite, TypeScript, Tailwind CSS, and Supabase run behind a static GitHub Pages site. This repository contains no account credentials or private workspace records.

## Deploy on free hosting

1. Create a **new public GitHub repository** named `caleb-hq` under your own account. GitHub Free supports Pages from public repositories. Put the **contents** of this directory at the repository root, including `.github`, and use the `main` branch. Keep actual notes, financial records, passwords, and environment files out of Git.
2. Create a **new Supabase Free project** called Caleb HQ. Use this project exclusively for this app. Choose a region and store the database password privately. In the SQL Editor, paste and run `supabase/migrations/001_workspace.sql` once, in full. It runs in a transaction. It expects a fresh project with the default `supabase_realtime` publication.
3. In Supabase Authentication settings, enable email/password, disable **Allow new users to sign up**, and disable anonymous sign-ins. Set the Site URL and redirect allow list as described below.
4. In GitHub, open **Settings → Secrets and variables → Actions → Variables**. Add `VITE_SUPABASE_URL` (the project's HTTPS API URL) and `VITE_SUPABASE_PUBLISHABLE_KEY` (the key beginning with `sb_publishable_`). Both values are public by design. Only these two variables belong in the frontend. Keep all secret keys, service-role keys, and database passwords out of GitHub Pages and Vite variables.
5. In GitHub **Settings → Pages → Build and deployment**, select **GitHub Actions**. Push to `main`, or run **Actions → Deploy Caleb HQ → Run workflow**. The workflow installs the locked dependencies, type-checks, builds, and publishes the static bundle. The deployment environment shows your URL. Rerun after changing build-time variables.
6. Set up the accounts below. Open `https://YOUR-ACCOUNT.github.io/caleb-hq/` to sign in. GitHub supplies the HTTPS address. No domain purchase is necessary.

Free services have quotas and availability limits. Review the [GitHub Pages documentation](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages) and [Supabase plan limits](https://supabase.com/pricing).

## Auth redirects and individual accounts

For a repository named `caleb-hq`, set the Supabase **Authentication → URL Configuration → Site URL** to:

```text
https://YOUR-ACCOUNT.github.io/caleb-hq/
```

Add the following exact **Redirect URLs**, replacing the account and repository name with your real values:

```text
https://YOUR-ACCOUNT.github.io/caleb-hq/
https://YOUR-ACCOUNT.github.io/caleb-hq/?reset=1
http://localhost:5173/
http://localhost:5173/?reset=1
```

The localhost entries are for optional local development. Use the trailing slash before the query string. For a root Pages repository named `YOUR-ACCOUNT.github.io`, drop `caleb-hq/` from the production URLs. You can remove localhost entries after development. Keep auth links pointed at the site root so Supabase can consume the confirmation fragment before the app begins hash navigation. See [Supabase Auth redirects](https://supabase.com/docs/guides/auth/redirect-urls).

In the **dedicated** project's Authentication → Users screen, invite Caleb and Marco using their individual email addresses. Each opens their link and chooses a password. Alternatively use the dashboard's Create user action with individually assigned passwords and confirmed email addresses. Supabase's default email sender may restrict recipients or volume. Configure an email provider in Supabase for invitations and recovery delivery if needed. Treat its SMTP credentials as server secrets.

Copy each new user's UUID from Authentication → Users. Paste this into the SQL Editor **after replacing both UUID placeholders**:

```sql
insert into public.profiles (id, name, is_admin) values
  ('REPLACE_WITH_CALEB_AUTH_UUID'::uuid, 'Caleb', true),
  ('REPLACE_WITH_MARCO_AUTH_UUID'::uuid, 'Marco', false);
```

An invited account needs its profile before creating records. A collaborator gets only their own private records and explicitly shared project contents. To invite someone later, repeat the dashboard invitation and insert their profile with `is_admin=false`. Account invitation is an operator action in Supabase. It never requires a privileged key inside the website.

## Start using the workspace

- **Dashboard** shows saved work, local time, overdue tasks, upcoming deadlines, goals, and recent changes. Customize toggles widgets and changes their order. Theme and widget preferences persist on the device.
- **Projects** starts empty. Create a project and use **Add member** in its overview to give Marco access. Keep a project private by leaving its membership empty. Project editors can use list, Kanban, and calendar views, add milestones, write comments, and link goals. The project owner edits its overview. Caleb can grant and revoke membership on projects he owns.
- **Checklists** groups tasks by project. Selecting **Private · only me** keeps a task personal. Set the project when creating a task. Assignment identifies responsibility. Project membership controls access. Use a task's actions menu to duplicate, archive, delete, or save a template. Give related tasks a checklist name, filter to that checklist, and save its visible rows as a reusable template. Applying a multi-task template creates tasks in the selected project filter, or privately when All or Private is selected. Drag rows in Manual order. Use the editor or completion checkbox to update work. Recurring tasks create their next occurrence in the same database transaction as completion.
- **Calendar** uses the browser's local timezone and calendar dates. Switch between day, week, and month. Select a date to add an event and select a saved event to edit it. Changing a recurring event edits its series. Project milestones and task deadlines also appear.
- **Notes** supports Markdown headings, checklists, and tables with a formatted preview. Notes autosave after a short typing pause once they have a title. Folder and text search use the same search field. A stale edit raises a conflict and can be reopened against the latest saved record.
- **Finances** separates personal and business ledgers. Amounts are positive USD values. Expenses subtract from cash flow. Income, reimbursements received, and contributions received increase it. The displayed net change is for the selected month and account. Expense charts group by category. CSV exports the selected ledger. Keep a savings target under Goals. Entry sharing grants read-only access to individual entries. Shared entries appear separately from personal totals.
- **Goals** stores current and target values, a deadline, and notes. Select a project to link a goal to its workspace, then link tasks with matching visibility. **Team** shows workspace profiles, announcements, and activity the current user can read.
- **Mobile installation** uses the browser's Install app or Add to Home Screen command. Open the HTTPS site first. Private data requires a network connection. The service worker does not cache private records or queue edits.

## Local development

Install Node.js 22 and run the following from the repository root:

```sh
npm ci
cp .env.example .env.local
npm run dev
```

In PowerShell, use `Copy-Item .env.example .env.local`. Fill in both public variables in `.env.local` before starting Vite. Run `npm run build` for the production TypeScript and Vite checks, and `npm run preview` to serve the result. A build without valid configuration displays connection instructions. The deployment workflow requires configured variables.

## Architecture and verification

Relative asset, service worker, and manifest URLs plus hash navigation (for example `#/projects`) support project Pages paths, refreshes, and bookmarks without server rewrites. Authentication uses persistent Supabase sessions. Database grants and RLS enforce access. Realtime Postgres Changes invalidates the visible data, which is fetched again under the current session's policies. Reconnect, window focus, and a 30-second refresh provide recovery when a connection drops.

`profiles` represents authorized workspace members. `projects` and `project_members` define project scope. `items` uses a kind discriminator for tasks, checklist templates, notes, events, finances, goals, and other entries. Structured fields hold subtasks, note folders, and goal links. Activity records are generated by database triggers. Ownership and visibility columns cannot be edited by browser roles.

Local checks completed:

- Production TypeScript and Vite build.
- Migration executed on embedded PostgreSQL with fixture auth identities. Tested private note and finance isolation, shared completion and recurrence, activity visibility, denied privilege changes, revocation, and anonymous access.
- Chromium with simulated Auth and Data API responses. Tested sign-in UI, task creation and completion, persistence across refresh, project creation, note autosave, monthly net calculation, and all eight routes at 390px and 1280px without horizontal overflow.

**Live acceptance check after setup:** sign in as Caleb and Marco in separate browser profiles. Create a private note and a project as Caleb. Add Marco to the project, create a project task, and open Checklists in both browsers. Complete the task in one browser and verify that the other receives the change without reloading. Refresh both sessions, confirm the private note is visible only to Caleb, then remove Marco and confirm his project access ends. Test an actual password-reset email and installation from the published URL. These live service checks require your configured accounts.

