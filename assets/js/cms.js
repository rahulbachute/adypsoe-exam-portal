
import {
  initializeApp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";

import {
  getAuth,
  GoogleAuthProvider,
  signInWithRedirect,
  getRedirectResult,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";

import {
  getFirestore,
  doc,
  getDoc,
  collection,
  addDoc,
  setDoc,
  query,
  where,
  orderBy,
  getDocs,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

import { firebaseConfig } from "./firebase-config.js";

const SCRIPT_URL = "https://script.google.com/macros/s/AKfycbxs5zmALwXHF1lGwxJZ141I8jbjGkxEL1EhgDitfixjAC5-x5NviqGW19PqL-nSDrQP7w/exec";

const $ = id => document.getElementById(id);

const message = $("cms-message");

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

const provider = new GoogleAuthProvider();

provider.setCustomParameters({
  prompt: "select_account"
});

let currentAccess = null;
let currentUser = null;
let bridgeFrame = null;
let bridgeReady = false;

const pending = new Map();

const deanRoles = ["super_admin", "content_dean"];

const isDean = () =>
  !!currentAccess && deanRoles.includes(currentAccess.role);

const canApprove = () =>
  isDean() || currentAccess?.role === "content_approver";

function say(text) {
  message.textContent = text;
}

function esc(v) {
  return String(v ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));
}

function dateLabel(v) {
  if (!v) return "";

  const d = new Date(v + "T00:00:00");

  return Number.isNaN(d.getTime())
    ? v
    : d.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric"
      });
}

function statusTag(s) {
  return '<span class="cms-status ' +
    esc(s) + '">' + esc(s) + '</span>';
}

// --------------------------------------------------
// GOOGLE REDIRECT AUTHENTICATION
// --------------------------------------------------

$("cms-signin").addEventListener("click", async () => {
  try {
    say("Redirecting to institutional Google sign-in...");

    await signInWithRedirect(auth, provider);

  } catch (error) {
    console.error("Google sign-in error:", error);

    say(
      "Google sign-in failed: " +
      error.code + " — " + error.message
    );
  }
});

// Retrieve the result after returning from Google.
// onAuthStateChanged below handles the authenticated user.
getRedirectResult(auth)
  .then(result => {
    if (result && result.user) {
      console.info(
        "Google redirect authentication successful:",
        result.user.email
      );

      say("Google sign-in successful. Checking CMS permissions...");
    }
  })
  .catch(error => {
    console.error("Google redirect result error:", error);

    say(
      "Google sign-in failed: " +
      error.code + " — " + error.message
    );
  });

$("cms-signout").addEventListener("click", async () => {
  try {
    await signOut(auth);
    currentAccess = null;
    say("You have been signed out.");
  } catch (error) {
    say("Sign-out failed: " + error.message);
  }
});

// --------------------------------------------------
// SECURE GOOGLE APPS SCRIPT BRIDGE
// --------------------------------------------------

function initBridge() {
  bridgeFrame = document.createElement("iframe");

  bridgeFrame.title = "Secure CMS backend bridge";
  bridgeFrame.setAttribute("aria-hidden", "true");

  bridgeFrame.style.cssText =
    "position:absolute;width:1px;height:1px;" +
    "border:0;left:-10000px;top:-10000px";

  window.addEventListener("message", event => {

    if (
      !bridgeFrame ||
      event.source !== bridgeFrame.contentWindow ||
      !event.data
    ) {
      return;
    }

    const data = event.data;

    if (data.type === "CMS_BRIDGE_READY") {
      bridgeReady = true;
      return;
    }

    if (
      data.type !== "CMS_BRIDGE_RESPONSE" ||
      !pending.has(data.requestId)
    ) {
      return;
    }

    const request = pending.get(data.requestId);

    pending.delete(data.requestId);

    if (data.response && data.response.ok) {
      request.resolve(data.response.result);
    } else {
      request.reject(
        new Error(
          data.response?.error ||
          "CMS backend request failed."
        )
      );
    }
  });

  bridgeFrame.src = SCRIPT_URL + "?bridge=1";

  document.body.appendChild(bridgeFrame);
}

function backendRequest(payload) {
  return new Promise((resolve, reject) => {

    if (!bridgeFrame || !bridgeReady) {
      reject(
        new Error(
          "Secure backend bridge is not ready. Refresh the page and try again."
        )
      );
      return;
    }

    const requestId = crypto.randomUUID();

    pending.set(requestId, {
      resolve,
      reject
    });

    bridgeFrame.contentWindow.postMessage(
      {
        type: "CMS_BRIDGE_REQUEST",
        requestId,
        payload
      },
      "*"
    );

    window.setTimeout(() => {
      if (pending.has(requestId)) {
        pending.delete(requestId);

        reject(
          new Error(
            "Backend request timed out. Please check the submission status before retrying."
          )
        );
      }
    }, 120000);
  });
}

async function callBackend(action, data = {}) {
  if (!currentUser) {
    throw new Error("Please sign in again.");
  }

  const idToken = await currentUser.getIdToken(true);

  return backendRequest({
    action,
    idToken,
    ...data
  });
}

// --------------------------------------------------
// PDF UTILITIES
// --------------------------------------------------

function fileToBase64(file) {
  return new Promise((resolve, reject) => {

    const reader = new FileReader();

    reader.onerror = () => {
      reject(
        new Error("Could not read the selected PDF.")
      );
    };

    reader.onload = () => {
      const value = String(reader.result || "");

      resolve(
        value.substring(value.indexOf(",") + 1)
      );
    };

    reader.readAsDataURL(file);
  });
}

function openPdf(base64, fileName) {
  const binary = atob(base64);

  const bytes = new Uint8Array(binary.length);

  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }

  const blob = new Blob(
    [bytes],
    { type: "application/pdf" }
  );

  const url = URL.createObjectURL(blob);

  const a = document.createElement("a");

  a.href = url;
  a.target = "_blank";
  a.rel = "noopener";
  a.download = fileName || "document.pdf";

  a.click();

  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 60000);
}

// --------------------------------------------------
// CONTENT DISPLAY
// --------------------------------------------------

function itemCard(item, id, review = false) {

  const link = item.fileId
    ? '<p><button class="cms-btn secondary" data-download="' +
      esc(id) +
      '">View submitted PDF ↗</button></p>'
    : '<p class="cms-note">PDF upload is not attached.</p>';

  const actions =
    review && item.status === "draft"
      ? '<div class="cms-actions">' +
        '<button class="cms-btn" data-approve="' +
        esc(id) +
        '">Approve &amp; publish</button>' +
        '<button class="cms-btn danger" data-reject="' +
        esc(id) +
        '">Reject</button>' +
        '</div>'
      : "";

  const note = item.reviewNote
    ? '<p class="cms-note">Dean feedback: ' +
      esc(item.reviewNote) +
      '</p>'
    : "";

  return (
    '<article class="cms-item">' +
      '<h3>' + esc(item.title) + '</h3>' +
      '<div class="cms-meta">' +
        esc(item.type) + ' · ' +
        esc(item.category) + ' · ' +
        esc(item.applicability) + ' · ' +
        esc(item.academicYear) + ' · ' +
        dateLabel(item.date) +
      '</div>' +
      statusTag(item.status) +
      link +
      note +
      actions +
    '</article>'
  );
}

async function getItems(forDean) {

  const base = collection(db, "contentItems");

  const q = forDean
    ? query(
        base,
        where("status", "==", "draft"),
        orderBy("createdAt", "desc")
      )
    : query(
        base,
        where("createdBy", "==", currentUser.uid),
        orderBy("createdAt", "desc")
      );

  const snap = await getDocs(q);

  return snap.docs.map(d => ({
    id: d.id,
    ...d.data()
  }));
}

async function refresh() {

  const own = await getItems(false);

  $("cms-items").innerHTML = own.length
    ? own.map(x => itemCard(x, x.id)).join("")
    : '<p class="cms-note">You have not submitted any content yet.</p>';

  if (canApprove()) {

    const pendingItems = await getItems(true);

    $("cms-pending").innerHTML = pendingItems.length
      ? pendingItems.map(x => itemCard(x, x.id, true)).join("")
      : '<p class="cms-note">No submissions are awaiting approval.</p>';
  }
}

async function downloadPrivatePdf(itemId) {

  try {
    say("Retrieving PDF securely...");

    const result = await callBackend("read", {
      itemId
    });

    openPdf(result.base64, result.fileName);

    say("PDF retrieved.");

  } catch (error) {
    say("Could not open PDF: " + error.message);
  }
}

// --------------------------------------------------
// PDF UPLOAD
// --------------------------------------------------

$("cms-upload-form").addEventListener("submit", async e => {

  e.preventDefault();

  const form = e.currentTarget;
  const fd = new FormData(form);
  const file = fd.get("file");

  if (
    !file ||
    file.type !== "application/pdf" ||
    !file.name.toLowerCase().endsWith(".pdf")
  ) {
    say("Please select a valid PDF file.");
    return;
  }

  if (file.size > 15 * 1024 * 1024) {
    say("The PDF exceeds the 15 MB limit.");
    return;
  }

  const title = String(fd.get("title")).trim();
  const date = String(fd.get("date"));

  if (
    !title ||
    !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(date)
  ) {
    say("Enter a title and valid date.");
    return;
  }

  const submit = form.querySelector(
    'button[type="submit"]'
  );

  submit.disabled = true;

  say(
    "Creating draft and uploading PDF to private Google Drive storage..."
  );

  let createdId = null;

  try {

    const item = {
      type: String(fd.get("type")),
      title,
      noticeNumber: String(fd.get("noticeNumber")).trim(),
      category: String(fd.get("category")),
      applicability: String(fd.get("applicability")).trim(),
      academicYear: String(fd.get("academicYear")).trim(),
      date,
      summary: String(fd.get("summary")).trim(),

      status: "draft",

      createdBy: currentUser.uid,
      createdByEmail: currentUser.email || "",

      createdByName:
        currentAccess.displayName ||
        currentUser.displayName ||
        currentUser.email,

      createdAt: serverTimestamp(),
      fileName: file.name
    };

    const created = await addDoc(
      collection(db, "contentItems"),
      item
    );

    createdId = created.id;

    const base64 = await fileToBase64(file);

    await callBackend("upload", {
      itemId: created.id,
      fileName: file.name,
      mimeType: file.type,
      base64
    });

    form.reset();

    say(
      "Submitted successfully. The PDF is stored privately in Google Drive and awaits approval."
    );

    await refresh();

  } catch (error) {

    say(
      "Submission/upload issue: " +
      error.message +
      (
        createdId
          ? " The draft record was retained; contact the CMS administrator before creating a duplicate."
          : ""
      )
    );

  } finally {
    submit.disabled = false;
  }
});

// --------------------------------------------------
// CONTENT DOWNLOAD
// --------------------------------------------------

$("cms-items").addEventListener("click", e => {

  const button = e.target.closest("[data-download]");

  if (button) {
    downloadPrivatePdf(button.dataset.download);
  }
});

// --------------------------------------------------
// APPROVAL AND REJECTION
// --------------------------------------------------

$("cms-pending").addEventListener("click", async e => {

  const download = e.target.closest("[data-download]");

  if (download) {
    await downloadPrivatePdf(download.dataset.download);
    return;
  }

  const approve = e.target.closest("[data-approve]");
  const reject = e.target.closest("[data-reject]");

  try {

    if (approve) {

      if (
        !confirm(
          "Publish this document? The PDF will become publicly viewable."
        )
      ) {
        return;
      }

      say("Publishing PDF securely...");

      await callBackend("publish", {
        itemId: approve.dataset.approve
      });

      say("Document published successfully.");

      await refresh();
    }

    if (reject) {

      const note = prompt(
        "Reason for rejection (visible to submitter):"
      );

      if (note === null) {
        return;
      }

      await callBackend("reject", {
        itemId: reject.dataset.reject,
        reviewNote: note
      });

      say("Submission rejected; feedback saved.");

      await refresh();
    }

  } catch (error) {
    say("Review action failed: " + error.message);
  }
});

// --------------------------------------------------
// DEAN: AUTHORISED USER MANAGEMENT
// --------------------------------------------------

$("cms-user-form").addEventListener("submit", async e => {

  e.preventDefault();

  const fd = new FormData(e.currentTarget);

  const uid = String(fd.get("uid")).trim();

  const email = String(fd.get("email"))
    .trim()
    .toLowerCase();

  const displayName = String(fd.get("displayName")).trim();

  const role = String(fd.get("role"));

  if (!uid || !email || !displayName) {
    return;
  }

  try {

    await setDoc(
      doc(db, "authorisedUsers", uid),
      {
        active: true,
        role,
        displayName,
        email,

        allowedTools: ["content-management"],

        createdBy: currentUser.uid,
        createdAt: serverTimestamp()
      }
    );

    $("cms-user-message").textContent =
      "Associate authorised. They can now sign in and submit drafts.";

    e.currentTarget.reset();

  } catch (error) {

    $("cms-user-message").textContent =
      "Could not authorise associate: " + error.message;
  }
});

// --------------------------------------------------
// INITIALISE GOOGLE DRIVE BRIDGE
// --------------------------------------------------

initBridge();

// --------------------------------------------------
// FIREBASE AUTHENTICATION STATE AND ROLE CHECK
// --------------------------------------------------

onAuthStateChanged(auth, async user => {

  currentUser = user;

  if (!user) {

    currentAccess = null;

    $("cms-workspace").classList.add("cms-hidden");
    $("cms-login").classList.remove("cms-hidden");

    say(
      "Sign in with your institutional Google account to continue."
    );

    return;
  }

  try {

    if (!user.emailVerified) {
      throw new Error(
        "A verified Google account is required."
      );
    }

    const snap = await getDoc(
      doc(db, "authorisedUsers", user.uid)
    );

    if (!snap.exists()) {
      throw new Error(
        "This account has not been authorised for content management."
      );
    }

    currentAccess = snap.data();

    if (
      currentAccess.active !== true ||
      ![
        "super_admin",
        "content_dean",
        "content_associate",
        "content_approver"
      ].includes(currentAccess.role)
    ) {
      throw new Error(
        "Your account does not have content-management permission."
      );
    }

    $("cms-login").classList.add("cms-hidden");
    $("cms-workspace").classList.remove("cms-hidden");

    $("cms-user").textContent =
      currentAccess.displayName || user.email;

    $("cms-role").textContent =
      currentAccess.role === "content_associate"
        ? "Associate – upload drafts only"
        : currentAccess.role === "content_approver"
          ? "Content Approver – review, approve and publish"
          : "Dean / Content Administrator";

    if (canApprove()) {
      $("cms-review").classList.remove("cms-hidden");
      $("queue-heading").textContent =
        "My submissions and drafts";
    }

    if (isDean()) {
      $("cms-users").classList.remove("cms-hidden");
    }

    say(
      "Signed in and authorised. Waiting for the secure Google Drive bridge..."
    );

    if (!bridgeReady) {

      await new Promise((resolve, reject) => {

        const start = Date.now();

        const poll = window.setInterval(() => {

          if (bridgeReady) {
            window.clearInterval(poll);
            resolve();

          } else if (Date.now() - start > 30000) {
            window.clearInterval(poll);

            reject(
              new Error(
                "Secure backend bridge did not load. Check the Apps Script deployment version."
              )
            );
          }

        }, 250);
      });
    }

    say(
      "Signed in and authorised. Associate submissions require approval before publication."
    );

    await refresh();

  } catch (error) {

    currentAccess = null;

    console.error("CMS authentication/authorisation error:", error);

    say(error.message);

    // Do not sign out for a bridge-loading failure.
    if (
      error.message !==
      "Secure backend bridge did not load. Check the Apps Script deployment version."
    ) {
      await signOut(auth);
    }

    $("cms-login").classList.remove("cms-hidden");
  }
});
