import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { initializeAppCheck, ReCaptchaV3Provider, getToken } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app-check.js";
import { firebaseConfig } from "./firebase-config.js";

const $ = id => document.getElementById(id);
const app = initializeApp(firebaseConfig);

// Replace this with the reCAPTCHA v3 site key registered for the portal domain.
// The matching secret is not placed in this file; Firebase App Check manages verification.
const RECAPTCHA_SITE_KEY = "REPLACE_WITH_RECAPTCHA_V3_SITE_KEY";
const SUBMISSION_ENDPOINT = "https://us-central1-adypsoe-exam-portal.cloudfunctions.net/submitExaminationGrievance";
const appCheck = initializeAppCheck(app, {
  provider: new ReCaptchaV3Provider(RECAPTCHA_SITE_KEY),
  isTokenAutoRefreshEnabled: true
});

let submitting = false;
function status(el, msg, type = "") {
  el.textContent = msg;
  el.className = "grv-status" + (type ? " " + type : "");
}
function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] || "");
    reader.onerror = () => reject(new Error("The selected attachment could not be read."));
    reader.readAsDataURL(file);
  });
}

$("grv-form").addEventListener("submit", async event => {
  event.preventDefault();
  if (submitting) return;
  const form = event.currentTarget;
  if (!form.reportValidity()) return;

  const fd = new FormData(form);
  const file = fd.get("attachment");
  if (file && file.size > 0 &&
      (file.size > 5 * 1024 * 1024 ||
       !["application/pdf", "image/jpeg", "image/png"].includes(file.type))) {
    status($("grv-submit-status"), "Attachment must be PDF, JPG or PNG and must not exceed 5 MB.", "error");
    return;
  }

  const btn = $("grv-submit");
  submitting = true;
  btn.disabled = true;
  btn.textContent = "Submitting…";
  status($("grv-submit-status"), "Submitting your grievance securely. Please do not close this page.");

  try {
    const payload = {
      studentName: String(fd.get("studentName")).trim(),
      prn: String(fd.get("prn")).trim(),
      rollNo: String(fd.get("rollNo")).trim(),
      email: String(fd.get("email")).trim().toLowerCase(),
      mobile: String(fd.get("mobile")).trim(),
      programme: String(fd.get("programme")),
      department: String(fd.get("department")),
      yearSemester: String(fd.get("yearSemester")).trim(),
      division: String(fd.get("division")).trim(),
      examType: String(fd.get("examType")),
      academicYear: String(fd.get("academicYear")),
      courseName: String($("courseName").selectedOptions[0]?.dataset.courseName || "").trim(),
      courseCode: String($("courseName").value || "").trim(),
      examDate: String(fd.get("examDate")),
      seatNo: String(fd.get("seatNo")).trim(),
      category: String(fd.get("category")),
      description: String(fd.get("description")).trim(),
      relief: String(fd.get("relief")).trim(),
      declaration: $("declaration").checked
    };

    if (!payload.courseName || !payload.courseCode) {\n      status($("grv-submit-status"), "Please select a course from the list before submitting.", "error");\n      return;\n    }\n\n    if (file && file.size > 0) {
      payload.attachment = {
        name: file.name,
        contentType: file.type,
        data: await fileToBase64(file)
      };
    }

    const tokenResult = await getToken(appCheck, false);
    const response = await fetch(SUBMISSION_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Firebase-AppCheck": tokenResult.token
      },
      body: JSON.stringify(payload)
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.success) {
      throw new Error(result.message || "The server could not accept the submission.");
    }

    form.classList.add("grv-hidden");
    $("grv-confirmation").classList.remove("grv-hidden");
    $("grv-reference").textContent = result.referenceNumber;
    status($("grv-submit-status"), "Grievance submitted successfully.", "success");
  } catch (error) {
    status($("grv-submit-status"),
      "Submission could not be completed: " + (error.message || error) +
      ". Please check your details and connection. If the issue persists, contact the Examination Cell.",
      "error");
  } finally {
    submitting = false;
    btn.disabled = false;
    btn.textContent = "Submit grievance";
  }
});

$("grv-form").addEventListener("reset", () => {
  status($("grv-submit-status"), "");
  $("grv-submit-status").classList.add("grv-hidden");
});
$("grv-new").addEventListener("click", () => {
  $("grv-confirmation").classList.add("grv-hidden");
  $("grv-form").reset();
  $("grv-form").classList.remove("grv-hidden");
});
