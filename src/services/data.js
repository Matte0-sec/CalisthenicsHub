import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch
} from "firebase/firestore";
import { db } from "../firebase.js";
import { SKILL_IDS } from "../data/skills.js";

const inviteAlphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const DELETE_BATCH_SIZE = 10;
const MEMBER_DELETE_BATCH_SIZE = 5;
const WEEKLY_PLAN_DOC_ID = "active";
const CHAT_MESSAGE_LIMIT = 80;
const MAX_CHAT_TEXT_LENGTH = 600;

function createInviteCode() {
  const random = new Uint8Array(12);
  crypto.getRandomValues(random);
  return [...random].map((value) => inviteAlphabet[value % inviteAlphabet.length]).join("");
}

function requireValidSkillIds(skillIds) {
  if (!Array.isArray(skillIds) || skillIds.some((id) => !SKILL_IDS.includes(id))) {
    throw new Error("Die Skill-Auswahl enthält einen ungültigen Eintrag.");
  }
  return [...new Set(skillIds)];
}

function requireValidWeeklyPlanDays(days) {
  if (!Array.isArray(days) || days.length !== 7) {
    throw new Error("Der Wochenplan muss aus genau 7 Tagen bestehen.");
  }
  const normalizedDays = days.map((day) => {
    if (!day || typeof day !== "object") throw new Error("Ungültiger Wochenplan-Tag.");
    const dayName = String(day.day || "").trim();
    const focus = String(day.focus || "").trim();
    const exercises = Array.isArray(day.exercises) ? day.exercises : [];
    if (!dayName || !focus) throw new Error("Jeder Wochenplan-Tag benötigt einen Namen und Fokus.");
    if (!exercises.length) throw new Error("Jeder Wochenplan-Tag benötigt mindestens eine Übung.");
    return {
      day: dayName,
      focus,
      exercises: exercises.map((exercise) => {
        if (!exercise || typeof exercise !== "object") throw new Error("Ungültiger Übungseintrag im Wochenplan.");
        const name = String(exercise.name || "").trim();
        const volume = String(exercise.volume || "").trim();
        if (!name || !volume) throw new Error("Jede Übung benötigt Name und Wiederholungen.");
        return { name, volume };
      })
    };
  });
  return normalizedDays;
}

export async function getProfile(uid) {
  const snapshot = await getDoc(doc(db, "users", uid));
  if (!snapshot.exists()) throw new Error("Dein Profil konnte nicht gefunden werden.");
  return { uid: snapshot.id, ...snapshot.data() };
}

export async function updateDisplayName(uid, displayName) {
  await updateDoc(doc(db, "users", uid), {
    displayName,
    updatedAt: serverTimestamp()
  });
}

export async function updateAvatarPath(uid, avatarPath) {
  await updateDoc(doc(db, "users", uid), {
    avatarPath,
    updatedAt: serverTimestamp()
  });
}

async function updateSkillsForUser(uid, skillIds) {
  const achievedSkillIds = requireValidSkillIds(skillIds);
  const currentProfile = await getProfile(uid);
  const previousSkills = currentProfile.achievedSkillIds || [];
  if (achievedSkillIds.length === previousSkills.length
    && achievedSkillIds.every((id) => previousSkills.includes(id))) return;
  const previousSet = new Set(previousSkills);
  const lastAchievedSkillId = achievedSkillIds.find((id) => !previousSet.has(id)) ?? null;
  await updateDoc(doc(db, "users", uid), {
    achievedSkillIds,
    lastAchievedSkillId,
    skillUpdatedAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  });
}

export async function updateAchievedSkills(uid, skillIds) {
  await updateSkillsForUser(uid, skillIds);
}

export async function updateMemberAchievedSkills(memberUid, skillIds) {
  await updateSkillsForUser(memberUid, skillIds);
}

export async function getUserWeeklyPlan(uid) {
  const snapshot = await getDoc(doc(db, "users", uid, "weeklyPlans", WEEKLY_PLAN_DOC_ID));
  if (!snapshot.exists()) return null;
  const data = snapshot.data();
  return {
    planId: String(data.planId || "").trim(),
    days: requireValidWeeklyPlanDays(data.days || [])
  };
}

export async function saveUserWeeklyPlan(uid, planId, days) {
  const normalizedPlanId = String(planId || "").trim();
  if (!normalizedPlanId) throw new Error("Der Plan konnte nicht gespeichert werden: ungültige Plan-ID.");
  const normalizedDays = requireValidWeeklyPlanDays(days);
  await setDoc(doc(db, "users", uid, "weeklyPlans", WEEKLY_PLAN_DOC_ID), {
    planId: normalizedPlanId,
    days: normalizedDays,
    updatedAt: serverTimestamp()
  });
}

export async function resetUserWeeklyPlan(uid) {
  await deleteDoc(doc(db, "users", uid, "weeklyPlans", WEEKLY_PLAN_DOC_ID));
}

function normalizeChatPayload(payload = {}) {
  const text = String(payload.text || "").trim();
  const mediaPath = payload.mediaPath ? String(payload.mediaPath).trim() : null;
  const mediaKind = payload.mediaKind ? String(payload.mediaKind).trim() : null;
  const mediaMimeType = payload.mediaMimeType ? String(payload.mediaMimeType).trim() : null;
  const mediaFileName = payload.mediaFileName ? String(payload.mediaFileName).trim() : null;

  if (!text && !mediaPath) {
    throw new Error("Sende eine Nachricht oder wähle eine Datei aus.");
  }
  if (text.length > MAX_CHAT_TEXT_LENGTH) {
    throw new Error(`Nachrichten dürfen maximal ${MAX_CHAT_TEXT_LENGTH} Zeichen lang sein.`);
  }
  if (mediaPath && !mediaKind) {
    throw new Error("Die Datei konnte nicht gesendet werden.");
  }
  if (mediaKind && mediaKind !== "image" && mediaKind !== "video") {
    throw new Error("Unbekannter Medientyp in der Chatnachricht.");
  }

  return {
    text,
    mediaPath,
    mediaKind,
    mediaMimeType,
    mediaFileName
  };
}

export function subscribeToGroupChat(groupId, onMessages, onError) {
  const group = String(groupId || "").trim();
  if (!group) throw new Error("Die Gruppe für den Chat ist ungültig.");
  const chatQuery = query(
    collection(db, "groups", group, "messages"),
    orderBy("createdAt", "asc"),
    limit(CHAT_MESSAGE_LIMIT)
  );
  return onSnapshot(chatQuery, (snapshot) => {
    const messages = snapshot.docs.map((message) => ({
      id: message.id,
      ...message.data()
    }));
    onMessages(messages);
  }, (error) => {
    if (typeof onError === "function") onError(error);
  });
}

export async function sendGroupChatMessage(groupId, sender, payload) {
  const normalizedGroupId = String(groupId || "").trim();
  if (!normalizedGroupId) throw new Error("Chatnachricht konnte nicht gesendet werden.");
  const senderUid = String(sender?.uid || "").trim();
  const senderName = String(sender?.displayName || "").trim();
  if (!senderUid || !senderName) {
    throw new Error("Senderinformationen fehlen für die Chatnachricht.");
  }
  const message = normalizeChatPayload(payload);
  await addDoc(collection(db, "groups", normalizedGroupId, "messages"), {
    senderUid,
    senderName,
    text: message.text,
    mediaPath: message.mediaPath,
    mediaKind: message.mediaKind,
    mediaMimeType: message.mediaMimeType,
    mediaFileName: message.mediaFileName,
    createdAt: serverTimestamp()
  });
}

export async function createGroup(uid, groupName) {
  const groupRef = doc(collection(db, "groups"));
  const memberRef = doc(db, "groups", groupRef.id, "members", uid);
  const profileRef = doc(db, "users", uid);
  const inviteCode = createInviteCode();
  const batch = writeBatch(db);

  batch.set(groupRef, {
    name: groupName,
    ownerUid: uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  });
  batch.set(memberRef, {
    role: "admin",
    joinedAt: serverTimestamp()
  });
  batch.update(profileRef, {
    groupId: groupRef.id,
    updatedAt: serverTimestamp()
  });
  batch.set(doc(db, "groupInvites", inviteCode), {
    groupId: groupRef.id,
    active: true,
    createdBy: uid,
    createdAt: serverTimestamp()
  });
  await batch.commit();
  return { groupId: groupRef.id, inviteCode };
}

export async function joinGroup(uid, inviteCode) {
  const normalizedCode = inviteCode.trim().toUpperCase();
  if (!/^[A-HJ-NP-Z2-9]{12}$/.test(normalizedCode)) {
    throw new Error("Der Einladungscode muss aus 12 Zeichen bestehen.");
  }

  const inviteSnapshot = await getDoc(doc(db, "groupInvites", normalizedCode));
  if (!inviteSnapshot.exists() || inviteSnapshot.data().active !== true) {
    throw new Error("Dieser Einladungscode ist ungültig oder abgelaufen.");
  }

  const { groupId } = inviteSnapshot.data();
  const profileRef = doc(db, "users", uid);
  const profileSnapshot = await getDoc(profileRef);
  if (!profileSnapshot.exists()) throw new Error("Dein Profil konnte nicht gefunden werden.");
  if (profileSnapshot.data().groupId) throw new Error("Du bist bereits einer Gruppe beigetreten.");

  const batch = writeBatch(db);
  batch.set(doc(db, "users", uid, "joinAttempts", groupId), {
    inviteCode: normalizedCode,
    groupId
  });
  batch.set(doc(db, "groups", groupId, "members", uid), {
    role: "member",
    joinedAt: serverTimestamp()
  });
  batch.update(profileRef, {
    groupId,
    updatedAt: serverTimestamp()
  });
  await batch.commit();
  return groupId;
}

export async function getGroup(groupId) {
  const snapshot = await getDoc(doc(db, "groups", groupId));
  if (!snapshot.exists()) throw new Error("Diese Gruppe existiert nicht mehr.");
  return { id: snapshot.id, ...snapshot.data() };
}

export async function getGroupMembers(groupId) {
  const profiles = await getDocs(query(collection(db, "users"), where("groupId", "==", groupId)));
  return profiles.docs.map((profile) => ({
    uid: profile.id,
    ...profile.data()
  }));
}

export async function getActiveInvites(groupId) {
  const snapshot = await getDocs(query(
    collection(db, "groupInvites"),
    where("groupId", "==", groupId),
    where("active", "==", true),
    orderBy("createdAt", "desc")
  ));
  return snapshot.docs.map((invite) => ({ code: invite.id, ...invite.data() }));
}

export async function renameGroup(groupId, name) {
  await updateDoc(doc(db, "groups", groupId), {
    name,
    updatedAt: serverTimestamp()
  });
}

export async function rotateInvite(groupId, uid) {
  const oldInvites = await getActiveInvites(groupId);
  const newCode = createInviteCode();
  const batch = writeBatch(db);
  for (const invite of oldInvites) {
    batch.update(doc(db, "groupInvites", invite.code), {
      active: false,
      updatedAt: serverTimestamp()
    });
  }
  batch.set(doc(db, "groupInvites", newCode), {
    groupId,
    active: true,
    createdBy: uid,
    createdAt: serverTimestamp()
  });
  await batch.commit();
  return newCode;
}

export async function removeMember(groupId, memberUid) {
  const batch = writeBatch(db);
  batch.delete(doc(db, "groups", groupId, "members", memberUid));
  batch.update(doc(db, "users", memberUid), {
    groupId: null,
    updatedAt: serverTimestamp()
  });
  await batch.commit();
}

export async function leaveGroup(groupId, uid) {
  const membershipSnapshot = await getDoc(doc(db, "groups", groupId, "members", uid));
  if (!membershipSnapshot.exists()) throw new Error("Du bist kein Mitglied dieser Gruppe.");
  if (membershipSnapshot.data().role === "admin") {
    throw new Error("Der Gruppenersteller kann seine Gruppe in dieser Version nicht verlassen.");
  }
  const batch = writeBatch(db);
  batch.delete(doc(db, "groups", groupId, "members", uid));
  batch.update(doc(db, "users", uid), {
    groupId: null,
    updatedAt: serverTimestamp()
  });
  batch.delete(doc(db, "users", uid, "joinAttempts", groupId));
  await batch.commit();
}

export async function deleteGroup(groupId, uid) {
  const membershipSnapshot = await getDoc(doc(db, "groups", groupId, "members", uid));
  if (!membershipSnapshot.exists() || membershipSnapshot.data().role !== "admin") {
    throw new Error("Nur der Gruppenadmin kann die Gruppe löschen.");
  }

  const [invites, memberProfiles] = await Promise.all([
    getDocs(query(collection(db, "groupInvites"), where("groupId", "==", groupId))),
    getDocs(query(collection(db, "users"), where("groupId", "==", groupId)))
  ]);

  // Die Regeln begrenzen die Dokumentzugriffe pro Batch, daher in kleinen Paketen löschen.
  for (let index = 0; index < invites.docs.length; index += DELETE_BATCH_SIZE) {
    const batch = writeBatch(db);
    invites.docs.slice(index, index + DELETE_BATCH_SIZE).forEach((invite) => batch.delete(invite.ref));
    await batch.commit();
  }

  const otherMembers = memberProfiles.docs.filter((profile) => profile.id !== uid);
  for (let index = 0; index < otherMembers.length; index += MEMBER_DELETE_BATCH_SIZE) {
    const batch = writeBatch(db);
    for (const profile of otherMembers.slice(index, index + MEMBER_DELETE_BATCH_SIZE)) {
      batch.delete(doc(db, "groups", groupId, "members", profile.id));
      batch.update(profile.ref, { groupId: null, updatedAt: serverTimestamp() });
    }
    await batch.commit();
  }

  const finalBatch = writeBatch(db);
  finalBatch.delete(doc(db, "groups", groupId, "members", uid));
  finalBatch.update(doc(db, "users", uid), { groupId: null, updatedAt: serverTimestamp() });
  finalBatch.delete(doc(db, "groups", groupId));
  await finalBatch.commit();
}

export function profileRefFor(uid) {
  return doc(db, "users", uid);
}
