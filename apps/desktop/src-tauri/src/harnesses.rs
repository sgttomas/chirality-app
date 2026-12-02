//! Locate the user's CLI installations even when Finder starts the app with a minimal PATH.
use std::path::{Path, PathBuf};

use chirality_engine_tauri::chirality_engine::HarnessConfig;

pub(super) fn installed() -> HarnessConfig {
    let mut dirs: Vec<_> = std::env::var_os("PATH")
        .iter()
        .flat_map(std::env::split_paths)
        .filter(|p| p.is_absolute())
        .collect();
    if let Some(home) = std::env::home_dir() {
        dirs.push(home.join(".local/bin"));
    }
    dirs.extend([
        PathBuf::from("/opt/homebrew/bin"),
        PathBuf::from("/usr/local/bin"),
    ]);
    HarnessConfig {
        antigravity: resolve(
            std::env::var_os("CHIRALITY_AGY_BIN")
                .as_deref()
                .map(Path::new),
            "agy",
            &dirs,
        ),
        claude_code: resolve(
            std::env::var_os("CHIRALITY_CLAUDE_BIN")
                .as_deref()
                .map(Path::new),
            "claude",
            &dirs,
        ),
    }
}

fn resolve(explicit: Option<&Path>, name: &str, dirs: &[PathBuf]) -> Option<PathBuf> {
    if let Some(path) = explicit.filter(|p| !p.as_os_str().is_empty()) {
        // Preserve an explicit missing path so the engine reports that installation's error.
        return path.is_absolute().then(|| path.to_owned());
    }
    dirs.iter().map(|dir| dir.join(name)).find(|path| {
        let Ok(file) = path.metadata() else {
            return false;
        };
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            file.is_file() && file.permissions().mode() & 0o111 != 0
        }
        #[cfg(not(unix))]
        file.is_file()
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn an_explicit_installation_is_independent_of_discovery() {
        let current = std::env::current_exe().unwrap();
        let dirs = [current.parent().unwrap().to_owned()];
        let name = current.file_name().unwrap().to_str().unwrap();
        let explicit = dirs[0].join("custom installation").join(name);
        assert_eq!(resolve(Some(&explicit), name, &dirs), Some(explicit));
        assert_eq!(resolve(None, name, &dirs), Some(current));
        assert_eq!(resolve(None, "missing", &[]), None);
    }
}
