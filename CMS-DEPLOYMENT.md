# ADYPSOE Content Management System – Deployment Guide

## Workflow
- Dean / Content Administrator: reviews every draft, publishes or rejects submissions, and authorises content associates.
- Content Associate: submits notices and examination timetables. Associates cannot publish.
- Public pages: display only Firestore records with `status: published`.

## Before enabling the CMS
1. Confirm Firebase Authentication → Google sign-in is enabled.
2. Confirm the Dean has signed in once and has an active document in `authorisedUsers/{Firebase UID}` with role `super_admin` or `content_dean`.
3. Enable Firebase Storage for project `adypsoe-exam-portal`.
4. In Firebase Console → Firestore Database → Rules, deploy the repository's `firestore.rules`.
5. In Firebase Console → Storage → Rules, deploy the repository's `storage.rules`.
6. Create the composite indexes described in `firestore.indexes.json` (Firebase may also provide an index-creation link on the first query).
7. Wait for the GitHub Pages deployment to finish.

## Authorising associates
1. Each associate signs in once at the CMS page with their institutional Google account.
2. In Firebase Console → Authentication → Users, locate the associate and copy the exact UID.
3. Dean signs in at `cms.html`, enters the associate's name, institutional email and Firebase UID under **Manage content associates**.
4. The CMS creates `authorisedUsers/{uid}` with role `content_associate`. Associates can then submit drafts.

## Content record lifecycle
- New submissions are created with status `draft`.
- Only `super_admin`, `content_dean` and Dean-authorised `content_approver` users can change status to `published` or `rejected`.\n- The Dean can grant approval authority to any person with a verified Google account, identified by their Firebase UID.
- Published notices appear on `notices.html` and the homepage.
- Published timetables appear on `timetable.html`.
- A rejection reason is saved as review feedback for the submitter.

## File controls
- PDF only, maximum 15 MB.
- Files are stored under `cms/{contentItemId}/...`.
- Storage rules permit public reads only when the associated Firestore record is published. Draft files are readable only by the submitter and Dean.
- Do not upload confidential examination papers, answer keys, student marksheets, personal data or internal investigation records.

## Verification checklist
- [ ] Dean account can sign in and sees the approval queue and associate management.
- [ ] Associate account can sign in and submit a PDF.
- [ ] Associate submission remains a draft and is absent from public pages.
- [ ] Associate cannot publish or approve content.
- [ ] Dean can open the draft PDF, approve it and see it on the relevant public page.
- [ ] Rejected content remains unpublished and displays the Dean's feedback to the submitter.
- [ ] Unauthorised account is denied access.
- [ ] Oversized and non-PDF uploads are rejected.
- [ ] Storage and Firestore rules are deployed and reviewed before production use.

## Important
This change adds application code and rules to the repository. GitHub Pages does not deploy Firebase security rules automatically. The Firestore rules, Storage rules, Storage service and indexes must be configured in the Firebase project before the CMS is operational.
