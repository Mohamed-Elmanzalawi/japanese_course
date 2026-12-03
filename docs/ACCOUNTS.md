# Accounts (optional sign-in)

Learners can make a free account from the 👤 button to keep their progress online and use it on
other devices. Nothing asks them to: the site works the same without an account.

- **Sign-in:** Firebase Authentication, email + password. "Forgot password?" sends Firebase's reset email.
- **Progress:** Cloud Firestore, one record per learner at `users/<uid>` with three fields:
  `progress` (the same JSON the site keeps in localStorage), `name` and `updated`.
- **Code:** `site/js/account.js` (talks to Firebase's web APIs directly, no Firebase library) and
  `site/js/components/account-ui.js` (the 👤 window). Progress from two devices is merged
  (`merge()` in `site/js/store.js`), so neither device's lessons are lost.
- **Signing out** saves first, then clears progress from that device. Signing in brings it back.
- **Deleting the account** (👤 → Delete account, needs the password) removes the online record and
  the sign-in. Progress stays on that device only.

## Firebase project setup (once)

Project: `nihongo-path-459c7`, free Spark plan. Its web config (API key, project id) is in
`site/js/account.js`. That key is public by design; the security rules below protect the data.

1. **Authentication → Sign-in method:** Email/Password on.
2. **Authentication → Settings → Authorized domains:** add `mohamed-elmanzalawi.github.io`.
3. **Firestore Database → Rules:** paste [`firebase/firestore.rules`](../firebase/firestore.rules) and press **Publish**.
   Each learner can then read and write only their own record, and nothing else is reachable.
   Without this step sign-in works, but saving progress online fails.
4. *Recommended:* in [Google Cloud console → APIs & Services → Credentials](https://console.cloud.google.com/apis/credentials)
   (same project), open the "Browser key" and set **Application restrictions → Websites** to
   `https://mohamed-elmanzalawi.github.io/*` (add `http://localhost:*/*` for local testing), so the
   key only works from this site.

## Free-plan limits

Spark allows 50,000 record reads and 20,000 writes a day. The site saves at most once every few
seconds of activity and reads once per visit (and every 5 minutes when a tab comes back into view),
so this covers hundreds of daily learners. Password-reset emails are free.
