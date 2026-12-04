# ADYPSOE CMS — Google Drive backend

Owner account: deanexam@dypic.in. This Apps Script backend is a staged component; it is not yet connected to the GitHub Pages CMS UI.

## Drive folders
Create a parent folder named ADYPSOE CMS in the Dean's Drive, with Drafts (private), Published Notices, Published Timetables, and optionally Rejected (private). Keep the parent and Drafts folder private.

## Apps Script setup
1. Sign in to https://script.google.com/home as deanexam@dypic.in and create a standalone project.
2. Add Code.gs from this directory.
3. In Project Settings enable appsscript.json and replace it with this directory's manifest.
4. Add Script Properties: FIREBASE_WEB_API_KEY (Firebase Web API key), FIREBASE_PROJECT_ID=adypsoe-exam-portal, CMS_DRAFTS_FOLDER_ID, CMS_PUBLISHED_NOTICES_FOLDER_ID, CMS_PUBLISHED_TIMETABLES_FOLDER_ID, and optionally CMS_REJECTED_FOLDER_ID.
5. The Dean's Google account must have suitable IAM permission to read/write Firestore documents in this Firebase project.
6. Deploy as Web App, execute as Me, access Anyone. The endpoint verifies Firebase ID tokens and checks current authorisedUsers role on every request.

## Important integration status
The Apps Script backend source has not yet been connected to the public CMS UI. Do not merge or use in production until a same-origin/HTML-Service bridge is implemented and tested. A normal browser fetch from GitHub Pages to an Apps Script Web App may fail because of cross-origin redirects/CORS. Do not make the Drive folders public to bypass this.

## Security behaviour
Uploads are private in Drafts; upload verifies Firebase identity, active role, draft ownership and PDF type/15 MB size. Reads permit published files, a submitter's own draft, or an approver. Publication requires an approver role and an already-published Firestore record, then grants public view access to the individual PDF only. Test Dean, approver, associate and unauthorised accounts before production.
