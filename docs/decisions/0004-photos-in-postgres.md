# 4. Photos are stored in Postgres

**Context.** Photos follow the privacy of their trail. A storage bucket would need a second set of access rules, and another account to set up.

**Decision.** Photos are rows with the image as bytes. The browser first shrinks them to 1600 pixels, which also removes the location a phone stores inside. The server accepts only real JPEG, PNG and WebP files of up to 1.5 MB.

**Consequences.**

- The policy that hides a private trail hides its photos too, and deleting an account removes them.
- It does not scale: images make backups large and take up database connections. The site stops accepting photos at 250 MB in total, half of Supabase's free database.
- Moving to object storage later touches one route and one query, because pages only know `/api/photos/<id>`.
