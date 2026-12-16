# Test it now
`npm install`, then `npm start`, open http://localhost:3000. Test accounts (password `Password@123`): `admin@app` and `student@app`. Sample data is created in `./data`; delete that folder to reset.

# Go live
1. Copy `.env.example` to `.env` and fill it. JWT_SECRET needs 32+ random characters.
2. Google Cloud: enable Drive API, create an OAuth "Desktop app" client, set the consent screen to "In production".
3. Run `npm run google-auth` with the 5 TB account and paste the refresh token into `.env`.
4. Set NODE_ENV=production, which removes the test admin, and use HTTPS. Run one server instance.
5. ADMIN_EMAIL receives the head invitation. Test data in `./data` is not copied to Drive.

Demo data sits in the "Demo research project". A head creates projects under "Team and projects" and invites members to each one. Start from a fresh folder when upgrading a test copy.

# Roles
Admin: everything, plus the Administration page (accounts, projects). Head: creates projects, invites members, assigns work, approves reviews and leave, posts announcements. Student: own work only; work the head assigned must be submitted for review and cannot be self-completed or deleted.
Press Ctrl+K (or use Search) to find anything.
