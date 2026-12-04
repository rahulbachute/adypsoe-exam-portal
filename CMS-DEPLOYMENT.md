# ADYPSOE Content Management System – Deployment Guide

## Roles and workflow
- **Dean / Content Administrator:** full content control; can appoint, change or revoke users' permissions.
- **Content Associate:** submits notices and examination timetables as drafts; cannot publish.
- **Content Approver:** a person explicitly authorised by the Dean to review, approve/publish or reject drafts. An approver cannot appoint other users.
- **Public:** can view published notices and timetables only.

## Before enabling the CMS
1. Confirm Firebase Authentication → Google sign-in is enabled.
2. Confirm the Dean has signed in once and has an active document in `authorisedUsers/{Firebase UID}` with role `super_admin` or `content_dean`.
3. Enable Firebase Storage for project `adypsoe-exam-portal`.
4. In Firebase Console → Firestore Database → Rules, deploy `firestore.rules`.
5. In Firebase Console → Storage → Rules, deploy `storage.rules`.
6. Create the composite indexes described in `firestore.indexes.json`.
7. Wait for the GitHub Pages deployment to finish.

## Dean: appointing an approver or associate
1. The intended person signs in once at `cms.html` using their Google account.
2. In Firebase Console → Authentication → Users, locate that person and copy the exact Firebase UID.
3. The Dean signs in at `cms.html` and opens **Manage authorised users**.
4. Enter the person's name, email and Firebase UID.
5. Select one permission:
   - **Content Associate – upload drafts only**
   - **Content Approver – review, approve and publish**
6. Select **Grant permission**. The CMS creates or updates `authorisedUsers/{uid}` with the selected role.
7. To revoke or change authority, the Dean must update that user's `active` or `role` field in the authorised user record. Only the Dean can grant or revoke permissions.

## Content lifecycle
- New submissions are created with status `draft`.
- Only `super_admin`, `content_dean` and Dean-authorised `content_approver` users can change a draft to `published` or `rejected`.
- Published notices appear on `notices.html` and the homepage.
- Published timetables appear on `timetable.html`.
- A rejection reason is saved as feedback for the submitter.

## File controls
- PDF only, maximum 15 MB.
- Files are stored under `cms/{contentItemId}/...`.
- Storage rules permit public reads only when the associated Firestore record is published. Draft files are readable only by the submitter and authorised approvers.
- Do not upload confidential examination papers, answer keys, student marksheets, personal data or internal investigation records.

## Verification checklist
- [ ] Dean account can sign in and sees the approval queue and user-authorisation panel.
- [ ] Associate can submit a PDF; it remains a draft and is absent from public pages.
- [ ] Associate cannot approve or publish.
- [ ] Dean can appoint a Content Approver.
- [ ] Delegated approver can open the draft PDF, approve/publish or reject it.
- [ ] Delegated approver cannot appoint or promote other users.
- [ ] Dean can revoke delegated authority.
- [ ] Rejected content remains unpublished and shows feedback to its submitter.
- [ ] Unauthorised accounts are denied access.
- [ ] Oversized and non-PDF uploads are rejected.
- [ ] Firestore and Storage rules are deployed and verified before production use.

## Important
GitHub Pages does not deploy Firebase security rules automatically. Firebase Storage must be enabled, the Firestore and Storage rules deployed, and the indexes created before the CMS is operational.
