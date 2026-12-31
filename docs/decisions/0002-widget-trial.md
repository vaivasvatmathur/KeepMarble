# 0002: Tauri widget on Windows 11

**Status: built, not yet run.** `trials/widget` compiles for Windows (cross-compiled in a container, 16 MB). On the development PC, Windows Smart App Control refused to start it: "An Application Control policy has blocked this file". We did not work around that.

**Next check.** `.github/workflows/widget-trial.yml` builds and runs it on a GitHub Windows runner. `run.ps1` closes the main window and reports whether the widget is still visible and whether the remote page was refused native calls. Runners use Windows Server, so a Windows 11 PC without Smart App Control is still needed for the look of transparency and always-on-bottom.

**Learned from the docs.** A command registered in Rust is callable from every window by default, including one that loads a remote site. Commands must be listed in `build.rs` through `AppManifest::commands`, then granted per window in a capability file. The main window gets no capability.

**Product risk.** With Smart App Control on, an unsigned app cannot run, and Windows offers no override. Signing certificates cost money. Options to check in Phase 5, all free: Microsoft Store packaging, or a signing programme for open-source projects.

**Fallback.** The installable web app with Web Push covers reminders for people who cannot run the desktop app. The download page must say this plainly.
