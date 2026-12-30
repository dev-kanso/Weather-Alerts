# Browser compatibility
**No real device or push service was tested.** Based on published platform behavior; verify before launch.

| Platform | Expected | Limits |
|---|---|---|
| Android: Chrome, Edge, Firefox, Samsung Internet | Works in the browser | Battery savers and notification settings can delay or hide messages |
| iOS / iPadOS 16.4+ | Only as a **Home Screen web app** | Share, Add to Home Screen, open the icon (keep "Open as Web App" on where shown), tap Turn on alerts, allow. Set up inside that app: its storage is separate from Safari. Focus modes can silence it |
| iOS below 16.4, or an ordinary Safari tab | Not supported | |
| Desktop: Chrome, Edge, Firefox | Works | The browser may need to be running; OS focus modes apply |
| macOS Safari 16+ | Works on macOS 13+ | |
| Private or incognito windows, in-app browsers | Do not rely on them | |

A denied permission must be changed in browser or system settings. Delivery is never guaranteed.

Source for iOS: https://webkit.org/?p=13878
