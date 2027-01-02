# Desktop: test by hand on Windows 11

GitHub walks these steps with the real program (`apps/desktop/test/journey.mjs`), but cannot see a notification, the tray or sleep. Use a PC where Smart App Control is off already; do not turn it off for this.

You need the website at a public https address, and an installer built for that address.

1. **Install.** Compare `Get-FileHash <file>` with `SHA256SUMS.txt`, then open the installer. Windows warns that the publisher is unknown. Expect a small widget with no frame, behind other windows, and no button for it in the taskbar.
2. **Pair.** Website: Settings, **Connect a computer**. Type the code in the widget. Nothing shows until you say yes on the website. Expect your pins.
3. **Look.** Move the widget by its top bar, try the three sizes, both themes and the lock. Press a private note: it was covered, now it shows.
4. **Main window.** Press **Open**, sign in with the code from the email, then close the window. Expect the widget to stay.
5. **Restart with no internet.** Tick **Start when I sign in**. Pin a note and set a reminder for ten minutes from now. Wait for "Updated just now", turn the internet off and restart. Expect the widget, its pins and "Offline".
6. **Reminder.** Expect a notification at the set time. Press **Done** in the widget.
7. **Missed reminder.** Set one for five minutes from now, let it sync, and let the PC sleep past it. Expect one notification after waking, and no second one.
8. **Write offline.** Press Ctrl+Alt+K, write a thought, press Enter. Expect "Waits to be sent".
9. **Reconnect.** Turn the internet on. Within about a minute, expect the note on the website, once.
10. **Show desktop.** Press Win+D, then Ctrl+Alt+M. Expect the widget back.
11. **Revoke.** Website: Settings, **Disconnect**. Within about a minute, expect the setup screen and no notes.
12. **Quit** in the tray. Expect the widget to go.

Write the date, the Windows version and each result in `PROGRESS.md`.
