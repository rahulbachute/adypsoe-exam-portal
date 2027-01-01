const { onRequest } = require("firebase-functions/v2/https");
const { initializeApp } = require("firebase-admin/app");
const { getFirestore, FieldValue } = require("firebase-admin/firestore");
const { getStorage } = require("firebase-admin/storage");
const crypto = require("crypto");

initializeApp();
const db = getFirestore();
const bucket = getStorage().bucket();

const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = new Set(["application/pdf", "image/jpeg", "image/png"]);
const REQUIRED = [
  "studentName", "prn", "rollNo", "email", "mobile", "programme", "department",
  "yearSemester", "examType", "academicYear", "examDate", "category", "description", "relief"
];
const LIMITS = {
  studentName: 120, prn: 40, rollNo: 40, email: 180, mobile: 16,
  programme: 40, department: 100, yearSemester: 60, division: 40,
  examType: 80, academicYear: 20, courseName: 150, courseCode: 40,
  examDate: 20, seatNo: 40, category: 120, description: 5000, relief: 2000
};
const clean = value => typeof value === "string" ? value.trim() : "";

function safeName(name) {
  return String(name || "attachment").replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120);
}
function reject(res, code, message) {
  return res.status(code).json({ success: false, message });
}

exports.submitExaminationGrievance = onRequest({
  region: "us-central1",
  cors: ["https://rahulbachute.github.io"],
  maxInstances: 5,
  timeoutSeconds: 60,
  memory: "256MiB"
}, async (req, res) => {
  let uploadedAttachmentPath = "";
  if (req.method !== "POST") return reject(res, 405, "Only POST requests are accepted.");
  try {
    const body = req.body || {};
    const data = {};
    for (const field of REQUIRED) {
      data[field] = clean(body[field]);
      if (!data[field]) return reject(res, 400, "Please complete all mandatory fields.");
    }
    for (const [field, max] of Object.entries(LIMITS)) {
      const value = clean(body[field]);
      if (value.length > max) return reject(res, 400, "One or more fields exceed the permitted length.");
      if (value) data[field] = value;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) return reject(res, 400, "Enter a valid email address.");
    if (!/^[0-9 +()\-]{10,16}$/.test(data.mobile)) return reject(res, 400, "Enter a valid mobile number.");
    if (data.description.length < 30 || data.relief.length < 10) return reject(res, 400, "Please provide a sufficiently detailed grievance and requested redressal.");
    if (body.declaration !== true) return reject(res, 400, "Please accept the declaration before submitting.");

    const ip = String(req.headers["x-forwarded-for"] || req.socket.remoteAddress || "unknown").split(",")[0].trim();
    const ipHash = crypto.createHash("sha256").update(ip).digest("hex");
    const rateRef = db.collection("_grievanceRateLimits").doc(ipHash);
    await db.runTransaction(async tx => {
      const snap = await tx.get(rateRef);
      const now = Date.now();
      const prior = snap.exists ? snap.data() : {};
      const windowStart = Number(prior.windowStart || now);
      const count = now - windowStart < 60 * 60 * 1000 ? Number(prior.count || 0) : 0;
      if (count >= 5) throw new Error("RATE_LIMIT");
      tx.set(rateRef, { windowStart: count ? windowStart : now, count: count + 1, updatedAt: FieldValue.serverTimestamp() });
    }).catch(error => {
      if (error.message === "RATE_LIMIT") throw error;
      throw new Error("RATE_CHECK_FAILED");
    });

    let attachmentPath = "", attachmentName = "";
    if (body.attachment) {
      const attachment = body.attachment;
      if (!ALLOWED_TYPES.has(attachment.contentType) || typeof attachment.data !== "string" || !attachment.data) {
        return reject(res, 400, "The attachment must be a PDF, JPG or PNG file.");
      }
      const bytes = Buffer.from(attachment.data, "base64");
      if (!bytes.length || bytes.length > MAX_ATTACHMENT_BYTES) return reject(res, 400, "The attachment must not exceed 5 MB.");
      attachmentName = safeName(attachment.name);
      const extension = attachment.contentType === "application/pdf" ? "pdf" : attachment.contentType === "image/jpeg" ? "jpg" : "png";
      const caseId = crypto.randomUUID();
      attachmentPath = `examination-grievances/${caseId}/evidence.${extension}`;
      await bucket.file(attachmentPath).save(bytes, {
        resumable: false,
        metadata: { contentType: attachment.contentType, cacheControl: "private, max-age=0, no-transform" }
      });
      uploadedAttachmentPath = attachmentPath;
    }

    const referenceNumber = "ADY-GRV-" + new Date().getFullYear() + "-" +
      crypto.randomBytes(4).toString("hex").toUpperCase();
    const record = {
      ...data,
      referenceNumber,
      status: "Submitted",
      assignedTo: "Examination Grievance Redressal Committee",
      submittedAt: FieldValue.serverTimestamp(),
      attachmentPath,
      attachmentName,
      declaration: true,
      submissionChannel: "Public grievance form"
    };
    delete record._pendingCaseId;
    const docRef = await db.collection("examinationGrievances").add(record);
    return res.status(201).json({ success: true, referenceNumber, caseId: docRef.id });
  } catch (error) {
    if (uploadedAttachmentPath) {
      await bucket.file(uploadedAttachmentPath).delete({ ignoreNotFound: true }).catch(cleanupError =>
        console.error("Could not clean up an unlinked grievance attachment:", cleanupError));
    }
    if (error.message === "RATE_LIMIT") return reject(res, 429, "Too many submissions have been received from this network. Please try again after some time or contact the Examination Cell.");
    console.error("Examination grievance submission failed:", error);
    return reject(res, 500, "The grievance could not be submitted at this time. Please try again later or contact the Examination Cell.");
  }
});
