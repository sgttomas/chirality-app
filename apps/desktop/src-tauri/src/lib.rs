//! The Chirality App's Rust side: the engine's adapter on the Tauri builder,
//! the desktop plugins the interface uses, and the engine's setup on this machine.

use std::ffi::OsString;
use std::path::{Path, PathBuf};

use chirality_engine_tauri::chirality_engine::{EngineConfig, Harness, HarnessConfig, HarnessesConfig};
use tauri::{AppHandle, Manager, Runtime};

fn non_empty_path(get: &impl Fn(&str) -> Option<OsString>, name: &str) -> Option<PathBuf> {
    get(name).filter(|value| !value.is_empty()).map(PathBuf::from)
}

fn harnesses_from(get: impl Fn(&str) -> Option<OsString>) -> HarnessesConfig {
    let mut harnesses = HarnessesConfig {
        managed_dir: non_empty_path(&get, "CHIRALITY_HARNESSES_DIR"),
        ..HarnessesConfig::default()
    };
    for (harness, var) in [
        (Harness::Codex, "CHIRALITY_CODEX_BIN"),
        (Harness::Antigravity, "CHIRALITY_AGY_BIN"),
        (Harness::ClaudeCode, "CHIRALITY_CLAUDE_BIN"),
    ] {
        if let Some(path) = non_empty_path(&get, var) {
            harnesses.each.insert(harness, HarnessConfig { path_override: Some(path), ..HarnessConfig::default() });
        }
    }
    harnesses
}

/// The engine's setup. Each harness uses its managed install by default
/// (`CHIRALITY_HARNESSES_DIR` overrides the shared managed folder); optional
/// `CHIRALITY_CODEX_BIN`, `CHIRALITY_AGY_BIN`, and `CHIRALITY_CLAUDE_BIN` set
/// a harness's `path_override`. `CHIRALITY_STATE_DIR` overrides the engine's
/// state folder; `CHIRALITY_WORKFLOW_ROOTS` (a `:`-separated list) replaces
/// the bundled Library edition.
fn config<R: Runtime>(app: &AppHandle<R>) -> Result<EngineConfig, Box<dyn std::error::Error>> {
    config_from(app, app.path().resource_dir(), |name| std::env::var_os(name))
}

fn config_from<R: Runtime>(
    app: &AppHandle<R>,
    resources: tauri::Result<PathBuf>,
    get: impl Fn(&str) -> Option<OsString>,
) -> Result<EngineConfig, Box<dyn std::error::Error>> {
    let state_dir = match non_empty_path(&get, "CHIRALITY_STATE_DIR") {
        Some(dir) => dir,
        None => app.path().app_data_dir()?,
    };
    let workflow_roots = match get("CHIRALITY_WORKFLOW_ROOTS") {
        Some(roots) => std::env::split_paths(&roots).collect(),
        None => library(&resources?.join("library")),
    };
    Ok(EngineConfig {
        harnesses: harnesses_from(get),
        state_dir,
        workflow_roots,
        tools: None,
        external: Vec::new(),
    })
}

/// The pinned Library edition (`library.json`).
const EDITION: &str = env!("CHIRALITY_LIBRARY_TAG");

/// The bundled Library edition's workflows, `library/<the pinned edition>/workflows`, and no other edition's.
fn library(dir: &Path) -> Vec<PathBuf> {
    let workflows = dir.join(EDITION).join("workflows");
    if workflows.is_dir() { vec![workflows] } else { Vec::new() }
}

pub fn run() {
    tauri::Builder::default()
        .plugin(chirality_engine_tauri::plugin(config))
        .invoke_handler(chirality_engine_tauri::commands(|_| false))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_opener::init())
        .run(tauri::generate_context!())
        .expect("the app starts");
}

#[cfg(test)]
mod tests {
    use std::collections::HashMap;
    use std::ffi::OsString;
    use std::path::PathBuf;

    use chirality_engine_tauri::chirality_engine::Harness;

    #[test]
    fn the_bundled_library_is_the_pinned_editions_workflows_only() {
        let edition = std::fs::read_to_string(concat!(env!("CARGO_MANIFEST_DIR"), "/../library.json")).unwrap();
        assert!(edition.contains(&format!("\"tag\": \"{}\"", super::EDITION)), "the pinned edition is library.json's");
        let dir = std::env::temp_dir().join(format!("chirality-app-library-{}", std::process::id()));
        std::fs::create_dir_all(dir.join(super::EDITION).join("workflows")).unwrap();
        std::fs::create_dir_all(dir.join("library-v9.9.9/workflows")).unwrap();
        std::fs::create_dir_all(dir.join("stray")).unwrap();
        assert_eq!(super::library(&dir), vec![dir.join(super::EDITION).join("workflows")]);
        assert!(super::library(&dir.join("absent")).is_empty());
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn managed_harnesses_are_the_default_when_overrides_are_unset_or_empty() {
        let env = HashMap::from([
            ("CHIRALITY_CODEX_BIN", ""),
            ("CHIRALITY_AGY_BIN", ""),
            ("CHIRALITY_CLAUDE_BIN", ""),
            ("CHIRALITY_HARNESSES_DIR", ""),
        ]);
        let harnesses = super::harnesses_from(|name| env.get(name).map(OsString::from));
        assert!(harnesses.managed_dir.is_none());
        assert!(harnesses.allow_managed_installs);
        assert!(harnesses.check_updates);
        assert!(harnesses.each.is_empty());
    }

    #[test]
    fn env_overrides_map_to_managed_dir_and_each_harness_path_override() {
        let env = HashMap::from([
            ("CHIRALITY_HARNESSES_DIR", "/tmp/scratch-harnesses"),
            ("CHIRALITY_CODEX_BIN", "/opt/bin/codex"),
            ("CHIRALITY_AGY_BIN", "/opt/bin/agy"),
            ("CHIRALITY_CLAUDE_BIN", "/opt/bin/claude"),
        ]);
        let harnesses = super::harnesses_from(|name| env.get(name).map(OsString::from));
        assert_eq!(harnesses.managed_dir, Some(PathBuf::from("/tmp/scratch-harnesses")));
        assert_eq!(harnesses.get(Harness::Codex).path_override, Some(PathBuf::from("/opt/bin/codex")));
        assert_eq!(harnesses.get(Harness::Antigravity).path_override, Some(PathBuf::from("/opt/bin/agy")));
        assert_eq!(harnesses.get(Harness::ClaudeCode).path_override, Some(PathBuf::from("/opt/bin/claude")));
    }

    #[test]
    fn native_setup_keeps_project_state_separate_from_installs_and_workflow_roots() {
        use tauri::Manager;
        let app = tauri::test::mock_app();
        let handle = app.handle();
        // The test executable can run without a macOS Contents/Resources directory.
        let resolved = handle.path().resource_dir();
        let actual = super::config(handle);
        assert_eq!(actual.is_ok(), resolved.is_ok() || std::env::var_os("CHIRALITY_WORKFLOW_ROOTS").is_some());
        assert!(super::config_from(handle, Err(tauri::Error::UnknownPath), |_| None).is_err());

        let resources = std::env::temp_dir().join(format!("chirality-roots-{}", std::process::id()));
        let workflows = resources.join("library").join(super::EDITION).join("workflows");
        std::fs::create_dir_all(&workflows).unwrap();
        let defaults = super::config_from(handle, Ok(resources.clone()), |_| None).unwrap();
        assert_eq!(defaults.state_dir, handle.path().app_data_dir().unwrap());
        assert_eq!(defaults.workflow_roots, vec![workflows]);
        assert!(defaults.tools.is_none() && defaults.external.is_empty());
        std::fs::remove_dir_all(resources).unwrap();
        assert!(defaults.harnesses.managed_dir.is_none() && defaults.harnesses.each.is_empty());

        let vars = HashMap::from([
            ("CHIRALITY_STATE_DIR", "/scratch/threads"),
            ("CHIRALITY_HARNESSES_DIR", "/scratch/installs"),
            ("CHIRALITY_CLAUDE_BIN", "/scratch/cli"),
        ]);
        let roots = [PathBuf::from("/scratch/first root"), PathBuf::from("/scratch/second")];
        let custom = super::config_from(handle, Err(tauri::Error::UnknownPath), |name| match name {
            "CHIRALITY_WORKFLOW_ROOTS" => Some(std::env::join_paths(&roots).unwrap()),
            _ => vars.get(name).map(OsString::from),
        }).unwrap();
        assert_eq!(custom.state_dir, PathBuf::from("/scratch/threads"));
        assert_eq!(custom.workflow_roots, roots);
        assert_eq!(custom.harnesses.managed_dir, Some(PathBuf::from("/scratch/installs")));
        assert_eq!(custom.harnesses.each.len(), 1);
        assert_eq!(custom.harnesses.get(Harness::ClaudeCode).path_override, Some(PathBuf::from("/scratch/cli")));
        assert!(custom.tools.is_none() && custom.external.is_empty());
    }

    #[test]
    fn empty_managed_profile_reports_all_three_harnesses_as_managed_and_not_installed() {
        use chirality_engine_tauri::chirality_engine::{EngineConfig, HarnessesConfig, InstallState};

        let scratch = std::env::temp_dir().join(format!("chirality-app-empty-profile-{}", std::process::id()));
        let state_dir = scratch.join("state");
        let managed_dir = scratch.join("harnesses");
        let _ = std::fs::remove_dir_all(&scratch);
        std::fs::create_dir_all(&state_dir).unwrap();
        std::fs::create_dir_all(&managed_dir).unwrap();

        let config = EngineConfig {
            harnesses: HarnessesConfig {
                managed_dir: Some(managed_dir),
                allow_managed_installs: true,
                check_updates: false,
                each: Default::default(),
            },
            state_dir,
            workflow_roots: Vec::new(),
            tools: None,
            external: Vec::new(),
        };

        tauri::async_runtime::block_on(async move {
            let engine = chirality_engine_tauri::chirality_engine::new(config).expect("engine starts");
            // An empty managed folder needs no asynchronous version probe.
            let snapshot = engine.snapshot();
            assert_eq!(snapshot.harnesses.len(), 3);
            for harness in Harness::ALL {
                let state = snapshot.harnesses.iter().find(|h| h.harness == harness).expect("harness listed");
                assert!(state.managed, "{harness:?} should be managed");
                assert_eq!(state.install, InstallState::NotInstalled, "{harness:?} should be not installed");
            }
            assert!(snapshot.projects.is_empty());
            assert!(snapshot.threads.is_empty());
            engine.shutdown().await;
        });

        let _ = std::fs::remove_dir_all(&scratch);
    }
}
