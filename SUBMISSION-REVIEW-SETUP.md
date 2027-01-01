# PixelVault game submission review setup

The updated site adds private game previews for the developer, required cover images and submitter emails, a player “My submissions” list, and revision uploads that return to pending review.

## Apply the database and storage changes

In the Supabase dashboard, open **SQL Editor**, paste in `game-submissions-setup.sql`, and run it. This updates the existing submissions table and policies without removing the stored submission records. Confirm that the `pixelvault-review` bucket remains private and `pixelvault-games` is public.

## Turn on acceptance and rejection emails

The site cannot send email directly from a browser. Deploy the included Edge Function from the Supabase project using the Supabase CLI:

```text
supabase functions deploy submission-notify
supabase secrets set RESEND_API_KEY=your_resend_key FROM_EMAIL=your_verified_sender
```

The function also reads the project’s standard `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` environment values. Configure a Resend account and verify the sender address before setting these secrets. Keep all keys in Supabase secrets; do not place them in the website files.

Until the function and mail sender are configured, developer decisions are saved, but the dashboard will report that the notification could not be emailed. Deploying static website files alone does not deploy this function.

## Publish the website update

Copy the updated `public-site` files into the connected GitHub repository’s deployed site folder and push them to the branch Cloudflare Pages watches. Cloudflare then builds the new static site. The Edge Function and SQL setup are separate Supabase steps above.
