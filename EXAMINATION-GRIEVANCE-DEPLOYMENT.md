# Examination Grievance Form – Deployment Notes

## What changed
- Students can submit a grievance without signing in to Google.
- PRN, roll number, email and mobile number remain mandatory. These details are not treated as verified identity; the Examination Cell must verify them against institutional records before acting on individual claims.
- Submissions are sent to a Firebase HTTPS Cloud Function. The function validates the fields, applies a server-side rate limit, generates the reference number and writes the record using the Firebase Admin SDK.
- Optional PDF/JPG/PNG evidence (maximum 5 MB) is uploaded by the Cloud Function to private Firebase Storage.
- Firebase App Check is temporarily disabled for initial testing. The public endpoint remains protected by server-side validation, CORS restrictions and an IP-based submission limit.
- Firestore and Storage client-side create/update/delete access for grievance records and evidence is denied. Only authorised staff can read the records/evidence.
- Student Corner and the student navigation retain the grievance entry point.

## Files
- `examination-grievance.html`: Public student-facing form.
- `assets/js/grievance.js`: Form validation and endpoint submission; App Check token generation is temporarily disabled.
- `functions/index.js`: Trusted server-side submission endpoint. The CORS allow-list is restricted to `https://rahulbachute.github.io`; update it if the portal host changes. Failed Firestore writes trigger best-effort cleanup of any uploaded evidence file.
- `firebase.json` and `.firebaserc`: Firebase CLI deployment configuration for the existing project.
- `functions/package.json`: Cloud Functions dependencies.
- `firestore.rules`, `storage.rules`: Restricted client access rules.

## Firebase setup required before launch
1. Register `rahulbachute.github.io` (the GitHub Pages host) in Google reCAPTCHA v3 and obtain the site key. If the portal is later moved to a custom domain, update both the reCAPTCHA domain registration and the Cloud Function CORS allow-list.
2. In `assets/js/grievance.js`, replace `REPLACE_WITH_RECAPTCHA_V3_SITE_KEY` with the site key. The reCAPTCHA secret must not be committed to the repository; configure it only in the relevant Google/Firebase service as required by the App Check setup.
3. App Check enforcement is temporarily disabled in the Cloud Function and the browser does not send an App Check token. Before public production launch, configure Firebase App Check with reCAPTCHA v3, restore token generation in `assets/js/grievance.js`, and set `enforceAppCheck: true` in `functions/index.js`.
4. Ensure the Firebase project has the Blaze (pay-as-you-go) plan and Cloud Functions prerequisites enabled. Review billing and quotas before deployment.
5. Deploy Cloud Functions from the repository root:
   `cd functions`
   `npm install`
   `firebase deploy --only functions:submitExaminationGrievance`
6. Deploy the updated Firestore and Storage rules:
   `firebase deploy --only firestore:rules,storage`
7. Create/retain authorised staff records in `authorisedUsers/{Firebase UID}` with `active: true` and `allowedTools` containing `examination-grievances`. Preserve existing roles and permissions; do not overwrite other allowed tools.
8. Test the public form, invalid inputs, attachment upload, rate limiting, and staff-only read access before announcing the form.

## Security and operational notes
- No-login submission does not prove that the person entering a PRN/email is the student. Examination staff must verify the details against the Institute's ERP/official records before taking action.
- The endpoint currently limits submissions to five per source IP per hour. Institutions sharing a public network may therefore share this limit. Adjust after controlled testing if required.
- The function stores only a SHA-256 hash of the source IP for rate limiting; it does not store the raw IP in the grievance record.
- App Check is temporarily disabled. The IP-based rate limit and server-side validation remain active, but they do not provide the same abuse resistance as App Check. Re-enable App Check before broad public use.
- A server-generated reference number is returned on successful submission. Students should retain it; no student status lookup is currently provided.
- The course dropdown now uses the single programme selection in Student Details, preventing a B.Tech/M.Tech mismatch. The selected course name and course code are stored separately.
- Staff dashboard, case assignment, decision entry, acknowledgement email and closure/status tracking are not part of this change.
- Student malpractice/unfair-means and faculty/staff negligence or malpractice are outside this form and remain subject to their respective procedures.
- Submission alone does not change marks, results or examination decisions.
