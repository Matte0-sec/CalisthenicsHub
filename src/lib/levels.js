import { SKILL_BY_ID } from "../data/skills.js";

export const LEVELS = [
  { level: 1, name: "Beginner", badge: "Sprout", color: "#b1bdc0", threshold: 0, description: "Der erste Schritt auf deinem Calisthenics-Weg." },
  { level: 2, name: "Rookie", badge: "Spark", color: "#b6f36b", threshold: 3, description: "Eine starke Basis nimmt Form an." },
  { level: 3, name: "Intermediate", badge: "Pulse", color: "#5fe1bf", threshold: 7, description: "Du verbindest Kraft mit Kontrolle." },
  { level: 4, name: "Advanced", badge: "Vortex", color: "#60b9ff", threshold: 13, description: "Anspruchsvolle Skills werden zu deiner Routine." },
  { level: 5, name: "Expert", badge: "Nova", color: "#a58bff", threshold: 21, description: "Deine Technik und Kraft stechen heraus." },
  { level: 6, name: "Elite", badge: "Apex", color: "#ffbd69", threshold: 30, description: "Du gehörst zu den stärksten Athletinnen und Athleten." },
  { level: 7, name: "Calisthenics Master", badge: "Crown", color: "#ff718b", threshold: 40, description: "Außergewöhnliche Kontrolle auf höchstem Niveau." }
];

export function getSkillPoints(skillIds = []) {
  const uniqueIds = new Set(skillIds);
  return [...uniqueIds].reduce((total, id) => total + (SKILL_BY_ID.get(id)?.weight ?? 0), 0);
}

export function getLevel(skillIds = []) {
  const points = getSkillPoints(skillIds);
  let currentIndex = 0;
  for (let index = 1; index < LEVELS.length; index += 1) {
    if (points >= LEVELS[index].threshold) currentIndex = index;
    else break;
  }
  const current = LEVELS[currentIndex];
  const next = LEVELS[currentIndex + 1] ?? null;
  const progress = next
    ? Math.min(100, Math.round(((points - current.threshold) / (next.threshold - current.threshold)) * 100))
    : 100;
  return { ...current, points, nextLevel: next, progress };
}
