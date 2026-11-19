# Sending Pizzeria Pool to the App Store

Everything in the project is ready. These are the steps only you can do, because they need your Apple account.

## 1. Join the Apple Developer Program (once)
1. Go to **developer.apple.com/programs** and tap **Enroll**.
2. Sign in with your Apple ID, choose **Individual** (or **Organization** if the app should show your company name), and pay **US$99 / year**.
3. Approval usually takes a few hours to 2 days.

## 2. Install Xcode (once)
1. Open the **App Store** app on your Mac, search **Xcode**, install it (large download).
2. Open Xcode once and let it finish installing its extra parts (accept the licence, tick **iOS**).
3. In Terminal, run:
   ```bash
   sudo xcode-select -s /Applications/Xcode.app
   ```
4. In Xcode → **Settings → Accounts**, tap **+** and sign in with the Apple ID you used in step 1.

## 3. Open the app in Xcode
In Terminal:
```bash
cd ~/Desktop/alaa/pizzeria-pool && npm run ios
```
This builds the game, copies it into the iPhone project and opens Xcode.

In Xcode:
1. Click **App** in the left list → **Signing & Capabilities** tab.
2. Tick **Automatically manage signing** and choose your **Team** (your name).
3. Bundle Identifier: `com.pizzeriapool.game`. If Xcode says it's taken, change it (e.g. `com.yourname.pizzeriapool`) and also change `appId` in `capacitor.config.ts` to match.
4. At the top, pick an iPhone simulator (e.g. **iPhone 16**) and press **▶ Play** to try the app. (Or ask Claude to run it in the simulator for you.)

## 4. Create the app in App Store Connect
1. Go to **appstoreconnect.apple.com → Apps → + → New App**.
2. Platform **iOS**, Name **Pizzeria Pool**, language **English**, Bundle ID: the one from step 3, SKU `pizzeria-pool-1`.
3. Fill in the listing from **`app-store/listing.md`** (description, keywords, URLs, category, age rating, privacy "Data Not Collected").
4. Upload the five images from **`app-store/screenshots/`** under **iPhone 6.7" / 6.9" Display**.

## 5. Upload the app
1. In Xcode, set the run target at the top to **Any iOS Device (arm64)**.
2. Menu **Product → Archive**. Wait for it to finish; the Organizer window opens.
3. Click **Distribute App → App Store Connect → Upload** and follow the prompts.
4. After 10–30 minutes the build appears in App Store Connect under your app → **TestFlight** (you can install it on your own iPhone from there with the TestFlight app first).

## 6. Submit for review
1. In App Store Connect → your app → the version page, under **Build** choose the build you uploaded.
2. Paste the **Notes for the App Review team** from `listing.md`.
3. Click **Add for Review → Submit**. Review usually takes 1–3 days.

## Before you submit: checklist
- [ ] Your real email in `public/privacy.html` and `public/support.html` (search `[YOUR EMAIL]`), then publish the website again: `vercel --prod`
- [ ] Copyright line in App Store Connect (your name or company)
- [ ] Tried the app in the simulator or on your iPhone via TestFlight

## Updating the app later
1. Change the game, then run `npm run ios`.
2. In Xcode, raise the **Version** (e.g. 1.0 → 1.1) on the **General** tab.
3. **Product → Archive → Distribute App** again, then submit the new version in App Store Connect.
