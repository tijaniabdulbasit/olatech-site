OLATECH DESIGN EXPERT WEBSITE - SETUP
1. Upload everything in this folder (after unzipping) to your GitHub Pages repository (static files, keep index.html at the top level).
2. Open the site, go to Sign in > Create account using olatechdesignexpert@gmail.com. Tell Claude so the account can be made an admin.
3. In Supabase > Authentication > Providers > Email: turn OFF "Confirm email" (or set up SMTP), and under URL Configuration set the Site URL to your GitHub Pages address.
4. In Bachs add a webhook for collection.succeeded, checkout.completed, checkout.expired pointing to
   https://aiimsbtypbmguzrtcgex.supabase.co/functions/v1/bachs-webhook
   then add its signing secret in Supabase > Edge Functions > Secrets as BACHS_WEBHOOK_SECRET (enter it yourself).
5. To go live: replace BACHS_SECRET_KEY with your live key and add BACHS_BASE_URL = https://api.bachs.io
