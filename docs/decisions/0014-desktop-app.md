# 0014: The desktop app

**Decided:** 2027-01-02, for Phase 5.

- **Tauri 2, two windows.** `widget` is made of files inside the app and may call nine commands of ours. `main` shows the website and may call none. The commands are listed in `build.rs`, so a window without a capability is refused. The Windows journey tries it from the website's window.
- **Connecting.** The website shows the code, the person types it in the app, and then says yes on the website. The other order, where the app shows a code, would let a stranger talk someone into typing the stranger's code. The app makes its own key, keeps it in the system's keychain and sends only a hash.
- **The key opens three functions**: read the widget's notes, add one new note, answer a reminder. It cannot read the collection, change a note or open a table.
- **The network is used from Rust only.** The widget's page has no network access, so text in a note cannot send anything out.
- **Private notes** come to the widget marked and stay covered until pressed. Notifications about them say only "You have a reminder". The copy on disk is not encrypted; the download and privacy pages say so.
- **Reminders** ring from a thread that looks at the clock at least every 20 s, because a timer set before sleep fires late. The server sends up to ten coming times for 30 days, so repeating reminders ring offline. What rang is written to disk first.
- **A code in the sign-in email.** The link opens in the person's browser, so it could never sign in the app's window. The code can. It also helps on a second device.
- **Signing.** Unsigned for now. Microsoft's Store signs apps for free with an individual account, and Tauri apps can be packed for it, but that needs the owner's own account and a hosted site. SignPath is free for open source, but needs a licence and a first release. Windows with Smart App Control blocks unsigned apps, as on the development PC. We never ask people to turn it off.
- **Tests.** The logic has no clock and no network, and is tested in Rust. The screens are tested in a browser. The whole gate runs with the real program on GitHub's Windows machine, against a small server that plays ours, because our database cannot run there.

**Not done:** the brief in the widget (Phase 6 makes it), and encryption of the copy.
