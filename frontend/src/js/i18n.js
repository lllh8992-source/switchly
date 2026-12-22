// Interface languages. Add a new one by copying a block and translating it.
// {name}, {p}, {d}, {q}, {n} are filled in by t().
export const LANGS = { ar: "العربية", en: "English", fr: "Français" };

const D = {
  en: {
    brand_sub: "Pick a platform",
    search_platforms: "Search platforms",
    manage: "＋ Manage Platforms",
    settings: "Settings",
    back: "← All platforms",
    search_accounts: "Search accounts",
    refresh: "Refresh",
    style_title: "Account style",
    style_orb: "Orbs",
    style_card: "Cards",
    acc_zero: "0 accounts", acc_one: "1 account", acc_many: "{n} accounts",
    active: "ACTIVE",
    signed_in: "Currently signed in",
    switch_btn: "Switch to this account",
    remove: "Remove",
    add: "＋ Add account",
    opening: "Opening {p}…",
    adding_hint: "Sign in to {p} in the window that just opened. When you are done, come back here and press “Save account”.",
    save_account: "Save account",
    noacc_title: "No accounts yet",
    noacc_hint: "Sign in on the platform first, then press “Add account” below",
    nomatch: "Nothing matches “{q}”",
    plat_nomatch: "No platform matches “{q}”",
    plat_none: "No platforms shown yet. Press “Manage Platforms” below to add the ones you use.",
    installed: "Installed",
    switching: "Switching to {name}…",
    t_switched: "Switched to {name}",
    t_saved: "Saved {name}",
    t_removed: "Removed {name}",
    failed: "Failed: {msg}",
    confirm_remove: "Remove “{name}” from Switchly?\n(This only deletes the saved copy, not your real account.)",
    save_title: "Save current account",
    save_desc: "Name the account you just signed in to.",
    save_ph: "Account name",
    cancel: "Cancel", save: "Save", close: "Close",
    ps_title: "Platform Settings",
    ps_off: "Disabled platforms. Click to enable them.",
    ps_on: "Visible platforms. Click to disable them.",
    ps_alloff: "Everything is enabled",
    ps_allon: "Nothing is visible yet",
    bg_btn: "Backgrounds", bg_title: "Choose a background", bg_default: "Default", bg_aurora: "Aurora", bg_space: "Space", bg_grid: "Neon grid", bg_custom: "My image", bg_add: "Add image", bg_remove: "Remove image", bg_bad: "Could not use this image.",
    lay_title: "Interface", lay_quick: "QUICK SWITCH", lay_platforms: "PLATFORMS", lay_add: "+ Add account", lay_open: "Open accounts", lay_signed: "signed in as {n}", lay_n_quick: "Quick switch", lay_n_orbit: "Orbit", lay_n_bento: "Bento", lay_n_poster: "Posters", lay_n_classic: "Classic",
    e_noasset: "Version {d} exists on GitHub but has no Switchly.exe attached.", upd_auto: "Update {v} found — downloading…", upd_bar_ready: "Update {v} is ready", upd_restart: "Restart now",
    set_title: "Settings",
    set_lang: "Language",
    set_about: "Switchly is free and open source (GPLv3). It saves no passwords.",
    e_nologin: "No signed-in account found for {p}. Sign in to {p} first (tick “Stay signed in” / “Remember me”), then press “Save account” again.",
    e_nosteam: "Steam did not store this login ({d}). Sign in to Steam again with “Remember me” ticked, wait until Steam is fully open, then press “Save account”.",
    e_steamclose: "Steam did not close in time. Close Steam yourself (Steam → Exit), then press “Save account” again.",
    e_close: "Could not close {p} (still running: {d}). Close it yourself and try again.",
    e_denied: "Windows refused to close {p} ({d}). It may be running as administrator: close it yourself, or run Switchly as administrator.",
    e_inuse: "A {p} file is in use. Close {p} and try again.",
    e_name: "Please type a name for the account.",
    e_nofiles: "This platform has no login files defined.",
    e_notfound: "That saved account was not found.",
    e_badid: "Invalid account.",
    e_unknown: "Unknown platform: {p}",
    e_launch: "Switched, but {p} could not be started: {d}",
    e_generic: "Something went wrong: {d}",
    upd_btn: "Check for updates",
    upd_checking: "Checking…",
    upd_version: "Version {v}",
    upd_latest: "You have the latest version ({v}).",
    upd_found: "New version {v} is available.",
    upd_now: "Update now",
    upd_download: "Download update",
    upd_progress: "Downloading… {a} / {b} MB",
    upd_ready: "Download complete. Press “Update now” to restart with the new version.",
    upd_restarting: "Restarting…",
    upd_done: "Switchly was updated to version {v} ✓",
    e_exists: "This Steam account is already saved as “{d}”.",
    upd_doing: "Downloading and installing the update…",
    e_relogin: "{p} is now on its sign-in screen. Sign in with the NEW account, then press “Add account” again and type its name.",
    e_network: "Could not reach GitHub ({d}). Check your internet connection.",
    e_norelease: "No published release was found yet.",
    e_update: "The update failed: {d}",
    e_noupdate: "There is nothing to update.",
  },
  ar: {
    brand_sub: "اختر المنصة",
    search_platforms: "ابحث عن منصة",
    manage: "＋ إدارة المنصات",
    settings: "الإعدادات",
    back: "→ كل المنصات",
    search_accounts: "ابحث عن حساب",
    refresh: "تحديث",
    style_title: "شكل الحسابات",
    style_orb: "كرات",
    style_card: "بطاقات",
    acc_zero: "لا توجد حسابات", acc_one: "حساب واحد", acc_many: "{n} حسابات",
    active: "نشط",
    signed_in: "مسجّل الدخول حاليًا",
    switch_btn: "التبديل إلى هذا الحساب",
    remove: "حذف",
    add: "＋ إضافة حساب",
    opening: "جارٍ فتح {p}…",
    adding_hint: "سجّل الدخول في {p} في النافذة التي فُتحت للتو. وعند الانتهاء ارجع إلى هنا واضغط «حفظ الحساب».",
    save_account: "حفظ الحساب",
    noacc_title: "لا توجد حسابات بعد",
    noacc_hint: "سجّل الدخول في المنصة أولًا، ثم اضغط «إضافة حساب» بالأسفل",
    nomatch: "لا شيء يطابق «{q}»",
    plat_nomatch: "لا توجد منصة تطابق «{q}»",
    plat_none: "لا توجد منصات ظاهرة. اضغط «إدارة المنصات» بالأسفل لإضافة المنصات التي تستخدمها.",
    installed: "مثبّتة",
    switching: "جارٍ التبديل إلى {name}…",
    t_switched: "تم التبديل إلى {name}",
    t_saved: "تم حفظ {name}",
    t_removed: "تم حذف {name}",
    failed: "فشل: {msg}",
    confirm_remove: "حذف «{name}» من Switchly؟\n(يُحذف الحساب المحفوظ فقط، وليس حسابك الحقيقي.)",
    save_title: "حفظ الحساب الحالي",
    save_desc: "اكتب اسمًا للحساب الذي سجّلت دخوله للتو.",
    save_ph: "اسم الحساب",
    cancel: "إلغاء", save: "حفظ", close: "إغلاق",
    ps_title: "إعدادات المنصات",
    ps_off: "المنصات المعطّلة. اضغط لتفعيلها.",
    ps_on: "المنصات الظاهرة. اضغط لإخفائها.",
    ps_alloff: "كل المنصات مفعّلة",
    ps_allon: "لا توجد منصات ظاهرة",
    bg_btn: "الخلفيات", bg_title: "اختر الخلفية", bg_default: "الافتراضية", bg_aurora: "الشفق", bg_space: "الفضاء", bg_grid: "الشبكة النيون", bg_custom: "صورتي", bg_add: "أضف صورة", bg_remove: "حذف الصورة", bg_bad: "تعذّر استخدام هذه الصورة.",
    lay_title: "الواجهة", lay_quick: "تبديل سريع", lay_platforms: "المنصات", lay_add: "+ إضافة حساب", lay_open: "فتح الحسابات", lay_signed: "مسجّل باسم {n}", lay_n_quick: "تبديل سريع", lay_n_orbit: "المدار", lay_n_bento: "بينتو", lay_n_poster: "بطاقات طولية", lay_n_classic: "كلاسيك",
    e_noasset: "الإصدار {d} موجود في GitHub لكن بدون ملف Switchly.exe مرفق.", upd_auto: "تم العثور على تحديث {v} — جارٍ التنزيل…", upd_bar_ready: "التحديث {v} جاهز", upd_restart: "أعد التشغيل الآن",
    set_title: "الإعدادات",
    set_lang: "اللغة",
    set_about: "Switchly مجاني ومفتوح المصدر (GPLv3). لا يحفظ أي كلمات مرور.",
    e_nologin: "لم أجد حسابًا مسجَّلًا دخوله في {p}. سجّل الدخول في {p} أولًا (فعّل «البقاء متصلًا» / «تذكرني»)، ثم اضغط «حفظ الحساب» مرة أخرى.",
    e_nosteam: "لم يحفظ Steam هذا الدخول ({d}). سجّل الدخول في Steam مرة أخرى مع تفعيل «تذكّرني»، وانتظر حتى يفتح Steam بالكامل، ثم اضغط «حفظ الحساب».",
    e_steamclose: "لم يُغلق Steam في الوقت المناسب. أغلقه بنفسك (Steam ← خروج)، ثم اضغط «حفظ الحساب» مرة أخرى.",
    e_close: "تعذّر إغلاق {p} (ما زال يعمل: {d}). أغلقه بنفسك ثم أعد المحاولة.",
    e_denied: "رفض ويندوز إغلاق {p} ({d}). ربما يعمل كمسؤول: أغلقه بنفسك، أو شغّل Switchly كمسؤول.",
    e_inuse: "أحد ملفات {p} قيد الاستخدام. أغلق {p} ثم أعد المحاولة.",
    e_name: "اكتب اسمًا للحساب من فضلك.",
    e_nofiles: "هذه المنصة ليس لها ملفات تسجيل دخول معرّفة.",
    e_notfound: "لم أجد هذا الحساب المحفوظ.",
    e_badid: "حساب غير صالح.",
    e_unknown: "منصة غير معروفة: {p}",
    e_launch: "تم التبديل، لكن تعذّر تشغيل {p}: {d}",
    e_generic: "حدث خطأ: {d}",
    upd_btn: "التحقق من التحديثات",
    upd_checking: "جارٍ التحقق…",
    upd_version: "الإصدار {v}",
    upd_latest: "أنت تستخدم أحدث إصدار ({v}).",
    upd_found: "يتوفر إصدار جديد {v}.",
    upd_now: "حدّث الآن",
    upd_download: "تنزيل التحديث",
    upd_progress: "جارٍ التنزيل… {a} / {b} ميغابايت",
    upd_ready: "اكتمل التنزيل. اضغط «حدّث الآن» لإعادة التشغيل بالإصدار الجديد.",
    upd_restarting: "جارٍ إعادة التشغيل…",
    upd_done: "تم تحديث Switchly إلى الإصدار {v} ✓",
    e_exists: "هذا الحساب محفوظ مسبقًا باسم «{d}».",
    upd_doing: "جارٍ تنزيل التحديث وتثبيته…",
    e_relogin: "{p} الآن على شاشة تسجيل الدخول. سجّل الدخول بالحساب الجديد، ثم اضغط «إضافة حساب» مرة أخرى واكتب اسمه.",
    e_network: "تعذّر الوصول إلى GitHub ({d}). تحقق من اتصال الإنترنت.",
    e_norelease: "لم يُنشر أي إصدار بعد.",
    e_update: "فشل التحديث: {d}",
    e_noupdate: "لا يوجد ما يمكن تحديثه.",
  },
  fr: {
    brand_sub: "Choisissez une plateforme",
    search_platforms: "Rechercher une plateforme",
    manage: "＋ Gérer les plateformes",
    settings: "Paramètres",
    back: "← Toutes les plateformes",
    search_accounts: "Rechercher un compte",
    refresh: "Actualiser",
    style_title: "Style des comptes",
    style_orb: "Sphères",
    style_card: "Cartes",
    acc_zero: "0 compte", acc_one: "1 compte", acc_many: "{n} comptes",
    active: "ACTIF",
    signed_in: "Actuellement connecté",
    switch_btn: "Passer à ce compte",
    remove: "Supprimer",
    add: "＋ Ajouter un compte",
    opening: "Ouverture de {p}…",
    adding_hint: "Connectez-vous à {p} dans la fenêtre qui vient de s’ouvrir. Ensuite, revenez ici et appuyez sur « Enregistrer le compte ».",
    save_account: "Enregistrer le compte",
    noacc_title: "Aucun compte pour l’instant",
    noacc_hint: "Connectez-vous d’abord à la plateforme, puis appuyez sur « Ajouter un compte » ci-dessous",
    nomatch: "Aucun résultat pour « {q} »",
    plat_nomatch: "Aucune plateforme ne correspond à « {q} »",
    plat_none: "Aucune plateforme affichée. Appuyez sur « Gérer les plateformes » ci-dessous pour ajouter celles que vous utilisez.",
    installed: "Installée",
    switching: "Passage à {name}…",
    t_switched: "Passé à {name}",
    t_saved: "{name} enregistré",
    t_removed: "{name} supprimé",
    failed: "Échec : {msg}",
    confirm_remove: "Supprimer « {name} » de Switchly ?\n(Seule la copie enregistrée est supprimée, pas votre vrai compte.)",
    save_title: "Enregistrer le compte actuel",
    save_desc: "Donnez un nom au compte que vous venez de connecter.",
    save_ph: "Nom du compte",
    cancel: "Annuler", save: "Enregistrer", close: "Fermer",
    ps_title: "Paramètres des plateformes",
    ps_off: "Plateformes désactivées. Cliquez pour les activer.",
    ps_on: "Plateformes visibles. Cliquez pour les désactiver.",
    ps_alloff: "Tout est activé",
    ps_allon: "Rien n’est visible pour l’instant",
    bg_btn: "Arrière-plans", bg_title: "Choisissez un arrière-plan", bg_default: "Par défaut", bg_aurora: "Aurore", bg_space: "Espace", bg_grid: "Grille néon", bg_custom: "Mon image", bg_add: "Ajouter une image", bg_remove: "Supprimer l’image", bg_bad: "Impossible d’utiliser cette image.",
    lay_title: "Interface", lay_quick: "BASCULE RAPIDE", lay_platforms: "PLATEFORMES", lay_add: "+ Ajouter un compte", lay_open: "Ouvrir les comptes", lay_signed: "connecté : {n}", lay_n_quick: "Bascule rapide", lay_n_orbit: "Orbite", lay_n_bento: "Bento", lay_n_poster: "Affiches", lay_n_classic: "Classique",
    e_noasset: "La version {d} existe sur GitHub mais sans fichier Switchly.exe.", upd_auto: "Mise à jour {v} trouvée — téléchargement…", upd_bar_ready: "La mise à jour {v} est prête", upd_restart: "Redémarrer maintenant",
    set_title: "Paramètres",
    set_lang: "Langue",
    set_about: "Switchly est gratuit et open source (GPLv3). Il n’enregistre aucun mot de passe.",
    e_nologin: "Aucun compte connecté trouvé pour {p}. Connectez-vous d’abord à {p} (cochez « Rester connecté » / « Se souvenir de moi »), puis appuyez de nouveau sur « Enregistrer le compte ».",
    e_nosteam: "Steam n’a pas mémorisé cette connexion ({d}). Reconnectez-vous à Steam en cochant « Se souvenir de moi », attendez que Steam soit complètement ouvert, puis appuyez sur « Enregistrer le compte ».",
    e_steamclose: "Steam ne s’est pas fermé à temps. Fermez Steam vous-même (Steam → Quitter), puis appuyez de nouveau sur « Enregistrer le compte ».",
    e_close: "Impossible de fermer {p} (toujours actif : {d}). Fermez-le vous-même puis réessayez.",
    e_denied: "Windows a refusé de fermer {p} ({d}). Il s’exécute peut-être en administrateur : fermez-le vous-même ou lancez Switchly en administrateur.",
    e_inuse: "Un fichier de {p} est en cours d’utilisation. Fermez {p} puis réessayez.",
    e_name: "Saisissez un nom pour le compte.",
    e_nofiles: "Cette plateforme n’a aucun fichier de connexion défini.",
    e_notfound: "Ce compte enregistré est introuvable.",
    e_badid: "Compte invalide.",
    e_unknown: "Plateforme inconnue : {p}",
    e_launch: "Compte changé, mais {p} n’a pas pu démarrer : {d}",
    e_generic: "Une erreur s’est produite : {d}",
    upd_btn: "Rechercher des mises à jour",
    upd_checking: "Vérification…",
    upd_version: "Version {v}",
    upd_latest: "Vous avez la dernière version ({v}).",
    upd_found: "La nouvelle version {v} est disponible.",
    upd_now: "Mettre à jour",
    upd_download: "Télécharger la mise à jour",
    upd_progress: "Téléchargement… {a} / {b} Mo",
    upd_ready: "Téléchargement terminé. Appuyez sur « Mettre à jour » pour redémarrer avec la nouvelle version.",
    upd_restarting: "Redémarrage…",
    upd_done: "Switchly a été mis à jour vers la version {v} ✓",
    e_exists: "Ce compte est déjà enregistré sous le nom « {d} ».",
    upd_doing: "Téléchargement et installation de la mise à jour…",
    e_relogin: "{p} est maintenant sur son écran de connexion. Connectez-vous avec le NOUVEAU compte, puis appuyez de nouveau sur « Ajouter un compte » et saisissez son nom.",
    e_network: "Impossible de joindre GitHub ({d}). Vérifiez votre connexion Internet.",
    e_norelease: "Aucune version publiée pour l’instant.",
    e_update: "La mise à jour a échoué : {d}",
    e_noupdate: "Rien à mettre à jour.",
  },
};

let lang = "en";
try {
  const saved = localStorage.getItem("switchly-lang");
  if (D[saved]) lang = saved;
  else {
    const nav = (navigator.language || "en").slice(0, 2).toLowerCase();
    if (D[nav]) lang = nav;
  }
} catch (e) { /* storage can be unavailable: keep the default */ }

export const getLang = () => lang;

export function setLang(l) {
  if (!D[l]) return;
  lang = l;
  try { localStorage.setItem("switchly-lang", l); } catch (e) { /* ignore */ }
  applyStatic();
}

export function t(key, vars) {
  let s = (D[lang] && D[lang][key]) ?? D.en[key] ?? key;
  if (vars) for (const k in vars) s = s.split("{" + k + "}").join(vars[k]);
  return s;
}

export function accCount(n) {
  return n === 0 ? t("acc_zero") : n === 1 ? t("acc_one") : t("acc_many", { n });
}

// Errors from the Go side look like  code|argument|detail  (see engine/errors.go).
export function friendly(err) {
  const raw = String(err || "");
  const parts = raw.split("|");
  if (parts.length === 3 && D.en["e_" + parts[0]]) {
    return t("e_" + parts[0], { p: parts[1], d: parts[2] });
  }
  return t("e_generic", { d: raw });
}

// Fills every element that carries a data-i18n* attribute, and sets direction.
export function applyStatic() {
  const html = document.documentElement;
  html.lang = lang;
  html.dir = lang === "ar" ? "rtl" : "ltr";
  document.querySelectorAll("[data-i18n]").forEach((el) => { el.textContent = t(el.dataset.i18n); });
  document.querySelectorAll("[data-i18n-ph]").forEach((el) => { el.placeholder = t(el.dataset.i18nPh); });
  document.querySelectorAll("[data-i18n-title]").forEach((el) => { el.title = t(el.dataset.i18nTitle); });
}
