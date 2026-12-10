# Escape Collective → Kindle digest

Every morning, this collects new Escape Collective articles, packs them into one Kindle book
with a table of contents, and emails it to your Kindle. It runs free on GitHub; you don't need
to install anything or keep a computer on.

**You need:** an Escape Collective membership, a Kindle, a free GitHub account, a Gmail
account (other email providers work too), and a free cron-job.org account. Setup takes about
20 minutes.

Each person runs their own copy with their own membership. Nobody else sees your login, and
your copy only ever fetches articles for you. It's for your personal reading; please don't share
the books it makes.

**This is an unofficial tool, not made or supported by Escape Collective.** Please don't contact
Escape Collective's support team about it, including about expired cookies or failed runs: see
*Troubleshooting* below instead.

---

## 1. Make your own copy

1. Sign in to GitHub (or create a free account at github.com).
2. On this page, click the green **Use this template** button, then **Create a new repository**.
3. Give it any name (e.g. `my-kindle-digest`), choose **Private**, and click **Create repository**.
   GitHub picks **Public** unless you change it. A public copy would let anyone download the
   member articles it makes, so it refuses to run until you make it private.

Everything below happens in *your* new copy, not on this page.

## 2. Collect five things

Keep these in a note for a few minutes; you'll paste them into GitHub in step 3.

**a) Your Send-to-Kindle address.** On Amazon, go to *Account → Manage Content & Devices →
Preferences → Personal Document Settings*. It looks like `yourname_abc123@kindle.com`.

**b) Let your Gmail send to it.** On that same Amazon page, under *Approved Personal Document
E-mail List*, add your Gmail address. If you skip this, Amazon silently throws the emails away.

**c) A Gmail app password.** This is a separate password just for this tool, not your normal one.
1. Make sure 2-Step Verification is on: <https://myaccount.google.com/security>.
2. Go to <https://myaccount.google.com/apppasswords>, type a name like `kindle digest`, and
   click **Create**.
3. Copy the 16-letter password it shows (you can't see it again later).

*Not using Gmail?* Any email provider that lets other apps send mail through it (called SMTP)
will work, such as Outlook, iCloud or Fastmail. You'll need its SMTP server name and port, and
usually an app password, from your provider's help pages. Use those in step 3 in place of the
Gmail values, and approve that address on Amazon in 2b.

**d) Your Escape Collective login cookie.** This lets your copy read full member articles.
Use Chrome or Edge on a computer:
1. Log in at escapecollective.com.
2. Press **F12** (Mac: **Cmd+Option+I**) to open Developer Tools.
3. Open the **Application** tab (it may be behind **»**), then on the left
   **Cookies → https://escapecollective.com**.
4. Find the rows named `ghost-members-ssr` and `ghost-members-ssr.sig` and copy each **Value**.
5. Put them together in exactly this shape (with your values in place of the `...`):

       ghost-members-ssr=...; ghost-members-ssr.sig=...

Treat this like a password: anyone with it is logged in as you. Only ever paste it into your
copy's secrets, never anywhere else.

## 3. Add them to your copy as secrets

In your new repository: **Settings → Secrets and variables → Actions → New repository secret**.
Add these seven, one at a time. Names must match exactly.

| Name            | Value                                          |
|-----------------|------------------------------------------------|
| `ESCAPE_COOKIE` | the cookie line from 2d                        |
| `KINDLE_EMAIL`  | your Send-to-Kindle address from 2a            |
| `SMTP_USER`     | your Gmail address                             |
| `FROM_EMAIL`    | your Gmail address (again)                     |
| `SMTP_PASS`     | the 16-letter app password from 2c             |
| `SMTP_HOST`     | `smtp.gmail.com`                               |
| `SMTP_PORT`     | `465`                                          |

GitHub stores secrets encrypted. Not even you can view them again, only replace them.

## 4. Test it

1. Open the **Actions** tab. If it asks, click **I understand my workflows, go ahead and
   enable them**.
2. Click **Kindle digest** on the left, then **Run workflow**.
3. Leave **Test only** ticked and click the green **Run workflow** button. After a minute or two
   you'll get a ✅ or ❌.
   - ✅: open the run and scroll down to **Artifacts**. `digest-epub` is the book it would have
     sent, if you want to check it.
   - ❌: open the run and click the failed step to see why (see *Troubleshooting* below).
4. Run it again with **Test only** unticked. The book should reach your Kindle within a few
   minutes.

## 5. Make it run every morning

Your copy already has GitHub's own daily schedule switched on (05:30 UTC), so you could skip
this step and wait to see if a book turns up the next morning. In my testing it didn't: GitHub
skipped almost every scheduled run, and other people report the same in GitHub's forums. If
yours does arrive on its own every morning, you can stop here.

For a run you can rely on, use the free service cron-job.org to press **Run workflow** for you
every morning. This takes about 5 minutes.

**a) Make a GitHub token that can only start this workflow.**
1. On GitHub, click your profile picture → **Settings → Developer settings → Personal access
   tokens → Fine-grained tokens → Generate new token**.
2. **Name:** `cron-job.org kindle digest`. **Expiration:** the longest offered (put a reminder in
   your calendar to renew it; when it expires, the daily runs stop).
3. **Repository access:** **Only select repositories**, then pick your copy.
4. **Permissions → Repository permissions → Actions:** **Read and write**. Leave everything else.
5. Click **Generate token** and copy it (you can't see it again).

This token can only start or cancel runs in your copy. It can't see your secrets or change
anything else.

**b) Create the job on cron-job.org.** Sign up at <https://cron-job.org>, click **Create
cronjob**, and fill in:

- **Title:** `Kindle digest`
- **URL** (put your GitHub username and your copy's name in place of `YOUR-NAME/YOUR-COPY`):

      https://api.github.com/repos/YOUR-NAME/YOUR-COPY/actions/workflows/digest.yml/dispatches

- **Schedule:** every day at a time you like, e.g. **05:30**, with time zone **Europe/London**.
- Under **Advanced**:
  - **Request method:** `POST`
  - **Headers** (four of them; put your token in place of `YOUR-TOKEN`):

        Accept: application/vnd.github+json
        Authorization: Bearer YOUR-TOKEN
        X-GitHub-Api-Version: 2022-11-28
        Content-Type: application/json

  - **Request body**, exactly:

        {"ref":"main","inputs":{"dry_run":false}}

    Don't leave out `"dry_run":false`: without it, every morning is a test run that sends nothing.
- Under **Notifications**, turn on emails for failed runs.

**c) Check it.** Click **Test run**. It should answer **204** (anything else: see
*Troubleshooting*). Then in your copy's **Actions** tab, open the new run, click **Build and send
digest**, and check it says `npm run digest` (not `npm run dry-run`) and ends with "Sent to
Kindle." or "Nothing new to send."

That's it: each morning you'll get up to 10 new articles. On days with no new articles,
nothing is sent. If GitHub's own schedule also fires now and then, the second run just finds
nothing new.

**Catching up:** the daily book only covers roughly the last day. To get older articles (for
example on your first day), click **Run workflow**, untick **Test only**, and set **Catch up**
to how many you want, e.g. `10`. It sends the latest articles you haven't had yet, going back
as far as the site's feed allows (about 15 articles).

Every article you're sent is remembered, so neither the daily book nor a catch-up ever sends
you the same article twice.

## Troubleshooting

GitHub emails you whenever a run fails.

- **"came back paywalled" / "membership cookie is missing or expired"**: your Escape Collective
  login has run out. Log in again, repeat step 2d, and replace the `ESCAPE_COOKIE` secret.
- **"Username and Password not accepted"**: `SMTP_PASS` must be the app password from 2c, not
  your normal Gmail password.
- **Run succeeds but nothing arrives on the Kindle**: check step 2b (approved sender list) and
  that `KINDLE_EMAIL` is exactly right.
- **"Your copy is public"**: in your copy, go to **Settings → General → Danger Zone → Change
  repository visibility**, choose **Private**, then run it again.
- **"Missing SMTP_… env vars"**: one of the secrets in step 3 is missing or misnamed.
- **No book arrives in the morning, and there's no new run in the Actions tab**: check
  cron-job.org's history for your job. **401**: the token is wrong or has expired; make a new one
  (step 5a) and replace it in the `Authorization` header. **403** or **404**: the token doesn't
  cover your copy, or the URL's name is wrong. **422**: the request body isn't exactly as in 5b.
- **Runs every morning but always says `npm run dry-run`**: the request body is missing
  `"dry_run":false` (step 5b).

## Changing settings (optional)

- **Time of day**: change your job's schedule on cron-job.org. (The built-in backup schedule is
  in `.github/workflows/digest.yml`: `cron: "30 5 * * *"` means 05:30 UTC.)
- **Skip newsletters, number of articles, images**: edit `config.yaml`. Each line is explained
  there.

You edit these by opening the file on GitHub and clicking the pencil icon.

`state/sent.json` is the list of articles already sent, so you never get one twice. Your copy
updates it automatically; leave it alone.

---

## For developers

    npm install
    npm run dry-run   # builds out/*.epub, sends nothing
    npm run digest    # builds and sends
    npm run digest -- --catch-up 10   # latest 10 unsent, ignoring the age window

Locally, put the same seven values in a `.env` file (gitignored, loaded automatically;
real environment variables take precedence). Requires Node 22+.
