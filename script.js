const $ = (id) => document.getElementById(id);
let chosenFiles = [];
let restoreArchive = null;
let historyItems = JSON.parse(localStorage.getItem("smartbackup_history_ar") || "[]");

function saveHistory(item) {
  historyItems.unshift(item);
  historyItems = historyItems.slice(0, 50);
  localStorage.setItem("smartbackup_history_ar", JSON.stringify(historyItems));
  renderHistory();
  renderDashboard();
}
function formatDate(date = new Date()) {
  return new Intl.DateTimeFormat("ar-DZ", {dateStyle:"short", timeStyle:"short"}).format(date);
}
function formatBytes(bytes) {
  if (bytes < 1024) return bytes + " بايت";
  if (bytes < 1024*1024) return (bytes/1024).toFixed(1) + " كيلوبايت";
  if (bytes < 1024*1024*1024) return (bytes/1024/1024).toFixed(1) + " ميغابايت";
  return (bytes/1024/1024/1024).toFixed(2) + " جيغابايت";
}
function showToast(message) {
  const toast = $("toast"); toast.textContent = message; toast.classList.add("show");
  setTimeout(() => toast.classList.remove("show"), 2600);
}
function showMessage(id, message, type) {
  const el = $(id); el.textContent = message; el.className = "message " + type;
}
function navigate(section) {
  document.querySelectorAll(".page").forEach(p => p.classList.toggle("active", p.id === section));
  document.querySelectorAll(".nav-item").forEach(b => b.classList.toggle("active", b.dataset.section === section));
  const titles = {dashboard:"لوحة التحكم",backup:"النسخ الاحتياطي",restore:"استعادة الملفات",history:"سجل العمليات"};
  $("pageTitle").textContent = titles[section] || "SmartBackup";
  $("sidebar").classList.remove("open");
}
document.querySelectorAll(".nav-item").forEach(b => b.addEventListener("click", () => navigate(b.dataset.section)));
document.querySelectorAll("[data-go]").forEach(b => b.addEventListener("click", () => navigate(b.dataset.go)));
$("menuBtn").addEventListener("click", () => $("sidebar").classList.toggle("open"));
$("helpBtn").addEventListener("click", () => alert("نصائح: أنشئ نسخة احتياطية بانتظام، واستعمل وسيط تخزين خارجياً، وتأكد من إمكانية فتح ملفات النسخ الاحتياطي."));
$("backupFiles").addEventListener("change", (e) => {
  chosenFiles = Array.from(e.target.files || []);
  $("createBackup").disabled = chosenFiles.length === 0;
  $("selectedFiles").classList.toggle("hidden", chosenFiles.length === 0);
  $("selectedFiles").textContent = chosenFiles.length ? `${chosenFiles.length} ملف(ات) محددة · ${formatBytes(chosenFiles.reduce((n,f)=>n+f.size,0))}` : "";
  $("backupMessage").classList.add("hidden");
});
const drop = $("dropZone");
["dragenter","dragover"].forEach(evt => drop.addEventListener(evt, e => {e.preventDefault();drop.classList.add("dragover")}));
["dragleave","drop"].forEach(evt => drop.addEventListener(evt, e => {e.preventDefault();drop.classList.remove("dragover")}));
drop.addEventListener("drop", e => {
  chosenFiles = Array.from(e.dataTransfer.files || []);
  $("createBackup").disabled = chosenFiles.length === 0;
  $("selectedFiles").classList.toggle("hidden", chosenFiles.length === 0);
  $("selectedFiles").textContent = chosenFiles.length ? `${chosenFiles.length} ملف(ات) محددة · ${formatBytes(chosenFiles.reduce((n,f)=>n+f.size,0))}` : "";
});
$("createBackup").addEventListener("click", async () => {
  if (!chosenFiles.length) return;
  if (typeof JSZip === "undefined") { showMessage("backupMessage","تعذر تحميل مكتبة ZIP. تحقق من اتصال الإنترنت ثم أعد تحميل الصفحة.","error"); return; }
  const btn = $("createBackup"); btn.disabled = true; btn.textContent = "جارٍ إنشاء النسخة...";
  try {
    const zip = new JSZip();
    chosenFiles.forEach((file, i) => {
      const path = file.webkitRelativePath || file.name || `file_${i+1}`;
      zip.file(path, file);
    });
    const blob = await zip.generateAsync({type:"blob", compression:"DEFLATE", compressionOptions:{level:5}});
    const stamp = new Date().toISOString().replace(/[:.]/g,"-").slice(0,19);
    const fileName = `SmartBackup_${stamp}.zip`;
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = fileName; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    const size = chosenFiles.reduce((n,f)=>n+f.size,0);
    saveHistory({type:"نسخ احتياطي",name:fileName,count:chosenFiles.length,size:formatBytes(size),date:formatDate()});
    showMessage("backupMessage",`تم إنشاء النسخة الاحتياطية بنجاح: ${fileName}. احفظ ملف ZIP على مفتاح USB أو قرص خارجي.`,`success`);
    showToast("تم إنشاء النسخة الاحتياطية بنجاح");
  } catch (err) {
    showMessage("backupMessage","حدث خطأ أثناء إنشاء النسخة الاحتياطية: " + err.message,"error");
  } finally { btn.disabled = chosenFiles.length === 0; btn.textContent = "⬆  إنشاء النسخة الاحتياطية"; }
});
$("restoreFile").addEventListener("change", async e => {
  restoreArchive = e.target.files[0] || null;
  $("restoreBtn").disabled = !restoreArchive;
  $("restoreMessage").classList.add("hidden");
  $("restoreInfo").classList.toggle("hidden",!restoreArchive);
  if (restoreArchive) $("restoreInfo").textContent = `الملف المحدد: ${restoreArchive.name} · ${formatBytes(restoreArchive.size)}`;
});
$("restoreBtn").addEventListener("click", async () => {
  if (!restoreArchive) return;
  const btn = $("restoreBtn"); btn.disabled = true; btn.textContent = "جارٍ استخراج الملفات...";
  try {
    if (typeof JSZip === "undefined") throw new Error("تعذر تحميل مكتبة ZIP. تحقق من اتصال الإنترنت.");
    const zip = await JSZip.loadAsync(restoreArchive);
    const entries = Object.values(zip.files).filter(f => !f.dir);
    if (!entries.length) throw new Error("لا يحتوي هذا الأرشيف على ملفات.");
    for (const entry of entries) {
      const blob = await entry.async("blob");
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a"); a.href = url;
      a.download = entry.name.split("/").pop() || "file";
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      await new Promise(resolve => setTimeout(resolve, 120));
    }
    saveHistory({type:"استعادة",name:restoreArchive.name,count:entries.length,size:formatBytes(restoreArchive.size),date:formatDate()});
    showMessage("restoreMessage",`تم استخراج ${entries.length} ملف(ات). سيطلب منك المتصفح اختيار مكان حفظها حسب إعداداته.`,`success`);
    showToast("اكتملت عملية الاستعادة");
  } catch (err) {
    showMessage("restoreMessage","تعذرت استعادة هذا الأرشيف: " + err.message,"error");
  } finally { btn.disabled = false; btn.textContent = "↻  استعادة الملفات"; }
});
function renderHistory() {
  const container = $("historyList");
  if (!historyItems.length) {
    container.className = "empty-state";
    container.innerHTML = '<span class="empty-icon">◷</span><b>لا توجد عمليات مسجلة</b><small>ستظهر العمليات المنفذة هنا.</small>';
    return;
  }
  container.className = "";
  container.innerHTML = historyItems.map(item => `<div class="history-entry"><span class="history-symbol">${item.type==="نسخ احتياطي"?"⬆":"↻"}</span><div><b>${escapeHtml(item.type)} · ${escapeHtml(item.name)}</b><small>${escapeHtml(item.date)} · ${item.count} ملف(ات)</small></div><span class="history-size">${escapeHtml(item.size)}</span></div>`).join("");
}
function renderDashboard() {
  $("backupCount").textContent = historyItems.filter(x=>x.type==="نسخ احتياطي").length;
  const last = historyItems.find(x=>x.type==="نسخ احتياطي");
  $("lastBackup").textContent = last ? last.date.split(" ")[1] : "—";
  const recent = $("recentList");
  if (!historyItems.length) {
    recent.className = "empty-state";
    recent.innerHTML = '<span class="empty-icon">◷</span><b>لا توجد عمليات حالياً</b><small>ستظهر عمليات النسخ الاحتياطي هنا.</small>';
  } else {
    recent.className = "";
    recent.innerHTML = historyItems.slice(0,3).map(item=>`<div class="history-entry"><span class="history-symbol">${item.type==="نسخ احتياطي"?"⬆":"↻"}</span><div><b>${escapeHtml(item.type)} · ${escapeHtml(item.name)}</b><small>${escapeHtml(item.date)} · ${item.count} ملف(ات)</small></div><span class="history-size">${escapeHtml(item.size)}</span></div>`).join("");
  }
}
function escapeHtml(s) { return String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
$("clearHistory").addEventListener("click", () => {
  if (!historyItems.length) return;
  if (confirm("هل تريد حقاً مسح سجل العمليات من هذا المتصفح؟")) {
    historyItems = []; localStorage.removeItem("smartbackup_history_ar"); renderHistory(); renderDashboard(); showToast("تم مسح السجل");
  }
});
renderHistory(); renderDashboard();
