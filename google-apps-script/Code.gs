const CFG = {
  projectId: 'adypsoe-exam-portal',
  maxBytes: 15 * 1024 * 1024,
  roles: ['super_admin', 'content_dean', 'content_associate', 'content_approver'],
  approverRoles: ['super_admin', 'content_dean', 'content_approver']
};

function doGet(e) {
  if (e && e.parameter && e.parameter.bridge === '1') {
    return HtmlService.createHtmlOutputFromFile('Bridge')
      .setTitle('ADYPSOE CMS secure bridge')
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
  }
  return out_({ok:true, service:'ADYPSOE CMS Drive backend', version:'1.1.0'});
}

// Called by google.script.run from the HTML-Service iframe. No cross-origin fetch is used.
function bridgeRequest(payload) {
  try {
    return handleRequest_(payload || {});
  } catch (err) {
    return {ok:false, error:String(err && err.message || err)};
  }
}

// Retained for direct diagnostics; the browser CMS uses the HTML-Service bridge.
function doPost(e) {
  try {
    return out_(handleRequest_(JSON.parse((e && e.postData && e.postData.contents) || '{}')));
  } catch (err) {
    return out_({ok:false, error:String(err && err.message || err)});
  }
}

function handleRequest_(b) {
  const who = verify_(b.idToken);
  const role = authorised_(who.localId);
  if (!role || role.active !== true || CFG.roles.indexOf(role.role) < 0) {
    throw Error('CMS access denied.');
  }
  let result;
  if (b.action === 'upload') result = upload_(b, who, role);
  else if (b.action === 'publish') result = publish_(b, who, role);
  else if (b.action === 'read') result = read_(b, who, role);
  else if (b.action === 'reject') result = reject_(b, who, role);
  else throw Error('Unsupported action.');
  return {ok:true, result:result};
}

function verify_(token) {
  if (!token) throw Error('Missing Firebase ID token.');
  const key = prop_('FIREBASE_WEB_API_KEY');
  const r = UrlFetchApp.fetch(
    'https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' + encodeURIComponent(key),
    {method:'post', contentType:'application/json', payload:JSON.stringify({idToken:token}), muteHttpExceptions:true}
  );
  const d = JSON.parse(r.getContentText() || '{}');
  if (r.getResponseCode() !== 200 || !d.users || !d.users.length || d.users[0].emailVerified !== true) {
    throw Error('Firebase identity verification failed.');
  }
  return {localId:d.users[0].localId, email:String(d.users[0].email || '').toLowerCase()};
}

function authorised_(uid) {
  const r = UrlFetchApp.fetch(fs_('authorisedUsers/' + encodeURIComponent(uid)), {
    headers:{Authorization:'Bearer ' + ScriptApp.getOAuthToken()}, muteHttpExceptions:true
  });
  if (r.getResponseCode() !== 200) return null;
  const f = JSON.parse(r.getContentText()).fields || {};
  return {active:!!(f.active && f.active.booleanValue), role:f.role && f.role.stringValue};
}

function upload_(b, user, role) {
  const id = id_(b.itemId), meta = item_(id);
  if (meta.createdBy !== user.localId || meta.status !== 'draft' || meta.fileId) {
    throw Error('Draft ownership/status check failed or a PDF is already attached.');
  }
  const name = name_(b.fileName);
  if (b.mimeType !== 'application/pdf') throw Error('Only PDF files are accepted.');
  const encoded = String(b.base64 || '');
  if (!encoded || encoded.length > Math.ceil(CFG.maxBytes * 4 / 3) + 8) {
    throw Error('The PDF is empty or exceeds the 15 MB limit.');
  }
  const bytes = Utilities.base64Decode(encoded);
  if (!bytes.length || bytes.length > CFG.maxBytes) throw Error('The PDF is empty or exceeds the 15 MB limit.');
  const file = DriveApp.getFolderById(prop_('CMS_DRAFTS_FOLDER_ID'))
    .createFile(Utilities.newBlob(bytes, 'application/pdf', name));
  file.setDescription('ADYPSOE CMS draft ' + id + ' uploaded by ' + user.email);
  try {
    patch_(id, {fileId:file.getId(), fileName:name});
  } catch (err) {
    try { file.setTrashed(true); } catch (ignored) {}
    throw err;
  }
  return {fileId:file.getId(), fileName:name};
}

function publish_(b, user, role) {
  if (CFG.approverRoles.indexOf(role.role) < 0) throw Error('Approval permission denied.');
  const id = id_(b.itemId), meta = item_(id);
  if (meta.status !== 'draft' || !meta.fileId) throw Error('Only a draft with an uploaded PDF can be published.');
  const destination = DriveApp.getFolderById(prop_(meta.type === 'timetable'
    ? 'CMS_PUBLISHED_TIMETABLES_FOLDER_ID' : 'CMS_PUBLISHED_NOTICES_FOLDER_ID'));
  const file = DriveApp.getFileById(meta.fileId);
  const drafts = DriveApp.getFolderById(prop_('CMS_DRAFTS_FOLDER_ID'));
  try {
    file.moveTo(destination);
    file.setSharing(DriveApp.Access.ANYONE, DriveApp.Permission.VIEW);
    const url = 'https://drive.google.com/file/d/' + file.getId() + '/view';
    patch_(id, {
      status:'published',
      fileUrl:url,
      publishedAt:{timestampValue:new Date().toISOString()},
      reviewedBy:user.localId,
      reviewedByEmail:user.email
    });
    return {fileUrl:url, fileId:file.getId()};
  } catch (err) {
    // Best-effort rollback: never intentionally leave a failed publication public.
    try { file.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE); } catch (ignored1) {}
    try { file.moveTo(drafts); } catch (ignored2) {}
    throw Error('Publication failed; rollback was attempted. ' + String(err.message || err));
  }
}

function reject_(b, user, role) {
  if (CFG.approverRoles.indexOf(role.role) < 0) throw Error('Approval permission denied.');
  const id = id_(b.itemId), meta = item_(id);
  if (meta.status !== 'draft') throw Error('Only a draft can be rejected.');
  const rejectedId = PropertiesService.getScriptProperties().getProperty('CMS_REJECTED_FOLDER_ID');
  const file = meta.fileId ? DriveApp.getFileById(meta.fileId) : null;
  const drafts = DriveApp.getFolderById(prop_('CMS_DRAFTS_FOLDER_ID'));
  try {
    if (file && rejectedId) file.moveTo(DriveApp.getFolderById(rejectedId));
    patch_(id, {
      status:'rejected',
      reviewNote:String(b.reviewNote || '').slice(0,1000),
      reviewedBy:user.localId,
      reviewedByEmail:user.email,
      reviewedAt:{timestampValue:new Date().toISOString()}
    });
    return {rejected:true};
  } catch (err) {
    if (file && rejectedId) { try { file.moveTo(drafts); } catch (ignored) {} }
    throw Error('Rejection update failed. ' + String(err.message || err));
  }
}

function read_(b, user, role) {
  const meta = item_(id_(b.itemId));
  if (meta.status !== 'published' &&
      meta.createdBy !== user.localId &&
      CFG.approverRoles.indexOf(role.role) < 0) {
    throw Error('Document access denied.');
  }
  if (!meta.fileId) throw Error('PDF is not available.');
  const blob = DriveApp.getFileById(meta.fileId).getBlob();
  return {
    fileName:meta.fileName || 'document.pdf',
    mimeType:'application/pdf',
    base64:Utilities.base64Encode(blob.getBytes())
  };
}

function item_(id) {
  const r = UrlFetchApp.fetch(fs_('contentItems/' + encodeURIComponent(id)), {
    headers:{Authorization:'Bearer ' + ScriptApp.getOAuthToken()}, muteHttpExceptions:true
  });
  if (r.getResponseCode() !== 200) throw Error('CMS record not found.');
  const f = JSON.parse(r.getContentText()).fields || {};
  const value = k => f[k] && (f[k].stringValue || f[k].timestampValue);
  return {
    createdBy:value('createdBy'), status:value('status'), type:value('type'),
    fileId:value('fileId'), fileName:value('fileName')
  };
}

function patch_(id, obj) {
  const fields = {};
  Object.keys(obj).forEach(k => {
    const v = obj[k];
    fields[k] = v && typeof v === 'object' && v.timestampValue
      ? {timestampValue:v.timestampValue}
      : {stringValue:String(v)};
  });
  const masks = Object.keys(obj).map(k => 'updateMask.fieldPaths=' + encodeURIComponent(k)).join('&');
  const r = UrlFetchApp.fetch(fs_('contentItems/' + encodeURIComponent(id)) + '?' + masks, {
    method:'patch', contentType:'application/json',
    headers:{Authorization:'Bearer ' + ScriptApp.getOAuthToken()},
    payload:JSON.stringify({fields:fields}), muteHttpExceptions:true
  });
  if (r.getResponseCode() < 200 || r.getResponseCode() > 299) {
    throw Error('Could not update Firestore metadata: ' + r.getContentText());
  }
}

function fs_(path) {
  const project = PropertiesService.getScriptProperties().getProperty('FIREBASE_PROJECT_ID') || CFG.projectId;
  return 'https://firestore.googleapis.com/v1/projects/' + project + '/databases/(default)/documents/' + path;
}
function prop_(key) {
  const value = PropertiesService.getScriptProperties().getProperty(key);
  if (!value) throw Error('Missing Apps Script property: ' + key);
  return value;
}
function id_(value) {
  const s = String(value || '');
  if (!/^[A-Za-z0-9_-]{10,80}$/.test(s)) throw Error('Invalid content ID.');
  return s;
}
function name_(value) {
  const s = String(value || 'document.pdf').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').slice(0,150);
  return /\.pdf$/i.test(s) ? s : s + '.pdf';
}
function out_(value) {
  return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON);
}
