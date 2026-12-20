# Alive Quiz Arena — self-registration starter

Students can create their own account with a unique Student ID, name, class (10/11/12), and password. The Student ID is mapped to a synthetic Firebase Auth email; Firebase Auth enforces uniqueness. Passwords are handled by Firebase Authentication and are not stored in Firestore.

## Required Firebase update
Publish the contents of `firestore.rules` in Firebase Console → Firestore Database → Rules. These rules allow each authenticated student to create exactly their own profile once and read only their own profile. Students cannot update or delete profiles or access other collections.

This is an initial self-registration/login build. Add rate limiting, abuse prevention/App Check, and a trusted admin support workflow before broad public launch.


## V2.0 performance services

The Worker now supports these authenticated POST actions:
- `submit-result`: verifies submitted choices against the published Firestore question set and writes a server-calculated attempt.
- `my-performance`: returns the signed-in student's attempt history and chapter aggregates.
- `leaderboard`: returns current-session rankings for students with at least three attempts.
- `admin-performance`: admin-only attempt overview.

Required Cloudflare Worker secrets:
- `ADMIN_UID`
- `GEMINI_API_KEY`
- `FIREBASE_PROJECT_ID`
- `FIREBASE_CLIENT_EMAIL`
- `FIREBASE_PRIVATE_KEY`

The initial session is currently `2026-27`. Historical attempts are retained in `testAttempts`; a future session rollover must update the `session` constant in the Worker and be deployed. This release does not yet provide an in-app admin session rollover control.

Deploy the updated `worker.js` using the existing GitHub Actions workflow or Cloudflare deployment flow, and deploy the updated static files through Firebase Hosting. Do not commit service-account JSON or private-key material.


## Deployment validation (before student-wide use)

The source package passes local JavaScript syntax checks, but live Firebase/Cloudflare
integration must be verified after deployment. In particular, test one student submission,
confirm the matching `testAttempts` document is created by the Worker, refresh the student
dashboard, and confirm the admin overview shows the attempt. Keep the Firebase service
account private key only in Cloudflare Worker secrets; never commit it to this repository.

The academic session is intentionally fixed at `2026-27` for this year's use. Historical
attempts are retained in `testAttempts`; changing the session later will require a small
Worker code update and redeployment.


## Deployment checklist

GitHub repository secrets used by the included workflows:
- `CLOUDFLARE_API_TOKEN`
- `CLOUDFLARE_ACCOUNT_ID`
- `FIREBASE_SERVICE_ACCOUNT_ALIVE_QUIZ_ARENA` (the Firebase service-account JSON secret expected by the Firebase Hosting action)

One-time Firebase step: open Firebase Console → Firestore Database → Rules, replace the rules with this package's `firestore.rules`, and click Publish. The included Hosting workflow does not publish Firestore rules.

After pushing the files to the `main` branch, check both GitHub Actions workflows. Then test with one student account: open a published quiz, complete it, confirm the success message, refresh the student dashboard, and check the Admin Student Performance panel. Do not roll out to all students until this end-to-end check succeeds.
