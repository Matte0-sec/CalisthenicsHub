import { readFile } from "node:fs/promises";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment
} from "@firebase/rules-unit-testing";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch
} from "firebase/firestore";
import { getBytes, ref, uploadBytes } from "firebase/storage";

const projectId = "demo-calisthenics-hub";
const ownerUid = "owner-user";
const memberUid = "member-user";
const otherUid = "outside-user";
const groupId = "training-group";
const validCode = "ABCD2345EFGH";
let testEnv;

function sampleWeeklyDays() {
  return [
    { day: "Montag", focus: "Push", exercises: [{ name: "Push-ups", volume: "4x10" }] },
    { day: "Dienstag", focus: "Pull", exercises: [{ name: "Pull-ups", volume: "4x6" }] },
    { day: "Mittwoch", focus: "Recovery", exercises: [{ name: "Mobility", volume: "20 Min" }] },
    { day: "Donnerstag", focus: "Legs", exercises: [{ name: "Squats", volume: "4x12" }] },
    { day: "Freitag", focus: "Skill", exercises: [{ name: "Handstand", volume: "15 Min" }] },
    { day: "Samstag", focus: "Conditioning", exercises: [{ name: "Burpees", volume: "4x12" }] },
    { day: "Sonntag", focus: "Rest", exercises: [{ name: "Walk", volume: "30 Min" }] }
  ];
}

function sampleChatMessage(senderUid, senderName) {
  return {
    senderUid,
    senderName,
    text: "Starkes Training heute!",
    createdAt: serverTimestamp()
  };
}

function sampleCalendarEvent(ownerUidValue, ownerName, date, type = "training", note = "Treffpunkt 18:00") {
  return {
    ownerUid: ownerUidValue,
    ownerName,
    title: "Plan",
    eventDate: date,
    type,
    note,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  };
}

async function createGroup() {
  const db = testEnv.authenticatedContext(ownerUid).firestore();
  const batch = writeBatch(db);
  batch.set(doc(db, "groups", groupId), {
    name: "Park Athletes",
    ownerUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  });
  batch.set(doc(db, "groups", groupId, "members", ownerUid), {
    role: "admin",
    joinedAt: serverTimestamp()
  });
  batch.update(doc(db, "users", ownerUid), {
    groupId,
    updatedAt: serverTimestamp()
  });
  batch.set(doc(db, "groupInvites", validCode), {
    groupId,
    active: true,
    createdBy: ownerUid,
    createdAt: serverTimestamp()
  });
  await assertSucceeds(batch.commit());
}

async function joinWithCode(uid, code) {
  const db = testEnv.authenticatedContext(uid).firestore();
  const batch = writeBatch(db);
  batch.set(doc(db, "users", uid, "joinAttempts", groupId), {
    inviteCode: code,
    groupId
  });
  batch.set(doc(db, "groups", groupId, "members", uid), {
    role: "member",
    joinedAt: serverTimestamp()
  });
  batch.update(doc(db, "users", uid), {
    groupId,
    updatedAt: serverTimestamp()
  });
  return batch.commit();
}

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId,
    firestore: { rules: await readFile(new URL("../firestore.rules", import.meta.url), "utf8") },
    storage: { rules: await readFile(new URL("../storage.rules", import.meta.url), "utf8") }
  });
});

beforeEach(async () => {
  await testEnv.clearFirestore();
  await testEnv.clearStorage();
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, "users", ownerUid), {
      displayName: "Owner",
      avatarPath: null,
      groupId: null,
      achievedSkillIds: [],
      lastAchievedSkillId: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      skillUpdatedAt: new Date()
    });
    await setDoc(doc(db, "users", memberUid), {
      displayName: "Member",
      avatarPath: null,
      groupId: null,
      achievedSkillIds: [],
      lastAchievedSkillId: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      skillUpdatedAt: new Date()
    });
    await setDoc(doc(db, "users", otherUid), {
      displayName: "Outside",
      avatarPath: null,
      groupId: null,
      achievedSkillIds: [],
      lastAchievedSkillId: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      skillUpdatedAt: new Date()
    });
  });
  await createGroup();
});

afterAll(async () => {
  await testEnv.cleanup();
});

describe("Firestore access rules", () => {
  it("allows a member to join with a valid code and rejects an invalid code", async () => {
    await assertSucceeds(joinWithCode(memberUid, validCode));

    await assertFails(joinWithCode(otherUid, "ZZZZZZZZZZZZ"));
  });

  it("keeps group data isolated and prevents members from changing admin-only group details", async () => {
    await joinWithCode(memberUid, validCode);

    const memberDb = testEnv.authenticatedContext(memberUid).firestore();
    await assertSucceeds(getDoc(doc(memberDb, "groups", groupId)));
    await assertSucceeds(getDocs(query(collection(memberDb, "users"), where("groupId", "==", groupId))));
    await assertFails(updateDoc(doc(memberDb, "groups", groupId), {
      name: "Hijacked Group",
      updatedAt: serverTimestamp()
    }));

    const outsideDb = testEnv.authenticatedContext(otherUid).firestore();
    await assertFails(getDoc(doc(outsideDb, "groups", groupId)));
    await assertFails(getDocs(query(collection(outsideDb, "users"), where("groupId", "==", groupId))));
  });

  it("does not allow a member to promote themselves or remove the group owner", async () => {
    await joinWithCode(memberUid, validCode);

    const memberDb = testEnv.authenticatedContext(memberUid).firestore();
    await assertFails(updateDoc(doc(memberDb, "groups", groupId, "members", memberUid), {
      role: "admin"
    }));
    await assertFails(updateDoc(doc(memberDb, "users", memberUid), {
      groupId: "another-group",
      updatedAt: serverTimestamp()
    }));
    await assertFails(deleteDoc(doc(memberDb, "groups", groupId, "members", ownerUid)));
    await assertFails(getDocs(collection(memberDb, "groupInvites")));
  });

  it("allows admins to update skills of other members but blocks non-admin cross-user updates", async () => {
    await joinWithCode(memberUid, validCode);

    const ownerDb = testEnv.authenticatedContext(ownerUid).firestore();
    await assertSucceeds(updateDoc(doc(ownerDb, "users", memberUid), {
      achievedSkillIds: ["push-ups", "frogstand", "handstand"],
      lastAchievedSkillId: "handstand",
      skillUpdatedAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    }));

    const memberDb = testEnv.authenticatedContext(memberUid).firestore();
    await assertFails(updateDoc(doc(memberDb, "users", ownerUid), {
      achievedSkillIds: ["push-ups"],
      lastAchievedSkillId: "push-ups",
      skillUpdatedAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    }));
  });

  it("allows admins to manage member weekly plans and blocks non-admin cross-user writes", async () => {
    await joinWithCode(memberUid, validCode);

    const ownerDb = testEnv.authenticatedContext(ownerUid).firestore();
    await assertSucceeds(setDoc(doc(ownerDb, "users", memberUid, "weeklyPlans", "active"), {
      planId: "basis",
      days: sampleWeeklyDays(),
      updatedAt: serverTimestamp()
    }));

    await assertSucceeds(setDoc(doc(ownerDb, "users", ownerUid, "weeklyPlans", "active"), {
      planId: "basis",
      days: sampleWeeklyDays(),
      updatedAt: serverTimestamp()
    }));

    const memberDb = testEnv.authenticatedContext(memberUid).firestore();
    await assertFails(setDoc(doc(memberDb, "users", otherUid, "weeklyPlans", "active"), {
      planId: "basis",
      days: sampleWeeklyDays(),
      updatedAt: serverTimestamp()
    }));
  });

  it("allows group members to create and read chat messages while blocking outsiders", async () => {
    await joinWithCode(memberUid, validCode);

    const ownerDb = testEnv.authenticatedContext(ownerUid).firestore();
    await assertSucceeds(setDoc(doc(ownerDb, "groups", groupId, "messages", "msg-1"), sampleChatMessage(ownerUid, "Owner")));

    const memberDb = testEnv.authenticatedContext(memberUid).firestore();
    await assertSucceeds(getDoc(doc(memberDb, "groups", groupId, "messages", "msg-1")));
    await assertSucceeds(getDocs(collection(memberDb, "groups", groupId, "messages")));

    const outsiderDb = testEnv.authenticatedContext(otherUid).firestore();
    await assertFails(getDoc(doc(outsiderDb, "groups", groupId, "messages", "msg-1")));
    await assertFails(setDoc(doc(outsiderDb, "groups", groupId, "messages", "msg-2"), sampleChatMessage(otherUid, "Outside")));
  });

  it("allows members to create group calendar events and blocks outsider access", async () => {
    await joinWithCode(memberUid, validCode);

    const memberDb = testEnv.authenticatedContext(memberUid).firestore();
    await assertSucceeds(setDoc(
      doc(memberDb, "groups", groupId, "calendarEvents", "group-event"),
      sampleCalendarEvent(memberUid, "Member", "2027-01-08", "training", "Park Session")
    ));

    const ownerDb = testEnv.authenticatedContext(ownerUid).firestore();
    await assertSucceeds(getDoc(doc(ownerDb, "groups", groupId, "calendarEvents", "group-event")));

    const outsiderDb = testEnv.authenticatedContext(otherUid).firestore();
    await assertFails(getDoc(doc(outsiderDb, "groups", groupId, "calendarEvents", "group-event")));
    await assertFails(setDoc(
      doc(outsiderDb, "groups", groupId, "calendarEvents", "outside-event"),
      sampleCalendarEvent(otherUid, "Outside", "2027-01-09")
    ));
  });

  it("keeps private calendar events readable only by the owner", async () => {
    await joinWithCode(memberUid, validCode);

    const memberDb = testEnv.authenticatedContext(memberUid).firestore();
    await assertSucceeds(setDoc(
      doc(memberDb, "users", memberUid, "calendarEvents", "private-event"),
      {
        ...sampleCalendarEvent(memberUid, "Member", "2027-01-10", "skill-deadline", "Planche bis Ende Januar"),
        groupId
      }
    ));
    await assertSucceeds(getDoc(doc(memberDb, "users", memberUid, "calendarEvents", "private-event")));

    const ownerDb = testEnv.authenticatedContext(ownerUid).firestore();
    await assertFails(getDoc(doc(ownerDb, "users", memberUid, "calendarEvents", "private-event")));
  });

  it("does not allow deleting another member's group calendar event", async () => {
    await joinWithCode(memberUid, validCode);

    const ownerDb = testEnv.authenticatedContext(ownerUid).firestore();
    await assertSucceeds(setDoc(
      doc(ownerDb, "groups", groupId, "calendarEvents", "owner-event"),
      sampleCalendarEvent(ownerUid, "Owner", "2027-01-11")
    ));

    const memberDb = testEnv.authenticatedContext(memberUid).firestore();
    await assertFails(deleteDoc(doc(memberDb, "groups", groupId, "calendarEvents", "owner-event")));
  });

  it("allows an admin to remove a regular member and clears that member's group link", async () => {
    await joinWithCode(memberUid, validCode);
    const ownerDb = testEnv.authenticatedContext(ownerUid).firestore();
    const batch = writeBatch(ownerDb);
    batch.delete(doc(ownerDb, "groups", groupId, "members", memberUid));
    batch.update(doc(ownerDb, "users", memberUid), {
      groupId: null,
      updatedAt: serverTimestamp()
    });
    await assertSucceeds(batch.commit());
    const removedMemberDb = testEnv.authenticatedContext(memberUid).firestore();
    await assertFails(getDoc(doc(removedMemberDb, "groups", groupId, "members", memberUid)));
  });

  it("allows admins to rename the group", async () => {
    const ownerDb = testEnv.authenticatedContext(ownerUid).firestore();
    await assertSucceeds(updateDoc(doc(ownerDb, "groups", groupId), {
      name: "New Crew",
      updatedAt: serverTimestamp()
    }));
  });

  it("allows the admin to delete the whole group but nobody else", async () => {
    await joinWithCode(memberUid, validCode);

    const memberDb = testEnv.authenticatedContext(memberUid).firestore();
    await assertFails(deleteDoc(doc(memberDb, "groups", groupId)));
    await assertFails(deleteDoc(doc(memberDb, "groupInvites", validCode)));

    const ownerDb = testEnv.authenticatedContext(ownerUid).firestore();
    await assertFails(deleteDoc(doc(ownerDb, "groups", groupId)));

    const removeMemberBatch = writeBatch(ownerDb);
    removeMemberBatch.delete(doc(ownerDb, "groups", groupId, "members", memberUid));
    removeMemberBatch.update(doc(ownerDb, "users", memberUid), { groupId: null, updatedAt: serverTimestamp() });
    await assertSucceeds(removeMemberBatch.commit());
    await assertSucceeds(deleteDoc(doc(ownerDb, "groupInvites", validCode)));

    const finalBatch = writeBatch(ownerDb);
    finalBatch.delete(doc(ownerDb, "groups", groupId, "members", ownerUid));
    finalBatch.update(doc(ownerDb, "users", ownerUid), { groupId: null, updatedAt: serverTimestamp() });
    finalBatch.delete(doc(ownerDb, "groups", groupId));
    await assertSucceeds(finalBatch.commit());

    await testEnv.withSecurityRulesDisabled(async (context) => {
      const snapshot = await getDoc(doc(context.firestore(), "groups", groupId));
      if (snapshot.exists()) throw new Error("Die Gruppe wurde nicht gelöscht.");
    });
  });
});

describe("Storage access rules", () => {
  it("allows only the avatar owner to upload and keeps avatar reads within the group", async () => {
    await joinWithCode(memberUid, validCode);

    const ownerStorage = testEnv.authenticatedContext(ownerUid).storage();
    const memberStorage = testEnv.authenticatedContext(memberUid).storage();
    const outsiderStorage = testEnv.authenticatedContext(otherUid).storage();
    const avatarPath = `avatars/${ownerUid}/profile.jpg`;
    const avatarBytes = new Uint8Array([0xff, 0xd8, 0xff]);

    await assertSucceeds(uploadBytes(ref(ownerStorage, avatarPath), avatarBytes, { contentType: "image/jpeg" }));
    await assertSucceeds(getBytes(ref(memberStorage, avatarPath)));
    await assertFails(getBytes(ref(outsiderStorage, avatarPath)));
    await assertFails(uploadBytes(ref(memberStorage, `avatars/${ownerUid}/other.jpg`), avatarBytes, { contentType: "image/jpeg" }));
  });
});
