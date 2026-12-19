# Alive Quiz Arena — Firebase-connected starter

This is an initial mobile-first dark-mode starter, not the finished quiz or admin application.

## Student login mapping
The login form converts a Student ID to `studentid@students.alivequizarena.com` (lowercase) for Firebase Email/Password authentication.

## Provisioning students
A trusted administrator/backend must:
1. Create the Firebase Authentication Email/Password user with the synthetic email and temporary password.
2. Create a Firestore document in `students` with document ID equal to that user's Firebase Auth UID.
3. Add fields: `firstName` (string), `class` (`10`, `11`, or `12` as a string), `active` (boolean true).

The included Firestore rules allow a signed-in student to read only their own profile and deny client writes. Student provisioning and teacher/admin functions require a trusted backend using Firebase Admin SDK. Never place service-account credentials in this web app or relax rules for public writes.
