//! A test client for the desktop's locked Engine. Only the disposable caller can reach it over stdio.
use chirality_engine::{
    Access, Answer, Engine, EngineConfig, EngineError, Event, Harness, HarnessConfig,
    HarnessesConfig, Message, ProjectId, Request, RequestId, ThreadId, TurnSettings, TurnState,
    WorkflowId,
};
use serde_json::{Value, json};
use std::io::{self, BufRead, Write};
use std::path::PathBuf;
use std::time::Duration;

async fn dispatch(engine: &Engine, name: &str, args: &Value) -> Result<Value, EngineError> {
    let project = || ProjectId(args["project"].as_str().unwrap().to_owned());
    let thread = || ThreadId(args["thread"].as_str().unwrap().to_owned());
    match name {
        "snapshot" => Ok(json!(engine.snapshot())),
        "check_harness_updates" => {
            // No channel access in the local receiver trial, even when the view opens.
            engine.check_harness_updates().await?;
            Ok(Value::Null)
        }
        "workflows" => Ok(json!(engine.workflows(&project()).await?)),
        "read_workflow" => {
            let id = WorkflowId(args["workflow"].as_str().unwrap().to_owned());
            Ok(json!(engine.read_workflow(&project(), &id).await?))
        }
        "read_thread" => Ok(json!(engine.read_thread(&thread()).await?)),
        "read_file" => {
            let path = PathBuf::from(args["path"].as_str().unwrap());
            Ok(json!(engine.read_file(&project(), path).await?))
        }
        "answer" => {
            let id = RequestId(args["request"].as_str().unwrap().to_owned());
            let answer: Answer = serde_json::from_value(args["answer"].clone()).unwrap();
            let snapshot = engine.snapshot();
            let pending = snapshot.pending.iter().find(|r| r.id == id).unwrap();
            let Request::FileChange { files, .. } = &pending.request else {
                panic!("Expected a file request")
            };
            let [file] = files.as_slice() else {
                panic!("Expected one file")
            };
            let root = std::env::current_dir().unwrap().join("project");
            let case = ["declined", "allowed", "stopped"]
                .into_iter()
                .find(|name| root.join(format!("{name}.txt")) == file.path)
                .unwrap();
            assert_eq!(file.diff, format!("local {case}\n"));
            let wanted = if case == "declined" {
                Answer::Decline
            } else {
                Answer::Allow
            };
            assert_eq!(answer, wanted);
            engine.answer(&id, answer).await?;
            Ok(Value::Null)
        }
        "interrupt" => {
            engine.interrupt(&thread()).await?;
            Ok(Value::Null)
        }
        "mark_read" => {
            engine.mark_read(&thread());
            Ok(Value::Null)
        }
        "start_thread" => {
            assert_eq!(args["harness"], "codex");
            let message: Message = serde_json::from_value(args["message"].clone()).unwrap();
            let settings: TurnSettings = serde_json::from_value(args["settings"].clone()).unwrap();
            assert_eq!(settings.access, Access::ReadOnly);
            assert!(message.threads.is_empty() && message.attachments.is_empty());
            if message.workflow.is_none() && message.text.starts_with("Local draft trial\n") {
                let draft = std::fs::read_to_string(
                    "project/.chirality/workflow-drafts/reconciliation/WORKFLOW.md",
                )
                .unwrap();
                assert_eq!(
                    message.text,
                    format!(
                        "Local draft trial\nCan crews needing 2.4 m and 3.0 m work together in 3.0 m?\n\n{}",
                        draft.trim_end()
                    )
                );
            } else if message.workflow.is_none() {
                assert!(matches!(
                    message.text.as_str(),
                    "Local file declined" | "Local file allowed" | "Local file stopped"
                ));
                return Ok(json!(
                    engine
                        .start_thread(&project(), Harness::Codex, message, settings)
                        .await?
                ));
            } else {
                assert!(message.text.starts_with("Local receipt "));
            }
            let mut events = engine.subscribe();
            let id = engine
                .start_thread(&project(), Harness::Codex, message, settings)
                .await?;
            tokio::time::timeout(Duration::from_secs(40), async {
                loop {
                    if let Event::TurnEnded { thread, state, .. } =
                        events.recv().await.unwrap().event
                        && thread == id
                    {
                        assert_eq!(state, TurnState::Completed);
                        break;
                    }
                }
            })
            .await
            .expect("No response from the local substitute");
            Ok(json!(id))
        }
        _ => panic!("Unexpected command {name}"),
    }
}

fn reply(body: Value) {
    println!("{body}");
    io::stdout().flush().unwrap();
}

#[tokio::main(flavor = "multi_thread", worker_threads = 2)]
async fn main() {
    let root = std::env::current_dir().unwrap();
    let args: Vec<_> = std::env::args_os().skip(1).collect();
    assert_eq!(args.len(), 3);
    let port: u16 = args[2].to_str().unwrap().parse().unwrap();
    let codex = HarnessConfig {
        path_override: Some(PathBuf::from(&args[0])),
        home: Some(root.join("codex-home")),
        settings: vec![
            "analytics.enabled=false".into(),
            "model_provider=\"openai\"".into(),
            format!("openai_base_url=\"http://127.0.0.1:{port}/v1\""),
        ],
        ..HarnessConfig::default()
    };
    let config = EngineConfig {
        harnesses: HarnessesConfig {
            managed_dir: Some(root.join("empty-harnesses")),
            allow_managed_installs: false,
            check_updates: false,
            each: [(Harness::Codex, codex)].into(),
        },
        state_dir: root.join("state"),
        workflow_roots: vec![PathBuf::from(&args[1])],
        tools: None,
        external: Vec::new(),
    };
    let engine = tokio::time::timeout(Duration::from_secs(40), chirality_engine::start(config))
        .await
        .expect("Codex startup timed out")
        .expect("Cannot start the selected local Codex");
    let folder = root.join("project");
    if engine.snapshot().projects.is_empty() {
        engine.add_project(folder.clone()).await.unwrap();
    }
    let projects = engine.snapshot().projects;
    assert_eq!(projects.len(), 1);
    assert_eq!(projects[0].path, folder);
    reply(json!({"ready": true}));
    for input in io::stdin().lock().lines() {
        let request: Value = serde_json::from_str(&input.unwrap()).unwrap();
        let outcome = dispatch(
            &engine,
            request["command"].as_str().unwrap(),
            &request["args"],
        )
        .await;
        reply(match outcome {
            Ok(value) => json!({"value": value}),
            Err(error) => json!({"error": error}),
        });
    }
    engine.shutdown().await;
}
