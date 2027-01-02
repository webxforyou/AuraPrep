# AuraPrep 2.5.0

Plain HTML/CSS/JS study portal for MP Board Class 10. No build step.

## Where things are
- `data/manifest.js`: subjects, resources, practicals, labs, notifications.
- `data/content-<subject>.js`: question bank and games, loaded with `AURA_ADD`.
- `js/`: app (core, quiz), hubs, search, auth, account, sync, labs, supabase-client, config.
- `notes/`: revision notes, shown inside the app.
- `version.json`: the only place the version is set. Do not edit versions by hand elsewhere.

## Adding a question
In `data/content-<subject>.js`, add to `q`:
`["mcq", id, chapterId, page, question, [4 options], answerIndex, explanation]`
`["tf", id, chapterId, page, question, true, explanation]`
`["fill", id, chapterId, page, question, ["answer"], explanation]`
`["match", id, strandId, null, question, [[left,right],...], explanation]`
Text is "English" or ["English","हिंदी"]. IDs are never renamed or reused.

## Supabase
Run `supabase/schema.sql` once, then `supabase/migration_v2.sql`.

## Release (from the app repo)
`.\sync-www.ps1`, then `cd capacitor; npx cap sync android`, then build in Android Studio.

Never put a service_role or sb_secret_ key in this repo. Never add textbook PDFs.
