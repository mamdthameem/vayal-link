# VAYAL LINK

Village-level agricultural resource coordination app (exhibition prototype). Farmers find machinery, labour, transport, drying, storage and processing; pool bookings with nearby farmers; get urgent Crop Rescue help; and trade crop residues in VAYAL LOOP.

All data is stored on the device (offline demo) with sample data for one pilot block. Demo login OTP: **1234**, or tap any demo account. Profile → "Reset demo data" restores the sample data.

## Run in a browser
```
npm install
npm run dev
```

## Build the Android APK
Every push to `main` builds `VAYAL-LINK.apk` in GitHub Actions (Actions tab → latest run → Artifacts).
Locally: `npm run build && npx cap sync android`, then open `android/` in Android Studio.

## Code map
- `src/lib/store.js` – on-device data store and all actions (swap for a real backend later)
- `src/lib/matching.js` – rule-based matching engine (services, pooling, residues)
- `src/lib/seed.js` – sample villages, users, listings
- `src/lib/dict.js` – English / Tamil text
- `src/screens/` – one file per module
