# Alive Quiz Arena — self-registration starter

Students can create their own account with a unique Student ID, name, class (10/11/12), and password. The Student ID is mapped to a synthetic Firebase Auth email; Firebase Auth enforces uniqueness. Passwords are handled by Firebase Authentication and are not stored in Firestore.

## Required Firebase update
Publish the contents of `firestore.rules` in Firebase Console → Firestore Database → Rules. These rules allow each authenticated student to create exactly their own profile once and read only their own profile. Students cannot update or delete profiles or access other collections.

This is an initial self-registration/login build. Add rate limiting, abuse prevention/App Check, and a trusted admin support workflow before broad public launch.
