# ADYPSOE CMS — Google Drive backend

Owner account: deanexam@dypic.in. This backend stores PDF bytes in the Dean's private Google Drive while Firebase Authentication and Firestore retain identity, roles, workflow metadata and content records.

## Drive folders
Create a parent folder named ADYPSOE CMS with private subfolders Drafts, Published Notices, Published Timetables, and optionally Rejected. Keep every folder restricted. Publication grants public viewer access to the individual approved PDF only.

## Apps Script setup
1. Sign in at https://script.google.com/home as deanexam@dypic.in.
2. Add Code.gs from this directory.
3. In Project Settings enable appsscript.json and use the manifest in this directory.
4. Add Script Properties: FIREBASE_WEB_API_KEY, FIREBASE_PROJECT_ID=adypsoe-exam-portal, CMS_DRAFTS_FOLDER_ID, CMS_PUBLISHED_NOTICES_FOLDER_ID, CMS_PUBLISHED_TIMETABLES_FOLDER_ID, and optionally CMS_REJECTED_FOLDER_ID.
5. Ensure the Dean's Google account has suitable IAM permission to read/write Firestore documents in this Firebase project.
6. Create an HTML file named Bridge (Apps Script will store it as Bridge.html) and paste Bridge.html from this directory.
7. Deploy as Web App, execute as Me, access Anyone. After every code change, deploy a new version and update the deployment used by the portal if the deployment URL changes.

## Browser integration
The GitHub Pages CMS loads the Apps Script HTML-Service page in a hidden iframe. Browser requests use postMessage to the iframe and google.script.run to call the Apps Script server. This avoids a direct cross-origin fetch to ContentService. Do not replace this with a plain fetch request and do not make Drive folders public.

## Workflow and security
- Firebase sign-in remains on the client; each backend call sends a Firebase ID token.
- Apps Script verifies the token against Firebase Identity Toolkit and checks the current active role in Firestore on every action.
- Upload validates draft ownership, PDF MIME type and the 15 MB limit; file bytes are stored in the private Drafts folder.
- Read allows published documents, the submitter's own draft, or an approver.
- Publish is approver-only. Apps Script moves the PDF, applies public viewer access to that file only, then updates Firestore. On failure it attempts to restore private access and move the file back to Drafts.
- Reject is approver-only and updates Firestore; if a Rejected folder is configured, the private PDF is moved there.

## Important deployment status
The source integration is staged in PR #3. It is not production-ready until the Apps Script Code.gs and Bridge.html are installed, a new Web App version is deployed, the GitHub Pages frontend uses that deployment, Firestore indexes/rules are verified, and role-based end-to-end tests pass for Dean, approver, associate and unauthorised users. Test with non-sensitive sample PDFs first.
