# SafeCircle (Group 5)
Static site (Vercel) + Supabase (Postgres, Auth, Storage). No build step.

## Setup
1. supabase.com: New project. SQL Editor: run all of schema.sql.
2. For a demo: Authentication > Sign In / Providers > Email > turn off "Confirm email".
3. Put your Project URL and anon/publishable key in config.js.
4. Push this folder to GitHub. vercel.com: Add New > Project > import. Framework: Other. Deploy.
5. Sign up on the site, then make yourself admin in SQL Editor:
   update profiles set role='admin' where id=(select id from auth.users where email='YOU@example.com');
   Use role='moderator' the same way for a second account.

## Test journey (3 accounts: user, moderator, admin)
- [ ] Visitor sees only verified resources
- [ ] User: report before consent is refused; after consent it saves
- [ ] Private report is invisible to staff; shared anonymous report shows "Anonymous"
- [ ] User sees staff views in the access log
- [ ] Second user cannot see the first user's reports or contacts
- [ ] Help request: pending, approved, in progress, resolved
- [ ] User suggests a resource; admin verifies it
- [ ] Flag content; moderator resolves it
- [ ] Upload a JPG; owner and moderator can open it

## Notes
- Security is enforced by database Row Level Security, not by hiding buttons.
- "Anonymous" hides identity from moderators in the app; the database owner can still see it.
- Coursework demo, not a real emergency service. Confirm helpline numbers before presenting.
- Free Supabase projects pause after a week of inactivity: open the dashboard before your viva.
