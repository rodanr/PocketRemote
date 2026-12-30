//! PocketRemote host app: menu-bar icon plus Control Panel (PLAN.md section 5). The server, executor
//! and every security rule are the existing, tested library code; this file is only the UI around them.
//! Never shows or logs keys, tokens, typed text or decrypted payloads.
#![forbid(unsafe_code)]

mod engine;
mod login;
#[cfg(target_os = "macos")]
mod notify_mac;
mod shot;
mod tray;
mod update;

use engine::Engine;
use iced::widget::{button, column, container, qr_code, row, text};
use iced::{
    Background, Border, Color, Element, Length, Subscription, Task, Theme, alignment, time, window,
};
use pocketremote::net::NetworkId;
use pocketremote::server::ServerEvent;
use std::ops::Not;
use std::time::{Duration, Instant};
use tray::{Action, Look, Tray};

// ---- Modern Black & Modern White palettes with Electric Indigo lead accent.
// The panel follows the system light/dark setting with crisp high-contrast edges.
#[derive(Clone, Copy)]
struct Pal {
    ground: Color,
    card: Color,
    card_border: Color,
    text: Color,
    muted: Color,
    accent: Color,
    accent_hover: Color,
    accent_pressed: Color,
    accent_border: Color,
    /// Indigo used as text (code digits): tuned per mode for crisp contrast.
    accent_text: Color,
    on_accent: Color,
    ok: Color,
    danger: Color,
    btn: Color,
    btn_hover: Color,
    btn_pressed: Color,
    btn_border: Color,
    track: Color,
    divider: Color,
    pill_bg: Color,
}

const fn rgb(r: u8, g: u8, b: u8) -> Color {
    Color::from_rgb(r as f32 / 255.0, g as f32 / 255.0, b as f32 / 255.0)
}

fn pal(dark: bool) -> Pal {
    if dark {
        Pal {
            ground: rgb(0x18, 0x18, 0x1b),
            card: rgb(0x21, 0x21, 0x26),
            card_border: rgb(0x2e, 0x2e, 0x35),
            text: rgb(0xec, 0xed, 0xf0),
            muted: rgb(0x8e, 0x8e, 0x9a),
            accent: rgb(0x5b, 0x5f, 0xe8),
            accent_hover: rgb(0x68, 0x6c, 0xf0),
            accent_pressed: rgb(0x4e, 0x52, 0xd6),
            accent_border: rgb(0x5b, 0x5f, 0xe8),
            accent_text: rgb(0x94, 0x98, 0xff),
            on_accent: rgb(0xff, 0xff, 0xff),
            ok: rgb(0x30, 0xd1, 0x58),
            danger: rgb(0xff, 0x5c, 0x70),
            btn: rgb(0x2a, 0x2a, 0x31),
            btn_hover: rgb(0x32, 0x32, 0x3b),
            btn_pressed: rgb(0x3a, 0x3a, 0x44),
            btn_border: rgb(0x3a, 0x3a, 0x44),
            track: rgb(0x2c, 0x2c, 0x34),
            divider: rgb(0x2c, 0x2c, 0x33),
            pill_bg: rgb(0x24, 0x24, 0x2a),
        }
    } else {
        Pal {
            ground: rgb(0xf5, 0xf5, 0xf7),
            card: rgb(0xff, 0xff, 0xff),
            card_border: rgb(0xe5, 0xe5, 0xea),
            text: rgb(0x1d, 0x1d, 0x1f),
            muted: rgb(0x6e, 0x6e, 0x73),
            accent: rgb(0x4f, 0x46, 0xe5),
            accent_hover: rgb(0x43, 0x38, 0xca),
            accent_pressed: rgb(0x37, 0x30, 0xa3),
            accent_border: rgb(0x4f, 0x46, 0xe5),
            accent_text: rgb(0x43, 0x38, 0xca),
            on_accent: rgb(0xff, 0xff, 0xff),
            ok: rgb(0x1f, 0x9d, 0x55),
            danger: rgb(0xd9, 0x2d, 0x48),
            btn: rgb(0xff, 0xff, 0xff),
            btn_hover: rgb(0xf2, 0xf2, 0xf7),
            btn_pressed: rgb(0xe5, 0xe5, 0xea),
            btn_border: rgb(0xd1, 0xd1, 0xd6),
            track: rgb(0xe5, 0xe5, 0xea),
            divider: rgb(0xec, 0xec, 0xf0),
            pill_bg: rgb(0xeb, 0xeb, 0xf0),
        }
    }
}

/// Only one copy may run: two would fight over the port and the paired phone.
fn single_instance() -> Option<std::fs::File> {
    let dir = pocketremote::paths::config_dir()?;
    std::fs::create_dir_all(&dir).ok()?;
    let file = std::fs::File::create(dir.join("host.lock")).ok()?;
    file.try_lock().ok()?;
    Some(file)
}

/// Manrope (free, SIL Open Font License; see assets/fonts/OFL.txt), the same family as the phone app.
const MANROPE: iced::Font = iced::Font::with_name("Manrope");

fn main() -> iced::Result {
    let Some(_lock) = single_instance() else {
        eprintln!("Pocket Remote is already running. Use its menu-bar icon.");
        return Ok(());
    };
    iced::daemon(boot, update, view)
        .title(|_: &App, _| "Pocket Remote".to_string())
        .font(include_bytes!("../../../assets/fonts/Manrope_400Regular.ttf").as_slice())
        .font(include_bytes!("../../../assets/fonts/Manrope_500Medium.ttf").as_slice())
        .font(include_bytes!("../../../assets/fonts/Manrope_600SemiBold.ttf").as_slice())
        .default_font(MANROPE)
        .theme(|app: &App, _| theme(app.dark))
        .subscription(subscription)
        .run()
}

fn theme(dark: bool) -> Theme {
    let p = pal(dark);
    Theme::custom(
        "PocketRemote".to_string(),
        iced::theme::Palette {
            background: p.ground,
            text: p.text,
            primary: p.accent,
            success: p.ok,
            warning: p.accent,
            danger: p.danger,
        },
    )
}

enum Phase {
    Starting,
    NoPermission,
    Failed(String),
    Running(engine::Started),
}

struct Pairing {
    qr: qr_code::Data,
    until: Instant,
}

#[derive(Debug, Clone)]
enum UpdateState {
    Idle,
    Checking,
    UpToDate,
    Available(update::ReleaseInfo),
    Updating(String),
    Failed(String),
}

struct App {
    phase: Phase,
    tray: Option<Tray>,
    win: Option<window::Id>,
    connected: bool,
    paused: bool,
    paired: bool,
    untrusted: Option<NetworkId>,
    pairing: Option<Pairing>,
    approval: Option<String>,
    confirm_revoke: bool,
    at_login: bool,
    dark: bool,
    shots: Option<shot::Plan>,
    notice: Option<String>,
    update: UpdateState,
    update_silent: bool,
}

#[derive(Debug, Clone)]
enum Msg {
    Init,
    Tick,
    Engine(Engine),
    Opened(window::Id),
    Closed(window::Id),
    OpenPanel,
    Pair,
    CancelPair,
    Approve,
    Reject,
    Disconnect,
    Revoke,
    TogglePause,
    AllowNetwork,
    OpenAccessibility,
    ToggleLogin,
    CheckUpdate { silent: bool },
    UpdateChecked(update::CheckOutcome),
    ApplyUpdate,
    UpdateApplied(update::ApplyOutcome),
    SystemTheme(iced::theme::Mode),
    Shot(&'static str, window::Screenshot),
    Quit,
}

fn boot() -> (App, Task<Msg>) {
    let app = App {
        phase: Phase::Starting,
        tray: None,
        win: None,
        connected: false,
        paused: false,
        paired: false,
        untrusted: None,
        pairing: None,
        approval: None,
        confirm_revoke: false,
        at_login: login::enabled(),
        dark: std::env::var("POCKETREMOTE_THEME")
            .is_ok_and(|t| t == "light")
            .not(),
        shots: shot::Plan::from_env(),
        notice: None,
        update: UpdateState::Idle,
        update_silent: true,
    };
    // The tray must be created on the main thread after the event loop has started.
    (app, Task::done(Msg::Init))
}

fn subscription(_: &App) -> Subscription<Msg> {
    Subscription::batch([
        Subscription::run(engine::worker).map(Msg::Engine),
        window::close_events().map(Msg::Closed),
        iced::system::theme_changes().map(Msg::SystemTheme),
        time::every(Duration::from_millis(250)).map(|_| Msg::Tick),
    ])
}

impl App {
    fn server(&self) -> Option<&pocketremote::server::Server> {
        match &self.phase {
            Phase::Running(s) => Some(&s.server),
            _ => None,
        }
    }

    fn look(&self) -> Look {
        if self.paused || self.untrusted.is_some() {
            Look::Paused
        } else if self.connected {
            Look::Controlled
        } else {
            Look::Waiting
        }
    }

    fn status(&self) -> String {
        match &self.phase {
            Phase::Starting => "Starting…".into(),
            Phase::NoPermission => "Needs permission".into(),
            Phase::Failed(_) => "Can't start".into(),
            Phase::Running(_) if self.untrusted.is_some() => "Paused: new network".into(),
            Phase::Running(_) if self.paused => "Paused".into(),
            Phase::Running(_) if self.connected => "Phone connected".into(),
            Phase::Running(_) if self.paired => "Waiting for your phone".into(),
            Phase::Running(_) => "No phone paired yet".into(),
        }
    }

    fn open_panel(&self) -> Task<Msg> {
        match self.win {
            Some(id) => window::gain_focus(id),
            None => {
                #[cfg(target_os = "macos")]
                let platform_specific = window::settings::PlatformSpecific {
                    title_hidden: true,
                    titlebar_transparent: true,
                    fullsize_content_view: true,
                };
                #[cfg(not(target_os = "macos"))]
                let platform_specific = window::settings::PlatformSpecific::default();

                let (_, task) = window::open(window::Settings {
                    size: iced::Size::new(392.0, 560.0),
                    resizable: false,
                    platform_specific,
                    ..window::Settings::default()
                });
                task.map(Msg::Opened)
            }
        }
    }

    /// Re-read whether a phone is paired. This touches the Keychain, so call it only after an event
    /// that can change it: start, a finished pairing, or removing the phone.
    fn sync_paired(&mut self) {
        if let Some(server) = self.server() {
            self.paired = server.paired_phone().is_some();
        }
    }

    fn refresh(&mut self) {
        // Cheap, in-memory only: this runs 4 times a second. The paired state lives in the
        // Keychain, so it is read only when something changes (see sync_paired), never here.
        if let Some(server) = self.server() {
            self.paused = server.is_paused();
        }
        if self
            .pairing
            .as_ref()
            .is_some_and(|p| Instant::now() >= p.until)
        {
            self.pairing = None;
        }
        let status = self.status();
        let look = self.look();
        let (paused, connected) = (self.paused || self.untrusted.is_some(), self.connected);
        let can_pair = matches!(self.phase, Phase::Running(_)) && self.untrusted.is_none();
        let update_available = match &self.update {
            UpdateState::Available(info) => Some(info.version.as_str()),
            _ => None,
        };
        if let Some(tray) = &mut self.tray {
            tray.update(look, &status, paused, connected, can_pair, update_available);
        }
    }
}

/// Runs queued phone commands on this (the main) thread. See `engine::WakingSink` for why.
fn run_input(app: &App) {
    if let Phase::Running(s) = &app.phase {
        s.pump
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .run_pending();
    }
}

/// The scripted tour behind POCKETREMOTE_SHOTS: network question (if any), overview, pairing QR.
fn shot_tour(app: &mut App) -> Option<Task<Msg>> {
    let id = app.win?;
    let running = matches!(app.phase, Phase::Running(_));
    let (due, step) = app.shots.as_ref().map(|p| (p.due, p.step))?;
    if !running || Instant::now() < due {
        return None;
    }
    let shoot = |name: &'static str| window::screenshot(id).map(move |s| Msg::Shot(name, s));
    let plan = app.shots.as_mut()?;
    match step {
        0 => {
            plan.step = 1;
            plan.wait(1.0);
            if app.untrusted.is_some() {
                Some(shoot("network"))
            } else {
                Some(Task::none())
            }
        }
        1 => {
            plan.step = 2;
            plan.wait(1.5);
            Some(update(app, Msg::AllowNetwork))
        }
        2 => {
            plan.step = 3;
            plan.wait(1.0);
            Some(shoot("overview"))
        }
        3 => {
            plan.step = 4;
            plan.wait(2.0);
            Some(update(app, Msg::Pair))
        }
        4 => {
            plan.step = 5;
            Some(shoot("pairing"))
        }
        _ => None,
    }
}

fn update(app: &mut App, msg: Msg) -> Task<Msg> {
    match msg {
        Msg::Init => {
            match Tray::new() {
                Ok(t) => app.tray = Some(t),
                Err(e) => app.notice = Some(format!("Menu-bar icon unavailable: {e}")),
            }
            let mut tasks = vec![
                app.open_panel(),
                iced::system::theme().map(Msg::SystemTheme),
            ];
            if app.shots.is_none() {
                tasks.push(Task::done(Msg::CheckUpdate { silent: true }));
            }
            return Task::batch(tasks);
        }
        Msg::Tick => {
            run_input(app); // safety net: never leave a queued command waiting for a missed wake-up
            app.refresh();
            if let Some(task) = shot_tour(app) {
                return task;
            }
            let actions = app.tray.as_ref().map(Tray::poll).unwrap_or_default();
            let tasks: Vec<_> = actions
                .into_iter()
                .map(|a| {
                    update(
                        app,
                        match a {
                            Action::OpenPanel => Msg::OpenPanel,
                            Action::TogglePause => Msg::TogglePause,
                            Action::Disconnect => Msg::Disconnect,
                            Action::Pair => Msg::Pair,
                            Action::CheckUpdate => Msg::CheckUpdate { silent: false },
                            Action::Quit => Msg::Quit,
                        },
                    )
                })
                .collect();
            return Task::batch(tasks);
        }
        Msg::Engine(Engine::Started(s)) => {
            app.untrusted = s.untrusted.clone();
            app.phase = Phase::Running(s);
            app.sync_paired();
            app.refresh();
        }
        Msg::Engine(Engine::InputReady) => run_input(app),
        Msg::Engine(Engine::NoPermission) => app.phase = Phase::NoPermission,
        Msg::Engine(Engine::Failed(m)) => app.phase = Phase::Failed(m),
        Msg::Engine(Engine::Event(ev)) => match ev {
            ServerEvent::PhoneConnected => {
                app.connected = true;
                notify("Phone connected");
            }
            ServerEvent::PhoneDisconnected => app.connected = false,
            ServerEvent::PairingAttempt => {}
            ServerEvent::ApprovalRequested { code } => {
                app.approval = Some(code);
                // Only the Approve step may take focus.
                return app.open_panel();
            }
            ServerEvent::PairingFinished { .. } => {
                app.approval = None;
                app.pairing = None;
                app.sync_paired();
                app.refresh();
            }
        },
        Msg::Opened(id) => app.win = Some(id),
        Msg::Closed(id) => {
            if app.win == Some(id) {
                app.win = None;
                app.confirm_revoke = false;
            }
        }
        Msg::OpenPanel => return app.open_panel(),
        Msg::Pair => {
            app.confirm_revoke = false;
            if let Some(server) = app.server() {
                match server.open_pairing() {
                    Ok(offer) => match qr_code::Data::new(&offer.uri) {
                        Ok(qr) => {
                            app.pairing = Some(Pairing {
                                qr,
                                until: Instant::now() + offer.expires_in,
                            });
                            app.notice = None;
                        }
                        Err(_) => app.notice = Some("Could not draw the pairing code.".into()),
                    },
                    Err(e) => {
                        app.notice = Some(
                            match e {
                                pocketremote::server::PairError::Paused => {
                                    "Resume (or allow this network) first, then pair."
                                }
                                pocketremote::server::PairError::Keystore => {
                                    "Could not read the stored keys."
                                }
                                pocketremote::server::PairError::Internal => {
                                    "Pairing could not start. Try again."
                                }
                            }
                            .into(),
                        );
                    }
                }
            }
            return app.open_panel();
        }
        Msg::CancelPair => {
            if let Some(server) = app.server() {
                server.reject();
            }
            app.pairing = None;
            app.approval = None;
        }
        Msg::Approve => {
            app.confirm_revoke = false;
            if let Some(server) = app.server() {
                let _ = server.approve();
            }
            app.approval = None;
        }
        Msg::Reject => {
            app.confirm_revoke = false;
            if let Some(server) = app.server() {
                server.reject();
            }
            app.approval = None;
        }
        Msg::Disconnect => {
            app.confirm_revoke = false;
            if let Some(server) = app.server() {
                server.disconnect();
            }
        }
        Msg::Revoke => {
            if app.confirm_revoke {
                if let Some(server) = app.server() {
                    let _ = server.revoke_phone();
                }
                app.confirm_revoke = false;
                app.sync_paired();
            } else {
                app.confirm_revoke = true;
            }
        }
        Msg::TogglePause => {
            if let Some(server) = app.server() {
                if server.is_paused() {
                    server.resume();
                } else {
                    server.pause();
                }
            }
        }
        Msg::AllowNetwork => {
            if let (Some(id), Some(server)) = (app.untrusted.take(), app.server()) {
                engine::trust_network(id);
                server.resume();
            }
        }
        Msg::OpenAccessibility => {
            // Clear any stale ad-hoc Accessibility entry (from an older install/update), ask macOS
            // to register this binary, and open Privacy & Security > Accessibility. The engine
            // re-checks every 2 seconds.
            std::thread::spawn(|| {
                #[cfg(target_os = "macos")]
                {
                    if notify_mac::in_bundle() {
                        let _ = std::process::Command::new("/usr/bin/tccutil")
                            .args(["reset", "Accessibility", "com.pocketremote.host"])
                            .status();
                    }
                    pocketremote::input::enigo_backend::prompt_accessibility();
                }
                let _ = std::process::Command::new("open")
                    .arg(
                        "x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility",
                    )
                    .spawn();
            });
        }
        Msg::ToggleLogin => match login::set(!app.at_login) {
            Ok(()) => app.at_login = login::enabled(),
            Err(_) => app.notice = Some("Could not change the launch-at-login setting.".into()),
        },
        Msg::CheckUpdate { silent } => {
            if matches!(app.update, UpdateState::Checking | UpdateState::Updating(_))
                || (!silent && matches!(app.update, UpdateState::Available(_)))
            {
                return if silent {
                    Task::none()
                } else {
                    app.open_panel()
                };
            }
            app.update_silent = silent;
            if !silent {
                app.update = UpdateState::Checking;
            }
            let check_task = Task::perform(update::check(), Msg::UpdateChecked);
            return if silent {
                check_task
            } else {
                Task::batch([app.open_panel(), check_task])
            };
        }
        Msg::UpdateChecked(outcome) => {
            let silent = app.update_silent;
            app.update = match outcome {
                update::CheckOutcome::UpToDate => {
                    if silent {
                        UpdateState::Idle
                    } else {
                        UpdateState::UpToDate
                    }
                }
                update::CheckOutcome::Available(info) => UpdateState::Available(info),
                update::CheckOutcome::Failed(msg) => {
                    if silent {
                        UpdateState::Idle
                    } else {
                        UpdateState::Failed(msg)
                    }
                }
            };
        }
        Msg::ApplyUpdate => {
            if let UpdateState::Available(info) = app.update.clone() {
                app.update = UpdateState::Updating(info.version.clone());
                return Task::perform(update::apply(info), Msg::UpdateApplied);
            }
        }
        Msg::UpdateApplied(outcome) => match outcome {
            update::ApplyOutcome::Relaunch => {
                update::relaunch_installed();
                return iced::exit();
            }
            update::ApplyOutcome::OpenedBrowser => {
                app.update = UpdateState::Idle;
            }
            update::ApplyOutcome::Failed(msg) => {
                app.update = UpdateState::Failed(msg);
            }
        },
        Msg::SystemTheme(mode) => {
            // A scripted screenshot run forces its own theme.
            if std::env::var_os("POCKETREMOTE_THEME").is_none() {
                app.dark = !matches!(mode, iced::theme::Mode::Light);
            }
        }
        Msg::Shot(name, screenshot) => {
            if let Some(plan) = &app.shots {
                shot::save(
                    &plan.dir,
                    &format!("mac-panel-{name}-{}", plan.theme),
                    screenshot.size,
                    &screenshot.rgba,
                );
            }
            if name == "pairing" {
                return iced::exit();
            }
        }
        Msg::Quit => return iced::exit(),
    }
    app.refresh();
    Task::none()
}

/// A desktop notification with fixed text only (nothing from the session is ever shown or logged).
/// On macOS from the installed app it is a native notification with the app icon; see `notify_mac`.
fn notify(message: &'static str) {
    #[cfg(target_os = "macos")]
    notify_mac::send(message);
    #[cfg(not(target_os = "macos"))]
    let _ = message;
}

// ------------------------------------------------------------------ view

#[derive(Clone, Copy)]
enum Kind {
    Lead,
    Normal,
    /// Text-only, red: a rare, destructive action that should not shout.
    Quiet,
}

fn semibold() -> iced::Font {
    iced::Font {
        weight: iced::font::Weight::Semibold,
        ..MANROPE
    }
}

fn medium() -> iced::Font {
    iced::Font {
        weight: iced::font::Weight::Medium,
        ..MANROPE
    }
}

/// A real button: filled, with crisp macOS proportions and optically centered text.
fn btn<'a>(p: Pal, label: &'a str, kind: Kind, msg: Msg) -> Element<'a, Msg> {
    let pad = match kind {
        Kind::Quiet => [6, 0],
        Kind::Lead | Kind::Normal => [6, 14],
    };
    button(
        text(label)
            .size(13)
            .line_height(1.2)
            .font(medium())
            .align_y(alignment::Vertical::Center),
    )
    .padding(pad)
    .on_press(msg)
    .style(move |_, status| {
        let hover = matches!(status, button::Status::Hovered);
        let down = matches!(status, button::Status::Pressed);
        let (bg, fg, border) = match kind {
            Kind::Lead => (
                if down {
                    p.accent_pressed
                } else if hover {
                    p.accent_hover
                } else {
                    p.accent
                },
                p.on_accent,
                p.accent_border,
            ),
            Kind::Normal => (
                if down {
                    p.btn_pressed
                } else if hover {
                    p.btn_hover
                } else {
                    p.btn
                },
                p.text,
                p.btn_border,
            ),
            Kind::Quiet => (
                Color::TRANSPARENT,
                if hover || down {
                    Color {
                        a: 0.78,
                        ..p.danger
                    }
                } else {
                    p.danger
                },
                Color::TRANSPARENT,
            ),
        };
        button::Style {
            background: Some(Background::Color(bg)),
            text_color: fg,
            border: Border {
                radius: 8.0.into(),
                width: if matches!(kind, Kind::Normal) {
                    1.0
                } else {
                    0.0
                },
                color: border,
            },
            ..button::Style::default()
        }
    })
    .into()
}

fn card<'a>(p: Pal, content: impl Into<Element<'a, Msg>>) -> Element<'a, Msg> {
    container(content)
        .padding([14, 16])
        .width(Length::Fill)
        .style(move |_| container::Style {
            background: Some(Background::Color(p.card)),
            border: Border {
                radius: 12.0.into(),
                width: 1.0,
                color: p.card_border,
            },
            ..container::Style::default()
        })
        .into()
}

fn heading<'a>(p: Pal, s: impl iced::widget::text::IntoFragment<'a>) -> iced::widget::Text<'a> {
    text(s).size(15).font(semibold()).color(p.text)
}

fn body<'a>(p: Pal, s: impl iced::widget::text::IntoFragment<'a>) -> iced::widget::Text<'a> {
    text(s).size(13).color(p.muted)
}

/// Small section label above a card, indented slightly to align with card content.
fn section<'a>(p: Pal, s: &'a str) -> Element<'a, Msg> {
    container(text(s).size(12).font(medium()).color(p.muted))
        .padding(iced::Padding {
            left: 4.0,
            ..iced::Padding::ZERO
        })
        .into()
}

fn grouped(code: &str) -> String {
    let (a, b) = code.split_at(code.len().min(3));
    format!("{a} {b}")
}

/// A round status dot (shape plus words: the words are always shown beside it).
fn dot<'a>(c: Color) -> Element<'a, Msg> {
    container(text(""))
        .width(7)
        .height(7)
        .style(move |_| container::Style {
            background: Some(Background::Color(c)),
            border: Border {
                radius: 3.5.into(),
                ..Border::default()
            },
            ..container::Style::default()
        })
        .into()
}

/// One settings row: title and a short hint on the left, a native-style switch on the right.
fn setting<'a>(p: Pal, title: &'a str, hint: &'a str, on: bool, msg: Msg) -> Element<'a, Msg> {
    row![
        column![
            text(title).size(13).font(medium()).color(p.text),
            text(hint).size(12).color(p.muted)
        ]
        .spacing(2)
        .width(Length::Fill),
        iced::widget::toggler(on)
            .size(20)
            .on_toggle(move |_| msg.clone())
            .style(move |_, status| {
                let active = matches!(
                    status,
                    iced::widget::toggler::Status::Active { is_toggled: true }
                        | iced::widget::toggler::Status::Hovered { is_toggled: true }
                );
                let hovered = matches!(status, iced::widget::toggler::Status::Hovered { .. });
                iced::widget::toggler::Style {
                    background: Background::Color(if active {
                        if hovered { p.accent_hover } else { p.accent }
                    } else if hovered {
                        p.btn_border
                    } else {
                        p.track
                    }),
                    background_border_width: 0.0,
                    background_border_color: Color::TRANSPARENT,
                    foreground: Background::Color(Color::WHITE),
                    foreground_border_width: 0.0,
                    foreground_border_color: Color::TRANSPARENT,
                    text_color: None,
                    border_radius: None,
                    padding_ratio: 0.14,
                }
            }),
    ]
    .spacing(12)
    .align_y(alignment::Vertical::Center)
    .into()
}

fn rule<'a>(p: Pal) -> Element<'a, Msg> {
    container(text(""))
        .width(Length::Fill)
        .height(1)
        .style(move |_| container::Style {
            background: Some(Background::Color(p.divider)),
            ..container::Style::default()
        })
        .into()
}

/// Buttons in one row, aligned right (Mac style), the lead one last.
fn actions<'a>(items: Vec<Element<'a, Msg>>) -> Element<'a, Msg> {
    container(row(items).spacing(8))
        .width(Length::Fill)
        .align_x(alignment::Horizontal::Right)
        .into()
}

/// Title, one calm sentence, and the colour of the dot.
fn hero(app: &App, p: Pal) -> (String, String, Color) {
    match &app.phase {
        Phase::Starting => ("Starting…".into(), "One moment.".into(), p.muted),
        Phase::NoPermission => (
            "Needs permission".into(),
            "One step in System Settings.".into(),
            p.accent_text,
        ),
        Phase::Failed(_) => (
            "Waiting for Wi-Fi".into(),
            "Retrying automatically every few seconds.".into(),
            p.danger,
        ),
        Phase::Running(_) if app.untrusted.is_some() => (
            "Paused: new network".into(),
            "Allow this network to continue.".into(),
            p.danger,
        ),
        Phase::Running(_) if app.paused => (
            "Paused".into(),
            "Phones can't control this computer.".into(),
            p.danger,
        ),
        Phase::Running(_) if app.connected => (
            "Connected".into(),
            "Your phone is controlling this computer.".into(),
            p.accent,
        ),
        Phase::Running(_) if app.paired => (
            "Ready".into(),
            "Open Pocket Remote on your phone.".into(),
            p.ok,
        ),
        Phase::Running(_) => (
            "No phone paired".into(),
            "Pair a phone to start.".into(),
            p.muted,
        ),
    }
}

fn view(app: &App, _: window::Id) -> Element<'_, Msg> {
    let p = pal(app.dark);
    let (title, sub, tone) = hero(app, p);
    let status_pill = container(
        row![
            dot(tone),
            text(title)
                .size(12)
                .line_height(1.2)
                .font(medium())
                .color(p.text),
        ]
        .spacing(6)
        .align_y(alignment::Vertical::Center),
    )
    .padding([4, 10])
    .style(move |_| container::Style {
        background: Some(Background::Color(p.pill_bg)),
        border: Border {
            radius: 16.0.into(),
            width: 1.0,
            color: p.card_border,
        },
        ..container::Style::default()
    });
    let header = column![
        row![
            text("Pocket Remote")
                .size(19)
                .font(semibold())
                .color(p.text),
            iced::widget::Space::new().width(Length::Fill),
            status_pill,
        ]
        .align_y(alignment::Vertical::Center),
        text(sub).size(12.5).color(p.muted),
    ]
    .spacing(4);

    let main: Element<'_, Msg> = match &app.phase {
        Phase::Starting => column![].into(),
        Phase::NoPermission => card(
            p,
            column![
                heading(p, "Allow control of this computer"),
                column![
                    body(p, "1.  Click Open System Settings below."),
                    body(p, "2.  Switch on Pocket Remote in Accessibility."),
                    body(
                        p,
                        "If it's already switched on after an update, remove it with − and add it again."
                    ),
                ]
                .spacing(4),
                actions(vec![btn(
                    p,
                    "Open System Settings",
                    Kind::Lead,
                    Msg::OpenAccessibility
                )]),
                body(
                    p,
                    "After an update or reinstall, macOS asks for this once. This page updates automatically."
                ),
            ]
            .spacing(16),
        ),
        Phase::Failed(m) => card(
            p,
            column![
                heading(p, "Something stopped Pocket Remote"),
                body(p, m.as_str())
            ]
            .spacing(8),
        ),
        Phase::Running(s) => running(app, p, s),
    };

    let mut page = column![header, main].spacing(20);
    if let Some(n) = &app.notice {
        page = page.push(text(n.as_str()).size(12).color(p.danger));
    }
    #[cfg(target_os = "macos")]
    let pad = iced::Padding {
        top: 38.0,
        right: 20.0,
        bottom: 18.0,
        left: 20.0,
    };
    #[cfg(not(target_os = "macos"))]
    let pad = iced::Padding::new(20.0);

    container(page)
        .padding(pad)
        .width(Length::Fill)
        .height(Length::Fill)
        .style(move |_| container::Style {
            background: Some(Background::Color(p.ground)),
            ..container::Style::default()
        })
        .into()
}

fn running<'a>(app: &'a App, p: Pal, s: &'a engine::Started) -> Element<'a, Msg> {
    // Highest priority first: approval, then the network question, then pairing, then the overview.
    if let Some(code) = &app.approval {
        return card(
            p,
            column![
                heading(p, "Pair this phone?"),
                body(p, "Approve only if your phone shows this code."),
                container(
                    text(grouped(code))
                        .size(40)
                        .font(semibold())
                        .color(p.accent_text)
                )
                .center_x(Length::Fill)
                .padding([8, 0]),
                actions(vec![
                    btn(p, "Reject", Kind::Normal, Msg::Reject),
                    btn(p, "Approve", Kind::Lead, Msg::Approve)
                ]),
            ]
            .spacing(16),
        );
    }
    if let Some(id) = &app.untrusted {
        return card(
            p,
            column![
                heading(p, "Allow phones on this network?"),
                text(id.as_str()).size(12).color(p.muted),
                body(p, "Only on a network you trust, like home Wi-Fi."),
                actions(vec![btn(
                    p,
                    "Allow this network",
                    Kind::Lead,
                    Msg::AllowNetwork
                )]),
            ]
            .spacing(12),
        );
    }
    if let Some(pairing) = &app.pairing {
        let total = pocketremote::pairing::WINDOW.as_secs_f32();
        let left = pairing
            .until
            .saturating_duration_since(Instant::now())
            .as_secs_f32();
        return card(
            p,
            column![
                heading(p, "Scan with your phone"),
                body(p, "Open Pocket Remote and scan. Same Wi-Fi."),
                // The QR plate is always white so every scanner can read it, in light or dark.
                container(
                    qr_code(&pairing.qr)
                        .total_size(176.0)
                        .style(|_| qr_code::Style {
                            cell: Color::BLACK,
                            background: Color::WHITE,
                        })
                )
                .padding(10)
                .center_x(Length::Fill)
                .style(|_| container::Style {
                    background: Some(Background::Color(Color::WHITE)),
                    border: Border {
                        radius: 12.0.into(),
                        ..Border::default()
                    },
                    ..container::Style::default()
                }),
                iced::widget::progress_bar(0.0..=total, left.min(total))
                    .girth(4)
                    .style(move |_| iced::widget::progress_bar::Style {
                        background: Background::Color(p.track),
                        bar: Background::Color(p.accent),
                        border: Border {
                            radius: 2.0.into(),
                            ..Border::default()
                        },
                    }),
                row![
                    container(body(p, format!("Expires in {} s", left.ceil() as u32)))
                        .width(Length::Fill),
                    btn(p, "Cancel", Kind::Normal, Msg::CancelPair),
                ]
                .spacing(12)
                .align_y(alignment::Vertical::Center),
            ]
            .spacing(12),
        );
    }

    // Overview: phone, then settings, then footer pinned cleanly at the bottom.
    let (phone_title, phone_sub) = if app.connected {
        ("Connected", "Controlling this computer right now.")
    } else if app.paired {
        ("Paired phone", "Ready whenever you open the app.")
    } else {
        ("No phone paired", "Scan a QR code to connect.")
    };
    let phone_card: Element<'a, Msg> = if app.paired {
        let mut buttons: Vec<Element<'a, Msg>> = Vec::new();
        if app.connected {
            buttons.push(btn(p, "Disconnect", Kind::Normal, Msg::Disconnect));
        }
        buttons.push(btn(p, "Pair new", Kind::Normal, Msg::Pair));
        let phone_row = row![
            btn(
                p,
                if app.confirm_revoke {
                    "Click again to remove"
                } else {
                    "Remove"
                },
                Kind::Quiet,
                Msg::Revoke,
            ),
            actions(buttons),
        ]
        .align_y(alignment::Vertical::Center);
        card(
            p,
            column![
                column![
                    text(phone_title).size(13).font(medium()).color(p.text),
                    text(phone_sub).size(12).color(p.muted),
                ]
                .spacing(2),
                phone_row,
            ]
            .spacing(12),
        )
    } else {
        card(
            p,
            row![
                column![
                    text(phone_title).size(13).font(medium()).color(p.text),
                    text(phone_sub).size(12).color(p.muted),
                ]
                .spacing(2)
                .width(Length::Fill),
                btn(p, "Pair phone", Kind::Lead, Msg::Pair),
            ]
            .spacing(16)
            .align_y(alignment::Vertical::Center),
        )
    };

    let mut settings = column![setting(
        p,
        "Allow phone control",
        "Off blocks your phone right away.",
        !app.paused,
        Msg::TogglePause
    )]
    .spacing(10);
    if login::supported() {
        settings = settings.push(rule(p));
        settings = settings.push(setting(
            p,
            "Open at login",
            "Start when you sign in.",
            app.at_login,
            Msg::ToggleLogin,
        ));
    }
    settings = settings.push(rule(p));
    let (upd_hint, upd_btn): (String, Option<Element<'a, Msg>>) = match &app.update {
        UpdateState::Idle => (
            format!("v{}", update::CURRENT_VERSION),
            Some(btn(
                p,
                "Check",
                Kind::Normal,
                Msg::CheckUpdate { silent: false },
            )),
        ),
        UpdateState::Checking => ("Checking GitHub…".into(), None),
        UpdateState::UpToDate => (
            format!("v{} · Up to date", update::CURRENT_VERSION),
            Some(btn(
                p,
                "Check",
                Kind::Normal,
                Msg::CheckUpdate { silent: false },
            )),
        ),
        UpdateState::Available(info) => {
            let label = if update::homebrew_bin().is_some() {
                "Update"
            } else {
                "Download"
            };
            (
                format!("v{} available", info.version),
                Some(btn(p, label, Kind::Lead, Msg::ApplyUpdate)),
            )
        }
        UpdateState::Updating(ver) => (format!("Updating to v{ver}…"), None),
        UpdateState::Failed(msg) => (
            msg.clone(),
            Some(btn(
                p,
                "Retry",
                Kind::Normal,
                Msg::CheckUpdate { silent: false },
            )),
        ),
    };
    let mut upd_row = row![
        column![
            text("Updates").size(13).font(medium()).color(p.text),
            text(upd_hint).size(12).color(p.muted),
        ]
        .spacing(2)
        .width(Length::Fill),
    ]
    .spacing(12)
    .align_y(alignment::Vertical::Center);
    if let Some(action) = upd_btn {
        upd_row = upd_row.push(action);
    }
    settings = settings.push(upd_row);

    column![
        column![section(p, "Phone"), phone_card].spacing(6),
        column![section(p, "Settings"), card(p, settings)].spacing(6),
        iced::widget::Space::new().height(Length::Fill),
        container(
            text(format!(
                "{} · {} · Wi-Fi only, encrypted",
                s.host_name, s.addr
            ))
            .size(11)
            .color(p.muted)
        )
        .padding(iced::Padding {
            left: 4.0,
            ..iced::Padding::ZERO
        }),
    ]
    .spacing(16)
    .height(Length::Fill)
    .into()
}
