const STORE_KEY = "fieldApp.encounters.v1";
const QUEUE_KEY = "fieldApp.syncQueue.v1";
const SCOPE_LABELS = {
  social: "Social media",
  portfolio: "Website / portfolio",
  print: "Print sales & exhibitions",
  book: "Book publication",
  commercial: "Commercial licensing"
};
const STATUS_FLOW = ["Signed", "Shot", "Edited", "Delivered", "Published"];
const CHANNEL_SCOPE = {
  instagram: "social",
  site: "portfolio",
  print: "print",
  book: "book",
  commercial: "commercial"
};

let content;
let route = "home";
let draft = null;
let signaturePad = null;
let mediaRecorder = null;
let audioChunks = [];

const app = document.querySelector("#app");
const syncBadge = document.querySelector("#syncBadge");
document.querySelector("#homeBtn").addEventListener("click", () => navigate("home"));
window.addEventListener("online", updateSyncBadge);
window.addEventListener("offline", updateSyncBadge);

init();

async function init() {
  content = await fetch("config/app-content.json").then((res) => res.json());
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
  updateSyncBadge();
  navigate("home");
}

function navigate(nextRoute, payload) {
  route = nextRoute;
  window.scrollTo({ top: 0, behavior: "instant" });
  const renderers = {
    home: renderHome,
    pitch: renderPitch,
    release: renderRelease,
    contact: renderContact,
    story: renderStory,
    done: renderDone,
    encounters: renderEncounters,
    encounter: () => renderEncounter(payload),
    privacy: renderPrivacy
  };
  renderers[route]();
}

function renderHome() {
  const encounters = getEncounters();
  const queue = getQueue();
  app.innerHTML = `
    <section class="hero">
      <div>
        <p class="eyebrow">One-handed field workflow</p>
        <h2>Pitch, release, contact, story, done.</h2>
      </div>
      <button class="primary-button xl" id="newEncounter">New encounter</button>
    </section>

    <section class="dashboard-grid">
      <button class="metric" id="openEncounters">
        <strong>${encounters.length}</strong>
        <span>Encounters</span>
      </button>
      <div class="metric">
        <strong>${queue.length}</strong>
        <span>Queued sync tasks</span>
      </div>
      <button class="metric" id="openPrivacy">
        <strong>GDPR</strong>
        <span>Export / erasure</span>
      </button>
    </section>

    <section class="panel">
      <h3>Recent</h3>
      ${encounters.length ? encounters.slice(0, 4).map(renderEncounterRow).join("") : `<p class="muted">No encounters yet.</p>`}
    </section>
  `;
  document.querySelector("#newEncounter").addEventListener("click", startEncounter);
  document.querySelector("#openEncounters").addEventListener("click", () => navigate("encounters"));
  document.querySelector("#openPrivacy").addEventListener("click", () => navigate("privacy"));
  bindEncounterRows();
}

function startEncounter() {
  draft = {
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    status: "Signed",
    gps: null,
    release: { language: defaultSubjectLanguage(), scopes: {}, versions: [] },
    subject: {},
    story: {},
    assets: [],
    publications: [],
    syncState: "local"
  };
  navigator.geolocation?.getCurrentPosition(
    (position) => {
      draft.gps = {
        lat: Number(position.coords.latitude.toFixed(6)),
        lng: Number(position.coords.longitude.toFixed(6)),
        accuracy: Math.round(position.coords.accuracy)
      };
    },
    () => {},
    { enableHighAccuracy: true, timeout: 5000 }
  );
  navigate("pitch");
}

function renderPitch() {
  app.innerHTML = `
    <section class="pitch-screen">
      <div class="portfolio-strip">
        ${content.pitch.images.map((src, index) => `<img src="${src}" alt="Portfolio image ${index + 1}" />`).join("")}
      </div>
      <p class="pitch-line">${escapeHtml(content.pitch.line)}</p>
      <button class="primary-button sticky-bottom" id="continueRelease">Continue</button>
    </section>
  `;
  document.querySelector("#continueRelease").addEventListener("click", () => navigate("release"));
}

function renderRelease() {
  const lang = draft.release.language;
  app.innerHTML = `
    <form class="flow-form" id="releaseForm">
      <div class="flow-heading">
        <p class="eyebrow">Consent / model release</p>
        <h2>${lang === "it" ? "Liberatoria" : "Model release"}</h2>
        <div class="segmented" role="group" aria-label="Language">
          <button type="button" class="${lang === "en" ? "active" : ""}" data-lang="en">EN</button>
          <button type="button" class="${lang === "it" ? "active" : ""}" data-lang="it">IT</button>
        </div>
      </div>

      <div class="notice">${escapeHtml(content.release.summary[lang])}</div>
      <details>
        <summary>${lang === "it" ? "Testo completo e privacy" : "Full text and privacy"}</summary>
        <p>${escapeHtml(content.release.legalText[lang])}</p>
        <p>${escapeHtml(content.release.privacy[lang])}</p>
      </details>

      <label class="check-row critical">
        <input type="checkbox" id="age18" ${draft.release.age18 ? "checked" : ""} />
        <span>${lang === "it" ? "Confermo di avere almeno 18 anni." : "I confirm I am at least 18 years old."}</span>
      </label>
      <label class="check-row">
        <input type="checkbox" id="guardianVariant" ${draft.release.guardianVariant ? "checked" : ""} />
        <span>${lang === "it" ? "Tutore legale firma per un minore." : "Legal guardian is signing for a minor."}</span>
      </label>
      <div id="guardianFields" class="${draft.release.guardianVariant ? "" : "hidden"}">
        <label>Guardian full name<input id="guardianName" value="${escapeAttr(draft.release.guardianName || "")}" autocomplete="name" /></label>
        <label>Relationship<input id="guardianRelationship" value="${escapeAttr(draft.release.guardianRelationship || "")}" /></label>
      </div>

      <fieldset>
        <legend>${lang === "it" ? "Ambiti consentiti" : "Consent scopes"}</legend>
        ${Object.entries(SCOPE_LABELS).map(([key, label]) => `
          <label class="check-row">
            <input type="checkbox" data-scope="${key}" ${draft.release.scopes[key] ? "checked" : ""} />
            <span>${label}</span>
          </label>
        `).join("")}
      </fieldset>

      <label>Full legal name<input id="releaseName" required value="${escapeAttr(draft.release.fullName || "")}" autocomplete="name" /></label>
      <label>Date<input id="releaseDate" type="date" required value="${draft.release.date || today()}" /></label>
      <label>Verification photo<input id="verificationPhoto" type="file" accept="image/*" capture="environment" /></label>

      <div id="signatureMount"></div>
      <button class="primary-button" type="submit">Sign release</button>
    </form>
  `;

  document.querySelectorAll("[data-lang]").forEach((button) => {
    button.addEventListener("click", () => {
      draft.release.language = button.dataset.lang;
      renderRelease();
    });
  });
  document.querySelector("#age18").addEventListener("change", (event) => {
    draft.release.age18 = event.target.checked;
    if (event.target.checked) {
      draft.release.guardianVariant = false;
      document.querySelector("#guardianVariant").checked = false;
      document.querySelector("#guardianFields").classList.add("hidden");
    }
  });
  document.querySelector("#guardianVariant").addEventListener("change", (event) => {
    draft.release.guardianVariant = event.target.checked;
    if (event.target.checked) {
      draft.release.age18 = false;
      document.querySelector("#age18").checked = false;
    }
    document.querySelector("#guardianFields").classList.toggle("hidden", !event.target.checked);
  });
  mountSignaturePad(draft.release.signatureDataUrl);
  document.querySelector("#releaseForm").addEventListener("submit", completeRelease);
}

async function completeRelease(event) {
  event.preventDefault();
  const age18 = document.querySelector("#age18").checked;
  const guardianVariant = document.querySelector("#guardianVariant").checked;
  const guardianName = document.querySelector("#guardianName")?.value.trim();
  const guardianRelationship = document.querySelector("#guardianRelationship")?.value.trim();
  if (!age18 && !guardianVariant) {
    alert("The app cannot produce a release signed by a minor. Confirm 18+ or switch to guardian signature.");
    return;
  }
  if (guardianVariant && (!guardianName || !guardianRelationship)) {
    alert("Guardian name and relationship are required.");
    return;
  }
  const signatureDataUrl = signaturePad.getDataUrl();
  if (!signatureDataUrl) {
    alert("Signature is required.");
    return;
  }
  const photo = document.querySelector("#verificationPhoto").files[0];
  const photoDataUrl = photo ? await fileToDataUrl(photo) : draft.release.verificationPhoto;
  if (!photoDataUrl) {
    alert("Verification photo is required.");
    return;
  }
  draft.release = {
    ...draft.release,
    fullName: document.querySelector("#releaseName").value.trim(),
    date: document.querySelector("#releaseDate").value,
    age18,
    guardianVariant,
    guardianName,
    guardianRelationship,
    signatureDataUrl,
    verificationPhoto: photoDataUrl,
    signedAt: new Date().toISOString(),
    scopes: Object.fromEntries([...document.querySelectorAll("[data-scope]")].map((input) => [input.dataset.scope, input.checked])),
    immutable: true,
    versions: [
      {
        version: 1,
        signedAt: new Date().toISOString(),
        note: "Original signed release"
      }
    ]
  };
  draft.release.releaseArtifact = makeReleaseArtifact(draft);
  addQueueTask("generate_pdf", draft.id);
  addQueueTask("send_release_email", draft.id);
  navigate("contact");
}

function renderContact() {
  app.innerHTML = `
    <form class="flow-form" id="contactForm">
      <div class="flow-heading">
        <p class="eyebrow">Contact</p>
        <h2>Where should the photos go?</h2>
      </div>
      <label>Email<input id="email" type="email" required inputmode="email" list="domains" value="${escapeAttr(draft.subject.email || "")}" /></label>
      <datalist id="domains">
        <option value="@gmail.com"></option>
        <option value="@icloud.com"></option>
        <option value="@outlook.com"></option>
        <option value="@hotmail.com"></option>
        <option value="@yahoo.com"></option>
      </datalist>
      <label>Instagram<input id="instagram" inputmode="text" placeholder="@handle" value="${escapeAttr(draft.subject.instagram || "")}" /></label>
      <label>Phone / WhatsApp<input id="phone" type="tel" inputmode="tel" value="${escapeAttr(draft.subject.phone || "")}" /></label>
      <button class="primary-button" type="submit">Continue</button>
    </form>
  `;
  document.querySelector("#contactForm").addEventListener("submit", (event) => {
    event.preventDefault();
    draft.subject = {
      email: document.querySelector("#email").value.trim(),
      instagram: document.querySelector("#instagram").value.trim(),
      phone: document.querySelector("#phone").value.trim()
    };
    navigate("story");
  });
}

function renderStory() {
  app.innerHTML = `
    <form class="flow-form" id="storyForm">
      <div class="flow-heading">
        <p class="eyebrow">Story</p>
        <h2>${escapeHtml(content.storyPrompt)}</h2>
      </div>
      <div class="segmented full">
        <button type="button" class="active" data-story-mode="text">Text</button>
        <button type="button" data-story-mode="voice">Voice</button>
      </div>
      <div id="textStory">
        <label>Quote<textarea id="quote" rows="6">${escapeHtml(draft.story.transcript || "")}</textarea></label>
      </div>
      <div id="voiceStory" class="hidden">
        <button type="button" class="secondary-button" id="recordBtn">Record 30-60s memo</button>
        <audio id="audioPreview" controls class="${draft.story.audioDataUrl ? "" : "hidden"}" src="${draft.story.audioDataUrl || ""}"></audio>
        <p class="muted">Speech-to-text is queued for sync; edit the transcript after processing.</p>
      </div>
      <button class="primary-button" type="submit">Finish encounter</button>
    </form>
  `;
  document.querySelectorAll("[data-story-mode]").forEach((button) => button.addEventListener("click", switchStoryMode));
  document.querySelector("#recordBtn").addEventListener("click", toggleRecording);
  document.querySelector("#storyForm").addEventListener("submit", (event) => {
    event.preventDefault();
    draft.story.transcript = document.querySelector("#quote").value.trim();
    if (draft.story.audioDataUrl) addQueueTask("transcribe_audio", draft.id);
    saveEncounter(draft);
    addQueueTask("sync_encounter", draft.id);
    navigate("done");
  });
}

function renderDone() {
  app.innerHTML = `
    <section class="done-screen">
      <div class="success-mark">✓</div>
      <h2>Encounter saved</h2>
      <div class="summary-list">
        <p><strong>Name</strong><span>${escapeHtml(draft.release.fullName)}</span></p>
        <p><strong>Email</strong><span>${escapeHtml(draft.subject.email)}</span></p>
        <p><strong>Status</strong><span>${draft.status}</span></p>
      </div>
      <div class="subject-card">
        <h3>What happens next</h3>
        <p>${escapeHtml(content.deliveryTimeline[draft.release.language])}</p>
        <p>${escapeHtml(draft.subject.email)}</p>
      </div>
      <button class="primary-button" id="backHome">Done</button>
    </section>
  `;
  document.querySelector("#backHome").addEventListener("click", () => {
    draft = null;
    navigate("home");
  });
}

function renderEncounters() {
  const encounters = getEncounters();
  app.innerHTML = `
    <section class="toolbar">
      <input id="search" placeholder="Search name, email, location, scope" />
      <select id="statusFilter">
        <option value="">All statuses</option>
        ${STATUS_FLOW.map((status) => `<option>${status}</option>`).join("")}
      </select>
    </section>
    <section class="panel encounter-list" id="encounterList">
      ${encounters.map(renderEncounterRow).join("") || `<p class="muted">No encounters yet.</p>`}
    </section>
  `;
  const refresh = () => {
    const query = document.querySelector("#search").value.toLowerCase();
    const status = document.querySelector("#statusFilter").value;
    const filtered = getEncounters().filter((encounter) => {
      const haystack = [
        encounter.release.fullName,
        encounter.subject.email,
        encounter.subject.instagram,
        encounter.createdAt,
        ...Object.entries(encounter.release.scopes).filter(([, allowed]) => allowed).map(([scope]) => scope)
      ].join(" ").toLowerCase();
      return (!status || encounter.status === status) && haystack.includes(query);
    });
    document.querySelector("#encounterList").innerHTML = filtered.map(renderEncounterRow).join("") || `<p class="muted">No matches.</p>`;
    bindEncounterRows();
  };
  document.querySelector("#search").addEventListener("input", refresh);
  document.querySelector("#statusFilter").addEventListener("change", refresh);
  bindEncounterRows();
}

function renderEncounter(id) {
  const encounter = getEncounters().find((item) => item.id === id);
  if (!encounter) return navigate("encounters");
  const grantedScopes = Object.entries(encounter.release.scopes).filter(([, allowed]) => allowed).map(([scope]) => SCOPE_LABELS[scope]);
  app.innerHTML = `
    <section class="panel detail">
      <p class="eyebrow">${new Date(encounter.createdAt).toLocaleString()}</p>
      <h2>${escapeHtml(encounter.release.fullName)}</h2>
      <p class="muted">${escapeHtml(encounter.subject.email)}</p>
      <label>Status
        <select id="statusSelect">${STATUS_FLOW.map((status) => `<option ${status === encounter.status ? "selected" : ""}>${status}</option>`).join("")}</select>
      </label>
      <div class="scope-pills">${grantedScopes.map((scope) => `<span>${scope}</span>`).join("") || "<span>No scopes granted</span>"}</div>
    </section>

    <section class="panel">
      <h3>Delivery</h3>
      <label>Manual gallery link<input id="galleryLink" value="${escapeAttr(encounter.delivery?.galleryLink || "")}" placeholder="https://..." /></label>
      <button class="secondary-button" id="saveDelivery">Save delivery link</button>
    </section>

    <section class="panel">
      <h3>Publish tracker</h3>
      <label>Intended use
        <select id="publicationChannel">
          <option value="instagram">Instagram</option>
          <option value="site">Site</option>
          <option value="print">Print</option>
          <option value="book">Book</option>
          <option value="commercial">Commercial</option>
        </select>
      </label>
      <div id="scopeWarning" class="warning hidden"></div>
      <button class="primary-button" id="addPublication">Mark use</button>
      <div class="timeline">
        ${(encounter.publications || []).map((publication) => `<p><strong>${publication.channel}</strong><span>${new Date(publication.date).toLocaleDateString()}</span></p>`).join("") || `<p class="muted">No publications tracked.</p>`}
      </div>
    </section>

    <section class="panel">
      <h3>Record</h3>
      <button class="ghost-button" id="downloadRelease">Download release artifact</button>
      <button class="danger-button" id="eraseSubject">Erase personal data</button>
    </section>
  `;
  document.querySelector("#statusSelect").addEventListener("change", (event) => updateEncounter(encounter.id, { status: event.target.value }));
  document.querySelector("#saveDelivery").addEventListener("click", () => {
    updateEncounter(encounter.id, {
      delivery: { galleryLink: document.querySelector("#galleryLink").value.trim(), sentAt: new Date().toISOString() },
      status: "Delivered"
    });
    addQueueTask("send_delivery_email", encounter.id);
    navigate("encounter", encounter.id);
  });
  const checkScope = () => renderScopeWarning(encounter);
  document.querySelector("#publicationChannel").addEventListener("change", checkScope);
  document.querySelector("#addPublication").addEventListener("click", () => addPublication(encounter));
  document.querySelector("#downloadRelease").addEventListener("click", () => downloadText(`${encounter.id}-release.html`, encounter.release.releaseArtifact));
  document.querySelector("#eraseSubject").addEventListener("click", () => erasePersonalData(encounter.id));
  checkScope();
}

function renderPrivacy() {
  app.innerHTML = `
    <section class="panel">
      <h2>GDPR tools</h2>
      <p class="muted">Export subject data or erase personal data while retaining the immutable signed release artifact.</p>
      <label>Encounter
        <select id="privacyEncounter">
          ${getEncounters().map((encounter) => `<option value="${encounter.id}">${escapeHtml(encounter.release.fullName || "Redacted")} · ${escapeHtml(encounter.subject.email || "no email")}</option>`).join("")}
        </select>
      </label>
      <button class="secondary-button" id="exportData">Export JSON</button>
      <button class="danger-button" id="eraseData">Erase personal data</button>
    </section>
  `;
  document.querySelector("#exportData").addEventListener("click", () => {
    const id = document.querySelector("#privacyEncounter").value;
    const encounter = getEncounters().find((item) => item.id === id);
    downloadText(`${id}-export.json`, JSON.stringify(encounter, null, 2));
  });
  document.querySelector("#eraseData").addEventListener("click", () => erasePersonalData(document.querySelector("#privacyEncounter").value));
}

function renderEncounterRow(encounter) {
  return `
    <button class="encounter-row" data-id="${encounter.id}">
      <span>
        <strong>${escapeHtml(encounter.release.fullName || "Unnamed")}</strong>
        <small>${escapeHtml(encounter.subject.email || "No email")} · ${new Date(encounter.createdAt).toLocaleDateString()}</small>
      </span>
      <em>${encounter.status}</em>
    </button>
  `;
}

function bindEncounterRows() {
  document.querySelectorAll("[data-id]").forEach((row) => row.addEventListener("click", () => navigate("encounter", row.dataset.id)));
}

function renderScopeWarning(encounter) {
  const channel = document.querySelector("#publicationChannel").value;
  const requiredScope = CHANNEL_SCOPE[channel];
  const warning = document.querySelector("#scopeWarning");
  if (encounter.release.scopes[requiredScope]) {
    warning.classList.add("hidden");
    warning.textContent = "";
  } else {
    warning.classList.remove("hidden");
    warning.textContent = `Hard warning: ${SCOPE_LABELS[requiredScope]} consent was not granted. Do not publish for this use without a new release version.`;
  }
}

function addPublication(encounter) {
  const channel = document.querySelector("#publicationChannel").value;
  const requiredScope = CHANNEL_SCOPE[channel];
  if (!encounter.release.scopes[requiredScope] && !confirm("Consent does not cover this use. Record the warning anyway?")) return;
  updateEncounter(encounter.id, {
    status: "Published",
    publications: [...(encounter.publications || []), { channel, requiredScope, date: new Date().toISOString() }]
  });
  navigate("encounter", encounter.id);
}

function erasePersonalData(id) {
  if (!confirm("Erase personal data and flag this encounter as revoked? The signed release artifact is retained.")) return;
  const encounters = getEncounters().map((encounter) => {
    if (encounter.id !== id) return encounter;
    return {
      ...encounter,
      subject: { email: "", instagram: "", phone: "" },
      story: { transcript: "", audioDataUrl: "" },
      assets: [],
      status: "Revoked",
      revokedAt: new Date().toISOString(),
      release: {
        ...encounter.release,
        fullName: "Redacted",
        verificationPhoto: "",
        signatureDataUrl: ""
      }
    };
  });
  localStorage.setItem(STORE_KEY, JSON.stringify(encounters));
  addQueueTask("gdpr_erasure", id);
  navigate("encounters");
}

function switchStoryMode(event) {
  document.querySelectorAll("[data-story-mode]").forEach((button) => button.classList.toggle("active", button === event.target));
  document.querySelector("#textStory").classList.toggle("hidden", event.target.dataset.storyMode !== "text");
  document.querySelector("#voiceStory").classList.toggle("hidden", event.target.dataset.storyMode !== "voice");
}

async function toggleRecording() {
  const button = document.querySelector("#recordBtn");
  if (mediaRecorder?.state === "recording") {
    mediaRecorder.stop();
    button.textContent = "Record 30-60s memo";
    return;
  }
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  audioChunks = [];
  mediaRecorder = new MediaRecorder(stream);
  mediaRecorder.addEventListener("dataavailable", (event) => audioChunks.push(event.data));
  mediaRecorder.addEventListener("stop", async () => {
    const blob = new Blob(audioChunks, { type: "audio/webm" });
    draft.story.audioDataUrl = await blobToDataUrl(blob);
    const preview = document.querySelector("#audioPreview");
    preview.src = draft.story.audioDataUrl;
    preview.classList.remove("hidden");
    stream.getTracks().forEach((track) => track.stop());
  });
  mediaRecorder.start();
  button.textContent = "Stop recording";
  setTimeout(() => {
    if (mediaRecorder?.state === "recording") toggleRecording();
  }, 60000);
}

function mountSignaturePad(existingDataUrl) {
  const mount = document.querySelector("#signatureMount");
  mount.append(document.querySelector("#signatureTemplate").content.cloneNode(true));
  const canvas = document.querySelector("#signatureCanvas");
  const ctx = canvas.getContext("2d");
  let drawing = false;
  let hasInk = Boolean(existingDataUrl);

  if (existingDataUrl) {
    const image = new Image();
    image.onload = () => ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    image.src = existingDataUrl;
  }

  const draw = (event) => {
    if (!drawing) return;
    const rect = canvas.getBoundingClientRect();
    const point = event.touches?.[0] || event;
    const x = ((point.clientX - rect.left) / rect.width) * canvas.width;
    const y = ((point.clientY - rect.top) / rect.height) * canvas.height;
    ctx.lineWidth = 6;
    ctx.lineCap = "round";
    ctx.strokeStyle = "#1C2B2C";
    ctx.lineTo(x, y);
    ctx.stroke();
    hasInk = true;
  };
  const start = (event) => {
    drawing = true;
    ctx.beginPath();
    draw(event);
  };
  const stop = () => {
    drawing = false;
    ctx.beginPath();
  };
  canvas.addEventListener("mousedown", start);
  canvas.addEventListener("mousemove", draw);
  window.addEventListener("mouseup", stop);
  canvas.addEventListener("touchstart", start, { passive: true });
  canvas.addEventListener("touchmove", draw, { passive: true });
  canvas.addEventListener("touchend", stop);
  document.querySelector("#clearSignature").addEventListener("click", () => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    hasInk = false;
  });
  signaturePad = {
    getDataUrl: () => (hasInk ? canvas.toDataURL("image/png") : "")
  };
}

function saveEncounter(encounter) {
  const encounters = getEncounters().filter((item) => item.id !== encounter.id);
  encounters.unshift(encounter);
  localStorage.setItem(STORE_KEY, JSON.stringify(encounters));
}

function updateEncounter(id, patch) {
  const encounters = getEncounters().map((encounter) => (encounter.id === id ? { ...encounter, ...patch } : encounter));
  localStorage.setItem(STORE_KEY, JSON.stringify(encounters));
}

function getEncounters() {
  return JSON.parse(localStorage.getItem(STORE_KEY) || "[]");
}

function addQueueTask(type, encounterId) {
  const queue = getQueue();
  queue.push({ id: crypto.randomUUID(), type, encounterId, createdAt: new Date().toISOString(), status: navigator.onLine ? "ready" : "offline" });
  localStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
  updateSyncBadge();
}

function getQueue() {
  return JSON.parse(localStorage.getItem(QUEUE_KEY) || "[]");
}

function updateSyncBadge() {
  const queueCount = getQueue().length;
  syncBadge.textContent = `${navigator.onLine ? "Online" : "Offline"} · ${queueCount} queued`;
}

function makeReleaseArtifact(encounter) {
  const scopes = Object.entries(encounter.release.scopes).filter(([, allowed]) => allowed).map(([scope]) => SCOPE_LABELS[scope]).join(", ") || "No scopes granted";
  return `<!doctype html><html><head><meta charset="utf-8"><title>Release ${encounter.id}</title></head><body>
    <h1>Signed model release</h1>
    <p><strong>Encounter:</strong> ${encounter.id}</p>
    <p><strong>Name:</strong> ${escapeHtml(encounter.release.fullName)}</p>
    <p><strong>Signed:</strong> ${escapeHtml(encounter.release.signedAt)}</p>
    <p><strong>Scopes:</strong> ${escapeHtml(scopes)}</p>
    <p><strong>Guardian:</strong> ${escapeHtml(encounter.release.guardianName || "Not applicable")}</p>
    <p><strong>Legal placeholder:</strong> ${escapeHtml(content.release.legalText[encounter.release.language])}</p>
  </body></html>`;
}

function downloadText(filename, text) {
  const blob = new Blob([text || ""], { type: "text/plain" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function fileToDataUrl(file) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.readAsDataURL(file);
  });
}

function blobToDataUrl(blob) {
  return fileToDataUrl(blob);
}

function defaultSubjectLanguage() {
  return navigator.language.toLowerCase().startsWith("it") ? "it" : "en";
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" })[char]);
}

function escapeAttr(value = "") {
  return escapeHtml(value);
}
