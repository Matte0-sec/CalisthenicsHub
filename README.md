# Calisthenics Hub

Responsive Gruppenplattform für Calisthenics mit Firebase Authentication, Cloud Firestore und Cloud Storage.

## Voraussetzungen

- Node.js 24.12 oder neuer und npm
- Ein Firebase-Projekt
- Firebase CLI für Emulatoren und Deployment
- JDK 25 oder neuer für die Firebase Emulator Suite
- Für echte Profilbild-Uploads: ein Firebase-Projekt im Blaze-Tarif mit verknüpftem Cloud-Billing-Konto. Die kostenlose Nutzung kann gelten, ist aber keine Kostengarantie.

## Firebase einrichten

1. Erstelle ein Firebase-Projekt und registriere darin eine Web-App.
2. Aktiviere unter **Authentication → Sign-in method** die Anmeldung **E-Mail/Passwort**.
3. Erstelle eine Cloud-Firestore-Datenbank.
4. Aktiviere Cloud Storage. Firebase Storage benötigt aktuell Blaze/Billing; ohne Storage funktionieren die übrigen Funktionen, aber Profilbild-Uploads nicht.
5. Kopiere `.env.example` nach `.env.local` und trage die Firebase-Web-App-Werte ein:

   ```dotenv
   VITE_FIREBASE_API_KEY=...
   VITE_FIREBASE_AUTH_DOMAIN=dein-projekt.firebaseapp.com
   VITE_FIREBASE_PROJECT_ID=dein-projekt
   VITE_FIREBASE_STORAGE_BUCKET=dein-projekt.firebasestorage.app
   VITE_FIREBASE_MESSAGING_SENDER_ID=...
   VITE_FIREBASE_APP_ID=...
   ```

   Die Web-Konfiguration ist im Browser sichtbar und kein Admin-Schlüssel. Niemals Service-Account-Schlüssel oder private Admin-Zugangsdaten in den Frontend-Code eintragen.
6. Veröffentliche `firestore.rules`, `storage.rules` und die Indizes:

   ```powershell
   npx firebase-tools login
   npx firebase-tools use --add
   npx firebase-tools deploy --only firestore:rules,firestore:indexes,storage
   ```

7. Begrenze in Firebase Authentication die autorisierten Domains auf die tatsächlich genutzten Domains. Richte im Cloud-Billing-Konto Budgetwarnungen ein; ein Budget ist keine harte Ausgabengrenze.

## Lokal starten

```powershell
npm install
npm run dev
```

## Veröffentlichen mit Firebase Hosting

Richte zuerst das Firebase-Projekt und die Web-App wie oben beschrieben ein und fülle `.env.local` mit den Web-App-Werten aus. Melde dich anschließend an und wähle dein Firebase-Projekt:

```powershell
npx firebase-tools login
npx firebase-tools use --add
```

Veröffentliche Regeln, Indizes und Storage einmalig und deploye danach die App:

```powershell
npx firebase-tools deploy --only firestore:rules,firestore:indexes,storage
npm run deploy
```

`npm run deploy` prüft die Firebase-Konfiguration, erstellt den Produktionsbuild und veröffentlicht `dist` auf Firebase Hosting. Füge anschließend die verwendete Hosting-Domain unter **Authentication → Settings → Authorized domains** hinzu.

## Tests und Emulatoren

Die Levelberechnung läuft ohne Firebase:

```powershell
npm test
npm run build
```

Die Firestore- und Storage-Regeln lassen sich mit Emulatoren testen. JDK 25 oder neuer muss verfügbar sein:

```powershell
npm run test:rules
```

Für den Emulatorbetrieb mit der App `.env.local` um `VITE_USE_EMULATORS=true` ergänzen und Firebase Emulatoren in einem zweiten Terminal starten:

```powershell
npx firebase-tools emulators:start --only auth,firestore,storage
```

## Datenmodell und Berechtigungen

- `users/{uid}`: Benutzername, Avatar-Pfad, Gruppen-ID und selbst ausgewählte Skill-IDs.
- `groups/{groupId}`: Gruppenname und unveränderliche Eigentümer-ID.
- `groups/{groupId}/members/{uid}`: Mitgliedschaft und Rolle.
- `groupInvites/{code}`: nicht auflistbare Einladungscodes; nur Gruppenadmins dürfen Codes verwalten.
- `users/{uid}/joinAttempts/{groupId}`: privater, durch Security Rules geprüfter Beitrittsnachweis.
- `users/{uid}/weeklyPlans/active`: optionaler Wochenplan-Override mit 7 Tagen; jede Übung enthält Name, Wiederholungen und optional `imageUrl` (http/https).
- `avatars/{uid}/{fileName}` in Storage: nur vom Eigentümer beschreibbar; Lesen nur für den Eigentümer und Mitglieder derselben Gruppe.

Level und Rangliste werden aus den Skill-IDs mit einer gemeinsamen gewichteten Berechnung abgeleitet. Skills sind Selbstauskünfte und werden nicht automatisch freigeschaltet oder unabhängig verifiziert.
