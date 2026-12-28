//! Check for updates against GitHub Releases (HTTPS only, zero extra crates) and apply updates
//! via Homebrew when installed as a cask, or open the release page for manual DMG installs.

use serde::Deserialize;
use std::path::Path;

pub const CURRENT_VERSION: &str = env!("CARGO_PKG_VERSION");
const LATEST_RELEASE_API: &str = "https://api.github.com/repos/rodanr/PocketRemote/releases/latest";
const RELEASES_PAGE: &str = "https://github.com/rodanr/PocketRemote/releases/latest";

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ReleaseInfo {
    pub version: String,
    pub html_url: String,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum CheckOutcome {
    UpToDate,
    Available(ReleaseInfo),
    Failed(String),
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ApplyOutcome {
    /// Updated via Homebrew; app should relaunch.
    Relaunch,
    /// Opened the release download page in the browser.
    OpenedBrowser,
    Failed(String),
}

#[derive(Deserialize)]
struct GhRelease {
    tag_name: String,
    html_url: String,
}

/// Parse `"v1.2.3"` or `"1.2.3"` into `(major, minor, patch)`. Rejects pre-releases or garbage.
pub fn parse_semver(raw: &str) -> Option<(u64, u64, u64)> {
    let s = raw.trim().strip_prefix('v').unwrap_or(raw.trim());
    let mut parts = s.split('.');
    let major = parts.next()?.parse().ok()?;
    let minor = parts.next()?.parse().ok()?;
    let patch = parts.next()?.parse().ok()?;
    if parts.next().is_some() {
        return None;
    }
    Some((major, minor, patch))
}

pub fn is_newer(latest: &str, current: &str) -> bool {
    match (parse_semver(latest), parse_semver(current)) {
        (Some(l), Some(c)) => l > c,
        _ => false,
    }
}

fn parse_release_json(body: &str, current: &str) -> CheckOutcome {
    let Ok(rel) = serde_json::from_str::<GhRelease>(body) else {
        return CheckOutcome::Failed("Could not read release info.".into());
    };
    let clean_ver = rel
        .tag_name
        .trim()
        .strip_prefix('v')
        .unwrap_or(rel.tag_name.trim())
        .to_owned();
    if !rel
        .html_url
        .starts_with("https://github.com/rodanr/PocketRemote/")
    {
        return CheckOutcome::Failed("Unexpected release URL.".into());
    }
    if is_newer(&clean_ver, current) {
        CheckOutcome::Available(ReleaseInfo {
            version: clean_ver,
            html_url: rel.html_url,
        })
    } else {
        CheckOutcome::UpToDate
    }
}

/// Query GitHub Releases over HTTPS using the system `curl` binary. Runs on a blocking thread.
pub async fn check() -> CheckOutcome {
    tokio::task::spawn_blocking(|| check_blocking(CURRENT_VERSION))
        .await
        .unwrap_or_else(|_| CheckOutcome::Failed("Update check cancelled.".into()))
}

fn check_blocking(current: &str) -> CheckOutcome {
    let out = std::process::Command::new("/usr/bin/curl")
        .args([
            "-fsSL",
            "--max-time",
            "8",
            "-H",
            "Accept: application/vnd.github+json",
            "-H",
            "User-Agent: PocketRemote",
            LATEST_RELEASE_API,
        ])
        .output();
    match out {
        Ok(o) if o.status.success() => {
            let body = String::from_utf8_lossy(&o.stdout);
            parse_release_json(&body, current)
        }
        _ => CheckOutcome::Failed("Could not reach GitHub. Check your internet connection.".into()),
    }
}

/// Locate the `brew` binary if PocketRemote was installed via the Homebrew cask.
pub fn homebrew_bin() -> Option<&'static str> {
    if Path::new("/opt/homebrew/Caskroom/pocketremote").exists()
        && Path::new("/opt/homebrew/bin/brew").exists()
    {
        return Some("/opt/homebrew/bin/brew");
    }
    if Path::new("/usr/local/Caskroom/pocketremote").exists()
        && Path::new("/usr/local/bin/brew").exists()
    {
        return Some("/usr/local/bin/brew");
    }
    None
}

/// Apply an update: upgrade via Homebrew when installed as a cask, otherwise open the release page.
pub async fn apply(info: ReleaseInfo) -> ApplyOutcome {
    tokio::task::spawn_blocking(move || {
        if let Some(brew) = homebrew_bin() {
            let status = std::process::Command::new(brew)
                .args(["upgrade", "--cask", "rodanr/tap/pocketremote"])
                .env("HOMEBREW_NO_AUTO_UPDATE", "0")
                .status();
            if status.is_ok_and(|s| s.success()) {
                return ApplyOutcome::Relaunch;
            }
            // Fall back to opening the browser if Homebrew failed (e.g. needs manual intervention).
        }
        let url = if info
            .html_url
            .starts_with("https://github.com/rodanr/PocketRemote/")
        {
            info.html_url
        } else {
            RELEASES_PAGE.to_owned()
        };
        let opened = std::process::Command::new("open").arg(&url).status();
        if opened.is_ok_and(|s| s.success()) {
            ApplyOutcome::OpenedBrowser
        } else {
            ApplyOutcome::Failed("Could not open the release page.".into())
        }
    })
    .await
    .unwrap_or_else(|_| ApplyOutcome::Failed("Update cancelled.".into()))
}

/// Relaunch the installed macOS app bundle after a Homebrew upgrade.
pub fn relaunch_installed() {
    let _ = std::process::Command::new("/bin/sh")
        .args(["-c", "sleep 1 && open -a /Applications/PocketRemote.app"])
        .spawn();
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn semver_parsing_and_comparison() {
        assert_eq!(parse_semver("v1.2.3"), Some((1, 2, 3)));
        assert_eq!(parse_semver("1.10.0"), Some((1, 10, 0)));
        assert_eq!(parse_semver("v1.2.3-beta.1"), None);
        assert_eq!(parse_semver("invalid"), None);
        assert!(is_newer("1.1.2", "1.1.1"));
        assert!(is_newer("1.2.0", "1.1.9"));
        assert!(is_newer("2.0.0", "1.9.9"));
        assert!(!is_newer("1.1.1", "1.1.1"));
        assert!(!is_newer("1.0.5", "1.1.1"));
    }

    #[test]
    fn release_json_parsing_detects_newer_and_rejects_foreign_urls() {
        let json = r#"{"tag_name":"v1.2.0","html_url":"https://github.com/rodanr/PocketRemote/releases/tag/v1.2.0"}"#;
        assert_eq!(
            parse_release_json(json, "1.1.1"),
            CheckOutcome::Available(ReleaseInfo {
                version: "1.2.0".into(),
                html_url: "https://github.com/rodanr/PocketRemote/releases/tag/v1.2.0".into(),
            })
        );
        assert_eq!(parse_release_json(json, "1.2.0"), CheckOutcome::UpToDate);
        let evil = r#"{"tag_name":"v9.9.9","html_url":"https://evil.example/payload.dmg"}"#;
        assert!(matches!(
            parse_release_json(evil, "1.1.1"),
            CheckOutcome::Failed(_)
        ));
    }
}
