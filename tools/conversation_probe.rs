//! A disposable client of the public Engine API for the conversation upgrade comparison.
use chirality_engine::{
    Access, Engine, EngineConfig, EngineError, Event, Harness, HarnessConfig, HarnessesConfig,
    InstallState, Message, ProjectId, ThreadId, TurnSettings, TurnState,
};
use serde_json::{Value, json};
use std::io::{self, BufRead, Write};
use std::path::PathBuf;
use std::time::Duration;

async fn dispatch(engine: &Engine, request: Value) -> Result<Value, EngineError> {
    let project = || ProjectId(request["project"].as_str().unwrap().to_owned());
    let thread = || ThreadId(request["thread"].as_str().unwrap().to_owned());
    let harness = || serde_json::from_value::<Harness>(request["harness"].clone()).unwrap();
    match request["command"].as_str().unwrap() {
        "snapshot" => Ok(json!(engine.snapshot())),
        "absent" => Ok(json!(matches!(
            engine.read_thread(&thread()).await,
            Err(EngineError::NotFound { .. })
        ))),
        "read_thread" => Ok(json!(engine.read_thread(&thread()).await?)),
        "harness_options" => Ok(json!(
            engine
                .harness_options(
                    &project(),
                    harness(),
                    request.get("thread").map(|_| thread()).as_ref(),
                    None
                )
                .await?
        )),
        command @ ("start_thread" | "send") => {
            let text = request["text"].as_str().unwrap();
            assert!(text.starts_with("Scratch project "));
            let message = Message {
                text: text.to_owned(),
                attachments: vec![],
                threads: vec![],
                workflow: None,
            };
            let settings: TurnSettings =
                serde_json::from_value(request["settings"].clone()).unwrap();
            let access = if harness() == Harness::Codex {
                Access::ReadOnly
            } else {
                Access::Unknown
            };
            assert_eq!(settings.access, access);
            let mut events = engine.subscribe();
            let id = if command == "start_thread" {
                engine
                    .start_thread(&project(), harness(), message, settings)
                    .await?
            } else {
                let id = thread();
                engine.send(&id, message, settings).await?;
                id
            };
            loop {
                match events.recv().await.unwrap().event {
                    Event::TurnEnded { thread, state, .. } if thread == id => {
                        assert_eq!(state, TurnState::Completed);
                        return Ok(json!(id));
                    }
                    Event::Pending { .. } => panic!("Unexpected request during a text-only trial"),
                    _ => (),
                }
            }
        }
        _ => panic!("Unexpected probe operation"),
    }
}

async fn open() -> Engine {
    let root = std::env::current_dir().unwrap();
    let port: u16 = std::env::var("TRIAL_PORT").unwrap().parse().unwrap();
    let program = |name| HarnessConfig {
        path_override: Some(PathBuf::from(std::env::var_os(name).unwrap())),
        ..Default::default()
    };
    let codex = HarnessConfig {
        home: Some(root.join("codex-home")),
        settings: vec![
            "analytics.enabled=false".into(),
            "model_provider=\"openai\"".into(),
            format!("openai_base_url=\"http://127.0.0.1:{port}/v1\""),
        ],
        ..program("TRIAL_CODEX")
    };
    let phase = std::env::var("TRIAL_PHASE").unwrap();
    let engine = chirality_engine::start(EngineConfig {
        harnesses: HarnessesConfig {
            managed_dir: Some(root.join("empty-harnesses")),
            allow_managed_installs: false,
            check_updates: false,
            each: [
                (Harness::Codex, codex),
                (Harness::ClaudeCode, program("TRIAL_CLAUDE")),
                (Harness::Antigravity, program("TRIAL_AGY")),
            ]
            .into(),
        },
        state_dir: root.join(if phase == "empty" {
            "empty-state"
        } else {
            "state"
        }),
        workflow_roots: vec![],
        tools: None,
        external: vec![],
    })
    .await
    .unwrap();
    let folder = root.join("project");
    if matches!(phase.as_str(), "seed" | "empty") {
        assert!(engine.snapshot().projects.is_empty());
        engine.add_project(folder.clone()).await.unwrap();
    }
    let projects = engine.snapshot().projects;
    assert_eq!(projects.len(), 1);
    assert_eq!(projects[0].path, folder);
    // Adding a project can start Codex in the background. Wait for its public options
    // before taking even the empty-state snapshot.
    engine
        .harness_options(&projects[0].id, Harness::Codex, None, None)
        .await
        .unwrap();
    while engine
        .snapshot()
        .harnesses
        .iter()
        .any(|h| matches!(h.install, InstallState::Checking))
    {
        tokio::time::sleep(Duration::from_millis(25)).await;
    }
    engine
}

#[tokio::main(flavor = "multi_thread", worker_threads = 2)]
async fn main() {
    let limit = Duration::from_secs(40);
    let engine = tokio::time::timeout(limit, open()).await.unwrap();
    for input in io::stdin().lock().lines() {
        let request = serde_json::from_str(&input.unwrap()).unwrap();
        let result = tokio::time::timeout(limit, dispatch(&engine, request))
            .await
            .unwrap();
        println!("{}", result.unwrap());
        io::stdout().flush().unwrap();
    }
    engine.shutdown().await;
}
