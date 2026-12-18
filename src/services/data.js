import {
  collection,
  doc,
  getDoc,
  getDocs,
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

export async function updateAchievedSkills(uid, skillIds) {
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

export function profileRefFor(uid) {
  return doc(db, "users", uid);
}
