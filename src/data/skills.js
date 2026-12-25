export const SKILLS = [
  { id: "push-ups", name: "Push-ups", category: "Anfänger", weight: 1, icon: "↗", description: "Kontrollierte Liegestütze mit stabilem Rumpf." },
  { id: "pull-ups", name: "Pull-ups", category: "Anfänger", weight: 1, icon: "⌁", description: "Saubere Klimmzüge aus dem aktiven Hang." },
  { id: "dips", name: "Dips", category: "Anfänger", weight: 1, icon: "⇵", description: "Stabile Dips mit kontrollierter Tiefe." },
  { id: "plank", name: "Plank", category: "Anfänger", weight: 1, icon: "▰", description: "Spannung im ganzen Körper halten." },
  { id: "l-sit", name: "L-Sit", category: "Anfänger", weight: 1, icon: "⊓", description: "Beine gestreckt im Stütz anheben." },
  { id: "frogstand", name: "Frogstand", category: "Anfänger", weight: 1, icon: "◔", description: "Balancierter Handstütz mit aufgesetzten Knien an den Oberarmen." },
  { id: "muscle-up", name: "Muscle-up", category: "Fortgeschritten", weight: 3, icon: "↟", description: "Dynamischer Zug mit sicherem Übergang in den Stütz." },
  { id: "handstand", name: "Handstand", category: "Fortgeschritten", weight: 3, icon: "♟", description: "Freier Handstand mit kontrollierter Linie." },
  { id: "handstand-push-up", name: "Handstand Push-up", category: "Fortgeschritten", weight: 3, icon: "⇡", description: "Kraftvolle Wiederholung im Handstand." },
  { id: "l-sit-to-handstand", name: "L-Sit to Handstand", category: "Fortgeschritten", weight: 3, icon: "↥", description: "Kontrollierter Press vom L-Sit in den Handstand ohne Schwung." },
  { id: "front-lever", name: "Front Lever", category: "Fortgeschritten", weight: 3, icon: "⟶", description: "Horizontaler Hang mit gestrecktem Körper." },
  { id: "back-lever", name: "Back Lever", category: "Fortgeschritten", weight: 3, icon: "⟵", description: "Kontrollierte horizontale Position unter der Stange." },
  { id: "elbow-lever", name: "Elbow Lever", category: "Fortgeschritten", weight: 3, icon: "⟷", description: "Vorgebeugter Lever auf den Ellbogen mit stabiler Körperspannung." },
  { id: "planche", name: "Planche", category: "Experte", weight: 5, icon: "◇", description: "Freier horizontaler Stütz mit gestreckten Armen." },
  { id: "90-degree", name: "90 Degree", category: "Experte", weight: 5, icon: "∟", description: "Kontrollierter 90-Degree-Press mit sauberem Richtungswechsel." },
  { id: "full-front-lever", name: "Full Front Lever", category: "Experte", weight: 5, icon: "⟹", description: "Voll gestreckter Front Lever ohne Abknicken." },
  { id: "human-flag", name: "Human Flag", category: "Experte", weight: 5, icon: "⚑", description: "Seitlicher, freier Halt an einer vertikalen Stange." },
  { id: "victorian", name: "Victorian", category: "Experte", weight: 5, icon: "▽", description: "Anspruchsvoller horizontaler Zugstütz an den Ringen." },
  { id: "maltese", name: "Maltese", category: "Experte", weight: 5, icon: "✳", description: "Tiefe horizontale Ringposition mit gestreckten Armen." }
];

export const SKILL_IDS = SKILLS.map(({ id }) => id);
export const SKILL_BY_ID = new Map(SKILLS.map((skill) => [skill.id, skill]));
export const SKILL_CATEGORIES = ["Anfänger", "Fortgeschritten", "Experte"];
