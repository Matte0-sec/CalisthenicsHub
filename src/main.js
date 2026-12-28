import { firebaseConfigured } from "./firebase.js";
import { ensureUserProfile, login, logout, register, sendPasswordReset, subscribeToAuth } from "./services/auth.js";
import {
  createGroup,
  createCalendarEvent,
  deleteCalendarEvent,
  deleteGroup,
  getActiveInvites,
  getGroup,
  getGroupMembers,
  getProfile,
  joinGroup,
  leaveGroup,
  removeMember,
  renameGroup,
  rotateInvite,
  saveUserWeeklyPlan,
  resetUserWeeklyPlan,
  subscribeToGroupCalendarEvents,
  subscribeToPrivateCalendarEvents,
  getUserWeeklyPlan,
  sendGroupChatMessage,
  subscribeToGroupChat,
  updateAchievedSkills,
  updateMemberAchievedSkills,
  updateDisplayName
} from "./services/data.js";
import { clearAvatarCache, getAvatarObjectUrl, uploadAvatar } from "./services/avatars.js";
import { SKILLS, SKILL_CATEGORIES, SKILL_BY_ID } from "./data/skills.js";
import { getLevel } from "./lib/levels.js";
import "./styles.css";

const root = document.querySelector("#app");
const state = {
  user: null,
  profile: null,
  group: null,
  members: [],
  invites: [],
  invitesLoaded: false,
  invitesLoading: false,
  invitesError: "",
  invitesLoadVersion: 0,
  view: "dashboard",
  authMode: "login",
  loading: true,
  loadingProgress: { percent: 0, label: "Anwendung wird gestartet" },
  loadError: "",
  mobileNavOpen: false,
  adminSkillTargetUid: null,
  weeklyPlanOverride: null,
  adminWeeklyPlanTargetUid: null,
  adminWeeklyPlanOverride: null,
  adminWeeklyPlanLoading: false,
  adminWeeklyPlanError: "",
  adminWeeklyPlanLoadVersion: 0,
  adminEditorMode: null,
  chatMessages: [],
  chatLoading: false,
  chatError: "",
  chatUnsubscribe: null,
  chatSubscribedGroupId: null,
  chatLoadVersion: 0,
  calendarEvents: [],
  calendarGroupEvents: [],
  calendarPrivateEvents: [],
  calendarLoading: false,
  calendarError: "",
  calendarGroupUnsubscribe: null,
  calendarPrivateUnsubscribe: null,
  calendarLoadVersion: 0,
  calendarViewYear: new Date().getFullYear(),
  calendarViewMonth: new Date().getMonth(),
  calendarSelectedDate: `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, "0")}-${String(new Date().getDate()).padStart(2, "0")}`
};
let authRevision = 0;
let toastTimer;
const MEMBER_PLAN_LOAD_TIMEOUT_MS = 7000;
const CALENDAR_WEEKDAY_LABELS = ["MO", "DI", "MI", "DO", "FR", "SA", "SO"];

const navigation = [
  ["dashboard", "⌂", "Dashboard"],
  ["members", "◉", "Mitglieder"],
  ["skills", "✦", "Skills"],
  ["weekly-plan", "▦", "Wochenplan"],
  ["calendar", "◷", "Kalender"],
  ["group-chat", "✉", "Gruppenchat"],
  ["leaderboard", "↗", "Rangliste"],
  ["profile", "◎", "Mein Profil"],
  ["settings", "⚙", "Einstellungen"]
];

const SKILL_ESTIMATED_DAYS = {
  "frogstand": 7,
  "muscle-up": 35,
  "handstand": 28,
  "handstand-push-up": 42,
  "l-sit-to-handstand": 56,
  "front-lever": 49,
  "back-lever": 49,
  "elbow-lever": 21,
  "planche": 84,
  "90-degree": 70,
  "full-front-lever": 84,
  "human-flag": 70,
  "victorian": 105,
  "maltese": 112
};

const SKILL_BOOSTER_EXERCISES = {
  "handstand": [
    { day: "Montag", name: "Wall Handstand Hold", volume: "6x30-45s" },
    { day: "Freitag", name: "Handstand Kick-up Drills", volume: "6x4-6 Versuche" },
    { day: "Freitag", name: "Shoulder Taps an der Wand", volume: "4x10 je Seite" }
  ],
  "muscle-up": [
    { day: "Dienstag", name: "Explosive Chest-to-Bar Pull-ups", volume: "5x3-5" },
    { day: "Freitag", name: "False Grip Pulls", volume: "4x5-8" },
    { day: "Freitag", name: "Muscle-up Übergang (Band)", volume: "5x3-5" }
  ],
  "front-lever": [
    { day: "Dienstag", name: "Front Lever Raises (Tuck)", volume: "5x4-6" },
    { day: "Freitag", name: "Front Lever Isometric Holds", volume: "6x8-12s" }
  ],
  "planche": [
    { day: "Montag", name: "Planche Lean", volume: "6x15-20s" },
    { day: "Freitag", name: "Pseudo Planche Push-ups (Langsam)", volume: "5x5-8" }
  ]
};

const LEVEL_WEEKLY_PLANS = [
  {
    id: "basis",
    maxLevel: 2,
    title: "Basis-Wochenplan",
    goal: "Technik festigen, Grundkraft aufbauen und die Belastung sauber vertragen.",
    days: [
      {
        day: "Montag",
        focus: "Push Basics",
        exercises: [
          { name: "Push-ups", volume: "4x8-12" },
          { name: "Dips (assistiert falls nötig)", volume: "3x6-10" },
          { name: "Pike Push-ups", volume: "3x5-8" },
          { name: "Plank", volume: "3x60-90s" }
        ]
      },
      {
        day: "Dienstag",
        focus: "Pull Basics",
        exercises: [
          { name: "Pull-ups (Band falls nötig)", volume: "4x5-8" },
          { name: "Australian Rows", volume: "3x10-12" },
          { name: "Dead Hang", volume: "3x30-45s" },
          { name: "Scapula Pull-ups", volume: "3x8-10" }
        ]
      },
      {
        day: "Mittwoch",
        focus: "Regeneration",
        exercises: [
          { name: "Mobility Flow", volume: "30 Min" },
          { name: "Ganzkörper Stretching", volume: "10 Min" }
        ]
      },
      {
        day: "Donnerstag",
        focus: "Beine & Core",
        exercises: [
          { name: "Explosive Squats", volume: "3x15" },
          { name: "Ausfallschritte", volume: "3x12 je Seite" },
          { name: "Glute Bridge", volume: "3x15" },
          { name: "Hollow Hold", volume: "3x25-40s" }
        ]
      },
      {
        day: "Freitag",
        focus: "Skill Grundlagen",
        exercises: [
          { name: "Frogstand Hold", volume: "5x15-30s" },
          { name: "L-Sit Tuck Hold", volume: "5x10-20s" },
          { name: "Handstand an der Wand", volume: "6x20-30s" },
          { name: "Wrist Prep", volume: "8 Min" }
        ]
      },
      {
        day: "Samstag",
        focus: "Leichter Ganzkörper",
        exercises: [
          { name: "Push-ups", volume: "3x10" },
          { name: "Rows", volume: "3x10" },
          { name: "Air Squats", volume: "3x15" },
          { name: "Mobility Cooldown", volume: "15 Min" }
        ]
      },
      {
        day: "Sonntag",
        focus: "Ruhe",
        exercises: [
          { name: "Spaziergang", volume: "30-45 Min" },
          { name: "Optional Stretching", volume: "10 Min" }
        ]
      }
    ]
  },
  {
    id: "fortgeschritten",
    maxLevel: 4,
    title: "Fortgeschrittenen-Wochenplan",
    goal: "Kraft und Skill-Kontrolle zusammenführen, Volumen kontrolliert steigern.",
    days: [
      {
        day: "Montag",
        focus: "Push Strength",
        exercises: [
          { name: "Dips", volume: "5x6-10" },
          { name: "Pseudo Planche Push-ups", volume: "4x6-10" },
          { name: "Handstand Push-up Progression", volume: "5x3-6" },
          { name: "L-Sit", volume: "5x15-25s" }
        ]
      },
      {
        day: "Dienstag",
        focus: "Pull Strength",
        exercises: [
          { name: "Pull-ups", volume: "5x6-10" },
          { name: "Explosive Pull-ups", volume: "4x3-6" },
          { name: "Front Lever Tuck/Advanced Tuck", volume: "5x8-15s" },
          { name: "Scapula Retraction Rows", volume: "3x10-12" }
        ]
      },
      {
        day: "Mittwoch",
        focus: "Aktive Regeneration",
        exercises: [
          { name: "Mobility Session", volume: "30 Min" },
          { name: "Zone-2 Cardio", volume: "20-30 Min" },
          { name: "Schulter-Prehab", volume: "3x12-15" }
        ]
      },
      {
        day: "Donnerstag",
        focus: "Legs & Power",
        exercises: [
          { name: "Bulgarian Split Squat", volume: "4x8-10 je Seite" },
          { name: "Jump Squats", volume: "4x10" },
          { name: "Nordic Curl (assistiert)", volume: "3x5-8" },
          { name: "Hanging Knee Raises", volume: "4x10-12" }
        ]
      },
      {
        day: "Freitag",
        focus: "Skill Session",
        exercises: [
          { name: "Freier Handstand", volume: "20 Min Praxis" },
          { name: "Back Lever Progression", volume: "5x8-12s" },
          { name: "Muscle-up Technik", volume: "6x2-4" },
          { name: "Wrist + Shoulder Cooldown", volume: "10 Min" }
        ]
      },
      {
        day: "Samstag",
        focus: "Conditioning",
        exercises: [
          { name: "EMOM Zirkel", volume: "20 Min" },
          { name: "Burpees", volume: "4x12" },
          { name: "Mountain Climbers", volume: "4x30s" },
          { name: "Plank to Push-up", volume: "3x12" }
        ]
      },
      {
        day: "Sonntag",
        focus: "Ruhe",
        exercises: [
          { name: "Spaziergang", volume: "30-60 Min" },
          { name: "Mobility", volume: "10-15 Min" }
        ]
      }
    ]
  },
  {
    id: "elite",
    maxLevel: 7,
    title: "Elite-Wochenplan",
    goal: "High-Skill-Leistung maximieren und Regeneration aktiv steuern.",
    days: [
      {
        day: "Montag",
        focus: "Max Push",
        exercises: [
          { name: "Planche Progression Holds", volume: "6x8-12s" },
          { name: "Handstand Push-ups", volume: "6x3-6" },
          { name: "Weighted Dips", volume: "5x5-8" },
          { name: "Maltese Lean", volume: "4x8-12s" }
        ]
      },
      {
        day: "Dienstag",
        focus: "Max Pull",
        exercises: [
          { name: "Weighted Pull-ups", volume: "5x4-6" },
          { name: "Front Lever Full/Tuck", volume: "6x8-12s" },
          { name: "Back Lever Full", volume: "5x8-12s" },
          { name: "Muscle-up Clean Reps", volume: "6x2-3" }
        ]
      },
      {
        day: "Mittwoch",
        focus: "Recovery Protocol",
        exercises: [
          { name: "Mobility Session", volume: "35 Min" },
          { name: "Zone-2 Cardio", volume: "30 Min" },
          { name: "Soft Tissue Work", volume: "15 Min" }
        ]
      },
      {
        day: "Donnerstag",
        focus: "Lower Body Power",
        exercises: [
          { name: "Pistol Squats", volume: "5x5 je Seite" },
          { name: "Box Jumps", volume: "5x6" },
          { name: "Nordic Ham Curls", volume: "4x5-6" },
          { name: "Dragon Flag", volume: "4x5-8" }
        ]
      },
      {
        day: "Freitag",
        focus: "Skill Peak",
        exercises: [
          { name: "L-Sit to Handstand", volume: "6x2-4" },
          { name: "90 Degree Push-up", volume: "5x2-4" },
          { name: "Freier Handstand (Line Drills)", volume: "20 Min" },
          { name: "Elbow Lever", volume: "5x10-20s" }
        ]
      },
      {
        day: "Samstag",
        focus: "Mixed Performance",
        exercises: [
          { name: "Complex Circuit", volume: "5 Runden" },
          { name: "Sprints oder Assault Bike", volume: "10x20s" },
          { name: "Core Finisher", volume: "12 Min" },
          { name: "Cooldown + Breath Work", volume: "10 Min" }
        ]
      },
      {
        day: "Sonntag",
        focus: "Ruhe",
        exercises: [
          { name: "Komplette Erholung", volume: "-" },
          { name: "Optional Spaziergang", volume: "20-40 Min" }
        ]
      }
    ]
  }
];

function getWeeklyPlan(levelNumber) {
  return LEVEL_WEEKLY_PLANS.find((plan) => levelNumber <= plan.maxLevel) || LEVEL_WEEKLY_PLANS[LEVEL_WEEKLY_PLANS.length - 1];
}

function getNextSkillTarget(skillIds = []) {
  const achieved = new Set(skillIds || []);
  return SKILLS.find((skill) => !achieved.has(skill.id)) || null;
}

function estimateDaysToSkill(skill) {
  if (!skill) return 0;
  return SKILL_ESTIMATED_DAYS[skill.id]
    || (skill.weight === 1 ? 10 : skill.weight === 3 ? 28 : 70);
}

function cloneWeeklyPlan(plan) {
  return {
    ...plan,
    days: plan.days.map((day) => ({
      day: day.day,
      focus: day.focus,
      exercises: day.exercises.map((exercise) => ({
        name: exercise.name,
        volume: exercise.volume,
        ...(exercise.imageUrl ? { imageUrl: exercise.imageUrl } : {})
      }))
    }))
  };
}

function applyWeeklyPlanOverride(levelNumber, override) {
  const defaultPlan = cloneWeeklyPlan(getWeeklyPlan(levelNumber));
  if (!override || override.planId !== defaultPlan.id || !Array.isArray(override.days) || override.days.length !== defaultPlan.days.length) {
    return defaultPlan;
  }
  defaultPlan.days = defaultPlan.days.map((day, dayIndex) => {
    const overrideDay = override.days[dayIndex];
    if (!overrideDay || !Array.isArray(overrideDay.exercises) || !overrideDay.exercises.length) return day;
    return {
      ...day,
      focus: overrideDay.focus || day.focus,
      exercises: overrideDay.exercises.map((exercise, exerciseIndex) => ({
        name: exercise?.name || day.exercises[exerciseIndex]?.name || "",
        volume: exercise?.volume || day.exercises[exerciseIndex]?.volume || "",
        imageUrl: exercise?.imageUrl || day.exercises[exerciseIndex]?.imageUrl || ""
      })).filter((exercise) => exercise.name && exercise.volume)
    };
  });
  return defaultPlan;
}

function addSkillBoosterExercises(plan, nextSkill) {
  if (!nextSkill) return plan;
  const explicitBoosters = SKILL_BOOSTER_EXERCISES[nextSkill.id] || [];
  const fallbackBoosters = explicitBoosters.length
    ? []
    : nextSkill.category === "Anfänger"
      ? [{ day: "Freitag", name: `${nextSkill.name} Technik-Drill`, volume: "5x3-5 Runden" }]
      : nextSkill.category === "Fortgeschritten"
        ? [{ day: "Freitag", name: `${nextSkill.name} Progression Hold`, volume: "6x8-12s" }]
        : [{ day: "Freitag", name: `${nextSkill.name} Strength Progression`, volume: "6x2-4" }];
  const boosters = [...explicitBoosters, ...fallbackBoosters];
  if (!boosters.length) return plan;

  const planWithBoosters = cloneWeeklyPlan(plan);
  for (const booster of boosters) {
    const targetDay = planWithBoosters.days.find((day) => day.day === booster.day);
    if (!targetDay) continue;
    const alreadyIncluded = targetDay.exercises.some((exercise) => exercise.name.toLowerCase() === booster.name.toLowerCase());
    if (!alreadyIncluded) {
      targetDay.exercises.push({ name: booster.name, volume: booster.volume });
    }
  }
  return planWithBoosters;
}

function getRenderedWeeklyPlan(levelNumber, achievedSkillIds, override = state.weeklyPlanOverride) {
  const basePlan = applyWeeklyPlanOverride(levelNumber, override);
  const nextSkill = getNextSkillTarget(achievedSkillIds);
  return addSkillBoosterExercises(basePlan, nextSkill);
}

function normalizeExerciseImageUrl(value, throwOnInvalid = false) {
  const imageUrl = String(value || "").trim();
  if (!imageUrl) return "";
  try {
    const parsedUrl = new URL(imageUrl);
    if (!/^https?:$/i.test(parsedUrl.protocol)) {
      if (throwOnInvalid) throw new Error("Bild-URLs müssen mit http:// oder https:// beginnen.");
      return "";
    }
    return parsedUrl.toString();
  } catch (error) {
    if (throwOnInvalid) {
      throw new Error("Bitte gib eine gültige Bild-URL mit http:// oder https:// ein.");
    }
    return "";
  }
}

function createWeeklyExerciseRow(dayIndex, name = "", volume = "", imageUrl = "") {
  const normalizedImageUrl = normalizeExerciseImageUrl(imageUrl);
  return `<li class="weekly-exercise-row" data-day-index="${dayIndex}">
    <input class="text-input weekly-exercise-name" name="exercise-name-${dayIndex}" value="${escapeHtml(name)}" placeholder="Übung" required>
    <input class="text-input weekly-exercise-volume" name="exercise-volume-${dayIndex}" value="${escapeHtml(volume)}" placeholder="Wiederholungen / Zeit" required>
    <input type="hidden" class="weekly-exercise-image-url" name="exercise-image-${dayIndex}" value="${escapeHtml(normalizedImageUrl)}">
    <button class="text-button weekly-exercise-image-button" type="button" data-action="toggle-weekly-exercise-image">${normalizedImageUrl ? "Bild anzeigen" : "Bild hinzufügen"}</button>
    <div class="weekly-exercise-image-preview is-hidden"></div>
    <button class="text-button danger-button weekly-exercise-remove" type="button" data-action="remove-weekly-exercise">Feld entfernen</button>
  </li>`;
}

function renderWeeklyPlanDayCard(item, dayIndex) {
  return `<article class="panel weekly-plan-card"><div class="weekly-plan-head"><p class="eyebrow">${escapeHtml(item.day)}</p><label class="field-label">Fokus<input class="text-input" name="focus-${dayIndex}" value="${escapeHtml(item.focus)}" required></label></div><ul class="weekly-exercise-list" data-day-index="${dayIndex}">${item.exercises.map((exercise) => createWeeklyExerciseRow(dayIndex, exercise.name, exercise.volume, exercise.imageUrl)).join("")}</ul><button class="text-button weekly-exercise-add" type="button" data-action="add-weekly-exercise" data-day-index="${dayIndex}">+ Übung hinzufügen</button></article>`;
}

function readWeeklyPlanFromForm(form, basePlan) {
  const formData = new FormData(form);
  const days = basePlan.days.map((day, dayIndex) => ({
    day: day.day,
    focus: String(formData.get(`focus-${dayIndex}`) || "").trim(),
    exercises: [...form.querySelectorAll(`.weekly-exercise-list[data-day-index="${dayIndex}"] .weekly-exercise-row`)].map((row) => {
      const name = String(row.querySelector(".weekly-exercise-name")?.value || "").trim();
      const volume = String(row.querySelector(".weekly-exercise-volume")?.value || "").trim();
      const imageUrl = normalizeExerciseImageUrl(row.querySelector(".weekly-exercise-image-url")?.value || "", true);
      return imageUrl ? { name, volume, imageUrl } : { name, volume };
    }).filter((exercise) => exercise.name && exercise.volume)
  }));
  if (days.some((day) => !day.exercises.length)) {
    throw new Error("Jeder Trainingstag braucht mindestens eine Übung.");
  }
  return days;
}

function loadExerciseImage(imageUrl) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.className = "weekly-exercise-image";
    image.alt = "Übungsbild";
    image.referrerPolicy = "no-referrer";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Übungsbild konnte nicht geladen werden."));
    image.src = imageUrl;
  });
}

async function updateWeeklyExercisePreview(row) {
  const imageInput = row?.querySelector(".weekly-exercise-image-url");
  const preview = row?.querySelector(".weekly-exercise-image-preview");
  if (!imageInput || !preview) return false;
  const imageUrl = normalizeExerciseImageUrl(imageInput.value);
  if (!imageUrl) {
    preview.classList.add("is-hidden");
    preview.innerHTML = "";
    return false;
  }
  preview.classList.remove("is-hidden");
  preview.innerHTML = `<p class="weekly-exercise-image-hint">Bild wird geladen …</p>`;
  try {
    const image = await loadExerciseImage(imageUrl);
    preview.innerHTML = "";
    preview.append(image);
    return true;
  } catch (error) {
    preview.classList.add("is-hidden");
    preview.innerHTML = "";
    return false;
  }
}

function updateWeeklyExerciseImageButton(row) {
  const imageInput = row?.querySelector(".weekly-exercise-image-url");
  const preview = row?.querySelector(".weekly-exercise-image-preview");
  const button = row?.querySelector(".weekly-exercise-image-button");
  if (!imageInput || !preview || !button) return;
  const hasImage = Boolean(normalizeExerciseImageUrl(imageInput.value));
  if (!hasImage) {
    button.textContent = "Bild hinzufügen";
    return;
  }
  button.textContent = preview.classList.contains("is-hidden") ? "Bild anzeigen" : "Bild ausblenden";
}

function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character]);
}

function initials(name = "Athlet") {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? "").join("");
}

function formatDate(timestamp) {
  if (!timestamp?.toDate) return "Gerade eben";
  return new Intl.DateTimeFormat("de-DE", { day: "2-digit", month: "short" }).format(timestamp.toDate());
}

function formatDateTime(timestamp) {
  if (!timestamp?.toDate) return "Gerade eben";
  return new Intl.DateTimeFormat("de-DE", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  }).format(timestamp.toDate());
}

function formatCalendarDate(value) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(String(value))) return "Kein Datum";
  const [year, month, day] = String(value).split("-").map(Number);
  const asDate = new Date(Date.UTC(year, month - 1, day));
  return new Intl.DateTimeFormat("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" }).format(asDate);
}

function toCalendarDateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function buildCalendarDays(year, month) {
  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0);
  const firstWeekday = (firstDay.getDay() + 6) % 7;
  const lastWeekday = (lastDay.getDay() + 6) % 7;
  const startDate = new Date(year, month, 1 - firstWeekday);
  const endDate = new Date(year, month, lastDay.getDate() + (6 - lastWeekday));
  const days = [];
  for (let cursor = new Date(startDate); cursor <= endDate; cursor = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() + 1)) {
    days.push({
      key: toCalendarDateKey(cursor),
      dayNumber: cursor.getDate(),
      isCurrentMonth: cursor.getMonth() === month,
      isToday: toCalendarDateKey(cursor) === toCalendarDateKey(new Date())
    });
  }
  return days;
}

function calendarTypeLabel(type) {
  return type === "skill-deadline" ? "Skill-Frist" : "Gemeinsames Training";
}

function getMergedCalendarEvents() {
  const allEvents = [...state.calendarGroupEvents, ...state.calendarPrivateEvents];
  return allEvents.sort((a, b) => {
    const dateCompare = (a.eventDate || "").localeCompare(b.eventDate || "");
    if (dateCompare) return dateCompare;
    const aMillis = a.createdAt?.toMillis?.() ?? 0;
    const bMillis = b.createdAt?.toMillis?.() ?? 0;
    return bMillis - aMillis;
  });
}

function getSortedMembers(members = state.members) {
  return [...members].sort((a, b) => {
    const levelDifference = getLevel(b.achievedSkillIds).level - getLevel(a.achievedSkillIds).level;
    if (levelDifference) return levelDifference;
    const pointsDifference = getLevel(b.achievedSkillIds).points - getLevel(a.achievedSkillIds).points;
    if (pointsDifference) return pointsDifference;
    return (a.displayName || "").localeCompare(b.displayName || "", "de");
  });
}

function badgeMarkup(skillIds, compact = false) {
  const level = getLevel(skillIds);
  return `<span class="level-badge${compact ? " level-badge--compact" : ""}" style="--badge-color:${level.color}" title="Level ${level.level}: ${escapeHtml(level.name)}">
    <span class="badge-gem" aria-hidden="true"><span>${level.level}</span></span>
    <span class="badge-label">${escapeHtml(level.badge)}</span>
  </span>`;
}

function avatarMarkup(profile, size = "normal") {
  const name = escapeHtml(profile.displayName || "Athlet");
  const path = profile.avatarPath ? escapeHtml(profile.avatarPath) : "";
  return `<span class="avatar avatar--${size}" aria-label="Profilbild von ${name}">
    <span class="avatar-fallback" aria-hidden="true">${escapeHtml(initials(profile.displayName))}</span>
    ${path ? `<img data-avatar-path="${path}" alt="" hidden>` : ""}
  </span>`;
}

function renderConfigNotice() {
  root.innerHTML = `<main class="config-screen">
    <div class="brand-mark" aria-hidden="true">CH</div>
    <p class="eyebrow">Calisthenics Hub · Einrichtung</p>
    <h1>Firebase verbinden</h1>
    <p>Die Firebase-Web-Konfiguration fehlt. Erstelle eine lokale <code>.env.local</code>-Datei auf Basis von <code>.env.example</code>, trage dort die Web-App-Werte deines Firebase-Projekts ein und starte den Entwicklungsserver neu.</p>
    <ol>
      <li>E-Mail/Passwort-Anmeldung in Firebase Authentication aktivieren.</li>
      <li>Cloud Firestore erstellen und <code>firestore.rules</code> veröffentlichen.</li>
      <li>Cloud Storage aktivieren, <code>storage.rules</code> veröffentlichen und die passende Firebase Storage-Bucket-ID eintragen.</li>
    </ol>
    <p class="setup-note">Konfigurationswerte im Browser sind keine Admin-Geheimnisse. Zugriffsschutz entsteht durch Firebase Security Rules.</p>
  </main>`;
}

function renderLoading() {
  const hasError = Boolean(state.loadError);
  const { percent, label } = state.loadingProgress;
  const activeStep = percent < 28 ? 0 : percent < 60 ? 1 : 2;
  const steps = ["Konto", "Profil", "Team"];
  root.innerHTML = `<main class="loading-screen" role="status" aria-live="polite">
    <div class="loading-glow" aria-hidden="true"></div>
    <section class="loading-card">
      <header class="loading-brand"><span class="brand-mark">CH</span><span>CALISTHENICS<span class="brand-light">HUB</span></span></header>
      <div class="loading-emblem${hasError ? " loading-emblem--error" : ""}" aria-hidden="true">${hasError ? "!" : "<span>CH</span>"}</div>
      <p class="eyebrow loading-eyebrow">DEIN TRAININGSBEREICH <span>/</span> STARTUP</p>
      <h1>${hasError ? "Laden fehlgeschlagen." : "Dein Team wartet."}</h1>
      <p class="loading-copy">${hasError ? escapeHtml(state.loadError) : "Wir bereiten deinen persönlichen Trainingsbereich vor."}</p>
      ${hasError ? "" : `<div class="loading-progress">
        <div class="loading-progress-meta"><span>${escapeHtml(label)}</span><strong>${percent}<small>%</small></strong></div>
        <div class="loading-track" role="progressbar" aria-label="Ladefortschritt" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${percent}"><span style="width:${percent}%"></span></div>
      </div>
      <div class="loading-steps" aria-hidden="true">${steps.map((step, index) => `<span class="${index < activeStep ? "is-done" : index === activeStep ? "is-current" : ""}"><i></i>${step}</span>`).join("")}</div>`}
      ${hasError ? `<div class="load-error-actions"><button class="button button--secondary" type="button" data-action="retry-load">Erneut versuchen</button><button class="text-button" type="button" data-action="logout">Abmelden</button></div>` : ""}
    </section>
    <p class="loading-footnote">CALISTHENICS HUB <span>·</span> KEEP MOVING</p>
  </main>`;
}

function setLoadingProgress(percent, label) {
  state.loadingProgress = { percent, label };
  if (state.loading) render();
}

function renderAuth() {
  const registering = state.authMode === "register";
  root.innerHTML = `<main class="auth-layout">
    <section class="auth-story">
      <a class="brand" href="#" aria-label="Calisthenics Hub Startseite"><span class="brand-mark">CH</span><span>CALISTHENICS<span class="brand-light">HUB</span></span></a>
      <div class="auth-pitch">
        <p class="eyebrow"><span class="live-dot"></span> DEIN TEAM. DEIN FORTSCHRITT.</p>
        <h1>Stärker werden.<br><span>Zusammen.</span></h1>
        <p>Tracke deine Skills, feiere Fortschritte und wachse mit deiner Calisthenics-Community.</p>
        <div class="auth-stats"><div><strong>${SKILLS.length}</strong><span>Skills</span></div><i></i><div><strong>7</strong><span>Level</span></div><i></i><div><strong>1</strong><span>Team</span></div></div>
      </div>
      <div class="auth-footer"><span>BUILT FOR MOVEMENT</span><span>01 — 07</span></div>
    </section>
    <section class="auth-panel">
      <div class="auth-card">
        <div class="mobile-brand"><span class="brand-mark">CH</span><span>CALISTHENICS<span class="brand-light">HUB</span></span></div>
        <p class="eyebrow">${registering ? "NEU HIER?" : "WILLKOMMEN ZURÜCK"}</p>
        <h2>${registering ? "Dein Start beginnt hier." : "Schön, dass du da bist."}</h2>
        <p class="muted">${registering ? "Erstelle dein Konto und finde dein Team." : "Melde dich an und mach dort weiter, wo du aufgehört hast."}</p>
        <form data-form="${registering ? "register" : "login"}" class="form-stack">
          ${registering ? `<label class="field-label">Benutzername<input class="text-input" name="displayName" autocomplete="nickname" minlength="2" maxlength="24" placeholder="z. B. Alex" required></label>` : ""}
          <label class="field-label">E-Mail-Adresse<input class="text-input" name="email" type="email" autocomplete="email" placeholder="du@beispiel.de" required></label>
          <label class="field-label">Passwort<input class="text-input" name="password" type="password" autocomplete="${registering ? "new-password" : "current-password"}" minlength="${registering ? "6" : "1"}" placeholder="${registering ? "Mindestens 6 Zeichen" : "Dein Passwort"}" required></label>
          ${!registering ? `<button class="text-button forgot-button" type="button" data-action="reset-password">Passwort vergessen?</button>` : ""}
          <button class="button button--primary button--wide" type="submit">${registering ? "Konto erstellen" : "Anmelden"}<span aria-hidden="true">→</span></button>
        </form>
        <p class="auth-switch">${registering ? "Du hast schon ein Konto?" : "Noch kein Konto?"} <button class="text-button" type="button" data-action="toggle-auth">${registering ? "Anmelden" : "Jetzt registrieren"}</button></p>
        <p class="auth-terms">Mit der Nutzung stimmst du den Gruppenregeln deiner Community zu.</p>
      </div>
    </section>
    <div id="toast" class="toast" role="status" aria-live="polite"></div>
  </main>`;
}

function renderGroupChoice() {
  root.innerHTML = `<main class="group-setup">
    <header class="setup-header"><a class="brand" href="#"><span class="brand-mark">CH</span><span>CALISTHENICS<span class="brand-light">HUB</span></span></a><button class="text-button" type="button" data-action="logout">Abmelden</button></header>
    <section class="setup-content">
      <p class="eyebrow"><span class="live-dot"></span> GUT, DASS DU DA BIST</p>
      <h1>Finde dein <span>Team.</span></h1>
      <p class="muted">Erstelle eine neue Trainingsgruppe oder tritt mit einem Einladungscode bei.</p>
      <div class="choice-grid">
        <article class="choice-card">
          <span class="choice-icon">✳</span><p class="eyebrow">FÜR ORGANISATOREN</p><h2>Gruppe erstellen</h2>
          <p>Starte deine eigene Community und lade deine Trainingspartner ein.</p>
          <form data-form="create-group" class="form-stack">
            <label class="field-label">Gruppenname<input class="text-input" name="groupName" minlength="2" maxlength="40" placeholder="z. B. Park Athletes Berlin" required></label>
            <button class="button button--primary button--wide" type="submit">Gruppe erstellen <span aria-hidden="true">→</span></button>
          </form>
        </article>
        <article class="choice-card choice-card--join">
          <span class="choice-icon">⌁</span><p class="eyebrow">DU HAST EINE EINLADUNG?</p><h2>Gruppe beitreten</h2>
          <p>Gib den 12-stelligen Code ein, den dein Gruppenadmin mit dir geteilt hat.</p>
          <form data-form="join-group" class="form-stack">
            <label class="field-label">Einladungscode<input class="text-input invite-input" name="inviteCode" minlength="12" maxlength="12" autocomplete="off" placeholder="ABCD 2345 EFGH" required></label>
            <button class="button button--secondary button--wide" type="submit">Gruppe beitreten <span aria-hidden="true">→</span></button>
          </form>
        </article>
      </div>
      <p class="setup-hint">Deine Skills und dein Profil bleiben gespeichert, auch wenn du die Gruppe wechselst.</p>
    </section>
    <div id="toast" class="toast" role="status" aria-live="polite"></div>
  </main>`;
}

function renderSidebar() {
  const admin = state.members.find((member) => member.uid === state.user.uid)?.role === "admin";
  const items = admin ? [...navigation, ["admin", "⚙", "Gruppenverwaltung"]] : navigation;
  return `<aside class="sidebar${state.mobileNavOpen ? " sidebar--open" : ""}">
    <a class="brand" href="#" data-action="navigate" data-view="dashboard"><span class="brand-mark">CH</span><span>CALISTHENICS<span class="brand-light">HUB</span></span></a>
    <div class="sidebar-group">
      <p class="nav-caption">MENÜ</p>
      <nav aria-label="Hauptnavigation">${items.map(([id, icon, label]) => `<button class="nav-item${state.view === id ? " nav-item--active" : ""}" type="button" data-action="navigate" data-view="${id}" ${id === "admin" && !admin ? "hidden" : ""}><span class="nav-icon" aria-hidden="true">${icon}</span>${label}${id === "admin" ? `<span class="admin-tag">ADMIN</span>` : ""}</button>`).join("")}</nav>
    </div>
    <div class="sidebar-group sidebar-group--team"><p class="nav-caption">DEINE GRUPPE</p><div class="team-chip"><span class="team-dot"></span><span>${escapeHtml(state.group.name)}</span></div><p class="team-member-count">${state.members.length} ${state.members.length === 1 ? "Mitglied" : "Mitglieder"}</p></div>
    <div class="sidebar-bottom">
      <button class="user-chip" type="button" data-action="navigate" data-view="profile">${avatarMarkup(state.profile, "small")}<span class="user-chip-copy"><strong>${escapeHtml(state.profile.displayName)}</strong><small>Level ${getLevel(state.profile.achievedSkillIds).level} · ${escapeHtml(getLevel(state.profile.achievedSkillIds).name)}</small></span><span class="user-chip-more">···</span></button>
      <button class="nav-item signout-button" type="button" data-action="logout"><span class="nav-icon" aria-hidden="true">↪</span>Abmelden</button>
    </div>
  </aside>`;
}

function renderDashboard() {
  const level = getLevel(state.profile.achievedSkillIds);
  const ranked = getSortedMembers();
  const top = ranked.slice(0, 3);
  const recent = [...state.members]
    .filter((member) => member.uid !== state.user.uid && member.lastAchievedSkillId)
    .sort((a, b) => (b.skillUpdatedAt?.toMillis?.() ?? 0) - (a.skillUpdatedAt?.toMillis?.() ?? 0))
    .slice(0, 4);
  const nextLevelText = level.nextLevel ? `Noch ${level.nextLevel.threshold - level.points} Punkte bis ${level.nextLevel.name}` : "Höchstes Level erreicht";
  const achieved = state.profile.achievedSkillIds || [];
  const nextSkill = getNextSkillTarget(achieved);
  const nextSkillDays = estimateDaysToSkill(nextSkill);
  return `<section class="page-content">
    <div class="page-heading"><div><p class="eyebrow">${escapeHtml(state.group.name)} <span class="heading-slash">/</span> TRAININGSÜBERSICHT</p><h1>Dein Dashboard<span class="heading-dot">.</span></h1><p class="muted">Dein Fortschritt. Dein Team. Dein nächster Move.</p></div><button class="icon-button refresh-button" type="button" data-action="refresh" aria-label="Dashboard aktualisieren" title="Aktualisieren">↻</button></div>
    <div class="dashboard-grid">
      <article class="panel level-panel">
        <div class="panel-topline"><span class="eyebrow">DEIN LEVEL</span><span class="level-number">LEVEL ${level.level} / 07</span></div>
        <div class="level-feature">
          <div class="large-badge" style="--badge-color:${level.color}"><span class="large-badge-ring"><span>${level.level}</span></span><small>${escapeHtml(level.badge)}</small></div>
          <div class="level-copy"><h2>${escapeHtml(level.name)}</h2><p>${escapeHtml(level.description)}</p><div class="level-points"><strong>${level.points}</strong><span>Skill-Punkte</span></div></div>
        </div>
        <div class="progress-label"><span>FORTSCHRITT</span><span>${level.progress}%</span></div>
        <div class="progress-track" role="progressbar" aria-label="Fortschritt zum nächsten Level" aria-valuenow="${level.progress}" aria-valuemin="0" aria-valuemax="100"><span style="width:${level.progress}%;--progress-color:${level.color}"></span></div>
        <p class="progress-caption">${escapeHtml(nextLevelText)}</p>
      </article>
      <article class="panel skill-summary-panel">
        <div class="panel-heading"><div><p class="eyebrow">DEIN TRAININGSSTAND</p><h2>Skills erreicht</h2></div><button class="text-button" type="button" data-action="navigate" data-view="skills">Alle Skills <span aria-hidden="true">→</span></button></div>
        <div class="skill-count"><strong>${achieved.length.toString().padStart(2, "0")}</strong><span>von ${SKILLS.length}<small> katalogisierten Skills</small></span></div>
        <div class="mini-skill-list">${achieved.length
          ? achieved.slice(0, 5).map((id) => {
            const skill = SKILL_BY_ID.get(id);
            return skill ? `<span class="mini-skill"><span>${skill.icon}</span>${escapeHtml(skill.name)}</span>` : "";
          }).join("")
          : `<p class="empty-note">Markiere in deiner Skill-Übersicht, was du bereits beherrschst.</p>`}
          ${achieved.length > 5 ? `<span class="mini-skill mini-skill--more">+${achieved.length - 5}</span>` : ""}
        </div>
        <button class="button button--secondary button--small" type="button" data-action="navigate" data-view="skills">Skills aktualisieren</button>
      </article>
      <article class="panel next-skill-panel">
        <div class="panel-heading"><div><p class="eyebrow">NÄCHSTER SCHRITT</p><h2>Nächster Skill</h2></div></div>
        ${nextSkill
          ? `<div class="next-skill-box"><span class="next-skill-icon" aria-hidden="true">${nextSkill.icon}</span><div><strong>${escapeHtml(nextSkill.name)}</strong><small>${escapeHtml(nextSkill.category)} · ca. ${nextSkillDays} Tage</small><p>${escapeHtml(nextSkill.description)}</p></div></div>`
          : `<p class="empty-note">Du hast alle Skills aus dem Katalog erreicht. Stark! 🔥</p>`}
      </article>
      <article class="panel leaderboard-preview">
        <div class="panel-heading"><div><p class="eyebrow">TEAM-PERFORMANCE</p><h2>Top Athleten</h2></div><button class="text-button" type="button" data-action="navigate" data-view="leaderboard">Rangliste <span aria-hidden="true">→</span></button></div>
        <div class="preview-list">${top.map((member, index) => {
          const memberLevel = getLevel(member.achievedSkillIds);
          return `<div class="preview-row"><span class="rank-number rank-number--${index + 1}">${String(index + 1).padStart(2, "0")}</span>${avatarMarkup(member, "small")}<span class="member-copy"><strong>${escapeHtml(member.displayName)}${member.uid === state.user.uid ? `<small class="you-label">DU</small>` : ""}</strong><small>${escapeHtml(memberLevel.name)} · ${memberLevel.points} Punkte</small></span>${badgeMarkup(member.achievedSkillIds, true)}</div>`;
        }).join("") || `<p class="empty-note">Noch keine Mitglieder in der Gruppe.</p>`}</div>
      </article>
      <article class="panel activity-panel">
        <div class="panel-heading"><div><p class="eyebrow">DIE COMMUNITY</p><h2>Frische Fortschritte</h2></div><span class="activity-live"><i></i> AKTUELL</span></div>
        <div class="activity-list">${recent.map((member) => {
          const skill = SKILL_BY_ID.get(member.lastAchievedSkillId);
          return `<div class="activity-row">${avatarMarkup(member, "small")}<div class="activity-copy"><p><strong>${escapeHtml(member.displayName)}</strong> hat Fortschritt geteilt</p><span>${skill ? `${escapeHtml(skill.name)} erreicht` : "Skills aktualisiert"} · ${formatDate(member.skillUpdatedAt)}</span></div><span class="activity-spark" aria-hidden="true">✦</span></div>`;
        }).join("") || `<p class="empty-note">Wenn dein Team Skills aktualisiert, erscheinen sie hier.</p>`}</div>
      </article>
    </div>
  </section>`;
}

function renderMemberCard(member, index) {
  const level = getLevel(member.achievedSkillIds);
  const skills = (member.achievedSkillIds || []).map((id) => SKILL_BY_ID.get(id)).filter(Boolean);
  const isOwner = member.uid === state.group.ownerUid;
  const canRemove = state.members.find((item) => item.uid === state.user.uid)?.role === "admin" && member.uid !== state.user.uid && !isOwner;
  return `<article class="member-card">
    <div class="member-card-top"><span class="member-rank">#${String(index + 1).padStart(2, "0")}</span>${canRemove ? `<button class="icon-button member-remove" type="button" data-action="remove-member" data-uid="${escapeHtml(member.uid)}" aria-label="${escapeHtml(member.displayName)} aus Gruppe entfernen" title="Mitglied entfernen">×</button>` : `<span class="member-role">${isOwner ? "GRÜNDER" : "MITGLIED"}</span>`}</div>
    <div class="member-card-profile">${avatarMarkup(member, "large")}<div class="member-card-name"><h2>${escapeHtml(member.displayName)}${member.uid === state.user.uid ? `<small class="you-label">DU</small>` : ""}</h2><p>${isOwner ? "Gruppenadmin" : "Athlet"}${member.role === "admin" && !isOwner ? " · Admin" : ""}</p></div></div>
    <div class="member-level-row">${badgeMarkup(member.achievedSkillIds)}<div class="member-level-copy"><strong>Level ${level.level} · ${escapeHtml(level.name)}</strong><small>${level.points} gewichtete Punkte</small></div></div>
    <div class="member-skill-summary"><div class="progress-label"><span>ERREICHTE SKILLS</span><span>${skills.length}/${SKILLS.length}</span></div><div class="member-skill-pills">${skills.length ? skills.slice(0, 4).map((skill) => `<span title="${escapeHtml(skill.name)}">${skill.icon}</span>`).join("") : `<span class="no-skills">Noch keine Skills markiert</span>`}${skills.length > 4 ? `<span class="extra-skill-count">+${skills.length - 4}</span>` : ""}</div></div>
  </article>`;
}

function renderMembers() {
  const ranked = getSortedMembers();
  return `<section class="page-content">
    <div class="page-heading"><div><p class="eyebrow">DEIN TEAM <span class="heading-slash">/</span> COMMUNITY</p><h1>Mitglieder<span class="heading-dot">.</span></h1><p class="muted">${state.members.length} Athleten trainieren in ${escapeHtml(state.group.name)}.</p></div></div>
    <div class="members-toolbar"><span class="eyebrow">NACH LEVEL &amp; SKILL-PUNKTEN SORTIERT</span><span class="toolbar-count">${String(ranked.length).padStart(2, "0")} MITGLIEDER</span></div>
    <div class="member-grid">${ranked.map(renderMemberCard).join("") || `<p class="empty-note">Deiner Gruppe sind noch keine Mitglieder beigetreten.</p>`}</div>
  </section>`;
}

function renderSkills() {
  const achieved = new Set(state.profile.achievedSkillIds || []);
  return `<section class="page-content">
    <div class="page-heading"><div><p class="eyebrow">DEIN TRAININGSSTAND <span class="heading-slash">/</span> SKILL-BIBLIOTHEK</p><h1>Skills<span class="heading-dot">.</span></h1><p class="muted">Markiere selbst, welche Skills du bereits sicher beherrschst. Deine Auswahl bestimmt dein Level.</p></div><div class="skill-total"><strong>${achieved.size}</strong><span>ERREICHT</span></div></div>
    <form data-form="skills">
      ${SKILL_CATEGORIES.map((category, categoryIndex) => {
        const categorySkills = SKILLS.filter((skill) => skill.category === category);
        const categoryPoints = categorySkills.filter((skill) => achieved.has(skill.id)).reduce((sum, skill) => sum + skill.weight, 0);
        return `<section class="skill-category">
          <div class="category-heading"><div><span class="category-index">0${categoryIndex + 1}</span><div><p class="eyebrow">SCHWIERIGKEITSSTUFE</p><h2>${category}</h2></div></div><span class="category-points">${categorySkills.filter((skill) => achieved.has(skill.id)).length}/${categorySkills.length} <small>· ${categoryPoints} PTS</small></span></div>
          <div class="skill-grid">${categorySkills.map((skill) => `<label class="skill-card${achieved.has(skill.id) ? " skill-card--achieved" : ""}">
            <input type="checkbox" name="skills" value="${skill.id}" ${achieved.has(skill.id) ? "checked" : ""}>
            <span class="skill-check" aria-hidden="true">✓</span><span class="skill-symbol" aria-hidden="true">${skill.icon}</span>
            <span class="skill-card-title">${escapeHtml(skill.name)}</span><span class="skill-card-description">${escapeHtml(skill.description)}</span>
            <span class="skill-weight">${skill.weight} ${skill.weight === 1 ? "PUNKT" : "PUNKTE"}</span>
          </label>`).join("")}</div>
        </section>`;
      }).join("")}
      <div class="skills-save-bar"><p>Deine Auswahl wird mit deinem Profil und der Gruppenrangliste synchronisiert.</p><button class="button button--primary" type="submit">Auswahl speichern <span aria-hidden="true">→</span></button></div>
    </form>
  </section>`;
}

function renderWeeklyPlan() {
  const level = getLevel(state.profile.achievedSkillIds);
  const plan = getRenderedWeeklyPlan(level.level, state.profile.achievedSkillIds);
  const nextSkill = getNextSkillTarget(state.profile.achievedSkillIds);
  const nextSkillDays = estimateDaysToSkill(nextSkill);
  return `<section class="page-content">
    <div class="page-heading"><div><p class="eyebrow">DEIN TRAININGSSTAND <span class="heading-slash">/</span> WOCHENPLAN</p><h1>Wochenplan<span class="heading-dot">.</span></h1><p class="muted">Dein Plan passt sich automatisch an dein aktuelles Level an.${nextSkill ? ` Nächstes Ziel: ${escapeHtml(nextSkill.name)} (ca. ${nextSkillDays} Tage).` : ""}</p></div><div class="weekly-level-chip">${badgeMarkup(state.profile.achievedSkillIds, true)}<span>Level ${level.level}</span></div></div>
    <article class="panel weekly-plan-summary"><p class="eyebrow">${escapeHtml(plan.title)}</p><h2>Fokus dieser Woche</h2><p>${escapeHtml(plan.goal)}</p></article>
    <form data-form="weekly-plan">
      <div class="weekly-plan-grid">${plan.days.map((item, dayIndex) => renderWeeklyPlanDayCard(item, dayIndex)).join("")}</div>
      <div class="skills-save-bar"><p>Du kannst den levelbasierten Plan anpassen und speichern.</p><div class="weekly-plan-actions"><button class="button button--secondary" type="button" data-action="reset-weekly-plan">Zurück auf Standard</button><button class="button button--primary" type="submit">Wochenplan speichern <span aria-hidden="true">→</span></button></div></div>
    </form>
  </section>`;
}

function renderCalendarEvent(event) {
  const isOwnEvent = event.ownerUid === state.user.uid;
  const ownerName = isOwnEvent ? "Du" : (event.ownerName || "Mitglied");
  const visibilityLabel = event.visibility === "private" ? "Nur ich" : "Alle";
  const visibilityClass = event.visibility === "private" ? "calendar-visibility--private" : "calendar-visibility--group";
  return `<article class="panel calendar-event-card">
    <div class="calendar-event-head">
      <div>
        <p class="eyebrow">${escapeHtml(calendarTypeLabel(event.type))}</p>
        <h2>${escapeHtml(event.title || "Kalendereintrag")}</h2>
      </div>
      <span class="calendar-date-pill">${escapeHtml(formatCalendarDate(event.eventDate))}</span>
    </div>
    <div class="calendar-meta">
      <span>Von ${escapeHtml(ownerName)}</span>
      <span class="${visibilityClass}">${escapeHtml(visibilityLabel)}</span>
    </div>
    ${event.note ? `<p class="calendar-note">${escapeHtml(event.note)}</p>` : ""}
    ${isOwnEvent ? `<button class="text-button danger-button" type="button" data-action="delete-calendar-event" data-id="${escapeHtml(event.id)}" data-visibility="${escapeHtml(event.visibility)}">Eintrag löschen</button>` : ""}
  </article>`;
}

function renderCalendarDayCell(day, eventsByDate) {
  const dayEvents = eventsByDate.get(day.key) || [];
  return `<button class="calendar-day${day.isCurrentMonth ? "" : " calendar-day--outside"}${day.isToday ? " calendar-day--today" : ""}" type="button" data-action="pick-calendar-date" data-date="${escapeHtml(day.key)}" title="${escapeHtml(formatCalendarDate(day.key))}">
    <span class="calendar-day-number">${day.dayNumber}</span>
    <div class="calendar-day-events">
      ${dayEvents.slice(0, 3).map((event) => `<span class="calendar-day-event${event.visibility === "private" ? " calendar-day-event--private" : ""}">${escapeHtml(event.title)}</span>`).join("")}
      ${dayEvents.length > 3 ? `<span class="calendar-day-more">+${dayEvents.length - 3}</span>` : ""}
    </div>
  </button>`;
}

function renderCalendar() {
  const events = state.calendarEvents;
  const monthDate = new Date(state.calendarViewYear, state.calendarViewMonth, 1);
  const monthLabel = new Intl.DateTimeFormat("de-DE", { month: "long", year: "numeric" }).format(monthDate);
  const todayLabel = new Intl.DateTimeFormat("de-DE", { day: "2-digit", month: "long", year: "numeric" }).format(new Date());
  const calendarDays = buildCalendarDays(state.calendarViewYear, state.calendarViewMonth);
  const eventsByDate = new Map();
  for (const event of events) {
    const key = String(event.eventDate || "");
    if (!eventsByDate.has(key)) eventsByDate.set(key, []);
    eventsByDate.get(key).push(event);
  }
  return `<section class="page-content">
    <div class="page-heading"><div><p class="eyebrow">${escapeHtml(state.group.name)} <span class="heading-slash">/</span> KALENDER</p><h1>Kalender<span class="heading-dot">.</span></h1><p class="muted">Plane gemeinsame Trainings oder Skill-Fristen und entscheide, ob alle oder nur du den Eintrag sehen.</p></div></div>
    <section class="panel calendar-month-view">
      <div class="calendar-toolbar">
        <div class="calendar-toolbar-left">
          <button class="icon-button" type="button" data-action="calendar-prev-month" aria-label="Vorheriger Monat">‹</button>
          <h2>${escapeHtml(monthLabel.charAt(0).toUpperCase() + monthLabel.slice(1))}</h2>
          <button class="icon-button" type="button" data-action="calendar-next-month" aria-label="Nächster Monat">›</button>
        </div>
        <div class="calendar-toolbar-right">
          <button class="text-button" type="button" data-action="calendar-go-today">Heute</button>
          <span>Heute: ${escapeHtml(todayLabel)}</span>
        </div>
      </div>
      <div class="calendar-weekdays">${CALENDAR_WEEKDAY_LABELS.map((label) => `<span>${label}</span>`).join("")}</div>
      <div class="calendar-month-grid">${calendarDays.map((day) => renderCalendarDayCell(day, eventsByDate)).join("")}</div>
    </section>
    <div class="calendar-layout">
      <form class="panel calendar-compose" data-form="calendar-event">
        <label class="field-label">Titel
          <input class="text-input" name="title" maxlength="80" placeholder="z. B. Team-Workout im Park" required>
        </label>
        <label class="field-label">Datum
          <input class="text-input" type="date" name="eventDate" value="${escapeHtml(state.calendarSelectedDate)}" required>
        </label>
        <label class="field-label">Typ
          <select class="text-input" name="type" required>
            <option value="training">Gemeinsames Training</option>
            <option value="skill-deadline">Skill-Frist</option>
          </select>
        </label>
        <label class="field-label">Sichtbarkeit
          <select class="text-input" name="visibility" required>
            <option value="group">Alle sehen es</option>
            <option value="private">Nur ich</option>
          </select>
        </label>
        <label class="field-label">Notiz (optional)
          <textarea class="text-input chat-textarea" name="note" maxlength="280" placeholder="Uhrzeit, Treffpunkt oder Ziel …"></textarea>
        </label>
        <button class="button button--primary" type="submit">Eintrag speichern <span aria-hidden="true">→</span></button>
      </form>
      <section class="calendar-events">
        ${state.calendarLoading ? `<p class="empty-note">Kalender wird geladen …</p>` : ""}
        ${state.calendarError ? `<p class="empty-note">${escapeHtml(state.calendarError)}</p>` : ""}
        ${!state.calendarLoading && !state.calendarError && !events.length ? `<p class="empty-note">Noch keine Kalendereinträge. Erstelle deinen ersten Termin.</p>` : ""}
        ${events.map((event) => renderCalendarEvent(event)).join("")}
      </section>
    </div>
  </section>`;
}

function renderChatMessage(message) {
  const isOwn = message.senderUid === state.user.uid;
  const sender = state.members.find((member) => member.uid === message.senderUid);
  const senderName = sender?.displayName || message.senderName || "Athlet";
  const hasText = Boolean(message.text);

  return `<article class="chat-message${isOwn ? " chat-message--own" : ""}">
    <header class="chat-message-head">
      <strong>${escapeHtml(senderName)}${isOwn ? " · Du" : ""}</strong>
      <time>${escapeHtml(formatDateTime(message.createdAt))}</time>
    </header>
    ${hasText ? `<p class="chat-message-text">${escapeHtml(message.text)}</p>` : ""}
  </article>`;
}

function renderGroupChat() {
  return `<section class="page-content">
    <div class="page-heading"><div><p class="eyebrow">${escapeHtml(state.group.name)} <span class="heading-slash">/</span> GRUPPENCHAT</p><h1>Gruppenchat<span class="heading-dot">.</span></h1><p class="muted">Tauscht euch über Training im Team aus.</p></div></div>
    <div class="chat-layout">
      <article class="panel chat-messages" aria-live="polite">
        ${state.chatLoading ? `<p class="empty-note">Chat wird geladen …</p>` : ""}
        ${state.chatError ? `<p class="empty-note">${escapeHtml(state.chatError)}</p>` : ""}
        ${!state.chatLoading && !state.chatMessages.length && !state.chatError ? `<p class="empty-note">Noch keine Nachrichten. Starte den Chat mit deiner Gruppe.</p>` : ""}
        ${state.chatMessages.map((message) => renderChatMessage(message)).join("")}
      </article>
      <form class="panel chat-compose" data-form="group-chat-message">
        <label class="field-label">Nachricht
          <textarea class="text-input chat-textarea" name="message" maxlength="600" placeholder="Schreib etwas an deine Gruppe …"></textarea>
        </label>
        <button class="button button--primary" type="submit">Senden <span aria-hidden="true">→</span></button>
      </form>
    </div>
  </section>`;
}

function renderLeaderboard() {
  const ranked = getSortedMembers();
  return `<section class="page-content">
    <div class="page-heading"><div><p class="eyebrow">${escapeHtml(state.group.name)} <span class="heading-slash">/</span> WETTBEWERB</p><h1>Rangliste<span class="heading-dot">.</span></h1><p class="muted">Level zuerst, gewichtete Skill-Punkte als Tie-Breaker.</p></div></div>
    <div class="panel leaderboard-panel"><div class="leaderboard-head"><span>PLATZ</span><span>ATHLET</span><span>LEVEL</span><span>SKILLS</span><span>PUNKTE</span></div>
      ${ranked.map((member, index) => {
        const level = getLevel(member.achievedSkillIds);
        return `<div class="leaderboard-row${member.uid === state.user.uid ? " leaderboard-row--you" : ""}">
          <span class="leaderboard-rank leaderboard-rank--${index + 1}">${String(index + 1).padStart(2, "0")}</span>
          <span class="leaderboard-athlete">${avatarMarkup(member, "small")}<span><strong>${escapeHtml(member.displayName)}${member.uid === state.user.uid ? `<small class="you-label">DU</small>` : ""}</strong><small>${member.role === "admin" ? "ADMIN" : "MITGLIED"}</small></span></span>
          <span class="leaderboard-level">${badgeMarkup(member.achievedSkillIds, true)}<span>${escapeHtml(level.name)}</span></span>
          <span class="leaderboard-skill-count">${(member.achievedSkillIds || []).length}<small> / ${SKILLS.length}</small></span>
          <span class="leaderboard-points">${level.points}<small> PTS</small></span>
        </div>`;
      }).join("") || `<p class="empty-note">Noch keine Ranglistendaten vorhanden.</p>`}
    </div>
  </section>`;
}

function renderProfile() {
  const level = getLevel(state.profile.achievedSkillIds);
  const attainedSkills = (state.profile.achievedSkillIds || []).map((id) => SKILL_BY_ID.get(id)).filter(Boolean);
  return `<section class="page-content">
    <div class="page-heading"><div><p class="eyebrow">ATHLETENKARTE <span class="heading-slash">/</span> PROFIL</p><h1>Mein Profil<span class="heading-dot">.</span></h1><p class="muted">Dein Profil ist für Mitglieder deiner Gruppe sichtbar.</p></div></div>
    <div class="profile-layout">
      <article class="panel profile-hero">
        <div class="profile-cover"><span class="cover-orbit cover-orbit--one"></span><span class="cover-orbit cover-orbit--two"></span><span class="cover-label">ATHLETE PROFILE / ${String(level.level).padStart(2, "0")}</span></div>
        <div class="profile-identity">${avatarMarkup(state.profile, "profile")}<div><h2>${escapeHtml(state.profile.displayName)}</h2><p>${escapeHtml(state.group.name)}</p></div>${badgeMarkup(state.profile.achievedSkillIds)}</div>
        <div class="profile-stats"><div><strong>${attainedSkills.length}</strong><span>SKILLS</span></div><div><strong>${level.points}</strong><span>SKILL-PUNKTE</span></div><div><strong>${level.level}<small>/07</small></strong><span>LEVEL</span></div></div>
        <div class="profile-level-description"><span class="level-accent" style="--badge-color:${level.color}"></span><p><strong>${escapeHtml(level.name)}</strong><span>${escapeHtml(level.description)}</span></p></div>
      </article>
      <div class="profile-edit-column">
        <article class="panel edit-panel"><p class="eyebrow">PROFILBEARBEITUNG</p><h2>Deine Angaben</h2>
          <form data-form="profile" class="form-stack">
            <label class="field-label">Benutzername<input class="text-input" name="displayName" minlength="2" maxlength="24" value="${escapeHtml(state.profile.displayName)}" required></label>
            <label class="field-label">Profilbild <span class="optional-note">JPG, PNG oder WebP · max. 2 MB</span><input class="file-input" name="avatar" type="file" accept="image/jpeg,image/png,image/webp"></label>
            <button class="button button--primary" type="submit">Änderungen speichern <span aria-hidden="true">→</span></button>
          </form>
        </article>
        <article class="panel profile-skills"><div class="panel-heading"><div><p class="eyebrow">DEINE ERFOLGE</p><h2>Erreichte Skills</h2></div><button class="text-button" type="button" data-action="navigate" data-view="skills">Bearbeiten →</button></div>
          <div class="profile-skill-list">${attainedSkills.length ? attainedSkills.map((skill) => `<span class="profile-skill-chip"><span>${skill.icon}</span>${escapeHtml(skill.name)}</span>`).join("") : `<p class="empty-note">Noch keine Skills markiert.</p>`}</div>
        </article>
      </div>
    </div>
  </section>`;
}

function renderAdmin() {
  const activeInvite = state.invites[0];
  const removable = getSortedMembers().filter((member) => member.uid !== state.user.uid && member.uid !== state.group.ownerUid);
  const editableMembers = getSortedMembers().filter((member) => member.uid !== state.user.uid);
  const skillTarget = state.adminEditorMode === "skills"
    ? editableMembers.find((member) => member.uid === state.adminSkillTargetUid) || editableMembers[0] || null
    : null;
  const weeklyPlanTarget = state.adminEditorMode === "weekly-plan"
    ? editableMembers.find((member) => member.uid === state.adminWeeklyPlanTargetUid) || editableMembers[0] || null
    : null;
  const weeklyPlanLevel = weeklyPlanTarget ? getLevel(weeklyPlanTarget.achievedSkillIds) : null;
  const weeklyPlanNextSkill = weeklyPlanTarget ? getNextSkillTarget(weeklyPlanTarget.achievedSkillIds) : null;
  const weeklyPlanNextSkillDays = estimateDaysToSkill(weeklyPlanNextSkill);
  const weeklyPlan = weeklyPlanTarget
    ? getRenderedWeeklyPlan(
      weeklyPlanLevel.level,
      weeklyPlanTarget.achievedSkillIds,
      state.adminWeeklyPlanTargetUid === weeklyPlanTarget.uid ? state.adminWeeklyPlanOverride : null
    )
    : null;
  const inviteContent = state.invitesLoading
    ? `<p class="empty-note">Einladungscode wird geladen …</p>`
    : state.invitesError
      ? `<p class="empty-note">${escapeHtml(state.invitesError)}</p><button class="text-button" type="button" data-action="load-invites">Erneut versuchen</button>`
      : activeInvite
        ? `<div class="invite-code-row"><code>${escapeHtml(activeInvite.code)}</code><button class="button button--secondary button--small" type="button" data-action="copy-invite" data-code="${escapeHtml(activeInvite.code)}">Code kopieren</button></div>`
        : `<p class="empty-note">Kein aktiver Code vorhanden.</p>`;
  return `<section class="page-content">
    <div class="page-heading"><div><p class="eyebrow">ADMIN-BEREICH <span class="heading-slash">/</span> DEIN TEAM</p><h1>Gruppenverwaltung<span class="heading-dot">.</span></h1><p class="muted">Verwalte Gruppeninfos, Einladungen und Mitglieder.</p></div><span class="admin-badge">✳ GRUPPENADMIN</span></div>
    <div class="admin-grid">
      <article class="panel admin-panel"><p class="eyebrow">GRUPPENINFORMATION</p><h2>Dein Team</h2>
        <form data-form="group-name" class="form-stack">
          <label class="field-label">Gruppenname<input class="text-input" name="groupName" minlength="2" maxlength="40" value="${escapeHtml(state.group.name)}" required></label>
          <button class="button button--secondary" type="submit">Namen speichern</button>
        </form>
        <div class="group-meta"><span>MITGLIEDER</span><strong>${String(state.members.length).padStart(2, "0")}</strong><span>GRUPPEN-ID</span><code>${escapeHtml(state.group.id)}</code></div>
      </article>
      <article class="panel admin-panel invite-panel"><p class="eyebrow">MITGLIEDER EINLADEN</p><h2>Einladungscode</h2><p class="muted">Teile diesen privaten Code mit neuen Mitgliedern. Beim Erstellen eines neuen Codes wird der alte ungültig.</p>
        ${inviteContent}
        <button class="text-button rotate-invite" type="button" data-action="rotate-invite">↻ Einladungscode erneuern</button>
      </article>
      <article class="panel admin-panel admin-members"><div class="panel-heading"><div><p class="eyebrow">GRUPPENZUGANG</p><h2>Mitglieder verwalten</h2></div><span class="toolbar-count">${removable.length} ENTFERNBAR</span></div>
        <div class="admin-member-list">${state.members.map((member) => `<div class="admin-member-row">${avatarMarkup(member, "small")}<span class="member-copy"><strong>${escapeHtml(member.displayName)}</strong><small>${member.uid === state.group.ownerUid ? "GRÜNDER · NICHT ENTFERNBAR" : member.uid === state.user.uid ? "DU · ADMIN" : member.role === "admin" ? "ADMIN" : "MITGLIED"}</small></span>${member.uid !== state.user.uid ? `<div class="admin-member-actions"><button class="text-button" type="button" data-action="edit-member-skills" data-uid="${escapeHtml(member.uid)}">Skills bearbeiten</button><button class="text-button" type="button" data-action="edit-member-weekly-plan" data-uid="${escapeHtml(member.uid)}">Wochenplan</button>${member.uid !== state.group.ownerUid ? `<button class="text-button danger-button" type="button" data-action="remove-member" data-uid="${escapeHtml(member.uid)}">Entfernen</button>` : ""}</div>` : `<span class="member-role">DU</span>`}</div>`).join("") || `<p class="empty-note">Keine Gruppenmitglieder.</p>`}</div>
      </article>
      ${skillTarget ? `<article class="panel admin-panel admin-skill-editor"><div class="panel-heading"><div><p class="eyebrow">SKILL-VERWALTUNG</p><h2>${escapeHtml(skillTarget.displayName)}</h2></div><span class="toolbar-count">${(skillTarget.achievedSkillIds || []).length}/${SKILLS.length}</span></div>
        <form data-form="admin-member-skills">
          <input type="hidden" name="memberUid" value="${escapeHtml(skillTarget.uid)}">
          ${SKILL_CATEGORIES.map((category, categoryIndex) => {
            const memberSkills = new Set(skillTarget.achievedSkillIds || []);
            const categorySkills = SKILLS.filter((skill) => skill.category === category);
            return `<section class="skill-category">
              <div class="category-heading"><div><span class="category-index">0${categoryIndex + 1}</span><div><p class="eyebrow">SCHWIERIGKEITSSTUFE</p><h2>${category}</h2></div></div><span class="category-points">${categorySkills.filter((skill) => memberSkills.has(skill.id)).length}/${categorySkills.length}</span></div>
              <div class="skill-grid">${categorySkills.map((skill) => `<label class="skill-card${memberSkills.has(skill.id) ? " skill-card--achieved" : ""}">
                <input type="checkbox" name="skills" value="${skill.id}" ${memberSkills.has(skill.id) ? "checked" : ""}>
                <span class="skill-check" aria-hidden="true">✓</span><span class="skill-symbol" aria-hidden="true">${skill.icon}</span>
                <span class="skill-card-title">${escapeHtml(skill.name)}</span><span class="skill-card-description">${escapeHtml(skill.description)}</span>
                <span class="skill-weight">${skill.weight} ${skill.weight === 1 ? "PUNKT" : "PUNKTE"}</span>
              </label>`).join("")}</div>
            </section>`;
          }).join("")}
          <div class="skills-save-bar"><p>Diese Änderung aktualisiert das Profil und Level des Mitglieds.</p><button class="button button--primary" type="submit">Mitglieds-Skills speichern <span aria-hidden="true">→</span></button></div>
        </form>
      </article>` : ""}
      ${weeklyPlanTarget ? `<article class="panel admin-panel admin-weekly-plan-editor"><div class="panel-heading"><div><p class="eyebrow">WOCHENPLAN-VERWALTUNG</p><h2>${escapeHtml(weeklyPlanTarget.displayName)}</h2></div><span class="toolbar-count">LEVEL ${weeklyPlanLevel.level}</span></div>
        ${state.adminWeeklyPlanLoading && state.adminWeeklyPlanTargetUid === weeklyPlanTarget.uid ? `<p class="empty-note">Gespeicherter Plan wird geladen … Standard-Plan ist bereits editierbar.</p>` : ""}
        ${state.adminWeeklyPlanError && state.adminWeeklyPlanTargetUid === weeklyPlanTarget.uid ? `<p class="empty-note">${escapeHtml(state.adminWeeklyPlanError)}</p>` : ""}
        <form data-form="admin-member-weekly-plan">
          <input type="hidden" name="memberUid" value="${escapeHtml(weeklyPlanTarget.uid)}">
          <article class="panel weekly-plan-summary"><p class="eyebrow">${escapeHtml(weeklyPlan.title)}</p><h2>Fokus dieser Woche</h2><p>${escapeHtml(weeklyPlan.goal)}${weeklyPlanNextSkill ? ` Nächstes Ziel: ${escapeHtml(weeklyPlanNextSkill.name)} (ca. ${weeklyPlanNextSkillDays} Tage).` : ""}</p></article>
          <div class="weekly-plan-grid">${weeklyPlan.days.map((item, dayIndex) => renderWeeklyPlanDayCard(item, dayIndex)).join("")}</div>
          <div class="skills-save-bar"><p>Der Plan bleibt levelbasiert, kann aber pro Mitglied individuell angepasst werden.</p><div class="weekly-plan-actions"><button class="button button--secondary" type="button" data-action="reset-member-weekly-plan" data-uid="${escapeHtml(weeklyPlanTarget.uid)}">Standard wiederherstellen</button><button class="button button--primary" type="submit">Mitglieds-Plan speichern <span aria-hidden="true">→</span></button></div></div>
        </form>
      </article>` : ""}
      <article class="panel admin-panel admin-danger"><p class="eyebrow">GEFAHRENBEREICH</p><h2>Gruppe löschen</h2><p class="muted">Löscht die Gruppe, alle Einladungscodes und entfernt alle Mitglieder. Profile und Skills bleiben erhalten. Das kann nicht rückgängig gemacht werden.</p>
        <button class="button button--danger" type="button" data-action="delete-group">Gruppe endgültig löschen</button>
      </article>
    </div>
  </section>`;
}

function renderSettings() {
  const membership = state.members.find((member) => member.uid === state.user.uid);
  const isAdmin = membership?.role === "admin";
  return `<section class="page-content">
    <div class="page-heading"><div><p class="eyebrow">KONTO <span class="heading-slash">/</span> PREFERENCES</p><h1>Einstellungen<span class="heading-dot">.</span></h1><p class="muted">Verwalte dein Konto und deine Gruppenmitgliedschaft.</p></div></div>
    <div class="settings-grid">
      <article class="panel settings-card"><p class="eyebrow">KONTO</p><h2>Dein Zugang</h2><div class="settings-line"><span>E-Mail-Adresse</span><strong>${escapeHtml(state.user.email || "Nicht verfügbar")}</strong></div><div class="settings-line"><span>Benutzername</span><strong>${escapeHtml(state.profile.displayName)}</strong></div><div class="settings-line"><span>Firebase-Nutzer-ID</span><code>${escapeHtml(state.user.uid)}</code></div><button class="button button--secondary" type="button" data-action="reset-password-profile">Passwort-Reset senden</button></article>
      <article class="panel settings-card"><p class="eyebrow">DEINE COMMUNITY</p><h2>${escapeHtml(state.group.name)}</h2><p class="muted">${state.members.length} Mitglieder · ${isAdmin ? "Du bist Admin." : "Du bist Mitglied."}</p>${isAdmin ? `<p class="settings-note">Als Gruppenersteller kannst du die Gruppe nicht verlassen, aber unter Gruppenverwaltung komplett löschen.</p>` : `<button class="button button--danger" type="button" data-action="leave-group">Gruppe verlassen</button>`}</article>
      <article class="panel settings-card settings-about"><p class="eyebrow">CALISTHENICS HUB</p><h2>Trainiere mit Plan.</h2><p class="muted">Deine Skills werden selbst eingeschätzt und bestimmen dein Level über Schwierigkeitspunkte. Die Rangliste zeigt den Fortschritt deiner Gruppe.</p><span class="version-mark">CH <small>01.00</small></span></article>
    </div>
  </section>`;
}

function renderWorkspace() {
  const pages = {
    dashboard: renderDashboard,
    members: renderMembers,
    skills: renderSkills,
    "weekly-plan": renderWeeklyPlan,
    calendar: renderCalendar,
    "group-chat": renderGroupChat,
    leaderboard: renderLeaderboard,
    profile: renderProfile,
    settings: renderSettings,
    admin: renderAdmin
  };
  if (state.view === "admin" && state.members.find((member) => member.uid === state.user.uid)?.role !== "admin") {
    state.view = "dashboard";
  }
  const activeView = pages[state.view] ? state.view : "dashboard";
  root.innerHTML = `<div class="app-shell">${renderSidebar()}<main class="main-area">
    <header class="mobile-header"><button class="icon-button mobile-menu-button" type="button" data-action="toggle-nav" aria-label="Navigation öffnen">☰</button><a class="brand" href="#" data-action="navigate" data-view="dashboard"><span class="brand-mark">CH</span><span>CALISTHENICS<span class="brand-light">HUB</span></span></a><button class="icon-button" type="button" data-action="refresh" aria-label="Aktualisieren">↻</button></header>
    <div class="workspace-topbar"><span class="topbar-status"><i></i> SYSTEM ONLINE</span><span class="topbar-group">${escapeHtml(state.group.name)} <span>·</span> ${state.members.length} ATHLETEN</span></div>
    ${(pages[activeView] || renderDashboard)()}
    <footer class="workspace-footer"><span>CALISTHENICS HUB</span><span>KEEP MOVING <b>✳</b></span></footer>
  </main><div id="toast" class="toast" role="status" aria-live="polite"></div></div>`;
  loadAvatarImages();
}

function render() {
  if (!firebaseConfigured) return renderConfigNotice();
  if (state.loading) return renderLoading();
  if (!state.user) return renderAuth();
  if (state.loadError) return renderLoading();
  if (!state.profile) return renderLoading();
  if (!state.profile.groupId) return renderGroupChoice();
  if (!state.group) return renderLoading();
  renderWorkspace();
}

async function loadAvatarImages() {
  const images = [...root.querySelectorAll("img[data-avatar-path]")];
  await Promise.all(images.map(async (image) => {
    try {
      image.src = await getAvatarObjectUrl(image.dataset.avatarPath);
      image.hidden = false;
      image.closest(".avatar")?.classList.add("avatar--has-image");
    } catch (error) {
      console.warn("Ein Profilbild konnte nicht geladen werden.", error);
    }
  }));
}

function showToast(message, isError = false) {
  const toast = root.querySelector("#toast");
  if (!toast) return;
  toast.textContent = message;
  toast.classList.toggle("toast--error", isError);
  toast.classList.add("toast--visible");
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.remove("toast--visible"), 3600);
}

function friendlyError(error) {
  const code = error?.code || "";
  const messages = {
    "auth/email-already-in-use": "Für diese E-Mail-Adresse existiert bereits ein Konto.",
    "auth/invalid-email": "Bitte gib eine gültige E-Mail-Adresse ein.",
    "auth/invalid-credential": "E-Mail-Adresse oder Passwort ist nicht korrekt.",
    "auth/weak-password": "Wähle ein Passwort mit mindestens 6 Zeichen.",
    "auth/network-request-failed": "Keine Verbindung zu Firebase. Prüfe deine Internetverbindung.",
    "auth/too-many-requests": "Zu viele Versuche. Bitte warte kurz und versuche es erneut.",
    "permission-denied": "Firebase hat den Zugriff verweigert. Prüfe, ob die aktuellen Security Rules veröffentlicht sind.",
    "storage/unauthorized": "Der Bildzugriff wurde durch die Storage Security Rules abgelehnt.",
    "operation-timeout": "Laden hat zu lange gedauert. Der Standard-Plan wird angezeigt."
  };
  return messages[code] || error?.message || "Die Aktion ist fehlgeschlagen. Bitte versuche es erneut.";
}

function setFormBusy(form, busy, originalLabel = "") {
  const button = form.querySelector('button[type="submit"]');
  if (!button) return;
  if (busy) {
    button.disabled = true;
    button.dataset.originalLabel = button.textContent;
    button.textContent = "Wird gespeichert …";
  } else {
    button.disabled = false;
    button.textContent = originalLabel || button.dataset.originalLabel || "Speichern";
  }
}

function stopGroupChatSubscription() {
  if (typeof state.chatUnsubscribe === "function") {
    state.chatUnsubscribe();
  }
  state.chatUnsubscribe = null;
  state.chatSubscribedGroupId = null;
  state.chatLoadVersion += 1;
}

function stopCalendarSubscriptions() {
  if (typeof state.calendarGroupUnsubscribe === "function") {
    state.calendarGroupUnsubscribe();
  }
  if (typeof state.calendarPrivateUnsubscribe === "function") {
    state.calendarPrivateUnsubscribe();
  }
  state.calendarGroupUnsubscribe = null;
  state.calendarPrivateUnsubscribe = null;
  state.calendarLoadVersion += 1;
}

function subscribeToCurrentGroupChat(groupId) {
  const normalizedGroupId = String(groupId || "").trim();
  if (!normalizedGroupId) {
    stopGroupChatSubscription();
    state.chatMessages = [];
    state.chatLoading = false;
    state.chatError = "";
    return;
  }
  if (state.chatSubscribedGroupId === normalizedGroupId && state.chatUnsubscribe) return;

  stopGroupChatSubscription();
  const loadVersion = ++state.chatLoadVersion;
  state.chatSubscribedGroupId = normalizedGroupId;
  state.chatMessages = [];
  state.chatLoading = true;
  state.chatError = "";

  state.chatUnsubscribe = subscribeToGroupChat(normalizedGroupId, (messages) => {
    if (loadVersion !== state.chatLoadVersion || state.chatSubscribedGroupId !== normalizedGroupId) return;
    state.chatMessages = messages;
    state.chatLoading = false;
    state.chatError = "";
    if (state.user && state.profile && state.group) render();
  }, (error) => {
    console.error("Gruppenchat konnte nicht geladen werden.", error);
    if (loadVersion !== state.chatLoadVersion || state.chatSubscribedGroupId !== normalizedGroupId) return;
    state.chatLoading = false;
    state.chatError = friendlyError(error);
    if (state.view === "group-chat") render();
  });
}

function subscribeToCurrentCalendar(groupId, uid) {
  const normalizedGroupId = String(groupId || "").trim();
  const normalizedUid = String(uid || "").trim();
  if (!normalizedGroupId || !normalizedUid) {
    stopCalendarSubscriptions();
    state.calendarEvents = [];
    state.calendarGroupEvents = [];
    state.calendarPrivateEvents = [];
    state.calendarLoading = false;
    state.calendarError = "";
    return;
  }

  stopCalendarSubscriptions();
  const loadVersion = ++state.calendarLoadVersion;
  state.calendarEvents = [];
  state.calendarGroupEvents = [];
  state.calendarPrivateEvents = [];
  state.calendarLoading = true;
  state.calendarError = "";
  let groupReady = false;
  let privateReady = false;

  function updateCalendarState() {
    if (loadVersion !== state.calendarLoadVersion) return;
    state.calendarEvents = getMergedCalendarEvents();
    if (groupReady && privateReady) state.calendarLoading = false;
    if (state.view === "calendar") render();
  }

  function handleCalendarError(error) {
    console.error("Kalenderdaten konnten nicht geladen werden.", error);
    if (loadVersion !== state.calendarLoadVersion) return;
    state.calendarLoading = false;
    state.calendarError = friendlyError(error);
    if (state.view === "calendar") render();
  }

  state.calendarGroupUnsubscribe = subscribeToGroupCalendarEvents(normalizedGroupId, (events) => {
    if (loadVersion !== state.calendarLoadVersion) return;
    groupReady = true;
    state.calendarGroupEvents = events;
    updateCalendarState();
  }, handleCalendarError);

  state.calendarPrivateUnsubscribe = subscribeToPrivateCalendarEvents(normalizedUid, normalizedGroupId, (events) => {
    if (loadVersion !== state.calendarLoadVersion) return;
    privateReady = true;
    state.calendarPrivateEvents = events;
    updateCalendarState();
  }, handleCalendarError);
}

async function refreshWorkspace(initialProfile = null) {
  const profile = initialProfile ?? await getProfile(state.user.uid);
  state.profile = profile;
  state.weeklyPlanOverride = await getUserWeeklyPlan(state.user.uid);
  if (!profile.groupId) {
    stopGroupChatSubscription();
    stopCalendarSubscriptions();
    state.chatMessages = [];
    state.chatLoading = false;
    state.chatError = "";
    state.calendarEvents = [];
    state.calendarGroupEvents = [];
    state.calendarPrivateEvents = [];
    state.calendarLoading = false;
    state.calendarError = "";
    state.group = null;
    state.members = [];
    state.invites = [];
    state.invitesLoaded = false;
    state.invitesLoadVersion += 1;
    state.invitesLoading = false;
    state.invitesError = "";
    setLoadingProgress(90, "Profil bereit - richte jetzt dein Team ein");
    return;
  }
  if (state.group?.id !== profile.groupId) {
    state.invites = [];
    state.invitesLoaded = false;
    state.invitesLoadVersion += 1;
    state.invitesLoading = false;
    state.invitesError = "";
  }
  setLoadingProgress(64, "Gruppe und Mitglieder werden geladen");
  const [group, members] = await Promise.all([
    getGroup(profile.groupId),
    getGroupMembers(profile.groupId)
  ]);
  state.group = group;
  state.members = members.map((member) => ({
    ...member,
    role: member.uid === group.ownerUid ? "admin" : "member"
  }));
  subscribeToCurrentGroupChat(profile.groupId);
  subscribeToCurrentCalendar(profile.groupId, state.user.uid);
  if (state.adminSkillTargetUid && !state.members.some((member) => member.uid === state.adminSkillTargetUid)) {
    state.adminSkillTargetUid = null;
    if (state.adminEditorMode === "skills") state.adminEditorMode = null;
  }
  if (state.adminWeeklyPlanTargetUid && !state.members.some((member) => member.uid === state.adminWeeklyPlanTargetUid)) {
    state.adminWeeklyPlanTargetUid = null;
    state.adminWeeklyPlanOverride = null;
    state.adminWeeklyPlanError = "";
    state.adminWeeklyPlanLoading = false;
    if (state.adminEditorMode === "weekly-plan") state.adminEditorMode = null;
  }
  setLoadingProgress(90, "Trainingsbereich ist bereit");
}

function navigate(view) {
  state.view = view;
  state.mobileNavOpen = false;
  render();
  if (view === "admin") loadAdminInvites();
}

async function loadAdminInvites() {
  if (state.invitesLoaded || state.invitesLoading || !state.group) return;
  const groupId = state.group.id;
  const loadVersion = ++state.invitesLoadVersion;
  state.invitesLoading = true;
  state.invitesError = "";
  if (state.view === "admin") render();
  try {
    const invites = await getActiveInvites(groupId);
    if (loadVersion === state.invitesLoadVersion && state.group?.id === groupId) {
      state.invites = invites;
      state.invitesLoaded = true;
    }
  } catch (error) {
    console.error("Einladungscodes konnten nicht geladen werden.", error);
    if (loadVersion === state.invitesLoadVersion && state.group?.id === groupId) {
      state.invitesError = friendlyError(error);
    }
  } finally {
    if (loadVersion === state.invitesLoadVersion) {
      state.invitesLoading = false;
      if (state.view === "admin") render();
    }
  }
}

async function loadAdminMemberWeeklyPlan(memberUid) {
  const member = state.members.find((candidate) => candidate.uid === memberUid);
  if (!member) return;
  const loadVersion = ++state.adminWeeklyPlanLoadVersion;
  state.adminWeeklyPlanTargetUid = memberUid;
  state.adminWeeklyPlanLoading = true;
  state.adminWeeklyPlanError = "";
  state.adminWeeklyPlanOverride = null;
  if (state.view === "admin") render();
  try {
    const plan = await Promise.race([
      getUserWeeklyPlan(memberUid),
      new Promise((_, reject) => {
        window.setTimeout(() => {
          const timeoutError = new Error("Wochenplan konnte nicht rechtzeitig geladen werden.");
          timeoutError.code = "operation-timeout";
          reject(timeoutError);
        }, MEMBER_PLAN_LOAD_TIMEOUT_MS);
      })
    ]);
    if (loadVersion !== state.adminWeeklyPlanLoadVersion || state.adminWeeklyPlanTargetUid !== memberUid) return;
    state.adminWeeklyPlanOverride = plan;
  } catch (error) {
    console.error("Wochenplan des Mitglieds konnte nicht geladen werden.", error);
    if (loadVersion !== state.adminWeeklyPlanLoadVersion || state.adminWeeklyPlanTargetUid !== memberUid) return;
    state.adminWeeklyPlanError = friendlyError(error);
  } finally {
    if (loadVersion !== state.adminWeeklyPlanLoadVersion || state.adminWeeklyPlanTargetUid !== memberUid) return;
    state.adminWeeklyPlanLoading = false;
    if (state.view === "admin") render();
  }
}

function attachAuthListener() {
  subscribeToAuth(async (user) => {
    const revision = ++authRevision;
    stopGroupChatSubscription();
    stopCalendarSubscriptions();
    state.user = user;
    state.profile = null;
    state.group = null;
    state.members = [];
    state.invites = [];
    state.invitesLoaded = false;
    state.invitesLoading = false;
    state.invitesError = "";
    state.invitesLoadVersion += 1;
    state.loadError = "";
    state.weeklyPlanOverride = null;
    state.adminWeeklyPlanTargetUid = null;
    state.adminWeeklyPlanOverride = null;
    state.adminWeeklyPlanLoading = false;
    state.adminWeeklyPlanError = "";
    state.adminWeeklyPlanLoadVersion = 0;
    state.adminEditorMode = null;
    state.chatMessages = [];
    state.chatLoading = false;
    state.chatError = "";
    state.calendarEvents = [];
    state.calendarGroupEvents = [];
    state.calendarPrivateEvents = [];
    state.calendarLoading = false;
    state.calendarError = "";
    if (!user) {
      clearAvatarCache();
      state.loading = false;
      render();
      return;
    }

    state.loading = true;
    state.loadingProgress = { percent: 16, label: "Anmeldung wird geprüft" };
    render();
    try {
      const profile = await ensureUserProfile(user);
      if (revision !== authRevision) return;
      setLoadingProgress(42, "Trainingsprofil ist bereit");
      await refreshWorkspace({ uid: user.uid, ...profile });
    } catch (error) {
      console.error("Der angemeldete Workspace konnte nicht geladen werden.", error);
      state.loadError = friendlyError(error);
    } finally {
      if (revision === authRevision) {
        state.loading = false;
        render();
      }
    }
  });
}

async function handleSubmit(event) {
  const form = event.target.closest("form[data-form]");
  if (!form) return;
  event.preventDefault();
  const formType = form.dataset.form;
  const formData = new FormData(form);
  setFormBusy(form, true);

  try {
    if (formType === "register") {
      await register(
        String(formData.get("email")).trim(),
        String(formData.get("password")),
        String(formData.get("displayName")).trim()
      );
      showToast("Dein Konto wurde erstellt. Richte jetzt dein Team ein.");
    } else if (formType === "login") {
      await login(String(formData.get("email")).trim(), String(formData.get("password")));
    } else if (formType === "create-group") {
      const result = await createGroup(state.user.uid, String(formData.get("groupName")).trim());
      await refreshWorkspace();
      state.invites = [{ code: result.inviteCode }];
      state.invitesLoaded = true;
      state.view = "admin";
      render();
      showToast(`Gruppe erstellt. Dein Einladungscode: ${result.inviteCode}`);
      return;
    } else if (formType === "join-group") {
      await joinGroup(state.user.uid, String(formData.get("inviteCode")));
      await refreshWorkspace();
      state.view = "dashboard";
      render();
      showToast(`Willkommen bei ${state.group.name}!`);
      return;
    } else if (formType === "skills") {
      const selectedSkills = formData.getAll("skills").map(String);
      await updateAchievedSkills(state.user.uid, selectedSkills);
      await refreshWorkspace();
      render();
      showToast("Deine Skill-Auswahl und dein Level wurden aktualisiert.");
      return;
    } else if (formType === "weekly-plan") {
      const currentLevel = getLevel(state.profile.achievedSkillIds);
      const basePlan = getRenderedWeeklyPlan(currentLevel.level, state.profile.achievedSkillIds);
      const days = readWeeklyPlanFromForm(form, basePlan);
      await saveUserWeeklyPlan(state.user.uid, basePlan.id, days);
      state.weeklyPlanOverride = { planId: basePlan.id, days };
      state.view = "weekly-plan";
      render();
      showToast("Dein Wochenplan wurde gespeichert.");
      return;
    } else if (formType === "admin-member-weekly-plan") {
      const memberUid = String(formData.get("memberUid") || "");
      const member = state.members.find((entry) => entry.uid === memberUid);
      if (!member || member.uid === state.user.uid) throw new Error("Bitte wähle ein Mitglied aus.");
      const memberLevel = getLevel(member.achievedSkillIds);
      const basePlan = getRenderedWeeklyPlan(
        memberLevel.level,
        member.achievedSkillIds,
        state.adminWeeklyPlanTargetUid === memberUid ? state.adminWeeklyPlanOverride : null
      );
      const days = readWeeklyPlanFromForm(form, basePlan);
      await saveUserWeeklyPlan(memberUid, basePlan.id, days);
      state.adminWeeklyPlanTargetUid = memberUid;
      state.adminWeeklyPlanOverride = { planId: basePlan.id, days };
      state.adminWeeklyPlanError = "";
      state.adminEditorMode = "weekly-plan";
      state.view = "admin";
      render();
      showToast(`Wochenplan von ${member.displayName} wurde gespeichert.`);
      return;
    } else if (formType === "admin-member-skills") {
      const memberUid = String(formData.get("memberUid") || "");
      if (!memberUid || memberUid === state.user.uid) throw new Error("Bitte wähle ein Mitglied aus.");
      const selectedSkills = formData.getAll("skills").map(String);
      await updateMemberAchievedSkills(memberUid, selectedSkills);
      state.adminSkillTargetUid = memberUid;
      state.adminEditorMode = "skills";
      await refreshWorkspace();
      state.view = "admin";
      render();
      const member = state.members.find((entry) => entry.uid === memberUid);
      showToast(`Skills von ${member?.displayName || "dem Mitglied"} wurden aktualisiert.`);
      return;
    } else if (formType === "group-chat-message") {
      const text = String(formData.get("message") || "").trim();
      await sendGroupChatMessage(state.group.id, {
        uid: state.user.uid,
        displayName: state.profile.displayName
      }, {
        text
      });
      form.reset();
      return;
    } else if (formType === "calendar-event") {
      const eventDate = String(formData.get("eventDate") || "");
      await createCalendarEvent({
        uid: state.user.uid,
        displayName: state.profile.displayName,
        groupId: state.group.id,
        title: String(formData.get("title") || ""),
        eventDate,
        type: String(formData.get("type") || ""),
        note: String(formData.get("note") || ""),
        visibility: String(formData.get("visibility") || "")
      });
      state.calendarSelectedDate = eventDate || state.calendarSelectedDate;
      form.reset();
      showToast("Kalendereintrag gespeichert.");
      if (state.view === "calendar") render();
      return;
    } else if (formType === "profile") {
      const displayName = String(formData.get("displayName")).trim();
      await updateDisplayName(state.user.uid, displayName);
      const avatar = form.elements.avatar.files[0];
      if (avatar) await uploadAvatar(state.user.uid, avatar);
      await refreshWorkspace();
      render();
      showToast("Dein Profil wurde gespeichert.");
      return;
    } else if (formType === "group-name") {
      await renameGroup(state.group.id, String(formData.get("groupName")).trim());
      await refreshWorkspace();
      render();
      showToast("Der Gruppenname wurde aktualisiert.");
      return;
    }
  } catch (error) {
    console.error(`Aktion "${formType}" ist fehlgeschlagen.`, error);
    showToast(friendlyError(error), true);
  } finally {
    if (form.isConnected) setFormBusy(form, false);
  }
}

async function handleClick(event) {
  const actionButton = event.target.closest("[data-action]");
  if (!actionButton) return;
  const { action } = actionButton.dataset;

  if (action === "toggle-auth") {
    state.authMode = state.authMode === "login" ? "register" : "login";
    render();
  } else if (action === "navigate") {
    event.preventDefault();
    navigate(actionButton.dataset.view);
  } else if (action === "toggle-nav") {
    state.mobileNavOpen = !state.mobileNavOpen;
    render();
  } else if (action === "logout") {
    try {
      await logout();
    } catch (error) {
      console.error("Abmeldung ist fehlgeschlagen.", error);
      showToast(friendlyError(error), true);
    }
  } else if (action === "refresh") {
    try {
      await refreshWorkspace();
      render();
      showToast("Deine Gruppendaten sind aktuell.");
    } catch (error) {
      console.error("Aktualisieren ist fehlgeschlagen.", error);
      showToast(friendlyError(error), true);
    }
  } else if (action === "reset-weekly-plan") {
    try {
      await resetUserWeeklyPlan(state.user.uid);
      state.weeklyPlanOverride = null;
      state.view = "weekly-plan";
      render();
      showToast("Der Wochenplan wurde auf den Level-Standard zurückgesetzt.");
    } catch (error) {
      console.error("Wochenplan konnte nicht zurückgesetzt werden.", error);
      showToast(friendlyError(error), true);
    }
  } else if (action === "calendar-prev-month") {
    const previousMonth = new Date(state.calendarViewYear, state.calendarViewMonth - 1, 1);
    state.calendarViewYear = previousMonth.getFullYear();
    state.calendarViewMonth = previousMonth.getMonth();
    if (state.view === "calendar") render();
  } else if (action === "calendar-next-month") {
    const nextMonth = new Date(state.calendarViewYear, state.calendarViewMonth + 1, 1);
    state.calendarViewYear = nextMonth.getFullYear();
    state.calendarViewMonth = nextMonth.getMonth();
    if (state.view === "calendar") render();
  } else if (action === "calendar-go-today") {
    const today = new Date();
    state.calendarViewYear = today.getFullYear();
    state.calendarViewMonth = today.getMonth();
    state.calendarSelectedDate = toCalendarDateKey(today);
    if (state.view === "calendar") render();
  } else if (action === "pick-calendar-date") {
    const picked = String(actionButton.dataset.date || "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(picked)) return;
    state.calendarSelectedDate = picked;
    const [year, month] = picked.split("-").map(Number);
    state.calendarViewYear = year;
    state.calendarViewMonth = month - 1;
    if (state.view === "calendar") render();
  } else if (action === "delete-calendar-event") {
    const eventId = String(actionButton.dataset.id || "");
    const visibility = String(actionButton.dataset.visibility || "");
    if (!eventId || (visibility !== "group" && visibility !== "private")) return;
    if (!window.confirm("Kalendereintrag wirklich löschen?")) return;
    try {
      await deleteCalendarEvent({
        uid: state.user.uid,
        groupId: state.group.id,
        eventId,
        visibility
      });
      showToast("Kalendereintrag gelöscht.");
    } catch (error) {
      console.error("Kalendereintrag konnte nicht gelöscht werden.", error);
      showToast(friendlyError(error), true);
    }
  } else if (action === "add-weekly-exercise") {
    const dayIndex = Number(actionButton.dataset.dayIndex);
    if (!Number.isInteger(dayIndex) || dayIndex < 0) return;
    const list = root.querySelector(`.weekly-exercise-list[data-day-index="${dayIndex}"]`);
    if (!list) return;
    list.insertAdjacentHTML("beforeend", createWeeklyExerciseRow(dayIndex));
  } else if (action === "toggle-weekly-exercise-image") {
    const row = actionButton.closest(".weekly-exercise-row");
    const imageInput = row?.querySelector(".weekly-exercise-image-url");
    const preview = row?.querySelector(".weekly-exercise-image-preview");
    if (!row || !imageInput || !preview) return;
    const currentImageUrl = normalizeExerciseImageUrl(imageInput.value);
    if (!currentImageUrl) {
      const enteredUrl = window.prompt("Füge eine Bild-URL ein (http:// oder https://):", "");
      if (enteredUrl === null) return;
      try {
        imageInput.value = normalizeExerciseImageUrl(enteredUrl, true);
      } catch (error) {
        showToast(friendlyError(error), true);
        return;
      }
      const loaded = await updateWeeklyExercisePreview(row);
      if (!loaded) {
        imageInput.value = "";
        showToast("Das Bild konnte nicht geladen werden. Nutze bitte einen direkten Bildlink (z. B. .jpg, .png, .webp).", true);
      }
      updateWeeklyExerciseImageButton(row);
      return;
    }
    if (preview.classList.contains("is-hidden")) {
      const loaded = await updateWeeklyExercisePreview(row);
      if (!loaded) {
        showToast("Das gespeicherte Bild konnte nicht geladen werden. Bitte setze einen neuen Bildlink.", true);
      }
    } else {
      preview.classList.add("is-hidden");
    }
    updateWeeklyExerciseImageButton(row);
  } else if (action === "remove-weekly-exercise") {
    const row = actionButton.closest(".weekly-exercise-row");
    const list = row?.closest(".weekly-exercise-list");
    if (!row || !list) return;
    if (list.querySelectorAll(".weekly-exercise-row").length <= 1) {
      showToast("Jeder Tag braucht mindestens eine Übung.", true);
      return;
    }
    row.remove();
  } else if (action === "retry-load") {
    state.loadError = "";
    state.loading = true;
    state.loadingProgress = { percent: 16, label: "Anmeldung wird geprüft" };
    render();
    try {
      const profile = await ensureUserProfile(state.user);
      setLoadingProgress(42, "Trainingsprofil ist bereit");
      await refreshWorkspace({ uid: state.user.uid, ...profile });
    } catch (error) {
      console.error("Erneutes Laden des Workspace ist fehlgeschlagen.", error);
      state.loadError = friendlyError(error);
    } finally {
      state.loading = false;
      render();
    }
  } else if (action === "reset-password") {
    const email = root.querySelector('input[name="email"]')?.value.trim();
    if (!email) return showToast("Gib zuerst deine E-Mail-Adresse ein.", true);
    try {
      await sendPasswordReset(email);
      showToast("Falls ein Konto existiert, wurde eine E-Mail zum Zurücksetzen versendet.");
    } catch (error) {
      console.error("Passwort-Reset ist fehlgeschlagen.", error);
      showToast(friendlyError(error), true);
    }
  } else if (action === "reset-password-profile") {
    try {
      await sendPasswordReset(state.user.email);
      showToast("Die E-Mail zum Zurücksetzen des Passworts wurde angefordert.");
    } catch (error) {
      console.error("Passwort-Reset ist fehlgeschlagen.", error);
      showToast(friendlyError(error), true);
    }
  } else if (action === "rotate-invite") {
    if (!window.confirm("Der aktuelle Einladungscode wird sofort ungültig. Fortfahren?")) return;
    try {
      const code = await rotateInvite(state.group.id, state.user.uid);
      await refreshWorkspace();
      state.invites = [{ code }];
      state.invitesLoaded = true;
      state.invitesError = "";
      render();
      showToast(`Neuer Einladungscode: ${code}`);
    } catch (error) {
      console.error("Einladungscode konnte nicht erneuert werden.", error);
      showToast(friendlyError(error), true);
    }
  } else if (action === "load-invites") {
    await loadAdminInvites();
  } else if (action === "copy-invite") {
    try {
      await navigator.clipboard.writeText(actionButton.dataset.code);
      showToast("Einladungscode wurde kopiert.");
    } catch (error) {
      console.error("Der Code konnte nicht in die Zwischenablage kopiert werden.", error);
      showToast("Kopieren nicht möglich. Markiere den Code und kopiere ihn manuell.", true);
    }
  } else if (action === "edit-member-skills") {
    const member = state.members.find((candidate) => candidate.uid === actionButton.dataset.uid);
    if (!member || member.uid === state.user.uid) return;
    state.adminSkillTargetUid = member.uid;
    state.adminEditorMode = "skills";
    state.view = "admin";
    render();
  } else if (action === "edit-member-weekly-plan") {
    const member = state.members.find((candidate) => candidate.uid === actionButton.dataset.uid);
    if (!member || member.uid === state.user.uid) return;
    state.adminEditorMode = "weekly-plan";
    state.adminWeeklyPlanTargetUid = member.uid;
    state.adminWeeklyPlanLoading = true;
    state.adminWeeklyPlanError = "";
    state.adminWeeklyPlanOverride = null;
    state.view = "admin";
    render();
    await loadAdminMemberWeeklyPlan(member.uid);
  } else if (action === "reset-member-weekly-plan") {
    const member = state.members.find((candidate) => candidate.uid === actionButton.dataset.uid);
    if (!member || member.uid === state.user.uid) return;
    try {
      await resetUserWeeklyPlan(member.uid);
      if (state.adminWeeklyPlanTargetUid === member.uid) {
        state.adminWeeklyPlanOverride = null;
        state.adminWeeklyPlanError = "";
      }
      state.adminEditorMode = "weekly-plan";
      state.view = "admin";
      render();
      showToast(`Wochenplan von ${member.displayName} wurde auf Standard zurückgesetzt.`);
    } catch (error) {
      console.error("Mitglieds-Wochenplan konnte nicht zurückgesetzt werden.", error);
      showToast(friendlyError(error), true);
    }
  } else if (action === "remove-member") {
    const member = state.members.find((candidate) => candidate.uid === actionButton.dataset.uid);
    if (!member || !window.confirm(`${member.displayName} wirklich aus der Gruppe entfernen?`)) return;
    try {
      await removeMember(state.group.id, member.uid);
      await refreshWorkspace();
      render();
      showToast(`${member.displayName} wurde aus der Gruppe entfernt.`);
    } catch (error) {
      console.error("Mitglied konnte nicht entfernt werden.", error);
      showToast(friendlyError(error), true);
    }
  } else if (action === "delete-group") {
    const groupName = state.group.name;
    const answer = window.prompt(`Die Gruppe "${groupName}" wird für alle Mitglieder endgültig gelöscht. Gib zur Bestätigung den Gruppennamen ein:`);
    if (answer === null) return;
    if (answer.trim() !== groupName) return showToast("Der eingegebene Name stimmt nicht überein. Die Gruppe wurde nicht gelöscht.", true);
    actionButton.disabled = true;
    try {
      await deleteGroup(state.group.id, state.user.uid);
      state.view = "dashboard";
      await refreshWorkspace();
      render();
      showToast(`Die Gruppe ${groupName} wurde gelöscht.`);
    } catch (error) {
      console.error("Gruppe konnte nicht gelöscht werden.", error);
      actionButton.disabled = false;
      showToast(friendlyError(error), true);
      refreshWorkspace().then(render).catch(() => {});
    }
  } else if (action === "leave-group") {
    if (!window.confirm(`Möchtest du ${state.group.name} wirklich verlassen?`)) return;
    try {
      await leaveGroup(state.group.id, state.user.uid);
      state.view = "dashboard";
      await refreshWorkspace();
      render();
      showToast("Du hast die Gruppe verlassen.");
    } catch (error) {
      console.error("Gruppe konnte nicht verlassen werden.", error);
      showToast(friendlyError(error), true);
    }
  }
}

function handleChange(event) {
  const skillCheckbox = event.target.closest('input[name="skills"]');
  if (skillCheckbox) {
    const skillCard = skillCheckbox.closest(".skill-card");
    if (!skillCard) return;
    skillCard.classList.toggle("skill-card--achieved", skillCheckbox.checked);
    return;
  }
}

root.addEventListener("submit", handleSubmit);
root.addEventListener("click", handleClick);
root.addEventListener("change", handleChange);

if (firebaseConfigured) {
  attachAuthListener();
} else {
  render();
}
